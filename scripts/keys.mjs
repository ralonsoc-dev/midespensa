/** Reconoce las claves de Supabase que nunca deben llegar al navegador. */
export function isSecretKey(value) {
  if (/^sb_secret_/.test(value)) return true;
  const payload = value.split('.')[1];
  if (!value.startsWith('eyJ') || !payload) return false;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).role === 'service_role';
  } catch {
    return false;
  }
}
