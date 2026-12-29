import { Injectable, inject } from '@angular/core';
import { AppError, unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';
import { UnitCode } from '@shared/domain/units';
import { Meal, MealDetails, MealType, Slot } from '../domain/meal';
import { Need } from '../domain/preparation';

@Injectable({ providedIn: 'root' })
export class MealPlanRepository {
  private readonly supabase = inject(SUPABASE);

  async list(householdId: string, from: string, to: string): Promise<Meal[]> {
    const rows = unwrap(
      await this.supabase
        .from('meal_plan_entries')
        .select('id, entry_date, meal_type, recipe_id, title, servings, status, recipes(title)')
        .eq('household_id', householdId)
        .gte('entry_date', from)
        .lte('entry_date', to)
        .order('created_at')
        .order('id'),
    );
    return rows.map((row) => ({
      id: row.id,
      date: row.entry_date,
      type: row.meal_type as MealType,
      recipeId: row.recipe_id,
      title: row.title ?? row.recipes?.title ?? '',
      servings: row.servings,
      status: row.status as Meal['status'],
    }));
  }

  /** RF-305: lo que necesita y lo que le falta a cada comida planificada desde hoy. */
  async needs(householdId: string, from: string, to: string): Promise<Need[]> {
    const rows = unwrap(
      await this.supabase.rpc('meal_availability', {
        p_household_id: householdId,
        p_from: from,
        p_to: to,
      }),
    );
    return rows.map((row) => ({
      mealId: row.entry_id,
      productId: row.product_id,
      needed: row.needed,
      missing: row.missing,
    }));
  }

  /** RN-16: cuántas comidas con receta quedaron sin confirmar y el día de la última. */
  async unconfirmed(
    householdId: string,
    today: string,
  ): Promise<{ count: number; last: string } | null> {
    const { data, error, status, count } = await this.supabase
      .from('meal_plan_entries')
      .select('entry_date', { count: 'exact' })
      .eq('household_id', householdId)
      .eq('status', 'planned')
      .not('recipe_id', 'is', null)
      .lt('entry_date', today)
      .order('entry_date', { ascending: false })
      .limit(1);
    const last = unwrap({ data, error, status })[0]?.entry_date;
    return last ? { count: count ?? 1, last } : null;
  }

  /** RF-306: descuenta esas cantidades y marca la comida como preparada. */
  async prepare(
    key: string,
    mealId: string,
    items: readonly { productId: string; quantity: number; unit: UnitCode }[],
    allowPartial: boolean,
  ): Promise<void> {
    unwrap(
      await this.supabase.rpc('prepare_meal', {
        p_key: key,
        p_entry_id: mealId,
        p_items: items.map((i) => ({
          product_id: i.productId,
          quantity: i.quantity,
          unit_code: i.unit,
        })),
        p_allow_partial: allowPartial,
      }),
    );
  }

  /** RF-307 */
  async revert(key: string, mealId: string): Promise<void> {
    unwrap(await this.supabase.rpc('revert_meal_preparation', { p_key: key, p_entry_id: mealId }));
  }

  /** El identificador lo pone quien llama, así que reintentar no duplica la comida. */
  async create(householdId: string, id: string, details: MealDetails): Promise<void> {
    try {
      unwrap(
        await this.supabase
          .from('meal_plan_entries')
          .insert({ id, household_id: householdId, ...toColumns(details) }),
      );
    } catch (error) {
      if (!(error instanceof AppError && error.code === 'duplicate')) throw error;
    }
  }

  update(id: string, details: MealDetails): Promise<void> {
    return this.change(id, toColumns(details));
  }

  move(id: string, { date, type }: Slot): Promise<void> {
    return this.change(id, { entry_date: date, meal_type: type });
  }

  cancel(id: string, cancelled: boolean): Promise<void> {
    return this.change(id, { status: cancelled ? 'cancelled' : 'planned' });
  }

  async delete(id: string): Promise<void> {
    unwrap(await this.supabase.from('meal_plan_entries').delete().eq('id', id));
  }

  async copy(
    key: string,
    householdId: string,
    { from, to, days, replace }: { from: string; to: string; days: 1 | 7; replace: boolean },
  ): Promise<void> {
    unwrap(
      await this.supabase.rpc('copy_meal_plan', {
        p_key: key,
        p_household_id: householdId,
        p_from: from,
        p_to: to,
        p_days: days,
        p_replace: replace,
      }),
    );
  }

  /** Las políticas ocultan las preparadas al modificar: sin filas, no ha cambiado nada. */
  private async change(
    id: string,
    values: Partial<ReturnType<typeof toColumns>> & { status?: string },
  ) {
    const rows = unwrap(
      await this.supabase.from('meal_plan_entries').update(values).eq('id', id).select('id'),
    );
    if (!rows.length) throw new AppError('meal_locked');
  }
}

function toColumns({ date, type, recipeId, title, servings }: MealDetails) {
  return {
    entry_date: date,
    meal_type: type,
    recipe_id: recipeId,
    title: recipeId ? null : title.trim(),
    servings,
  };
}
