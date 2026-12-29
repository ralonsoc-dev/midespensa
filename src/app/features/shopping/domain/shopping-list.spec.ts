import { Place, Product } from '@features/inventory';
import { ShoppingItem, defaultOptions, groupItems, periodError } from './shopping-list';

const item = (over: Partial<ShoppingItem>): ShoppingItem => ({
  id: over.productId ?? over.description ?? '',
  productId: null,
  description: null,
  quantity: null,
  unit: null,
  auto: false,
  origins: [],
  checked: false,
  purchased: false,
  actualQuantity: null,
  actualUnit: null,
  price: null,
  expiresOn: null,
  ...over,
});
const product = (id: string, categoryId: string | null, displayUnit = 'g') =>
  ({ id, name: id, categoryId, displayUnit }) as Product;
const place = (id: string) => ({ id, name: id, archived: false }) as Place;

it('RF-603: agrupa en el orden del hogar y deja el resto al final', () => {
  const groups = groupItems(
    [
      item({ description: 'pilas' }),
      item({ productId: 'yogur' }),
      item({ productId: 'pera' }),
      item({ productId: 'leche' }),
      item({ productId: 'suelto' }),
    ],
    [
      product('pera', 'fruta'),
      product('yogur', 'lácteos'),
      product('leche', 'lácteos'),
      product('suelto', null),
    ],
    [place('lácteos'), place('carne'), place('fruta')],
  );
  expect(groups.map((g) => [g.id, g.items.map((i) => i.name)])).toEqual([
    ['lácteos', ['leche', 'yogur']],
    ['fruta', ['pera']],
    ['', ['pilas', 'suelto']],
  ]);
});

it('RF-602: muestra la cantidad en la unidad del producto y de dónde sale', () => {
  const [group] = groupItems(
    [
      item({
        productId: 'arroz',
        auto: true,
        quantity: 1500,
        unit: 'g',
        origins: [
          { date: '2027-01-05', title: 'Paella' },
          { date: '2027-01-06', title: 'Sushi' },
          { date: '2027-01-07', title: 'Paella' },
          { date: null, title: null },
        ],
      }),
      item({ productId: 'patata', quantity: 2, unit: 'kg' }),
      item({ description: 'velas' }),
    ],
    [product('arroz', null, 'kg'), product('patata', null)],
    [],
  );
  expect(group?.items.map((i) => [i.amount, i.reason])).toEqual([
    ['1,5 kg', 'Paella (5 ene, 7 ene), Sushi (6 ene), reponer el mínimo'],
    ['2 kg', ''],
    ['', ''],
  ]);
});

it('RF-605: lo anotado al comprar sustituye a lo que hacía falta', () => {
  const [group] = groupItems(
    [
      item({
        description: 'pan',
        quantity: 1,
        unit: 'unit',
        actualQuantity: 2,
        actualUnit: 'unit',
        price: 1.5,
      }),
    ],
    [],
    [],
  );
  expect(group?.items[0]?.amount.replace(/\s/g, ' ')).toBe('2 ud. · 1,50 €');
});

it('propone el último periodo solo si sigue vigente', () => {
  const last = {
    from: '2027-01-01',
    to: '2027-01-07',
    includeOptional: true,
    includeMinStock: false,
  };
  expect(defaultOptions(last, '2027-01-07')).toEqual(last);
  expect(defaultOptions(last, '2027-01-08')).toMatchObject({
    from: '2027-01-08',
    to: '2027-01-14',
    includeOptional: true,
  });
});

it('comprueba el periodo como la base de datos', () => {
  expect(periodError('2027-01-01', '2027-01-07', '2027-01-07')).toBeNull();
  expect(periodError('2027-01-01', '2027-03-03', '2027-01-01')).toBeNull();
  expect(periodError('2027-01-01', '2027-03-04', '2027-01-01')).toContain('dos meses');
  expect(periodError('2027-01-02', '2027-01-01', '2027-01-01')).toContain('posterior');
  expect(periodError('2027-01-01', '2027-01-06', '2027-01-07')).toContain('terminado');
});
