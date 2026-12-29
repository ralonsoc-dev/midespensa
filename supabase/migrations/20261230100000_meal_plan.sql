-- Fase 4: comidas planificadas y archivado de recetas.

-- Una receta que ya está en el menú no se borra: se archiva y el historial la sigue mostrando.
alter table public.recipes add column archived_at timestamptz;
grant update (archived_at) on public.recipes to authenticated;
create policy "archivar recetas del hogar" on public.recipes
  for update to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));

create table public.meal_plan_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  entry_date date not null check (entry_date between '2000-01-01' and '2100-12-31'),
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'snack', 'dinner')),
  recipe_id uuid,
  title text check (char_length(btrim(title)) between 1 and 120),
  servings smallint not null check (servings between 1 and 100),
  status text not null default 'planned' check (status in ('planned', 'prepared', 'cancelled')),
  prepared_at timestamptz,
  prepared_by uuid references public.profiles (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  -- Sin «on delete»: impide borrar una receta usada.
  foreign key (household_id, recipe_id) references public.recipes (household_id, id),
  -- Una receta o un texto libre, como «Comemos fuera».
  check (num_nonnulls(recipe_id, title) = 1),
  check ((status = 'prepared') = (prepared_at is not null))
);
create index meal_plan_entries_date_idx on public.meal_plan_entries (household_id, entry_date);
create index meal_plan_entries_recipe_idx on public.meal_plan_entries (household_id, recipe_id);
create index meal_plan_entries_prepared_by_idx on public.meal_plan_entries (prepared_by);
create index meal_plan_entries_created_by_idx on public.meal_plan_entries (created_by);
create trigger set_updated_at before update on public.meal_plan_entries
  for each row execute function private.set_updated_at();

/*
  RN-02: desde la aplicación, una comida nunca pasa a «preparada» ni deja de estarlo.
  Lo hará la función que descuenta el stock, que no depende de estas políticas.
*/
alter table public.meal_plan_entries enable row level security;
grant select, delete,
  insert (id, household_id, entry_date, meal_type, recipe_id, title, servings),
  update (entry_date, meal_type, recipe_id, title, servings, status)
  on public.meal_plan_entries to authenticated;
create policy "leer comidas del hogar" on public.meal_plan_entries
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "planificar comidas del hogar" on public.meal_plan_entries
  for insert to authenticated with check (household_id in (select private.my_household_ids()));
create policy "cambiar comidas sin preparar" on public.meal_plan_entries
  for update to authenticated
  using (status <> 'prepared' and household_id in (select private.my_household_ids()))
  with check (status <> 'prepared' and household_id in (select private.my_household_ids()));
create policy "quitar comidas sin preparar" on public.meal_plan_entries
  for delete to authenticated
  using (status <> 'prepared' and household_id in (select private.my_household_ids()));

/*
  RF-304: copia p_days días a partir de p_from. Las copias nacen planificadas y las canceladas
  no se copian. Con p_replace quita antes lo planificado en el destino, nunca lo preparado.
*/
create function public.copy_meal_plan(p_key uuid, p_household_id uuid, p_from date, p_to date,
  p_days int, p_replace boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saved jsonb;
  v_count int;
begin
  if p_household_id is null or p_household_id not in (select private.my_household_ids()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- El destino no puede pisar el origen.
  if p_from is null or p_to is null or p_days is null or p_days not in (1, 7)
    or abs(p_to - p_from) < p_days
  then
    raise exception 'invalid_dates';
  end if;
  v_saved := private.claim_key(p_household_id, p_key, 'copy_meal_plan',
    jsonb_build_array(p_from, p_to, p_days, p_replace));
  if v_saved is not null then
    return v_saved;
  end if;

  if not exists (select 1 from public.meal_plan_entries
    where household_id = p_household_id and entry_date between p_from and p_from + p_days - 1
      and status <> 'cancelled')
  then
    raise exception 'nothing_to_copy';
  end if;
  if p_replace then
    delete from public.meal_plan_entries
    where household_id = p_household_id and entry_date between p_to and p_to + p_days - 1
      and status = 'planned';
  end if;
  insert into public.meal_plan_entries
    (household_id, entry_date, meal_type, recipe_id, title, servings)
  select household_id, entry_date + (p_to - p_from), meal_type, recipe_id, title, servings
  from public.meal_plan_entries
  where household_id = p_household_id and entry_date between p_from and p_from + p_days - 1
    and status <> 'cancelled';
  get diagnostics v_count = row_count;
  return private.save_response(p_household_id, p_key, jsonb_build_object('copied', v_count));
end;
$$;

grant execute on function public.copy_meal_plan(uuid, uuid, date, date, int, boolean)
  to authenticated;
