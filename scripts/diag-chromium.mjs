// TEMPORÁRIO, só para diagnóstico em PR rascunho: nunca vai para a main.
import { chromium } from 'playwright-core';
import { sobeWorker } from './worker-local.mjs';
import { existsSync, readdirSync } from 'node:fs';
import worker from '../src/index.js';
const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
const local = existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined;
const RAIZ = 'PASTA_DIAG_00001';
const files = Array.from({ length: 80 }, (_, i) => ({ id: `FOTO_DIAG_${String(i).padStart(6, '0')}`, name: `${i}.jpg`, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: i % 5 === 3 ? { width: 2000, height: 3000 } : { width: 3000, height: 2000 } }));
const browser = await chromium.launch(local ? { executablePath: local } : {});
console.log('Chromium', browser.version(), base, existsSync(base) ? readdirSync(base).join() : '');
const p0 = await browser.newPage();
const b64 = await p0.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 600, 400); return c.toDataURL('image/webp').split(',')[1]; });
await p0.close();
const IMG = Buffer.from(b64, 'base64');
const ev = { id: '1', slug: 'diag', title: 'Diag', visible: true, accessType: 'public', category: 'x', date: '2026-10-04', driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`, photos: [], thumbnailUrl: '', status: 'entregue' };
const w = await sobeWorker({
  kv: { events: JSON.stringify([ev]) }, env: { GOOGLE_DRIVE_API_KEY: 'AIzaDiag' },
  externo: url => {
    if (url.host === 'lh3.googleusercontent.com') return new Response(IMG, { headers: { 'Content-Type': 'image/webp' } });
    if (url.pathname === '/drive/v3/files') return Response.json({ files: (url.searchParams.get('q') || '').includes('.folder\'') ? [] : files });
    return null;
  },
});
let pedidos = [];
const original = worker.fetch;
worker.fetch = async (req, ...r) => { const u = new URL(req.url); if (u.pathname.startsWith('/f/')) pedidos.push({ p: u.pathname, d: req.headers.get('sec-fetch-dest'), a: req.headers.get('accept'), t: Math.round(performance.now()) }); return original.call(worker, req, ...r); };
for (const [nome, vp, dpr] of [['iPhone', { width: 390, height: 844 }, 3], ['Android', { width: 360, height: 780 }, 2], ['Pixel', { width: 412, height: 915 }, 2.625]]) {
  for (const modo of ['servidor de verdade', 'route sem cache-control', 'route com immutable']) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    pedidos = [];
    if (modo !== 'servidor de verdade') await page.route('**/f/**', r => { pedidos.push({ p: new URL(r.request().url()).pathname, d: r.request().headers()['sec-fetch-dest'], a: r.request().headers()['accept'], t: Math.round(performance.now()) }); return r.fulfill({ contentType: 'image/webp', body: IMG, headers: modo.includes('immutable') ? { 'cache-control': 'public, max-age=31536000, immutable' } : {} }); });
    await page.goto(w.url + '/galeria/diag', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const da1 = pedidos.filter(x => x.p.includes('FOTO_DIAG_000000/'));
    const conta = {}; for (const x of pedidos) conta[x.p] = (conta[x.p] || 0) + 1;
    const rt = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => e.name.includes('FOTO_DIAG_000000')).map(e => [e.initiatorType, e.transferSize, Math.round(e.startTime), new URL(e.name).pathname]));
    console.log(JSON.stringify({ nome, modo, primeira: da1.length, repetidas: Object.values(conta).filter(n => n > 1).length, total: pedidos.length, da1, rt }));
    await ctx.close();
  }
}
await browser.close();
await w.fecha?.();
process.exit(0);
