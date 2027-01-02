/* global Blob */
// A folha de baixar (galeria-js-extra.js) rodando num DOM de mentira: foto que
// saiu do álbum no meio do lote, tentar de novo, e os textos da folha.
import { describe, it, expect } from 'vitest';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';
import { FOLHA_HTML, FOLHA_CSS } from '../src/ui/folha.js';
import { juntaEmZip } from '../src/navegador/zip.js';
import { domFalso, assenta } from './helpers/dom-falso.js';

const IDS = Array.from({ length: 5 }, (_, i) => 'IDDAFOTO_DE_TESTE_0' + i);
const fotos = (n = 5) => IDS.slice(0, n).map(id => ({ id, cap: '', nome: id + '.jpg', bytes: 0, pesoEst: 100, redes: null, video: false, live: null, semNome: true }));

/**
 * @param {{ aparelho?: 'computador' | 'iphone' | 'android', status?: (n: number, sonda: boolean) => number }} [o]
 */
function monta({ aparelho = 'computador', status = () => 200 } = {}) {
  /** @type {string[]} */ const pedidos = [];
  /** @type {string[]} */ const baixados = [];
  /** @type {string[]} */ const avisos = [];
  /** @type {number[]} */ const lotes = [];
  const ua = aparelho === 'iphone' ? 'iPhone' : aparelho === 'android' ? 'Android' : 'X11';
  const dom = domFalso(FOLHA_HTML, {
    navigator: { userAgent: ua, platform: '', maxTouchPoints: 0, canShare: () => true, share: async (/** @type {any} */ d) => { lotes.push(d.files.length); } },
    matchMedia: () => ({ matches: aparelho === 'computador' }),
    setTimeout: (/** @type {any} */ f) => globalThis.setTimeout(f, 0),
    fetch: async (/** @type {string} */ url) => {
      pedidos.push(url);
      const n = IDS.findIndex(id => url.includes(id));
      const s = status(n, url.includes('p=1'));
      if (s === 204 || (s === 200 && url.includes('p=1'))) return new Response(null, { status: 204 });
      if (s !== 200) return new Response('x', { status: s });
      return new Response(new Blob([new Uint8Array(10)], { type: 'image/jpeg' }), { headers: { 'X-Nome-Arquivo': `f${n}.jpg` } });
    },
  });
  dom.document.addEventListener('click', (/** @type {any} */ e) => { if (e.target.tagName === 'A') baixados.push(e.target.download || e.target.href); });
  const ponte = {
    D: { slug: 'album', cap: '', amigavel: null }, fotos: [], fav: new Set(), vistas: [], folha: dom.el('g-folha'),
    favoritas: () => [], enderecoDaFoto: () => '/', semExt: (/** @type {string} */ n) => n.replace(/\.[^.]+$/, ''), extDoNome: () => 'jpg',
    fmtBytes: (/** @type {number} */ n) => (n ? n + ' B' : ''), noTopo: () => false, empilha() {}, avisa: (/** @type {string} */ t) => avisos.push(t), zip: '/zip.js', dl: /** @type {any} */ (null),
  };
  dom.document.currentScript = { galeriaX: ponte };
  // O <script> do ZIP "chega" logo depois de posto na página, com o módulo de verdade.
  dom.document.aoInserir = (/** @type {any} */ c) => { if (c.tagName === 'SCRIPT') globalThis.setTimeout(() => { dom.window.fotosZip = { juntaEmZip }; c.onload(); }, 0); };
  dom.roda(GALERIA_EXTRA_JS.texto);
  const botao = (/** @type {string} */ texto) => dom.el('g-folha-ops').querySelectorAll('button').find((/** @type {any} */ b) => b.textContent.includes(texto));
  const msg = () => dom.el('g-folha-msg').textContent;
  const passa = async () => { for (let i = 0; i < 20; i++) { await assenta(); await new Promise(r => setTimeout(r, 2)); } };
  return { dom, dl: ponte.dl, pedidos, baixados, avisos, lotes, botao, msg, passa };
}
const nome = (/** @type {string} */ u) => Number(u.match(/TESTE_0(\d)/)?.[1]);

describe('uma foto que saiu do álbum não para as outras (M1)', () => {
  const so404 = (/** @type {number} */ n) => (n === 2 ? 404 : 200);

  it('no ZIP: pula, monta com as outras e avisa quantas ficaram de fora', async () => {
    const t = monta({ status: so404 });
    t.dl.abreFolha(fotos(), true);
    t.botao('em um ZIP').click();
    await t.passa();
    expect(t.pedidos.map(nome)).toEqual([0, 1, 2, 3, 4]);
    expect(t.baixados).toEqual(['album.zip']);
    expect(t.msg()).toContain('ZIP pronto: 4 arquivos');
    expect(t.msg()).toContain('1 não está mais no álbum');
  });

  it('na fila um por um: baixa as outras e diz o número', async () => {
    const t = monta({ status: so404 });
    t.dl.abreFolha(fotos(), true);
    t.botao('Tamanho máximo').click();
    await t.passa();
    expect(t.baixados).toHaveLength(4);
    expect(t.msg()).toBe('4 baixadas; 1 não está mais no álbum.');
  });

  it('nos lotes do iPhone: manda as outras', async () => {
    const t = monta({ aparelho: 'iphone', status: so404 });
    t.dl.abreFolha(fotos(), true);
    t.botao('no Fotos').click();
    await t.passa();
    expect(t.lotes).toEqual([4]);
    expect(t.msg()).toContain('1 não está mais no álbum');
  });

  it('todas fora: nenhum ZIP, e a mensagem diz o que houve', async () => {
    const t = monta({ status: () => 404 });
    t.dl.abreFolha(fotos(), true);
    t.botao('em um ZIP').click();
    await t.passa();
    expect(t.baixados).toEqual([]);
    expect(t.msg()).toBe('Nenhuma destas fotos está mais no álbum.');
  });

  it('erro que vale para todas (500) continua parando, sem ZIP parcial, com "Tentar de novo"', async () => {
    const t = monta({ status: n => (n === 2 ? 500 : 200) });
    t.dl.abreFolha(fotos(), true);
    t.botao('em um ZIP').click();
    await t.passa();
    expect(t.pedidos.map(nome)).toEqual([0, 1, 2]);
    expect(t.baixados).toEqual([]);
    expect(t.botao('Tentar de novo')).toBeTruthy();
  });

  it('erro na fila um por um também oferece "Tentar de novo", a partir da que falhou', async () => {
    let falha = true;
    const t = monta({ status: n => (n === 2 && falha ? 500 : 200) });
    t.dl.abreFolha(fotos(), true);
    t.botao('Tamanho máximo').click();
    await t.passa();
    expect(t.baixados).toHaveLength(2);
    falha = false;
    t.botao('Tentar de novo').click();
    await t.passa();
    expect(t.baixados).toHaveLength(5);
  });
});

describe('o ZIP', () => {
  it('tentar de novo não conta outra vez as fotos já buscadas (B13)', async () => {
    let falha = true;
    const t = monta({ status: n => (n === 2 && falha ? 500 : 200) });
    t.dl.abreFolha(fotos(), true);
    t.botao('em um ZIP').click();
    await t.passa();
    falha = false;
    t.pedidos.length = 0;
    t.botao('Tentar de novo').click();
    await t.passa();
    expect(t.pedidos.map(u => u.includes('c=0'))).toEqual([true, true, false, false, false]);
  });

  it('vídeo maior que o teto vai à parte e não derruba o ZIP das outras', async () => {
    const t = monta();
    const l = fotos(3);
    l[1].bytes = 700e6; l[1].semNome = false;
    t.dl.abreFolha(l, true);
    t.botao('em um ZIP').click();
    await t.passa();
    expect(t.baixados).toHaveLength(2);
    expect(t.baixados[0]).toBe('album.zip');
    expect(t.baixados[1]).toContain(IDS[1]);
    expect(t.msg()).toContain('ZIP pronto: 2 arquivos');
    expect(t.msg()).toContain('1 vídeo grande demais para o ZIP foi baixado à parte.');
  });

  it('fechar no meio e abrir outra foto não mostra o "Cancelado." do anterior (B12)', async () => {
    const t = monta();
    t.dl.abreFolha(fotos(), true);
    t.botao('em um ZIP').click();
    t.dl.fechaFolha();
    t.dl.abreFolha(fotos(1), true);
    await t.passa();
    expect(t.msg()).toBe('');
  });
});

describe('os textos da folha', () => {
  it('sem peso nem nome, não diz "muitos arquivos" nem mostra o código do Drive (B10)', () => {
    const t = monta();
    const muitas = Array.from({ length: 12 }, (_, i) => ({ ...fotos(1)[0], id: 'IDDAFOTO_X' + i }));
    t.dl.abreFolha(muitas);
    expect(t.dom.el('g-folha-ops').textContent).toContain('Pode demorar.');
    expect(t.dom.el('g-folha-ops').textContent).not.toContain('muitos arquivos');
    t.dl.abreFolha(fotos(1), true);
    expect(t.dom.el('g-folha-t').textContent).toBe('Baixar 1 foto');
    expect(t.dom.el('g-folha-ops').textContent).not.toContain('IDDAFOTO');
  });

  it('no Android os lotes não falam em iPhone (B11)', async () => {
    const t = monta({ aparelho: 'android' });
    const muitas = Array.from({ length: 11 }, (_, i) => ({ ...fotos(1)[0], id: IDS[0] + 'x' + i }));
    t.dl.abreFolha(muitas, true, true);
    t.botao('Salvar 11 fotos').click();
    await t.passa();
    const salvar = t.dom.el('g-folha-ops').querySelectorAll('button').find((/** @type {any} */ b) => /^Salvar/.test(b.textContent));
    expect(salvar?.textContent || '').not.toContain('no Fotos');
    expect(t.avisos.join(' | ')).toContain('11 fotos enviadas pelo menu de compartilhar');
    expect(t.avisos.join(' | ')).not.toContain('iPhone');
  });

  it('não promete "sem alteração": o download troca as datas do arquivo (B16)', () => {
    expect(GALERIA_EXTRA_JS.texto).not.toContain('sem alteração');
    const t = monta();
    t.dl.abreFolha(fotos(), true);
    expect(t.dom.el('g-folha-ops').textContent).toContain('qualidade original');
  });

  it('a folha rola quando não cabe na tela (B19)', () => {
    expect(FOLHA_CSS).toMatch(/\.g-folha-c\{[^}]*max-height:100dvh;overflow-y:auto/);
  });
});
