-- Hardening from PR review: privileged columns are not client-writable and the
-- request edit guard applies regardless of the trigger function's owner.

-- Block requirement changes once a live quotation exists. The previous version checked
-- current_user, which is the function owner inside a security-definer function.
create or replace function public.guard_request_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (to_jsonb(new) - array['status', 'updated_at']) is distinct from (to_jsonb(old) - array['status', 'updated_at'])
     and exists (select 1 from public.quotations q
                 where q.request_id = old.id and q.status in ('submitted', 'accepted')) then
    raise exception 'Requirements cannot be edited after quotations have been submitted' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.guard_request_edit() from public, anon, authenticated;

-- quantity_reserved changes only through reservation RPCs; is_demo only via service role.
revoke insert, update on public.materials from authenticated;
grant insert (workshop_id, name, material_type, condition, unit, quantity_available, quality_grade, colour,
  suitable_for, provenance, notes) on public.materials to authenticated;
grant update (name, material_type, condition, unit, quantity_available, quality_grade, colour,
  suitable_for, provenance, notes) on public.materials to authenticated;

revoke insert, update on public.workshops from authenticated;
grant insert (owner_id, name, description, location_district, location_detail, offers_delivery,
  is_accepting_orders) on public.workshops to authenticated;
grant update (name, description, location_district, location_detail, offers_delivery,
  is_accepting_orders) on public.workshops to authenticated;

-- AI evidence (ai_status, ai_model, ai_extraction) is written only by the server-side extraction function.
revoke insert, update on public.requests from authenticated;
grant insert (customer_id, request_type, title, raw_description, product_category, product, quantity, dimensions,
  colour, intended_use, required_materials, material_preference, budget_ugx, budget_is_mandatory, deadline,
  special_requirements, missing_information, image_observations, reference_image_path, location_district)
  on public.requests to authenticated;
grant update (request_type, title, raw_description, product_category, product, quantity, dimensions, colour,
  intended_use, required_materials, material_preference, budget_ugx, budget_is_mandatory, deadline,
  special_requirements, missing_information, image_observations, reference_image_path, location_district)
  on public.requests to authenticated;
