import { Injectable, inject } from '@angular/core';
import { AppError, unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';
import { UnitCode } from '@shared/domain/units';
import { Ingredient, Recipe, RecipeSummary } from '../domain/recipe';

const BUCKET = 'recipe-photos';
const HOUR = 3600;
const SUMMARY =
  'id, title, photo_path, servings, prep_minutes, cook_minutes, tags, archived_at, recipe_favorites(user_id), recipe_ingredients(product_id, quantity, unit_code, is_optional, note, position)';

interface SummaryRow {
  id: string;
  title: string;
  photo_path: string | null;
  servings: number;
  prep_minutes: number | null;
  cook_minutes: number | null;
  tags: string[];
  archived_at: string | null;
  recipe_favorites: unknown[];
  recipe_ingredients: {
    product_id: string;
    quantity: number | null;
    unit_code: string | null;
    is_optional: boolean;
    note: string | null;
    position: number;
  }[];
}

@Injectable({ providedIn: 'root' })
export class RecipesRepository {
  private readonly supabase = inject(SUPABASE);
  private readonly photos = this.supabase.storage.from(BUCKET);

  async list(householdId: string): Promise<RecipeSummary[]> {
    const rows = unwrap(
      await this.supabase
        .from('recipes')
        .select(SUMMARY)
        .eq('household_id', householdId)
        .order('title'),
    );
    return rows.map(toSummary);
  }

  /** null si no existe o es de otro hogar. */
  async get(householdId: string, id: string): Promise<Recipe | null> {
    const { data, error, status } = await this.supabase
      .from('recipes')
      .select(`${SUMMARY}, description, recipe_steps(instruction, duration_minutes, position)`)
      .eq('household_id', householdId)
      .eq('id', id)
      .maybeSingle();
    if (error) unwrap({ data, error, status });
    if (!data) return null;
    return {
      ...toSummary(data),
      description: data.description ?? '',
      steps: [...data.recipe_steps]
        .sort((a, b) => a.position - b.position)
        .map((s) => ({ instruction: s.instruction, minutes: s.duration_minutes })),
    };
  }

  /** Crea o sustituye la receta entera; repetirlo no la duplica. */
  async save(householdId: string, recipe: Omit<Recipe, 'favorite' | 'archived'>): Promise<void> {
    unwrap(
      await this.supabase.rpc('save_recipe', {
        p_household_id: householdId,
        p_id: recipe.id,
        p_data: {
          title: recipe.title,
          description: recipe.description,
          photo_path: recipe.photoPath,
          servings: recipe.servings,
          prep_minutes: recipe.prepMinutes,
          cook_minutes: recipe.cookMinutes,
          tags: recipe.tags,
          ingredients: recipe.ingredients.map((i) => ({
            product_id: i.productId,
            quantity: i.quantity,
            unit_code: i.unit,
            is_optional: i.optional,
            note: i.note,
          })),
          steps: recipe.steps.map((s) => ({
            instruction: s.instruction,
            duration_minutes: s.minutes,
          })),
        },
      }),
    );
  }

  /** Una receta que está en el menú no se puede borrar: se archiva y conserva la foto. */
  async delete(recipe: Pick<Recipe, 'id' | 'photoPath'>): Promise<void> {
    try {
      unwrap(await this.supabase.from('recipes').delete().eq('id', recipe.id));
    } catch (error) {
      if (error instanceof AppError && error.code === '23503') return this.archive(recipe.id, true);
      throw error;
    }
    if (recipe.photoPath) await this.removePhoto(recipe.photoPath);
  }

  async archive(id: string, archived: boolean): Promise<void> {
    unwrap(
      await this.supabase
        .from('recipes')
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq('id', id),
    );
  }

  async setFavorite(householdId: string, recipeId: string, favorite: boolean): Promise<void> {
    const favorites = this.supabase.from('recipe_favorites');
    unwrap(
      favorite
        ? await favorites.insert({ household_id: householdId, recipe_id: recipeId })
        : // Las políticas limitan el borrado al favorito propio.
          await favorites.delete().eq('recipe_id', recipeId),
    );
  }

  /** Direcciones temporales por ruta. Sin ellas la receta se ve igual, pero sin foto. */
  async photoUrls(paths: readonly (string | null)[]): Promise<Map<string, string>> {
    const existing = paths.filter((path) => path !== null);
    if (!existing.length) return new Map();
    const { data } = await this.photos.createSignedUrls(existing, HOUR);
    return new Map(
      (data ?? []).flatMap(({ path, signedUrl }) =>
        path && signedUrl ? [[path, signedUrl] as const] : [],
      ),
    );
  }

  async uploadPhoto(householdId: string, recipeId: string, photo: Blob): Promise<string> {
    const path = newPath(householdId, recipeId);
    unwrap(await this.photos.upload(path, photo, { contentType: 'image/jpeg' }));
    return path;
  }

  async copyPhoto(from: string, householdId: string, recipeId: string): Promise<string> {
    const path = newPath(householdId, recipeId);
    unwrap(await this.photos.copy(from, path));
    return path;
  }

  /** Si falla, la foto queda sin usar pero sigue siendo privada: no merece un error. */
  async removePhoto(path: string): Promise<void> {
    await this.photos.remove([path]).catch(() => undefined);
  }
}

function newPath(householdId: string, recipeId: string): string {
  return `${householdId}/${recipeId}/${crypto.randomUUID()}.jpg`;
}

function toSummary(row: SummaryRow): RecipeSummary {
  return {
    id: row.id,
    title: row.title,
    photoPath: row.photo_path,
    servings: row.servings,
    prepMinutes: row.prep_minutes,
    cookMinutes: row.cook_minutes,
    tags: row.tags,
    favorite: row.recipe_favorites.length > 0,
    archived: row.archived_at !== null,
    ingredients: [...row.recipe_ingredients]
      .sort((a, b) => a.position - b.position)
      .map((i): Ingredient => ({
        productId: i.product_id,
        quantity: i.quantity,
        unit: i.unit_code as UnitCode | null,
        optional: i.is_optional,
        note: i.note ?? '',
      })),
  };
}
