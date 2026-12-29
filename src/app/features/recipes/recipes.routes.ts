import { Routes } from '@angular/router';

export default [
  { path: '', loadComponent: () => import('./pages/recipes.page').then((m) => m.RecipesPage) },
  {
    path: 'nueva',
    title: $localize`Nueva receta`,
    loadComponent: () => import('./pages/recipe-form.page').then((m) => m.RecipeFormPage),
  },
  {
    path: ':id',
    title: $localize`Receta`,
    loadComponent: () => import('./pages/recipe.page').then((m) => m.RecipePage),
  },
  {
    path: ':id/editar',
    title: $localize`Editar receta`,
    loadComponent: () => import('./pages/recipe-form.page').then((m) => m.RecipeFormPage),
  },
] satisfies Routes;
