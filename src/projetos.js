// A lista de projetos no KV (`getEvents`, `saveEvents`), com a cópia que segura o site quando o
// KV cai, e o que mora ao lado dela: categorias, selo de agenda e a hora do último backup.

import { comLancamentos, lembraFilhos } from './albuns.js';
import { noteDegraded, noteKvFailure } from './degradacao.js';
import { gravaVersionado, leVersionado } from './gravacao.js';

/** @typedef {import('./tipos.js').Evento} Evento */
/** @typedef {import('./tipos.js').Env} Env */

/** @type {any[]|null} */
let _cache = null;
let _cacheAt = 0;
const CACHE_TTL = 30_000;
// O KV tem o próprio cache em cada local da Cloudflare (60 s por padrão): uma
// escrita feita em outro local só aparece aqui quando ele vence. 30 s é o
// mínimo aceito (desde jan/2026). Somado aos 30 s do cache do isolate, uma
// mudança do painel chega a qualquer visitante em até 1 min, que é o que o
// toast do painel promete. Vale para o que o site público lê e também para a
// sessão do painel e o corte de sessões.
export const KV_CACHE_TTL_S = 30;

// Cópia de sobrevivência da lista de eventos, via Cache API. KV é a única
// dependência no caminho crítico (sem lista de eventos não há slug, evento ou
// link do Drive) — uma queda de LEITURA do KV derrubava galeria, página do
// projeto e portão do Drive de uma vez, com 500.
//
// Cache API: grátis, sem cota de escrita, vive no colo (não no isolate) e por
// isso sobrevive à troca de isolate — o buraco que o cache de módulo não
// cobre. Não é fonte de verdade, pode ser despejada a qualquer momento, mas
// como último recurso antes do 500 é do tamanho certo do problema.
const EVENTS_CACHE_KEY = 'https://fotos.invalid/__events'; // Cache API exige chave http(s)
// 7 dias: não é "por quanto tempo o dado vale", é "por quanto tempo ainda
// prefiro dado velho a um 500" — mais que qualquer queda de KV plausível.
const EVENTS_CACHE_TTL_S = 7 * 24 * 3600;
/** @type {string|null} */
let _mirroredRaw = null;

function cacheStore() {
  // Ausente no vitest e fora do runtime Workers — função inteira é best-effort.
  return (typeof caches !== 'undefined' && caches && caches.default) || null;
}

// Só grava quando o valor MUDOU: reescrever a cada leitura gastaria CPU do
// isolate à toa no caminho de resposta.
/**
 * @param {string} raw
 */
async function mirrorEvents(raw) {
  const store = cacheStore();
  if (!store || typeof raw !== 'string' || raw === _mirroredRaw) return;
  try {
    await store.put(EVENTS_CACHE_KEY, new Response(raw, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${EVENTS_CACHE_TTL_S}` },
    }));
    _mirroredRaw = raw;
  } catch (e) {
    console.error('events mirror write failed', e);
  }
}

async function readMirroredEvents() {
  const store = cacheStore();
  if (!store) return null;
  try {
    const hit = await store.match(EVENTS_CACHE_KEY);
    return hit ? await hit.text() : null;
  } catch (e) {
    console.error('events mirror read failed', e);
    return null;
  }
}

// Entra no registro de degradações central. healthz decide `kv` pela própria
// leitura (fresh, nunca cai para cópia) e não por este estado de módulo —
// compartilhado entre requisições concorrentes, o que já causou um
// falso-negativo ali (healthz via `kv:false` por uma queda de outra requisição).
/**
 * @param {string} source
 */
function noteEventsFallback(source) {
  noteDegraded(
    'lista de projetos vindo de cópia',
    `KV de leitura fora; servindo da ${source}. Edições feitas agora podem não chegar ao visitante até o KV voltar`
  );
}

/** `events` existe no KV mas não é uma lista JSON. O roteador responde 503. */
export class EventosIlegiveis extends Error {
  constructor() {
    super('a lista de projetos gravada no banco está ilegível; nada foi gravado. Corrija a chave "events" no KV (ou apague-a e restaure um backup)');
    this.name = 'EventosIlegiveis';
  }
}

// Mesma validação de forma para o valor do KV e o da cópia — duas versões
// disso divergiriam, e a cópia é o caminho que ninguém exercita no dia a dia.
// `estrito` (leitura que pode virar gravação): valor ilegível LANÇA, porque a
// lista vazia seria gravada por cima de todos os projetos. O visitante segue
// recebendo [].
/**
 * @param {string|null|undefined} data
 * @param {boolean} [estrito]
 * @returns {Evento[]}
 */
function parseEvents(data, estrito = false) {
  if (data === null || data === undefined) return [];
  let parsed = null;
  try { parsed = JSON.parse(data); } catch { /* cai no teste abaixo */ }
  if (Array.isArray(parsed)) return parsed.filter(e => e && typeof e === 'object' && !Array.isArray(e));
  if (estrito) {
    noteDegraded('lista de projetos ilegível', 'a chave "events" do KV não é uma lista JSON; gravações recusadas');
    throw new EventosIlegiveis();
  }
  return [];
}

/** De que versão gravada saiu cada lista lida com `fresh` (ver src/gravacao.js). @type {WeakMap<object, import('./gravacao.js').Versao>} */
const _versaoDaLista = new WeakMap();

// fresh=true bypasses the isolate-local cache — required on admin reads and
// any read-modify-write, where 30 s of staleness could clobber another
// isolate's recent save. O cache do KV em cada local também atrasa até 30 s:
// por isso a leitura `fresh` confere a versão num Durable Object.
/**
 * @param {Env} env
 * @param {boolean} [fresh]
 * @param {{ soKv?: boolean }} [o] `soKv`: só o KV, sem a conferência de versão. É do healthz, que mede o KV e não grava nada
 * @returns {Promise<Evento[]>}
 */
export async function getEvents(env, fresh = false, o = {}) {
  const now = Date.now();
  if (!fresh && _cache && now - _cacheAt < CACHE_TTL) return comLancamentos(_cache, now);

  let data;
  /** @type {import('./gravacao.js').Versao | null} */
  let versao = null;
  try {
    if (fresh && !o.soKv) ({ texto: data, versao } = await leVersionado(env, 'events', { cacheTtl: KV_CACHE_TTL_S, nota: noteDegraded }));
    else data = await env.FOTOS.get('events', { cacheTtl: KV_CACHE_TTL_S });
  } catch (e) {
    // `fresh` NUNCA cai para a cópia: quem pede fresh é admin ou
    // read-modify-write, onde dado velho não degrada com elegância — o
    // `saveEvents` seguinte gravaria a lista antiga por cima, apagando tudo
    // que mudou desde a cópia. Falhar aqui custa um erro ao dono; a
    // alternativa custa os projetos.
    if (fresh) throw e;

    // Caminho de VISITANTE, onde lista velha ainda entrega a foto certa.
    // Do mais novo ao mais velho:
    if (_cache) {
      // Cache do isolate, mesmo vencido — velho por 30s continua certo.
      noteEventsFallback('cache do isolate');
      console.error('KV read failed; serving events from the isolate cache', e);
      return comLancamentos(_cache, now);
    }
    // Cópia na Cache API: salva um isolate FRIO, o caso comum numa queda.
    const mirrored = await readMirroredEvents();
    if (mirrored !== null) {
      noteEventsFallback('cópia na Cache API');
      console.error('KV read failed; serving events from the cache mirror', e);
      _cache = parseEvents(mirrored);
      _cacheAt = now;
      lembraFilhos(_cache);
      return comLancamentos(_cache, now);
    }
    // Sem cópia, propaga: devolver [] viraria "site sem projeto nenhum" — 404
    // em tudo, `ok:true` no healthz. Mentir sobre não ter dado é pior.
    throw e;
  }

  // Single choke point for shape validation: every caller reads through here,
  // so a corrupted `events` value (bad restore, truncated write) can't throw
  // on `e.visible`/`e.slug` and 500 the whole public site.
  _cache = parseEvents(data, fresh);
  _cacheAt = now;
  lembraFilhos(_cache);
  // Espelha o texto cru, não o objeto filtrado: a validação de forma precisa
  // acontecer de novo na leitura da cópia também.
  if (typeof data === 'string') await mirrorEvents(data);
  // Lançamento marcado que já venceu: ver comLancamentos.
  if (!fresh) return comLancamentos(_cache, now);
  // Quem pede `fresh` mexe na lista antes de gravar. Ela é dele, não a do cache:
  // com a mesma, uma gravação recusada deixava os visitantes deste isolate vendo
  // por até 30 s uma mudança que nunca foi salva.
  const sua = comLancamentos(parseEvents(data, true), now);
  if (versao) _versaoDaLista.set(sua, versao);
  return sua;
}

/**
 * Grava a lista inteira. Lança MudouNoMeio, sem gravar nada, se outra mudança
 * foi gravada depois que `events` foi lida (ver src/gravacao.js): o roteador
 * refaz o pedido.
 * @param {Env} env
 * @param {Evento[]} events a lista que getEvents(env, true) devolveu, mudada
 * @param {object} [o]
 * @param {Evento[]} [o.base] de que lista `events` partiu, quando é outra (o restore monta uma nova)
 * @param {() => Promise<Response | null>} [o.antes] o que precisa ir para o banco antes da lista, com a vez de gravar já garantida. Devolvendo uma resposta, a lista não é gravada
 * @returns {Promise<Response | null>} a resposta de `antes`, ou null com a lista gravada
 */
export async function saveEvents(env, events, { base = events, antes } = {}) {
  let raw = '';
  /** @type {Response | null} */
  let parou = null;
  const { gravou, versao } = await gravaVersionado(env, 'events', _versaoDaLista.get(base), async () => {
    parou = antes ? await antes() : null;
    if (parou) return null;
    raw = JSON.stringify(events);
    return raw;
  }, noteDegraded);
  if (!gravou) return parou;
  _versaoDaLista.set(events, versao);
  // Cache do isolate e cópia só DEPOIS do KV aceitar, e pelo mesmo motivo: um
  // valor que não chegou a ser gravado não pode ser servido como se fosse a
  // lista. O cache era atualizado antes do `put` — com a escrita recusada (cota
  // estourada), o painel mostrava o erro e os visitantes deste isolate viam por
  // até 30 s um projeto que nunca existiu no KV. A regra já estava escrita aqui
  // para a cópia; faltava valer para o cache.
  _cache = events;
  _cacheAt = Date.now();
  lembraFilhos(events);
  await mirrorEvents(raw);
  return null;
}

// Categories are user-managed (created/deleted from the dashboard) and stored
// as a flat list of display names under the KV key `categories`. Until the
// owner changes anything, these defaults apply.
export const DEFAULT_CATEGORIES = ['Formatura', 'Casamento', 'Ensaio', 'Evento', 'Outro'];
export const MAX_CATEGORIES = 30;
export const MAX_CATEGORY_LEN = 40;

// Falha de LEITURA propaga, de propósito: todo chamador é rota de admin que
// pode GRAVAR a lista de volta (criar categoria, restore) — cair para os
// defaults apagaria para sempre as categorias do dono. Valor corrompido, sim,
// cai para os defaults: nada ali para preservar, e a próxima gravação conserta.
/**
 * @param {Env} env
 */
export async function getCategories(env) {
  const data = await env.FOTOS.get('categories');
  if (!data) return [...DEFAULT_CATEGORIES];
  try {
    const arr = JSON.parse(data);
    if (!Array.isArray(arr)) return [...DEFAULT_CATEGORIES];
    // Os MESMOS tetos da escrita, aplicados de novo na leitura. Não é
    // redundância: `handleCreateCategory` valida o que ele grava, mas o valor
    // pode ter vindo de um restore de backup ou de uma edição manual no painel
    // da Cloudflare — os dois caminhos que não passam por handler nenhum. Sem
    // isto, uma lista de dez mil nomes de dez mil caracteres é renderizada
    // inteira em cada `<option>` do painel, três vezes por página.
    //
    // Recorta em vez de recusar: categoria demais ainda é dado do dono, e
    // devolver os defaults apagaria as boas junto com as ruins.
    return arr
      .filter(c => typeof c === 'string' && c.trim())
      .map(c => c.slice(0, MAX_CATEGORY_LEN))
      .slice(0, MAX_CATEGORIES);
  } catch {
    return [...DEFAULT_CATEGORIES];
  }
}

/**
 * @param {Env} env
 * @param {string[]} cats
 */
export async function saveCategories(env, cats) {
  await env.FOTOS.put('categories', JSON.stringify(cats));
}

// Selo de agenda (#211): uma frase curta ("Agendando para janeiro/2027") que
// o dono edita no painel e aparece no topo da galeria e da /sobre. Custo de
// cota: uma escrita quando o dono salva, nenhuma por visitante; a leitura tem
// o mesmo cache de 30 s por isolate da lista de eventos.
//
// Nunca lança. O selo é enfeite, e a galeria é o site: uma falha de leitura
// aqui não pode virar 500 na home. Sem valor lido, o selo some (ou fica o
// último que este isolate viu), e o resto da página sai igual.
export const AGENDA_MAX_LEN = 80;
/** @type {string|null} */
let _agenda = null;
let _agendaAt = 0;

/**
 * Uma linha, sem espaço sobrando, no teto. Vale para o que entra pelo painel
 * e para o que sai do KV (que pode ter sido editado à mão no painel da
 * Cloudflare).
 * @param {unknown} v
 */
export function limpaAgenda(v) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, AGENDA_MAX_LEN) : '';
}

/**
 * @param {Env} env
 * @param {boolean} [fresh] ignora o cache do isolate (o painel)
 * @returns {Promise<string>}
 */
export async function getAgenda(env, fresh = false) {
  const now = Date.now();
  if (!fresh && _agenda !== null && now - _agendaAt < CACHE_TTL) return _agenda;
  try {
    _agenda = limpaAgenda(await env.FOTOS.get('agenda', { cacheTtl: KV_CACHE_TTL_S }));
    _agendaAt = now;
    return _agenda;
  } catch (e) {
    console.error('agenda: leitura do KV falhou; selo omitido', e);
    return _agenda ?? '';
  }
}

/**
 * Texto vazio apaga a chave: "sem selo" não ocupa espaço nem precisa de
 * leitura especial.
 * @param {Env} env
 * @param {string} texto já passado por limpaAgenda()
 */
export async function saveAgenda(env, texto) {
  if (texto) await env.FOTOS.put('agenda', texto);
  else await env.FOTOS.delete('agenda');
  _agenda = texto;
  _agendaAt = Date.now();
}

// Lembrete de backup (Ajustes → Dados): a hora em que o painel entregou o
// último arquivo, em ISO. Não há backup automático, e o que o dono vê é "há N
// dias" — a conta é do navegador, por dia de São Paulo. O instante é o da
// ENTREGA: o servidor não sabe se o arquivo foi salvo, só que saiu.
export const BACKUP_ULTIMO_KEY = 'backup:ultimo';

// O valor vai para dentro de uma página, então só passa a forma que NÓS
// gravamos (toISOString); qualquer outra coisa conta como "nunca". O instante
// de volta tem de dar o mesmo texto: 31/02 o Date "corrige" para março em
// silêncio, e o lembrete mostraria uma data que ninguém gravou.
/**
 * @param {unknown} v
 * @returns {string|null}
 */
export function limpaBackupUltimo(v) {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?Z$/.exec(v);
  const t = m ? Date.parse(v) : NaN;
  return m && Number.isFinite(t) && new Date(t).toISOString().startsWith(m[1]) ? v : null;
}

// Nunca lança: o lembrete é enfeite, e uma leitura que falha não pode virar
// "painel indisponível" — sai como se nunca tivesse havido backup, e a falha
// vai para o healthz.
/**
 * @param {Env} env
 * @returns {Promise<string|null>}
 */
export async function getUltimoBackup(env) {
  try {
    return limpaBackupUltimo(await env.FOTOS.get(BACKUP_ULTIMO_KEY, { cacheTtl: KV_CACHE_TTL_S }));
  } catch (e) {
    noteKvFailure('leitura', e, 'último backup');
    return null;
  }
}

// Uma escrita por download. Nunca rejeita: quem chama a entrega a `waitUntil`
// (ou a aguarda), e a recusa do KV — a cota de 1000/dia — vira aviso no healthz
// em vez de derrubar um download que já está pronto.
/**
 * @param {Env} env
 * @returns {Promise<void>}
 */
export async function registraUltimoBackup(env) {
  try {
    await env.FOTOS.put(BACKUP_ULTIMO_KEY, new Date().toISOString());
  } catch (e) {
    noteKvFailure('escrita', e, 'registro do último backup');
  }
}
