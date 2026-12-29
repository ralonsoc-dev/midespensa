import { Component, computed, input } from '@angular/core';

/** Etiqueta de estado. El texto explica el estado; el color solo lo refuerza. */
@Component({
  selector: 'app-badge',
  template: '<ng-content />',
  host: { '[class]': 'classes()' },
})
export class Badge {
  readonly kind = input<'danger' | 'notice'>('notice');
  protected readonly classes = computed(
    () =>
      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm ' +
      (this.kind() === 'danger' ? 'border-danger text-danger' : 'border-primary bg-primary-soft'),
  );
}
