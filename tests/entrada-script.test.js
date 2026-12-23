// O script da tela de entrada (src/ui/entrada.js), rodado com um DOM de mentira:
// o que ele faz quando a verificação de segurança não vem, e no 429.
import { describe, it, expect } from 'vitest';
import { SCRIPT_ENTRADA } from '../src/ui/entrada.js';

function roda(resposta = { status: 403, d: {} }) {
  /** @type {Record<string, any>} */
  const els = {};
  const el = (/** @type {string} */ id) => els[id] || (els[id] = {
    value: '', textContent: '', className: 'btn', disabled: false, hidden: false, ouvintes: {},
    getAttribute(/** @type {string} */ a) { return a === 'data-r' ? this.r || null : `${id}:${a}`; },
    setAttribute(/** @type {string} */ a, /** @type {string} */ v) { if (a === 'data-r') this.r = v; },
    addEventListener(/** @type {string} */ t, /** @type {any} */ f) { this.ouvintes[t] = f; },
    focus() {},
  });
  /** @type {any} */ let script;
  const document = { getElementById: el, createElement: () => ({}), head: { appendChild(/** @type {any} */ s) { script = s; } } };
  /** @type {any} */ const window = { location: { pathname: '/x', replace() {} } };
  const fetch = async () => ({ ok: resposta.status < 300, status: resposta.status, json: async () => resposta.d });
  new Function('document', 'window', 'fetch', SCRIPT_ENTRADA)(document, window, fetch);
  const envia = () => { el('en-senha-campo').value = 'segredo'; el('en-senha-form').ouvintes.submit({ preventDefault() {} }); };
  return { el, window, script: () => script, envia };
}

describe('a tela de entrada', () => {
  it('o script do Turnstile falhou antes do toque: o botão não fica girando', () => {
    const p = roda();
    p.script().onerror();
    p.envia();
    expect(p.el('en-senha-btn').disabled).toBe(false);
    expect(p.el('en-senha-msg').textContent).toMatch(/verificação de segurança não passou/);
  });

  it('no 429 de muita gente, a tela não promete tentar sozinha', async () => {
    const p = roda({ status: 429, d: { error: 'Muita gente acessando agora. Tentando de novo em instantes.', retryAfter: 7 } });
    p.window.turnstile = { render: (/** @type {string} */ _s, /** @type {any} */ o) => { o.callback('tok'); return 1; }, reset() {} };
    p.script().onload();
    p.envia();
    await new Promise(r => setTimeout(r, 0));
    expect(p.el('en-senha-msg').textContent).toBe('Muita gente acessando agora. Tente de novo em 7 s.');
  });
});
