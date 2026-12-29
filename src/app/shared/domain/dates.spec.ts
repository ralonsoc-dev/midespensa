import {
  addDays,
  addMonths,
  daysBetween,
  formatDate,
  formatDay,
  formatMonth,
  isDate,
  startOfWeek,
  todayIn,
} from './dates';

it('hoy depende de la zona horaria del hogar', () => {
  const now = new Date('2026-12-31T23:30:00Z');
  expect(todayIn('Europe/Madrid', now)).toBe('2027-01-01');
  expect(todayIn('Atlantic/Azores', now)).toBe('2026-12-31');
});

it('suma días sin que afecte el cambio de hora', () => {
  expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
});

it('muestra la fecha en castellano', () => expect(formatDate('2027-01-05')).toBe('5 ene 2027'));

it('RF-301: la semana empieza en lunes', () => {
  expect(startOfWeek('2027-01-04')).toBe('2027-01-04');
  expect(startOfWeek('2027-01-10')).toBe('2027-01-04');
  expect(startOfWeek('2027-01-01')).toBe('2026-12-28');
});

it('cambia de mes sin saltarse ninguno', () => {
  expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
  expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
});

it('lista los días aunque cambie la hora', () =>
  expect(daysBetween('2026-10-24', '2026-10-26')).toEqual([
    '2026-10-24',
    '2026-10-25',
    '2026-10-26',
  ]));

it.each([null, '', '2027-02-30', '1999-01-01', '2027-1-1', 'mañana'])(
  '%s no es una fecha',
  (text) => expect(isDate(text)).toBe(false),
);

it('nombra días y meses', () => {
  expect(isDate('2028-02-29')).toBe(true);
  expect(formatDay('2027-01-05')).toBe('martes, 5 de enero');
  expect(formatMonth('2027-01-05')).toBe('enero de 2027');
});
