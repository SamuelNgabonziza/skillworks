alter table public.impact_records
  add column if not exists material_totals jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.impact_records'::regclass
       and conname = 'impact_records_material_totals_array'
  ) then
    alter table public.impact_records
      add constraint impact_records_material_totals_array
      check (jsonb_typeof(material_totals) = 'array');
  end if;
end $$;

with usage_by_unit as (
  select order_id, unit,
         coalesce(sum(quantity_used) filter (where condition = 'new'), 0) as new_qty,
         coalesce(sum(quantity_used) filter (where condition = 'recovered'), 0) as recovered_qty
    from public.material_usage
   group by order_id, unit
), totals as (
  select i.id,
         jsonb_agg(jsonb_build_object(
           'unit', u.unit,
           'new_qty', u.new_qty,
           'recovered_qty', u.recovered_qty,
           'baseline_new_qty', case when i.unit = u.unit then i.baseline_new_material_qty end,
           'reduction_qty', case when i.unit = u.unit then i.new_material_reduction_qty end,
           'reduction_pct', case when i.unit = u.unit then i.new_material_reduction_pct end
         ) order by u.unit) as material_totals
    from public.impact_records i
    join usage_by_unit u on u.order_id = i.order_id
   group by i.id
)
update public.impact_records i
   set material_totals = t.material_totals
  from totals t
 where i.id = t.id
   and i.material_totals = '[]'::jsonb;

create or replace function public.record_material_usage(p_order_id uuid, p_items jsonb)
returns setof public.material_usage
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  m public.materials;
  item jsonb;
  requested record;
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

  for requested in
    select (x.value ->> 'material_id')::uuid as material_id,
           sum((x.value ->> 'quantity_used')::numeric) as quantity_used
      from jsonb_array_elements(p_items) as x(value)
     where nullif(x.value ->> 'material_id', '') is not null
     group by 1
  loop
    select * into m
      from public.materials
     where id = requested.material_id and workshop_id = o.workshop_id;
    if not found then raise exception 'Material not found in your inventory'; end if;

    select coalesce(sum(res.quantity), 0) into v_reserved_here
      from public._order_reservations(o) res
     where res.material_id = m.id;
    if requested.quantity_used > v_reserved_here then
      raise exception 'Recorded use of % (% %) exceeds the % % reserved for this order',
        m.name, requested.quantity_used, m.unit, v_reserved_here, m.unit;
    end if;
  end loop;

  delete from public.material_usage where order_id = o.id;
  for item in select * from jsonb_array_elements(p_items) loop
    v_qty := (item ->> 'quantity_used')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Each material needs a positive quantity used'; end if;
    v_prov := coalesce(nullif(item ->> 'provenance', ''), 'measured')::public.data_provenance;
    if nullif(item ->> 'material_id', '') is not null then
      select * into m from public.materials where id = (item ->> 'material_id')::uuid and workshop_id = o.workshop_id;
      if not found then raise exception 'Material not found in your inventory'; end if;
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

create or replace function public.confirm_order_completion(p_order_id uuid) returns public.impact_records
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  r public.requests;
  u record;
  unit_totals record;
  ir public.impact_records;
  v_q jsonb;
  v_route public.fulfilment_route;
  v_unit public.material_unit;
  v_baseline_unit public.material_unit;
  v_unit_baseline numeric;
  v_baseline numeric;
  v_new numeric;
  v_recovered numeric;
  v_material_totals jsonb := '[]'::jsonb;
  v_conv public.quotations;
  v_conv_price bigint;
  v_commission bigint;
  v_prov public.data_provenance;
begin
  o := public._order_transition(public._customer_order(p_order_id), 'completed', null);
  select * into r from public.requests where id = o.request_id for update;
  v_q := o.quotation_snapshot -> 'quotation';
  v_route := (v_q ->> 'route')::public.fulfilment_route;
  v_baseline_unit := nullif(v_q ->> 'baseline_unit', '')::public.material_unit;

  perform public._release_reservations(o);
  for u in select material_id, sum(quantity_used) qty from public.material_usage
            where order_id = o.id and material_id is not null group by material_id order by material_id loop
    update public.materials set quantity_available = quantity_available - u.qty
     where id = u.material_id and quantity_available - quantity_reserved >= u.qty;
    if not found then raise exception 'Recorded material use exceeds the workshop inventory'; end if;
  end loop;

  v_unit := coalesce(v_baseline_unit,
                     (select unit from public.material_usage where order_id = o.id
                       group by unit order by sum(quantity_used) desc limit 1));

  select coalesce(sum(quantity_used) filter (where condition = 'new'), 0),
         coalesce(sum(quantity_used) filter (where condition = 'recovered'), 0)
    into v_new, v_recovered
    from public.material_usage where order_id = o.id and unit = v_unit;

  select * into v_conv from public.quotations
   where request_id = o.request_id and workshop_id = o.workshop_id and route = 'new_production'
     and status <> 'withdrawn' and id <> o.quotation_id
   order by created_at desc limit 1;

  if v_baseline_unit = v_unit then
    v_baseline := (v_q ->> 'baseline_new_material_qty')::numeric;
  end if;
  if v_baseline is null and v_conv.id is not null then
    select sum(quantity) into v_baseline from public.quotation_materials
     where quotation_id = v_conv.id and condition = 'new' and unit = v_unit;
  end if;

  for unit_totals in
    select unit,
           coalesce(sum(quantity_used) filter (where condition = 'new'), 0) as new_qty,
           coalesce(sum(quantity_used) filter (where condition = 'recovered'), 0) as recovered_qty
      from public.material_usage
     where order_id = o.id
     group by unit
     order by unit
  loop
    v_unit_baseline := null;
    if nullif(v_q ->> 'baseline_unit', '')::public.material_unit = unit_totals.unit then
      v_unit_baseline := (v_q ->> 'baseline_new_material_qty')::numeric;
    end if;
    if v_unit_baseline is null and v_conv.id is not null then
      select sum(quantity) into v_unit_baseline from public.quotation_materials
       where quotation_id = v_conv.id and condition = 'new' and unit = unit_totals.unit;
    end if;
    v_material_totals := v_material_totals || jsonb_build_array(jsonb_build_object(
      'unit', unit_totals.unit,
      'new_qty', unit_totals.new_qty,
      'recovered_qty', unit_totals.recovered_qty,
      'baseline_new_qty', v_unit_baseline,
      'reduction_qty', case when v_unit_baseline is not null then v_unit_baseline - unit_totals.new_qty end,
      'reduction_pct', case when v_unit_baseline > 0 then round((v_unit_baseline - unit_totals.new_qty) / v_unit_baseline * 100, 2) end
    ));
  end loop;

  v_conv_price := case when v_route <> 'new_production' then v_conv.total_price_ugx end;
  v_commission := round(o.total_price_ugx * o.commission_rate)::bigint;
  v_prov := case
    when exists (select 1 from public.material_usage where order_id = o.id and provenance = 'estimated') then 'estimated'
    when exists (select 1 from public.material_usage where order_id = o.id and provenance = 'declared') then 'declared'
    else 'measured' end;

  insert into public.impact_records (order_id, customer_id, workshop_id, request_type, route, order_value_ugx,
    commission_rate, commission_ugx, artisan_proceeds_ugx, comparable_conventional_price_ugx, customer_savings_ugx,
    unit, baseline_new_material_qty, actual_new_material_qty, recovered_material_qty,
    new_material_reduction_qty, new_material_reduction_pct, provenance, is_demo, material_totals)
  values (o.id, o.customer_id, o.workshop_id, r.request_type, v_route, o.total_price_ugx,
    o.commission_rate, v_commission, o.total_price_ugx - v_commission, v_conv_price, v_conv_price - o.total_price_ugx,
    v_unit, v_baseline, v_new, v_recovered,
    v_baseline - v_new,
    case when v_baseline > 0 then round((v_baseline - v_new) / v_baseline * 100, 2) end,
    v_prov, o.is_demo, v_material_totals)
  returning * into ir;

  update public.quotations set status = 'rejected' where request_id = o.request_id and status = 'submitted';
  update public.requests set status = 'completed' where id = o.request_id;
  return ir;
end $$;
