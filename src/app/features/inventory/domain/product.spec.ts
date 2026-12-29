import { Product, fromForm, groupByCategory, toForm } from './product';

const product = (over: Partial<Product>): Product => ({
  id: 'p',
  name: 'Arroz',
  categoryId: null,
  displayUnit: 'kg',
  minStock: 1500,
  tracksInventory: true,
  unitWeight: null,
  density: null,
  allergens: [],
  locationId: null,
  shelfLifeDays: null,
  archived: false,
  ...over,
});

it('el mínimo se escribe en la unidad mostrada y se guarda en la unidad base', () => {
  const form = toForm(product({}));
  expect(form.minStock).toBe(1.5);
  expect(fromForm({ ...form, minStock: 2 }).minStock).toBe(2000);
  expect(fromForm({ ...form, minStock: null }).minStock).toBe(0);
});

it('abrir y guardar sin cambios conserva el producto', () => {
  const original = product({
    categoryId: 'c',
    locationId: 'l',
    allergens: ['milk'],
    density: 1.03,
  });
  expect({ ...fromForm(toForm(original)), id: 'p', archived: false }).toEqual(original);
});

it('agrupa en el orden de las categorías y deja al final lo que no tiene', () => {
  const categories = [
    { id: 'b', name: 'Bebidas', archived: false },
    { id: 'a', name: 'Aves', archived: false },
    { id: 'z', name: 'Vacía', archived: false },
  ];
  const groups = groupByCategory(
    [
      product({ id: '1' }),
      product({ id: '2', categoryId: 'a' }),
      product({ id: '3', categoryId: 'b' }),
    ],
    categories,
    'Sin categoría',
  );
  expect(groups.map((g) => [g.name, g.products.map((p) => p.id)])).toEqual([
    ['Bebidas', ['3']],
    ['Aves', ['2']],
    ['Sin categoría', ['1']],
  ]);
});
