import { Routes } from '@angular/router';

export default [
  { path: '', loadComponent: () => import('./pages/lists.page').then((m) => m.ListsPage) },
  { path: ':id', loadComponent: () => import('./pages/list.page').then((m) => m.ListPage) },
] satisfies Routes;
