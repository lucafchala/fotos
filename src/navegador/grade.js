// O tamanho das fotos na grade, com dois dedos, como no Google Fotos e no app Fotos do iPhone:
// juntou, aparecem mais por linha; abriu, ficam maiores. A foto entre os dedos não sai do lugar, e
// as outras andam de onde estavam até onde vão ficar. No computador, a pinça do trackpad (ou Ctrl e
// a roda do mouse); e um botão, para quem não conhece o gesto.

/** @typedef {{ i: number, _el: HTMLElement | null }} Foto */
/**
 * @typedef {{
 *   main: HTMLElement, fotos: Foto[], topo: () => number, ocupada: () => boolean,
 *   quantos: () => number, nivel: () => number, refaz: (n: number) => void, garante: (f: Foto) => void,
 * }} Galeria o que galeria-js.js empresta; `refaz` diagrama tudo no nível n, e 0 é o maior
 */

/** Quanto os dedos têm de andar para mudar: juntar até três quartos, abrir um terço. */
const JUNTA = 0.76, ABRE = 1.32, MS = 320, CURVA = 'cubic-bezier(.22,.8,.24,1)';

/** @param {Galeria} G */
function cria(G) {
  const { main } = G, calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** As fotos na tela agora, e onde. @returns {Map<Foto, DOMRect>} */
  function naTela() {
    const r = new Map(), alto = innerHeight;
    for (const el of main.querySelectorAll('.g-t')) {
      const c = el.getBoundingClientRect();
      if (c.bottom > 0 && c.top < alto) r.set(G.fotos[Number(/** @type {HTMLElement} */ (el).dataset.i)], c);
    }
    return r;
  }
  /** A foto mais perto do ponto. @param {Map<Foto, DOMRect>} onde @param {number} x @param {number} y */
  function perto(onde, x, y) {
    /** @type {Foto | null} */
    let melhor = null;
    let d = Infinity;
    for (const [f, c] of onde) { const e = Math.hypot(Math.max(c.left - x, 0, x - c.right), Math.max(c.top - y, 0, y - c.bottom)); if (e < d) { d = e; melhor = f; } }
    return melhor;
  }

  /** @type {Animation[]} */
  let andando = [];
  /** Muda para o nível n com a foto sob (x, y) parada. @param {number} n @param {number} x @param {number} y */
  function troca(n, x, y) {
    if (n < 0 || n >= G.quantos() || n === G.nivel()) return false;
    const antes = naTela(), pivo = perto(antes, x, y), de = pivo && antes.get(pivo);
    for (const a of andando) a.cancel();
    andando = [];
    main.style.transform = '';
    G.refaz(n);
    if (!pivo || !de) return true;
    G.garante(pivo);
    // O ponto da foto que estava sob os dedos continua sob eles.
    const agora = /** @type {HTMLElement} */ (pivo._el).getBoundingClientRect(), parte = Math.min(1, Math.max(0, (y - de.top) / de.height));
    scrollBy({ top: agora.top + agora.height * parte - Math.min(Math.max(y, de.top), de.bottom), behavior: 'instant' });
    if (calmo) return true;
    const depois = naTela();
    for (const [f, c] of depois) {
      const a = antes.get(f), el = /** @type {HTMLElement} */ (f._el);
      const quadros = a
        ? [{ transformOrigin: '0 0', transform: `translate(${a.left - c.left}px,${a.top - c.top}px) scale(${a.width / c.width},${a.height / c.height})` }, { transformOrigin: '0 0', transform: 'none' }]
        : [{ opacity: 0, transform: 'scale(.72)' }, { opacity: 1, transform: 'none' }];
      if (a) el.style.zIndex = f === pivo ? '3' : '2';
      const anim = el.animate(quadros, { duration: MS, easing: CURVA, fill: 'backwards' });
      anim.onfinish = anim.oncancel = () => { el.style.zIndex = ''; };
      andando.push(anim);
    }
    return true;
  }

  // ---- Os dedos ----
  /** @type {{ d: number, x: number, y: number, s: number } | null} */
  let pinca = null;
  const mede = (/** @type {TouchList} */ t) => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  main.addEventListener('touchstart', e => { if (e.touches.length === 2 && !G.ocupada()) pinca = { ...mede(e.touches), s: 1 }; }, { passive: true });
  main.addEventListener('touchmove', e => {
    if (!pinca || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    const m = mede(e.touches), s = m.d / pinca.d, sentido = s < JUNTA ? 1 : s > ABRE ? -1 : 0;
    if (sentido && troca(G.nivel() + sentido, m.x, m.y)) { pinca = { ...m, s: 1 }; if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(8); return; }
    // Até lá, a grade estica um pouco com os dedos.
    pinca.s = 1 + (Math.min(Math.max(s, 0.6), 1.7) - 1) * 0.4;
    const r = main.getBoundingClientRect(), b = { x: m.x - r.left, y: m.y - r.top };
    if (!calmo) { if (!main.style.transform) main.style.transformOrigin = `${b.x}px ${b.y}px`; main.style.transform = `scale(${pinca.s})`; }
  }, { passive: false });
  const solta = (/** @type {TouchEvent} */ e) => {
    if (!pinca || e.touches.length === 2) return;
    const s = pinca.s;
    pinca = null;
    main.style.transform = '';
    if (!calmo && Math.abs(s - 1) > 0.005) main.animate([{ transform: `scale(${s})` }, { transform: 'none' }], { duration: 200, easing: CURVA });
  };
  for (const t of ['touchend', 'touchcancel']) main.addEventListener(t, /** @type {any} */ (solta), { passive: true });

  // ---- O Safari: no Mac, a pinça do trackpad vem só assim; no iPhone, os dedos já cuidam ----
  let escala = 1;
  main.addEventListener('gesturestart', e => { e.preventDefault(); escala = 1; });
  main.addEventListener('gesturechange', ev => {
    const e = /** @type {any} */ (ev);
    e.preventDefault();
    if (pinca || G.ocupada()) return;
    const s = e.scale / escala, sentido = s < JUNTA ? 1 : s > ABRE ? -1 : 0;
    if (sentido && troca(G.nivel() + sentido, e.clientX, e.clientY)) escala = e.scale;
  });

  // ---- O trackpad nos outros (o navegador manda a pinça como roda com Ctrl) ----
  let soma = 0, ultima = 0;
  main.addEventListener('wheel', e => {
    if (!e.ctrlKey || G.ocupada()) return;
    e.preventDefault();
    const t = performance.now();
    if (t - ultima > 250) soma = 0;
    ultima = t;
    soma += e.deltaY;
    if (Math.abs(soma) < 36) return;
    troca(G.nivel() + Math.sign(soma), e.clientX, e.clientY);
    soma = 0;
  }, { passive: false });

  return {
    /** O botão: o próximo tamanho, e da menor volta à maior. */
    proximo() {
      // A primeira foto inteira à vista é a que fica.
      const alto = G.topo(), c = [...naTela().values()].find(r => r.top >= alto - 4);
      troca((G.nivel() + 1) % G.quantos(), c ? c.left + 8 : innerWidth / 2, c ? c.top + 8 : innerHeight / 2);
    },
  };
}

/** @type {any} */ (window).fotosGrade = cria;
export {};
