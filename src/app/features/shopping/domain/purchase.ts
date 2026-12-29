import { Place, Product } from '@features/inventory';
import { addDays } from '@shared/domain/dates';
import { sumMoney } from '@shared/domain/money';
import { UnitCode, convertQuantity, convertibleUnits } from '@shared/domain/units';
import { ShoppingItem, neededAmount } from './shopping-list';

/** Una línea por confirmar, con lo que se propone para cada campo. */
export interface PurchaseDraft {
  itemId: string;
  productId: string | null;
  name: string;
  /** Entra en la despensa: necesita cantidad. */
  stocked: boolean;
  needed: string;
  units: UnitCode[];
  quantity: number | null;
  unit: string;
  price: number | null;
  locationId: string;
  expiresOn: string;
  /** La caducidad sale de la duración habitual del producto. */
  estimated: boolean;
}

export interface PurchaseSummary {
  id: string;
  store: string | null;
  date: string;
  total: number;
  lines: number;
}

export interface PurchaseLine {
  id: string;
  name: string;
  quantity: number | null;
  unit: UnitCode | null;
  price: number | null;
}

export interface Purchase extends Omit<PurchaseSummary, 'lines'> {
  /** null si la persona ya no está. */
  author: string | null;
  lines: PurchaseLine[];
}

export interface PurchaseFilters {
  store: string;
  from: string;
  to: string;
}

/** RF-606: propone lo anotado en la lista o, si no, lo que hacía falta. */
export function drafts(
  items: readonly ShoppingItem[],
  products: readonly Product[],
  locations: readonly Place[],
  today: string,
): PurchaseDraft[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const active = new Set(locations.filter((l) => !l.archived).map((l) => l.id));
  return items
    .filter((item) => item.checked && !item.purchased)
    .map((item) => {
      const product = item.productId ? byId.get(item.productId) : undefined;
      const stocked = !!product?.tracksInventory && !product.archived;
      const { locationId = null, shelfLifeDays = null } = product ?? {};
      return {
        itemId: item.id,
        productId: item.productId,
        name: product?.name ?? item.description ?? '',
        stocked,
        needed: neededAmount(item, product),
        units: product ? convertibleUnits(product.displayUnit, product) : [],
        ...amount(item, product),
        price: item.price,
        locationId: locationId && active.has(locationId) ? locationId : '',
        expiresOn:
          item.expiresOn ??
          (stocked && shelfLifeDays !== null ? addDays(today, shelfLifeDays) : ''),
        estimated: !item.expiresOn && shelfLifeDays !== null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/** Una línea para comprar algo que no estaba en ninguna lista (RF-702). */
export function unlisted(
  id: string,
  what: Pick<ShoppingItem, 'productId' | 'description'>,
): ShoppingItem {
  return {
    ...what,
    id,
    quantity: null,
    unit: null,
    auto: false,
    origins: [],
    checked: true,
    purchased: false,
    actualQuantity: null,
    actualUnit: null,
    price: null,
    expiresOn: null,
  };
}

/** Lo automático está en unidad base y se propone en la del producto. */
function amount(
  item: ShoppingItem,
  product: Product | undefined,
): { quantity: number | null; unit: string } {
  if (item.actualQuantity !== null && item.actualUnit) {
    return { quantity: item.actualQuantity, unit: item.actualUnit };
  }
  const unit = item.unit ?? product?.displayUnit ?? '';
  if (item.quantity === null || !item.unit || !product || !item.auto) {
    return { quantity: item.quantity, unit };
  }
  const converted = convertQuantity(item.quantity, item.unit, product.displayUnit, product);
  return converted === null
    ? { quantity: item.quantity, unit }
    : { quantity: Math.round(converted * 1000) / 1000, unit: product.displayUnit };
}

/** RN-25: lo que el total no explica. Es negativo si hubo un descuento. */
export function unitemized(total: number, lines: readonly { price: number | null }[]): number {
  return sumMoney([total, -sumMoney(lines.map((line) => line.price))]);
}
