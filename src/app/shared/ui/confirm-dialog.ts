import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { Alert } from './alert';
import { Button } from './button';

let nextId = 0;

/** Confirmación de acciones destructivas. Con `requiredText`, obliga a escribirlo. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [Alert, Button],
  template: `
    <dialog
      #dialog
      class="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-6 text-text backdrop:bg-black/50"
      [attr.aria-labelledby]="id"
    >
      <h2 class="text-lg font-semibold" [id]="id">{{ heading() }}</h2>
      <p class="mt-2 text-text-muted">{{ message() }}</p>
      @if (requiredText()) {
        <label class="mt-4 flex flex-col gap-1.5">
          <span i18n
            >Escribe <strong>{{ requiredText() }}</strong> para confirmar</span
          >
          <input
            #typed
            class="min-h-11 rounded-xl border border-border bg-surface px-3"
            autocomplete="off"
            [value]="text()"
            (input)="text.set(typed.value)"
          />
        </label>
      }
      <app-alert class="mt-4" [message]="error()" />
      <div class="mt-6 flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="close()" i18n>Cancelar</button>
        <button
          appButton
          variant="danger"
          type="button"
          [disabled]="blocked()"
          (click)="confirmed.emit()"
        >
          {{ confirmLabel() }}
        </button>
      </div>
    </dialog>
  `,
})
export class ConfirmDialog {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly requiredText = input('');
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly confirmed = output();

  protected readonly id = `dialog-${nextId++}`;
  protected readonly text = signal('');
  protected readonly blocked = computed(
    () => this.busy() || (!!this.requiredText() && this.text().trim() !== this.requiredText()),
  );
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    this.text.set('');
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }
}
