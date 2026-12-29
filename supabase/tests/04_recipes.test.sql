begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(34);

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
/* Guarda una receta de un solo ingrediente. */
create function pg_temp.save(p_recipe text, p_product text, p_quantity numeric, p_unit text,
  p_extra jsonb default '{}') returns void language sql as $$
  select public.save_recipe(pg_temp.v('casa'), pg_temp.v(p_recipe), jsonb_build_object(
    'title', 'Receta', 'servings', 2, 'ingredients', jsonb_build_array(jsonb_build_object(
      'product_id', pg_temp.v(p_product), 'quantity', p_quantity, 'unit_code', p_unit))) || p_extra);
$$;
grant execute on all functions in schema pg_temp to public;

-- 1 Ana (propietaria), 2 Bea (miembro), 3 Carla (ajena)
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000002', 'bea@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('3');
insert into t values ('ajena', create_household('Casa de Carla'));
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa')), ('r1', gen_random_uuid()),
  ('r2', gen_random_uuid());
select pg_temp.logout();
insert into household_members values (pg_temp.v('casa'), '00000000-0000-0000-0000-000000000002', 'member');
insert into t select case name when 'Cebolla' then 'cebolla' when 'Sal' then 'sal'
    when 'Pechuga de pollo' then 'pollo' end, id
  from products where household_id = pg_temp.v('casa') and name in ('Cebolla', 'Sal', 'Pechuga de pollo');
insert into t select 'producto_ajeno', id from products
  where household_id = pg_temp.v('ajena') and name = 'Sal';

select pg_temp.login('2');
select lives_ok($$ select save_recipe(pg_temp.v('casa'), pg_temp.v('r1'), jsonb_build_object(
  'title', ' Pollo encebollado ', 'description', '', 'servings', 4, 'prep_minutes', 10,
  'cook_minutes', 30, 'tags', '["Cena", " cena ", "", "Rápida"]'::jsonb,
  'ingredients', jsonb_build_array(
    jsonb_build_object('product_id', pg_temp.v('pollo'), 'quantity', 0.6, 'unit_code', 'kg'),
    jsonb_build_object('product_id', pg_temp.v('cebolla'), 'quantity', 300, 'unit_code', 'g',
      'note', 'en juliana'),
    jsonb_build_object('product_id', pg_temp.v('sal'), 'is_optional', true)),
  'steps', '[{"instruction": "Pocha la cebolla", "duration_minutes": 15}, {"instruction": "Añade el pollo"}]'::jsonb)) $$,
  'RF-501: un miembro crea una receta completa');
select results_eq('select title, description, tags, created_by from recipes', $$ select 'Pollo encebollado',
  null::text, '{cena,rápida}'::text[], '00000000-0000-0000-0000-000000000002'::uuid $$,
  'RF-502: se limpian el título y las etiquetas');
select results_eq('select product_id, quantity, unit_code, is_optional from recipe_ingredients order by position',
  $$ values (pg_temp.v('pollo'), 0.600, 'kg', false), (pg_temp.v('cebolla'), 300.000, 'g', false),
    (pg_temp.v('sal'), null, null, true) $$, 'RF-503: ingredientes en orden, también al gusto y opcionales');
select results_eq('select instruction, duration_minutes::int from recipe_steps order by position',
  $$ values ('Pocha la cebolla', 15), ('Añade el pollo', null) $$, 'RF-502: pasos en orden');

-- Editar sustituye todo de una vez, o nada
select pg_temp.save('r1', 'pollo', 500, 'g');
select results_eq('select title, servings::int, cardinality(tags) from recipes', $$ values ('Receta', 2, 0) $$,
  'guardar con el mismo id edita la receta');
select is((select count(*)::int from recipe_ingredients), 1, 'y sustituye los ingredientes');
select is((select count(*)::int from recipe_steps), 0, 'y los pasos');
select throws_ok($$ select pg_temp.save('r1', 'pollo', 2, 'unit', '{"title": "Otra"}') $$,
  'unit_not_convertible', 'RN-10: no se guarda una unidad que no se puede convertir');
select is((select title from recipes), 'Receta', 'un fallo no cambia nada');
select throws_ok($$ select pg_temp.save('r1', 'pollo', null, 'g') $$, '23514', null,
  'cantidad y unidad van juntas');
select throws_ok($$ select pg_temp.save('r1', 'pollo', 0, 'g') $$, '23514', null, 'la cantidad es positiva');
select throws_ok($$ select pg_temp.save('r1', 'pollo', 1, 'g', '{"servings": 0}') $$, '23514', null,
  'tiene al menos una ración');
select throws_ok($$ select pg_temp.save('r1', 'pollo', 1, 'g', '{"title": " "}') $$, '23514', null,
  'tiene título');
select throws_ok($$ select pg_temp.save('r1', 'producto_ajeno', 1, 'g') $$, '23503', null,
  'no usa productos de otro hogar');
select throws_ok($$ select pg_temp.save('r1', 'pollo', 1, 'g', '{"photo_path": "otra/foto.jpg"}') $$,
  '23514', null, 'la foto está en la carpeta de su receta');

-- RN-10: el producto no puede perder una equivalencia en uso
select pg_temp.save('r2', 'cebolla', 300, 'g');
select throws_ok($$ update products set unit_weight_g = null where id = pg_temp.v('cebolla') $$,
  'equivalence_in_use', 'RN-10: no se quita una equivalencia que usa una receta');
select lives_ok($$ update products set unit_weight_g = 160 where id = pg_temp.v('cebolla') $$,
  'RN-10: sí se puede corregir');
select throws_ok($$ update products set base_unit_code = 'ml', display_unit_code = 'ml'
  where id = pg_temp.v('pollo') $$, 'equivalence_in_use', 'ni cambiar a otra clase de medida');

-- Escritura directa
select throws_ok($$ update recipes set title = 'x' $$, '42501', null, 'las recetas se editan con la función');
select throws_ok('delete from recipe_ingredients', '42501', null, 'los ingredientes también');

-- Favoritos: de cada persona
select lives_ok($$ insert into recipe_favorites (household_id, recipe_id)
  values (pg_temp.v('casa'), pg_temp.v('r1')) $$, 'RF-505: Bea marca una favorita');
select pg_temp.login('1');
select is_empty('select * from recipe_favorites', 'RF-505: Ana no ve los favoritos de Bea');
select is_empty('delete from recipe_favorites returning recipe_id', 'ni los puede quitar');

-- Fotos
select lives_ok($$ insert into storage.objects (bucket_id, name)
  values ('recipe-photos', pg_temp.v('casa') || '/' || pg_temp.v('r1') || '/a.jpg') $$,
  'RF-507: se sube una foto a la carpeta del hogar');
select is((select count(*)::int from storage.objects where bucket_id = 'recipe-photos'), 1, 'y se ve');
select is((select public from storage.buckets where id = 'recipe-photos'), null,
  'RF-507: la configuración del almacén no es visible');

-- Una persona ajena no accede a nada
select pg_temp.login('3');
select is((select count(*)::int from recipes) + (select count(*)::int from recipe_ingredients)
  + (select count(*)::int from recipe_steps), 0, 'ajena: no ve recetas');
select throws_ok($$ select pg_temp.save('r1', 'pollo', 1, 'g') $$, '42501', null, 'ajena: no edita');
select throws_ok($$ select save_recipe(pg_temp.v('ajena'), pg_temp.v('r1'),
  '{"title": "x", "servings": 1}') $$, '42501', null, 'ajena: no se apropia de una receta con su id');
select is_empty('delete from recipes returning id', 'ajena: no borra');
select throws_ok($$ insert into recipe_favorites (household_id, recipe_id)
  values (pg_temp.v('casa'), pg_temp.v('r1')) $$, '42501', null, 'ajena: no marca favoritas');
select is((select count(*)::int from storage.objects where bucket_id = 'recipe-photos'), 0,
  'RF-507: ajena: no ve las fotos');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('recipe-photos', pg_temp.v('casa') || '/x.jpg') $$, '42501', null, 'ajena: no sube fotos');

-- Borrar
select pg_temp.login('1');
delete from recipes where id = pg_temp.v('r2');
select lives_ok($$ delete from households where id = pg_temp.v('casa') $$,
  'se elimina el hogar con sus recetas');

select * from finish();
rollback;
