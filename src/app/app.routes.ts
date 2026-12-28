import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  {
    path: 'inicio',
    title: $localize`Inicio`,
    loadChildren: () => import('@features/dashboard/dashboard.routes'),
  },
  {
    path: 'menu',
    title: $localize`Menú`,
    loadChildren: () => import('@features/meal-plan/meal-plan.routes'),
  },
  {
    path: 'compra',
    title: $localize`Lista de la compra`,
    loadChildren: () => import('@features/shopping/shopping.routes'),
  },
  {
    path: 'despensa',
    title: $localize`Despensa`,
    loadChildren: () => import('@features/inventory/inventory.routes'),
  },
  {
    path: 'recetas',
    title: $localize`Recetas`,
    loadChildren: () => import('@features/recipes/recipes.routes'),
  },
  {
    path: 'gastos',
    title: $localize`Gastos`,
    loadChildren: () => import('@features/finance/finance.routes'),
  },
  {
    path: 'ajustes',
    title: $localize`Ajustes`,
    loadChildren: () => import('@features/settings/settings.routes'),
  },
  { path: '**', redirectTo: 'inicio' },
];
