// Conferência do lançamento do Entre Nós CONTRA PRODUÇÃO, como visitante
// anônimo (contexto novo do Chromium, sem cookie), no celular e no computador.
// Só faz GET; não loga, não envia formulário, não muda nada.
//
//   node handoff/confere-lancamento.mjs [antes|depois] [pasta-das-capturas]
//
// Sem fase, ela vem do relógio: antes ou depois de 08/12/2026 22h (Brasília),
// 2026-12-09T01:00:00Z. Sai com código 1 se algo reprovar.
// Usa o Playwright já instalado no ambiente (fora do package.json).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const HORA = '2026-12-09T01:00:00.000Z';
const fase = process.argv[2] === 'antes' || process.argv[2] === 'depois' ? process.argv[2] : (Date.now() >= Date.parse(HORA) ? 'depois' : 'antes');
const PASTA = process.argv[3] || 'capturas-lancamento';
mkdirSync(PASTA, { recursive: true });
const { chromium, devices } = createRequire(import.meta.url)('playwright');

/** @type {{ ok: boolean, nome: string, det?: unknown }[]} */
const res = [];
/** @type {string[]} */
const avisos = [];
function registra(/** @type {boolean} */ ok, /** @type {string} */ nome, /** @type {unknown} */ det) {
  res.push({ ok, nome, det });
  console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome}${det === undefined ? '' : '  ' + JSON.stringify(det).slice(0, 400)}`);
}
const fresco = (/** @type {string} */ u) => `${u}${u.includes('?') ? '&' : '?'}t=${Date.now()}`;
async function json(/** @type {string} */ u) {
  const r = await fetch(fresco(u), { headers: { 'User-Agent': 'Mozilla/5.0 (confere-lancamento)' } });
  return { status: r.status, corpo: await r.json().catch(() => null) };
}

console.log(`Fase: ${fase} (agora ${new Date().toISOString()}, hora marcada ${HORA})\n`);

// ---- APIs ------------------------------------------------------------------
const hz = await json('https://fotos.lucafchala.com/api/healthz');
const h = hz.corpo || {};
registra(hz.status === 200 && h.ok === true && Array.isArray(h.selftest?.problems) && h.selftest.problems.length === 0,
  'healthz: ok e sem problemas', { status: hz.status, ok: h.ok, problems: h.selftest?.problems, drive: h.selftest?.drive, versao: h.versaoSite, id: h.versao?.id?.slice(0, 8), r2: h.r2 && `${h.r2.usoGb}/${h.r2.limiteGb} GB` });
const dq = await json('https://fotos.lucafchala.com/api/destaque');
if (fase === 'antes') registra(dq.corpo?.ativo === true && dq.corpo?.ate === HORA, '/api/destaque: ativo, contando até a hora marcada', dq.corpo);
// O /api/destaque fica até 5 min em cache (max-age=300); "ate" ainda presente
// logo depois da hora não é defeito, desde que já esteja no passado.
else registra(dq.corpo?.ativo === true && (!dq.corpo?.ate || Date.parse(dq.corpo.ate) <= Date.now()), '/api/destaque: ativo e sem contagem pela frente', dq.corpo);

// ---- páginas, no navegador -------------------------------------------------
const browser = await chromium.launch();
const aparelhos = /** @type {const} */ ([['celular', devices['iPhone 13']], ['computador', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }]]);
for (const [nome, perfil] of aparelhos) {
  const ctx = await browser.newContext({ ...perfil, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const erros = [];
  page.on('pageerror', e => erros.push(`${page.url()} pageerror: ${e}`));
  page.on('console', m => { if (m.type() === 'error') erros.push(`${page.url()} console: ${m.text()}`); });

  // entrenos2026.com
  let r = await page.goto(fresco('https://entrenos2026.com/'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  let texto = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const emBreve = /O álbum da turma está chegando/.test(texto);
  if (fase === 'antes') registra(r?.status() === 200 && emBreve && /Chega em/.test(texto), `${nome}: entrenos2026.com mostra a contagem`, texto.slice(0, 140));
  else registra(r?.status() === 200 && !emBreve && !/Chega em/.test(texto) && (await page.locator('img').count()) > 0, `${nome}: entrenos2026.com abre o ÁLBUM (não a contagem)`, { status: r?.status(), titulo: await page.title(), imagens: await page.locator('img').count(), texto: texto.slice(0, 140) });
  await page.screenshot({ path: join(PASTA, `${fase}-${nome}-entrenos2026.png`) });

  // fotos.lucafchala.com (primeira visita: o popup só aparece depois do lançamento)
  r = await page.goto(fresco('https://fotos.lucafchala.com/'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const faixa = (await page.locator('.dq-faixa').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const cartao = await page.locator('.dq-cartao').count();
  let popup = false;
  try { await page.waitForSelector('dialog#dq-pop[open]', { timeout: fase === 'depois' ? 8000 : 2500 }); popup = true; } catch { /* não abriu */ }
  await page.screenshot({ path: join(PASTA, `${fase}-${nome}-home.png`) });
  if (fase === 'antes') registra(r?.status() === 200 && /chega em|faltam/i.test(faixa) && !popup, `${nome}: home com a faixa em contagem e sem popup`, { faixa, cartao, popup });
  else {
    registra(r?.status() === 200 && /no ar/i.test(faixa) && cartao > 0, `${nome}: home com a faixa "no ar" e o cartão do álbum`, { faixa, cartao });
    registra(popup, `${nome}: popup "Entre Nós" na primeira visita`, { popup });
  }

  // /dia-do-gala
  r = await page.goto(fresco('https://fotos.lucafchala.com/dia-do-gala'), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  const faixaGala = (await page.locator('.dq-faixa').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
  registra(r?.status() === 200 && (fase === 'antes' ? /chega em|faltam/i.test(faixaGala) : /no ar/i.test(faixaGala)), `${nome}: /dia-do-gala com a faixa (${fase === 'antes' ? 'contagem' : 'no ar'})`, { status: r?.status(), faixa: faixaGala });
  if (nome === 'celular') await page.screenshot({ path: join(PASTA, `${fase}-${nome}-dia-do-gala.png`) });

  // /galeria/entrenos2026: 404 antes, 200 depois
  r = await page.goto(fresco('https://fotos.lucafchala.com/galeria/entrenos2026'), { waitUntil: 'domcontentloaded' });
  registra(r?.status() === (fase === 'antes' ? 404 : 200), `${nome}: /galeria/entrenos2026 responde ${fase === 'antes' ? '404 (fechada)' : '200 (aberta)'}`, r?.status());

  // Erros de console: aviso, não reprovação (a Cloudflare injeta um script que a CSP barra em algumas rotas, #132).
  for (const e of erros) avisos.push(`${nome}: ${e.slice(0, 240)}`);
  await ctx.close();
}
await browser.close();

if (avisos.length) { console.log('\nAvisos (console):'); for (const a of avisos.slice(0, 15)) console.log(`  - ${a}`); }
const falhas = res.filter(r => !r.ok);
console.log(`\nCapturas em ${PASTA}/`);
console.log(`Resultado: ${res.length - falhas.length} ok, ${falhas.length} falha(s)`);
process.exit(falhas.length ? 1 : 0);
