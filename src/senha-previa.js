// Formato e conferência da senha da prévia, da editora e do controle por
// projeto. Só o hash é guardado; os cookies levam um pedaço dele.

import { hashPassword, verifyPassword, sha256Hex, timingSafeEqual } from './cripto.js';

// ---------------------------------------------------------------------------
// Prévia do álbum com senha (v3.7): o easter egg da página "em breve"
// ---------------------------------------------------------------------------
// A senha fica só como hash. Novas: PBKDF2 (o mesmo `hashPassword` da senha do
// painel), `pbkdf2:<iterações>:<sal>:<hash>`. Antigas (até v3.8.x): sal
// aleatório + UMA passada de SHA-256, `sal$hash`. Ainda conferem, para não
// trancar ninguém no deploy, até o dono digitar a senha de novo no painel.
// Não há regravação automática no login: trocar o hash muda a marca do cookie
// e derrubaria todo mundo que já está dentro da prévia.
const SENHA_PREVIA_ANTIGA_RE = /^[a-f0-9]{32}\$[a-f0-9]{64}$/;
const SENHA_PREVIA_PBKDF2_RE = /^pbkdf2:[0-9]{1,7}:[a-f0-9]{32}:[a-f0-9]{64}$/;
/** @param {unknown} v */
export const senhaPreviaValida = v => typeof v === 'string' && (SENHA_PREVIA_PBKDF2_RE.test(v) || SENHA_PREVIA_ANTIGA_RE.test(v));

/** @param {string} senha */
export async function hashSenhaPrevia(senha) {
  return hashPassword(senha);
}

/** @param {unknown} guardada @param {string} senha */
export async function senhaPreviaConfere(guardada, senha) {
  if (typeof guardada !== 'string') return false;
  if (SENHA_PREVIA_PBKDF2_RE.test(guardada)) return verifyPassword(senha, guardada);
  if (!SENHA_PREVIA_ANTIGA_RE.test(guardada)) return false;
  const [sal, hash] = guardada.split('$');
  return timingSafeEqual(await sha256Hex(`${sal}:${senha}`), hash);
}

/** O pedaço do hash que entra no cookie (os dois formatos). @param {unknown} guardada */
export function marcaDoHash(guardada) {
  const s = String(guardada || '');
  if (SENHA_PREVIA_PBKDF2_RE.test(s)) return s.split(':')[3].slice(0, 16);
  return s.split('$')[1]?.slice(0, 16) || '';
}
