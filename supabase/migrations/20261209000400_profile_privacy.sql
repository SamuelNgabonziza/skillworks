-- Counterparties see each other's display name only. Full profile rows (including phone)
-- are readable by their owner (and admins); names are served by get_display_names().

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
    where (w.owner_id = auth.uid() and r.customer_id = p_profile_id)
       or (r.customer_id = auth.uid() and w.owner_id = p_profile_id)
  ) or exists (
    select 1 from public.request_matches m
    join public.requests r on r.id = m.request_id
    join public.workshops w on w.id = m.workshop_id
    where m.eligible and r.status <> 'draft' and w.owner_id = auth.uid() and r.customer_id = p_profile_id
  );
$$;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

create or replace function public.get_display_names(p_ids uuid[])
returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name from public.profiles p
  where p.id = any(p_ids)
    and (p.id = auth.uid() or public.shares_order_with(p.id) or public.is_admin());
$$;
revoke all on function public.get_display_names(uuid[]) from public, anon;
grant execute on function public.get_display_names(uuid[]) to authenticated;
