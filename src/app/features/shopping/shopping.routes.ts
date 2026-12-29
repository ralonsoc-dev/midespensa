import { Routes } from '@angular/router';

/** Fuera del marco de la app: se abre sin sesión ni hogar cargados. */
export const offlineRoutes: Routes = [
  {
    path: 'sin-conexion',
    title: $localize`Sin conexión`,
    loadComponent: () => import('./pages/offline-list.page').then((m) => m.OfflineListPage),
  },
];

export default [
  { path: '', loadComponent: () => import('./pages/lists.page').then((m) => m.ListsPage) },
  {
    path: 'compras',
    title: $localize`Compras`,
    loadComponent: () => import('./pages/purchases.page').then((m) => m.PurchasesPage),
  },
  {
    path: 'compras/nueva',
    title: $localize`Registrar compra`,
    loadComponent: () => import('./pages/confirm.page').then((m) => m.ConfirmPage),
  },
  {
    path: 'compras/:id/editar',
    title: $localize`Corregir compra`,
    loadComponent: () => import('./pages/edit-purchase.page').then((m) => m.EditPurchasePage),
  },
  {
    path: 'compras/:id',
    title: $localize`Compra`,
    loadComponent: () => import('./pages/purchase.page').then((m) => m.PurchasePage),
  },
  { path: ':id', loadComponent: () => import('./pages/list.page').then((m) => m.ListPage) },
  {
    path: ':id/confirmar',
    title: $localize`Confirmar compra`,
    loadComponent: () => import('./pages/confirm.page').then((m) => m.ConfirmPage),
  },
] satisfies Routes;
