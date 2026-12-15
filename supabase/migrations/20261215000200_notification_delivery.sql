-- Notification email delivery: worker RPCs for uncertain outcomes, pausing and releasing jobs, and pg_cron schedules.
-- Additive. Schedules use UTC cron expressions for fixed Africa/Kampala times (UTC+3, no daylight saving).

alter table public.notification_outbox add column if not exists data_sent_at timestamptz;
alter table public.platform_settings
  add column if not exists notification_email_paused_until timestamptz,
  add column if not exists notification_email_pause_reason text
    check (notification_email_pause_reason is null or char_length(notification_email_pause_reason) <= 200);

-- Claims due jobs (see 20261215000100). Adds: automatic pause after Gmail auth/quota errors, and a job whose
-- lease expired after its message was handed to SMTP is recorded as sent-unconfirmed instead of being resent.
create or replace function public.claim_notification_jobs(p_limit integer default 10)
returns table (id bigint, template text, payload jsonb, recipient text, attempts integer)
language plpgsql security definer set search_path = '' as $$
declare
  s public.platform_settings;
  v_budget integer;
  v_verify_budget integer;
  j public.notification_outbox;
  v_email text;
  v_user_sent integer;
begin
  select * into s from public.platform_settings where platform_settings.id;
  if not s.notification_email_enabled or coalesce(s.notification_email_paused_until > now(), false) then return; end if;
  perform pg_advisory_xact_lock(hashtext('public.claim_notification_jobs'));
  update public.notification_outbox o
     set status = 'sent', sent_at = o.data_sent_at, locked_at = null,
         last_error = 'delivery unconfirmed: worker stopped after handing the message to SMTP', payload = o.payload - 'token'
   where o.status = 'sending' and o.locked_at < now() - interval '10 minutes' and o.data_sent_at is not null;
  select greatest(0, s.notification_email_daily_limit - count(*))::integer into v_budget
    from public.notification_outbox o
   where (o.status = 'sent' and o.sent_at > now() - interval '24 hours')
      or (o.status = 'sending' and o.locked_at >= now() - interval '10 minutes');
  v_budget := least(v_budget, greatest(p_limit, 0), 25);
  -- Verification emails (sent to not-yet-verified addresses) may use at most a quarter of the daily budget.
  select greatest(0, s.notification_email_daily_limit / 4 - count(*))::integer into v_verify_budget
    from public.notification_outbox o
   where o.template = 'verify_email' and ((o.status = 'sent' and o.sent_at > now() - interval '24 hours')
      or (o.status = 'sending' and o.locked_at >= now() - interval '10 minutes'));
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
       -- A link that is superseded or has under an hour left is not sent; the user can request a new one.
       or (j.template = 'verify_email' and not exists (
             select 1 from public.notification_email_verifications v where v.user_id = j.user_id
                and v.token_hash = encode(extensions.digest(coalesce(j.payload ->> 'token', ''), 'sha256'), 'hex')
                and v.expires_at > now() + interval '1 hour'))
       or (j.template <> 'verify_email' and not exists (
             select 1 from public.notification_preferences p where p.user_id = j.user_id and p.email_enabled
                and coalesce((to_jsonb(p) ->> ('email_' || j.template))::boolean, false))) then
      update public.notification_outbox o set status = 'skipped', last_error = 'recipient not verified or opted out',
        locked_at = null, payload = o.payload - 'token' where o.id = j.id;
      continue;
    end if;
    select count(*) into v_user_sent from public.notification_outbox o
     where o.user_id = j.user_id and ((o.status = 'sent' and o.sent_at > now() - interval '24 hours')
       or (o.status = 'sending' and o.locked_at >= now() - interval '10 minutes'));
    if v_user_sent >= s.notification_email_per_recipient_daily_limit
       or (j.template = 'verify_email' and v_verify_budget <= 0) then
      update public.notification_outbox o set next_attempt_at = now() + interval '1 hour' where o.id = j.id;
      continue;
    end if;
    update public.notification_outbox o set status = 'sending', locked_at = now(), attempts = o.attempts + 1,
      data_sent_at = null where o.id = j.id;
    v_budget := v_budget - 1;
    if j.template = 'verify_email' then v_verify_budget := v_verify_budget - 1; end if;
    id := j.id; template := j.template; payload := j.payload; recipient := v_email; attempts := j.attempts + 1;
    return next;
  end loop;
end $$;

-- Records a send result. p_ok with an error note means "sent but unconfirmed": counted, never retried.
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
    update public.notification_outbox set status = 'sent', sent_at = now(), locked_at = null, last_error = left(p_error, 500),
      payload = payload - 'token' where id = p_id;
  elsif p_permanent or j.attempts >= 5 then
    update public.notification_outbox set status = 'failed', locked_at = null, last_error = left(p_error, 500),
      payload = payload - 'token' where id = p_id;
  else
    update public.notification_outbox set status = 'pending', locked_at = null, last_error = left(p_error, 500), data_sent_at = null,
      next_attempt_at = now() + (array[interval '2 minutes', interval '10 minutes', interval '1 hour', interval '6 hours'])[j.attempts]
     where id = p_id;
  end if;
end $$;

-- Marks the moment the worker hands a message to SMTP (just before the final ".").
create or replace function public.mark_notification_job_data_sent(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.notification_outbox set data_sent_at = now() where id = p_id and status = 'sending';
  if not found then raise exception 'Job % is not being sent', p_id; end if;
end $$;

-- Returns claimed jobs that SMTP did not accept (unavailable, or refused for quota) to the queue without using an
-- attempt. Only called for jobs with a definite non-acceptance; uncertain handovers are never released.
create or replace function public.release_notification_jobs(p_ids bigint[]) returns void
language sql security definer set search_path = '' as $$
  update public.notification_outbox set status = 'pending', locked_at = null, attempts = greatest(attempts - 1, 0),
    data_sent_at = null, next_attempt_at = now() where id = any (p_ids) and status = 'sending';
$$;

-- Pauses all notification email (Gmail auth failure or quota). Password recovery is unaffected: it uses Supabase Auth.
create or replace function public.pause_notification_email(p_minutes integer, p_reason text) returns void
language sql security definer set search_path = '' as $$
  update public.platform_settings
     set notification_email_paused_until = now() + make_interval(mins => least(greatest(p_minutes, 1), 1440)),
         notification_email_pause_reason = left(p_reason, 200)
   where id;
$$;

-- ---------------------------------------------------------------- scheduling (pg_cron + pg_net, free on Supabase)
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Calls the worker only when email is on, not paused, and a job is due. The URL and shared secret live in Vault
-- ('notification_worker_url', 'notification_worker_secret'); without them this does nothing.
create or replace function public._invoke_notification_worker() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.platform_settings where id and notification_email_enabled
                   and coalesce(notification_email_paused_until <= now(), true)) then return null; end if;
  if not exists (select 1 from public.notification_outbox where (status = 'pending' and next_attempt_at <= now())
                   or (status = 'sending' and locked_at < now() - interval '10 minutes')) then return null; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'notification_worker_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notification_worker_secret';
  if v_url is null or v_secret is null then return null; end if;
  return net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-worker-secret', v_secret),
    timeout_milliseconds := 60000);
end $$;

revoke all on function public.mark_notification_job_data_sent(bigint), public.release_notification_jobs(bigint[]),
  public.pause_notification_email(integer, text), public._invoke_notification_worker()
  from public, anon, authenticated;
grant execute on function public.mark_notification_job_data_sent(bigint), public.release_notification_jobs(bigint[]),
  public.pause_notification_email(integer, text), public._invoke_notification_worker() to service_role;

select cron.schedule('notifications-send', '*/2 * * * *', 'select public._invoke_notification_worker()');
-- 06:00 Kampala daily: deadline reminders and the matching-request digest.
select cron.schedule('notifications-daily', '0 3 * * *',
  'select public.enqueue_deadline_reminders(); select public.enqueue_match_digests();');
-- 07:00 Kampala every Monday: weekly impact summaries for the previous 7 days.
select cron.schedule('notifications-weekly-impact', '0 4 * * 1', 'select public.enqueue_impact_summaries()');
-- 03:30 Kampala daily: retention clean-up.
select cron.schedule('notifications-prune', '30 0 * * *', 'select public.prune_notifications()');
