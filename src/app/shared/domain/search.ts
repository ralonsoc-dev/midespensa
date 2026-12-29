const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** Busca sin distinguir mayúsculas ni tildes. */
export function matches(text: string, query: string): boolean {
  return normalize(text).includes(normalize(query));
}
