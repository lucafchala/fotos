// Escolher várias fotos de uma vez, como no Google Fotos: segurar uma e arrastar até a última
// (com o mouse também), tocar nas outras para pôr ou tirar, e baixar ou favoritar todas.
//
// Conta a ordem da grade: entra tudo o que há entre a foto segurada e a que está sob o dedo. A
// escolha guarda as fotos, e não os elementos, porque a grade só tem na página os blocos perto
// da tela. Por isso não é a Viselect, que guarda elementos (e também não rola a página).

import { check, download, heart, x as xis } from '../content/lucide.js';

/** @typedef {{ id: string, video: boolean, _el: HTMLElement | null }} Foto */
/**
 * @typedef {{
 *   main: HTMLElement, fotos: Foto[], vistas: () => Foto[], topo: () => number, ocupada: () => boolean,
 *   noTopo: (marca: string) => boolean, empilha: (estado: { g: string }) => void, nomeia: (f: Foto) => void,
 *   ehFavorita: (f: Foto) => boolean, favorita: (fs: Foto[]) => void, baixa: (fs: Foto[]) => void,
 * }} Galeria o que galeria-js.js empresta
 */

const SEGURA = 380, FOLGA = 9, BORDA = 110, RAPIDO = 2600;
const desenho = (/** @type {string} */ corpo) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
/** O ✓ como fundo, na cor do texto que vai sobre o destaque (muda com o tema). @param {string} cor */
const visto = cor => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${cor}' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'>${check.replace(/"/g, "'")}</svg>`).replace(/'/g, '%27')}")`;

const CSS = `
.g-t,.g-t img{-webkit-touch-callout:none;-webkit-user-drag:none}
.g-escolhendo .g-t::before{content:"";position:absolute;z-index:1;right:7px;top:7px;width:24px;height:24px;box-sizing:border-box;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.3);box-shadow:0 0 3px rgba(0,0,0,.45);pointer-events:none}
.g-escolhendo .g-t.sel{background:var(--accent);background:color-mix(in srgb,var(--accent) 42%,var(--bg-page))}
.g-escolhendo .g-t img{clip-path:inset(0);transition:opacity .2s ease-out,clip-path .14s cubic-bezier(.23,1,.32,1)}
.g-escolhendo .g-t.sel img{clip-path:inset(10px round 7px)}
.g-escolhendo .g-t.sel::before{background:var(--accent) var(--g-visto) center/15px no-repeat}
.g-escolhendo .g-t:not(.fav) .g-fav{opacity:0}
.g-escolhendo .g-topo{display:none}
.g-arrastando,.g-arrastando *{-webkit-user-select:none!important;user-select:none!important}
.g-sel{position:fixed;z-index:40;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;gap:.35rem;max-width:calc(100vw - 20px);padding:6px;border-radius:999px;background:#111;color:#f0ebe5;box-shadow:0 8px 30px rgba(0,0,0,.4);font-size:.9rem;white-space:nowrap}
.g-sel[hidden]{display:none}
.g-sel button{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;min-width:44px;min-height:44px;padding:0 .95rem;border:0;border-radius:999px;background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent}
.g-sel button:focus-visible{outline:2px solid #fff;outline-offset:-3px}
.g-sel button:active{transform:scale(.96)}
.g-sel .g-sel-x{padding:0}
.g-sel-n{min-width:1.2rem;padding-right:.35rem;font-variant-numeric:tabular-nums}.g-sel-n i{font-style:normal}
.g-sel .g-sel-p{background:var(--accent);color:var(--accent-text)}
@media (hover:hover){.g-sel button:not(.g-sel-p):hover{background:rgba(255,255,255,.12)}}
@media (max-width:430px){.g-sel button{padding:0 .8rem}.g-sel-n i{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}
@media (prefers-reduced-motion:no-preference){.g-sel:not([hidden]){animation:g-sel .18s ease-out}@keyframes g-sel{from{opacity:0;transform:translateX(-50%) translateY(14px)}}}
@media (prefers-reduced-motion:reduce){.g-escolhendo .g-t img{transition:none}}`;

/** @param {Galeria} G */
function cria(G) {
  const { main } = G, corpo = document.body;
  const estilo = document.createElement('style');
  estilo.textContent = CSS;
  document.head.append(estilo);

  /** @type {Set<Foto>} */
  const sel = new Set();
  let ativa = false;
  /** A última foto tocada: é dela que o Shift estende. @type {Foto | null} */
  let ancora = null;

  // ---- A barra ----
  const barra = document.createElement('div');
  barra.className = 'g-sel';
  barra.hidden = true;
  barra.setAttribute('role', 'group');
  barra.setAttribute('aria-label', 'Fotos escolhidas');
  barra.innerHTML = `<button type="button" class="g-sel-x" aria-label="Largar a escolha">${desenho(xis)}</button><span class="g-sel-n" role="status"></span><button type="button" class="g-sel-f">${desenho(heart)}<span></span></button><button type="button" class="g-sel-p">${desenho(download)}<span>Baixar</span></button>`;
  const [bX, quantas, bFav, bBaixa] = /** @type {HTMLElement[]} */ ([...barra.children]);
  corpo.append(barra);
  const escolhidas = () => G.vistas().filter(f => sel.has(f));
  bX.addEventListener('click', () => sai());
  bBaixa.addEventListener('click', () => G.baixa(escolhidas()));
  bFav.addEventListener('click', () => { const fs = escolhidas(); sai(); G.favorita(fs); });

  function conta() {
    const n = sel.size, temVideo = [...sel].some(f => f.video);
    const um = temVideo ? ' item' : ' foto';
    quantas.innerHTML = `${n}<i>${n === 1 ? um : temVideo ? ' itens' : ' fotos'}</i>`;
    /** @type {HTMLElement} */ (bFav.lastElementChild).textContent = n && [...sel].every(G.ehFavorita) ? 'Desfavoritar' : 'Favoritar';
  }

  /** @param {Foto} f */
  function pinta(f) {
    if (!f._el) return;
    f._el.classList.toggle('sel', sel.has(f));
    G.nomeia(f);
  }
  /** @param {Foto} f @param {boolean} sim */
  function poe(f, sim) {
    if (sel.has(f) === sim) return;
    if (sim) sel.add(f); else sel.delete(f);
    pinta(f);
  }
  function entra() {
    if (ativa) return;
    ativa = true;
    corpo.style.setProperty('--g-visto', visto(getComputedStyle(corpo).getPropertyValue('--accent-text').trim() || '#fff'));
    corpo.classList.add('g-escolhendo');
    barra.hidden = false;
    G.empilha({ g: 'sel' });
  }
  /** @param {boolean} [peloVoltar] a entrada do histórico já saiu */
  function sai(peloVoltar) {
    if (!ativa) return;
    ativa = false;
    largaGesto();
    const eram = [...sel];
    sel.clear();
    ancora = null;
    eram.forEach(pinta);
    corpo.classList.remove('g-escolhendo');
    barra.hidden = true;
    // Com a folha de download por cima, a entrada sai quando ela fechar (ver popstate, galeria-js.js).
    if (!peloVoltar && G.noTopo('sel')) history.back();
  }
  function confereVazia() { if (ativa && !gesto && !sel.size) sai(); else conta(); }

  // ---- Segurar e arrastar ----
  /** @type {{ ordem: Foto[], onde: Map<Foto, number>, antes: Set<Foto>, poe: boolean, de: number, ate: number, x: number, y: number, andou: boolean, t: number } | null} */
  let gesto = null;
  let espera = 0, rolou = 0;
  addEventListener('scroll', () => { rolou = performance.now(); }, { passive: true });

  /** @param {EventTarget | null} alvo @returns {Foto | null} */
  const fotoDe = alvo => {
    const a = alvo instanceof Element ? /** @type {HTMLElement | null} */ (alvo.closest('.g-t')) : null;
    return (a && G.fotos[Number(a.dataset.i)]) || null;
  };
  /** A foto sob o dedo; num vão ou depois da última da linha, a anterior a ele na ordem da grade. @param {number} x @param {number} y */
  function sob(x, y) {
    const yy = Math.min(Math.max(y, G.topo() + 1), innerHeight - 1);
    for (const e of document.elementsFromPoint(x, yy)) if (e.classList.contains('g-t')) return fotoDe(e);
    /** @type {Element | null} */
    let a = null;
    for (const e of main.querySelectorAll('.g-t')) {
      const r = e.getBoundingClientRect();
      if (r.top > yy) break;
      if (r.bottom < yy || r.left <= x) a = e;
    }
    return fotoDe(a);
  }
  /** @param {Foto} f @param {number} x @param {number} y */
  function comeca(f, x, y) {
    clearTimeout(espera);
    espera = 0;
    if (gesto || G.ocupada()) return;
    const ordem = G.vistas(), i = ordem.indexOf(f);
    if (i < 0) return;
    entra();
    ancora = f;
    gesto = { ordem, onde: new Map(ordem.map((v, k) => [v, k])), antes: new Set(sel), poe: !sel.has(f), de: i, ate: i, x, y, andou: false, t: performance.now() };
    poe(f, gesto.poe);
    conta();
    corpo.classList.add('g-arrastando');
    // O Chrome reclama no console se ninguém tocou na página antes.
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(12);
    requestAnimationFrame(anda);
  }
  function estica() {
    if (!gesto) return;
    const f = sob(gesto.x, gesto.y), ate = f ? gesto.onde.get(f) : undefined;
    if (ate === undefined || ate === gesto.ate) return;
    const { ordem, de, antes, poe: poeMesmo } = gesto;
    const [a, b] = [Math.min(de, gesto.ate, ate), Math.max(de, gesto.ate, ate)], [c, d] = [Math.min(de, ate), Math.max(de, ate)];
    for (let i = a; i <= b; i++) poe(ordem[i], i >= c && i <= d ? poeMesmo : antes.has(ordem[i]));
    gesto.ate = ate;
    conta();
  }
  // Perto da borda de cima ou de baixo, a página rola sozinha; quanto mais perto, mais rápido.
  /** @param {number} t */
  function anda(t) {
    if (!gesto) return;
    const dt = Math.min(50, Math.max(0, t - gesto.t)) / 1000, alto = G.topo() + BORDA, baixo = innerHeight - BORDA, { y } = gesto;
    gesto.t = t;
    const v = !gesto.andou ? 0 : y < alto ? (y - alto) / BORDA : y > baixo ? (y - baixo) / BORDA : 0;
    if (v) { scrollBy({ top: Math.sign(v) * Math.min(1, v * v) * RAPIDO * dt, behavior: 'instant' }); estica(); }
    requestAnimationFrame(anda);
  }
  /** @param {number} x @param {number} y */
  function move(x, y) {
    if (!gesto) return;
    if (Math.hypot(x - gesto.x, y - gesto.y) > 2) gesto.andou = true;
    gesto.x = x;
    gesto.y = y;
    estica();
  }
  function largaGesto() {
    clearTimeout(espera);
    espera = 0;
    gesto = null;
    corpo.classList.remove('g-arrastando');
  }

  // O dedo. Sem um ouvinte que possa barrar a rolagem desde o começo do toque, o navegador não
  // deixa barrar depois de a foto ser segurada.
  main.addEventListener('touchmove', () => {}, { passive: false });
  let noDedo = false;
  main.addEventListener('touchstart', e => {
    largaGesto();
    const f = fotoDe(e.target), alvo = /** @type {HTMLElement} */ (e.target), { clientX: x, clientY: y } = e.touches[0];
    // Dois dedos é zoom; e o toque que só para a rolagem não segura foto nenhuma.
    if (!f || e.touches.length > 1 || performance.now() - rolou < 120) return;
    noDedo = true;
    const desde = performance.now();
    espera = window.setTimeout(() => { if (rolou < desde) comeca(f, x, y); }, SEGURA);
    const mexe = (/** @type {TouchEvent} */ ev) => {
      const d = ev.touches[0];
      if (gesto) { if (ev.cancelable) ev.preventDefault(); move(d.clientX, d.clientY); } else if (Math.hypot(d.clientX - x, d.clientY - y) > FOLGA) largaGesto();
    };
    const solta = (/** @type {TouchEvent} */ ev) => {
      // Segurou: o navegador não abre a foto ao soltar.
      if (gesto && ev.cancelable) ev.preventDefault();
      noDedo = false;
      largaGesto();
      confereVazia();
      alvo.removeEventListener('touchmove', mexe);
      for (const t of ['touchend', 'touchcancel']) alvo.removeEventListener(t, /** @type {any} */ (solta));
    };
    // No próprio alvo: rolando longe, a grade o tira da página, e o toque só chega a ele.
    alvo.addEventListener('touchmove', mexe, { passive: false });
    for (const t of ['touchend', 'touchcancel']) alvo.addEventListener(t, /** @type {any} */ (solta), { passive: false });
  }, { passive: true });
  // O Android abre o menu do link no toque longo: no lugar dele, a escolha.
  main.addEventListener('contextmenu', e => {
    const f = noDedo ? fotoDe(e.target) : null;
    if (!f) return;
    e.preventDefault();
    comeca(f, e.clientX, e.clientY);
  });

  // O mouse: arrastar já começa; segurar parado também, para quem não arrasta.
  main.addEventListener('dragstart', e => { if (fotoDe(e.target)) e.preventDefault(); });
  main.addEventListener('mousedown', e => {
    const f = fotoDe(e.target), { clientX: x, clientY: y } = e;
    if (!f || e.button || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || noDedo) return;
    espera = window.setTimeout(() => comeca(f, x, y), SEGURA + 120);
    const mexe = (/** @type {MouseEvent} */ ev) => {
      if (!ev.buttons) { solta(); return; }
      if (!gesto && Math.hypot(ev.clientX - x, ev.clientY - y) > FOLGA) comeca(f, x, y);
      move(ev.clientX, ev.clientY);
    };
    const solta = () => {
      removeEventListener('mousemove', mexe);
      removeEventListener('mouseup', solta);
      const houve = !!gesto;
      largaGesto();
      if (!houve) return;
      confereVazia();
      // O clique que vem depois de soltar não abre nem desmarca a foto.
      const engole = (/** @type {Event} */ ev) => { ev.preventDefault(); ev.stopPropagation(); };
      addEventListener('click', engole, { capture: true });
      setTimeout(() => removeEventListener('click', engole, { capture: true }));
    };
    addEventListener('mousemove', mexe);
    addEventListener('mouseup', solta);
  });

  // ---- Toque e teclado, com a escolha aberta ----
  /** @param {Foto} f @param {boolean} ateEla com o Shift, leva tudo até ela */
  function toca(f, ateEla) {
    entra();
    const ordem = G.vistas(), a = ateEla && ancora ? ordem.indexOf(ancora) : -1, b = ordem.indexOf(f);
    if (a < 0) poe(f, !sel.has(f)); else for (let i = Math.min(a, b); i <= Math.max(a, b); i++) poe(ordem[i], true);
    ancora = f;
    confereVazia();
  }
  main.addEventListener('keydown', e => {
    const f = e.key === 'x' || e.key === 'X' ? fotoDe(e.target) : null;
    if (!f || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    toca(f, e.shiftKey);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && ativa && !G.ocupada()) sai(); });

  return {
    ativa: () => ativa, tem: (/** @type {Foto} */ f) => sel.has(f), pinta, toca, sai,
    /** O filtro mudou: só fica o que se vê. */
    confere() {
      if (!ativa) return;
      const vistas = new Set(G.vistas());
      for (const f of [...sel]) if (!vistas.has(f)) poe(f, false);
      confereVazia();
    },
  };
}

/** @type {any} */ (window).fotosSelecao = cria;
