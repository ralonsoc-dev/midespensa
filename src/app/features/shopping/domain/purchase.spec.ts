import { Place, Product } from '@features/inventory';
import { drafts, unitemized, unlisted } from './purchase';
import { ShoppingItem } from './shopping-list';

const item = (over: Partial<ShoppingItem>): ShoppingItem => ({
  id: over.productId ?? over.description ?? '',
  productId: null,
  description: null,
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
  ...over,
});
const product = (id: string, over: Partial<Product> = {}) =>
  ({
    id,
    name: id,
    displayUnit: 'g',
    tracksInventory: true,
    archived: false,
    unitWeight: null,
    density: null,
    locationId: null,
    shelfLifeDays: null,
    ...over,
  }) as Product;
const places = [
  { id: 'nevera', name: 'Nevera', archived: false },
  { id: 'vieja', name: 'Vieja', archived: true },
] as Place[];

it('RF-606: propone cantidad, ubicación y caducidad', () => {
  const [arroz, leche] = drafts(
    [
      item({ productId: 'leche', quantity: 2, unit: 'l', expiresOn: '2027-02-01', price: 1.9 }),
      item({ productId: 'arroz', quantity: 1500, unit: 'g', auto: true }),
    ],
    [
      product('arroz', { displayUnit: 'kg', locationId: 'vieja', shelfLifeDays: 30 }),
      product('leche', { displayUnit: 'ml', locationId: 'nevera', shelfLifeDays: 7 }),
    ],
    places,
    '2027-01-01',
  );
  expect(arroz).toMatchObject({
    quantity: 1.5,
    unit: 'kg',
    locationId: '',
    expiresOn: '2027-01-31',
    estimated: true,
  });
  expect(leche).toMatchObject({
    quantity: 2,
    unit: 'l',
    locationId: 'nevera',
    expiresOn: '2027-02-01',
    estimated: false,
    price: 1.9,
  });
});

it('solo incluye lo marcado y sin comprar, y distingue lo que no entra en la despensa', () => {
  const result = drafts(
    [
      item({ description: 'pilas' }),
      item({ description: 'no', checked: false }),
      item({ description: 'ya', purchased: true }),
      item({ productId: 'agua' }),
      item({ productId: 'arroz', actualQuantity: 1, actualUnit: 'kg', quantity: 600, unit: 'g' }),
    ],
    [product('agua', { tracksInventory: false }), product('arroz')],
    places,
    '2027-01-01',
  );
  expect(result.map((d) => [d.name, d.stocked, d.quantity, d.unit])).toEqual([
    ['agua', false, null, 'g'],
    ['arroz', true, 1, 'kg'],
    ['pilas', false, null, ''],
  ]);
});

it('RF-702: propone igual lo que no viene de una lista', () => {
  const lines = [
    unlisted('1', { productId: 'arroz', description: null }),
    unlisted('2', { productId: null, description: 'pilas' }),
  ];
  expect(
    drafts(lines, [product('arroz', { shelfLifeDays: 30 })], places, '2027-01-01'),
  ).toMatchObject([
    { itemId: '1', productId: 'arroz', stocked: true, unit: 'g', expiresOn: '2027-01-31' },
    { itemId: '2', productId: null, name: 'pilas', stocked: false, needed: '' },
  ]);
});

it('RN-25: calcula lo que queda sin desglosar', () => {
  expect(unitemized(0.3, [{ price: 0.1 }, { price: 0.2 }])).toBe(0);
  expect(unitemized(10, [{ price: 3.5 }, { price: null }])).toBe(6.5);
  expect(unitemized(5, [{ price: 6 }])).toBe(-1);
});
