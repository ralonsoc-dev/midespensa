import { execSync } from 'node:child_process';

/** Lee las claves del Supabase local; la secreta solo existe en memoria durante las pruebas. */
export default function globalSetup(): void {
  const output = execSync('npx supabase status -o json', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const status = JSON.parse(output) as Record<string, string>;
  process.env['E2E_API_URL'] = status['API_URL'];
  process.env['E2E_PUBLISHABLE_KEY'] = status['PUBLISHABLE_KEY'];
  process.env['E2E_SECRET_KEY'] = status['SECRET_KEY'];
  process.env['E2E_MAILPIT_URL'] = status['MAILPIT_URL'];
}
