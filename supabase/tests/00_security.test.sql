-- Se aplican a todas las tablas y funciones, también a las que se añadan después.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(4);

select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'todas las tablas públicas tienen RLS'
);

select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p', 'v', 'm')
       and has_table_privilege('anon', c.oid, 'select, insert, update, delete') $$,
  'anon no tiene permisos sobre tablas ni vistas'
);

select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', p.oid, 'execute')
       and not exists (
         select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') $$,
  'anon no puede ejecutar funciones públicas'
);

select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and p.prosecdef
       and not coalesce(p.proconfig, '{}') @> array['search_path=""']
       and not exists (
         select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') $$,
  'las funciones security definer fijan search_path'
);

select * from finish();
rollback;
