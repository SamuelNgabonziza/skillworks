-- Customers may cancel an accepted order until the artisan starts work.
create or replace function public._order_transition(p_order public.orders, p_to public.order_status, p_note text)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  if not (p_order.status::text || '>' || p_to::text = any (array[
      'pending_acceptance>accepted', 'pending_acceptance>rejected', 'pending_acceptance>cancelled',
      'accepted>cancelled', 'accepted>in_progress', 'in_progress>ready_for_confirmation',
      'ready_for_confirmation>completed'])) then
    raise exception 'Invalid order transition from % to %', p_order.status, p_to using errcode = 'P0001';
  end if;
  update public.orders
     set status = p_to, completed_at = case when p_to = 'completed' then now() else completed_at end
   where id = p_order.id
  returning * into o;
  insert into public.order_events (order_id, actor_id, from_status, to_status, note)
  values (o.id, auth.uid(), p_order.status, p_to, nullif(trim(p_note), ''));
  return o;
end $$;
revoke all on function public._order_transition(public.orders, public.order_status, text) from public, anon, authenticated;
