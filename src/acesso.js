// Evento só para aprovados (v6.3.0) — o guia do dono e da editora está em
// docs/ALBUM.md, "Evento só para a turma".
//
// A festa de formatura mora num projeto à parte (a pasta do Drive fica FORA
// da do álbum, que é pública por link) e aparece no álbum como um evento com
// cadeado. Quem quer ver pede acesso com o nome e a confirmação do rosto pela
// câmera (três quadros: de frente e dois desafios sorteados); o dono (no
// painel) ou a editora (em entrenos2026.com/acesso) olham os quadros e aprovam.
// A lista de formandos que o dono cola só marca o pedido como "na lista" ou
// "fora da lista": quem decide é a pessoa que olha.
//
// O que fica onde:
//   D1 (migrations/0007_acesso.sql): pedidos, pessoas, aparelhos e a lista.
//   R2 (acesso/<slug>/<id>.jpg, <id>-2.jpg, <id>-3.jpg): os três quadros. Ao
//     chegar o pedido, o quadro de frente vai à Rekognition (uma busca, nunca
//     IndexFaces; src/acesso-prova.js) e quem aparece nas fotos é aprovado na
//     hora, com os quadros guardados para quem aprova conferir. A decisão de
//     quem aprova apaga; o cron e a varredura diária apagam os que vencem.
//   Cancelados: lidos do próprio D1 (pessoas e aparelhos com a data de
//     cancelamento), no máximo uma vez a cada 30 s por isolate — o cookie de
//     acesso é conferido a cada miniatura. O D1 é a fonte única: não há cópia
//     no KV que possa falhar, se perder numa corrida ou sobrar.
//   Cookie `acesso_<slug>`: {pessoa, aparelho, geração} assinados. "Fechar
//     todos" soma 1 à geração do evento e derruba todo cookie emitido.
//   Cookie `pedido_<slug>`: liga o pedido ao aparelho que pediu. Aprovado, a
//     próxima visita desse aparelho troca o pedido pelo cookie de acesso, uma
//     vez só (`entregue`).
//
// Nenhum IP é guardado. Apagar o projeto apaga tudo (apagaAcessoDoProjeto).

import {
  ACESSO_COOKIE_DIAS, ACESSO_PEDIDO_COOKIE_DIAS, ACESSO_CORTE_DIAS,
  ACESSO_SELFIE_MAX_BYTES, ACESSO_NOME_MAX, ACESSO_RECADO_MAX, ACESSO_LISTA_MAX_NOMES, ACESSO_QUADROS, ACESSO_PENDENTES_MAX,
} from './config.js';
import { signToken, verifyToken } from './security.js';
import { aprovacaoLigada } from './termos.js';
import { noteDegraded } from './degradacao.js';
import { diasDoControle } from './controle.js';
import { leConferencia, podeConferirDeNovo } from './acesso-prova.js';

/**
 * @typedef {import('./tipos.js').Evento} Evento
 * @typedef {{ pessoa: string, aparelho: string }} Acesso
 * @typedef {{ id: string, slug: string, nome: string, recado: string, aparelho: string, status: string, criado_em: string, decidido_em: string, pessoa: string, aparelho_id: string, entregue: number, desafio: string, conferencia: string, auto?: number }} PedidoDeAcesso
 */

const ID_RE = /^[a-f0-9]{16}$/;
/** Um id novo: 16 dígitos hexadecimais (8 bytes aleatórios). */
export function novoId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
}
/** @param {unknown} id */
export function idValido(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

// ---------------------------------------------------------------------------
// Nomes: o digitado contra a lista
// ---------------------------------------------------------------------------
// Sem acento, sem maiúscula, sem espaço extra. "da", "de", "do", "das", "dos"
// e "e" não contam: "João Silva" casa com "João Pedro da Silva" (o nome do meio
// é opcional), mas "João" sozinho não casa com ninguém.
const PARTICULAS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/** @param {unknown} nome */
export function chaveDoNome(nome) {
  return String(nome ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ').replace(/['-]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * As partes de um nome. Uma letra solta tem duas leituras, e quem compara
 * tenta as duas: a inicial de um nome do meio ("Ana M. Souza", e a letra sai)
 * ou um sobrenome escrito sem o apóstrofo ("D Ippolito", e a letra cola na
 * seguinte: "dippolito").
 * @param {unknown} nome @param {boolean} colaLetra
 */
function partes(nome, colaLetra) {
  const t = chaveDoNome(nome).split(' ').filter(p => p && !PARTICULAS.has(p));
  /** @type {string[]} */
  const saida = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i].length > 1) saida.push(t[i]);
    else if (colaLetra && i + 1 < t.length) saida.push(t[i] + t[++i]);
  }
  return saida;
}

/** As partes de `a` aparecem em `b`, na ordem, com o primeiro e o último iguais. @param {string[]} a @param {string[]} b */
function contido(a, b) {
  if (a.length < 2 || !b.length || a[0] !== b[0] || a[a.length - 1] !== b[b.length - 1]) return false;
  let i = 0;
  for (const p of b) if (i < a.length && p === a[i]) i++;
  return i === a.length;
}

/**
 * O nome digitado é este da lista? Primeiro e último iguais, e as partes de
 * um aparecem no outro, na ordem: o nome do meio é opcional dos dois lados
 * ("João Silva" e "João Pedro da Silva"), e a inicial vale pelo nome
 * ("Ana M. Souza" e "Ana Maria Souza").
 * @param {string} digitado
 * @param {string} daLista
 */
export function nomeConfere(digitado, daLista) {
  for (const cd of [false, true]) {
    for (const cl of [false, true]) {
      const d = partes(digitado, cd), l = partes(daLista, cl);
      if (!d.length || !l.length) continue;
      if (d.join(' ') === l.join(' ') || contido(d, l) || contido(l, d)) return true;
    }
  }
  return false;
}

/**
 * O nome da lista que casa com o digitado, ou ''. Com mais de um parecido
 * (dois "João Silva"), o primeiro: quem aprova vê o nome e decide.
 * @param {string} digitado
 * @param {string[]} lista
 */
export function achaNaLista(digitado, lista) {
  return lista.find(n => nomeConfere(digitado, n)) || '';
}

/**
 * Um nome como a pessoa digitou, limpo: sem caractere de controle, espaços
 * colapsados, no máximo ACESSO_NOME_MAX. '' se não parece um nome (2+ letras).
 * @param {unknown} v
 */
export function nomeLimpo(v) {
  const t = String(v ?? '').normalize('NFC').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, ACESSO_NOME_MAX);
  return (t.match(/\p{L}/gu) || []).length >= 2 ? t : '';
}

/** @param {unknown} v */
export function recadoLimpo(v) {
  return String(v ?? '').normalize('NFC').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, ACESSO_RECADO_MAX);
}

// Um nome da lista: letras, espaço, apóstrofo, hífen e ponto (abreviação),
// de 2 a 12 palavras. Linha de título ("## 3ª série A"), de nota ("Para
// conferir: …") ou de texto corrido não passa.
const NOME_DA_LISTA_RE = /^\p{L}[\p{L}\p{M}' .-]*$/u;

/**
 * "ALICE DA SILVA" vira "Alice da Silva" (a lista impressa vem em maiúsculas);
 * nome já com minúsculas fica como está.
 * @param {string} nome
 */
function semCaixaAlta(nome) {
  if (nome !== nome.toUpperCase()) return nome;
  return nome.toLowerCase().split(' ').map(p => (PARTICULAS.has(p) ? p : p.replace(/(^|['-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()))).join(' ');
}

/**
 * A lista colada: um nome por linha (também vale "Ana Souza, Bruno Lima" numa
 * linha só). Aceita o texto como ele vem de um documento: numeração ("1.",
 * "2)"), marcadores, títulos ("# Turma", "## 3ª série A") e notas são
 * ignorados. Limpa, sem repetidos, no máximo ACESSO_LISTA_MAX_NOMES.
 * @param {unknown} texto
 * @returns {string[]}
 */
export function normalizaLista(texto) {
  const vistos = new Set();
  /** @type {string[]} */
  const saida = [];
  /** @param {string} bruto */
  // Numeração: "1.", "2)", "3º", "04 -" e também "5 Ana" (número e espaço,
  // como sai de uma planilha).
  const limpaLinha = bruto => bruto.replace(/\*\*|__/g, '').replace(/^\s*(?:[-*•]\s+|\d{1,4}\s*[.)º°-]\s*|\d{1,4}\s+)/u, '').replace(/\s+/g, ' ').trim();
  /** @param {string} t */
  const ehNome = t => {
    const palavras = t.split(' ').length;
    return NOME_DA_LISTA_RE.test(t) && palavras >= 2 && palavras <= 12 && t.length <= ACESSO_NOME_MAX;
  };
  for (const linhaBruta of String(texto ?? '').normalize('NFC').split(/[\n\r;]+/)) {
    if (/^\s*#/.test(linhaBruta)) continue;
    // Colado de uma planilha, a linha vem em colunas separadas por tabulação
    // (número, nome, turma...): vale a primeira coluna que é um nome, ou o
    // nome partido em duas ("Ana" | "Souza"). Nunca duas colunas de nome: a
    // segunda pode ser a do responsável.
    let linha;
    if (linhaBruta.includes('\t')) {
      const celulas = linhaBruta.split('\t').map(limpaLinha).filter(Boolean);
      const juntas = celulas.filter(c => NOME_DA_LISTA_RE.test(c)).join(' ');
      linha = celulas.find(ehNome) || (ehNome(juntas) ? juntas : '');
    } else linha = limpaLinha(linhaBruta);
    if (!linha) continue;
    const pedacos = linha.includes(',') ? linha.split(',').map(limpaLinha) : [linha];
    // Vírgula só separa nomes quando TODO pedaço é um nome; senão é uma nota.
    if (!pedacos.every(ehNome)) continue;
    for (const pedaco of pedacos) {
      const n = semCaixaAlta(pedaco);
      const k = chaveDoNome(n);
      if (vistos.has(k)) continue;
      vistos.add(k);
      saida.push(n);
      if (saida.length >= ACESSO_LISTA_MAX_NOMES) return saida;
    }
  }
  return saida;
}

/**
 * "iPhone · Safari": só para quem aprova reconhecer o aparelho na lista. Não
 * é identificação: o navegador diz o que quiser.
 * @param {string | null} ua
 */
export function descreveAparelho(ua) {
  const u = String(ua || '');
  const sistema = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android'
    : /Macintosh|Mac OS X/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux|CrOS/.test(u) ? 'Computador' : 'Aparelho';
  const app = /Instagram/.test(u) ? 'Instagram' : /WhatsApp/.test(u) ? 'WhatsApp' : /FBAN|FBAV/.test(u) ? 'Facebook'
    : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /EdgA?\//.test(u) ? 'Edge' : /Firefox|FxiOS/.test(u) ? 'Firefox'
      : /CriOS|Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'navegador';
  return `${sistema} · ${app}`;
}

// ---------------------------------------------------------------------------
// Cookies
// ---------------------------------------------------------------------------
/** @param {string} slug */
const limpo = slug => String(slug).replace(/[^a-z0-9-]/g, '');
/** @param {string} slug */
export const nomeDoCookie = slug => `acesso_${limpo(slug)}`;
/** @param {string} slug */
export const nomeDoCookiePedido = slug => `pedido_${limpo(slug)}`;

/** @param {Request} request @param {string} nome */
function leCookie(request, nome) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${nome}=([^;]+)`));
  return m ? m[1] : '';
}

/**
 * O que prende o cookie a ESTE projeto: o slug e o id (aleatório, criado com o
 * projeto). Apagar o projeto e criar outro com o mesmo slug muda o id, e todo
 * cookie do anterior (inclusive os cancelados, cuja lista sumiu com ele) para
 * de valer.
 * @param {Evento} evento
 */
const doProjeto = evento => `${evento.slug}:${String(evento.id || '')}`;

/** @param {Evento} evento */
const geracao = evento => {
  const g = Math.floor(Number(evento.acessoGeracao));
  return Number.isFinite(g) && g > 0 ? g : 0;
};

/**
 * O Set-Cookie do acesso: {pessoa, aparelho} assinados, com a geração do
 * evento. Path=/ (vale para as fotos em /f/ também), HttpOnly, 1 ano.
 * @param {string} secret
 * @param {Evento} evento
 * @param {Acesso} acesso
 */
export async function cookieDeAcesso(secret, evento, { pessoa, aparelho }) {
  // O evento só para aprovados (Entre Nós) segue com o ano de sempre; o método
  // "Aprovação" de um projeto comum (#136) usa os dias do controle de acesso.
  const ttl = (evento.accessType === 'aprovacao' ? ACESSO_COOKIE_DIAS : diasDoControle(evento)) * 86400;
  const g = geracao(evento);
  const token = await signToken(secret, { purpose: 'acesso', scope: `${doProjeto(evento)}:${pessoa}:${aparelho}:${g}`, ttlSecs: ttl });
  return `${nomeDoCookie(evento.slug)}=${pessoa}.${aparelho}.${g}.${token}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`;
}

/** @param {string} slug */
export const apagaCookieDeAcesso = slug => `${nomeDoCookie(slug)}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
/** @param {string} slug */
export const apagaCookieDoPedido = slug => `${nomeDoCookiePedido(slug)}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/**
 * O cookie de acesso desta visita, conferido: assinatura, prazo e geração. A
 * lista de cancelados é conferida à parte (temAcesso).
 * @param {Request} request
 * @param {string | null} secret
 * @param {Evento} evento
 * @returns {Promise<Acesso | null>}
 */
export async function leAcesso(request, secret, evento) {
  if (!secret || !evento) return null;
  const v = leCookie(request, nomeDoCookie(evento.slug));
  const m = /^([a-f0-9]{16})\.([a-f0-9]{16})\.(\d{1,6})\.([0-9a-z]+\.[A-Za-z0-9_-]+)$/.exec(v);
  if (!m || Number(m[3]) !== geracao(evento)) return null;
  const ok = (await verifyToken(secret, m[4], { purpose: 'acesso', scope: `${doProjeto(evento)}:${m[1]}:${m[2]}:${m[3]}` })).ok;
  return ok ? { pessoa: m[1], aparelho: m[2] } : null;
}

/**
 * O Set-Cookie do pedido: liga o pedido ao aparelho que pediu.
 * @param {string} secret @param {string} slug @param {string} pedido
 */
export async function cookieDoPedido(secret, slug, pedido) {
  const ttl = ACESSO_PEDIDO_COOKIE_DIAS * 86400;
  const token = await signToken(secret, { purpose: 'acesso-pedido', scope: `${slug}:${pedido}`, ttlSecs: ttl });
  return `${nomeDoCookiePedido(slug)}=${pedido}.${token}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * O id do pedido que este aparelho fez, ou ''.
 * @param {Request} request @param {string | null} secret @param {string} slug
 */
export async function pedidoDoAparelho(request, secret, slug) {
  if (!secret) return '';
  const m = /^([a-f0-9]{16})\.([0-9a-z]+\.[A-Za-z0-9_-]+)$/.exec(leCookie(request, nomeDoCookiePedido(slug)));
  if (!m) return '';
  return (await verifyToken(secret, m[2], { purpose: 'acesso-pedido', scope: `${slug}:${m[1]}` })).ok ? m[1] : '';
}

// ---------------------------------------------------------------------------
// Cancelados: do D1, com cache de 30 s no isolate
// ---------------------------------------------------------------------------
// Entradas "p:<pessoa>" e "a:<aparelho>", das linhas com data de
// cancelamento. O D1 é onde "Cancelar acesso", "Liberar aparelho" e "Fechar
// todos" gravam: uma fonte só, sem a cópia no KV que podia falhar depois do
// D1 (o cancelado seguia entrando e o botão dizia "não encontrado") ou perder
// um cancelamento numa corrida de dois. Quem foi cancelado sai em até 30 s (o
// cache de cada isolate; o isolate que cancelou esquece na hora).
const CANCELADOS_TTL_MS = 30_000;
/** @type {Map<string, { em: number, ids: Set<string> }>} */
const _cancelados = new Map();

/**
 * Os cancelados do evento, ou null se o D1 não respondeu e não há cópia
 * recente (quem chama barra a entrada: falha fechada).
 * @param {any} env @param {string} slug
 * @returns {Promise<Set<string> | null>}
 */
export async function cancelados(env, slug) {
  const agora = Date.now();
  const c = _cancelados.get(slug);
  if (c && agora - c.em < CANCELADOS_TTL_MS) return c.ids;
  /** @type {D1Database | undefined} */
  const db = env.CONSENT_DB;
  try {
    if (!db) throw new Error('sem D1');
    const [p, a] = await db.batch([
      db.prepare("SELECT id FROM acesso_pessoa WHERE slug = ? AND cancelada_em != ''").bind(slug),
      db.prepare("SELECT id FROM acesso_aparelho WHERE slug = ? AND cancelado_em != ''").bind(slug),
    ]);
    const ids = new Set([
      .../** @type {{ id: string }[]} */ (p.results || []).map(x => `p:${x.id}`),
      .../** @type {{ id: string }[]} */ (a.results || []).map(x => `a:${x.id}`),
    ]);
    _cancelados.set(slug, { em: agora, ids });
    return ids;
  } catch {
    // A cópia de até alguns minutos vale; sem nenhuma, ninguém entra até o
    // D1 voltar (a festa também mostra "fora do ar" nessa hora).
    return c && agora - c.em < 10 * CANCELADOS_TTL_MS ? c.ids : null;
  }
}

/** Este isolate esquece os cancelados do evento (acabou de cancelar alguém). @param {string} slug */
function esqueceCanceladosDe(slug) { _cancelados.delete(slug); }

/** Só para os testes: esquece o cache do isolate. */
export function esqueceCancelados() { _cancelados.clear(); }

/**
 * Esta visita tem acesso ao evento? Cookie válido, da geração atual, e nem a
 * pessoa nem o aparelho na lista de cancelados.
 * @param {Request} request
 * @param {any} env
 * @param {Evento} evento
 * @param {string | null} secret
 * @returns {Promise<Acesso | null>}
 */
export async function temAcesso(request, env, evento, secret) {
  if (!evento || !aprovacaoLigada(evento) || evento.comingSoon) return null;
  const a = await leAcesso(request, secret, evento);
  if (!a) return null;
  const fora = await cancelados(env, evento.slug);
  if (!fora) return null;
  return fora.has(`p:${a.pessoa}`) || fora.has(`a:${a.aparelho}`) ? null : a;
}

// ---------------------------------------------------------------------------
// A selfie (R2)
// ---------------------------------------------------------------------------
/**
 * Onde mora cada quadro da confirmação do rosto: o 1º (de frente, o que quem
 * aprova vê grande) é `<id>.jpg`; os outros, `<id>-2.jpg` e `<id>-3.jpg`.
 * @param {string} slug @param {string} id @param {number} [n]
 */
export const chaveDaSelfie = (slug, id, n = 1) => `acesso/${slug}/${id}${n > 1 ? `-${n}` : ''}.jpg`;

/**
 * Um quadro em base64 (o que o navegador manda, tirado da câmera e reduzido a
 * 640 px), conferido: JPEG, até ACESSO_SELFIE_MAX_BYTES. Devolve os bytes e o
 * base64 limpo (o que vai à Rekognition), ou null.
 * @param {unknown} b64
 * @returns {{ bytes: Uint8Array, b64: string } | null}
 */
export function quadroDoPedido(b64) {
  if (typeof b64 !== 'string') return null;
  const t = b64.startsWith('data:image/jpeg;base64,') ? b64.slice(23) : b64;
  if (t.length < 200 || t.length > Math.ceil(ACESSO_SELFIE_MAX_BYTES / 3) * 4 + 4) return null;
  if (t.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(t) || !t.startsWith('/9j/')) return null;
  try {
    const bin = atob(t);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.length <= ACESSO_SELFIE_MAX_BYTES && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? { bytes, b64: t } : null;
  } catch { return null; }
}

/**
 * Os ACESSO_QUADROS quadros do pedido, todos conferidos, ou null.
 * @param {unknown} lista
 */
export function quadrosDoPedido(lista) {
  if (!Array.isArray(lista) || lista.length !== ACESSO_QUADROS) return null;
  const q = lista.map(quadroDoPedido);
  return q.every(Boolean) ? /** @type {{ bytes: Uint8Array, b64: string }[]} */ (q) : null;
}

/**
 * O quadro de frente do pedido, em base64 (o que a Rekognition recebe), ou
 * null se já saiu do R2.
 * @param {any} env @param {string} slug @param {string} id
 */
export async function quadroDeFrente(env, slug, id) {
  if (!env.FOTOS_R2 || !idValido(id)) return null;
  const obj = await env.FOTOS_R2.get(chaveDaSelfie(slug, id));
  if (!obj) return null;
  const bytes = new Uint8Array(await obj.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Grava o resultado de "Procurar nas fotos da festa" no pedido (só pendente).
 * @param {D1Database} db @param {string} slug @param {string} id
 * @param {import('./acesso-prova.js').Conferencia} conferencia
 */
export async function gravaConferencia(db, slug, id, conferencia) {
  await db.prepare("UPDATE acesso_pedido SET conferencia = ? WHERE slug = ? AND id = ? AND status = 'pendente'").bind(JSON.stringify(conferencia), slug, id).run();
}

/** Apaga os quadros do pedido (todos). @param {any} env @param {string} slug @param {string} id */
async function apagaSelfie(env, slug, id) {
  if (!env.FOTOS_R2) return;
  for (let n = 1; n <= ACESSO_QUADROS; n++) {
    // Não repete aqui: a varredura diária (varreQuadrosDoAcesso) apaga no prazo.
    try { await env.FOTOS_R2.delete(chaveDaSelfie(slug, id, n)); } catch (e) { noteDegraded('acesso: uma foto do rosto não saiu do R2', `${slug}: a varredura diária apaga quando o prazo vencer`, e); }
  }
}

// ---------------------------------------------------------------------------
// D1
// ---------------------------------------------------------------------------
/**
 * A lista de nomes do evento.
 * @param {D1Database} db @param {string} slug
 * @returns {Promise<string[]>}
 */
export async function leLista(db, slug) {
  const r = /** @type {{ nomes: string } | null} */ (await db.prepare('SELECT nomes FROM acesso_lista WHERE slug = ?').bind(slug).first());
  return r && r.nomes ? r.nomes.split('\n').filter(Boolean) : [];
}

/** @param {D1Database} db @param {string} slug @param {string[]} nomes */
export async function gravaLista(db, slug, nomes) {
  await db.prepare('INSERT INTO acesso_lista (slug, nomes, atualizada_em) VALUES (?, ?, ?) ON CONFLICT(slug) DO UPDATE SET nomes = excluded.nomes, atualizada_em = excluded.atualizada_em')
    .bind(slug, nomes.join('\n'), new Date().toISOString()).run();
}

/** @param {D1Database} db @param {string} slug */
export async function contaPendentes(db, slug) {
  const r = /** @type {{ n: number } | null} */ (await db.prepare("SELECT COUNT(*) AS n FROM acesso_pedido WHERE slug = ? AND status = 'pendente'").bind(slug).first());
  return r ? Number(r.n) : 0;
}

/**
 * Grava o pedido (os quadros já estão no R2).
 * @param {D1Database} db
 * @param {{ id: string, slug: string, nome: string, recado: string, aparelho: string, desafio?: string, conferencia?: string }} p
 */
export async function gravaPedido(db, p) {
  await db.prepare("INSERT INTO acesso_pedido (id, slug, nome, recado, aparelho, status, criado_em, desafio, conferencia) VALUES (?, ?, ?, ?, ?, 'pendente', ?, ?, ?)")
    .bind(p.id, p.slug, p.nome, p.recado, p.aparelho, new Date().toISOString(), p.desafio || '', p.conferencia || '').run();
}

/**
 * Pede acesso: os quadros no R2, depois o pedido no D1. Se algo falhar, os
 * quadros saem (nada fica para trás sem pedido).
 * @param {any} env
 * @param {{ slug: string, nome: string, recado: string, aparelho: string, quadros: Uint8Array[], desafio?: string, conferencia?: string }} p
 * @returns {Promise<string>} o id do pedido
 */
export async function pedeAcesso(env, p) {
  const id = novoId();
  try {
    for (let i = 0; i < p.quadros.length; i++) await env.FOTOS_R2.put(chaveDaSelfie(p.slug, id, i + 1), p.quadros[i], { httpMetadata: { contentType: 'image/jpeg' } });
    await gravaPedido(env.CONSENT_DB, { id, slug: p.slug, nome: p.nome, recado: p.recado, aparelho: p.aparelho, desafio: p.desafio, conferencia: p.conferencia });
  } catch (e) {
    await apagaSelfie(env, p.slug, id);
    throw e;
  }
  return id;
}

/**
 * @param {D1Database} db @param {string} slug @param {string} id
 * @returns {Promise<PedidoDeAcesso | null>}
 */
export async function lePedido(db, slug, id) {
  if (!idValido(id)) return null;
  return /** @type {PedidoDeAcesso | null} */ (await db.prepare('SELECT * FROM acesso_pedido WHERE slug = ? AND id = ?').bind(slug, id).first());
}

/**
 * A pessoa ativa com esta chave de nome, com quantos aparelhos ativos tem.
 * @param {D1Database} db @param {string} slug @param {string} chave
 */
async function pessoaAtiva(db, slug, chave) {
  const p = /** @type {{ id: string, nome: string } | null} */ (await db.prepare("SELECT id, nome FROM acesso_pessoa WHERE slug = ? AND chave = ? AND cancelada_em = '' ORDER BY criada_em LIMIT 1").bind(slug, chave).first());
  if (!p) return null;
  const n = /** @type {{ n: number } | null} */ (await db.prepare("SELECT COUNT(*) AS n FROM acesso_aparelho WHERE slug = ? AND pessoa = ? AND cancelado_em = ''").bind(slug, p.id).first());
  return { id: p.id, nome: p.nome, aparelhos: n ? Number(n.n) : 0 };
}

/**
 * O limite de aparelhos do evento (o painel guarda de 1 a ACESSO_APARELHOS_MAX).
 * @param {Evento} evento
 */
export function aparelhosPermitidos(evento) {
  const n = Math.floor(Number(evento.aparelhosPorPessoa));
  return Number.isFinite(n) && n >= 1 ? n : 2;
}

/**
 * Tudo o que a página dos pedidos mostra: os pendentes (com os sinais para
 * quem aprova), as pessoas aprovadas com os aparelhos, a lista e quem da lista
 * ainda não pediu.
 * @param {D1Database} db
 * @param {Evento} evento
 */
export async function painelDoAcesso(db, evento) {
  const slug = evento.slug;
  const lista = await leLista(db, slug);
  const limite = aparelhosPermitidos(evento);
  // Até o teto do formulário (ACESSO_PENDENTES_MAX): nenhum pedido fica fora da
  // página e vence sem ninguém ver.
  const pendentes = /** @type {PedidoDeAcesso[]} */ ((await db.prepare("SELECT * FROM acesso_pedido WHERE slug = ? AND status = 'pendente' ORDER BY criado_em LIMIT ?").bind(slug, ACESSO_PENDENTES_MAX).all()).results || []);
  const pessoas = /** @type {{ id: string, nome: string, chave: string, na_lista: number, recado: string, criada_em: string }[]} */ ((await db.prepare("SELECT id, nome, chave, na_lista, recado, criada_em FROM acesso_pessoa WHERE slug = ? AND cancelada_em = '' ORDER BY nome").bind(slug).all()).results || []);
  const aparelhos = /** @type {{ id: string, pessoa: string, descricao: string, criado_em: string }[]} */ ((await db.prepare("SELECT id, pessoa, descricao, criado_em FROM acesso_aparelho WHERE slug = ? AND cancelado_em = '' ORDER BY criado_em").bind(slug).all()).results || []);
  /** @type {Map<string, typeof aparelhos>} */
  const porPessoa = new Map();
  for (const a of aparelhos) porPessoa.set(a.pessoa, [...(porPessoa.get(a.pessoa) || []), a]);
  /** @type {Map<string, number>} */
  const aparelhosPorChave = new Map();
  for (const p of pessoas) aparelhosPorChave.set(p.chave, (aparelhosPorChave.get(p.chave) || 0) + (porPessoa.get(p.id) || []).length);
  /** @type {Map<string, number>} */
  const pedidosPorChave = new Map();
  const chaveDoPedido = (/** @type {PedidoDeAcesso} */ p) => chaveDoNome(achaNaLista(p.nome, lista) || p.nome);
  for (const p of pendentes) pedidosPorChave.set(chaveDoPedido(p), (pedidosPorChave.get(chaveDoPedido(p)) || 0) + 1);
  // Liberados sozinhos (6.6.0), ainda com os quadros para conferir.
  const liberados = /** @type {PedidoDeAcesso[]} */ ((await db.prepare("SELECT * FROM acesso_pedido WHERE slug = ? AND status = 'aprovado' AND auto = 1 ORDER BY decidido_em DESC LIMIT ?").bind(slug, ACESSO_PENDENTES_MAX).all()).results || []);
  const nomesComAcesso = new Set(pessoas.map(p => p.chave));
  const nomesComPedido = new Set(pendentes.map(chaveDoPedido));
  return {
    limite,
    // "Procurar nas fotos da festa" só aparece com a busca pelo rosto ligada.
    busca: evento.buscaRosto === true,
    pendentes: pendentes.map(p => {
      const naLista = achaNaLista(p.nome, lista);
      const k = chaveDoNome(naLista || p.nome);
      const ja = aparelhosPorChave.get(k) || 0;
      return {
        id: p.id, nome: p.nome, recado: p.recado, aparelho: p.aparelho, criadoEm: p.criado_em,
        naLista, aparelhosDoNome: ja, bloqueado: ja >= limite, outrosPedidos: (pedidosPorChave.get(k) || 1) - 1,
        // A confirmação do rosto (src/acesso-prova.js): a prova de vida e em
        // quantas fotos da festa o rosto aparece. null: pedido sem conferência.
        conferencia: leConferencia(p.conferencia), desafio: p.desafio || '',
        // A regra de "procurar de novo" mora no servidor (podeConferirDeNovo):
        // a página só mostra o botão quando o servidor faria a busca.
        podeProcurar: podeConferirDeNovo(leConferencia(p.conferencia)),
      };
    }),
    liberados: liberados.map(p => ({
      id: p.id, nome: p.nome, recado: p.recado, aparelho: p.aparelho, criadoEm: p.criado_em, decididoEm: p.decidido_em,
      pessoa: p.pessoa, naLista: achaNaLista(p.nome, lista), conferencia: leConferencia(p.conferencia), desafio: p.desafio || '',
    })),
    pessoas: pessoas.map(p => ({
      id: p.id, nome: p.nome, naLista: p.na_lista === 1, recado: p.recado, desde: p.criada_em,
      aparelhos: (porPessoa.get(p.id) || []).map(a => ({ id: a.id, descricao: a.descricao, desde: a.criado_em })),
    })),
    lista,
    naoPediram: lista.filter(n => !nomesComAcesso.has(chaveDoNome(n)) && !nomesComPedido.has(chaveDoNome(n))),
  };
}

/**
 * Aprova o pedido: a pessoa (a mesma, se o nome já tem acesso), um aparelho
 * novo e a selfie apagada. Recusa se o nome já tem o limite de aparelhos.
 * @param {any} env
 * @param {Evento} evento
 * @param {string} id
 * @returns {Promise<{ ok: true } | { ok: false, status: number, erro: string }>}
 */
export async function aprova(env, evento, id, { auto = false } = {}) {
  /** @type {D1Database} */
  const db = env.CONSENT_DB;
  const slug = evento.slug;
  const pedido = await lePedido(db, slug, id);
  if (!pedido) return { ok: false, status: 404, erro: PEDIDO_SUMIU };
  if (pedido.status !== 'pendente') return { ok: false, status: 409, erro: 'Este pedido já foi decidido.' };
  const lista = await leLista(db, slug);
  const naLista = achaNaLista(pedido.nome, lista);
  const chave = chaveDoNome(naLista || pedido.nome);
  const agora = new Date().toISOString();
  const existente = await pessoaAtiva(db, slug, chave);
  if (existente && existente.aparelhos >= aparelhosPermitidos(evento)) {
    return { ok: false, status: 409, erro: `Este nome já tem ${existente.aparelhos} ${existente.aparelhos === 1 ? 'aparelho' : 'aparelhos'} aprovados. Para aprovar, libere um aparelho antes.` };
  }
  // Sem gente olhando, não volta quem foi cancelado (mesma chave de nome), e
  // depois de "Fechar todos" ninguém entra sozinho até o dono religar. O nome é
  // digitado, então a parte firme é a pausa do evento.
  if (auto && (evento.acessoAutoPausado === true
    || await db.prepare("SELECT 1 AS x FROM acesso_pessoa WHERE slug = ? AND chave = ? AND cancelada_em != '' LIMIT 1").bind(slug, chave).first())) {
    return { ok: false, status: 409, erro: 'Este pedido precisa de quem aprova.' };
  }
  const limite = aparelhosPermitidos(evento);
  const aparelho = novoId();
  // Um lote só (o D1 roda em transação, um de cada vez): a contagem do limite
  // vai DENTRO do INSERT, senão pedidos do mesmo nome aprovados juntos passam
  // todos pela leitura de cima. A pessoa só nasce se não há ativa com o nome; o
  // pedido só muda se o aparelho entrou, e `status = 'pendente'` segue fazendo
  // o segundo toque em "Aprovar" não criar nada.
  const doNome = "SELECT id FROM acesso_pessoa WHERE slug = ? AND chave = ? AND cancelada_em = '' ORDER BY criada_em LIMIT 1";
  const pendente = "EXISTS (SELECT 1 FROM acesso_pedido WHERE slug = ? AND id = ? AND status = 'pendente')";
  const [, , marcou] = await db.batch([
    db.prepare(`INSERT INTO acesso_pessoa (id, slug, nome, chave, na_lista, recado, criada_em) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (${doNome}) AND ${pendente}`)
      .bind(novoId(), slug, naLista || pedido.nome, chave, naLista ? 1 : 0, pedido.recado, agora, slug, chave, slug, id),
    db.prepare(`INSERT INTO acesso_aparelho (id, slug, pessoa, descricao, criado_em) SELECT ?, ?, p.id, ?, ? FROM (${doNome}) AS p WHERE ${pendente} AND (SELECT COUNT(*) FROM acesso_aparelho a WHERE a.slug = ? AND a.pessoa = p.id AND a.cancelado_em = '') < ?`)
      .bind(aparelho, slug, pedido.aparelho, agora, slug, chave, slug, id, slug, limite),
    db.prepare("UPDATE acesso_pedido SET status = 'aprovado', decidido_em = ?, pessoa = (SELECT pessoa FROM acesso_aparelho WHERE slug = ? AND id = ?), aparelho_id = ?, auto = ? WHERE slug = ? AND id = ? AND status = 'pendente' AND EXISTS (SELECT 1 FROM acesso_aparelho WHERE slug = ? AND id = ?)")
      .bind(agora, slug, aparelho, aparelho, auto ? 1 : 0, slug, id, slug, aparelho),
  ]);
  if (!marcou.meta || !marcou.meta.changes) {
    const agoraE = await lePedido(db, slug, id);
    return { ok: false, status: 409, erro: agoraE && agoraE.status === 'pendente' ? 'Este nome já chegou ao limite de aparelhos aprovados. Para aprovar, libere um aparelho antes.' : 'Este pedido já foi decidido.' };
  }
  // A selfie sai já: a decisão foi tomada. Na aprovação automática (6.6.0), os
  // quadros ficam para quem aprova conferir ("Liberados sozinhos"); saem no
  // "Está certo", ao cancelar a pessoa ou no prazo (podaPedidos).
  if (!auto) await apagaSelfie(env, slug, id);
  return { ok: true };
}

/**
 * "Está certo" num liberado sozinho (6.6.0): quem aprova conferiu os quadros,
 * e eles saem do R2.
 * @param {any} env @param {string} slug @param {string} id
 */
export async function confereLiberado(env, slug, id) {
  if (!idValido(id)) return false;
  const r = await env.CONSENT_DB.prepare('UPDATE acesso_pedido SET auto = 2 WHERE slug = ? AND id = ? AND auto = 1').bind(slug, id).run();
  if (!r.meta || !r.meta.changes) return false;
  await apagaSelfie(env, slug, id);
  return true;
}

/**
 * Recusa o pedido e apaga a selfie.
 * @param {any} env @param {string} slug @param {string} id
 * @returns {Promise<{ ok: true } | { ok: false, status: number, erro: string }>}
 */
export async function recusa(env, slug, id) {
  const pedido = await lePedido(env.CONSENT_DB, slug, id);
  if (!pedido) return { ok: false, status: 404, erro: PEDIDO_SUMIU };
  if (pedido.status !== 'pendente') return { ok: false, status: 409, erro: 'Este pedido já foi decidido.' };
  const r = await env.CONSENT_DB.prepare("UPDATE acesso_pedido SET status = 'recusado', decidido_em = ? WHERE slug = ? AND id = ? AND status = 'pendente'").bind(new Date().toISOString(), slug, id).run();
  // Quem aprova ao mesmo tempo (o dono e a editora no mesmo pedido): se o
  // outro aprovou entre a leitura e esta escrita, nada mudou aqui.
  if (!r.meta || !r.meta.changes) return { ok: false, status: 409, erro: 'Este pedido já foi decidido.' };
  await apagaSelfie(env, slug, id);
  return { ok: true };
}

/** A tela de quem aprova ficou aberta, e o pedido saiu: quem pediu cancelou (6.31.0). */
export const PEDIDO_SUMIU = 'Este pedido não está mais aqui: quem pediu cancelou.';

/**
 * Quem pediu desiste (6.31.0, #528): as fotos do rosto e o pedido saem na hora. As
 * fotos primeiro: se o R2 recusar, lança, e o pedido continua lá para tentar de novo
 * (dizer "apagadas" sem estarem seria pior). Já decidido, nada muda.
 * @param {any} env @param {string} slug @param {string} id
 * @returns {Promise<boolean>} true se havia um pedido esperando
 */
export async function desiste(env, slug, id) {
  const pedido = await lePedido(env.CONSENT_DB, slug, id);
  if (!pedido || pedido.status !== 'pendente') return false;
  for (let n = 1; n <= ACESSO_QUADROS; n++) await env.FOTOS_R2.delete(chaveDaSelfie(slug, id, n));
  const r = await env.CONSENT_DB.prepare("DELETE FROM acesso_pedido WHERE slug = ? AND id = ? AND status = 'pendente'").bind(slug, id).run();
  return !!(r.meta && r.meta.changes);
}

/**
 * O aparelho que pediu volta depois da aprovação: troca o pedido pelo acesso.
 * Entrega de novo enquanto o aparelho aprovado valer: a resposta com o cookie
 * pode se perder (rede fraca, dois toques em "Já fui aprovado?"), e o pedido
 * marcado como entregue deixava a pessoa sem acesso e com um aparelho órfão
 * contando no limite. Liberado, cancelado ou "Fechar todos": null.
 * @param {D1Database} db @param {string} slug @param {string} id
 * @returns {Promise<Acesso | null>}
 */
export async function entregaAcesso(db, slug, id) {
  const p = await lePedido(db, slug, id);
  if (!p || p.status !== 'aprovado' || !idValido(p.pessoa) || !idValido(p.aparelho_id)) return null;
  // O aparelho pode ter sido liberado (ou a pessoa cancelada) antes de entrar.
  const a = /** @type {{ cancelado_em: string } | null} */ (await db.prepare('SELECT cancelado_em FROM acesso_aparelho WHERE slug = ? AND id = ?').bind(slug, p.aparelho_id).first());
  if (!a || a.cancelado_em) return null;
  if (!p.entregue) await db.prepare('UPDATE acesso_pedido SET entregue = 1 WHERE slug = ? AND id = ? AND entregue = 0').bind(slug, id).run();
  return { pessoa: p.pessoa, aparelho: p.aparelho_id };
}

/**
 * O nome da pessoa ("Você entrou como Fulano"), ou ''.
 * @param {D1Database} db @param {string} slug @param {string} id
 */
export async function nomeDaPessoa(db, slug, id) {
  if (!idValido(id)) return '';
  const r = /** @type {{ nome: string } | null} */ (await db.prepare('SELECT nome FROM acesso_pessoa WHERE slug = ? AND id = ?').bind(slug, id).first());
  return r ? r.nome : '';
}

/**
 * Libera um aparelho (celular novo): ele sai do limite e o cookie dele para
 * de valer em até 30 s (5 min com o D1 fora).
 * @param {any} env @param {string} slug @param {string} id
 */
export async function liberaAparelho(env, slug, id) {
  if (!idValido(id)) return false;
  const r = await env.CONSENT_DB.prepare("UPDATE acesso_aparelho SET cancelado_em = ? WHERE slug = ? AND id = ? AND cancelado_em = ''").bind(new Date().toISOString(), slug, id).run();
  if (!r.meta || !r.meta.changes) return false;
  esqueceCanceladosDe(slug);
  return true;
}

/**
 * Tira de "Liberados sozinhos" os pedidos de quem perdeu o acesso: não há mais
 * o que conferir, e os quadros saem já.
 * @param {any} env @param {string} slug @param {string} [pessoa] sem ela, o evento todo
 * @returns {Promise<number>}
 */
async function encerraLiberados(env, slug, pessoa = '') {
  /** @type {D1Database} */
  const db = env.CONSENT_DB;
  const linhas = /** @type {{ id: string }[]} */ ((await db.prepare("SELECT id FROM acesso_pedido WHERE slug = ? AND status = 'aprovado' AND auto = 1 AND (? = '' OR pessoa = ?)").bind(slug, pessoa, pessoa).all()).results || []);
  for (const p of linhas) await confereLiberado(env, slug, p.id);
  return linhas.length;
}

/**
 * Cancela o acesso de uma pessoa: todos os aparelhos dela.
 * @param {any} env @param {string} slug @param {string} id
 */
export async function cancelaPessoa(env, slug, id) {
  if (!idValido(id)) return false;
  const agora = new Date().toISOString();
  /** @type {D1Database} */
  const db = env.CONSENT_DB;
  const r = await db.prepare("UPDATE acesso_pessoa SET cancelada_em = ? WHERE slug = ? AND id = ? AND cancelada_em = ''").bind(agora, slug, id).run();
  // Já cancelada, com cartão ainda em "Liberados sozinhos": resolve o cartão.
  if (!r.meta || !r.meta.changes) return (await encerraLiberados(env, slug, id)) > 0;
  await db.prepare("UPDATE acesso_aparelho SET cancelado_em = ? WHERE slug = ? AND pessoa = ? AND cancelado_em = ''").bind(agora, slug, id).run();
  esqueceCanceladosDe(slug);
  await encerraLiberados(env, slug, id);
  return true;
}

/**
 * "Fechar todos" no D1: todo mundo cancelado (a geração nova, no evento, é o
 * que derruba os cookies na hora). Os pedidos pendentes ficam.
 * @param {any} env @param {string} slug
 */
export async function fechaTodosNoD1(env, slug) {
  /** @type {D1Database} */
  const db = env.CONSENT_DB;
  const agora = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE acesso_pessoa SET cancelada_em = ? WHERE slug = ? AND cancelada_em = ''").bind(agora, slug),
    db.prepare("UPDATE acesso_aparelho SET cancelado_em = ? WHERE slug = ? AND cancelado_em = ''").bind(agora, slug),
  ]);
  esqueceCanceladosDe(slug);
  await encerraLiberados(env, slug);
}

/**
 * O cron diário: pedido parado há ACESSO_CORTE_DIAS dias é recusado
 * e a selfie dele sai do R2; pedido decidido há mais de 30 dias sai do D1 (o
 * que fica é a pessoa e os aparelhos aprovados).
 * @param {any} env
 * @param {number} [agora]
 */
export async function podaPedidos(env, agora = Date.now()) {
  /** @type {D1Database | undefined} */
  const db = env.CONSENT_DB;
  if (!db) return { recusados: 0, apagados: 0 };
  const limite = new Date(agora - ACESSO_CORTE_DIAS * 86400_000).toISOString();
  // Liberados sozinhos (6.6.0) que ninguém conferiu no prazo: os quadros saem.
  const liberados = /** @type {{ id: string, slug: string }[]} */ ((await db.prepare("SELECT id, slug FROM acesso_pedido WHERE status = 'aprovado' AND auto = 1 AND decidido_em < ? LIMIT 500").bind(limite).all()).results || []);
  for (const p of liberados) {
    await apagaSelfie(env, p.slug, p.id);
    await db.prepare('UPDATE acesso_pedido SET auto = 2 WHERE id = ? AND auto = 1').bind(p.id).run();
  }
  const velhos = /** @type {{ id: string, slug: string }[]} */ ((await db.prepare("SELECT id, slug FROM acesso_pedido WHERE status = 'pendente' AND criado_em < ? LIMIT 500").bind(limite).all()).results || []);
  for (const p of velhos) {
    await apagaSelfie(env, p.slug, p.id);
    await db.prepare("UPDATE acesso_pedido SET status = 'recusado', decidido_em = ? WHERE id = ? AND status = 'pendente'").bind(new Date(agora).toISOString(), p.id).run();
  }
  const r = await db.prepare("DELETE FROM acesso_pedido WHERE status != 'pendente' AND decidido_em != '' AND decidido_em < ?").bind(new Date(agora - 30 * 86400_000).toISOString()).run();
  return { recusados: velhos.length, apagados: r.meta ? Number(r.meta.changes) || 0 : 0 };
}

/**
 * Os pedidos que chegaram nas últimas 24 h e seguem esperando, por projeto —
 * o e-mail-resumo diário ao dono.
 * @param {D1Database} db
 * @param {number} [agora]
 * @returns {Promise<{ slug: string, novos: number, pendentes: number }[]>}
 */
export async function resumoDoDia(db, agora = Date.now()) {
  const desde = new Date(agora - 86400_000).toISOString();
  const r = /** @type {{ slug: string, novos: number, pendentes: number }[]} */ ((await db.prepare("SELECT slug, SUM(CASE WHEN criado_em >= ? THEN 1 ELSE 0 END) AS novos, COUNT(*) AS pendentes FROM acesso_pedido WHERE status = 'pendente' GROUP BY slug").bind(desde).all()).results || []);
  return r.map(x => ({ slug: x.slug, novos: Number(x.novos) || 0, pendentes: Number(x.pendentes) || 0 })).filter(x => x.novos > 0);
}

/**
 * O endereço de um projeto mudou (só dá com a "Aprovação" desligada): o que há
 * do acesso vai junto. Preso ao endereço antigo, apagar o projeto não acharia
 * mais os nomes. A lista de e-mails tem o próprio caminho (salvaListaDoControle).
 * @param {any} env @param {string} antigo @param {string} novo
 */
export async function moveAcessoDoProjeto(env, antigo, novo) {
  /** @type {D1Database | undefined} */
  const db = env.CONSENT_DB;
  if (db) {
    await db.batch(['acesso_pedido', 'acesso_pessoa', 'acesso_aparelho', 'acesso_lista']
      .map(t => db.prepare(`UPDATE OR REPLACE ${t} SET slug = ? WHERE slug = ?`).bind(novo, antigo)));
  }
  if (env.FOTOS_R2) {
    const pagina = await env.FOTOS_R2.list({ prefix: `acesso/${antigo}/`, limit: 1000 });
    for (const o of pagina.objects || []) {
      const obj = await env.FOTOS_R2.get(o.key);
      if (!obj) continue;
      await env.FOTOS_R2.put(`acesso/${novo}/${o.key.slice(`acesso/${antigo}/`.length)}`, await new Response(obj.body).arrayBuffer(), { httpMetadata: { contentType: 'image/jpeg' } });
      await env.FOTOS_R2.delete(o.key);
    }
  }
  esqueceCanceladosDe(antigo);
  esqueceCanceladosDe(novo);
}

/**
 * Apagar o projeto apaga tudo do acesso: os quadros no R2 e as linhas do D1
 * ("quem cria dado apaga"). Os quadros saem pelo prefixo do projeto, não pelas
 * linhas: o liberado sozinho também os guarda, e linha apagada não os acha mais.
 * @param {any} env @param {string} slug
 */
export async function apagaAcessoDoProjeto(env, slug) {
  /** @type {D1Database | undefined} */
  const db = env.CONSENT_DB;
  if (env.FOTOS_R2) {
    try {
      let cursor;
      do {
        /** @type {any} */
        const pagina = await env.FOTOS_R2.list({ prefix: `acesso/${slug}/`, limit: 1000, ...(cursor ? { cursor } : {}) });
        const chaves = (pagina.objects || []).map((/** @type {{ key: string }} */ o) => o.key);
        if (chaves.length) await env.FOTOS_R2.delete(chaves);
        cursor = pagina.truncated ? pagina.cursor : undefined;
      } while (cursor);
    } catch (e) {
      noteDegraded('acesso: as fotos do rosto do projeto excluído não saíram do R2', `${slug}: a varredura diária apaga quando o prazo vencer`, e);
    }
  }
  if (db) {
    await db.batch([
      db.prepare('DELETE FROM acesso_pedido WHERE slug = ?').bind(slug),
      db.prepare('DELETE FROM acesso_aparelho WHERE slug = ?').bind(slug),
      db.prepare('DELETE FROM acesso_pessoa WHERE slug = ?').bind(slug),
      db.prepare('DELETE FROM acesso_lista WHERE slug = ?').bind(slug),
      // A lista de e-mails do controle de acesso (#136) também sai com o projeto.
      db.prepare('DELETE FROM controle_email WHERE slug = ?').bind(slug),
    ]);
  }
  esqueceCanceladosDe(slug);
}
