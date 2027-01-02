// O mosaico da turma: a foto da turma feita com as fotos do álbum.
//
// Quem monta é o navegador do dono (src/navegador/mosaico/monta.js). Aqui se guarda o resultado no
// R2 e se entrega a quem pode ver o álbum: um pacote com os ladrilhos de cada nível de zoom, e uma
// lista com a foto de cada célula. De perto, as fotos são as do álbum (/f/), e não cópias.
//
// Foto oculta, ou que saiu do álbum, some sem refazer nada: o ladrilho fino que a contém deixa de
// sair, e o visor mostra no lugar o nível de trás, em que não se reconhece ninguém. A da oculta é
// apagada do R2 no cron do dia (`limpaMosaicos`).

import { somaDosIds } from './borrao.js';
import { errMessage } from './degradacao.js';
import { ehVideo, idDriveValido, normalizaOcultas } from './drive.js';
import { assinadorDeFotos } from './foto-rota.js';
import { BLOCO_X, BLOCO_Y, CELA_A, CELA_L, COLUNAS_MAX, LADRILHO, niveis, NIVEIS_COM_ROSTO } from './mosaico-regras.js';
import { getEvents } from './projetos.js';
import { r2TemEspaco } from './r2-limite.js';
import { signingSecret } from './respostas.js';
import { idsDoAlbum } from './snapshot.js';

/** @typedef {import('./tipos.js').Env} Env */
/** @typedef {import('./tipos.js').Evento} Evento */
/** O que o projeto guarda (`event.mosaico`). @typedef {{ v: string, em: string, colunas: number, linhas: number, fotos: number, vezes: number, tipo: string }} Info */
/**
 * A lista, como fica no R2. `celas` é o índice, em `fotos`, da foto de cada célula (id vazio: foi
 * apagada); `tamanhos`, os
 * bytes de cada ladrilho, na ordem dos níveis; `cartao`, `mini` e `alvo` vêm no fim do pacote.
 * @typedef {{ fotos: [id: string, evento: number][], eventos: [slug: string, nome: string][], celas: number[], tamanhos: number[], cartao: number, mini: number, alvo: number, tipoDoAlvo: string }} Lista
 */

export const MOSAICO_MAX_BYTES = 40 * 1024 * 1024;
const TIPOS = ['image/webp', 'image/jpeg'];
const chave = (/** @type {string} */ slug, /** @type {string} */ v, /** @type {'pacote' | 'json'} */ o) => `mosaico/${slug}/${v}.${o}`;

/** O mosaico publicado de um projeto, ou null. @param {Evento | undefined} event @returns {Info | null} */
export function mosaicoDoProjeto(event) {
  const m = /** @type {any} */ (event && event.mosaico);
  return m && /^[0-9a-f]{10}$/.test(m.v) && grade(m.colunas) && grade(m.linhas) && TIPOS.includes(m.tipo) ? m : null;
}
/** @param {unknown} n */
const grade = n => Number.isInteger(n) && Number(n) >= 24 && Number(n) <= COLUNAS_MAX && Number(n) % 24 === 0;

// ---- Ler ----
/** @type {Map<string, Lista & { inicio: number[] }>} a lista de cada versão, por isolate */
const listas = new Map();

/** @param {Env} env @param {string} slug @param {Info} info */
async function leLista(env, slug, info) {
  const k = chave(slug, info.v, 'json'), pronta = listas.get(k);
  if (pronta) return pronta;
  const o = env.FOTOS_R2 ? await env.FOTOS_R2.get(k).catch(() => null) : null;
  if (!o) return null;
  /** @type {any} */
  const l = JSON.parse(await o.text());
  let soma = 0;
  l.inicio = l.tamanhos.map((/** @type {number} */ n) => { const i = soma; soma += n; return i; });
  if (listas.size > 4) listas.clear();
  listas.set(k, l);
  return /** @type {Lista & { inicio: number[] }} */ (l);
}

/**
 * As células das fotos que `sim` escolhe, e os ladrilhos dos níveis finos que as mostram.
 * @param {Info} info @param {Lista} l @param {(id: string) => boolean} sim
 */
function ondeEstao(info, l, sim) {
  const quais = l.fotos.map(([id]) => sim(id)), n = niveis(info.colunas, info.linhas).length;
  /** @type {Set<number>} */
  const celas = new Set();
  /** @type {Set<string>} */
  const ladrilhos = new Set();
  l.celas.forEach((f, c) => {
    if (!quais[f]) return;
    celas.add(c);
    const x = c % info.colunas, y = Math.floor(c / info.colunas);
    for (let k = 1; k <= NIVEIS_COM_ROSTO; k++) { const lado = LADRILHO * 2 ** (k - 1); ladrilhos.add(`${n - k}-${Math.floor(x * CELA_L / lado)}-${Math.floor(y * CELA_A / lado)}`); }
  });
  return { celas, ladrilhos };
}
/** O lugar de um ladrilho na lista de tamanhos. @param {Info} info @param {string} nome `<nível>-<x>-<y>` */
function posicaoDoLadrilho(info, nome) {
  const [k, x, y] = nome.split('-').map(Number), ns = niveis(info.colunas, info.linhas), n = ns[k];
  return n && x < n.nx && y < n.ny ? ns.slice(0, k).reduce((s, m) => s + m.nx * m.ny, 0) + y * n.nx + x : -1;
}

/** @type {Map<string, { ate: number, ocultas: string, celas: Set<number>, ladrilhos: Set<string> }>} */
const deFora = new Map();

/**
 * As células cuja foto não está mais no álbum, e os ladrilhos finos que as mostram.
 * @param {Env} env @param {Evento} event @param {Info} info @param {Lista} l
 */
async function foraDoAr(env, event, info, l) {
  const ocultas = normalizaOcultas(event.fotosOcultas), texto = ocultas.join(), pronto = deFora.get(info.v);
  if (pronto && pronto.ate > Date.now() && pronto.ocultas === texto) return pronto;
  const escondida = new Set(ocultas), noAlbum = env.CONSENT_DB ? await idsDoAlbum(env, String(event.slug)).catch(() => null) : null;
  const r = { ate: Date.now() + 5 * 60_000, ocultas: texto, ...ondeEstao(info, l, id => !id || escondida.has(id) || (!!noAlbum && !noAlbum.has(id))) };
  if (deFora.size > 4) deFora.clear();
  deFora.set(info.v, r);
  return r;
}

/** Só para os testes. */
export function esqueceMosaicos() { listas.clear(); deFora.clear(); }

/**
 * O que a página precisa saber: a versão, a grade, os eventos e os ladrilhos que não vai pedir.
 * @param {Env} env @param {Evento} event
 */
export async function resumoDoMosaico(env, event) {
  const info = mosaicoDoProjeto(event), l = info && await leLista(env, String(event.slug), info);
  if (!info || !l) return null;
  return { ...info, eventos: l.eventos, fora: [...(await foraDoAr(env, event, info, l)).ladrilhos] };
}

/** @param {Lista & { inicio: number[] }} l */
const fimDosLadrilhos = l => l.inicio[l.inicio.length - 1] + l.tamanhos[l.tamanhos.length - 1];

/** @param {Env} env @param {string} slug @param {Info} info @param {number} offset @param {number} length @param {string} tipo */
async function pedaco(env, slug, info, offset, length, tipo) {
  const o = length ? await env.FOTOS_R2?.get(chave(slug, info.v, 'pacote'), { range: { offset, length } }).catch(() => null) : null;
  return o ? { corpo: o.body, tipo, tamanho: length } : null;
}

/**
 * Um pedaço do mosaico, pelo nome que vem no endereço: `<nível>-<x>-<y>` (um ladrilho), `c<bloco>`
 * (as fotos das células de um bloco), `indice` (para "Me achar"), `cartao` (a prévia do link) ou
 * `mini` (a entrada no álbum).
 * @param {Env} env @param {Evento} event @param {string} v @param {string} nome
 * @returns {Promise<{ corpo: BodyInit | null, tipo: string, tamanho?: number } | null>} null se não existe ou saiu do ar
 */
export async function pedacoDoMosaico(env, event, v, nome) {
  const info = mosaicoDoProjeto(event), slug = String(event.slug);
  if (!info || info.v !== v) return null;
  const l = await leLista(env, slug, info);
  if (!l) return null;
  if (nome === 'cartao') return pedaco(env, slug, info, fimDosLadrilhos(l), l.cartao, 'image/jpeg');
  if (nome === 'mini') return pedaco(env, slug, info, fimDosLadrilhos(l) + l.cartao, l.mini, info.tipo);
  const fora = await foraDoAr(env, event, info, l);
  if (nome === 'indice') {
    const b = new DataView(new ArrayBuffer(l.celas.length * 4)), somas = l.fotos.map(([id]) => somaDosIds([id]));
    l.celas.forEach((f, c) => b.setUint32(c * 4, fora.celas.has(c) ? 0 : somas[f]));
    return { corpo: b.buffer, tipo: 'application/octet-stream' };
  }
  const bloco = /^c(\d{1,3})$/.exec(nome);
  if (bloco) {
    const nx = info.colunas / BLOCO_X, ny = info.linhas / BLOCO_Y, b = Number(bloco[1]);
    if (b >= nx * ny) return null;
    /** @type {number[]} */
    const celas = [];
    for (let y = 0; y < BLOCO_Y; y++) for (let x = 0; x < BLOCO_X; x++) celas.push((Math.floor(b / nx) * BLOCO_Y + y) * info.colunas + (b % nx) * BLOCO_X + x);
    const assina = await assinadorDeFotos(signingSecret(env), slug, celas.filter(c => !fora.celas.has(c)).map(c => l.fotos[l.celas[c]][0]));
    return { corpo: JSON.stringify(celas.map(c => { if (fora.celas.has(c)) return 0; const [id, e] = l.fotos[l.celas[c]]; return [id, assina(id), e]; })), tipo: 'application/json; charset=utf-8' };
  }
  const i = /^\d-\d{1,2}-\d{1,2}$/.test(nome) ? posicaoDoLadrilho(info, nome) : -1;
  return i < 0 || fora.ladrilhos.has(nome) ? null : pedaco(env, slug, info, l.inicio[i], l.tamanhos[i], info.tipo);
}

/** A foto da turma que o dono usou, para refazer. @param {Env} env @param {Evento} event */
export async function alvoDoMosaico(env, event) {
  const info = mosaicoDoProjeto(event), l = info && await leLista(env, String(event.slug), info);
  return info && l ? pedaco(env, String(event.slug), info, fimDosLadrilhos(l) + l.cartao + l.mini, l.alvo, l.tipoDoAlvo) : null;
}

// ---- Montar e publicar (só o dono) ----
/**
 * As fotos que podem entrar: as que o visitante vê, menos vídeo, com a prévia borrada já calculada
 * (é por ela que se comparam as cores).
 * @param {Env} env @param {Evento} event @param {Map<string, [slug: string, nome: string]>} pastas a pasta de cada evento do álbum
 */
export async function fotosParaMosaico(env, event, pastas) {
  const db = env.CONSENT_DB, slug = String(event.slug);
  if (!db) return null;
  const r = await db.prepare("SELECT s.chave, s.dados, p.dados AS previas FROM galeria_snapshot s LEFT JOIN foto_previa p ON p.chave = s.chave WHERE s.slug = ? AND s.chave NOT LIKE 'c:%'").bind(slug).all();
  const vistas = new Set(normalizaOcultas(event.fotosOcultas)), eventos = [...pastas.values()], ordem = [...pastas.keys()];
  /** @type {[id: string, evento: number, proporcao: number, previa: string][]} */
  const fotos = [];
  let semPrevia = 0;
  for (const l of r.results || []) {
    const e = ordem.indexOf(String(l.chave));
    if (e < 0) continue;
    const previas = l.previas ? JSON.parse(String(l.previas)) : {};
    for (const s of JSON.parse(String(l.dados)).secoes || []) for (const f of s.fotos) {
      if (vistas.has(f[0]) || ehVideo(f)) continue;
      vistas.add(f[0]);
      const h = previas[f[0]];
      if (!h || h[0] === '!') { semPrevia++; continue; }
      fotos.push([f[0], e, f[1] > 0 && f[2] > 0 ? Math.round(f[1] / f[2] * 100) / 100 : 1.5, h]);
    }
  }
  const assina = await assinadorDeFotos(signingSecret(env), slug, fotos.map(f => f[0]));
  return { eventos, semPrevia, fotos: fotos.map(f => [...f, assina(f[0])]) };
}

/**
 * Confere o que o navegador do dono mandou: quatro bytes com o tamanho do cabeçalho, o cabeçalho
 * (a Lista, a grade e o tipo) e o pacote.
 * @param {Uint8Array} b @param {Set<string>} podem os ids que estão no álbum
 * @returns {{ erro: string } | { info: Omit<Info, 'v' | 'em'>, lista: Lista, pacote: Uint8Array }}
 */
export function confereMosaico(b, podem) {
  const ruim = (/** @type {string} */ erro) => ({ erro });
  /** @type {any} */
  let c;
  try {
    const n = new DataView(b.buffer, b.byteOffset).getUint32(0);
    c = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)));
    b = b.subarray(4 + n);
  } catch { return ruim('O mosaico chegou cortado. Tente de novo.'); }
  if (!c || !grade(c.colunas) || !grade(c.linhas) || !TIPOS.includes(c.tipo)) return ruim('Mosaico em formato desconhecido.');
  const inteiros = (/** @type {any} */ a, /** @type {number} */ n, /** @type {number} */ teto) => Array.isArray(a) && a.length === n && a.every(x => Number.isInteger(x) && x >= 0 && x < teto);
  const ladrilhos = niveis(c.colunas, c.linhas).reduce((s, n) => s + n.nx * n.ny, 0);
  const eventos = Array.isArray(c.eventos) && c.eventos.every((/** @type {any} */ e) => Array.isArray(e) && typeof e[0] === 'string' && /^[a-z0-9-]{0,100}$/.test(e[0]) && typeof e[1] === 'string');
  if (!eventos || !Array.isArray(c.fotos) || !c.fotos.every((/** @type {any} */ f) => Array.isArray(f) && idDriveValido(f[0]) && Number.isInteger(f[1]) && f[1] >= 0 && f[1] < c.eventos.length)) return ruim('Mosaico em formato desconhecido.');
  if (!inteiros(c.celas, c.colunas * c.linhas, c.fotos.length) || !inteiros(c.tamanhos, ladrilhos, MOSAICO_MAX_BYTES) || !inteiros([c.cartao, c.mini, c.alvo], 3, MOSAICO_MAX_BYTES)) return ruim('Mosaico em formato desconhecido.');
  if (c.tamanhos.reduce((/** @type {number} */ s, /** @type {number} */ n) => s + n, 0) + c.cartao + c.mini + c.alvo !== b.length) return ruim('O mosaico chegou cortado. Tente de novo.');
  if (c.fotos.some((/** @type {any} */ f) => !podem.has(f[0]))) return ruim('O álbum mudou enquanto o mosaico era montado. Monte de novo.');
  const usadas = new Set(c.celas).size;
  return {
    info: { colunas: c.colunas, linhas: c.linhas, fotos: usadas, vezes: Math.ceil(c.celas.length / usadas), tipo: c.tipo },
    lista: { fotos: c.fotos.map((/** @type {any} */ f) => [f[0], f[1]]), eventos: c.eventos.map((/** @type {any} */ e) => [e[0], e[1].slice(0, 200)]), celas: c.celas, tamanhos: c.tamanhos, cartao: c.cartao, mini: c.mini, alvo: c.alvo, tipoDoAlvo: ['image/png', ...TIPOS].includes(c.tipoDoAlvo) ? c.tipoDoAlvo : 'image/jpeg' },
    pacote: b,
  };
}

/** Grava no R2 e devolve o que o projeto guarda; null se não há espaço. @param {Env} env @param {string} slug @param {Omit<Info, 'v' | 'em'>} info @param {Lista} lista @param {Uint8Array} pacote @returns {Promise<Info | null>} */
export async function guardaMosaico(env, slug, info, lista, pacote) {
  if (!env.FOTOS_R2 || !await r2TemEspaco(env, pacote.length)) return null;
  const v = [...crypto.getRandomValues(new Uint8Array(5))].map(x => x.toString(16).padStart(2, '0')).join('');
  await env.FOTOS_R2.put(chave(slug, v, 'pacote'), pacote);
  await env.FOTOS_R2.put(chave(slug, v, 'json'), JSON.stringify(lista), { httpMetadata: { contentType: 'application/json' } });
  return { v, em: new Date().toISOString(), ...info };
}

/** @param {Env} env @param {Evento} event */
export async function apagaMosaico(env, event) {
  const info = mosaicoDoProjeto(event);
  if (!info || !env.FOTOS_R2) return;
  try { await env.FOTOS_R2.delete([chave(String(event.slug), info.v, 'pacote'), chave(String(event.slug), info.v, 'json')]); } catch (e) { console.error('mosaico: não apagou o antigo', errMessage(e)); }
}

/**
 * Uma vez por dia (o cron das 03:00 UTC): apaga do pacote os ladrilhos finos com foto oculta, e da
 * lista o id dela. Eles já não saíam; isto é para a imagem não ficar guardada. Os bytes viram zero
 * no lugar, sem mudar o arranjo, e quem está com a página aberta não sente. O pacote é regravado
 * inteiro, e por isso não é na hora de ocultar. A foto que volta depois disso só aparece de novo
 * nos níveis finos quando o dono monta outra vez.
 * @param {Env} env @returns {Promise<number>} quantas fotos saíram
 */
export async function limpaMosaicos(env) {
  const r2 = env.FOTOS_R2;
  let n = 0;
  for (const event of r2 ? await getEvents(env) : []) {
    const info = mosaicoDoProjeto(event), slug = String(event.slug), ocultas = new Set(normalizaOcultas(event.fotosOcultas));
    const l = info && ocultas.size ? await leLista(env, slug, info) : null;
    if (!r2 || !info || !l || !l.fotos.some(([id]) => ocultas.has(id))) continue;
    const o = await r2.get(chave(slug, info.v, 'pacote'));
    if (!o) continue;
    const pacote = new Uint8Array(await o.arrayBuffer());
    for (const nome of ondeEstao(info, l, id => ocultas.has(id)).ladrilhos) { const i = posicaoDoLadrilho(info, nome); pacote.fill(0, l.inicio[i], l.inicio[i] + l.tamanhos[i]); }
    await r2.put(chave(slug, info.v, 'pacote'), pacote);
    // A lista por último: parou no meio, a próxima passada vê que ainda há o que apagar.
    const fotos = l.fotos.map(([id, e]) => { if (!ocultas.has(id)) return [id, e]; n++; return ['', e]; });
    await r2.put(chave(slug, info.v, 'json'), JSON.stringify({ ...l, inicio: undefined, fotos }), { httpMetadata: { contentType: 'application/json' } });
    listas.delete(chave(slug, info.v, 'json'));
  }
  return n;
}
