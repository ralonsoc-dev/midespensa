import { signal } from '@angular/core';
import { errorMessage } from './app-error';

/** Estado de una operación lanzada por la persona: evita dobles envíos y recoge el error. */
export class Action {
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async run(task: () => Promise<unknown>): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set(null);
    try {
      await task();
      return true;
    } catch (error) {
      this.error.set(errorMessage(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
