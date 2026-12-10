-- Add furniture to the existing circular-commerce workflows without changing existing categories.
alter type public.product_category add value if not exists 'furniture';

alter table public.requests
  add column if not exists existing_item_available boolean not null default false,
  add column if not exists required_specialties text[] not null default '{}'::text[];

-- Previously confirmed repair transactions are evidence that an item existed. Open requests
-- still require the customer to confirm availability before a new match can be created.
update public.requests
   set existing_item_available = true
 where request_type = 'repair'
   and status in ('ordered', 'completed')
   and not existing_item_available;

alter table public.workshop_capabilities
  add column if not exists specialties text[] not null default '{}'::text[],
  add column if not exists max_length_cm numeric(8,2),
  add column if not exists max_width_cm numeric(8,2),
  add column if not exists max_height_cm numeric(8,2);

do $$ begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.workshop_capabilities'::regclass
       and conname = 'capabilities_furniture_dimensions_valid'
  ) then
    alter table public.workshop_capabilities
      add constraint capabilities_furniture_dimensions_valid
      check (
        (max_length_cm is null and max_width_cm is null and max_height_cm is null)
        or (
          max_length_cm is not null and max_width_cm is not null and max_height_cm is not null
          and max_length_cm > 0 and max_width_cm > 0 and max_height_cm > 0
        )
      );
  end if;
end $$;

alter table public.materials
  add column if not exists structural_suitable boolean not null default false;

alter table public.impact_records
  add column if not exists product_category public.product_category,
  add column if not exists material_breakdown jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.impact_records'::regclass
       and conname = 'impact_records_material_breakdown_array'
  ) then
    alter table public.impact_records
      add constraint impact_records_material_breakdown_array
      check (jsonb_typeof(material_breakdown) = 'array');
  end if;
end $$;

update public.impact_records i
   set product_category = r.product_category
  from public.orders o
  join public.requests r on r.id = o.request_id
 where i.order_id = o.id
   and i.product_category is null;

with order_context as (
  select i.id as impact_id,
         i.order_id,
         o.request_id,
         o.workshop_id,
         o.quotation_id,
         o.quotation_snapshot -> 'quotation' as selected_quote,
         nullif(o.quotation_snapshot -> 'quotation' ->> 'baseline_unit', '')::public.material_unit as baseline_unit,
         nullif(o.quotation_snapshot -> 'quotation' ->> 'baseline_new_material_qty', '')::numeric as scalar_baseline,
         conventional.id as conventional_quote_id
    from public.impact_records i
    join public.orders o on o.id = i.order_id
    left join lateral (
      select q.id
        from public.quotations q
       where q.request_id = o.request_id
         and q.workshop_id = o.workshop_id
         and q.route = 'new_production'
         and q.status <> 'withdrawn'
         and q.id <> o.quotation_id
       order by q.created_at desc
       limit 1
    ) conventional on true
), actual_by_type as (
  select order_id,
         material_type,
         unit,
         coalesce(sum(quantity_used) filter (where condition = 'new'), 0) as new_qty,
         coalesce(sum(quantity_used) filter (where condition = 'recovered'), 0) as recovered_qty
    from public.material_usage
   group by order_id, material_type, unit
), type_counts as (
  select order_id, unit, count(*) as material_type_count
    from actual_by_type
   group by order_id, unit
), comparable_by_type as (
  select c.impact_id,
         c.order_id,
         a.material_type,
         a.unit,
         a.new_qty,
         a.recovered_qty,
         case
           when c.conventional_quote_id is not null then (
             select sum(qm.quantity)
               from public.quotation_materials qm
              where qm.quotation_id = c.conventional_quote_id
                and qm.condition = 'new'
                and qm.material_type = a.material_type
                and qm.unit = a.unit
           )
           when tc.material_type_count = 1 and c.baseline_unit = a.unit then c.scalar_baseline
           else null
         end as baseline_new_qty
    from order_context c
    join actual_by_type a on a.order_id = c.order_id
    join type_counts tc on tc.order_id = a.order_id and tc.unit = a.unit
), compared as (
  select impact_id, order_id, material_type, unit, new_qty, recovered_qty, baseline_new_qty,
         case when baseline_new_qty is not null then baseline_new_qty - new_qty end as reduction_qty
    from comparable_by_type
), material_breakdowns as (
  select impact_id, order_id,
         jsonb_agg(jsonb_build_object(
           'material_type', material_type,
           'unit', unit,
           'new_qty', new_qty,
           'recovered_qty', recovered_qty,
           'baseline_new_qty', baseline_new_qty,
           'reduction_qty', reduction_qty,
           'reduction_pct', case when baseline_new_qty > 0 then round(reduction_qty / baseline_new_qty * 100, 2) end
         ) order by unit, material_type) as material_breakdown
    from compared
   group by impact_id, order_id
), unit_totals as (
  select impact_id,
         order_id,
         unit,
         sum(new_qty) as new_qty,
         sum(recovered_qty) as recovered_qty,
         count(*) as material_type_count,
         count(baseline_new_qty) as comparable_type_count,
         sum(baseline_new_qty) as baseline_new_qty,
         sum(reduction_qty) as reduction_qty
    from compared
   group by impact_id, order_id, unit
), unit_breakdowns as (
  select impact_id, order_id,
         jsonb_agg(jsonb_build_object(
           'unit', unit,
           'new_qty', new_qty,
           'recovered_qty', recovered_qty,
           'baseline_new_qty', case when material_type_count = comparable_type_count then baseline_new_qty end,
           'reduction_qty', case when material_type_count = comparable_type_count then reduction_qty end,
           'reduction_pct', case
             when material_type_count = comparable_type_count and baseline_new_qty > 0
             then round(reduction_qty / baseline_new_qty * 100, 2)
           end
         ) order by unit) as material_totals
    from unit_totals
   group by impact_id, order_id
)
update public.impact_records i
   set material_breakdown = coalesce(m.material_breakdown, '[]'::jsonb),
       material_totals = coalesce(u.material_totals, i.material_totals)
  from public.orders o
  left join material_breakdowns m on m.order_id = o.id
  left join unit_breakdowns u on u.order_id = o.id
 where i.order_id = o.id;

-- Keep quantity_reserved, AI evidence, and other privileged columns inaccessible to clients.
revoke insert, update on public.materials from authenticated;
grant insert (workshop_id, name, material_type, condition, unit, quantity_available, quality_grade, colour,
  suitable_for, provenance, notes, structural_suitable) on public.materials to authenticated;
grant update (name, material_type, condition, unit, quantity_available, quality_grade, colour,
  suitable_for, provenance, notes, structural_suitable) on public.materials to authenticated;

revoke insert, update on public.requests from authenticated;
grant insert (customer_id, request_type, title, raw_description, product_category, product, quantity, dimensions,
  colour, intended_use, required_materials, required_specialties, existing_item_available,
  material_preference, budget_ugx, budget_is_mandatory, deadline, special_requirements, missing_information,
  image_observations, reference_image_path, location_district)
  on public.requests to authenticated;
grant update (request_type, title, raw_description, product_category, product, quantity, dimensions, colour,
  intended_use, required_materials, required_specialties, existing_item_available, material_preference,
  budget_ugx, budget_is_mandatory, deadline, special_requirements, missing_information, image_observations,
  reference_image_path, location_district)
  on public.requests to authenticated;

create or replace function public.confirm_request(p_request_id uuid) returns public.requests
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request_id for update;
  if not found or r.customer_id is distinct from auth.uid() then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if r.status not in ('draft', 'open') then
    raise exception 'Only draft or open requests can be confirmed';
  end if;
  if r.product_category is null then raise exception 'Choose a product category before confirming'; end if;
  if r.quantity is null then raise exception 'Enter a quantity before confirming'; end if;
  if r.request_type = 'repair' and r.product_category::text = 'furniture' and not r.existing_item_available then
    raise exception 'Confirm that the existing item is available before requesting a repair';
  end if;
  if r.deadline is not null and r.deadline < current_date then raise exception 'The deadline is in the past'; end if;
  update public.requests
     set status = 'open',
         requirements_confirmed_at = now(),
         ai_status = case when ai_status in ('not_requested', 'failed') then 'manual'::public.ai_status else ai_status end
   where id = p_request_id
  returning * into r;
  return r;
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
  v_material_breakdown jsonb := '[]'::jsonb;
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

  with actual_by_type as (
    select material_type,
           unit,
           coalesce(sum(quantity_used) filter (where condition = 'new'), 0) as new_qty,
           coalesce(sum(quantity_used) filter (where condition = 'recovered'), 0) as recovered_qty
      from public.material_usage
     where order_id = o.id
     group by material_type, unit
  ), type_counts as (
    select unit, count(*) as material_type_count
      from actual_by_type
     group by unit
  ), compared as (
    select a.material_type,
           a.unit,
           a.new_qty,
           a.recovered_qty,
           case
             when v_conv.id is not null then (
               select sum(qm.quantity)
                 from public.quotation_materials qm
                where qm.quotation_id = v_conv.id
                  and qm.condition = 'new'
                  and qm.material_type = a.material_type
                  and qm.unit = a.unit
             )
             when tc.material_type_count = 1 and v_baseline_unit = a.unit
               then nullif(v_q ->> 'baseline_new_material_qty', '')::numeric
             else null
           end as baseline_new_qty
      from actual_by_type a
      join type_counts tc on tc.unit = a.unit
  ), reduced as (
    select material_type, unit, new_qty, recovered_qty, baseline_new_qty,
           case when baseline_new_qty is not null then baseline_new_qty - new_qty end as reduction_qty
      from compared
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'material_type', material_type,
           'unit', unit,
           'new_qty', new_qty,
           'recovered_qty', recovered_qty,
           'baseline_new_qty', baseline_new_qty,
           'reduction_qty', reduction_qty,
           'reduction_pct', case when baseline_new_qty > 0 then round(reduction_qty / baseline_new_qty * 100, 2) end
         ) order by unit, material_type), '[]'::jsonb)
    into v_material_breakdown
    from reduced;

  for unit_totals in
    select unit, sum(new_qty) as new_qty, sum(recovered_qty) as recovered_qty,
           count(*) as material_type_count, count(baseline_new_qty) as comparable_type_count,
           sum(baseline_new_qty) as baseline_new_qty, sum(reduction_qty) as reduction_qty
      from jsonb_to_recordset(v_material_breakdown) as breakdown(
        material_type text,
        unit public.material_unit,
        new_qty numeric,
        recovered_qty numeric,
        baseline_new_qty numeric,
        reduction_qty numeric,
        reduction_pct numeric
      )
     group by unit
     order by unit
  loop
    v_unit_baseline := null;
    if unit_totals.material_type_count = unit_totals.comparable_type_count then
      v_unit_baseline := unit_totals.baseline_new_qty;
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

  v_baseline := null;
  select nullif(value ->> 'baseline_new_qty', '')::numeric into v_baseline
    from jsonb_array_elements(v_material_totals) as totals(value)
   where value ->> 'unit' = v_unit::text;

  v_conv_price := case when v_route <> 'new_production' then v_conv.total_price_ugx end;
  v_commission := round(o.total_price_ugx * o.commission_rate)::bigint;
  v_prov := case
    when exists (select 1 from public.material_usage where order_id = o.id and provenance = 'estimated') then 'estimated'
    when exists (select 1 from public.material_usage where order_id = o.id and provenance = 'declared') then 'declared'
    else 'measured' end;

  insert into public.impact_records (order_id, customer_id, workshop_id, request_type, product_category, route, order_value_ugx,
    commission_rate, commission_ugx, artisan_proceeds_ugx, comparable_conventional_price_ugx, customer_savings_ugx,
    unit, baseline_new_material_qty, actual_new_material_qty, recovered_material_qty,
    new_material_reduction_qty, new_material_reduction_pct, provenance, is_demo, material_totals, material_breakdown)
  values (o.id, o.customer_id, o.workshop_id, r.request_type, r.product_category, v_route, o.total_price_ugx,
    o.commission_rate, v_commission, o.total_price_ugx - v_commission, v_conv_price, v_conv_price - o.total_price_ugx,
    v_unit, v_baseline, v_new, v_recovered,
    v_baseline - v_new,
    case when v_baseline > 0 then round((v_baseline - v_new) / v_baseline * 100, 2) end,
    v_prov, o.is_demo, v_material_totals, v_material_breakdown)
  returning * into ir;

  update public.quotations set status = 'rejected' where request_id = o.request_id and status = 'submitted';
  update public.requests set status = 'completed' where id = o.request_id;
  return ir;
end $$;
