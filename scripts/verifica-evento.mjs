// Roteiro de VÉSPERA DE EVENTO: o portão do Drive e as fotos da página de
// projeto num Chromium de verdade, nos formatos de tráfego que só um evento
// produz — o público inteiro no mesmo Wi-Fi (429 do balde de fichas), gente
// com VPN/bloqueador (Turnstile falhando → código por e-mail) e aparelhos
// diferentes (largura e formato das fotos).
//
//   npm run verifica:evento
//
// Não precisa de `wrangler dev`: renderiza a página com o eventHTML() de
// verdade e intercepta a rede — Turnstile simulado, /api/drive-link e
// /api/drive-code respondendo o que cada cenário pede, lh3 devolvendo um PNG
// de 1 px e registrando QUAL largura/formato foi pedido. O que ele prova é o
// comportamento do script da página; o do servidor está na suíte
// (tests/drive-gate.test.js e tests/workers/counters.workers.test.js).
//
// A página sai com os cabeçalhos REAIS do site (htmlSecurityHeaders, o mesmo
// que `html()` aplica em src/respostas.js), a CSP estrita inclusive: antes saía sem
// cabeçalho nenhum, e este roteiro — o que mais mexe em script, Turnstile e
// beacon — nunca teria visto um script sem nonce. Qualquer mensagem de CSP no
// console de qualquer cenário é uma FALHA (scripts/vigia-csp.mjs).
//
// Nasceu da rodada de out/2026 (evento com ~750 pessoas): o portão repetia o
// pedido sozinho e sem teto a cada erro — 27 pedidos em 8 s por celular — e
// os celulares baixavam 3 fotos de 1600 px só para abrir a página.

// As funções passadas a addInitScript/evaluate rodam DENTRO do Chromium.
/* global navigator, history, document, window, localStorage, performance, Event, PerformanceObserver, getComputedStyle */
import { abreNavegador, roteiro } from './roteiro.mjs';
import { eventHTML } from '../src/ui/event.js';
import { galleryHTML } from '../src/ui/gallery.js';
import { assinadorDeFotos } from '../src/foto-rota.js';
import { htmlSecurityHeaders } from '../src/security.js';
import { SCRIPTS } from '../src/content/min.js';
import { VENDOR } from '../src/content/vendor.js';
import { textoPublico } from './publico.mjs';
import { dedos, visto } from './gestos.mjs';
import { vigiaCsp, provaOVigia } from './vigia-csp.mjs';
import { verificaAxe } from './axe.mjs';

const { registra, cenario, fim } = roteiro(import.meta.url);

const FOTOS = Array.from({ length: 8 }, (_, i) => `https://lh3.googleusercontent.com/d/FOTO${i}`);
const EVENTO = {
  id: 'a1', slug: 'evento', title: 'Evento', status: 'entregue',
  driveUrl: 'https://drive.google.com/drive/folders/x', driveUrlInstagram: '', projectUrl: '',
  photos: FOTOS, thumbnailUrl: FOTOS[0], visible: true, comingSoon: false, accessType: 'public',
  category: 'Casamento', date: '2026-01-15', eventCredits: '', longDescription: 'x',
  photosAlert: { active: false, addedAt: null, expiresAfterHours: 24 },
};
// O nonce da página E o do cabeçalho são o mesmo, como em src/respostas.js: um
// nonce no HTML que não casa com o do cabeçalho seria um script bloqueado.
const NONCE = 'n0nce';
const HTML = eventHTML(/** @type {any} */ (EVENTO), 2026, '', NONCE, 'drive-nonce', '');
// Álbum de família: sem o Turnstile, o portão pede o nome (#146).
const HTML_FAMILIA = eventHTML(/** @type {any} */ ({ ...EVENTO, slug: 'familia', title: 'Família', accessType: 'family' }), 2026, '', NONCE, 'drive-nonce', '');
// O mesmo, com a galeria do site atrás do portão ("Abrir a galeria").
const HTML_FAMILIA_GALERIA = eventHTML(/** @type {any} */ ({ ...EVENTO, slug: 'familia', title: 'Família', accessType: 'family', driveUrl: 'https://drive.google.com/drive/folders/PASTA_TESTE_00002' }), 2026, '', NONCE, 'drive-nonce', '');
// Com o token da Web Analytics da Cloudflare (CF_ANALYTICS_TOKEN em produção): a
// página ganha o <script> do beacon, de um host de fora, que a CSP tem de deixar
// carregar e falar com o cloudflareinsights.com.
const HTML_COM_BEACON = eventHTML(/** @type {any} */ (EVENTO), 2026, 'tok-de-teste', NONCE, 'drive-nonce', '');
// Pasta de verdade (id com 10+ caracteres): só assim a página é "galeria
// pública" (botão e atalho fixo para /galeria/<slug>). O EVENTO acima usa 'x'
// de propósito. O popup da nova galeria saiu na v3.1 (cenário 6b).
const HTML_GALERIA = eventHTML(/** @type {any} */ ({ ...EVENTO, slug: 'galeria-teste', driveUrl: 'https://drive.google.com/drive/folders/PASTA_TESTE_00001' }), 2026, '', NONCE, 'drive-nonce', '');
// As capas pela rota do site (/f/, #137), com a assinatura de verdade. Os ids
// das FOTOS acima são curtos demais para a rota: aqueles cenários são os do lh3.
const CAPAS_ROTA = Array.from({ length: 4 }, (_, i) => `CAPA_DA_ROTA_0${i}`);
const ASSINA_CAPA = await assinadorDeFotos('s'.repeat(48), EVENTO.slug, CAPAS_ROTA);
const comRota = (/** @type {number} */ n) => eventHTML(/** @type {any} */ ({ ...EVENTO, photos: CAPAS_ROTA.slice(0, n).map(id => `https://lh3.googleusercontent.com/d/${id}`) }),
  2026, '', NONCE, 'drive-nonce', '', null, ASSINA_CAPA);
// A home com capas pela rota: um álbum em destaque e três na grade.
const HOME_ROTA = galleryHTML(CAPAS_ROTA.map((id, i) => /** @type {any} */ ({ ...EVENTO, slug: `album-${i}`, title: `Álbum ${i}`, visible: true, pinned: i === 0, photos: [`https://lh3.googleusercontent.com/d/${id}`], thumbnailUrl: `https://lh3.googleusercontent.com/d/${id}` })),
  null, NONCE, '', new Map(await Promise.all(CAPAS_ROTA.map(async (id, i) => /** @type {[string, (id: string) => string]} */ ([`album-${i}`, await assinadorDeFotos('s'.repeat(48), `album-${i}`, [id])])))));
// A home com um álbum no destaque máximo: a foto dele no cartão grande.
const HOME_DESTAQUE = galleryHTML([/** @type {any} */ ({ ...EVENTO, slug: 'album-0', title: 'Álbum 0', visible: true, destaqueMaximo: true, galeriaAbertura: 'As fotos do ano.', photos: [], thumbnailUrl: `https://lh3.googleusercontent.com/d/${CAPAS_ROTA[0]}` })],
  null, NONCE, '', new Map([['album-0', await assinadorDeFotos('s'.repeat(48), 'album-0', [CAPAS_ROTA[0]])]]));
// Com tamanho de foto: no PNG de 1 px, o srcset arredonda a largura para 0 e uma
// imagem carregada fica igual a uma que falhou.
const FOTO_GRANDE = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#789"/></svg>';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// Turnstile de mentira: `modo` 'ok' entrega ficha em 300 ms; 'erro' chama o
// error-callback (o que uma VPN sinalizada produz). 'bloqueado' nem chega
// aqui: o pedido do script é abortado, como um bloqueador faz.
/** @param {'ok'|'erro'} modo */
// Como o de verdade: sem reset(), execute() devolve a ficha que já saiu.
const turnstileFalso = modo => `window.turnstile = {
  render(sel, o) { window.__o = o; return 'w1'; },
  execute() { const o = window.__o; setTimeout(() => ${modo === 'ok' ? "o.callback(window.__ficha = window.__ficha || 'tok' + Math.random())" : "o['error-callback'] && o['error-callback']()"}, 300); },
  reset() { window.__ficha = ''; },
};`;

// O beacon da Cloudflare de mentira: lê o `data-cf-beacon` do próprio <script>
// e manda um sendBeacon para o host de coleta, como o de verdade faz — é essa
// chamada que a diretiva `connect-src` tem de deixar passar.
const BEACON_FALSO = `(function(){
  var s = document.currentScript;
  window.__beacon = { cfg: s ? s.getAttribute('data-cf-beacon') : null };
  navigator.sendBeacon('https://cloudflareinsights.com/cdn-cgi/rum?', '{}');
})();`;

const browser = await abreNavegador();
// O vigia de CSP enxerga e a política barra o que não tem nonce (scripts/vigia-csp.mjs).
await provaOVigia(browser, registra);

// Todas as páginas abertas, com o que o vigia de CSP anotou em cada uma: o
// veredito é um só, no fim, e diz QUAL cenário acusou.
/** @type {{ nome: string, csp: string[] }[]} */
const abertas = [];

/**
 * @param {{ viewport?: { width: number, height: number }, dpr?: number, turnstile?: 'ok'|'erro'|'bloqueado', html?: string,
 *   driveLink?: (n: number, body: any) => { status: number, json: any } | Promise<{ status: number, json: any }>,
 *   driveCode?: (body: any) => { status: number, json: any }, saveData?: boolean, escuro?: boolean, rotaFora?: boolean, recusaAcima?: number, sorteada?: boolean, semVisor?: boolean, toque?: boolean }} o
 */
async function abre(o = {}) {
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 390, height: 844 }, deviceScaleFactor: o.dpr || 3, colorScheme: o.escuro ? 'dark' : 'light', isMobile: !!o.toque, hasTouch: !!o.toque });
  const page = await ctx.newPage();
  if (o.saveData) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } });
    });
  }
  // Visita sorteada para medir a velocidade (1 em cada 10).
  if (o.sorteada !== undefined) await page.addInitScript(s => { Math.random = () => (s ? 0.01 : 0.9); }, o.sorteada);
  const estado = {
    fotos: /** @type {string[]} */ ([]), rota: /** @type {string[]} */ ([]), driveLink: 0, driveCode: 0, erros: /** @type {string[]} */ ([]), corpos: /** @type {any[]} */ ([]),
    csp: /** @type {string[]} */ ([]), beacon: { script: 0, envio: 0 }, turnstile: 0, perf: /** @type {any[]} */ ([]),
  };
  abertas.push({
    nome: `${o.html === HTML_FAMILIA ? 'família' : o.html === HTML_COM_BEACON ? 'beacon' : o.html === HTML_GALERIA ? 'galeria' : 'público'} ${(o.viewport || { width: 390 }).width}@${o.dpr || 3}`
      + `${o.turnstile && o.turnstile !== 'ok' ? ` turnstile ${o.turnstile}` : ''}${o.saveData ? ' economia de dados' : ''}${o.rotaFora ? ' rota /f/ fora' : ''}${o.escuro ? ' escuro' : ''}`,
    csp: estado.csp,
  });
  page.on('pageerror', e => estado.erros.push(String(e)));
  vigiaCsp(page, estado.csp);
  await page.route('**/*', async route => {
    const r = route.request();
    const u = new URL(r.url());
    if (u.host === 'challenges.cloudflare.com') {
      estado.turnstile++;
      if (o.turnstile === 'bloqueado') return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body: turnstileFalso(o.turnstile || 'ok') });
    }
    if (u.host === 'lh3.googleusercontent.com') { estado.fotos.push(u.pathname.replace('/d/', '')); return u.pathname.includes('CAPA_DA_ROTA') ? route.fulfill({ contentType: 'image/svg+xml', body: FOTO_GRANDE }) : route.fulfill({ contentType: 'image/png', body: PNG }); }
    if (u.host === 'static.cloudflareinsights.com') { estado.beacon.script++; return route.fulfill({ contentType: 'text/javascript', body: BEACON_FALSO }); }
    if (u.host === 'cloudflareinsights.com') { estado.beacon.envio++; return route.fulfill({ status: 204, body: '' }); }
    if (u.host !== 'fotos.test') return route.fulfill({ status: 204, body: '' });
    const script = Object.values(SCRIPTS).find(s => s.path === u.pathname);
    if (script) return o.semVisor && script === SCRIPTS.visor ? route.abort() : route.fulfill({ contentType: 'text/javascript', body: textoPublico(script.path) });
    const lib = VENDOR.find(v => v.path === u.pathname);
    if (lib) return route.fulfill({ contentType: lib.contentType, body: textoPublico(lib.path) });
    if (u.pathname === '/api/perf') { estado.perf.push(JSON.parse(r.postData() || '{}')); return route.fulfill({ status: 204, body: '' }); }
    // Os cabeçalhos de verdade (CSP estrita com o nonce da página inclusive).
    if (u.pathname === '/evento') return route.fulfill({ status: 200, headers: htmlSecurityHeaders(NONCE), body: o.html || HTML });
    if (u.pathname.startsWith('/galeria/')) return route.fulfill({ contentType: 'text/html', body: '<title>A galeria</title>' });
    if (u.pathname.startsWith('/f/')) {
      estado.rota.push(u.pathname + u.search);
      if (o.recusaAcima && Number(u.pathname.split('/')[3]) > o.recusaAcima) return route.fulfill({ status: 502, contentType: 'text/plain', body: 'Foto indisponível.' });
      return o.rotaFora ? route.fulfill({ status: 404, contentType: 'text/plain', body: 'Não encontrada.' }) : route.fulfill({ contentType: 'image/svg+xml', body: FOTO_GRANDE });
    }
    if (u.pathname === '/api/drive-link') {
      estado.driveLink++;
      const corpo = JSON.parse(r.postData() || '{}');
      estado.corpos.push(corpo);
      const resp = await (o.driveLink || (() => ({ status: 200, json: { ok: true, driveUrl: EVENTO.driveUrl } })))(estado.driveLink, corpo);
      return route.fulfill({ status: resp.status, contentType: 'application/json', body: JSON.stringify(resp.json) });
    }
    if (u.pathname === '/api/drive-code') {
      estado.driveCode++;
      const resp = (o.driveCode || (() => ({ status: 200, json: { ok: true, token: 'tk', ttl: 900 } })))(JSON.parse(r.postData() || '{}'));
      return route.fulfill({ status: resp.status, contentType: 'application/json', body: JSON.stringify(resp.json) });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('https://fotos.test/evento');
  await page.waitForTimeout(800);
  return { ctx, page, estado };
}

/** @param {import('playwright-core').Page} page */
async function aceita(page) {
  await page.locator('[data-action="openModal"]').first().click();
  await page.locator('#drive-consent').check();
}
// A foto em tela cheia (src/navegador/visor.js). dispatchEvent, não click(): o PNG de 1 px deixa
// a <img> minúscula demais para o Playwright aceitar um clique "de verdade".
const NO_VISOR = '.pswp--open .pswp__item[aria-hidden="false"] img.pswp__img:not(.pswp__img--placeholder)';
/** @param {import('playwright-core').Page} page */
const emTelaCheia = async (page, sel = '#c-img') => { await page.locator(sel).dispatchEvent('click'); await page.waitForSelector('.pswp--open', { timeout: 5000 }); await page.waitForTimeout(500); };
/** A tecla Z amplia, a seta passa. @param {import('playwright-core').Page} page @param {string} t */
const tecla = async (page, t) => { await page.keyboard.press(t); await page.waitForTimeout(500); };
/** @param {import('playwright-core').Page} page */
const pronto = page => page.locator('#drive-link').evaluate(a => a.getAttribute('href') !== '#');

// Uma exceção no meio de um cenário (um campo que não apareceu, um clique que
// esperou demais) derrubava o roteiro antes do relatório: as FALHAs já
// registradas sumiam junto, e o que sobrava era um stack trace. Agora ela vira
// uma FALHA a mais, com o erro, e o relatório sai do mesmo jeito.
try {
  // ---- 1. Fotos por aparelho ------------------------------------------------
  // Largura = a menor da escada (800/1200/1600) que cobre a tela em pixels
  // físicos; formato WebP para quem decodifica. Android e iPhone pelo mesmo
  // critério — nenhum recebe menos pixels do que a própria tela mostra.
  // Ampliada (2,5×), a que cobre a foto ampliada; a de mentira daqui é quadrada.
  for (const [nome, viewport, dpr, w, ampliada] of /** @type {const} */ ([
    ['iPhone 390@3', { width: 390, height: 844 }, 3, 1200, 3200],
    ['Android 360@2', { width: 360, height: 780 }, 2, 800, 2048],
    ['Android Pixel 412@2.625', { width: 412, height: 915 }, 2.625, 1200, 3200],
    ['Android Galaxy 384@3.75', { width: 384, height: 832 }, 3.75, 1600, 4096],
    ['Desktop 1440@1', { width: 1440, height: 900 }, 1, 1600, 2560],
  ])) await cenario(`Fotos por aparelho: ${nome}`, async () => {
    const { ctx, page, estado } = await abre({ viewport, dpr });
    await page.waitForTimeout(700);
    const fisico = Math.round(viewport.width * dpr);
    const primeira = estado.fotos[0] || '';
    const todasNaLargura = estado.fotos.every(f => f.endsWith(`=w${w}-rw`));
    registra(todasNaLargura && w >= Math.min(fisico, 1600), `${nome}: fotos em w${w} WebP (tela ${fisico} px)`, estado.fotos);
    const repetida = estado.fotos.filter(f => f.startsWith('FOTO0=')).length;
    registra(repetida === 1, `${nome}: a 1ª foto é baixada uma vez só`, primeira);
    // Acessibilidade automática (axe) da página com o carrossel, em dois aparelhos.
    if (/^(iPhone|Desktop)/.test(nome)) await verificaAxe(page, registra, `${nome}: página com o carrossel (tema claro)`);
    await page.locator('.c-next').click();
    await page.waitForTimeout(400);
    const atual = await page.locator('#c-img').evaluate(i => /** @type {HTMLImageElement} */ (i).currentSrc);
    registra(atual.includes(`FOTO1=w${w}-rw`), `${nome}: ›› troca a foto`, atual.split('/d/')[1]);
    await emTelaCheia(page);
    if (/^(iPhone|Desktop)/.test(nome)) await verificaAxe(page, registra, `${nome}: visor aberto (tema claro)`);
    await tecla(page, 'z');
    const grande = await visto(page);
    registra(grande.src.endsWith(`FOTO1=w${ampliada}-rw`), `${nome}: ampliar pede a que cobre a foto ampliada (w${ampliada})`, grande);
    // Só com o teclado: fechar, voltar à foto e abrir de novo, na mesma foto.
    if (/^Desktop/.test(nome)) for (const t of ['Enter', 'Space']) {
      await tecla(page, 'Escape');
      const fechado = await page.evaluate(() => ({ aberto: !!document.querySelector('.pswp'), foco: (document.activeElement || {}).id }));
      await page.keyboard.press(t);
      await page.waitForSelector('.pswp--open', { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(500);
      const v = await visto(page), dentro = await page.evaluate(() => !!document.activeElement?.closest('.pswp') && window.scrollY === 0);
      registra(!fechado.aberto && fechado.foco === 'c-img' && v.aberto && dentro && v.src.includes('FOTO1'), `${nome}: Esc devolve o foco à foto, e ela amplia com a tecla ${t}`, { fechado, v, dentro });
    }
    registra(estado.erros.length === 0, `${nome}: sem erro de JS`, estado.erros);
    await ctx.close();
  });

  // ---- 1f. A home com as capas pela rota, e a volta ao lh3 (#137) -----------
  for (const rotaFora of [false, true]) await cenario(`A home com as capas pela rota, e a volta ao lh3 (#137): ${rotaFora}`, async () => {
    const nome = `home, rota ${rotaFora ? 'fora' : 'de pé'}`;
    const { ctx, page, estado } = await abre({ html: HOME_ROTA, rotaFora, viewport: { width: 1280, height: 1600 }, dpr: 1 });
    const capas = await page.locator('.thumb img').evaluateAll(is => is.map(i => {
      const el = /** @type {HTMLImageElement} */ (i);
      const t = /** @type {HTMLElement} */ (el.closest('.thumb'));
      return { src: el.currentSrc, ok: el.complete && el.naturalWidth > 0 && getComputedStyle(el).opacity === '1' && !/loading|failed/.test(t.className) };
    }));
    // Quatro cartões e a cópia desfocada do destaque.
    registra(capas.length === 5 && capas.every(c => c.ok), `${nome}: todas as capas aparecem`, capas);
    registra(capas.every(c => (new URL(c.src).host === 'lh3.googleusercontent.com') === rotaFora), `${nome}: vêm ${rotaFora ? 'do lh3' : 'do site'}`, capas.map(c => c.src));
    if (!rotaFora) registra(estado.fotos.length === 0, `${nome}: nada do lh3`, estado.fotos);
    registra(estado.erros.length === 0, `${nome}: sem erro de JS`, estado.erros);
    await ctx.close();
  });

  // ---- 1g. O cartão grande do álbum em destaque (6.18.0) --------------------
  // A foto vem num <picture>, e o <source> dentro dele também é item da grade:
  // no computador, empurrava a foto para a direita e o texto para baixo.
  for (const [aparelho, viewport, aoLado] of /** @type {const} */ ([['celular', { width: 390, height: 844 }, false], ['computador', { width: 1440, height: 900 }, true]])) await cenario(`O cartão grande do álbum em destaque (6.18.0): ${aparelho}`, async () => {
    const nome = `cartão grande, ${aparelho}`;
    const { ctx, page, estado } = await abre({ html: HOME_DESTAQUE, viewport, dpr: 1 });
    const m = await page.evaluate(() => {
      const r = (/** @type {string} */ s) => { const b = /** @type {HTMLElement} */ (document.querySelector(s)).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
      const i = /** @type {HTMLImageElement} */ (document.querySelector('.dq-c-img'));
      return { cartao: r('.dq-cartao'), foto: r('.dq-c-img'), texto: r('.dq-c-txt'), carregou: i.complete && i.naturalWidth > 0 };
    });
    const perto = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= 2;
    registra(m.carregou && perto(m.foto.x, m.cartao.x + 1) && perto(m.foto.y, m.cartao.y + 1), `${nome}: a foto carrega e começa no canto do cartão`, m);
    registra(perto(m.foto.h, m.foto.w / 1.5), `${nome}: a foto sai na proporção 3:2, sem corte`, m);
    registra(aoLado ? perto(m.foto.h, m.cartao.h - 2) && m.texto.x >= m.foto.x + m.foto.w - 1 : perto(m.foto.w, m.cartao.w - 2) && m.texto.y >= m.foto.y + m.foto.h - 1,
      `${nome}: o texto fica ${aoLado ? 'ao lado da foto, que ocupa a altura toda' : 'embaixo da foto, que ocupa a largura toda'}`, m);
    registra(estado.erros.length === 0, `${nome}: sem erro de JS`, estado.erros);
    await ctx.close();
  });

  // ---- 1e. As capas pela rota do site, e a volta ao lh3 (#137) --------------
  // Com a rota de pé, nada vai ao Google e a 1ª foto tem um endereço só. Com ela
  // fora, a mesma foto vem do lh3, na mesma largura e formato, sem a pessoa ver
  // buraco, e a página para de insistir na rota.
  /** @param {import('playwright-core').Locator} img */
  const vista = img => img.evaluate(i => {
    const el = /** @type {HTMLImageElement} */ (i);
    return { src: el.currentSrc, ok: el.complete && el.naturalWidth > 0 && getComputedStyle(el).opacity === '1' };
  });
  await cenario('As capas pela rota do site, e a volta ao lh3 (#137)', async () => {
    const { ctx, page, estado } = await abre({ html: comRota(4) });
    const k = `?k=${ASSINA_CAPA(CAPAS_ROTA[0])}`;
    const a = await vista(page.locator('#c-img'));
    registra(a.ok && a.src.endsWith(`/f/${CAPAS_ROTA[0]}/1200${k}`) && estado.fotos.length === 0, 'capa pela rota: carrega por /f/ em w1200 WebP, nada do lh3', { ...a, lh3: estado.fotos });
    await emTelaCheia(page);
    // Conta endereços, não pedidos: interceptando, o Playwright desliga o cache
    // HTTP, e o Chromium pode pedir de novo o que na vida real vem do cache (a
    // rota manda max-age; tests/foto-assinada.test.js). O que evita baixar duas
    // vezes é o visor usar o mesmo endereço da página.
    registra(new Set(estado.rota.filter(u => u.includes(CAPAS_ROTA[0]))).size === 1, 'capa pela rota: o visor usa o mesmo endereço da 1ª foto, sem baixar outra', estado.rota);
    await tecla(page, 'z');
    registra(estado.rota.includes(`/f/${CAPAS_ROTA[0]}/3200${k}`), 'capa pela rota: ampliar pede a maior pela rota', estado.rota.slice(-1));
    await tecla(page, 'ArrowRight');
    const b = await vista(page.locator('#c-img'));
    registra(b.ok && b.src.includes(`/f/${CAPAS_ROTA[1]}/1200?k=`) && estado.fotos.length === 0, 'capa pela rota: ›› segue na rota', b);
    registra(estado.erros.length === 0, 'capa pela rota: sem erro de JS', estado.erros);
    await ctx.close();
  });
  for (const n of [4, 1]) await cenario(`As capas pela rota do site, e a volta ao lh3 (#137): ${n}`, async () => {
    const nome = n > 1 ? 'carrossel' : 'foto única';
    const { ctx, page, estado } = await abre({ html: comRota(n), rotaFora: true });
    const sel = n > 1 ? '#c-img' : '.hero-foto img';
    const a = await vista(page.locator(sel));
    registra(a.ok && a.src.endsWith(`/d/${CAPAS_ROTA[0]}=w1200-rw`), `rota fora, ${nome}: a capa vem do lh3 e aparece`, a);
    await emTelaCheia(page, sel);
    const l = await vista(page.locator(NO_VISOR));
    registra(l.ok && new URL(l.src).host === 'lh3.googleusercontent.com', `rota fora, ${nome}: o visor também`, l);
    if (n > 1) {
      await tecla(page, 'ArrowRight');
      const b = await vista(page.locator(sel));
      registra(b.ok && b.src.endsWith(`/d/${CAPAS_ROTA[1]}=w1200-rw`), 'rota fora: ›› vem do lh3', b);
    }
    // No máximo a 1ª foto e as vizinhas pré-carregadas antes de a falha chegar.
    registra(estado.rota.length <= 3, `rota fora, ${nome}: a página para de insistir na rota`, estado.rota);
    registra(estado.erros.length === 0, `rota fora, ${nome}: sem erro de JS`, estado.erros);
    await ctx.close();
  });

  // ---- 1h. Tela grande: abre rápido e sobe (#551) ----------------------------
  // Regra do dono: qualidade máxima quando a rede deixa, carregando a menor antes.
  /** @param {any} estado @param {number} [n] */
  const larguras = (estado, n = 0) => [...new Set(estado.rota.filter((/** @type {string} */ u) => u.includes(CAPAS_ROTA[n])).map((/** @type {string} */ u) => parseInt(u.split('/')[3], 10)))];
  /** @param {import('playwright-core').Page} page @param {string} sel @param {number} w */
  const mostra = (page, sel, w) => page.waitForFunction(([s, l]) => { const i = /** @type {HTMLImageElement} */ (document.querySelector(String(s))); return i.complete && i.naturalWidth > 0 && i.currentSrc.includes(`/${l}?`); }, [sel, w], { timeout: 6000 }).then(() => true, () => false);
  for (const [nome, viewport, capa, cheia, zoom] of /** @type {const} */ ([
    ['MacBook', { width: 1440, height: 900 }, 2048, 3200, 6400],
    ['4K', { width: 1920, height: 1080 }, 2560, 4096, 6400],
  ])) for (const n of [4, 1]) await cenario(`Tela grande, ${nome}: ${n > 1 ? 'carrossel' : 'foto única'}`, async () => {
    const rotulo = `${nome}, ${n > 1 ? 'carrossel' : 'foto única'}`;
    const { ctx, page, estado } = await abre({ html: comRota(n), viewport, dpr: 2 });
    const sel = n > 1 ? '#c-img' : '.hero-foto img';
    registra(larguras(estado)[0] === 1600 && await mostra(page, sel, capa), `${rotulo}: a capa abre em 1600 e sobe para ${capa}`, larguras(estado));
    if (n > 1) registra([1, 2, 3].every(k => larguras(estado, k).every(w => w === 1600)), `${rotulo}: as vizinhas não sobem`, estado.rota);
    await emTelaCheia(page, sel);
    registra(await mostra(page, NO_VISOR, cheia), `${rotulo}: em tela cheia, sobe para ${cheia}`, larguras(estado));
    await tecla(page, 'z');
    registra(await mostra(page, NO_VISOR, zoom), `${rotulo}: ampliada, sobe para ${zoom}`, larguras(estado));
    registra(estado.fotos.length === 0 && estado.erros.length === 0, `${rotulo}: nada do lh3, sem erro de JS`, [...estado.fotos, ...estado.erros]);
    await ctx.close();
  });
  await cenario('Tela grande: a maior recusada', async () => {
    const { ctx, page, estado } = await abre({ html: comRota(4), viewport: { width: 1440, height: 900 }, dpr: 2, recusaAcima: 1600 });
    await page.waitForTimeout(1200);
    await emTelaCheia(page);
    await page.waitForTimeout(700);
    await tecla(page, 'z');
    await page.waitForTimeout(300);
    const l = await vista(page.locator(NO_VISOR)), c = await vista(page.locator('#c-img'));
    registra(l.ok && c.ok && l.src.includes('/1600?') && larguras(estado).length > 1 && estado.fotos.length === 0, 'tela grande, recusada a maior: fica a de 1600, pela rota, sem ir ao lh3', { l, c, pedidas: larguras(estado), lh3: estado.fotos });
    const capas = await page.evaluate(() => /** @type {string[]} */ (new Function('return PHOTOS')()).filter(u => !/\/f\//.test(u)).length);
    registra(capas === 0, 'tela grande, recusada a maior: as outras capas seguem pela rota', capas);
    await ctx.close();
  });
  await cenario('Tela grande: economia de dados', async () => {
    const { ctx, page, estado } = await abre({ html: comRota(4), viewport: { width: 1440, height: 900 }, dpr: 2, saveData: true });
    await page.waitForTimeout(1500);
    registra(larguras(estado).join() === '1600', 'tela grande com economia de dados: a capa parada não sobe', larguras(estado));
    await emTelaCheia(page);
    await tecla(page, 'z');
    registra(await mostra(page, NO_VISOR, 2048), 'tela grande com economia de dados: ampliada, sobe um degrau só', larguras(estado));
    await ctx.close();
  });

  // ---- 1a. Caixa da capa reservada antes de a foto chegar (CLS, #141) -------
  // A foto do lh3 segura 2 s: a caixa do carrossel (e a da foto única) tem de
  // nascer com o tamanho final — 3:2 da largura, no máximo 72% da altura — e o
  // conteúdo abaixo não pode se mexer quando a foto chega. Nenhum layout shift
  // registrado pelo PerformanceObserver, do começo ao fim.
  for (const [nome, html, sel] of /** @type {const} */ ([
    ['carrossel', HTML, '#carousel'],
    ['foto única', eventHTML(/** @type {any} */ ({ ...EVENTO, photos: [FOTOS[0]], thumbnailUrl: FOTOS[0] }), 2026, '', NONCE, 'drive-nonce', ''), '.hero'],
  ])) await cenario(`Caixa da capa reservada antes de a foto chegar (CLS, #141): ${nome}`, async () => {
    for (const [aparelho, viewport, dpr] of /** @type {const} */ ([
      ['iPhone 390@3', { width: 390, height: 844 }, 3], ['Desktop 1440@1', { width: 1440, height: 900 }, 1],
    ])) {
      const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr });
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        /** @type {any} */ (window).__cls = 0;
        new PerformanceObserver(l => { for (const e of /** @type {any[]} */ (l.getEntries())) /** @type {any} */ (window).__cls += e.value; })
          .observe({ type: 'layout-shift', buffered: true });
      });
      const csp = /** @type {string[]} */ ([]);
      abertas.push({ nome: `capa lenta ${nome} ${aparelho}`, csp });
      vigiaCsp(page, csp);
      const erros = /** @type {string[]} */ ([]);
      page.on('pageerror', e => erros.push(String(e)));
      let liberaFoto = () => {};
      const fotoPresa = new Promise(ok => { liberaFoto = () => ok(undefined); });
      await page.route('**/*', async route => {
        const u = new URL(route.request().url());
        if (u.host === 'lh3.googleusercontent.com') { await fotoPresa; return route.fulfill({ contentType: 'image/png', body: PNG }); }
        if (u.host === 'fotos.test' && u.pathname === '/evento') return route.fulfill({ status: 200, headers: htmlSecurityHeaders(NONCE), body: html });
        return route.fulfill({ status: 204, body: '' });
      });
      await page.goto('https://fotos.test/evento', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(300);
      const medir = () => page.evaluate(s => {
        const c = /** @type {HTMLElement} */ (document.querySelector(s)).getBoundingClientRect();
        return { w: Math.round(c.width), h: Math.round(c.height), main: Math.round(/** @type {HTMLElement} */ (document.querySelector('main')).getBoundingClientRect().top) };
      }, sel);
      const antes = await medir();
      const esperado = Math.round(Math.min(viewport.width * 2 / 3, viewport.height * 0.72));
      registra(Math.abs(antes.h - esperado) <= 1 && antes.w === viewport.width,
        `capa lenta, ${nome} ${aparelho}: a caixa já tem ${viewport.width}×${esperado} antes de a foto chegar`, antes);
      liberaFoto();
      await page.waitForTimeout(800);
      const depois = await medir();
      const cls = await page.evaluate(() => /** @type {any} */ (window).__cls);
      registra(depois.h === antes.h && depois.main === antes.main && cls < 0.01,
        `capa lenta, ${nome} ${aparelho}: a foto chega e nada abaixo se mexe (CLS ${cls.toFixed(3)})`, { antes, depois, cls });
      if (nome === 'carrossel') {
        // Trocar de foto também não mexe na altura (a caixa é fixa).
        await page.locator('.c-next').click();
        await page.waitForTimeout(300);
        const outra = await medir();
        registra(outra.h === antes.h && outra.main === antes.main, `capa lenta, carrossel ${aparelho}: ›› não muda a altura da caixa`, outra);
      }
      registra(erros.length === 0, `capa lenta, ${nome} ${aparelho}: sem erro de JS`, erros);
      await ctx.close();
    }
  });

  // ---- 1c. Largura por pixels físicos da janela de AGORA ----------------------
  // O celular deitado com a foto aberta pede a largura que ela ocupa deitada, não a da
  // carga: uma 3:2 tem 390 px em pé (× 3 = 1170) e 585 deitada (× 3 = 1755).
  await cenario('Largura por pixels físicos da janela de AGORA', async () => {
    const { ctx, page, estado } = await abre({ html: comRota(4), viewport: { width: 390, height: 844 }, dpr: 3 });
    await emTelaCheia(page);
    const emPe = await visto(page);
    registra(emPe.src.includes('/1200?') && emPe.telas === 1, 'visor 390@3: abre na largura da tela em pixels físicos (1200)', emPe);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(300);
    await tecla(page, 'ArrowRight');
    const deitada = await visto(page);
    registra(deitada.src.includes('/1600?') && deitada.caixa?.h === 390, 'visor deitado 844@3: a próxima foto vem na largura da janela de agora (1600)', deitada);
    // Clique na faixa escura fora da foto fecha.
    await page.mouse.click(30, 330);
    await page.waitForTimeout(600);
    registra(!(await visto(page)).aberto, 'visor: clique fora da foto (na faixa) fecha');
    registra(estado.erros.length === 0, 'largura da janela de agora: sem erro de JS', estado.erros);
    await ctx.close();
  });

  // ---- 1c2. A foto em tela cheia, com os dedos (PhotoSwipe, 6.37.0) ------------
  await cenario('Visor no celular: dedos, voltar e sem rede', async () => {
    const { ctx, page, estado } = await abre({ html: comRota(4), toque: true });
    const d = await dedos(page);
    const na = () => page.evaluate(() => ({ alt: document.getElementById('c-count')?.textContent, foco: document.activeElement?.id, historia: history.state }));
    await page.locator('#c-img').tap();
    await page.waitForSelector('.pswp--open', { timeout: 5000 });
    await page.waitForTimeout(500);
    await d.desliza([320, 420], [60, 420]);
    const um = await visto(page);
    await d.pinca(195, 420);
    const pinca = await visto(page);
    registra(um.n === '2 de 4' && pinca.n === '2 de 4' && pinca.telas > 2, 'visor: o dedo passa a foto, e dois dedos ampliam', { um, pinca });
    await d.tocaDuas(195, 420);
    await page.goBack();
    await page.waitForTimeout(700);
    const volta = await na();
    registra(!(await visto(page)).aberto && page.url().endsWith('/evento') && volta.alt === '2 / 4' && volta.foco === 'c-img', 'visor: o voltar fecha a foto e fica na página, que mostra a foto que se via', volta);
    await page.locator('#c-img').tap();
    await page.waitForSelector('.pswp--open', { timeout: 5000 });
    await page.waitForTimeout(500);
    await d.desliza([320, 420], [60, 420]);
    await d.desliza([320, 420], [60, 420]);
    await d.desliza([320, 420], [60, 420]);
    const roda = await visto(page);
    await d.desliza([195, 300], [200, 680]);
    await page.waitForTimeout(300);
    const fim = await na();
    registra(roda.n === '1 de 4' && !(await visto(page)).aberto && fim.alt === '1 / 4' && !fim.historia?.vz, 'visor: depois da última vem a primeira, e puxar para baixo fecha sem rastro no histórico', { roda, fim });
    registra(estado.erros.length === 0, 'visor no celular: sem erro de JS', estado.erros);
    await ctx.close();
    const fora = await abre({ html: comRota(4), semVisor: true });
    await fora.page.locator('#c-img').dispatchEvent('click');
    await fora.page.waitForTimeout(500);
    registra(!(await visto(fora.page)).aberto && fora.estado.erros.length === 0 && await fora.page.locator('.c-next').isEnabled(), 'visor: sem rede, o toque não quebra a página', fora.estado.erros);
    await fora.ctx.close();
    // Quem toca duas vezes para ampliar, antes de o visor chegar.
    const lento = await abre({ html: comRota(4), toque: true });
    await lento.page.route('**/visor.*.js', async r => { await new Promise(ok => setTimeout(ok, 900)); await r.fallback(); });
    await lento.page.locator('#c-img').dispatchEvent('click');
    await lento.page.waitForTimeout(150);
    await lento.page.locator('#c-img').dispatchEvent('click');
    await lento.page.waitForSelector('.pswp--open', { timeout: 8000 });
    await lento.page.waitForTimeout(800);
    const quantos = await lento.page.locator('.pswp').count();
    registra(quantos === 1 && lento.estado.erros.length === 0, 'visor: dois toques antes de ele chegar abrem um só', { quantos, erros: lento.estado.erros });
    await lento.ctx.close();
  });

  // ---- 1d. Turnstile só com intenção ------------------------------------------
  // O script do Turnstile não carrega na abertura (era o grosso do TBT no
  // celular): só no primeiro toque/tecla/rolagem, ou ao abrir o portão. Depois
  // de abrir o portão, a ficha chega e o link libera como antes.
  await cenario('Turnstile só com intenção', async () => {
    const { ctx, page, estado } = await abre({});
    await page.waitForTimeout(1500);
    registra(estado.turnstile === 0, 'Turnstile: nenhum pedido ao challenges.cloudflare.com antes de a pessoa interagir', { pedidos: estado.turnstile });
    await aceita(page);
    await page.waitForTimeout(1200);
    registra(estado.turnstile === 1 && await pronto(page) && estado.driveLink === 1,
      'Turnstile: abrir o portão carrega o script uma vez, a ficha chega e o link libera', { turnstile: estado.turnstile, pedidos: estado.driveLink });
    await ctx.close();
  });
  await cenario('Turnstile só com intenção (2)', async () => {
    const { ctx, page, estado } = await abre({});
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(800);
    registra(estado.turnstile === 1, 'Turnstile: a primeira rolagem já pré-aquece o desafio', { pedidos: estado.turnstile });
    await ctx.close();
  });

  // ---- 1b. Tema escuro: carrossel e lightbox pelo axe ------------------------
  await cenario('Tema escuro: carrossel e lightbox pelo axe', async () => {
    const { ctx, page, estado } = await abre({ escuro: true });
    await page.waitForTimeout(700);
    await verificaAxe(page, registra, 'iPhone 390@3: página com o carrossel (tema escuro)');
    await emTelaCheia(page);
    await verificaAxe(page, registra, 'iPhone 390@3: visor aberto (tema escuro)');
    registra(estado.erros.length === 0, 'tema escuro: sem erro de JS', estado.erros);
    await ctx.close();
  });

  // ---- 2. Economia de dados --------------------------------------------------
  await cenario('Economia de dados', async () => {
    const { ctx, page, estado } = await abre({ viewport: { width: 360, height: 780 }, dpr: 2, saveData: true });
    await page.waitForTimeout(700);
    registra(estado.fotos.length === 1 && estado.fotos[0] === 'FOTO0=w800-rw', 'economia de dados: só a foto da vez, mesma qualidade', estado.fotos);
    await ctx.close();
  });

  // ---- 2b. Texto alternativo por foto: carrossel e visualizador ----------------
  // Foto com descrição usa a dela; sem descrição, o título do projeto. O <img>
  // do carrossel e o do visualizador trocam o alt junto com a foto.
  await cenario('Texto alternativo por foto: carrossel e visualizador', async () => {
    const htmlAlts = eventHTML(/** @type {any} */ ({ ...EVENTO, photoAlts: ['Noiva sorrindo', '', 'Bolo de três andares'] }), 2026, '', NONCE, 'drive-nonce', '');
    const { ctx, page, estado } = await abre({ html: htmlAlts });
    const altC = () => page.locator('#c-img').getAttribute('alt');
    const altL = () => page.locator(NO_VISOR).getAttribute('alt');
    const a0 = await altC();
    await page.locator('.c-next').click();
    await page.waitForTimeout(150);
    const a1 = await altC();
    await page.locator('.c-next').click();
    await page.waitForTimeout(150);
    const a2 = await altC();
    registra(a0 === 'Noiva sorrindo' && a1 === 'Evento' && a2 === 'Bolo de três andares',
      'texto alternativo: o carrossel troca o alt junto com a foto (vazio = título do projeto)', { a0, a1, a2 });
    await emTelaCheia(page);
    const l2 = await altL();
    await tecla(page, 'ArrowLeft');
    const l1 = await altL();
    await tecla(page, 'ArrowLeft');
    const l0 = await altL();
    registra(l2 === 'Bolo de três andares' && l1 === 'Evento' && l0 === 'Noiva sorrindo',
      'texto alternativo: o visualizador abre e navega com o alt da foto da vez', { l2, l1, l0 });
    registra(estado.erros.length === 0, 'texto alternativo: sem erro de JS', estado.erros);
    await ctx.close();

    // Uma foto só (sem carrossel): o alt da capa também vale.
    const htmlUma = eventHTML(/** @type {any} */ ({ ...EVENTO, photos: [FOTOS[0]], thumbnailUrl: FOTOS[0], photoAlts: ['Noiva sorrindo'] }), 2026, '', NONCE, 'drive-nonce', '');
    const uma = await abre({ html: htmlUma });
    const altHero = await uma.page.locator('.hero img').first().getAttribute('alt');
    registra(altHero === 'Noiva sorrindo', 'texto alternativo: com uma foto só, a imagem da capa usa a descrição', altHero);
    await uma.ctx.close();
  });

  // ---- 3. 429 (Wi-Fi do evento): espera o que o servidor manda e tenta sozinho --
  await cenario('429 (Wi-Fi do evento): espera o que o servidor manda e tenta sozinho', async () => {
    const { ctx, page, estado } = await abre({
      driveLink: n => (n <= 2 ? { status: 429, json: { error: 'x', retryAfter: 1 } } : { status: 200, json: { ok: true, driveUrl: EVENTO.driveUrl } }),
    });
    await aceita(page);
    await page.waitForTimeout(1200);
    const contagem = await page.locator('#drive-wait').isVisible();
    await page.waitForTimeout(9000);
    registra(contagem, '429: mostra a contagem de espera');
    registra(await pronto(page) && estado.driveLink === 3, '429: espera e libera sozinho (3 pedidos)', { pedidos: estado.driveLink });
    await ctx.close();
  });
  await cenario('429 (Wi-Fi do evento): espera o que o servidor manda e tenta sozinho (2)', async () => {
    const { ctx, page, estado } = await abre({ driveLink: () => ({ status: 429, json: { error: 'x', retryAfter: 1 } }) });
    await aceita(page);
    await page.waitForTimeout(25000);
    registra(estado.driveLink === 6, '429 sem fim: 1 + 5 esperas, depois para (sem martelar)', { pedidos: estado.driveLink });
    registra(await page.locator('#drive-link-error').isVisible() && await page.locator('#drive-email-offer').isVisible(),
      '429 sem fim: oferece botão e código por e-mail');
    await ctx.close();
  });

  // ---- 4. Erro comum: uma tentativa automática, depois só pelo botão ---------
  await cenario('Erro comum: uma tentativa automática, depois só pelo botão', async () => {
    const { ctx, page, estado } = await abre({ driveLink: () => ({ status: 403, json: { error: 'x' } }) });
    await aceita(page);
    await page.waitForTimeout(6000);
    registra(estado.driveLink === 2, '403: uma tentativa automática e para', { pedidos: estado.driveLink });
    await page.locator('[data-action="retryDriveLink"]').click();
    await page.waitForTimeout(1500);
    const fichas = estado.corpos.map(c => c.turnstileToken);
    registra(fichas.length >= 3 && new Set(fichas).size === fichas.length, '403: cada tentativa vai com uma ficha nova do Turnstile', fichas);
    await ctx.close();
  });

  // O código por e-mail só aparece quando ele resolve: um 404 (projeto apagado
  // no meio da visita) não é bloqueio, e o código também seria recusado.
  await cenario('Erro comum: uma tentativa automática, depois só pelo botão (2)', async () => {
    const { ctx, page } = await abre({ driveLink: () => ({ status: 404, json: { error: 'Projeto não encontrado.' } }) });
    await aceita(page);
    await page.waitForTimeout(3000);
    registra(await page.locator('#drive-link-error').isVisible() && !(await page.locator('#drive-email-offer').isVisible()),
      '404: erro sem oferta de código por e-mail (não é bloqueio)');
    await ctx.close();
  });

  // ---- 5. VPN/bloqueador: Turnstile falha → código por e-mail ----------------
  await cenario('VPN/bloqueador: Turnstile falha → código por e-mail', async () => {
    const { ctx, page, estado } = await abre({
      turnstile: 'erro',
      driveLink: (_n, body) => (body.turnstileToken === 'email' && body.emailToken === 'tk' && body.emailCode === '123456'
        ? { status: 200, json: { ok: true, driveUrl: EVENTO.driveUrl } }
        : { status: 403, json: { error: 'Código incorreto. Confira o e-mail e tente de novo.' } }),
    });
    await aceita(page);
    await page.waitForTimeout(600);
    const oferta = page.locator('#drive-verify-error [data-action="showDriveEmail"]');
    registra(await oferta.isVisible(), 'Turnstile falhou: oferece o código por e-mail');
    await oferta.click();
    await page.locator('#drive-email-addr').fill('ana@exemplo.com');
    await page.locator('#drive-email-send').click();
    await page.waitForTimeout(400);
    registra(estado.driveCode === 1 && await page.locator('#drive-email-code').isVisible(), 'e-mail: pede o código e mostra o campo');
    await page.locator('#drive-email-code').fill('654321');
    await page.locator('#drive-email-ok').click();
    await page.waitForTimeout(400);
    const msg = await page.locator('#drive-email-msg').textContent();
    registra(/incorreto/.test(msg || '') && !(await pronto(page)), 'e-mail: código errado mostra a mensagem do servidor', msg);
    await page.locator('#drive-email-code').fill('123456');
    await page.locator('#drive-email-ok').click();
    await page.waitForTimeout(400);
    registra(await pronto(page), 'e-mail: código certo libera as fotos', { pedidos: estado.driveLink });
    registra(estado.erros.length === 0, 'e-mail: sem erro de JS', estado.erros);
    await ctx.close();
  });

  // ---- 6. Álbum restrito com o Turnstile bloqueado (#146) ---------------------
  // Sem o desafio, álbum de família ou privado pede o nome: o campo abre
  // sozinho, o pedido espera por ele e sai com o nome inteiro — não a cada
  // tecla, que gravaria "Jo" no lugar de "João".
  await cenario('Álbum restrito com o Turnstile bloqueado (#146)', async () => {
    const { ctx, page, estado } = await abre({ html: HTML_FAMILIA, turnstile: 'bloqueado' });
    await page.locator('[data-action="openModal"]').first().click();
    await page.waitForTimeout(300);
    const campo = page.locator('#drive-name');
    registra(await campo.isVisible() && (await campo.getAttribute('required')) !== null && await page.locator('#drive-name-nota').isVisible()
      && !(await page.locator('#drive-name-toggle').isVisible()),
    'família sem Turnstile: o campo do nome abre sozinho, obrigatório, com a nota do porquê');
    await page.locator('#drive-declaration').check();
    await page.locator('#drive-consent').check();
    await page.waitForTimeout(400);
    const dica = (await page.locator('#drive-gate-hint').textContent()) || '';
    registra(estado.driveLink === 0 && /nome/.test(dica) && await campo.evaluate(el => el === document.activeElement),
      'família sem Turnstile: aceite sem nome não pede o link; a dica diz o que falta e o foco vai ao campo', { pedidos: estado.driveLink, dica });
    await campo.pressSequentially('Ana Souza', { delay: 20 });
    await page.waitForTimeout(300);
    registra(estado.driveLink === 0, 'família sem Turnstile: digitar o nome não dispara pedido a cada tecla', { pedidos: estado.driveLink });
    registra(!(await page.locator('#drive-gate-hint').isVisible()), 'família sem Turnstile: com o nome escrito, o recado que o pedia some na hora');
    await campo.press('Tab');
    await page.waitForTimeout(500);
    const corpo = estado.corpos[0] || {};
    registra(estado.driveLink === 1 && corpo.name === 'Ana Souza' && corpo.turnstileToken === 'noscript' && await pronto(page),
      'família sem Turnstile: ao sair do campo, o pedido leva o nome inteiro e libera', { pedidos: estado.driveLink, corpo });
    registra(estado.erros.length === 0, 'família sem Turnstile: sem erro de JS', estado.erros);
    await ctx.close();
  });
  // Quem marca as caixas e já toca em "Abrir a galeria" não precisa tocar de novo.
  for (const desiste of [false, true]) await cenario(`Toque antes de liberar: ${desiste ? 'fechou a janela' : 'a galeria abre sozinha'}`, async () => {
    const { ctx, page, estado } = await abre({
      html: HTML_FAMILIA_GALERIA,
      driveLink: () => new Promise(ok => { setTimeout(() => ok({ status: 200, json: { ok: true, driveUrl: EVENTO.driveUrl, galeriaUrl: '/galeria/familia' } }), 1200); }),
    });
    await page.locator('.btn-drive').first().click();
    await page.locator('#drive-declaration').check();
    await page.locator('#drive-consent').check();
    await page.locator('#galeria-link').click();
    const dica = (await page.locator('#drive-gate-hint').textContent()) || '';
    const antes = page.url();
    if (desiste) await page.keyboard.press('Escape');
    await page.waitForTimeout(2200);
    registra(antes.endsWith('/evento') && (desiste ? page.url() === antes : page.url().endsWith('/galeria/familia') && /já abre/.test(dica)) && estado.driveLink === 1,
      desiste ? 'toque antes de liberar: quem fechou a janela continua na página' : 'toque antes de liberar: a galeria abre sozinha quando o acesso chega, com um toque só', { antes, depois: page.url(), dica, pedidos: estado.driveLink });
    registra(estado.erros.length === 0, 'toque antes de liberar: sem erro de JS', estado.erros);
    await ctx.close();
  });
  // Passou do teto de álbuns restritos sem o Turnstile: o código por e-mail
  // abre pronto, com a frase do servidor, e o pedido não se repete sozinho.
  await cenario('Álbum restrito com o Turnstile bloqueado (#146) (2)', async () => {
    const frase = 'Sem a verificação de segurança, cada conexão abre até 3 álbuns de família ou privados por dia. Para abrir este, receba um código por e-mail.';
    const { ctx, page, estado } = await abre({ html: HTML_FAMILIA, turnstile: 'bloqueado', driveLink: () => ({ status: 403, json: { error: frase, usarEmail: true } }) });
    await page.locator('[data-action="openModal"]').first().click();
    await page.waitForTimeout(300);
    await page.locator('#drive-name').fill('Ana Souza');
    await page.locator('#drive-declaration').check();
    await page.locator('#drive-consent').check();
    await page.waitForTimeout(2500);
    const msg = (await page.locator('#drive-email-motivo').textContent()) || '';
    const ordem = await page.evaluate(() => {
      const y = id => document.getElementById(id)?.getBoundingClientRect().top ?? -1;
      return y('drive-email-motivo') < y('drive-email-addr') && y('drive-email-addr') < y('drive-email-send') + 1;
    });
    registra(ordem, 'teto de álbuns restritos: o motivo aparece antes do campo de e-mail, perto da ação');
    registra(await page.locator('#drive-email').isVisible() && msg === frase && estado.driveLink === 1 && !(await page.locator('#drive-link-error').isVisible()),
      'teto de álbuns restritos: abre o código por e-mail com a frase do servidor, sem repetir o pedido', { pedidos: estado.driveLink, msg });
    await ctx.close();
  });
  // Página aberta antes da mudança (não sabia que precisava do nome): o 400
  // do servidor com campo "nome" abre o campo, e o pedido seguinte leva o nome.
  await cenario('Álbum restrito com o Turnstile bloqueado (#146) (3)', async () => {
    const { ctx, page, estado } = await abre({
      turnstile: 'bloqueado',
      driveLink: (_n, body) => (body.name
        ? { status: 200, json: { ok: true, driveUrl: EVENTO.driveUrl } }
        : { status: 400, json: { error: 'Sem a verificação de segurança, este álbum pede o seu nome.', campo: 'nome' } }),
    });
    await aceita(page);
    await page.waitForTimeout(500);
    const abriu = await page.locator('#drive-name').isVisible() && !(await page.locator('#drive-link-error').isVisible());
    registra(abriu, 'servidor pede o nome (400 campo "nome"): o campo abre, sem tela de erro', { pedidos: estado.driveLink });
    if (abriu) {
      await page.locator('#drive-name').fill('Bia');
      await page.locator('#drive-name').press('Tab');
      await page.waitForTimeout(500);
    }
    registra(abriu && estado.driveLink === 2 && (estado.corpos[1] || {}).name === 'Bia' && await pronto(page),
      'servidor pede o nome: o pedido seguinte leva o nome e libera', { abriu, pedidos: estado.driveLink });
    await ctx.close();
  });
  // Álbum público com o Turnstile bloqueado: nada muda — o nome segue opcional
  // e o link sai logo depois do aceite.
  await cenario('Álbum restrito com o Turnstile bloqueado (#146) (4)', async () => {
    const { ctx, page, estado } = await abre({ turnstile: 'bloqueado' });
    await aceita(page);
    await page.waitForTimeout(500);
    registra(estado.driveLink === 1 && (estado.corpos[0] || {}).turnstileToken === 'noscript' && !(await page.locator('#drive-name').isVisible()) && await pronto(page),
      'público sem Turnstile: o nome segue opcional e o link sai depois do aceite', { pedidos: estado.driveLink });
    await ctx.close();
  });

  // ---- 6b. Sem popup da nova galeria (v3.1) -------------------------------------
  // O popup "Nova galeria de fotos" saiu: a página do álbum público abre limpa,
  // sem <dialog> modal, nem passados os 4 s de contagem que ele tinha, nem para
  // quem nunca viu (storage vazio). O caminho para a galeria é o botão e o
  // atalho fixo; os dois seguem lá e levam a /galeria/<slug>.
  for (const [largura, altura, dpr] of /** @type {const} */ ([[390, 844, 3], [360, 780, 2]])) await cenario(`Sem popup da nova galeria (v3.1): ${largura}`, async () => {
    const { ctx, page, estado } = await abre({ html: HTML_GALERIA, viewport: { width: largura, height: altura }, dpr });
    await page.waitForTimeout(5200);
    const modais = await page.evaluate(() => ({
      dialogos: document.querySelectorAll('dialog').length,
      abertos: document.querySelectorAll('dialog[open]').length,
      novo: !!document.getElementById('gal-novo'),
      marca: localStorage.getItem('fotos:gal_novo'),
      semRolagem: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    }));
    registra(modais.dialogos === 0 && modais.abertos === 0 && !modais.novo && modais.marca === null,
      `sem popup da galeria (${largura} px): nenhum <dialog> na página, aberto ou não, e nada gravado no storage`, modais);
    const clicavel = await page.evaluate(() => {
      const el = document.elementFromPoint(window.innerWidth / 2, Math.min(window.innerHeight / 2, 300));
      return !!el && !el.closest('dialog');
    });
    registra(clicavel, `sem popup da galeria (${largura} px): nada cobre o meio da tela`);
    registra(modais.semRolagem, `sem popup da galeria (${largura} px): sem rolagem lateral`);
    const hrefs = await page.evaluate(() => Array.from(document.querySelectorAll('a[href^="/galeria/"]')).map(a => a.getAttribute('href')));
    registra(hrefs.length > 0 && hrefs.every(h => h === '/galeria/galeria-teste'),
      `sem popup da galeria (${largura} px): os links para a galeria seguem na página e levam a /galeria/<slug>`, hrefs);
    registra(estado.erros.length === 0, `sem popup da galeria (${largura} px): sem erro de JS`, estado.erros);
    await ctx.close();
  });

  // ---- 7. Web Analytics da Cloudflare (CF_ANALYTICS_TOKEN) --------------------
  // O beacon é script de OUTRO host. A CSP estrita só o deixa rodar pelo nonce
  // do <script> e pelo host liberado em script-src, e só o deixa falar com o
  // cloudflareinsights.com pelo connect-src: se qualquer um dos três cair, o
  // site segue de pé e a análise de visitas para em silêncio.
  await cenario('Web Analytics da Cloudflare (CF_ANALYTICS_TOKEN)', async () => {
    const { ctx, page, estado } = await abre({ html: HTML_COM_BEACON });
    await page.waitForTimeout(500);
    const cfg = await page.evaluate(() => (/** @type {any} */ (window)).__beacon?.cfg || '');
    registra(estado.beacon.script === 1 && estado.beacon.envio === 1 && cfg.includes('tok-de-teste'),
      'Web Analytics: o beacon carrega (nonce + host liberado) e fala com o cloudflareinsights.com (connect-src)', { ...estado.beacon, cfg });
    await ctx.close();
  });

  // ---- 7a. A velocidade, medida em 1 de cada 10 visitas -----------------------
  // Quem mede é o web-vitals (src/navegador/vitais.js); aqui se confere que o que
  // chega ao painel é o que aconteceu na página, e que só sai uma vez.
  await cenario('Velocidade: 1 em cada 10 visitas mede e manda uma vez', async () => {
    const some = (/** @type {import('playwright-core').Page} */ page) => page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    const fora = await abre({ html: HTML_COM_BEACON, sorteada: false });
    registra(!(await fora.page.evaluate(p => performance.getEntriesByType('resource').some(r => r.name.endsWith(p)), SCRIPTS.vitais.path)), 'velocidade: a visita que não foi sorteada nem baixa o medidor');
    await fora.ctx.close();
    const { ctx, page, estado } = await abre({ html: HTML_COM_BEACON, sorteada: true });
    const visto = await page.evaluate(async () => {
      const ultimo = await new Promise(ok => { new PerformanceObserver(l => ok(l.getEntries().at(-1)?.startTime)).observe({ type: 'largest-contentful-paint', buffered: true }); });
      // Um salto de layout, um clique lento e dois erros iguais, com endereço dentro.
      const faixa = document.createElement('div');
      faixa.style.height = '300px';
      document.body.prepend(faixa);
      await new Promise(r => setTimeout(r, 100));
      const b = document.createElement('button');
      b.id = 'lento';
      b.textContent = 'lento';
      b.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:200px;z-index:9999';
      b.onclick = () => { const t = performance.now(); while (performance.now() - t < 150); };
      document.body.append(b);
      for (const f of ['ana', 'bia']) setTimeout(() => { throw new Error(`GET https://x.test/${f}.jpg falhou`); });
      return { lcp: ultimo };
    });
    await page.click('#lento');
    await page.waitForTimeout(400);
    await some(page);
    await some(page);
    await page.waitForTimeout(300);
    const p = estado.perf[0] || {};
    registra(estado.perf.length === 1 && p.page === 'event' && Math.abs(p.lcp - visto.lcp) <= 1 && p.fcp > 0 && p.fcp <= p.lcp && p.cls > 0.05 && p.inp >= 150 && p.inp < 1000 && p.nav.ttfb >= 0 && p.imgCount > 0 && p.vw === 390,
      'velocidade: LCP, INP, CLS e as fotos chegam com o que aconteceu, num envio só', { n: estado.perf.length, visto, p });
    registra(JSON.stringify(p.errs) === JSON.stringify([{ k: 'error', m: 'Uncaught Error: GET <url> falhou' }]), 'velocidade: os erros vão juntos, sem endereço e sem repetir', p.errs);
    await ctx.close();
  });

  // ---- 7b. Formulário de remoção: diálogo acessível -------------------------
  // Revisão de UI/UX de 30/11/2026: o foco não entrava no diálogo (o Tab seguia
  // pela página de trás), os campos não tinham rótulo ligado (o leitor de tela
  // lia só o placeholder), o erro não era anunciado e tocar fora apagava o
  // que a pessoa tinha digitado.
  await cenario('Formulário de remoção: diálogo acessível', async () => {
    const { ctx, page, estado } = await abre();
    const abrir = page.locator('[data-action="openRemModal"]').first();
    await abrir.scrollIntoViewIfNeeded();
    await abrir.click();
    await page.waitForTimeout(300);
    const foco = await page.evaluate(() => document.activeElement && document.activeElement.id);
    registra(foco === 'rem-titulo', 'remoção: ao abrir, o foco vai para o título do diálogo', foco);
    const nomes = await page.evaluate(() => ['rem-number', 'rem-url', 'rem-file', 'rem-motivo', 'rem-email', 'rem-phone', 'rem-message']
      .map(id => { const el = /** @type {HTMLInputElement} */ (document.getElementById(id)); return [id, el && el.labels ? el.labels.length : 0]; }));
    registra(nomes.every(([, n]) => n === 1), 'remoção: cada campo tem um <label for> (nome acessível que não é o placeholder)', nomes);
    const alerta = await page.evaluate(() => document.getElementById('rem-error')?.getAttribute('role'));
    registra(alerta === 'alert', 'remoção: a caixa de erro é anunciada (role=alert)', alerta);
    await page.fill('#rem-email', 'alguem@exemplo.com');
    await page.mouse.click(5, 5);
    await page.waitForTimeout(200);
    const aberto = await page.evaluate(() => document.getElementById('rem-modal')?.classList.contains('open'));
    registra(aberto === true, 'remoção: tocar fora não fecha (nem apaga) um formulário já preenchido', aberto);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const volta = await page.evaluate(() => ({ aberto: document.getElementById('rem-modal')?.classList.contains('open'), foco: document.activeElement && document.activeElement.getAttribute('data-action') }));
    registra(volta.aberto === false && volta.foco === 'openRemModal', 'remoção: Esc fecha e o foco volta ao link que abriu', volta);
    await abrir.click();
    await page.waitForTimeout(200);
    await page.fill('#rem-email', '');
    await page.mouse.click(5, 5);
    await page.waitForTimeout(200);
    const fechou = await page.evaluate(() => document.getElementById('rem-modal')?.classList.contains('open'));
    registra(fechou === false, 'remoção: com o formulário vazio, tocar fora fecha', fechou);
    registra(estado.erros.length === 0, 'remoção: sem erro de JS', estado.erros);
    await ctx.close();
  });

  // ---- 8. O veredito da CSP, de todas as páginas abertas -----------------------
  const acusadas = abertas.filter(a => a.csp.length);
  registra(abertas.length > 0 && acusadas.length === 0, `nenhuma mensagem de CSP no console, nas ${abertas.length} páginas abertas`, acusadas);

} catch (e) {
  registra(false, 'o roteiro parou no meio de um cenário', String(e instanceof Error ? e.message : e).split('\n')[0].slice(0, 300));
} finally {
  await browser.close();
}
fim();
