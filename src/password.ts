export const ITERATIONS = 600_000
export const MIN_PASSWORD = 8

/** Kunci AES-GCM dari kata sandi (PBKDF2-SHA256). Dipakai file cadangan dan kunci aplikasi. */
export async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  // NFC: huruf yang sama menghasilkan kunci yang sama walaupun papan ketiknya berbeda.
  const raw = new TextEncoder().encode(password.normalize('NFC'))
  const base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
