-- Inventory use recorded for an order cannot exceed what the accepted quotation reserved, so completion
-- can always consume it. Extra inventory requires a new quotation.
create or replace function public.record_material_usage(p_order_id uuid, p_items jsonb)
returns setof public.material_usage
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  m public.materials;
  item jsonb;
  v_qty numeric;
  v_reserved_here numeric;
  v_prov public.data_provenance;
begin
  o := public._artisan_order(p_order_id);
  if o.status not in ('accepted', 'in_progress') then
    raise exception 'Material usage can only be recorded while the order is accepted or in progress';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Record at least one material';
  end if;
  delete from public.material_usage where order_id = o.id;
  for item in select * from jsonb_array_elements(p_items) loop
    v_qty := (item ->> 'quantity_used')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Each material needs a positive quantity used'; end if;
    v_prov := coalesce(nullif(item ->> 'provenance', ''), 'measured')::public.data_provenance;
    if nullif(item ->> 'material_id', '') is not null then
      select * into m from public.materials where id = (item ->> 'material_id')::uuid and workshop_id = o.workshop_id;
      if not found then raise exception 'Material not found in your inventory'; end if;
      select coalesce(sum(quantity), 0) into v_reserved_here from public._order_reservations(o) where material_id = m.id;
      if v_qty > v_reserved_here then
        raise exception 'Recorded use of % (% %) exceeds the % % reserved for this order. Extra inventory needs a new quotation.',
          m.name, v_qty, m.unit, v_reserved_here, m.unit;
      end if;
      insert into public.material_usage (order_id, material_id, material_type, condition, unit, quantity_used, provenance, recorded_by)
      values (o.id, m.id, m.material_type, m.condition, m.unit, v_qty, v_prov, auth.uid());
    else
      insert into public.material_usage (order_id, material_id, material_type, condition, unit, quantity_used, provenance, recorded_by)
      values (o.id, null, item ->> 'material_type', coalesce(item ->> 'condition', 'new')::public.material_condition,
              (item ->> 'unit')::public.material_unit, v_qty, v_prov, auth.uid());
    end if;
  end loop;
  return query select * from public.material_usage where order_id = o.id order by created_at;
end $$;
