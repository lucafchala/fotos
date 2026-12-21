/* global document, navigator, window, performance, setInterval */
// Mede a troca de foto no visualizador (PhotoSwipe) com dados falsos: abre a
// foto 1 da galeria, passa 15 vezes para a direita com 80 ms entre as teclas e,
// por passada, mede quanto tempo a foto do slide atual leva para estar na tela
// e decodificada. Conta as passadas em que o slide apareceu vazio (ainda não
// pronto quando ficou atual) e as que saíram antes de ficar pronto.
//
// Três cenários: sem atraso de rede; com 150-300 ms por imagem; e o mesmo
// atraso com a rede anunciada como 2g (o modo de economia, redeRuim).
//
// Uso: CHROMIUM_PATH=/usr/bin/google-chrome node scripts/mede-visualizador.mjs
// Variáveis: MEDE_REPETICOES (padrão 3), MEDE_CENARIOS (sem,com,cpu4,com2g,maisatraso), MEDE_INTERVALO (80 ms).
// cache vazio, e 15 passadas), MEDE_CENARIOS (ex.: "sem,com").

import { existsSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { galeriaHTML, GALERIA_JS } from '../src/ui/galeria.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-extra.js';
import { VENDOR } from '../src/content/vendor.js';
import { adminHtmlSecurityHeaders } from '../src/security.js';

/** @type {any} */
let sharp = null;
try { sharp = (await import('sharp')).default; } catch { sharp = null; }

function chromiumLocal() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  const dir = readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().pop();
  // O Playwright mudou a pasta de chrome-linux para chrome-linux64.
  return dir && ['chrome-linux64', 'chrome-linux'].map(p => `${base}/${dir}/${p}/chrome`).find(p => existsSync(p));
}

// ---- Pasta de mentira ------------------------------------------------------
// 40 fotos 3:2 (6000x4000, como a câmera). Dimensões reais do arquivo.
const N_FOTOS = 40;
const FORMATOS = [[6000, 4000], [4000, 6000], [6000, 4000], [3000, 2000]];
const fotos = Array.from({ length: N_FOTOS }, (_, i) => {
  const [w, h] = FORMATOS[i % FORMATOS.length];
  return [`MEDEFOTO_${String(i).padStart(4, '0')}`, w, h, `foto-${i + 1}.jpg`, 9_000_000];
});
const IDS = fotos.map(f => f[0]);
const EVENTO = { slug: 'formatura', title: 'Formatura 2026', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001', driveUrlInstagram: null };
const LISTAGEM = {
  v: 1, pasta: 'RAIZ_PASTA_0001', em: '2026-10-10T12:00:00.000Z', truncada: false,
  total: N_FOTOS, videos: 0, outros: 0, rk: {},
  secoes: [{ nome: '', caminho: '', fotos }],
};
const NONCE = 'nonceDeMedicao123';
// Só para medir: expõe o visualizador em window.__lb (o código da galeria o guarda
// dentro de um fechamento). Falha alto se a linha mudar.
const ALVO_LB = 'lightbox = new PhotoSwipeLightbox(';
if (!GALERIA_JS.texto.includes(ALVO_LB)) throw new Error('galeria.js mudou: ajuste ALVO_LB');
const GALERIA_JS_MEDIDA = GALERIA_JS.texto.replace(ALVO_LB, 'lightbox = window.__lb = new PhotoSwipeLightbox(');
const PAGINA = galeriaHTML({ event: EVENTO, listagem: LISTAGEM, erro: null, nonce: NONCE });

// ---- Imagens geradas (cache por id/largura/formato) -------------------------
// Ruído: o JPEG/WebP fica com tamanho de foto de verdade
// (dezenas a centenas de KB), não o de um quadro liso.
/** @type {Map<string, Buffer>} */
const cacheImg = new Map();
/** @param {string} id @param {number} pedida @param {boolean} webp */
async function imagem(id, pedida, webp) {
  const f = fotos.find(x => x[0] === id) || fotos[0];
  const w = Math.max(1, Math.min(pedida, f[1], 2560));
  const h = Math.max(1, Math.round(w / (f[1] / f[2])));
  const chave = `${id}:${w}:${webp}`;
  if (cacheImg.has(chave)) return cacheImg.get(chave);
  if (!sharp) return Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  // Ruído gaussiano gerado pelo próprio sharp (não um laço em JS, que travaria
  // o servidor de mentira enquanto gera).
  const base = sharp({ create: { width: w, height: h, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 24 } } });
  const corpo = await (webp ? base.webp({ quality: 75 }) : base.jpeg({ quality: 80 })).toBuffer();
  cacheImg.set(chave, corpo);
  return corpo;
}

// Atraso de rede simulado por imagem (150-300 ms, sorteado a cada pedido).
const atrasoAleatorio = (fator = 1) => fator * (150 + Math.floor(Math.random() * 151));

/**
 * Abre a galeria numa visita nova (cache vazio) e devolve a página.
 * @param {import('playwright-core').Browser} browser
 * @param {{ atraso: boolean, conexao?: string }} o
 */
async function visita(browser, o) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, acceptDownloads: false });
  const page = await ctx.newPage();
  if (o.conexao) {
    await page.addInitScript(tipo => {
      Object.defineProperty(navigator, 'connection', { value: { effectiveType: tipo, addEventListener() {} } });
    }, o.conexao);
  }
  if (process.env.MEDE_PEDIDOS) page.on('request', r => { const m = r.url().match(/\/f\/([^/]+)\/(\d+)/); if (m) console.error('PEDIDO', m[1].slice(-4), m[2]); });
  page.on('pageerror', e => console.error('erro na página:', String(e)));
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.host === 'fotos.test' && u.pathname.startsWith('/f/')) {
      const m = u.pathname.match(/^\/f\/([^/]+)\/(\d+)(j)?(c)?$/);
      if (!m) return route.fulfill({ status: 404, body: '' });
      if (o.atraso) await new Promise(r => setTimeout(r, atrasoAleatorio(o.fator)));
      const webp = !m[3];
      const corpo = await imagem(m[1], Number(m[2]), webp);
      return route.fulfill({ status: 200, contentType: webp ? 'image/webp' : 'image/jpeg', body: corpo });
    }
    if (u.host !== 'fotos.test') return route.fulfill({ status: 204, body: '' });
    if (u.pathname === '/galeria/formatura') {
      return route.fulfill({ status: 200, headers: adminHtmlSecurityHeaders(NONCE), body: PAGINA });
    }
    if (u.pathname === GALERIA_JS.path) return route.fulfill({ status: 200, contentType: 'text/javascript', body: GALERIA_JS_MEDIDA });
    if (u.pathname === GALERIA_EXTRA_JS.path) return route.fulfill({ status: 200, contentType: 'text/javascript', body: GALERIA_EXTRA_JS.texto });
    const v = VENDOR.find(x => x.path === u.pathname);
    if (v) return route.fulfill({ status: 200, contentType: v.contentType, body: v.texto });
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('https://fotos.test/galeria/formatura');
  if (process.env.MEDE_LOG) console.error('página aberta');
  await page.waitForSelector('.g-grade .g-t, .g-t', { timeout: 15000 });
  if (process.env.MEDE_LOG) console.error('grade pronta');
  await page.locator('.g-t').first().click();
  await page.waitForSelector('.pswp__counter', { timeout: 15000 });
  return { ctx, page };
}

/**
 * Instrumento, dentro da página: usa os eventos do próprio PhotoSwipe e
 * performance.now(). A cada 'change' (slide novo vira o atual) abre uma ficha;
 * a ficha anota (a) o primeiro instante com QUALQUER imagem pronta no slide
 * (o placeholder msrc ou a foto) e (b) o instante em que a foto final está
 * carregada E decodificada. Varre a cada 2 ms (não depende de quadro novo).
 * `vazio`: no 'change' ainda não havia nada na tela naquele slide (cinza).
 * (Serializada para a página: nada de fechamento sobre o Node.)
 */
const INSTRUMENTO = () => {
  const w = /** @type {any} */ (window);
  const pswp = w.__lb.pswp;
  /** @type {any[]} */
  const fichas = [];
  w.__fichas = fichas;
  const pronta = (/** @type {any} */ img) => !!img && img.tagName === 'IMG' && img.complete && img.naturalWidth > 0 && !/^data:/.test(img.currentSrc || img.src || 'data:');
  const aberta = [];
  const varre = () => {
    for (const f of aberta) {
      if (f.fim != null || f.pulada) continue;
      const sl = f.sl;
      const c = sl.content;
      const el = c && c.element;
      const ph = c.placeholder && c.placeholder.element;
      const final = pronta(el) && c.state === 'loaded';
      if (f.qualquer == null && (final || (pronta(ph) && ph.isConnected))) f.qualquer = performance.now() - f.t0;
      if (final && !f.decodificando) {
        f.decodificando = true;
        el.decode().then(() => { f.fim = performance.now() - f.t0; }, () => { f.decodificando = false; });
      }
    }
  };
  setInterval(varre, 2);
  const nova = () => {
    for (const f of aberta) if (f.fim == null) f.pulada = true;
    const sl = pswp.currSlide;
    const c = sl.content;
    const ph = c.placeholder && c.placeholder.element;
    const vazio = !(pronta(c.element) && c.state === 'loaded') && !(pronta(ph) && ph.isConnected);
    const f = { i: pswp.currIndex, t0: performance.now(), sl, qualquer: null, fim: null, vazio, pulada: false };
    if (vazio && w.__depura) console.log('VAZIO', pswp.currIndex, c.state, !!c.element, c.element && c.element.complete, c.element && c.element.naturalWidth, !!sl.placeholder, ph && ph.src, ph && ph.complete, sl.data.msrc);
    aberta.push(f);
    fichas.push(f);
    varre();
  };
  pswp.on('change', nova);
  nova();
};

/** Uma visita: 15 passadas com pswp.next() a cada MEDE_INTERVALO ms (80). */
async function visitaMedida(browser, o) {
  const { ctx, page } = await visita(browser, o);
  try {
    if (o.cpu > 1) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: o.cpu });
    }
    await page.waitForFunction(() => {
      const w = /** @type {any} */ (window);
      const i = /** @type {HTMLImageElement | null} */ (document.querySelector('.pswp__img:not(.pswp__img--placeholder)'));
      return !!(w.__lb && w.__lb.pswp) && !!i && i.complete && i.naturalWidth > 0;
    }, null, { timeout: 15000 });
    if (process.env.MEDE_LOG) { page.on('console', m => console.error(m.text())); await page.evaluate(() => { /** @type {any} */ (window).__depura = true; }); }
    await page.evaluate(INSTRUMENTO);
    for (let k = 1; k <= 15; k++) {
      await page.evaluate(() => /** @type {any} */ (window).__lb.pswp.next());
      await page.waitForTimeout(Number(process.env.MEDE_INTERVALO || 80));
    }
    // Deixa a última assentar e coleta.
    await page.waitForTimeout(2500 * (o.atraso ? 2 : 1) * (o.cpu > 1 ? 2 : 1));
    const fichas = await page.evaluate(() => /** @type {any} */ (window).__fichas.slice(1).map((/** @type {any} */ f) => ({ i: f.i, qualquer: f.qualquer, fim: f.fim, vazio: f.vazio, pulada: f.pulada && f.fim == null })));
    return fichas;
  } finally {
    await ctx.close();
  }
}

/** @param {number[]} xs */
const media = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
/** @param {number[]} xs */
const p95 = xs => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)];
};

const CENARIOS = {
  sem: { atraso: false, cpu: 1 },
  com: { atraso: true, cpu: 1 },
  cpu4: { atraso: false, cpu: 4 },
  com2g: { atraso: true, cpu: 1, conexao: '2g' },
  maisatraso: { atraso: true, cpu: 1, fator: 4 },
};

// Aquece o gerador de imagens de mentira antes de medir: cada (foto, largura,
// formato) é gerada uma vez, fora do cronômetro. Senão a primeira passada
// mediria o tempo de gerar o JPEG no servidor de mentira, não o do visualizador.
const LARGURAS_AQUECIDAS = [200, 300, 400, 500, 600, 700, 800, 1000, 1200, 1600, 2048, 2560];
async function aquece() {
  const tarefas = [];
  for (const id of IDS) for (const w of LARGURAS_AQUECIDAS) for (const webp of [true, false]) tarefas.push([id, w, webp]);
  for (let i = 0; i < tarefas.length; i += 16) {
    await Promise.all(tarefas.slice(i, i + 16).map(([id, w, webp]) => imagem(id, w, webp)));
  }
}

const browser = await chromium.launch({ executablePath: chromiumLocal() });
await aquece();
const reps = Number(process.env.MEDE_REPETICOES || 3);
const escolhidos = (process.env.MEDE_CENARIOS || 'sem,com,cpu4,com2g').split(',').map(s => s.trim()).filter(Boolean);

const saida = [];
for (const nome of escolhidos) {
  const o = CENARIOS[/** @type {keyof typeof CENARIOS} */ (nome)];
  if (!o) throw new Error(`cenário desconhecido: ${nome}`);
  /** @type {any[]} */
  const todas = [];
  for (let r = 0; r < reps; r++) todas.push(...await visitaMedida(browser, o));
  const fim = todas.filter(x => x.fim != null).map(x => x.fim);
  const qq = todas.filter(x => x.qualquer != null).map(x => x.qualquer);
  const porRep = [];
  for (let r = 0; r < reps; r++) {
    const g = todas.slice(r * 15, r * 15 + 15);
    porRep.push({ qq: media(g.filter(x => x.qualquer != null).map(x => x.qualquer)), fim: media(g.filter(x => x.fim != null).map(x => x.fim)) });
  }
  const mediana = xs => { const t = xs.filter(x => !Number.isNaN(x)).sort((a, b) => a - b); return t.length ? t[Math.floor(t.length / 2)] : NaN; };
  saida.push({
    cenario: nome,
    passadas: todas.length,
    qq_med_ms: Math.round(media(qq)),
    qq_p95_ms: Math.round(p95(qq)),
    fim_med_ms: Math.round(media(fim)),
    fim_p95_ms: Math.round(p95(fim)),
    fim_mediana_das_reps: Math.round(mediana(porRep.map(x => x.fim))),
    vazias: todas.filter(x => x.vazio).length,
    sem_final: todas.filter(x => x.fim == null).length,
  });
}
await browser.close();
console.table(saida);
