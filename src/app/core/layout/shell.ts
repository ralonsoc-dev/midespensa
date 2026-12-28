import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideDynamicIcon, LucideLeaf, LucideMenu } from '@lucide/angular';
import { Button } from '@shared/ui/button';
import { AppUpdateService } from './app-update.service';
import { PRIMARY_NAV, SECONDARY_NAV } from './nav-items';

@Component({
  selector: 'app-shell',
  imports: [
    Button,
    LucideDynamicIcon,
    LucideLeaf,
    LucideMenu,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly update = inject(AppUpdateService);
  protected readonly primary = PRIMARY_NAV;
  protected readonly secondary = SECONDARY_NAV;
  protected readonly all = [...PRIMARY_NAV, ...SECONDARY_NAV];

  /** Un enlace con "#main" navegaría a la raíz por culpa de <base href="/">. */
  protected focusMain(event: Event, main: HTMLElement): void {
    event.preventDefault();
    main.focus();
  }
}
