begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(31);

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
/* Lo que hay un día: «título o receta:estado», en orden. */
create function pg_temp.day(p_date date) returns text language sql as $$
  select string_agg(coalesce(e.title, r.title) || ':' || e.status, ',' order by coalesce(e.title, r.title), e.status)
  from public.meal_plan_entries e left join public.recipes r on r.id = e.recipe_id
  where e.entry_date = p_date $$;
grant execute on all functions in schema pg_temp to public;

-- 1 Ana (propietaria), 2 Bea (miembro), 3 Carla (ajena)
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000002', 'bea@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('3');
insert into t values ('ajena', create_household('Casa de Carla')), ('receta_ajena', gen_random_uuid());
select save_recipe(pg_temp.v('ajena'), pg_temp.v('receta_ajena'), '{"title": "Ajena", "servings": 2}');
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa')), ('pisto', gen_random_uuid()),
  ('libre', gen_random_uuid()), ('k1', gen_random_uuid());
select save_recipe(pg_temp.v('casa'), pg_temp.v('pisto'), '{"title": "Pisto", "servings": 4}');
select save_recipe(pg_temp.v('casa'), pg_temp.v('libre'), '{"title": "Sin usar", "servings": 4}');
select pg_temp.logout();
insert into household_members values (pg_temp.v('casa'), '00000000-0000-0000-0000-000000000002', 'member');

-- Planificar (RF-302). El 2027-01-04 es lunes.
select pg_temp.login('2');
select lives_ok($$ insert into meal_plan_entries (household_id, entry_date, meal_type, recipe_id, servings)
  values (pg_temp.v('casa'), '2027-01-04', 'dinner', pg_temp.v('pisto'), 3) $$, 'un miembro planifica una receta');
select lives_ok($$ insert into meal_plan_entries (household_id, entry_date, meal_type, title, servings)
  values (pg_temp.v('casa'), '2027-01-04', 'dinner', 'Pan', 3) $$, 'y otra cosa en la misma franja');
select is(pg_temp.day('2027-01-04'), 'Pan:planned,Pisto:planned', 'nacen planificadas');
select is((select count(*)::int from meal_plan_entries where created_by = auth.uid()), 2, 'se sabe quién las creó');
select throws_ok($$ insert into meal_plan_entries (household_id, entry_date, meal_type, servings)
  values (pg_temp.v('casa'), '2027-01-04', 'lunch', 1) $$, '23514', null, 'hace falta receta o texto');
select throws_ok($$ insert into meal_plan_entries (household_id, entry_date, meal_type, title, servings)
  values (pg_temp.v('casa'), '2027-01-04', 'lunch', 'Pan', 0) $$, '23514', null, 'al menos un comensal');
select throws_ok($$ insert into meal_plan_entries (household_id, entry_date, meal_type, recipe_id, servings)
  values (pg_temp.v('casa'), '2027-01-04', 'lunch', pg_temp.v('receta_ajena'), 1) $$, '23503', null,
  'no se usan recetas de otro hogar');

-- Mover y cancelar no tocan el stock (RN-01) ni permiten dar por preparada (RN-02)
select lives_ok($$ update meal_plan_entries set entry_date = '2027-01-05', meal_type = 'lunch'
  where title = 'Pan' $$, 'RF-303: mover una comida');
select is(pg_temp.day('2027-01-05'), 'Pan:planned', 'queda en su nuevo día');
select throws_ok($$ update meal_plan_entries set status = 'prepared' where title = 'Pan' $$, '42501', null,
  'RN-02: no se marca como preparada directamente');
select throws_ok($$ update meal_plan_entries set prepared_at = now() where title = 'Pan' $$, '42501', null,
  'ni se cambia cuándo se preparó');
select lives_ok($$ update meal_plan_entries set status = 'cancelled' where title = 'Pan' $$, 'se puede cancelar');
select is((select count(*)::int from inventory_movements where household_id = pg_temp.v('casa')), 0,
  'RN-01: el stock no cambia');

-- Preparadas: intocables
select pg_temp.logout();
update meal_plan_entries set status = 'prepared', prepared_at = now() where recipe_id = pg_temp.v('pisto');
select throws_ok($$ update meal_plan_entries set prepared_at = null where recipe_id = pg_temp.v('pisto') $$,
  '23514', null, 'una preparada siempre tiene fecha de preparación');
select pg_temp.login('1');
update meal_plan_entries set entry_date = '2027-01-06', status = 'planned' where recipe_id = pg_temp.v('pisto');
delete from meal_plan_entries where recipe_id = pg_temp.v('pisto');
select is(pg_temp.day('2027-01-04'), 'Pisto:prepared', 'RF-303: una preparada no se mueve ni se borra');

-- Copiar (RF-304)
insert into meal_plan_entries (household_id, entry_date, meal_type, title, servings) values
  (pg_temp.v('casa'), '2027-01-10', 'lunch', 'Paella', 5),
  (pg_temp.v('casa'), '2027-01-11', 'lunch', 'Vieja', 1);
select is(copy_meal_plan(pg_temp.v('k1'), pg_temp.v('casa'), '2027-01-04', '2027-01-11', 7), '{"copied": 2}',
  'copia la semana sin las canceladas');
select is(pg_temp.day('2027-01-11'), 'Pisto:planned,Vieja:planned', 'añadir conserva lo que había');
select is(pg_temp.day('2027-01-17'), 'Paella:planned', 'cada comida va a su día de la semana');
select copy_meal_plan(pg_temp.v('k1'), pg_temp.v('casa'), '2027-01-04', '2027-01-11', 7);
select is(pg_temp.day('2027-01-11'), 'Pisto:planned,Vieja:planned', 'RN-23: repetir la petición no duplica');
select copy_meal_plan(gen_random_uuid(), pg_temp.v('casa'), '2027-01-10', '2027-01-11', 1, true);
select is(pg_temp.day('2027-01-11'), 'Paella:planned', 'reemplazar quita lo planificado');
select copy_meal_plan(gen_random_uuid(), pg_temp.v('casa'), '2027-01-10', '2027-01-04', 1, true);
select is(pg_temp.day('2027-01-04'), 'Paella:planned,Pisto:prepared', 'pero nunca lo preparado');
select throws_ok($$ select copy_meal_plan(gen_random_uuid(), pg_temp.v('casa'), '2027-02-01', '2027-01-11', 1, true) $$,
  'nothing_to_copy', 'copiar un día vacío no borra el destino');
select throws_ok($$ select copy_meal_plan(gen_random_uuid(), pg_temp.v('casa'), '2027-01-04', '2027-01-08', 7) $$,
  'invalid_dates', 'el destino no pisa el origen');

-- Recetas usadas (RF-501)
select throws_ok($$ delete from recipes where id = pg_temp.v('pisto') $$, '23503', null,
  'una receta del menú no se borra');
select lives_ok($$ update recipes set archived_at = now() where id = pg_temp.v('pisto') $$, 'se archiva');
select throws_ok($$ update recipes set title = 'x' where id = pg_temp.v('pisto') $$, '42501', null,
  'lo demás solo cambia con save_recipe');
select lives_ok($$ delete from recipes where id = pg_temp.v('libre') $$, 'una sin usar sí se borra');

-- Una persona ajena
select pg_temp.login('3');
select is_empty('select 1 from meal_plan_entries', 'una persona ajena no ve el menú');
select throws_ok($$ insert into meal_plan_entries (household_id, entry_date, meal_type, title, servings)
  values (pg_temp.v('casa'), '2027-01-04', 'lunch', 'Intrusa', 1) $$, '42501', null, 'ni lo cambia');
select throws_ok($$ select copy_meal_plan(gen_random_uuid(), pg_temp.v('casa'), '2027-01-10', '2027-01-20', 1) $$,
  '42501', null, 'ni lo copia');

select pg_temp.logout();
select lives_ok($$ delete from households where id = pg_temp.v('casa') $$,
  'el hogar se borra aunque tenga recetas en el menú');

select * from finish();
rollback;
