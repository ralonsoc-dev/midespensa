export type UnitCode = 'g' | 'kg' | 'ml' | 'l' | 'tsp' | 'tbsp' | 'cup' | 'unit';
export type BaseUnit = 'g' | 'ml' | 'unit';
export type Dimension = 'mass' | 'volume' | 'count';

interface Unit {
  dimension: Dimension;
  factor: number;
  symbol: string;
}

/** Copia de la tabla `units`. supabase/tests/unit-conversions.json comprueba que coinciden. */
export const UNITS: Record<UnitCode, Unit> = {
  g: { dimension: 'mass', factor: 1, symbol: $localize`g` },
  kg: { dimension: 'mass', factor: 1000, symbol: $localize`kg` },
  ml: { dimension: 'volume', factor: 1, symbol: $localize`ml` },
  l: { dimension: 'volume', factor: 1000, symbol: $localize`l` },
  tsp: { dimension: 'volume', factor: 5, symbol: $localize`cdta.` },
  tbsp: { dimension: 'volume', factor: 15, symbol: $localize`cda.` },
  cup: { dimension: 'volume', factor: 250, symbol: $localize`taza` },
  unit: { dimension: 'count', factor: 1, symbol: $localize`ud.` },
};

const BASE_UNITS: Record<Dimension, BaseUnit> = { mass: 'g', volume: 'ml', count: 'unit' };

export function baseUnit(unit: UnitCode): BaseUnit {
  return BASE_UNITS[UNITS[unit].dimension];
}

export interface Equivalences {
  unitWeight: number | null;
  density: number | null;
}

/** Gramos que pesa una unidad base de la magnitud. */
function gramsPerBase(dimension: Dimension, { unitWeight, density }: Equivalences): number | null {
  if (dimension === 'mass') return 1;
  return dimension === 'volume' ? density : unitWeight;
}

/** RN-08 y RN-09. Devuelve null si faltan equivalencias. Repite private.convert_quantity. */
export function convertQuantity(
  quantity: number,
  from: UnitCode,
  to: UnitCode,
  equivalences: Equivalences = { unitWeight: null, density: null },
): number | null {
  const source = UNITS[from];
  const target = UNITS[to];
  const base = quantity * source.factor;
  if (source.dimension === target.dimension) return base / target.factor;
  const sourceGrams = gramsPerBase(source.dimension, equivalences);
  const targetGrams = gramsPerBase(target.dimension, equivalences);
  if (!sourceGrams || !targetGrams) return null;
  return (base * sourceGrams) / targetGrams / target.factor;
}

/** Unidades en las que se puede escribir una cantidad del producto. */
export function convertibleUnits(unit: UnitCode, equivalences: Equivalences): UnitCode[] {
  return (Object.keys(UNITS) as UnitCode[]).filter(
    (code) => convertQuantity(1, code, unit, equivalences) !== null,
  );
}

/** Qué tiene que indicar el producto para poder convertir entre dos unidades (RN-10). */
export function missingEquivalences(
  from: UnitCode,
  to: UnitCode,
  { unitWeight, density }: Equivalences,
): (keyof Equivalences)[] {
  const dimensions = [UNITS[from].dimension, UNITS[to].dimension];
  if (dimensions[0] === dimensions[1]) return [];
  const missing: (keyof Equivalences)[] = [];
  if (dimensions.includes('count') && !unitWeight) missing.push('unitWeight');
  if (dimensions.includes('volume') && !density) missing.push('density');
  return missing;
}

/** Muestra una cantidad que ya está en su unidad, redondeada solo para leerla. */
export function formatAmount(quantity: number, unit: UnitCode): string {
  const value = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(quantity);
  return `${value} ${UNITS[unit].symbol}`;
}

/** Muestra una cantidad guardada en unidad base, por ejemplo 1500 g como «1,5 kg». */
export function formatQuantity(quantity: number, unit: UnitCode): string {
  const value = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 }).format(
    quantity / UNITS[unit].factor,
  );
  return `${value} ${UNITS[unit].symbol}`;
}
