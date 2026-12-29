import { PricePoint, byStore, formatPrice, plot, priceChange } from './price';

const point = (date: string, store: string | null, price: number): PricePoint => ({
  id: date,
  purchaseId: date,
  date,
  store,
  price,
});

it('RF-704: el precio se compara por kilo, litro o unidad', () => {
  expect(formatPrice(0.00175, 'g')).toBe('1,75 €/kg');
  expect(formatPrice(0.00175, 'kg')).toBe('1,75 €/kg');
  expect(formatPrice(0.0009, 'ml')).toBe('0,90 €/l');
  expect(formatPrice(0.2, 'unit')).toBe('0,20 €/ud.');
});

it('calcula cuánto cambia', () => {
  expect(priceChange(1.1, 1)).toBe(0.1);
  expect(priceChange(0.75, 1)).toBe(-0.25);
  expect(priceChange(1.001, 1)).toBeNull();
  expect(priceChange(1, undefined)).toBeNull();
});

it('compara el último precio de cada supermercado', () => {
  const result = byStore([
    point('2027-01-10', 'A', 3),
    point('2027-01-05', 'B', 2),
    point('2027-01-01', 'A', 1),
    point('2027-01-02', null, 2.5),
  ]);
  expect(result.map((p) => [p.store, p.price])).toEqual([
    ['B', 2],
    [null, 2.5],
    ['A', 3],
  ]);
});

it('coloca los precios según su fecha', () => {
  const result = plot([
    point('2027-01-11', 'A', 3),
    point('2027-01-01', 'A', 1),
    point('2027-01-06', 'B', 2),
  ]);
  expect(result.map(({ x, y }) => [x, y])).toEqual([
    [0, 0],
    [50, 50],
    [100, 100],
  ]);
  expect(plot([point('2027-01-01', 'A', 1)])[0]).toMatchObject({ x: 50, y: 50 });
});
