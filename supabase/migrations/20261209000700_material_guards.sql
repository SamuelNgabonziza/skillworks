-- Inventory that backs a live quotation or reservation cannot be deleted, and its identity
-- (type, condition, unit) cannot change, because snapshots and reservations refer to it.
create or replace function public.guard_material_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.quantity_reserved > 0 or exists (
       select 1 from public.quotation_materials qm join public.quotations q on q.id = qm.quotation_id
        where qm.material_id = old.id and q.status = 'submitted') then
    if tg_op = 'DELETE' then
      raise exception 'This material is reserved for an order or offered in a quotation and cannot be removed' using errcode = '42501';
    elsif (new.material_type, new.condition, new.unit) is distinct from (old.material_type, old.condition, old.unit) then
      raise exception 'Type, condition and unit cannot change while this material is reserved or quoted' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.guard_material_change() from public, anon, authenticated;
drop trigger if exists materials_guard_change on public.materials;
create trigger materials_guard_change before update or delete on public.materials
  for each row execute function public.guard_material_change();
