// O mosaico da turma no navegador de verdade (src/mosaico.js, src/navegador/mosaico/), com o Worker
// real: o dono monta e publica, a turma abre no celular, dá zoom, se acha, e uma foto oculta some
// do mosaico na hora.
/* global document, window, localStorage, devicePixelRatio */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { previasDoCron } from '../src/previa-borrada.js';
import { niveis } from '../src/mosaico-regras.js';
import { d1Sqlite } from '../tests/helpers/d1.js';
import { r2Falso } from '../tests/helpers/r2.js';
import { verificaAxe } from './axe.mjs';
import { dedos } from './gestos.mjs';
import { abreNavegador, roteiro } from './roteiro.mjs';
import { entraNoPainel, sobeWorker } from './worker-local.mjs';
import { ehMensagemDeCsp } from './vigia-csp.mjs';

const sharp = createRequire(import.meta.url)('sharp');
const { registra, cenario, fim } = roteiro(import.meta.url);

// Trezentas fotos em três eventos, cada uma de uma cor, com o número dela.
const EVENTOS = ['Festa Junina do Terceirão', 'Interclasse', 'Formatura'], N = 300;
const id = (/** @type {number} */ i) => `FOTO_${String(i).padStart(5, '0')}_AAAAAA`, pasta = (/** @type {number} */ e) => `PASTA_${e}_000000000`;
const cena = (/** @type {number} */ i) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><defs><linearGradient id="g" x2=".5" y2="1"><stop stop-color="hsl(${i * 47 % 360} ${30 + i % 50}% ${18 + i * 7 % 70}%)"/><stop offset="1" stop-color="hsl(${(i * 47 + 60) % 360} 50% ${10 + i * 13 % 55}%)"/></linearGradient></defs><rect width="300" height="200" fill="url(#g)"/><circle cx="150" cy="80" r="36" fill="#c98f6b"/><text x="150" y="92" font-size="34" text-anchor="middle" fill="#fff">${i}</text></svg>`;
/** @type {Map<number, Promise<Buffer>>} */
const prontas = new Map();
const foto = (/** @type {number} */ i) => { if (!prontas.has(i)) prontas.set(i, sharp(Buffer.from(cena(i))).webp().toBuffer()); return /** @type {Promise<Buffer>} */ (prontas.get(i)); };
const TURMA = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#2b4f8f"/><stop offset=".6" stop-color="#e8c27a"/><stop offset="1" stop-color="#2f5a33"/></linearGradient></defs><rect width="1200" height="800" fill="url(#a)"/>${[240, 480, 720, 960].map((x, i) => `<circle cx="${x}" cy="340" r="80" fill="#d9a27c"/><rect x="${x - 100}" y="430" width="200" height="420" rx="80" fill="${['#b02b2b', '#f4f4f4', '#1d1d1d', '#e0b020'][i]}"/>`).join('')}</svg>`)).jpeg().toBuffer();

const db = d1Sqlite(), r2 = r2Falso();
/** O Google recusa uma foto, a primeira que pedirem, enquanto `sim`. */
const recusa = { sim: false, de: '' };
const w = await sobeWorker({
  kv: { 'r2:uso': JSON.stringify({ bytes: 1, em: Date.now() }), events: JSON.stringify([{ id: 'e1', slug: 'turma', title: 'O nosso álbum', accessType: 'public', visible: true, date: '2026-12-01', galeriaCapitulos: true, galeriaAbertura: 'Um texto de abertura.', buscaRosto: true, photos: [], driveUrl: 'https://drive.google.com/drive/folders/RAIZ_00000000001' }]) },
  env: { CONSENT_DB: db, FOTOS_R2: r2, WORKERS_PLANO: 'pago', GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123', AWS_ACCESS_KEY_ID: 'A', AWS_SECRET_ACCESS_KEY: 'B' },
  externo: async u => {
    if (u.pathname === '/drive/v3/files') {
      const q = u.searchParams.get('q') || '', e = EVENTOS.findIndex((_, i) => q.includes(pasta(i)));
      if (e < 0) return Response.json({ files: EVENTOS.map((name, i) => ({ id: pasta(i), name, mimeType: 'application/vnd.google-apps.folder' })) });
      if (q.includes("mimeType = 'application/vnd.google-apps.folder'")) return Response.json({ files: [] });
      return Response.json({ files: Array.from({ length: N }, (_, i) => i).filter(i => i % 3 === e).map(i => ({ id: id(i), name: `${i}.jpg`, mimeType: 'image/jpeg', size: '900000', imageMediaMetadata: { width: 6000, height: 4000, time: '2026:10:04 10:00:00' } })) });
    }
    const m = u.host === 'lh3.googleusercontent.com' && u.pathname.match(/FOTO_(\d{5})_A+=w\d+/);
    if (m && recusa.sim && (recusa.de ||= id(Number(m[1]))) === id(Number(m[1]))) return new Response('', { status: 429 });
    return m ? new Response(await foto(Number(m[1])), { headers: { 'Content-Type': 'image/webp' } }) : null;
  },
});
// A lista de cada evento vai para o banco quando alguém o abre; as cores, pelo cron.
for (const c of ['festa-junina-do-terceirao', 'interclasse', 'formatura']) await fetch(`${w.url}/galeria/turma/${c}`).then(r => r.text());
const google = /** @type {any} */ (async (/** @type {string} */ u) => new Response(await sharp(await foto(Number((u.match(/FOTO_(\d{5})/) || [])[1]))).resize(32, 32, { fit: 'inside' }).png().toBuffer()));
for (let i = 0; i < 20; i++) if (!await previasDoCron({ CONSENT_DB: db }, google)) break;

const browser = await abreNavegador();
/** @type {string[]} */
const erros = [];
/** @param {import('playwright-core').BrowserContextOptions} op */
async function nova(op) {
  const ctx = await browser.newContext(op), page = await ctx.newPage();
  await ctx.route('**://challenges.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  page.setDefaultTimeout(15_000);
  page.on('pageerror', e => erros.push(String(e)));
  page.on('console', m => { if ((m.type() === 'error' && !(recusa.de && m.location().url.includes(recusa.de))) || ehMensagemDeCsp(m.text())) erros.push(m.text()); });
  return { ctx, page };
}
const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: /** @type {const} */ ('reduce') };
const projeto = () => JSON.parse(w.kv.get('events') || '[]')[0];
/** Largura da célula na tela, e o que o visor está mostrando. @param {import('playwright-core').Page} page */
const ve = page => page.evaluate(() => {
  const v = /** @type {any} */ (window).fotosMosaico.visor, perto = /** @type {HTMLCanvasElement} */ (document.querySelector('.ms-perto')), t = /** @type {CanvasRenderingContext2D} */ (perto.getContext('2d'));
  const meio = t.getImageData(perto.width >> 1, perto.height >> 1, 1, 1).data, cartao = /** @type {HTMLElement} */ (document.getElementById('ms-foto'));
  return { zoom: v.viewport.getZoom(true), cheio: v.world.getItemAt(0).getFullyLoaded(), deVerdade: meio[3] === 255, nome: cartao.hidden ? '' : cartao.innerText.split('\n')[0], dpr: devicePixelRatio };
});
/** @param {import('playwright-core').Page} page @param {(v: Awaited<ReturnType<typeof ve>>) => boolean} f */
async function ate(page, f, ms = 9000) { const t = Date.now() + ms; let v = await ve(page); while (Date.now() < t && !f(v)) { await page.waitForTimeout(100); v = await ve(page); } return v; }

const dono = await nova({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
await cenario('O dono monta e publica', async () => {
  const p = dono.page;
  await entraNoPainel(p, w.url);
  await p.locator('#evt-e1 [data-action="menu"]').click();
  await p.locator('#evt-e1 a.menu-item', { hasText: 'Mosaico da turma' }).click();
  await p.waitForSelector('#mt-arquivo', { state: 'attached' });
  registra(new URL(p.url()).pathname === '/galeria/turma/mosaico', 'dono: o menu do projeto leva à montagem', p.url());
  const antes = (await fetch(`${w.url}/galeria/turma/mosaico`, { redirect: 'manual' })).status;
  registra(antes === 302, 'dono: sem mosaico no ar, quem visita volta ao álbum', antes);
  /** @type {string[]} */
  const baixadas = [];
  p.on('request', r => { if (/\/f\//.test(r.url())) baixadas.push(r.url()); });
  await p.setInputFiles('#mt-arquivo', { name: 'turma.jpg', mimeType: 'image/jpeg', buffer: TURMA });
  await p.waitForSelector('#mt-acoes:not([hidden])', { timeout: 30_000 });
  const conta = await p.locator('#mt-conta').textContent(), cores = await p.evaluate(() => { const c = /** @type {HTMLCanvasElement} */ (document.getElementById('mt-tela')), t = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); const em = (/** @type {number} */ x, /** @type {number} */ y) => { const d = t.getImageData(x * c.width - 14, y * c.height - 14, 28, 28).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) s[q] += d[i + q] / (d.length / 4); return s.map(Math.round); }; return { ceu: em(0.5, 0.06), vermelha: em(0.2, 0.75), branca: em(0.4, 0.75) }; });
  registra(/O mosaico: \d+ fotos/.test(conta || '') && cores.ceu[2] > cores.ceu[0] + 25 && cores.vermelha[0] > cores.vermelha[1] + 50 && Math.min(...cores.branca) > 165, 'dono: a prévia já mostra a turma (o céu azul, a camisa vermelha, a branca)', { conta, cores });
  registra(baixadas.length === 0 && !projeto().mosaico, 'dono: a prévia não baixa foto, e nada vai ao ar sem publicar', baixadas.length);
  // Uma foto que não vem na primeira leva: é tentada de novo no fim, e entra.
  recusa.sim = true;
  await p.locator('[data-mt="publica"]').click();
  await p.waitForFunction(() => /Tentando de novo/.test(document.getElementById('mt-msg')?.textContent || ''), null, { timeout: 40_000 });
  const aviso = await p.locator('#mt-msg').textContent();
  recusa.sim = false;
  // Se ela não viesse, a página não abriria o mosaico sozinha: diria quantas faltaram.
  await p.waitForSelector('#ms canvas', { timeout: 60_000 });
  registra(/^\d fotos? não v/.test(aviso || ''), 'dono: a foto que o Google recusa é tentada de novo no fim, até vir', { ...recusa, aviso });
  const m = projeto().mosaico, ladrilhos = niveis(m.colunas, m.linhas).reduce((s, n) => s + n.nx * n.ny, 0), lista = JSON.parse(r2.objetos.get(`mosaico/turma/${m.v}.json`)?.corpo || '{}');
  registra(m.fotos > 250 && lista.tamanhos.length === ladrilhos && lista.celas.length === m.colunas * m.linhas && lista.eventos.length === 3, 'dono: publicado, com todos os ladrilhos e a foto de cada célula', { ...m, ladrilhos: lista.tamanhos.length });
});

await cenario('A turma abre no celular', async () => {
  const { ctx, page } = await nova(CELULAR), pedidos = /** @type {string[]} */ ([]);
  page.on('request', r => pedidos.push(r.url().replace(w.url, '')));
  await page.goto(`${w.url}/galeria/turma`);
  const entrada = page.locator('.al-mo a');
  await entrada.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const i = /** @type {HTMLImageElement | null} */ (document.querySelector('.al-mo img')); return !!i && i.naturalWidth === 960; });
  registra(true, 'celular: o álbum mostra a entrada, com o mosaico');
  await entrada.tap();
  await page.waitForSelector('#ms canvas');
  pedidos.length = 0;
  const longe = await ate(page, v => v.cheio);
  registra(longe.cheio && !longe.deVerdade && !pedidos.some(u => u.startsWith('/f/')), 'celular: de longe são só os ladrilhos, sem baixar foto do álbum', longe);
  registra(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'celular: a página não passa da tela');
  await dedos(page).then(d => d.toca(200, 430));
  const perto = await ate(page, v => v.deVerdade && !!v.nome), href = await page.locator('#ms-foto a').evaluate(x => /** @type {HTMLAnchorElement} */ (x).pathname + /** @type {HTMLAnchorElement} */ (x).search);
  const evento = EVENTOS.indexOf(perto.nome), qual = Number((href.match(/foto=FOTO_(\d{5})/) || [])[1]);
  registra(perto.deVerdade && evento >= 0 && qual % 3 === evento && /^\/galeria\/turma\/[a-z-]+\?foto=/.test(href), 'celular: tocar numa foto aproxima, troca pela de verdade e diz o evento certo', { ...perto, href });
  await page.locator('[data-ms="tudo"]').tap();
  const volta = await ate(page, v => v.zoom < 1.5 && !v.deVerdade);
  registra(volta.zoom < 1.5 && !volta.nome && !volta.deVerdade, 'celular: um toque volta ao mosaico inteiro', volta);
  await dedos(page).then(d => d.pinca(195, 430));
  registra((await ve(page)).zoom > 2, 'celular: a pinça aproxima', (await ve(page)).zoom);
  await verificaAxe(page, registra, 'celular: a página do mosaico');
  await ctx.close();
});

await cenario('Me achar', async () => {
  const { ctx, page } = await nova(CELULAR), eu = [10, 11, 12];
  await page.goto(`${w.url}/galeria/turma/mosaico`);
  await page.locator('#ms-busca').tap();
  await page.waitForSelector('#rs[open]');
  registra(new URL(page.url()).pathname === '/galeria/turma', '"Me achar" sem busca feita neste aparelho: abre a busca pelo rosto, no álbum', page.url());
  // O resultado que a busca deixaria guardado: três certas e uma de "Talvez seja você".
  const k = Object.fromEntries((await Promise.all([0, 1, 2, 3, 4, 5].map(b => fetch(`${w.url}/galeria/turma/mosaico/${projeto().mosaico.v}/c${b}`).then(r => r.json())))).flat().map(c => [c[0], c[1]]));
  await page.evaluate(l => localStorage.setItem('rs-res:turma', JSON.stringify({ em: Date.now(), j: { resultados: l.map(([x, a], i) => ({ id: x, k: a, cap: 'interclasse', sim: i < 3 ? 99 : 70 })) } })), [...eu, 20].map(n => [id(n), k[id(n)]]));
  await page.goto(`${w.url}/galeria/turma`);
  await page.locator('#rs-minhas').tap();
  await page.locator('.rs-res a', { hasText: 'Me achar no mosaico' }).tap();
  await page.waitForSelector('#ms canvas');
  const veio = await ate(page, x => x.deVerdade && !!x.nome);
  registra(new URL(page.url()).hash === '#eu' && veio.deVerdade && (await page.locator('#ms-eu').innerText()).startsWith('Você'), 'o resultado da busca leva ao mosaico, já na foto da pessoa', { url: page.url(), veio });
  await page.goto('about:blank');
  await page.goto(`${w.url}/galeria/turma/mosaico`);
  await page.waitForSelector('#ms-eu:not([hidden])');
  const lista = JSON.parse(r2.objetos.get(`mosaico/turma/${projeto().mosaico.v}.json`)?.corpo || '{}'), vezes = lista.celas.filter((/** @type {number} */ f) => eu.map(id).includes(lista.fotos[f][0])).length;
  await page.locator('#ms-eu').tap();
  const v = await ate(page, x => x.deVerdade && !!x.nome), texto = await page.locator('#ms-eu').innerText(), href = await page.locator('#ms-foto a').evaluate(x => /** @type {HTMLAnchorElement} */ (x).pathname + /** @type {HTMLAnchorElement} */ (x).search);
  registra(texto === `Você, 1 de ${vezes}` && eu.map(id).some(f => href.includes(f)), '"Me achar" vai até a primeira foto da pessoa e diz em quantas ela está', { texto, vezes, href, v });
  await page.locator('#ms-eu').tap();
  await page.waitForTimeout(600);
  registra(await page.locator('#ms-eu').innerText() === `Você, 2 de ${vezes}`, '"Me achar" de novo: a próxima', await page.locator('#ms-eu').innerText());
  await ctx.close();
});

await cenario('Foto oculta, impressão e tirar do ar', async () => {
  const p = dono.page, m = projeto().mosaico, lista = JSON.parse(r2.objetos.get(`mosaico/turma/${m.v}.json`)?.corpo || '{}'), alvo = lista.fotos[lista.celas[0]][0], ult = niveis(m.colunas, m.linhas).length - 1;
  const pede = async (/** @type {string} */ n) => (await fetch(`${w.url}/galeria/turma/mosaico/${m.v}/${n}`)).status;
  const antes = [await pede(`${ult}-0-0`), await pede(`${ult - 1}-0-0`)];
  // Do painel: o mosaico aberto antes de ocultar ainda pediria os ladrilhos que vão sair.
  await p.goto(`${w.url}/dashboard`);
  await p.evaluate(async f => { await fetch('/api/galeria/ocultar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: 'turma', foto: f, oculta: true }) }); }, alvo);
  const depois = [await pede(`${ult}-0-0`), await pede(`${ult - 1}-0-0`), await pede(`${ult - 2}-0-0`)];
  registra(antes.join() === '200,200' && depois.join() === '404,404,200', 'foto oculta: os ladrilhos em que se reconhece a pessoa saem na hora', { antes, depois });
  const { ctx, page } = await nova(CELULAR), recusados = /** @type {string[]} */ ([]);
  page.on('response', r => { if (r.status() >= 400) recusados.push(r.url()); });
  await page.goto(`${w.url}/galeria/turma/mosaico`);
  await page.waitForSelector('#ms canvas');
  await page.evaluate(() => /** @type {any} */ (window).fotosMosaico.vaiPara(0));
  await page.waitForTimeout(1500);
  const buraco = await ve(page);
  registra(!buraco.deVerdade && !buraco.nome && recusados.length === 0, 'foto oculta: no lugar fica o borrão do nível de trás, e a página nem pede o que saiu', { buraco, recusados });
  await ctx.close();

  await p.goto(`${w.url}/galeria/turma/mosaico`);
  await p.waitForSelector('#ms canvas');
  const [baixou] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), p.locator('[data-mt="imprime"]').click()]), arq = await sharp(readFileSync(await baixou.path()), { limitInputPixels: false }).metadata();
  registra(arq.format === 'jpeg' && arq.width === m.colunas * 108 && arq.height === m.linhas * 72 && baixou.suggestedFilename() === 'mosaico-turma-A1.jpg', 'dono: "Baixar para imprimir" dá um JPEG grande', { w: arq.width, h: arq.height, nome: baixou.suggestedFilename() });

  // Montar de novo parte da foto da turma guardada; sem publicar, o que está no ar continua.
  await p.reload();
  await p.waitForSelector('#ms canvas');
  await ate(p, v => v.cheio);
  await p.locator('[data-mt="refaz"]').click();
  await p.waitForSelector('#mt-acoes:not([hidden])', { timeout: 30_000 });
  registra(await p.locator('#mt-alvo').evaluate(i => /** @type {HTMLImageElement} */ (i).naturalWidth) > 1000 && projeto().mosaico.v === m.v, 'dono: "Montar de novo" abre a foto da turma que estava guardada', projeto().mosaico.v);

  await p.reload();
  await p.waitForSelector('#ms canvas');
  await ate(p, v => v.cheio);
  p.once('dialog', d => d.accept());
  await p.locator('[data-mt="tira"]').click();
  await p.waitForSelector('#mt:not([hidden])');
  const album = await (await fetch(`${w.url}/galeria/turma`)).text();
  registra(!projeto().mosaico && ![...r2.objetos.keys()].some(k => k.startsWith('mosaico/')) && !album.includes('al-mo"'), 'dono: "Tirar do ar" some com ele do projeto, do R2 e do álbum', projeto().mosaico);
});

registra(erros.length === 0, 'sem erro de JS, de rede nem de CSP', erros);
await browser.close();
await w.fecha();
fim();
