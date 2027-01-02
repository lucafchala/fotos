// O script do painel rodando de verdade em node, sobre um DOM de mentira: o que
// se confere é o que as funções FAZEM (o corpo do envio, o aviso na tela), sem
// navegador. Os elementos aceitam tudo e guardam valor, marcação e atributos;
// layout, foco e HTML gerado não são simulados.
import { dashboardHTML } from '../../src/ui/dashboard.js';
import { PAINEL_JS } from '../../src/ui/painel-js.js';

function elemento() {
  const attrs = new Map(), classes = new Set(), achados = new Map();
  const el = {
    value: '', checked: false, hidden: false, disabled: false, readOnly: false, textContent: '', innerHTML: '', className: '',
    dataset: {}, style: { setProperty() {} }, files: null, children: [], options: [], scrollTop: 0, clientWidth: 0, offsetWidth: 0, offsetHeight: 0, offsetParent: null,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)), remove: (...c) => c.forEach(x => classes.delete(x)), contains: c => classes.has(c),
      toggle: (c, f) => { const on = f === undefined ? !classes.has(c) : !!f; if (on) classes.add(c); else classes.delete(c); return on; },
    },
    setAttribute: (k, v) => attrs.set(k, String(v)), getAttribute: k => attrs.has(k) ? attrs.get(k) : null,
    removeAttribute: k => attrs.delete(k), hasAttribute: k => attrs.has(k),
    ouvintes: /** @type {Record<string, Function>} */ ({}), addEventListener(t, fn) { this.ouvintes[t] = fn; }, removeEventListener() {}, appendChild(f) { return f; }, append() {}, insertBefore() {}, replaceChildren() {}, replaceWith() {}, remove() {},
    // O mesmo seletor devolve o mesmo filho: o teste lê o que a função escreveu nele.
    querySelector(s) { if (!achados.has(s)) achados.set(s, elemento()); return achados.get(s); }, querySelectorAll: () => [], closest: () => null, matches: () => false, contains: () => false,
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }), focus() {}, blur() {}, click() {}, select() {}, scrollIntoView() {}, scrollTo() {},
  };
  let pai = null;
  Object.defineProperty(el, 'parentElement', { get: () => pai || (pai = elemento()) });
  return el;
}

/**
 * @param {any[]} eventos
 * @param {(metodo: string, url: string, corpo: any) => any} [api] devolve [status, json] (ou uma promessa disso)
 * @param {string[]} [nomes] o que o teste quer alcançar do script
 * @param {Record<string, any>} [troca] globais do navegador que o teste quer no lugar
 */
export function painel(eventos, api = () => [200, {}], nomes = [], troca = {}) {
  const porId = new Map();
  const el = id => { if (!porId.has(id)) porId.set(id, elemento()); return porId.get(id); };
  const criados = [];
  const document = {
    getElementById: el, createElement: () => { const e = elemento(); criados.push(e); return e; }, querySelector: () => elemento(), querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, body: elemento(), documentElement: elemento(), activeElement: null, hidden: false, cookie: '',
  };
  const guarda = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  const pedidos = [];
  const location = { href: '/dashboard', hash: '', search: '', pathname: '/dashboard', origin: 'https://fotos.test', recargas: 0, reload() { this.recargas++; } };
  const window = { addEventListener() {}, removeEventListener() {}, location, matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {}, scrollY: 0, innerWidth: 1000 };
  const fetch = async (url, o = {}) => {
    const metodo = o.method || 'GET', corpo = o.body ? JSON.parse(o.body) : undefined;
    pedidos.push({ metodo, url, corpo });
    const [status, json] = (await api(metodo, url, corpo)) || [200, {}];
    return { status, ok: status < 400, json: async () => json, blob: async () => ({}) };
  };
  const relogio = [];
  const setTimeout_ = (fn, ms) => { relogio.push({ fn, ms }); return relogio.length; };
  const inline = dashboardHTML(eventos, ['A'], 'n').match(/<script nonce="n">([\s\S]*?)<\/script>\s*<script src=/)[1];
  const lista = [...new Set(['events', ...nomes])];
  const saida = lista.map(n => `get ${n}() { return ${n}; }, set ${n}(v) { ${n} = v; }`).join(', ');
  const ambiente = {
    document, window, location, fetch, sessionStorage: guarda(), localStorage: guarda(), history: { replaceState() {}, pushState() {} },
    navigator: { clipboard: { writeText: async () => {} } }, setTimeout: setTimeout_, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: fn => setTimeout_(fn, 0), ResizeObserver: undefined, ...troca,
  };
  const g = new Function(...Object.keys(ambiente), inline + '\n' + PAINEL_JS.texto + `\nreturn { ${saida} };`)(...Object.values(ambiente));
  return { g, el, window, criados, pedidos, location, relogio, aviso: () => el('toast').textContent };
}

/** Deixa as respostas pendentes do fetch de mentira chegarem. */
export const assenta = () => new Promise(r => globalThis.setImmediate(() => globalThis.setImmediate(r)));
