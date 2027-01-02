// O mosaico para quem visita. De longe são os ladrilhos guardados (OpenSeadragon); quando uma
// célula fica grande na tela, entra por cima a foto de verdade, a mesma da galeria. Tocar numa foto
// aproxima e diz de que evento ela é. "Me achar" passa pelas que a busca pelo rosto encontrou.

import OpenSeadragon from 'openseadragon';
import { somaDosIds } from '../../borrao.js';
import { BLOCO_X, BLOCO_Y, LADRILHO, niveis, recorte } from '../../mosaico-regras.js';

/** @type {{ base: string, album: string, slug: string, colunas: number, linhas: number, eventos: [slug: string, nome: string][], fora: string[], certo: number }} */
const D = JSON.parse(/** @type {HTMLElement} */ (document.getElementById('ms-dados')).textContent || '{}');
const por = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const palco = por('ms'), aviso = por('ms-aviso'), cartao = por('ms-foto'), bEu = por('ms-eu'), corpo = document.body;
const { colunas, linhas } = D, ns = niveis(colunas, linhas), fina = ns[ns.length - 1], fora = new Set(D.fora);
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Largura e altura da célula em "larguras do mosaico", a unidade da OpenSeadragon. */
const CW = 1 / colunas, CH = fina.h / fina.w / linhas;

const v = /** @type {any} */ (OpenSeadragon)({
  element: palco, drawer: 'canvas', showNavigationControl: false, crossOriginPolicy: false, imageLoaderLimit: 8,
  animationTime: calmo ? 0 : 0.9, springStiffness: 8, blendTime: 0.12, visibilityRatio: 0.7, constrainDuringPan: true,
  minZoomImageRatio: 0.92, maxZoomLevel: colunas * 0.95, zoomPerScroll: 1.35,
  gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: false }, gestureSettingsTouch: { clickToZoom: false, dblClickToZoom: true, pinchToZoom: true, flickEnabled: true, flickMinSpeed: 60, flickMomentum: 0.3 },
  tileSources: {
    width: fina.w, height: fina.h, tileSize: LADRILHO, tileOverlap: 0, minLevel: 0, maxLevel: ns.length - 1,
    getTileUrl: (/** @type {number} */ n, /** @type {number} */ x, /** @type {number} */ y) => `${D.base}/${n}-${x}-${y}`,
    // O que saiu do álbum não é pedido: fica o nível de trás.
    tileExists: (/** @type {number} */ n, /** @type {number} */ x, /** @type {number} */ y) => !!ns[n] && x >= 0 && y >= 0 && x < ns[n].nx && y < ns[n].ny && !fora.has(`${n}-${x}-${y}`),
  },
});

// ---- As fotos das células, de bloco em bloco ----
/** @typedef {[id: string, k: string, evento: number]} Celula */
/** @type {Map<number, (Celula | 0)[] | null>} null: a caminho */
const blocos = new Map();
/** @param {number} c @returns {Celula | 0 | null} null se ainda não veio */
function celula(c) {
  const x = c % colunas, y = Math.floor(c / colunas), b = Math.floor(y / BLOCO_Y) * (colunas / BLOCO_X) + Math.floor(x / BLOCO_X), r = blocos.get(b);
  if (r) return r[(y % BLOCO_Y) * BLOCO_X + x % BLOCO_X];
  if (r === undefined) {
    blocos.set(b, null);
    fetch(`${D.base}/c${b}`).then(q => (q.ok ? q.json() : Promise.reject(new Error(String(q.status))))).then(l => { blocos.set(b, l); v.forceRedraw(); }).catch(() => setTimeout(() => blocos.delete(b), 4000));
  }
  return null;
}

// ---- As fotos de perto ----
const perto = document.createElement('canvas'), tinta = /** @type {CanvasRenderingContext2D} */ (perto.getContext('2d'));
perto.className = 'ms-perto';
palco.append(perto);
const LARGURAS = [300, 800, 1600];
/** @type {Map<string, { w: number, im: HTMLImageElement | null, em: number, pedindo: number }>} */
const fotos = new Map();
let noAr = 0;
/** @param {Celula} f @param {number} w */
function pede(f, w) {
  const g = fotos.get(f[0]) || { w: 0, im: null, em: 0, pedindo: 0 };
  if (!fotos.has(f[0])) fotos.set(f[0], g);
  if (g.w >= w || g.pedindo >= w || noAr >= 10) return;
  g.pedindo = w;
  noAr++;
  const im = new Image();
  im.decoding = 'async';
  im.fetchPriority = 'low';
  im.src = `/f/${f[0]}/${w}${f[1] ? `?k=${f[1]}` : ''}`;
  im.decode().then(() => { if (!g.im) g.em = performance.now(); g.im = im; g.w = w; }, () => { /* fica o ladrilho */ }).then(() => { noAr--; g.pedindo = g.w; if (!g.w) g.pedindo = Infinity; v.forceRedraw(); });
}
let parado = 0, ultimaCaixa = '';
function desenha() {
  const z = v.viewport;
  if (!z) return;
  const b = z.getBounds(true), L = palco.clientWidth, A = palco.clientHeight, dpr = Math.min(3, devicePixelRatio || 1), escala = L / b.width, cw = CW * escala, ch = CH * escala;
  if (perto.width !== Math.round(L * dpr) || perto.height !== Math.round(A * dpr)) { perto.width = Math.round(L * dpr); perto.height = Math.round(A * dpr); }
  tinta.setTransform(dpr, 0, 0, dpr, 0, 0);
  tinta.clearRect(0, 0, L, A);
  // Umas 90 fotos na tela, no máximo: abaixo disso os ladrilhos ainda são nítidos.
  const de = Math.max(150 / dpr, Math.sqrt(L * A * 1.5 / 90));
  corpo.classList.toggle('ms-perto-agora', cw >= de * 0.75);
  if (cw < de) return;
  const agora = performance.now(), caixa = [b.x, b.y, b.width].map(n => n.toFixed(5)).join();
  if (caixa !== ultimaCaixa) { ultimaCaixa = caixa; parado = agora; }
  const x0 = Math.max(0, Math.floor(b.x / CW)), x1 = Math.min(colunas - 1, Math.floor((b.x + b.width) / CW)), y0 = Math.max(0, Math.floor(b.y / CH)), y1 = Math.min(linhas - 1, Math.floor((b.y + b.height) / CH));
  const largura = LARGURAS.find(w => w >= cw * dpr * 0.8) || 1600, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  let anima = false;
  /** @type {[Celula, number][]} */
  const faltam = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const f = celula(y * colunas + x);
    if (!f) continue;
    const g = fotos.get(f[0]);
    if (!g || g.w < largura) faltam.push([f, Math.hypot(x - mx, y - my)]);
    if (!g || !g.im) continue;
    const r = recorte(g.im.naturalWidth / g.im.naturalHeight), a = Math.min(1, (agora - g.em) / 260);
    if (a < 1) anima = true;
    tinta.globalAlpha = a;
    tinta.drawImage(g.im, r.x * g.im.naturalWidth, r.y * g.im.naturalHeight, r.w * g.im.naturalWidth, r.h * g.im.naturalHeight, (x * CW - b.x) * escala, (y * CH - b.y) * escala, cw + 0.5, ch + 0.5);
  }
  tinta.globalAlpha = 1;
  // Passando depressa, não pede nada: são fotos que já saíram da tela. E os ladrilhos vêm antes:
  // com eles a tela inteira já fica nítida.
  if (faltam.length) {
    const fundo = v.world.getItemAt(0);
    if (agora - parado > 90 && (!fundo || fundo.getFullyLoaded() || agora - parado > 1500)) for (const [f] of faltam.sort((p, q) => p[1] - q[1])) pede(f, largura);
    else anima = true;
  }
  if (fotos.size > 400) for (const [id, g] of fotos) { if (fotos.size <= 300) break; if (g.im && g.pedindo <= g.w) fotos.delete(id); }
  if (anima) requestAnimationFrame(() => v.forceRedraw());
}
v.addHandler('update-viewport', desenha);
addEventListener('resize', () => v.forceRedraw());

// ---- Tocar numa foto ----
/** Aproxima até a célula caber bem na tela. @param {number} c */
function vaiPara(c) {
  const x = (c % colunas) * CW, y = Math.floor(c / colunas) * CH, tela = palco.clientWidth / palco.clientHeight;
  // Ocupa 88% da largura no celular; em tela larga, 62% da altura.
  const w = Math.max(CW / 0.88, CH / 0.62 * tela);
  v.viewport.fitBounds(new /** @type {any} */ (OpenSeadragon).Rect(x + CW / 2 - w / 2, y + CH / 2 - w / tela / 2, w, w / tela), calmo);
  mostra(c);
}
let atual = -1;
/** O nome do evento, assim que se souber qual é. @param {number} c */
function mostra(c) {
  atual = c;
  cartao.hidden = true;
  const quando = () => {
    if (atual !== c) return;
    const f = celula(c);
    if (f === null) { setTimeout(quando, 120); return; }
    if (!f) return;
    const [slug, nome] = D.eventos[f[2]] || ['', ''];
    /** @type {HTMLElement} */ (cartao.firstElementChild).textContent = nome;
    const link = /** @type {HTMLAnchorElement} */ (cartao.lastElementChild);
    link.pathname = slug ? `${D.album === '/' ? '' : D.album}/${slug}` : D.album;
    link.search = `?foto=${encodeURIComponent(f[0])}`;
    cartao.hidden = false;
  };
  quando();
}
v.addHandler('canvas-click', (/** @type {any} */ e) => {
  if (!e.quick) return;
  const p = v.viewport.pointFromPixel(e.position), x = Math.floor(p.x / CW), y = Math.floor(p.y / CH);
  if (x < 0 || y < 0 || x >= colunas || y >= linhas) { some(); return; }
  vaiPara(y * colunas + x);
});
function some() { atual = -1; cartao.hidden = true; }
// Saiu de perto da foto, o nome dela não diz mais nada.
v.addHandler('animation', () => { if (atual >= 0 && palco.clientWidth / v.viewport.getBounds().width * CW < 130) some(); });
v.addHandler('canvas-drag', () => { if (atual >= 0) some(); });

document.addEventListener('click', e => {
  const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-ms]'));
  if (!b) return;
  if (b.dataset.ms === 'tudo') { some(); v.viewport.goHome(calmo); } else v.viewport.zoomBy(b.dataset.ms === 'mais' ? 2 : 0.5, undefined, calmo);
  v.viewport.applyConstraints();
});

// ---- Me achar ----
/** As fotos que a busca pelo rosto achou neste aparelho, sem as de "Talvez seja você". @returns {string[]} */
function minhas() {
  try {
    const s = JSON.parse(localStorage.getItem(`rs-res:${D.slug}`) || 'null');
    return s && Date.now() - s.em < 30 * 86400000 ? s.j.resultados.filter((/** @type {any} */ r) => !(Number(r.sim) < D.certo)).map((/** @type {any} */ r) => String(r.id || '')).filter(Boolean) : [];
  } catch { return []; }
}
const eu = minhas();
/** @type {number[] | null} */
let onde = null;
let vez = -1;
/** @param {string} texto @param {number} [ms] */
function avisa(texto, ms = 2600) {
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(avisa.t);
  avisa.t = setTimeout(() => { aviso.hidden = true; }, ms);
}
avisa.t = /** @type {any} */ (0);
// Sem busca feita neste aparelho, o link leva a ela, no álbum; o resultado traz de volta (`#eu`).
const busca = document.getElementById('ms-busca');
if (busca) busca.hidden = !!eu.length;
if (eu.length) {
  bEu.hidden = false;
  bEu.addEventListener('click', async () => {
    if (!onde) {
      const r = await fetch(`${D.base}/indice`).catch(() => null);
      if (!r || !r.ok) { avisa('Sem conexão agora. Tente de novo.'); return; }
      const b = new DataView(await r.arrayBuffer()), somas = new Set(eu.map(id => somaDosIds([id])));
      onde = [];
      for (let c = 0; c < b.byteLength / 4; c++) { const s = b.getUint32(c * 4); if (s && somas.has(s)) onde.push(c); }
    }
    if (!onde.length) { avisa('Nenhuma das suas fotos entrou no mosaico.'); return; }
    vez = (vez + 1) % onde.length;
    /** @type {HTMLElement} */ (bEu.lastElementChild).textContent = onde.length > 1 ? `Você, ${vez + 1} de ${onde.length}` : 'Você';
    vaiPara(onde[vez]);
  });
}

// ---- A abertura: começa de perto, entre as fotos, e se afasta até a turma aparecer ----
v.addOnceHandler('open', () => {
  if (location.hash === '#eu' && eu.length) { v.viewport.goHome(true); setTimeout(() => bEu.click(), 700); return; }
  if (calmo || sessionStorage.getItem('ms-visto')) { v.viewport.goHome(true); return; }
  try { sessionStorage.setItem('ms-visto', '1'); } catch { /* sem armazenamento */ }
  const z = v.viewport;
  z.zoomTo(Math.max(6, colunas / 7), undefined, true);
  z.panTo(new /** @type {any} */ (OpenSeadragon).Point(0.5, linhas * CH * 0.45), true);
  let foi = false;
  const afasta = () => {
    if (foi) return;
    foi = true;
    const t = z.zoomSpring.animationTime;
    for (const m of [z.zoomSpring, z.centerSpringX, z.centerSpringY]) m.animationTime = 3.2;
    z.goHome(false);
    setTimeout(() => { for (const m of [z.zoomSpring, z.centerSpringX, z.centerSpringY]) m.animationTime = t; }, 3300);
  };
  v.addOnceHandler('canvas-press', () => { foi = true; });
  const i = v.world.getItemAt(0);
  i.addOnceHandler('fully-loaded-change', () => setTimeout(afasta, 500));
  setTimeout(afasta, 2600);
});

/** @type {any} */ (window).fotosMosaico = { visor: v, vaiPara, celula };
