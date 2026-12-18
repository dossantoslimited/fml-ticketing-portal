-- Undoes 20261217000002_auth_helpers.sql. Run this before the core rollback.
drop function if exists public.use_backup_code(uuid, uuid);
drop function if exists public.replace_backup_codes(uuid, text[]);
