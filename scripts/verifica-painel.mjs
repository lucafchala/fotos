// Roteiro do PAINEL (/dashboard) num Chromium de verdade, logado, contra o
// Worker de verdade.
//
//   npm run verifica:painel
//   VERIFICA_PRINTS=/caminho npm run verifica:painel   # salva capturas de tela
//
// Não precisa do `wrangler dev`: sobe o `src/index.js` num servidor HTTP local
// (scripts/worker-local.mjs) com KV e Durable Objects em memória, semeados
// com eventos, categorias e pedidos de remoção. Turnstile e Resend são
// interceptados — nada sai da máquina.
//
// O roteiro é o "pronto quando" do #220, feito como o dono faria, em cada
// aparelho (iPhone, Android, computador):
//   entrar → criar um evento → editar e marcar entregue → ocultar pelo menu
//   "Mais ações" → resolver um pedido de remoção → trocar a senha (e entrar de
//   novo com ela) → "Sair dos outros aparelhos" (um segundo navegador logado
//   cai no login; este fica) → baixar o backup (no computador; a linha "Último
//   backup" passa a dizer hoje) → a sessão cair no meio de uma edição (e o
//   rascunho voltar) → excluir o evento de teste → o backup, com a sessão
//   caída, leva ao login. À parte, Contas: lançar doações e conferir por dia.
// E, no caminho, o que só um navegador mostra: a navegação no lugar certo
// (barra de baixo no celular, lateral no computador), nada vazando para o
// lado, alvos de toque de 44 px, campo que não dá zoom no iPhone, menu com
// teclado, nenhum erro de JS, nenhuma mensagem de CSP no console (a política
// estrita é a aplicada, #126: scripts/vigia-csp.mjs), e quais chaves do KV o
// fluxo gravou (docs/CUSTO.md).
//
// Cada cenário roda dentro de `cenario()`, que registra a exceção e segue com
// os outros. Dentro de um cenário, a exceção encerra os passos restantes dele.
//
// Precisa do gancho de `cloudflare:workers` (o script do package.json já
// passa): node --import ./scripts/node-com-workers.mjs scripts/verifica-painel.mjs

/* global document, window, getComputedStyle, navigator, location, localStorage, sessionStorage */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { abreNavegador, roteiro } from './roteiro.mjs';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { sobeWorker, entraNoPainel, SENHA_DE_TESTE } from './worker-local.mjs';
import { vigiaCsp, provaOVigia } from './vigia-csp.mjs';
import { verificaAxe } from './axe.mjs';
import { metricasDeExemplo } from '../src/previa.js';
import { hojeEmSaoPaulo } from '../src/datas.js';
import { d1Sqlite } from '../tests/helpers/d1.js';

const PRINTS = process.env.VERIFICA_PRINTS || '';
if (PRINTS) mkdirSync(PRINTS, { recursive: true });

const { registra, cenario, fim } = roteiro(import.meta.url);


// ---- A semente: um painel com cara de uso real -----------------------------
const lh = (/** @type {string} */ id) => `https://lh3.googleusercontent.com/d/${id}`;
/** @param {number} i @param {Record<string, any>} o */
const ev = (i, o) => ({
  id: 'ev' + i, slug: o.slug, title: o.title, status: o.status || 'entregue',
  driveUrl: `https://drive.google.com/drive/folders/PASTA_${String(i).padStart(10, '0')}`,
  driveUrlInstagram: '', projectUrl: '', photos: [lh(`FOTO_${i}_AAAAAAAAAA`)], thumbnailUrl: lh(`FOTO_${i}_AAAAAAAAAA`),
  galeriaCapitulos: !!o.capitulos,
  visible: o.visible !== false, comingSoon: !!o.comingSoon, pinned: !!o.pinned, accessType: o.access || 'public',
  category: o.cat || 'Formatura', date: o.date || '2026-09-20', promisedDate: o.prazo || '', eventCredits: '',
  longDescription: 'Descrição.', photosAlert: { active: false, addedAt: null, expiresAfterHours: 24 },
});
const EVENTOS = [
  ev(1, { slug: 'formatura-medicina-2026', title: 'Formatura Medicina 2026', pinned: true, capitulos: true, date: '2026-10-04' }),
  ev(2, { slug: 'casamento-ana-e-joao', title: 'Casamento Ana & João', cat: 'Casamento', access: 'family', date: '2026-09-27' }),
  ev(3, { slug: 'piauifut-2026', title: 'PiauiFut+ 2026', cat: 'Esporte', status: 'em-edicao', prazo: '2026-01-10', date: '2026-09-14' }),
  ev(4, { slug: 'baile-de-gala', title: 'Baile de Gala 3º Ano', comingSoon: true, status: 'em-revisao', prazo: '2099-11-02', date: '2026-11-02' }),
  ev(5, { slug: 'ensaio-externo', title: 'Ensaio Externo — Parque', visible: false, cat: 'Ensaio', access: 'private', date: '2026-08-30' }),
];
const agora = Date.now();
const PEDIDOS = [
  { id: 'a'.repeat(32), eventSlug: 'formatura-medicina-2026', eventTitle: 'Formatura Medicina 2026', method: 'number', value: 'Foto nº 12', email: 'pessoa@example.com', phone: '', message: 'Estou de olhos fechados.', fileName: null, fileBase64: null, resolved: false, createdAt: new Date(agora - 3600e3).toISOString(), emailStatus: 'sent', confirmEmailStatus: 'sent' },
  { id: 'b'.repeat(32), eventSlug: 'piauifut-2026', eventTitle: 'PiauiFut+ 2026', method: 'url', value: 'https://drive.google.com/file/d/XYZ/view', email: 'outra@example.com', phone: '', message: '', fileName: null, fileBase64: null, resolved: false, createdAt: new Date(agora - 86400e3).toISOString(), emailStatus: 'sent', confirmEmailStatus: 'sent' },
];
// Os dois formatos de pedido que produção tem logo depois do deploy da v2.0
// (#198): um ainda no array antigo `removal_requests` (até o primeiro cron
// migrar) e um já na chave própria `removal_request:<id>`. O painel lista os
// dois juntos, e resolver grava só a chave do pedido resolvido.
const SEMENTE = {
  events: JSON.stringify(EVENTOS),
  categories: JSON.stringify(['Formatura', 'Casamento', 'Esporte', 'Ensaio']),
  agenda: 'Agenda aberta para 2027',
  removal_requests: JSON.stringify([PEDIDOS[0]]),
  [`removal_request:${PEDIDOS[1].id}`]: JSON.stringify(PEDIDOS[1]),
};
const SENHA_NOVA = 'Outra-Senha-Forte-2027!';

// A série por dia das Métricas (v2, #215), sintética e DETERMINÍSTICA (o mesmo
// sorteio a cada execução, para as capturas compararem): 100 dias até hoje, um
// ritmo semanal (fim de semana movimenta mais) e um pico depois da data de
// cada evento. É a MESMA função da ação "Gerar métricas de exemplo" da prévia
// (src/previa.js) — uma regra, um lugar. O total `views:<slug>` leva também um
// histórico anterior à série (o que o KV contava antes do Durable Object), para
// o "Total desde o início" ser maior que a soma dos dias — como em produção.
function contadoresSinteticos() {
  const out = metricasDeExemplo(EVENTOS, hojeEmSaoPaulo(), 100);
  out['views:formatura-medicina-2026'] = (out['views:formatura-medicina-2026'] || 0) + 742;
  return out;
}
const CONTADORES = contadoresSinteticos();

// A pasta do Drive do projeto criado no roteiro, para "Escolher do Drive"
// (#217): oito fotos e um vídeo, que não pode aparecer como opção de capa. A
// pasta do projeto com capítulos tem três subpastas: sem elas a lista do QR vem
// vazia e o seletor de capítulo nunca é conferido.
const CAPITULOS = ['Abertura', 'Cerimonia', 'Festa'];
const PASTA_IG = 'PASTA_INSTAGRAM_1', IG_DA_ULTIMA = 'VERSAO_INSTAGRAM_D4';
/** @param {URL} url */
function driveFalso(url) {
  if (url.host === 'lh3.googleusercontent.com') return new Response(PIXEL, { headers: { 'Content-Type': 'image/png' } });
  if (url.host !== 'www.googleapis.com' || url.pathname !== '/drive/v3/files') return null;
  const q = url.searchParams.get('q') || '';
  // A pasta "Para o Instagram" da Formatura: a versão reduzida da foto por decidir, e outra.
  if (q.startsWith(`'${PASTA_IG}' in parents`)) return Response.json({ files: [[IG_DA_ULTIMA, 'FOTO_PEDIDO_D_04_lowres.jpg'], ['IG_DE_OUTRA_0001', 'FOTO_PEDIDO_D_05_lowres.jpg']].map(([id, name]) => ({ id, name, mimeType: 'image/jpeg', size: '500', imageMediaMetadata: { width: 1080, height: 1350 } })) });
  const subpastas = q.startsWith("'PASTA_0000000001' in parents")
    ? CAPITULOS.map(name => ({ id: `CAPITULO_${name.toUpperCase()}`, name, mimeType: 'application/vnd.google-apps.folder' })) : [];
  const files = q.includes("mimeType = 'application/vnd.google-apps.folder'") ? subpastas : [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `FOTO_DO_DRIVE_${i + 1}`, name: `${i + 1}.jpg`, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000 } })),
    { id: 'VIDEO_DO_DRIVE_1', name: '9.mp4', mimeType: 'video/mp4', size: '9000', videoMediaMetadata: { width: 1920, height: 1080, durationMillis: '5000' } },
  ];
  return Response.json({ files });
}

// O pixel que vale por toda capa do lh3 (vermelho — por isso as miniaturas das capturas são quadrados vermelhos).
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// Com a memória de páginas ligada, como para quem usa (o Playwright a desliga): é dela que
// o botão voltar tira a tela anterior depois de sair.
const browser = await abreNavegador({ ignoreDefaultArgs: ['--disable-back-forward-cache'] });
// O vigia de CSP enxerga e a política barra o que não tem nonce (scripts/vigia-csp.mjs).
await provaOVigia(browser, registra);

/**
 * Um contexto logado num Worker novo (cada aparelho com o seu: a troca de
 * senha de um não pode atrapalhar o outro).
 * @param {{ width: number, height: number }} viewport @param {number} dpr @param {boolean} toque
 */
async function abre(viewport, dpr, toque, semente = SEMENTE, env = {}) {
  const w = await sobeWorker({ kv: semente, contadores: CONTADORES, env: { GOOGLE_DRIVE_API_KEY: 'AIzaChaveDoRoteiro', ...env }, externo: driveFalso });
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: toque, isMobile: toque });
  const page = await ctx.newPage();
  const estado = { erros: /** @type {string[]} */ ([]), csp: /** @type {string[]} */ ([]) };
  page.on('pageerror', e => estado.erros.push(String(e)));
  vigiaCsp(page, estado.csp);
  // Miniaturas do lh3: um pixel basta (o painel não depende da imagem).
  await page.route(/^https:\/\/lh3\.googleusercontent\.com\//, r => r.fulfill({ contentType: 'image/png', body: PIXEL }));
  await entraNoPainel(page, w.url);
  return { w, ctx, page, estado };
}

/** Toque no celular, clique no computador. */
const aciona = async (/** @type {import('playwright-core').Locator} */ l, /** @type {boolean} */ toque) => (toque ? l.tap() : l.click());
const espera = (/** @type {import('playwright-core').Page} */ page, ms = 400) => page.waitForTimeout(ms);
/** @param {import('playwright-core').Page} page */
const aviso = async page => {
  await page.waitForSelector('#toast.show', { timeout: 6000 });
  return (await page.locator('#toast').textContent()) || '';
};
/**
 * O aviso da vez sai já, como se os 3 s dele tivessem passado — para o
 * próximo `aviso()` ler o aviso seguinte, e não este. (Esperar os 3 s a cada
 * passo era metade do tempo do roteiro.)
 * @param {import('playwright-core').Page} page
 */
const someAviso = page => page.evaluate(() => {
  const t = /** @type {HTMLElement & { _t?: number }} */ (document.getElementById('toast'));
  clearTimeout(t._t);
  t.classList.remove('show');
});
/**
 * Percorre pelo Tab, como quem usa teclado, tudo que recebe foco dentro de
 * `escopo`, a partir de `inicio`, e devolve as paradas sem contorno de foco à
 * vista ou com o contorno cortado por alguma caixa em volta (overflow).
 * @param {import('playwright-core').Page} page @param {string} escopo @param {string} inicio
 */
async function varreFoco(page, escopo, inicio) {
  await page.focus(inicio);
  /** @type {string[]} */
  const semAnel = [];
  /** @type {Set<string>} */
  const vistos = new Set();
  let anterior = '';
  for (let n = 0; n < 160; n++) {
    const r = await page.evaluate(sel => {
      const el = /** @type {HTMLInputElement} */ (document.activeElement);
      if (!el || !el.closest(sel)) return { fim: true };
      // A posição no escopo identifica a parada (botões sem id se repetem).
      const chave = String([...document.querySelectorAll(sel + ' *')].indexOf(el));
      const nome = el.id || el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 24) || el.tagName;
      // Quem desenha o contorno, e à vista: o próprio elemento; o trilho ao
      // lado (o toggle, cujo checkbox é invisível); ou a caixa em volta
      // (:focus-within — o campo da URL).
      const aVista = (/** @type {Element} */ e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(e).opacity !== '0'; };
      const anelDe = (/** @type {Element} */ e) => {
        const ee = getComputedStyle(e);
        if (ee.outlineStyle !== 'none') return parseFloat(ee.outlineOffset) + parseFloat(ee.outlineWidth);
        const sombra = ee.boxShadow.match(/0px 0px 0px (\d+(?:\.\d+)?)px/);
        return sombra ? parseFloat(sombra[1]) : -1;
      };
      /** @type {Element | null} */
      let dono = aVista(el) && anelDe(el) >= 0 ? el : null;
      for (let i = el.nextElementSibling; !dono && i; i = i.nextElementSibling) if (aVista(i) && anelDe(i) >= 0) dono = i;
      for (let a = el.parentElement; !dono && a; a = a.parentElement) if (anelDe(a) >= 0) dono = a;
      if (!dono) return { chave, erro: nome + ': sem contorno à vista' };
      const folga = anelDe(dono);
      const c = dono.getBoundingClientRect();
      const anel = { l: c.left - folga, t: c.top - folga, r: c.right + folga, b: c.bottom + folga };
      for (let a = dono.parentElement; a && a !== document.body; a = a.parentElement) {
        const ea = getComputedStyle(a);
        if (ea.overflowX === 'visible' && ea.overflowY === 'visible') continue;
        const ca = a.getBoundingClientRect();
        const x0 = ca.left + parseFloat(ea.borderLeftWidth), y0 = ca.top + parseFloat(ea.borderTopWidth);
        // Rolagem vertical traz o anel de cima e de baixo para a vista; o
        // corte de lado, e o de cima e de baixo numa caixa que não rola na
        // vertical, ficam.
        const rolaY = ea.overflowY === 'auto' || ea.overflowY === 'scroll';
        const corta = anel.l < x0 - 0.5 || anel.r > x0 + a.clientWidth + 0.5
          || ((!rolaY || a.scrollHeight <= a.clientHeight + 1) && (anel.t < y0 - 0.5 || anel.b > y0 + a.clientHeight + 0.5));
        if (corta) return { chave, erro: nome + ': contorno cortado por .' + (a.className || a.tagName) };
      }
      return { chave };
    }, escopo);
    // A data tem várias paradas (dia, mês, ano, calendário) no mesmo campo;
    // só voltar a uma parada já vista, depois de outra, é a volta.
    if (r.fim || (r.chave && r.chave !== anterior && vistos.has(r.chave))) break;
    if (r.chave && r.chave !== anterior) { vistos.add(r.chave); if (r.erro) semAnel.push(r.erro); }
    anterior = r.chave || '';
    await page.keyboard.press('Tab');
  }
  await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).blur());
  return { semAnel, paradas: vistos.size };
}
/**
 * Alvos de toque à vista, dentro de `escopo`, com menos de 44 px de altura:
 * botões, links de ação, campos (menos caixas de seleção) e seletores.
 * @param {import('playwright-core').Page} page @param {string} escopo
 */
const alvosPequenos = (page, escopo) => page.evaluate(sel => {
  const vis = (/** @type {Element} */ e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return [...document.querySelectorAll(sel.split(',').map(x => x.trim()).flatMap(x => [x + ' button', x + ' a.act', x + ' input:not([type=checkbox]):not([type=hidden])', x + ' select', x + ' summary']).join(', '))]
    .filter(vis).map(e => ({ t: (e.textContent || e.getAttribute('aria-label') || e.id || '').trim().slice(0, 24), h: Math.round(e.getBoundingClientRect().height) }))
    .filter(x => x.h < 44);
}, escopo);
/** @param {import('playwright-core').Page} page @param {string} nome */
/** Mostra todos os painéis da folha de edição (e abre os "Avançado") para medir
 * ou percorrer tudo de uma vez; devolve o que restaura o estado de antes.
 * @param {import('playwright-core').Page} page */
const mostraTodasAsAbas = async page => {
  const antes = await page.$$eval('#overlay .bloco-form, #overlay details.avancado', es => es.map(e => {
    if (e.tagName === 'DETAILS') { const era = /** @type {HTMLDetailsElement} */ (e).open; /** @type {HTMLDetailsElement} */ (e).open = true; return era; }
    const era = e.hasAttribute('hidden'); e.removeAttribute('hidden'); return era;
  }));
  return () => page.$$eval('#overlay .bloco-form, #overlay details.avancado', (es, a) => es.forEach((e, i) => {
    if (e.tagName === 'DETAILS') /** @type {HTMLDetailsElement} */ (e).open = a[i];
    else if (a[i]) e.setAttribute('hidden', '');
  }), antes);
};
const print = async (page, nome) => { if (PRINTS) await page.screenshot({ path: join(PRINTS, `painel-${nome}.png`), fullPage: false }); };

for (const [rotulo, viewport, dpr, toque] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true],
  ['Android 360@2', { width: 360, height: 780 }, 2, true],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false],
])) {
  const id = rotulo.split(' ')[0].toLowerCase();
  await cenario(rotulo, async () => {
    const { w, ctx, page, estado } = await abre(viewport, dpr, toque);
    try {
      // ---- 1. A casa no lugar certo ---------------------------------------
      const nav = await page.locator('nav.nav').boundingBox();
      if (toque) {
        registra(!!nav && Math.abs((nav.y + nav.height) - viewport.height) <= 2 && nav.width >= viewport.width - 1,
          `${rotulo}: a navegação é a barra de baixo, de ponta a ponta`, nav);
      } else {
        registra(!!nav && nav.x < 40 && nav.height > 150, `${rotulo}: a navegação é a barra lateral`, nav);
      }
      // O atributo hidden esconde de verdade: uma classe com display (o selo
      // de Pedidos é inline-flex, o resumo das Métricas é grid) vencia o
      // [hidden] do navegador — com zero pendentes, um círculo vermelho vazio.
      const aparecendo = await page.evaluate(() => [...document.querySelectorAll('[hidden]')]
        .filter(e => getComputedStyle(e).display !== 'none').map(e => e.id || e.className));
      registra(aparecendo.length === 0, `${rotulo}: todo elemento com hidden está mesmo escondido`, aparecendo);
      // Vazar para o lado, seção por seção. Compara com a largura do APARELHO,
      // não com window.innerWidth: num celular, conteúdo largo demais faz o
      // navegador alargar a "janela de layout" e afastar a página (zoom para
      // fora) — e aí innerWidth cresce junto e a conta dá zero. Foi assim que
      // um bloco de Ajustes 25 px largo demais passou da primeira vez.
      /** @type {string[]} */
      const vazam = [];
      for (const aba of ['events', 'requests', 'metrics', 'contas', 'settings']) {
        await page.evaluate(a => /** @type {HTMLElement} */ (document.querySelector('nav.nav [data-tab="' + a + '"]')).click(), aba);
        await espera(page, 350);
        const m = await page.evaluate(() => ({ sw: document.scrollingElement ? document.scrollingElement.scrollWidth : 0, escala: window.visualViewport ? window.visualViewport.scale : 1 }));
        if (m.sw > viewport.width || m.escala < 0.99) vazam.push(`${aba}: ${m.sw}px, escala ${m.escala}`);
      }
      await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('nav.nav [data-tab="events"]')).click());
      await espera(page, 300);
      registra(vazam.length === 0, `${rotulo}: nada vaza para o lado, em nenhuma seção (página na escala 1)`, vazam);
      if (toque) {
        const pequenos = await alvosPequenos(page, '#tab-events, nav.nav');
        registra(pequenos.length === 0, `${rotulo}: todo alvo de toque da lista tem pelo menos 44 px`, pequenos.slice(0, 5));
        // Com "Selecionar vários" ligado, a caixa de cada card tem 17 px, mas o
        // alvo de toque é o rótulo em volta dela. Liga-se só para medir e
        // desliga-se logo depois: o resto do roteiro vê a lista como antes.
        await aciona(page.locator('#mass-toggle'), toque);
        await espera(page, 300);
        const selecao = await page.evaluate(() => {
          const vis = (/** @type {Element} */ e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          const tam = (/** @type {Element} */ e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
          const caixas = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('#evt-list .evt-check-alvo')]).filter(vis);
          const todos = /** @type {HTMLElement | null} */ (document.querySelector('label.mass-selall'));
          const pequenos = caixas.filter(e => tam(e).w < 44 || tam(e).h < 44)
            .map(e => ({ caixa: (e.querySelector('input')?.getAttribute('aria-label') || '').slice(0, 40), ...tam(e) }));
          // O canto de cima à esquerda do primeiro card, 3 px para dentro: fora
          // dos 17 px da caixa, mas dentro do rótulo de 44 px.
          const y = window.scrollY;
          const primeiro = caixas[0];
          let tocado = 'nada';
          if (primeiro) {
            primeiro.scrollIntoView({ block: 'center' });
            const r = primeiro.getBoundingClientRect();
            const ali = document.elementFromPoint(r.left + 3, r.top + 3);
            tocado = ali ? (ali === primeiro || primeiro.contains(ali) ? 'rótulo' : ali.tagName + '.' + ali.className) : 'nada';
          }
          window.scrollTo(0, y);
          return { caixas: caixas.length, pequenos, todos: todos ? tam(todos).h : 0, tocado };
        });
        registra(selecao.caixas === EVENTOS.length && selecao.pequenos.length === 0 && selecao.todos >= 44,
          `${rotulo}: no modo "Selecionar vários", cada caixa de seleção recebe o toque em pelo menos 44 × 44, e o "Todos" tem 44 px de altura`,
          { caixas: selecao.caixas, pequenos: selecao.pequenos, todos: selecao.todos });
        registra(selecao.tocado === 'rótulo', `${rotulo}: o toque 3 px dentro do canto de cima de uma caixa (fora dos 17 px dela) cai no rótulo`, selecao.tocado);
        // A barra com o modo ligado: nada dela passa da largura do APARELHO (os
        // pares select + botão empilham). Compara com viewport.width, não com
        // innerWidth — ver a nota do vazamento, mais acima.
        const barra = await page.evaluate(largura => {
          const b = /** @type {HTMLElement} */ (document.getElementById('mass-bar'));
          const direitas = [b, ...b.querySelectorAll('*')].map(e => e.getBoundingClientRect().right);
          return { sobra: b.scrollWidth - b.clientWidth, maiorDireita: Math.round(Math.max(...direitas) * 10) / 10, largura };
        }, viewport.width);
        registra(barra.sobra <= 1 && barra.maiorDireita <= viewport.width + 0.5,
          `${rotulo}: com "Selecionar vários" ligado, a barra cabe no aparelho (nada passa da borda)`, barra);
        await aciona(page.locator('#mass-toggle'), toque);
        await espera(page, 300);
        const fonte = await page.evaluate(() => parseFloat(getComputedStyle(/** @type {Element} */ (document.getElementById('evt-search'))).fontSize));
        registra(fonte >= 16, `${rotulo}: campo com letra de 16 px (o iPhone não dá zoom ao tocar)`, { fonte });
      }
      const cards = await page.locator('#evt-list .evt-item').count();
      registra(cards === EVENTOS.length, `${rotulo}: a lista mostra os ${EVENTOS.length} eventos`, cards);
      // Os filtros e a conta: a conta é a da lista que aparece (com categoria,
      // "Todos" contava o site inteiro), no singular quando é um ("1 evento
      // ativos" era o texto), e a lista vazia diz a combinação de filtros.
      const conta = async () => ((await page.locator('#evt-count').textContent()) || '').trim();
      await aciona(page.locator('#status-filter [data-valor="ativos"]'), toque);
      const ativos = await conta();
      await page.selectOption('#category-filter', 'Casamento');
      const umAtivo = await conta();
      await aciona(page.locator('#status-filter [data-valor="todos"]'), toque);
      const daCategoria = { conta: await conta(), cards: await page.locator('#evt-list .evt-item').count() };
      await aciona(page.locator('#status-filter [data-valor="em-edicao"]'), toque);
      const vazia = ((await page.locator('#evt-list .empty').textContent()) || '').trim();
      await page.selectOption('#category-filter', '');
      await aciona(page.locator('#status-filter [data-valor="todos"]'), toque);
      const deVolta = await conta();
      registra(ativos === `${EVENTOS.length} projetos ativos` && umAtivo === '1 projeto ativo' && daCategoria.conta === '1 projeto' && daCategoria.cards === 1
        && vazia === 'Nenhum projeto com status "Em edição" na categoria "Casamento".' && deVolta === `${EVENTOS.length} projetos`,
      `${rotulo}: filtros: a conta é a da lista, no singular quando é um, e a lista vazia diz a combinação`, { ativos, umAtivo, daCategoria, vazia, deVolta });
      if (!toque) {
        // Campo em foco ganha o contorno de 2 px, como botões e links — antes só
        // a borda escurecia (#222 → #3a3a3a: 1,7:1 sobre o fundo).
        const anel = (/** @type {string} */ sel) => page.$eval(sel, el => { const e = getComputedStyle(el); return e.outlineStyle + ' ' + e.outlineWidth + ' ' + e.outlineColor; });
        await page.focus('#evt-search');
        const naBusca = await anel('#evt-search');
        await page.keyboard.press('Tab');
        const naCategoria = await anel('#category-filter');
        await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).blur());
        registra(naBusca === 'solid 2px rgb(192, 160, 96)' && naCategoria === 'solid 2px rgb(192, 160, 96)',
          `${rotulo}: campo em foco ganha o contorno de 2 px (busca e categoria)`, { naBusca, naCategoria });
        const lista = await varreFoco(page, '#tab-events', '#evt-search');
        registra(lista.semAnel.length === 0 && lista.paradas > 15, `${rotulo}: no Tab, toda parada da lista mostra o contorno de foco, sem corte (${lista.paradas} paradas)`, lista.semAnel);
        // A seleção é só do que está à vista: "Todos" marca os cinco, e o filtro
        // "Em edição" (um card) deixa a conta em 1, não em 5 (§4.4). Depois, o
        // filtro volta e o modo se desliga: o resto do roteiro vê a lista como antes.
        await aciona(page.locator('#mass-toggle'), toque);
        await espera(page, 200);
        await page.check('#mass-selall');
        const todosMarcados = ((await page.locator('#mass-count').textContent()) || '').trim();
        // O "Todos" acompanha as caixas: desmarcar uma o desmarca, e remarcá-la
        // o marca de novo — sem esperar o próximo redesenho da lista.
        const primeiraCaixa = page.locator('#evt-list .evt-check').first();
        await primeiraCaixa.uncheck();
        const todosAposDesmarcar = await page.isChecked('#mass-selall');
        await primeiraCaixa.check();
        const todosAposRemarcar = await page.isChecked('#mass-selall');
        registra(!todosAposDesmarcar && todosAposRemarcar,
          `${rotulo}: o "Todos" acompanha as caixas: desmarcar uma o desmarca, remarcar o marca`, { todosAposDesmarcar, todosAposRemarcar });
        await aciona(page.locator('#status-filter [data-valor="em-edicao"]'), toque);
        const visiveisMarcados = await page.locator('#evt-list .evt-check:checked').count();
        const contagemFiltrada = ((await page.locator('#mass-count').textContent()) || '').trim();
        await aciona(page.locator('#status-filter [data-valor="todos"]'), toque);
        await aciona(page.locator('#mass-toggle'), toque);
        registra(todosMarcados === `${EVENTOS.length} selecionados` && visiveisMarcados === 1 && contagemFiltrada === '1 selecionado',
          `${rotulo}: a seleção só tem o que está à vista: filtrar tira da conta o que saiu da lista`, { todosMarcados, visiveisMarcados, contagemFiltrada });
      }
      const selos = await page.locator('#evt-ev3 .status-badge').allTextContents();
      registra(selos.join('|') === 'Em edição|Atrasado', `${rotulo}: o card escreve o estado (status, atrasado)`, selos);
      registra(/prazo 10\/01/.test((await page.locator('#evt-ev3 .evt-meta').textContent()) || ''), `${rotulo}: o card mostra o prazo de quem não entregou`, '');
      await print(page, `${id}-eventos`);

      // ---- 2. Criar um evento ---------------------------------------------
      /** A página atrás de um diálogo: `inert` (nem foco nem leitor de tela chegam lá). */
      const inerte = () => page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('app')).inert);
      await aciona(page.locator('#tab-events button.btn-add'), toque);
      await page.waitForSelector('#overlay.open');
      registra(await inerte(), `${rotulo}: com a folha do formulário aberta, a página atrás fica inert`, '');
      // A URL ganha o foco 100 ms depois de a folha abrir — mas não pode
      // tirá-lo de quem já está num campo (o roteiro, rápido, perdia o texto
      // do Drive para a URL de vez em quando: "URL inválida").
      await page.focus('#f-title');
      await espera(page, 250);
      const focoFicou = await page.evaluate(() => document.activeElement && document.activeElement.id);
      registra(focoFicou === 'f-title', `${rotulo}: a folha nova não tira o foco de quem já está num campo`, focoFicou);
      await page.fill('#f-slug', 'teste-do-roteiro');
      // Só a URL digitada já é alteração: fechar pergunta antes de descartar
      // (o slug não entrava na conta do "sujo").
      await aciona(page.locator('#overlay button.btn-secondary[data-onclick="closeForm"]'), toque);
      const perguntouSlug = await page.waitForSelector('.confirm-cancel', { timeout: 3000 }).then(() => true, () => false);
      if (perguntouSlug) await aciona(page.locator('.confirm-cancel'), toque);
      registra(perguntouSlug && (await page.locator('#overlay.open').count()) === 1, `${rotulo}: evento novo com só a URL: fechar pergunta antes de descartar`, { perguntouSlug });
      await page.fill('#f-title', 'Teste do roteiro');
      // A tela de edição tem abas: o Drive mora em Fotos, e só uma aba aparece por vez.
      await aciona(page.locator('#ftab-fotos'), toque);
      await page.fill('#f-drive', 'https://drive.google.com/drive/folders/PASTA_TESTE_0001');
      const abas = await page.evaluate(() => ({
        sel: [...document.querySelectorAll('#bf-abas [aria-selected="true"]')].map(t => t.id),
        visiveis: [...document.querySelectorAll('#overlay .bloco-form')].filter(p => !p.hasAttribute('hidden')).map(p => p.id),
        n: document.querySelectorAll('#bf-abas [role="tab"]').length,
      }));
      registra(abas.sel.join() === 'ftab-fotos' && abas.visiveis.join() === 'bf-fotos' && abas.n === 8,
        `${rotulo}: a tela de edição tem 8 abas e mostra só o painel da aba escolhida`, abas);
      // "Prazo e status" mora na aba Básico.
      await aciona(page.locator('#ftab-basico'), toque);
      await espera(page, 300);
      registra(await page.locator('#bf-producao #f-status').isVisible(), `${rotulo}: Prazo e status aparece na aba Básico`, '');
      // Teclado nas abas: seta para a direita vai para a próxima.
      if (!toque) {
        await page.focus('#ftab-basico');
        await page.keyboard.press('ArrowRight');
        const aposSeta = await page.evaluate(() => ({ foco: document.activeElement && document.activeElement.id, sel: document.querySelector('#bf-abas [aria-selected="true"]')?.id }));
        registra(aposSeta.foco === 'ftab-fotos' && aposSeta.sel === 'ftab-fotos', `${rotulo}: seta para a direita passa para a aba seguinte`, aposSeta);
        await aciona(page.locator('#ftab-basico'), toque);
      }
      if (toque) {
        // Com todas as abas à vista (e os "Avançado" abertos), mede-se tudo de uma vez.
        const restaura0 = await mostraTodasAsAbas(page);
        const naFolha = await alvosPequenos(page, '#overlay');
        // Os toggles medem-se com os blocos ainda abertos. O trilho tem 26 px e
        // fica no meio do rótulo de 44 px: a faixa de cima é só do rótulo.
        const toggles = await page.evaluate(() => {
          const vis = (/** @type {Element} */ e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          const tam = (/** @type {Element} */ e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
          const lista = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('#overlay label.toggle')]).filter(vis);
          const pequenos = lista.filter(e => tam(e).w < 44 || tam(e).h < 44)
            .map(e => ({ campo: e.querySelector('input')?.id || '', ...tam(e) }));
          const corpo = /** @type {HTMLElement | null} */ (document.querySelector('#overlay .sheet-body'));
          const rolagem = corpo ? corpo.scrollTop : 0;
          const primeiro = lista[0];
          let tocado = 'nada';
          if (primeiro) {
            primeiro.scrollIntoView({ block: 'center' });
            const r = primeiro.getBoundingClientRect();
            const ali = document.elementFromPoint(r.left + r.width / 2, r.top + 3);
            tocado = ali ? (ali === primeiro || primeiro.contains(ali) ? 'rótulo' : ali.tagName + '.' + ali.className) : 'nada';
          }
          if (corpo) corpo.scrollTop = rolagem;
          return { n: lista.length, pequenos, tocado };
        });
        await restaura0();
        registra(toggles.n > 0 && toggles.pequenos.length === 0, `${rotulo}: os toggles da folha recebem o toque em pelo menos 44 × 44`, toggles.pequenos.length ? toggles.pequenos : { toggles: toggles.n });
        registra(toggles.tocado === 'rótulo', `${rotulo}: o toque 3 px abaixo da borda de cima do primeiro toggle cai nele`, toggles.tocado);
        registra(naFolha.length === 0, `${rotulo}: todo alvo de toque da folha do formulário tem pelo menos 44 px`, naFolha.slice(0, 6));
      }
      if (!toque) {
        // A folha inteira percorrida pelo Tab, como faz quem usa teclado (o da
        // URL do projeto ficava cortado pela caixa do prefixo; os chips dos
        // atalhos, pela faixa que rola; os toggles não mostravam nada).
        const restaura1 = await mostraTodasAsAbas(page);
        const folha = await varreFoco(page, '#overlay', '#f-slug');
        await restaura1();
        registra(folha.semAnel.length === 0 && folha.paradas > 30, `${rotulo}: no Tab, toda parada da folha (campos, toggles, botões, blocos) mostra o contorno de foco, sem corte (${folha.paradas} paradas)`, folha.semAnel);
      }
      await page.selectOption('#f-status', 'em-edicao');
      if (PRINTS) await print(page, `${id}-formulario`);
      if (PRINTS) {
        for (const aba of ['acesso', 'pagos']) {
          await page.evaluate((alvo) => /** @type {any} */ (window).irParaBloco('bf-' + alvo, true), aba);
          await espera(page, 150);
          await print(page, `${id}-edicao-${aba}`);
        }
        await page.evaluate(() => /** @type {any} */ (window).irParaBloco('bf-basico', true));
      }
      await aciona(page.locator('#submit-btn'), toque);
      const msgCriou = await aviso(page);
      registra(/adicionado/i.test(msgCriou), `${rotulo}: criar um evento`, msgCriou);
      registra(/O site mostra em até 1 min/.test(msgCriou), `${rotulo}: o aviso de criar diz quando o site mostra a mudança`, msgCriou);
      await page.waitForSelector('#overlay.open', { state: 'hidden' });
      registra(!(await inerte()), `${rotulo}: fechada a folha, a página volta a responder`, '');
      const novo = page.locator('#evt-list .evt-item', { hasText: 'Teste do roteiro' });
      registra((await novo.count()) === 1 && /Em edição/.test((await novo.locator('.evt-selos').textContent()) || ''), `${rotulo}: o evento novo aparece, "Em edição"`, '');

      // ---- 3. Editar e marcar entregue ------------------------------------
      await someAviso(page);
      await aciona(novo.locator('[data-action="edit"]'), toque);
      await page.waitForSelector('#overlay.open');
      const resumo = (await page.locator('[data-resumo="bf-producao"]').textContent()) || '';
      registra(/Em edição/.test(resumo), `${rotulo}: bloco recolhido mostra o resumo ("${resumo}")`, resumo);
      // Colar e remover fotos são cliques, não digitação: o resumo do bloco
      // ("2 capas") tem de acompanhar. Tira as duas no fim — nada é salvo.
      const resumoFotos = async () => ((await page.locator('[data-resumo="bf-fotos"]').textContent()) || '').trim();
      await aciona(page.locator('#ftab-fotos'), toque);
      await aciona(page.locator('#btn-paste-photos'), toque);
      await page.fill('#paste-photos-input', 'https://lh3.googleusercontent.com/d/FOTO_COLADA_1\nhttps://lh3.googleusercontent.com/d/FOTO_COLADA_2');
      await aciona(page.locator('[data-onclick="commitPastePhotos"]'), toque);
      const comDuas = await resumoFotos();
      await aciona(page.locator('#photo-list [data-action="removePhoto"]').first(), toque);
      const comUma = await resumoFotos();
      await aciona(page.locator('#photo-list [data-action="removePhoto"]').first(), toque);
      registra(/2 capas$/.test(comDuas) && /1 capa$/.test(comUma), `${rotulo}: colar e remover fotos atualiza o resumo do bloco`, { comDuas, comUma });
      // "Escolher do Drive" (#217): marca duas, uma delas desmarcada e trocada,
      // e o campo recebe o mesmo endereço que um link colado receberia.
      await aciona(page.locator('#btn-drive-photos'), toque);
      await page.waitForSelector('.ed-foto', { timeout: 8000 });
      await espera(page, 400);
      const janela = await page.evaluate(() => {
        const fs = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.ed-foto')]);
        const folha = /** @type {HTMLElement} */ (document.querySelector('.ed-sheet')).getBoundingClientRect();
        return {
          n: fs.length, vazias: fs.filter(f => !(/** @type {HTMLImageElement} */ (f.querySelector('img')).naturalWidth)).length,
          menor: Math.min(...fs.map(f => Math.round(Math.min(f.getBoundingClientRect().width, f.getBoundingClientRect().height)))),
          cabe: folha.left >= 0 && folha.right <= window.innerWidth && folha.top >= 0 && folha.bottom <= window.innerHeight,
          usar: /** @type {HTMLButtonElement} */ (document.querySelector('.ed-sheet .confirm-ok')).disabled,
        };
      });
      registra(janela.n === 8 && janela.vazias === 0 && janela.menor >= 44 && janela.cabe && janela.usar,
        `${rotulo}: "Escolher do Drive" mostra as 8 fotos (sem o vídeo), todas carregadas, e cabe na tela`, janela);
      await print(page, `${id}-escolher-do-drive`);
      await aciona(page.locator('.ed-foto').nth(2), toque);
      await aciona(page.locator('.ed-foto').nth(0), toque);
      await aciona(page.locator('.ed-foto').nth(2), toque);
      await aciona(page.locator('.ed-foto').nth(4), toque);
      const marcadas = await page.$$eval('.ed-foto[aria-pressed="true"]', es => es.map(e => /** @type {HTMLElement} */ (e).dataset.n + ':' + /** @type {HTMLElement} */ (e).dataset.id));
      await aciona(page.locator('.ed-sheet .confirm-ok'), toque);
      const doDrive = await page.$$eval('#photo-list [data-photo-input]', es => es.map(e => /** @type {HTMLInputElement} */ (e).value));
      registra(marcadas.join() === '1:FOTO_DO_DRIVE_1,2:FOTO_DO_DRIVE_5' && doDrive.join() === [lh('FOTO_DO_DRIVE_1'), lh('FOTO_DO_DRIVE_5')].join() && /2 capas$/.test(await resumoFotos()),
        `${rotulo}: marcar, desmarcar e usar põe as fotos escolhidas nos campos, na ordem`, { marcadas, doDrive });
      await aciona(page.locator('#btn-drive-photos'), toque);
      await page.waitForSelector('.ed-foto:disabled', { timeout: 8000 });
      const jaCapa = await page.locator('.ed-foto:disabled').count();
      await page.keyboard.press('Escape');
      const focoVoltou = await page.evaluate(() => !document.querySelector('.ed-sheet') && document.activeElement?.id === 'btn-drive-photos' && !document.getElementById('overlay')?.inert);
      registra(jaCapa === 2 && focoVoltou, `${rotulo}: o que já é capa não se escolhe de novo, e Esc fecha só a janela, com o foco de volta`, { jaCapa, focoVoltou });
      await aciona(page.locator('#photo-list [data-action="removePhoto"]').first(), toque);
      await aciona(page.locator('#photo-list [data-action="removePhoto"]').first(), toque);
      await someAviso(page); // o "2 foto(s) adicionada(s)." do colar não pode ser lido como o do salvar
      await aciona(page.locator('#ftab-basico'), toque);
      await espera(page, 400);
      await page.selectOption('#f-status', 'entregue');
      await aciona(page.locator('#submit-btn'), toque);
      const msgEditou = await aviso(page);
      registra(/atualizado/i.test(msgEditou), `${rotulo}: editar e marcar entregue`, msgEditou);
      registra(/O site mostra em até 1 min/.test(msgEditou), `${rotulo}: o aviso de editar diz quando o site mostra a mudança`, msgEditou);
      await page.waitForSelector('#overlay.open', { state: 'hidden' });
      registra(/Entregue/.test((await novo.locator('.evt-selos').textContent()) || ''), `${rotulo}: o card passa a dizer "Entregue"`, '');

      // "Novas fotos": ligar marca a hora; religar REINICIA o contador, como a
      // dica do campo promete (mesmo sem salvar o "desligado" no meio); salvar
      // sem mexer mantém a hora. Lido do KV do worker-local, que é o que vale.
      const avisoSalvo = () => (JSON.parse(w.kv.get('events') || '[]').find((/** @type {any} */ e) => e.slug === 'teste-do-roteiro') || {}).photosAlert || {};
      const clicaAviso = () => page.locator('#f-alert-active').evaluate(el => /** @type {HTMLInputElement} */ (el).click());
      /** @param {() => Promise<unknown>} mexe */
      const salvaAviso = async mexe => {
        await someAviso(page);
        await aciona(novo.locator('[data-action="edit"]'), toque);
        await page.waitForSelector('#overlay.open');
        await aciona(page.locator('#ftab-pagina'), toque);
        await espera(page, 300);
        await mexe();
        await aciona(page.locator('#submit-btn'), toque);
        await page.waitForSelector('#overlay.open', { state: 'hidden' });
      };
      await salvaAviso(clicaAviso);
      const ligado = avisoSalvo();
      await salvaAviso(async () => { await clicaAviso(); await clicaAviso(); });
      const religado = avisoSalvo();
      await salvaAviso(async () => {});
      const intocado = avisoSalvo();
      registra(ligado.active === true && !!ligado.addedAt && religado.active === true && religado.addedAt !== ligado.addedAt && intocado.addedAt === religado.addedAt,
        `${rotulo}: "Novas fotos": religar reinicia o contador; salvar sem mexer, não`, { ligado: ligado.addedAt, religado: religado.addedAt, intocado: intocado.addedAt });

      // Texto alternativo por foto: uma linha por foto, aparado, linha vazia
      // mantida (= usa o título); o que foi salvo volta ao reabrir o formulário.
      await salvaAviso(async () => { await aciona(page.locator('#ftab-fotos'), toque); await page.fill('#f-photo-alts', '  Noiva sorrindo \n\nBolo de três andares'); });
      const altsSalvos = (JSON.parse(w.kv.get('events') || '[]').find((/** @type {any} */ e) => e.slug === 'teste-do-roteiro') || {}).photoAlts;
      await someAviso(page);
      await aciona(novo.locator('[data-action="edit"]'), toque);
      await page.waitForSelector('#overlay.open');
      const altsNoCampo = await page.inputValue('#f-photo-alts');
      await aciona(page.locator('#overlay button.btn-secondary[data-onclick="closeForm"]'), toque);
      await page.waitForSelector('#overlay.open', { state: 'hidden' });
      registra(JSON.stringify(altsSalvos) === JSON.stringify(['Noiva sorrindo', '', 'Bolo de três andares']) && altsNoCampo === 'Noiva sorrindo\n\nBolo de três andares',
        `${rotulo}: descrição das fotos: salva uma por linha (aparada) e volta ao reabrir`, { altsSalvos, altsNoCampo });

      // ---- 4. Menu "Mais ações": ocultar ----------------------------------
      await someAviso(page);
      const mais = novo.locator('[data-action="menu"]');
      await aciona(mais, toque);
      const menu = novo.locator('.menu');
      registra(await menu.isVisible() && (await mais.getAttribute('aria-expanded')) === 'true', `${rotulo}: "⋯" abre o menu`, '');
      if (toque) {
        const caixa = await menu.boundingBox();
        // Itens de 48 px na folha (a regra de toque, que vem depois no CSS, os
        // baixava para 44).
        const itens = await menu.locator('.menu-item').evaluateAll(es => es.map(e => Math.round(e.getBoundingClientRect().height)));
        registra(!!caixa && caixa.y + caixa.height > viewport.height * 0.6 && itens.length > 0 && itens.every(h => h >= 48),
          `${rotulo}: no celular o menu é uma folha embaixo, ao alcance do polegar, com itens de 48 px`, { caixa, itens });
        if (PRINTS) await print(page, `${id}-menu`);
      } else {
        // Teclado: o foco entra no primeiro item; seta desce; Esc fecha e devolve.
        const primeiro = await page.evaluate(() => document.activeElement && document.activeElement.textContent);
        await page.keyboard.press('ArrowDown');
        const segundo = await page.evaluate(() => document.activeElement && document.activeElement.textContent);
        await page.keyboard.press('Escape');
        const fechou = await menu.isHidden();
        const voltou = await page.evaluate(() => !!document.activeElement && document.activeElement.getAttribute('data-action') === 'menu');
        registra(/Destacar/.test(primeiro || '') && /Ocultar/.test(segundo || '') && fechou && voltou,
          `${rotulo}: menu no teclado (foco no 1º item, seta, Esc devolve o foco)`, { primeiro, segundo, fechou, voltou });
        if (PRINTS) { await mais.click(); await espera(page, 200); await print(page, `${id}-menu`); }
        if (await menu.isHidden()) await mais.click();
      }
      // Outro aparelho edita o evento depois que esta página abriu (direto no
      // KV): o "Ocultar" manda só `visible`, e a edição de lá fica.
      const evs = JSON.parse(w.kv.get('events') || '[]');
      evs.find((/** @type {any} */ e) => e.slug === 'teste-do-roteiro').eventCredits = 'Editado em outro aparelho';
      w.kv.set('events', JSON.stringify(evs));
      await aciona(novo.locator('[data-action="vis"]'), toque);
      const msgOcultou = await aviso(page);
      const oculto = JSON.parse(w.kv.get('events') || '[]').find((/** @type {any} */ e) => e.slug === 'teste-do-roteiro') || {};
      registra(oculto.visible === false && oculto.eventCredits === 'Editado em outro aparelho',
        `${rotulo}: "Ocultar" não desfaz o que outro aparelho editou`, { visible: oculto.visible, eventCredits: oculto.eventCredits });
      registra(/oculto/i.test(msgOcultou) && /Oculto/.test((await novo.locator('.evt-selos').textContent()) || ''),
        `${rotulo}: "Ocultar da galeria" pelo menu, e o card ganha o selo "Oculto"`, msgOcultou);

      // ---- 5. Resolver um pedido de remoção -------------------------------
      await someAviso(page);
      registra((await page.locator('#requests-badge').textContent()) === '2', `${rotulo}: a navegação avisa 2 pedidos pendentes`, await page.locator('#requests-badge').textContent());
      await aciona(page.locator('nav.nav [data-tab="requests"]'), toque);
      await page.waitForSelector('#tab-requests.active');
      await print(page, `${id}-pedidos`);
      if (toque) {
        const emPedidos = await alvosPequenos(page, '#tab-requests');
        registra(emPedidos.length === 0, `${rotulo}: todo alvo de toque de Pedidos tem pelo menos 44 px`, emPedidos.slice(0, 6));
      }
      // Sem desfecho, o e-mail afirma que a foto saiu: o painel pergunta antes.
      await aciona(page.locator('[data-action="resolveRequest"]').first(), toque);
      await page.waitForSelector('.confirm-ok', { timeout: 3000 });
      registra(/avisar por e-mail/i.test(await page.locator('#confirm-title').innerText()) && !/resolvida/i.test((await page.locator('#toast.show').allTextContents()).join('')),
        `${rotulo}: resolver um pedido pergunta antes de mandar o e-mail`, await page.locator('#confirm-title').innerText());
      await aciona(page.locator('.confirm-ok'), toque);
      const msgResolveu = await aviso(page);
      await espera(page, 600);
      registra(/resolvida/i.test(msgResolveu) && (await page.locator('#requests-badge').textContent()) === '1',
        `${rotulo}: resolver um pedido (e o aviso da navegação cai para 1)`, msgResolveu);
      if (!toque) {
        // Um Tab antes: foco por script só mostra o contorno de botão se o foco
        // anterior veio do teclado. Depois de um clique, a varredura começaria no
        // escuro — e a de Métricas, logo abaixo, faz o mesmo com a seta.
        await page.keyboard.press('Tab');
        const pedidos = await varreFoco(page, '#tab-requests', '#tab-requests button');
        registra(pedidos.semAnel.length === 0 && pedidos.paradas > 1, `${rotulo}: no Tab, toda parada de Pedidos mostra o contorno de foco, sem corte (${pedidos.paradas} paradas)`, pedidos.semAnel);
      }

      // ---- 6. Métricas (v2, #215) -------------------------------------------
      // Uma leitura da série por dia, e o resto é desenhado no navegador:
      // números do período comparados com o anterior, o gráfico de linhas com
      // a cruz (toque, mouse e teclado), a tabela, a semana, o portão, a lista
      // de projetos que foca o gráfico, e o CSV da série.
      await someAviso(page);
      await aciona(page.locator('nav.nav [data-tab="metrics"]'), toque);
      await page.waitForSelector('#tab-metrics.active');
      // A aba ativa é branca mesmo com o dedo (ou o mouse) ainda em cima dela.
      // Lida depois da transição de cor da aba (0,2 s).
      await espera(page, 300);
      const corDaAtiva = await page.locator('nav.nav [data-tab="metrics"]').evaluate(t => getComputedStyle(t).color);
      registra(corDaAtiva === 'rgb(240, 235, 229)', `${rotulo}: a aba tocada fica com o branco da ativa`, corDaAtiva);
      await page.waitForSelector('#grafico-acessos svg', { timeout: 6000 });
      const rotulos = await page.locator('#metrics-resumo .resumo-lab').allTextContents();
      registra(rotulos.join('|') === 'Visitas|Abriram o Drive|Abriram a galeria|Fotos baixadas|Taxa de abertura|Hoje', `${rotulo}: métricas abrem com os números do período (Drive e galeria)`, rotulos);
      if (toque) {
        const alturaProjeto = Math.round(((await page.locator('#metrics-projeto').boundingBox()) || { height: 0 }).height * 10) / 10;
        registra(alturaProjeto >= 44, `${rotulo}: o seletor de projeto das métricas tem 44 px`, { alturaProjeto });
      }
      const delta = ((await page.locator('#metrics-resumo .resumo-delta').first().textContent()) || '').trim();
      registra(/vs\. 30 dias antes/.test(delta), `${rotulo}: o número vem comparado com o período anterior ("${delta}")`, delta);
      const desenho = page.locator('#grafico-acessos svg');
      const pontos = await desenho.getAttribute('data-pontos');
      const linhas = await desenho.locator('path[fill="none"]').count();
      const itensLegenda = await page.locator('#acessos-legenda span').count();
      registra(pontos === '30' && linhas === 3 && itensLegenda === 3, `${rotulo}: gráfico de 30 dias, três linhas (visitas, Drive, galeria) e a legenda`, { pontos, linhas, itensLegenda });
      const baixadas = page.locator('#grafico-baixadas svg');
      registra((await baixadas.count()) === 1 && (await baixadas.locator('path[fill="none"]').count()) === 2 && (await page.locator('#baixadas-legenda span').count()) === 2,
        `${rotulo}: "Fotos baixadas na galeria" desenha "para redes" e "tamanho máximo"`);

      await aciona(page.locator('#metrics-periodo [data-dias="7"]'), toque);
      await espera(page, 250);
      registra((await desenho.getAttribute('data-pontos')) === '7' && (await page.locator('#metrics-periodo [data-dias="7"]').getAttribute('aria-pressed')) === 'true',
        `${rotulo}: "7 dias" redesenha o gráfico com 7 pontos`, await desenho.getAttribute('data-pontos'));

      // No celular o gráfico fica abaixo da dobra (os números vêm antes), e
      // `touchscreen.tap(x, y)` não rola a página como o `locator.tap()`.
      await desenho.scrollIntoViewIfNeeded();
      const caixaGrafico = await desenho.boundingBox();
      if (caixaGrafico) {
        const meio = { x: caixaGrafico.x + caixaGrafico.width * 0.55, y: caixaGrafico.y + caixaGrafico.height * 0.5 };
        if (toque) await page.touchscreen.tap(meio.x, meio.y);
        else await page.mouse.move(meio.x, meio.y);
      }
      await espera(page, 200);
      const dica = page.locator('#dica-acessos');
      const textoDica = ((await dica.textContent()) || '').trim();
      registra(await dica.isVisible() && /Visitas/.test(textoDica) && /Abriram o Drive/.test(textoDica) && /Abriram a galeria/.test(textoDica),
        `${rotulo}: ${toque ? 'tocar' : 'passar o mouse'} no gráfico mostra o dia e os três números`, textoDica);
      const caixaDica = await dica.boundingBox();
      registra(!!caixaDica && caixaDica.x >= 0 && caixaDica.x + caixaDica.width <= viewport.width + 1, `${rotulo}: a dica cabe na tela`, caixaDica);
      if (PRINTS) await print(page, `${id}-metricas-dica`);
      // A dica nunca cobre o ponto que descreve — em vários lugares do gráfico
      // (no celular ela não cabe ao lado da cruz no meio, e foi assim que o
      // primeiro desenho escondia o próprio ponto).
      /** @type {string[]} */
      const cobertos = [];
      if (caixaGrafico) {
        for (const fracao of [0.08, 0.3, 0.5, 0.7, 0.95]) {
          const ponto = { x: caixaGrafico.x + caixaGrafico.width * fracao, y: caixaGrafico.y + caixaGrafico.height * 0.5 };
          if (toque) await page.touchscreen.tap(ponto.x, ponto.y);
          else await page.mouse.move(ponto.x, ponto.y);
          await espera(page, 120);
          const cobre = await page.evaluate(() => {
            const d = /** @type {HTMLElement} */ (document.getElementById('dica-acessos'));
            if (d.hidden) return 'dica escondida';
            const caixa = d.getBoundingClientRect();
            const ruins = [...document.querySelectorAll('#grafico-acessos .cruz circle')]
              .filter(c => c.getAttribute('visibility') !== 'hidden')
              .filter(c => {
                const r = c.getBoundingClientRect();
                const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
                return cx >= caixa.left && cx <= caixa.right && cy >= caixa.top && cy <= caixa.bottom;
              });
            return ruins.length ? 'cobre ' + ruins.length + ' ponto(s)' : '';
          });
          if (cobre) cobertos.push(`${Math.round(fracao * 100)}%: ${cobre}`);
        }
      }
      registra(cobertos.length === 0, `${rotulo}: a dica não cobre o ponto que descreve (5 posições)`, cobertos);
      if (!toque) {
        await page.locator('#grafico-acessos').focus();
        const antes = await page.locator('#dica-acessos .dica-dia').textContent();
        await page.keyboard.press('ArrowLeft');
        const depois = await page.locator('#dica-acessos .dica-dia').textContent();
        const anuncio = (await page.locator('#acessos-anuncio').textContent()) || '';
        registra(antes !== depois && /visitas/.test(anuncio), `${rotulo}: no teclado, a seta anda um dia e o leitor de tela ouve`, { antes, depois, anuncio });
        const anelGrafico = await page.$eval('#grafico-acessos', el => getComputedStyle(el).boxShadow);
        registra(/rgb\(192, 160, 96\) 0px 0px 0px 2px/.test(anelGrafico), `${rotulo}: o gráfico em foco tem o anel dourado (o cinza de antes tinha 2,1:1)`, anelGrafico);
        await page.keyboard.press('Escape');
        registra(await dica.isHidden(), `${rotulo}: Esc esconde a dica`, '');
        const metricas = await varreFoco(page, '#tab-metrics', '#metrics-periodo [data-dias="7"]');
        registra(metricas.semAnel.length === 0 && metricas.paradas > 8, `${rotulo}: no Tab, toda parada das Métricas mostra o contorno de foco, sem corte (${metricas.paradas} paradas)`, metricas.semAnel);
      } else {
        await page.touchscreen.tap(5, Math.round(viewport.height * 0.3));
        await espera(page, 150);
        registra(await dica.isHidden(), `${rotulo}: tocar fora do gráfico esconde a dica`, '');
      }

      await aciona(page.locator('#acessos-ver-tabela'), toque);
      const linhasTabela = await page.locator('#acessos-tabela tbody tr').count();
      registra(linhasTabela === 7 && (await page.locator('#acessos-ver-tabela').getAttribute('aria-expanded')) === 'true',
        `${rotulo}: "Ver como tabela" abre os 7 dias`, linhasTabela);
      await aciona(page.locator('#acessos-ver-tabela'), toque);
      await aciona(page.locator('#metrics-periodo [data-dias="30"]'), toque);
      await espera(page, 250);

      registra((await page.locator('#grafico-semana [data-coluna]').count()) === 7, `${rotulo}: dia da semana com 7 colunas`, '');
      const portao = await page.locator('#grafico-portao .barra-rot').allTextContents();
      registra(portao.length === 3 && portao.every(t => /\d+%/.test(t)), `${rotulo}: modos do portão com contagem e %`, portao);

      const numeroAntes = await page.locator('#metrics-resumo .resumo-num').first().textContent();
      await aciona(page.locator('#metrics-ranking .rank-item').first(), toque);
      await espera(page, 500);
      const escolhido = await page.locator('#metrics-projeto').inputValue();
      const numeroDepois = await page.locator('#metrics-resumo .resumo-num').first().textContent();
      registra((await page.locator('#metrics-ranking .rank-item[aria-pressed="true"]').count()) === 1 && escolhido !== '' && numeroAntes !== numeroDepois,
        `${rotulo}: tocar num projeto foca os gráficos nele`, { escolhido, numeroAntes, numeroDepois });
      await aciona(page.locator('#metrics-ranking .rank-item[aria-pressed="true"]'), toque);
      await espera(page, 300);
      registra((await page.locator('#metrics-projeto').inputValue()) === '', `${rotulo}: tocar de novo volta a todos os projetos`, '');

      const [baixado] = await Promise.all([
        page.waitForEvent('download', { timeout: 6000 }),
        aciona(page.locator('#bloco-acessos [data-onclick="exportSerieCSV"]'), toque),
      ]);
      const caminhoCsv = await baixado.path();
      const csv = caminhoCsv ? readFileSync(caminhoCsv, 'utf8').replace(/^\uFEFF/, '') : '';
      registra(/^metricas-por-dia-\d{4}-\d{2}-\d{2}\.csv$/.test(baixado.suggestedFilename()) && csv.startsWith('dia,slug,titulo,visitas,abriram_drive'),
        `${rotulo}: CSV da série por dia`, baixado.suggestedFilename());

      // ---- 6b. Aba "Galeria" das métricas (v3.1) -----------------------------
      // role=tablist com teclado, os números da galeria do projeto, as duas
      // curvas, o ranking de capítulos (só projeto com capítulos) e o CSV.
      const abaGeral = page.locator('#mtab-geral');
      const abaGaleria = page.locator('#mtab-galeria');
      registra((await page.locator('#metrics-abas[role="tablist"] [role="tab"]').count()) === 2
        && (await abaGeral.getAttribute('aria-selected')) === 'true' && (await abaGaleria.getAttribute('aria-selected')) === 'false'
        && (await page.locator('#mpanel-galeria').isHidden()) && (await page.locator('#mpanel-geral').isVisible()),
        `${rotulo}: métricas têm abas Geral e Galeria (tablist); Geral aberta por padrão`);
      if (toque) {
        const alturas = await page.$$eval('#metrics-abas [role="tab"]', els => els.map(e => Math.round(e.getBoundingClientRect().height)));
        registra(alturas.every(h => h >= 44), `${rotulo}: as abas das métricas têm 44 px de alto`, alturas);
      }
      await aciona(abaGaleria, toque);
      await page.waitForSelector('#grafico-galeria-aberturas svg', { timeout: 6000 });
      registra((await abaGaleria.getAttribute('aria-selected')) === 'true' && (await page.locator('#mpanel-geral').isHidden()) && (await page.locator('#mpanel-galeria').isVisible())
        && (await abaGaleria.getAttribute('tabindex')) === '0' && (await abaGeral.getAttribute('tabindex')) === '-1',
        `${rotulo}: tocar em "Galeria" troca o painel e a aba na ordem do Tab`);
      const rotulosGal = await page.locator('#galeria-resumo .resumo-lab').allTextContents();
      registra(rotulosGal.join('|') === 'Abriram a galeria|Fotos baixadas|Baixadas por abertura', `${rotulo}: aba Galeria mostra aberturas, baixadas e a razão baixadas por abertura`, rotulosGal);
      const deltaGal = ((await page.locator('#galeria-resumo .resumo-delta').first().textContent()) || '').trim();
      registra(/vs\. 7 dias antes|vs\. 30 dias antes/.test(deltaGal), `${rotulo}: o número da galeria vem comparado com o período anterior ("${deltaGal}")`, deltaGal);
      registra((await page.locator('#grafico-galeria-aberturas svg path[fill="none"]').count()) === 1 && (await page.locator('#grafico-galeria-baixadas svg path[fill="none"]').count()) === 2
        && (await page.locator('#galeria-baixadas-legenda span').count()) === 2,
        `${rotulo}: curva de aberturas por dia e duas curvas de baixadas (para redes, máximo)`);
      registra(await page.locator('#bloco-galeria-capitulos').isHidden(), `${rotulo}: com todos os projetos não há ranking de capítulos`);
      await page.selectOption('#metrics-projeto', 'casamento-ana-e-joao');
      await espera(page, 250);
      registra(await page.locator('#bloco-galeria-capitulos').isHidden(), `${rotulo}: projeto sem capítulos não mostra ranking de capítulos`);
      await page.selectOption('#metrics-projeto', 'formatura-medicina-2026');
      await espera(page, 250);
      const capitulosRank = await page.locator('#galeria-capitulos .cap-nome').allTextContents();
      registra(await page.locator('#bloco-galeria-capitulos').isVisible() && capitulosRank.join('|') === 'Abertura|Cerimonia|Festa',
        `${rotulo}: projeto com capítulos lista os capítulos do mais ao menos aberto`, capitulosRank);
      const medidaGal = await page.evaluate(() => ({ sw: document.scrollingElement ? document.scrollingElement.scrollWidth : 0 }));
      registra(medidaGal.sw <= viewport.width, `${rotulo}: a aba Galeria não vaza para o lado`, medidaGal);
      const [baixadoGal] = await Promise.all([
        page.waitForEvent('download', { timeout: 6000 }),
        aciona(page.locator('#galeria-csv'), toque),
      ]);
      const caminhoGal = await baixadoGal.path();
      const csvGal = caminhoGal ? readFileSync(caminhoGal, 'utf8').replace(/^\uFEFF/, '') : '';
      registra(/^galeria-por-dia-\d{4}-\d{2}-\d{2}\.csv$/.test(baixadoGal.suggestedFilename()) && csvGal.startsWith('dia,slug,capitulo,aberturas,baixadas_redes,baixadas_max')
        && csvGal.includes(',festa,'), `${rotulo}: CSV da galeria por dia (com os capítulos)`, baixadoGal.suggestedFilename());
      if (PRINTS) await print(page, `${id}-metricas-galeria`);
      if (!toque) {
        await abaGaleria.focus();
        await page.keyboard.press('ArrowLeft');
        const aposEsq = (await abaGeral.getAttribute('aria-selected')) === 'true' && await abaGeral.evaluate(el => el === document.activeElement);
        await page.keyboard.press('ArrowRight');
        const aposDir = (await abaGaleria.getAttribute('aria-selected')) === 'true' && await abaGaleria.evaluate(el => el === document.activeElement);
        await page.keyboard.press('Home');
        const aposHome = (await abaGeral.getAttribute('aria-selected')) === 'true';
        await page.keyboard.press('End');
        const aposEnd = (await abaGaleria.getAttribute('aria-selected')) === 'true';
        registra(aposEsq && aposDir && aposHome && aposEnd, `${rotulo}: nas abas, setas, Home e End trocam e levam o foco`, { aposEsq, aposDir, aposHome, aposEnd });
      }
      await aciona(abaGeral, toque);
      await page.selectOption('#metrics-projeto', '');
      await espera(page, 250);
      registra((await page.locator('#mpanel-galeria').isHidden()) && (await page.locator('#grafico-acessos svg').count()) === 1, `${rotulo}: voltar à aba Geral redesenha o gráfico de acessos`);

      const medida = await page.evaluate(() => ({ sw: document.scrollingElement ? document.scrollingElement.scrollWidth : 0, escala: window.visualViewport ? window.visualViewport.scale : 1 }));
      registra(medida.sw <= viewport.width && medida.escala >= 0.99, `${rotulo}: as métricas desenhadas não vazam para o lado`, medida);
      await page.evaluate(() => window.scrollTo(0, 0));
      await print(page, `${id}-metricas`);
      if (PRINTS) {
        await page.screenshot({ path: join(PRINTS, `painel-${id}-metricas-inteira.png`), fullPage: true });
        // A captura de página inteira desliga a emulação de toque do celular
        // ((pointer: coarse) passa a falso) até a próxima navegação — e as
        // medidas de alvo de toque depois dela (Ajustes) mediam o computador.
        if (toque) await (await ctx.newCDPSession(page)).send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      }

      // ---- 7. Trocar a senha (e entrar de novo com ela) --------------------
      // Uma cópia automática no KV, para a escolha do dia ter o que mostrar.
      w.kv.set('copia:2026-12-24', JSON.stringify({ version: 3, backupAt: '2026-12-24T03:00:02.000Z', automatica: true, eventCount: 1, events: [EVENTOS[0]], categories: ['Formatura'] }));
      await aciona(page.locator('nav.nav [data-tab="settings"]'), toque);
      await page.waitForSelector('#tab-settings.active');
      const grupos = await page.locator('#tab-settings .grupo-titulo').allTextContents();
      registra(grupos.join('|') === 'Site|Dados|Conta|Links|Sobre', `${rotulo}: ajustes em cinco grupos (Links, e o último diz a versão)`, grupos);
      // Lembrete de backup: a semente não tem `backup:ultimo`, então a linha
      // avisa — com o texto E com o fundo âmbar do .aviso aplicado de verdade
      // (rgb de #1a1408), não só a classe no elemento.
      const linhaBackup = () => page.locator('#backup-ultimo').evaluate(e => ({ texto: (e.textContent || '').trim(), aviso: e.classList.contains('aviso'), fundo: getComputedStyle(e).backgroundColor }));
      const semBackup = await linhaBackup();
      registra(semBackup.texto === 'Nenhum backup baixado ainda.' && semBackup.aviso && semBackup.fundo === 'rgb(26, 20, 8)',
        `${rotulo}: sem backup baixado, a linha de Ajustes avisa "Nenhum backup baixado ainda." em âmbar`, semBackup);
      await print(page, `${id}-ajustes`);
      // As cópias automáticas (6.24.0, #505): o dia aparece, e restaurar pede a
      // mesma confirmação digitada do arquivo.
      await page.waitForSelector('#copia-dia:not([disabled])', { timeout: 4000 }).catch(() => {});
      const copias = await page.locator('#copia-dia').innerText();
      await page.locator('#copia-restaura').scrollIntoViewIfNeeded();
      await print(page, `${id}-ajustes-copias`);
      await aciona(page.locator('#copia-restaura'), toque);
      await page.waitForSelector('.confirm-type-input', { timeout: 4000 }).catch(() => {});
      const pergunta = await page.locator('.confirm-body').innerText().catch(() => '');
      registra(/^24\/12\/2026/.test(copias) && /24\/12\/2026 com 1 projeto/.test(pergunta) && await page.locator('.confirm-type-input').count() === 1,
        `${rotulo}: a cópia automática aparece pelo dia, e restaurar pede a confirmação digitada`, { copias, pergunta: pergunta.slice(0, 200) });
      await page.keyboard.press('Escape');
      await espera(page, 250);
      if (toque) {
        const emAjustes = await alvosPequenos(page, '#tab-settings');
        registra(emAjustes.length === 0, `${rotulo}: todo alvo de toque de Ajustes tem pelo menos 44 px`, emAjustes.slice(0, 6));
      } else {
        const ajustes = await varreFoco(page, '#tab-settings', '#agenda-texto');
        registra(ajustes.semAnel.length === 0 && ajustes.paradas > 15, `${rotulo}: no Tab, toda parada de Ajustes mostra o contorno de foco, sem corte (${ajustes.paradas} paradas)`, ajustes.semAnel);
      }
      // A troca pede a senha atual (v5.2.3).
      await page.fill('#cur-pass', SENHA_DE_TESTE);
      await page.fill('#new-pass', SENHA_NOVA);
      await page.fill('#new-pass2', SENHA_NOVA);
      await aciona(page.locator('[data-onclick="changePassword"]'), toque);
      await page.waitForSelector('.confirm-type-input');
      await page.fill('.confirm-type-input', 'TROCAR');
      await aciona(page.locator('.confirm-ok'), toque);
      const msgSenha = await aviso(page);
      registra(/alterada/i.test(msgSenha), `${rotulo}: trocar a senha`, msgSenha);
      // Recarregar volta para a seção em que o dono estava.
      await page.reload();
      await page.waitForSelector('#tab-settings.active', { timeout: 5000 });
      registra(true, `${rotulo}: recarregar a página volta para a mesma seção`, '');
      // Sai; a senha antiga não entra mais (a troca valeu no servidor) e a
      // nova entra.
      // O "Sair" passa por uma página que limpa o navegador e segue para o login.
      await page.evaluate(() => { localStorage.setItem('sobra', '1'); sessionStorage.setItem('sobra', '1'); });
      await aciona(page.locator('form[action="/dashboard/logout"] button'), toque);
      await page.waitForSelector('form[action="/dashboard/login"]', { timeout: 10000 });
      const guardado = await page.evaluate(() => [location.pathname, localStorage.getItem('sobra'), sessionStorage.length]);
      registra(JSON.stringify(guardado) === '["/dashboard",null,0]', `${rotulo}: sair leva ao login e não deixa nada guardado no navegador`, guardado);
      await page.goBack({ waitUntil: 'load' }).catch(() => {});
      registra(await page.locator('nav.nav').count() === 0 && await page.locator('form[action="/dashboard/login"]').count() === 1, `${rotulo}: depois de sair, o botão voltar não reabre o painel`, page.url());
      const tentaEntrar = (/** @type {string} */ senha) => entraNoPainel(page, w.url, senha).then(() => 'entrou', e => String(e instanceof Error ? e.message : e));
      const comAntiga = await tentaEntrar(SENHA_DE_TESTE);
      registra(/login recusado/.test(comAntiga), `${rotulo}: a senha antiga não entra mais`, comAntiga);
      const comNova = await tentaEntrar(SENHA_NOVA);
      registra(comNova === 'entrou' && (await page.locator('nav.nav').count()) === 1, `${rotulo}: entrar de novo com a senha nova`, comNova);

      // ---- 7b. Sair dos outros aparelhos ---------------------------------------
      // Um segundo aparelho (outro contexto do navegador, com os cookies dele)
      // entra com a senha nova. Este pede "Sair dos outros aparelhos": o outro cai
      // no login no gesto seguinte, e este continua — com uma sessão MAIS VELHA
      // que o corte, que só passa por ser a de quem pediu.
      //
      // O KV deste roteiro é um Map, forte e sem cache: o buraco do KV de verdade
      // (o apagamento que ainda não chegou a outro local, e a renovação que
      // ressuscita o registro) não acontece sozinho. Então ele é feito à mão: o
      // registro apagado do outro aparelho é posto de volta no KV, como a
      // renovação de um local com cache velho o poria — e o marcador de revogação
      // tem de recusá-lo do mesmo jeito.
      await someAviso(page);
      await aciona(page.locator('nav.nav [data-tab="settings"]'), toque);
      await page.waitForSelector('#tab-settings.active');
      const sessoesNoKv = () => [...w.kv.keys()].filter(k => k.startsWith('admin_session:'));
      const desteAparelho = sessoesNoKv();
      const ctx2 = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: toque, isMobile: toque });
      try {
        const page2 = await ctx2.newPage();
        page2.on('pageerror', e => estado.erros.push('[2º aparelho] ' + String(e)));
        await page2.route(/^https:\/\/lh3\.googleusercontent\.com\//, r => r.fulfill({ contentType: 'image/png', body: PIXEL }));
        await entraNoPainel(page2, w.url, SENHA_NOVA);
        const comOsDois = sessoesNoKv();
        const chaveDoOutro = comOsDois.find(k => !desteAparelho.includes(k)) || '';
        const registroDoOutro = w.kv.get(chaveDoOutro) || '';
        registra(desteAparelho.length === 1 && comOsDois.length === 2 && !!registroDoOutro,
          `${rotulo}: com o segundo aparelho dentro, há duas sessões abertas`, { desteAparelho: desteAparelho.length, comOsDois: comOsDois.length });

        const botaoSessoes = page.locator('[data-onclick="revokeOtherSessions"]');
        await aciona(botaoSessoes, toque);
        await page.waitForSelector('.confirm-ok');
        const pedeDigitar = await page.locator('.confirm-type-input').count();
        await aciona(page.locator('.confirm-ok'), toque);
        const msgSessoes = await aviso(page);
        registra(pedeDigitar === 0 && msgSessoes === '1 sessão encerrada.' && (await botaoSessoes.isEnabled()),
          `${rotulo}: "Sair dos outros aparelhos" pede uma confirmação simples (sem digitar) e o aviso diz "1 sessão encerrada."`, { pedeDigitar, msgSessoes });

        const restaram = sessoesNoKv();
        const corte = JSON.parse(w.kv.get('admin_sessions_corte') || '{}');
        registra(restaram.length === 1 && restaram[0] === desteAparelho[0] && typeof corte.antes === 'number' && /^[0-9a-f]{64}$/.test(corte.exceto),
          `${rotulo}: no KV só fica a sessão deste aparelho, e o corte (o marcador de revogação) fica gravado`, { restaram: restaram.length, corte });

        // O registro apagado volta ao KV (a renovação de um local com cache velho).
        w.kv.set(chaveDoOutro, registroDoOutro);
        /** @type {string[]} */
        const dialogosDoOutro = [];
        page2.on('dialog', d => { dialogosDoOutro.push(d.type()); d.accept().catch(() => {}); });
        // O gesto seguinte do outro aparelho: abrir Métricas pede dados ao servidor.
        await aciona(page2.locator('nav.nav [data-tab="metrics"]'), toque);
        const outroNoLogin = await page2.waitForSelector('form[action="/dashboard/login"]', { timeout: 8000 }).then(() => true, () => false);
        registra(outroNoLogin, `${rotulo}: o outro aparelho, no gesto seguinte, cai no login — mesmo com o registro posto de volta no KV (o marcador o recusa)`, { outroNoLogin, dialogosDoOutro });
        registra(!w.kv.has(chaveDoOutro), `${rotulo}: o registro ressuscitado é apagado de novo`, w.kv.has(chaveDoOutro));

        // Este aparelho continua dentro: recarregar devolve o painel, não o login.
        await page.reload();
        registra((await page.locator('nav.nav').count()) === 1 && (await page.locator('form[action="/dashboard/login"]').count()) === 0,
          `${rotulo}: este aparelho continua logado depois do corte (a sessão dele é mais velha que o corte)`, page.url());
      } finally {
        await ctx2.close();
      }

      // Só no computador: o download e o aviso de saída são o mesmo código no celular.
      if (!toque) {
        await aciona(page.locator('nav.nav [data-tab="settings"]'), toque);
        await page.waitForSelector('#tab-settings.active');
        const [baixado] = await Promise.all([
          page.waitForEvent('download', { timeout: 6000 }),
          aciona(page.locator('[data-onclick="downloadBackup"]'), toque),
        ]);
        const caminhoBackup = await baixado.path();
        const backup = caminhoBackup ? (() => { try { return JSON.parse(readFileSync(caminhoBackup, 'utf8')); } catch { return {}; } })() : {};
        registra(/^fotos-backup-.*\.json$/.test(baixado.suggestedFilename()) && Array.isArray(backup.events),
          `${rotulo}: "Baixar backup" baixa fotos-backup-AAAA-MM-DD.json, com a lista de eventos`, baixado.suggestedFilename());
        // A linha de Ajustes muda no lugar — sem recarregar — assim que o fetch do
        // backup termina, e sai do aviso.
        await page.waitForFunction(() => (document.getElementById('backup-ultimo')?.textContent || '').startsWith('Último backup'), null, { timeout: 4000 }).catch(() => {});
        const depoisDoBackup = await linhaBackup();
        registra(depoisDoBackup.texto === 'Último backup: hoje' && !depoisDoBackup.aviso && depoisDoBackup.fundo === 'rgba(0, 0, 0, 0)',
          `${rotulo}: "Baixar backup" muda a linha para "Último backup: hoje", sem recarregar e sem o aviso`, depoisDoBackup);

        // Ajustes com texto não salvo: recarregar pergunta "Sair do site?" (uma
        // vez), e o dispensar mantém a página e o texto. Sem texto, não pergunta.
        // Uma marca na janela: some só com uma recarga de verdade. (Sem ela, o
        // "#tab-settings.active" do documento antigo passaria sozinho.)
        await page.fill('#cat-new', 'Categoria do roteiro');
        await page.evaluate(() => { window.__antesDoRecarregar = 1; });
        /** @type {string[]} */
        const avisosSujo = [];
        const anotaSujo = (/** @type {import('playwright-core').Dialog} */ d) => { avisosSujo.push(d.type()); d.dismiss().catch(() => {}); };
        page.on('dialog', anotaSujo);
        // Dispensado, o aviso cancela a recarga: o reload() pode falhar — o que vale é o que ficou.
        await page.reload({ timeout: 5000 }).catch(() => {});
        page.off('dialog', anotaSujo);
        const ficou = await page.evaluate(() => window.__antesDoRecarregar === 1);
        const campoFicou = await page.inputValue('#cat-new');
        registra(avisosSujo.length === 1 && avisosSujo[0] === 'beforeunload' && campoFicou === 'Categoria do roteiro' && ficou,
          `${rotulo}: Ajustes com texto não salvo: recarregar pergunta "Sair do site?" uma vez, e a página fica`, { avisosSujo, campoFicou, ficou });
        await page.fill('#cat-new', '');
        await page.evaluate(() => { window.__antesDoRecarregar = 1; });
        /** @type {string[]} */
        const avisosLimpo = [];
        const anotaLimpo = (/** @type {import('playwright-core').Dialog} */ d) => { avisosLimpo.push(d.type()); d.dismiss().catch(() => {}); };
        page.on('dialog', anotaLimpo);
        await page.reload({ timeout: 5000 }).catch(() => {});
        page.off('dialog', anotaLimpo);
        await page.waitForSelector('#tab-settings.active', { timeout: 5000 });
        const recarregou = await page.evaluate(() => window.__antesDoRecarregar === undefined);
        registra(avisosLimpo.length === 0 && recarregou, `${rotulo}: Ajustes sem texto não salvo: recarregar não pergunta nada`, { avisosLimpo, recarregou });
        // Recarregada de verdade, a linha vem do servidor: ele gravou backup:ultimo
        // no download, e a página o leu na abertura.
        const doServidor = await linhaBackup();
        registra(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(w.kv.get('backup:ultimo') || '') && doServidor.texto === 'Último backup: hoje' && !doServidor.aviso,
          `${rotulo}: recarregar a página mantém "Último backup: hoje" (o servidor gravou backup:ultimo e a página o leu)`, { gravado: w.kv.get('backup:ultimo'), doServidor });
      }

      // ---- 8. A sessão cai no meio de uma edição -----------------------------
      // (Inatividade, ou a senha trocada em outro aparelho.) O painel guarda um
      // rascunho e vai para o login SEM o "Sair do site? As alterações podem
      // não ser salvas" do navegador — elas estão no rascunho —, e entrar de
      // novo devolve a edição. Inclusive o "religar o aviso de novidade", que
      // muda o que é gravado (reinicia o contador) e por isso conta, sozinho,
      // como alteração.
      await someAviso(page);
      await aciona(page.locator('nav.nav [data-tab="events"]'), toque);
      await page.waitForSelector('#tab-events.active');
      const teste = page.locator('#evt-list .evt-item', { hasText: 'Teste do roteiro' });
      const contadorAntes = avisoSalvo().addedAt;
      await aciona(teste.locator('[data-action="edit"]'), toque);
      await page.waitForSelector('#overlay.open');
      await aciona(page.locator('#ftab-pagina'), toque);
      await espera(page, 300);
      await clicaAviso();
      await clicaAviso();
      await aciona(page.locator('#overlay button.btn-secondary[data-onclick="closeForm"]'), toque);
      const perguntou = await page.waitForSelector('.confirm-cancel', { timeout: 3000 }).then(() => true, () => false);
      if (perguntou) await aciona(page.locator('.confirm-cancel'), toque);
      await espera(page, 200);
      registra(perguntou && (await page.locator('#overlay.open').count()) === 1,
        `${rotulo}: desligar e religar o aviso conta como alteração (fechar pergunta antes de descartar)`, { perguntou });
      const NOTA = 'Escrita antes de a sessão cair.';
      await aciona(page.locator('#ftab-basico'), toque);
      await espera(page, 300);
      await page.fill('#f-notes', NOTA);
      for (const k of [...w.kv.keys()]) if (k.startsWith('admin_session:')) w.kv.delete(k);
      /** @type {string[]} */
      const dialogos = [];
      // Aceita (o roteiro segue mesmo com o defeito de volta), mas anota.
      const anota = (/** @type {import('playwright-core').Dialog} */ d) => { dialogos.push(d.type()); d.accept().catch(() => {}); };
      page.on('dialog', anota);
      await Promise.all([page.waitForNavigation({ timeout: 10000 }), aciona(page.locator('#submit-btn'), toque)]);
      page.off('dialog', anota);
      const noLogin = (await page.locator('form[action="/dashboard/login"]').count()) === 1;
      registra(noLogin && dialogos.length === 0, `${rotulo}: com a sessão caída, salvar leva ao login sem o "Sair do site?"`, { noLogin, dialogos });
      const voltou = await tentaEntrar(SENHA_NOVA);
      const msgRecuperou = voltou === 'entrou' ? await aviso(page) : '';
      const notaDeVolta = (await page.locator('#overlay.open').count()) === 1 ? await page.inputValue('#f-notes') : '';
      registra(/Recuperei/.test(msgRecuperou) && notaDeVolta === NOTA, `${rotulo}: entrar de novo devolve a edição aberta`, { voltou, msgRecuperou, notaDeVolta });
      await aciona(page.locator('#submit-btn'), toque);
      await page.waitForSelector('#overlay.open', { state: 'hidden' });
      const gravado = JSON.parse(w.kv.get('events') || '[]').find((/** @type {any} */ e) => e.slug === 'teste-do-roteiro') || {};
      const contadorDepois = (gravado.photosAlert || {}).addedAt;
      registra(gravado.internalNotes === NOTA && (gravado.photosAlert || {}).active === true && !!contadorDepois && contadorDepois !== contadorAntes,
        `${rotulo}: salvar o rascunho grava a nota e reinicia o contador do aviso religado`, { nota: gravado.internalNotes, contadorAntes, contadorDepois });

      // ---- 9. Excluir o evento de teste -----------------------------------
      await someAviso(page);
      await aciona(teste.locator('[data-action="menu"]'), toque);
      await aciona(teste.locator('[data-action="del"]'), toque);
      await page.waitForSelector('.confirm-type-input');
      registra(await inerte(), `${rotulo}: com a confirmação aberta, a página atrás fica inert`, '');
      if (toque) {
        const botoes = await page.locator('.confirm-foot button').evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().height * 10) / 10));
        registra(botoes.length === 2 && botoes.every(h => h >= 44), `${rotulo}: os botões da confirmação têm 44 px (eram 40)`, botoes);
      }
      await page.fill('.confirm-type-input', 'Teste do roteiro');
      await aciona(page.locator('.confirm-ok'), toque);
      const msgExcluiu = await aviso(page);
      await espera(page, 400);
      registra(/excluído/i.test(msgExcluiu) && (await teste.count()) === 0, `${rotulo}: excluir (com a confirmação digitada)`, msgExcluiu);
      registra(!(await inerte()), `${rotulo}: fechada a confirmação, a página volta a responder`, '');

      // ---- 9b. Baixar o backup com a sessão caída (só no computador) ---------
      // No fim do roteiro, para não precisar de nova sessão depois. O 401 do
      // backup tem de levar ao login, e não deixar o JSON do erro na tela.
      if (!toque) {
        await aciona(page.locator('nav.nav [data-tab="settings"]'), toque);
        await page.waitForSelector('#tab-settings.active');
        for (const k of [...w.kv.keys()]) if (k.startsWith('admin_session:')) w.kv.delete(k);
        await aciona(page.locator('[data-onclick="downloadBackup"]'), toque);
        const noLoginDoBackup = await page.waitForSelector('form[action="/dashboard/login"]', { timeout: 8000 }).then(() => true, () => false);
        registra(noLoginDoBackup, `${rotulo}: "Baixar backup" com a sessão caída leva ao login, sem o JSON do erro`, noLoginDoBackup);
      }

      // ---- 10. Limpeza do console e da cota ----------------------------------
      registra(estado.erros.length === 0, `${rotulo}: nenhum erro de JS`, estado.erros);
      registra(estado.csp.length === 0, `${rotulo}: nenhuma mensagem de CSP no console`, estado.csp);
      const chaves = [...new Set(w.escritas.map(k => k.replace(/^admin_session:.*/, 'admin_session:*').replace(/^removal_request:.*/, 'removal_request:*')))].sort();
      // Só o computador baixa o backup, então só nele `backup:ultimo` é esperado.
      // A conta é exata de propósito: uma escrita a mais numa chave permitida
      // também gasta a cota (17 por aparelho; 18 no computador — docs/PAINEL.md §15.2).
      const permitidas = ['admin_password', 'admin_session:*', 'admin_sessions_corte', 'events', 'removal_request:*', ...(toque ? [] : ['backup:ultimo'])];
      const esperadas = toque ? 17 : 18;
      registra(chaves.every(k => permitidas.includes(k)) && w.escritas.length === esperadas,
        `${rotulo}: o fluxo só grava o que deve no KV (${w.escritas.length} escritas)`, { chaves, esperadas });
      // Apagar também é escrita (cota própria do KV): a sessão encerrada e o que
      // o projeto excluído deixava para trás, e mais nada.
      // Chaves distintas: ao cair, o outro aparelho pode ter dois pedidos no ar, e
      // cada um apaga a mesma sessão recusada. São duas sessões (a que saiu e a
      // do outro aparelho) e as sete chaves do projeto.
      const apagadas = [...new Set(w.apagadas)].map(k => k.replace(/^admin_session:.*/, 'admin_session:*'));
      const podeApagar = ['admin_session:*', ...['rosto-estado', 'rosto-resumo', 'rosto-visto', 'rosto-album', 'aviso:pendente', 'aviso:envio', 'aviso:ultimo'].map(p => `${p}:teste-do-roteiro`)];
      registra(apagadas.every(k => podeApagar.includes(k)) && apagadas.length === 1 + podeApagar.length,
        `${rotulo}: o fluxo só apaga o que deve no KV (${apagadas.length} chaves apagadas)`, apagadas);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

// ---- Pedidos feitos pela galeria ("Pedir remoção desta foto") -----------------
// O pedido NÃO esconde a foto (aprovação pelo dono). Três pedidos no mesmo
// álbum: dois de fotos que seguem na galeria (um de menor, com prioridade) e um
// de foto que o próprio dono já tinha escondido. O dono vê a miniatura e o
// álbum e decide por botão — "Remover da galeria" ou "Manter na galeria" — e
// cada decisão acerta o evento no KV (fotosOcultas) e resolve o pedido.
const FA = 'FOTO_PEDIDO_A_01', FB = 'FOTO_PEDIDO_B_02', FC = 'FOTO_PEDIDO_C_03', FD = 'FOTO_JA_OCULTA_04';
const pedidoGaleria = (/** @type {string} */ id, /** @type {string} */ foto, /** @type {Record<string, any>} */ o) => ({
  id, eventSlug: 'formatura-medicina-2026', eventTitle: 'Formatura Medicina 2026', method: 'galeria', origem: 'galeria',
  value: 'https://fotos.lucafchala.com/galeria/formatura-medicina-2026', fotoId: foto, fotoNome: `${foto}.jpg`, motivo: 'eu', prioridade: false, ocultada: false,
  email: 'visitante@example.com', phone: '', message: 'Prefiro não aparecer.', fileName: null, fileBase64: null, resolved: false,
  createdAt: new Date(agora - 600e3).toISOString(), emailStatus: 'sent', confirmEmailStatus: 'sent', ...o,
});
const PEDIDOS_GALERIA = [
  pedidoGaleria('c'.repeat(32), FA, { motivo: 'menor', prioridade: true }),
  pedidoGaleria('d'.repeat(32), FB, { createdAt: new Date(agora - 1200e3).toISOString() }),
  pedidoGaleria('e'.repeat(32), FC, { ocultada: true, motivo: 'outro', createdAt: new Date(agora - 1800e3).toISOString() }),
];
const SEMENTE_GALERIA = {
  events: JSON.stringify([{
    ...EVENTOS[0],
    fotosOcultas: [FC, FD],
  }, ...EVENTOS.slice(1)]),
  categories: JSON.stringify(['Formatura']),
  ...Object.fromEntries(PEDIDOS_GALERIA.map(p => [`removal_request:${p.id}`, JSON.stringify(p)])),
};

// O iPhone roda sem chave do Resend e o computador com uma aceita: o aviso tem
// de dizer a verdade nos dois casos.
for (const [rotulo, viewport, dpr, toque, comEmail] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true, false],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false, true],
])) {
  await cenario(`Pedidos da galeria, ${rotulo}`, async () => {
    const { w, ctx, page, estado } = await abre(viewport, dpr, toque, SEMENTE_GALERIA, comEmail ? { RESEND_API_KEY: 're_roteiro' } : {});
    try {
      const id = rotulo.startsWith('iPhone') ? 'iphone' : 'desktop';
      const evento = () => JSON.parse(/** @type {string} */ (w.kv.get('events'))).find((/** @type {any} */ e) => e.slug === 'formatura-medicina-2026');
      const pedidoNoKv = (/** @type {string} */ i) => JSON.parse(/** @type {string} */ (w.kv.get(`removal_request:${i}`)));
      await aciona(page.locator('nav.nav [data-tab="requests"]'), toque);
      await page.waitForSelector('#tab-requests.active');
      await espera(page, 500);
      await print(page, `${id}-pedidos-galeria`);

      const miniaturas = await page.evaluate(() => [...document.querySelectorAll('#tab-requests .req-foto img')].map(i => /** @type {HTMLImageElement} */ (i).src));
      registra(miniaturas.length === 3 && miniaturas.some(m => m === `https://lh3.googleusercontent.com/d/${FA}=w160`), `${rotulo}: cada pedido da galeria mostra a miniatura da foto (lh3)`, miniaturas);
      const textos = await page.locator('#tab-requests').innerText();
      registra(textos.includes('Pedido pela galeria') && textos.includes('Formatura Medicina 2026') && textos.includes('Responsável por um menor na foto') && /prioridade/i.test(textos),
        `${rotulo}: mostra o álbum, o motivo e a prioridade do menor`, textos.slice(0, 300));
      const links = await page.locator('#tab-requests .req-foto a[href="/galeria/formatura-medicina-2026"]').count();
      registra(links === 3, `${rotulo}: cada pedido leva ao álbum`, links);
      registra(textos.includes('a foto continua na galeria até você decidir') && textos.includes('a foto está oculta da galeria') && !textos.includes('NÃO foi ocultada'),
        `${rotulo}: cada pedido diz se a foto continua na galeria ou já estava oculta`);
      const rotulos = await page.locator('[data-action="decidirFoto"]').allTextContents();
      registra(rotulos.filter(t => t === 'Remover da galeria').length === 3 && rotulos.filter(t => t === 'Manter na galeria').length === 3 && rotulos.length === 6,
        `${rotulo}: cada pedido tem só "Remover da galeria" e "Manter na galeria"`, rotulos);
      if (toque) {
        const pequenos = await alvosPequenos(page, '#tab-requests');
        registra(pequenos.length === 0, `${rotulo}: os botões de Pedidos da galeria têm 44 px`, pequenos.slice(0, 6));
      }

      // "Remover da galeria" no pedido do menor: esconde a foto e resolve.
      await aciona(page.locator(`[data-action="decidirFoto"][data-desfecho="removida"][data-id="${PEDIDOS_GALERIA[0].id}"]`), toque);
      // Envolve menor: em vez do aviso curto, a folha com o passo do Google (#525).
      await page.waitForSelector('.pa-sheet .pa-google[open]', { timeout: 6000 });
      const m1 = (await page.locator('.pa-sheet #pa-aviso').textContent()) || '';
      registra(/Falta tirar do Google/.test(await page.locator('.pa-sheet').innerText()), `${rotulo}: no pedido do menor, a folha diz que falta tirar do Google`);
      const e1 = evento();
      registra(e1.fotosOcultas.includes(FA) && e1.fotosOcultas.includes(FC) && e1.fotosOcultas.includes(FD) && !e1.fotosOcultas.includes(FB)
        && pedidoNoKv(PEDIDOS_GALERIA[0].id).resolved === true && pedidoNoKv(PEDIDOS_GALERIA[0].id).desfecho === 'removida',
        `${rotulo}: "Remover da galeria" esconde a foto e resolve o pedido, sem mexer nas outras`, { aviso: m1, ocultas: e1.fotosOcultas });
      const paraAPessoa = w.emails.filter(e => String(e.para).includes('visitante@example.com')).length;
      if (comEmail) {
        registra(/removida da galeria/i.test(m1) && /A pessoa foi avisada por e-mail/.test(m1) && paraAPessoa === 1,
          `${rotulo}: o aviso confirma a remoção e que a pessoa foi avisada`, { aviso: m1, paraAPessoa });
      } else {
        registra(/removida da galeria/i.test(m1) && /e-mail de aviso não saiu/.test(m1) && !/foi avisada/.test(m1) && paraAPessoa === 0,
          `${rotulo}: sem chave do Resend, o aviso diz que o e-mail não saiu`, { aviso: m1, paraAPessoa });
      }
      await page.keyboard.press('Escape');
      await espera(page, 250);

      // "Manter na galeria": a foto segue visível, nada é escondido.
      await aciona(page.locator(`[data-action="decidirFoto"][data-desfecho="mantida_na_galeria"][data-id="${PEDIDOS_GALERIA[1].id}"]`), toque);
      await aviso(page);
      await espera(page, 600);
      const e2 = evento();
      registra(!e2.fotosOcultas.includes(FB) && e2.fotosOcultas.includes(FA) && e2.fotosOcultas.includes(FD)
        && pedidoNoKv(PEDIDOS_GALERIA[1].id).desfecho === 'mantida_na_galeria' && pedidoNoKv(PEDIDOS_GALERIA[1].id).resolved === true,
        `${rotulo}: "Manter na galeria" resolve o pedido e deixa a foto visível`, { ocultas: e2.fotosOcultas });
      await someAviso(page);

      // Foto que o dono já tinha escondido: "Manter na galeria" a devolve.
      await aciona(page.locator(`[data-action="decidirFoto"][data-desfecho="mantida_na_galeria"][data-id="${PEDIDOS_GALERIA[2].id}"]`), toque);
      await aviso(page);
      await espera(page, 600);
      const e3 = evento();
      registra(!e3.fotosOcultas.includes(FC) && e3.fotosOcultas.includes(FD) && e3.fotosOcultas.includes(FA) && pedidoNoKv(PEDIDOS_GALERIA[2].id).resolved === true,
        `${rotulo}: "Manter na galeria" devolve a foto que o dono tinha escondido`, e3.fotosOcultas);
      registra((await page.locator('#requests-badge').count()) === 0 || !(await page.locator('#requests-badge').isVisible()), `${rotulo}: sem pedidos pendentes, o selo some`);
      // Os resolvidos ficam sob "resolvidas".
      await print(page, `${id}-pedidos-galeria-resolvidos`);
      // (O e-mail de "atendido" não é conferido aqui: este worker local não tem chave do Resend; o teste unitário cobre.)
      registra(estado.erros.length === 0 && estado.csp.length === 0, `${rotulo}: Pedidos da galeria sem erro de JS nem CSP`, [...estado.erros, ...estado.csp]);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

// ---- Fotos removidas a pedido que ainda aparecem (6.20.0, #496) ---------------
// O mesmo arquivo em dois projetos, com identificadores diferentes: três pedidos
// já resolvidos como "removida", cada um com uma cópia no ar no outro projeto, e
// um quarto por decidir (6.22.0, #501: o cartão resolvido diz onde a foto está no Drive).
const COPIAS = [[FA, 'COPIA_NO_OUTRO_A1'], [FB, 'COPIA_NO_OUTRO_B2'], [FC, 'COPIA_NO_OUTRO_C3'], ['FOTO_PEDIDO_D_04', 'COPIA_NO_OUTRO_D4']];
const PEDIDOS_NO_AR = COPIAS.map(([foto], i) => pedidoGaleria('1234'[i].repeat(32), foto, i === 3 ? { motivo: 'menor', prioridade: true } : { resolved: true, desfecho: 'removida', resolvedEmailStatus: 'sent', resolvedAt: new Date(agora - 300e3).toISOString() }));
const SEMENTE_NO_AR = {
  events: JSON.stringify([{ ...EVENTOS[0], fotosOcultas: COPIAS.slice(0, 3).map(c => c[0]), driveUrlInstagram: `https://drive.google.com/drive/folders/${PASTA_IG}` }, ...EVENTOS.slice(1)]),
  categories: JSON.stringify(['Formatura']),
  ...Object.fromEntries(PEDIDOS_NO_AR.map(p => [`removal_request:${p.id}`, JSON.stringify(p)])),
};
function listasNoD1() {
  const db = d1Sqlite();
  for (const [chave, slug, qual] of /** @type {[string, string, number][]} */ ([['p1', EVENTOS[0].slug, 0], ['p3', EVENTOS[2].slug, 1]])) {
    db.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run(chave, slug, 'x', 'h', new Date(agora).toISOString(),
      JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: COPIAS.map((c, i) => [c[qual], 6000, 4000, `LFC-${i}.jpg`, 9_000_000 + i]) }] }));
  }
  return db;
}
for (const [rotulo, viewport, dpr, toque] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false],
])) {
  await cenario(`Fotos removidas ainda no ar, ${rotulo}`, async () => {
    const { w, ctx, page, estado } = await abre(viewport, dpr, toque, SEMENTE_NO_AR, { CONSENT_DB: listasNoD1() });
    try {
      const id = rotulo.startsWith('iPhone') ? 'iphone' : 'desktop';
      const ocultas = () => JSON.parse(/** @type {string} */ (w.kv.get('events'))).find((/** @type {any} */ e) => e.slug === EVENTOS[2].slug).fotosOcultas || [];
      const botao = (/** @type {number} */ i, /** @type {number} */ sim) => page.locator(`[data-action="fotoNoAr"][data-ocultar="${sim}"][data-id="${PEDIDOS_NO_AR[i].id}"]`);
      registra(await page.locator('#requests-badge').textContent() === '4', `${rotulo}: foto removida que ainda aparece conta no selo de Pedidos, junto do que falta decidir`, await page.locator('#requests-badge').textContent());
      await aciona(page.locator('nav.nav [data-tab="requests"]'), toque);
      await page.waitForSelector('#tab-requests.active');
      await espera(page, 500);
      await print(page, `${id}-pedidos-no-ar`);
      const textos = await page.locator('#requests-body').innerText();
      registra(textos.includes('3 fotos removidas a pedido ainda aparecem no site') && textos.split('ainda aparece em: PiauiFut+ 2026').length === 4 && !textos.includes('foto removida da galeria'),
        `${rotulo}: a aba diz quantas são e onde cada uma ainda está`, textos.slice(0, 400));
      if (toque) {
        const pequenos = await alvosPequenos(page, '#tab-requests');
        registra(pequenos.length === 0, `${rotulo}: os botões das fotos no ar têm 44 px`, pequenos.slice(0, 6));
      }

      // O que falta decidir: remover abre a folha do Google, e não manda apagar do Drive (28/12/2026).
      await aciona(page.locator(`[data-action="decidirFoto"][data-desfecho="removida"][data-id="${PEDIDOS_NO_AR[3].id}"]`), toque);
      await page.waitForSelector('.pa-sheet .pa-google[open]', { timeout: 5000 });
      await espera(page, 300);
      const folha = await page.locator('.pa-sheet').innerText();
      registra(/saiu também de: PiauiFut\+ 2026/.test(folha) && /mail/.test(folha) && !/Drive|lixeira/.test(folha), `${rotulo}: remover diz o que saiu do ar, e não manda apagar do Drive`, folha.slice(0, 400));
      // Envolve menor: o passo do Google já vem aberto, com o endereço pronto para copiar (#525).
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: w.url });
      const doGoogle = page.locator('.pa-google[open] [data-endereco]').first();
      const alturaCopiar = Math.round((await doGoogle.boundingBox())?.height || 0);
      await aciona(doGoogle, toque);
      await espera(page, 200);
      const copiado = await page.evaluate(() => window.navigator.clipboard.readText()).catch(e => String(e));
      registra(copiado === `https://fotos.lucafchala.com/f/${COPIAS[3][0]}/` && await doGoogle.innerText() === 'Copiado' && (!toque || alturaCopiar >= 44), `${rotulo}: envolve menor, e o endereço para tirar do Google se copia com um toque`, { copiado, alturaCopiar });
      await print(page, `${id}-pedidos-falta-o-google`);
      await page.keyboard.press('Escape');
      await espera(page, 200);
      registra(await page.locator('.pa-sheet').count() === 0 && await page.evaluate(() => document.activeElement?.id) === 'h-pedidos', `${rotulo}: fechar a folha devolve o foco à aba`, await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
      const recolhidas = page.locator('.req-resolved-toggle').first();
      registra(/^▶ 1 resolvida$/.test((await recolhidas.innerText()).trim()), `${rotulo}: a lista recolhida não cobra o arquivo que fica no Drive`, await recolhidas.innerText());
      await aciona(recolhidas, toque);
      registra(await page.locator(`#req-${PEDIDOS_NO_AR[3].id} a[href^="https://drive.google.com/file/d/"]`).count() === 3, `${rotulo}: o cartão resolvido guarda os três links`);
      // A segunda leitura (a das pastas ao lado) redesenha a aba: a lista aberta não fecha na mão do dono.
      await page.evaluate('completaPedidos(leituraDosPedidos, [])');
      registra(await page.locator(`#req-${PEDIDOS_NO_AR[3].id}`).isVisible() && /^▼/.test(await recolhidas.innerText()), `${rotulo}: completar os cartões deixa aberta a lista que estava aberta`, await recolhidas.innerText());
      await aciona(page.locator(`#req-${PEDIDOS_NO_AR[3].id} [data-fora="1"]`), toque);
      await page.waitForSelector('.confirm-ok', { timeout: 3000 }).catch(() => {});
      const voltou = await page.locator('.confirm-body').innerText().catch(() => '');
      registra(/A pessoa voltou atrás\?/.test(voltou) && /continua oculta/.test(voltou), `${rotulo}: "A pessoa voltou atrás" pergunta antes, e diz que a foto segue oculta`, voltou.slice(0, 200));
      await page.keyboard.press('Escape');
      await espera(page, 250);
      const cores = await page.locator(`#req-${PEDIDOS_NO_AR[3].id} a[href^="https://drive.google.com/file/d/"]`).first().evaluate(a => [getComputedStyle(a).color, getComputedStyle(/** @type {HTMLElement} */ (a.parentElement)).color]);
      registra(cores[0] === cores[1], `${rotulo}: os links do Drive têm a cor do texto, e não o azul do navegador`, cores);
      await print(page, `${id}-pedidos-cartao-no-drive`);

      // A pessoa voltou atrás numa delas: pergunta antes, registra, e a foto fica.
      await aciona(botao(0, 0), toque);
      await page.waitForSelector('.confirm-ok', { timeout: 3000 });
      await aciona(page.locator('.confirm-ok'), toque);
      await aviso(page);
      await espera(page, 500);
      registra(ocultas().join() === COPIAS[3][1] && JSON.parse(/** @type {string} */ (w.kv.get(`removal_request:${PEDIDOS_NO_AR[0].id}`))).desfecho === 'mantida_na_galeria' && await botao(0, 1).count() === 0,
        `${rotulo}: "Deixar na galeria" registra a decisão e tira o aviso, sem ocultar`, ocultas());
      await someAviso(page);

      // As que sobraram, de uma vez.
      await aciona(page.locator('[data-action="ocultaTodasNoAr"]'), toque);
      const m = await aviso(page);
      await espera(page, 500);
      registra(/^2 fotos ocultas/.test(m) && ocultas().sort().join() === [COPIAS[1][1], COPIAS[2][1], COPIAS[3][1]].sort().join(), `${rotulo}: "Ocultar todas" esconde as cópias no outro projeto`, { aviso: m, ocultas: ocultas() });
      registra(!(await page.locator('#requests-badge').isVisible()), `${rotulo}: nada mais no ar, o selo some`);
      await print(page, `${id}-pedidos-no-ar-depois`);

      // A que o dono deixou na galeria segue oculta num projeto e no ar no outro: o
      // bloco do fim da aba a mostra, recolhido, e "Ocultar também" a tira (#507).
      await someAviso(page);
      await aciona(page.locator('nav.nav [data-tab="events"]'), toque);
      await aciona(page.locator('nav.nav [data-tab="requests"]'), toque);
      await page.waitForSelector('#ocultas-fora summary', { timeout: 5000 }).catch(() => {});
      const fora = page.locator('#ocultas-fora');
      registra(await fora.locator('summary').innerText().catch(() => '') === '1 foto oculta num projeto aparece em outro' && await fora.locator('details[open]').count() === 0,
        `${rotulo}: foto oculta num projeto só aparece no fim da aba, recolhida`, await fora.innerText().catch(() => ''));
      await aciona(fora.locator('summary'), toque);
      await espera(page, 200);
      await print(page, `${id}-ocultas-fora`);
      if (toque) {
        const pequenos = await alvosPequenos(page, '#ocultas-fora');
        registra(pequenos.length === 0, `${rotulo}: os botões das ocultas num lugar só têm 44 px`, pequenos);
      }
      await aciona(fora.locator('[data-ocultar="1"]'), toque);
      const mFora = await aviso(page);
      await espera(page, 500);
      registra(/PiauiFut\+ 2026/.test(mFora) && ocultas().includes(COPIAS[0][1]) && await fora.locator('summary').count() === 0, `${rotulo}: "Ocultar também" tira a foto do outro projeto, e o bloco some`, { mFora, ocultas: ocultas() });
      registra(estado.erros.length === 0 && estado.csp.length === 0, `${rotulo}: fotos no ar sem erro de JS nem CSP`, [...estado.erros, ...estado.csp]);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

// ---- Ordem das capas e a busca que perdoa erro -------------------------------
// A primeira capa é a do projeto: arrastar (src/navegador/ordena.js) ou as setas do teclado
// mudam a ordem, e a descrição de cada foto vai junto. Na lista, a busca acha mesmo com a
// palavra escrita errada (src/navegador/busca.js).
for (const [rotulo, viewport, dpr, toque] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false],
])) await cenario(`Ordem das capas, ${rotulo}`, async () => {
  const capas = ['A', 'B', 'C'].map(x => lh(`CAPA_${x}_AAAAAAAAAA`));
  const { w, ctx, page, estado } = await abre(viewport, dpr, toque, { ...SEMENTE, events: JSON.stringify([{ ...EVENTOS[0], photos: capas, thumbnailUrl: capas[0], photoAlts: ['foto A', '', 'foto C'] }, ...EVENTOS.slice(1)]) });
  const ordem = () => page.evaluate(() => ({
    fotos: [...document.querySelectorAll('#photo-list input')].map(i => (/** @type {HTMLInputElement} */ (i).value.match(/CAPA_(.)/) || [])[1]).join(''),
    descricoes: /** @type {HTMLTextAreaElement} */ (document.getElementById('f-photo-alts')).value,
    capa: [...document.querySelectorAll('#photo-list .photo-row')].findIndex(r => r.textContent?.includes('capa da galeria')),
  }));
  await aciona(page.locator('#evt-ev1 [data-action="edit"]'), toque);
  await page.waitForSelector('#overlay.open');
  await aciona(page.locator('#ftab-fotos'), toque);
  const pegas = page.locator('#photo-list .photo-num');
  await pegas.nth(2).scrollIntoViewIfNeeded();
  await page.waitForFunction(() => 'fotosOrdena' in window);
  const de = /** @type {{ x: number, y: number, width: number, height: number }} */ (await pegas.nth(2).boundingBox()), para = /** @type {{ x: number, y: number, width: number, height: number }} */ (await pegas.nth(0).boundingBox());
  const x = de.x + de.width / 2, y0 = de.y + de.height / 2, y1 = para.y + 4;
  if (toque) {
    const cdp = await ctx.newCDPSession(page);
    const toca = (/** @type {'touchStart' | 'touchMove' | 'touchEnd'} */ type, /** @type {number} */ y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await toca('touchStart', y0);
    for (let i = 1; i <= 12; i++) { await toca('touchMove', y0 + (y1 - y0) * i / 12); await page.waitForTimeout(25); }
    await page.waitForTimeout(250);
    await toca('touchEnd', y1);
  } else {
    await page.mouse.move(x, y0);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) { await page.mouse.move(x, y0 + (y1 - y0) * i / 12); await page.waitForTimeout(25); }
    await page.waitForTimeout(250);
    await page.mouse.up();
  }
  await page.waitForTimeout(300);
  const a = await ordem();
  registra(a.fotos === 'CAB' && a.descricoes === 'foto C\nfoto A' && a.capa === 0, `${rotulo}: arrastar a terceira para o alto faz dela a capa, com a descrição junto`, a);
  await pegas.nth(0).focus();
  await page.keyboard.press('ArrowDown');
  const b = await ordem();
  const foco = await page.evaluate(() => document.activeElement?.getAttribute('data-i'));
  registra(b.fotos === 'ACB' && b.descricoes === 'foto A\nfoto C' && foco === '1', `${rotulo}: a seta do teclado também muda a ordem, e o foco segue a foto`, { ...b, foco });
  const salvo = page.waitForRequest(r => r.url().includes('/api/events') && r.method() !== 'GET', { timeout: 8000 });
  await aciona(page.locator('#submit-btn'), toque);
  const corpo = (await salvo).postDataJSON();
  const fotos = (corpo.photos || corpo.event?.photos || []).map((/** @type {string} */ u) => (u.match(/CAPA_(.)/) || [])[1]).join('');
  registra(fotos === 'ACB', `${rotulo}: e é essa ordem que se salva`, fotos || corpo);
  registra(!estado.erros.length && !estado.csp.length, `${rotulo}: ordem das capas sem erro de JS nem CSP`, estado);
  await ctx.close();
  await w.fecha();
});
await cenario('Busca que perdoa erro, na lista de projetos', async () => {
  const { w, ctx, page, estado } = await abre({ width: 1440, height: 900 }, 1, false);
  const busca = async (/** @type {string} */ q) => {
    await page.fill('#evt-search', q);
    await page.waitForTimeout(250);
    return page.evaluate(() => ({ conta: document.getElementById('evt-count')?.textContent, cartoes: [...document.querySelectorAll('#evt-list [id^="evt-ev"]')].map(c => c.id) }));
  };
  const r = { erro: await busca('medcina'), ordem: await busca('joao casamento'), igual: await busca('baile'), nada: await busca('xadrez') };
  registra(r.erro.conta === '1 projeto parecido' && r.erro.cartoes.join() === 'evt-ev1', 'lista: "medcina" acha a Medicina, e diz que é parecido', r.erro);
  registra(r.ordem.cartoes.join() === 'evt-ev2' && r.igual.conta === '1 projeto encontrado', 'lista: sem acento e em qualquer ordem, como antes não fazia', r);
  registra(r.nada.cartoes.length === 0, 'lista: o que não existe continua sem resultado', r.nada);
  registra(!estado.erros.length && !estado.csp.length, 'lista: busca sem erro de JS nem CSP', estado);
  await ctx.close();
  await w.fecha();
});

// ---- QR code do projeto (item k, #251) --------------------------------------
// O navegador desenha o PNG e o SVG, com a marca no meio (src/navegador/qr.js). Aqui
// baixa-se os dois arquivos de verdade e decodifica-se com o jsqr, no tamanho baixado e
// pequeno, como num cartaz visto de longe: o QR tem de levar ao link certo, com o título
// embaixo e sem erro de JS nem de CSP.
/** @param {string} caminho @param {number} [lado] @returns {Promise<{ w: number, h: number, lido: string | null }>} */
async function leQr(caminho, lado) {
  const img = sharp(caminho).flatten({ background: '#fff' });
  const { data, info } = await (lado ? img.resize({ width: lado }) : img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const r = jsQR(new Uint8ClampedArray(data), info.width, info.height);
  return { w: info.width, h: info.height, lido: r && r.data };
}
for (const [rotulo, viewport, dpr, toque] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false],
])) {
  await cenario(`QR code, ${rotulo}`, async () => {
    const { w, ctx, page, estado } = await abre(viewport, dpr, toque);
    try {
      // O QR saiu do menu "⋯": mora no topo da tela de edição do projeto.
      const card = page.locator('#evt-ev1');
      await aciona(card.locator('[data-action="menu"]'), toque);
      registra(await card.locator('.menu .menu-item').count() === 4 && await card.locator('.menu [data-action="qr"]').count() === 0,
        `${rotulo}: o menu "⋯" tem só Destacar, Ocultar, Duplicar e Excluir (QR, pastas e página foram para a edição)`, '');
      await page.keyboard.press('Escape');
      await aciona(card.locator('[data-action="edit"]'), toque);
      await page.waitForSelector('#overlay.open');
      await aciona(page.locator('#fa-qr'), toque);
      await page.waitForSelector('#qr-tela:not([hidden])', { timeout: 15000 });
      const url = (await page.locator('#qr-url').innerText()).trim();
      registra(/\/galeria\/formatura-medicina-2026$/.test(url), `${rotulo}: o QR do projeto com capítulos leva ao índice da galeria`, url);
      if (toque) {
        const pequenos = await alvosPequenos(page, '.qr-sheet');
        registra(pequenos.length === 0, `${rotulo}: os botões do QR têm 44 px`, pequenos);
      }
      registra(await page.locator('#qr-png').isEnabled() && await page.locator('#qr-svg').isEnabled(), `${rotulo}: Baixar PNG e Baixar SVG ficam ativos`);

      // O QR baixado é lido no Node (sharp), não num canvas do navegador: no Chromium 158 (playwright-core 1.65) o page.evaluate
      // logo depois de um download morria com "Execution context was
      // destroyed", até numa aba nova (#302). O que se prova é o arquivo que a
      // pessoa recebe.
      // Toda navegação da aba do painel durante os downloads fica anotada:
      // baixar o QR não pode tirar a pessoa do painel.
      /** @type {string[]} */
      const navegou = [];
      const anotaNav = (/** @type {import('playwright-core').Frame} */ f) => { if (f === page.mainFrame()) navegou.push(f.url().slice(0, 80)); };
      page.on('framenavigated', anotaNav);
      const [dlPng] = await Promise.all([page.waitForEvent('download'), aciona(page.locator('#qr-png'), toque)]);
      const arqPng = await dlPng.path(), png = await leQr(arqPng), deLonge = await leQr(arqPng, 180);
      registra(dlPng.suggestedFilename() === 'qr-formatura-medicina-2026.png' && png.w >= 1000 && png.h > png.w && png.lido === url && deLonge.lido === url,
        `${rotulo}: o PNG baixado é grande e leva ao link, também visto pequeno`, { nome: dlPng.suggestedFilename(), png, deLonge });

      const [dlSvg] = await Promise.all([page.waitForEvent('download'), aciona(page.locator('#qr-svg'), toque)]);
      const texto = readFileSync(await dlSvg.path(), 'utf8');
      const svg = await leQr(await dlSvg.path(), 900);
      registra(dlSvg.suggestedFilename() === 'qr-formatura-medicina-2026.svg' && texto.includes('Formatura Medicina 2026') && texto.includes('data:image/png;base64') && svg.lido === url,
        `${rotulo}: o SVG baixado tem o título embaixo, a marca dentro dele e leva ao link`, { nome: dlSvg.suggestedFilename(), svg });
      await page.waitForTimeout(500);
      page.off('framenavigated', anotaNav);
      registra(navegou.length === 0 && /\/dashboard/.test(page.url()), `${rotulo}: baixar o PNG e o SVG não tira a aba do painel`, { navegou, url: page.url().slice(0, 80) });

      // Seletor de capítulo: o projeto tem três, mais o índice.
      const opcoes = await page.locator('#qr-alvo option').allTextContents();
      registra(await page.locator('#qr-seletor').isVisible() && opcoes.length === CAPITULOS.length + 1,
        `${rotulo}: o seletor do QR lista o índice e os três capítulos`, opcoes);
      await page.selectOption('#qr-alvo', { index: 1 });
      await page.waitForFunction(() => /\/galeria\/[^/]+\/abertura$/.test(((document.getElementById('qr-url') || {}).textContent || '').trim()), null, { timeout: 15000 }).catch(() => {});
      const urlCap = (await page.locator('#qr-url').innerText()).trim();
      registra(/\/galeria\/formatura-medicina-2026\/abertura$/.test(urlCap), `${rotulo}: escolher um capítulo troca o QR para o link dele`, urlCap);

      await page.keyboard.press('Escape');
      await page.waitForSelector('.qr-sheet', { state: 'detached', timeout: 3000 });
      const foco = await page.evaluate(() => !!document.activeElement && document.activeElement.id);
      const aindaAberta = await page.locator('#overlay.open').count() === 1;
      await aciona(page.locator('#overlay button.btn-secondary[data-onclick="closeForm"]'), toque);
      await page.waitForSelector('#overlay.open', { state: 'hidden' });
      const livre = await page.evaluate(() => !(document.getElementById('app') || {}).inert);
      registra(livre && aindaAberta && foco === 'fa-qr', `${rotulo}: Esc fecha o QR, a edição continua aberta com o foco no botão do QR, e fechá-la destrava o painel`, { foco, aindaAberta, livre });
      registra(estado.erros.length === 0 && estado.csp.length === 0, `${rotulo}: QR sem erro de JS nem CSP`, [...estado.erros, ...estado.csp]);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

// ---- Contas: lançar várias doações e conferir ------------------------------
// O que o dono faz no celular com o extrato ao lado. Valores inventados.
for (const [rotulo, viewport, dpr, toque] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false],
])) {
  await cenario(`${rotulo}: Contas`, async () => {
    const doacao = (/** @type {string} */ id, /** @type {string} */ data, /** @type {number} */ centavos) => ({ id, tipo: 'doacao', data, descricao: '', categoria: '', centavos, original: '', devolver: false, estimado: false, nota: '', cada: '' });
    const livro = { rev: 1, publicado: false, nota: '', onde: '', atualizadoEm: '', historico: [], lancamentos: [doacao('d1', '2026-01-10', 2000), doacao('d2', '2026-01-10', 5000), doacao('d3', '2026-01-11', 1000)] };
    const { w, ctx, page, estado } = await abre(viewport, dpr, toque, { ...SEMENTE, contas: JSON.stringify(livro) });
    const texto = async (/** @type {string} */ s) => ((await page.locator(s).textContent()) || '').replace(/\u00a0/g, ' ');
    const temTexto = (/** @type {string} */ s, /** @type {string} */ t) => page.waitForFunction(([a, b]) => ((document.querySelector(a) || {}).textContent || '').includes(b), [s, t], { timeout: 6000 });
    try {
      await aciona(page.locator('nav.nav [data-tab="contas"]'), toque);
      await page.locator('#ct-lista li').first().waitFor();
      const dias = await page.locator('.ct-dia').evaluateAll(es => es.map(e => (e.textContent || '').replace(/\u00a0/g, ' ')));
      registra(dias.join('|') === 'dom, 11/01/20261 doação, R$ 10,00|sáb, 10/01/20262 doações, R$ 70,00', `${rotulo}: Contas: a lista vem por dia, com contagem e soma`, dias);
      if (toque) registra((await alvosPequenos(page, '#tab-contas')).length === 0, `${rotulo}: Contas: alvos de 44 px`, await alvosPequenos(page, '#tab-contas'));
      await page.fill('#ct-data', '2026-01-10');
      await page.fill('#ct-valor', '20');
      const avisou = await texto('#ct-igual');
      await page.press('#ct-valor', 'Enter');
      await temTexto('#ct-aviso', 'Lançado');
      const depois = await page.evaluate(() => ['ct-tipo', 'ct-data', 'ct-valor'].map(id => /** @type {HTMLInputElement} */ (document.getElementById(id)).value).concat((document.activeElement || {}).id || ''));
      registra(avisou.includes('já há um lançamento igual') && (await texto('#ct-aviso')).includes('3 doações, R$ 90,00') && depois.join('|') === 'doacao|2026-01-10||ct-valor',
        `${rotulo}: Contas: repetido avisa sem impedir, a resposta traz a conta do dia, e tipo, data e foco ficam para a próxima`, { avisou, depois });
      await print(page, `contas-${rotulo.split(' ')[0].toLowerCase()}`);
      // Outra aba gravou no meio: nada do digitado se perde, e tentar de novo grava.
      const outro = JSON.parse(String(w.kv.get('contas')));
      w.kv.set('contas', JSON.stringify({ ...outro, rev: outro.rev + 1 }));
      await page.fill('#ct-valor', '33,50');
      await page.press('#ct-valor', 'Enter');
      await temTexto('#ct-aviso', 'mudaram');
      const ficou = await page.inputValue('#ct-valor');
      await page.press('#ct-valor', 'Enter');
      await temTexto('#ct-aviso', 'Lançado');
      registra(ficou === '33,50' && JSON.parse(String(w.kv.get('contas'))).lancamentos.length === 5, `${rotulo}: Contas: com outra aba gravando no meio, o digitado fica e a segunda tentativa grava uma vez só`, ficou);
      // Editar com algo digitado pergunta; apagar mora na edição e confirma.
      await page.fill('#ct-valor', '1');
      await aciona(page.locator('#ct-lista [data-onclick="contasEditar"]').first(), toque);
      const perguntou = await texto('#confirm-title');
      await aciona(page.locator('.confirm-ok'), toque);
      await page.locator('#ct-apagar').waitFor();
      // Enter com o foco em "Cancelar" (onde uma confirmação de apagar começa) já
      // confirmou: tem de cancelar.
      await aciona(page.locator('#ct-apagar'), toque);
      await page.waitForFunction(() => (document.activeElement || {}).className === 'confirm-cancel', null, { timeout: 3000 });
      await page.keyboard.press('Enter');
      await page.locator('.confirm-sheet').waitFor({ state: 'detached' });
      await espera(page, 300);
      registra(await page.locator('#ct-lista li').count() === 5, `${rotulo}: Contas: Enter em "Cancelar" não apaga`);
      await aciona(page.locator('#ct-apagar'), toque);
      await aciona(page.locator('.confirm-ok'), toque);
      await page.waitForFunction(() => document.querySelectorAll('#ct-lista li').length === 4, null, { timeout: 6000 });
      registra(perguntou.includes('Descartar'), `${rotulo}: Contas: editar por cima do que está digitado pergunta antes; apagar confirma`, perguntou);
      // A fatura chegou: o previsto passa a ser o gasto; o custo mensal fica e gera um.
      const antes = JSON.parse(String(w.kv.get('contas')));
      const base = { categoria: 'servidor', original: '', devolver: false, nota: '' };
      w.kv.set('contas', JSON.stringify({ ...antes, rev: antes.rev + 1, lancamentos: [...antes.lancamentos,
        { ...base, id: 'p1', tipo: 'previsto', data: '2026-01-12', descricao: 'Fatura', centavos: 4000, estimado: true, cada: '' },
        { ...base, id: 'f1', tipo: 'fixo', data: '2027-02-01', descricao: 'Servidor', centavos: 3000, estimado: true, cada: 'mes' }] }));
      await page.reload();
      const botoes = page.locator('[data-onclick="contasVirouGasto"]');
      await botoes.first().waitFor();
      if (toque) registra((await alvosPequenos(page, '#tab-contas')).length === 0, `${rotulo}: Contas: "Virou gasto" com alvo de 44 px`, await alvosPequenos(page, '#tab-contas'));
      await print(page, `contas-virou-${rotulo.split(' ')[0].toLowerCase()}`);
      for (const id of ['p1', 'f1']) {
        await aciona(page.locator(`[data-onclick="contasVirouGasto"][data-id="${id}"]`), toque);
        await page.waitForFunction(() => (document.activeElement || {}).id === 'ct-valor', null, { timeout: 3000 });
        await page.fill('#ct-valor', id === 'p1' ? '41,20' : '31,50');
        await page.press('#ct-valor', 'Enter');
        await page.waitForFunction(n => document.querySelectorAll('[data-onclick="contasVirouGasto"]').length === 1 && document.querySelectorAll('#ct-lista li').length === n, id === 'p1' ? 6 : 7, { timeout: 6000 });
      }
      const fim = JSON.parse(String(w.kv.get('contas'))).lancamentos.map((/** @type {any} */ l) => [l.id === 'p1' || l.id === 'f1' ? l.id : 'x', l.tipo, l.centavos, !!l.estimado].join(' '));
      registra(fim.includes('p1 gasto 4120 false') && fim.includes('f1 fixo 3000 true') && fim.includes('x gasto 3150 false') && fim.length === 7, `${rotulo}: Contas: "Virou gasto" troca o previsto e copia o custo mensal, com o valor da fatura`, fim);
      registra(estado.erros.length === 0 && estado.csp.length === 0, `${rotulo}: Contas sem erro de JS nem CSP`, [...estado.erros, ...estado.csp]);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

// ---- Registrar pedido e indicar a foto (#535) -------------------------------
// Alguém pediu pelo WhatsApp: o dono registra com o link da foto. E o pedido que veio
// só com o número ganha a foto. Nos dois, "Remover da galeria" aparece.
for (const [rotulo, viewport, dpr, toque] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false],
])) {
  await cenario(`Registrar pedido, ${rotulo}`, async () => {
    const { w, ctx, page, estado } = await abre(viewport, dpr, toque, SEMENTE, { CONSENT_DB: listasNoD1() });
    const id = toque ? 'iphone' : 'desktop';
    const link = (/** @type {string} */ foto) => `https://fotos.lucafchala.com/galeria/${EVENTOS[0].slug}?foto=${foto}`;
    const pedidos = () => [...w.kv].filter(([k]) => k.startsWith('removal_request:')).map(([, v]) => JSON.parse(v));
    try {
      await aciona(page.locator('nav.nav [data-tab="requests"]'), toque);
      await aciona(page.locator('#btn-registra'), toque);
      await page.waitForSelector('#rp-form', { timeout: 5000 });
      await espera(page, 100);
      registra(await page.evaluate(() => document.activeElement?.id) === 'rp-link', `${rotulo}: registrar pedido: o cursor já está no link da foto`);
      if (toque) { const p = await alvosPequenos(page, '.ti-sheet'); registra(p.length === 0, `${rotulo}: registrar pedido: alvos de 44 px`, p); }
      await verificaAxe(page, registra, `painel: registrar pedido (${rotulo})`, { contexto: '.ti-sheet' });
      const enviar = page.locator('.ti-sheet .confirm-ok');
      await aciona(enviar, toque);
      await page.waitForSelector('#rp-erro:not([hidden])', { timeout: 5000 });
      registra(await page.locator('#rp-erro').innerText() === 'Diga quem pediu.' && await page.locator('#rp-form').count() === 1, `${rotulo}: registrar pedido: em branco, diz o que falta e não fecha`, await page.locator('#rp-erro').innerText());
      await page.fill('#rp-link', link(COPIAS[1][0]));
      await page.selectOption('#rp-motivo', 'menor');
      await page.fill('#rp-mensagem', 'Pediu pelo WhatsApp.');
      await print(page, `${id}-registrar-pedido`);
      await aciona(enviar, toque);
      const dito = await aviso(page);
      const novo = pedidos().find(p => p.method === 'fora');
      registra(/^Pedido registrado em /.test(dito) && novo?.fotoId === COPIAS[1][0] && novo.prioridade === true && await page.locator('#rp-form').count() === 0, `${rotulo}: registrar pedido: grava com a foto e a prioridade de menor`, { dito, novo });
      const cartao = page.locator(`#req-${novo?.id}`);
      registra(await cartao.locator('[data-action="decidirFoto"]').count() === 2 && /registrado por você/.test(await cartao.innerText()) && /responder até/.test(await cartao.innerText()), `${rotulo}: registrar pedido: o cartão tem prazo e "Remover da galeria"`, (await cartao.innerText()).slice(0, 200));
      await someAviso(page);
      // O que veio só com "Foto nº 12".
      const semFoto = page.locator(`#req-${PEDIDOS[0].id}`);
      // Numa máquina lenta os temporizadores da janela atrasam, e se espalham: quem já está
      // digitando não pode perder o foco para o "Fechar", ou o Enter fecha a janela sem enviar.
      await page.evaluate(() => { const de = window.setTimeout; /** @type {any} */ (window).setTimeout = (/** @type {any} */ f, /** @type {number} */ ms, /** @type {any[]} */ ...a) => de(f, ms > 0 && ms < 100 ? (ms - 25) * 40 : ms, ...a); });
      await aciona(semFoto.locator('[data-action="indicaFoto"]'), toque);
      await page.waitForSelector('#rp-form', { timeout: 5000 });
      registra(await page.locator('#rp-form .field').count() === 1, `${rotulo}: indicar a foto: só pede o link`);
      await page.locator('#rp-link').focus();
      await page.keyboard.type('a de camisa azul', { delay: 30 });
      registra(await page.locator('#rp-link').inputValue() === 'a de camisa azul', `${rotulo}: indicar a foto: a janela não tira o foco de quem já está digitando`, await page.evaluate(() => [/** @type {HTMLInputElement} */ (document.getElementById('rp-link')).value, document.activeElement?.id]));
      await page.press('#rp-link', 'Enter');
      await page.waitForSelector('#rp-erro:not([hidden])', { timeout: 5000 });
      await page.fill('#rp-link', link(COPIAS[0][0]));
      await page.press('#rp-link', 'Enter');
      await aviso(page);
      registra(await semFoto.locator('[data-action="decidirFoto"]').count() === 2 && await semFoto.locator('[data-action="indicaFoto"]').count() === 0, `${rotulo}: indicar a foto: o pedido ganha "Remover da galeria"`, (await semFoto.innerText()).slice(0, 200));
      await print(page, `${id}-pedido-registrado`);
      registra(w.emails.length === 0, `${rotulo}: registrar e indicar não mandam e-mail a ninguém`, w.emails);
      registra(estado.erros.length === 0 && estado.csp.length === 0, `${rotulo}: registrar pedido sem erro de JS nem CSP`, [...estado.erros, ...estado.csp]);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

// ---- Dados de uma pessoa (#531) ---------------------------------------------
// Alguém pergunta o que o site guarda sobre ela: procurar, marcar só o que é dela e
// levar a resposta. Pessoas inventadas.
for (const [rotulo, viewport, dpr, toque] of /** @type {const} */ ([
  ['iPhone 390@3', { width: 390, height: 844 }, 3, true],
  ['Computador 1440@1', { width: 1440, height: 900 }, 1, false],
])) {
  await cenario(`Dados de uma pessoa, ${rotulo}`, async () => {
    const db = d1Sqlite();
    for (const [id, nome, cidade] of [['c1', 'Bruna Exemplo Teste', 'São Paulo'], ['c2', 'Bruna', 'Cidade de outra Bruna']]) {
      db.sqlite.prepare('INSERT INTO image_use_consent (id, created_at, event_slug, event_title, drive_target, terms_version, consent_text, consenter_name, turnstile_ok, ip, city) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(id, '2026-11-02T18:30:00.000Z', EVENTOS[0].slug, EVENTOS[0].title, 'full', '2026-10-01', 'Li e aceito os Termos de uso das imagens.', nome, 1, '203.0.113.7', cidade);
    }
    const { w, ctx, page, estado } = await abre(viewport, dpr, toque, SEMENTE, { CONSENT_DB: db });
    const id = toque ? 'iphone' : 'desktop';
    try {
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: w.url });
      await aciona(page.locator('nav.nav [data-tab="settings"]'), toque);
      await aciona(page.locator('#ti-btn'), toque);
      await page.waitForFunction(() => /Escreva/.test(document.getElementById('ti-nota')?.textContent || ''), null, { timeout: 5000 });
      registra(await page.locator('.ti-sheet').count() === 0, `${rotulo}: dados de uma pessoa: em branco, o bloco diz o que falta`);
      await page.fill('#ti-nome', 'bruna exemplo teste');
      await page.press('#ti-nome', 'Enter');
      await page.waitForSelector('.ti-sheet .ti-achado', { timeout: 6000 });
      const marcas = await page.$$eval('.ti-achado input', els => els.map(e => [/** @type {HTMLInputElement} */ (e).value, /** @type {HTMLInputElement} */ (e).checked]));
      registra(JSON.stringify(marcas) === '[["aceite:c1",true],["aceite:c2",false]]', `${rotulo}: dados de uma pessoa: o igual vem marcado, o parecido não`, marcas);
      await espera(page, 100);
      await print(page, `${id}-titular-achados`);
      if (toque) {
        const pequenos = await alvosPequenos(page, '.ti-sheet');
        registra(pequenos.length === 0, `${rotulo}: dados de uma pessoa: alvos de 44 px`, pequenos);
      } else {
        // O Tab passa pelas marcas e pelos "Ver tudo" (antes ele pulava os dois), e não sai da folha.
        /** @type {string[]} */
        const paradas = [];
        for (let i = 0; i < 7; i++) { await page.keyboard.press('Tab'); paradas.push(await page.evaluate(() => (document.activeElement?.closest('.ti-sheet') ? '' : 'FORA ') + document.activeElement?.tagName)); }
        await verificaAxe(page, registra, 'painel: dados de uma pessoa', { contexto: '.ti-sheet' });
        registra(paradas.slice(0, 6).sort().join() === 'BUTTON,BUTTON,INPUT,INPUT,SUMMARY,SUMMARY' && !paradas[6].startsWith('FORA'), `${rotulo}: dados de uma pessoa: o Tab dá a volta por tudo e não sai da folha`, paradas);
      }
      await aciona(page.locator('.ti-achado summary').first(), toque);
      registra(/203\.0\.113\.7/.test(await page.locator('.ti-achado').first().innerText()), `${rotulo}: dados de uma pessoa: "Ver tudo" abre o registro inteiro`);
      await aciona(page.getByRole('button', { name: 'Preparar resposta' }), toque);
      await page.waitForSelector('#ti-resposta:not([hidden])', { timeout: 6000 });
      const texto = await page.inputValue('#ti-texto');
      registra(texto.includes('1. ACEITES DE TEXTOS DO SITE') && texto.includes('São Paulo') && !texto.includes('outra Bruna'), `${rotulo}: dados de uma pessoa: a resposta leva só o que foi marcado`, texto.slice(0, 300));
      const medida = await page.evaluate(() => {
        const c = /** @type {HTMLElement} */ (document.querySelector('.ti-sheet .confirm-body')), t = /** @type {HTMLElement} */ (document.getElementById('ti-texto'));
        return { sobra: c.scrollWidth - c.clientWidth, letra: parseFloat(getComputedStyle(t).fontSize), fundo: getComputedStyle(t).backgroundColor, rolada: t.scrollTop };
      });
      registra(medida.sobra <= 0 && (!toque || medida.letra >= 16) && medida.fundo !== 'rgb(255, 255, 255)' && medida.rolada === 0, `${rotulo}: dados de uma pessoa: a resposta abre do começo, no estilo do painel, sem vazar nem dar zoom no iPhone`, medida);
      await espera(page, 100);
      await print(page, `${id}-titular-resposta`);
      await aciona(page.getByRole('button', { name: 'Copiar resposta' }), toque);
      await page.waitForFunction(() => document.getElementById('ti-passo')?.textContent === 'Copiada', null, { timeout: 4000 });
      const copiado = await page.evaluate(() => navigator.clipboard.readText());
      const [arquivo] = await Promise.all([page.waitForEvent('download', { timeout: 6000 }), aciona(page.locator('#ti-baixa'), toque)]);
      registra(copiado.replace(/\r/g, '') === texto && /^dados-\d{4}-\d{2}-\d{2}\.txt$/.test(arquivo.suggestedFilename()) && readFileSync(await arquivo.path(), 'utf8') === texto,
        `${rotulo}: dados de uma pessoa: copiar e baixar levam a resposta inteira`, arquivo.suggestedFilename());
      await aciona(page.getByRole('button', { name: 'Voltar à lista' }), toque);
      registra(await page.locator('#ti-lista').isVisible() && !await page.locator('#ti-resposta').isVisible(), `${rotulo}: dados de uma pessoa: dá para voltar à lista`);
      await page.keyboard.press('Escape');
      registra(await page.locator('.ti-sheet').count() === 0 && await page.evaluate(() => document.activeElement?.id) === 'ti-btn', `${rotulo}: dados de uma pessoa: fechar devolve o foco ao botão`);
      registra(estado.erros.length === 0 && estado.csp.length === 0, `${rotulo}: dados de uma pessoa sem erro de JS nem CSP`, [...estado.erros, ...estado.csp]);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

// ---- Acessibilidade automática (axe-core), tela de login e painel, claro e escuro
// Um Worker novo por tema; a CSP segue valendo (o axe entra por CDP, ver
// scripts/axe.mjs) e o vigia continua de olho em qualquer mensagem dela.
for (const escuro of [false, true]) {
  const tema = escuro ? 'tema escuro' : 'tema claro';
  await cenario(`axe, ${tema}`, async () => {
    // Com lançamentos: vazia, a lista não mostra ao axe nem um dia nem um botão.
    const w = await sobeWorker({ kv: { ...SEMENTE, contas: JSON.stringify({ rev: 1, lancamentos: [{ id: 'g', tipo: 'gasto', data: '2026-01-10', descricao: 'Servidor', categoria: 'servidor', centavos: 3000, devolver: true }, { id: 'd', tipo: 'doacao', data: '2026-01-10', centavos: 2000 }] }) }, contadores: CONTADORES });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: escuro ? 'dark' : 'light' });
    try {
      const page = await ctx.newPage();
      /** @type {string[]} */
      const csp = [];
      /** @type {string[]} */
      const erros = [];
      page.on('pageerror', e => erros.push(String(e)));
      vigiaCsp(page, csp);
      await page.route(/^https:\/\/lh3\.googleusercontent\.com\//, r => r.fulfill({ contentType: 'image/png', body: PIXEL }));
      // Só a tela de login, antes de entrar (o widget do Turnstile não carrega aqui).
      await page.route(/^https:\/\/challenges\.cloudflare\.com\//, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      await page.goto(w.url + '/dashboard');
      await espera(page, 500);
      await verificaAxe(page, registra, `painel: tela de login (${tema})`);
      await entraNoPainel(page, w.url);
      await espera(page, 800);
      await verificaAxe(page, registra, `painel: lista de eventos (${tema})`);
      await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('nav.nav [data-tab="metrics"]')).click());
      await espera(page, 800);
      await verificaAxe(page, registra, `painel: Métricas (${tema})`);
      await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('mtab-galeria')).click());
      await page.selectOption('#metrics-projeto', 'formatura-medicina-2026');
      await espera(page, 600);
      await verificaAxe(page, registra, `painel: Métricas, aba Galeria com capítulos (${tema})`);
      await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('nav.nav [data-tab="contas"]')).click());
      await page.locator('#ct-lista li').first().waitFor();
      await verificaAxe(page, registra, `painel: Contas (${tema})`);
      registra(csp.length === 0 && erros.length === 0, `axe (${tema}): sem erro de JS nem mensagem de CSP`, [...erros, ...csp]);
    } finally {
      await ctx.close();
      await w.fecha();
    }
  });
}

await browser.close();
fim();
