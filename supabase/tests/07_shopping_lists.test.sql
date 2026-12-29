begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(32);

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
create function pg_temp.d(p_days int) returns date language sql as
  $$ select (now() at time zone 'Europe/Madrid')::date + p_days $$;
create function pg_temp.meal(p_recipe text, p_day int, p_servings int) returns void language sql as $$
  insert into public.meal_plan_entries (household_id, entry_date, meal_type, recipe_id, servings)
  values (pg_temp.v('casa'), pg_temp.d(p_day), 'lunch', pg_temp.v(p_recipe), p_servings) $$;
create function pg_temp.generate(p_from int, p_to int, p_optional boolean default false, p_min boolean default false)
returns void language sql as $$
  select public.generate_shopping_list(pg_temp.v('casa'), pg_temp.v('lista'), 'Semana',
    pg_temp.d(p_from), pg_temp.d(p_to), p_optional, p_min) $$;
/* «producto=cantidad unidad», con * si está marcada y ! si es manual. */
create function pg_temp.items() returns text language sql as $$
  select string_agg(coalesce(t.key, i.description) || '=' || coalesce(trim_scale(i.needed_quantity)::text, '')
    || coalesce(i.unit_code, '') || case when i.is_checked then '*' else '' end
    || case i.source when 'manual' then '!' else '' end, ' '
    order by coalesce(t.key, i.description), i.is_checked desc, i.source)
  from public.shopping_list_items i left join t on t.value = i.product_id
  where i.shopping_list_id = pg_temp.v('lista') $$;
grant execute on all functions in schema pg_temp to public;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('3');
insert into t values ('ajena', create_household('Casa de Carla'));
insert into t select 'ajeno', id from products where household_id = pg_temp.v('ajena') and name = 'Arroz';
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa')), ('guiso', gen_random_uuid()), ('lista', gen_random_uuid());
insert into t select case name when 'Pechuga de pollo' then 'pollo' when 'Cebolla' then 'cebolla'
    when 'Limón' then 'limon' when 'Arroz' then 'arroz' end, id
  from products where household_id = pg_temp.v('casa') and name in ('Pechuga de pollo', 'Cebolla', 'Limón', 'Arroz');
update products set min_stock = 0 where household_id = pg_temp.v('casa');
-- Por ración: 100 g de pollo y media cebolla; un limón opcional cada dos
select save_recipe(pg_temp.v('casa'), pg_temp.v('guiso'), jsonb_build_object('title', 'Guiso', 'servings', 2,
  'ingredients', jsonb_build_array(
    jsonb_build_object('product_id', pg_temp.v('pollo'), 'quantity', 200, 'unit_code', 'g'),
    jsonb_build_object('product_id', pg_temp.v('cebolla'), 'quantity', 1, 'unit_code', 'unit'),
    jsonb_build_object('product_id', pg_temp.v('limon'), 'quantity', 1, 'unit_code', 'unit', 'is_optional', true))));
select add_stock(gen_random_uuid(), pg_temp.v('pollo'), 500, 'g', p_expires_on => pg_temp.d(4));
select pg_temp.meal('guiso', 1, 3);
select pg_temp.meal('guiso', 3, 4);

-- Generar
select pg_temp.generate(0, 6);
select is(pg_temp.items(), 'cebolla=4unit pollo=200g',
  'RN-12 y RN-13: suma el periodo, descuenta el stock una vez y redondea unidades al final (3,5 → 4)');
select is((select sum(quantity) from inventory_lots), 500::numeric, 'generar no toca el stock');
select is((select needed_for from shopping_list_items where product_id = pg_temp.v('pollo')),
  jsonb_build_array(jsonb_build_object('date', pg_temp.d(3), 'meal_type', 'lunch', 'title', 'Guiso')),
  'RF-602: la línea dice qué comida la origina');
select is((select jsonb_array_length(needed_for) from shopping_list_items where product_id = pg_temp.v('cebolla')), 2,
  'y si son varias, todas');
select pg_temp.generate(3, 6);
select is(pg_temp.items(), 'cebolla=2unit pollo=200g', 'RN-14: lo anterior al periodo gasta, pero no se compra');
select pg_temp.generate(0, 6, true);
select is(pg_temp.items(), 'cebolla=4unit limon=4unit pollo=200g', 'RN-17: los opcionales, solo si se piden');
select ok((select include_optional and not include_min_stock and generated_at is not null
  and period_to = pg_temp.d(6) from shopping_lists where id = pg_temp.v('lista')), 'recuerda con qué se generó');

-- Stock mínimo
update products set min_stock = 300 where id = pg_temp.v('pollo');
update products set min_stock = 1000 where id = pg_temp.v('arroz');
select add_stock(gen_random_uuid(), pg_temp.v('arroz'), 400, 'g');
select pg_temp.generate(0, 6);
select is(pg_temp.items(), 'cebolla=4unit pollo=200g', 'RN-18: el mínimo es opcional');
select pg_temp.generate(0, 6, false, true);
select is(pg_temp.items(), 'arroz=600g cebolla=4unit pollo=500g',
  'RN-18: repone sobre lo que quedará, con o sin comidas');
select is((select needed_for from shopping_list_items where product_id = pg_temp.v('arroz')),
  '[{"date": null, "title": null, "meal_type": null}]', 'y se distingue de una comida');
select add_stock(gen_random_uuid(), pg_temp.v('arroz'), 5000, 'g', p_expires_on => pg_temp.d(5));
select pg_temp.generate(0, 6, false, true);
select matches(pg_temp.items(), 'arroz=600g', 'RN-18: lo que caduca antes de terminar no cuenta');
select pg_temp.generate(0, 5, false, true);
select doesnt_match(pg_temp.items(), 'arroz', 'y si llega al último día, sí');

-- Regenerar
insert into shopping_list_items (household_id, shopping_list_id, product_id, needed_quantity, unit_code)
  values (pg_temp.v('casa'), pg_temp.v('lista'), pg_temp.v('pollo'), 1, 'kg');
insert into shopping_list_items (household_id, shopping_list_id, description)
  values (pg_temp.v('casa'), pg_temp.v('lista'), 'pilas');
update shopping_list_items set is_checked = true
  where product_id = pg_temp.v('cebolla') or description = 'pilas';
select pg_temp.generate(0, 6);
select is(pg_temp.items(), 'cebolla=4unit* pilas=*! pollo=200g pollo=1kg!',
  'RN-19: no duplica y conserva lo manual y lo marcado');
select pg_temp.meal('guiso', 5, 2);
select pg_temp.generate(0, 6);
select is(pg_temp.items(), 'cebolla=4unit* cebolla=1unit pilas=*! pollo=400g pollo=1kg!',
  'RN-19: si hace falta más de lo marcado, añade solo la diferencia');
select ok((select bool_and(checked_by = '00000000-0000-0000-0000-000000000001' and checked_at is not null)
  from shopping_list_items where is_checked), 'guarda quién marcó y cuándo');
select is((select sum(quantity) from inventory_lots), 5900::numeric, 'RN-20: marcar no cambia el stock');
update shopping_list_items set is_checked = false where description = 'pilas';
select is((select checked_by from shopping_list_items where description = 'pilas'), null, 'y desmarcar lo quita');

-- Tercios: 3 comidas de 2/3 son 2, no 3
insert into t values ('tercios', gen_random_uuid());
select save_recipe(pg_temp.v('casa'), pg_temp.v('tercios'), jsonb_build_object('title', 'Tercios', 'servings', 3,
  'ingredients', jsonb_build_array(jsonb_build_object('product_id', pg_temp.v('limon'), 'quantity', 2, 'unit_code', 'unit'))));
select pg_temp.meal('tercios', d, 1) from unnest(array[10, 11, 12]) d;
select pg_temp.generate(10, 12);
select matches(pg_temp.items(), 'limon=2unit', 'RN-12: los decimales de cada comida no suman una unidad de más');

-- Errores
select throws_ok('select pg_temp.generate(3, 2)', 'invalid_period', 'el periodo tiene orden');
select throws_ok('select pg_temp.generate(-5, -1)', 'invalid_period', 'no se genera para días pasados');
select throws_ok('select pg_temp.generate(0, 62)', 'invalid_period', 'ni para más de dos meses');
update shopping_lists set status = 'archived' where id = pg_temp.v('lista');
select throws_ok('select pg_temp.generate(0, 6)', 'list_archived', 'una lista archivada no cambia');
update shopping_lists set status = 'active' where id = pg_temp.v('lista');
select throws_ok(format('update shopping_list_items set source = %L', 'auto'), '42501', null, 'el origen no se edita');
select throws_ok('update shopping_list_items set checked_by = null', '42501', null, 'ni quién marcó');
select throws_ok(format('insert into shopping_list_items (household_id, shopping_list_id, product_id) values (%L, %L, %L)',
  pg_temp.v('casa'), pg_temp.v('lista'), pg_temp.v('ajeno')), '23503', null, 'ni se añaden productos de otro hogar');

-- Otro hogar
select pg_temp.login('3');
select is((select count(*) from shopping_lists) + (select count(*) from shopping_list_items), 0::bigint, 'no ve las listas');
select throws_ok('select pg_temp.generate(0, 6)', '42501', null, 'no genera en un hogar ajeno');
select throws_ok(format('select generate_shopping_list(%L, %L, %L, %L, %L)', pg_temp.v('ajena'), pg_temp.v('lista'), 'x',
  pg_temp.d(0), pg_temp.d(1)), '42501', null, 'ni usa la lista de otro hogar desde el suyo');
select throws_ok(format('insert into shopping_list_items (household_id, shopping_list_id, description) values (%L, %L, %L)',
  pg_temp.v('ajena'), pg_temp.v('lista'), 'x'), '23503', null, 'ni añade líneas a una lista ajena');

-- Canal de avisos: cada mensaje se comprueba con el hogar del canal
select pg_temp.logout();
select ok((select relrowsecurity from pg_class where oid = 'realtime.messages'::regclass), 'el canal es privado');
select is((select string_agg(cmd, ',') from pg_policies where schemaname = 'realtime' and tablename = 'messages'),
  'SELECT', 'solo se puede escuchar, no enviar');
select is((select count(*) from pg_trigger where tgfoid = 'private.announce_change'::regproc), 12::bigint,
  'avisan las cuatro tablas en cada operación');

select * from finish();
rollback;
