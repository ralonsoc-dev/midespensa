import { AvailableProduct, classify, missingProducts } from './availability';
import { Ingredient, formatMinutes, parseTags, scale, totalMinutes } from './recipe';

const product = (id: string, available: number, over: Partial<AvailableProduct> = {}) =>
  [
    id,
    {
      id,
      displayUnit: 'g',
      tracksInventory: true,
      unitWeight: null,
      density: null,
      stock: { available },
      ...over,
    },
  ] as [string, AvailableProduct];
const ingredient = (
  productId: string,
  quantity: number | null,
  over: Partial<Ingredient> = {},
): Ingredient => ({
  productId,
  quantity,
  unit: quantity === null ? null : 'g',
  optional: false,
  note: '',
  ...over,
});

it('RN-11: escala sin redondear', () => {
  expect(scale(300, 4, 6)).toBe(450);
  expect(scale(1, 3, 2)).toBeCloseTo(0.6666667, 6);
  expect(scale(scale(1, 3, 2), 2, 3)).toBeCloseTo(1, 12);
});

it('RF-506: ignora opcionales, al gusto y productos sin control', () => {
  const recipe = {
    servings: 2,
    ingredients: [
      ingredient('opcional', 100, { optional: true }),
      ingredient('sal', null),
      ingredient('agua', 1000),
      ingredient('arroz', 200),
    ],
  };
  const products = new Map([
    product('opcional', 0),
    product('sal', 0),
    product('agua', 0, { tracksInventory: false }),
    product('arroz', 200),
  ]);
  expect(missingProducts(recipe, 2, products)).toEqual([]);
  // RF-504: con más comensales ya no llega.
  expect(missingProducts(recipe, 3, products)).toEqual([{ productId: 'arroz', quantity: 100 }]);
});

it('RN-09: suma el mismo producto aunque se mida de dos formas', () => {
  const products = new Map([product('cebolla', 2, { displayUnit: 'unit', unitWeight: 150 })]);
  const recipe = {
    servings: 1,
    ingredients: [ingredient('cebolla', 150), ingredient('cebolla', 2, { unit: 'unit' as const })],
  };
  expect(missingProducts(recipe, 1, products)).toEqual([{ productId: 'cebolla', quantity: 1 }]);
});

it('los decimales no inventan faltas', () => {
  const recipe = { servings: 3, ingredients: [ingredient('a', 0.1), ingredient('a', 0.2)] };
  expect(missingProducts(recipe, 3, new Map([product('a', 0.3)]))).toEqual([]);
});

it.each([
  [0, 'ready'],
  [1, 'few'],
  [2, 'few'],
  [3, 'many'],
])('RF-506: con %i faltas es %s', (count, expected) => {
  const ingredients = [ingredient('a', 1)];
  const missing = Array.from({ length: count }, () => ({ productId: 'a', quantity: 1 }));
  expect(classify({ ingredients }, missing)).toBe(expected);
});

it('una receta sin ingredientes no se clasifica', () =>
  expect(classify({ ingredients: [] }, [])).toBeNull());

it('muestra tiempos y limpia etiquetas', () => {
  expect(totalMinutes({ prepMinutes: null, cookMinutes: null })).toBeNull();
  expect(totalMinutes({ prepMinutes: 10, cookMinutes: null })).toBe(10);
  expect([0, 45, 60, 95].map(formatMinutes)).toEqual(['0 min', '45 min', '1 h', '1 h 35 min']);
  expect(parseTags(' Cena, rápida,, cena ')).toEqual(['cena', 'rápida']);
});
