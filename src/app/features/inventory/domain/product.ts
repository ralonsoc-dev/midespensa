import { UnitCode, baseUnit, convertQuantity } from '@shared/domain/units';

/** Unidades en las que se puede mostrar un producto. */
export type DisplayUnit = Extract<UnitCode, 'g' | 'kg' | 'ml' | 'l' | 'unit'>;

export interface ProductDetails {
  name: string;
  categoryId: string | null;
  displayUnit: DisplayUnit;
  /** En unidad base. */
  minStock: number;
  tracksInventory: boolean;
  unitWeight: number | null;
  density: number | null;
  allergens: string[];
  locationId: string | null;
  shelfLifeDays: number | null;
}

export interface Product extends ProductDetails {
  id: string;
  archived: boolean;
}

/** Categoría o ubicación. */
export interface Place {
  id: string;
  name: string;
  archived: boolean;
}

/** Lo que se escribe en el formulario: el mínimo va en la unidad mostrada. */
export interface ProductForm {
  name: string;
  categoryId: string;
  displayUnit: string;
  minStock: number | null;
  tracksInventory: boolean;
  unitWeight: number | null;
  density: number | null;
  allergens: string[];
  locationId: string;
  shelfLifeDays: number | null;
}

export function toForm(product: Product | null): ProductForm {
  if (!product) {
    return {
      name: '',
      categoryId: '',
      displayUnit: 'g',
      minStock: null,
      tracksInventory: true,
      unitWeight: null,
      density: null,
      allergens: [],
      locationId: '',
      shelfLifeDays: null,
    };
  }
  const { displayUnit, minStock } = product;
  return {
    name: product.name,
    categoryId: product.categoryId ?? '',
    displayUnit,
    minStock: minStock ? convertQuantity(minStock, baseUnit(displayUnit), displayUnit) : null,
    tracksInventory: product.tracksInventory,
    unitWeight: product.unitWeight,
    density: product.density,
    allergens: product.allergens,
    locationId: product.locationId ?? '',
    shelfLifeDays: product.shelfLifeDays,
  };
}

export function fromForm(form: ProductForm): ProductDetails {
  const displayUnit = form.displayUnit as DisplayUnit;
  return {
    name: form.name.trim(),
    categoryId: form.categoryId || null,
    displayUnit,
    minStock: convertQuantity(form.minStock ?? 0, displayUnit, baseUnit(displayUnit)) ?? 0,
    tracksInventory: form.tracksInventory,
    unitWeight: form.unitWeight,
    density: form.density,
    allergens: form.allergens,
    locationId: form.locationId || null,
    shelfLifeDays: form.shelfLifeDays,
  };
}

export interface ProductGroup<T extends Product> {
  id: string;
  name: string;
  products: T[];
}

/** Agrupa por categoría en el orden del hogar; lo que no tiene categoría va al final. */
export function groupByCategory<T extends Product>(
  products: readonly T[],
  categories: readonly Place[],
  uncategorized: string,
): ProductGroup<T>[] {
  const known = new Set(categories.map((c) => c.id));
  return [
    ...categories.map((c) => ({
      id: c.id,
      name: c.name,
      products: products.filter((p) => p.categoryId === c.id),
    })),
    {
      id: '',
      name: uncategorized,
      products: products.filter((p) => !p.categoryId || !known.has(p.categoryId)),
    },
  ].filter((group) => group.products.length);
}
