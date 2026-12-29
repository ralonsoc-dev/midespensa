import { Place, Product } from '@features/inventory';
import { addDays, formatShortDay } from '@shared/domain/dates';
import { formatMoney } from '@shared/domain/money';
import { UnitCode, baseUnit, formatAmount, formatQuantity } from '@shared/domain/units';

export interface GenerateOptions {
  from: string;
  to: string;
  includeOptional: boolean;
  includeMinStock: boolean;
}

export interface ShoppingList {
  id: string;
  name: string;
  archived: boolean;
  /** Con qué se generó la última vez, o null si es manual. */
  generated: GenerateOptions | null;
}

export interface ListSummary extends ShoppingList {
  total: number;
  checked: number;
}

/** Comida que origina una línea. Sin título, es para reponer el stock mínimo. */
export interface Origin {
  date: string | null;
  title: string | null;
}

export interface ItemDetails {
  /** Producto del catálogo o texto libre: uno de los dos. */
  productId: string | null;
  description: string | null;
  /** En `unit`. Las dos o ninguna. */
  quantity: number | null;
  unit: UnitCode | null;
}

/** RF-605: lo que se ha comprado de verdad, si se quiere anotar. */
export interface ActualDetails {
  actualQuantity: number | null;
  actualUnit: UnitCode | null;
  /** De la línea entera. */
  price: number | null;
  expiresOn: string | null;
}

export interface ShoppingItem extends ItemDetails, ActualDetails {
  id: string;
  /** Sale del menú: se recalcula al actualizar la lista (RN-19). */
  auto: boolean;
  origins: Origin[];
  checked: boolean;
  /** Ya entró en una compra: no se cambia. */
  purchased: boolean;
}

export interface ItemView extends ShoppingItem {
  name: string;
  amount: string;
  /** «Arroz con pollo (5 ene, 7 ene), reponer el mínimo» */
  reason: string;
}

export interface ItemGroup {
  id: string;
  name: string;
  items: ItemView[];
}

/** RF-603: por categorías, en el orden del hogar. El resto va al final. */
export function groupItems(
  items: readonly ShoppingItem[],
  products: readonly Product[],
  categories: readonly Place[],
): ItemGroup[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const groups = new Map<string, ItemGroup>(
    categories.map(({ id, name }) => [id, { id, name, items: [] }]),
  );
  const other: ItemGroup = { id: '', name: $localize`Sin categoría`, items: [] };
  for (const item of items) {
    const product = item.productId ? byId.get(item.productId) : undefined;
    const group = groups.get(product?.categoryId ?? '') ?? other;
    group.items.push({
      ...item,
      name: product?.name ?? item.description ?? '',
      amount: amount(item, product),
      reason: reason(item.origins),
    });
  }
  return [...groups.values(), other]
    .filter((group) => group.items.length)
    .map((group) => ({
      ...group,
      items: group.items.sort((a, b) => a.name.localeCompare(b.name, 'es')),
    }));
}

/** Lo automático se guarda en unidad base y se lee en la del producto: 1500 g son «1,5 kg». */
export function neededAmount(
  { quantity, unit, auto }: Pick<ShoppingItem, 'quantity' | 'unit' | 'auto'>,
  product: Product | undefined,
): string {
  if (quantity === null || !unit) return '';
  return auto && product && baseUnit(product.displayUnit) === unit
    ? formatQuantity(quantity, product.displayUnit)
    : formatAmount(quantity, unit);
}

/** Lo anotado al comprar manda sobre lo que hacía falta. */
function amount(item: ShoppingItem, product: Product | undefined): string {
  const { actualQuantity, actualUnit, price } = item;
  const quantity =
    actualQuantity !== null && actualUnit
      ? formatAmount(actualQuantity, actualUnit)
      : neededAmount(item, product);
  return [quantity, price === null ? '' : formatMoney(price)].filter(Boolean).join(' · ');
}

/** Una receta que se repite se nombra una vez, con todos sus días. */
function reason(origins: readonly Origin[]): string {
  const days = new Map<string, string[]>();
  for (const { date, title } of origins) {
    if (date && title) days.set(title, [...(days.get(title) ?? []), formatShortDay(date)]);
  }
  const labels = [...days].map(([title, dates]) => `${title} (${dates.join(', ')})`);
  if (origins.some((origin) => !origin.title)) labels.push($localize`reponer el mínimo`);
  return labels.join(', ');
}

export const MAX_PERIOD_DAYS = 62;

/** Propone repetir el último periodo si sigue vigente; si no, los próximos siete días. */
export function defaultOptions(last: GenerateOptions | null, today: string): GenerateOptions {
  return {
    includeOptional: last?.includeOptional ?? false,
    includeMinStock: last?.includeMinStock ?? false,
    ...(last && last.to >= today
      ? { from: last.from, to: last.to }
      : { from: today, to: addDays(today, 6) }),
  };
}

/** null si el periodo vale. Repite lo que exige generate_shopping_list. */
export function periodError(from: string, to: string, today: string): string | null {
  if (to < from) return $localize`Tiene que ser igual o posterior al primer día.`;
  if (to < today) return $localize`Ese periodo ya ha terminado.`;
  return addDays(from, MAX_PERIOD_DAYS - 1) < to ? $localize`Elige como mucho dos meses.` : null;
}
