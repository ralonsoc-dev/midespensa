import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { OfflineListStore } from '@core/offline/data/offline-list.store';
import { AuthService } from './auth.service';

/** Para páginas abiertas a cualquiera que muestran algo distinto según haya sesión o no. */
export const sessionReady: CanActivateFn = async () => {
  await inject(AuthService).ready;
  return true;
};

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const offline = inject(OfflineListStore);
  if (await offline.insteadOf(auth.ready)) return router.createUrlTree(['/sin-conexion']);
  await auth.ready;
  if (auth.user()) return true;
  // Si queda copia, la sesión sigue guardada: solo ha faltado conexión para renovarla.
  return router.createUrlTree([offline.get() ? '/sin-conexion' : '/acceso']);
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  return auth.user() ? router.createUrlTree(['/inicio']) : true;
};
