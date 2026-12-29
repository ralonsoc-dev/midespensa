begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(38);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object(
      'sub', '00000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create temp table t (key text primary key, value uuid);
grant all on t to public;
create function pg_temp.v(p_key text) returns uuid language sql as
  $$ select value from t where key = p_key $$;
/* El día de hoy en el hogar, más p_days. */
create function pg_temp.d(p_days int) returns date language sql as
  $$ select (now() at time zone 'Europe/Madrid')::date + p_days $$;
/* Planifica una receta y guarda el id con ese nombre. */
create function pg_temp.meal(p_key text, p_recipe text, p_day int, p_type text, p_servings int)
returns void language sql as $$
  insert into t values (p_key, gen_random_uuid());
  insert into public.meal_plan_entries (id, household_id, entry_date, meal_type, recipe_id, servings)
  values (pg_temp.v(p_key), pg_temp.v('casa'), pg_temp.d(p_day), p_type, pg_temp.v(p_recipe), p_servings);
$$;
/* Lo que falta: «clave:producto=cantidad». */
create function pg_temp.missing(p_from int, p_to int) returns text language sql as $$
  select string_agg(m.key || ':' || p.key || '=' || trim_scale(a.missing), ',' order by m.key, p.key)
  from public.meal_availability(pg_temp.v('casa'), pg_temp.d(p_from), pg_temp.d(p_to)) a
  join t m on m.value = a.entry_id join t p on p.value = a.product_id $$;
create function pg_temp.add(p_product text, p_quantity numeric, p_expires int) returns void language sql as $$
  select public.add_stock(gen_random_uuid(), pg_temp.v(p_product), p_quantity, 'g',
    p_expires_on => pg_temp.d(p_expires)) $$;
create function pg_temp.items(p_product text, p_quantity numeric) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'product_id', pg_temp.v(p_product), 'quantity', p_quantity, 'unit_code', 'g')) $$;
create function pg_temp.stock(p_product text) returns numeric language sql as $$
  select coalesce(sum(quantity), 0) from public.inventory_lots where product_id = pg_temp.v(p_product) $$;
grant execute on all functions in schema pg_temp to public;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('3');
insert into t values ('ajena', create_household('Casa de Carla'));
insert into t select 'ajeno', id from products where household_id = pg_temp.v('ajena') and name = 'Arroz';
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa')), ('asado', gen_random_uuid()),
  ('arroz_con', gen_random_uuid());
insert into t select case name when 'Pechuga de pollo' then 'pollo' when 'Arroz' then 'arroz'
    when 'Sal' then 'sal' when 'Agua del grifo' then 'agua' end, id
  from products where household_id = pg_temp.v('casa')
    and name in ('Pechuga de pollo', 'Arroz', 'Sal', 'Agua del grifo');
-- 100 g de pollo por ración
select save_recipe(pg_temp.v('casa'), pg_temp.v('asado'), jsonb_build_object('title', 'Asado', 'servings', 1,
  'ingredients', jsonb_build_array(
    jsonb_build_object('product_id', pg_temp.v('pollo'), 'quantity', 0.1, 'unit_code', 'kg'))));
-- Repite arroz, y lleva cosas que no cuentan
select save_recipe(pg_temp.v('casa'), pg_temp.v('arroz_con'), jsonb_build_object('title', 'Arroz', 'servings', 3,
  'ingredients', jsonb_build_array(
    jsonb_build_object('product_id', pg_temp.v('arroz'), 'quantity', 100, 'unit_code', 'g'),
    jsonb_build_object('product_id', pg_temp.v('arroz'), 'quantity', 100, 'unit_code', 'g'),
    jsonb_build_object('product_id', pg_temp.v('pollo'), 'quantity', 50, 'unit_code', 'g', 'is_optional', true),
    jsonb_build_object('product_id', pg_temp.v('agua'), 'quantity', 1, 'unit_code', 'l'),
    jsonb_build_object('product_id', pg_temp.v('sal')))));

-- El ejemplo del pollo del PRD: hoy es «lunes»
select pg_temp.add('pollo', 500, 2);
select pg_temp.meal('martes', 'asado', 1, 'lunch', 3);
select pg_temp.meal('jueves', 'asado', 3, 'lunch', 4);
select is(pg_temp.missing(0, 6), 'jueves:pollo=400,martes:pollo=0',
  'RN-15: lo que caduca el miércoles no cubre el jueves');
select is(pg_temp.missing(3, 6), 'jueves:pollo=400', 'RN-14: el martes cuenta aunque quede fuera del periodo');
select update_lot_details((select id from inventory_lots where product_id = pg_temp.v('pollo')), null, pg_temp.d(4));
select is(pg_temp.missing(0, 6), 'jueves:pollo=200,martes:pollo=0', 'si caduca el viernes faltan 200 g');
select is(pg_temp.missing(3, 6), 'jueves:pollo=200', 'y también empezando el jueves');

-- Orden y estados
select pg_temp.meal('desayuno', 'asado', 1, 'breakfast', 4);
select is(pg_temp.missing(1, 1), 'desayuno:pollo=0,martes:pollo=200', 'el desayuno gasta antes que la comida');
update meal_plan_entries set status = 'cancelled' where id = pg_temp.v('desayuno');
select is(pg_temp.missing(1, 1), 'martes:pollo=0', 'RN-16: las canceladas no gastan');
select pg_temp.meal('ayer', 'asado', -1, 'lunch', 5);
select is(pg_temp.missing(-3, 1), 'martes:pollo=0', 'RN-16: las pasadas sin confirmar no cuentan');
select pg_temp.meal('arrocito', 'arroz_con', 2, 'lunch', 2);
select is(pg_temp.missing(2, 2), 'arrocito:arroz=133.333',
  'RN-11: suma lo repetido, escala y omite opcional, al gusto y sin control');
select is((select sum(quantity) from inventory_lots), 500::numeric, 'RN-01: calcular no gasta');

-- Preparar (RF-306)
insert into t values ('k1', gen_random_uuid()), ('k2', gen_random_uuid()), ('k3', gen_random_uuid());
select throws_ok($$ select prepare_meal(gen_random_uuid(), pg_temp.v('martes'), pg_temp.items('pollo', 600)) $$,
  'insufficient_stock', 'si falta, no se prepara sin aceptarlo');
select is(pg_temp.stock('pollo'), 500::numeric, 'y no descuenta nada');
select is(prepare_meal(pg_temp.v('k1'), pg_temp.v('martes'), pg_temp.items('pollo', 350)), '{"missing": []}',
  'se prepara con la cantidad corregida');
select is(pg_temp.stock('pollo'), 150::numeric, 'RN-02: descuenta al confirmar');
select results_eq($$ select status, prepared_at is not null, prepared_by from meal_plan_entries
  where id = pg_temp.v('martes') $$,
  $$ values ('prepared', true, '00000000-0000-0000-0000-000000000001'::uuid) $$, 'queda preparada y firmada');
select results_eq($$ select type, quantity_delta, created_by from inventory_movements
  where meal_plan_entry_id = pg_temp.v('martes') $$,
  $$ values ('consumption', -350.000, '00000000-0000-0000-0000-000000000001'::uuid) $$,
  'RN-06: el movimiento recuerda la comida');
select prepare_meal(pg_temp.v('k1'), pg_temp.v('martes'), pg_temp.items('pollo', 350));
select is(pg_temp.stock('pollo'), 150::numeric, 'RN-23: reintentar no descuenta otra vez');
select throws_ok($$ select prepare_meal(gen_random_uuid(), pg_temp.v('martes'), pg_temp.items('pollo', 1)) $$,
  'meal_locked', 'RN-02: no se prepara dos veces');
select throws_ok($$ select prepare_meal(gen_random_uuid(), pg_temp.v('desayuno'), '[]') $$,
  'meal_locked', 'una cancelada no se prepara');
select is(prepare_meal(gen_random_uuid(), pg_temp.v('jueves'), pg_temp.items('pollo', 400), true) -> 'missing',
  jsonb_build_array(jsonb_build_object('product_id', pg_temp.v('pollo'), 'quantity', 250.000)),
  'aceptándolo, descuenta solo lo disponible');
select is(pg_temp.stock('pollo'), 0::numeric, 'RN-03: nunca queda negativo');

-- Deshacer (RF-307)
select is(revert_meal_preparation(pg_temp.v('k2'), pg_temp.v('martes')), '{"returned": 1}', 'se deshace');
select is(pg_temp.stock('pollo'), 350::numeric, 'vuelve la cantidad');
select is((select status from meal_plan_entries where id = pg_temp.v('martes')), 'planned', 'vuelve a planificada');
select revert_meal_preparation(pg_temp.v('k2'), pg_temp.v('martes'));
select is(pg_temp.stock('pollo'), 350::numeric, 'RN-23: reintentar no devuelve dos veces');
select throws_ok($$ select revert_meal_preparation(gen_random_uuid(), pg_temp.v('martes')) $$,
  'meal_not_prepared', 'solo se deshace lo preparado');
select is((select count(*)::int from inventory_movements where reverses_movement_id is not null
  and type = 'consumption' and quantity_delta = 350), 1, 'con un movimiento inverso del mismo tipo');
select prepare_meal(gen_random_uuid(), pg_temp.v('martes'), pg_temp.items('pollo', 100));
select revert_meal_preparation(gen_random_uuid(), pg_temp.v('martes'));
select is(pg_temp.stock('pollo'), 350::numeric, 'preparar y deshacer otra vez devuelve solo lo último');
select is((select count(*)::int from inventory_lots l where l.quantity <>
  (select sum(quantity_delta) from inventory_movements m where m.lot_id = l.id)), 0,
  'RN-07: cada lote cuadra con sus movimientos');
select lives_ok($$ delete from meal_plan_entries where id = pg_temp.v('martes') $$, 'una deshecha se puede quitar');
select is((select count(*)::int from inventory_movements where product_id = pg_temp.v('pollo')), 6,
  'RN-06: y el historial se conserva');

-- Caducidad al confirmar tarde
select pg_temp.add('arroz', 100, -1);
select pg_temp.add('arroz', 100, -2);
select throws_ok($$ select prepare_meal(gen_random_uuid(), pg_temp.v('arrocito'), pg_temp.items('arroz', 1)) $$,
  'insufficient_stock', 'RN-05: no usa lo caducado');
select is(prepare_meal(gen_random_uuid(), pg_temp.v('ayer'), pg_temp.items('arroz', 150), true)
  #>> '{missing,0,quantity}', '50.000', 'una comida de ayer usa lo que ayer aún valía');

-- Validaciones y permisos
select throws_ok($$ select prepare_meal(gen_random_uuid(), pg_temp.v('arrocito'), pg_temp.items('ajeno', 1)) $$,
  '42501', null, 'no descuenta productos de otro hogar');
select throws_ok($$ select prepare_meal(gen_random_uuid(), pg_temp.v('arrocito'), pg_temp.items('arroz', -1)) $$,
  'invalid_quantity', 'ni cantidades negativas');
select pg_temp.login('3');
select is_empty($$ select * from meal_availability(pg_temp.v('casa'), pg_temp.d(0), pg_temp.d(6)) $$,
  'una persona ajena no ve lo que falta');
select throws_ok($$ select prepare_meal(gen_random_uuid(), pg_temp.v('arrocito'), '[]') $$, '42501', null,
  'ni prepara comidas');
select throws_ok($$ select revert_meal_preparation(gen_random_uuid(), pg_temp.v('jueves')) $$, '42501', null,
  'ni las deshace');

select pg_temp.logout();
select lives_ok($$ delete from households where id = pg_temp.v('casa') $$, 'el hogar se borra con todo');

select * from finish();
rollback;
