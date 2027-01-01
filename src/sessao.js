// A sessão do painel: o cookie, a conferência a cada pedido e o "Sair dos outros aparelhos".

import { sha256Hex, timingSafeEqual } from './cripto.js';
import { noteDegraded, noteKvFailure } from './degradacao.js';
import { KV_CACHE_TTL_S } from './projetos.js';

/** @typedef {import('./tipos.js').Env} Env */

// ---------------------------------------------------------------------------
// Sessão do painel
// ---------------------------------------------------------------------------
// Prefixo `__Host-`: o browser só aceita gravá-lo com Secure, Path=/ e SEM
// Domain — nenhum outro host de lucafchala.com (subdomínio comprometido,
// CNAME de terceiro) consegue definir ou sobrescrever este cookie. Cobre a
// fixação de sessão por vizinho de domínio que SameSite=Strict sozinho não pega.
//
// O nome antigo (`session`) não é mais lido nem gravado.
export const SESSION_COOKIE = '__Host-session';
export const SESSION_TTL_SECS = 86400;     // teto absoluto: 24 h, como antes
export const SESSION_IDLE_SECS = 7200;     // 2 h sem uso encerram a sessão
const SESSION_REFRESH_SECS = 600;          // só reescreve o "lastSeen" a cada 10 min

// Marcador de revogação (ver `encerraOutrasSessoes`): "toda sessão aberta antes
// de `antes` morre, menos a de quem pediu". Mora numa chave própria, e não em
// cada registro, por causa do KV: ele é eventualmente consistente, e um
// apagamento só chega a outro local da Cloudflare quando o cache de lá vence.
// Nessa janela o aparelho revogado ainda é aceito — e, se a renovação do
// `lastSeen` (a cada 10 min) cair nela, o `put` do verifySession RESSUSCITA o
// registro apagado, por mais 24 h. O registro ressuscitado guarda o `createdAt`
// antigo, então o marcador o derruba assim que chega ao local: a janela cai de
// "até 24 h" para o cacheTtl da leitura (30 s, o mínimo do KV).
export const CORTE_DE_SESSOES_KEY = 'admin_sessions_corte';
// Passadas 25 h, toda sessão anterior ao corte já estourou o teto de 24 h por
// si, e o marcador não tem mais o que cortar.
const CORTE_TTL_SECS = SESSION_TTL_SECS + 3600;
// Relógios de locais diferentes divergem em milissegundos. Um `antes` mais de
// 1 min À FRENTE de agora não é divergência, é lixo — e valeria contra a sessão
// que o dono abrir depois, trancando-o fora do painel por até 25 h.
const CORTE_FUTURO_MAX_MS = 60_000;

/**
 * @param {string} token
 * @param {{ clear?: boolean }} [opts]
 */
export function sessionCookie(token, { clear = false } = {}) {
  const base = `${SESSION_COOKIE}=${clear ? '' : token}; Path=/; HttpOnly; Secure; SameSite=Strict`;
  return clear ? `${base}; Max-Age=0` : `${base}; Max-Age=${SESSION_TTL_SECS}`;
}

// ÚNICO lugar que decide qual token o pedido está apresentando. É uma função,
// e não um regex repetido em cada chamador, porque já divergiu: com os dois
// nomes de cookie, logout e troca de senha liam o `session=` legado (que um
// vizinho de domínio consegue gravar) e revogavam a sessão errada.
/**
 * @param {string} cookies conteúdo cru do cabeçalho `Cookie`
 * @returns {string|null} o token de 64 hexadecimais, ou null se não houver
 */
export function sessionTokenFromCookie(cookies) {
  if (typeof cookies !== 'string' || !cookies) return null;
  // Só o `__Host-session` (#197). O `session=` legado era reserva até 2026-08;
  // toda sessão tem teto de 24 h, então nenhuma legítima nesse formato existe
  // mais — e ele é justamente o nome que um vizinho de domínio consegue
  // plantar. O login e o logout ainda o APAGAM (Max-Age=0), mais um release.
  const match = cookies.match(/(?:^|;\s*)__Host-session=([a-f0-9]{64})/);
  return match ? match[1] : null;
}

/**
 * @param {Request} request
 * @returns {string|null}
 */
export function sessionTokenFromRequest(request) {
  return sessionTokenFromCookie(request.headers.get('Cookie') || '');
}

// Impressão grosseira do cliente. Só User-Agent: IP fica de fora porque
// celular troca de IP o tempo todo (4G/Wi-Fi) e amarrar a sessão a ele
// deslogaria o admin no meio de uma edição.
/**
 * @param {Request} request
 */
export function clientFingerprint(request) {
  const ua = request.headers.get('User-Agent') || '';
  let h = 2166136261; // FNV-1a de 32 bits: identificador curto, não é segredo
  for (let i = 0; i < ua.length; i++) {
    h ^= ua.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * @param {Request} request
 */
export function sessionRecord(request) {
  const now = Date.now();
  return JSON.stringify({ v: 1, createdAt: now, lastSeen: now, fp: clientFingerprint(request) });
}

// Portão único de forma para `admin_session:*`, no mesmo padrão de
// `parseEvents`/`getCategories`: valida o registro INTEIRO de uma vez, não
// campo a campo dentro do chamador. Antes, um `lastSeen` de forma inesperada
// (string, objeto) simplesmente falhava o `typeof rec.lastSeen === 'number'`
// e o checador de inatividade era pulado em silêncio — a sessão degradava
// para "sem checagem de inatividade" em vez de ser recusada. Aqui qualquer
// campo fora da forma esperada derruba o registro inteiro.
/**
 * @param {string} raw
 * @returns {{createdAt: number, lastSeen?: number, fp?: string}|null}
 */
function parseSessionRecord(raw) {
  let rec;
  try { rec = JSON.parse(raw); } catch { return null; }
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  if (typeof rec.createdAt !== 'number' || !Number.isFinite(rec.createdAt)) return null;
  if (rec.fp !== undefined && typeof rec.fp !== 'string') return null;
  if (rec.lastSeen !== undefined && (typeof rec.lastSeen !== 'number' || !Number.isFinite(rec.lastSeen))) return null;
  return rec;
}

// Marcador ausente = sem corte. Marcador ilegível TAMBÉM = sem corte, mas
// avisado: tratá-lo como corte total trancaria o dono fora do painel por causa
// de um valor corrompido, e calar deixaria a revogação de deixar de valer sem
// ninguém saber (o aviso fica em /api/healthz até o próximo "sair dos outros
// aparelhos" regravar a chave).
/**
 * @param {string|null} raw
 * @param {number} now
 * @returns {{ antes: number, exceto: string } | null}
 */
function parseCorte(raw, now) {
  if (raw === null || raw === undefined) return null;
  let c;
  try { c = JSON.parse(raw); } catch { c = null; }
  if (!c || typeof c !== 'object' || Array.isArray(c)
    || typeof c.antes !== 'number' || !Number.isFinite(c.antes) || c.antes > now + CORTE_FUTURO_MAX_MS
    || typeof c.exceto !== 'string' || !/^[0-9a-f]{64}$/.test(c.exceto)) {
    noteDegraded(
      'marcador de revogação de sessões ilegível',
      `${CORTE_DE_SESSOES_KEY} está fora da forma esperada e foi ignorado: a revogação de sessões pode não valer em outro local até "Sair dos outros aparelhos" regravá-lo`,
    );
    return null;
  }
  return { antes: c.antes, exceto: c.exceto };
}

// Encerra a sessão por TTL, inatividade, fingerprint trocado OU revogação
// (marcador de `encerraOutrasSessoes`) — antes era só uma comparação com a
// string 'valid', sem inatividade nem vínculo com o cliente que abriu a sessão.
/**
 * @param {Env} env
 * @param {Request} request
 */
export async function verifySession(env, request) {
  // Precedência do `__Host-` em `sessionTokenFromCookie()`, que é o leitor
  // único — ver o comentário lá para o que a divergência custava.
  const token = sessionTokenFromRequest(request);
  if (!token) return false;

  const key = `admin_session:${token}`;
  // O registro e o marcador de revogação vêm juntos (uma ida só ao KV), os dois
  // com o cacheTtl mínimo: o padrão do KV é 60 s de cache em cada local, e é
  // nessa janela que um aparelho já revogado ainda passa. Falha de leitura de
  // qualquer um PROPAGA, como a do registro sempre propagou: quem chama
  // responde 503 e o painel falha FECHADO, nunca aberto.
  const [raw, rawCorte] = await Promise.all([
    env.FOTOS.get(key, { cacheTtl: KV_CACHE_TTL_S }),
    env.FOTOS.get(CORTE_DE_SESSOES_KEY, { cacheTtl: KV_CACHE_TTL_S }),
  ]);
  if (!raw) return false;

  // O valor legado `'valid'` (sessão sem metadado, anterior a 2026-08) não
  // passa mais sem as checagens (#197): cai no parse abaixo, é recusado e
  // apagado, como qualquer registro ilegível. Com o teto de 24 h, nenhuma
  // sessão legítima nesse formato existe.
  // createdAt ausente/corrompido, ou qualquer campo de forma inesperada, não
  // pode virar "sessão eterna" nem "sessão sem checagem de inatividade": sem
  // registro confiável, a resposta segura para uma credencial ilegível é
  // recusá-la, não degradar as checagens que dependem dele.
  const rec = parseSessionRecord(raw);
  if (!rec) {
    await env.FOTOS.delete(key).catch(() => {});
    return false;
  }

  const now = Date.now();
  const createdAt = rec.createdAt;
  if (rec.fp && rec.fp !== clientFingerprint(request)) {
    await env.FOTOS.delete(key).catch(() => {});
    return false;
  }
  // Teto absoluto checado no código, não só pelo TTL do KV: um registro
  // reescrito com prazo errado (createdAt corrompido gerava expirationTtl NaN,
  // que a escrita recusa em silêncio) sobreviveria além das 24h sem aviso.
  if (now - createdAt > SESSION_TTL_SECS * 1000) {
    await env.FOTOS.delete(key).catch(() => {});
    return false;
  }
  if (typeof rec.lastSeen === 'number' && now - rec.lastSeen > SESSION_IDLE_SECS * 1000) {
    await env.FOTOS.delete(key).catch(() => {});
    return false;
  }
  // Revogada por "sair dos outros aparelhos" ou pela troca de senha: aberta
  // antes do corte, e não é a sessão de quem o pediu. ANTES da renovação logo
  // abaixo, de propósito — é o `put` dela que ressuscitaria o registro. A conta
  // do hash só roda para quem está antes do corte (raro), não a cada pedido.
  const corte = parseCorte(rawCorte, now);
  if (corte && createdAt < corte.antes && !timingSafeEqual(await sha256Hex(token), corte.exceto)) {
    await env.FOTOS.delete(key).catch(() => {});
    return false;
  }

  // Renovação travada a 1x/10min por sessão, não por requisição: o painel faz
  // várias chamadas por tela e a cota de escrita do KV é 1000/dia.
  if (typeof rec.lastSeen !== 'number' || now - rec.lastSeen > SESSION_REFRESH_SECS * 1000) {
    // TTL renovado acompanha o teto absoluto — senão viraria sessão perpétua.
    const ttl = Math.max(60, Math.round((createdAt + SESSION_TTL_SECS * 1000 - now) / 1000));
    await env.FOTOS.put(key, JSON.stringify({ ...rec, lastSeen: now }), { expirationTtl: ttl })
      .catch(e => noteKvFailure('escrita', e, 'session refresh'));
  }
  return true;
}

// Encerra o painel em todos os aparelhos MENOS o de quem pediu. É a ÚNICA
// implementação: o "Sair dos outros aparelhos" (POST /api/sessions/revoke-others)
// e a troca de senha chamam esta função — uma regra escrita duas vezes é
// corrigida uma vez só.
//
// O marcador vai PRIMEIRO, de propósito: ele é a revogação de verdade. Vale em
// qualquer local, inclusive para o registro que o apagamento ainda não
// alcançou, que o `list` (também eventual) não enxergou ou que uma renovação
// ressuscitou; apagar os registros é a faxina. Se a varredura cair no meio, o
// corte já vale.
//
// Custo: 1 put + 1 list (mais um por 1000 chaves) + 1 delete por sessão, tudo da
// cota de escrita do KV (1000/dia). Falha LANÇA — quem chama decide a resposta —
// e repetir é seguro.
/**
 * @param {Env} env
 * @param {string} tokenAtual o token do pedido: a sessão que fica
 * @returns {Promise<number>} quantas sessões foram encerradas
 */
export async function encerraOutrasSessoes(env, tokenAtual) {
  await env.FOTOS.put(
    CORTE_DE_SESSOES_KEY,
    JSON.stringify({ antes: Date.now(), exceto: await sha256Hex(tokenAtual) }),
    { expirationTtl: CORTE_TTL_SECS },
  );
  const fica = `admin_session:${tokenAtual}`;
  let encerradas = 0;
  // list() pagina (máx. 1000 chaves/página) — o laço cobre o caso de mais
  // sessões que o normal, que é justamente quando isto importa de verdade.
  /** @type {string|undefined} */
  let cursor;
  do {
    /** @type {{ keys: {name: string}[], list_complete: boolean, cursor?: string }} */
    const page = await env.FOTOS.list({ prefix: 'admin_session:', cursor });
    const outras = page.keys.map(k => k.name).filter(nome => nome !== fica);
    await Promise.all(outras.map(nome => env.FOTOS.delete(nome)));
    encerradas += outras.length;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return encerradas;
}
