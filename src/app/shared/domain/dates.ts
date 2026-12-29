/** Las fechas de calendario son texto AAAA-MM-DD, como en la base de datos: sin hora ni zona. */

const DAY = 86_400_000;

/** Hoy en una zona horaria. */
export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

const dateFormat = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' });

export function formatDate(date: string): string {
  return dateFormat.format(Date.parse(date));
}

const shortDay = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** «5 ene» */
export function formatShortDay(date: string): string {
  return shortDay.format(Date.parse(date));
}

/** Fecha real y dentro de lo que admite el calendario. */
export function isDate(text: string | null): text is string {
  if (!text || !/^(20\d\d|2100)-\d\d-\d\d$/.test(text)) return false;
  const time = Date.parse(text);
  return !Number.isNaN(time) && addDays(text, 0) === text;
}

/** El lunes de esa semana. */
export function startOfWeek(date: string): string {
  return addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
}

/** El mismo día de otro mes, o el último si ese mes es más corto. */
export function addMonths(date: string, months: number): string {
  const target = new Date(date);
  const day = target.getUTCDate();
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months);
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0));
  target.setUTCDate(Math.min(day, last.getUTCDate()));
  return target.toISOString().slice(0, 10);
}

/** Todos los días entre dos fechas, ambas incluidas. */
export function daysBetween(from: string, to: string): string[] {
  const count = Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
  return Array.from({ length: count }, (_, index) => addDays(from, index));
}

const longDay = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** «martes, 5 de enero» */
export function formatDay(date: string): string {
  return longDay.format(Date.parse(date));
}

const month = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const monthName = new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'UTC' });

/** «ene» */
export function formatMonthName(date: string): string {
  return monthName.format(Date.parse(date));
}

/** «enero de 2027» */
export function formatMonth(date: string): string {
  return month.format(Date.parse(date));
}
