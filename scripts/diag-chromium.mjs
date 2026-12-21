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
let pedidos = [], atraso = 0;
const original = worker.fetch;
worker.fetch = async (req, ...r) => { const u = new URL(req.url); if (u.pathname.startsWith('/f/')) pedidos.push({ p: u.pathname, d: req.headers.get('sec-fetch-dest'), a: req.headers.get('accept'), t: Math.round(performance.now()) }); if (atraso && u.pathname.startsWith('/f/')) await new Promise(k => setTimeout(k, atraso)); return original.call(worker, req, ...r); };
for (const modo of ['servidor, cache ligado', 'route.continue em tudo (cache desligado)']) {
  for (const rede of ['normal', '2g']) {
    const linhas = [];
    for (let v = 0; v < 6; v++) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      if (rede === '2g') await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { effectiveType: '2g', saveData: false, addEventListener() {}, removeEventListener() {} } }));
      if (modo.startsWith('route')) await page.route('**/*', r => r.continue());
      atraso = rede === '2g' ? 150 : 0;
      pedidos = [];
      await page.goto(w.url + '/galeria/diag', { waitUntil: 'load' });
      await page.waitForTimeout(rede === '2g' ? 3500 : 1200);
      const antes = pedidos.length;
      await page.locator('.g-grade .g-t').nth(1).tap();
      const abriu = await page.waitForSelector('.pswp--open', { timeout: 5000 }).then(() => 1, () => 0);
      await page.waitForTimeout(1500);
      const conta = {}; for (const x of pedidos) conta[x.p.slice(-9)] = (conta[x.p.slice(-9)] || 0) + 1;
      linhas.push({ total: pedidos.length, antes, abriu, repetidas: Object.entries(conta).filter(e => e[1] > 1).map(e => e.join('x')) });
      await ctx.close();
    }
    console.log('CACHE', JSON.stringify({ modo, rede, cargasComRepeticao: linhas.filter(l => l.repetidas.length).length + '/6', linhas }));
  }
}
await browser.close();
await w.fecha?.();
process.exit(0);
