// Controle de acesso por projeto (#136) e validade da galeria (#441).
//
// O dono liga QUALQUER combinação de três métodos; com vários ligados, a
// pessoa entra por QUALQUER um deles:
//   - senha simples (`controleSenha`: o mesmo hash PBKDF2 da prévia);
//   - código por e-mail, só para quem está na LISTA que o dono cadastra
//     (`controleEmail` + a lista no D1, tabela `controle_email`);
//   - pedido com aprovação (`controleAprovacao`): o fluxo do Entre Nós
//     (src/acesso.js), generalizado — o cookie e as tabelas são os mesmos.
// Sem nenhum ligado, o projeto se comporta como sempre (accessType legado).
// O evento `accessType: 'aprovacao'` (Entre Nós) NÃO usa isto: segue sozinho.
//
// O que fica onde:
//   KV (a lista de projetos): os interruptores, o hash da senha, os dias do
//     cookie e as duas gerações (`controleGeracao`, `controleGeracaoEmail`).
//   D1: a lista de e-mails e domínios (uma linha por projeto). Fora do KV de
//     propósito: a lista de projetos é lida a cada pedido, e e-mail de terceiro
//     não deve andar nela.
//   Cookie `ctrl_<slug>` (senha e e-mail): `<método>.<token>`, assinado, preso
//     ao slug E ao id do projeto (apagar e recriar com o mesmo slug derruba
//     tudo), HttpOnly, Secure, SameSite=Lax. Trocar a senha, esvaziar a lista
//     ou "Encerrar todas as entradas" derrubam os cookies na hora.
//   A pessoa aprovada usa o cookie `acesso_<slug>` de src/acesso.js.
//
// A validade (`disponivelAte`, ISO em UTC) só decide quem vê: NADA é apagado.

import { CONTROLE_DIAS_PADRAO, CONTROLE_DIAS_MAX, CONTROLE_LISTA_MAX, VALIDADE_AVISO_DIAS, EMAIL_RE } from './config.js';
import { signToken, verifyToken } from './security.js';

/** @typedef {import('./utils.js').Evento} Evento */

/** @param {Evento | undefined | null} e */
export const controleLigado = e => !!e && e.accessType !== 'aprovacao'
  && (!!e.controleSenha || e.controleEmail === true || e.controleAprovacao === true);

/** @param {Evento | undefined | null} e */
export function metodosDoControle(e) {
  const ligado = controleLigado(e);
  return { senha: ligado && !!(/** @type {any} */ (e)).controleSenha, email: ligado && (/** @type {any} */ (e)).controleEmail === true, aprovacao: ligado && (/** @type {any} */ (e)).controleAprovacao === true };
}

/** Dias do cookie: o configurado, entre 1 e CONTROLE_DIAS_MAX; senão o padrão. @param {any} e */
export function diasDoControle(e) {
  const n = Math.floor(Number(e && e.controleDias));
  return Number.isFinite(n) && n >= 1 ? Math.min(CONTROLE_DIAS_MAX, n) : CONTROLE_DIAS_PADRAO;
}

/** @param {unknown} v */
const inteiro = v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };

// ---------------------------------------------------------------------------
// O cookie (senha e e-mail)
// ---------------------------------------------------------------------------
/** @param {string} slug */
export const nomeDoCookieControle = slug => `ctrl_${String(slug).replace(/[^a-z0-9-]/g, '')}`;
/** @param {string} slug */
export const apagaCookieDeControle = slug => `${nomeDoCookieControle(slug)}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** O pedaço do hash que prende o cookie à senha atual. @param {unknown} h */
const marcaDaSenha = h => String(h || '').split(':')[3]?.slice(0, 16) || '';

/**
 * O que o cookie de um método amarra: o projeto (slug e id), a geração geral e
 * o que muda quando o método é "reiniciado" (a senha, ou a lista de e-mails).
 * @param {any} e @param {'s' | 'e'} m
 */
const escopo = (e, m) => `${e.slug}:${String(e.id || '')}:${m}:${inteiro(e.controleGeracao)}:${m === 's' ? marcaDaSenha(e.controleSenha) : inteiro(e.controleGeracaoEmail)}`;

/**
 * O Set-Cookie de quem entrou por senha ('s') ou código por e-mail ('e').
 * @param {string} secret @param {any} evento @param {'s' | 'e'} metodo
 */
export async function cookieDeControle(secret, evento, metodo) {
  const ttl = diasDoControle(evento) * 86400;
  const token = await signToken(secret, { purpose: 'controle', scope: escopo(evento, metodo), ttlSecs: ttl });
  return `${nomeDoCookieControle(evento.slug)}=${metodo}.${token}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * Esta visita tem o cookie de senha ou de e-mail do projeto, ainda valendo
 * (método ligado, geração e senha atuais)?
 * @param {Request} request @param {string | null} secret @param {any} evento
 * @returns {Promise<'s' | 'e' | null>}
 */
export async function leControle(request, secret, evento) {
  if (!secret || !controleLigado(evento)) return null;
  const nome = nomeDoCookieControle(evento.slug);
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${nome}=([se])\\.([^;]+)`));
  if (!m) return null;
  const metodo = /** @type {'s' | 'e'} */ (m[1]);
  const lig = metodosDoControle(evento);
  if (metodo === 's' ? !lig.senha : !lig.email) return null;
  return (await verifyToken(secret, m[2], { purpose: 'controle', scope: escopo(evento, metodo) })).ok ? metodo : null;
}

// ---------------------------------------------------------------------------
// A lista de e-mails e domínios (D1)
// ---------------------------------------------------------------------------
// Domínios de e-mail aberto: aceitá-los como "domínio autorizado" liberaria o
// mundo. O dono lista os endereços.
const DOMINIOS_ABERTOS = new Set([
  'gmail.com', 'googlemail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com',
  'uol.com.br', 'bol.com.br', 'terra.com.br', 'ig.com.br', 'globo.com', 'aol.com', 'proton.me', 'protonmail.com', 'zoho.com', 'gmx.com',
  'gmx.net', 'gmx.de', 'pm.me', 'ymail.com', 'rocketmail.com', 'mac.com', 'mail.com', 'yandex.com', 'yandex.ru', 'tutanota.com',
  'tutamail.com', 'tuta.io', 'fastmail.com', 'zipmail.com.br', 'r7.com', 'oi.com.br',
]);
// Os mesmos provedores com o final de cada país (outlook.com.br, hotmail.fr…).
const DOMINIO_ABERTO_POR_PAIS_RE = /^(?:hotmail|outlook|live|msn|yahoo)\.(?:com(?:\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})$/;
const DOMINIO_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

/**
 * Um endereço ou domínio, sem o apelido `+` e com os pontos do Gmail
 * desfeitos: a mesma regra do código do portão do Drive (emailCanonico em
 * utils.js, repetida aqui em duas linhas para o módulo não depender dele).
 * @param {string} email em minúsculas, já com formato de e-mail
 * @returns {{ ok: true, chave: string, dominio: string } | { ok: false }}
 */
export function chaveDoEmail(email) {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  let dominio = email.slice(at + 1);
  if (!local || local.includes('+')) return { ok: false };
  if (dominio === 'googlemail.com') dominio = 'gmail.com';
  const base = dominio === 'gmail.com' ? local.replace(/\./g, '') : local;
  return { ok: true, chave: `${base}@${dominio}`, dominio };
}

// Tira "<" e "(" do começo e ">" e ")" do fim (endereço colado de um e-mail),
// sem regex: CodeQL apontou a regex com âncora no fim como polinomial.
/** @param {string} x */
function aparaBordas(x) {
  let i = 0, j = x.length;
  while (i < j && (x[i] === '<' || x[i] === '(')) i++;
  while (j > i && (x[j - 1] === '>' || x[j - 1] === ')')) j--;
  return x.slice(i, j);
}

/**
 * O texto do painel (um por linha, ou separados por vírgula, ponto e vírgula
 * ou espaço) vira a lista. `@escola.com.br`, `*@escola.com.br` e
 * `escola.com.br` são o domínio inteiro; o resto é um endereço.
 * @param {unknown} texto
 * @returns {{ ok: true, entradas: { k: string, t: string }[] } | { ok: false, erro: string }}
 */
export function normalizaListaDeEmails(texto) {
  const itens = String(texto ?? '').toLowerCase().split(/[\s,;]+/).map(aparaBordas).filter(Boolean);
  /** @type {Map<string, string>} */
  const mapa = new Map();
  for (const bruto of itens) {
    const x = bruto.startsWith('*@') ? bruto.slice(1) : bruto;
    const mostra = bruto.length > 60 ? `${bruto.slice(0, 57)}…` : bruto;
    if (x.startsWith('@') || !x.includes('@')) {
      const dom = x.startsWith('@') ? x.slice(1) : x;
      if (!DOMINIO_RE.test(dom)) return { ok: false, erro: `"${mostra}" não parece um e-mail nem um domínio.` };
      if (DOMINIOS_ABERTOS.has(dom) || DOMINIO_ABERTO_POR_PAIS_RE.test(dom)) return { ok: false, erro: `"${dom}" é um provedor aberto: liberaria qualquer pessoa. Liste os endereços um a um.` };
      mapa.set(`d:${dom}`, `@${dom}`);
    } else {
      if (x.length > 254 || !EMAIL_RE.test(x)) return { ok: false, erro: `"${mostra}" não é um e-mail válido.` };
      const c = chaveDoEmail(x);
      if (!c.ok) return { ok: false, erro: `"${mostra}" tem o apelido com "+": use o endereço sem ele.` };
      mapa.set(`e:${c.chave}`, x);
    }
  }
  if (mapa.size > CONTROLE_LISTA_MAX) return { ok: false, erro: `A lista aceita até ${CONTROLE_LISTA_MAX} endereços e domínios.` };
  return { ok: true, entradas: [...mapa].map(([k, t]) => ({ k, t })) };
}

/**
 * Este e-mail (como a pessoa digitou) está na lista?
 * @param {{ k: string }[]} entradas @param {string} email
 */
export function emailNaLista(entradas, email) {
  const c = chaveDoEmail(String(email).trim().toLowerCase());
  if (!c.ok) return false;
  return entradas.some(en => en.k === `e:${c.chave}` || en.k === `d:${c.dominio}`);
}

/**
 * A lista do projeto. LANÇA se o D1 não responder: quem chama falha fechado.
 * @param {D1Database} db @param {string} slug
 * @returns {Promise<{ k: string, t: string }[]>}
 */
export async function leListaDeEmails(db, slug) {
  const l = await db.prepare('SELECT entradas FROM controle_email WHERE slug = ?').bind(slug).first();
  if (!l) return [];
  try {
    const v = JSON.parse(String(/** @type {any} */ (l).entradas));
    return Array.isArray(v) ? v.filter(x => x && typeof x.k === 'string' && typeof x.t === 'string') : [];
  } catch { return []; }
}

/** @param {D1Database} db @param {string} slug @param {{ k: string, t: string }[]} entradas */
export async function gravaListaDeEmails(db, slug, entradas) {
  if (!entradas.length) { await apagaListaDeEmails(db, slug); return; }
  await db.prepare('INSERT INTO controle_email (slug, entradas, atualizado_em) VALUES (?, ?, ?) ON CONFLICT(slug) DO UPDATE SET entradas = excluded.entradas, atualizado_em = excluded.atualizado_em')
    .bind(slug, JSON.stringify(entradas), new Date().toISOString()).run();
}

/** @param {D1Database} db @param {string} slug */
export async function apagaListaDeEmails(db, slug) {
  await db.prepare('DELETE FROM controle_email WHERE slug = ?').bind(slug).run();
}

// ---------------------------------------------------------------------------
// A validade da galeria
// ---------------------------------------------------------------------------
const FUSO = 'America/Sao_Paulo';

/**
 * "25/12" em São Paulo. @param {string} iso
 */
export function dataCurta(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}`;
}

/**
 * O estado da validade: `sem` (não há data), `ok` (longe), `aviso` (nos
 * últimos VALIDADE_AVISO_DIAS dias) ou `vencida`.
 * @param {any} e @param {number} [agora]
 * @returns {{ estado: 'sem' | 'ok' | 'aviso' | 'vencida', ate: string, dia: string }}
 */
export function validadeDaGaleria(e, agora = Date.now()) {
  const t = e && typeof e.disponivelAte === 'string' && e.disponivelAte ? Date.parse(e.disponivelAte) : NaN;
  if (!Number.isFinite(t)) return { estado: 'sem', ate: '', dia: '' };
  const ate = new Date(t).toISOString();
  const dia = dataCurta(ate);
  if (t <= agora) return { estado: 'vencida', ate, dia };
  return { estado: t - agora <= VALIDADE_AVISO_DIAS * 864e5 ? 'aviso' : 'ok', ate, dia };
}

/**
 * A data do painel (ISO, ou lixo) conferida: ISO em UTC, ou ''. Aceita data no
 * passado (fechar a galeria já é legítimo); recusa o que não é data ou passa de 2100.
 * @param {unknown} v
 */
export function normalizaDisponivelAte(v) {
  if (typeof v !== 'string' || !v.trim()) return '';
  const t = Date.parse(v.trim());
  return Number.isFinite(t) && t > 0 && t < Date.UTC(2100, 0, 1) ? new Date(t).toISOString() : '';
}
