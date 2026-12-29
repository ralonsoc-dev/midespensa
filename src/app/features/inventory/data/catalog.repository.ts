import { Injectable, inject } from '@angular/core';
import { unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';
import { Equivalences, baseUnit } from '@shared/domain/units';
import { DisplayUnit, Place, Product, ProductDetails } from '../domain/product';

const PRODUCT =
  'id, name, category_id, display_unit_code, min_stock, tracks_inventory, unit_weight_g, density_g_per_ml, allergens, default_location_id, default_shelf_life_days, archived_at';

interface ProductRow {
  id: string;
  name: string;
  category_id: string | null;
  display_unit_code: string;
  min_stock: number;
  tracks_inventory: boolean;
  unit_weight_g: number | null;
  density_g_per_ml: number | null;
  allergens: string[];
  default_location_id: string | null;
  default_shelf_life_days: number | null;
  archived_at: string | null;
}

export type PlaceKind = 'categories' | 'locations';

@Injectable({ providedIn: 'root' })
export class CatalogRepository {
  private readonly supabase = inject(SUPABASE);

  async products(householdId: string): Promise<Product[]> {
    const rows = unwrap(
      await this.supabase
        .from('products')
        .select(PRODUCT)
        .eq('household_id', householdId)
        .order('name'),
    );
    return rows.map(toProduct);
  }

  /** null si no existe o es de otro hogar. */
  async product(householdId: string, id: string): Promise<Product | null> {
    const row = unwrap<ProductRow | null>(
      await this.supabase
        .from('products')
        .select(PRODUCT)
        .eq('household_id', householdId)
        .eq('id', id)
        .maybeSingle(),
    ) as ProductRow | null;
    return row && toProduct(row);
  }

  async createProduct(householdId: string, details: ProductDetails): Promise<Product> {
    return toProduct(
      unwrap(
        await this.supabase
          .from('products')
          .insert({ household_id: householdId, ...toColumns(details) })
          .select(PRODUCT)
          .single(),
      ),
    );
  }

  async setEquivalences(id: string, { unitWeight, density }: Equivalences): Promise<void> {
    unwrap(
      await this.supabase
        .from('products')
        .update({ unit_weight_g: unitWeight, density_g_per_ml: density })
        .eq('id', id),
    );
  }

  async updateProduct(id: string, details: ProductDetails): Promise<void> {
    unwrap(await this.supabase.from('products').update(toColumns(details)).eq('id', id));
  }

  async archiveProduct(id: string, archived: boolean): Promise<void> {
    unwrap(
      await this.supabase
        .from('products')
        .update({ archived_at: stamp(archived) })
        .eq('id', id),
    );
  }

  async places(householdId: string, kind: PlaceKind): Promise<Place[]> {
    const rows = unwrap(
      await this.supabase
        .from(kind === 'categories' ? 'product_categories' : 'storage_locations')
        .select('id, name, archived_at')
        .eq('household_id', householdId)
        .order('sort_order')
        .order('created_at'),
    );
    return rows.map((row) => ({ id: row.id, name: row.name, archived: !!row.archived_at }));
  }

  async addPlace(
    householdId: string,
    kind: PlaceKind,
    name: string,
    position: number,
  ): Promise<void> {
    const row = { household_id: householdId, name, sort_order: position };
    unwrap(
      kind === 'categories'
        ? await this.supabase.from('product_categories').insert(row)
        : await this.supabase.from('storage_locations').insert({ ...row, kind: 'other' }),
    );
  }

  async renamePlace(kind: PlaceKind, id: string, name: string): Promise<void> {
    unwrap(await this.updatePlace(kind, id, { name }));
  }

  async archivePlace(kind: PlaceKind, id: string, archived: boolean): Promise<void> {
    unwrap(await this.updatePlace(kind, id, { archived_at: stamp(archived) }));
  }

  async reorderPlaces(kind: PlaceKind, ids: string[]): Promise<void> {
    unwrap(
      await this.supabase.rpc(kind === 'categories' ? 'reorder_categories' : 'reorder_locations', {
        p_ids: ids,
      }),
    );
  }

  private updatePlace(
    kind: PlaceKind,
    id: string,
    changes: { name: string } | { archived_at: string | null },
  ) {
    return kind === 'categories'
      ? this.supabase.from('product_categories').update(changes).eq('id', id)
      : this.supabase.from('storage_locations').update(changes).eq('id', id);
  }
}

function stamp(archived: boolean): string | null {
  return archived ? new Date().toISOString() : null;
}

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    displayUnit: row.display_unit_code as DisplayUnit,
    minStock: row.min_stock,
    tracksInventory: row.tracks_inventory,
    unitWeight: row.unit_weight_g,
    density: row.density_g_per_ml,
    allergens: row.allergens,
    locationId: row.default_location_id,
    shelfLifeDays: row.default_shelf_life_days,
    archived: !!row.archived_at,
  };
}

function toColumns(details: ProductDetails) {
  return {
    name: details.name,
    category_id: details.categoryId,
    base_unit_code: baseUnit(details.displayUnit),
    display_unit_code: details.displayUnit,
    min_stock: details.minStock,
    tracks_inventory: details.tracksInventory,
    unit_weight_g: details.unitWeight,
    density_g_per_ml: details.density,
    allergens: details.allergens,
    default_location_id: details.locationId,
    default_shelf_life_days: details.shelfLifeDays,
  };
}
