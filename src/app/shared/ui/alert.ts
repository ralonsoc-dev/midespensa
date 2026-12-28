import { Component, input } from '@angular/core';

/** El contenedor existe siempre para que los lectores de pantalla anuncien el mensaje al aparecer. */
@Component({
  selector: 'app-alert',
  template: `
    @if (message(); as text) {
      <p
        class="rounded-xl border px-4 py-3"
        [class]="
          kind() === 'error' ? 'border-danger text-danger' : 'border-primary bg-primary-soft'
        "
      >
        {{ text }}
      </p>
    }
  `,
  host: { role: 'status', class: 'block' },
})
export class Alert {
  readonly message = input<string | null>(null);
  readonly kind = input<'error' | 'success'>('error');
}
