begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(36);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object(
      'sub', '00000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
grant execute on function pg_temp.login(text), pg_temp.logout() to public;
create temp table t (key text primary key, value uuid);
grant all on t to public;

-- Unidades y conversiones: los mismos casos que usa el frontend
\set fixture `cat unit-conversions.json`
select results_eq(
  'select code, dimension, to_base_factor::float8 from units order by code',
  format($q$ select u.code, u.dimension, u.factor::float8
    from jsonb_to_recordset(%L::jsonb -> 'units') as u (code text, dimension text, factor numeric)
    order by u.code $q$, :'fixture'),
  'las unidades coinciden con las del frontend');
select is(
    round(private.convert_quantity(c.quantity, c."from", c."to", c."unitWeight", c.density), 3),
    round(c.expected, 3),
    format('RN-08/RN-09: %s %s → %s', c.quantity, c."from", c."to"))
  from jsonb_to_recordset(:'fixture'::jsonb -> 'conversions') as c
    (quantity numeric, "from" text, "to" text, "unitWeight" numeric, density numeric, expected numeric);

-- 1 Ana (propietaria), 2 Bea (miembro), 3 Carla (ajena)
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000002', 'bea@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa'));
select pg_temp.logout();
insert into household_members select value, '00000000-0000-0000-0000-000000000002', 'member' from t;

select pg_temp.login('2');
select is((select count(*)::int from storage_locations), 3, 'RF-402: hay despensa, nevera y congelador');
select is((select count(*)::int from product_categories), 10, 'RF-102: hay categorías');
select cmp_ok((select count(*)::int from products), '>=', 80, 'RF-102: hay un catálogo inicial');
select is_empty('select name from products where category_id is null or default_location_id is null',
  'cada producto inicial tiene categoría y ubicación');
select results_eq('select name from products where not tracks_inventory', array['Agua del grifo'],
  'RF-407: el agua del grifo no controla existencias');

-- Un miembro gestiona el catálogo
insert into t select 'cat', id from product_categories where name = 'Otros';
select lives_ok($$ insert into products (household_id, name, category_id, base_unit_code, display_unit_code)
  select (select value from t where key = 'casa'), 'Tofu', (select value from t where key = 'cat'), 'g', 'g' $$,
  'RF-401: un miembro crea productos');
select throws_ok($$ insert into products (household_id, name, base_unit_code, display_unit_code)
  select value, ' TOFU ', 'g', 'g' from t where key = 'casa' $$, '23505', null,
  'no admite nombres repetidos aunque cambien las mayúsculas');
select lives_ok($$ update products set archived_at = now() where name = 'Tofu' $$, 'se archiva');
select lives_ok($$ insert into products (household_id, name, base_unit_code, display_unit_code)
  select value, 'Tofu', 'g', 'kg' from t where key = 'casa' $$,
  'el nombre de un producto archivado se puede reutilizar');
select throws_ok($$ update products set archived_at = null where name = 'Tofu' $$, '23505', null,
  'y entonces el archivado no se puede recuperar con ese nombre');
select throws_ok($$ update products set display_unit_code = 'l' where name = 'Sal' $$, '23514', null,
  'la unidad mostrada es de la misma magnitud');
select throws_ok($$ update products set min_stock = -1 where name = 'Sal' $$, '23514', null,
  'el mínimo no es negativo');
select throws_ok($$ update products set allergens = '{inventado}' where name = 'Sal' $$, '23514', null,
  'los alérgenos son los de la lista');
select throws_ok('delete from products', '42501', null, 'los productos no se borran');
select reorder_categories(array(select id from product_categories order by name desc));
select results_eq('select name from product_categories order by sort_order limit 2',
  array['Pescados', 'Panadería'], 'RF-603: el orden se guarda');

-- Una persona ajena no accede a nada
select pg_temp.login('3');
insert into t values ('ajena', create_household('Casa de Carla'));
select is((select count(distinct household_id)::int from products), 1, 'ajena: solo ve sus productos');
select is_empty($$ update products set name = 'x' where household_id = (select value from t where key = 'casa') returning id $$,
  'ajena: no edita productos');
select throws_ok($$ insert into products (household_id, name, base_unit_code, display_unit_code)
  select value, 'x', 'g', 'g' from t where key = 'casa' $$, '42501', null, 'ajena: no crea productos');
select throws_ok($$ insert into product_categories (household_id, name)
  select value, 'x' from t where key = 'casa' $$, '42501', null, 'ajena: no crea categorías');
select throws_ok($$ insert into storage_locations (household_id, name, kind)
  select value, 'x', 'other' from t where key = 'casa' $$, '42501', null, 'ajena: no crea ubicaciones');

select throws_ok($$ update products set category_id = (select value from t where key = 'cat')
  where name = 'Sal' $$, '23503', null, 'no se usa la categoría de otro hogar');
select throws_ok($$ insert into units values ('x', 'x', 'mass', 1) $$, '42501', null,
  'las unidades son de solo lectura');

-- El hogar se elimina con todo su contenido
select pg_temp.login('1');
select lives_ok($$ delete from households where id = (select value from t where key = 'casa') $$,
  'se elimina el hogar con su catálogo');

select * from finish();
rollback;
