// Galeria própria (#234/#235) — leitura da pasta do Google Drive pela API
// oficial (Drive API v3), com uma chave de API que SÓ o servidor conhece.
//
// Por que chave de API e não OAuth: as pastas dos projetos já são
// compartilhadas como "qualquer pessoa com o link" (é assim que o visitante as
// abre hoje), e a Drive API lê pasta pública com uma chave simples — sem tela
// de consentimento, sem token de atualização para guardar, sem depender de a
// conta ser Workspace ou pessoal (#124). A chave fica em
// `GOOGLE_DRIVE_API_KEY` (wrangler secret) e nunca sai do Worker: as fotos
// chegam ao navegador pela rota /f/ (foto-rota.js) e os arquivos baixados (o original e
// o da pasta do Instagram) passam pelo proxy de download, que confere se o
// arquivo pertence à pasta do projeto.
//
// A lista é lida sob demanda e guardada por GALERIA_LISTA_TTL_S na memória do
// isolate e na Cache API (grátis, sem cota de escrita — o mesmo padrão da cópia
// da lista de eventos em projetos.js). A lista não gasta escrita de KV (o resumo
// dos capítulos, mais abaixo, gasta poucas).

import { lerSnapshot, gravaSnapshot, comEmConferido, acertaPastasDoProjeto } from './snapshot.js';
import { tomaLease, soltaLease } from './limites.js';
import { ehPromessaDeOutroPedido } from './degradacao.js';
import { creditoDaDescricao } from './envio.js';
import {
  GALERIA_LISTA_TTL_S, GALERIA_PERIODOS_S, GALERIA_SNAPSHOT_MEM_S, GALERIA_MAX_FOTOS, GALERIA_MAX_PASTAS,
  GALERIA_MAX_PROFUNDIDADE, GALERIA_MAX_CHAMADAS, GALERIA_MAX_OCULTAS, FAIXA_MAX_FOTOS, GALERIA_MAX_CHAMADAS_CAP,
  GALERIA_MAX_CHAMADAS_PAGO, GALERIA_MAX_CHAMADAS_CAP_PAGO, GALERIA_MAX_PASTAS_PAGO, ENVIO_MAX_CHAMADAS_PAGO,
  AUTOR_PADRAO, CREDITOS_PADRAO, GALERIA_CREDITOS_MAX_LINHAS, GALERIA_CREDITOS_NOME_MAX,
  GALERIA_CREDITOS_EMAIL_MAX, EMAIL_RE, GALERIA_MAX_CAPITULOS, PAINEL_PASTAS_MAX, PAINEL_PASTAS_MAX_PAGO,
  GALERIA_LEASE_S, GALERIA_LEASE_POS_S, GALERIA_REVERIFICA_S, GALERIA_VELHO_MAX_S, GALERIA_ESPERA_MS, GALERIA_ESPERAS,
  NOVAS_JANELA_DIAS, EPOCA_CRIADA_MS, NOVAS_RESUMO_MAX, ENVIO_ASSINATURAS_POR_LISTA, RESUMO_DIAS_MAX,
} from './config.js';

const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
// Só o que a galeria usa: menos campos = JSON menor = menos CPU no parse (o
// plano gratuito tem 10 ms de CPU por requisição).
// `videoMediaMetadata` (item 1f): largura, altura e duração do vídeo.
// `description` (v4.0.0): o crédito assinado por quem enviou pelo site ("Crédito:
// Nome", src/envio.js). O Drive só manda o campo em arquivo que tem descrição:
// a lista de um álbum comum não cresce um byte.
// `hasThumbnail` (#267): só para o arquivo de tipo genérico (tipoReal).
const CAMPOS = 'nextPageToken,files(id,name,mimeType,size,hasThumbnail,description,resourceKey,imageMediaMetadata(width,height,rotation,time),videoMediaMetadata(width,height,durationMillis),createdTime,modifiedTime,shortcutDetails(targetId,targetMimeType,targetResourceKey))';
// Atalho do Drive (v3.6): ver percorre.
const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
// ID de arquivo/pasta do Drive. Validado antes de entrar na query `q` da API:
// o da pasta raiz vem do painel e os das subpastas vêm da própria API, mas um
// apóstrofo fecharia a string da query.
const CAMPOS_PASTAS = 'nextPageToken,files(id,name,resourceKey)';
const ID_RE = /^[A-Za-z0-9_-]{10,200}$/;
const TIMEOUT_MS = 8000;
// Nome de arquivo guardado por inteiro até aqui: o download devolve o nome
// EXATO do Drive, e 255 é o teto de nome nos sistemas de arquivo comuns.
const NOME_MAX = 255;

/**
 * Um item da listagem (foto ou vídeo), em forma compacta (vai para o cache e
 * para a página): [id, largura, altura, nome, bytes, autor, hora, extra].
 * Largura/altura já com a rotação EXIF aplicada (o lh3 entrega a foto girada);
 * 0 quando o Drive não informou. `autor` é o índice em `ListagemDrive.aut` (0 =
 * autor padrão) e `hora` a data de captura como número AAAAMMDDHHMMSS (0 = sem
 * data); estes SÓ existem na tupla quando diferem de 0 (JSON compacto: nenhuma
 * foto de álbum comum paga bytes a mais).
 *
 * `extra` (item 1f) só existe quando há o que dizer, e tem duas formas:
 *  - NÚMERO: o item é um VÍDEO e o número é a duração em segundos (0 = o Drive
 *    não informou). Vídeo não tem hora de captura nem versão "para redes".
 *  - LISTA [id, nome, bytes]: a foto é um Live Photo e esse é o vídeo dele (o
 *    .MOV/.MP4 de mesmo nome na mesma pasta). O vídeo NÃO é um item à parte:
 *    some e aparece só como "Baixar vídeo do Live Photo".
 * `criada` (item j, #250, índice 8): minutos desde 2025-01-01 (UTC) em que o
 * arquivo chegou à pasta (`createdTime`) — só para o que chegou nos últimos
 * NOVAS_JANELA_DIAS dias; o resto não leva, e a lista não engorda.
 * @typedef {[string, number, number, string, number, number?, number?, (number | [string, string, number] | null)?, number?]} FotoDrive
 */
/**
 * @typedef {{ nome: string, caminho: string, fotos: FotoDrive[] }} SecaoDrive
 * @typedef {{
 *   v: 2 | 3,
 *   pasta: string,
 *   em: string,
 *   truncada: boolean,
 *   secoes: SecaoDrive[],
 *   total: number,
 *   videos: number,
 *   outros: number,
 *   rk: Record<string, string>,
 *   aut: string[],
 *   ch?: number,
 *   sa?: number,
 * }} ListagemDrive
 */

// Erro com um código estável, para a página mostrar o conserto certo ao dono
// em vez de "deu erro". A mensagem é para pessoa, não para log.
export class DriveError extends Error {
  /**
   * @param {'chave-ausente'|'chave-invalida'|'chave-restrita'|'api-desligada'|'pasta-inacessivel'|'limite'|'falha'|'carregando'} codigo
   * @param {string} mensagem
   */
  constructor(codigo, mensagem) {
    super(mensagem);
    this.name = 'DriveError';
    this.codigo = codigo;
  }
}

/**
 * Extrai o ID da pasta (e a resourcekey, se houver) de um link do Drive.
 * Host comparado com new URL(), nunca por substring.
 * Aceita /drive/folders/ID, /drive/u/N/folders/ID, /open?id=ID e
 * /folderview?id=ID. Qualquer outra coisa → null (link de arquivo, Google
 * Fotos, texto solto).
 * @param {unknown} link
 * @returns {{ id: string, resourceKey: string } | null}
 */
export function pastaDoDrive(link) {
  if (typeof link !== 'string' || !link) return null;
  let u;
  try { u = new URL(link); } catch { return null; }
  if (u.protocol !== 'https:' || u.host !== 'drive.google.com') return null;
  const m = u.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([^/]+)\/?$/);
  let id = m ? m[1] : '';
  if (!id && (u.pathname === '/open' || u.pathname === '/folderview')) id = u.searchParams.get('id') || '';
  if (!ID_RE.test(id)) return null;
  const rk = u.searchParams.get('resourcekey') || '';
  return { id, resourceKey: /^[A-Za-z0-9_-]{1,200}$/.test(rk) ? rk : '' };
}

// Ordem natural ("2" antes de "10"), sem diferenciar maiúscula/acento — é como
// o fotógrafo numera os arquivos e como o Drive mostra quando ordena por nome.
// Montado no primeiro uso: custa 6 ms, e no topo do módulo toda cópia nova do Worker
// pagava, inclusive para servir página que não ordena nada.
/** @type {Intl.Collator | undefined} */
let comparador;
/** @param {string} a @param {string} b */
export const ordemNatural = (a, b) => (comparador ??= new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })).compare(a, b);

// ---------------------------------------------------------------------------
// Créditos por pasta de autor (v3.1)
// ---------------------------------------------------------------------------
// O campo do projeto "Créditos por pasta" tem uma linha por autor,
// `pasta = Nome`. Uma pasta do Drive cujo nome (aparado, minúsculo, sem acento)
// bate com uma chave NÃO é uma seção: as fotos dela entram na seção da pasta de
// cima, marcadas com o autor, e ela não conta para o limite de profundidade.
// Foto fora de pasta de autor é do autor padrão (AUTOR_PADRAO), a não ser que o
// campo tenha a linha `* = Nome[ <e-mail>]`: ela troca o autor padrão DAQUELE
// projeto (Santa: `* = Turma 2026`). A chave `*` nunca casa com uma pasta do
// Drive, mesmo que alguém dê esse nome a uma.
export const CHAVE_AUTOR_PADRAO = '*';

// eslint-disable-next-line no-control-regex
const CONTROLE_RE = /[\u0000-\u001f\u007f]/g;

/**
 * Chave de comparação do nome de uma pasta: sem acento, minúscula, espaços
 * simples e aparados. "  Mag " e "MAG" são a mesma pasta.
 * @param {unknown} nome
 */
export function chavePasta(nome) {
  return String(nome == null ? '' : nome)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Uma linha do campo: `pasta = Nome` ou `pasta = Nome <email@exemplo.com>`.
 * O e-mail (opcional) é de uso interno — avisar a autora de ocorrências com as
 * fotos dela (v3.1) — e NUNCA sai do servidor para a página pública: não entra
 * na listagem, no HTML, no JSON-LD nem no sitemap. E-mail que não passa na
 * validação é descartado (o nome fica).
 * @param {string} resto o que vem depois do "="
 * @returns {{ nome: string, email: string }}
 */
export function nomeEEmail(resto) {
  const limpa = (/** @type {string} */ t) => t.replace(CONTROLE_RE, ' ').replace(/\s+/g, ' ').trim();
  const m = resto.match(/^([^<]*)<([^<>]*)>\s*$/);
  const nome = limpa(m ? m[1] : resto).replace(/[<>]/g, '').trim().slice(0, GALERIA_CREDITOS_NOME_MAX);
  const email = m ? limpa(m[2]).toLowerCase() : '';
  return { nome, email: email && email.length <= GALERIA_CREDITOS_EMAIL_MAX && EMAIL_RE.test(email) ? email : '' };
}

/**
 * Os créditos como o projeto grava: só linhas `pasta = Nome[ <e-mail>]` válidas
 * (chave e nome não vazios, nome até GALERIA_CREDITOS_NOME_MAX, sem caractere
 * de controle), sem chave repetida (vale a primeira), no máximo
 * GALERIA_CREDITOS_MAX_LINHAS. Vazio = "use o padrão" (CREDITOS_PADRAO).
 * @param {unknown} v
 * @returns {string}
 */
export function normalizaCreditos(v) {
  if (typeof v !== 'string') return '';
  /** @type {Map<string, string>} */
  const vistos = new Map();
  for (const linha of v.split(/\r?\n/)) {
    const i = linha.indexOf('=');
    if (i < 1) continue;
    const pasta = linha.slice(0, i).replace(CONTROLE_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, GALERIA_CREDITOS_NOME_MAX);
    const { nome, email } = nomeEEmail(linha.slice(i + 1));
    const k = chavePasta(pasta);
    if (!k || !nome || vistos.has(k)) continue;
    vistos.set(k, `${pasta} = ${nome}${email ? ` <${email}>` : ''}`);
    if (vistos.size >= GALERIA_CREDITOS_MAX_LINHAS) break;
  }
  return [...vistos.values()].join('\n');
}

// Ajuste de relógio por pasta de autor (#440): `pasta = +HH:MM` ou `-HH:MM`.
// Teto de 72 h: um relógio de câmera errado por dias é erro de data, não de
// minutos, e fica de fora (a linha é ignorada).
const AJUSTE_LIMITE_MIN = 72 * 60;
const AJUSTE_RE = /^([+-]?)(\d{1,2}):([0-5]\d)$/;

/**
 * `+HH:MM` / `-HH:MM` → minutos com sinal; null se não for um ajuste válido.
 * @param {string} resto o que vem depois do "="
 * @returns {number | null}
 */
function minutosDoAjuste(resto) {
  const m = resto.trim().match(AJUSTE_RE);
  if (!m) return null;
  const total = Number(m[2]) * 60 + Number(m[3]);
  if (total > AJUSTE_LIMITE_MIN) return null;
  return m[1] === '-' ? -total : total;
}

/**
 * O campo "Ajuste de horário por pasta" como o projeto grava: só linhas
 * `pasta = ±HH:MM` válidas, sem chave repetida (vale a primeira), no máximo
 * GALERIA_CREDITOS_MAX_LINHAS, já no formato canônico (sinal sempre). Vazio =
 * sem ajuste nenhum.
 * @param {unknown} v
 * @returns {string}
 */
export function normalizaAjusteHorario(v) {
  if (typeof v !== 'string') return '';
  /** @type {Map<string, string>} */
  const vistos = new Map();
  for (const linha of v.split(/\r?\n/)) {
    const i = linha.indexOf('=');
    if (i < 1) continue;
    const pasta = linha.slice(0, i).replace(CONTROLE_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, GALERIA_CREDITOS_NOME_MAX);
    const min = minutosDoAjuste(linha.slice(i + 1));
    const k = chavePasta(pasta);
    if (!k || min === null || vistos.has(k)) continue;
    const abs = Math.abs(min);
    const hh = String(Math.floor(abs / 60)).padStart(2, '0');
    const mm = String(abs % 60).padStart(2, '0');
    vistos.set(k, `${pasta} = ${min < 0 ? '-' : '+'}${hh}:${mm}`);
    if (vistos.size >= GALERIA_CREDITOS_MAX_LINHAS) break;
  }
  return [...vistos.values()].join('\n');
}

/**
 * chave da pasta → minutos de ajuste (sinal incluso), a partir do campo já
 * saneado por normalizaAjusteHorario. Pasta sem linha não entra no mapa.
 * @param {unknown} v
 * @returns {Map<string, number>}
 */
export function parseAjusteHorario(v) {
  /** @type {Map<string, number>} */
  const mapa = new Map();
  const texto = normalizaAjusteHorario(v);
  if (!texto) return mapa;
  for (const linha of texto.split('\n')) {
    const i = linha.indexOf(' = ');
    const min = minutosDoAjuste(linha.slice(i + 3));
    if (min !== null) mapa.set(chavePasta(linha.slice(0, i)), min);
  }
  return mapa;
}

/**
 * Soma minutos a uma hora de captura (AAAAMMDDHHMMSS, a hora de parede da
 * câmera, sem fuso): a mesma escala de horaDaFoto, com o relógio corrigido.
 * @param {number} hora
 * @param {number} minutos
 * @returns {number}
 */
export function somaMinutosNaHora(hora, minutos) {
  const s = String(hora).padStart(14, '0');
  const ms = Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)), Number(s.slice(8, 10)), Number(s.slice(10, 12)), Number(s.slice(12, 14))) + minutos * 60000;
  const d = new Date(ms);
  const p = (/** @type {number} */ n, /** @type {number} */ w = 2) => String(n).padStart(w, '0');
  return Number(`${p(d.getUTCFullYear(), 4)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`);
}

/**
 * chave da pasta → autor, já com o padrão quando o campo está vazio. Só o
 * NOME (o e-mail fica fora: ver `emailDoAutor`).
 * @param {unknown} v
 * @returns {Map<string, string>}
 */
export function parseCreditos(v) {
  const texto = normalizaCreditos(v) || CREDITOS_PADRAO;
  /** @type {Map<string, string>} */
  const mapa = new Map();
  for (const linha of texto.split('\n')) {
    const i = linha.indexOf(' = ');
    mapa.set(chavePasta(linha.slice(0, i)), nomeEEmail(linha.slice(i + 3)).nome);
  }
  return mapa;
}

/**
 * O crédito é do dono do site? Ele às vezes assina com o que faz junto
 * ("Luca F. Chala - Fotógrafo"). Com a igualdade exata, as fotos desses
 * projetos saíam sem ligação com a pessoa dele nos dados para a busca (6.18.2).
 * @param {unknown} nome
 */
export function ehOAutorPadrao(nome) {
  return nome === AUTOR_PADRAO || String(nome ?? '').startsWith(`${AUTOR_PADRAO} `);
}

/**
 * As fotos soltas do projeto são do dono do site? A linha `* = Nome` dos
 * créditos as dá a outra pessoa (a turma): aí o nome dele não assina o título
 * nem a descrição da página.
 * @param {unknown} creditos o campo do projeto
 */
export function projetoDoAutorPadrao(creditos) {
  return ehOAutorPadrao(parseCreditos(creditos).get(CHAVE_AUTOR_PADRAO) || AUTOR_PADRAO);
}

/**
 * A ordem dos botões de fotógrafo do filtro: quem está nas linhas de "Créditos
 * por pasta" vem na ordem das linhas (quem quer ser o primeiro escreve a sua
 * linha primeiro); os autores que não estão ali (crédito assinado, ver
 * `percorre`) vêm depois, na ordem de sempre. Devolve os índices de `autores`.
 * @param {string[]} autores
 * @param {unknown} creditos o campo do projeto
 * @returns {number[]}
 */
export function ordemDosAutores(autores, creditos) {
  const nomes = [...parseCreditos(creditos).values()];
  const posicao = (/** @type {number} */ i) => {
    const k = nomes.indexOf(autores[i]);
    return k < 0 ? nomes.length + i : k;
  };
  return autores.map((_, i) => i).sort((a, b) => posicao(a) - posicao(b));
}

/**
 * O e-mail cadastrado para um autor (o primeiro, se o mesmo nome aparece em
 * mais de uma pasta), ou '' — só para o servidor avisar a autora; nunca vai
 * para a página.
 * @param {unknown} creditos o campo do projeto
 * @param {string} autor nome do autor, como na listagem
 * @returns {string}
 */
export function emailDoAutor(creditos, autor) {
  const texto = normalizaCreditos(creditos);
  for (const linha of texto.split('\n')) {
    const i = linha.indexOf(' = ');
    if (i < 0) continue;
    const { nome, email } = nomeEEmail(linha.slice(i + 3));
    if (email && nome === autor) return email;
  }
  return '';
}

/** Hash curto (FNV-1a, base 36) dos créditos efetivos — entra na chave do cache. @param {string} t */
function hashCreditos(t) {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/** @param {unknown} v */
const creditosEfetivos = v => normalizaCreditos(v) || CREDITOS_PADRAO;

/**
 * "AAAA:MM:DD HH:MM:SS" (EXIF) → AAAAMMDDHHMMSS como número; 0 se não houver
 * data legível. O Drive não informa fuso: é a hora de parede da câmera.
 * @param {unknown} t
 */
function horaDaFoto(t) {
  if (typeof t !== 'string') return 0;
  const m = t.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!m) return 0;
  const [ano, mes, dia, h, mi, se] = m.slice(1).map(Number);
  if (ano < 1900 || mes < 1 || mes > 12 || dia < 1 || dia > 31 || h > 23 || mi > 59 || se > 60) return 0;
  return Number(m.slice(1).join(''));
}

/**
 * `modifiedTime` do Drive (UTC) → AAAAMMDDHHMMSS na hora de Brasília (UTC-3),
 * a mesma escala da hora de captura; 0 se não houver.
 * @param {unknown} t
 */
export function horaDoArquivo(t) {
  const ms = typeof t === 'string' ? Date.parse(t) : NaN;
  if (!Number.isFinite(ms)) return 0;
  const d = new Date(ms - 3 * 3_600_000);
  if (d.getUTCFullYear() < 1900) return 0;
  const z = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return Number(`${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}`);
}

/** @type {Map<string, { em: number, dados: ListagemDrive }>} */
const memoria = new Map();
// A chave leva o TETO de páginas: a galeria (GALERIA_MAX_CHAMADAS) e a pasta do
// Instagram (GALERIA_MAX_CHAMADAS_IG) leem com tetos diferentes, e uma lista
// feita com o teto de 8 páginas, guardada só pelo id da pasta, serviria de
// "completa" a quem pediu 30 (e a de 30 vazaria para quem pediu 8, estourando
// a conta das 50 subrequisições se virasse a base de uma releitura).
// Os créditos também entram na chave: mudar "pasta = Nome" no painel muda o
// que a listagem É (quais pastas viram seção, quem assina cada foto), então a
// lista feita com os créditos antigos não pode servir.
/** @param {string} id @param {number} maxChamadas @param {string} h */
const chaveMemoria = (id, maxChamadas, h) => `${id}#${maxChamadas}#${h}`;
/** @param {string} id @param {number} maxChamadas @param {string} h */
// `/o2` (01/12/2026): a ordem por hora da captura; as cópias antigas, na ordem do nome, deixam de valer.
const chaveCache = (id, maxChamadas, h) => `https://fotos.invalid/__galeria/${id}/m${maxChamadas}/c${h}/o2`;

function cacheStore() {
  // Ausente no vitest e fora do runtime Workers — o cache é best-effort.
  return (typeof caches !== 'undefined' && caches && caches.default) || null;
}


// ---------------------------------------------------------------------------
// Leitura resiliente a pico (item 1g)
// ---------------------------------------------------------------------------
// Uma função para as duas leituras (fotos de uma pasta e lista de capítulos):
//  1. memória do isolate fresca -> devolve (0 chamadas);
//  2. `fonte(temVelho)`: Cache API e, sem nada, a foto durável (D1) — pode
//     devolver lista VENCIDA (`fresco: false`), que ainda é servida;
//  3. lista vencida (até GALERIA_VELHO_MAX_S): serve JÁ e, em segundo plano,
//     só quem ganhar o lease relê. O isolate re-pergunta só a cada
//     GALERIA_REVERIFICA_S;
//  4. nenhuma lista: só quem ganha o lease lista (e responde); quem perde
//     espera um pouco pela lista do outro e, se ela não vier, `carregando`;
//  5. `atualizar` (dono, "Atualizar agora"): relê direto, sem lease.
// DENTRO do isolate, a releitura (`voos`) e a decisão de reler (`decisoes`)
// são únicas por chave: 200 requisições no mesmo isolate compartilham uma
// promessa, e só a primeira gasta cache, lease ou Drive.
/** @type {Map<string, Promise<any>>} */
const voos = new Map();
/** @type {Map<string, Promise<any>>} */
const decisoes = new Map();
/** @param {number} ms */
const dorme = ms => new Promise(r => setTimeout(r, ms));

// Com período longo a lista já vence velha: servir por até dois períodos, ou
// a releitura em segundo plano nunca acontece e o visitante espera o Drive.
/** @param {number} periodo segundos */
const velhoMaxDe = periodo => Math.max(GALERIA_VELHO_MAX_S, 2 * periodo) * 1000;

/**
 * @template {{ em: string }} T
 * @param {any} env
 * @param {{ waitUntil?: (p: Promise<any>) => void } | null | undefined} ctx
 * @param {{
 *   kMem: string,
 *   leaseChave: string,
 *   memo: Map<string, { em: number, dados: T }>,
 *   ttlMs: number,
 *   atualizar: boolean,
 *   fonte: (temVelho: boolean) => Promise<{ dados: T, fresco: boolean } | null>,
 *   refaz: (forcar: boolean) => Promise<T>,
 *   velhoMaxMs?: number,
 * }} o `velhoMaxMs`: até quando a vencida ainda é servida (padrão GALERIA_VELHO_MAX_S)
 * @returns {Promise<T>}
 */
export async function leComRenovacao(env, ctx, { kMem, leaseChave, memo, ttlMs, atualizar, fonte, refaz, velhoMaxMs = GALERIA_VELHO_MAX_S * 1000 }) {
  /** @param {boolean} forcar @returns {Promise<T>} */
  const voo = forcar => {
    const em = voos.get(kMem);
    // A promessa de outro pedido que já acabou rejeita aqui: relê neste.
    if (em) return em.catch(e => {
      if (!ehPromessaDeOutroPedido(e)) throw e;
      if (voos.get(kMem) === em) voos.delete(kMem);
      return voo(forcar);
    });
    const p = refaz(forcar).finally(() => { if (voos.get(kMem) === p) voos.delete(kMem); });
    voos.set(kMem, p);
    return p;
  };
  if (atualizar) return voo(true);

  const mem = memo.get(kMem);
  if (mem && Date.now() - mem.em < ttlMs) return mem.dados;
  const velhoMem = mem ? mem.dados : null;
  const emCurso = decisoes.get(kMem);
  if (emCurso && velhoMem) return velhoMem;

  /** @returns {Promise<T>} */
  const decide = async () => {
    let velho = velhoMem;
    const achada = await fonte(!!velho);
    if (achada) {
      if (achada.fresco) {
        memo.set(kMem, { em: Date.now(), dados: achada.dados });
        return achada.dados;
      }
      if (!velho || Date.parse(achada.dados.em) > Date.parse(velho.em)) velho = achada.dados;
    }
    if (velho && Date.now() - Date.parse(velho.em) <= velhoMaxMs) {
      // Serve a velha e deixa a memória "quase vencida": o isolate pergunta de
      // novo em GALERIA_REVERIFICA_S, não a cada visita.
      memo.set(kMem, { em: Date.now() - ttlMs + GALERIA_REVERIFICA_S * 1000, dados: velho });
      const tarefa = (async () => {
        if (!await tomaLease(env, leaseChave, GALERIA_LEASE_S * 1000)) return;
        try {
          await voo(false);
        } catch (e) { console.error('galeria: releitura em segundo plano falhou', e); }
        // Falhou ou não: segurar o lease só adiaria a próxima tentativa.
        finally { await soltaLease(env, leaseChave, GALERIA_LEASE_POS_S * 1000); }
      })();
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(tarefa); else await tarefa;
      return velho;
    }
    // Nenhuma lista guardada: só o ganhador do lease lista.
    if (await tomaLease(env, leaseChave, GALERIA_LEASE_S * 1000)) {
      try {
        const dados = await voo(false);
        await soltaLease(env, leaseChave, GALERIA_LEASE_POS_S * 1000);
        return dados;
      } catch (e) {
        // Sem lista nenhuma, o erro (chave inválida, pasta privada…) é o que a
        // página precisa mostrar: a folga curta deixa o próximo ver o mesmo
        // erro em segundos, sem 200 tentativas seguidas.
        await soltaLease(env, leaseChave, GALERIA_LEASE_POS_S * 1000);
        throw e;
      }
    }
    for (let i = 0; i < GALERIA_ESPERAS; i++) {
      await dorme(GALERIA_ESPERA_MS);
      const outra = await fonte(false);
      if (outra) {
        memo.set(kMem, { em: Date.now(), dados: outra.dados });
        return outra.dados;
      }
    }
    throw new DriveError('carregando', 'As fotos estão sendo carregadas pela primeira vez. A página tenta de novo sozinha.');
  };
  const inicia = () => {
    const p = decide().finally(() => { if (decisoes.get(kMem) === p) decisoes.delete(kMem); });
    decisoes.set(kMem, p);
    return p;
  };
  // A decisão de outro pedido que já acabou rejeita aqui: decide neste.
  if (emCurso) return emCurso.catch(e => {
    if (!ehPromessaDeOutroPedido(e)) throw e;
    if (decisoes.get(kMem) === emCurso) decisoes.delete(kMem);
    return inicia();
  });
  return inicia();
}

/** Só para testes: o cache de módulo vazaria entre casos. */
export function limpaCacheDrive() { memoria.clear(); memoriaCaps.clear(); memoriaResumo.clear(); voos.clear(); decisoes.clear(); }

/**
 * Período da atualização automática, em segundos: um dos GALERIA_PERIODOS_S;
 * qualquer outra coisa cai no padrão (10 min).
 * @param {unknown} v
 */
export function periodoValido(v) {
  const n = Number(v);
  return GALERIA_PERIODOS_S.includes(n) ? n : GALERIA_LISTA_TTL_S;
}

/**
 * Como a lista do Drive deste projeto é renovada (campos do painel
 * "Atualização automática" e "Período").
 * @param {{ galeriaAtualizacaoAuto?: unknown, galeriaPeriodo?: unknown }} event
 * @returns {{ auto: boolean, periodo: number }}
 */
export function politicaDaGaleria(event) {
  return { auto: event.galeriaAtualizacaoAuto !== false, periodo: periodoValido(event.galeriaPeriodo) };
}

/**
 * Política da pasta do Instagram: ela não tem foto durável, então, com a
 * atualização automática desligada, só é relida a cada 24 h (ou no "Atualizar agora").
 * @param {{ galeriaAtualizacaoAuto?: unknown, galeriaPeriodo?: unknown }} event
 */
export function politicaDoInstagram(event) {
  const p = politicaDaGaleria(event);
  return { auto: true, periodo: p.auto ? p.periodo : GALERIA_PERIODOS_S[GALERIA_PERIODOS_S.length - 1] };
}

/**
 * Frase curta da política, para a faixa do dono ("a cada 10 minutos").
 * @param {{ galeriaAtualizacaoAuto?: unknown, galeriaPeriodo?: unknown }} event
 */
export function descreveRenovacao(event) {
  const { auto, periodo } = politicaDaGaleria(event);
  if (!auto) return 'atualização automática desligada: a lista só muda quando você toca em "Atualizar agora"';
  const rotulo = periodo >= 86400 ? '24 horas' : periodo >= 3600 ? `${periodo / 3600} ${periodo === 3600 ? 'hora' : 'horas'}` : `${periodo / 60} minutos`;
  return `a lista se renova sozinha a cada ${rotulo}`;
}

/** @param {{ galeriaAtualizacaoAuto?: unknown, galeriaPeriodo?: unknown, slug?: string, galeriaCreditos?: string, galeriaAjusteHorario?: string, galeriaCapitulos?: boolean, galeriaOrdem?: string }} event @param {number} maxChamadas */
export function opcoesBasicasDaLista(event, maxChamadas) {
  // A ordem das subpastas só vale aqui no modo de página única; por capítulos ela ordena os capítulos (comOrdemDoDono).
  return { creditos: event.galeriaCreditos || '', ajuste: event.galeriaAjusteHorario || '', ordem: event.galeriaCapitulos ? '' : String(event.galeriaOrdem || ''), maxChamadas, snapshot: true, slug: String(event.slug || ''), ...politicaDaGaleria(event) };
}

/**
 * Lê a pasta do projeto: fotos da raiz e de subpastas (cada subpasta vira uma
 * seção), com limites que mantêm uma requisição dentro do plano gratuito.
 *
 * Quando a lista é relida (v3.1):
 *  - atualização automática LIGADA: passou o `periodo` desde a última leitura
 *    (memória do isolate, depois Cache API; a idade vem do próprio `em` da
 *    lista, então mudar o período no painel vale na hora);
 *  - DESLIGADA: nunca sozinha. A página mostra a foto durável (D1) até o dono
 *    pedir `atualizar`. Sem foto ainda, lê uma vez e grava.
 * Com `snapshot`, a lista relida vai para o D1 (só se mudou; o `atualizar`
 * grava sempre).
 * @param {{ GOOGLE_DRIVE_API_KEY?: string, CONSENT_DB?: D1Database }} env
 * @param {{ id: string, resourceKey: string }} pasta
 * @param {{ atualizar?: boolean, ordem?: string, maxChamadas?: number, creditos?: string, ajuste?: string, auto?: boolean, periodo?: number, snapshot?: boolean, slug?: string, ctx?: { waitUntil?: (p: Promise<any>) => void }, aoMudar?: (env: any, anterior: ListagemDrive, nova: ListagemDrive) => Promise<void> }} [opts] `aoMudar`: chamado quando a lista relida difere da foto durável anterior (detecção de fotos sumidas, sumiram.js); `maxChamadas`:
 *   teto de páginas da API nesta pasta (a do Instagram usa um menor, para as
 *   duas listas frias caberem nas 50 subrequisições da invocação); `creditos`:
 *   o campo "Créditos por pasta" do projeto (vazio = padrão)
 * @returns {Promise<ListagemDrive>}
 */
export async function listaPasta(env, pasta, opts = {}) {
  const dados = await listaPastaBase(env, pasta, opts);
  return opts.ordem ? comOrdemDasSecoes(dados, opts.ordem) : dados;
}

/**
 * A ordem das SEÇÕES (subpastas) que o dono escolheu em `galeriaOrdem`, no modo
 * de página única: a raiz primeiro, depois as seções que casam com as linhas,
 * na ordem escrita, e o resto como estava. Uma linha casa com a seção inteira
 * ou com a pasta de primeiro nível dela ("Imprensa" leva "Imprensa/Dia 1"),
 * sem maiúscula nem acento. A cópia reordenada é lembrada por listagem, para o
 * resto do código seguir comparando a MESMA lista (o casamento "para redes").
 * @param {ListagemDrive} dados
 * @param {unknown} ordem
 * @returns {ListagemDrive}
 */
export function comOrdemDasSecoes(dados, ordem) {
  const linhas = String(ordem == null ? '' : ordem).split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 60);
  if (!linhas.length || !dados || !Array.isArray(dados.secoes) || dados.secoes.length < 2) return dados;
  const texto = linhas.join('\n');
  let porOrdem = copiasOrdenadas.get(dados);
  if (!porOrdem) { porOrdem = new Map(); copiasOrdenadas.set(dados, porOrdem); }
  const feita = porOrdem.get(texto);
  if (feita) return feita;
  const chave = (/** @type {string} */ t) => slugBaseDeCapitulo(nomeDeCapitulo(t));
  const restantes = [...dados.secoes];
  const raiz = restantes.filter(sc => sc.caminho === '');
  let resto = restantes.filter(sc => sc.caminho !== '');
  /** @type {SecaoDrive[]} */
  const frente = [];
  for (const l of linhas) {
    const k = chave(l);
    const casam = resto.filter(sc => chave(sc.caminho) === k || chave(String(sc.caminho).split('/')[0]) === k);
    if (casam.length) { frente.push(...casam); resto = resto.filter(sc => !casam.includes(sc)); }
  }
  const resultado = frente.length ? { ...dados, secoes: [...raiz, ...frente, ...resto] } : dados;
  porOrdem.set(texto, resultado);
  return resultado;
}
/** @type {WeakMap<ListagemDrive, Map<string, ListagemDrive>>} */
const copiasOrdenadas = new WeakMap();

/** @param {any} env @param {any} pasta @param {any} [opts] @returns {Promise<ListagemDrive>} */
async function listaPastaBase(env, pasta, { ordem = '', atualizar = false, maxChamadas = GALERIA_MAX_CHAMADAS, creditos = '', ajuste = '', auto = true, periodo = GALERIA_LISTA_TTL_S, snapshot = false, slug = '', aoMudar, ctx } = {}) {
  const chave = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  if (!chave) {
    throw new DriveError('chave-ausente', 'Falta a chave da Drive API (GOOGLE_DRIVE_API_KEY).');
  }
  if (!ID_RE.test(pasta.id)) throw new DriveError('pasta-inacessivel', 'O link do Drive deste projeto não aponta para uma pasta.');

  const efetivos = creditosEfetivos(creditos);
  // Com ajuste de relógio, o ajuste entra na chave: mudar o campo refaz a lista.
  const ajusteN = normalizaAjusteHorario(ajuste);
  const h = hashCreditos(efetivos + (ajusteN ? `\n@${ajusteN}` : ''));
  const kMem = chaveMemoria(pasta.id, maxChamadas, h);
  const kCache = chaveCache(pasta.id, maxChamadas, h);
  const congelada = snapshot && !auto;
  const ttlMs = (congelada ? GALERIA_SNAPSHOT_MEM_S : periodo) * 1000;
  const ctxSnap = `m${maxChamadas}#${h}`;

  // O que a última leitura da foto durável viu: o hash (ou null = sem linha),
  // para a gravação não ler de novo. undefined = não leu.
  /** @type {string | null | undefined} */
  let hashLido;
  /** @param {boolean} temVelho @returns {Promise<{ dados: ListagemDrive, fresco: boolean } | null>} */
  const fonte = async temVelho => {
    if (!congelada) {
      const store = cacheStore();
      if (store) {
        try {
          const hit = await store.match(kCache);
          if (hit) {
            const dados = /** @type {ListagemDrive} */ (await hit.json());
            // A idade é a da própria lista: mudar o período no painel vale na hora.
            // v2 (antes dos vídeos, item 1f) é servida vencida: a próxima leitura refaz.
            if (dados && (dados.v === 3 || dados.v === 2)) return { dados, fresco: dados.v === 3 && Date.now() - Date.parse(dados.em) < ttlMs };
          }
        } catch (e) {
          console.error('galeria: leitura do cache falhou', e);
        }
      }
    }
    // A foto durável: com a atualização automática DESLIGADA é a fonte (vale
    // sempre); ligada, é a última lista conhecida, servida vencida enquanto
    // alguém relê. Quem já tem lista na memória não vai ao D1, menos na congelada:
    // sem uma fonte fresca ela passaria por vencida, e a releitura publicaria o
    // que o dono ainda não liberou.
    if (snapshot && (congelada || !temVelho)) {
      const foto = await lerSnapshot(env, pasta.id, ctxSnap);
      hashLido = foto ? foto.hash : null;
      if (foto) {
        try {
          const dados = /** @type {ListagemDrive} */ (JSON.parse(foto.dados));
          if (dados && (dados.v === 3 || dados.v === 2)) return { dados: comEmConferido(dados, foto), fresco: congelada };
        } catch (e) {
          console.error('galeria: foto da lista ilegível', e);
        }
      }
    }
    // Congelada e sem o D1: fica a da memória, que também é a que o dono liberou.
    const mem = congelada ? memoria.get(kMem) : undefined;
    return mem ? { dados: mem.dados, fresco: true } : null;
  };

  /** @param {boolean} forcar */
  const refaz = async forcar => {
    const dados = await percorre(chave, pasta, maxChamadas, parseCreditos(efetivos), maxChamadas > GALERIA_MAX_CHAMADAS ? GALERIA_MAX_PASTAS_PAGO : GALERIA_MAX_PASTAS, parseAjusteHorario(ajusteN));
    memoria.set(kMem, { em: Date.now(), dados });
    if (snapshot) await gravaSnapshot(env, pasta.id, ctxSnap, dados, {
      forcar: forcar || congelada, slug, antes: hashLido,
      aoMudar: aoMudar ? anterior => aoMudar(env, /** @type {ListagemDrive} */ (anterior), dados) : undefined,
    });
    const store = congelada ? null : cacheStore();
    if (store) {
      try {
        await store.put(kCache, new Response(JSON.stringify(dados), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${periodo}` },
        }));
      } catch (e) {
        console.error('galeria: escrita do cache falhou', e);
      }
    }
    return dados;
  };

  return leComRenovacao(env, ctx, { kMem, leaseChave: `l:${kMem}`, memo: memoria, ttlMs, atualizar, fonte, refaz, velhoMaxMs: velhoMaxDe(periodo) });
}

/**
 * O que aconteceu com um arquivo que sumiu da listagem: `files.get` com
 * `trashed,parents`. 404 ou na lixeira = "apagada"; existe fora da lixeira =
 * "movida" (só registra); qualquer outra resposta (limite, 5xx, tempo) =
 * "indefinida" (não conclui nada). Custa UMA subrequisição.
 * Atenção: 404 também é o que a API devolve a um arquivo tirado da pasta
 * compartilhada para um lugar privado — para a galeria, é a mesma coisa:
 * a foto deixou de existir para o público.
 * @param {{ GOOGLE_DRIVE_API_KEY?: string }} env
 * @param {string} id
 * @param {string} [rk] resourceKey do arquivo, se havia
 * @returns {Promise<'apagada' | 'movida' | 'indefinida'>}
 */
export async function consultaArquivo(env, id, rk = '') {
  const chave = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  if (!chave || !ID_RE.test(id)) return 'indefinida';
  const params = new URLSearchParams({ fields: 'trashed,parents', supportsAllDrives: 'true', key: chave });
  /** @type {Record<string, string>} */
  const headers = { Accept: 'application/json' };
  if (rk) headers['X-Goog-Drive-Resource-Keys'] = `${id}/${rk}`;
  try {
    const res = await fetch(`${DRIVE_FILES}/${encodeURIComponent(id)}?${params}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    // 404 = inexistente PARA A CHAVE DE API: apagada de vez OU movida para uma
    // pasta sem acesso público — o Google não distingue as duas (#269). Conta
    // como apagada (a foto saiu do álbum de qualquer jeito, e a cópia no R2
    // deve sair), e o texto do aviso diz que pode ser só uma mudança de lugar.
    if (res.status === 404) return 'apagada';
    if (!res.ok) return 'indefinida';
    const corpo = /** @type {any} */ (await res.json());
    return corpo && corpo.trashed === true ? 'apagada' : 'movida';
  } catch {
    return 'indefinida';
  }
}

// Proporção das capas (#254): largura/altura de cada foto de capa, medida pela
// API do Drive quando o DONO salva o evento — nunca por visitante (seria uma
// chamada por visita e uma escrita no KV por visita). A página do projeto usa
// o número para reservar a caixa certa antes da foto chegar: sem ele a caixa
// era 3:2 fixa, e uma capa em pé ganhava faixas escuras largas no celular.
const PROPORCAO_MIN = 0.2;
const PROPORCAO_MAX = 5;
const CAPAS_MEDIDAS_MAX = 12;

/**
 * Só ID válido do Drive com número dentro da faixa sobrevive — o campo vem
 * também de backup restaurado, e vira CSS na página.
 * @param {unknown} v
 * @returns {Record<string, number>}
 */
export function normalizaProporcoes(v) {
  /** @type {Record<string, number>} */
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [id, r] of Object.entries(v)) {
    if (Object.keys(out).length >= CAPAS_MEDIDAS_MAX * 4) break;
    if (!ID_RE.test(id) || typeof r !== 'number' || !Number.isFinite(r)) continue;
    if (r < PROPORCAO_MIN || r > PROPORCAO_MAX) continue;
    out[id] = Math.round(r * 1000) / 1000;
  }
  return out;
}

/**
 * Mede as capas que ainda não têm proporção conhecida. Devolve o mapa só das
 * capas da lista atual (capa retirada some do mapa). Falha de uma medição
 * deixa a capa de fora — a página cai no 3:2 de antes, nada quebra.
 * @param {import('./tipos.js').Env} env
 * @param {string[]} urls fotos de capa do evento
 * @param {(id: string) => string} idDe extrai o ID do Drive da URL
 * @param {unknown} [conhecidas] o mapa já gravado no evento
 * @returns {Promise<Record<string, number>>}
 */
export async function medeCapas(env, urls, idDe, conhecidas) {
  const antes = normalizaProporcoes(conhecidas);
  const ids = [...new Set(urls.map(idDe).filter(Boolean))].slice(0, CAPAS_MEDIDAS_MAX);
  const chave = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  /** @type {Record<string, number>} */
  const out = {};
  await Promise.all(ids.map(async id => {
    if (antes[id]) { out[id] = antes[id]; return; }
    if (!chave) return;
    const params = new URLSearchParams({ fields: 'imageMediaMetadata(width,height,rotation)', supportsAllDrives: 'true', key: chave });
    try {
      const res = await fetch(`${DRIVE_FILES}/${encodeURIComponent(id)}?${params}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) return;
      const m = /** @type {any} */ (await res.json())?.imageMediaMetadata;
      const w = Number(m?.width), h = Number(m?.height);
      if (!(w > 0 && h > 0)) return;
      // Mesma regra de fotoCompacta: rotação 90°/270° troca os lados.
      const r = (m.rotation === 1 || m.rotation === 3) ? h / w : w / h;
      if (r >= PROPORCAO_MIN && r <= PROPORCAO_MAX) out[id] = Math.round(r * 1000) / 1000;
    } catch { /* fica de fora: 3:2 */ }
  }));
  return out;
}

/**
 * Busca em largura, pasta a pasta. Cada página da API é uma subrequisição
 * (50 por invocação no plano gratuito), por isso o teto `maxChamadas`
 * (GALERIA_MAX_CHAMADAS na galeria, GALERIA_MAX_CHAMADAS_IG na pasta do
 * Instagram) e a marca `truncada` em vez de falhar: lista parcial é melhor que
 * nenhuma, e a página avisa.
 * @param {string} chave
 * @param {{ id: string, resourceKey: string }} raiz
 * @param {number} maxChamadas
 * @param {Map<string, string>} creditos chave de pasta → autor (parseCreditos)
 * @param {number} [maxPastas]
 * @param {Map<string, number>} [ajustes] chave de pasta de autor → minutos de ajuste de relógio (#440)
 * @returns {Promise<ListagemDrive>}
 *
 * Atalho de PASTA (v3.6) é transparente: o conteúdo da pasta de destino entra
 * como se estivesse onde o atalho está — mesma seção, mesmo autor, sem contar
 * profundidade; desde a v3.7.1, as SUBPASTAS do destino também (não viram
 * seções). É assim que um álbum usa fotos que já moram em outra pasta
 * (de outro projeto publicado) sem copiar nem mover nada: um atalho dentro da
 * pasta do fotógrafo. Destino sem acesso público é pulado e contado em `sa`
 * (o dono vê o aviso); a mesma pasta nunca é lida duas vezes (ciclos de
 * atalho). Atalho de ARQUIVO não entra: a listagem não traz as medidas do
 * destino.
 */
export async function percorre(chave, raiz, maxChamadas, creditos, maxPastas = GALERIA_MAX_PASTAS, ajustes = new Map()) {
  /** @type {string[]} */
  const aut = [creditos.get(CHAVE_AUTOR_PADRAO) || AUTOR_PADRAO];
  /** @param {string} nome */
  const indiceAutor = nome => {
    const i = aut.indexOf(nome);
    if (i >= 0) return i;
    aut.push(nome);
    return aut.length - 1;
  };
  // Crédito assinado (v4.0.0): dentro de uma PASTA DE ENVIO (a de crédito cujo
  // nome começa com "!"), o arquivo que traz "Crédito: Nome" na descrição é
  // creditado a esse nome, e não ao da pasta ("Turma 2026"). Só ali: nas pastas
  // dos fotógrafos, que são só de leitura, a descrição não muda crédito
  // nenhum. Nome igual ao de um crédito do álbum não vale (ninguém assina como
  // o fotógrafo oficial, e o aviso por e-mail ao autor vai pelo NOME), e há um
  // teto de nomes por lista.
  // O autor padrão também: assina toda foto fora de pasta de autor, mesmo sem
  // estar escrito no campo.
  const reservados = new Set([...creditos.values(), AUTOR_PADRAO].map(chavePasta));
  let assinaturas = 0;
  /** @param {any} f @param {{ autor: number, envio?: boolean }} onde */
  const autorDoArquivo = (f, onde) => {
    if (!onde.envio || typeof f.description !== 'string') return onde.autor;
    const nome = creditoDaDescricao(f.description);
    if (!nome || reservados.has(chavePasta(nome))) return onde.autor;
    const ja = aut.indexOf(nome);
    if (ja >= 0) return ja;
    if (assinaturas >= ENVIO_ASSINATURAS_POR_LISTA) return onde.autor;
    assinaturas++;
    return indiceAutor(nome);
  };
  /** @type {{ id: string, rk: string, caminho: string[], autor: number, atalho?: boolean, origem?: string, envio?: boolean, ajuste?: number }[]} */
  const fila = [{ id: raiz.id, rk: raiz.resourceKey, caminho: [], autor: 0 }];
  const vistas = new Set([raiz.id]);
  let semAcesso = 0;
  // Dentro de atalho (v3.7.1): a mesma foto em duas pastas do destino
  // ("Resolução Redes Sociais" e "Resolução Total", uma seleção "!Dia 1" e o
  // "Dia 1") vira UMA, a de mais bytes. Chave (v3.8.0): o mesmo atalho de
  // origem + mesmo autor + seção + nome + a HORA DA CAPTURA. Antes era só
  // seção + nome, e duas fotos diferentes de nome igual (o IMG_1234 do Dia 1 e
  // o do Dia 2, ou um da Mag e um seu) viravam uma só: sumiam fotos. Sem hora
  // de captura, não junta nunca: não arrisca.
  /** @type {Map<string, { secao: SecaoDrive, i: number }>} */
  const porNome = new Map();
  /** @type {Map<string, SecaoDrive>} */
  const secoes = new Map();
  // A reserva da ordem das seções (02/12/2026): a menor `modifiedTime` das
  // fotos sem hora de captura (JPG exportado sem EXIF). Só ordena; não entra
  // na listagem guardada.
  /** @type {Map<SecaoDrive, number>} */
  const reserva = new Map();
  /** @type {Record<string, string>} */
  const rk = {};
  let chamadas = 0, pastas = 1, total = 0, videos = 0, outros = 0, truncada = false;

  percurso:
  while (fila.length) {
    const atual = /** @type {{ id: string, rk: string, caminho: string[], autor: number, atalho?: boolean, origem?: string, envio?: boolean, ajuste?: number }} */ (fila.shift());
    const caminho = atual.caminho.join(' / ');
    let secao = secoes.get(caminho);
    if (!secao) {
      secao = { nome: atual.caminho[atual.caminho.length - 1] || '', caminho, fotos: [] };
      secoes.set(caminho, secao);
    }
    let pageToken = '';
    do {
      if (chamadas >= maxChamadas) { truncada = true; break percurso; }
      chamadas++;
      let pagina;
      try {
        pagina = await chamaDrive(chave, atual, pageToken);
      } catch (e) {
        // Destino de atalho que o Drive não abre (pasta privada, apagada):
        // pula ele, e não a galeria inteira.
        if (!atual.atalho || !(e instanceof DriveError)) throw e;
        semAcesso++;
        continue percurso;
      }
      for (const f of Array.isArray(pagina.files) ? pagina.files : []) {
        if (!f || typeof f.id !== 'string' || !ID_RE.test(f.id)) continue;
        const mime = typeof f.mimeType === 'string' ? f.mimeType : '';
        if (mime === SHORTCUT_MIME) {
          const sd = f.shortcutDetails && typeof f.shortcutDetails === 'object' ? f.shortcutDetails : null;
          const alvo = sd && sd.targetMimeType === FOLDER_MIME && typeof sd.targetId === 'string' && ID_RE.test(sd.targetId) ? sd.targetId : '';
          if (!alvo) { outros++; continue; }
          if (vistas.has(alvo)) continue;
          if (pastas < maxPastas) {
            pastas++;
            vistas.add(alvo);
            const rkAlvo = typeof sd.targetResourceKey === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(sd.targetResourceKey) ? sd.targetResourceKey : '';
            fila.push({ id: alvo, rk: rkAlvo, caminho: atual.caminho, autor: atual.autor, atalho: true, origem: atual.origem || alvo, envio: atual.envio, ajuste: atual.ajuste });
          } else {
            truncada = true;
          }
          continue;
        }
        if (mime === FOLDER_MIME) {
          if (vistas.has(f.id)) continue;
          vistas.add(f.id);
          const rkPasta = typeof f.resourceKey === 'string' ? f.resourceKey : '';
          const chaveDaPasta = chavePasta(f.name);
          const autorDaPasta = chaveDaPasta === CHAVE_AUTOR_PADRAO ? undefined : creditos.get(chaveDaPasta);
          if (autorDaPasta !== undefined) {
            // Pasta de autor: não é seção. Mesmo caminho do pai (não aumenta a
            // profundidade); as fotos dela levam o autor.
            if (pastas < maxPastas) {
              pastas++;
              fila.push({ id: f.id, rk: rkPasta, caminho: atual.caminho, autor: indiceAutor(autorDaPasta), envio: chaveDaPasta.startsWith('!'), ajuste: ajustes.get(chaveDaPasta) || 0 });
            } else {
              truncada = true;
            }
          } else if (atual.atalho && pastas < maxPastas) {
            // Dentro de um atalho tudo é transparente (v3.7.1, pedido do dono):
            // as subpastas do destino não viram seções. As etiquetas do topo
            // seguem as pastas do álbum (o ano, a banda), não as de onde as
            // fotos moram.
            pastas++;
            fila.push({ id: f.id, rk: rkPasta, caminho: atual.caminho, autor: atual.autor, atalho: true, origem: atual.origem, envio: atual.envio, ajuste: atual.ajuste });
          } else if (atual.caminho.length < GALERIA_MAX_PROFUNDIDADE && pastas < maxPastas) {
            pastas++;
            fila.push({ id: f.id, rk: rkPasta, caminho: [...atual.caminho, String(f.name || 'Sem nome').slice(0, 120)], autor: atual.autor, envio: atual.envio, ajuste: atual.ajuste });
          } else {
            truncada = true;
          }
          continue;
        }
        // Item 1f: tudo o que o Drive vê como imagem (JPEG, HEIC/HEIF, PNG,
        // WEBP, GIF e RAW) e todo vídeo entram na galeria.
        const tipo = tipoReal(f, mime);
        const ehImg = tipo.startsWith('image/');
        const ehVid = !ehImg && tipo.startsWith('video/');
        if (ehImg || ehVid) {
          const autor = autorDoArquivo(f, atual);
          const item = ehVid ? videoCompacto(f, autor) : fotoCompacta(f, autor, atual.ajuste || 0);
          if (atual.atalho) {
            const hora = ehVid ? 0 : Number(item[6]) || 0;
            const k = `${atual.origem || ''}\u0000${autor}\u0000${caminho}\u0000${String(f.name || '').toLowerCase()}\u0000${hora || f.id}`;
            const ja = porNome.get(k);
            if (ja) {
              if ((item[4] || 0) > (ja.secao.fotos[ja.i][4] || 0)) {
                ja.secao.fotos[ja.i] = item;
                if (typeof f.resourceKey === 'string' && f.resourceKey) rk[f.id] = f.resourceKey;
              }
              continue;
            }
            // Só lembra o que vai entrar: a posição precisa existir.
            if (total < GALERIA_MAX_FOTOS) porNome.set(k, { secao, i: secao.fotos.length });
          }
          if (total >= GALERIA_MAX_FOTOS) { truncada = true; continue; }
          total++;
          if (ehVid) videos++;
          secao.fotos.push(item);
          if (!ehVid && !item[6]) {
            const r = horaDoArquivo(f.modifiedTime);
            if (r && (!reserva.has(secao) || r < /** @type {number} */ (reserva.get(secao)))) reserva.set(secao, r);
          }
          if (typeof f.resourceKey === 'string' && f.resourceKey) rk[f.id] = f.resourceKey;
        } else {
          outros++;
        }
      }
      pageToken = typeof pagina.nextPageToken === 'string' ? pagina.nextPageToken : '';
    } while (pageToken);
  }

  // Live Photo: o .MOV/.MP4 de mesmo nome da foto deixa de ser um item e passa
  // a ser o "vídeo do Live Photo" dela.
  const pareados = pareiaLive(secoes.values());
  total -= pareados;
  videos -= pareados;
  for (const s of secoes.values()) s.fotos = ordenaSecao(s.fotos);
  // Raiz primeiro, depois as subpastas pela hora da primeira foto (a captura
  // mais antiga: "Shows no recreio" segue a ordem dos dias); subpasta sem
  // nenhuma hora vai depois das datadas, e empate cai na ordem natural do nome.
  // A ordem que o dono escreve (comOrdemDasSecoes) continua valendo por cima.
  // Seção vazia some (uma pasta só de subpastas não deixa um título solto).
  const lista = ordenaSecoesPorData([...secoes.values()].filter(s => s.fotos.length > 0), reserva);

  return { v: 3, pasta: raiz.id, em: new Date().toISOString(), truncada, secoes: lista, total, videos, outros, rk, aut, ch: chamadas, ...(semAcesso ? { sa: semAcesso } : {}) };
}

// Um Live Photo do iPhone é uma foto (.HEIC/.JPG) mais um vídeo de poucos
// segundos (.MOV) com o MESMO nome. Acima disto é um vídeo de verdade que por
// acaso tem o nome de uma foto.
const LIVE_DURACAO_MAX_S = 10;

/** @param {FotoDrive} f é um vídeo (extra numérico)? */
export const ehVideo = f => typeof f[7] === 'number';

/**
 * O vídeo do Live Photo de uma foto, ou null.
 * @param {FotoDrive} f
 * @returns {{ id: string, nome: string, bytes: number } | null}
 */
export function liveDe(f) {
  const l = f[7];
  return Array.isArray(l) ? { id: l[0], nome: l[1], bytes: l[2] } : null;
}

/** A listagem tem ao menos um vídeo (item)? @param {ListagemDrive} dados */
export function temVideo(dados) {
  for (const s of dados.secoes) for (const f of s.fotos) if (typeof f[7] === 'number') return true;
  return false;
}

/**
 * Casa cada vídeo curto com a foto de mesmo nome (sem extensão, sem diferenciar
 * maiúscula), da MESMA seção e do MESMO autor. A foto ganha o vídeo em `extra`
 * e o vídeo sai da seção. Vídeo sem foto de mesmo nome, ou longo, fica como
 * item. Devolve quantos vídeos foram absorvidos.
 * @param {Iterable<SecaoDrive>} secoes
 */
function pareiaLive(secoes) {
  let pareados = 0;
  for (const secao of secoes) {
    /** @type {Map<string, FotoDrive>} */
    const fotos = new Map();
    for (const f of secao.fotos) {
      if (typeof f[7] === 'number') continue;
      const k = `${f[5] || 0}\u0001${chaveDeNome(f[3])}`;
      if (!fotos.has(k)) fotos.set(k, f);
    }
    if (!fotos.size) continue;
    const resto = [];
    for (const f of secao.fotos) {
      if (typeof f[7] === 'number' && f[7] <= LIVE_DURACAO_MAX_S) {
        const par = fotos.get(`${f[5] || 0}\u0001${chaveDeNome(f[3])}`);
        if (par && par[7] == null) {
          par[5] = par[5] || 0;
          par[6] = par[6] || 0;
          par[7] = [f[0], f[3], f[4]];
          pareados++;
          continue;
        }
      }
      resto.push(f);
    }
    secao.fotos = resto;
  }
  return pareados;
}

/**
 * Raiz primeiro; as outras seções pela menor hora de captura (índice 6). Uma
 * seção sem NENHUMA hora de captura usa a reserva (a data do arquivo no Drive,
 * horaDoArquivo): é o JPG exportado, que perde o EXIF mas guarda a data da
 * exportação, logo depois do evento (a Banda do Clovis caía no fim dos "Shows
 * no recreio"). Sem as duas, no fim; empate: ordem natural do caminho.
 * @param {SecaoDrive[]} lista
 * @param {Map<SecaoDrive, number>} [reserva]
 * @returns {SecaoDrive[]}
 */
export function ordenaSecoesPorData(lista, reserva) {
  /** @type {Map<SecaoDrive, number>} */
  const primeira = new Map();
  for (const s of lista) {
    let min = Infinity;
    for (const f of s.fotos) { const h = f[6] || 0; if (h && h < min) min = h; }
    if (min === Infinity && reserva && reserva.get(s)) min = /** @type {number} */ (reserva.get(s));
    primeira.set(s, min);
  }
  return [...lista].sort((a, b) => {
    if (a.caminho === '') return -1;
    if (b.caminho === '') return 1;
    const ha = /** @type {number} */ (primeira.get(a)), hb = /** @type {number} */ (primeira.get(b));
    return ha !== hb ? (ha < hb ? -1 : 1) : ordemNatural(a.caminho, b.caminho);
  });
}

/**
 * A ordem de uma seção (01/12/2026, pedido do dono): pela hora da captura,
 * sempre, com um autor ou vários. Assim as fotos de câmeras diferentes se
 * intercalam na ordem em que aconteceram.
 * Quem não tem hora (o vídeo: o Drive não dá a hora de gravação; a foto sem
 * EXIF) pega a hora do arquivo anterior do MESMO autor pela ordem do nome e
 * fica depois dele. É o que põe o IMG_1234.MOV logo depois do IMG_1233.JPG.
 * A foto sem hora que vem antes de toda foto com hora pega a hora da seguinte
 * e fica antes dela.
 * O VÍDEO que vem antes de toda foto do autor pela ordem do nome (02/12/2026,
 * pedido do dono: "vídeo não pode passar na frente das fotos") vai para
 * depois da última foto do autor. Era o OsMun: "01 OsMun 2026 - Aftermovie
 * 4K.mp4" e os outros 16 vídeos editados abriam a galeria, na frente das 262
 * "LFC-OsMun_2026-001.jpg"... porque "0" vem antes de "L". A data de criação
 * no Drive não ajudaria: os vídeos subiram antes das fotos.
 * Sem hora nenhuma no autor, a ordem do nome, no fim (com a mesma regra do
 * vídeo). Empate: a ordem do nome (o vídeo da frente, depois de tudo).
 * @param {FotoDrive[]} fotos
 * @returns {FotoDrive[]}
 */
export function ordenaSecao(fotos) {
  const porNome = [...fotos].sort((a, b) => ordemNatural(a[3], b[3]));
  const n = porNome.length;
  /** @type {Map<FotoDrive, number>} */
  const hora = new Map();
  /** A posição no desempate; o vídeo da frente ganha `n` para ir para o fim do autor. @type {Map<FotoDrive, number>} */
  const pos = new Map(porNome.map((f, i) => [f, i]));
  /** @type {Map<number, FotoDrive[]>} */
  const porAutor = new Map();
  for (const f of porNome) {
    const a = f[5] || 0;
    if (!porAutor.has(a)) porAutor.set(a, []);
    /** @type {FotoDrive[]} */ (porAutor.get(a)).push(f);
  }
  for (const lista of porAutor.values()) {
    const primeiraFoto = lista.findIndex(f => !ehVideo(f));
    const primeiraHora = (lista.find(f => f[6]) || [])[6] || 0;
    let ultimaHora = 0;
    for (const f of lista) if ((f[6] || 0) > ultimaHora) ultimaHora = f[6] || 0;
    let ultima = 0;
    lista.forEach((f, i) => {
      const h = f[6] || 0;
      if (i < primeiraFoto) { // vídeo antes de toda foto do autor: vai para o fim dele
        if (ultimaHora) hora.set(f, ultimaHora);
        pos.set(f, /** @type {number} */ (pos.get(f)) + n);
      } else if (h) { ultima = h; hora.set(f, h); }
      else if (ultima) hora.set(f, ultima);
      else if (primeiraHora) hora.set(f, primeiraHora);
    });
  }
  return porNome.sort((a, b) => {
    const ha = hora.get(a) || 0, hb = hora.get(b) || 0;
    if (ha && hb && ha !== hb) return ha - hb;
    if (!ha !== !hb) return ha ? -1 : 1;
    return /** @type {number} */ (pos.get(a)) - /** @type {number} */ (pos.get(b));
  });
}

/**
 * @param {any} f arquivo como a API devolve
 * @param {number} autor índice do autor em `aut`
 * @param {number} [ajuste] minutos de ajuste de relógio da pasta de autor (#440); só a ORDEM muda
 * @returns {FotoDrive}
 */
function fotoCompacta(f, autor, ajuste = 0) {
  const meta = f.imageMediaMetadata && typeof f.imageMediaMetadata === 'object' ? f.imageMediaMetadata : {};
  let w = Number.isInteger(meta.width) && meta.width > 0 ? meta.width : 0;
  let h = Number.isInteger(meta.height) && meta.height > 0 ? meta.height : 0;
  // rotation = quartos de volta da orientação EXIF. O lh3 já entrega a foto
  // girada, então em 90°/270° a largura exibida é a altura armazenada — sem
  // isto a grade reservaria uma caixa deitada para uma foto em pé.
  if (meta.rotation === 1 || meta.rotation === 3) [w, h] = [h, w];
  const bytes = Number.parseInt(String(f.size || '0'), 10);
  /** @type {FotoDrive} */
  const foto = [f.id, w, h, String(f.name || '').slice(0, NOME_MAX), Number.isFinite(bytes) && bytes > 0 ? bytes : 0];
  const horaCrua = horaDaFoto(meta.time);
  const hora = horaCrua && ajuste ? somaMinutosNaHora(horaCrua, ajuste) : horaCrua;
  const criada = criadaEmMin(f.createdTime);
  if (autor || hora || criada) { foto[5] = autor; if (hora) foto[6] = hora; }
  if (criada) { foto[6] = foto[6] || 0; foto[7] = null; foto[8] = criada; }
  return foto;
}

/**
 * Um vídeo da pasta como item da listagem: [id, l, a, nome, bytes, autor, 0,
 * duração em segundos]. O Drive guarda a largura/altura do vídeo SEM a rotação
 * do aparelho (um vídeo em pé costuma vir deitado): é só a proporção da caixa
 * até a miniatura chegar.
 * @param {any} f arquivo como a API devolve
 * @param {number} autor índice do autor em `aut`
 * @returns {FotoDrive}
 */
function videoCompacto(f, autor) {
  const meta = f.videoMediaMetadata && typeof f.videoMediaMetadata === 'object' ? f.videoMediaMetadata : {};
  const w = Number.isInteger(meta.width) && meta.width > 0 ? meta.width : 0;
  const h = Number.isInteger(meta.height) && meta.height > 0 ? meta.height : 0;
  const ms = Number(meta.durationMillis);
  const dur = Number.isFinite(ms) && ms > 0 ? Math.round(ms / 1000) : 0;
  const bytes = Number.parseInt(String(f.size || '0'), 10);
  /** @type {FotoDrive} */
  const video = [f.id, w, h, String(f.name || '').slice(0, NOME_MAX), Number.isFinite(bytes) && bytes > 0 ? bytes : 0, autor, 0, dur];
  const criada = criadaEmMin(f.createdTime);
  if (criada) video[8] = criada;
  return video;
}

const EXT_IMAGEM = new Set(['heic', 'heif', 'dng', 'arw', 'cr2', 'cr3', 'nef', 'raf', 'orf', 'rw2']);
const EXT_VIDEO = new Set(['mov', 'mp4', 'm4v']);
/**
 * O tipo do arquivo para a galeria. Alguns HEIC, RAW e vídeos chegam ao Drive
 * como `application/octet-stream` (depende do aparelho que enviou) e ficavam
 * de fora (#267). A extensão decide, mas SÓ quando o próprio Drive fez uma
 * miniatura: sem ela o item seria um quadro quebrado na grade.
 * @param {any} f arquivo como a API devolve
 * @param {string} mime
 */
function tipoReal(f, mime) {
  if (mime !== 'application/octet-stream' || f.hasThumbnail !== true) return mime;
  const ext = (/\.([A-Za-z0-9]{1,5})$/.exec(String(f.name || '')) || [])[1];
  const e = ext ? ext.toLowerCase() : '';
  return EXT_IMAGEM.has(e) ? 'image/' : EXT_VIDEO.has(e) ? 'video/' : mime;
}

/**
 * `createdTime` do Drive → minutos desde EPOCA_CRIADA_MS, ou 0 quando falta,
 * é inválido ou é mais velho que a janela das "fotos novas" (nunca será nova
 * para quem volta dentro da janela).
 * @param {unknown} t
 */
export function criadaEmMin(t) {
  const ms = typeof t === 'string' ? Date.parse(t) : NaN;
  if (!Number.isFinite(ms)) return 0;
  if (Date.now() - ms > NOVAS_JANELA_DIAS * 86_400_000) return 0;
  const m = Math.floor((ms - EPOCA_CRIADA_MS) / 60_000);
  return m > 0 ? m : 0;
}

/**
 * @param {string} chave
 * @param {{ id: string, rk: string }} pasta
 * @param {string} pageToken
 * @param {boolean} [soPastas] só as subpastas (o índice de capítulos)
 */
async function chamaDrive(chave, pasta, pageToken, soPastas = false) {
  const params = new URLSearchParams({
    q: `'${pasta.id}' in parents and trashed = false${soPastas ? ` and mimeType = '${FOLDER_MIME}'` : ''}`,
    fields: soPastas ? CAMPOS_PASTAS : CAMPOS,
    pageSize: '1000',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    key: chave,
  });
  if (pageToken) params.set('pageToken', pageToken);
  /** @type {Record<string, string>} */
  const headers = { Accept: 'application/json' };
  if (pasta.rk) headers['X-Goog-Drive-Resource-Keys'] = `${pasta.id}/${pasta.rk}`;
  let res;
  try {
    res = await fetch(`${DRIVE_FILES}?${params}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    // Sem a URL na mensagem: ela carrega a chave.
    throw new DriveError('falha', 'O Google Drive não respondeu a tempo. Tente de novo em instantes.');
  }
  if (!res.ok) throw await erroDaApi(res);
  return /** @type {any} */ (await res.json());
}

/**
 * Traduz o erro da API no conserto que o dono precisa fazer.
 * @param {Response} res
 * @returns {Promise<DriveError>}
 */
export async function erroDaApi(res) {
  /** @type {any} */
  let corpo = null;
  try { corpo = await res.json(); } catch { /* corpo não-JSON */ }
  const err = corpo && corpo.error ? corpo.error : {};
  const razoes = [
    ...(Array.isArray(err.errors) ? err.errors.map((/** @type {any} */ e) => e && e.reason) : []),
    ...(Array.isArray(err.details) ? err.details.map((/** @type {any} */ d) => d && d.reason) : []),
  ].filter(Boolean).map(String);
  const tem = (/** @type {string} */ r) => razoes.includes(r);
  const msg = String(err.message || '');

  if (tem('API_KEY_INVALID') || /API key not valid/i.test(msg)) {
    return new DriveError('chave-invalida', 'A chave da Drive API foi recusada pelo Google (inválida ou apagada).');
  }
  if (razoes.some(r => /^API_KEY_.*_BLOCKED$/.test(r)) || tem('API_KEY_SERVICE_BLOCKED')) {
    return new DriveError('chave-restrita', 'A chave existe, mas está restrita de um jeito que bloqueia o Worker (site, IP ou API errada).');
  }
  if (tem('accessNotConfigured') || tem('SERVICE_DISABLED')) {
    return new DriveError('api-desligada', 'A Google Drive API não está ativada no projeto do Google Cloud desta chave.');
  }
  if (res.status === 429 || tem('rateLimitExceeded') || tem('userRateLimitExceeded') || tem('dailyLimitExceeded') || tem('downloadQuotaExceeded')) {
    return new DriveError('limite', 'O Google limitou as consultas por um momento. Tente de novo em alguns minutos.');
  }
  if (res.status === 404 || res.status === 403) {
    return new DriveError('pasta-inacessivel', 'O Drive não deixa ler esta pasta: confira se ela está compartilhada como "Qualquer pessoa com o link" e se o link no projeto está certo.');
  }
  return new DriveError('falha', `O Google Drive respondeu com erro ${res.status}.`);
}

/**
 * Procura uma foto na listagem.
 * @param {ListagemDrive} dados
 * @param {string} id
 * @returns {FotoDrive | null}
 */
export function achaFoto(dados, id) {
  for (const s of dados.secoes) {
    for (const f of s.fotos) if (f[0] === id) return f;
  }
  return null;
}

/**
 * Procura um ARQUIVO para baixar: o item da listagem OU o vídeo de um Live
 * Photo (que não é item). `foto` é sempre o item dono (é dele que valem
 * ocultar, remoção e capítulo); `arquivo` é o que se entrega.
 * @param {ListagemDrive} dados
 * @param {string} id
 * @returns {{ foto: FotoDrive, arquivo: FotoDrive, live: boolean } | null}
 */
export function achaArquivo(dados, id) {
  for (const s of dados.secoes) {
    for (const f of s.fotos) {
      if (f[0] === id) return { foto: f, arquivo: f, live: false };
      const l = f[7];
      if (Array.isArray(l) && l[0] === id) return { foto: f, arquivo: [l[0], 0, 0, l[1], l[2], f[5] || 0, f[6] || 0], live: true };
    }
  }
  return null;
}

/** @param {string} id */
export const idDriveValido = id => ID_RE.test(id);

/**
 * A listagem sem as fotos que o dono ocultou (pedido de remoção, foto ruim).
 * Seção que fica vazia sai; o total acompanha. Sem nada oculto, devolve a
 * MESMA listagem (nenhuma cópia por visita).
 * @param {ListagemDrive} dados
 * @param {readonly string[] | undefined} ocultas
 * @returns {ListagemDrive}
 */
export function semOcultas(dados, ocultas) {
  if (!ocultas || !ocultas.length) return dados;
  const fora = new Set(ocultas);
  const secoes = dados.secoes
    .map(s => ({ ...s, fotos: s.fotos.filter(f => !fora.has(f[0])) }))
    .filter(s => s.fotos.length);
  const total = secoes.reduce((n, s) => n + s.fotos.length, 0);
  return { ...dados, secoes, total };
}

/**
 * O ID do Drive de uma das "Fotos de capa" do projeto (link do lh3 ou do
 * Drive), ou ''. Outro endereço não entra: é do ID do Drive que sai o /f/.
 * @param {unknown} url
 */
export function idDaCapa(url) {
  if (typeof url !== 'string') return '';
  const m = url.match(/^https:\/\/lh3\.googleusercontent\.com\/d\/([\w-]+)/)
    || url.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)/)
    || url.match(/^https:\/\/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:.*&)?id=([\w-]+)/);
  return m && ID_RE.test(m[1]) ? m[1] : '';
}

/**
 * Lista de fotos ocultas como o evento grava: IDs do Drive válidos, sem
 * repetição, no máximo GALERIA_MAX_OCULTAS. Qualquer outra forma vira lista
 * vazia — este campo decide o que o público vê, não pode guardar lixo.
 * @param {unknown} v
 * @returns {string[]}
 */
export function normalizaOcultas(v) {
  if (!Array.isArray(v)) return [];
  const out = new Set();
  for (const id of v) {
    if (typeof id === 'string' && ID_RE.test(id)) out.add(id);
    if (out.size >= GALERIA_MAX_OCULTAS) break;
  }
  return [...out];
}

/**
 * O projeto com as capas que o PÚBLICO pode ver: sem as fotos ocultas em
 * `photos`, `thumbnailUrl` e `capasEventos` (6.13.1). Ocultar é o que o dono
 * faz quando alguém pede para tirar uma foto, e a capa não pode ficar de fora
 * disso. Toda página que mostra capa passa por aqui; o painel mostra o registro
 * cru. A próxima capa assume o lugar; sem nenhuma, é um projeto sem capa.
 *
 * O endereço é conferido pelos pedaços com cara de ID, e não por `idDaCapa`:
 * um formato que ela não conhece (http, link antigo do Drive) deixaria a foto
 * passar, e aqui o erro tem de ser para o lado de esconder.
 * @template {Record<string, any>} T
 * @param {T} evento
 * @returns {T}
 */
export function comCapasVisiveis(evento) {
  const ocultas = new Set(normalizaOcultas(evento.fotosOcultas));
  if (!ocultas.size) return evento;
  const visivel = (/** @type {unknown} */ url) => !(String(url ?? '').match(/[\w-]{10,}/g) || []).some(id => ocultas.has(id));
  // O texto alternativo casa com a foto pela posição: os dois saem juntos.
  const alts = Array.isArray(evento.photoAlts) ? evento.photoAlts : [];
  const ficam = (Array.isArray(evento.photos) ? evento.photos : []).map((url, i) => ({ url, alt: alts[i] ?? '' })).filter(f => visivel(f.url));
  const porEvento = evento.capasEventos && typeof evento.capasEventos === 'object' ? evento.capasEventos : {};
  return {
    ...evento,
    photos: ficam.map(f => f.url),
    photoAlts: ficam.map(f => f.alt),
    thumbnailUrl: visivel(evento.thumbnailUrl) ? evento.thumbnailUrl : ficam[0]?.url || '',
    capasEventos: Object.fromEntries(Object.entries(porEvento).filter(([, id]) => visivel(id))),
  };
}

/**
 * A faixa de fotos da página do projeto (`event.faixaFotos`, #249): ids do Drive
 * na ORDEM em que o dono marcou, sem repetição, no máximo FAIXA_MAX_FOTOS.
 * Qualquer outra forma vira lista vazia.
 * @param {unknown} v
 * @returns {string[]}
 */
export function normalizaFaixa(v) {
  if (!Array.isArray(v)) return [];
  const out = new Set();
  for (const id of v) {
    if (typeof id === 'string' && ID_RE.test(id)) out.add(id);
    if (out.size >= FAIXA_MAX_FOTOS) break;
  }
  return [...out];
}

/**
 * Fotos escondidas A PEDIDO de um visitante e ainda sem decisão do dono
 * (`event.ocultasPendentes`): `{ id, em, pedido }` — a foto, quando saiu da
 * galeria (ISO) e o id do pedido de remoção que a escondeu. Tudo o que a
 * lista aceita já está em `fotosOcultas` (a pendência é uma marca sobre uma
 * foto oculta, não um segundo mecanismo de ocultar): com `ocultas`, entrada
 * de foto que não está oculta é descartada. IDs válidos, sem repetição, data
 * válida (normalizada), pedido hexadecimal ou vazio, no máximo
 * GALERIA_MAX_OCULTAS. Qualquer outra forma vira lista vazia.
 * @param {unknown} v
 * @param {readonly string[]} [ocultas] as fotos ocultas do mesmo evento
 * @returns {{ id: string, em: string, pedido: string }[]}
 */
export function normalizaPendentes(v, ocultas) {
  if (!Array.isArray(v)) return [];
  const permitidas = ocultas ? new Set(ocultas) : null;
  /** @type {Map<string, { id: string, em: string, pedido: string }>} */
  const out = new Map();
  for (const e of v) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
    const { id, em, pedido } = /** @type {Record<string, unknown>} */ (e);
    if (typeof id !== 'string' || !ID_RE.test(id) || out.has(id)) continue;
    if (permitidas && !permitidas.has(id)) continue;
    const t = typeof em === 'string' ? new Date(em).getTime() : NaN;
    if (!Number.isFinite(t)) continue;
    out.set(id, {
      id,
      em: new Date(t).toISOString(),
      pedido: typeof pedido === 'string' && /^[a-f0-9]{1,64}$/.test(pedido) ? pedido : '',
    });
    if (out.size >= GALERIA_MAX_OCULTAS) break;
  }
  return [...out.values()];
}

/**
 * A capa de um projeto na home: no cartão da grade e no cartão grande do
 * destaque. Projeto com "Texto de abertura" e sem `thumbnailUrl` (álbum que
 * nunca teve capa cadastrada) usa a mesma foto que a abertura do álbum usa
 * (src/ui/album.js, `heroi`): a primeira "Foto de capa" do projeto e, se não
 * houver, a primeira capa de capítulo escolhida (`capasEventos`). Só o próprio
 * registro do evento: nada de leitura nova ao Drive na home. Nunca uma foto
 * oculta (`comCapasVisiveis`).
 * @param {import('./tipos.js').Evento} registro
 * @returns {string}
 */
export function capaDoCartao(registro) {
  const e = comCapasVisiveis(registro);
  if (e.thumbnailUrl) return e.thumbnailUrl;
  if (!String(e.galeriaAbertura || '').trim()) return '';
  const daLista = Array.isArray(e.photos) ? e.photos.find(u => typeof u === 'string' && u) : '';
  if (daLista) return daLista;
  const escolhidas = e.capasEventos && typeof e.capasEventos === 'object' ? Object.values(e.capasEventos) : [];
  const id = escolhidas.find(v => typeof v === 'string' && /^[A-Za-z0-9_-]{10,200}$/.test(v));
  return id ? urlLh3(id, 1200) : '';
}

/**
 * URL da foto redimensionada pelo próprio Google (lh3), sem chave. A largura é
 * o lado HORIZONTAL; o lh3 não amplia além do original.
 * @param {string} id
 * @param {number} largura
 */
export function urlLh3(id, largura) {
  return `https://lh3.googleusercontent.com/d/${id}=w${Math.max(1, Math.round(largura))}`;
}

/**
 * URL do ARQUIVO ORIGINAL pela Drive API (byte a byte). Leva a chave — só
 * para uso do servidor, nunca para a página.
 * @param {string} id
 * @param {string} chave
 */
export function urlOriginal(id, chave) {
  const p = new URLSearchParams({ alt: 'media', supportsAllDrives: 'true', key: chave });
  return `${DRIVE_FILES}/${id}?${p}`;
}

const ASCII_RE = /^[\p{ASCII}]*$/u;

/**
 * Chave de comparação do nome de uma foto: sem a extensão (a pasta do
 * Instagram costuma ser .jpg e o original .heic/.png/.JPG), sem diferenciar
 * maiúscula e com a forma Unicode normalizada (o Drive devolve "Cerimônia"
 * composto ou decomposto, conforme quem enviou).
 *
 * `normalize()` é a parte cara (passa pelo ICU) e só muda o resultado quando
 * há caractere fora do ASCII — "IMG_0001.jpg" não tem o que normalizar. Nome
 * 100% ASCII pula a chamada; sobra uma `toLowerCase()` só, na ordem que
 * importa para o Unicode (normaliza e depois minuscula).
 * @param {string} nome
 */
export function chaveDeNome(nome) {
  const ponto = nome.lastIndexOf('.');
  const base = ponto > 0 ? nome.slice(0, ponto) : nome;
  return (ASCII_RE.test(base) ? base : base.normalize('NFC')).toLowerCase().trim();
}

// Marca que o fotógrafo costuma pôr no arquivo exportado para o Instagram, no
// fim ou NO MEIO do nome (v3.7.2: o modelo de exportação do dono põe antes do
// número, "Zenite_lowres-07.jpg" para "Zenite-07.jpg",
// "FestaJunina-2026-lowres-12.jpg" para "FestaJunina-2026-12.jpg"): "insta",
// "instagram", "ig", "redes", "lowres" ou "low-res", como palavra separada por
// espaço, ponto, "_" ou "-". Só vale quando NÃO há arquivo de nome igual.
const MARCA_IG = /[\s._-]+(?:instagram|insta|ig|redes|lowres|low[\s._-]res)(?=$|[\s._-])/g;
/** Filtro barato antes da regex: o nome tem alguma das marcas? @param {string} k */
const temMarca = k => k.includes('ig') || k.includes('insta') || k.includes('redes') || k.includes('low');
// Última tentativa (v3.7.2): os modelos de exportação mudam de projeto para
// projeto ("_social-274", "-downsided-23", "_lowres-07"). Vale o arquivo do
// Instagram que tem UMA palavra a mais que o original (palavra = só letras, 2+;
// número nunca sai), com "-", "_", "+", ponto e espaço valendo o mesmo.
const SEPARADORES = /[\s._+-]+/;
const PALAVRA = /^\p{L}{2,}$/u;
/** @param {string} k */
const semSeparadores = k => k.split(SEPARADORES).filter(Boolean).join('-');

/**
 * Candidato da pasta do Instagram, em lista encadeada (na ordem da listagem):
 * um objeto por foto, sem o array por nome que a versão anterior alocava.
 * @typedef {{ caminho: string, foto: FotoDrive, prox: Cand | null }} Cand
 */
/**
 * O índice de nomes de UMA listagem do Instagram, montado uma vez por listagem
 * (não por galeria nem por visita): chave do nome → candidatos.
 * @typedef {{ exato: Map<string, Cand>, semSufixo: Map<string, Cand>, semPalavra: Map<string, Cand> }} IndiceIg
 */
/** @type {WeakMap<ListagemDrive, IndiceIg>} */
const indices = new WeakMap();

/** Minúscula e NFC uma vez só por seção (o caminho é comparado por fotos). */
/** @param {string} caminho */
const caminhoChave = caminho => (ASCII_RE.test(caminho) ? caminho : caminho.normalize('NFC')).toLowerCase();

/**
 * @param {Map<string, Cand>} m
 * @param {string} k
 * @param {Cand} v
 */
function poe(m, k, v) {
  const c = m.get(k);
  if (!c) { m.set(k, v); return; }
  let ult = c;
  while (ult.prox) ult = ult.prox;
  ult.prox = v;
}

/** @param {ListagemDrive} ig @returns {IndiceIg} */
function indiceDoIg(ig) {
  const guardado = indices.get(ig);
  if (guardado) return guardado;
  /** @type {IndiceIg} */
  const indice = { exato: new Map(), semSufixo: new Map(), semPalavra: new Map() };
  for (const s of ig.secoes) {
    const caminho = caminhoChave(s.caminho);
    for (const foto of s.fotos) {
      if (typeof foto[7] === 'number') continue; // vídeo da pasta do Instagram não casa com foto
      const k = chaveDeNome(foto[3]);
      poe(indice.exato, k, { caminho, foto, prox: null });
      if (temMarca(k)) {
        const sem = k.replace(MARCA_IG, '');
        if (sem !== k && sem) {
          poe(indice.semSufixo, sem, { caminho, foto, prox: null });
          poe(indice.semPalavra, semSeparadores(sem), { caminho, foto, prox: null });
        }
      }
      const partes = k.split(SEPARADORES).filter(Boolean);
      if (partes.length >= 3) {
        for (let i = 0; i < partes.length; i++) {
          if (!PALAVRA.test(partes[i])) continue;
          poe(indice.semPalavra, [...partes.slice(0, i), ...partes.slice(i + 1)].join('-'), { caminho, foto, prox: null });
        }
      }
    }
  }
  indices.set(ig, indice);
  return indice;
}

/** @type {WeakMap<ListagemDrive, FotoDrive[]>} */
const planos = new WeakMap();

/**
 * Os arquivos da pasta do Instagram numa lista só, na ordem da listagem — a
 * posição de cada um é o que o casamento guardado grava no lugar do id. Não
 * passa pelo índice de nomes: remontar um casamento guardado não pode pagar a
 * normalização dos nomes que o guardado existe para evitar.
 * @param {ListagemDrive} ig
 */
function planoDoIg(ig) {
  let plano = planos.get(ig);
  if (!plano) { plano = ig.secoes.flatMap(s => s.fotos); planos.set(ig, plano); }
  return plano;
}

/** @type {WeakMap<ListagemDrive, { ig: ListagemDrive, mapa: Map<string, FotoDrive> }>} */
const casamentos = new WeakMap();

/**
 * Quais fotos da galeria têm versão na pasta do Instagram.
 *
 * Regra (também no README): o arquivo do Instagram
 * casa com o da galeria pelo NOME SEM EXTENSÃO, sem diferenciar maiúscula
 * ("010.JPG" casa com "010.jpg" e com "010.heic"); na falta de um nome igual,
 * vale o nome do Instagram com uma marca "insta", "ig", "instagram", "redes"
 * ou "lowres" a mais, no fim ou no meio ("Zenite_lowres-07" casa com
 * "Zenite-07", v3.7.2); por último, o com UMA palavra qualquer a mais e os
 * separadores (-, _, +, ponto, espaço) valendo o mesmo ("PiauiFut+2026_social-274"
 * casa com "PiauiFut+2026-274"). Com nomes repetidos em subpastas diferentes, vale o da
 * MESMA subpasta; sobrando mais de um, o primeiro em ordem natural. Foto sem
 * par fica fora do mapa — a página não oferece "para redes" para ela e o
 * download responde 404.
 *
 * Custo (o plano gratuito dá 10 ms de CPU por invocação): só olha o que a
 * listagem já trouxe (nenhuma chamada ao Drive); o índice de nomes do
 * Instagram é montado UMA vez por listagem dele; nome ASCII não passa por
 * `normalize()`. Medido com 6000 fotos de cada lado (config.js): ~6,5 ms de CPU
 * no node, contra 7 ms (melhor caso) e 15–37 ms (mediana) antes. Mesmo assim,
 * `casaRedesCacheado` guarda o RESULTADO (alguns KB) ao lado da listagem, e
 * um isolate novo remonta o mapa por id, sem refazer a comparação de nomes.
 * @param {ListagemDrive} galeria
 * @param {ListagemDrive} ig
 * @returns {Map<string, FotoDrive>} id da foto da galeria → arquivo da pasta do Instagram
 */
export function casaRedes(galeria, ig) {
  const guardado = casamentos.get(galeria);
  if (guardado && guardado.ig === ig) return guardado.mapa;

  const { exato, semSufixo, semPalavra } = indiceDoIg(ig);
  /** @param {Cand | undefined} cands @param {string} caminho */
  const escolhe = (cands, caminho) => {
    if (!cands) return null;
    // A lista de cada seção já está em ordem natural: o primeiro é o primeiro.
    for (let c = cands; c; c = /** @type {Cand} */ (c.prox)) if (c.caminho === caminho) return c.foto;
    return cands.foto;
  };

  /** @type {Map<string, FotoDrive>} */
  const mapa = new Map();
  for (const s of galeria.secoes) {
    const caminho = caminhoChave(s.caminho);
    for (const f of s.fotos) {
      if (typeof f[7] === 'number') continue; // vídeo não tem versão "para redes"
      const k = chaveDeNome(f[3]);
      const par = escolhe(exato.get(k), caminho) || escolhe(semSufixo.get(k), caminho)
        || (semPalavra.size ? escolhe(semPalavra.get(semSeparadores(k)), caminho) : null);
      if (par) mapa.set(f[0], par);
    }
  }
  casamentos.set(galeria, { ig, mapa });
  return mapa;
}

/** @param {ListagemDrive} galeria @param {ListagemDrive} ig */
const chaveCasamento = (galeria, ig) =>
  `https://fotos.invalid/__galeria/redes/${galeria.pasta}/${ig.pasta}/${Date.parse(galeria.em) || 0}/${Date.parse(ig.em) || 0}/${hashCreditos(galeria.secoes.map(sc => sc.caminho).join('|'))}/r2`;
// `/r2` (v3.7.2): a regra de casamento mudou (marca no meio do nome); o que foi
// guardado com a regra antiga não vale mais.

/**
 * `casaRedes` com o resultado guardado na Cache API, ao lado das listagens e
 * com o mesmo prazo (GALERIA_LISTA_TTL_S). A chave leva o instante de cada
 * listagem (`em`): releitura forçada ou lista nova = chave nova, então o
 * casamento nunca é de uma lista que já não é a que está na mão. Guarda só
 * posições (para cada foto da galeria, na ordem da listagem, a posição do
 * arquivo do Instagram ou -1: ~7 bytes por foto); no isolate novo, o mapa é
 * remontado por posição, sem normalizar nem comparar nome nenhum.
 *
 * Custo de subrequisição: +1 `match` (e +1 `put` quando precisa calcular).
 * Está na conta da config (GALERIA_MAX_CHAMADAS_IG).
 * @param {ListagemDrive} galeria
 * @param {ListagemDrive} ig
 * @returns {Promise<Map<string, FotoDrive>>}
 */
export async function casaRedesCacheado(galeria, ig) {
  const memoria = casamentos.get(galeria);
  if (memoria && memoria.ig === ig) return memoria.mapa;

  const store = cacheStore();
  const chave = chaveCasamento(galeria, ig);
  if (store) {
    try {
      const hit = await store.match(chave);
      if (hit) {
        const mapa = remontaCasamento(galeria, ig, /** @type {unknown} */ (await hit.json()));
        if (mapa) { casamentos.set(galeria, { ig, mapa }); return mapa; }
      }
    } catch (e) {
      console.error('galeria: leitura do casamento "para redes" falhou', e);
    }
  }

  const mapa = casaRedes(galeria, ig);
  if (store) {
    try {
      const posicao = new Map(planoDoIg(ig).map((f, i) => [f, i]));
      /** @type {number[]} */
      const posicoes = [];
      for (const s of galeria.secoes) for (const f of s.fotos) {
        const par = mapa.get(f[0]);
        posicoes.push(par ? /** @type {number} */ (posicao.get(par)) : -1);
      }
      await store.put(chave, new Response(JSON.stringify(posicoes), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${GALERIA_LISTA_TTL_S}` },
      }));
    } catch (e) {
      console.error('galeria: escrita do casamento "para redes" falhou', e);
    }
  }
  return mapa;
}

/**
 * Remonta o mapa a partir das posições guardadas. Qualquer coisa fora do
 * formato (tamanho diferente da galeria, posição fora da lista do Instagram)
 * descarta o guardado (null): o chamador recalcula, nunca serve um casamento
 * que não confere com as listas.
 * @param {ListagemDrive} galeria
 * @param {ListagemDrive} ig
 * @param {unknown} posicoes
 * @returns {Map<string, FotoDrive> | null}
 */
function remontaCasamento(galeria, ig, posicoes) {
  if (!Array.isArray(posicoes)) return null;
  const alvos = planoDoIg(ig);
  let i = 0;
  /** @type {Map<string, FotoDrive>} */
  const mapa = new Map();
  for (const s of galeria.secoes) {
    for (const f of s.fotos) {
      const j = posicoes[i++];
      if (j === -1) continue;
      if (!Number.isInteger(j) || j < 0 || j >= alvos.length) return null;
      mapa.set(f[0], alvos[j]);
    }
  }
  return i === posicoes.length ? mapa : null;
}

/**
 * A pasta do Instagram de um projeto, ou null quando não há uma de verdade:
 * sem link, link que não é de pasta, ou — o caso fácil de errar ao colar —
 * a MESMA pasta da galeria. Nesse último, "para redes" entregaria o próprio
 * original como se fosse a versão preparada (e leria a pasta duas vezes), então
 * é tratado como se não houvesse pasta do Instagram.
 * @param {{ driveUrl?: unknown, driveUrlInstagram?: unknown }} event
 * @returns {{ id: string, resourceKey: string } | null}
 */
export function pastaInstagram(event) {
  const ig = pastaDoDrive(event.driveUrlInstagram);
  if (!ig) return null;
  const galeria = pastaDoDrive(event.driveUrl);
  return galeria && galeria.id === ig.id ? null : ig;
}

// ---------------------------------------------------------------------------
// Galeria por capítulos (v3.1)
// ---------------------------------------------------------------------------
// Com "Galeria por capítulos" ligado no projeto, cada subpasta de PRIMEIRO
// nível da pasta do projeto é uma página (`/galeria/<slug>/<capitulo>`) e a
// raiz vira um índice de cartões. O índice custa UMA página da API (só as
// subpastas); o capítulo é lido com `listaPasta` como se a subpasta fosse a
// raiz. Fotos soltas na raiz não aparecem neste modo; quem avisa o dono é o
// "Pastas e links…" do painel (`fotosSoltas`, #266).
//
// Quem aparece nas rotas é o `slug` do capítulo, feito do nome da pasta; o ID
// da pasta nunca vem do navegador — o servidor o acha aqui, na lista que ele
// mesmo leu do Drive.

/**
 * @typedef {{ id: string, rk: string, bruto: string, nome: string, slug: string }} Capitulo
 * @typedef {{ v: 1, pasta: string, em: string, truncada: boolean, caps: Capitulo[] }} CapitulosDrive
 */

// Slugs que colidiriam com rotas da própria galeria.
const SLUGS_RESERVADOS = new Set(['baixar', 'sitemap', 'mosaico']);
const ANO_RE = /^(?:19|20)\d{2}(?!\d)/;

/**
 * O nome do capítulo como a página o mostra: sem controle, "_" vira espaço,
 * espaços repetidos somem e o prefixo de ordenação ("01 - ", "2. ") cai — mas
 * ano ("2026 - Formatura") fica. Nome que ficaria vazio volta como estava.
 * @param {unknown} bruto
 */
export function nomeDeCapitulo(bruto) {
  const base = String(bruto == null ? '' : bruto).replace(CONTROLE_RE, ' ').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  const sem = base.replace(/^\d{1,2}\s*[-.)–]\s+/, '').trim();
  return (sem || base || 'Sem nome').slice(0, 80);
}

/** a-z, 0-9 e hífen, sem acento; no máximo 60. @param {string} nome */
export function slugBaseDeCapitulo(nome) {
  const s = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return s || 'capitulo';
}

/**
 * Anos (nome que começa com 19xx/20xx) do mais novo para o mais velho; depois
 * os demais, em ordem natural. Empate de ano: ordem natural do nome.
 * @param {{ nome: string }} a
 * @param {{ nome: string }} b
 */
export function ordemDeCapitulos(a, b) {
  const ya = ANO_RE.exec(a.nome), yb = ANO_RE.exec(b.nome);
  if (ya && yb) return Number(yb[0]) - Number(ya[0]) || ordemNatural(a.nome, b.nome);
  if (ya) return -1;
  if (yb) return 1;
  return ordemNatural(a.nome, b.nome);
}

/**
 * @param {{ id: string, rk: string, bruto: string }[]} pastas
 * @returns {Capitulo[]}
 */
function montaCapitulos(pastas) {
  const itens = pastas.map(p => ({ ...p, nome: nomeDeCapitulo(p.bruto) })).sort((a, b) => ordemDeCapitulos(a, b) || (a.id < b.id ? -1 : 1));
  const usados = new Set(SLUGS_RESERVADOS);
  return itens.map(p => {
    const base = slugBaseDeCapitulo(p.nome);
    let slug = base;
    if (usados.has(slug)) {
      const curto = p.id.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4) || 'x';
      slug = `${base.slice(0, 55)}-${curto}`.replace(/-+/g, '-');
      for (let i = 2; usados.has(slug); i++) slug = `${base.slice(0, 50)}-${curto}-${i}`;
    }
    usados.add(slug);
    return { id: p.id, rk: p.rk, bruto: p.bruto, nome: p.nome, slug };
  });
}

/**
 * A ordem escolhida pelo dono (`galeriaOrdem`: um nome de pasta por linha): as
 * pastas citadas vêm primeiro, na ordem em que foram escritas; as demais
 * seguem na ordem de sempre. Casa pelo nome como a página o mostra ou pelo
 * nome cru da pasta, sem maiúscula nem acento, então "Minhas fotos" casa com
 * "01 - minhas_fotos". Linha que não casa com pasta nenhuma é ignorada (a
 * pasta pode ter sido renomeada), e o slug de cada capítulo não muda: só a
 * ordem do índice e o anterior/próximo.
 * @param {CapitulosDrive} dados
 * @param {unknown} ordem
 * @returns {CapitulosDrive}
 */
export function comOrdemDoDono(dados, ordem) {
  const linhas = String(ordem == null ? '' : ordem).split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 60);
  if (!linhas.length || !dados || !Array.isArray(dados.caps)) return dados;
  const chave = (/** @type {string} */ t) => slugBaseDeCapitulo(nomeDeCapitulo(t));
  const restantes = [...dados.caps];
  /** @type {Capitulo[]} */
  const frente = [];
  for (const l of linhas) {
    const k = chave(l);
    const i = restantes.findIndex(c => chave(c.nome) === k || chave(c.bruto) === k);
    if (i >= 0) frente.push(...restantes.splice(i, 1));
  }
  return frente.length ? { ...dados, caps: [...frente, ...restantes] } : dados;
}

/** @type {Map<string, { em: number, dados: CapitulosDrive }>} */
const memoriaCaps = new Map();
/** @param {string} id */
const chaveCaps = id => `https://fotos.invalid/__galeria/capitulos/${id}/v1`;

/**
 * Os capítulos de um projeto: UMA chamada à API (só as subpastas de primeiro
 * nível), guardada pelo mesmo prazo das listagens (memória + Cache API).
 * @param {{ GOOGLE_DRIVE_API_KEY?: string, CONSENT_DB?: D1Database }} env
 * @param {{ id: string, resourceKey: string }} pasta
 * @param {{ atualizar?: boolean, auto?: boolean, periodo?: number, slug?: string, ctx?: { waitUntil?: (p: Promise<any>) => void }, acerta?: boolean }} [opts] política de renovação (ver listaPasta);
 *   `acerta`: a pasta é a raiz de um projeto POR CAPÍTULOS — o que não é capítulo dele deixa de valer
 * @returns {Promise<CapitulosDrive>}
 */
export async function listaCapitulos(env, pasta, { atualizar = false, auto = true, periodo = GALERIA_LISTA_TTL_S, slug = '', ctx, acerta = false } = {}) {
  const chave = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  if (!chave) throw new DriveError('chave-ausente', 'Falta a chave da Drive API (GOOGLE_DRIVE_API_KEY).');
  if (!ID_RE.test(pasta.id)) throw new DriveError('pasta-inacessivel', 'O link do Drive deste projeto não aponta para uma pasta.');
  const congelada = !auto;
  const ttlMs = (congelada ? GALERIA_SNAPSHOT_MEM_S : periodo) * 1000;
  const chaveSnap = `c:${pasta.id}`;

  /** @type {string | null | undefined} */
  let hashLido;
  /** @param {boolean} temVelho @returns {Promise<{ dados: CapitulosDrive, fresco: boolean } | null>} */
  const fonte = async temVelho => {
    if (!congelada) {
      const store = cacheStore();
      if (store) {
        try {
          const hit = await store.match(chaveCaps(pasta.id));
          if (hit) {
            const dados = /** @type {CapitulosDrive} */ (await hit.json());
            if (dados && dados.v === 1 && Array.isArray(dados.caps)) return { dados, fresco: Date.now() - Date.parse(dados.em) < ttlMs };
          }
        } catch (e) {
          console.error('galeria: leitura do cache dos capítulos falhou', e);
        }
      }
    }
    // Congelada: sempre o D1, como em listaPastaBase.
    if (congelada || !temVelho) {
      const foto = await lerSnapshot(env, chaveSnap, 'v1');
      hashLido = foto ? foto.hash : null;
      if (foto) {
        try {
          const dados = /** @type {CapitulosDrive} */ (JSON.parse(foto.dados));
          if (dados && dados.v === 1 && Array.isArray(dados.caps)) return { dados: comEmConferido(dados, foto), fresco: congelada };
        } catch (e) {
          console.error('galeria: foto dos capítulos ilegível', e);
        }
      }
    }
    const mem = congelada ? memoriaCaps.get(pasta.id) : undefined;
    return mem ? { dados: mem.dados, fresco: true } : null;
  };

  /** @param {boolean} forcar */
  const refaz = async forcar => {
    const pagina = await chamaDrive(chave, { id: pasta.id, rk: pasta.resourceKey }, '', true);
    /** @type {{ id: string, rk: string, bruto: string }[]} */
    const pastas = [];
    for (const f of Array.isArray(pagina.files) ? pagina.files : []) {
      if (!f || typeof f.id !== 'string' || !ID_RE.test(f.id)) continue;
      pastas.push({ id: f.id, rk: typeof f.resourceKey === 'string' ? f.resourceKey : '', bruto: String(f.name || 'Sem nome').slice(0, 120) });
    }
    const truncada = !!pagina.nextPageToken || pastas.length > GALERIA_MAX_CAPITULOS;
    /** @type {CapitulosDrive} */
    const dados = { v: 1, pasta: pasta.id, em: new Date().toISOString(), truncada, caps: montaCapitulos(pastas.slice(0, GALERIA_MAX_CAPITULOS)) };
    memoriaCaps.set(pasta.id, { em: Date.now(), dados });
    await gravaSnapshot(env, chaveSnap, 'v1', dados, { forcar: forcar || congelada, slug, antes: hashLido });
    // Lista vazia ou cortada não prova que pasta nenhuma saiu.
    if (acerta && !truncada && dados.caps.length) await acertaPastasDoProjeto(env, slug, [chaveSnap, ...dados.caps.map(c => c.id)]);
    const store = congelada ? null : cacheStore();
    if (store) {
      try {
        await store.put(chaveCaps(pasta.id), new Response(JSON.stringify(dados), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${periodo}` },
        }));
      } catch (e) {
        console.error('galeria: escrita do cache dos capítulos falhou', e);
      }
    }
    return dados;
  };

  return leComRenovacao(env, ctx, { kMem: pasta.id, leaseChave: `c:${pasta.id}`, memo: memoriaCaps, ttlMs, atualizar, fonte, refaz, velhoMaxMs: velhoMaxDe(periodo) });
}

/**
 * @param {CapitulosDrive} dados
 * @param {string} slug
 * @returns {{ cap: Capitulo, anterior: Capitulo | null, proximo: Capitulo | null } | null}
 */
export function achaCapitulo(dados, slug) {
  const i = dados.caps.findIndex(c => c.slug === slug);
  if (i < 0) return null;
  return { cap: dados.caps[i], anterior: dados.caps[i - 1] || null, proximo: dados.caps[i + 1] || null };
}

// O resumo de cada capítulo (quantas fotos, quais as três primeiras) para os
// cartões do índice, SEM ler as listas de todos os capítulos: um mapa pequeno,
// um por projeto, na Cache API (no plano pago também no KV, juntado por um
// Durable Object). Cada capítulo aberto atualiza o seu
// pedaço quando mudou; capítulo nunca aberto fica sem resumo e o cartão mostra
// um espaço reservado.
/**
 * @typedef {{ n: number, capas: string[], cr?: number[], p?: [number, number], pm?: number, a?: Record<string, number>, z?: number, dd?: number[], rotulo?: string }} ResumoCap
 * `cr`: os instantes (minutos desde EPOCA_CRIADA_MS) das fotos recentes, as mais novas primeiro, até NOVAS_RESUMO_MAX.
 * `p` (v3.3): o primeiro e o último mês das fotos do capítulo, AAAAMM, pelas datas de captura (a linha do tempo da apresentação).
 * `a` (v3.3): quantos itens cada autor tem no capítulo ("Quem fotografou").
 * `dd` (v4.0.0): os DIAS (AAAAMMDD) com mais fotos no capítulo, em ordem, até RESUMO_DIAS_MAX. É por eles que o envio pelo site
 *   sugere o evento de uma foto pelo dia em que ela foi feita.
 * `rotulo` (v3.9.0): só em memória, quando o dono escolheu a data do evento (comDatasDoDono).
 */
const RESUMO_MEM_MS = 6 * 3600 * 1000;
const RESUMO_MEM_PAGO_MS = 60 * 1000;
const RESUMO_CACHE_PAGO_S = 300;
/** @type {Map<string, { em: number, mapa: Record<string, ResumoCap> }>} */
const memoriaResumo = new Map();
/** @param {string} id */
// `/v2` (v3.7.5): as cópias antigas, gravadas para durar 24 h, deixam de valer.
const chaveResumo = id => `https://fotos.invalid/__galeria/resumo/${id}/v2`;
/** @param {string} id */
const chaveResumoKv = id => `resumo:${id}`;

/**
 * O objeto 'resumos' (classe Counter, 01/12/2026), onde cada capítulo tem a
 * sua chave e duas gravações juntas não se apagam. null sem o binding e fora
 * do Workers Paid: no modo grátis (a prévia), as duas chamadas a mais
 * estourariam as 49 subrequisições da página fria de um capítulo.
 * @param {any} env
 */
function objResumos(env) {
  try {
    return env && planoPago(env) && env.COUNTER && typeof env.COUNTER.idFromName === 'function' ? env.COUNTER.get(env.COUNTER.idFromName('resumos')) : null;
  } catch { return null; }
}

/**
 * @param {string} raizId
 * @param {{ FOTOS?: any }} [env] com o KV, a reserva global (v3.7.3)
 * @returns {Promise<Record<string, ResumoCap>>}
 */
export async function lerResumo(raizId, env = undefined) {
  const mem = memoriaResumo.get(raizId);
  // No Workers Paid o KV é a fonte (v3.7.5): memória e Cache API valem pouco,
  // para um evento que voltou a ter fotos reaparecer para todos em minutos (um
  // resumo velho dizendo "0 fotos" escondia o evento por até 6 h).
  const pago = !!env && planoPago(env);
  const obj = objResumos(env);
  const curto = pago;
  if (mem && Date.now() - mem.em < (curto ? RESUMO_MEM_PAGO_MS : RESUMO_MEM_MS)) return mem.mapa;
  const store = cacheStore();
  if (store) {
    try {
      const hit = await store.match(chaveResumo(raizId));
      if (hit) {
        const j = /** @type {any} */ (await hit.json());
        if (j && j.v === 1 && j.mapa && typeof j.mapa === 'object') {
          memoriaResumo.set(raizId, { em: Date.now(), mapa: j.mapa });
          return j.mapa;
        }
      }
    } catch (e) {
      console.error('galeria: leitura do resumo dos capítulos falhou', e);
    }
  }
  // KV (v3.7.3): a Cache API é de cada data center; sem isto, o primeiro
  // visitante de cada lugar via os cartões sem capa e sem data até alguém
  // abrir cada evento ali. Achou no KV: guarda na Cache API deste lugar. Só no
  // Workers Paid: no grátis, a leitura e a escrita a mais estouram as 50
  // subrequisições da página fria de um evento.
  const kv = env && planoPago(env) && env.FOTOS;
  /** @type {Record<string, ResumoCap> | null} */
  let doKv = null;
  if (kv && typeof kv.get === 'function') {
    try {
      const bruto = await kv.get(chaveResumoKv(raizId), { cacheTtl: 300 });
      const j = bruto ? /** @type {any} */ (JSON.parse(bruto)) : null;
      if (j && j.v === 1 && j.mapa && typeof j.mapa === 'object') doKv = j.mapa;
    } catch (e) {
      console.error('galeria: leitura do resumo no KV falhou', e);
    }
  }
  // O objeto 'resumos' manda (01/12/2026); o mapa do KV (ou o que a memória
  // tinha) só preenche o capítulo que ainda não passou por ele.
  /** @type {Record<string, ResumoCap> | null} */
  let doObj = null;
  if (obj) {
    try {
      const m = await obj.resumos(raizId);
      if (m && typeof m === 'object' && Object.keys(m).length) doObj = m;
    } catch (e) {
      console.error('galeria: leitura do resumo no objeto falhou', e);
    }
  }
  if (!doKv && !doObj) return mem ? mem.mapa : {};
  const mapa = { ...(doKv || (mem ? mem.mapa : {})), ...(doObj || {}) };
  memoriaResumo.set(raizId, { em: Date.now(), mapa });
  if (store) {
    try {
      await store.put(chaveResumo(raizId), new Response(JSON.stringify({ v: 1, mapa }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${RESUMO_CACHE_PAGO_S}` } }));
    } catch { /* best-effort */ }
  }
  return mapa;
}

/** Por quanto tempo um evento lido vazio fica escondido do visitante. */
export const RESUMO_VAZIO_MS = 6 * 3600_000;

/**
 * O evento está vazio para o visitante? Só com leitura recente dizendo 0
 * fotos (v3.8.2). Antes, um "0" ficava para sempre: o visitante não via o
 * evento, ninguém o abria e o resumo nunca mais era relido (o evento só
 * aparecia para o dono). Passadas 6 h, ele volta a aparecer; quem abrir relê.
 * @param {ResumoCap | undefined} r
 * @param {number} [agora]
 */
export function capVazio(r, agora = Date.now()) {
  return !!r && r.n === 0 && typeof r.z === 'number' && agora - r.z < RESUMO_VAZIO_MS;
}

/**
 * Guarda o resumo de UM capítulo, se mudou. No caso comum (nada mudou, isolate
 * quente) não gasta subrequisição nenhuma.
 * @param {string} raizId
 * @param {string} capId
 * @param {ListagemDrive} listagem a listagem do capítulo SEM as ocultas (#266)
 * @param {{ FOTOS?: any }} [env] com o KV, guarda também lá quando muda (v3.7.3)
 */
export async function registraResumo(raizId, capId, listagem, env = undefined) {
  const capas = [];
  for (const sec of listagem.secoes) {
    for (const f of sec.fotos) { if (capas.length < 3) capas.push(f[0]); }
    if (capas.length >= 3) break;
  }
  /** @type {ResumoCap} */
  const novo = { n: listagem.total, capas };
  // Vazio (v3.8.2): guarda QUANDO foi lido vazio. Lista cortada pelo teto de
  // chamadas antes de achar a primeira foto não conta como vazia.
  if (!listagem.total && !listagem.truncada) novo.z = Date.now();
  /** @type {number[]} */
  const cr = [];
  for (const sec of listagem.secoes) for (const f of sec.fotos) if (f[8]) cr.push(f[8]);
  if (cr.length) novo.cr = cr.sort((a, b) => b - a).slice(0, NOVAS_RESUMO_MAX);
  // O período do capítulo (primeiro e último mês das datas de captura) e a
  // contagem por autor, para a apresentação do álbum (v3.3).
  // v3.8.5: câmera com o relógio errado (uma foto em 2019 num evento de
  // 2025) puxava o evento para o ano errado. Agora o período ignora as 5% de
  // cada ponta e data impossível (antes de 2000 ou no futuro), e `pm` é o mês
  // do MEIO das fotos: o que separa os eventos por ano.
  /** @type {number[]} */
  const meses = [];
  const limite = Number(new Date().toISOString().slice(0, 7).replace('-', '')) + 1;
  /** @type {Record<string, number>} */
  const porAutor = {};
  /** @type {Map<number, number>} */
  const porDia = new Map();
  const autores = Array.isArray(listagem.aut) ? listagem.aut : [];
  for (const sec of listagem.secoes) {
    for (const f of sec.fotos) {
      const hora = Number(f[6]) || 0;
      const m = Math.floor(hora / 1e8);
      if (m >= 200001 && m <= limite) {
        meses.push(m);
        const dia = Math.floor(hora / 1e6);
        porDia.set(dia, (porDia.get(dia) || 0) + 1);
      }
      const nome = autores[Number(f[5]) || 0];
      if (typeof nome === 'string' && nome) porAutor[nome] = (porAutor[nome] || 0) + 1;
    }
  }
  if (meses.length) {
    meses.sort((a, b) => a - b);
    const corte = Math.floor(meses.length * 0.05);
    novo.p = [meses[corte], meses[meses.length - 1 - corte]];
    novo.pm = meses[Math.floor(meses.length / 2)];
    // Os dias do evento (v4.0.0): os que têm mais fotos, e só os que pesam (2%
    // das fotos datadas, no mínimo 2) — a foto solta de uma câmera com o
    // relógio errado não vira "dia do evento".
    const piso = Math.max(2, Math.ceil(meses.length * 0.02));
    const dias = [...porDia].filter(([, n]) => n >= piso).sort((a, b) => b[1] - a[1]).slice(0, RESUMO_DIAS_MAX).map(([d]) => d).sort((a, b) => a - b);
    if (dias.length) novo.dd = dias;
  }
  if (Object.keys(porAutor).length) novo.a = porAutor;
  const atual = await lerResumo(raizId, env);
  const velho = atual[capId];
  // O `z` muda a cada leitura: só o renova na metade do prazo, senão capítulo
  // vazio gravava a cada abertura.
  if (velho && JSON.stringify({ ...velho, z: undefined }) === JSON.stringify({ ...novo, z: undefined })
    && (!novo.z || novo.z - (velho.z || 0) < RESUMO_VAZIO_MS / 2)) return;
  let mapa = { ...atual, [capId]: novo };
  // O objeto 'resumos' (01/12/2026) grava só este capítulo e devolve os dos
  // outros como estão lá: o que outro isolate gravou agora não se perde.
  const obj = objResumos(env);
  if (obj) {
    try {
      const m = await obj.gravaResumoCap(raizId, capId, novo);
      if (m && typeof m === 'object') mapa = { ...atual, ...m, [capId]: novo };
    } catch (e) {
      console.error('galeria: gravação do resumo no objeto falhou', e);
    }
  }
  memoriaResumo.set(raizId, { em: Date.now(), mapa });
  const corpo = JSON.stringify({ v: 1, mapa });
  const store = cacheStore();
  if (store) {
    try {
      await store.put(chaveResumo(raizId), new Response(corpo, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${env && planoPago(env) ? RESUMO_CACHE_PAGO_S : 86400}` },
      }));
    } catch (e) {
      console.error('galeria: escrita do resumo dos capítulos falhou', e);
    }
  }
  // Só quando mudou (raro): poucas escritas no KV. Só no Workers Paid.
  const kv = env && planoPago(env) && env.FOTOS;
  if (kv && typeof kv.put === 'function') {
    try { await kv.put(chaveResumoKv(raizId), corpo); } catch (e) { console.error('galeria: escrita do resumo no KV falhou', e); }
  }
}

/** @type {WeakMap<ListagemDrive, { nome: string, saida: ListagemDrive }>} */
const comPrefixo = new WeakMap();
/**
 * A listagem de um capítulo com o NOME DA PASTA do capítulo na frente do
 * caminho de cada seção — só para o casamento "para redes": a pasta do
 * Instagram é lida inteira (uma vez, compartilhada por todos os capítulos), e
 * os caminhos dela começam pela pasta do capítulo. Casar pelo mesmo caminho é o
 * que faz "IMG_0001" de um capítulo não pegar o "IMG_0001" de outro. A mesma
 * lista de saída por listagem (o casamento guardado depende da identidade).
 * @param {ListagemDrive} listagem
 * @param {string} nomeBruto
 * @returns {ListagemDrive}
 */
export function comPrefixoDeCapitulo(listagem, nomeBruto) {
  const guardado = comPrefixo.get(listagem);
  if (guardado && guardado.nome === nomeBruto) return guardado.saida;
  const saida = { ...listagem, secoes: listagem.secoes.map(s => ({ ...s, caminho: s.caminho ? `${nomeBruto} / ${s.caminho}` : nomeBruto })) };
  comPrefixo.set(listagem, { nome: nomeBruto, saida });
  return saida;
}

/** Só para testes. */
export function limpaCacheCapitulos() { memoriaCaps.clear(); memoriaResumo.clear(); }

/**
 * O Worker está no Workers Paid? (`WORKERS_PLANO = "pago"` no wrangler.toml,
 * ligado só depois de assinar — ver GALERIA_MAX_CHAMADAS_PAGO.)
 * @param {Record<string, any>} env
 */
export function planoPago(env) {
  return !!env && String(env.WORKERS_PLANO || '').trim().toLowerCase() === 'pago';
}

/**
 * Onde ler: a pasta do projeto (galeria comum) ou a subpasta do capítulo. UMA
 * função para a página, o download, o pedido de remoção, o sitemap e o aviso ao
 * autor — nenhum deles confia num ID de pasta que veio do navegador.
 *  - `ok`:   `pasta` é o que listar (null no ÍNDICE do modo capítulos), `caps` a
 *            lista de capítulos (null no modo comum) e `capitulo` o escolhido;
 *  - `nao`:  capítulo que não existe (ou `capSlug` num projeto sem capítulos): 404;
 *  - `erro`: o Drive falhou; `codigo`/`mensagem` como em DriveError.
 * @param {{ GOOGLE_DRIVE_API_KEY?: string }} env
 * @param {Record<string, any>} event
 * @param {string} [capSlug]
 * @param {boolean} [atualizar]
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx] o contexto da invocação (releitura em segundo plano)
 * @returns {Promise<
 *   { kind: 'ok', raiz: { id: string, resourceKey: string }, pasta: { id: string, resourceKey: string } | null, caps: CapitulosDrive | null, capitulo: Capitulo | null, anterior: Capitulo | null, proximo: Capitulo | null, maxChamadas: number }
 *   | { kind: 'nao' }
 *   | { kind: 'erro', codigo: string, mensagem: string }>}
 */
export async function alvoDaGaleria(env, event, capSlug = '', atualizar = false, ctx = undefined) {
  const pago = planoPago(env);
  const tetoRaiz = pago ? GALERIA_MAX_CHAMADAS_PAGO : GALERIA_MAX_CHAMADAS;
  const tetoCap = pago ? GALERIA_MAX_CHAMADAS_CAP_PAGO : GALERIA_MAX_CHAMADAS_CAP;
  const raiz = pastaDoDrive(event.driveUrl);
  if (!raiz) return { kind: 'erro', codigo: 'sem-pasta', mensagem: 'O link do Drive cadastrado não é o de uma pasta.' };
  if (!event.galeriaCapitulos) {
    if (capSlug) return { kind: 'nao' };
    return { kind: 'ok', raiz, pasta: raiz, caps: null, capitulo: null, anterior: null, proximo: null, maxChamadas: tetoRaiz };
  }
  let caps;
  try {
    caps = comOrdemDoDono(await listaCapitulos(env, raiz, { atualizar, ctx, slug: String(event.slug || ''), acerta: true, ...politicaDaGaleria(event) }), event.galeriaOrdem);
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return { kind: 'erro', codigo: e.codigo, mensagem: e.message };
  }
  if (!capSlug) return { kind: 'ok', raiz, pasta: null, caps, capitulo: null, anterior: null, proximo: null, maxChamadas: tetoCap };
  const ach = achaCapitulo(caps, capSlug);
  if (!ach) return { kind: 'nao' };
  return {
    kind: 'ok', raiz, pasta: { id: ach.cap.id, resourceKey: ach.cap.rk }, caps,
    capitulo: ach.cap, anterior: ach.anterior, proximo: ach.proximo, maxChamadas: tetoCap,
  };
}

// ---------------------------------------------------------------------------
// Pastas de envio ("Mandar suas fotos", v3.4)
// ---------------------------------------------------------------------------
// Numa pasta colaborativa trancada para leitura, a turma só envia nas pastas
// abertas — no álbum da turma, "!turma 2026 (adicione suas fotos aqui)" dentro
// de cada evento (e de cada ano/banda). A regra: pasta de envio é a de crédito
// cujo nome começa com "!" (o "!" também a põe no topo da lista do Drive).
// O site acha essas pastas para levar a pessoa direto à certa.

/**
 * As chaves (chavePasta) das pastas de envio nos créditos: as que começam com "!".
 * @param {unknown} creditos
 * @returns {Set<string>}
 */
export function chavesDeEnvio(creditos) {
  const out = new Set();
  for (const linha of normalizaCreditos(creditos).split('\n')) {
    const i = linha.indexOf(' = ');
    if (i < 1) continue;
    const k = chavePasta(linha.slice(0, i));
    if (k.startsWith('!')) out.add(k);
  }
  return out;
}

/** "03 - Banda X" → "Banda X": o número de ordem no começo do nome não vai para a tela. @param {string} nome */
function semOrdem(nome) {
  return String(nome || '').replace(/^\s*\d{1,3}\s*[-–.)_]?\s+(?=\S)/, '').trim().slice(0, 80);
}

/**
 * @typedef {{ evento: string, cap: string, rotulo: string, id: string, rk: string }} PastaDeEnvio
 */

/**
 * O que fica guardado (memória, Cache API, KV): a lista e quando foi lida.
 * @typedef {{ v: 2, em: string, completo: boolean, dados: PastaDeEnvio[] }} GuardadoEnvio
 */
/** @type {Map<string, { em: number, dados: GuardadoEnvio }>} */
const memoriaEnvio = new Map();
// 30 min (v3.8.0; era 6 h): uma pasta de envio nova dentro de um evento
// aparece logo. Um evento NOVO muda a assinatura (ver abaixo) e é lido na hora.
const ENVIO_TTL_S = 30 * 60;
// v4.2.0: vencida a meia hora, a lista guardada continua sendo SERVIDA (e
// relida em segundo plano) por até 7 dias. Antes, a primeira pessoa depois de
// cada meia hora esperava o Drive inteiro — uma chamada por evento e por
// ano/banda, em sequência: vários segundos com "Carregando os eventos". A
// estrutura de pastas quase nunca muda, e a lista velha ainda é do servidor
// (o destino de um envio nunca vem do navegador).
const ENVIO_VELHO_MAX_S = 7 * 24 * 3600;
// O KV só é regravado quando a lista MUDA ou quando o que está lá passou
// disto: escrita no KV é o recurso escasso (1 000/dia na conta). A Cache API
// (de graça) guarda a hora da releitura em cada data center.
const ENVIO_KV_REGRAVA_S = 24 * 3600;
/** @param {string} raiz @param {string} assinatura */
const chaveEnvio = (raiz, assinatura) => `https://fotos.invalid/__galeria/envio/${raiz}/${assinatura}/v2`;

// Teto de chamadas ao Drive numa leitura das pastas de envio: o plano grátis
// dá 50 subrequisições por pedido, e a rota ainda lê a lista de capítulos.
const ENVIO_MAX_CHAMADAS = 40;
// Leitura que bateu no teto (ou com capítulo que falhou) vence mais cedo: a
// próxima visita relê (em segundo plano) para completar.
const ENVIO_TTL_INCOMPLETO_S = 600;

/** @param {unknown} x @returns {x is GuardadoEnvio} */
const guardadoValido = x => !!x && typeof x === 'object' && /** @type {any} */ (x).v === 2 && typeof /** @type {any} */ (x).em === 'string' && Array.isArray(/** @type {any} */ (x).dados);
/** @param {GuardadoEnvio} g */
const envioFresco = g => Date.now() - Date.parse(g.em) < (g.completo ? ENVIO_TTL_S : ENVIO_TTL_INCOMPLETO_S) * 1000;

/**
 * As pastas de envio de um álbum por capítulos: para cada capítulo, a pasta de
 * envio direto nele e/ou dentro de cada subpasta de primeiro nível (ano, banda).
 * As pastas de fotógrafo (as outras chaves dos créditos: chala, mag...) não são
 * abertas — só as que podem ser ano ou banda. Só pastas (1 chamada por
 * capítulo e por subpasta, até ENVIO_MAX_CHAMADAS). Guardada na memória do
 * isolate, na Cache API e no KV; vencida, é servida na hora e relida em
 * segundo plano (leComRenovacao, a mesma regra da galeria).
 * @param {import('./tipos.js').Env} env
 * @param {CapitulosDrive} caps
 * @param {unknown} creditos o campo de créditos do projeto
 * @param {{ ctx?: { waitUntil?: (p: Promise<any>) => void }, atualizar?: boolean }} [opts]
 * @returns {Promise<PastaDeEnvio[]>}
 */
export async function pastasDeEnvio(env, caps, creditos, { ctx, atualizar = false } = {}) {
  const chaves = chavesDeEnvio(creditos);
  if (!chaves.size || !caps || !Array.isArray(caps.caps) || !caps.caps.length) return [];
  const chave = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  if (!chave) return [];
  // Pastas de fotógrafo: nunca têm ano ou banda dentro, não vale abrir.
  const fotografos = new Set([...parseCreditos(creditos).keys()].filter(k => k !== '*' && !chaves.has(k)));
  // A chave do cache muda quando muda a lista de capítulos (evento novo entra
  // na hora) ou as pastas nos créditos.
  const assinatura = hashCreditos([...chaves].sort().join('|') + '/' + [...fotografos].sort().join('|') + '#' + caps.caps.map(c => c.id).join(','));
  const kMem = `${caps.pasta}:${assinatura}`;
  const kCache = chaveEnvio(caps.pasta, assinatura);
  // KV (v3.7.2): a Cache API é de cada data center, então a primeira pessoa de
  // cada lugar esperava o Drive inteiro. No KV a lista vale para todos.
  const kKv = `envio:${caps.pasta}:${assinatura}:v2`;
  const kv = /** @type {any} */ (env).FOTOS;
  const temKv = kv && typeof kv.get === 'function';
  const store = cacheStore();

  /** @returns {Promise<GuardadoEnvio | null>} */
  const leKv = async () => {
    if (!temKv) return null;
    try {
      const bruto = await kv.get(kKv, { cacheTtl: 300 });
      const g = bruto ? JSON.parse(bruto) : null;
      return guardadoValido(g) ? g : null;
    } catch (e) {
      console.error('galeria: leitura das pastas de envio no KV falhou', e);
      return null;
    }
  };

  /** @param {boolean} temVelho @returns {Promise<{ dados: GuardadoEnvio, fresco: boolean } | null>} */
  const fonte = async temVelho => {
    /** @type {GuardadoEnvio | null} */
    let melhor = null;
    if (store) {
      try {
        const hit = await store.match(kCache);
        const g = hit ? await hit.json() : null;
        if (guardadoValido(g)) {
          if (envioFresco(g)) return { dados: g, fresco: true };
          melhor = g;
        }
      } catch (e) {
        console.error('galeria: leitura do cache das pastas de envio falhou', e);
      }
    }
    // Já há lista velha (no isolate ou na Cache API): o KV não seria mais novo
    // que ela à toa — mas pode ser, se outro data center releu e a lista mudou.
    if (!temVelho || !melhor) {
      const g = await leKv();
      if (g && envioFresco(g)) return { dados: g, fresco: true };
      if (g && (!melhor || Date.parse(g.em) > Date.parse(melhor.em))) melhor = g;
    }
    return melhor ? { dados: melhor, fresco: false } : null;
  };

  const refaz = async () => {
    let chamadas = 0;
    let completo = true;
    const teto = planoPago(env) ? ENVIO_MAX_CHAMADAS_PAGO : ENVIO_MAX_CHAMADAS;
    /** @param {{ id: string, rk: string }} p @returns {Promise<{ id: string, rk: string, nome: string }[] | null>} */
    const filhas = async p => {
      if (chamadas >= teto) { completo = false; return null; }
      chamadas++;
      try {
        const pagina = await chamaDrive(chave, p, '', true);
        return (Array.isArray(pagina.files) ? pagina.files : [])
          .filter((/** @type {any} */ f) => f && typeof f.id === 'string' && ID_RE.test(f.id))
          .map((/** @type {any} */ f) => ({ id: f.id, rk: typeof f.resourceKey === 'string' ? f.resourceKey : '', nome: String(f.name || '') }));
      } catch {
        completo = false;
        return null;
      }
    };
    /** @type {PastaDeEnvio[]} */
    const dados = [];
    // Em sequência, de propósito: o teto de subrequisições do plano grátis é 50,
    // e um capítulo que falha não derruba os outros.
    // Todos os capítulos (6.1.15): havia um corte nos 30 primeiros, e o álbum
    // da turma tem 34 — os 4 últimos sumiam do "Mandar suas fotos" mesmo com
    // pasta de envio. Quem limita é o teto de chamadas (`teto`, acima): batido,
    // a lista sai incompleta e é relida mais cedo.
    for (const c of caps.caps) {
      const nivel1 = await filhas({ id: c.id, rk: c.rk });
      if (!nivel1) continue;
      const direto = nivel1.find(f => chaves.has(chavePasta(f.nome)));
      if (direto) dados.push({ evento: c.nome, cap: c.slug, rotulo: '', id: direto.id, rk: direto.rk });
      for (const sub of nivel1) {
        if (sub === direto || fotografos.has(chavePasta(sub.nome)) || dados.length >= 120) continue;
        const nivel2 = await filhas(sub);
        if (!nivel2) continue;
        const achou = nivel2.find(f => chaves.has(chavePasta(f.nome)));
        if (achou) dados.push({ evento: c.nome, cap: c.slug, rotulo: semOrdem(sub.nome), id: achou.id, rk: achou.rk });
      }
    }
    /** @type {GuardadoEnvio} */
    const g = { v: 2, em: new Date().toISOString(), completo, dados };
    memoriaEnvio.set(kMem, { em: Date.now() - (completo ? 0 : (ENVIO_TTL_S - ENVIO_TTL_INCOMPLETO_S) * 1000), dados: g });
    if (store) {
      try {
        await store.put(kCache, new Response(JSON.stringify(g), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${ENVIO_VELHO_MAX_S}` },
        }));
      } catch (e) {
        console.error('galeria: escrita do cache das pastas de envio falhou', e);
      }
    }
    if (temKv && typeof kv.put === 'function') {
      // Uma leitura (barata) para poupar uma escrita (escassa): a lista igual
      // e recente no KV fica como está.
      const noKv = await leKv();
      const igual = noKv && JSON.stringify(noKv.dados) === JSON.stringify(dados) && noKv.completo === completo;
      if (!igual || Date.now() - Date.parse(noKv.em) > ENVIO_KV_REGRAVA_S * 1000) {
        try { await kv.put(kKv, JSON.stringify(g), { expirationTtl: ENVIO_VELHO_MAX_S }); } catch (e) { console.error('galeria: escrita das pastas de envio no KV falhou', e); }
      }
    }
    return g;
  };

  const g = await leComRenovacao(env, ctx, {
    kMem, leaseChave: `e:${kMem}`, memo: memoriaEnvio, ttlMs: ENVIO_TTL_S * 1000, atualizar,
    fonte, refaz, velhoMaxMs: ENVIO_VELHO_MAX_S * 1000,
  });
  return g.dados;
}

/** Só para os testes: esquece as pastas de envio guardadas no isolate. */
export function limpaCacheEnvio() {
  memoriaEnvio.clear();
}

// ---------------------------------------------------------------------------
// "Pastas no Drive…" no painel (v6.4.0)
// ---------------------------------------------------------------------------
// O dono pediu os links de tudo à mão no painel: a pasta do projeto, cada
// capítulo (subpasta de primeiro nível) e, dentro dele, as pastas de quem sobe
// (chala, mag). Só pastas, lidas na hora em que o dono abre a janela — sem
// cache: é raro, e a lista tem de ser a de agora (a pasta que ele acabou de
// criar aparece). Uma chamada para a raiz e uma por subpasta aberta, até
// PAINEL_PASTAS_MAX(_PAGO). Uma subpasta que falha não derruba as outras.

/**
 * @typedef {{ nome: string, id: string, rk: string }} PastaSimples
 * @typedef {PastaSimples & { filhas: PastaSimples[], aberta: boolean, falhou?: boolean }} PastaComFilhas
 */

/**
 * @param {string} chave
 * @param {{ id: string, rk: string }} pasta
 * @returns {Promise<{ lista: PastaSimples[], mais: boolean }>}
 */
async function soAsPastas(chave, pasta) {
  const pagina = await chamaDrive(chave, pasta, '', true);
  /** @type {PastaSimples[]} */
  const lista = [];
  for (const f of Array.isArray(pagina.files) ? pagina.files : []) {
    if (!f || typeof f.id !== 'string' || !ID_RE.test(f.id)) continue;
    const rk = typeof f.resourceKey === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(f.resourceKey) ? f.resourceKey : '';
    lista.push({ nome: String(f.name || 'Sem nome').slice(0, 120), id: f.id, rk });
  }
  lista.sort((a, b) => ordemNatural(a.nome, b.nome));
  return { lista, mais: !!pagina.nextPageToken };
}

/**
 * As pastas de um projeto, dois níveis (capítulos e, dentro, as de quem sobe).
 * Lança DriveError se a raiz não puder ser lida.
 * @param {{ GOOGLE_DRIVE_API_KEY?: string, WORKERS_PLANO?: string }} env
 * @param {{ id: string, resourceKey: string }} pasta
 * @returns {Promise<{ itens: PastaComFilhas[], truncada: boolean }>}
 */
export async function arvoreDePastas(env, pasta) {
  const chave = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  if (!chave) throw new DriveError('chave-ausente', 'Falta a chave da Drive API (GOOGLE_DRIVE_API_KEY).');
  if (!ID_RE.test(pasta.id)) throw new DriveError('pasta-inacessivel', 'O link do Drive deste projeto não aponta para uma pasta.');
  const raiz = await soAsPastas(chave, { id: pasta.id, rk: pasta.resourceKey });
  const teto = planoPago(env) ? PAINEL_PASTAS_MAX_PAGO : PAINEL_PASTAS_MAX;
  const abertas = raiz.lista.slice(0, teto);
  const dentro = await Promise.all(abertas.map(p => soAsPastas(chave, p).catch(() => null)));
  /** @type {PastaComFilhas[]} */
  const itens = raiz.lista.map((p, i) => {
    if (i >= teto) return { ...p, filhas: [], aberta: false };
    const d = dentro[i];
    return d ? { ...p, filhas: d.lista, aberta: true } : { ...p, filhas: [], aberta: true, falhou: true };
  });
  const truncada = raiz.mais || raiz.lista.length > teto || dentro.some(d => !!d && d.mais);
  return { itens, truncada };
}

/**
 * Quantas fotos e vídeos estão direto na raiz da pasta, fora de qualquer
 * subpasta. Na galeria por capítulos eles não aparecem em lugar nenhum, e isso
 * acontecia em silêncio (#266). Uma chamada, só quando o dono abre "Pastas e
 * links…"; o índice público não faz nada a mais.
 * @param {{ GOOGLE_DRIVE_API_KEY?: string }} env
 * @param {{ id: string, resourceKey: string }} pasta
 * @returns {Promise<{ n: number, mais: boolean }>} `mais`: a pasta não coube na
 *   primeira página, então `n` é o mínimo
 */
export async function fotosSoltas(env, pasta) {
  const chave = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  const pagina = await chamaDrive(chave, { id: pasta.id, rk: pasta.resourceKey }, '');
  const n = (Array.isArray(pagina.files) ? pagina.files : []).filter((/** @type {any} */ f) => {
    const tipo = f && typeof f.mimeType === 'string' ? tipoReal(f, f.mimeType) : '';
    return tipo.startsWith('image/') || tipo.startsWith('video/');
  }).length;
  return { n, mais: !!pagina.nextPageToken };
}
