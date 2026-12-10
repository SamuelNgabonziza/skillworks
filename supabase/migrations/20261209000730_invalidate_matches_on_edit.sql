-- Editing an open request's requirements discards its preliminary matches, so workshops matched
-- against the old requirements cannot quote until matching runs again.
create or replace function public.guard_request_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (to_jsonb(new) - array['status', 'updated_at', 'ai_status', 'ai_model', 'ai_extraction'])
       is distinct from (to_jsonb(old) - array['status', 'updated_at', 'ai_status', 'ai_model', 'ai_extraction']) then
    if exists (select 1 from public.quotations q
                where q.request_id = old.id and q.status in ('submitted', 'accepted')) then
      raise exception 'Requirements cannot be edited after quotations have been submitted' using errcode = '42501';
    end if;
    if old.status = 'open' then
      delete from public.request_matches where request_id = old.id;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_request_edit() from public, anon, authenticated;
