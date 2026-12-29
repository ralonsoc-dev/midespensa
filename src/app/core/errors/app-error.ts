/** Error con un código estable que la interfaz sabe explicar. */
export class AppError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const MESSAGES: Record<string, string> = {
  network: $localize`No hay conexión con el servidor. Comprueba tu conexión e inténtalo de nuevo.`,
  invalid_credentials: $localize`El correo o la contraseña no son correctos.`,
  email_not_confirmed: $localize`Esta cuenta está sin activar. Avisa a quien la creó.`,
  weak_password: $localize`Esa contraseña es demasiado fácil de adivinar. Elige otra.`,
  same_password: $localize`La contraseña nueva debe ser distinta de la anterior.`,
  otp_expired: $localize`El enlace ha caducado o ya se ha usado. Pide uno nuevo.`,
  over_email_send_rate_limit: $localize`Se han enviado demasiados correos. Espera unos minutos.`,
  over_request_rate_limit: $localize`Demasiados intentos. Espera unos minutos.`,
  not_allowed: $localize`No tienes permiso para hacer esto.`,
  duplicate: $localize`Ya hay uno igual.`,
  invalid_quantity: $localize`Esa cantidad no es válida.`,
  unit_not_convertible: $localize`Este producto no se puede medir así. Añade antes su equivalencia.`,
  insufficient_stock: $localize`No hay tanta cantidad disponible.`,
  product_not_tracked: $localize`Este producto está archivado o no controla sus existencias.`,
  product_has_stock: $localize`Todavía quedan existencias. Gástalas o ajústalas a cero antes.`,
  unit_locked: $localize`Ya tiene movimientos: no se puede pasar a otra clase de medida.`,
  equivalence_in_use: $localize`Alguna receta usa esta equivalencia. Corrígela, pero no la quites.`,
  photo_invalid: $localize`No se ha podido leer la foto. Usa una imagen JPEG, PNG o WebP.`,
  invalid_dates: $localize`Elige una fecha que no coincida con lo que copias.`,
  nothing_to_copy: $localize`No hay comidas que copiar.`,
  meal_locked: $localize`Esta comida ya está preparada o se ha quitado. Recarga la página.`,
  meal_not_prepared: $localize`Esta comida ya no está preparada. Recarga la página.`,
  invalid_period: $localize`Elige un periodo que no haya terminado y de dos meses como mucho.`,
  list_archived: $localize`Esta lista está archivada. Recupérala para cambiarla.`,
  item_gone: $localize`Esa línea acaba de cambiar en otro dispositivo. Revisa la lista.`,
  items_changed: $localize`La lista ha cambiado en otro dispositivo. Vuelve a ella y confirma otra vez.`,
  invalid_purchase_date: $localize`Elige el día de la compra: hoy o uno anterior.`,
  invalid_amount: $localize`Revisa los importes.`,
  empty_purchase: $localize`Marca antes lo que has comprado.`,
  key_reused: $localize`Esta operación ya se había guardado. Cierra y revisa las existencias.`,
  last_owner: $localize`El hogar se quedaría sin propietario. Nombra antes a otra persona o elimina el hogar.`,
  member_not_found: $localize`Esa persona ya no forma parte del hogar.`,
  invitation_invalid: $localize`Esta invitación no es válida o se ha anulado. Pide un enlace nuevo.`,
  invitation_used: $localize`Esta invitación ya se ha usado. Pide un enlace nuevo.`,
  invitation_expired: $localize`Esta invitación ha caducado. Pide un enlace nuevo.`,
  invitation_other_email: $localize`Esta invitación es para otro correo. Entra con la cuenta correspondiente.`,
};

export function errorMessage(error: unknown): string {
  const known = error instanceof AppError ? MESSAGES[error.code] : undefined;
  return known ?? $localize`Algo ha fallado. Inténtalo de nuevo.`;
}

interface BackendError {
  code?: string | undefined;
  message: string;
  name?: string;
}

/** Traduce los errores de Supabase Auth y PostgREST a un AppError. */
export function toAppError(error: BackendError): AppError {
  if (/fetch|network|load failed/i.test(`${error.name ?? ''} ${error.message}`))
    return new AppError('network');
  switch (error.code) {
    case 'P0001': // raise exception 'codigo'
      return new AppError(error.message);
    case '42501':
      return new AppError('not_allowed');
    case '23505':
      return new AppError('duplicate');
    default:
      return new AppError(error.code ?? 'unknown');
  }
}

/** Devuelve los datos de una respuesta de Supabase o lanza su error. */
export function unwrap<T>(result: {
  data: T;
  error: BackendError | null;
  status?: number;
}): NonNullable<T> {
  // Sin conexión, supabase-js devuelve 0 y el service worker responde 504.
  // Se mira el código porque cada navegador describe el fallo con otras palabras.
  if (result.error && (result.status === 0 || result.status === 504)) throw new AppError('network');
  if (result.error) throw toAppError(result.error);
  return result.data as NonNullable<T>;
}
