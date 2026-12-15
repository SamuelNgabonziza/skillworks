-- SkillWorks notifications: in-app notification centre, preferences, email outbox, quotas and kill switch.
-- Additive only. Notifications are generated server-side from business events inside the same transaction;
-- any failure while notifying is caught so it can never interrupt the business change.

-- ---------------------------------------------------------------- settings (kill switch and quotas)
alter table public.platform_settings
  add column if not exists notification_email_enabled boolean not null default false,
  add column if not exists notification_email_daily_limit integer not null default 100
    check (notification_email_daily_limit between 0 and 400),
  add column if not exists notification_email_per_recipient_daily_limit integer not null default 10
    check (notification_email_per_recipient_daily_limit between 0 and 50);

-- ---------------------------------------------------------------- notifications (in-app)
do $$ begin
  create type public.notification_type as enum (
    'welcome', 'new_match', 'new_quotation', 'quotation_accepted', 'order_status',
    'deadline_reminder', 'order_completed', 'impact_summary');
exception when duplicate_object then null; end $$;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 1000),
  link_path text check (link_path is null or link_path ~ '^/app(/[A-Za-z0-9/_-]*)?$'),
  entity_id uuid,
  dedupe_key text not null unique check (char_length(dedupe_key) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- ---------------------------------------------------------------- preferences and verified email
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email_enabled boolean not null default true,
  email_new_quotation boolean not null default true,
  email_quotation_accepted boolean not null default true,
  email_order_status boolean not null default true,
  email_deadline_reminder boolean not null default true,
  email_order_completed boolean not null default true,
  email_match_digest boolean not null default true,
  email_impact_summary boolean not null default true,
  -- Email ownership proven by a link sent to this address (Auth email confirmation is off).
  verified_email text,
  email_verified_at timestamptz,
  updated_at timestamptz not null default now()
);
drop trigger if exists notification_preferences_updated_at on public.notification_preferences;
create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function public.set_updated_at();

insert into public.notification_preferences (user_id)
select id from public.profiles on conflict do nothing;

create table if not exists public.notification_email_verifications (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email text not null,
  token_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- email outbox (server only)
create table if not exists public.notification_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  notification_id uuid references public.notifications (id) on delete set null,
  template text not null check (template in (
    'verify_email', 'new_quotation', 'quotation_accepted', 'order_status', 'deadline_reminder',
    'order_completed', 'match_digest', 'impact_summary')),
  payload jsonb not null default '{}',
  dedupe_key text not null unique,
  priority smallint not null default 0, -- 0 prompt, 1 summary
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notification_outbox_due_idx on public.notification_outbox (priority, next_attempt_at)
  where status in ('pending', 'sending');
create index if not exists notification_outbox_sent_idx on public.notification_outbox (sent_at) where status = 'sent';
create index if not exists notification_outbox_user_idx on public.notification_outbox (user_id, created_at desc);

-- ---------------------------------------------------------------- RLS and grants
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_email_verifications enable row level security;
alter table public.notification_outbox enable row level security;

revoke all on public.notifications, public.notification_preferences, public.notification_email_verifications,
  public.notification_outbox from anon, authenticated;
grant select on public.notifications to authenticated;
grant select on public.notification_preferences to authenticated;
grant update (email_enabled, email_new_quotation, email_quotation_accepted, email_order_status,
  email_deadline_reminder, email_order_completed, email_match_digest, email_impact_summary)
  on public.notification_preferences to authenticated;
grant select, insert, update, delete on public.notifications, public.notification_preferences,
  public.notification_email_verifications, public.notification_outbox to service_role;
grant usage, select on all sequences in schema public to service_role;

drop policy if exists notifications_owner_select on public.notifications;
create policy notifications_owner_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists notification_preferences_owner_select on public.notification_preferences;
create policy notification_preferences_owner_select on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists notification_preferences_owner_update on public.notification_preferences;
create policy notification_preferences_owner_update on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- notification_email_verifications and notification_outbox: RLS on, no policies, no client grants.

-- ---------------------------------------------------------------- core helpers
create or replace function public._kampala_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Kampala')::date;
$$;

-- True when the user's current Auth email has been verified for notifications.
create or replace function public._notification_email_verified(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notification_preferences p join auth.users u on u.id = p.user_id
     where p.user_id = p_user and p.email_verified_at is not null
       and lower(p.verified_email) = lower(u.email));
$$;

-- Queues an email unless the user opted out of that kind or has not verified the address.
create or replace function public._enqueue_email(
  p_user uuid, p_template text, p_pref text, p_dedupe text, p_payload jsonb,
  p_notification uuid default null, p_priority smallint default 0, p_not_before timestamptz default now()
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  prefs public.notification_preferences;
begin
  select * into prefs from public.notification_preferences where user_id = p_user;
  if prefs.user_id is null or not prefs.email_enabled or not public._notification_email_verified(p_user) then
    return false;
  end if;
  if p_pref is not null and not coalesce((to_jsonb(prefs) ->> p_pref)::boolean, false) then
    return false;
  end if;
  insert into public.notification_outbox (user_id, notification_id, template, payload, dedupe_key, priority, next_attempt_at)
  values (p_user, p_notification, p_template, p_payload, p_dedupe, p_priority, p_not_before)
  on conflict (dedupe_key) do nothing;
  return found;
end $$;

-- Creates one in-app notification per dedupe key and optionally queues its email.
create or replace function public._notify(
  p_user uuid, p_type public.notification_type, p_title text, p_body text, p_link text, p_entity uuid,
  p_dedupe text, p_email_template text default null, p_email_pref text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_user is null then return null; end if;
  insert into public.notifications (user_id, type, title, body, link_path, entity_id, dedupe_key)
  values (p_user, p_type, left(p_title, 160), left(coalesce(p_body, ''), 1000), p_link, p_entity, p_dedupe)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  if v_id is not null and p_email_template is not null then
    perform public._enqueue_email(p_user, p_email_template, p_email_pref, 'email:' || p_dedupe,
      jsonb_build_object('title', left(p_title, 160), 'body', left(coalesce(p_body, ''), 1000), 'link_path', p_link),
      v_id);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- event triggers
create or replace function public._notify_on_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into public.notification_preferences (user_id) values (new.id) on conflict do nothing;
    perform public._notify(new.id, 'welcome', 'Welcome to SkillWorks',
      case new.role when 'artisan'
        then 'Set up your workshop, skills and materials so matching requests can reach you.'
        else 'Describe what you need made or repaired and compare quotations from local workshops.' end,
      case new.role when 'artisan' then '/app/workshop' else '/app/requests/new' end,
      new.id, 'welcome:' || new.id);
  exception when others then
    raise warning 'notification failed (profile %): %', new.id, sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists profiles_notify on public.profiles;
create trigger profiles_notify after insert on public.profiles
  for each row execute function public._notify_on_profile();

create or replace function public._notify_on_match() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  v_owner uuid;
begin
  begin
    if new.eligible and (tg_op = 'INSERT' or not old.eligible) then
      select * into r from public.requests where id = new.request_id;
      select owner_id into v_owner from public.workshops where id = new.workshop_id;
      if r.status = 'open' then
        perform public._notify(v_owner, 'new_match', 'New matching request',
          r.title, '/app/incoming/' || r.id, r.id, 'match:' || r.id || ':' || new.workshop_id);
      end if;
    end if;
  exception when others then
    raise warning 'notification failed (match %): %', new.id, sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists request_matches_notify on public.request_matches;
create trigger request_matches_notify after insert or update of eligible on public.request_matches
  for each row execute function public._notify_on_match();

create or replace function public._notify_on_quotation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  w public.workshops;
begin
  begin
    select * into r from public.requests where id = new.request_id;
    select * into w from public.workshops where id = new.workshop_id;
    if tg_op = 'INSERT' and new.status = 'submitted' then
      perform public._notify(r.customer_id, 'new_quotation', 'New quotation received',
        w.name || ' quoted UGX ' || to_char(new.total_price_ugx, 'FM999,999,999,999') || ' for "' || r.title || '".',
        '/app/requests/' || r.id, new.id, 'quote:' || new.id, 'new_quotation', 'email_new_quotation');
    elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status is distinct from 'accepted' then
      perform public._notify(w.owner_id, 'quotation_accepted', 'Quotation accepted',
        'Your quotation for "' || r.title || '" was accepted. Please confirm the order.',
        '/app/incoming/' || r.id, new.id, 'quote_accepted:' || new.id, 'quotation_accepted', 'email_quotation_accepted');
    end if;
  exception when others then
    raise warning 'notification failed (quotation %): %', new.id, sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists quotations_notify on public.quotations;
create trigger quotations_notify after insert or update of status on public.quotations
  for each row execute function public._notify_on_quotation();

create or replace function public._notify_on_order_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  r public.requests;
  v_owner uuid;
  v_link text;
  v_label text;
  v_email boolean;
  v_target uuid;
begin
  begin
    if new.to_status = 'pending_acceptance' then return new; end if; -- covered by quotation_accepted
    select * into o from public.orders where id = new.order_id;
    select * into r from public.requests where id = o.request_id;
    select owner_id into v_owner from public.workshops where id = o.workshop_id;
    v_link := '/app/orders/' || o.id;
    if new.to_status = 'completed' then
      perform public._notify(v_owner, 'order_completed', 'Order completed',
        'The customer confirmed completion of "' || r.title || '". Its impact is now recorded.',
        v_link, o.id, 'completed:' || o.id, 'order_completed', 'email_order_completed');
      return new;
    end if;
    v_label := case new.to_status
      when 'accepted' then 'The workshop accepted your order'
      when 'rejected' then 'The workshop declined your order'
      when 'in_progress' then 'Work has started on your order'
      when 'ready_for_confirmation' then 'Your order is ready, please confirm completion'
      when 'cancelled' then 'The order was cancelled' end;
    v_email := new.to_status in ('rejected', 'ready_for_confirmation', 'cancelled');
    -- Notify the party that did not perform the change.
    v_target := case when new.to_status = 'cancelled' then v_owner else o.customer_id end;
    perform public._notify(v_target, 'order_status', v_label, '"' || r.title || '"', v_link, o.id,
      'order:' || o.id || ':' || new.to_status,
      case when v_email then 'order_status' end, 'email_order_status');
  exception when others then
    raise warning 'notification failed (order event %): %', new.id, sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists order_events_notify on public.order_events;
create trigger order_events_notify after insert on public.order_events
  for each row execute function public._notify_on_order_event();

-- ---------------------------------------------------------------- scheduled jobs (called by pg_cron)
-- Deadline reminders for live orders: 2 days before, on the day, and once when overdue (Africa/Kampala dates).
create or replace function public.enqueue_deadline_reminders(p_today date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := coalesce(p_today, public._kampala_today());
  x record;
  v_kind text;
  v_count integer := 0;
begin
  for x in
    select o.id as order_id, o.customer_id, w.owner_id, r.title, r.deadline
      from public.orders o join public.requests r on r.id = o.request_id join public.workshops w on w.id = o.workshop_id
     where o.status in ('accepted', 'in_progress') and r.deadline is not null and r.deadline <= v_today + 2
  loop
    v_kind := case when x.deadline = v_today + 2 then 'd2' when x.deadline = v_today then 'd0'
                   when x.deadline < v_today then 'overdue' end;
    continue when v_kind is null;
    if public._notify(x.owner_id, 'deadline_reminder',
         case v_kind when 'd2' then 'Deadline in 2 days' when 'd0' then 'Deadline today' else 'Order overdue' end,
         '"' || x.title || '" is due on ' || to_char(x.deadline, 'DD Mon YYYY') || '.',
         '/app/orders/' || x.order_id, x.order_id, 'deadline:' || x.order_id || ':' || v_kind,
         'deadline_reminder', 'email_deadline_reminder') is not null then
      v_count := v_count + 1;
    end if;
    if v_kind = 'overdue' then
      perform public._notify(x.customer_id, 'deadline_reminder', 'Order past its deadline',
        '"' || x.title || '" was due on ' || to_char(x.deadline, 'DD Mon YYYY') || '. The workshop has been reminded.',
        '/app/orders/' || x.order_id, x.order_id, 'deadline:' || x.order_id || ':overdue:customer',
        'deadline_reminder', 'email_deadline_reminder');
    end if;
  end loop;
  return v_count;
end $$;

-- Daily email summary of new matching requests (previous Kampala day). In-app items already exist; no empty emails.
create or replace function public.enqueue_match_digests(p_today date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := coalesce(p_today, public._kampala_today());
  v_from timestamptz := ((v_today - 1)::timestamp at time zone 'Africa/Kampala');
  v_to timestamptz := (v_today::timestamp at time zone 'Africa/Kampala');
  x record;
  v_count integer := 0;
begin
  for x in
    select n.user_id, jsonb_agg(jsonb_build_object('title', n.body, 'link_path', n.link_path) order by n.created_at) as items
      from public.notifications n join public.requests r on r.id = n.entity_id
     where n.type = 'new_match' and n.created_at >= v_from and n.created_at < v_to and r.status = 'open'
       and (exists (select 1 from public.request_matches m join public.workshops w on w.id = m.workshop_id
                     where m.request_id = r.id and m.eligible and w.owner_id = n.user_id)
         or exists (select 1 from public.quotations q join public.workshops w on w.id = q.workshop_id
                     where q.request_id = r.id and w.owner_id = n.user_id))
     group by n.user_id
  loop
    if public._enqueue_email(x.user_id, 'match_digest', 'email_match_digest',
         'match_digest:' || x.user_id || ':' || v_today,
         jsonb_build_object('title', 'New matching requests', 'items', x.items, 'link_path', '/app/incoming'),
         null, 1::smallint) then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end $$;

-- Weekly impact summary from customer-confirmed impact records of the previous 7 Kampala days.
-- Units stay separate (no conversions); users with no new records get nothing.
create or replace function public.enqueue_impact_summaries(p_today date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := coalesce(p_today, public._kampala_today());
  v_from timestamptz := ((v_today - 7)::timestamp at time zone 'Africa/Kampala');
  v_to timestamptz := (v_today::timestamp at time zone 'Africa/Kampala');
  v_week text := to_char(v_today - 1, 'IYYY-"W"IW');
  x record;
  v_body text;
  v_id uuid;
  v_count integer := 0;
begin
  for x in
    with recs as (
      select i.customer_id as user_id, 'customer' as side, i.* from public.impact_records i
       where i.created_at >= v_from and i.created_at < v_to
      union all
      select w.owner_id, 'artisan', i.* from public.impact_records i join public.workshops w on w.id = i.workshop_id
       where i.created_at >= v_from and i.created_at < v_to
    )
    select user_id, min(side) as side, count(*) as orders,
           sum(case when side = 'customer' then coalesce(customer_savings_ugx, 0) else artisan_proceeds_ugx end) as ugx,
           (select string_agg(rtrim(to_char(q, 'FM999,999,990.999'), '.') || ' ' || u, ', ' order by u)
              from (select u, sum(q) as q from (
                      select t ->> 'unit' as u, (t ->> 'recovered_qty')::numeric as q
                        from recs r2, jsonb_array_elements(r2.material_totals) t where r2.user_id = recs.user_id
                      union all
                      select r2.unit::text, r2.recovered_material_qty from recs r2
                       where r2.user_id = recs.user_id and r2.material_totals = '[]'::jsonb and r2.unit is not null) per_unit
                     where q > 0 group by u) t) as recovered
      from recs group by user_id
  loop
    v_body := x.orders || case when x.orders = 1 then ' completed order' else ' completed orders' end
      || case when x.ugx > 0 then ', UGX ' || to_char(x.ugx, 'FM999,999,999,999') || case x.side when 'customer' then ' saved' else ' earned' end else '' end
      || coalesce(', ' || x.recovered || ' of recovered material used', '') || '.';
    v_id := public._notify(x.user_id, 'impact_summary', 'Your weekly impact summary', v_body,
      case x.side when 'customer' then '/app' else '/app/orders' end, null,
      'impact:' || x.user_id || ':' || v_week);
    if v_id is not null then
      v_count := v_count + 1;
      perform public._enqueue_email(x.user_id, 'impact_summary', 'email_impact_summary', 'email:impact:' || x.user_id || ':' || v_week,
        jsonb_build_object('title', 'Your weekly impact summary', 'body', v_body, 'link_path', '/app'), v_id, 1::smallint);
    end if;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------- client RPCs
create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Sends a one-time link proving the user owns their account email (max 3 per day, 1 per 5 minutes).
create or replace function public.request_notification_email_verification() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_token text;
  v_recent integer;
begin
  if v_user is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform 1 from public.notification_preferences where user_id = v_user for update; -- serialise per user
  select email into v_email from auth.users where id = v_user;
  if v_email is null then raise exception 'This account has no email address' using errcode = 'P0001'; end if;
  if public._notification_email_verified(v_user) then return false; end if;
  select count(*) into v_recent from public.notification_outbox
   where user_id = v_user and template = 'verify_email' and created_at > now() - interval '24 hours';
  if v_recent >= 3 or exists (select 1 from public.notification_outbox where user_id = v_user
       and template = 'verify_email' and created_at > now() - interval '5 minutes') then
    raise exception 'Too many verification emails. Please try again later.' using errcode = 'P0001';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.notification_email_verifications (user_id, email, token_hash, expires_at)
  values (v_user, v_email, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '24 hours')
  on conflict (user_id) do update set email = excluded.email, token_hash = excluded.token_hash,
    expires_at = excluded.expires_at, created_at = now();
  insert into public.notification_outbox (user_id, template, payload, dedupe_key)
  values (v_user, 'verify_email', jsonb_build_object('token', v_token, 'email', v_email),
          'verify:' || v_user || ':' || extract(epoch from clock_timestamp()));
  return true;
end $$;

create or replace function public.confirm_notification_email(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  ver public.notification_email_verifications;
  v_email text;
begin
  if v_user is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  perform 1 from public.notification_preferences where user_id = v_user for update; -- same lock order as resend
  select * into ver from public.notification_email_verifications where user_id = v_user for update;
  select email into v_email from auth.users where id = v_user;
  if ver.user_id is null or ver.expires_at < now() or lower(ver.email) <> lower(v_email)
     or ver.token_hash <> encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') then
    raise exception 'This verification link is invalid or has expired' using errcode = 'P0001';
  end if;
  update public.notification_preferences set verified_email = ver.email, email_verified_at = now() where user_id = v_user;
  delete from public.notification_email_verifications where user_id = v_user;
  return true;
end $$;

-- ---------------------------------------------------------------- delivery worker RPCs (service role only)
-- Claims due jobs for one worker run. SKIP LOCKED stops concurrent workers taking the same job; jobs stuck in
-- 'sending' for 10 minutes are retried. Enforces the kill switch, rolling 24-hour and per-recipient limits,
-- current opt-outs and verified recipients at send time.
create or replace function public.claim_notification_jobs(p_limit integer default 10)
returns table (id bigint, template text, payload jsonb, recipient text, attempts integer)
language plpgsql security definer set search_path = '' as $$
declare
  s public.platform_settings;
  v_budget integer;
  j public.notification_outbox;
  v_email text;
  v_user_sent integer;
begin
  select * into s from public.platform_settings where platform_settings.id;
  if not s.notification_email_enabled then return; end if;
  -- One claimer at a time so concurrent workers cannot spend the same quota.
  perform pg_advisory_xact_lock(hashtext('public.claim_notification_jobs'));
  select greatest(0, s.notification_email_daily_limit - count(*))::integer into v_budget
    from public.notification_outbox o
   where (o.status = 'sent' and o.sent_at > now() - interval '24 hours')
      or (o.status = 'sending' and o.locked_at >= now() - interval '10 minutes');
  v_budget := least(v_budget, greatest(p_limit, 0), 25);
  for j in
    select * from public.notification_outbox o
     where (o.status = 'pending' and o.next_attempt_at <= now())
        or (o.status = 'sending' and o.locked_at < now() - interval '10 minutes')
     order by o.priority, o.next_attempt_at, o.id
     limit 50
     for update skip locked
  loop
    exit when v_budget <= 0;
    select u.email into v_email from auth.users u where u.id = j.user_id;
    if v_email is null or (j.template <> 'verify_email' and not public._notification_email_verified(j.user_id))
       or (j.template = 'verify_email' and lower(j.payload ->> 'email') <> lower(v_email))
       or (j.template <> 'verify_email' and not exists (
             select 1 from public.notification_preferences p where p.user_id = j.user_id and p.email_enabled
                and coalesce((to_jsonb(p) ->> ('email_' || j.template))::boolean, false))) then
      update public.notification_outbox o set status = 'skipped', last_error = 'recipient not verified or opted out',
        locked_at = null where o.id = j.id;
      continue;
    end if;
    select count(*) into v_user_sent from public.notification_outbox o
     where o.user_id = j.user_id and ((o.status = 'sent' and o.sent_at > now() - interval '24 hours')
       or (o.status = 'sending' and o.locked_at >= now() - interval '10 minutes'));
    if v_user_sent >= s.notification_email_per_recipient_daily_limit then
      update public.notification_outbox o set next_attempt_at = now() + interval '1 hour' where o.id = j.id;
      continue;
    end if;
    update public.notification_outbox o set status = 'sending', locked_at = now(), attempts = o.attempts + 1
     where o.id = j.id;
    v_budget := v_budget - 1;
    id := j.id; template := j.template; payload := j.payload; recipient := v_email; attempts := j.attempts + 1;
    return next;
  end loop;
end $$;

-- Records the result of one send. Retries back off 2 min, 10 min, 1 h, 6 h; after 5 attempts the job fails.
create or replace function public.complete_notification_job(
  p_id bigint, p_ok boolean, p_error text default null, p_permanent boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.notification_outbox;
begin
  select * into j from public.notification_outbox where id = p_id and status = 'sending' for update;
  if j.id is null then return; end if;
  if p_ok then
    update public.notification_outbox set status = 'sent', sent_at = now(), locked_at = null, last_error = null,
      payload = payload - 'token' where id = p_id;
  elsif p_permanent or j.attempts >= 5 then
    update public.notification_outbox set status = 'failed', locked_at = null, last_error = left(p_error, 500),
      payload = payload - 'token' where id = p_id;
  else
    update public.notification_outbox set status = 'pending', locked_at = null, last_error = left(p_error, 500),
      next_attempt_at = now() + (array[interval '2 minutes', interval '10 minutes', interval '1 hour', interval '6 hours'])[j.attempts]
     where id = p_id;
  end if;
end $$;

-- Retention: read notifications after 180 days, finished outbox rows after 30 days.
create or replace function public.prune_notifications() returns void
language sql security definer set search_path = '' as $$
  delete from public.notifications where read_at is not null and read_at < now() - interval '180 days';
  delete from public.notification_outbox where status in ('sent', 'failed', 'skipped') and created_at < now() - interval '30 days';
  delete from public.notification_email_verifications where expires_at < now() - interval '1 day';
$$;

-- ---------------------------------------------------------------- function privileges
revoke all on function public._kampala_today(), public._notification_email_verified(uuid),
  public._enqueue_email(uuid, text, text, text, jsonb, uuid, smallint, timestamptz),
  public._notify(uuid, public.notification_type, text, text, text, uuid, text, text, text),
  public._notify_on_profile(), public._notify_on_match(), public._notify_on_quotation(), public._notify_on_order_event(),
  public.enqueue_deadline_reminders(date), public.enqueue_match_digests(date), public.enqueue_impact_summaries(date),
  public.claim_notification_jobs(integer), public.complete_notification_job(bigint, boolean, text, boolean),
  public.prune_notifications(),
  public.mark_notifications_read(uuid[]), public.request_notification_email_verification(),
  public.confirm_notification_email(text)
  from public, anon, authenticated;
grant execute on function public.mark_notifications_read(uuid[]), public.request_notification_email_verification(),
  public.confirm_notification_email(text) to authenticated;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------- realtime (live unread badge)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
