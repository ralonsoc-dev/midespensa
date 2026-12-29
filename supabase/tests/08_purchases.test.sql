begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(38);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object(
      'sub', '00000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text, true);
$$;
create temp table t (key text primary key, value uuid);
grant all on t to public;
create function pg_temp.v(p_key text) returns uuid language sql as
  $$ select value from t where key = p_key $$;
create function pg_temp.d(p_days int) returns date language sql as
  $$ select (now() at time zone 'Europe/Madrid')::date + p_days $$;
/* Añade una línea y guarda su id con el mismo nombre. */
create function pg_temp.line(p_key text, p_product text) returns void language sql as $$
  insert into t values (p_key, gen_random_uuid());
  insert into public.shopping_list_items (id, household_id, shopping_list_id, product_id, description)
  values (pg_temp.v(p_key), pg_temp.v('casa'), pg_temp.v('lista'), pg_temp.v(p_product),
    case when p_product is null then p_key end) $$;
create function pg_temp.item(p_key text, p_quantity numeric, p_unit text, p_price numeric default null,
  p_expires int default null) returns jsonb language sql as $$
  select jsonb_build_object('item_id', pg_temp.v(p_key), 'quantity', p_quantity, 'unit_code', p_unit,
    'line_total', p_price, 'expires_on', pg_temp.d(p_expires), 'location_id', pg_temp.v('nevera')) $$;
create function pg_temp.buy(p_items jsonb, p_total numeric default 10, p_key uuid default gen_random_uuid(),
  p_day int default 0) returns uuid language sql as $$
  select (public.confirm_purchase(p_key, pg_temp.v('lista'), ' Súper ', pg_temp.d(p_day), p_total, p_items)
    ->> 'purchase_id')::uuid $$;
grant execute on all functions in schema pg_temp to public;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('3');
insert into t values ('ajena', create_household('Casa de Carla')), ('lista ajena', gen_random_uuid());
insert into shopping_lists (id, household_id, name) values (pg_temp.v('lista ajena'), pg_temp.v('ajena'), 'x');
insert into t select 'nevera ajena', id from storage_locations where household_id = pg_temp.v('ajena') and name = 'Nevera';
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa')), ('lista', gen_random_uuid());
insert into t select 'nevera', id from storage_locations where household_id = pg_temp.v('casa') and name = 'Nevera';
insert into t select case name when 'Arroz' then 'arroz' when 'Cebolla' then 'cebolla' else 'agua' end, id
  from products where household_id = pg_temp.v('casa') and name in ('Arroz', 'Cebolla', 'Agua del grifo');
insert into shopping_lists (id, household_id, name) values (pg_temp.v('lista'), pg_temp.v('casa'), 'Semana');
select pg_temp.line('l_arroz', 'arroz');
select pg_temp.line('l_cebolla', 'cebolla');
select pg_temp.line('l_agua', 'agua');
select pg_temp.line('pilas', null);
select pg_temp.line('sigue', null);

-- Datos reales (RF-605)
update shopping_list_items set actual_quantity = 2, actual_unit_code = 'kg', actual_price = 3.5, expires_on = pg_temp.d(9)
  where id = pg_temp.v('l_arroz');
select is((select actual_price from shopping_list_items where id = pg_temp.v('l_arroz')), 3.50, 'se anotan datos reales');
select throws_ok('update shopping_list_items set purchased_at = now()', '42501', null, 'pero no se marca como comprado a mano');

-- Todo o nada
select throws_ok('select pg_temp.buy(pg_temp.item(''l_arroz'', 1, ''kg'') || ''[]''::jsonb || pg_temp.item(''l_cebolla'', null, null))',
  'invalid_quantity', 'lo que entra en la despensa necesita cantidad');
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''l_arroz'', 1, ''kg''), pg_temp.item(''l_cebolla'', 1, ''cup'')))',
  'unit_not_convertible', 'y una unidad que se pueda convertir');
select is((select count(*) from purchases) + (select count(*) from inventory_lots)
  + (select count(*) from shopping_list_items where purchased_at is not null), 0::bigint,
  'RN-21: si algo falla no queda nada a medias');

-- Compra parcial
insert into t values ('clave', gen_random_uuid());
insert into t values ('compra', pg_temp.buy(jsonb_build_array(
  pg_temp.item('l_cebolla', 300, 'g', 1.2), pg_temp.item('l_arroz', 2, 'kg', 3.5, 9),
  pg_temp.item('l_agua', null, null, 0.5), pg_temp.item('pilas', null, null)), 12.30, pg_temp.v('clave')));
select is((select row(store_name, purchased_on, total_amount, shopping_list_id)::text from purchases),
  row('Súper', pg_temp.d(0), 12.30, pg_temp.v('lista'))::text, 'guarda la compra');
select is((select created_by from purchases), '00000000-0000-0000-0000-000000000001'::uuid, 'y quién la hizo');
select is((select count(*) from purchase_items), 4::bigint, 'con todas sus líneas');
select is((select sum(line_total) from purchase_items), 5.20, 'RN-25: las líneas pueden sumar menos que el total');
select is((select base_quantity from purchase_items where product_id = pg_temp.v('cebolla')), 2::numeric,
  'convierte a la unidad del producto (300 g son 2 cebollas)');
select ok((select category_id is not null from purchase_items where product_id = pg_temp.v('arroz')), 'copia la categoría');
select is((select count(*) from inventory_lots), 2::bigint, 'solo crea lote lo que controla existencias');
select is((select row(quantity, expires_on, location_id, unit_cost)::text from inventory_lots where product_id = pg_temp.v('arroz')),
  row(2000.000, pg_temp.d(9), pg_temp.v('nevera'), 0.001750)::text, 'el lote lleva cantidad, caducidad, ubicación y coste');
select is((select count(*) from inventory_movements m join purchase_items i on i.id = m.purchase_item_id
  where m.type = 'entry' and i.product_id = m.product_id and i.purchase_id = pg_temp.v('compra')), 2::bigint,
  'RF-406: cada entrada apunta a su compra');
select is((select count(*) from inventory_lots l where l.quantity <>
  (select sum(quantity_delta) from inventory_movements m where m.lot_id = l.id)), 0::bigint, 'RN-07: el saldo cuadra');
select is((select string_agg(description, ',') from shopping_list_items where purchased_at is null), 'sigue',
  'RN-24: lo no incluido sigue pendiente');
select ok((select bool_and(is_checked) from shopping_list_items where purchased_at is not null), 'lo comprado queda marcado');
select is((select status from shopping_lists where id = pg_temp.v('lista')), 'active', 'y la lista sigue en uso');

-- Repetir y competir
select is(pg_temp.buy(jsonb_build_array(
  pg_temp.item('l_cebolla', 300, 'g', 1.2), pg_temp.item('l_arroz', 2, 'kg', 3.5, 9),
  pg_temp.item('l_agua', null, null, 0.5), pg_temp.item('pilas', null, null)), 12.30, pg_temp.v('clave')),
  pg_temp.v('compra'), 'RN-23: repetir devuelve la misma compra');
select is((select count(*) from purchases), 1::bigint, 'sin crear otra');
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''l_arroz'', 2, ''kg'')))',
  'items_changed', 'RN-22: una línea no entra en dos compras');
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''sigue'', 1, ''unit''), pg_temp.item(''sigue'', 1, ''unit'')))',
  'items_changed', 'ni dos veces en la misma');
update shopping_list_items set actual_price = 99 where id = pg_temp.v('l_arroz');
delete from shopping_list_items where id = pg_temp.v('l_arroz');
select is((select actual_price from shopping_list_items where id = pg_temp.v('l_arroz')), 3.50, 'lo comprado no se cambia ni se quita');
select throws_ok('delete from shopping_lists', '23503', null, 'una lista con compras no se borra');

-- Regenerar después de comprar
insert into t values ('receta', gen_random_uuid());
select save_recipe(pg_temp.v('casa'), pg_temp.v('receta'), jsonb_build_object('title', 'Arroz', 'servings', 1,
  'ingredients', jsonb_build_array(jsonb_build_object('product_id', pg_temp.v('arroz'), 'quantity', 2500, 'unit_code', 'g'))));
insert into meal_plan_entries (household_id, entry_date, meal_type, recipe_id, servings)
  values (pg_temp.v('casa'), pg_temp.d(1), 'lunch', pg_temp.v('receta'), 1);
select generate_shopping_list(pg_temp.v('casa'), pg_temp.v('lista'), 'x', pg_temp.d(0), pg_temp.d(6));
select is((select needed_quantity from shopping_list_items where source = 'auto'), 500::numeric, 'lo comprado cuenta como existencias');
insert into t select 'auto', id from shopping_list_items where source = 'auto';
select pg_temp.buy(jsonb_build_array(pg_temp.item('auto', 300, 'g')));
select generate_shopping_list(pg_temp.v('casa'), pg_temp.v('lista'), 'x', pg_temp.d(0), pg_temp.d(6));
select is((select needed_quantity from shopping_list_items where source = 'auto' and purchased_at is null), 200::numeric,
  'y no se resta dos veces: si se compró de menos, pide el resto');

-- Validaciones
select throws_ok('select pg_temp.buy(''[]'')', 'empty_purchase', 'no hay compra sin líneas');
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''sigue'', null, null)), 10, gen_random_uuid(), 1)',
  'invalid_purchase_date', 'ni en el futuro');
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''sigue'', null, null)), null)', 'invalid_amount', 'ni sin total');
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''sigue'', null, null, -1)))', 'invalid_amount', 'ni con precios negativos');
insert into t select 'resto', id from shopping_list_items where source = 'auto' and purchased_at is null;
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''resto'', 1, ''g'')
  || jsonb_build_object(''location_id'', pg_temp.v(''nevera ajena''))))', '23503', null, 'ni una ubicación de otro hogar');

-- Terminar la lista
delete from shopping_list_items where source = 'auto' and purchased_at is null;
select pg_temp.buy(jsonb_build_array(pg_temp.item('sigue', null, null)));
select is((select status from shopping_lists where id = pg_temp.v('lista')), 'archived', 'sin nada pendiente se archiva sola');

-- Permisos
select throws_ok('insert into purchases (household_id, purchased_on, total_amount) select value, current_date, 1 from t where key = ''casa''',
  '42501', null, 'no se escriben compras a mano');
select throws_ok('update purchase_items set line_total = 0', '42501', null, 'ni se cambian sus líneas');
select pg_temp.login('3');
select is((select count(*) from purchases) + (select count(*) from purchase_items), 0::bigint, 'otro hogar no las ve');
select throws_ok('select pg_temp.buy(jsonb_build_array(pg_temp.item(''sigue'', null, null)))', '42501', null, 'ni compra de una lista ajena');
select throws_ok(format('select confirm_purchase(gen_random_uuid(), %L, null, pg_temp.d(0), 1, jsonb_build_array(pg_temp.item(%L, null, null)))',
  pg_temp.v('lista ajena'), 'sigue'), 'items_changed', 'ni mete líneas ajenas en la suya');
select set_config('role', 'postgres', true);
select lives_ok(format('delete from households where id = %L', pg_temp.v('casa')), 'el hogar se puede borrar con sus compras');

select * from finish();
rollback;
