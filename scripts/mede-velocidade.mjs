// Mede a velocidade das páginas no CELULAR: o Worker de verdade num servidor
// local (scripts/worker-local.mjs: KV e DO em memória, Drive e mundo externo
// falsos) e um Chromium emulando um celular (390x844, CPU 4x mais lenta, rede
// 4G lenta). Por página, a mediana de N execuções de:
//   TTFB, FCP, LCP, CLS, TBT (long tasks depois do FCP), requisições, bytes de
//   HTML / CSS / JS (inline e externos) e fontes/imagens, e o CPU do Worker
//   (tempo de relógio e de CPU do processo dentro de worker.fetch, com a rede
//   falsa em memória — ou seja, o custo do código do site, sem a rede).
//
// Uso (precisa do gancho de cloudflare:workers):
//   node --import ./scripts/node-com-workers.mjs scripts/mede-velocidade.mjs
//   ... --runs=3 --so=home,projeto --json=saida.json --sem-throttle --sem-brotli --kv-ms=15
// (--kv-ms: atraso por leitura de KV, para ver o efeito de leituras em sequência; --sem-brotli: sem a compressão que a Cloudflare faz)
// CHROMIUM_PATH=/usr/bin/google-chrome se o Chromium do Playwright não estiver em /opt/pw-browsers.
// Não é teste: não falha. Serve para comparar antes/depois de uma mudança.

/* global performance, PerformanceObserver, document, window */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { chromium } from 'playwright-core';
import worker from '../src/index.js';
import { sobeWorker, entraNoPainel } from './worker-local.mjs';

const arg = (/** @type {string} */ n) => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const RUNS = Number(arg('runs') || 3);
const SO = (arg('so') || '').split(',').filter(Boolean);
const JSON_OUT = arg('json') || '';
const THROTTLE = !process.argv.includes('--sem-throttle');
const BROTLI = !process.argv.includes('--sem-brotli');
const KV_MS = Number(arg('kv-ms') || 0);

function chromiumLocal() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  const dir = readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().pop();
  // O Playwright mudou a pasta de chrome-linux para chrome-linux64.
  return dir && ['chrome-linux64', 'chrome-linux'].map(p => `${base}/${dir}/${p}/chrome`).find(p => existsSync(p));
}

// ---- Os dados falsos --------------------------------------------------------
const lh = (/** @type {string} */ id) => `https://lh3.googleusercontent.com/d/${id}`;
const PASTA_UNICA = 'PASTAUNICA00001';
const PASTA_ALBUM = 'PASTAALBUM000001';
const NOMES_CAP = ['Amarelinhos', 'Cinesanta', 'Fantasia terceirao', 'Festa Junina', 'FNUSC', 'Gala', 'Mostra 2025', 'PiauiFest 2025', 'PiauiFut', 'Shows no recreio', 'Tribos'];
const pastaDrive = (/** @type {string} */ id, /** @type {string} */ name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' });
const foto = (/** @type {string} */ id, /** @type {number} */ i) => ({
  id, name: `IMG_${String(1000 + i)}.jpg`, mimeType: 'image/jpeg', size: String(3_000_000 + i * 997),
  imageMediaMetadata: { width: i % 3 ? 4000 : 3000, height: i % 3 ? 3000 : 4000, time: `2026:11:06 ${String(10 + (i % 10)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00` },
  createdTime: '2026-11-06T15:00:00.000Z', modifiedTime: '2026-11-07T15:00:00.000Z',
});
/** @type {Record<string, any[]>} */
const ARVORE = {
  [PASTA_UNICA]: Array.from({ length: 240 }, (_, i) => foto(`UNICA${String(i).padStart(7, '0')}`, i)),
  [PASTA_ALBUM]: NOMES_CAP.map((n, i) => pastaDrive(`CAPITULO${String(i).padStart(5, '0')}`, `${String(i + 1).padStart(2, '0')} - ${n}`)),
};
NOMES_CAP.forEach((_, c) => {
  ARVORE[`CAPITULO${String(c).padStart(5, '0')}`] = Array.from({ length: 60 + c * 20 }, (_, i) => foto(`CAP${String(c).padStart(2, '0')}F${String(i).padStart(7, '0')}`, i));
});
/** @type {any[]} */
const EVENTOS = [];
const base = (/** @type {number} */ i, /** @type {Record<string, any>} */ o) => ({
  id: 'ev' + i, status: 'entregue', visible: true, comingSoon: false, pinned: false, accessType: 'public', category: 'Formatura',
  driveUrl: '', driveUrlInstagram: '', projectUrl: '', photos: [lh(`FOTO_${i}_AAAAAAAAAA`), lh(`FOTO_${i}_BBBBBBBBBB`), lh(`FOTO_${i}_CCCCCCCCCC`)],
  thumbnailUrl: lh(`FOTO_${i}_AAAAAAAAAA`), galeriaCapitulos: false, date: '2026-10-04', promisedDate: '', eventCredits: 'Luca F. Chala',
  longDescription: 'Cobertura completa do evento, com fotos de palco, bastidores e convidados. '.repeat(3),
  photosAlert: { active: false, addedAt: null, expiresAfterHours: 24 }, ...o,
});
EVENTOS.push(base(1, { slug: 'formatura-unica', title: 'Formatura Medicina 2026', pinned: true, driveUrl: `https://drive.google.com/drive/folders/${PASTA_UNICA}` }));
EVENTOS.push(base(2, { slug: 'entrenos2026', title: 'Entre Nós', galeriaCapitulos: true, galeriaAbertura: 'Um ano de palco, plateia e luz.', driveUrl: `https://drive.google.com/drive/folders/${PASTA_ALBUM}`, date: '2026-11-06' }));
for (let i = 3; i <= 14; i++) EVENTOS.push(base(i, { slug: `evento-${i}`, title: `Evento de exemplo ${i}`, category: ['Formatura', 'Casamento', 'Esporte', 'Ensaio'][i % 4], date: `2026-0${1 + (i % 9)}-1${i % 9}` }));
const SEMENTE = {
  events: JSON.stringify(EVENTOS),
  categories: JSON.stringify(['Formatura', 'Casamento', 'Esporte', 'Ensaio']),
  agenda: 'Agenda aberta para 2027',
};

/** @param {URL} url */
function googleFalso(url) {
  if (url.host === 'oauth2.googleapis.com') return Response.json({ access_token: 'ya29.mede', expires_in: 3599 });
  if (url.host !== 'www.googleapis.com' || url.pathname !== '/drive/v3/files') return null;
  const q = url.searchParams.get('q') || '';
  const id = q.match(/^'([^']+)' in parents/)?.[1] || '';
  let files = ARVORE[id] || [];
  if (q.includes('mimeType =')) files = files.filter(f => f.mimeType === 'application/vnd.google-apps.folder');
  return Response.json({ files });
}

// O CPU do Worker: embrulha worker.fetch (o objeto exportado é mutável).
/** @type {{ cpu: number, rel: number }[]} */
let medidas = [];
const fetchOriginal = worker.fetch;
worker.fetch = /** @type {any} */ (async (/** @type {any[]} */ ...a) => {
  const c0 = process.cpuUsage(), t0 = performance.now();
  const r = await /** @type {any} */ (fetchOriginal).apply(worker, a);
  const c = process.cpuUsage(c0);
  medidas.push({ cpu: (c.user + c.system) / 1000, rel: performance.now() - t0 });
  // A Cloudflare comprime (brotli) HTML, CSS, JS e SVG na borda; o servidor local não.
  // Sem isto, os bytes e o tempo de rede das páginas ficariam 4x maiores que os de produção.
  if (BROTLI && r.status === 200 && r.body && /text\/|javascript|json|svg|xml/.test(r.headers.get('content-type') || '')) {
    const z = brotliCompressSync(Buffer.from(await r.arrayBuffer()), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
    const h = new Headers(r.headers); h.set('content-encoding', 'br'); h.delete('content-length');
    return new Response(z, { status: r.status, headers: h });
  }
  return r;
});

/** @type {Awaited<ReturnType<typeof sobeWorker>>} */
const w = await sobeWorker({
  kv: SEMENTE, kvMs: KV_MS,
  env: { GOOGLE_DRIVE_API_KEY: 'AIzaChaveMede', GOOGLE_OAUTH_CLIENT_ID: 'x', GOOGLE_OAUTH_CLIENT_SECRET: 'x', GOOGLE_OAUTH_REFRESH_TOKEN: 'x' },
  externo: url => { const r = googleFalso(url); if (r && url.host === 'www.googleapis.com') driveChamadas++; return r; },
});

// Leituras do KV e chamadas ao Drive falso por página (o que custa de verdade em produção).
let kvLeituras = 0, driveChamadas = 0;
const kvHas = w.kv.has.bind(w.kv);
w.kv.has = k => { kvLeituras++; return kvHas(k); };

const browser = await chromium.launch({ executablePath: chromiumLocal() });

// Um JPEG de verdade (~25 KB), gerado no próprio Chromium, para as capas pesarem como capas.
const JPEG = await (async () => {
  const p = await browser.newPage();
  const b64 = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 450;
    const g = c.getContext('2d'); if (!g) return '';
    const gr = g.createLinearGradient(0, 0, 600, 450); gr.addColorStop(0, '#c33'); gr.addColorStop(1, '#36c');
    g.fillStyle = gr; g.fillRect(0, 0, 600, 450);
    for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 7},60%,50%)`; g.fillRect((i * 37) % 600, (i * 91) % 450, 14, 14); }
    return c.toDataURL('image/jpeg', 0.7).split(',')[1];
  });
  await p.close();
  return Buffer.from(b64, 'base64');
})();

/**
 * @param {{ nome: string, caminho: string, logado?: boolean }} pg
 */
async function umaMedicao(pg) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.route(/^https:\/\/lh3\.googleusercontent\.com\//, r => r.fulfill({ contentType: 'image/jpeg', body: JPEG, headers: { 'cache-control': 'public, max-age=31536000' } }));
  await page.route(/^https:\/\/(?!lh3)[^/]*\.(?!local)/, r => (/127\.0\.0\.1/.test(r.request().url()) ? r.continue() : r.fulfill({ status: 200, contentType: 'text/javascript', body: '' })));
  if (pg.logado) await entraNoPainel(page, w.url);
  const cdp = await ctx.newCDPSession(page);
  await page.addInitScript(() => {
    const W = /** @type {any} */ (window);
    W.__m = { lcp: 0, cls: 0, longs: [], fcp: 0 };
    new PerformanceObserver(l => { for (const e of l.getEntries()) W.__m.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(l => { for (const e of /** @type {any} */ (l.getEntries())) if (!e.hadRecentInput) W.__m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver(l => { for (const e of l.getEntries()) W.__m.longs.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') W.__m.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
  });
  /** @type {{ url: string, tipo: string, bytes: number }[]} */
  const reqs = [];
  cdp.on = cdp.on.bind(cdp);
  await cdp.send('Network.enable');
  /** @type {Map<string, string>} */
  const tipoDe = new Map();
  cdp.on('Network.responseReceived', e => tipoDe.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', e => reqs.push({ url: '', tipo: tipoDe.get(e.requestId) || '', bytes: e.encodedDataLength }));
  cdp.on('Network.requestWillBeSent', e => tipoDe.set('u' + e.requestId, e.request.url));
  if (THROTTLE) {
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  medidas = [];
  kvLeituras = 0; driveChamadas = 0;
  const t0 = Date.now();
  await page.goto(w.url + pg.caminho, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const m = await page.evaluate(() => {
    const W = /** @type {any} */ (window);
    const nav = /** @type {PerformanceNavigationTiming} */ (performance.getEntriesByType('navigation')[0]);
    const fcp = W.__m.fcp;
    const tbt = W.__m.longs.filter((/** @type {number[]} */ l) => l[0] >= fcp).reduce((/** @type {number} */ s, /** @type {number[]} */ l) => s + Math.max(0, l[1] - 50), 0);
    const inl = { js: 0, css: 0 };
    document.querySelectorAll('script:not([src])').forEach(s => { inl.js += (s.textContent || '').length; });
    document.querySelectorAll('style').forEach(s => { inl.css += (s.textContent || '').length; });
    return { ttfb: nav.responseStart, fcp, lcp: W.__m.lcp, cls: W.__m.cls, tbt, longs: W.__m.longs.length, load: nav.loadEventEnd, html: document.documentElement.outerHTML.length, inlJs: inl.js, inlCss: inl.css };
  });
  const rec = await page.evaluate(() => performance.getEntriesByType('resource').map(r => { const x = /** @type {PerformanceResourceTiming} */ (r); return { n: x.name, t: x.initiatorType, e: x.encodedBodySize, d: x.decodedBodySize }; }));
  const nav = await page.evaluate(() => { const n = /** @type {PerformanceNavigationTiming} */ (performance.getEntriesByType('navigation')[0]); return { enc: n.encodedBodySize, dec: n.decodedBodySize }; });
  const soma = (/** @type {(r: typeof rec[0]) => boolean} */ f) => rec.filter(f).reduce((s, r) => s + r.e, 0);
  const ultima = medidas.find(x => x) || { cpu: 0, rel: 0 };
  const htmlCpu = medidas.filter(x => x).reduce((s, x) => s + x.cpu, 0);
  await ctx.close();
  void reqs; void t0;
  return {
    ...m, htmlEnc: nav.enc, htmlDec: nav.dec,
    cssExt: soma(r => /\.css(\?|$)/.test(r.n) || r.t === 'css'), jsExt: soma(r => /\.js(\?|$)/.test(r.n) || (r.t === 'script')),
    fonts: soma(r => /\/fonts\//.test(r.n)), imgs: soma(r => r.t === 'img'),
    n: rec.length + 1, cpuWorker: ultima.cpu, relWorker: ultima.rel, cpuTodos: htmlCpu, nPedidosWorker: medidas.length, kv: kvLeituras, drive: driveChamadas,
  };
}

const PAGINAS = [
  { nome: 'home', caminho: '/' },
  { nome: 'projeto', caminho: '/evento-5' },
  { nome: 'galeria-unica', caminho: '/galeria/formatura-unica' },
  { nome: 'album', caminho: '/galeria/entrenos2026' },
  { nome: 'album-capitulo', caminho: '/galeria/entrenos2026/festa-junina' },
  { nome: 'dashboard', caminho: '/dashboard', logado: true },
].filter(p => !SO.length || SO.includes(p.nome));

const mediana = (/** @type {number[]} */ v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
/** @type {Record<string, Record<string, number>>} */
const saida = {};
for (const pg of PAGINAS) {
  // Uma passada de aquecimento (isolate frio vs. quente: o do site real também tem os dois).
  try { await umaMedicao(pg); } catch (e) { console.error(pg.nome, 'aquecimento falhou', String(e).split('\n')[0]); }
  /** @type {Record<string, number>[]} */
  const rs = [];
  for (let i = 0; i < RUNS; i++) {
    try { rs.push(/** @type {any} */ (await umaMedicao(pg))); } catch (e) { console.error(pg.nome, 'falhou', String(e).split('\n')[0]); }
  }
  if (!rs.length) continue;
  /** @type {Record<string, number>} */
  const med = {};
  for (const k of Object.keys(rs[0])) if (typeof rs[0][k] === 'number') med[k] = mediana(rs.map(r => r[k]));
  saida[pg.nome] = med;
}
await w.fecha();
await browser.close();

const f0 = (/** @type {number} */ n) => Math.round(n || 0);
const kb = (/** @type {number} */ n) => (n / 1024).toFixed(1);
console.log(`\nMediana de ${RUNS} (celular 390x844${THROTTLE ? ', CPU 4x, 4G lento' : ', SEM throttle'})`);
console.log('pagina          TTFB  FCP   LCP   CLS    TBT  longs  HTMLbr/raw(KB)  inlJS/CSS(KB)  CSSext JSext fontes imgs(KB) req  cpuW(ms) relW kvR drive');
for (const [nome, m] of Object.entries(saida)) {
  console.log(`${nome.padEnd(15)} ${String(f0(m.ttfb)).padStart(4)} ${String(f0(m.fcp)).padStart(5)} ${String(f0(m.lcp)).padStart(5)} ${m.cls.toFixed(3)} ${String(f0(m.tbt)).padStart(5)} ${String(f0(m.longs)).padStart(5)}  ${kb(m.htmlEnc).padStart(6)}/${kb(m.htmlDec).padStart(6)}   ${kb(m.inlJs)}/${kb(m.inlCss)}`
    + `   ${kb(m.cssExt)} ${kb(m.jsExt)} ${kb(m.fonts)} ${kb(m.imgs)} ${f0(m.n)} ${m.cpuWorker.toFixed(1)} ${m.relWorker.toFixed(1)} ${f0(m.kv)} ${f0(m.drive)}`);
}
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(saida, null, 1));
