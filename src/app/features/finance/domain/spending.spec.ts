import {
  budgetFor,
  budgetIn,
  compare,
  periodOf,
  recentPeriods,
  spentIn,
  unitemizedIn,
} from './spending';

const budgets = [
  { month: '2027-02-01', amount: 280 },
  { month: '2026-10-01', amount: 310 },
];

it('RF-701: un mes sin presupuesto propio usa el último anterior', () => {
  expect(budgetFor(budgets, '2026-09-01')).toBeNull();
  expect(budgetFor(budgets, '2026-10-01')?.amount).toBe(310);
  expect(budgetFor(budgets, '2027-01-01')?.amount).toBe(310);
  expect(budgetFor(budgets, '2027-03-01')?.amount).toBe(280);
});

it('reparte el presupuesto entre las semanas, también entre dos meses', () => {
  // 25 a 31 de enero: 7 días de 10 €. 28 de septiembre a 4 de octubre: solo cuentan 4.
  expect(budgetIn(budgets, 'semana', periodOf('semana', '2027-01-27'))).toBe(70);
  expect(budgetIn(budgets, 'semana', periodOf('semana', '2026-10-01'))).toBe(40);
  expect(budgetIn(budgets, 'semana', periodOf('semana', '2026-09-10'))).toBeNull();
  expect(budgetIn([{ month: '2026-01-01', amount: 0 }], 'mes', periodOf('mes', '2026-05-05'))).toBe(
    0,
  );
});

it('calcula los periodos', () => {
  expect(periodOf('mes', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  expect(periodOf('semana', '2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  expect(recentPeriods('mes', '2027-01-31', 3).map((p) => p.from)).toEqual([
    '2026-11-01',
    '2026-12-01',
    '2027-01-01',
  ]);
});

const days = [
  { day: '2027-02-01', total: 10.1 },
  { day: '2027-02-28', total: 20.2 },
  { day: '2027-03-01', total: 30.3 },
  { day: '2027-03-31', total: 1 },
];

it('RF-703: compara un periodo en curso con los mismos días del anterior', () => {
  const march = periodOf('mes', '2027-03-01');
  expect(spentIn(days, march)).toBe(31.3);
  expect(compare(days, 'mes', march, '2027-03-05')).toEqual({
    previous: 10.1,
    difference: 21.2,
    partial: true,
  });
  // El 30 de marzo no existe en febrero: cuenta el mes entero.
  expect(compare(days, 'mes', march, '2027-03-30')?.previous).toBe(30.3);
  expect(compare(days, 'mes', march, '2027-03-31')).toEqual({
    previous: 30.3,
    difference: 1,
    partial: false,
  });
  expect(compare(days, 'mes', march, '2027-02-20')).toBeNull();
});

it('RN-25: separa lo que queda sin desglosar', () => {
  expect(
    unitemizedIn(0.3, [
      { name: 'a', total: 0.1 },
      { name: null, total: 0.2 },
    ]),
  ).toBe(0);
  expect(unitemizedIn(5, [{ name: 'a', total: 6 }])).toBe(-1);
});
