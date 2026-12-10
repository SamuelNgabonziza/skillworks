-- Measured material in units other than the record's comparison unit, kept per unit without conversion:
-- [{unit, recovered_qty, new_qty}].
alter table public.impact_records add column if not exists other_units jsonb not null default '[]'::jsonb;

create or replace function public.fill_impact_other_units() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(jsonb_agg(jsonb_build_object('unit', unit, 'recovered_qty', recovered, 'new_qty', fresh) order by unit), '[]'::jsonb)
    into new.other_units
    from (select unit,
                 coalesce(sum(quantity_used) filter (where condition = 'recovered'), 0) as recovered,
                 coalesce(sum(quantity_used) filter (where condition = 'new'), 0) as fresh
            from public.material_usage
           where order_id = new.order_id and unit is distinct from new.unit
           group by unit) u;
  return new;
end $$;
revoke all on function public.fill_impact_other_units() from public, anon, authenticated;
drop trigger if exists impact_records_other_units on public.impact_records;
create trigger impact_records_other_units before insert on public.impact_records
  for each row execute function public.fill_impact_other_units();
