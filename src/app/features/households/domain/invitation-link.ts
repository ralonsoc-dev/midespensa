/** Extrae el token de un enlace de invitación pegado entero o del token suelto. */
export function invitationToken(text: string): string | null {
  return /(?:^|#)([0-9a-f]{64})$/.exec(text.trim())?.[1] ?? null;
}
