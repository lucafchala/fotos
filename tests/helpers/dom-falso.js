/* global queueMicrotask, setImmediate */
// Um DOM de mentira, o bastante para RODAR os scripts que as páginas emitem e
// olhar o que eles fazem (texto, botões, pedidos), sem navegador. O HTML é o da
// página de verdade; só as marcações são lidas (script e style ficam de fora).
// Não é um navegador: layout, CSS e foco nativo se conferem no Chromium.

const VAZIOS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'path', 'rect', 'circle', 'line', 'polyline', 'polygon']);

/** @param {any} el @param {string} sel um seletor composto (sem espaço nem vírgula) */
function casaUm(el, sel) {
  const partes = sel.match(/^[a-z0-9-]+|#[\w-]+|\.[\w-]+|\[[^\]]+\]|:[a-z-]+(\([^)]*\))?/gi) || [];
  return partes.every(p => {
    if (p[0] === '#') return el.getAttribute('id') === p.slice(1);
    if (p[0] === '.') return el.classList.contains(p.slice(1));
    if (p[0] === '[') {
      const [, nome, , v] = /** @type {RegExpMatchArray} */ (p.match(/^\[([\w-]+)(=["']?([^"'\]]*)["']?)?\]$/));
      return v === undefined ? el.hasAttribute(nome) : el.getAttribute(nome) === v;
    }
    if (p === ':checked') return el.checked;
    if (p.startsWith(':not(')) return !casaUm(el, p.slice(5, -1));
    return el.tagName === p.toUpperCase();
  });
}

/** @param {any} el @param {string} sel */
function casa(el, sel) {
  return sel.split(',').some(alternativa => {
    const cadeia = alternativa.trim().split(/\s+/);
    if (!casaUm(el, /** @type {string} */ (cadeia.pop()))) return false;
    let p = el.parentNode;
    while (cadeia.length && p) {
      if (casaUm(p, cadeia[cadeia.length - 1])) cadeia.pop();
      p = p.parentNode;
    }
    return !cadeia.length;
  });
}

/** @returns {any} */
function novo(/** @type {any} */ doc, /** @type {string} */ tag) {
  const attrs = new Map();
  /** @type {Map<string, Function[]>} */
  const ouvintes = new Map();
  const classes = () => new Set(String(attrs.get('class') || '').split(/\s+/).filter(Boolean));
  const grava = (/** @type {Set<string>} */ s) => attrs.set('class', [...s].join(' '));
  let texto = '';
  /** @type {any} */
  const el = {
    tagName: tag.toUpperCase(), children: [], parentNode: null, style: {}, dataset: {}, ouvintes,
    hidden: false, disabled: false, checked: false, readOnly: false, value: '', files: [],
    complete: true, naturalWidth: 100, naturalHeight: 100, scrollTop: 0, offsetWidth: 100,
    classList: {
      add: (/** @type {string[]} */ ...c) => { const s = classes(); c.forEach(x => s.add(x)); grava(s); },
      remove: (/** @type {string[]} */ ...c) => { const s = classes(); c.forEach(x => s.delete(x)); grava(s); },
      toggle: (/** @type {string} */ c, /** @type {boolean=} */ on) => { const s = classes(); const v = on === undefined ? !s.has(c) : on; if (v) s.add(c); else s.delete(c); grava(s); return v; },
      contains: (/** @type {string} */ c) => classes().has(c),
    },
    get className() { return attrs.get('class') || ''; },
    set className(v) { attrs.set('class', v); },
    get id() { return attrs.get('id') || ''; },
    set id(v) { attrs.set('id', v); },
    setAttribute(/** @type {string} */ n, /** @type {any} */ v) {
      attrs.set(n, String(v));
      if (n.startsWith('data-')) el.dataset[n.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v);
      if (n === 'hidden') el.hidden = true;
      if (n === 'checked') el.checked = true;
      if (n === 'disabled') el.disabled = true;
      if (n === 'value') el.value = String(v);
    },
    getAttribute(/** @type {string} */ n) { return attrs.has(n) ? attrs.get(n) : (['src', 'href'].includes(n) && el[n] !== undefined ? el[n] : null); },
    hasAttribute(/** @type {string} */ n) { return attrs.has(n); },
    removeAttribute(/** @type {string} */ n) { attrs.delete(n); if (n === 'src') delete el.src; },
    get textContent() { return texto + el.children.map((/** @type {any} */ c) => c.textContent).join(''); },
    set textContent(v) { el.children.forEach((/** @type {any} */ c) => { c.parentNode = null; }); el.children = []; texto = String(v); },
    appendChild(/** @type {any} */ c) { c.remove(); c.parentNode = el; el.children.push(c); doc.aoInserir(c); return c; },
    append(/** @type {any[]} */ ...cs) { cs.forEach(c => el.appendChild(c)); },
    insertBefore(/** @type {any} */ c, /** @type {any} */ ref) { c.remove(); c.parentNode = el; const i = el.children.indexOf(ref); el.children.splice(i < 0 ? el.children.length : i, 0, c); return c; },
    replaceChildren(/** @type {any[]} */ ...cs) { el.textContent = ''; cs.forEach(c => el.appendChild(c)); },
    remove() { const p = el.parentNode; if (p) { p.children.splice(p.children.indexOf(el), 1); el.parentNode = null; } },
    get firstChild() { return el.children[0] || null; },
    /** Fechado no navegador; aqui fica em `sombra`, para o teste olhar dentro. */
    attachShadow() { return (el.sombra = novo(doc, '#sombra')); },
    get nextSibling() { const p = el.parentNode; return p ? p.children[p.children.indexOf(el) + 1] || null : null; },
    get offsetParent() { for (let e = el; e; e = e.parentNode) if (e.hidden || e.style.display === 'none') return null; return el.parentNode; },
    contains(/** @type {any} */ o) { for (let e = o; e; e = e.parentNode) if (e === el) return true; return false; },
    matches: (/** @type {string} */ s) => casa(el, s),
    closest(/** @type {string} */ s) { for (let e = el; e; e = e.parentNode) if (casa(e, s)) return e; return null; },
    querySelectorAll(/** @type {string} */ s) {
      /** @type {any[]} */ const out = [];
      const anda = (/** @type {any} */ n) => n.children.forEach((/** @type {any} */ c) => { if (casa(c, s)) out.push(c); anda(c); });
      anda(el);
      return out;
    },
    querySelector(/** @type {string} */ s) { return el.querySelectorAll(s)[0] || null; },
    addEventListener(/** @type {string} */ t, /** @type {Function} */ f) { ouvintes.set(t, [...(ouvintes.get(t) || []), f]); },
    removeEventListener(/** @type {string} */ t, /** @type {Function} */ f) { ouvintes.set(t, (ouvintes.get(t) || []).filter(x => x !== f)); },
    /** Dispara o evento aqui e sobe até o documento, como no navegador. */
    dispara(/** @type {string} */ type, /** @type {any} */ extra = {}) {
      const e = { type, target: el, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
      for (let n = el; n; n = n.parentNode) for (const f of n.ouvintes.get(type) || []) f.call(n, e);
      if (el !== doc) for (const f of doc.ouvintes.get(type) || []) f.call(doc, e);
      return e;
    },
    dispatchEvent(/** @type {any} */ ev) { el.dispara(ev.type); return true; },
    click() { if (!el.disabled) el.dispara('click', { button: 0 }); },
    focus() { doc.activeElement = el; },
    blur() {}, scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 600 }),
    showModal() { el.open = true; },
    play: () => Promise.resolve(),
    close() { el.open = false; el.dispara('close'); },
    getContext: () => ({ drawImage() {} }),
    toDataURL: () => 'data:image/jpeg;base64,QUJD',
  };
  return el;
}

/**
 * Corta o HTML em marcações e textos, na ordem. Anda pelo texto em vez de usar
 * expressão regular: comentário, script e style acabam onde o navegador os
 * acaba, e uma página grande não trava a leitura (alertas do CodeQL, 24/12/2026).
 * O miolo de script e style some, menos o de `application/json`, que é dado.
 * @param {string} html
 * @returns {Generator<{ texto: string } | { nome: string, fecha: boolean, attrs: string, sozinho: boolean }>}
 */
function* marcas(html) {
  const ate = (/** @type {number} */ n) => (n < 0 ? html.length : n);
  for (let i = 0; i < html.length;) {
    if (html.startsWith('<!--', i)) { i = ate(html.indexOf('-->', i + 4)) + 3; continue; }
    if (html[i] === '<' && /[a-z/!]/i.test(html[i + 1] || '')) {
      let f = i + 1;
      for (let aspa = ''; f < html.length && (aspa || html[f] !== '>'); f++) {
        if (aspa) { if (html[f] === aspa) aspa = ''; } else if (html[f] === '"' || html[f] === "'") aspa = html[f];
      }
      const dentro = html.slice(i + 1, f);
      i = f + 1;
      if (dentro[0] === '!') continue; // <!DOCTYPE>
      const fecha = dentro[0] === '/';
      const sozinho = dentro.endsWith('/');
      const corpo = dentro.slice(fecha ? 1 : 0, sozinho ? -1 : undefined);
      const nome = (corpo.match(/^[\w-]+/) || [''])[0].toLowerCase();
      const attrs = corpo.slice(nome.length);
      const cru = !fecha && (nome === 'script' || nome === 'style');
      if (!cru) { yield { nome, fecha, attrs, sozinho }; continue; }
      const fim = ate(html.toLowerCase().indexOf(`</${nome}`, i));
      if (attrs.includes('application/json')) {
        yield { nome, fecha, attrs, sozinho };
        yield { texto: html.slice(i, fim) };
        yield { nome, fecha: true, attrs: '', sozinho: false };
      }
      i = ate(html.indexOf('>', fim)) + 1;
      continue;
    }
    const prox = ate(html.indexOf('<', i + 1));
    yield { texto: html.slice(i, prox) };
    i = prox;
  }
}

/**
 * Lê o HTML da página e devolve { document, window, roda, scripts }.
 * `roda(codigo)` executa o script com `window` como escopo global.
 * @param {string} html
 * @param {Record<string, any>} [globais]
 */
export function domFalso(html, globais = {}) {
  /** @type {any} */
  const doc = { ouvintes: new Map(), parentNode: null, children: [], scripts: [] };
  doc.aoInserir = (/** @type {any} */ n) => { if (n.tagName === 'SCRIPT' && n.src) doc.scripts.push(n); };
  const raiz = novo(doc, 'html');
  const body = novo(doc, 'body');
  const head = novo(doc, 'head');
  raiz.appendChild(head);
  raiz.appendChild(body);
  Object.assign(doc, {
    documentElement: raiz, head, body, activeElement: body, title: 'Página',
    createElement: (/** @type {string} */ t) => novo(doc, t),
    createElementNS: (/** @type {string} */ _n, /** @type {string} */ t) => novo(doc, t),
    getElementById: (/** @type {string} */ id) => raiz.querySelector('#' + id),
    querySelector: (/** @type {string} */ s) => raiz.querySelector(s),
    querySelectorAll: (/** @type {string} */ s) => raiz.querySelectorAll(s),
    addEventListener: (/** @type {string} */ t, /** @type {Function} */ f) => doc.ouvintes.set(t, [...(doc.ouvintes.get(t) || []), f]),
    removeEventListener() {},
  });

  let topo = body;
  for (const m of marcas(html)) {
    if ('texto' in m) {
      if (topo.getAttribute('type') === 'application/json') topo.textContent = m.texto;
      else if (m.texto.trim()) { const t = novo(doc, '#texto'); t.textContent = m.texto; topo.appendChild(t); }
      continue;
    }
    const { nome, fecha, attrs, sozinho } = m;
    if (nome === 'body' || nome === 'head' || nome === 'html') continue;
    if (fecha) {
      for (let n = topo; n && n !== body; n = n.parentNode) if (n.tagName === nome.toUpperCase()) { topo = n.parentNode; break; }
      continue;
    }
    const el = novo(doc, nome);
    for (const a of attrs.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) el.setAttribute(a[1], a[2] ?? a[3] ?? a[4] ?? '');
    topo.appendChild(el);
    if (!sozinho && !VAZIOS.has(nome)) topo = el;
  }

  const guarda = () => {
    const m = new Map();
    return { getItem: (/** @type {string} */ k) => (m.has(k) ? m.get(k) : null), setItem: (/** @type {string} */ k, /** @type {any} */ v) => m.set(k, String(v)), removeItem: (/** @type {string} */ k) => m.delete(k), m };
  };
  /** @type {any} */
  const win = {
    document: doc, navigator: { userAgent: 'Teste', platform: '', maxTouchPoints: 0 },
    location: { hash: '', href: 'https://site.test/p', origin: 'https://site.test', pathname: '/p', hostname: 'site.test', reload() {} },
    history: { state: null, pushState(/** @type {any} */ s) { this.state = s; }, replaceState(/** @type {any} */ s) { this.state = s; }, back() { this.state = null; } },
    localStorage: guarda(), sessionStorage: guarda(),
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, scrollY: 0,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener: (/** @type {string} */ t, /** @type {Function} */ f) => doc.addEventListener('janela:' + t, f),
    getComputedStyle: () => ({ getPropertyValue: () => '', fontFamily: '' }),
    setTimeout: (/** @type {any} */ f, /** @type {number} */ ms) => globalThis.setTimeout(f, ms),
    clearTimeout: (/** @type {any} */ t) => globalThis.clearTimeout(t),
    setInterval: (/** @type {any} */ f, /** @type {number} */ ms) => globalThis.setInterval(f, ms),
    clearInterval: (/** @type {any} */ t) => globalThis.clearInterval(t),
    Image: class { set src(/** @type {string} */ v) { this._src = v; queueMicrotask(() => { if (this.onload) this.onload(); }); } get src() { return this._src; } removeAttribute() {} },
    ...globais,
  };
  win.window = win;
  /** @param {string} codigo */
  const roda = codigo => new Function('__janela', `with (__janela) {\n${codigo}\n}`)(win);
  return { document: doc, window: win, roda, el: (/** @type {string} */ id) => doc.getElementById(id), scripts: doc.scripts };
}

/** Deixa as promessas em voo andarem (sem relógio falso). */
export async function assenta(voltas = 20) {
  for (let i = 0; i < voltas; i++) await new Promise(r => setImmediate(r));
}
