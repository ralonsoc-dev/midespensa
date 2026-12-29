import { Component, ElementRef, input, output, viewChild } from '@angular/core';

let nextId = 0;

@Component({
  selector: 'app-dialog',
  template: `
    <dialog
      #dialog
      class="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-6 text-text backdrop:bg-black/50"
      [attr.aria-labelledby]="id"
      (close)="closed.emit()"
    >
      <h2 #title class="mb-4 text-lg font-semibold outline-none" [id]="id">
        {{ heading() }}
      </h2>
      <ng-content />
    </dialog>
  `,
})
export class Dialog {
  readonly heading = input.required<string>();
  /** También se emite al cerrar con Escape. */
  readonly closed = output();

  protected readonly id = `form-dialog-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  /** Para cuando el contenido cambia sin cerrar: el foco no se pierde y se anuncia el título. */
  focusHeading(): void {
    // Solo es enfocable mientras tiene el foco: si no, lo recibiría al abrir cualquier diálogo.
    const title = this.title().nativeElement;
    title.tabIndex = -1;
    title.addEventListener('blur', () => title.removeAttribute('tabindex'), { once: true });
    title.focus();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }
}
