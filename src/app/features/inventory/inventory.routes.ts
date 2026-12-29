import { Routes } from '@angular/router';

export default [
  { path: '', loadComponent: () => import('./pages/inventory.page').then((m) => m.InventoryPage) },
  {
    path: 'productos/nuevo',
    title: $localize`Nuevo producto`,
    loadComponent: () => import('./pages/product.page').then((m) => m.ProductPage),
  },
  {
    path: 'productos/:id',
    title: $localize`Producto`,
    loadComponent: () => import('./pages/product.page').then((m) => m.ProductPage),
  },
] satisfies Routes;

/** Apartado de Ajustes. */
export const inventorySettingsRoutes: Routes = [
  {
    path: 'categorias',
    title: $localize`Categorías y ubicaciones`,
    loadComponent: () => import('./pages/places.page').then((m) => m.PlacesPage),
  },
];
