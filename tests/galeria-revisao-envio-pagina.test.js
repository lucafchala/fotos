// O script da página de envio rodando com um DOM mínimo: a saída pela pasta do
// evento quando o envio para, o nome do crédito recusado e o vídeo grande com
// várias esperas espalhadas.
/* global queueMicrotask, Blob */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { SCRIPT_ENVIAR, enviarHTML } from '../src/ui/enviar.js';

const PASTA = 'https://drive.google.com/drive/folders/ENVIO_A_00001';
const D = {
  slug: 'festa', destinos: [{ p: 'ENVIO_A_00001', cap: 'um', evento: 'Um', rotulo: '', url: PASTA }], dias: {}, evento: 'um', token: 't', ts: 'k',
  parte: { ini: 4, min: 4, max: 4, mult: 4 }, maxBytes: 1e9, exts: ['jpg'], videos: [],
};

class El {
  constructor(tag = 'div') { this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.hidden = false; this.value = ''; this.checked = false; this.disabled = false; this.attrs = {}; this.ouv = {}; this._t = ''; }
  set textContent(t) { this._t = t; this.children = []; }
  get textContent() { return this._t + this.children.map(c => c.textContent).join(''); }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { this.children.push(c); return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); return c; }
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.ouv[t] ||= []).push(f); }
  dispara(t, e) { for (const f of this.ouv[t] || []) f(e); }
  focus() {}
  click() {}
  todos() { return this.children.flatMap(c => [c, ...(c.todos ? c.todos() : [])]); }
  querySelectorAll(s) { return this.todos().filter(c => c.tagName === s.toUpperCase()); }
}

/** @param {(caminho: string, corpo: any) => [number, any]} api @param {() => [number, any]} parte */
function monta(api, parte, semSuporte = false) {
  const ids = {};
  const el = id => (ids[id] ||= new El());
  el('ev-dados').textContent = JSON.stringify(D);
  el('ev-revisao').hidden = true;
  const document = { getElementById: el, createElement: t => new El(t), createTextNode: t => ({ textContent: t }), addEventListener() {}, head: new El(), visibilityState: 'hidden' };
  const window = {
    crypto: globalThis.crypto, fetch: true, indexedDB: null, addEventListener() {},
    // Como o de verdade: cada reset entrega um token novo.
    turnstile: { opcoes: null, render(_s, o) { this.opcoes = o; o.callback('tok'); return 1; }, reset() { this.opcoes.callback('tok'); } },
    XMLHttpRequest: class {
      constructor() { this.upload = {}; }
      open() {} setRequestHeader() {} abort() {} getResponseHeader() { return null; }
      send() { const [st, j] = parte(); this.status = st; this.responseText = JSON.stringify(j); queueMicrotask(() => this.onload()); }
    },
  };
  if (semSuporte) window.fetch = null;
  // O Turnstile chega "carregado" assim que o script dele entra na página.
  document.head.appendChild = s => { queueMicrotask(() => s.onload()); return s; };
  const fetch = async (caminho, o) => { const [st, j] = api(caminho, JSON.parse(o.body)); return new Response(JSON.stringify(j), { status: st }); };
  new Function('document', 'window', 'fetch', 'navigator', 'localStorage', 'sessionStorage', SCRIPT_ENVIAR)(
    document, window, fetch, { onLine: true }, { getItem: () => '', setItem() {} }, { getItem: () => '', setItem() {} });
  const clica = acao => el('ev').dispara('click', { target: { closest: () => ({ dataset: { acao } }) } });
  const envia = async (bytes = 8) => {
    const file = new Blob([new Uint8Array(bytes)]);
    Object.assign(file, { name: 'a.jpg', lastModified: Date.UTC(2025, 0, 1) });
    el('ev-arq').files = [file];
    el('ev-arq').dispara('change');
    await vi.waitFor(() => expect(el('ev-revisao').hidden).toBe(false));
    el('ev-aceite').checked = true;
    clica('enviar');
  };
  return { el, envia, clica };
}
const links = e => e.todos().filter(c => c.tagName === 'A').map(c => c.href);
const OK = caminho => (caminho.endsWith('passe') ? [200, { passe: 'p' }] : [200, { sessao: 's' }]);

afterEach(() => vi.useRealTimers());

describe('o envio para', () => {
  it('mostra o link da pasta de envio do evento escolhido', async () => {
    const p = monta(c => (c.endsWith('passe') ? [200, { passe: 'p' }] : [503, { error: 'O envio pelo site está fora do ar agora.', codigo: 'credencial' }]), () => [200, { feito: true }]);
    await p.envia();
await vi.waitFor(() => expect(links(p.el('ev-estado'))).toEqual([PASTA]));
    expect(p.el('ev-estado').textContent).toContain('fora do ar');
  });

  it('sem suporte no navegador, a frase não promete link', () => {
    const p = monta(OK, () => [200, {}], true);
    expect(p.el('ev-leitura').textContent).not.toMatch(/fim da página|Drive/);
    expect(enviarHTML({ event: { slug: 'festa', title: 'F' }, destinos: D.destinos, dias: {}, volta: '/', urlPasta: PASTA, token: 't', nonce: 'n' })).not.toContain('no fim da página');
  });

  it('nome do crédito recusado no passe: o campo reaparece, e enviar de novo funciona', async () => {
    let recusa = true;
    const p = monta(c => (c.endsWith('passe') && recusa ? [400, { error: 'Esse nome já é o de um crédito do álbum.', codigo: 'nome' }] : OK(c)), () => [200, { feito: true }]);
    await p.envia();
    await vi.waitFor(() => expect(p.el('ev-rev-msg').textContent).toContain('já é o de um crédito'));
    expect(p.el('ev-revisao').hidden).toBe(false);
    recusa = false;
    p.clica('enviar');
    await vi.waitFor(() => expect(p.el('ev-estado').textContent).toContain('Pronto!'), 3000);
  });

  it('nome do crédito recusado no inicia: volta à revisão com o aviso, e enviar de novo funciona', async () => {
    let recusa = true;
    const p = monta(c => (c.endsWith('inicia') && recusa ? [400, { error: 'Esse nome não pode ser usado.', codigo: 'nome' }] : OK(c)), () => [200, { feito: true }]);
    await p.envia();
    await vi.waitFor(() => expect(p.el('ev-rev-msg').textContent).toBe('Esse nome não pode ser usado.'));
    expect(p.el('ev-revisao').hidden).toBe(false);
    recusa = false;
    p.clica('enviar');
    await vi.waitFor(() => expect(p.el('ev-estado').textContent).toContain('Pronto!'), 3000);
  });
});

describe('vídeo grande com o servidor ocupado de vez em quando', () => {
  it('não desiste enquanto as partes continuam passando', async () => {
    let n = 0, pos = 0;
    const total = 48;
    // Uma recusa antes de cada parte aceita: 12 no arquivo inteiro.
    const p = monta((c, corpo) => (c.endsWith('estado') ? [200, { pos }] : OK(c, corpo)), () => {
      if (n++ % 2 === 0) return [503, { error: 'ocupado', codigo: 'ocupado' }];
      pos += 4;
      return [200, pos >= total ? { feito: true } : { pos }];
    });
    await p.envia(total);
    // As esperas do script (5 s cada) correm no relógio de mentira.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (let i = 0; i < 200; i++) await vi.advanceTimersByTimeAsync(2000);
    expect(p.el('ev-estado').textContent).toContain('Pronto!');
  });
});
