// A retrospectiva no navegador de verdade (src/ui/retro.js e src/navegador/retro/), com o Worker
// real: o anel na abertura do álbum, a história da turma, a da pessoa (com o resultado da busca
// pelo rosto já guardado no aparelho), a das favoritas, a música e o vídeo, que tem de sair
// tocável. E, no mesmo álbum, a página seguinte que o navegador busca antes do clique.
/* global document, window, navigator, performance, sessionStorage, createImageBitmap, VideoEncoder, AudioEncoder, AudioContext, AudioBufferSourceNode, btoa */
import { sobeWorker } from './worker-local.mjs';
import { abreNavegador, roteiro } from './roteiro.mjs';
import { d1Sqlite } from '../tests/helpers/d1.js';

const { registra, cenario, fim } = roteiro(import.meta.url);

// Oito eventos de três anos, cinco fotos em cada; a cor diz o evento, e o número, a foto.
const EVENTOS = ['Interclasse 2024', 'Festa Junina', 'Viagem', 'Show de Talentos', 'Dia do Brega', 'Gincana', 'Formatura', 'Churrasco'];
const pasta = (/** @type {number} */ i) => `PASTA_DO_EVENTO_${i}`;
const foto = (/** @type {number} */ e, /** @type {number} */ n) => `FOTO_E${e}_N${n}_00000`;
const quando = (/** @type {number} */ e) => `${2024 + Math.floor(e / 3)}:0${1 + e % 3 * 3}:10 10:00:00`;
const CORES = ['7a3b3b', '3b5a7a', '3b7a4f', '7a6c3b', '5f3b7a', '3b7a78', '7a3b66', '555555'];
/** @param {string} id @param {number} w */
const svg = (id, w) => {
  const m = /** @type {RegExpMatchArray} */ (id.match(/FOTO_E(\d)_N(\d)/)), pe = Number(m[2]) % 3 === 2, h = Math.round(pe ? w * 1.5 : w / 1.5);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${pe ? '200 300' : '300 200'}"><rect width="300" height="300" fill="#${CORES[Number(m[1])]}"/><text x="20" y="120" font-size="90" fill="#fff">${m[1]}.${m[2]}</text></svg>`;
};
const w = await sobeWorker({
  kv: { events: JSON.stringify([{ id: '1', slug: 'album', title: 'O nosso álbum', accessType: 'public', visible: true, date: '2026-12-01', galeriaAbertura: 'Um texto de abertura.', galeriaEstilo: 'tela-cheia', galeriaCapitulos: true, buscaRosto: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_DO_ALBUM_01' }]) },
  env: { CONSENT_DB: d1Sqlite(), WORKERS_PLANO: 'pago', GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123', AWS_ACCESS_KEY_ID: 'A', AWS_SECRET_ACCESS_KEY: 'B' },
  externo: async u => {
    if (u.pathname === '/drive/v3/files') {
      const q = u.searchParams.get('q') || '', de = EVENTOS.findIndex((_, i) => q.includes(pasta(i)));
      if (q.includes("mimeType = 'application/vnd.google-apps.folder'") || de < 0) return Response.json({ files: de < 0 ? EVENTOS.map((name, i) => ({ id: pasta(i), name, mimeType: 'application/vnd.google-apps.folder' })) : [] });
      return Response.json({ files: [1, 2, 3, 4, 5].map(n => ({ id: foto(de, n), name: `${n}.jpg`, mimeType: 'image/jpeg', size: '900000', imageMediaMetadata: { ...(n % 3 === 2 ? { width: 4000, height: 6000 } : { width: 6000, height: 4000 }), time: quando(de) } })) });
    }
    const m = u.host === 'lh3.googleusercontent.com' && u.pathname.match(/(FOTO_E\d_N\d_0+)=w(\d+)/);
    return m ? new Response(svg(m[1], Number(m[2])), { headers: { 'Content-Type': 'image/svg+xml' } }) : null;
  },
});
const browser = await abreNavegador();
/** @type {string[]} */
const erros = [];
const CELULAR = { viewport: { width: 390, height: 693 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

/** @param {import('playwright-core').BrowserContextOptions} [op] @param {string} [hash] @param {(ctx: import('playwright-core').BrowserContext) => Promise<void>} [antes] */
async function abre(op = CELULAR, hash = '', antes) {
  const ctx = await browser.newContext(op);
  const page = await ctx.newPage();
  page.on('pageerror', e => erros.push(String(e)));
  page.on('console', m => { if (/Content Security Policy/i.test(m.text())) erros.push(m.text()); });
  // O compartilhar do celular: guarda o que a página mandaria.
  await page.addInitScript(() => {
    /** @type {any} */ (window).mandados = [];
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'share', { value: async (/** @type {any} */ d) => { /** @type {any} */ (window).mandados.push(d.files[0]); } });
  });
  if (antes) await antes(ctx);
  await page.goto(`${w.url}/galeria/album${hash}`);
  return { ctx, page };
}
/** @param {import('playwright-core').Page} page */
const ve = page => page.evaluate(() => ({
  aberta: !!document.querySelector('dialog.rt[open]'),
  partes: [...document.querySelectorAll('.rt-barras b')].map(b => Number((/** @type {HTMLElement} */ (b).style.transform.match(/[\d.]+/) || ['0'])[0])),
  fala: (document.querySelector('.rt-fala') || { textContent: '' }).textContent || '',
  botoes: [...document.querySelectorAll('.rt-fim .rt-b')].map(b => b.textContent),
}));
/** @param {import('playwright-core').Page} page @param {(v: Awaited<ReturnType<typeof ve>>) => boolean} f @param {number} [ms] */
async function ate(page, f, ms = 8000) {
  const t = Date.now() + ms;
  let v = await ve(page);
  while (Date.now() < t && !f(v)) { await page.waitForTimeout(80); v = await ve(page); }
  return v;
}
/** @param {import('playwright-core').Page} page */
const ateOFim = async page => { for (let i = 0; i < 20 && !(await ve(page)).botoes.length; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(120); } return ate(page, v => v.botoes.length > 0); };
/** Cores diferentes na tela: um canvas vazio tem uma. @param {import('playwright-core').Page} page */
const cores = page => page.evaluate(() => { const c = /** @type {HTMLCanvasElement} */ (document.querySelector('.rt-tela')); const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); const d = x.getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4 * 997) s.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`); return s.size; });

// As capas do índice vêm do resumo de cada evento, feito quando a página dele é lida.
const slugDe = (/** @type {number} */ e) => EVENTOS[e].toLowerCase().replace(/ /g, '-');
for (let i = 0; i < 20 && !(await (await fetch(`${w.url}/galeria/album`)).text()).includes('id="al-retro"'); i++) {
  if (!i) await Promise.all(EVENTOS.map((_, e) => fetch(`${w.url}/galeria/album/${slugDe(e)}`).then(r => r.text())));
  await new Promise(r => setTimeout(r, 250));
}

await cenario('A da turma: abre pelo anel, anda sozinha, pausa e fecha', async () => {
  const { ctx, page } = await abre();
  const anel = page.locator('#al-retro');
  await anel.waitFor();
  registra(!(await page.evaluate(() => performance.getEntriesByType('resource').some(e => /\/retro\./.test(e.name)))), 'o tocador não pesa na abertura da página: só vem no toque');
  await anel.tap();
  const v = await ate(page, x => x.aberta && x.partes[0] > 0.1);
  registra(v.aberta && v.partes.length === 4 && /O nosso álbum: a nossa retrospectiva/.test(v.fala) && await cores(page) > 4, 'abre na capa, com a foto e o que se lê em voz alta', v);
  const n = await ate(page, x => /eventos/.test(x.fala), 9000);
  registra(/^Foram 8 eventos, de 2024 a 2026$/.test(n.fala) && n.partes[0] === 1, 'passa sozinha para os números: 8 eventos, de 2024 a 2026', n);
  // Segurar o dedo pausa.
  const caixa = /** @type {{ x: number, y: number, width: number, height: number }} */ (await page.locator('.rt-depois').boundingBox());
  await page.mouse.move(caixa.x + 60, caixa.y + 300);
  await page.mouse.down();
  await page.waitForTimeout(300);
  const a = (await ve(page)).partes[1];
  await page.waitForTimeout(900);
  const b = (await ve(page)).partes[1];
  await page.mouse.up();
  await page.waitForTimeout(300);
  registra(Math.abs(a - b) < 0.03 && (await ve(page)).partes[2] === 0, 'segurar o dedo pausa, e soltar não pula a parte', { a, b });
  await page.touchscreen.tap(330, 350);
  const m = await ate(page, x => x.partes[1] === 1 && x.partes[2] > 0);
  registra(m.partes[1] === 1 && m.partes[2] < 0.5 && m.partes[3] === 0, 'um toque passa para a próxima parte', m);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  registra(!(await ve(page)).aberta && await page.evaluate(() => document.activeElement?.id === 'al-retro' && !document.querySelector('.rt') && !document.documentElement.style.overflow), 'fechar limpa tudo e devolve o foco ao anel');
  await ctx.close();
});

await cenario('A música acompanha a história, e dá para tirar o som', async () => {
  // O que o navegador manda tocar: de que ponto da música, e o volume.
  const espia = (/** @type {import('playwright-core').BrowserContext} */ c) => c.addInitScript(() => {
    const w = /** @type {any} */ (window), toca = AudioBufferSourceNode.prototype.start, ganho = AudioContext.prototype.createGain;
    w.tocou = [];
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.context instanceof AudioContext) w.tocou.push({ de: a[1] || 0, dura: this.buffer?.duration }); return toca.apply(this, /** @type {any} */ (a)); };
    AudioContext.prototype.createGain = function () { const g = ganho.call(this); w.volume = () => g.gain.value; w.contexto = this; return g; };
  });
  const { ctx, page } = await abre(CELULAR, '', espia);
  await page.locator('#al-retro').tap();
  await ate(page, x => x.aberta && x.partes[0] > 0.1);
  await page.waitForFunction(() => /** @type {any} */ (window).tocou.length > 0, null, { timeout: 15000 }).catch(() => {});
  const um = await page.evaluate(() => { const w = /** @type {any} */ (window); return { tocou: w.tocou, volume: w.volume(), estado: w.contexto.state }; });
  registra(um.tocou.length >= 1 && um.tocou[0].dura > 15 && um.volume > 0.5, 'a música toca junto, do tamanho da história', um);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(700);
  const pulou = await page.evaluate(() => /** @type {any} */ (window).tocou.at(-1).de);
  registra(pulou > 2, 'pular de parte leva a música junto', pulou);
  await page.locator('.rt-pausa').tap();
  await page.waitForTimeout(300);
  const pausada = await page.evaluate(() => /** @type {any} */ (window).contexto.state);
  await page.locator('.rt-som').tap();
  const mudo = await page.evaluate(() => ({ volume: /** @type {any} */ (window).volume(), rotulo: document.querySelector('.rt-som')?.getAttribute('aria-label') }));
  registra(pausada === 'suspended' && mudo.volume === 0 && mudo.rotulo === 'Ligar o som', 'pausar para a música, e o alto-falante tira o som', { pausada, ...mudo });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const fechada = await page.evaluate(() => /** @type {any} */ (window).contexto.state);
  await page.locator('#al-retro').tap();
  await ate(page, x => x.aberta && x.partes[0] > 0.05);
  registra(fechada === 'closed' && await page.locator('.rt-som').getAttribute('aria-label') === 'Ligar o som', 'fechar desliga a música, e quem tirou o som o encontra desligado', fechada);
  await ctx.close();
});

await cenario('O vídeo e a imagem', async () => {
  const { ctx, page } = await abre();
  await page.locator('#al-retro').tap();
  await ate(page, x => x.aberta && x.partes[0] > 0.05);
  const f = await ateOFim(page);
  const sabe = await page.evaluate(async () => { try { return !!(await VideoEncoder.isConfigSupported({ codec: 'avc1.42E028', width: 1080, height: 1920, bitrate: 7e6, framerate: 30 })).supported; } catch { return false; } });
  registra(sabe ? f.botoes[0] === 'Fazer o vídeo para os stories' : f.botoes[0] === 'Compartilhar a imagem', 'no fim: o vídeo é o principal (sem codificador no aparelho, a imagem)', { sabe, ...f });
  await page.getByRole('button', { name: 'Compartilhar a imagem' }).click();
  await page.waitForFunction(() => /** @type {any} */ (window).mandados.length > 0);
  const im = await page.evaluate(async () => { const a = /** @type {any} */ (window).mandados[0], b = await createImageBitmap(a); return { nome: a.name, tipo: a.type, w: b.width, h: b.height, tam: a.size }; });
  registra(im.tipo === 'image/jpeg' && im.w === 1080 && im.h === 1920 && im.tam > 40_000, 'a imagem sai em 1080 × 1920', im);
  if (sabe) {
    await page.locator('.rt-b1').click();
    const pronto = await ate(page, x => /Compartilhar o vídeo|Não deu/.test(x.botoes[0] || ''), 100_000);
    await page.locator('.rt-b1').click();
    // Toca numa aba em branco: a CSP do site não deixa vídeo nenhum na página, e está certa.
    const arq = await page.evaluate(async () => {
      const a = /** @type {any} */ (window).mandados[1], u = new Uint8Array(await a.arrayBuffer());
      let s = '';
      for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
      return { nome: a.name, tipo: a.type, tam: a.size, b64: btoa(s) };
    });
    const branca = await ctx.newPage();
    const v = { ...arq, b64: '', ...await branca.evaluate(async b64 => {
      const el = document.createElement('video');
      el.muted = true;
      el.src = `data:video/mp4;base64,${b64}`;
      await new Promise(ok => { el.onloadeddata = ok; el.onerror = ok; });
      el.currentTime = 1.5;
      await new Promise(ok => { el.onseeked = ok; setTimeout(ok, 4000); });
      const c = document.createElement('canvas');
      c.width = 54; c.height = 96;
      const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      x.drawImage(el, 0, 0, 54, 96);
      const d = x.getImageData(0, 0, 54, 96).data, s = new Set();
      for (let i = 0; i < d.length; i += 4) s.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`);
      return { w: el.videoWidth, h: el.videoHeight, dur: el.duration, cores: s.size };
    }, arq.b64) };
    // Este Chromium não comprime AAC; onde comprime, a música tem de ir dentro do arquivo.
    const aac = await page.evaluate(async () => { try { return !!(await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 })).supported; } catch { return false; } });
    registra(Buffer.from(arq.b64, 'base64').includes('mp4a') === aac && (await page.locator('.rt-nota').textContent() || '').includes('sai sem som') === !aac, 'a música vai no arquivo quando o aparelho sabe; quando não, a página avisa', { aac });
    registra(/Compartilhar o vídeo/.test(pronto.botoes[0] || '') && v.tipo === 'video/mp4' && v.w === 1080 && v.h === 1920 && v.dur > 15 && v.dur < 30 && v.cores > 4, 'o vídeo sai tocável: MP4, 1080 × 1920, com as fotos dentro', { pronto: pronto.botoes[0], ...v });
  }
  await ctx.close();
});

/** O resultado da busca pelo rosto, como o aparelho o guarda. @param {number} quantas por evento @param {number} eventos */
async function guardado(quantas, eventos) {
  /** @type {any[]} */
  const r = [];
  for (let e = 0; e < eventos; e++) {
    const slug = slugDe(e);
    const t = await (await fetch(`${w.url}/galeria/album/${slug}`)).text();
    const d = JSON.parse((t.match(/id="g-dados"[^>]*>([\s\S]*?)<\/script>/) || [])[1] || '{"secoes":[]}');
    for (const s of d.secoes) { const n = s.as.length / s.fotos.length; s.fotos.slice(0, e === 2 ? 5 : quantas).forEach((/** @type {any} */ f, /** @type {number} */ i) => r.push({ cap: slug, id: f[0], k: `${d.slug}.${s.as.slice(i * n, i * n + n).trim()}`, sim: 98 - i, ...(e === 1 && !i ? { b: [0.45, 0.3, 0.06, 0.1] } : {}) })); }
  }
  return r;
}

await cenario('A da pessoa: sai do resultado da busca pelo rosto', async () => {
  const lista = await guardado(2, 6);
  const { ctx, page } = await abre(CELULAR, '#minhas-fotos', c => c.addInitScript(l => sessionStorage.setItem('rs-res:album', JSON.stringify({ em: Date.now(), j: { resultados: l, faces: [] } })), lista));
  const bt = page.getByRole('button', { name: 'Ver a minha retrospectiva' });
  await bt.waitFor();
  registra(lista.length === 15 && !(await page.locator('#rs-cartao-abrir').evaluate(b => b.classList.contains('rs-btn-1'))), 'com fotos que bastem, a retrospectiva é o botão principal, e o cartão, o segundo', lista.length);
  await bt.tap();
  const v = await ate(page, x => x.aberta && x.partes[0] > 0.1);
  registra(v.partes.length === 7 && /a minha retrospectiva/.test(v.fala), 'sete partes: capa, números, começo, montagem, campeão, zoom e fim', v);
  /** @type {string[]} */
  const ditos = [];
  for (let i = 0; i < 30 && !(await ve(page)).botoes.length; i++) { const x = (await ve(page)).fala; if (ditos.at(-1) !== x) ditos.push(x); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(140); }
  registra(ditos.includes('Eu apareci em 15 fotos, de 6 eventos') && ditos.includes('Onde tudo começou: Interclasse 2024, 2024') && ditos.includes('Onde mais apareci: Viagem, 5 fotos') && ditos.includes('No meio de todo mundo, achei.'), 'conta a história certa: total, começo, evento campeão e o zoom', ditos);
  await page.getByRole('button', { name: 'Trocar fotos' }).click();
  const opc = page.locator('.rt-opc').first(), antes = await opc.locator('img').getAttribute('src');
  await opc.click();
  const depois = await opc.locator('img').getAttribute('src');
  registra(!!antes && !!depois && antes !== depois && antes.slice(0, 9) === depois.slice(0, 9), 'trocar foto põe outra do mesmo evento', { antes, depois });
  await page.getByRole('button', { name: 'Pronto, ver de novo' }).click();
  const r = await ate(page, x => !x.botoes.length && x.partes[0] > 0.05 && x.partes[1] === 0);
  registra(r.partes[1] === 0 && !r.botoes.length, 'e a história recomeça', r);
  await ctx.close();
});

await cenario('O vídeo das favoritas, na galeria de um evento', async () => {
  const { ctx, page } = await abre({ viewport: { width: 1280, height: 860 } });
  await page.goto(`${w.url}/galeria/album/${slugDe(1)}`);
  await page.locator('.g-t').first().waitFor();
  const marca = async (/** @type {number} */ i) => { await page.locator('.g-t').nth(i).hover(); await page.locator('.g-t').nth(i).locator('.g-fav').click(); };
  for (const i of [0, 1, 2]) await marca(i);
  await page.locator('.g-chip[data-acao="filtro-fav"]').click();
  await page.waitForTimeout(300);
  const comTres = await page.locator('[data-acao="video-fav"]').count();
  await page.locator('.g-chip[data-acao="filtro-fav"]').click();
  await marca(3);
  await page.locator('.g-chip[data-acao="filtro-fav"]').click();
  const bt = page.locator('[data-acao="video-fav"]');
  await bt.waitFor();
  registra(comTres === 0 && await bt.textContent() === 'Fazer um vídeo', 'com quatro favoritas aparece "Fazer um vídeo"; com três, ainda não', comTres);
  await bt.click();
  const v = await ate(page, x => x.aberta && x.partes[0] > 0.1);
  registra(v.aberta && /os melhores momentos/.test(v.fala) && await cores(page) > 4, 'abre com as fotos marcadas', v);
  const f = await ateOFim(page);
  registra(f.botoes.length >= 2 && !f.botoes.includes('Trocar fotos') && f.botoes.includes('Ver de novo'), 'no fim, compartilhar e ver de novo (quem escolheu as fotos foi a pessoa)', f.botoes);
  await ctx.close();
});

await cenario('Poucas fotos: só o cartão, como antes', async () => {
  const lista = await guardado(1, 2);
  const { ctx, page } = await abre(CELULAR, '#minhas-fotos', c => c.addInitScript(l => sessionStorage.setItem('rs-res:album', JSON.stringify({ em: Date.now(), j: { resultados: l, faces: [] } })), lista));
  await page.locator('#rs-cartao-abrir').waitFor();
  registra(!(await page.locator('#rs-retro').isVisible()) && await page.locator('#rs-cartao-abrir').evaluate(b => b.classList.contains('rs-btn-1')), 'com duas fotos não há retrospectiva, e o cartão é o principal');
  await ctx.close();
});

await cenario('Sem rede no toque, e menos movimento', async () => {
  const { ctx, page } = await abre({ ...CELULAR, reducedMotion: 'reduce' });
  let fora = true;
  await page.route('**/retro.*.js', r => (fora ? r.abort() : r.continue()));
  await page.locator('#al-retro').tap();
  await page.getByText('Sem conexão').waitFor({ timeout: 4000 });
  registra(!(await ve(page)).aberta, 'o tocador não veio: o anel diz, e nada trava');
  fora = false;
  await page.locator('#al-retro').tap();
  const v = await ate(page, x => x.aberta && x.partes[0] > 0.05);
  registra(v.aberta && await cores(page) > 4, 'o toque seguinte abre, também com "reduzir movimento"', v);
  await ctx.close();
});

await cenario('A página seguinte chega antes do clique, e a visita conta', async () => {
  const { ctx, page } = await abre({ viewport: { width: 1280, height: 800 } }, `/${slugDe(0)}`);
  /** @type {string[]} */
  const avisos = [];
  page.on('response', r => { if (r.url().endsWith('?abriu')) avisos.push(`${new URL(r.url()).pathname} ${r.status()}`); });
  const fotos = page.locator('a[href^="?foto="]');
  await fotos.nth(1).waitFor();
  w.antemao.length = 0;
  for (const i of [0, 1, 2]) { await fotos.nth(i).hover(); await page.waitForTimeout(350); }
  await fotos.nth(1).click();
  await page.locator('.pswp--open').waitFor();
  registra(w.antemao.length === 0, 'mexer nas fotos e abrir uma não baixa a galeria de novo', w.antemao);
  await page.keyboard.press('Escape');
  await page.locator('.pswp--open').waitFor({ state: 'detached' });
  const proximo = page.locator('a.g-ev-seta[rel="next"]'), destino = String(await proximo.getAttribute('href'));
  await proximo.hover();
  await page.waitForTimeout(600);
  const antes = [...w.antemao];
  await proximo.click();
  await page.waitForURL(`**${destino}`);
  await page.waitForTimeout(600);
  const entrega = await page.evaluate(() => /** @type {any} */ (performance.getEntriesByType('navigation')[0]).deliveryType);
  registra(antes.length === 1 && antes[0] === `${destino} prefetch` && entrega === 'navigational-prefetch', 'o evento seguinte já chegou quando a pessoa clica', { antes, entrega });
  registra(avisos.length === 1 && avisos[0] === `${destino} 204` && (await ctx.cookies()).some(c => c.name === `gv_album_${destino.split('/').pop()}`), 'e a abertura dele conta, uma vez', avisos);
  await ctx.close();
});

registra(!erros.length, 'sem erro de JS nem de CSP', erros);
await browser.close();
await w.fecha();
fim();
