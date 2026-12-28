import { Component, inject } from '@angular/core';
import { Shell } from '@core/layout/shell';
import { ThemeService } from '@core/theme/theme.service';

@Component({
  selector: 'app-root',
  imports: [Shell],
  template: '<app-shell />',
})
export class App {
  constructor() {
    // Se crea al arrancar para que el tema siga al sistema en cualquier pantalla.
    inject(ThemeService);
  }
}
