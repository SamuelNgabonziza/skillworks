-- SkillWorks authentication, role helpers, Row Level Security, grants and storage policies.

-- ---------------------------------------------------------------- profile creation on sign-up
-- Role comes from sign-up metadata but only 'customer' or 'artisan' are accepted.
-- Admin privileges can never be self-assigned (is_admin is not writable by clients).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role public.user_role;
  v_name text;
begin
  v_role := case new.raw_user_meta_data ->> 'role' when 'artisan' then 'artisan'::public.user_role
                                                   else 'customer'::public.user_role end;
  v_name := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
                          split_part(coalesce(new.email, 'user'), '@', 1)), 120);
  insert into public.profiles (id, role, full_name)
  values (new.id, v_role, v_name)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Defence in depth: block role / admin changes unless performed by a privileged role.
create or replace function public.guard_profile_privileges() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.role is distinct from old.role or new.is_admin is distinct from old.is_admin
      or new.is_demo is distinct from old.is_demo)
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and current_user in ('authenticated', 'anon') then
    raise exception 'Profile role and privileges cannot be changed by clients' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_privileges on public.profiles;
create trigger profiles_guard_privileges before update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- ---------------------------------------------------------------- helper functions
create or replace function public.current_role_is(p_role public.user_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = p_role);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin);
$$;

create or replace function public.owns_workshop(p_workshop_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workshops where id = p_workshop_id and owner_id = auth.uid());
$$;

create or replace function public.can_view_request(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.requests r where r.id = p_request_id and r.customer_id = auth.uid())
      or exists (select 1 from public.request_matches m join public.workshops w on w.id = m.workshop_id
                 where m.request_id = p_request_id and m.eligible and w.owner_id = auth.uid())
      or exists (select 1 from public.quotations q join public.workshops w on w.id = q.workshop_id
                 where q.request_id = p_request_id and w.owner_id = auth.uid())
      or public.is_admin();
$$;

create or replace function public.can_view_quotation(p_quotation_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.quotations q
    join public.requests r on r.id = q.request_id
    join public.workshops w on w.id = q.workshop_id
    where q.id = p_quotation_id and (r.customer_id = auth.uid() or w.owner_id = auth.uid())
  ) or public.is_admin();
$$;

create or replace function public.can_view_order(p_order_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o join public.workshops w on w.id = o.workshop_id
    where o.id = p_order_id and (o.customer_id = auth.uid() or w.owner_id = auth.uid())
  ) or public.is_admin();
$$;

-- Counterparties in an order may see each other's display name.
create or replace function public.shares_order_with(p_profile_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o join public.workshops w on w.id = o.workshop_id
    where (o.customer_id = auth.uid() and w.owner_id = p_profile_id)
       or (w.owner_id = auth.uid() and o.customer_id = p_profile_id)
  ) or exists (
    select 1 from public.quotations q
    join public.requests r on r.id = q.request_id
    join public.workshops w on w.id = q.workshop_id
    where w.owner_id = auth.uid() and r.customer_id = p_profile_id
  );
$$;

revoke all on function public.current_role_is(public.user_role), public.is_admin(), public.owns_workshop(uuid),
  public.can_view_request(uuid), public.can_view_quotation(uuid), public.can_view_order(uuid),
  public.shares_order_with(uuid) from public, anon;
grant execute on function public.current_role_is(public.user_role), public.is_admin(), public.owns_workshop(uuid),
  public.can_view_request(uuid), public.can_view_quotation(uuid), public.can_view_order(uuid),
  public.shares_order_with(uuid) to authenticated;
revoke all on function public.handle_new_user(), public.guard_profile_privileges() from public, anon, authenticated;

-- ---------------------------------------------------------------- enable RLS everywhere
alter table public.platform_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.workshops enable row level security;
alter table public.workshop_capabilities enable row level security;
alter table public.materials enable row level security;
alter table public.requests enable row level security;
alter table public.request_matches enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_materials enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.material_usage enable row level security;
alter table public.impact_records enable row level security;
alter table public.ai_requests_log enable row level security;

-- ---------------------------------------------------------------- explicit grants
revoke all on all tables in schema public from anon, authenticated;

grant select on public.platform_settings to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, location_district) on public.profiles to authenticated;
grant select, insert, update, delete on public.workshops to authenticated;
grant select, insert, update, delete on public.workshop_capabilities to authenticated;
grant select, insert, update, delete on public.materials to authenticated;
grant select, insert, delete on public.requests to authenticated;
grant update (request_type, title, raw_description, product_category, product, quantity, dimensions, colour,
  intended_use, required_materials, material_preference, budget_ugx, budget_is_mandatory, deadline,
  special_requirements, missing_information, image_observations, reference_image_path, location_district,
  ai_status) on public.requests to authenticated;
grant select on public.request_matches, public.quotations, public.quotation_materials, public.orders,
  public.order_events, public.material_usage, public.impact_records to authenticated;
-- Writes to matches, quotations, orders, events, usage and impact go through
-- security-definer RPCs / edge functions that validate ownership and state.

-- ---------------------------------------------------------------- policies
drop policy if exists platform_settings_read on public.platform_settings;
create policy platform_settings_read on public.platform_settings for select to authenticated using (true);

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_order_with(id) or public.is_admin());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Workshop public profile and capabilities are visible to signed-in users for matching transparency.
drop policy if exists workshops_select on public.workshops;
create policy workshops_select on public.workshops for select to authenticated using (true);
drop policy if exists workshops_insert_own on public.workshops;
create policy workshops_insert_own on public.workshops for insert to authenticated
  with check (owner_id = auth.uid() and public.current_role_is('artisan') and not is_demo);
drop policy if exists workshops_update_own on public.workshops;
create policy workshops_update_own on public.workshops for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists workshops_delete_own on public.workshops;
create policy workshops_delete_own on public.workshops for delete to authenticated using (owner_id = auth.uid());

drop policy if exists capabilities_select on public.workshop_capabilities;
create policy capabilities_select on public.workshop_capabilities for select to authenticated using (true);
drop policy if exists capabilities_write_own on public.workshop_capabilities;
create policy capabilities_write_own on public.workshop_capabilities for all to authenticated
  using (public.owns_workshop(workshop_id)) with check (public.owns_workshop(workshop_id));

-- Inventory is private to the owning workshop; customers see material summaries via matches/quotations.
drop policy if exists materials_owner_all on public.materials;
create policy materials_owner_all on public.materials for all to authenticated
  using (public.owns_workshop(workshop_id) or public.is_admin())
  with check (public.owns_workshop(workshop_id) and not is_demo);

drop policy if exists requests_select on public.requests;
create policy requests_select on public.requests for select to authenticated
  using (customer_id = auth.uid() or public.can_view_request(id));
drop policy if exists requests_insert_own on public.requests;
create policy requests_insert_own on public.requests for insert to authenticated
  with check (customer_id = auth.uid() and status = 'draft' and public.current_role_is('customer') and not is_demo);
drop policy if exists requests_update_own on public.requests;
create policy requests_update_own on public.requests for update to authenticated
  using (customer_id = auth.uid() and status in ('draft', 'open'))
  with check (customer_id = auth.uid());
drop policy if exists requests_delete_own_draft on public.requests;
create policy requests_delete_own_draft on public.requests for delete to authenticated
  using (customer_id = auth.uid() and status = 'draft');

-- Requirements may not change once any quotation exists, so quotations stay comparable.
create or replace function public.guard_request_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and exists (
       select 1 from public.quotations q where q.request_id = old.id and q.status in ('submitted', 'accepted')) then
    raise exception 'Requirements cannot be edited after quotations have been submitted' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists requests_guard_edit on public.requests;
create trigger requests_guard_edit before update on public.requests
  for each row execute function public.guard_request_edit();
revoke all on function public.guard_request_edit() from public, anon, authenticated;

drop policy if exists matches_select on public.request_matches;
create policy matches_select on public.request_matches for select to authenticated
  using (public.owns_workshop(workshop_id)
         or exists (select 1 from public.requests r where r.id = request_id and r.customer_id = auth.uid())
         or public.is_admin());

drop policy if exists quotations_select on public.quotations;
create policy quotations_select on public.quotations for select to authenticated
  using (public.can_view_quotation(id));
drop policy if exists quotation_materials_select on public.quotation_materials;
create policy quotation_materials_select on public.quotation_materials for select to authenticated
  using (public.can_view_quotation(quotation_id));

drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders for select to authenticated using (public.can_view_order(id));
drop policy if exists order_events_select on public.order_events;
create policy order_events_select on public.order_events for select to authenticated using (public.can_view_order(order_id));
drop policy if exists material_usage_select on public.material_usage;
create policy material_usage_select on public.material_usage for select to authenticated using (public.can_view_order(order_id));
drop policy if exists impact_select on public.impact_records;
create policy impact_select on public.impact_records for select to authenticated
  using (customer_id = auth.uid() or public.owns_workshop(workshop_id) or public.is_admin());
-- ai_requests_log: no client policies (service role only).

-- ---------------------------------------------------------------- storage: private reference images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('request-images', 'request-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists request_images_insert_own on storage.objects;
create policy request_images_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'request-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists request_images_select_own on storage.objects;
create policy request_images_select_own on storage.objects for select to authenticated
  using (bucket_id = 'request-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists request_images_delete_own on storage.objects;
create policy request_images_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'request-images' and (storage.foldername(name))[1] = auth.uid()::text);
