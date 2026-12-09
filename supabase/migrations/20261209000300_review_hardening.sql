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
