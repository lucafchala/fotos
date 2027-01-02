// A página de projeto rodando num DOM de mentira: a janela das fotos, o
// visualizador, o pedido de remoção e o copiar link.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { eventHTML } from '../src/ui/event.js';
import { domFalso, assenta } from './helpers/dom-falso.js';
import { varreBlocos } from './helpers/trechos.js';

const F = Array.from({ length: 4 }, (_, i) => `https://lh3.googleusercontent.com/d/FOTO_DE_TESTE_${i}`);
const E = /** @type {any} */ ({ id: 'a1', slug: 'g', title: 'Evento', status: 'entregue', driveUrl: 'https://drive.google.com/drive/folders/PASTA_TESTE_00001', photos: F, thumbnailUrl: F[0], photoAlts: ['Alt zero', 'Alt um', '', ''], visible: true, accessType: 'public', category: 'x', date: '2026-01-15', eventCredits: '', longDescription: 'x' });
const FAMILIA = { ...E, accessType: 'family' };
afterEach(() => vi.useRealTimers());

function monta(evento = E, { turnstile = 'ok', drive = () => new Response(JSON.stringify({ driveUrl: 'https://drive.google.com/x', galeria: '/galeria/g?p=1', galeriaUrl: '/galeria/g?p=1' })), navigator = {} } = {}) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  const html = eventHTML(evento, 2026, '', 'n', 'nonce', 'ft');
  /** @type {string[]} */ const pedidos = [];
  const script = varreBlocos(html, 'script').map(b => b[2]).find(c => c.includes('function openModal'));
  const dom = domFalso(html, {
    navigator: { userAgent: 'Teste', platform: '', maxTouchPoints: 0, ...navigator },
    FileReader: class {},
    fetch: async (/** @type {string} */ rota) => {
      pedidos.push(rota);
      if (rota === '/api/drive-link') return drive();
      return new Response('{"ok":true}');
    },
  });
  dom.roda(/** @type {string} */ (script));
  let carregados = 0;
  async function passa(ms = 0) {
    for (let t = 0; t <= ms; t += 100) {
      while (dom.scripts.length > carregados) {
        const sc = dom.scripts[carregados++];
        /** @type {any[]} */ const widgets = [];
        dom.window.turnstile = {
          render: (/** @type {string} */ sel, /** @type {any} */ o) => { widgets.push(o); if (sel === '#rem-turnstile') setTimeout(() => o.callback('r'), 50); return widgets.length - 1; },
          execute: (/** @type {number} */ w) => { setTimeout(() => (turnstile === 'ok' ? widgets[w].callback('t') : widgets[w]['error-callback']()), 100); },
          reset: (/** @type {number} */ w) => { setTimeout(() => widgets[w].callback('r2'), 50); },
        };
        sc.onload();
      }
      await vi.advanceTimersByTimeAsync(100);
      await assenta(3);
    }
  }
  const $ = (/** @type {string} */ s) => dom.document.querySelector(s);
  const toca = async (/** @type {string} */ s) => { $(s).click(); await passa(); };
  const marca = async () => { for (const id of ['drive-declaration', 'drive-consent']) if (dom.el(id)) { dom.el(id).checked = true; dom.el(id).dispara('change'); } await passa(600); };
  return { dom, $, toca, marca, passa, pedidos };
}
const abre = '[data-action="openGaleria"]';

describe('álbum público: a verificação do portão não aparece (M4)', () => {
  it('os avisos e o código por e-mail somem junto com o aceite', () => {
    const t = monta();
    for (const id of ['drive-verify-error', 'drive-link-error', 'drive-wait', 'drive-email']) {
      expect(t.dom.el(id).classList.contains('gate-aceite'), id).toBe(true);
    }
  });
});

describe('a janela leva o foco (M5)', () => {
  it('a das fotos, sem botão pronto, foca o título; o Tab de fora volta para dentro', async () => {
    const t = monta(FAMILIA);
    await t.toca(abre);
    expect(t.dom.document.activeElement.id).toBe('modal-titulo');
    t.dom.document.activeElement = t.dom.document.body;
    t.dom.document.body.dispara('keydown', { key: 'Tab' });
    expect(t.dom.el('modal').contains(t.dom.document.activeElement)).toBe(true);
  });

  it('a de "em breve" também', async () => {
    const t = monta({ ...E, comingSoon: true });
    await t.toca('[data-action="openSoonModal"]');
    expect(t.dom.el('soon-modal').contains(t.dom.document.activeElement)).toBe(true);
  });
});

describe('o visualizador', () => {
  // Quem mostra é o PhotoSwipe (src/navegador/visor.js; os gestos, em scripts/verifica-evento.mjs).
  // Aqui: o que a página entrega a ele, e como ela acompanha.
  const comVisor = async () => {
    const t = monta();
    /** @type {any[]} */
    const aberto = [];
    let preparos = 0;
    t.dom.window.fotosVisor = { prepara: async () => { preparos++; }, abre: async (/** @type {any[]} */ ...a) => { aberto.push(a); } };
    return { t, aberto, preparos: () => preparos };
  };

  it('o dedo na foto já chama o visor; o toque abre na foto da vez, com todas', async () => {
    const { t, aberto, preparos } = await comVisor();
    await t.toca('[data-action="cGoNext"]');
    t.dom.el('c-img').dispara('pointerdown');
    await t.passa();
    expect([preparos(), aberto.length]).toEqual([1, 0]);
    await t.toca('#c-img');
    const [fotos, i, o] = aberto[0];
    expect([fotos.length, i, o.ciclo]).toEqual([4, 1, true]);
    expect(fotos.map((/** @type {any} */ f) => f.alt)).toEqual(['Alt zero', 'Alt um', 'Evento', 'Evento']);
    // A foto da página é de onde a da vez cresce; as outras não têm <img> nela.
    expect(fotos.map((/** @type {any} */ f) => f.el === t.dom.el('c-img'))).toEqual([false, true, false, false]);
    expect(fotos[2].url(3200)).toBe(`${F[2]}=w3200`);
    expect(o.maiores.at(-1)).toBe(6400);
    expect(o.leves.every((/** @type {number} */ w) => w <= 1600)).toBe(true);
  });

  it('passar de foto em tela cheia leva a página junto', async () => {
    const { t, aberto } = await comVisor();
    await t.toca('#c-img');
    aberto[0][2].aoTrocar(3);
    expect(t.dom.el('c-count').textContent).toBe('4 / 4');
    expect(aberto[0][0][3].el === t.dom.el('c-img')).toBe(true);
  });

  it('o nome acessível da capa leva a descrição da foto (B9)', async () => {
    const t = monta();
    expect(t.dom.el('c-img').getAttribute('aria-label')).toBe('Ampliar foto: Alt zero');
    await t.toca('[data-action="cGoNext"]');
    expect(t.dom.el('c-img').getAttribute('aria-label')).toBe('Ampliar foto: Alt um');
    await t.toca('[data-action="cGoNext"]');
    expect(t.dom.el('c-img').getAttribute('aria-label')).toBe('Ampliar foto: Evento');
  });
});

describe('o portão', () => {
  it('nome digitado depois de liberado não é aceito em silêncio ao reabrir (B7)', async () => {
    const t = monta(FAMILIA);
    await t.toca(abre);
    await t.marca();
    expect(t.pedidos.filter(p => p === '/api/drive-link')).toHaveLength(1);
    await t.toca('[data-action="closeModal"]');
    await t.toca(abre);
    expect(t.dom.el('drive-name-toggle').style.display).toBe('none');
  });

  it('o nome enviado continua na tela, travado (B7)', async () => {
    const t = monta(FAMILIA);
    await t.toca(abre);
    t.dom.el('drive-name').value = 'Pessoa Teste';
    await t.marca();
    await t.toca('[data-action="closeModal"]');
    await t.toca(abre);
    expect(t.dom.el('drive-name').value).toBe('Pessoa Teste');
    expect(t.dom.el('drive-name').readOnly).toBe(true);
    expect(t.dom.el('drive-name-wrap').style.display).not.toBe('none');
  });

  it('fechar na espera do 429 e reabrir não deixa a contagem velha (B15)', async () => {
    const t = monta(FAMILIA, { drive: () => new Response('{"retryAfter":30}', { status: 429 }) });
    await t.toca(abre);
    await t.marca();
    expect(t.dom.el('drive-wait').style.display).toBe('');
    await t.toca('[data-action="closeModal"]');
    await t.toca(abre);
    expect(t.dom.el('drive-wait').style.display).toBe('none');
    t.dom.el('drive-wait-s').textContent = '-';
    await t.passa(2000);
    expect(t.dom.el('drive-wait-s').textContent).toBe('-');
  });
});

describe('o pedido de remoção', () => {
  it('começa pelo link da foto na galeria; o número é a segunda opção (B17)', () => {
    const t = monta();
    const radios = t.dom.document.querySelectorAll('input[name="rem-method"]');
    expect(radios.map((/** @type {any} */ r) => r.value)).toEqual(['url', 'number', 'upload']);
    expect(radios[0].checked).toBe(true);
    expect(t.dom.el('rem-url').getAttribute('placeholder')).toContain('?foto=');
    expect(t.dom.el('rem-url-field').style.display || '').toBe('');
    expect(t.dom.el('rem-modal').textContent).not.toContain('Drive');
  });

  it('depois de enviado, o segundo pedido vem com o formulário limpo (B6)', async () => {
    const t = monta();
    await t.toca('[data-action="openRemModal"]');
    await t.passa(500);
    const url = t.dom.document.querySelectorAll('input[name="rem-method"]').find((/** @type {any} */ r) => r.value === 'url');
    for (const r of t.dom.document.querySelectorAll('input[name="rem-method"]')) r.checked = r === url;
    t.dom.el('rem-url').value = 'https://fotos.lucafchala.com/galeria/g?foto=x';
    t.dom.el('rem-email').value = 'a@b.com';
    t.dom.el('rem-phone').value = '11999999999';
    t.dom.el('rem-consent').checked = true;
    t.dom.el('rem-submit').textContent = 'Enviar solicitação';
    // Sem motivo, não envia: é ele que dá prioridade a quem responde por um menor.
    await t.toca('#rem-submit');
    await t.passa(500);
    expect(t.pedidos).not.toContain('/api/removal-request');
    t.dom.el('rem-motivo').value = 'menor';
    await t.toca('#rem-submit');
    await t.passa(500);
    expect(t.pedidos).toContain('/api/removal-request');
    expect(t.dom.el('rem-submit').textContent).toBe('Enviar solicitação');
    expect(t.dom.el('rem-consent').checked).toBe(false);
    for (const id of ['rem-url', 'rem-motivo', 'rem-email', 'rem-phone']) expect(t.dom.el(id).value, id).toBe('');
  });
});

describe('copiar link (B18)', () => {
  it('sem navigator.clipboard, copia pelo plano B', async () => {
    const t = monta();
    /** @type {string[]} */ const comandos = [];
    t.dom.document.execCommand = (/** @type {string} */ c) => comandos.push(c);
    const area = t.dom.document.createElement;
    t.dom.document.createElement = (/** @type {string} */ tag) => Object.assign(area(tag), { select() {} });
    await t.toca('[data-action="copyLink"]');
    await assenta();
    expect(comandos).toEqual(['copy']);
  });
});
