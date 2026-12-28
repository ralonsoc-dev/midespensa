-- Base de seguridad: nada es accesible por la API salvo lo que cada migración conceda.

create schema if not exists private;
revoke all on schema private from public;
-- Las políticas RLS llaman a funciones de este esquema, que no se publica en la API.
grant usage on schema private to authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
-- El permiso que PUBLIC recibe de serie es global: no basta con revocarlo por esquema.
alter default privileges revoke execute on functions from public;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
