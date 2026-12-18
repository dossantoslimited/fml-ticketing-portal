-- Slice 2, part 2: database helpers for sign-in that must happen all-or-nothing.
-- Rollback: supabase/rollback/20261217000002_auth_helpers.down.sql

-- Replaces a person's backup codes in one transaction:
-- either the old codes are gone and all new ones are saved, or nothing changes.
create or replace function public.replace_backup_codes(p_user_id uuid, p_code_hashes text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Refuse an empty or oversized set, so a bug can never leave someone with no codes.
  if coalesce(array_length(p_code_hashes, 1), 0) not between 1 and 20 then
    raise exception 'Expected between 1 and 20 backup codes';
  end if;

  -- Remove every old code, used or not.
  delete from public.backup_codes where user_id = p_user_id;

  -- Save the new hashes.
  insert into public.backup_codes (user_id, code_hash)
  select p_user_id, h from unnest(p_code_hashes) as h;
end
$$;

-- Marks one code as used, only if it is still unused. Returns true when this call used it,
-- so two simultaneous attempts with the same code cannot both succeed.
create or replace function public.use_backup_code(p_code_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with used as (
    update public.backup_codes
       set used_at = now()
     where id = p_code_id and user_id = p_user_id and used_at is null
    returning id
  )
  select exists (select 1 from used)
$$;

-- Only the server's secret key may call these.
revoke execute on function public.replace_backup_codes(uuid, text[]), public.use_backup_code(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.replace_backup_codes(uuid, text[]), public.use_backup_code(uuid, uuid)
  to service_role;
