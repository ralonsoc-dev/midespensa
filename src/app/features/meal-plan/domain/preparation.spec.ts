import { Lot, Product } from '@features/inventory';
import { coverage, isUnconfirmed, preparationItems } from './preparation';

const product = (id: string, over: Partial<Product> = {}) =>
  ({
    id,
    name: id,
    displayUnit: 'g',
    tracksInventory: true,
    unitWeight: null,
    density: null,
    ...over,
  }) as Product;
const lot = (productId: string, quantity: number, expiresOn: string | null) =>
  ({ productId, quantity, expiresOn }) as Lot;
const base = { optional: false, note: '' };

it('RF-305: resume lo que falta', () => {
  expect(coverage([])).toBeNull();
  expect(coverage([{ needed: 2, missing: 0 }])).toBe('covered');
  expect(coverage([{ needed: 2, missing: 1 }])).toBe('partial');
  expect(
    coverage([
      { needed: 2, missing: 2 },
      { needed: 1, missing: 0 },
    ]),
  ).toBe('partial');
  expect(coverage([{ needed: 2, missing: 2 }])).toBe('uncovered');
});

it('RN-16: solo avisa de recetas pasadas sin confirmar', () => {
  const meal = { status: 'planned' as const, date: '2027-01-04', recipeId: 'r' };
  expect(isUnconfirmed(meal, '2027-01-05')).toBe(true);
  expect(isUnconfirmed(meal, '2027-01-04')).toBe(false);
  expect(isUnconfirmed({ ...meal, recipeId: null }, '2027-01-05')).toBe(false);
  expect(isUnconfirmed({ ...meal, status: 'prepared' }, '2027-01-05')).toBe(false);
});

it('RF-306: propone cantidades exactas en la unidad de cada producto', () => {
  const items = preparationItems(
    [
      { ...base, productId: 'cebolla', quantity: 150, unit: 'g' },
      { ...base, productId: 'cebolla', quantity: 1, unit: 'unit' },
      { ...base, productId: 'arroz', quantity: 100, unit: 'g' },
      { ...base, productId: 'limón', quantity: 1, unit: 'unit', optional: true },
      { ...base, productId: 'sal', quantity: null, unit: null },
      { ...base, productId: 'agua', quantity: 1, unit: 'l' },
    ],
    3,
    2,
    [
      product('cebolla', { displayUnit: 'unit', unitWeight: 150 }),
      product('arroz', { displayUnit: 'kg' }),
      product('limón', { displayUnit: 'unit' }),
      product('sal'),
      product('agua', { displayUnit: 'l', tracksInventory: false }),
    ],
    [
      lot('arroz', 300, null),
      lot('arroz', 200, '2027-01-05'),
      lot('arroz', 999, '2027-01-04'),
      lot('limón', 2, null),
    ],
    '2027-01-05',
  );
  expect(items.map((i) => [i.productId, i.unit, i.available, i.optional])).toEqual([
    ['cebolla', 'unit', 0, false],
    ['arroz', 'kg', 0.5, false],
    ['limón', 'unit', 2, true],
  ]);
  expect(items[0]?.quantity).toBeCloseTo(4 / 3, 10);
  expect(items[1]?.quantity).toBeCloseTo(0.2 / 3, 10);
  expect(items[2]?.quantity).toBe(0);
});
