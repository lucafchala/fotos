// Prévia borrada das fotos: o ThumbHash de cada uma, uns 25 bytes com as cores dela, que a galeria
// mostra no lugar do quadrado cinza enquanto a miniatura não chega.
//
// Quem calcula é o cron, uma pasta por passada: pede ao Google a foto com 32 pontos, em PNG (que se
// lê sem biblioteca; o Worker não decodifica JPEG), e guarda no D1 uma linha por pasta. Sem D1, sem
// linha ou sem PNG, a galeria fica com o cinza de antes.

import { rgbaToThumbHash } from '../vendor/thumbhash/thumbhash.js';
import { somaDosIds } from './borrao.js';
import { errMessage } from './degradacao.js';

/** @typedef {{ CONSENT_DB?: D1Database }} EnvPrevia */
/** @typedef {import('./drive.js').ListagemDrive} ListagemDrive */

const LADO = 32;
/** Fotos por passada (o cron é de 5 em 5 minutos) e pedidos ao mesmo tempo: o Google recusa rajada. */
export const PREVIAS_POR_PASSADA = 240;
const AO_MESMO_TEMPO = 6;
/**
 * Foto sem prévia fica como `!<pontos>`: quatro por vez em que o Google não a abriu, um por vez em
 * que ele não respondeu. Com doze (três recusas, ou uma hora de silêncio), fica sem: uma foto que
 * nunca responde não pode segurar a fila das outras pastas.
 */
const DESISTE = 12;
const pontos = (/** @type {string | undefined} */ h) => (h && h[0] === '!' ? Number(h.slice(1)) : 0);

/**
 * Os pontos de um PNG pequeno, em RGBA. Só o que interessa aqui: 8 bits por canal, sem entrelaçar.
 * @param {Uint8Array} b @returns {Promise<{ w: number, h: number, rgba: Uint8Array } | null>} null se não for um desses
 */
export async function pontosDoPng(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 45 || v.getUint32(0) !== 0x89504e47 || v.getUint32(4) !== 0x0d0a1a0a) return null;
  const w = v.getUint32(16), h = v.getUint32(20), cor = b[25];
  const canais = /** @type {Record<number, number>} */ ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 })[cor];
  if (!w || !h || w > 100 || h > 100 || b[24] !== 8 || !canais || b[28]) return null;
  /** @type {Uint8Array[]} */
  const partes = [];
  /** @type {Uint8Array} */
  let paleta = new Uint8Array(0);
  for (let i = 8; i + 12 <= b.length;) {
    const n = v.getUint32(i), tipo = String.fromCharCode(...b.subarray(i + 4, i + 8)), dados = b.subarray(i + 8, i + 8 + n);
    if (tipo === 'PLTE') paleta = dados;
    else if (tipo === 'IDAT') partes.push(dados);
    else if (tipo === 'IEND') break;
    i += 12 + n;
  }
  const aberto = new Blob(partes).stream().pipeThrough(new DecompressionStream('deflate'));
  const crus = new Uint8Array(await new Response(aberto).arrayBuffer()), linha = w * canais;
  if (crus.length < (linha + 1) * h) return null;
  // Cada linha vem como a diferença para a de cima ou para o ponto da esquerda (PNG, seção 9).
  const px = new Uint8Array(linha * h);
  for (let y = 0; y < h; y++) {
    const filtro = crus[y * (linha + 1)];
    for (let x = 0; x < linha; x++) {
      const i = y * linha + x, esq = x < canais ? 0 : px[i - canais], cima = y ? px[i - linha] : 0, canto = x < canais || !y ? 0 : px[i - linha - canais];
      const p = esq + cima - canto, pe = Math.abs(p - esq), pc = Math.abs(p - cima), pq = Math.abs(p - canto);
      px[i] = crus[y * (linha + 1) + 1 + x] + [0, esq, cima, (esq + cima) >> 1, pe <= pc && pe <= pq ? esq : pc <= pq ? cima : canto][filtro];
    }
  }
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const d = px.subarray(i * canais, (i + 1) * canais);
    // A transparência fica de fora: foto não tem, e o desenho (borrao.js) conta com isso.
    rgba.set(cor === 3 ? paleta.subarray(d[0] * 3, d[0] * 3 + 3) : canais < 3 ? [d[0], d[0], d[0]] : d.subarray(0, 3), i * 4);
    rgba[i * 4 + 3] = 255;
  }
  return { w, h, rgba };
}

/**
 * @param {string} id @param {typeof fetch} f
 * @returns {Promise<string | null>} o ThumbHash em base64; '' se a foto não dá prévia; null se o
 *   Google não respondeu direito. Lança se ele pediu calma.
 */
async function calcula(id, f) {
  const r = await f(`https://lh3.googleusercontent.com/d/${id}=s${LADO}-rp`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (r && r.status === 429) throw new Error('o Google respondeu 429');
  if (!r || r.status >= 500) return null;
  const p = r.ok ? await pontosDoPng(new Uint8Array(await r.arrayBuffer())).catch(() => null) : null;
  return p ? btoa(String.fromCharCode(...rgbaToThumbHash(p.w, p.h, p.rgba))).replace(/=+$/, '') : '';
}

/**
 * Uma passada do cron: a pasta que tem foto sem prévia (as que já começaram, antes das novas).
 * @param {EnvPrevia} env @param {typeof fetch} [f] @returns {Promise<{ feitas: number, faltam: number } | null>} null se não havia o que fazer
 */
export async function previasDoCron(env, f = fetch) {
  const db = env.CONSENT_DB;
  if (!db) return null;
  // Escolhe só pela chave, e então lê a lista: ordenar com ela junto traria todas (a maior passa de 500 KB).
  const r = await db.prepare(
    'SELECT s.chave, s.hash, s.dados, p.dados AS prontas FROM galeria_snapshot s LEFT JOIN foto_previa p ON p.chave = s.chave WHERE s.chave = '
    + "(SELECT a.chave FROM galeria_snapshot a LEFT JOIN foto_previa b ON b.chave = a.chave WHERE a.chave NOT LIKE 'c:%' AND (b.lista IS NULL OR b.lista <> a.hash) ORDER BY b.chave IS NULL, a.em DESC LIMIT 1)",
  ).first();
  if (!r) return null;
  const ids = idsDaLista(JSON.parse(String(r.dados)));
  /** @type {Record<string, string>} */
  const antes = r.prontas ? JSON.parse(String(r.prontas)) : {}, prontas = Object.fromEntries(ids.filter(id => antes[id]).map(id => [id, antes[id]]));
  const falta = (/** @type {string} */ id) => !prontas[id] || (prontas[id][0] === '!' && pontos(prontas[id]) < DESISTE);
  const fila = ids.filter(falta).slice(0, PREVIAS_POR_PASSADA);
  let feitas = 0, mudas = 0, parou = '';
  await Promise.all(Array.from({ length: AO_MESMO_TEMPO }, async () => {
    for (let id = fila.shift(); id && !parou; id = fila.shift()) {
      try {
        const h = await calcula(id, f);
        prontas[id] = h || `!${pontos(prontas[id]) + (h === null ? 1 : 4)}`;
        if (h !== null) feitas++; else if (++mudas > 4) parou = 'o Google não respondeu';
      } catch (e) { parou = errMessage(e); }
    }
  }));
  // Só no log: sem prévia, a galeria mostra o cinza de sempre, e isso não é problema para o status.
  if (parou) console.error('prévia borrada: a passada parou antes do fim', parou);
  else if (feitas && fila.length === 0 && !Object.values(prontas).some(p => p[0] !== '!')) console.error('prévia borrada: nenhuma foto da pasta veio em PNG');
  const faltam = ids.filter(falta).length;
  await db.prepare('INSERT INTO foto_previa (chave, lista, dados) VALUES (?1, ?2, ?3) ON CONFLICT(chave) DO UPDATE SET lista = ?2, dados = ?3')
    .bind(r.chave, faltam ? '' : r.hash, JSON.stringify(prontas)).run();
  return { feitas, faltam };
}

/** As prévias de pasta que saiu do site (projeto apagado, capítulo trocado). @param {EnvPrevia} env */
export async function apagaPreviasSoltas(env) {
  if (env.CONSENT_DB) await env.CONSENT_DB.prepare('DELETE FROM foto_previa WHERE chave NOT IN (SELECT chave FROM galeria_snapshot)').run();
}

/** @param {{ secoes?: { fotos: any[][] }[] }} listagem @returns {string[]} */
export const idsDaLista = listagem => (listagem.secoes || []).flatMap(s => s.fotos.map(f => f[0]));

/** @type {Map<string, { ate: number, mapa: Record<string, string> }>} */
const memoria = new Map();
const MEMORIA_MS = 10 * 60_000, MEMORIA_MAX = 60;

/**
 * As prévias de uma pasta: id da foto → ThumbHash em base64.
 * @param {EnvPrevia} env @param {string} chave @param {number} [prazo] ms: passou disso, a página sai sem elas
 * @returns {Promise<Record<string, string>>}
 */
export async function previasDaPasta(env, chave, prazo = 0) {
  const g = memoria.get(chave);
  if (g && g.ate > Date.now()) return g.mapa;
  if (!env.CONSENT_DB) return {};
  const le = env.CONSENT_DB.prepare('SELECT dados FROM foto_previa WHERE chave = ?').bind(chave).first().then(r => {
    /** @type {Record<string, string>} */
    const mapa = r ? JSON.parse(String(r.dados)) : {};
    for (const id in mapa) if (mapa[id][0] === '!') delete mapa[id];
    if (memoria.size >= MEMORIA_MAX) memoria.delete(/** @type {string} */ (memoria.keys().next().value));
    memoria.set(chave, { ate: Date.now() + MEMORIA_MS, mapa });
    return mapa;
  }).catch(() => ({}));
  return prazo ? await Promise.race([le, new Promise(ok => { setTimeout(() => ok({}), prazo); })]) : await le;
}

/** Só para os testes. */
export const esquecePrevias = () => memoria.clear();

/**
 * As prévias da lista que a página mostra, em bytes: a soma dos ids (o navegador confere que é a
 * lista dele) e, na ordem, o tamanho e o ThumbHash de cada foto.
 * @param {ListagemDrive} listagem @param {Record<string, string>} previas
 */
export function previasEmBytes(listagem, previas) {
  const ids = idsDaLista(listagem), hashes = ids.map(id => (previas[id] ? atob(previas[id]) : ''));
  const b = new Uint8Array(4 + hashes.reduce((n, h) => n + 1 + h.length, 0));
  new DataView(b.buffer).setUint32(0, somaDosIds(ids));
  let i = 4;
  for (const h of hashes) { b[i++] = h.length; for (let k = 0; k < h.length; k++) b[i++] = h.charCodeAt(k); }
  return b;
}
