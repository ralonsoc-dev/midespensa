import { allergenWarnings, shift, visibleDays } from './meal';

it('RF-301: cada vista muestra sus días, con semanas de lunes a domingo', () => {
  expect(visibleDays('dia', '2027-01-06')).toEqual(['2027-01-06']);
  const week = visibleDays('semana', '2027-01-06');
  expect([week.length, week[0], week[6]]).toEqual([7, '2027-01-04', '2027-01-10']);
  const month = visibleDays('mes', '2027-01-06');
  expect([month.length, month[0], month.at(-1)]).toEqual([35, '2026-12-28', '2027-01-31']);
  expect(visibleDays('mes', '2027-02-10')).toHaveLength(28);
});

it('avanza según la vista', () => {
  expect(shift('dia', '2027-01-01', -1)).toBe('2026-12-31');
  expect(shift('semana', '2027-01-04', 1)).toBe('2027-01-11');
  expect(shift('mes', '2027-01-31', 1)).toBe('2027-02-28');
});

it('RF-106: avisa por persona, solo de alergias e intolerancias', () => {
  const preferences = [
    { userId: 'ana', kind: 'allergy', allergenCode: 'milk' },
    { userId: 'ana', kind: 'intolerance', allergenCode: 'milk' },
    { userId: 'ana', kind: 'allergy', allergenCode: 'fish' },
    { userId: 'bea', kind: 'diet', allergenCode: null },
    { userId: 'bea', kind: 'intolerance', allergenCode: 'gluten' },
  ];
  expect(allergenWarnings(new Set(['milk', 'gluten']), preferences)).toEqual([
    { userId: 'ana', codes: ['milk'] },
    { userId: 'bea', codes: ['gluten'] },
  ]);
  expect(allergenWarnings(new Set(), preferences)).toEqual([]);
});
