-- Recovered wood offered for furniture must be declared structurally suitable, matching the engine's rule.
create or replace function public._guard_furniture_structural_material() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_category public.product_category;
  m public.materials;
begin
  if new.material_id is null or new.condition <> 'recovered' then return new; end if;
  select r.product_category into v_category
    from public.quotations q join public.requests r on r.id = q.request_id
   where q.id = new.quotation_id;
  if v_category::text <> 'furniture' then return new; end if;
  select * into m from public.materials where id = new.material_id;
  if (m.material_type || ' ' || m.name) ~* '(^|[^a-z])(wood|wooden|timber|lumber|board|plywood)([^a-z]|$)'
     and not m.structural_suitable then
    raise exception '% is not marked as structurally suitable for furniture', m.name;
  end if;
  return new;
end $$;

revoke all on function public._guard_furniture_structural_material() from public, anon, authenticated;

drop trigger if exists quotation_materials_furniture_structural on public.quotation_materials;
create trigger quotation_materials_furniture_structural before insert or update on public.quotation_materials
  for each row execute function public._guard_furniture_structural_material();
