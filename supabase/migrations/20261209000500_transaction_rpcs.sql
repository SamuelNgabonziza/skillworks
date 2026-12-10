-- Milestone B: the core transaction. All state changes on requests, quotations, orders,
-- inventory reservations, material usage and impact records go through these
-- security-definer functions, which validate ownership, state and inventory atomically.

-- Typical material use per product unit, declared by the workshop. Used by the matching
-- engine to estimate the quantity a request needs (quantity x material_per_unit).
alter table public.workshop_capabilities
  add column if not exists material_per_unit numeric(10,4) check (material_per_unit is null or material_per_unit > 0),
  add column if not exists material_unit public.material_unit;
alter table public.workshop_capabilities drop constraint if exists capabilities_material_unit_pair;
alter table public.workshop_capabilities add constraint capabilities_material_unit_pair
  check ((material_per_unit is null) = (material_unit is null));

-- ---------------------------------------------------------------- requests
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
  if r.deadline is not null and r.deadline < current_date then raise exception 'The deadline is in the past'; end if;
  update public.requests
     set status = 'open',
         requirements_confirmed_at = now(),
         ai_status = case when ai_status in ('not_requested', 'failed') then 'manual'::public.ai_status else ai_status end
   where id = p_request_id
  returning * into r;
  return r;
end $$;

create or replace function public.cancel_request(p_request_id uuid) returns public.requests
language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where id = p_request_id for update;
  if not found or r.customer_id is distinct from auth.uid() then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if r.status not in ('draft', 'open') then
    raise exception 'Requests with an active or completed order cannot be cancelled';
  end if;
  update public.quotations set status = 'rejected' where request_id = r.id and status = 'submitted';
  update public.requests set status = 'cancelled' where id = r.id returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------- quotations
create or replace function public.submit_quotation(
  p_request_id uuid,
  p_route public.fulfilment_route,
  p_total_price_ugx bigint,
  p_expected_completion_date date,
  p_valid_until date,
  p_method text,
  p_assumptions text,
  p_baseline_new_material_qty numeric,
  p_baseline_unit public.material_unit,
  p_materials jsonb
) returns public.quotations
language plpgsql security definer set search_path = '' as $$
declare
  w public.workshops;
  r public.requests;
  q public.quotations;
  m public.materials;
  item jsonb;
  v_qty numeric;
  v_lines integer := 0;
  v_recovered integer := 0;
begin
  select * into w from public.workshops where owner_id = auth.uid();
  if not found then raise exception 'Create your workshop profile before quoting' using errcode = '42501'; end if;

  select * into r from public.requests where id = p_request_id for update;
  if not found or not exists (
       select 1 from public.request_matches
        where request_id = p_request_id and workshop_id = w.id and eligible) then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if r.status <> 'open' then raise exception 'This request is no longer accepting quotations'; end if;
  if (r.request_type = 'repair') <> (p_route = 'repair') then
    raise exception 'The % route does not fit a % request', p_route, r.request_type;
  end if;
  if p_total_price_ugx is null or p_total_price_ugx <= 0 then raise exception 'Enter a total price in UGX'; end if;
  if r.budget_is_mandatory and r.budget_ugx is not null and p_total_price_ugx > r.budget_ugx then
    raise exception 'The price exceeds the customer''s mandatory budget of UGX %', r.budget_ugx;
  end if;
  if p_expected_completion_date is null or p_expected_completion_date < current_date then
    raise exception 'Expected completion must be today or later';
  end if;
  if r.deadline is not null and p_expected_completion_date > r.deadline then
    raise exception 'Expected completion is after the customer''s deadline (%)', r.deadline;
  end if;
  if p_valid_until is null or p_valid_until < current_date then raise exception 'Validity must be today or later'; end if;
  if p_materials is not null and jsonb_typeof(p_materials) <> 'array' then raise exception 'Materials must be a list'; end if;

  -- A new submission on the same route replaces the workshop's previous one.
  update public.quotations set status = 'withdrawn'
   where request_id = r.id and workshop_id = w.id and route = p_route and status = 'submitted';

  insert into public.quotations (request_id, workshop_id, route, total_price_ugx, expected_completion_date,
                                 method, assumptions, valid_until, baseline_new_material_qty, baseline_unit, is_demo)
  values (r.id, w.id, p_route, p_total_price_ugx, p_expected_completion_date, p_method, nullif(trim(p_assumptions), ''),
          p_valid_until, p_baseline_new_material_qty, p_baseline_unit, w.is_demo)
  returning * into q;

  for item in select * from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb)) loop
    v_lines := v_lines + 1;
    v_qty := (item ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Each material needs a positive quantity'; end if;
    if nullif(item ->> 'material_id', '') is not null then
      select * into m from public.materials where id = (item ->> 'material_id')::uuid and workshop_id = w.id;
      if not found then raise exception 'Material not found in your inventory'; end if;
      if not (r.product_category = any (m.suitable_for)) then
        raise exception '% is not marked as suitable for %', m.name, r.product_category;
      end if;
      if v_qty > m.quantity_available - m.quantity_reserved then
        raise exception 'Only % % of % is unreserved', m.quantity_available - m.quantity_reserved, m.unit, m.name;
      end if;
      insert into public.quotation_materials (quotation_id, material_id, material_type, condition, unit, quantity)
      values (q.id, m.id, m.material_type, m.condition, m.unit, v_qty);
      if m.condition = 'recovered' then v_recovered := v_recovered + 1; end if;
    else
      if coalesce(item ->> 'condition', 'new') <> 'new' then
        raise exception 'Recovered materials must come from your inventory';
      end if;
      insert into public.quotation_materials (quotation_id, material_id, material_type, condition, unit, quantity)
      values (q.id, null, item ->> 'material_type', 'new', (item ->> 'unit')::public.material_unit, v_qty);
    end if;
  end loop;

  if p_route = 'recovered_production' and v_recovered = 0 then
    raise exception 'A recovered-material quotation must use at least one recovered material from your inventory';
  end if;
  if p_route = 'new_production' and v_recovered > 0 then
    raise exception 'A new-material quotation cannot include recovered materials';
  end if;
  if p_route <> 'repair' and v_lines = 0 then raise exception 'List the materials this quotation will use'; end if;
  return q;
end $$;

create or replace function public.withdraw_quotation(p_quotation_id uuid) returns public.quotations
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotations;
begin
  update public.quotations set status = 'withdrawn'
   where id = p_quotation_id and status = 'submitted' and public.owns_workshop(workshop_id)
  returning * into q;
  if not found then raise exception 'Only your submitted quotations can be withdrawn'; end if;
  return q;
end $$;

-- ---------------------------------------------------------------- orders: internal helpers
create or replace function public._order_transition(p_order public.orders, p_to public.order_status, p_note text)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  if not (p_order.status::text || '>' || p_to::text = any (array[
      'pending_acceptance>accepted', 'pending_acceptance>rejected', 'pending_acceptance>cancelled',
      'accepted>in_progress', 'in_progress>ready_for_confirmation', 'ready_for_confirmation>completed'])) then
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

-- Quantity of each inventory material reserved by an order (from its immutable snapshot).
create or replace function public._order_reservations(p_order public.orders)
returns table (material_id uuid, quantity numeric)
language sql stable security definer set search_path = '' as $$
  select (x ->> 'material_id')::uuid, sum((x ->> 'quantity')::numeric)
    from jsonb_array_elements(p_order.quotation_snapshot -> 'materials') x
   where nullif(x ->> 'material_id', '') is not null
   group by 1
   order by 1;
$$;

create or replace function public._release_reservations(p_order public.orders) returns void
language plpgsql security definer set search_path = '' as $$
declare
  res record;
begin
  for res in select * from public._order_reservations(p_order) loop
    update public.materials set quantity_reserved = greatest(quantity_reserved - res.quantity, 0)
     where id = res.material_id;
  end loop;
end $$;

create or replace function public._artisan_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  select o2.* into o from public.orders o2 join public.workshops w on w.id = o2.workshop_id
   where o2.id = p_order_id and w.owner_id = auth.uid() for update of o2;
  if not found then raise exception 'Order not found' using errcode = '42501'; end if;
  return o;
end $$;

create or replace function public._customer_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id and customer_id = auth.uid() for update;
  if not found then raise exception 'Order not found' using errcode = '42501'; end if;
  return o;
end $$;

-- ---------------------------------------------------------------- acceptance (atomic)
create or replace function public.accept_quotation(p_quotation_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotations;
  r public.requests;
  o public.orders;
  res record;
  v_rate numeric;
begin
  select * into q from public.quotations where id = p_quotation_id;
  if not found then raise exception 'Quotation not found' using errcode = '42501'; end if;
  -- Locking the request serialises concurrent acceptances for the same request.
  select * into r from public.requests where id = q.request_id for update;
  if r.customer_id is distinct from auth.uid() then raise exception 'Quotation not found' using errcode = '42501'; end if;
  select * into q from public.quotations where id = p_quotation_id for update;
  if r.status <> 'open' then raise exception 'This request already has an active order'; end if;
  if q.status <> 'submitted' then raise exception 'This quotation is no longer available'; end if;
  if q.valid_until < current_date then raise exception 'This quotation expired on %', q.valid_until; end if;
  if r.budget_is_mandatory and r.budget_ugx is not null and q.total_price_ugx > r.budget_ugx then
    raise exception 'This quotation exceeds your mandatory budget';
  end if;

  select commission_rate into v_rate from public.platform_settings where id;
  insert into public.orders (request_id, quotation_id, customer_id, workshop_id, total_price_ugx, commission_rate,
                             quotation_snapshot, is_demo)
  values (r.id, q.id, r.customer_id, q.workshop_id, q.total_price_ugx, v_rate,
          jsonb_build_object(
            'quotation', to_jsonb(q),
            'materials', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.quotation_materials x
                                    where x.quotation_id = q.id), '[]'::jsonb)),
          r.is_demo)
  returning * into o;

  for res in select * from public._order_reservations(o) loop
    update public.materials set quantity_reserved = quantity_reserved + res.quantity
     where id = res.material_id and quantity_available - quantity_reserved >= res.quantity;
    if not found then
      raise exception 'The workshop no longer has enough of a quoted material in stock';
    end if;
  end loop;

  update public.quotations set status = 'accepted' where id = q.id;
  update public.requests set status = 'ordered' where id = r.id;
  insert into public.order_events (order_id, actor_id, from_status, to_status, note)
  values (o.id, auth.uid(), null, 'pending_acceptance', 'Quotation accepted by customer');
  return o;
end $$;

-- ---------------------------------------------------------------- artisan actions
create or replace function public.respond_to_order(p_order_id uuid, p_accept boolean, p_note text default null)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  o := public._artisan_order(p_order_id);
  if p_accept then
    return public._order_transition(o, 'accepted', p_note);
  end if;
  o := public._order_transition(o, 'rejected', p_note);
  perform public._release_reservations(o);
  update public.quotations set status = 'rejected' where id = o.quotation_id;
  update public.requests set status = 'open' where id = o.request_id;
  return o;
end $$;

create or replace function public.start_order(p_order_id uuid, p_note text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
begin
  return public._order_transition(public._artisan_order(p_order_id), 'in_progress', p_note);
end $$;

-- Replaces the order's recorded material usage. Items: [{material_id?, material_type, condition, unit,
-- quantity_used, provenance?}]. Inventory-linked items take type/condition/unit from the inventory row.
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
      if v_qty > m.quantity_available - m.quantity_reserved + v_reserved_here then
        raise exception 'Recorded use of % exceeds the stock available for this order', m.name;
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

create or replace function public.mark_order_ready(p_order_id uuid, p_note text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  o := public._artisan_order(p_order_id);
  if o.status = 'in_progress' and not exists (select 1 from public.material_usage where order_id = o.id) then
    raise exception 'Record the materials actually used before marking the order ready';
  end if;
  return public._order_transition(o, 'ready_for_confirmation', p_note);
end $$;

-- ---------------------------------------------------------------- customer actions
create or replace function public.cancel_order(p_order_id uuid, p_note text default null) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  o := public._order_transition(public._customer_order(p_order_id), 'cancelled', p_note);
  perform public._release_reservations(o);
  update public.quotations set status = 'rejected' where id = o.quotation_id;
  update public.requests set status = 'open' where id = o.request_id;
  return o;
end $$;

-- Completion: consumes measured inventory, releases reservations and records outcomes once.
create or replace function public.confirm_order_completion(p_order_id uuid) returns public.impact_records
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  r public.requests;
  u record;
  ir public.impact_records;
  v_q jsonb;
  v_route public.fulfilment_route;
  v_unit public.material_unit;
  v_new numeric;
  v_recovered numeric;
  v_baseline numeric;
  v_conv public.quotations;
  v_conv_price bigint;
  v_commission bigint;
  v_prov public.data_provenance;
begin
  o := public._order_transition(public._customer_order(p_order_id), 'completed', null);
  select * into r from public.requests where id = o.request_id for update;
  v_q := o.quotation_snapshot -> 'quotation';
  v_route := (v_q ->> 'route')::public.fulfilment_route;

  perform public._release_reservations(o);
  for u in select material_id, sum(quantity_used) qty from public.material_usage
            where order_id = o.id and material_id is not null group by material_id order by material_id loop
    update public.materials set quantity_available = quantity_available - u.qty
     where id = u.material_id and quantity_available - quantity_reserved >= u.qty;
    if not found then raise exception 'Recorded material use exceeds the workshop inventory'; end if;
  end loop;

  -- Comparison unit: the declared baseline unit, else the unit with the most recorded use.
  v_unit := coalesce((v_q ->> 'baseline_unit')::public.material_unit,
                     (select unit from public.material_usage where order_id = o.id
                       group by unit order by sum(quantity_used) desc limit 1));
  select coalesce(sum(quantity_used) filter (where condition = 'new'), 0),
         coalesce(sum(quantity_used) filter (where condition = 'recovered'), 0)
    into v_new, v_recovered
    from public.material_usage where order_id = o.id and unit = v_unit;

  -- Comparable conventional quotation: the same workshop's latest new-material quotation for this request.
  select * into v_conv from public.quotations
   where request_id = o.request_id and workshop_id = o.workshop_id and route = 'new_production'
     and status <> 'withdrawn' and id <> o.quotation_id
   order by created_at desc limit 1;

  v_baseline := (v_q ->> 'baseline_new_material_qty')::numeric;
  if v_baseline is null and v_conv.id is not null then
    select sum(quantity) into v_baseline from public.quotation_materials
     where quotation_id = v_conv.id and condition = 'new' and unit = v_unit;
  end if;
  v_conv_price := case when v_route <> 'new_production' then v_conv.total_price_ugx end;
  v_commission := round(o.total_price_ugx * o.commission_rate)::bigint;
  v_prov := case
    when exists (select 1 from public.material_usage where order_id = o.id and provenance = 'estimated') then 'estimated'
    when exists (select 1 from public.material_usage where order_id = o.id and provenance = 'declared') then 'declared'
    else 'measured' end;

  insert into public.impact_records (order_id, customer_id, workshop_id, request_type, route, order_value_ugx,
    commission_rate, commission_ugx, artisan_proceeds_ugx, comparable_conventional_price_ugx, customer_savings_ugx,
    unit, baseline_new_material_qty, actual_new_material_qty, recovered_material_qty,
    new_material_reduction_qty, new_material_reduction_pct, provenance, is_demo)
  values (o.id, o.customer_id, o.workshop_id, r.request_type, v_route, o.total_price_ugx,
    o.commission_rate, v_commission, o.total_price_ugx - v_commission, v_conv_price, v_conv_price - o.total_price_ugx,
    v_unit, v_baseline, v_new, v_recovered,
    v_baseline - v_new,
    case when v_baseline > 0 then round((v_baseline - v_new) / v_baseline * 100, 2) end,
    v_prov, o.is_demo)
  returning * into ir;

  update public.quotations set status = 'rejected' where request_id = o.request_id and status = 'submitted';
  update public.requests set status = 'completed' where id = o.request_id;
  return ir;
end $$;

-- ---------------------------------------------------------------- privileges
revoke all on function public._order_transition(public.orders, public.order_status, text),
  public._order_reservations(public.orders), public._release_reservations(public.orders),
  public._artisan_order(uuid), public._customer_order(uuid) from public, anon, authenticated;

revoke all on function public.confirm_request(uuid), public.cancel_request(uuid),
  public.submit_quotation(uuid, public.fulfilment_route, bigint, date, date, text, text, numeric, public.material_unit, jsonb),
  public.withdraw_quotation(uuid), public.accept_quotation(uuid), public.respond_to_order(uuid, boolean, text),
  public.start_order(uuid, text), public.record_material_usage(uuid, jsonb), public.mark_order_ready(uuid, text),
  public.cancel_order(uuid, text), public.confirm_order_completion(uuid) from public, anon;
grant execute on function public.confirm_request(uuid), public.cancel_request(uuid),
  public.submit_quotation(uuid, public.fulfilment_route, bigint, date, date, text, text, numeric, public.material_unit, jsonb),
  public.withdraw_quotation(uuid), public.accept_quotation(uuid), public.respond_to_order(uuid, boolean, text),
  public.start_order(uuid, text), public.record_material_usage(uuid, jsonb), public.mark_order_ready(uuid, text),
  public.cancel_order(uuid, text), public.confirm_order_completion(uuid) to authenticated;
