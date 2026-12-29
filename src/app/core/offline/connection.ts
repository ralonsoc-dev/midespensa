import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/** Lo que dice el navegador: «sin conexión» es seguro; lo contrario no garantiza que haya red. */
@Injectable({ providedIn: 'root' })
export class Connection {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly state = signal(this.window?.navigator.onLine === false);
  readonly offline = this.state.asReadonly();

  constructor() {
    this.window?.addEventListener('online', () => this.state.set(false));
    this.window?.addEventListener('offline', () => this.state.set(true));
  }
}
