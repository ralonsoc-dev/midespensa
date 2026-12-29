import { Routes } from '@angular/router';

export default [
  { path: '', loadComponent: () => import('./pages/lists.page').then((m) => m.ListsPage) },
  {
    path: 'compras',
    title: $localize`Compras`,
    loadComponent: () => import('./pages/purchases.page').then((m) => m.PurchasesPage),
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
