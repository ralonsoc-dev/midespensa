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
      <h2 class="mb-4 text-lg font-semibold" [id]="id">{{ heading() }}</h2>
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

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }
}
