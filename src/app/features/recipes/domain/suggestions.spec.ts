import { RecipeSummary } from './recipe';
import { SuggestionProduct, suggestRecipes } from './suggestions';

const product = (id: string, available: number, soon: string | null = null): SuggestionProduct => ({
  id,
  name: id,
  displayUnit: 'g',
  tracksInventory: true,
  unitWeight: null,
  density: null,
  stock: { available, soon },
});
const recipe = (title: string, products: string[], over: Partial<RecipeSummary> = {}) =>
  ({
    id: title,
    title,
    servings: 2,
    archived: false,
    ingredients: products.map((productId) => ({
      productId,
      quantity: 100,
      unit: 'g',
      optional: false,
      note: '',
    })),
    ...over,
  }) as RecipeSummary;
const products = [
  product('arroz', 1000),
  product('leche', 500, '2027-01-02'),
  product('pollo', 500, '2027-01-01'),
  product('nada', 0),
  product('cero', 0),
];
const expiries = new Map([
  ['arroz', '2028-01-01'],
  ['leche', '2027-01-02'],
  ['pollo', '2027-01-01'],
]);

it('RF-202: primero lo que se puede cocinar y, entre ello, lo que antes caduca', () => {
  const result = suggestRecipes(
    [
      recipe('faltan dos', ['nada', 'cero']),
      recipe('falta una', ['pollo', 'nada']),
      recipe('con arroz', ['arroz']),
      recipe('con leche', ['arroz', 'leche']),
      recipe('con pollo', ['leche', 'pollo']),
    ],
    products,
    expiries,
  );
  expect(result.map((r) => [r.title, r.status])).toEqual([
    ['con pollo', 'ready'],
    ['con leche', 'ready'],
    ['con arroz', 'ready'],
    ['falta una', 'few'],
    ['faltan dos', 'few'],
  ]);
  expect(result[0]?.uses).toEqual({ name: 'pollo', date: '2027-01-01' });
  expect(result[2]?.uses).toBeNull();
});

it('deja fuera las archivadas y las que no tienen ingredientes, y se queda con cinco', () => {
  const many = Array.from({ length: 7 }, (_, i) => recipe(`receta ${i}`, ['arroz']));
  const result = suggestRecipes(
    [recipe('a archivada', ['arroz'], { archived: true }), recipe('a vacía', []), ...many],
    products,
    expiries,
  );
  expect(result).toHaveLength(5);
  expect(result[0]?.title).toBe('receta 0');
});
