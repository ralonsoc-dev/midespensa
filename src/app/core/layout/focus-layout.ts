import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LucideLeaf } from '@lucide/angular';

/** Pantallas de un solo paso, sin navegación: acceso, invitación o primer hogar. */
@Component({
  selector: 'app-focus-layout',
  imports: [LucideLeaf, RouterOutlet],
  template: `
    <main class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <p class="flex items-center justify-center gap-2 text-xl font-semibold">
        <svg lucideLeaf class="size-7 text-primary"></svg>
        MiDespensa
      </p>
      <div class="rounded-2xl border border-border bg-surface p-6">
        <router-outlet />
      </div>
    </main>
  `,
})
export class FocusLayout {}
