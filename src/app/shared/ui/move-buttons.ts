import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LucideArrowDown, LucideArrowUp } from '@lucide/angular';
import { Button } from './button';

/** Subir y bajar un elemento de una lista. El foco acompaña al elemento. */
@Component({
  selector: 'app-move-buttons',
  imports: [Button, LucideArrowDown, LucideArrowUp],
  template: `
    <button
      #up
      appButton
      variant="secondary"
      type="button"
      aria-label="Subir"
      i18n-aria-label
      [attr.aria-describedby]="describedBy()"
      [disabled]="first()"
      (click)="move(-1)"
    >
      <svg lucideArrowUp class="size-5"></svg>
    </button>
    <button
      #down
      appButton
      variant="secondary"
      type="button"
      aria-label="Bajar"
      i18n-aria-label
      [attr.aria-describedby]="describedBy()"
      [disabled]="last()"
      (click)="move(1)"
    >
      <svg lucideArrowDown class="size-5"></svg>
    </button>
  `,
  host: { class: 'flex gap-2' },
})
export class MoveButtons {
  private readonly injector = inject(Injector);
  private readonly up = viewChild.required<ElementRef<HTMLButtonElement>>('up');
  private readonly down = viewChild.required<ElementRef<HTMLButtonElement>>('down');

  readonly describedBy = input.required<string>();
  readonly first = input.required<boolean>();
  readonly last = input.required<boolean>();
  readonly moved = output<-1 | 1>();

  protected move(step: -1 | 1): void {
    this.moved.emit(step);
    afterNextRender(
      () => {
        const buttons = [this.up().nativeElement, this.down().nativeElement];
        if (step === 1) buttons.reverse();
        // Al llegar a un extremo, ese botón se desactiva y el foco pasa al contrario.
        buttons.find((button) => !button.disabled)?.focus();
      },
      { injector: this.injector },
    );
  }
}
