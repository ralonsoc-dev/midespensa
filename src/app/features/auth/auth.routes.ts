import { Routes } from '@angular/router';
import { authGuard, guestGuard, sessionReady } from '@core/auth/auth.guards';

export default [
  {
    path: 'acceso',
    title: $localize`Entrar`,
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'registro',
    title: $localize`Crear una cuenta`,
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'recuperar',
    title: $localize`Recuperar el acceso`,
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/forgot-password.page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'confirmar',
    title: $localize`Confirmar`,
    canActivate: [sessionReady],
    loadComponent: () => import('./pages/confirm.page').then((m) => m.ConfirmPage),
  },
  {
    path: 'nueva-contrasena',
    title: $localize`Contraseña nueva`,
    canActivate: [authGuard],
    loadComponent: () => import('./pages/new-password.page').then((m) => m.NewPasswordPage),
  },
] satisfies Routes;
