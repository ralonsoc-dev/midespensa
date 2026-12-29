begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(24);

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
create function pg_temp.buy(p_items jsonb, p_total numeric default 10, p_day int default 0,
  p_key uuid default gen_random_uuid(), p_home text default 'casa') returns uuid language sql as $$
  select (public.register_purchase(p_key, pg_temp.v(p_home), ' Súper ', pg_temp.d(p_day), p_total, p_items)
    ->> 'purchase_id')::uuid $$;
create function pg_temp.fix(p_prices jsonb, p_total numeric default 12, p_day int default -1)
  returns void language sql as
  $$ select public.update_purchase(pg_temp.v('compra'), ' Otro ', pg_temp.d(p_day), p_total, p_prices) $$;
create function pg_temp.price(p_key text, p_price numeric) returns jsonb language sql as
  $$ select jsonb_build_array(jsonb_build_object('id', pg_temp.v(p_key), 'line_total', p_price)) $$;
grant execute on all functions in schema pg_temp to public;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('3');
insert into t values ('ajena', create_household('Casa de Carla'));
insert into t select 'arroz ajeno', id from products where household_id = pg_temp.v('ajena') and name = 'Arroz';
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa')), ('clave', gen_random_uuid());
insert into t select case name when 'Arroz' then 'arroz' else 'agua' end, id
  from products where household_id = pg_temp.v('casa') and name in ('Arroz', 'Agua del grifo');

-- Registrar sin lista (RF-702)
insert into t values ('compra', pg_temp.buy(jsonb_build_array(
  jsonb_build_object('product_id', pg_temp.v('arroz'), 'quantity', 2, 'unit_code', 'kg', 'line_total', 4),
  jsonb_build_object('product_id', pg_temp.v('agua'), 'line_total', 1),
  jsonb_build_object('description', ' Pilas ', 'line_total', 3)), 10, 0, pg_temp.v('clave')));
insert into t select coalesce('l_' || p.name, 'l_pilas'), i.id from purchase_items i
  left join products p on p.id = i.product_id where i.purchase_id = pg_temp.v('compra');
select results_eq($$ select store_name, total_amount, shopping_list_id from purchases $$,
  $$ values ('Súper', 10.00, null::uuid) $$, 'la compra no lleva lista');
select is((select description from purchase_items where id = pg_temp.v('l_pilas')), 'Pilas', 'admite texto libre');
select results_eq('select product_id, quantity, unit_cost from inventory_lots',
  $$ select pg_temp.v('arroz'), 2000::numeric, 0.002::numeric $$, 'solo entra en la despensa lo que se controla');
select is(pg_temp.buy(jsonb_build_array(
  jsonb_build_object('product_id', pg_temp.v('arroz'), 'quantity', 2, 'unit_code', 'kg', 'line_total', 4),
  jsonb_build_object('product_id', pg_temp.v('agua'), 'line_total', 1),
  jsonb_build_object('description', ' Pilas ', 'line_total', 3)), 10, 0, pg_temp.v('clave')),
  pg_temp.v('compra'), 'RN-23: repetirla devuelve la misma');
select is((select count(*) from inventory_lots), 1::bigint, 'y no añade existencias');
select lives_ok($$ select pg_temp.buy('[]', 25) $$, 'se puede anotar solo el total');
select throws_ok($$ select pg_temp.buy('{}') $$, 'empty_purchase', 'pero no cualquier cosa');
select throws_ok($$ select pg_temp.buy('[]', 5, 1) $$, 'invalid_purchase_date', 'ni en el futuro');
select throws_ok($$ select pg_temp.buy('[]', -5) $$, 'invalid_amount', 'ni con un total negativo');
select throws_ok($$ select pg_temp.buy(jsonb_build_array(jsonb_build_object('product_id', pg_temp.v('arroz')))) $$,
  'invalid_quantity', 'lo que entra en la despensa necesita cantidad');
select throws_ok($$ select pg_temp.buy('[]', 5, 0, gen_random_uuid(), 'ajena') $$, '42501', null, 'ni en otro hogar');
select throws_ok($$ select pg_temp.buy(jsonb_build_array(jsonb_build_object(
  'product_id', pg_temp.v('arroz ajeno'), 'quantity', 1, 'unit_code', 'kg'))) $$, '42501', null, 'ni con productos de otro');

-- Corregir (RF-707), con parte del arroz ya tirado
select consume_stock(gen_random_uuid(), pg_temp.v('arroz'), 500, 'g', 'waste', 'expired');
select lives_ok($$ select pg_temp.fix(pg_temp.price('l_Arroz', 6)) $$, 'se corrige una compra');
select results_eq($$ select store_name, purchased_on, total_amount from purchases where id = pg_temp.v('compra') $$,
  $$ select 'Otro', pg_temp.d(-1), 12.00 $$, 'supermercado, fecha y total');
select results_eq($$ select id, line_total from purchase_items where purchase_id = pg_temp.v('compra') order by line_total $$,
  $$ values (pg_temp.v('l_Agua del grifo'), 1.00), (pg_temp.v('l_pilas'), 3.00), (pg_temp.v('l_Arroz'), 6.00) $$,
  'y solo los precios enviados');
select results_eq('select quantity, unit_cost from inventory_lots', $$ values (1500::numeric, 0.003::numeric) $$,
  'el lote cambia de coste, no de cantidad');
select is((select sum(value) from waste_by_month(pg_temp.v('casa'), pg_temp.d(-1), pg_temp.d(1))), 1.50,
  'lo ya tirado se valora con el precio corregido');
select lives_ok($$ select pg_temp.fix(pg_temp.price('l_Arroz', null)) $$, 'un precio se puede quitar');
select is((select unit_cost from inventory_lots), null, 'y el coste queda sin conocer');
select throws_ok($$ select pg_temp.fix(pg_temp.price('l_Arroz', -1)) $$, 'invalid_amount', 'un precio no puede ser negativo');
select throws_ok($$ select pg_temp.fix('[]', 12, 1) $$, 'invalid_purchase_date', 'ni la fecha futura');
select throws_ok($$ select pg_temp.fix(pg_temp.price('arroz', 1)) $$, '42501', null, 'ni una línea que no es de la compra');

select pg_temp.login('3');
select throws_ok($$ select pg_temp.fix('[]') $$, '42501', null, 'nadie de fuera la corrige');
select throws_ok($$ select private.save_purchase(pg_temp.v('casa'), null, 'x', pg_temp.d(0), 1, '[]') $$,
  '42501', null, 'ni se salta los permisos');
select * from finish();
rollback;
