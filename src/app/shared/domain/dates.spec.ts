import { addDays, formatDate, todayIn } from './dates';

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
