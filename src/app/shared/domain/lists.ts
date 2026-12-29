/** Copia de la lista con un elemento una posición antes o después. */
export function moveItem<T>(items: readonly T[], index: number, step: -1 | 1): T[] {
  const copy = [...items];
  copy.splice(index + step, 0, ...copy.splice(index, 1));
  return copy;
}
