import { UNITS, UnitCode, baseUnit } from '@shared/domain/units';

export interface PricePoint {
  id: string;
  purchaseId: string;
  date: string;
  store: string | null;
  /** Por unidad base: gramo, mililitro o unidad. */
  price: number;
}

export interface ProductPrice {
  id: string;
  name: string;
  unit: UnitCode;
  last: PricePoint;
  /** Cuánto ha cambiado desde la compra anterior: 0,1 es un 10 % más caro. */
  change: number | null;
}

/** La unidad en la que se compara un precio, sea cual sea el formato: kilo, litro o unidad. */
function priceUnit(unit: UnitCode): UnitCode {
  const units = { g: 'kg', ml: 'l', unit: 'unit' } as const;
  return units[baseUnit(unit)];
}

/** RF-704: «1,75 €/kg». */
export function formatPrice(price: number, unit: UnitCode): string {
  const per = priceUnit(unit);
  const value = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price * UNITS[per].factor);
  return `${value} €/${UNITS[per].symbol}`;
}

/** null si es el primero o si, redondeado, no ha cambiado. */
export function priceChange(last: number, previous: number | undefined): number | null {
  if (!previous) return null;
  const change = Math.round((last / previous - 1) * 100) / 100;
  return change || null;
}

/** El último precio en cada supermercado, del más barato al más caro. */
export function byStore(points: readonly PricePoint[]): PricePoint[] {
  const last = new Map<string | null, PricePoint>();
  for (const point of points) {
    const known = last.get(point.store);
    if (!known || known.date < point.date) last.set(point.store, point);
  }
  return [...last.values()].sort((a, b) => a.price - b.price);
}

export interface PlottedPoint extends PricePoint {
  /** Porcentajes desde la izquierda y desde abajo. */
  x: number;
  y: number;
}

/** Sitúa cada precio según su fecha y entre el mínimo y el máximo. */
export function plot(points: readonly PricePoint[]): PlottedPoint[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const times = sorted.map((p) => Date.parse(p.date));
  const prices = sorted.map((p) => p.price);
  const place = (value: number, all: number[]) => {
    const low = Math.min(...all);
    const range = Math.max(...all) - low;
    return range ? ((value - low) / range) * 100 : 50;
  };
  return sorted.map((point) => ({
    ...point,
    x: place(Date.parse(point.date), times),
    y: place(point.price, prices),
  }));
}
