// Roteiro das NOVIDADES de navegador, dirigindo o Worker de verdade
// (scripts/worker-local.mjs) num Chromium real, em celular (390x844) e, onde
// faz sentido, computador (1440x900):
//
//   1. busca pelo rosto com câmera (3 quadros, cancelar, sem câmera → arquivo);
//   2. controle de acesso: senha, código por e-mail, aprovação, cookie, "Encerrar as entradas";
//   3. validade da galeria (encerrada e faixa dos últimos dias);
//   4. lançamento marcado (contagem, .ics, abertura ao chegar a zero);
//   5. galeria: "Baixar todas" com confirmação, ZIP no computador, faixa "Na faixa";
//   6. painel no celular: abas, menu, edição em tela cheia, Salvar fixo, Entre Nós, Relatório.
//
//   npm run verifica:novidades
//   VERIFICA_PRINTS=/caminho npm run verifica:novidades   # onde salvar as capturas
//   VERIFICA_SO=3,4 npm run verifica:novidades            # só estes itens
//
// A AWS e o Google são simulados (page.route e `externo`); o resto é o código
// do site. Câmera: Chromium com --use-fake-device-for-media-stream.

/* global document, window, localStorage, navigator, getComputedStyle, innerHeight, innerWidth, btoa */
import { mkdirSync, writeFileSync } from 'node:fs';
import { abreNavegador } from './roteiro.mjs';
import { sobeWorker, entraNoPainel } from './worker-local.mjs';
import { vigiaCsp, provaOVigia } from './vigia-csp.mjs';
import { hashPassword } from '../src/cripto.js';
import { normalizaListaDeEmails, gravaListaDeEmails } from '../src/controle.js';
import { d1Sqlite } from '../tests/helpers/d1.js';
import { r2Falso } from '../tests/helpers/r2.js';
import { fakeCaches } from '../tests/helpers/caches.js';

const PRINTS = process.env.VERIFICA_PRINTS || '';
if (PRINTS) mkdirSync(PRINTS, { recursive: true });
const SO = process.env.VERIFICA_SO ? new Set(process.env.VERIFICA_SO.split(',')) : null;

/** @type {{ ok: boolean, nome: string, detalhe: string }[]} */
const resultados = [];
/** @param {boolean} ok @param {string} nome @param {unknown} [detalhe] */
const registra = (ok, nome, detalhe = '') => resultados.push({ ok, nome, detalhe: typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe) });
/** @param {string} item @param {string} nome @param {() => Promise<void>} fn */
async function cenario(item, nome, fn) {
  if (SO && !SO.has(item)) return;
  try { await fn(); } catch (e) {
    registra(false, `${item}. ${nome}: o cenário quebrou`, String(e instanceof Error ? e.stack || e.message : e).split('\n').slice(0, 3).join(' | '));
  }
}

// ---- O mundo de mentira ----------------------------------------------------
/** @type {any} */ (globalThis).caches = fakeCaches();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const RAIZ_A = 'RAIZ_PASTA_A001';
const RAIZ_B = 'RAIZ_PASTA_B001';
const SUB_FESTA = 'SUB_FESTA_00001';
const SUB_SHOW = 'SUB_SHOW_000001';
const foto = (/** @type {string} */ id, /** @type {string} */ nome) => ({ id, name: nome, mimeType: 'image/jpeg', size: '150000', imageMediaMetadata: { width: 3000, height: 2000 } });
const fotos = (/** @type {string} */ p, /** @type {number} */ n) => Array.from({ length: n }, (_, i) => foto(`${p}${String(i).padStart(8, '0')}`, `${p}-${i + 1}.jpg`));
/** @type {Record<string, any[]>} */
const ARVORE = {
  [RAIZ_A]: [{ id: SUB_FESTA, name: 'Festa', mimeType: 'application/vnd.google-apps.folder' }, { id: SUB_SHOW, name: 'Show', mimeType: 'application/vnd.google-apps.folder' }],
  [SUB_FESTA]: fotos('FESTA', 14),
  [SUB_SHOW]: fotos('SHOW_', 4),
  [RAIZ_B]: fotos('UNICA', 14),
};
/** @param {URL} url */
function googleFalso(url) {
  if (url.host === 'lh3.googleusercontent.com') return new Response(PNG, { headers: { 'Content-Type': 'image/png' } });
  if (url.host !== 'www.googleapis.com') return null;
  if (url.pathname === '/drive/v3/files') {
    const id = (url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1] || '';
    const lista = ARVORE[id];
    return lista ? Response.json({ files: lista }) : Response.json({ error: { code: 404, message: 'not found', errors: [{ reason: 'notFound' }] } }, { status: 404 });
  }
  if (url.pathname.startsWith('/drive/v3/files/')) {
    const id = url.pathname.split('/').pop() || '';
    return new Response(Buffer.concat([Buffer.from(Array.from({ length: 256 }, (_, i) => i)), Buffer.from(`ARQUIVO:${id}`)]), { headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(256 + 8 + id.length) } });
  }
  return null;
}

const TURNSTILE_FALSO = `window.turnstile = {
  render(sel, o) { window.__o = o; setTimeout(function () { o.callback('tok' + Math.random()); }, 150); return 'w1'; },
  reset() { var o = window.__o; if (o) setTimeout(function () { o.callback('tok' + Math.random()); }, 150); },
  execute() {}, remove() {}, getResponse() { return ''; },
};`;

const db = d1Sqlite();
const r2 = r2Falso();
const SENHA_PROJETO = 'senha-do-projeto-1';
const senhaHash = await hashPassword(SENHA_PROJETO);
const agoraMs = Date.now();
const iso = (/** @type {number} */ ms) => new Date(agoraMs + ms).toISOString();
const DIA = 864e5;
const base = { status: 'entregue', visible: true, comingSoon: false, accessType: 'public', date: '2026-10-10', photos: [] };
/** @type {any[]} */
const EVENTOS = [
  // Rosto + painel + faixa: com capítulos (Festa e Show).
  { ...base, id: '1', slug: 'formatura', title: 'Formatura 2026', driveUrl: `https://drive.google.com/drive/folders/${RAIZ_A}`, galeriaCapitulos: true, buscaRosto: true, pinned: true },
  // Página única com 14 fotos: "Baixar todas", ZIP, "Na faixa".
  { ...base, id: '2', slug: 'unica', title: 'Galeria Única', driveUrl: `https://drive.google.com/drive/folders/${RAIZ_B}`, galeriaCapitulos: false },
  // Controle de acesso: senha + e-mail + aprovação.
  { ...base, id: '3', slug: 'controlada', title: 'Projeto Controlado', driveUrl: `https://drive.google.com/drive/folders/${RAIZ_B}`, galeriaCapitulos: false, controleSenha: senhaHash, controleEmail: true, controleAprovacao: true, controleDias: 7 },
  // Validade: vencida e nos próximos dias.
  { ...base, id: '4', slug: 'vencida', title: 'Galeria Vencida', driveUrl: `https://drive.google.com/drive/folders/${RAIZ_B}`, galeriaCapitulos: false, disponivelAte: iso(-2 * DIA) },
  { ...base, id: '5', slug: 'avisada', title: 'Galeria no Fim', driveUrl: `https://drive.google.com/drive/folders/${RAIZ_B}`, galeriaCapitulos: false, disponivelAte: iso(5 * DIA) },
  // Com texto de abertura (Entre Nós): a aba "Entre Nós" do painel só vale para ele.
  { ...base, id: '7', slug: 'abertura', title: 'Álbum com Abertura', driveUrl: `https://drive.google.com/drive/folders/${RAIZ_A}`, galeriaCapitulos: true, galeriaAbertura: 'Um texto de abertura para a turma.' },
  // Lançamento daqui a ~9 s, com contagem.
  { ...base, id: '6', slug: 'lanca', title: 'Projeto no Forno', driveUrl: `https://drive.google.com/drive/folders/${RAIZ_B}`, galeriaCapitulos: false, comingSoon: true, visible: false, lancarEm: iso(9000), lancarContagem: true },
];

/** @type {{ para: unknown, assunto: unknown, corpo: string }[]} */
const correios = [];
const w = await sobeWorker({
  kv: { events: JSON.stringify(EVENTOS) },
  env: {
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDoRoteiro', CONSENT_DB: db, FOTOS_R2: r2, RESEND_API_KEY: 're_roteiro',
    AWS_ACCESS_KEY_ID: 'AKIAROTEIRO', AWS_SECRET_ACCESS_KEY: 'segredo-roteiro', AWS_REGION: 'us-east-1',
  },
  externo: url => googleFalso(url),
});
// O corpo do e-mail (o código de 6 números), que o worker-local não guarda.
{
  const anterior = globalThis.fetch;
  globalThis.fetch = async (entrada, init) => {
    const u = new URL(typeof entrada === 'string' || entrada instanceof URL ? String(entrada) : entrada.url);
    if (u.host === 'api.resend.com') {
      try { const c = JSON.parse(String(init && init.body || '{}')); correios.push({ para: c.to, assunto: c.subject, corpo: String(c.html || '') + ' ' + String(c.text || '') }); } catch { /* */ }
    }
    return anterior(entrada, init);
  };
}
await gravaListaDeEmails(db, 'controlada', normalizaListaDeEmails('aluna@exemplo.com').entradas);

const browser = await abreNavegador({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  // A memória de páginas ligada, como para quem usa: é dela que o botão voltar tira a tela
  // anterior, e o Playwright a desliga.
  ignoreDefaultArgs: ['--disable-back-forward-cache'],
});
// Antes de tudo: "sem violação de CSP" só vale com o vigia provado.
await provaOVigia(browser, registra);
/** @param {{ celular?: boolean, permissoes?: string[] }} [o] */
async function aparelho(o = {}) {
  const celular = o.celular !== false;
  const ctx = await browser.newContext({
    viewport: celular ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 1, hasTouch: celular, isMobile: celular,
    acceptDownloads: true, ...(o.permissoes ? { permissions: o.permissoes } : {}),
  });
  await ctx.addInitScript(() => { localStorage.setItem('cookies-ok', '1'); });
  const page = await ctx.newPage();
  const estado = { erros: /** @type {string[]} */ ([]), csp: /** @type {string[]} */ ([]) };
  // A saída da galeria para uma página sem a transição: o Chrome avisa como erro, sem efeito na tela.
  page.on('pageerror', e => { if (!/Transition was aborted because of invalid state/.test(String(e))) estado.erros.push(String(e).slice(0, 200)); });
  vigiaCsp(page, estado.csp);
  await page.route(/^https:\/\/challenges\.cloudflare\.com\//, r => r.fulfill({ contentType: 'text/javascript', body: TURNSTILE_FALSO }));
  return { ctx, page, estado };
}
const foto1 = (/** @type {import('playwright-core').Page} */ page, /** @type {string} */ nome) => PRINTS ? page.screenshot({ path: `${PRINTS}/${nome}.png` }) : Promise.resolve();
const txt = async (/** @type {import('playwright-core').Page} */ page, /** @type {string} */ sel) => ((await page.locator(sel).first().textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
/** @param {{ estado: { erros: string[], csp: string[] } }} a @param {string} onde */
const limpo = (a, onde) => registra(a.estado.erros.length === 0 && a.estado.csp.length === 0, `${onde}: sem erro de script nem de CSP`, { erros: a.estado.erros, csp: a.estado.csp });

// ============================================================================
// 3. Validade
// ============================================================================
await cenario('3', 'validade', async () => {
  const a = await aparelho();
  const r = await a.page.goto(`${w.url}/galeria/vencida`);
  const corpo = await txt(a.page, 'body');
  registra(r?.status() === 410 && /encerrad|não está mais|disponível até/i.test(corpo), '3. Disponível até passado: tela de galeria encerrada (410)', { status: r?.status(), corpo: corpo.slice(0, 160) });
  await foto1(a.page, '3-vencida-390');
  const r2_ = await a.page.goto(`${w.url}/vencida`);
  registra(r2_?.status() === 410 && /encerrad|não está mais|disponível até/i.test(await txt(a.page, 'body')), '3. A página do projeto vencido também não entrega a galeria (410)', { status: r2_?.status() });
  await a.page.goto(`${w.url}/galeria/avisada`);
  const faixa = await a.page.evaluate(() => { const m = [...document.querySelectorAll('*')].find(e => /Disponível até \d/.test(e.textContent || '') && e.children.length === 0); return m ? { t: (m.textContent || '').trim(), visivel: !!(m.getBoundingClientRect().height) } : null; });
  registra(!!faixa && faixa.visivel, '3. Com data nos próximos 14 dias: faixa "Disponível até DD/MM" na galeria', faixa);
  await foto1(a.page, '3-faixa-aviso-390');
  limpo(a, '3. Validade');
  await a.ctx.close();
});

// ============================================================================
// 4. Lançamento marcado
// ============================================================================
await cenario('4', 'lançamento', async () => {
  const a = await aparelho();
  await a.page.goto(`${w.url}/lanca`);
  const relogio = await a.page.locator('#relogio').count();
  const s0 = await txt(a.page, '#r-s');
  registra(relogio === 1 && /\d/.test(s0), '4. Tela de espera com contagem regressiva', { relogio, s0, corpo: (await txt(a.page, 'body')).slice(0, 120) });
  await foto1(a.page, '4-espera-390');
  await a.page.waitForTimeout(2200);
  const s1 = await txt(a.page, '#r-s');
  registra(s1 !== s0, '4. O relógio anda', { s0, s1 });
  const ics = await a.page.evaluate(async () => { const r = await fetch('/api/lancamento/lanca.ics'); return { status: r.status, tipo: r.headers.get('content-type'), disp: r.headers.get('content-disposition'), corpo: (await r.text()).slice(0, 400) }; });
  registra(ics.status === 200 && /^text\/calendar\b/.test(ics.tipo || '') && /BEGIN:VCALENDAR/.test(ics.corpo) && /BEGIN:VEVENT/.test(ics.corpo) && /attachment/.test(ics.disp || ''), '4. O .ics baixa (text/calendar, attachment, VEVENT)', ics);
  // O botão de agenda de verdade baixa um arquivo?
  const botaoIcs = a.page.locator('a[href*=".ics"]').first();
  if (await botaoIcs.count()) {
    const [dl] = await Promise.all([a.page.waitForEvent('download', { timeout: 8000 }).catch(() => null), botaoIcs.click()]);
    registra(!!dl && /\.ics$/.test(dl.suggestedFilename()), '4. O botão "Adicionar à agenda" baixa o .ics', dl && dl.suggestedFilename());
  } else registra(false, '4. Botão do .ics ausente na tela de espera');
  // Ao chegar a zero, abre (a página recarrega 1,5 s depois).
  await a.page.waitForFunction(() => !document.getElementById('relogio'), null, { timeout: 25000 }).catch(() => {});
  const aberto = await a.page.locator('#relogio').count() === 0;
  registra(aberto, '4. Ao chegar a zero a página recarrega e abre o projeto', { url: a.page.url(), corpo: (await txt(a.page, 'body')).slice(0, 100) });
  await foto1(a.page, '4-aberto-390');
  const depois = await a.page.evaluate(async () => (await fetch('/api/lancamento/lanca.ics')).status);
  registra(depois === 404, '4. Depois de aberto o .ics some (404)', depois);
  limpo(a, '4. Lançamento');
  await a.ctx.close();
});

// ============================================================================
// 2. Controle de acesso
// ============================================================================
await cenario('2', 'controle de acesso', async () => {
  const a = await aparelho();
  const { page } = a;
  const url = `${w.url}/galeria/controlada`;
  await page.goto(url);
  registra(await page.locator('#en-senha-form').count() === 1 && await page.locator('#en-email-form').count() === 1 && await page.locator('#en-aprov-link').count() === 1, '2. Tela de entrada mostra os 3 métodos (senha, e-mail, pedir acesso)', (await txt(page, 'body')).slice(0, 120));
  await foto1(page, '2-entrada-390');
  // Senha errada.
  await page.waitForTimeout(3300);
  await page.fill('#en-senha-campo', 'senha-errada-xx');
  await page.click('#en-senha-btn');
  await page.waitForFunction(() => (document.getElementById('en-senha-msg')?.textContent || '').trim().length > 0, null, { timeout: 8000 }).catch(() => {});
  const erro = await txt(page, '#en-senha-msg');
  registra(/incorret/i.test(erro) && await page.locator('#en-senha-form').count() === 1, '2. Senha errada: mensagem e continua na entrada', erro);
  await foto1(page, '2-senha-errada-390');
  // Senha certa.
  await page.fill('#en-senha-campo', SENHA_PROJETO);
  await Promise.all([page.waitForNavigation({ timeout: 10000 }).catch(() => {}), page.click('#en-senha-btn')]);
  await page.waitForTimeout(800);
  const entrou = await page.locator('#en-senha-form').count() === 0;
  registra(entrou, '2. Senha certa: entra na galeria', { url: page.url(), corpo: (await txt(page, 'body')).slice(0, 80) });
  await foto1(page, '2-entrou-senha-390');
  const ck = (await a.ctx.cookies()).find(c => c.name === 'ctrl_controlada');
  registra(!!ck && ck.httpOnly && ck.secure === true, '2. Cookie ctrl_controlada HttpOnly e Secure', ck && { httpOnly: ck.httpOnly, secure: ck.secure, sameSite: ck.sameSite, exp: ck.expires });
  await page.reload();
  registra(await page.locator('#en-senha-form').count() === 0, '2. O cookie mantém a entrada depois de recarregar');
  limpo(a, '2. Senha');

  // Código por e-mail (outro aparelho, sem cookie).
  const b = await aparelho();
  await b.page.goto(url);
  await b.page.waitForTimeout(3300);
  await b.page.fill('#en-email-campo', 'intrusa@exemplo.com');
  await b.page.click('#en-email-btn');
  await b.page.waitForSelector('#en-codigo-form:not([hidden])', { timeout: 8000 }).catch(() => {});
  await b.page.click('#en-outro-email').catch(() => {});
  await b.page.fill('#en-email-campo', 'aluna@exemplo.com');
  await b.page.click('#en-email-btn');
  // O envio roda em waitUntil, depois da resposta: espera o e-mail chegar.
  const daAluna = () => correios.filter(c => String(c.para).includes('aluna')).pop();
  for (let i = 0; i < 80 && !daAluna(); i++) await b.page.waitForTimeout(100);
  const msg = daAluna();
  // Só depois do e-mail da lista (e de uma folga): o da intrusa, pedido antes,
  // já teria chegado.
  await b.page.waitForTimeout(700);
  registra(!!msg && !correios.some(c => String(c.para).includes('intrusa')), '2. E-mail fora da lista: nenhum código é enviado', correios.map(c => c.para));
  const codigo = msg && (msg.corpo.match(/\b(\d{6})\b/) || [])[1];
  registra(!!codigo, '2. Código por e-mail chega à pessoa da lista (interceptado no Resend)', msg && { assunto: msg.assunto, codigo });
  await foto1(b.page, '2-codigo-390');
  await b.page.fill('#en-codigo-campo', '000000');
  await b.page.click('#en-codigo-btn');
  await b.page.waitForTimeout(1200);
  registra(/incorret/i.test(await txt(b.page, '#en-email-msg')), '2. Código errado é recusado', await txt(b.page, '#en-email-msg'));
  await b.page.fill('#en-codigo-campo', codigo || '');
  await Promise.all([b.page.waitForNavigation({ timeout: 10000 }).catch(() => {}), b.page.click('#en-codigo-btn')]);
  await b.page.waitForTimeout(1000);
  registra(await b.page.locator('#en-email-form').count() === 0 && await b.page.locator('#en-senha-form').count() === 0, '2. Código certo: entra na galeria', { url: b.page.url() });
  limpo(b, '2. Código');
  await b.ctx.close();

  // Aprovação: o visitante pede (3 quadros da câmera), o dono aprova, o aparelho entra.
  const c = await aparelho();
  await c.page.addInitScript(() => { const agora = Date.now; let mais = 0; Date.now = () => agora() + mais; /** @type {any} */ (window).__adianta = (/** @type {number} */ ms) => { mais = ms; document.dispatchEvent(new window.Event('visibilitychange')); }; });
  await c.page.goto(`${url}?entrar=pedido`);
  await foto1(c.page, '2-pedido-390');
  // Aba aberta há 3 h, sem ninguém ter começado: a página se renova sozinha (o
  // desafio da câmera vence em 2 h, e a recusa vinha só no fim).
  await Promise.all([
    c.page.waitForNavigation({ timeout: 8000 }).catch(() => {}),
    c.page.evaluate(() => { /** @type {any} */ (window).__velha = 1; /** @type {any} */ (window).__adianta(3 * 3600_000); }),
  ]);
  registra(await c.page.evaluate(() => !(/** @type {any} */ (window).__velha)) && await c.page.locator('#ac-comecar:visible').count() === 1, '2. Pedido de acesso aberto há 3 h: a página se renova antes de começar', c.page.url());
  await c.page.click('#ac-comecar');
  await c.page.fill('#ac-nome', 'Beatriz Souza');
  await c.page.click('[data-vai="2"]');
  await c.page.click('#ac-turma');
  await c.page.click('[data-vai="3"]').catch(() => {});
  await c.page.waitForSelector('#ac-tirar:visible', { timeout: 5000 });
  // Voltar no meio da captura: ao retornar, o botão da câmera tem de estar lá.
  await c.page.click('#ac-tirar');
  await c.page.waitForTimeout(1200);
  await c.page.click('#ac-voltar');
  await c.page.click('#ac-turma');
  await c.page.waitForSelector('[data-p="3"]:not([hidden])', { timeout: 5000 });
  registra(await c.page.locator('#ac-tirar:visible:enabled').count() === 1 && !(await c.page.locator('#ac-erro:visible').count()), '2. Voltar no meio da câmera e retornar: o botão de abrir a câmera está lá', await txt(c.page, '[data-p="3"]'));
  await c.page.click('#ac-tirar');
  await c.page.waitForSelector('#ac-usar:not([hidden])', { timeout: 25000 });
  await foto1(c.page, '2-pedido-camera-pronta-390');
  await c.page.click('#ac-usar');
  await c.page.check('#ac-aceite');
  await c.page.waitForTimeout(3300);
  await c.page.click('#ac-enviar');
  await c.page.waitForSelector('[data-p="5"]:not([hidden])', { timeout: 15000 }).catch(() => {});
  registra(await c.page.locator('[data-p="5"]:not([hidden])').count() === 1, '2. Pedido de acesso enviado (3 quadros da câmera) e tela "Pedido enviado"', (await txt(c.page, '#ac-erro')) || (await txt(c.page, 'body')).slice(0, 100));
  await foto1(c.page, '2-pedido-enviado-390');
  limpo(c, '2. Pedido de acesso');

  const dono = await aparelho({ celular: false });
  await entraNoPainel(dono.page, w.url);
  await dono.page.goto(`${w.url}/acesso/controlada`);
  await dono.page.waitForSelector('#pd-pendentes .pd-item, #pd-pendentes button', { timeout: 8000 }).catch(() => {});
  registra(/Beatriz/.test(await txt(dono.page, '#pd-pendentes')), '2. Tela de aprovação lista o pedido pendente (nome, quadros)', (await txt(dono.page, '#pd-pendentes')).slice(0, 120));
  await foto1(dono.page, '2-aprovacao-pendente-1440');
  await dono.page.getByRole('button', { name: 'Aprovar' }).first().click();
  await dono.page.waitForTimeout(1200);
  await foto1(dono.page, '2-aprovacao-depois-1440');
  registra(/Beatriz/.test(await txt(dono.page, '#pd-pessoas')), '2. Aprovado: a pessoa aparece em "Quem já entrou"', (await txt(dono.page, '#pd-pessoas')).slice(0, 100));
  // A entrada mostra "Meu pedido de acesso" ("Ver o meu pedido"): o toque troca o pedido pelo cookie.
  await c.page.goto(url);
  await c.page.click('#en-aprov-link');
  await c.page.waitForLoadState('load');
  await c.page.waitForTimeout(1500);
  registra(await c.page.locator('#en').count() === 0 && (await c.ctx.cookies()).some(k => k.name === 'acesso_controlada'), '2. Aparelho aprovado entra na galeria (cookie acesso_controlada)', { url: c.page.url(), cookies: (await c.ctx.cookies()).map(k => k.name) });
  await foto1(c.page, '2-aprovado-entrou-390');

  // Era um celular emprestado: sair fecha a galeria aqui, apaga o que o site guardou e
  // devolve a vaga (#533).
  const dentroDela = () => db.sqlite.prepare("SELECT COUNT(*) AS n FROM acesso_aparelho WHERE cancelado_em = ''").get()?.n;
  await c.page.evaluate(() => { localStorage.setItem('gal-ultima:controlada', '{}'); });
  // O cache sai em segundo plano: o pedido tem de sobreviver à troca de página. (Com a
  // rede interceptada, como aqui, o Chromium não usa cache: não dá para ver o arquivo sumir.)
  const pediuCache = c.page.waitForRequest(r => new URL(r.url()).pathname === '/api/limpa-cache' && r.method() === 'POST', { timeout: 15000 }).then(() => true, () => false);
  const antesDeSair = dentroDela();
  await c.page.click('.vd-aviso summary');
  const toques = await c.page.$$eval('.vd-aviso summary, .vd-aviso button', els => els.map(x => Math.round(x.getBoundingClientRect().height)));
  const larga = await c.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  registra(toques.length === 2 && toques.every(h => h >= 44) && larga <= 0, '2. Sair deste aparelho: toques de 44 px, sem vazar para o lado', { toques, larga });
  await foto1(c.page, '2-sair-390');
  // Passa por uma página que limpa o navegador: o destino é o que diz "Você saiu".
  await c.page.click('.vd-aviso button');
  await c.page.waitForURL(/[?]saiu=1/, { timeout: 15000 }).catch(() => {});
  const sobrou = { url: c.page.url(), aviso: await txt(c.page, '.ac-aviso'), cookies: (await c.ctx.cookies()).map(k => k.name).filter(k => /^(?:acesso|pedido|ctrl)_/.test(k)), guardado: await c.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gal-')).length), aparelhos: `${antesDeSair} → ${dentroDela()}` };
  registra(/Você saiu deste aparelho/.test(sobrou.aviso) && await c.page.locator('#en-senha-form').count() === 1 && !sobrou.cookies.length && sobrou.guardado === 0 && antesDeSair === 1 && dentroDela() === 0,
    '2. Sair deste aparelho: volta à entrada, sem cookie, sem nada guardado e com a vaga livre', sobrou);
  await foto1(c.page, '2-saiu-390');
  registra(await pediuCache, '2. Sair deste aparelho: o pedido para apagar o cache sai junto');
  await c.page.goBack().catch(() => {});
  await c.page.waitForTimeout(800);
  registra(await c.page.locator('.vd-aviso details').count() === 0 && await c.page.locator('a[data-pswp-width], .g-foto, [data-foto]').count() === 0, '2. Sair deste aparelho: o botão voltar não mostra as fotos', c.page.url());
  limpo(c, '2. Sair deste aparelho');

  // Quem pediu muda de ideia: cancela na tela "Pedido enviado", e as fotos do rosto
  // somem do armazenamento na hora (#528).
  const doRosto = () => [...r2.objetos.keys()].filter(k => k.startsWith('acesso/controlada/')).length;
  const antesDela = doRosto();
  const e = await aparelho();
  await e.page.goto(`${url}?entrar=pedido`);
  await e.page.click('#ac-comecar');
  await e.page.fill('#ac-nome', 'Carla Lima');
  await e.page.click('[data-vai="2"]');
  await e.page.click('#ac-turma');
  await e.page.click('#ac-tirar', { timeout: 8000 });
  await e.page.waitForSelector('#ac-usar:not([hidden])', { timeout: 25000 });
  await e.page.click('#ac-usar');
  await e.page.check('#ac-aceite');
  await e.page.waitForTimeout(3300);
  await e.page.click('#ac-enviar');
  await e.page.waitForSelector('[data-p="5"]:not([hidden])', { timeout: 15000 });
  registra(doRosto() === antesDela + 3, '2. Cancelar o pedido: antes, as três fotos do rosto estão guardadas', { antes: antesDela, agora: doRosto() });
  await e.page.click('[data-p="5"] .ac-desiste summary');
  const altos = await e.page.$$eval('[data-p="5"] .ac-desiste summary, [data-p="5"] .ac-desiste button', els => els.map(x => Math.round(x.getBoundingClientRect().height)));
  registra(altos.length === 2 && altos.every(h => h >= 44), '2. Cancelar o pedido: os dois toques têm 44 px', altos);
  await foto1(e.page, '2-cancelar-pedido-390');
  await Promise.all([e.page.waitForNavigation({ timeout: 10000 }).catch(() => {}), e.page.click('[data-p="5"] .ac-desiste button')]);
  registra(/Pedido cancelado\. As fotos do seu rosto foram apagadas\./.test(await txt(e.page, '.ac-aviso')) && await e.page.locator('#ac-comecar:visible').count() === 1,
    '2. Cancelar o pedido: a página confirma, e dá para pedir de novo', { url: e.page.url(), aviso: await txt(e.page, '.ac-aviso') });
  registra(doRosto() === antesDela, '2. Cancelar o pedido: as três fotos do rosto saíram do armazenamento', { antes: antesDela, agora: doRosto() });
  await foto1(e.page, '2-pedido-cancelado-390');
  limpo(e, '2. Cancelar o pedido');
  await e.ctx.close();

  // "Encerrar as entradas" no painel derruba senha e e-mail (a aprovação é à parte).
  const painel = await aparelho();
  await entraNoPainel(painel.page, w.url);
  await painel.page.locator('#evt-3 [data-action="edit"]').click();
  await painel.page.waitForSelector('#overlay.open');
  await painel.page.locator('#ftab-acesso').click();
  await foto1(painel.page, '2-painel-acesso-390');
  await painel.page.locator('[data-onclick="encerraEntradas"]').click();
  await painel.page.locator('.confirm-ok, .confirm-yes, button:has-text("Encerrar")').last().click();
  await painel.page.waitForTimeout(1200);
  await painel.ctx.close();
  await a.page.reload();
  registra(await a.page.locator('#en-senha-form').count() === 1, '2. Depois de "Encerrar as entradas" o cookie da senha cai (volta à entrada)', { url: a.page.url() });
  await foto1(a.page, '2-encerrado-390');
  await c.page.reload();
  registra(await c.page.locator('#en').count() === 0, '2. A pessoa aprovada continua dentro (a aprovação é gerida em /acesso)', '');
  await dono.ctx.close();
  await c.ctx.close();
  await a.ctx.close();
});

// ============================================================================
// 5. Galeria: Baixar todas, ZIP, "Na faixa"
// ============================================================================
await cenario('5', 'galeria: baixar todas, ZIP, faixa', async () => {
  // Celular: "Baixar tudo" -> "Baixar todas (14)" -> confirmação (14 > 10).
  const m = await aparelho();
  await m.page.goto(`${w.url}/galeria/unica`);
  await m.page.waitForSelector('[data-acao="baixar-tudo"]');
  await m.page.click('[data-acao="baixar-tudo"]');
  await foto1(m.page, '5-baixar-tudo-390');
  const opcaoTodas = m.page.locator('#g-folha button:has-text("Baixar todas"), .g-folha button:has-text("Baixar todas"), button:has-text("Baixar todas (14)")').first();
  // A folha vem num segundo arquivo (galeria-extra, #254), pedido no 1º toque.
  await opcaoTodas.waitFor({ timeout: 8000 }).catch(() => {});
  registra(await opcaoTodas.count() === 1, '5. "Baixar tudo" oferece "Baixar todas (14)"', await txt(m.page, 'body'));
  await opcaoTodas.click();
  await m.page.waitForSelector('[data-acao="conf-baixa"]', { timeout: 5000 }).catch(() => {});
  const conf = await m.page.locator('[data-acao="conf-baixa"]').count();
  const titulo = `${await txt(m.page, '#g-folha-t')} | ${await txt(m.page, '.g-conf')}`;
  registra(conf === 1 && /Baixar as 14 fotos\?/.test(titulo), '5. Mais de 10 fotos: pede confirmação antes ("Baixar as 14 fotos?", tamanho total)', titulo);
  await foto1(m.page, '5-confirma-390');
  await m.page.click('[data-acao="conf-cancela"]');
  await m.page.waitForTimeout(500);
  registra(!(await m.page.locator('[data-acao="conf-baixa"]').isVisible()) && !(await m.page.locator('.g-folha').isVisible()), '5. Cancelar na confirmação não baixa nada e fecha a janela', '');
  await m.page.click('[data-acao="baixar-tudo"]');
  await m.page.locator('button:has-text("Baixar todas (14)")').first().click();
  await m.page.click('[data-acao="conf-baixa"]');
  await m.page.waitForTimeout(600);
  await foto1(m.page, '5-depois-confirmar-390');
  const depoisT = await txt(m.page, '#g-folha-t');
  registra(!/\?$/.test(depoisT) && /Baixar 14 fotos/.test(depoisT), '5. Confirmando, segue para as opções de baixar ("Baixar 14 fotos", tamanho/modo do aparelho)', depoisT);
  limpo(m, '5. Galeria (celular)');
  await m.ctx.close();

  // Computador: o caminho Blob (sem showSaveFilePicker) gera um ZIP válido.
  const d = await aparelho({ celular: false });
  await d.ctx.addInitScript(() => { delete (/** @type {any} */ (window)).showSaveFilePicker; });
  await d.page.goto(`${w.url}/galeria/unica`);
  await d.page.waitForSelector('[data-acao="baixar-tudo"]');
  await d.page.click('[data-acao="baixar-tudo"]');
  await d.page.locator('button:has-text("Baixar todas (14)")').first().click();
  await d.page.click('[data-acao="conf-baixa"]');
  await d.page.waitForSelector('[data-zip="1"]', { timeout: 5000 });
  await foto1(d.page, '5-zip-opcoes-1440');
  const [dl] = await Promise.all([d.page.waitForEvent('download', { timeout: 30000 }), d.page.click('[data-zip="1"]')]);
  const caminho = `${PRINTS || '/tmp'}/unica.zip`;
  await dl.saveAs(caminho);
  const { execFileSync } = await import('node:child_process');
  let teste;
  try { teste = execFileSync('unzip', ['-t', caminho], { encoding: 'utf8' }); } catch (e) { teste = String(/** @type {any} */ (e).stdout || e); }
  const lista = (() => { try { return execFileSync('unzip', ['-Z1', caminho], { encoding: 'utf8' }).trim().split('\n'); } catch { return []; } })();
  registra(/\.zip$/.test(dl.suggestedFilename()) && /No errors detected/.test(teste) && lista.length === 14, '5. ZIP no computador (caminho Blob): baixa, `unzip -t` sem erro, 14 arquivos', { nome: dl.suggestedFilename(), n: lista.length, primeiro: lista[0], teste: teste.slice(-80) });
  try {
    const um = execFileSync('unzip', ['-p', caminho, lista[0]]);
    registra(um.length === 256 + 'ARQUIVO:'.length + 'UNICA00000000'.length && um[255] === 255 && um.subarray(256).toString() === 'ARQUIVO:UNICA00000000', '5. O conteúdo do 1º arquivo é exatamente o que o servidor mandou (sem reencode)', { bytes: um.length, fim: um.subarray(256).toString() });
  } catch (e) { registra(false, '5. Conferir o conteúdo do ZIP', String(e).slice(0, 120)); }
  await d.page.waitForTimeout(500);
  await foto1(d.page, '5-zip-pronto-1440');
  limpo(d, '5. ZIP');
  await d.ctx.close();

  // Chrome e Edge: gravado no disco aos poucos, num arquivo só. O seletor do sistema não
  // abre aqui; o arquivo vai para o disco particular da página, com a mesma interface.
  const g = await aparelho({ celular: false });
  await g.ctx.addInitScript(() => {
    /** @type {any} */ (window).showSaveFilePicker = async (/** @type {any} */ o) => {
      if (/** @type {any} */ (window).semPasta) { const e = new Error('fechou'); e.name = 'AbortError'; throw e; }
      /** @type {any} */ (window).nomeDoZip = o.suggestedName;
      return (await navigator.storage.getDirectory()).getFileHandle('teste.zip', { create: true });
    };
  });
  await g.page.goto(`${w.url}/galeria/unica`);
  await g.page.click('[data-acao="baixar-tudo"]');
  await g.page.locator('button:has-text("Baixar todas (14)")').first().click();
  await g.page.click('[data-acao="conf-baixa"]');
  const botao = g.page.locator('[data-zip="1"]');
  await botao.waitFor({ timeout: 5000 });
  registra(/Um arquivo só/.test(await botao.innerText()), '5. Com o seletor de arquivo, o botão promete um arquivo só', await botao.innerText());
  await g.page.evaluate(() => { /** @type {any} */ (window).semPasta = true; });
  await botao.click();
  await g.page.waitForFunction(() => /Cancelado/.test(document.getElementById('g-folha-msg')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
  registra(/Cancelado/.test(await txt(g.page, '#g-folha-msg')), '5. Fechar o seletor cancela, e o botão continua valendo', await txt(g.page, '#g-folha-msg'));
  await g.page.evaluate(() => { /** @type {any} */ (window).semPasta = false; });
  await botao.click();
  await g.page.waitForFunction(() => /ZIP pronto/.test(document.getElementById('g-folha-msg')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
  const noDisco = await g.page.evaluate(async () => {
    const arq = await (await (await navigator.storage.getDirectory()).getFileHandle('teste.zip')).getFile(), u = new Uint8Array(await arq.arrayBuffer());
    let s = '';
    for (const b of u) s += String.fromCharCode(b);
    return { nome: /** @type {any} */ (window).nomeDoZip, b64: btoa(s) };
  });
  const arqDisco = `${PRINTS || '/tmp'}/disco.zip`;
  writeFileSync(arqDisco, Buffer.from(noDisco.b64, 'base64'));
  let testeDisco;
  try { testeDisco = execFileSync('unzip', ['-t', arqDisco], { encoding: 'utf8' }); } catch (e) { testeDisco = String(/** @type {any} */ (e).stdout || e); }
  registra(noDisco.nome === 'unica.zip' && /No errors detected/.test(testeDisco) && (testeDisco.match(/testing:/g) || []).length === 14, '5. ZIP gravado no disco: um arquivo só, inteiro, com as 14 fotos', { nome: noDisco.nome, msg: await txt(g.page, '#g-folha-msg'), teste: testeDisco.slice(-80) });
  limpo(g, '5. ZIP no disco');
  await g.ctx.close();

  // O dono: botão "Na faixa" no visualizador; a página do projeto mostra a faixa.
  const o = await aparelho();
  await entraNoPainel(o.page, w.url);
  await o.page.goto(`${w.url}/galeria/unica`);
  await o.page.locator('.g-t').first().tap();
  await o.page.waitForSelector('.pswp--open', { timeout: 6000 });
  const bf = o.page.locator('.pswp__button--g-faixa');
  registra(await bf.count() === 1 && /Pôr na faixa/.test((await bf.getAttribute('title')) || ''), '5. O dono vê o botão "Na faixa" no visualizador', await bf.getAttribute('title').catch(() => ''));
  await bf.tap();
  await o.page.waitForTimeout(700);
  registra(/Na faixa da página/.test((await bf.getAttribute('title')) || ''), '5. Tocar marca a foto: o botão passa a "Na faixa da página"', await bf.getAttribute('title'));
  await foto1(o.page, '5-na-faixa-dono-390');
  const pub = await aparelho();
  await pub.page.goto(`${w.url}/unica`);
  const n = await pub.page.locator('.faixa .faixa-lista li').count();
  registra(n === 1, '5. A página do projeto (visitante) mostra a faixa com a foto marcada', { n });
  await foto1(pub.page, '5-faixa-pagina-390');
  const outro = await aparelho();
  await outro.page.goto(`${w.url}/galeria/unica`);
  await outro.page.locator('.g-t').first().tap();
  await outro.page.waitForSelector('.pswp--open', { timeout: 6000 });
  registra(await outro.page.locator('.pswp__button--g-faixa').count() === 0, '5. O visitante não vê o botão "Na faixa"', '');
  limpo(pub, '5. Faixa (página do projeto)');
  for (const x of [o, pub, outro]) await x.ctx.close();
});

// ============================================================================
// 1. Busca pelo rosto com câmera
// ============================================================================
await cenario('1', 'busca pelo rosto', async () => {
  /** @param {import('playwright-core').Page} page @param {any[]} pedidos @param {boolean} [semRosto] */
  const simulaAws = async (page, pedidos) => {
    await page.route('**/api/rosto/buscar', route => {
      pedidos.push(JSON.parse(route.request().postData() || '{}'));
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, resultados: [{ cap: 'festa', id: 'FESTA00000003', sim: 96, k: 'k1' }, { cap: 'festa', id: 'FESTA00000005', sim: 91, k: 'k2' }] }) });
    });
  };
  const abre = async (/** @type {import('playwright-core').Page} */ page) => {
    await page.goto(`${w.url}/galeria/formatura`);
    await page.waitForSelector('#rs-abrir:not([hidden])', { timeout: 15000 });
    await page.click('#rs-abrir');
    await page.waitForSelector('dialog[open] #rs-aceite');
    await page.check('#rs-aceite');
    await page.waitForFunction(() => !(/** @type {HTMLButtonElement} */ (document.getElementById('rs-tirar'))).disabled, null, { timeout: 15000 });
  };
  // a) 3 quadros, celular
  const a = await aparelho();
  const pedidos = /** @type {any[]} */ ([]);
  await simulaAws(a.page, pedidos);
  await abre(a.page);
  await foto1(a.page, '1-busca-aberta-390');
  await a.page.click('#rs-tirar');
  await a.page.waitForSelector('#rs-cam:not([hidden])', { timeout: 5000 });
  await a.page.waitForFunction(() => /De frente/.test(document.getElementById('rs-cam-t')?.textContent || ''), null, { timeout: 8000 });
  await foto1(a.page, '1-cam-passo1-390');
  const passos = [await txt(a.page, '#rs-cam-t') + ' / ' + await txt(a.page, '#rs-cam-passo')];
  await a.page.waitForFunction(() => /Vire/.test(document.getElementById('rs-cam-t')?.textContent || ''), null, { timeout: 8000 });
  passos.push(await txt(a.page, '#rs-cam-t') + ' / ' + await txt(a.page, '#rs-cam-passo'));
  await foto1(a.page, '1-cam-passo2-390');
  await a.page.waitForFunction(() => /sorria/.test(document.getElementById('rs-cam-t')?.textContent || ''), null, { timeout: 8000 });
  passos.push(await txt(a.page, '#rs-cam-t') + ' / ' + await txt(a.page, '#rs-cam-passo'));
  await foto1(a.page, '1-cam-passo3-390');
  const vid = await a.page.evaluate(() => { const v = /** @type {HTMLVideoElement} */ (document.getElementById('rs-video')); return { w: v.videoWidth, h: v.videoHeight, tocando: !v.paused }; });
  registra(passos.length === 3 && /De frente.*Passo 1 de 3/.test(passos[0]) && /Vire um pouco.*Passo 2 de 3/.test(passos[1]) && /sorria.*Passo 3 de 3/.test(passos[2]) && vid.w > 0 && vid.tocando, '1. Câmera ao vivo: sequência de 3 passos (de frente, virar, sorrir) com vídeo rodando', { passos, vid });
  await a.page.waitForSelector('#rs-res:not([hidden])', { timeout: 15000 }).catch(() => {});
  await foto1(a.page, '1-resultado-390');
  registra(pedidos.length === 1 && Array.isArray(pedidos[0].imagens) && pedidos[0].imagens.length === 3 && pedidos[0].imagens.every((/** @type {string} */ q) => q.length > 500) && !('imagem' in pedidos[0]), '1. A busca manda os 3 quadros (imagens[3] em JPEG base64) numa chamada só', { n: pedidos.length, quadros: pedidos[0] && pedidos[0].imagens && pedidos[0].imagens.map((/** @type {string} */ q) => q.length) });
  registra(await a.page.locator('#rs-res:not([hidden]) #rs-grade a[data-id]').count() === 2 && await a.page.evaluate(() => !document.querySelector('#rs-cam:not([hidden])')), '1. Resultado: 2 fotos achadas na grade e a câmera fechou', { res: await txt(a.page, '#rs-res-t') });
  const streams = await a.page.evaluate(() => /** @type {HTMLVideoElement} */ (document.getElementById('rs-video')).srcObject === null);
  registra(streams, '1. A câmera é desligada depois dos 3 quadros (srcObject nulo)', streams);
  limpo(a, '1. Busca com câmera');

  // b) cancelar no meio
  const b = await aparelho();
  const pedidosB = /** @type {any[]} */ ([]);
  await simulaAws(b.page, pedidosB);
  await abre(b.page);
  await b.page.click('#rs-tirar');
  await b.page.waitForFunction(() => /Passo 1/.test(document.getElementById('rs-cam-passo')?.textContent || ''), null, { timeout: 8000 });
  await b.page.click('#rs-cam-cancelar');
  await b.page.waitForTimeout(500);
  const estadoB = await b.page.evaluate(() => ({ cam: !document.getElementById('rs-cam')?.hidden, form: !document.getElementById('rs-form')?.hidden, srcNulo: /** @type {HTMLVideoElement} */ (document.getElementById('rs-video')).srcObject === null, erro: document.getElementById('rs-erro')?.textContent || '' }));
  await b.page.waitForTimeout(7000); // tempo de sobra para um quadro "fantasma" disparar
  registra(!estadoB.cam && estadoB.form && estadoB.srcNulo && pedidosB.length === 0 && await b.page.locator('#rs-res:not([hidden])').count() === 0, '1. Cancelar no meio: volta ao formulário, desliga a câmera e NÃO envia nada', { estadoB, pedidos: pedidosB.length });
  await foto1(b.page, '1-cancelado-390');
  await b.page.click('#rs-tirar');
  await b.page.waitForFunction(() => /De frente/.test(document.getElementById('rs-cam-t')?.textContent || ''), null, { timeout: 8000 });
  limpo(b, '1. Cancelar');
  await b.ctx.close();

  // c) câmera negada: cai no input de arquivo
  const c = await aparelho();
  await c.ctx.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('negada'), { name: 'NotAllowedError' }));
  });
  const pedidosC = /** @type {any[]} */ ([]);
  await simulaAws(c.page, pedidosC);
  await abre(c.page);
  await c.page.click('#rs-tirar');
  await c.page.waitForFunction(() => (document.getElementById('rs-erro')?.textContent || '').length > 0, null, { timeout: 5000 }).catch(() => {});
  const msgNegada = await txt(c.page, '#rs-erro');
  registra(/câmera foi bloqueada/i.test(msgNegada) && await c.page.locator('#rs-cam:not([hidden])').count() === 0, '1. Permissão negada: mensagem clara e o formulário continua', msgNegada);
  await foto1(c.page, '1-camera-negada-390');
  const [fc] = await Promise.all([c.page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), c.page.click('#rs-tirar')]);
  registra(!!fc, '1. Sem câmera, "Tirar selfie" passa a abrir o seletor de arquivo (capture=user)', !!fc);
  if (fc) {
    await fc.setFiles({ name: 'selfie.png', mimeType: 'image/png', buffer: PNG });
    await c.page.waitForSelector('#rs-res:not([hidden])', { timeout: 15000 }).catch(() => {});
    registra(pedidosC.length === 1 && typeof pedidosC[0].imagem === 'string' && !('imagens' in pedidosC[0]), '1. A selfie de arquivo vai como `imagem` (1 quadro) e mostra o resultado', { pedidos: pedidosC.map(p => Object.keys(p)) });
    await foto1(c.page, '1-arquivo-resultado-390');
  }
  limpo(c, '1. Sem câmera');
  await c.ctx.close();

  // d) computador
  const e = await aparelho({ celular: false });
  await simulaAws(e.page, []);
  await abre(e.page);
  await foto1(e.page, '1-busca-aberta-1440');
  await e.page.click('#rs-tirar');
  await e.page.waitForFunction(() => /De frente/.test(document.getElementById('rs-cam-t')?.textContent || ''), null, { timeout: 8000 });
  await foto1(e.page, '1-cam-passo1-1440');
  registra(await e.page.locator('#rs-cam:not([hidden]) #rs-video').count() === 1, '1. Computador (1440x900): a janela e a câmera abrem', '');
  await a.ctx.close();
  await e.ctx.close();
});

// ============================================================================
// 6. Painel no celular
// ============================================================================
await cenario('6', 'painel no celular', async () => {
  const p = await aparelho();
  await entraNoPainel(p.page, w.url);
  const { page } = p;
  await page.waitForSelector('#evt-1');
  await foto1(page, '6-projetos-390');
  const nav = await page.evaluate(() => {
    const n = document.querySelector('nav.nav');
    const r = n && n.getBoundingClientRect();
    return { abas: [...document.querySelectorAll('nav.nav .tab')].filter(t => !(/** @type {HTMLElement} */ (t)).hidden).map(t => (t.textContent || '').trim()), fixo: n ? getComputedStyle(n).position : '', embaixo: r ? Math.round(r.bottom) : 0, alt: innerHeight };
  });
  registra(nav.fixo === 'fixed' && nav.embaixo === nav.alt && nav.abas.join() === 'Projetos,Pedidos,Métricas,Contas,Entre Nós,Ajustes', '6. Barra de abas no rodapé (fixa): Projetos, Pedidos, Métricas, Contas, Entre Nós, Ajustes', nav);
  for (const t of ['requests', 'metrics', 'entrenos', 'settings', 'events']) {
    await page.click(`.tab[data-tab="${t}"]`);
    await page.waitForTimeout(250);
    registra(await page.locator(`#tab-${t}.active`).isVisible(), `6. Aba "${t}" abre`, '');
    if (t !== 'events') await foto1(page, `6-aba-${t}-390`);
  }
  // Menu ⋯
  await page.click('#evt-1 .act-mais');
  await page.waitForTimeout(250);
  const menu = await page.evaluate(() => { const m = document.querySelector('#evt-1 .menu'); const r = m && m.getBoundingClientRect(); return { visivel: !!m && !(/** @type {HTMLElement} */ (m)).hidden, esq: r ? Math.round(r.left) : -1, dir: r ? Math.round(innerWidth - r.right) : -1, itens: [...document.querySelectorAll('#evt-1 .menu-item')].map(i => (i.textContent || '').trim()) }; });
  registra(menu.visivel && menu.esq >= 0 && menu.dir >= 0 && menu.itens.length >= 4, '6. Menu ⋯ abre como folha no pé da tela, dentro da largura', menu);
  await foto1(page, '6-menu-mais-390');
  await page.keyboard.press('Escape');
  await page.mouse.click(195, 100);
  // Edição em tela cheia + Salvar fixo
  await page.locator('#evt-1 [data-action="edit"]').click();
  await page.waitForSelector('#overlay.open');
  await page.waitForTimeout(400);
  const folha = await page.evaluate(() => {
    const s = document.getElementById('sheet'), r = s && s.getBoundingClientRect();
    const f = document.querySelector('.sheet-foot'), fr = f && f.getBoundingClientRect(), bt = document.getElementById('submit-btn'), br = bt && bt.getBoundingClientRect();
    return { w: r && Math.round(r.width), h: r && Math.round(r.height), top: r && Math.round(r.top), alt: innerHeight, larg: innerWidth, footBottom: fr && Math.round(fr.bottom), btnVisivel: !!br && br.bottom <= innerHeight && br.top >= 0, pos: f ? getComputedStyle(f).position : '' };
  });
  registra(folha.w === folha.larg && folha.h >= folha.alt - 4 && folha.top <= 4, '6. Edição abre em tela cheia no celular', folha);
  registra(folha.btnVisivel && folha.pos === 'sticky', '6. "Salvar" fica fixo no rodapé', folha);
  await foto1(page, '6-edicao-390');
  // Com a página rolada até o fim da aba "Página", o Salvar continua à vista.
  await page.locator('#ftab-pagina').click();
  await page.evaluate(() => { const s = document.querySelector('#sheet .sheet-body, #sheet'); if (s) s.scrollTop = 99999; });
  const aindaVisivel = await page.evaluate(() => { const b = document.getElementById('submit-btn'); const r = b && b.getBoundingClientRect(); return !!r && r.bottom <= innerHeight && r.top >= 0; });
  registra(aindaVisivel, '6. Rolando o formulário até o fim o Salvar continua à vista', aindaVisivel);
  await foto1(page, '6-edicao-rolada-390');
  const abasForm = await page.evaluate(() => ({ n: document.querySelectorAll('#bf-abas [role="tab"]').length, visiveis: [...document.querySelectorAll('#bf-abas [role="tab"]')].filter(t => !(/** @type {HTMLElement} */ (t)).hidden).map(t => (t.textContent || '').trim()) }));
  registra(!abasForm.visiveis.includes('Entre Nós'), '6. Projeto SEM abertura: a aba "Entre Nós" do formulário não aparece', abasForm);
  // Relatório
  const href = await page.getAttribute('#fa-relatorio', 'href');
  registra(href === '/dashboard/relatorio/formatura?dias=30', '6. Link do Relatório no topo da edição', href);
  const rel = await p.ctx.newPage();
  const resp = await rel.goto(w.url + (href || ''));
  const relTxt = await txt(rel, 'body');
  registra(resp?.status() === 200 && /Formatura 2026/.test(relTxt) && /imprim|PDF|Relat/i.test(relTxt + (await rel.content())), '6. O Relatório abre (200) com o nome do projeto, pronto para imprimir/PDF', { status: resp?.status(), t: relTxt.slice(0, 120) });
  await rel.setViewportSize({ width: 390, height: 844 });
  await foto1(rel, '6-relatorio-390');
  await rel.close();
  await page.locator('#overlay button.btn-secondary[data-onclick="closeForm"]').click().catch(() => {});
  await page.waitForTimeout(400);
  // Projeto COM abertura: aba "Entre Nós" aparece
  await page.locator('#evt-7 [data-action="edit"]').click();
  await page.waitForSelector('#overlay.open');
  await page.waitForTimeout(300);
  const abasComAbertura = await page.evaluate(() => [...document.querySelectorAll('#bf-abas [role="tab"]')].filter(t => !(/** @type {HTMLElement} */ (t)).hidden).map(t => (t.textContent || '').trim()));
  registra(abasComAbertura.includes('Entre Nós'), '6. Projeto COM abertura: a aba "Entre Nós" aparece', abasComAbertura);
  await page.locator('#ftab-album').click();
  await foto1(page, '6-edicao-entrenos-390');
  limpo(p, '6. Painel');
  await p.ctx.close();

  // Só um projeto sem nenhuma abertura => a aba Entre Nós da barra some (sem o evento 7).
  const q = await aparelho();
  const semAbertura = EVENTOS.filter(e => e.id !== '7');
  w.kv.set('events', JSON.stringify(semAbertura));
  await entraNoPainel(q.page, w.url);
  const escondida = await q.page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('tab-btn-entrenos')).hidden);
  registra(escondida, '6. Sem nenhum projeto com abertura, a aba "Entre Nós" da barra fica escondida', escondida);
  w.kv.set('events', JSON.stringify(EVENTOS));
  await q.ctx.close();
});

// ============================================================================
await browser.close();
await w.fecha();

const falhas = resultados.filter(r => !r.ok);
for (const r of resultados) console.log(`${r.ok ? 'OK    ' : 'FALHOU'} ${r.nome}${r.detalhe && !r.ok ? ` -> ${r.detalhe}` : ''}`);
console.log(`\n${resultados.length - falhas.length}/${resultados.length} verificações OK`);
process.exit(falhas.length ? 1 : 0);
