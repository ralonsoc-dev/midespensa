import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { OfflineListStore } from '@core/offline/data/offline-list.store';
import { HouseholdContext } from './household-context';
import { PendingInvitation } from './pending-invitation';

/** Lleva a la invitación pendiente o a crear un hogar antes de entrar en la aplicación. */
export const householdGuard: CanActivateFn = async () => {
  const context = inject(HouseholdContext);
  const router = inject(Router);
  const offline = inject(OfflineListStore);
  const invitation = inject(PendingInvitation).get();
  // Angular evalúa todas las protecciones a la vez: hay que esperar aquí a que haya sesión.
  await inject(AuthService).ready;
  if (invitation) return router.createUrlTree(['/invitacion']);
  const loading = context.load();
  if (await offline.insteadOf(loading)) return router.createUrlTree(['/sin-conexion']);
  await loading;
  // Si la carga falla se entra igualmente: la pantalla principal muestra el error y el reintento.
  if (context.error() || context.active()) return true;
  return router.createUrlTree(['/bienvenida']);
};
