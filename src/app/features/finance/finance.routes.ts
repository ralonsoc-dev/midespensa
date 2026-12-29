import { Routes } from '@angular/router';

export default [
  { path: '', loadComponent: () => import('./pages/finance.page').then((m) => m.FinancePage) },
  {
    path: 'precios',
    title: $localize`Precios`,
    loadComponent: () => import('./pages/prices.page').then((m) => m.PricesPage),
  },
  {
    path: 'precios/:id',
    title: $localize`Precio`,
    loadComponent: () => import('./pages/product-prices.page').then((m) => m.ProductPricesPage),
  },
  {
    path: 'desperdicio',
    title: $localize`Desperdicio`,
    loadComponent: () => import('./pages/waste.page').then((m) => m.WastePage),
  },
] satisfies Routes;
