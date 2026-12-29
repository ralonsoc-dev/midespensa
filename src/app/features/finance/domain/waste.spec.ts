import { Waste, groupWaste, wasteValue } from './waste';

const row = (over: Partial<Waste>): Waste => ({
  month: '2027-01-01',
  productId: 'a',
  name: 'a',
  unit: 'g',
  category: null,
  reason: 'expired',
  quantity: 100,
  value: 0,
  unvalued: 0,
  ...over,
});

it('RF-706: suma por motivo y avisa de lo que no se puede valorar', () => {
  const rows = [
    row({ value: 0.1 }),
    row({ reason: 'other', value: 1.5 }),
    row({ value: 0.2, unvalued: 50 }),
  ];
  expect(wasteValue(rows)).toBe(1.8);
  expect(groupWaste(rows, (r) => r.reason)).toEqual([
    { key: 'other', value: 1.5, unvalued: false },
    { key: 'expired', value: 0.3, unvalued: true },
  ]);
});
