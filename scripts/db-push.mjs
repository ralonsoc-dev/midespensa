// Aplica las migraciones a la base de datos remota de SUPABASE_DB_URL (sin contraseña en la URL).
import { spawnSync } from 'node:child_process';

const { SUPABASE_DB_URL, SUPABASE_DB_PASSWORD, GITHUB_ACTIONS } = process.env;
if (!SUPABASE_DB_URL || !SUPABASE_DB_PASSWORD) {
  console.error('Faltan SUPABASE_DB_URL o SUPABASE_DB_PASSWORD.');
  process.exit(1);
}

const url = new URL(SUPABASE_DB_URL);
url.password = encodeURIComponent(SUPABASE_DB_PASSWORD);
url.searchParams.set('sslmode', 'require');
// GitHub oculta el secreto original, pero no su versión codificada.
if (GITHUB_ACTIONS) console.log(`::add-mask::${url.password}`);

// Sin --remote, la CLI trabajaría sobre la base de datos local.
const { status } = spawnSync(
  process.execPath,
  [
    'node_modules/supabase/dist/supabase.js',
    'db',
    'push',
    `--remote=${url}`,
    '--yes',
    ...process.argv.slice(2),
  ],
  { stdio: 'inherit' },
);
process.exit(status ?? 1);
