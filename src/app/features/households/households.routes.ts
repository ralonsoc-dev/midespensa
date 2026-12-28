import { Routes } from '@angular/router';
import { authGuard, sessionReady } from '@core/auth/auth.guards';

/** Pantallas fuera de la navegación principal. */
export const onboardingRoutes: Routes = [
  {
    path: 'bienvenida',
    title: $localize`Crear hogar`,
    canActivate: [authGuard],
    loadComponent: () => import('./pages/new-household.page').then((m) => m.NewHouseholdPage),
  },
  {
    path: 'invitacion',
    title: $localize`Invitación`,
    canActivate: [sessionReady],
    loadComponent: () => import('./pages/invitation.page').then((m) => m.InvitationPage),
  },
];

/** Apartados de Ajustes. */
export const householdSettingsRoutes: Routes = [
  {
    path: 'hogar',
    title: $localize`Hogar`,
    loadComponent: () => import('./pages/household.page').then((m) => m.HouseholdPage),
  },
  {
    path: 'preferencias',
    title: $localize`Preferencias alimentarias`,
    loadComponent: () => import('./pages/preferences.page').then((m) => m.PreferencesPage),
  },
  {
    path: 'cuenta',
    title: $localize`Cuenta`,
    loadComponent: () => import('./pages/account.page').then((m) => m.AccountPage),
  },
];
