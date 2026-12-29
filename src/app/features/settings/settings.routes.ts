import { Routes } from '@angular/router';
import { householdSettingsRoutes } from '@features/households/households.routes';
import { inventorySettingsRoutes } from '@features/inventory/inventory.routes';
import { SettingsPage } from './pages/settings.page';

export default [
  { path: '', component: SettingsPage },
  ...householdSettingsRoutes,
  ...inventorySettingsRoutes,
] satisfies Routes;
