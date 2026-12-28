import { Routes } from '@angular/router';
import { householdSettingsRoutes } from '@features/households/households.routes';
import { SettingsPage } from './pages/settings.page';

export default [{ path: '', component: SettingsPage }, ...householdSettingsRoutes] satisfies Routes;
