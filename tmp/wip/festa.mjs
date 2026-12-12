// Verificação no navegador do evento só para a turma (v6.3.0). O Worker de
// verdade (src/index.js) atende os pedidos do Chromium com o host de verdade
// (entrenos2026.com, fotos.lucafchala.com): o roteamento do domínio do álbum e
// os cookies por domínio só existem assim. Nomes fictícios.
import { chromium } from 'playwright-core';
import worker, { aplicaSenhaEditora } from '/home/user/fotos/src/index.js';
import { withDurableObjects } from '/home/user/fotos/tests/helpers/do.js';
import { d1Sqlite } from '/home/user/fotos/tests/helpers/d1.js';
import { r2Falso } from '/home/user/fotos/tests/helpers/r2.js';
import { hashPassword } from '/home/user/fotos/src/utils.js';

const PRINTS = new URL('./prints/', import.meta.url).pathname;
const TOKEN_DONO = 'd'.repeat(64);
const SENHA_MAG = 'senha-da-editora-2026';

/** @type {{ ok: boolean, nome: string, detalhe: string }[]} */
const resultados = [];
const registra = (ok, nome, detalhe = '') => { resultados.push({ ok: !!ok, nome, detalhe: typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe) }); };

// ---------- o Worker ----------
const kv = new Map();
const FOTOS = {
  async get(k, tipo) { const v = kv.has(k) ? kv.get(k) : null; return v !== null && tipo === 'json' ? JSON.parse(v) : v; },
  async put(k, v) { kv.set(k, String(v)); },
  async delete(k) { kv.delete(k); },
  async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
};
const db = d1Sqlite();
const r2 = r2Falso();
{
  // O r2Falso dos testes guarda texto; a selfie é binária. Aqui, bytes.
  const bin = new Map();
  const put0 = r2.put.bind(r2), get0 = r2.get.bind(r2), del0 = r2.delete.bind(r2);
  r2.put = async (k, corpo, o = {}) => { if (!k.startsWith('acesso/')) return put0(k, corpo, o); bin.set(k, new Uint8Array(await new Response(corpo).arrayBuffer())); r2.objetos.set(k, { corpo: '', tipo: 'image/jpeg' }); return {}; };
  r2.get = async (k, o = {}) => { if (!bin.has(k)) return get0(k, o); const b = bin.get(k); return { body: new Response(b).body, size: b.length, httpMetadata: { contentType: 'image/jpeg' } }; };
  r2.delete = async k => { for (const c of Array.isArray(k) ? k : [k]) bin.delete(c); return del0(k); };
}
const env = withDurableObjects({
  FOTOS, CONSENT_DB: db, FOTOS_R2: r2,
  SIGNING_SECRET: 'x'.repeat(40), TURNSTILE_SECRET_KEY: 'teste', TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
  GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123', ADMIN_EMAIL: 'admin@example.com',
});

const arq = (id, quando) => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', size: '1000', createdTime: quando.replace(/^(\d+):(\d+):(\d+) /, '$1-$2-$3T') + 'Z', imageMediaMetadata: { width: 3000, height: 2000, time: quando } });
const pasta = (id, name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' });
const ARVORE = {
  RAIZ_DO_ALBUM_01: [pasta('CAP_VIAGEM_00001', 'Viagem de estudos'), pasta('CAP_JUNINA_00001', 'Festa junina'), pasta('CAP_GALA_000001', 'Gala')],
  CAP_VIAGEM_00001: [1, 2, 3, 4].map(i => arq(`FOTO_VIAGEM_00${i}`, '2026:03:14 10:00:00')),
  CAP_JUNINA_00001: [1, 2, 3, 4].map(i => arq(`FOTO_JUNINA_00${i}`, '2026:06:20 19:00:00')),
  CAP_GALA_000001: [1, 2, 3, 4].map(i => arq(`FOTO_GALA_0000${i}`, '2027:01:20 22:00:00')),
  PASTA_DA_FESTA_1: [pasta('CAP_PISTA_000001', 'Pista'), pasta('CAP_ENTRADA_0001', 'Entrada')],
  CAP_PISTA_000001: [1, 2, 3, 4, 5, 6].map(i => arq(`FOTO_PISTA_0000${i}`, '2026:12:05 23:30:00')),
  CAP_ENTRADA_0001: [1, 2, 3].map(i => arq(`FOTO_ENTRADA_00${i}`, '2026:12:05 21:00:00')),
};
const ALBUM = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true, galeriaAbertura: 'Oi, turma.',
  driveUrl: 'https://drive.google.com/drive/folders/RAIZ_DO_ALBUM_01', visible: true, comingSoon: false, date: '2026-11-06',
};
const FESTA = {
  id: '2', slug: 'festa-de-formatura', title: 'Festa de formatura', accessType: 'aprovacao', albumPai: 'entrenos2026',
  galeriaCapitulos: true, galeriaAbertura: 'Só a turma.', date: '2026-12-05', cartaoNoAlbum: true, aparelhosPorPessoa: 2,
  driveUrl: 'https://drive.google.com/drive/folders/PASTA_DA_FESTA_1', visible: true, comingSoon: false,
};

/** @type {Buffer} */
let IMAGEM = Buffer.alloc(0);
const fetchOriginal = globalThis.fetch;
const externos = [];
globalThis.fetch = async (entrada, init) => {
  const url = new URL(typeof entrada === 'string' || entrada instanceof URL ? String(entrada) : entrada.url);
  if (url.host === 'challenges.cloudflare.com') return Response.json({ success: true });
  if (url.pathname === '/drive/v3/files') {
    const q = url.searchParams.get('q') || '';
    const id = q.match(/^'([^']+)' in parents/)?.[1] || '';
    const soPastas = q.includes("mimeType = 'application/vnd.google-apps.folder'");
    return Response.json({ files: (ARVORE[id] || []).filter(f => !soPastas || f.mimeType.endsWith('.folder')) });
  }
  if (url.host === 'lh3.googleusercontent.com') return new Response(IMAGEM, { headers: { 'Content-Type': 'image/jpeg' } });
  externos.push(url.host);
  return new Response(`bloqueado: ${url.host}`, { status: 599 });
};
void fetchOriginal;

const pendentes = [];
const ctxW = { waitUntil: p => { pendentes.push(Promise.resolve(p).catch(() => {})); }, passThroughOnException() {} };
const NOSSOS = new Set(['entrenos2026.com', 'www.entrenos2026.com', 'fotos.lucafchala.com']);
const TURNSTILE_FALSO = `window.turnstile = { render: function (el, o) { var d = document.querySelector(el); if (d) d.textContent = '✓ verificação (simulada)'; setTimeout(function () { o.callback('tok-de-teste'); }, 60); return 1; }, reset: function () {}, remove: function () {} };`;

// Os dois hosts do site atendidos por um servidor HTTPS local (127.0.0.1:443,
// certificado próprio) que chama o Worker de verdade com o host de verdade.
// Assim redirecionamentos e cookies são os do navegador, sem interceptação.
import https from 'node:https';
import { readFileSync } from 'node:fs';
const servidor = https.createServer({ key: readFileSync(new URL('./key.pem', import.meta.url)), cert: readFileSync(new URL('./cert.pem', import.meta.url)) }, async (req, res) => {
  try {
    const pedacos = [];
    for await (const p of req) pedacos.push(p);
    const host = String(req.headers.host || '').replace(/:\d+$/, '');
    if (!NOSSOS.has(host)) { res.writeHead(421); res.end(); return; }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    headers.set('cf-connecting-ip', '203.0.113.10');
    const metodo = req.method || 'GET';
    const r = await worker.fetch(new Request(`https://${host}${req.url}`, { method: metodo, headers, body: metodo === 'GET' || metodo === 'HEAD' ? undefined : Buffer.concat(pedacos), redirect: 'manual' }), env, ctxW);
    const saida = {};
    r.headers.forEach((v, k) => { if (k !== 'set-cookie') saida[k] = v; });
    const cookies = r.headers.getSetCookie();
    if (cookies.length) saida['set-cookie'] = cookies;
    res.writeHead(r.status, saida);
    res.end(r.body ? Buffer.from(await r.arrayBuffer()) : undefined);
  } catch (e) { console.error('servidor local:', e); res.writeHead(500); res.end(); }
});
await new Promise(ok => servidor.listen(443, '127.0.0.1', ok));

/** @param {import('playwright-core').BrowserContext} contexto */
async function ligaRotas(contexto) {
  await contexto.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (NOSSOS.has(u.hostname)) return route.continue();
    if (u.hostname === 'challenges.cloudflare.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: TURNSTILE_FALSO });
    if (u.hostname === 'lh3.googleusercontent.com') return route.fulfill({ status: 200, contentType: 'image/jpeg', body: IMAGEM });
    externos.push(`navegador:${u.hostname}`);
    return route.abort();
  });
}

/** Erros de JavaScript e de CSP numa página. @param {import('playwright-core').Page} page @param {string} nome */
function vigia(page, nome) {
  const erros = [];
  page.on('pageerror', e => { if (!/^Transition was aborted because of invalid state/.test(e.message)) erros.push(`${nome}: pageerror ${e.message}`); });
  page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) erros.push(`${nome}: CSP ${m.text().slice(0, 200)}`); });
  return erros;
}

/** Alvos de toque menores que 44 px e campos com fonte < 16 px. @param {import('playwright-core').Page} page */
async function medeAlvos(page, seletor = 'main') {
  return page.evaluate(sel => {
    const raiz = document.querySelector(sel) || document.body;
    const pequenos = [];
    for (const el of raiz.querySelectorAll('button, a.btn, input[type=text], textarea, input[type=checkbox], .al-fechado')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      const ehCaixa = el.matches('input[type=checkbox]');
      if (!ehCaixa && r.height < 44) pequenos.push(`${el.tagName.toLowerCase()}#${el.id || el.className}: ${Math.round(r.height)}px`);
    }
    const fontes = [...raiz.querySelectorAll('input[type=text], textarea')].map(el => [el.id, parseFloat(getComputedStyle(el).fontSize)]).filter(([, f]) => f < 16);
    const larg = document.documentElement.scrollWidth;
    return { pequenos, fontes, rolagemLateral: larg > window.innerWidth + 1 };
  }, seletor);
}

const exe = '/opt/pw-browsers/chromium';
// Nada sai para os sites de verdade: sem o proxy da sessão, e os hosts do site
// resolvem para o servidor local.
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP entrenos2026.com 127.0.0.1, MAP www.entrenos2026.com 127.0.0.1, MAP fotos.lucafchala.com 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const errosGerais = [];
try {
  // As imagens de teste: um JPEG de verdade, desenhado no Chromium.
  {
    const p = await browser.newPage({ serviceWorkers: 'block' });
    const dataUrl = await p.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 800;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 1200, 800); gr.addColorStop(0, '#2b3a67'); gr.addColorStop(1, '#e8a33d');
      g.fillStyle = gr; g.fillRect(0, 0, 1200, 800);
      g.fillStyle = '#f5e6c8'; g.beginPath(); g.arc(600, 360, 170, 0, Math.PI * 2); g.fill();
      return c.toDataURL('image/jpeg', 0.85);
    });
    IMAGEM = Buffer.from(dataUrl.split(',')[1], 'base64');
    await p.close();
  }
  const ev = structuredClone(ALBUM);
  if (await aplicaSenhaEditora({ editoraSenhaNova: SENHA_MAG }, ev)) throw new Error('senha da editora');
  kv.set('events', JSON.stringify([ev, FESTA]));
  kv.set(`admin_session:${TOKEN_DONO}`, JSON.stringify({ createdAt: Date.now() }));
  kv.set('admin_password', await hashPassword('Senha-De-Teste-2026!'));
  kv.set('r2:uso', JSON.stringify({ bytes: 0, objetos: 0, em: Date.now() }));
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${PRINTS}selfie.jpg`, IMAGEM);

  const CELULAR = { serviceWorkers: 'block', ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' };

  // Os capítulos do álbum primeiro: é a página do evento que grava o resumo
  // (os meses que posicionam o cartão).
  for (const cap of ['viagem-de-estudos', 'festa-junina', 'gala']) {
    await worker.fetch(new Request(`https://fotos.lucafchala.com/galeria/entrenos2026/${cap}`, { headers: { 'cf-connecting-ip': '203.0.113.10' } }), env, ctxW);
  }
  await Promise.all(pendentes.splice(0));

  // ---------- 1. A aluna: o álbum, o cartão, o pedido ----------
  const aluna = await browser.newContext(CELULAR);
  await ligaRotas(aluna);
  const pa = await aluna.newPage();
  const errosAluna = vigia(pa, 'aluna');
  await pa.goto('https://entrenos2026.com/');
  const cartao = pa.locator('a.al-fechado').first();
  registra(await cartao.count() === 1, 'Álbum: o cartão com cadeado aparece uma vez', await cartao.count());
  const ordem = await pa.evaluate(() => [...document.querySelectorAll('.al-card')].map(a => (a.querySelector('b') || a).textContent));
  registra(ordem.indexOf('Festa de formatura') > ordem.indexOf('Festa junina') && ordem.indexOf('Festa de formatura') < ordem.indexOf('Gala'), 'Álbum: a festa (dez/2026) fica entre a Festa junina (jun/2026) e a Gala (jan/2027)', ordem);
  registra(!(await cartao.getAttribute('class')).includes('ix-card') && (await cartao.getAttribute('data-cap')) === null, 'Álbum: o cartão não leva ix-card nem data-cap');
  registra((await pa.content()).includes('PASTA_DA_FESTA_1') === false, 'Álbum: a pasta da festa não aparece');
  await cartao.scrollIntoViewIfNeeded();
  await pa.evaluate(() => window.scrollBy(0, -120));
  await pa.screenshot({ path: `${PRINTS}1-album-cartao.png` });
  const alvoCartao = await cartao.boundingBox();
  registra(alvoCartao && alvoCartao.height >= 44, 'Álbum: o cartão tem alvo de toque ≥ 44 px', alvoCartao);

  await cartao.click();
  await pa.waitForLoadState('load');
  registra(pa.url() === 'https://entrenos2026.com/festa-de-formatura', 'O cartão leva a entrenos2026.com/festa-de-formatura', pa.url());
  registra(await pa.locator('#ac-form').count() === 1, 'Sem acesso: a tela do cadeado pede o nome e a selfie');
  await pa.waitForFunction(() => /verificação/.test(document.getElementById('ac-ts')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
  await pa.screenshot({ path: `${PRINTS}2-cadeado-pedir.png`, fullPage: true });
  const medidas = await medeAlvos(pa);
  registra(medidas.pequenos.length === 0, 'Tela do cadeado: botões e campos com ≥ 44 px', medidas.pequenos);
  registra(medidas.fontes.length === 0, 'Tela do cadeado: campos com fonte ≥ 16 px (o iPhone não dá zoom)', medidas.fontes);
  registra(!medidas.rolagemLateral, 'Tela do cadeado: sem rolagem lateral');

  // Enviar sem selfie: a página avisa e não manda.
  await pa.fill('#ac-nome', 'Fulana de Tal Exemplo');
  await pa.check('#ac-aceite');
  await pa.click('#ac-enviar');
  const avisoSemSelfie = (await pa.locator('#ac-erro').textContent()) || '';
  registra(/selfie/i.test(avisoSemSelfie), 'Sem a selfie: a página avisa', avisoSemSelfie);
  registra(db.sqlite.prepare('SELECT COUNT(*) n FROM acesso_pedido').get().n === 0, 'Sem a selfie: nada é gravado');

  await pa.setInputFiles('#ac-camera', `${PRINTS}selfie.jpg`);
  await pa.waitForSelector('#ac-previa.tem', { timeout: 5000 });
  await pa.fill('#ac-recado', 'Sou da 3ª B');
  await pa.screenshot({ path: `${PRINTS}3-cadeado-com-selfie.png`, fullPage: true });
  await pa.waitForTimeout(3200); // o token do formulário tem idade mínima (3 s): uma pessoa leva mais que isso
  await pa.click('#ac-enviar');
  await pa.waitForFunction(() => /Pedido enviado/.test(document.body.textContent || '') || (document.getElementById('ac-erro')?.textContent || '').length > 0, null, { timeout: 10000 }).catch(() => {});
  await pa.waitForLoadState('load');
  registra(true, 'depois do envio, a mensagem', (await pa.locator('#ac-erro').textContent().catch(() => '')) || '(sem erro)');
  const aguardando = (await pa.textContent('main')) || '';
  registra(/Pedido enviado/i.test(aguardando), 'Depois do envio: "Pedido enviado", aguardando', aguardando.slice(0, 160));
  await pa.screenshot({ path: `${PRINTS}4-aguardando.png`, fullPage: true });
  const ped = db.sqlite.prepare('SELECT * FROM acesso_pedido').all();
  registra(ped.length === 1 && ped[0].nome === 'Fulana de Tal Exemplo' && /iPhone|Android|Celular|Chrome/.test(ped[0].aparelho), 'O pedido gravado: nome e aparelho em poucas palavras', ped.map(p => ({ nome: p.nome, aparelho: p.aparelho })));
  const selfieGuardada = [...r2.objetos.keys()].filter(k => k.startsWith('acesso/'));
  registra(selfieGuardada.length === 1, 'A selfie foi para o R2 (privada)', selfieGuardada);

  // Uma segunda pessoa, que vai ser recusada.
  const outro = await browser.newContext(CELULAR);
  await ligaRotas(outro);
  const po = await outro.newPage();
  const errosOutro = vigia(po, 'outro');
  await po.goto('https://entrenos2026.com/festa-de-formatura');
  await po.fill('#ac-nome', 'Beltrano Exemplo');
  await po.fill('#ac-recado', 'Pai da Fulana');
  await po.setInputFiles('#ac-arquivo', `${PRINTS}selfie.jpg`);
  await po.waitForSelector('#ac-previa.tem');
  await po.check('#ac-aceite');
  await po.waitForTimeout(3200);
  await po.click('#ac-enviar');
  await po.waitForFunction(() => /Pedido enviado/.test(document.body.textContent || ''), null, { timeout: 10000 }).catch(() => {});

  // ---------- 2. A Mag: entra no domínio e aprova no celular ----------
  const mag = await browser.newContext(CELULAR);
  await ligaRotas(mag);
  const pm = await mag.newPage();
  const errosMag = vigia(pm, 'mag');
  pm.on('dialog', d => d.accept());
  await pm.goto('https://entrenos2026.com/acesso');
  registra(new URL(pm.url()).pathname === '/entrar', 'Mag sem login: /acesso leva a /entrar', pm.url());
  await pm.fill('input[type=password]', SENHA_MAG);
  await Promise.all([pm.waitForEvent('load'), pm.locator('form button[type=submit], form button').first().click()]);
  await pm.goto('https://entrenos2026.com/acesso');
  await pm.waitForSelector('.pd-card', { timeout: 8000 }).catch(() => {});
  registra(await pm.locator('.pd-card').count() === 2, 'Mag: os dois pedidos aparecem', await pm.locator('.pd-card').count());
  // A lista de formandos, colada (fictícia).
  await pm.fill('#pd-lista', '3ª SÉRIE B\n1. FULANA DE TAL EXEMPLO\n2. CICLANA SOUZA\n3. JOÃO PEDRO DA SILVA');
  await pm.click('#pd-salvar');
  await pm.waitForTimeout(300);
  await pm.waitForFunction(() => /Na lista/.test(document.getElementById('pd-pendentes')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
  const cartoes = await pm.locator('.pd-card').evaluateAll(cs => cs.map(c => c.textContent));
  registra(cartoes.some(t => /Fulana de Tal Exemplo.*Na lista/.test(t)) && cartoes.some(t => /Beltrano.*Fora da lista/.test(t)), 'Mag: "Na lista" e "Fora da lista" em cada pedido', cartoes);
  const respSelfie = await pm.evaluate(async () => { const i = document.querySelector('.pd-card img'); const r = await fetch(i.src); const b = new Uint8Array(await r.arrayBuffer()); return { status: r.status, tipo: r.headers.get('content-type'), cache: r.headers.get('cache-control'), bytes: b.length, inicio: [b[0], b[1], b[2]] }; });
  await pm.waitForFunction(() => [...document.querySelectorAll('.pd-card img')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 5000 }).catch(() => {});
  const selfies = await pm.locator('.pd-card img').evaluateAll(is => is.map(i => ({ ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth, lazy: i.loading })));
  registra(selfies.length === 2 && selfies.every(x => x.ok), 'Mag: a selfie aparece no cartão do pedido', { selfies, respSelfie });
  registra(respSelfie.status === 200 && /no-store/.test(respSelfie.cache || ''), 'Mag: a selfie sai com no-store', respSelfie);
  await pm.screenshot({ path: `${PRINTS}5-mag-pedidos.png`, fullPage: true });
  const medMag = await medeAlvos(pm, 'body');
  registra(medMag.pequenos.length === 0, 'Página da Mag: alvos ≥ 44 px', medMag.pequenos);
  registra(medMag.fontes.length === 0, 'Página da Mag: campos com fonte ≥ 16 px', medMag.fontes);
  registra(!medMag.rolagemLateral, 'Página da Mag: sem rolagem lateral');
  await pm.locator('.pd-card', { hasText: 'Fulana de Tal Exemplo' }).getByRole('button', { name: 'Aprovar' }).click();
  await pm.waitForTimeout(400);
  await pm.locator('.pd-card', { hasText: 'Beltrano' }).getByRole('button', { name: 'Recusar' }).click();
  await pm.waitForTimeout(400);
  registra(await pm.locator('.pd-card').count() === 0, 'Mag: decididos, os pedidos saem da fila', await pm.locator('.pd-card').count());
  registra([...r2.objetos.keys()].filter(k => k.startsWith('acesso/')).length === 0, 'Decidir apagou as duas selfies do R2');
  await pm.screenshot({ path: `${PRINTS}6-mag-depois.png`, fullPage: true });

  // ---------- 3. A aluna volta: entra e vê "Você entrou como" ----------
  await pa.reload();
  await pa.waitForLoadState('load');
  const corpoFesta = (await pa.textContent('body')) || '';
  registra(/Você entrou como/.test(corpoFesta) && corpoFesta.includes('Fulana de Tal Exemplo'), 'Aprovada: a festa abre e diz "Você entrou como Fulana…"', { url: pa.url(), texto: corpoFesta.replace(/\s+/g, ' ').slice(0, 400) });
  registra(true, 'erros até aqui', [...errosAluna, ...errosMag]);
  registra(/Voltar ao álbum/.test(corpoFesta), 'Aprovada: "Voltar ao álbum"');
  registra(!(await pa.content()).includes('PASTA_DA_FESTA_1') && !/drive\.google\.com\/drive/.test(await pa.content()), 'Aprovada: a pasta do Drive da festa não aparece');
  const cookies = await aluna.cookies('https://entrenos2026.com');
  const ck = cookies.find(c => c.name === 'acesso_festa-de-formatura');
  registra(ck && ck.httpOnly && ck.secure && ck.sameSite === 'Lax' && ck.expires * 1000 - Date.now() > 360 * 86400e3, 'O cookie de acesso: HttpOnly, Secure, Lax, ~1 ano', ck && { httpOnly: ck.httpOnly, secure: ck.secure, sameSite: ck.sameSite, dias: Math.round((ck.expires * 1000 - Date.now()) / 86400e3) });
  registra(!cookies.some(c => c.name === 'pedido_festa-de-formatura'), 'O cookie do pedido sai depois da troca');
  await pa.screenshot({ path: `${PRINTS}7-festa-entrou.png`, fullPage: false });
  const capLink = pa.locator('a.ix-card').first();
  registra(await capLink.count() > 0, 'Aprovada: os capítulos da festa aparecem');
  await Promise.all([pa.waitForEvent('load'), capLink.click()]);
  await pa.waitForTimeout(600);
  const fotos = await pa.evaluate(() => [...document.images].filter(i => /\/f\//.test(i.currentSrc || i.src)).map(i => ({ ok: i.complete && i.naturalWidth > 0 })));
  registra(fotos.length > 0 && fotos.some(f => f.ok), 'Aprovada: as fotos do capítulo carregam (/f/ com o cookie)', fotos.length);
  await pa.screenshot({ path: `${PRINTS}8-festa-capitulo.png` });

  // ---------- 4. O recusado ----------
  await po.reload();
  const recusado = (await po.textContent('main')) || '';
  registra(/recusad|não foi aprovad/i.test(recusado), 'Recusado: a tela diz', recusado.slice(0, 160));
  await po.screenshot({ path: `${PRINTS}9-recusado.png`, fullPage: true });

  // ---------- 5. Sem cookie, a foto não sai ----------
  const estranho = await browser.newContext(CELULAR);
  await ligaRotas(estranho);
  const pe = await estranho.newPage();
  const fotoUrl = await pa.evaluate(() => [...document.images].map(i => i.currentSrc || i.src).find(s => /\/f\//.test(s)));
  const r = await pe.goto(fotoUrl);
  registra(r && r.status() === 404, 'Outro aparelho com o endereço da foto: 404', r && r.status());

  // ---------- 6. O dono no painel ----------
  const dono = await browser.newContext({ serviceWorkers: 'block', ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await dono.addCookies([{ name: '__Host-session', value: TOKEN_DONO, url: 'https://fotos.lucafchala.com/', secure: true, httpOnly: true, sameSite: 'Strict' }]);
  await ligaRotas(dono);
  const pd = await dono.newPage();
  const errosDono = vigia(pd, 'dono');
  await pd.goto('https://fotos.lucafchala.com/dashboard');
  await pd.screenshot({ path: `${PRINTS}10a-painel.png` });
  const selo = await pd.locator('text=Só aprovados').count();
  registra(selo > 0, 'Painel: o selo "Só aprovados" no projeto da festa', selo);
  await pd.locator('[data-action="edit"][data-id="2"]').first().click().catch(async () => { await pd.locator('[data-action="openForm"]').first().click(); });
  await pd.waitForTimeout(300);
  const campos = await pd.evaluate(() => ({
    visivel: !document.getElementById('aprov-campos')?.hidden,
    acesso: /** @type {HTMLSelectElement} */ (document.getElementById('f-access'))?.value,
    pai: /** @type {HTMLSelectElement} */ (document.getElementById('f-album-pai'))?.value,
    aparelhos: /** @type {HTMLInputElement} */ (document.getElementById('f-aparelhos'))?.value,
    cartao: /** @type {HTMLInputElement} */ (document.getElementById('f-cartao-album'))?.checked,
    pedidos: /** @type {HTMLAnchorElement} */ (document.getElementById('aprov-pedidos'))?.getAttribute('href'),
    pedidosVisivel: !document.getElementById('aprov-pedidos')?.hidden,
  }));
  registra(campos.visivel && campos.acesso === 'aprovacao' && campos.pai === 'entrenos2026' && campos.aparelhos === '2' && campos.cartao === true, 'Painel: editar a festa mostra "Só aprovados" com álbum, aparelhos e cartão', campos);
  registra(campos.pedidosVisivel && campos.pedidos === '/acesso/festa-de-formatura', 'Painel: o link para a página dos pedidos', campos.pedidos);
  await pd.locator('#bf-acesso summary').click();
  await pd.waitForTimeout(200);
  await pd.locator('#aprov-campos').scrollIntoViewIfNeeded();
  await pd.screenshot({ path: `${PRINTS}10-painel-campos.png` });
  // Trocar para "Público" esconde os campos.
  await pd.selectOption('#f-access', 'public');
  registra(await pd.evaluate(() => document.getElementById('aprov-campos')?.hidden === true), 'Painel: com outro tipo de acesso, os campos somem');
  await pd.selectOption('#f-access', 'aprovacao');
  // A página dos pedidos do dono, no site principal.
  await pd.goto('https://fotos.lucafchala.com/acesso/festa-de-formatura');
  await pd.waitForTimeout(500);
  const pessoasDono = (await pd.textContent('#pd-pessoas')) || '';
  registra(/Fulana de Tal Exemplo/.test(pessoasDono) && /Liberar aparelho/.test(pessoasDono), 'Dono: "Quem já entrou" com a Fulana e o aparelho dela', pessoasDono.slice(0, 160));
  await pd.screenshot({ path: `${PRINTS}11-dono-pedidos.png`, fullPage: true });

  errosGerais.push(...errosAluna, ...errosOutro, ...errosMag, ...errosDono);
  registra(errosGerais.length === 0, 'Nenhum erro de JavaScript nem de CSP nas páginas', errosGerais);
  registra(externos.length === 0, 'Nenhum pedido a host de fora (além de Drive, lh3 e Turnstile simulados)', [...new Set(externos)]);
} catch (e) {
  registra(false, 'roteiro interrompido', String(e && e.stack || e));
} finally {
  await browser.close();
  servidor.close();
  await Promise.all(pendentes.splice(0));
}
for (const r of resultados) console.log(`${r.ok ? 'OK  ' : 'FALHA'} ${r.nome}${r.detalhe ? `  — ${r.detalhe}` : ''}`);
const falhas = resultados.filter(r => !r.ok).length;
console.log(`\nResultado: ${resultados.length - falhas}/${resultados.length}`);
process.exit(falhas ? 1 : 0);
