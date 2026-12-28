import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';

/** Avisa de versiones nuevas. Nunca recarga sin que la persona lo pida. */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly document = inject(DOCUMENT);
  readonly ready = signal(false);

  constructor() {
    inject(SwUpdate)
      .versionUpdates.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event.type === 'VERSION_READY') this.ready.set(true);
      });
  }

  reload(): void {
    this.document.location.reload();
  }
}
