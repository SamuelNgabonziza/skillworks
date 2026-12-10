-- Repairs may need no material; production orders must record measured use before they are ready.
create or replace function public.mark_order_ready(p_order_id uuid, p_note text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  o := public._artisan_order(p_order_id);
  if o.status = 'in_progress'
     and (o.quotation_snapshot -> 'quotation' ->> 'route') <> 'repair'
     and not exists (select 1 from public.material_usage where order_id = o.id) then
    raise exception 'Record the materials actually used before marking the order ready';
  end if;
  return public._order_transition(o, 'ready_for_confirmation', p_note);
end $$;
