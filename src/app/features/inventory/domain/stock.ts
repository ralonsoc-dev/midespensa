import { addDays } from '@shared/domain/dates';
import { Product } from './product';

export interface Lot {
  id: string;
  productId: string;
  locationId: string | null;
  /** En unidad base. */
  quantity: number;
  expiresOn: string | null;
}

export type ExpiryStatus = 'expired' | 'soon' | 'ok';

/** Lo que caduca hoy todavía se puede usar. */
export function expiryStatus(
  expiresOn: string | null,
  today: string,
  warningDays: number,
): ExpiryStatus {
  if (!expiresOn) return 'ok';
  if (expiresOn < today) return 'expired';
  return expiresOn <= addDays(today, warningDays) ? 'soon' : 'ok';
}

export interface StockSummary {
  /** RN-05: sin contar lo caducado. */
  available: number;
  expired: number;
  /** Primera fecha próxima a caducar, si la hay. */
  soon: string | null;
}

export function summarize(lots: readonly Lot[], today: string, warningDays: number): StockSummary {
  const summary: StockSummary = { available: 0, expired: 0, soon: null };
  for (const lot of lots) {
    const status = expiryStatus(lot.expiresOn, today, warningDays);
    summary[status === 'expired' ? 'expired' : 'available'] += lot.quantity;
    if (status === 'soon' && (!summary.soon || (lot.expiresOn ?? '') < summary.soon)) {
      summary.soon = lot.expiresOn;
    }
  }
  return summary;
}

export interface StockedProduct extends Product {
  stock: StockSummary;
  low: boolean;
}

export function withStock(
  products: readonly Product[],
  lots: readonly Lot[],
  today: string,
  warningDays: number,
): StockedProduct[] {
  return products.map((product) => {
    const own = lots.filter((lot) => lot.productId === product.id);
    const stock = summarize(own, today, warningDays);
    return {
      ...product,
      stock,
      low: product.tracksInventory && !product.archived && stock.available < product.minStock,
    };
  });
}

export type StockFilter = 'all' | 'home' | 'low' | 'soon' | 'expired' | 'archived';

/** Cómo se escriben en la dirección de la página, para enlazar a un filtro. */
const STOCK_FILTER_PARAMS = {
  casa: 'home',
  bajo: 'low',
  pronto: 'soon',
  caducado: 'expired',
} as const satisfies Record<string, StockFilter>;

export function filterFrom(param: string | null): StockFilter {
  return (
    new Map<string, StockFilter>(Object.entries(STOCK_FILTER_PARAMS)).get(param ?? '') ?? 'all'
  );
}

export function inFilter(product: StockedProduct, filter: StockFilter): boolean {
  if (product.archived) return filter === 'archived';
  const { available, expired, soon } = product.stock;
  switch (filter) {
    case 'all':
      return true;
    case 'home':
      return available + expired > 0;
    case 'low':
      return product.low;
    case 'soon':
      return !!soon;
    case 'expired':
      return expired > 0;
    case 'archived':
      return false;
  }
}
