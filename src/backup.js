// Backup do estado inteiro do site (v3) e a restauração, que aceita v1 e v2.

import { CONSENT_COLS, CONSENT_RETENTION_DAYS } from './consentimento.js';
import { planoPago, normalizaOcultas, normalizaFaixa, normalizaPendentes, normalizaCreditos, periodoValido, normalizaProporcoes, idDriveValido } from './drive.js';
import { noteDegraded, errMessage } from './degradacao.js';
import { ACCESS_TYPES, isRestrictedAccess, exigeAprovacao } from './termos.js';
import { MAX_CATEGORY_LEN, getEvents, getCategories, registraUltimoBackup, saveEvents, saveCategories, MAX_CATEGORIES } from './projetos.js';
import { validateSlug } from './slug.js';
import { toHttps, youtubeIdFrom, youtubeMaisFrom } from './urls.js';
import { ehPrevia } from './previa.js';
import {
  GALERIA_ABERTURA_MAX, GALERIA_RECADO_MAX, DEFAULT_EVENT, LANCAMENTO_MAX_DIAS, GALERIA_ESTILOS, CONTROLE_DIAS_MAX, GALERIA_REMOCAO_MOTIVOS,
  CORPO_BACKUP_MAX, DOMINIOS_DE_ALBUM, ACESSO_APARELHOS_MAX,
} from './config.js';
import { chavePixValida } from './pix.js';
import { normalizaContas, registraMudanca, MAX_LANCAMENTOS } from './contas.js';
import { getContas, gravaContas } from './rota-contas.js';
import { marcasParaBackup, restauraMarcas } from './saidas.js';
import { normalizaBuscaLeituras } from './busca.js';
import { normalizaDisponivelAte } from './controle.js';
import { MAX_URL_LENGTH, EVENT_STATUSES, normalizePhotosAlert } from './projeto-regras.js';
import { senhaPreviaValida } from './senha-previa.js';
import { DESFECHOS_DA_FOTO, listaPedidos, gravaPedido, soAFoto, trimRequests } from './pedidos.js';
import { medidasDaFoto } from './mesma-foto.js';
import { reaplicaRemocoes } from './rota-pedidos.js';
import { dataSecurityHeaders } from './security.js';
import { checkAuth, readJsonBody, jsonOk, jsonErr } from './respostas.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

// ---------------------------------------------------------------------------
// Backup — full site state (v3), with v1/v2-compatible restore
// ---------------------------------------------------------------------------
// v3 acrescenta `consent`: o registro de consentimento do D1, numa forma
// compacta (os nomes das colunas uma vez, cada aceite uma lista de valores) —
// em objetos, os 24 nomes repetidos a cada linha quase dobravam o arquivo.
// `contas` (v6.11.0) é a prestação de contas inteira; sem ela, a seção não sai.
/**
 * @param {{ events: Evento[], categories: string[], removalRequests: Record<string, any>[], consent?: Record<string, any>, contas?: import('./contas.js').Contas | null, saidas?: Record<string, any>[] }} data
 */
export function buildBackup({ events, categories, removalRequests, consent, contas, saidas }) {
  return JSON.stringify({
    version: 3,
    backupAt: new Date().toISOString(),
    eventCount: events.length,
    events,
    categories,
    removalRequests,
    consent: consent || consentAusente('seção não gerada'),
    ...(contas ? { contas } : {}),
    ...(saidas?.length ? { saidas } : {}),
  });
}

// O registro de consentimento no backup (v3). `id` vem primeiro: é por ele que
// o restore deduplica (INSERT OR IGNORE).
const CONSENT_BACKUP_COLS = ['id', ...CONSENT_COLS];

// Teto de linhas do backup pelo painel. O plano gratuito dá 10 ms de CPU por
// requisição, e o custo aqui é JSON: o runtime lê o resultado do D1 e o
// arquivo inteiro é serializado de novo. Medido em node (out/2026), com linhas
// do tamanho das de produção (~740 bytes): 1000 linhas ≈ 5 ms, 2000 ≈ 8,5 ms,
// 5000 ≈ 22 ms — só o JSON, sem os eventos. Estourar o orçamento não "corta" o
// arquivo, derruba o download inteiro; por isso o teto, com folga. Acima
// dele o backup leva as linhas MAIS RECENTES e diz, na seção, que está
// incompleto: o caminho completo é `wrangler d1 export` (docs/RELEASE.md).
// O restore usa o mesmo teto, pelo mesmo orçamento.
//
// No Workers Paid (`WORKERS_PLANO = "pago"`, desde nov/2026) o orçamento padrão
// é de 30 s de CPU, e o teto sobe para CONSENT_BACKUP_MAX_LINHAS_PAGO: pela
// mesma medida, 30 000 linhas ≈ 130 ms de JSON e ~22 MB, abaixo do teto de 32 MB
// do corpo do restore (CORPO_BACKUP_MAX). O registro é a prova LGPD de cada
// aceite; cortar os mais antigos tirava justamente os que uma disputa pede.
const CONSENT_BACKUP_MAX_LINHAS = 1500;
const CONSENT_BACKUP_MAX_LINHAS_PAGO = 30_000;
/** @param {Env} env */
const tetoDoConsentimento = env => (planoPago(env) ? CONSENT_BACKUP_MAX_LINHAS_PAGO : CONSENT_BACKUP_MAX_LINHAS);
// Linhas por chamada de `batch()` no restore. Um batch conta como UMA consulta
// no limite por invocação (50 no gratuito) e roda numa transação: se falhar,
// perde-se só o lote, e restaurar o mesmo arquivo de novo continua dali
// (INSERT OR IGNORE). 1500 linhas = 15 lotes.
const CONSENT_RESTORE_LOTE = 100;

/**
 * @param {string} motivo
 */
function consentAusente(motivo) {
  return { tabela: 'image_use_consent', ausente: true, motivo };
}

// A seção `consent` do backup. Nunca lança: sem D1, ou com ele fora, o backup
// sai mesmo assim (eventos, categorias, pedidos) e a seção DIZ que faltou —
// e o healthz também. Sumir calada faria o dono guardar um arquivo achando
// que tem a prova de aceite dentro.
/**
 * @param {Env} env
 * @returns {Promise<Record<string, any>>}
 */
export async function consentParaBackup(env) {
  if (!env.CONSENT_DB) return consentAusente('Banco do registro de consentimento (D1) não configurado neste ambiente.');
  try {
    const db = env.CONSENT_DB;
    const teto = tetoDoConsentimento(env);
    const [contagem, linhas] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS n FROM image_use_consent').first(),
      db.prepare(`SELECT ${CONSENT_BACKUP_COLS.join(', ')} FROM image_use_consent ORDER BY created_at DESC LIMIT ?`)
        .bind(teto).raw(),
    ]);
    // Um aceite gravado entre as duas consultas não pode fazer o total ficar
    // menor que o que veio.
    const total = Math.max(Number(contagem && contagem.n) || 0, linhas.length);
    const completo = linhas.length >= total;
    return {
      tabela: 'image_use_consent',
      colunas: CONSENT_BACKUP_COLS,
      linhas,
      total,
      completo,
      ...(completo ? {} : {
        motivo: `Só os ${linhas.length} aceites mais recentes de ${total}: acima de ${teto} o backup do painel não cabe no limite de CPU. O registro inteiro sai por "wrangler d1 export" (docs/RELEASE.md).`,
      }),
    };
  } catch (e) {
    noteDegraded('backup sem o registro de consentimento', 'D1 não respondeu à leitura do backup; o arquivo saiu sem a seção consent', e);
    return consentAusente(`O banco do registro de consentimento (D1) não respondeu: ${errMessage(e).slice(0, 200)}`);
  }
}

// Como cada coluna do registro volta de um backup. O restore grava direto no
// D1, sem passar por handleDriveLink, então tudo o que lá é garantido pelo
// servidor (tamanhos, tipos, enum) é conferido aqui. Uma linha fora disto é
// RECUSADA, não aparada: num registro de prova, um valor alterado é pior que
// um valor ausente. Os tetos são os do INSERT (os `.slice()` dele).
// `obrigatoria` = NOT NULL na tabela, ou o que o restore precisa (id).
/** @typedef {{ tipo: 'texto', max: number, re?: RegExp, obrigatoria?: boolean } | { tipo: 'inteiro', min: number, max: number, obrigatoria?: boolean } | { tipo: 'data', obrigatoria: true } | { tipo: 'enum', valores: string[] }} ColunaConsent */
/** @type {Record<string, ColunaConsent>} */
const CONSENT_RESTORE_COLS = {
  id: { tipo: 'texto', max: 64, re: /^[a-f0-9]{1,64}$/, obrigatoria: true },
  created_at: { tipo: 'data', obrigatoria: true },
  event_slug: { tipo: 'texto', max: 60, re: /^[a-z0-9-]{1,60}$/, obrigatoria: true },
  event_title: { tipo: 'texto', max: 200 },
  drive_target: { tipo: 'texto', max: 32, re: /^[a-z+]*$/ },
  access_type: { tipo: 'enum', valores: ACCESS_TYPES },
  terms_version: { tipo: 'texto', max: 40, obrigatoria: true },
  terms_hash: { tipo: 'texto', max: 64, re: /^(?:[a-f0-9]{64})?$/ },
  consent_text: { tipo: 'texto', max: 2000 },
  declaration_text: { tipo: 'texto', max: 2000 },
  consenter_name: { tipo: 'texto', max: 120 },
  turnstile_ok: { tipo: 'inteiro', min: 0, max: 2, obrigatoria: true },
  ip: { tipo: 'texto', max: 64 },
  country: { tipo: 'texto', max: 8 },
  region: { tipo: 'texto', max: 80 },
  city: { tipo: 'texto', max: 120 },
  timezone: { tipo: 'texto', max: 64 },
  asn: { tipo: 'inteiro', min: 0, max: 4294967295 },
  as_org: { tipo: 'texto', max: 160 },
  colo: { tipo: 'texto', max: 16 },
  user_agent: { tipo: 'texto', max: 400 },
  accept_language: { tipo: 'texto', max: 120 },
  referrer: { tipo: 'texto', max: 400 },
  page_url: { tipo: 'texto', max: 400 },
};
const DATA_ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/**
 * Um valor de uma coluna do registro, conferido. `undefined` = recusado.
 * @param {ColunaConsent} spec
 * @param {unknown} v
 * @returns {string|number|null|undefined}
 */
function valorDeConsentimento(spec, v) {
  if (v === null) return spec.tipo !== 'data' && !('obrigatoria' in spec && spec.obrigatoria) ? null : undefined;
  if (spec.tipo === 'inteiro') {
    return typeof v === 'number' && Number.isInteger(v) && v >= spec.min && v <= spec.max ? v : undefined;
  }
  if (typeof v !== 'string') return undefined;
  if (spec.tipo === 'enum') return spec.valores.includes(v) ? v : undefined;
  if (spec.tipo === 'data') return DATA_ISO_UTC.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined;
  if (v.length > spec.max) return undefined;
  if (spec.re && !spec.re.test(v)) return undefined;
  return v;
}

/**
 * Uma linha do backup → os valores na ordem de CONSENT_BACKUP_COLS, ou o
 * motivo de não entrar.
 * @param {string[]} colunas os nomes da seção, já conferidos
 * @param {unknown} linha
 * @param {{ corteMs: number, agoraMs: number }} prazo
 * @returns {{ valores: (string|number|null)[] } | { recusa: 'invalida'|'vencida' }}
 */
export function linhaDeConsentimentoRestaurada(colunas, linha, { corteMs, agoraMs }) {
  if (!Array.isArray(linha) || linha.length !== colunas.length) return { recusa: 'invalida' };
  /** @type {Record<string, unknown>} */
  const porNome = {};
  colunas.forEach((c, i) => { porNome[c] = linha[i]; });
  /** @type {(string|number|null)[]} */
  const valores = [];
  for (const nome of CONSENT_BACKUP_COLS) {
    const v = valorDeConsentimento(CONSENT_RESTORE_COLS[nome], nome in porNome ? porNome[nome] : null);
    if (v === undefined) return { recusa: 'invalida' };
    valores.push(v);
  }
  const quando = Date.parse(String(valores[1]));
  // Um aceite "do futuro" escaparia da poda por anos; um mais velho que a
  // retenção já devia ter sido apagado — restaurá-lo desfaria a poda
  // (docs/legal/politica-de-retencao.md).
  if (quando > agoraMs + 3600_000) return { recusa: 'invalida' };
  if (quando < corteMs) return { recusa: 'vencida' };
  return { valores };
}

// Restore da seção `consent` (v3). Decisão: SIM, reinsere — o registro é a
// prova de aceite (LGPD), e um backup que não o devolve não salva nada no dia
// em que o D1 se perder. Mas só ACRESCENTA: INSERT OR IGNORE por `id`, então
// uma linha que já existe nunca é alterada (o registro é só de inclusão), e
// restaurar o mesmo arquivo duas vezes não duplica nada. Na prévia de PR não
// entra (IP, aparelho e nome de terceiros — como os pedidos de remoção).
/**
 * @param {Env} env
 * @param {unknown} consent
 * @returns {Promise<Record<string, any>>}
 */
async function restauraConsentimento(env, consent) {
  if (!consent || typeof consent !== 'object' || Array.isArray(consent)) return { consentError: 'Seção "consent" inválida.' };
  const c = /** @type {Record<string, any>} */ (consent);
  if (c.ausente === true) return { consentMissingInBackup: true };
  if (!Array.isArray(c.colunas) || !Array.isArray(c.linhas)) return { consentError: 'Seção "consent" sem colunas ou linhas.' };
  if (ehPrevia(env)) return { consentSkipped: c.linhas.length };
  if (!env.CONSENT_DB) return { consentError: 'Registro de consentimentos não configurado.', consentAdded: 0 };

  // Colunas: só nomes conhecidos, sem repetição, e as obrigatórias presentes.
  // Uma lista que não se lê torna TODAS as linhas ilegíveis — aí sim a seção
  // inteira fica de fora, dizendo por quê.
  const colunas = c.colunas;
  const conhecidas = colunas.every(/** @param {unknown} n */ n => typeof n === 'string' && Object.hasOwn(CONSENT_RESTORE_COLS, n));
  const obrigatorias = Object.entries(CONSENT_RESTORE_COLS).filter(([, s]) => 'obrigatoria' in s && s.obrigatoria).map(([n]) => n);
  if (!conhecidas || new Set(colunas).size !== colunas.length || !obrigatorias.every(n => colunas.includes(n))) {
    return { consentError: 'Colunas do registro de consentimento desconhecidas, repetidas ou faltando.', consentAdded: 0 };
  }

  const agoraMs = Date.now();
  const prazo = { corteMs: agoraMs - CONSENT_RETENTION_DAYS * 86400_000, agoraMs };
  let rejeitadas = 0, vencidas = 0;
  /** @type {(string|number|null)[][]} */
  const validas = [];
  const linhas = c.linhas.slice(0, tetoDoConsentimento(env));
  for (const linha of linhas) {
    const r = linhaDeConsentimentoRestaurada(colunas, linha, prazo);
    if ('recusa' in r) { if (r.recusa === 'vencida') vencidas++; else rejeitadas++; continue; }
    validas.push(r.valores);
  }

  const db = env.CONSENT_DB;
  const sql = `INSERT OR IGNORE INTO image_use_consent (${CONSENT_BACKUP_COLS.join(', ')}) VALUES (${CONSENT_BACKUP_COLS.map(() => '?').join(',')})`;
  let gravadas = 0, processadas = 0;
  /** @type {Record<string, any>} */
  const out = {};
  try {
    for (let i = 0; i < validas.length; i += CONSENT_RESTORE_LOTE) {
      const lote = validas.slice(i, i + CONSENT_RESTORE_LOTE);
      const res = await db.batch(lote.map(v => db.prepare(sql).bind(...v)));
      for (const r of res) gravadas += Number(r && r.meta && r.meta.changes) || 0;
      processadas += lote.length;
    }
  } catch (e) {
    noteDegraded('restore do registro de consentimento parou', 'D1 recusou um lote do restore; restaurar o mesmo arquivo de novo continua de onde parou', e);
    out.consentError = `O banco do registro de consentimento recusou a gravação: ${errMessage(e).slice(0, 200)}`;
    out.consentNotWritten = validas.length - processadas;
  }
  out.consentAdded = gravadas;
  // Já existiam no D1 (ou vieram repetidas no próprio arquivo — a segunda
  // cópia esbarra na primeira): o OR IGNORE as deixou como estavam.
  out.consentDuplicates = processadas - gravadas;
  if (rejeitadas) out.consentRejected = rejeitadas;
  if (vencidas) out.consentExpired = vencidas;
  if (c.linhas.length > linhas.length) out.consentOverLimit = c.linhas.length - linhas.length;
  if (c.completo === false) out.consentIncompleteBackup = true;
  return out;
}

// Restore is the one path that writes events without going through
// normalizeEventFields(), so a hand-edited backup could inject `javascript:`
// into a public href or a non-object entry could 500 the gallery. Sanitize
// shape, identity and the fields the pages use as sinks; pass everything else
// (unknown fields included) through untouched, and never invent a field the
// backup did not bring.
const RESTORE_URL_FIELDS = ['driveUrl', 'driveUrlInstagram', 'driveUrlVideos', 'projectUrl', 'thumbnailUrl'];

// Campos de TEXTO, com os mesmos tetos de normalizeEventFields(). As páginas
// públicas os tratam como string (`.toLowerCase()` na galeria, `.slice()` e
// `.split()` na data) — um `"title": 2026` num backup editado à mão LANÇAVA
// TypeError dentro de galleryHTML e derrubava a home inteira com 500.
const RESTORE_TEXT_FIELDS = {
  title: 200, longDescription: 5000, eventCredits: 200, internalNotes: 5000, category: MAX_CATEGORY_LEN,
  galeriaAbertura: GALERIA_ABERTURA_MAX, galeriaOrdem: 7200, galeriaAjusteHorario: 2400, tagsTopo: 400, galeriaRecado: GALERIA_RECADO_MAX, pixNome: 40, pixCidade: 30,
};
const RESTORE_DATE_FIELDS = ['date', 'promisedDate'];

/**
 * @param {unknown} v
 */
function textoRestaurado(v) {
  if (typeof v === 'string') return v;
  // Número vira o texto dele ("title": 2026 → "2026"); objeto, lista e
  // booleano não têm leitura honesta como texto e viram vazio.
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}

// Link de Drive falso que a PRÉVIA grava no lugar do real nos álbuns restritos.
// Só precisa ser https e não vazio: a página e `driveTarget` olham se o campo
// existe, e nenhum dos dois abre o álbum.
const DRIVE_FALSO_DA_PREVIA = 'https://drive.google.com/drive/folders/previa-sem-album-real';
const CAMPOS_DRIVE = ['driveUrl', 'driveUrlInstagram', 'driveUrlVideos'];

// O Turnstile da prévia passa para qualquer visitante, então
// `POST /api/drive-link` devolve o `driveUrl` de quem pedir. Restaurar o backup
// de produção ali com os links reais dos álbuns private/family os entregaria a
// qualquer pessoa: nas prévias eles entram trocados por um falso.
/**
 * @param {unknown[]} eventos
 * @returns {unknown[]}
 */
export function neutralizaLinksRestritosNaPrevia(eventos) {
  return eventos.map(ev => {
    if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return ev;
    const e = /** @type {Record<string, any>} */ (ev);
    if (!isRestrictedAccess(e) && !exigeAprovacao(e)) return ev;
    const out = { ...e };
    for (const f of CAMPOS_DRIVE) {
      if (typeof out[f] === 'string' && out[f].trim()) out[f] = DRIVE_FALSO_DA_PREVIA;
    }
    return out;
  });
}

// Um evento do backup só entra com IDENTIDADE utilizável — sem ela ele não é
// dado a preservar, é armadilha:
//   • `id`: é por ele que o painel edita e apaga (`/api/events/<id>`). Sem id,
//     ou com um que não sobrevive a ser um trecho de URL, o evento ficava
//     visível e impossível de editar ou apagar — e o restore nunca apaga.
//   • `slug`: vai cru para o `href` do card (`/<slug>`). Um `/evil.example`
//     virava `href="//evil.example"`, link de protocolo relativo para FORA do
//     site; e um slug reservado (`sobre`) simplesmente nunca abre.
/**
 * @param {any} ev
 */
function identidadeRestauravel(ev) {
  return typeof ev.id === 'string' && /^[\w-]{1,64}$/.test(ev.id) && validateSlug(ev.slug);
}

/**
 * @param {any} ev
 */
export function sanitizeRestoredEvent(ev) {
  const out = { ...ev };
  for (const f of RESTORE_URL_FIELDS) {
    if (out[f] !== undefined) out[f] = toHttps(String(out[f] ?? '').slice(0, MAX_URL_LENGTH));
  }
  if (Array.isArray(out.photos)) {
    out.photos = out.photos.map(/** @param {unknown} u */ u => toHttps(String(u ?? '').slice(0, MAX_URL_LENGTH))).filter(Boolean);
  }
  for (const [f, max] of Object.entries(RESTORE_TEXT_FIELDS)) {
    if (out[f] !== undefined && out[f] !== null) out[f] = textoRestaurado(out[f]).slice(0, max);
  }
  for (const f of RESTORE_DATE_FIELDS) {
    if (out[f] !== undefined && !(typeof out[f] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(out[f]))) out[f] = '';
  }
  // Os dois campos de enum: normalizeEventFields() os valida no caminho
  // normal, mas restore não passa por lá. Desembocam em atributo de HTML no
  // painel (escapado no sink); isto impede o valor absurdo de ser GRAVADO.
  if (out.status !== undefined && !EVENT_STATUSES.includes(out.status)) out.status = DEFAULT_EVENT.status;
  if (out.accessType !== undefined && !ACCESS_TYPES.includes(out.accessType)) out.accessType = DEFAULT_EVENT.accessType;
  // O aviso de novas fotos soma horas a uma data para decidir se aparece — um
  // número absurdo aqui virava RangeError na página do projeto.
  if (out.photosAlert !== undefined) out.photosAlert = normalizePhotosAlert(out.photosAlert, { ...DEFAULT_EVENT.photosAlert });
  // Vira pedaço de URL (src do iframe e da miniatura): só um ID válido passa.
  if (out.youtubeId !== undefined) out.youtubeId = youtubeIdFrom(out.youtubeId);
  if (out.youtubeMais !== undefined) out.youtubeMais = youtubeMaisFrom(out.youtubeMais);
  // Decide o que o público vê na galeria: só IDs do Drive válidos.
  if (out.fotosOcultas !== undefined) out.fotosOcultas = normalizaOcultas(out.fotosOcultas);
  if (out.faixaFotos !== undefined) out.faixaFotos = normalizaFaixa(out.faixaFotos);
  // A pendência só vale sobre uma foto que continua oculta: restaurada junto
  // da lista (ou, sem ela, descartada — nada de ID solto virar "oculta a pedido").
  if (out.ocultasPendentes !== undefined) out.ocultasPendentes = normalizaPendentes(out.ocultasPendentes, out.fotosOcultas ?? []);
  // Créditos viram nome na página, no JSON-LD e no arquivo baixado; as duas
  // opções da galeria são booleanas. Nada de tipo inesperado gravado.
  if (out.galeriaCreditos !== undefined) out.galeriaCreditos = normalizaCreditos(out.galeriaCreditos);
  if (out.galeriaCapitulos !== undefined) out.galeriaCapitulos = out.galeriaCapitulos === true;
  if (out.buscaRosto !== undefined) out.buscaRosto = out.buscaRosto === true;
  if (out.buscaTexto !== undefined) out.buscaTexto = out.buscaTexto === true;
  if (out.buscaLeituras !== undefined) out.buscaLeituras = normalizaBuscaLeituras(out.buscaLeituras);
  if (out.destaqueMaximo !== undefined) out.destaqueMaximo = out.destaqueMaximo === true;
  // Lançamento marcado (v3.5): restaurar um backup NUNCA lança nada. Data que
  // já passou (ou inválida, ou longe demais) vira "sem lançamento marcado".
  if (out.lancarEm !== undefined) {
    const t = typeof out.lancarEm === 'string' ? Date.parse(out.lancarEm) : NaN;
    const agora = Date.now();
    out.lancarEm = Number.isFinite(t) && t > agora && t <= agora + LANCAMENTO_MAX_DIAS * 864e5 ? new Date(t).toISOString() : '';
  }
  if (out.lancarContagem !== undefined) out.lancarContagem = out.lancarContagem === true;
  if (out.previaSenha !== undefined && !senhaPreviaValida(out.previaSenha)) out.previaSenha = '';
  if (out.editoraSenha !== undefined && !senhaPreviaValida(out.editoraSenha)) out.editoraSenha = '';
  if (out.controleSenha !== undefined && !senhaPreviaValida(out.controleSenha)) out.controleSenha = '';
  if (out.controleEmail !== undefined) out.controleEmail = out.controleEmail === true;
  if (out.controleAprovacao !== undefined) out.controleAprovacao = out.controleAprovacao === true;
  if (out.controleDias !== undefined) { const n = Math.floor(Number(out.controleDias)); out.controleDias = Number.isFinite(n) && n >= 1 ? Math.min(CONTROLE_DIAS_MAX, n) : 0; }
  for (const g of ['controleGeracao', 'controleGeracaoEmail', 'acessoGeracao']) {
    if (out[g] !== undefined) { const n = Math.floor(Number(out[g])); out[g] = Number.isFinite(n) && n >= 0 && n < 1e9 ? n : 0; }
  }
  // Os mesmos limites do painel (normalizeEventFields).
  if (Array.isArray(out.photos)) out.photos = out.photos.slice(0, 6);
  if (out.photoAlts !== undefined) out.photoAlts = Array.isArray(out.photoAlts) ? out.photoAlts.slice(0, 6).map(/** @param {unknown} t */ t => String(t ?? '').trim().slice(0, 140)) : [];
  if (out.albumPai !== undefined && !Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === out.albumPai)) out.albumPai = '';
  for (const b of ['visible', 'cartaoNoAlbum']) if (out[b] !== undefined) out[b] = out[b] !== false;
  for (const b of ['comingSoon', 'pinned']) if (out[b] !== undefined) out[b] = out[b] === true;
  if (out.aparelhosPorPessoa !== undefined) { const n = Math.floor(Number(out.aparelhosPorPessoa)); out.aparelhosPorPessoa = Number.isFinite(n) ? Math.min(ACESSO_APARELHOS_MAX, Math.max(1, n)) : 2; }
  if (out.disponivelAte !== undefined) out.disponivelAte = normalizaDisponivelAte(out.disponivelAte);
  if (out.pixChave !== undefined) out.pixChave = chavePixValida(out.pixChave);
  if (out.galeriaEstilo !== undefined && !GALERIA_ESTILOS.includes(out.galeriaEstilo)) out.galeriaEstilo = GALERIA_ESTILOS[0];
  if (out.nomesAmigaveis !== undefined) out.nomesAmigaveis = out.nomesAmigaveis === true;
  if (out.galeriaAtualizacaoAuto !== undefined) out.galeriaAtualizacaoAuto = out.galeriaAtualizacaoAuto !== false;
  if (out.galeriaPeriodo !== undefined) out.galeriaPeriodo = periodoValido(out.galeriaPeriodo);
  // Vira CSS (aspect-ratio) na página do projeto: só ID válido e número na faixa.
  if (out.capasProporcao !== undefined) out.capasProporcao = normalizaProporcoes(out.capasProporcao);
  return out;
}

// Pedidos de remoção restaurados são renderizados no painel e exportados em
// CSV, então um backup adulterado podia plantar tipo inesperado ou registro
// sem `id` (colide no Map de dedupe). Só chaves conhecidas sobrevivem.
const RESTORE_REQUEST_STRINGS = {
  id: 64, eventId: 64, eventSlug: 60, eventTitle: 200, method: 20, value: 500,
  email: 200, phone: 50, message: 1000, fileName: 200,
  createdAt: 40, resolvedAt: 40,
  emailStatus: 220, confirmEmailStatus: 220, resolvedEmailStatus: 220,
  // Pedido feito pela galeria (POST /api/galeria/remocao).
  fotoId: 80, fotoNome: 200, motivo: 20, origem: 20, desfecho: 20, capSlug: 60, capitulo: 80,
};

/**
 * @param {any} r
 */
export function sanitizeRestoredRequest(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  // Sem id não há como deduplicar nem resolver depois — o registro é inútil.
  if (typeof r.id !== 'string' || !/^[a-f0-9]{1,64}$/.test(r.id)) return null;

  /** @type {Record<string, any>} */
  const out = { resolved: r.resolved === true };
  for (const [key, max] of Object.entries(RESTORE_REQUEST_STRINGS)) {
    if (typeof r[key] === 'string') out[key] = r[key].slice(0, max);
  }
  // Os dois sinalizadores do pedido da galeria: só booleano de verdade (o
  // painel decide cor e selo por eles). `fotoId` vira parte de uma URL de
  // miniatura, então só um ID do Drive válido sobrevive.
  for (const k of ['prioridade', 'ocultada']) if (r[k] === true) out[k] = true;
  if (out.fotoId !== undefined && !idDriveValido(out.fotoId)) delete out.fotoId;
  // As medidas vão a uma consulta no D1: só três números de verdade.
  const medidas = Array.isArray(r.fotoMedidas) ? medidasDaFoto(r.fotoMedidas[0], r.fotoMedidas[1], r.fotoMedidas[2]) : undefined;
  if (medidas) out.fotoMedidas = medidas;
  if (out.motivo !== undefined && !GALERIA_REMOCAO_MOTIVOS.includes(out.motivo)) delete out.motivo;
  if (out.desfecho !== undefined && !DESFECHOS_DA_FOTO.includes(out.desfecho)) delete out.desfecho;
  // O binário nunca é guardado (só viaja no e-mail); um backup que traga um
  // não vai reintroduzi-lo em KV.
  out.fileBase64 = null;
  // Já tinha passado do prazo: volta como estava, sem nada de quem pediu.
  return r.soFoto === true ? soAFoto(out) : out;
}

/**
 * @param {Evento[]} current
 * @param {any[]} backupEvents
 */
export function mergeRestore(current, backupEvents) {
  const result = [...current];
  let added = 0, updated = 0, skipped = 0;
  /** @type {string[]} */
  const slugsRepetidos = [];
  // Dois projetos no mesmo endereço: um dos dois nunca abre (criar e editar
  // barram com 409).
  const enderecoOcupado = /** @param {Evento} bEv */ bEv => {
    if (!result.some(e => e.id !== bEv.id && e.slug === bEv.slug)) return false;
    skipped++;
    slugsRepetidos.push(bEv.slug);
    return true;
  };
  for (const raw of backupEvents) {
    // Skip junk entries instead of letting them reach KV (null/string/array).
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { skipped++; continue; }
    // Sem id e slug utilizáveis o evento não entra — nem como novo, nem
    // SUBSTITUINDO um existente de mesmo id (que perderia o slug que tinha).
    if (!identidadeRestauravel(raw)) { skipped++; continue; }
    const bEv = sanitizeRestoredEvent(raw);
    const idx = result.findIndex(e => e.id === bEv.id);
    if (idx === -1) {
      if (enderecoOcupado(bEv)) continue;
      result.push(bEv);
      added++;
    } else {
      const ct = new Date(result[idx].updatedAt || result[idx].createdAt || 0).getTime();
      const bt = new Date(bEv.updatedAt || bEv.createdAt || 0).getTime();
      if (bt > ct && !enderecoOcupado(bEv)) { result[idx] = bEv; updated++; }
    }
  }
  return { events: result, added, updated, skipped, slugsRepetidos };
}

// Marca o instante da entrega em `backup:ultimo` (o lembrete "último backup há N
// dias" do painel). Só depois de o arquivo estar pronto — um backup que falhou
// não conta — e fora do caminho da resposta: o download não espera o KV nem
// falha por ele (a recusa vai para o healthz, ver registraUltimoBackup).
// `headOnly`: HEAD não baixa nada. Uma escrita por download.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 * @param {boolean} [headOnly]
 */
export async function handleGetBackup(request, env, ctx, headOnly = false) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const [events, categories, removalRequests, consent, contas, saidas] = await Promise.all([
    getEvents(env, true), getCategories(env), listaPedidos(env), consentParaBackup(env),
    // Contas fora do ar não derrubam o backup do resto, mas o healthz acusa.
    // `undefined` é "não li"; `null`, "não há contas".
    getContas(env, true).then(c => (c.rev ? c : null), e => { noteDegraded('backup sem a prestação de contas', errMessage(e).slice(0, 120), e); return undefined; }),
    marcasParaBackup(env).catch(e => { noteDegraded('backup sem as saídas da busca pelo rosto', errMessage(e).slice(0, 120), e); return undefined; }),
  ]);
  const date = new Date().toISOString().split('T')[0];
  const arquivo = buildBackup({ events, categories, removalRequests, consent, contas, saidas });
  if (!headOnly) {
    const marcado = registraUltimoBackup(env);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(marcado);
    else await marcado;
  }
  return new Response(arquivo, {
    headers: {
      // no-store importa especialmente aqui: o backup traz TODOS os pedidos de
      // remoção, com e-mail e telefone de cada titular, e o registro de
      // consentimento, com o IP e o aparelho de cada aceite.
      ...dataSecurityHeaders('application/json; charset=utf-8'),
      'Content-Disposition': `attachment; filename="fotos-backup-${date}.json"`,
      // O painel lê isto para avisar, no toast, um backup sem o registro (D1
      // fora) ou só com parte dele (acima do teto) — sem abrir o arquivo.
      'X-Backup-Consentimento': consent.ausente ? 'ausente' : consent.completo ? 'completo' : 'parcial',
      'X-Backup-Contas': contas === undefined ? 'ausente' : 'completo',
      'X-Backup-Saidas': saidas === undefined ? 'ausente' : 'completo',
    },
  });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRestoreBackup(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request, CORPO_BACKUP_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (!Array.isArray(body.events)) return jsonErr('Backup inválido: campo "events" ausente.', 400);

  // `fresh: true` (read-modify-write, como criar/editar/apagar projeto): sem
  // ele, restore podia mesclar sobre cache de até 30s (apagando um projeto
  // criado noutro isolate) ou, pior, sobre a cópia de sobrevivência de até 7
  // dias se o KV estivesse fora — e gravar isso como se fosse o estado atual.
  const current = await getEvents(env, true);
  const doBackup = ehPrevia(env) ? neutralizaLinksRestritosNaPrevia(body.events) : body.events;
  const { events: merged, added, updated, skipped, slugsRepetidos } = mergeRestore(current, doBackup);
  // Uma cópia de antes de uma remoção não traz a foto de volta ao ar (6.26.1, #516).
  const removidas = await reaplicaRemocoes(env, merged);
  await saveEvents(env, merged, { base: current });
  // `categories` e `removalRequestsAdded` entram depois, só quando o backup
  // traz essas seções (v2). A forma inferida do literal não as inclui.
  // `skipped` é dito sempre: um evento do backup que não entrou (sem id ou
  // slug utilizável) precisa aparecer na confirmação, não sumir calado.
  /** @type {Record<string, any>} */
  const result = { ok: true, added, updated, skipped, total: merged.length, ...(slugsRepetidos.length ? { slugsRepetidos } : {}), ...(removidas ? { removidas } : {}) };

  // As seções abaixo são independentes: uma que falha NUNCA impede as outras de
  // rodar nem de aparecer na resposta (`<seção>Error`). E a ordem importa para
  // o plano gratuito (50 subrequisições por invocação): o registro de
  // consentimento é poucas chamadas ao D1 (um lote por 100 aceites) e é a PROVA
  // de aceite — vem ANTES do laço dos pedidos de remoção, que grava uma chave de
  // KV por pedido (até 500) e é quem estoura o teto. Se o teto chegar, são os
  // pedidos que ficam para uma segunda restauração do mesmo arquivo (id que já
  // existe é pulado), não os aceites.

  // v3: o registro de consentimento (D1). Backup v1/v2 não tem a seção.
  if (body.consent !== undefined) {
    try {
      Object.assign(result, await restauraConsentimento(env, body.consent));
    } catch (e) {
      noteDegraded('restore do registro de consentimento falhou', errMessage(e).slice(0, 120), e);
      result.consentError = `Não foi possível restaurar o registro de consentimento: ${errMessage(e).slice(0, 200)}`;
    }
  }

  // v2 sections — optional and backward-compatible (v1 backups simply omit them).
  if (Array.isArray(body.categories)) {
    try {
      const union = [...await getCategories(env)];
      for (const c of body.categories) {
        if (typeof c === 'string' && c && !union.includes(c)) union.push(c);
      }
      // Relatar o que foi GRAVADO, não o que foi juntado: com o backup trazendo
      // mais que MAX_CATEGORIES, o painel confirmava um número que o KV não tinha
      // — e o dono só descobriria a diferença ao procurar uma categoria sumida.
      const saved = union.slice(0, MAX_CATEGORIES);
      await saveCategories(env, saved);
      result.categories = saved.length;
      if (saved.length < union.length) result.categoriesDropped = union.length - saved.length;
    } catch (e) {
      noteDegraded('restore das categorias falhou', errMessage(e).slice(0, 120), e);
      result.categoriesError = `Não foi possível restaurar as categorias: ${errMessage(e).slice(0, 200)}`;
    }
  }

  // A prestação de contas (v6.11.0): só ACRESCENTA lançamentos que não existem
  // (por id) nem foram apagados. Um backup velho não desfaz uma correção nem
  // publica a página.
  if (body.contas !== undefined) {
    try {
      const doArquivo = normalizaContas(body.contas);
      const atuais = await getContas(env, true);
      const ids = new Set(atuais.lancamentos.map(l => l.id));
      const apagados = new Set(atuais.apagados);
      const novos = doArquivo.lancamentos.filter(l => !ids.has(l.id) && !apagados.has(l.id)).slice(0, Math.max(0, MAX_LANCAMENTOS - ids.size));
      if (novos.length) {
        atuais.lancamentos.push(...novos);
        // Livro vazio: os textos, o registro de mudanças e os apagados vêm do arquivo.
        if (!atuais.rev) { atuais.nota = doArquivo.nota; atuais.onde = doArquivo.onde; atuais.historico = doArquivo.historico; atuais.apagados = doArquivo.apagados; }
        registraMudanca(atuais, `Restaurou de um backup: ${novos.length} lançamentos`, new Date().toISOString());
        await gravaContas(env, atuais);
      }
      result.contasAdded = novos.length;
    } catch (e) {
      noteDegraded('restore da prestação de contas falhou', errMessage(e).slice(0, 120), e);
      result.contasError = `Não foi possível restaurar a prestação de contas: ${errMessage(e).slice(0, 200)}`;
    }
  }

  if (Array.isArray(body.saidas)) {
    try {
      Object.assign(result, await restauraMarcas(env, body.saidas));
    } catch (e) {
      noteDegraded('restore das saídas da busca pelo rosto falhou', errMessage(e).slice(0, 120), e);
      result.saidasError = `Não foi possível restaurar quem saiu da busca pelo rosto: ${errMessage(e).slice(0, 200)}. Restaure o mesmo arquivo de novo.`;
    }
  }

  // Na PRÉVIA de PR, os pedidos de remoção do backup ficam de fora: são dados
  // pessoais de terceiros (e-mail, telefone), e a prévia manda e-mail de
  // verdade — "resolver" um pedido lá escreveria para uma pessoa real sobre
  // um teste. Para testar o fluxo, faça um pedido novo pela própria prévia.
  if (Array.isArray(body.removalRequests) && ehPrevia(env)) {
    result.removalRequestsSkipped = body.removalRequests.length;
  } else if (Array.isArray(body.removalRequests)) {
    let gravados = 0, faltam = 0;
    try {
      const byId = new Map((await listaPedidos(env)).map(/** @param {Record<string, any>} r */ r => [r.id, r]));
      /** @type {Record<string, any>[]} */
      const novos = [];
      for (const r of body.removalRequests) {
        const clean = sanitizeRestoredRequest(r);
        if (clean && !byId.has(clean.id)) { byId.set(clean.id, clean); novos.push(clean); }
      }
      // Uma escrita por pedido novo (#198: cada um na sua chave), e a cota é de
      // 1000 escritas/dia na conta inteira — um backup grande não pode gastar o
      // dia de uma vez. Teto de 500, com os pendentes primeiro (trimRequests).
      // Gravados um a um: se o KV recusar no meio, os que já foram ficam, e
      // restaurar o mesmo arquivo de novo continua de onde parou (id que já
      // existe é pulado).
      faltam = novos.length;
      trimRequests(novos, 500);
      for (const r of novos) { await gravaPedido(env, r); gravados++; }
    } catch (e) {
      noteDegraded('restore dos pedidos de remoção parou', `${gravados} gravados; restaurar o mesmo arquivo de novo continua de onde parou`, e);
      result.removalRequestsError = `A gravação dos pedidos de remoção parou depois de ${gravados}: ${errMessage(e).slice(0, 200)}. Restaure o mesmo arquivo de novo para continuar.`;
    }
    result.removalRequestsAdded = gravados;
    if (faltam > gravados) result.removalRequestsLeft = faltam - gravados;
  }

  return jsonOk(result);
}
