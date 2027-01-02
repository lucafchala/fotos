// Verificação do álbum no celular (v3.7.4). Abre, num Chromium de verdade, a
// página principal do álbum (apresentação, os quatro estilos) e a página de um
// evento com anos, em telas de celular, e confere o que deixa a página ruim no
// dedo:
//  1. nada vaza para os lados (sem rolagem horizontal);
//  2. todo botão e link solto tem pelo menos 44 px de altura (alvo de toque);
//  3. campo de texto com letra de 16 px ou mais (o iPhone dá zoom abaixo disso);
//  4. nenhum texto menor que 11 px;
//  5. as janelas (Mandar suas fotos, busca pelo rosto) cabem na tela.
// Salva as capturas em CAPTURAS (padrão: ./capturas-celular) para olhar.
// A página "em breve" fica de fora de propósito: o dono quer ela como está.
//
// Uso: node scripts/verifica-celular.mjs   (sai com 1 se algo falhar)
// Outro álbum (só o slug muda; os dados continuam os de teste):
//   node scripts/verifica-celular.mjs --slug=outro-album
//   VERIFICA_SLUG=outro-album node scripts/verifica-celular.mjs
// Sem nenhum dos dois, o padrão é entrenos2026, como sempre foi.
/* global screen, document, window, getComputedStyle, NodeFilter, location, requestAnimationFrame */
import { abreNavegador, roteiro } from './roteiro.mjs';
import { mkdir } from 'node:fs/promises';
import { galeriaIndiceHTML } from '../src/ui/galeria-indice.js';
import { galleryHTML } from '../src/ui/gallery.js';
import { galeriaHTML } from '../src/ui/galeria.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';
import { GALERIA_ESTILOS } from '../src/config.js';
import { SERVICE_WORKER } from '../src/aviso.js';
import { SCRIPTS } from '../src/content/min.js';
import { ajudaHTML } from '../src/ui/ajuda.js';

const SAIDA = process.env.CAPTURAS || 'capturas-celular';
// Slug do álbum verificado (padrão entrenos2026). Vem de --slug= ou VERIFICA_SLUG.
const SLUG = process.argv.find(a => a.startsWith('--slug='))?.slice('--slug='.length) || process.env.VERIFICA_SLUG || 'entrenos2026';
if (!/^[a-z0-9-]+$/.test(SLUG)) { console.error(`Slug inválido: ${SLUG}`); process.exit(1); }
// "Baixar" do visor aponta para /galeria/<SLUG>/<capítulo>/baixar/FOTO_… (sem
// montar regex com o slug, que vem da linha de comando).
/** @param {string} href */
const ehBaixarDoAlbum = href => {
  const pre = `/galeria/${SLUG}/`;
  const i = href.indexOf(pre);
  return i > -1 && /^[a-z-]+\/baixar\/FOTO_/.test(href.slice(i + pre.length));
};
const TELAS = [
  { nome: 'iPhone SE 320', width: 320, height: 568, dpr: 2 },
  { nome: 'Android 360', width: 360, height: 740, dpr: 3 },
  { nome: 'iPhone 390', width: 390, height: 844, dpr: 3 },
  { nome: 'iPhone Max 430', width: 430, height: 932, dpr: 3 },
  { nome: 'Deitado 844', width: 844, height: 390, dpr: 3 },
];

// O álbum de mentira, com nomes e números parecidos com os de verdade.
const PASTA = 'RAIZ_PASTA_0001';
const NOMES = ['Amarelinhos', 'Cinesanta', 'Fantasia terceirão', 'Festa Junina', 'FNUSC', 'Gala', 'Mostra 2025', 'PiauiFest 2025', 'PiauiFut', 'Shows no recreio', 'Tribos'];
const caps = { v: /** @type {1} */ (1), pasta: PASTA, em: '2026-11-07T12:00:00.000Z', truncada: false,
  caps: NOMES.map((nome, i) => ({ id: `CAPITULO00000${String(i).padStart(2, '0')}`, rk: '', bruto: nome, nome, slug: nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-') })) };
/** @type {Record<string, any>} */
const resumo = {};
caps.caps.forEach((c, i) => {
  resumo[c.id] = { n: [131, 23, 64, 512, 88, 245, 40, 329, 410, 97, 0][i] || 30, capas: [`FOTO${i}A_000000`, `FOTO${i}B_000000`, `FOTO${i}C_000000`],
    p: [202300 + (i % 4) * 100 + 3 + (i % 9), 202300 + (i % 4) * 100 + 6 + (i % 6)], a: { 'Luca F. Chala': 80 + i, Mag: 20 + i, 'Turma 2026': 5 } };
});
const EVENTO = {
  slug: SLUG, title: 'Entre Nós', date: '2026-11-06', accessType: 'public', galeriaCapitulos: true,
  driveUrl: `https://drive.google.com/drive/folders/${PASTA}`,
  galeriaCreditos: 'chala = Luca F. Chala\nmag = Mariana Magalhães\n* = Turma 2026\n!turma 2026 (adicione suas fotos aqui) = Turma 2026',
  galeriaAbertura: 'Três anos de Santa Cruz, contados em fotos.\n\nDos Amarelinhos à Gala, tudo o que a turma viveu junta, num lugar só.',
  galeriaRecado: 'Mandou foto? Ela aparece aqui em minutos. Viu uma sua que não quer? Toque nela e peça para tirar.',
  buscaRosto: true, buscaTexto: true,
};

// Um evento com anos (o PiauiFut): 3 seções, fotos deitadas e em pé.
const foto = (/** @type {string} */ id, /** @type {number} */ i) => [id, i % 3 ? 6000 : 4000, i % 3 ? 4000 : 6000, `PiauiFut-${i}.jpg`, 9_000_000, 0, 20250610140000 + i];
const secao = (/** @type {string} */ ano, /** @type {number} */ n, dia = '') => ({ nome: dia || ano, caminho: dia ? `${ano} / ${dia}` : ano,
  fotos: Array.from({ length: n }, (_, i) => foto(`F${ano}${dia ? dia.replace(/[^0-9]/g, '') : ''}${String(i).padStart(9, '0')}`, i)) });
// Como o PiauiFut de verdade (v3.8.2): 2025 e 2024 têm subpastas "Dia 1" e "Dia 2".
const LISTAGEM = { v: 3, pasta: 'CAP_PIAUIFUT01', em: '2026-11-07T12:00:00.000Z', truncada: false, total: 90, videos: 0, outros: 0, rk: {},
  aut: ['Luca F. Chala', 'Mag'], secoes: [secao('2026', 40), secao('2025', 18, 'Dia 1'), secao('2025', 12, 'Dia 2'), secao('2024', 20, 'Dia 1')] };

const NONCE = 'nonceDoCelular123';
// A transição entre páginas (v3.8.3) é cancelada quando o destino não a tem
// (aqui, a página vazia do teste; no site, a política de privacidade): o
// Chrome avisa como erro, sem efeito na tela.
const TRANSICAO_CANCELADA = /^Transition was aborted because of invalid state/;
const paginas = [
  ...GALERIA_ESTILOS.map(estilo => ({
    nome: `álbum (${estilo})`,
    html: galeriaIndiceHTML({ event: /** @type {any} */ ({ ...EVENTO, galeriaEstilo: estilo }), caps, resumo, ocultas: [], dono: false, indexavel: false, nonce: NONCE, rosto: { token: 'tok' }, busca: true }),
    janelas: true,
  })),
  {
    nome: 'evento com anos',
    html: galeriaHTML({ event: /** @type {any} */ (EVENTO), listagem: /** @type {any} */ (LISTAGEM), listagemBruta: /** @type {any} */ (LISTAGEM), erro: null, nonce: NONCE, dono: false,
      capituloNome: 'PiauiFut', capitulo: { slug: 'piauifut', nome: 'PiauiFut', anterior: { slug: 'piauifest-2025', nome: 'PiauiFest 2025' }, proximo: { slug: 'shows-no-recreio', nome: 'Shows no recreio' },
        // A barra entre eventos (v3.8.2): todos os eventos, com o ano.
        eventos: caps.caps.map(c => ({ slug: c.slug, nome: c.nome, ano: String(Math.floor(resumo[c.id].p[0] / 100)) })) } }),
    janelas: false,
    menuEventos: true,
  },
];

// Uma imagem qualquer no lugar das fotos do Google (a página pede ao lh3).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAGklEQVR4nGNgYGD4z8DAwMDAxMDAwMDAAAAOMAEJtlsrvQAAAABJRU5ErkJggg==', 'base64');

const { registra, cenario, fim } = roteiro(import.meta.url);

// Medições feitas dentro da página.
function mede() {
  // A largura do APARELHO: na emulação de celular o innerWidth cresce junto com
  // o que vaza, e a comparação nunca reprovaria.
  const W = screen.width;
  const vis = (/** @type {Element} */ el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    // A armadilha anti-robô (honeypot) fica fora da tela de propósito.
    if (el.closest('[aria-hidden="true"]') || (el.matches('a, button, input, select, textarea') && /** @type {HTMLElement} */ (el).tabIndex < 0) || r.right < 0 || r.bottom < -2000) return false;
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const nome = (/** @type {Element} */ el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`;
  const vaza = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    // Dentro de uma faixa que rola de lado de propósito (chips), não conta.
    let p = el.parentElement; let rola = false;
    while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { rola = true; break; } p = p.parentElement; }
    if (rola) continue;
    const r = el.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) vaza.push(nome(el) + ` [${Math.round(r.left)}..${Math.round(r.right)}]`);
  }
  const pequenos = [];
  for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, summary, [role=button]')) {
    if (!vis(el)) continue;
    // Link no meio de um parágrafo (texto corrido) não é alvo solto.
    if (el.tagName === 'A' && el.closest('p, li') && el.closest('p, li')?.textContent?.trim() !== el.textContent?.trim()) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 43.5) pequenos.push(nome(el) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const zoom = [];
  for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select')) {
    if (!vis(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 16) zoom.push(nome(el) + ` ${fs}px`);
  }
  const miudo = [];
  const andou = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  /** @type {Node | null} */ let n;
  while ((n = andou.nextNode())) {
    const t = (n.textContent || '').trim();
    const el = n.parentElement;
    if (!t || !el || !vis(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 11) miudo.push(nome(el) + ` ${fs}px`);
  }
  return { rolaDeLado: document.documentElement.scrollWidth > W + 1, larguraDoc: document.documentElement.scrollWidth, W, vaza: [...new Set(vaza)].slice(0, 12), pequenos: [...new Set(pequenos)].slice(0, 15), zoom, miudo: [...new Set(miudo)].slice(0, 12) };
}

const browser = await abreNavegador();
await mkdir(SAIDA, { recursive: true });
for (const tela of TELAS) {
  for (const p of paginas) await cenario(`${p.nome}, ${tela.nome}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: tela.width, height: tela.height }, deviceScaleFactor: tela.dpr, isMobile: tela.width < 800, hasTouch: true });
    const page = await ctx.newPage();
    /** @type {string[]} */
    const erros = [];
    page.on('pageerror', e => { const m = String(e.message || e); if (!TRANSICAO_CANCELADA.test(m)) erros.push(m); });
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u === 'https://fotos.test/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: p.html });
      if (u === 'https://fotos.test/sw.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: SERVICE_WORKER });
      if (/googleusercontent\.com|\/f\/[A-Za-z0-9_-]+\/[0-9]+j?(\?k=[\w.-]+)?$|\.(png|jpe?g|webp|svg)(\?|$)/.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
      if (/\/api\//.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ pastas: [
        { evento: 'Festa Junina', cap: 'festa-junina', rotulo: '2026', url: 'https://drive.google.com/drive/folders/X1' },
        { evento: 'Festa Junina', cap: 'festa-junina', rotulo: '2025', url: 'https://drive.google.com/drive/folders/X2' },
        { evento: 'Fantasia terceirão', cap: 'fantasia-terceirao', rotulo: '', url: 'https://drive.google.com/drive/folders/X3' },
      ] }) });
      // O script da galeria é arquivo desde a v4.1.0 (#252).
      if (u === `https://fotos.test${GALERIA_JS.path}`) return route.fulfill({ status: 200, contentType: 'text/javascript', body: GALERIA_JS.texto });
      if (u === `https://fotos.test${GALERIA_EXTRA_JS.path}`) return route.fulfill({ status: 200, contentType: 'text/javascript', body: GALERIA_EXTRA_JS.texto });
      if (/\.(js|css|woff2?)(\?|$)/.test(u)) return route.fulfill({ status: 200, contentType: u.endsWith('.css') ? 'text/css' : 'text/javascript', body: '' });
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('https://fotos.test/');
    await page.waitForTimeout(500);
    const rotulo = `${tela.nome} · ${p.nome}`;
    // "Não quero aparecer na busca" e "Ver os eventos" saíram da abertura (02/12/2026, dono).
    if (p.janelas) registra(!(await page.locator('#rs-sair-abrir, .al-link-ver').count()) && !(await page.getByText('Ver os eventos').count()), `${rotulo}: abertura sem "Não quero aparecer" e sem "Ver os eventos"`, '');
    // O botão do aviso de fotos novas (v3.8.4) aparece no álbum.
    if (p.janelas) registra(await page.locator('#av:not([hidden]) #av-btn').isVisible().catch(() => false), `${rotulo}: botão "Avisar quando chegar foto nova" à vista`, '');
    const m = await page.evaluate(mede);
    registra(!m.rolaDeLado && !m.vaza.length, `${rotulo}: nada vaza para os lados`, m.vaza.length ? m.vaza : `${m.larguraDoc} > ${m.W}`);
    registra(!m.pequenos.length, `${rotulo}: botões e links com 44 px de altura`, m.pequenos);
    registra(!m.zoom.length, `${rotulo}: campos com 16 px (sem zoom no iPhone)`, m.zoom);
    registra(!m.miudo.length, `${rotulo}: nenhum texto menor que 11 px`, m.miudo);
    registra(!erros.length, `${rotulo}: sem erro de JS`, erros);
    const arquivo = `${SAIDA}/${tela.width}-${p.nome.replace(/[^a-z0-9]+/gi, '-')}.png`;
    await page.screenshot({ path: arquivo, fullPage: true });

    if (p.janelas) {
      for (const [seletor, nomeJanela, dialogo] of [['[data-acao="mandar-fotos"]', 'Mandar suas fotos', '#al-env'], ['#rs-abrir', 'Achar minhas fotos pelo rosto', 'dialog[open]']]) {
        const botao = page.locator(seletor).first();
        // Botão ou janela que falta é falha: pular calado deixaria o roteiro
        // verde justamente quando o botão quebra.
        if (!(await botao.count()) || !(await botao.isVisible())) { registra(false, `${rotulo}: botão "${nomeJanela}" à vista`, seletor); continue; }
        await botao.click();
        await page.waitForTimeout(400);
        const d = page.locator(dialogo).first();
        if (!(await d.count())) { registra(false, `${rotulo}: "${nomeJanela}" abre a janela`, dialogo); continue; }
        const caixa = await d.boundingBox();
        registra(!!caixa && caixa.x >= -1 && caixa.x + caixa.width <= tela.width + 1 && caixa.y >= -1 && caixa.y + caixa.height <= tela.height + 1, `${rotulo}: a janela "${nomeJanela}" cabe na tela`, caixa);
        const dentro = await page.evaluate(mede);
        registra(!dentro.zoom.length, `${rotulo}: "${nomeJanela}" sem campo que dá zoom`, dentro.zoom);
        await page.screenshot({ path: `${SAIDA}/${tela.width}-${p.nome.replace(/[^a-z0-9]+/gi, '-')}-${nomeJanela.replace(/[^a-z0-9]+/gi, '-')}.png` });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }
    }
    if (p.menuEventos) {
      // Os anos (v3.8.2): um chip por ano, mesmo com "Dia 1" e "Dia 2" dentro.
      const anos = await page.locator('.g-chips-anos [data-acao="filtro-sec"]').allTextContents();
      registra(anos.length === 4 && /^2026/.test(anos[1]) && /^2025\s*30/.test(anos[2]) && /^2024/.test(anos[3]), `${rotulo}: filtro com um chip por ano (subpastas "Dia" juntas)`, anos);

      // A lista de eventos abre inteira na tela, com o atual marcado e visível.
      await page.locator('.g-ev-menu summary').click();
      await page.waitForTimeout(250);
      const lista = await page.locator('.g-ev-lista').boundingBox();
      const atual = await page.locator('.g-ev-lista [aria-current]').boundingBox();
      registra(!!lista && lista.x >= -1 && lista.x + lista.width <= tela.width + 1 && lista.y + lista.height <= tela.height + 1, `${rotulo}: a lista de eventos cabe na tela`, lista);
      registra(!!lista && !!atual && atual.y >= lista.y - 1 && atual.y + atual.height <= lista.y + lista.height + 1, `${rotulo}: o evento atual aparece na lista aberta`, { lista, atual });
      const dentro = await page.evaluate(mede);
      registra(!dentro.pequenos.length, `${rotulo}: itens da lista com 44 px`, dentro.pequenos);
      await page.screenshot({ path: `${SAIDA}/${tela.width}-${p.nome.replace(/[^a-z0-9]+/gi, '-')}-lista-de-eventos.png` });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      registra(!(await page.locator('.g-ev-menu[open]').count()), `${rotulo}: Esc fecha a lista de eventos`);
    }
    await ctx.close();
  });
}
// ---- Links diretos (6.2.0, pedido do dono) ----
// O endereço do álbum com um # no fim já abre a função: #enviar (e
// #enviar/<evento>[/<pasta>]), #rosto, #sair-da-busca, #busca=<palavra>,
// #buscar, #avisar e #apoiar. Vale tanto chegando pelo link quanto com a
// página já aberta (tocar num link desses dentro do site).
await cenario('Links diretos (6.2.0, pedido do dono)', async () => {
  const PASTAS = [
    { evento: 'Festa Junina', cap: 'festa-junina', rotulo: '2026', url: 'https://drive.google.com/drive/folders/X1' },
    { evento: 'Festa Junina', cap: 'festa-junina', rotulo: '2025', url: 'https://drive.google.com/drive/folders/X2' },
    { evento: 'Fantasia terceirão', cap: 'fantasia-terceirao', rotulo: '', url: 'https://drive.google.com/drive/folders/X3' },
  ];
  const html = galeriaIndiceHTML({ event: /** @type {any} */ ({ ...EVENTO, pixChave: 'apoio@exemplo.com', pixNome: 'Luca F. Chala', pixCidade: 'Sao Paulo' }), caps, resumo, ocultas: [], dono: false, indexavel: false, nonce: NONCE, rosto: { token: 'tok' }, busca: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const erros = [];
  page.on('pageerror', e => { const m = String(e.message || e); if (!TRANSICAO_CANCELADA.test(m)) erros.push(m); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (u === 'https://fotos.test/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (u === 'https://fotos.test/sw.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: SERVICE_WORKER });
    if (u.includes('challenges.cloudflare.com/turnstile')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.turnstile={render:function(){return 1},reset:function(){}};' });
    if (u.includes('/api/galeria/envio')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ pastas: PASTAS }) });
    if (u.includes('/api/busca?')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ resultados: [{ cap: 'festa-junina', id: 'FOTO_ACHADA_001', k: `${SLUG}.AbCdEf12` }, { cap: 'gala', id: 'FOTO_ACHADA_002', k: `${SLUG}.AbCdEf12` }] }) });
    if (/googleusercontent\.com|\/f\/[A-Za-z0-9_-]+\/[0-9]+j?(\?k=[\w.-]+)?$|\.(png|jpe?g|webp|svg)(\?|$)/.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    return route.fulfill({ status: 204, body: '' });
  });
  /** Abre o álbum já com o # no endereço (como quem toca no link recebido). @param {string} hash */
  const chega = async hash => {
    await page.goto('about:blank');
    await page.goto(`https://fotos.test/${hash}`);
    await page.waitForTimeout(700);
  };
  const itens = () => page.locator('#al-env-lista .al-env-op b').allTextContents();
  const titulo = () => page.locator('#al-env-t').textContent();

  await chega('#enviar');
  registra(await page.locator('#al-env[open]').count() === 1 && await titulo() === 'Para qual evento?' && (await itens()).length === 2, 'Link direto #enviar: abre "Mandar suas fotos" com a lista', { titulo: await titulo(), itens: await itens() });
  await page.screenshot({ path: `${SAIDA}/link-enviar.png` });
  await page.locator('#al-env [data-env="fechar"]').click();
  await page.waitForTimeout(200);
  registra(new URL(page.url()).hash === '', 'Link direto #enviar: fechar tira o # do endereço', page.url());

  await chega('#enviar/festa-junina');
  registra(await titulo() === 'Festa Junina' && JSON.stringify(await itens()) === '["2025","2026"]' && await page.locator('#al-env-voltar').isVisible(), 'Link direto #enviar/<evento>: abre no evento, com as pastas e "Voltar"', { titulo: await titulo(), itens: await itens() });
  await page.screenshot({ path: `${SAIDA}/link-enviar-evento.png` });
  await page.locator('#al-env-voltar').click();
  registra(await titulo() === 'Para qual evento?', 'Link direto #enviar/<evento>: "Voltar" mostra todos os eventos', await titulo());

  await chega('#enviar/festa-junina/2025');
  const so = await page.locator('#al-env-lista a').evaluateAll(as => as.map(a => [a.textContent, a.getAttribute('href')]));
  registra(JSON.stringify(so) === JSON.stringify([['2025', 'https://drive.google.com/drive/folders/X2']]), 'Link direto #enviar/<evento>/<pasta>: só aquela pasta', so);

  await chega('#enviar/Fantasia%20Terceirao');
  registra(await titulo() === 'Fantasia terceirão' && JSON.stringify(await itens()) === '["Abrir a pasta do evento"]', 'Link direto #enviar/<nome do evento> sem acento: evento de uma pasta vira um link', { titulo: await titulo(), itens: await itens() });

  // Com a página já aberta: um link desses dentro do site.
  await chega('');
  await page.evaluate(() => { location.hash = '#enviar/festa-junina'; });
  await page.waitForTimeout(400);
  registra(await page.locator('#al-env[open]').count() === 1 && await titulo() === 'Festa Junina', 'Link direto com a página aberta: o # novo abre a janela', await titulo());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  await chega('#rosto');
  registra(await page.locator('#rs[open]').count() === 1 && (await page.locator('#rs-t').textContent()) === 'Achar minhas fotos pelo rosto', 'Link direto #rosto: abre a busca pelo rosto', await page.locator('#rs-t').textContent());
  await page.screenshot({ path: `${SAIDA}/link-rosto.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  registra(new URL(page.url()).hash === '', 'Link direto #rosto: fechar tira o # do endereço', page.url());

  await chega('#sair-da-busca');
  registra(await page.locator('#rs[open]').count() === 1 && (await page.locator('#rs-t').textContent()) === 'Sair da busca pelo rosto', 'Link direto #sair-da-busca: abre no modo "Não quero aparecer na busca"', await page.locator('#rs-t').textContent());
  await page.keyboard.press('Escape');

  await chega('#busca=bolo');
  await page.waitForTimeout(500);
  registra(await page.locator('#bf-grade a').count() === 2 && (await page.locator('#bf-q').inputValue()) === 'bolo', 'Link direto #busca=<palavra>: já procura a palavra', { fotos: await page.locator('#bf-grade a').count(), q: await page.locator('#bf-q').inputValue() });
  await page.screenshot({ path: `${SAIDA}/link-busca.png` });

  await chega('#buscar');
  registra(await page.evaluate(() => document.activeElement?.id) === 'bf-q', 'Link direto #buscar: o foco vai para o campo de busca', await page.evaluate(() => document.activeElement?.id));

  await chega('#avisar');
  registra(await page.evaluate(() => document.activeElement?.id) === 'av-btn', 'Link direto #avisar: o foco vai para "Avisar quando chegar foto nova"', await page.evaluate(() => document.activeElement?.id));

  await chega('#apoiar');
  const pix = await page.locator('#apoiar').boundingBox();
  registra(!!pix && pix.y < 844 && pix.y + pix.height > 0 && await page.evaluate(() => window.scrollY) > 0, 'Link direto #apoiar: rola até "Apoie o projeto"', pix);
  await page.screenshot({ path: `${SAIDA}/link-apoiar.png` });

  registra(!erros.length, 'Links diretos: sem erro de JS', erros);
  await ctx.close();
});
// ---- A busca pelo rosto e a busca nas fotos no celular (v3.7.5) ----
// O Turnstile trabalha escondido desde a abertura da página: ao abrir a janela
// e marcar o aceite, "Tirar selfie" já vale. O resultado volta quando a pessoa
// abre uma foto e volta, rolado até a foto aberta.
await cenario('A busca pelo rosto e a busca nas fotos no celular (v3.7.5)', async () => {
  const RES = [{ cap: 'festa-junina', id: 'FOTO_ACHADA_001', sim: 99 }, { cap: 'gala', id: 'FOTO_ACHADA_002', sim: 91 }, { cap: 'gala', id: 'FOTO_ACHADA_003', sim: 82 }, { cap: 'gala', id: 'FOTO_TALVEZ_004', sim: 74 }];
  // Desde a v3.8.8 o servidor manda, com cada achado, o `k` do endereço da foto
  // (o álbum e a assinatura): sem ele a miniatura dá 404 e a lista guardada não vale.
  for (const r of RES) Object.assign(r, { k: `${EVENTO.slug}.AbCdEf12` });
  const html = paginas[0].html;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const erros = [];
  page.on('pageerror', e => { const m = String(e.message || e); if (!TRANSICAO_CANCELADA.test(m)) erros.push(m); });
  let tsCarregado = 0;
  let semRosto = false;
  /** @type {string[]} */
  const baixadas = [];
  // As fotos do cartão (/800) vêm coloridas: a selfie de teste (v3.9.0).
  /** @type {Buffer | null} */
  let fotoColorida = null;
  await page.route('**/*', route => {
    const u = route.request().url();
    if (fotoColorida && /\/f\/[A-Za-z0-9_-]+\/800(\?|$)/.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: fotoColorida });
    if (u === `https://fotos.test${GALERIA_EXTRA_JS.path}`) return route.fulfill({ status: 200, contentType: 'text/javascript', body: GALERIA_EXTRA_JS.texto });
    if (u.includes('/baixar/')) { baixadas.push(u); return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'X-Nome-Arquivo': 'foto.png', 'Content-Disposition': 'attachment; filename="foto.png"' }, body: PNG }); }
    if (u.startsWith('https://fotos.test/galeria/')) return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>foto</title><p>foto aberta</p>' });
    if (u === 'https://fotos.test/' || u.startsWith('https://fotos.test/#')) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (u.includes('challenges.cloudflare.com/turnstile')) {
      tsCarregado++;
      // Um Turnstile de mentira: dá o token 300 ms depois de renderizar.
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.turnstile={n:0,render:function(el,o){var id=++this.n;setTimeout(function(){o.callback("tok"+id)},300);this["o"+id]=o;return id},reset:function(id){var o=this["o"+id];if(o)setTimeout(function(){o.callback("tok-novo")},300)}};' });
    }
    if (u.includes('/api/rosto/buscar') && semRosto) return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ error: 'Não achei um rosto nessa foto. Tente de frente, com boa luz.' }) });
    if (u.includes('/api/rosto/buscar')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, resultados: RES }) });
    if (u.includes('/api/busca?')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ resultados: RES.slice(0, 2) }) });
    if (/googleusercontent\.com|\/f\/[A-Za-z0-9_-]+\/[0-9]+j?(\?k=[\w.-]+)?$|\.(png|jpe?g|webp|svg)(\?|$)/.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('https://fotos.test/');
  await page.waitForTimeout(2500);
  registra(tsCarregado === 1, 'Rosto: o Turnstile carrega sozinho ao abrir a página, antes do toque', tsCarregado);
  const b1 = await page.locator('.al-btns .al-btn').first().getAttribute('id');
  registra(b1 === 'rs-abrir', 'Rosto: "Achar minhas fotos pelo rosto" é o primeiro botão', b1);
  const corVer = await page.locator('.al-ver').evaluate(el => getComputedStyle(el).backgroundColor);
  const corRosto = await page.locator('#rs-abrir').evaluate(el => getComputedStyle(el).backgroundColor);
  registra(corVer !== corRosto, 'Rosto: o botão do rosto em destaque, "Ver todas as fotos" secundário', { corRosto, corVer });
  await page.locator('#rs-abrir').click();
  // A autorização e o botão na primeira tela, sem rolar a janela (24/12/2026).
  // 664 px é o que sobra num celular de 844 px com as barras do navegador.
  await page.setViewportSize({ width: 390, height: 664 });
  const naTela = await page.evaluate(() => { const d = /** @type {HTMLElement} */ (document.getElementById('rs')); const f = (/** @type {string} */ id) => Math.round(/** @type {HTMLElement} */ (document.getElementById(id)).getBoundingClientRect().bottom); return { rolagem: d.scrollTop, aceite: f('rs-aceite-buscar'), tirar: f('rs-tirar'), fim: Math.round(d.getBoundingClientRect().bottom) }; });
  registra(!naTela.rolagem && naTela.aceite < naTela.tirar && naTela.tirar <= naTela.fim, 'Rosto: a autorização e o "Tirar selfie" cabem na primeira tela do celular', naTela);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#rs-aceite').check();
  registra(await page.locator('#rs-tirar').isEnabled(), 'Rosto: com o aceite, "Tirar selfie" já está ativo (sem esperar o Turnstile)', await page.locator('#rs-tirar').textContent());
  // A "selfie": uma captura de verdade (um PNG válido que o navegador decodifica).
  const selfie = await page.screenshot({ clip: { x: 0, y: 0, width: 120, height: 120 } });
  fotoColorida = await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: 500 } });
  await page.locator('#rs-arquivo').setInputFiles({ name: 'selfie.png', mimeType: 'image/png', buffer: selfie });
  await page.waitForSelector('#rs-res:not([hidden]) #rs-grade a', { timeout: 8000 }).catch(() => {});
  registra(await page.locator('#rs-grade a').count() === 4 && page.url().endsWith('#minhas-fotos'), 'Rosto: o resultado aparece e o endereço ganha #minhas-fotos', page.url());
  // v3.8.8: a miniatura de cada achado sai com o `k` (sem ele a rota das fotos responde 404).
  const semK = await page.locator('#rs-grade a img').evaluateAll(imgs => imgs.map(i => i.getAttribute('src') || '').filter(u => !/\?k=[\w.-]+$/.test(u)));
  registra(semK.length === 0, 'Rosto: as miniaturas do resultado levam a assinatura (k)', semK.slice(0, 2));
  const clicada = await page.locator('#rs-grade a').nth(1).getAttribute('data-id');
  // v3.8.6: tocar abre a galeria em tela cheia, com TODAS as fotos do resultado.
  await page.locator('#rs-grade a').nth(1).click();
  await page.waitForSelector('dialog.vz[open]', { timeout: 3000 }).catch(() => {});
  registra(await page.locator('dialog.vz[open]').count() === 1 && (await page.locator('.vz-n').textContent()) === '2 de 4', 'Visor: tocar na foto abre em tela cheia, na foto tocada ("2 de 4")', await page.locator('.vz-n').textContent().catch(() => ''));
  const caixaImg = await page.locator('.vz-img').boundingBox();
  registra(!!caixaImg && caixaImg.width >= 380 && caixaImg.height >= 800, 'Visor: a foto ocupa a tela inteira', caixaImg);
  // Deslizar para a esquerda: a próxima.
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 420 }] });
  for (const x of [250, 200, 150, 120]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 425 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  registra((await page.locator('.vz-n').textContent()) === '3 de 4', 'Visor: deslizar para o lado passa para a próxima', await page.locator('.vz-n').textContent());
  // Elástico na borda (6.7.0): 3ª → 4ª (a última); deslizar de novo para a esquerda não tem foto e tem de empurrar a imagem, sem trocar.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 420 }] });
  for (const x of [250, 200, 150, 120]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 425 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 420 }] });
  for (const x of [250, 200, 150, 120]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 425 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(60);
  const naUltima = (await page.locator('.vz-n').textContent()) === '4 de 4';
  const elastico = await page.locator('.vz-img.vz-borda-d').count();
  await page.waitForTimeout(500);
  registra(naUltima && elastico === 1 && await page.locator('.vz-img.vz-borda-d').count() === 0, 'Visor: além da última foto a imagem dá o elástico e a classe sai sozinha', { naUltima, elastico });
  // Volta uma para o resto do roteiro seguir na "3 de 4".
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 420 }] });
  for (const x of [170, 220, 270, 320]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 425 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  // Zoom (v3.8.7): toque duplo amplia; ampliada, deslizar não troca a foto; toque duplo volta; pinça amplia.
  const toqueEm = async (/** @type {number} */ x, /** @type {number} */ y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await toqueEm(200, 420); await page.waitForTimeout(80); await toqueEm(200, 420);
  await page.waitForTimeout(150);
  registra(/scale\(2\.5\)/.test((await page.locator('.vz-img').getAttribute('style')) || ''), 'Visor: toque duplo amplia a foto', await page.locator('.vz-img').getAttribute('style'));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 420 }] });
  for (const x of [250, 200, 150]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 420 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
  registra((await page.locator('.vz-n').textContent()) === '3 de 4', 'Visor: ampliada, arrastar move a foto (não troca)', await page.locator('.vz-n').textContent());
  await page.waitForTimeout(400);
  await toqueEm(200, 420); await page.waitForTimeout(80); await toqueEm(200, 420);
  await page.waitForTimeout(150);
  registra(!/scale/.test((await page.locator('.vz-img').getAttribute('style')) || ''), 'Visor: toque duplo de novo volta ao tamanho normal', await page.locator('.vz-img').getAttribute('style'));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 170, y: 420, id: 1 }, { x: 220, y: 420, id: 2 }] });
  for (const d of [40, 80, 120]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 170 - d, y: 420, id: 1 }, { x: 220 + d, y: 420, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
  const escalaPinca = Number((/scale\(([0-9.]+)\)/.exec((await page.locator('.vz-img').getAttribute('style')) || '') || [])[1] || 1);
  registra(escalaPinca > 2, 'Visor: pinça com dois dedos amplia', escalaPinca);
  await page.waitForTimeout(400);
  await toqueEm(200, 420); await page.waitForTimeout(80); await toqueEm(200, 420);
  await page.waitForTimeout(150);
  registra(ehBaixarDoAlbum((await page.locator('.vz-baixar').getAttribute('href')) || ''), 'Visor: "Baixar" leva ao original daquela foto', await page.locator('.vz-baixar').getAttribute('href'));
  // Voltar (botão do celular) fecha o visor e fica no resultado.
  await page.goBack();
  await page.waitForTimeout(300);
  registra(await page.locator('dialog.vz[open]').count() === 0 && page.url().endsWith('#minhas-fotos'), 'Visor: voltar fecha a foto e fica no resultado', page.url());
  // "Ver no evento" ainda leva à página do evento, e voltar traz o resultado.
  await page.locator('#rs-grade a').nth(1).click();
  await page.waitForSelector('dialog.vz[open]', { timeout: 3000 }).catch(() => {});
  await page.locator('.vz-base [data-vz="ver"]').click();
  await page.waitForURL(/\/galeria\//);
  await page.goBack();
  await page.waitForSelector('#rs-res:not([hidden]) #rs-grade a', { timeout: 5000 }).catch(() => {});
  registra(await page.locator('#rs-grade a').count() === 4, 'Rosto: voltar da foto traz o resultado de volta', await page.locator('#rs-grade a').count());
  registra(await page.locator('#rs-grade a.rs-ultima').getAttribute('data-id').catch(() => null) === clicada, 'Rosto: a foto que foi aberta fica marcada e à vista', clicada);
  registra(await page.locator('#rs-grade > .rs-ev h3').count() === 2, 'Rosto: o resultado vem separado por evento', await page.locator('#rs-grade > .rs-ev h3').allTextContents());
  registra((await page.locator('#rs-grade .rs-talvez > h3').textContent().catch(() => '')) === 'Talvez seja você (1)' && await page.locator('#rs-grade .rs-talvez a[data-id="FOTO_TALVEZ_004"]').count() === 1, 'Rosto: a menos parecida vai para "Talvez seja você", no fim', '');
  // Baixar todas as fotos do resultado: o fluxo da galeria (folha, confirmação acima de 10, fila).
  const botoesBaixar = await page.locator('#rs-baixar .rs-btn').allTextContents();
  registra(botoesBaixar.length === 2 && botoesBaixar[0] === 'Baixar só as certas (3)' && botoesBaixar[1] === 'Baixar todas, incluindo "Talvez" (4)', 'Baixar: com "Talvez", dois botões (só as certas / todas)', botoesBaixar);
  const alturaBaixar = await page.locator('#rs-baixar .rs-btn').evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().height)));
  registra(alturaBaixar.every(h => h >= 44), 'Baixar: os botões têm 44 px ou mais de altura', alturaBaixar);
  await page.locator('#rs-baixar').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SAIDA}/390-minhas-baixar.png` });
  await page.locator('#rs-baixar .rs-btn').nth(1).click();
  await page.waitForSelector('#g-folha:not([hidden])', { timeout: 5000 }).catch(() => {});
  registra((await page.locator('#g-folha-t').textContent()) === 'Baixar 4 fotos', 'Baixar: "todas" abre a folha da galeria com as 4 fotos', await page.locator('#g-folha-t').textContent());
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${SAIDA}/390-minhas-baixar-folha.png` });
  await page.locator('#g-folha-ops [data-v="max"]').first().click();
  await page.waitForTimeout(1500);
  registra(baixadas.length >= 1 && baixadas[0].includes('/galeria/' + EVENTO.slug + '/festa-junina/baixar/FOTO_ACHADA_001'), 'Baixar: cada foto passa pelo /baixar/ do evento dela', baixadas.slice(0, 2));
  await page.locator('#g-folha [data-acao="fechar-folha"]').click();
  await page.waitForTimeout(400);
  registra(await page.locator('#g-folha').isHidden(), 'Baixar: Fechar fecha a folha', await page.locator('#g-folha-msg').textContent());
  // Cartão "minhas fotos" (v3.9.0): montado no aparelho, num canvas.
  registra(await page.locator('#rs-cartao-abrir').isVisible(), 'Cartão: o botão aparece com o resultado', '');
  await page.locator('#rs-cartao-abrir').click();
  await page.waitForSelector('#rs-cartao[open]', { timeout: 8000 }).catch(() => {});
  const cartao = await page.evaluate(() => {
    const cv = /** @type {HTMLCanvasElement} */ (document.getElementById('rs-cartao-cv'));
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const cores = new Set();
    for (let i = 0; i < d.length; i += 4 * 997) cores.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
    return { aberto: /** @type {HTMLDialogElement} */ (document.getElementById('rs-cartao')).open, w: cv.width, h: cv.height, cores: cores.size };
  });
  registra(cartao.aberto && cartao.w === 1080 && cartao.h === 1920 && cartao.cores > 8, 'Cartão: abre com a imagem 1080×1920 desenhada (fotos e texto)', cartao);
  if (process.env.CARTAO_PNG) {
    const png = await page.evaluate(() => /** @type {HTMLCanvasElement} */ (document.getElementById('rs-cartao-cv')).toDataURL('image/png'));
    (await import('node:fs')).writeFileSync(process.env.CARTAO_PNG, Buffer.from(png.split(',')[1], 'base64'));
  }
  await page.locator('#rs-cartao-fechar').click();
  registra(!(await page.locator('#rs-cartao[open]').count()), 'Cartão: Fechar fecha', '');
  // Busca nas fotos: o mesmo.
  // v3.8.7: as sugestões saíram da abertura; a pessoa digita.
  await page.locator('#bf-q').fill('bolo');
  await page.locator('#bf-q').press('Enter');
  await page.waitForSelector('#bf-res:not([hidden]) #bf-grade a');
  registra(decodeURIComponent(page.url()).endsWith('#busca=bolo'), 'Busca: o endereço guarda o termo', page.url());
  await page.locator('#bf-grade a').first().click();
  await page.waitForSelector('dialog.vz[open]', { timeout: 3000 }).catch(() => {});
  registra((await page.locator('.vz-n').textContent().catch(() => '')) === '1 de 2', 'Visor: a busca por palavra também abre em tela cheia', await page.locator('.vz-n').textContent().catch(() => ''));
  await page.locator('.vz-base [data-vz="ver"]').click();
  await page.waitForURL(/\/galeria\//);
  await page.goBack();
  await page.waitForSelector('#bf-res:not([hidden]) #bf-grade a', { timeout: 5000 }).catch(() => {});
  registra(await page.locator('#bf-grade a').count() === 2 && (await page.locator('#bf-q').inputValue()) === 'bolo', 'Busca: voltar da foto traz o resultado e o termo de volta', '');
  // Selfie sem rosto: a mensagem fica na janela (antes sumia na hora).
  semRosto = true;
  await page.locator('#rs-abrir').click();
  await page.locator('#rs-aceite').check();
  await page.waitForFunction(() => !(/** @type {any} */ (document.getElementById("rs-tirar"))).disabled, null, { timeout: 5000 }).catch(() => {});
  await page.locator('#rs-arquivo').setInputFiles({ name: 'selfie.png', mimeType: 'image/png', buffer: selfie });
  await page.waitForTimeout(1200);
  const aviso = (await page.locator('#rs-erro').textContent()) || '';
  registra(/Não achei um rosto/.test(aviso), 'Rosto: a mensagem de erro fica na tela', aviso);
  // "Não quero aparecer na busca" mora no fim da janela, em texto cinza (link
  // .rs-link, depois dos botões); o destaque da selfie fica no topo (02/12/2026).
  await page.keyboard.press('Escape');
  await page.locator('#rs-abrir').click();
  const lugar = await page.evaluate(() => { const d = document.querySelector('.rs-destaques'); const m = document.getElementById('rs-modo'); const t = document.getElementById('rs-tirar'); return { noTopo: !!d && !!m && d.contains(m), link: !!m && m.classList.contains('rs-link'), depoisDosBotoes: !!m && !!t && m.getBoundingClientRect().top > t.getBoundingClientRect().bottom }; });
  registra(!lugar.noTopo && lugar.link && lugar.depoisDosBotoes && await page.locator('#rs-dest-buscar').isVisible(), 'Rosto: "Não quero aparecer" em texto cinza no fim da janela, e o destaque da selfie no topo', lugar);
  registra(await page.locator('#rs-pol-buscar').isVisible(), 'Rosto: no modo de buscar, "pode sair pelo link abaixo" aparece');
  await page.locator('#rs-modo').click();
  registra(!(await page.locator('#rs-pol-buscar').isVisible()), 'Rosto: no modo de sair, a frase "pelo link abaixo" some (o link agora é "Quero achar minhas fotos")');
  registra((await page.locator('#rs-t').textContent()) === 'Sair da busca pelo rosto' && await page.locator('#rs-txt-sair').isVisible() && !(await page.locator('#rs-dest-buscar').isVisible()), 'Rosto: "Não quero aparecer" leva ao modo de sair (e o "selfie não fica guardada" some)', await page.locator('#rs-t').textContent());
  await page.keyboard.press('Escape');
  registra(!erros.length, 'Buscas: sem erro de JS', erros);
  await page.screenshot({ path: `${SAIDA}/390-busca-rosto-de-volta.png` });
  await ctx.close();
});

// ---- "Minhas fotos" que se atualiza sozinho (v3.8.3) ----
// A busca salva é de antes das fotos novas (idx mais novo): "Ver minhas fotos"
// mostra a lista salva na hora e depois junta as novas, marcadas.
await cenario('"Minhas fotos" que se atualiza sozinho (v3.8.3)', async () => {
  const html = galeriaIndiceHTML({ event: /** @type {any} */ (EVENTO), caps, resumo, ocultas: [], dono: false, indexavel: false, nonce: NONCE, rosto: { token: 'tok', idx: Date.now() }, busca: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const erros = [];
  page.on('pageerror', e => { const m = String(e.message || e); if (!TRANSICAO_CANCELADA.test(m)) erros.push(m); });
  const salva = { em: Date.now() - 86400000, j: { resultados: [{ cap: 'gala', id: 'FOTO_ACHADA_002', sim: 91 }], semIndice: false, faces: ['11111111-2222-3333-4444-555555555555'] } };
  for (const r of salva.j.resultados) Object.assign(r, { k: `${EVENTO.slug}.AbCdEf12` });
  await page.addInitScript(({ v, chave }) => { try { globalThis.localStorage.setItem(chave, v); } catch { /* sem armazenamento */ } }, { v: JSON.stringify(salva), chave: `rs-res:${SLUG}` });
  /** @type {any} */
  let pedido = null;
  await page.route('**/*', route => {
    const u = route.request().url();
    if (u === 'https://fotos.test/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (u.startsWith('https://challenges.cloudflare.com/')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.turnstile={n:0,render:function(el,o){var id=++this.n;setTimeout(function(){o.callback("tok"+id)},300);this["o"+id]=o;return id},reset:function(id){}};' });
    if (u.includes('/api/rosto/atualizar')) { pedido = JSON.parse(route.request().postData() || '{}'); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, resultados: [{ cap: 'gala', id: 'FOTO_ACHADA_002', sim: 92 }, { cap: 'festa-junina', id: 'FOTO_NOVA_00005', sim: 88 }] }) }); }
    if (/\/f\/[A-Za-z0-9_-]+\/[0-9]+j?(\?k=[\w.-]+)?$|\.(png|jpe?g|webp|svg)(\?|$)/.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('https://fotos.test/');
  await page.waitForTimeout(1500);
  registra(await page.locator('#rs-minhas').count() === 1, 'Minhas fotos: o botão "Ver minhas fotos" aparece com a busca salva', '');
  await page.locator('#rs-minhas').click();
  await page.waitForSelector('#rs-grade a.rs-nova', { timeout: 6000 }).catch(() => {});
  registra(await page.locator('#rs-grade a').count() === 2 && await page.locator('#rs-grade a.rs-nova[data-id="FOTO_NOVA_00005"]').count() === 1, 'Minhas fotos: a foto nova entra, marcada como nova', await page.locator('#rs-grade a').count());
  registra(!!pedido && Array.isArray(pedido.faces) && pedido.faces.length === 1 && !('imagem' in pedido), 'Minhas fotos: atualiza só com os rostos guardados, sem selfie', pedido);
  registra(/1 foto nova sua/.test((await page.locator('#rs-res-sub').textContent()) || ''), 'Minhas fotos: diz quantas fotos novas', await page.locator('#rs-res-sub').textContent());
  registra(!erros.length, 'Minhas fotos: sem erro de JS', erros);
  await ctx.close();
});

// ---- Navegador embutido de app (v3.11.0, src/ui/navegador-embutido.js) ----
// Quem abre o link pelo Instagram cai no navegador de dentro do app, onde
// baixar e os avisos falham calados. A faixa só aparece quando a pessoa tenta
// baixar, cabe na tela e tem alvos de 44 px; no Android, "Abrir no Chrome".
await cenario('Navegador embutido de app (v3.11.0, src/ui/navegador-embutido.js)', async () => {
  const evento = /** @type {string} */ (paginas[paginas.length - 1].html);
  const UAS = {
    'Instagram (iPhone)': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0 (iPhone14,5; iOS 17_5; pt_BR)',
    'Instagram (Android)': 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 Instagram 330.0.0.0 Android',
    'Safari (iPhone)': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  };
  for (const [nomeUa, userAgent] of Object.entries(UAS)) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent });
    const page = await ctx.newPage();
    const erros = /** @type {string[]} */ ([]);
    page.on('pageerror', e => erros.push(String(e).slice(0, 160)));
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u === 'https://fotos.test/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: evento });
      // Sem os dois scripts a folha de baixar não abre, e a faixa por cima
      // dela passou despercebida até a revisão de 23/12/2026.
      if (u === `https://fotos.test${GALERIA_JS.path}`) return route.fulfill({ status: 200, contentType: 'text/javascript', body: GALERIA_JS.texto });
      if (u === `https://fotos.test${GALERIA_EXTRA_JS.path}`) return route.fulfill({ status: 200, contentType: 'text/javascript', body: GALERIA_EXTRA_JS.texto });
      if (/\.(png|jpe?g|webp|svg)(\?|$)|\/f\//.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('https://fotos.test/');
    await page.waitForTimeout(600);
    const rotulo = `Navegador embutido, ${nomeUa}`;
    const antes = await page.locator('#nav-emb').isVisible();
    await page.locator('[data-acao="baixar-tudo"]').tap();
    await page.waitForTimeout(300);
    const depois = await page.locator('#nav-emb').isVisible();
    if (nomeUa.startsWith('Safari')) {
      registra(!antes && !depois, `${rotulo}: no navegador de verdade, a faixa nunca aparece`, { antes, depois });
    } else {
      registra(!antes && depois, `${rotulo}: nada na entrada; ao tocar em "Baixar tudo", a faixa aparece`, { antes, depois });
      const texto = (await page.locator('#nav-emb-txt').textContent()) || '';
      registra(/navegador do Instagram/.test(texto), `${rotulo}: a faixa diz em que navegador a pessoa está`, texto);
      const caixa = await page.locator('#nav-emb').boundingBox();
      registra(!!caixa && caixa.x >= -1 && caixa.x + caixa.width <= 361 && caixa.y + caixa.height <= 741, `${rotulo}: a faixa cabe na tela`, caixa);
      const m = await page.evaluate(mede);
      registra(!m.pequenos.length && !m.rolaDeLado, `${rotulo}: botões da faixa com 44 px, nada vaza`, { pequenos: m.pequenos, vaza: m.vaza });
      // O mesmo toque abre a folha e a faixa: nenhum botão de uma pode ficar
      // debaixo da outra.
      const folha = await page.evaluate(() => {
        const f = document.getElementById('g-folha');
        const botoes = [...document.querySelectorAll('#g-folha a, #g-folha button, #nav-emb a, #nav-emb button')].filter(b => /** @type {HTMLElement} */ (b).offsetParent !== null);
        return { aberta: !!f && !f.hidden, cobertos: botoes.filter(b => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !e || !b.contains(e); }).map(b => (b.textContent || '').trim().slice(0, 30)) };
      });
      registra(folha.aberta && !folha.cobertos.length, `${rotulo}: a folha de baixar abre e nenhum botão fica coberto`, folha);
      const abrir = page.locator('#nav-emb-abrir');
      if (nomeUa.includes('Android')) {
        registra(await abrir.isVisible() && /^intent:\/\/fotos\.test\/#Intent;scheme=https;package=com\.android\.chrome;S\.browser_fallback_url=https%3A%2F%2Ffotos\.test%2F;end$/.test((await abrir.getAttribute('href')) || ''), `${rotulo}: "Abrir no Chrome" com o endereço da página (e a volta, sem Chrome)`, await abrir.getAttribute('href'));
      } else {
        registra(!(await abrir.isVisible()) && /Abrir no navegador/.test(texto), `${rotulo}: no iPhone, o caminho pelo menu (sem link que não funcionaria)`, texto);
      }
      await page.screenshot({ path: `${SAIDA}/navegador-embutido-${nomeUa.includes('Android') ? 'android' : 'iphone'}.png` });
      await page.locator('#nav-emb-fechar').tap();
      registra(!(await page.locator('#nav-emb').isVisible()), `${rotulo}: "Fechar" esconde a faixa`, '');
    }
    registra(!erros.length, `${rotulo}: sem erro de JS`, erros);
    await ctx.close();
  }
});

// ---- Aviso de foto nova sem push (v3.11.0, revisão final) ----
// O navegador de dentro do app NÃO tem PushManager/Notification; o Chromium
// do roteiro tem. Trocar só o user agent mostrava o botão de avisos como num
// navegador normal — foi assim que o #av-btn "inexistente no app" passou.
// Aqui as duas APIs saem antes de a página carregar, e o que se confere é o
// que a pessoa lê no álbum de verdade (não um DOM de mentira).
await cenario('Aviso de foto nova sem push (v3.11.0, revisão final)', async () => {
  const album = /** @type {string} */ (paginas[0].html);
  const CASOS = {
    'Instagram (iPhone)': ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0 (iPhone14,5; iOS 17_5; pt_BR)', /Abra o álbum no navegador/],
    'Instagram (Android)': ['Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 Instagram 330.0.0.0 Android', /Abra o álbum no navegador/],
    'Safari (iPhone), fora da Tela de Início': ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', /Adicionar à Tela de Início/],
  };
  for (const [nomeUa, [userAgent, espera]] of Object.entries(CASOS)) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent });
    await ctx.addInitScript(() => { const w = /** @type {any} */ (globalThis); delete w.PushManager; delete w.Notification; });
    const page = await ctx.newPage();
    const erros = /** @type {string[]} */ ([]);
    page.on('pageerror', e => erros.push(String(e).slice(0, 160)));
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u === 'https://fotos.test/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: album });
      if (/\.(png|jpe?g|webp|svg)(\?|$)|\/f\//.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
      return route.fulfill({ status: 204, body: '' });
    });
    await page.goto('https://fotos.test/');
    await page.waitForTimeout(400);
    const rotulo = `Aviso sem push, ${nomeUa}`;
    const semApi = await page.evaluate(() => !('PushManager' in globalThis) && !('Notification' in globalThis));
    registra(semApi, `${rotulo}: o roteiro tirou PushManager e Notification`, '');
    const btn = await page.locator('#av-btn').isVisible();
    const frase = await page.locator('#av-msg').isVisible();
    const texto = (await page.locator('#av-msg').textContent().catch(() => '')) || '';
    registra(!btn && frase && espera.test(texto), `${rotulo}: sem botão de avisos (que nada faria); a frase certa à vista`, { btn, frase, texto });
    if (nomeUa.startsWith('Instagram (Android)')) await page.locator('#av-msg').screenshot({ path: `${SAIDA}/aviso-sem-push-android.png` });
    registra(!erros.length, `${rotulo}: sem erro de JS`, erros);
    await ctx.close();
  }
});

// ---- Página inicial: chegar ao fim carrega mais eventos sozinho (v4.5.0) ----
await cenario('Página inicial: chegar ao fim carrega mais eventos sozinho (v4.5.0)', async () => {
  const eventos = Array.from({ length: 40 }, (_, i) => ({ id: String(i + 1), slug: `ev-${i + 1}`, title: `Evento ${i + 1}`, date: `2025-${String((i % 12) + 1).padStart(2, '0')}-10`, category: 'Shows', accessType: 'public', visible: true, driveUrl: `https://drive.google.com/drive/folders/PASTA_TESTE_${String(i).padStart(4, '0')}` }));
  const inicio = galleryHTML(eventos, '', '');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const erros = [];
  let buscas = 0, semRede = true;
  page.on('pageerror', e => erros.push(String(e).slice(0, 160)));
  await page.route('**/*', route => {
    const u = route.request().url();
    if (u === 'https://fotos.test/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: inicio });
    if (u.endsWith(SCRIPTS.busca.path)) { buscas++; return semRede ? route.abort() : route.fulfill({ status: 200, contentType: 'text/javascript', body: SCRIPTS.busca.js }); }
    if (/\.(png|jpe?g|webp|svg)(\?|$)|googleusercontent/.test(u)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('https://fotos.test/');
  const visiveis = () => page.evaluate(() => document.querySelectorAll('.card[data-card]:not(.hidden)').length);
  const antes = await visiveis();
  for (let i = 0; i < 10 && (await visiveis()) < 40; i++) { await page.mouse.wheel(0, 4000); await page.waitForTimeout(250); }
  const depois = await visiveis();
  registra(antes === 12 && depois === 40, 'Início: rolar até o fim carrega mais eventos sozinho (12 → 40)', { antes, depois });
  registra(!(await page.locator('#load-more').isVisible()), 'Início: com tudo à mostra, o "Carregar mais" some', '');
  // No fim da página a barra de busca ficava abrindo e fechando sem parar
  // (6.18.0): encolher mudava a altura da página, e a rolagem voltava sozinha.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  const noFim = await page.evaluate(() => new Promise(resolve => {
    const barra = /** @type {HTMLElement} */ (document.querySelector('.controls-wrap'));
    /** @type {Set<string>} */
    const estados = new Set();
    let n = 0;
    const f = () => { estados.add(`${window.scrollY} ${barra.className}`); if (++n < 40) requestAnimationFrame(f); else resolve([...estados]); };
    f();
  }));
  registra(noFim.length === 1 && /controls-collapsed/.test(noFim[0]), 'Início: no fim da página a barra de busca fica escondida e parada', noFim);
  const barraTopo = () => page.evaluate(() => Math.round(/** @type {HTMLElement} */ (document.querySelector('.controls-wrap')).getBoundingClientRect().top));
  await page.focus('#search');
  await page.waitForTimeout(400);
  const comFoco = await barraTopo();
  await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).blur());
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(500);
  const subindo = await barraTopo();
  registra(comFoco === 0 && subindo === 0, 'Início: o foco pelo teclado e rolar para cima trazem a barra de volta', { comFoco, subindo });
  await page.fill('#search', 'Evento 3');
  await page.waitForTimeout(150);
  const busca = await visiveis();
  registra(busca === 11, 'Início: a busca segue filtrando (11 com "Evento 3")', busca);
  // A busca que perdoa erro vem no primeiro toque no campo; aqui a rede falhou nessa hora.
  const conta = () => page.evaluate(() => document.getElementById('result-count')?.textContent);
  await page.fill('#search', 'Evneto 3');
  await page.waitForTimeout(200);
  const semEla = await visiveis();
  semRede = false;
  await page.fill('#search', 'Evneto 37');
  await page.waitForTimeout(400);
  const comEla = { n: await visiveis(), conta: await conta() };
  registra(buscas >= 2 && semEla === 0 && comEla.n === 1 && comEla.conta === '1 projeto parecido', 'Início: com erro de digitação também acha; sem rede, vale a busca de antes e ela tenta de novo', { buscas, semEla, comEla });
  await page.fill('#search', 'xadrez');
  await page.waitForTimeout(200);
  registra(await visiveis() === 0 && await page.locator('#no-results').isVisible(), 'Início: o que não existe continua sem resultado', await conta());
  registra(!erros.length, 'Início: sem erro de JS', erros);
  await ctx.close();
});

await cenario('Ajuda: uma pergunta escrita do jeito da pessoa acha a resposta', async () => {
  const pagina = String(ajudaHTML({ event: { slug: 'album', title: 'Álbum', pixChave: 'x' }, tema: '', base: '/galeria/album', nonce: 'n', contas: true }));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  /** @type {string[]} */
  const erros = [];
  page.on('pageerror', e => erros.push(String(e).slice(0, 160)));
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.pathname === '/galeria/album/ajuda') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pagina });
    if (u.pathname === SCRIPTS.busca.path) return route.fulfill({ status: 200, contentType: 'text/javascript', body: SCRIPTS.busca.js });
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('https://fotos.test/galeria/album/ajuda');
  await page.locator('#aj-q').tap();
  await page.waitForFunction(() => 'fotosBusca' in window);
  const pergunta = async (/** @type {string} */ q) => { await page.fill('#aj-q', q); return page.evaluate(() => ({ abertas: [...document.querySelectorAll('details[data-q]:not([hidden])')].map(d => d.querySelector('summary')?.textContent), nada: !document.getElementById('aj-nada')?.hidden })); };
  const baixar = await pergunta('como baixo todas as fotos'), errada = await pergunta('quanto cutsa'), nada = await pergunta('xadrez');
  registra(baixar.abertas.includes('Como baixo uma foto?') && errada.abertas.includes('O álbum custa alguma coisa?') && baixar.abertas.length < 6, 'Ajuda: a pergunta inteira e a com erro de digitação acham a resposta', { baixar, errada });
  registra(nada.nada && !nada.abertas.length, 'Ajuda: sem resposta, diz que não achou', nada);
  registra(!erros.length, 'Ajuda: sem erro de JS', erros);
  await ctx.close();
});

await browser.close();
fim();
