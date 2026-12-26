// Olha a produção com um navegador de verdade depois de cada deploy (#135).
//
//   node scripts/olha-producao.mjs                      # produção
//   OLHA_BASE=https://… node scripts/olha-producao.mjs  # outro endereço
//   OLHA_PRINTS=/tmp/prints node scripts/olha-producao.mjs
//
// O smoke (scripts/smoke.sh) pergunta por curl: status, cabeçalhos, trechos do
// HTML. Ele não vê o que só aparece no navegador — um erro de script, a CSP
// barrando o que não devia, uma página que rola para o lado, a grade vazia.
// Aqui cada página abre no celular e no computador e responde a isso.
//
// Só lê: nenhum clique, nenhum formulário. O User-Agent se identifica, e as
// visitas não entram na contagem (ROBO_UA_RE, src/config.js).
//
// OS LOGS E OS PRINTS SÃO PÚBLICOS (o repositório é). Por isso:
//  - o log não traz nome nem endereço de álbum, só o rótulo da página;
//  - todas as imagens saem BORRADAS no print. O print serve para ver o layout,
//    e uma foto removida do site a pedido de alguém não pode continuar num
//    artefato do GitHub.
/* global document, navigator, innerHeight, getComputedStyle, HTMLElement, AbortSignal, AbortController */
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ehMensagemDeCsp } from './vigia-csp.mjs';

const BASE = (process.env.OLHA_BASE || 'https://fotos.lucafchala.com').replace(/\/$/, '');
const PRINTS = process.env.OLHA_PRINTS || '';
const UA_ROBO = ' fotos-olha-producao/1.0';
const PRAZO_MS = 30000;

function chromiumLocal() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  const dir = readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().pop();
  return dir && ['chrome-linux64', 'chrome-linux'].map(p => `${base}/${dir}/${p}/chrome`).find(p => existsSync(p));
}

/** @type {{ rotulo: string, ok: boolean, detalhe: string }[]} */
const resultados = [];
/** @param {boolean} ok @param {string} rotulo @param {unknown} [detalhe] */
const registra = (ok, rotulo, detalhe = '') => { resultados.push({ ok, rotulo, detalhe: typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe) }); };

/**
 * As páginas: as fixas e um álbum público com galeria, achado na hora pela
 * própria API pública (a que o lucafchala.com usa), para o roteiro não
 * envelhecer com um slug escrito aqui.
 */
async function paginas() {
  /** @type {{ rotulo: string, url: string, grade?: boolean }[]} */
  const lista = [
    { rotulo: 'home', url: `${BASE}/` },
    { rotulo: 'suporte', url: `${BASE}/suporte` },
  ];
  try {
    const r = await fetch(`${BASE}/api/recentes`, { signal: AbortSignal.timeout(15000) });
    const { galerias } = /** @type {any} */ (await r.json());
    const g = (Array.isArray(galerias) ? galerias : []).find(x => !x.emBreve && /^[a-z0-9][a-z0-9-]{0,99}$/.test(x.slug));
    registra(!!g, 'a API de galerias recentes tem um projeto aberto');
    if (g) {
      lista.push({ rotulo: 'projeto', url: `${BASE}/${g.slug}` });
      await confereDownload(g.slug);
    }
  } catch (e) {
    registra(false, 'a API de galerias recentes responde', String(e instanceof Error ? e.name : 'erro'));
  }
  return lista;
}

/**
 * O download de uma foto diz o tamanho? O Workers descarta o Content-Length de um corpo
 * feito em JS sem avisar, e nenhum teste local vê isso: ficou assim de 02 a 26/12/2026.
 * Lê só os cabeçalhos, e `c=0` não conta como download.
 * @param {string} slug
 */
async function confereDownload(slug) {
  const pede = (/** @type {string} */ caminho, /** @type {AbortSignal} */ signal) => fetch(`${BASE}/galeria/${slug}${caminho}`, { signal, headers: { 'User-Agent': `Mozilla/5.0${UA_ROBO}` } });
  try {
    const dados = (await (await pede('', AbortSignal.timeout(15000))).text()).match(/id="g-dados"[^>]*>([^<]*)</);
    /** @type {any[]} */
    const fotos = dados ? JSON.parse(dados[1]).secoes.flatMap((/** @type {any} */ s) => s.fotos) : [];
    const foto = fotos.find(f => /\.jpe?g$/i.test(f[3]) && f[4] > 0);
    // Projeto com capítulos: a página é o índice, sem fotos soltas.
    if (!foto) return;
    const corta = new AbortController();
    const r = await pede(`/baixar/${foto[0]}?v=max&c=0`, AbortSignal.any([corta.signal, AbortSignal.timeout(PRAZO_MS)]));
    const bytes = Number(r.headers.get('Content-Length')) || 0;
    corta.abort();
    registra(r.status === 200 && bytes >= foto[4], 'o download de uma foto diz o tamanho', `status ${r.status}, ${bytes ? 'menor que o arquivo' : 'sem Content-Length'}`);
  } catch (e) {
    registra(false, 'o download de uma foto responde', String(e instanceof Error ? e.name : 'erro'));
  }
}

const APARELHOS = /** @type {const} */ ([
  ['celular', { width: 390, height: 844 }, 2, true],
  ['computador', { width: 1440, height: 900 }, 1, false],
]);

/**
 * @param {import('playwright-core').Browser} browser
 * @param {{ rotulo: string, url: string }} p
 * @param {typeof APARELHOS[number]} aparelho
 */
async function olha(browser, p, [nome, viewport, dpr, toque]) {
  const rotulo = `${p.rotulo} (${nome})`;
  const ua = (await (await browser.newContext()).newPage()).evaluate(() => navigator.userAgent);
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, isMobile: toque, hasTouch: toque, locale: 'pt-BR', userAgent: (await ua).replace('HeadlessChrome', 'Chrome') + UA_ROBO });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const csp = [];
  page.on('pageerror', e => erros.push(String(e.name || 'Error')));
  // A CSP do site é a APLICADA. Em parte das respostas o Cloudflare acrescenta
  // uma política dele, só de relato (o monitor de scripts do Page Shield:
  // "script-src 'unsafe-inline' 'unsafe-eval'"), que não barra nada e faria
  // esta checagem falhar uma vez a cada três. Por isso não é o vigiaCsp.
  page.on('console', m => {
    const t = m.text();
    if (ehMensagemDeCsp(t) && !/report[ -]only/i.test(t)) csp.push((t.match(/directive:? ["']([a-z-]+)/) || [])[1] || 'outra');
  });
  try {
    const res = await page.goto(p.url, { waitUntil: 'load', timeout: PRAZO_MS });
    registra(!!res && res.status() === 200, `${rotulo}: responde 200`, res ? String(res.status()) : 'sem resposta');
    // As duas metades do `no-transform` (src/security.js). Falham caladas: com o
    // script de volta a página só fica lenta, e sem compressão só fica pesada.
    registra(!/challenge-platform\/scripts\//.test(res ? await res.text() : ''), `${rotulo}: a Cloudflare não pôs o script de robôs dela`);
    const codificacao = (res && res.headers()['content-encoding']) || 'nenhuma';
    registra(codificacao !== 'nenhuma', `${rotulo}: a página chega comprimida`, codificacao);
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => ({
      titulo: !!document.title.trim(),
      h1: !!document.querySelector('h1'),
      texto: (document.body.innerText || '').trim().length,
      sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      quebradas: [...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.width > 40 && r.top < innerHeight && r.bottom > 0 && i.complete && i.naturalWidth === 0 && !!i.currentSrc; }).length,
    }));
    registra(m.titulo && m.h1 && m.texto > 80, `${rotulo}: tem título e conteúdo`, m);
    registra(m.sobra <= 1, `${rotulo}: não rola para o lado`, `${m.sobra}px`);
    registra(m.quebradas === 0, `${rotulo}: nenhuma imagem quebrada na primeira tela`, String(m.quebradas));
    registra(erros.length === 0, `${rotulo}: sem erro de script`, erros);
    registra(csp.length === 0, `${rotulo}: nada barrado pela CSP`, [...new Set(csp)]);
    if (PRINTS) {
      // O aviso de lançamento cobre a página: Esc o fecha, como para quem usa.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      // Por CSSOM: um <style> novo seria barrado pela CSP da própria página.
      // Vale para <img>, vídeo e qualquer imagem de fundo do CSS.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('body *')) {
          if (!(el instanceof HTMLElement)) continue;
          if (/^(IMG|VIDEO|PICTURE|CANVAS)$/.test(el.tagName) || getComputedStyle(el).backgroundImage.includes('url(')) el.style.setProperty('filter', 'blur(24px)', 'important');
        }
      });
      await page.screenshot({ path: `${PRINTS}/${p.rotulo}-${nome}.jpg`, type: 'jpeg', quality: 70 });
    }
  } catch (e) {
    registra(false, `${rotulo}: abriu`, String(e instanceof Error ? e.name : 'erro'));
  } finally {
    await ctx.close();
  }
}

if (PRINTS) mkdirSync(PRINTS, { recursive: true });
const lista = await paginas();
const browser = await chromium.launch({ executablePath: chromiumLocal(), proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
try {
  await Promise.all(lista.flatMap(p => APARELHOS.map(a => olha(browser, p, a))));
} finally {
  await browser.close();
}
for (const r of resultados.sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'))) console.log(`${r.ok ? 'OK   ' : 'FALHA'} ${r.rotulo}${r.ok || !r.detalhe ? '' : ` — ${r.detalhe}`}`);
const falhas = resultados.filter(r => !r.ok).length;
console.log(`\n${resultados.length - falhas} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
