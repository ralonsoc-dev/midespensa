// Genera src/environments/environment.ts con los valores públicos de .env o del entorno.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { isSecretKey } from './keys.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');

const supabaseUrl = process.env.SUPABASE_URL ?? '';
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';

if (isSecretKey(supabasePublishableKey)) {
  console.error('SUPABASE_PUBLISHABLE_KEY contiene una clave secreta. Usa la clave publicable.');
  process.exit(1);
}
if (process.env.REQUIRE_SUPABASE === 'true' && (!supabaseUrl || !supabasePublishableKey)) {
  console.error('Faltan SUPABASE_URL o SUPABASE_PUBLISHABLE_KEY.');
  process.exit(1);
}

const environment = { supabaseUrl, supabasePublishableKey };
mkdirSync('src/environments', { recursive: true });
writeFileSync(
  'src/environments/environment.ts',
  `// Generado por scripts/write-env.mjs. No editar.\nexport const environment = ${JSON.stringify(environment, null, 2)};\n`,
);
