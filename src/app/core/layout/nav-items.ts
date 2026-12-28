import {
  LucideCalendarDays,
  LucideChefHat,
  LucideHouse,
  LucideIcon,
  LucideRefrigerator,
  LucideSettings,
  LucideShoppingCart,
  LucideWallet,
} from '@lucide/angular';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV: readonly NavItem[] = [
  { path: '/inicio', label: $localize`Inicio`, icon: LucideHouse },
  { path: '/menu', label: $localize`Menú`, icon: LucideCalendarDays },
  { path: '/compra', label: $localize`Compra`, icon: LucideShoppingCart },
  { path: '/despensa', label: $localize`Despensa`, icon: LucideRefrigerator },
  { path: '/recetas', label: $localize`Recetas`, icon: LucideChefHat },
];

/** En móvil estos destinos están en el menú superior. */
export const SECONDARY_NAV: readonly NavItem[] = [
  { path: '/gastos', label: $localize`Gastos`, icon: LucideWallet },
  { path: '/ajustes', label: $localize`Ajustes`, icon: LucideSettings },
];
