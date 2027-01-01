// Hash da senha do painel, comparação em tempo constante, SHA-256 e tokens.

/**
 * @param {string} hex
 */
function hexToBytes(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return arr;
}

/**
 * @param {Uint8Array} u8
 */
function bytesToHex(u8) {
  return Array.from(u8).map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * SHA-256 de um texto, em hexadecimal minúsculo.
 * @param {string} s
 */
export async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return bytesToHex(new Uint8Array(buf));
}

/**
 * @param {string} a
 * @param {string} b
 */
export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 100k mede ~50 ms de CPU. O portão real é o smoke test (scripts/smoke.sh):
// estourar o orçamento de CPU do Worker MATA a requisição, e o POST de login
// deixa de voltar 302. (Não há número a vigiar: o Workers congela Date.now()
// durante a execução, e o antigo `hashMs` do healthz era zero por construção.)
// Stored hashes embed their own iteration count, so raising this never
// breaks existing credentials.
/**
 * @param {string} password
 * @param {string} [saltHex]
 * @param {number} [iterations]
 */
export async function hashPassword(password, saltHex, iterations = 100_000) {
  const enc = new TextEncoder();
  const salt = saltHex
    ? hexToBytes(saltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key, 256
  );
  return `pbkdf2:${iterations}:${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}

/**
 * @param {string} password
 * @param {string|null|undefined} stored
 */
export async function verifyPassword(password, stored) {
  if (!stored) return false;
  if (!stored.startsWith('pbkdf2:')) {
    // Legacy SHA-256 path — only active during the first login after migration
    const enc = new TextEncoder();
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(password));
    return timingSafeEqual(bytesToHex(new Uint8Array(buf)), stored);
  }
  const [, rawIterations, saltHex] = stored.split(':');
  const iterations = parseInt(rawIterations, 10);
  // Hash ilegível não pode virar EXCEÇÃO: `deriveBits` recusa uma contagem de
  // iterações não inteira/positiva, e um `admin_password` corrompido lançaria
  // de dentro do login — 500 em vez de "senha incorreta", escondendo a causa e
  // pulando o redirect que conta a tentativa. Teto do outro lado: a contagem
  // vem do próprio registro, e um valor absurdo estouraria CPU do Worker a
  // cada tentativa — DoS sobre a única porta de entrada do painel.
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 1_000_000) return false;
  if (typeof saltHex !== 'string' || !/^[0-9a-f]+$/.test(saltHex) || saltHex.length % 2 !== 0) return false;
  const candidate = await hashPassword(password, saltHex, iterations);
  return timingSafeEqual(candidate, stored);
}

export function generateToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}
