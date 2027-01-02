// A foto em tela cheia nas páginas que não são a galeria: as capas da página de projeto e os
// resultados das buscas ("Minhas fotos", "Procurar nas fotos"). É o PhotoSwipe, o mesmo
// arquivo que a galeria usa (/vendor/): pinça, arrastar com o dedo, elástico na borda, puxar
// para baixo fecha. Só é buscado quando alguém toca numa foto.

import { maximize } from '../content/lucide.js';
import { botoesDoVisor, CSS_DOS_BOTOES_DO_VISOR, quadroNoVisor } from '../ui/icone.js';
import { redeLenta } from './rede.js';
import { subidaDeFoto } from './subida.js';

const CSS = `${CSS_DOS_BOTOES_DO_VISOR}
.pswp{--pswp-bg:#000}
.pswp__counter{white-space:nowrap}
.vz-base{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.5rem;padding:1.6rem max(.75rem,env(safe-area-inset-right)) max(.8rem,env(safe-area-inset-bottom)) max(.75rem,env(safe-area-inset-left));background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.7));color:#fff;opacity:0;pointer-events:none;transition:opacity .2s}
.pswp--ui-visible .vz-base{opacity:1}
.pswp--ui-visible .vz-base>*{pointer-events:auto}
.pswp--ui-visible.pswp--zoomed-in .vz-base{opacity:.25}
.vz-ev{flex:1 1 8rem;font-size:.95rem;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vz-b{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 .9rem;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.35);color:#fff;font:inherit;font-size:.9rem;text-decoration:none;cursor:pointer}
.vz-b:focus-visible{outline:2px solid #fff;outline-offset:2px}
.vz-baixar{background:#f9de4b;border-color:#f9de4b;color:#141a33;font-weight:700}
.vz-toast{position:absolute;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));z-index:3;transform:translateX(-50%) translateY(8px);background:#111;color:#f0ebe5;font-size:.85rem;padding:.55rem .95rem;border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none;opacity:0;transition:opacity .2s ease-out,transform .2s ease-out}
.vz-toast.on{opacity:1;transform:translateX(-50%)}
/* O botão responde ao toque na hora, antes de o navegador começar o download. */
@media (prefers-reduced-motion:no-preference){.vz-baixar.vz-pulso{animation:vz-pulso .5s ease-out}@keyframes vz-pulso{0%{box-shadow:0 0 0 0 rgba(249,222,75,.65);transform:scale(1)}40%{transform:scale(.94)}100%{box-shadow:0 0 0 14px rgba(249,222,75,0);transform:scale(1)}}}`;
const ICONE_CHEIA = quadroNoVisor(maximize);

/** @type {Promise<any> | null} */
let pedido = null;
/** O PhotoSwipe e o CSS dele, buscados uma vez. @returns {Promise<any>} a classe */
export function prepara() {
  if (!pedido) {
    const folha = new Promise(ok => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = CSS_DO_PHOTOSWIPE;
      l.onload = l.onerror = ok;
      document.head.appendChild(l);
    });
    pedido = Promise.all([import(PHOTOSWIPE), folha]).then(([m]) => {
      const st = document.createElement('style');
      st.textContent = CSS;
      document.head.appendChild(st);
      return m.default;
    });
    pedido.catch(() => { pedido = null; });
  }
  return pedido;
}

/**
 * Uma foto. `url(w)` é o endereço dela na largura w (igual em todas: não tem versões); `mini`, o
 * que já está na tela ou em cache; `el`, o <img> da página de onde ela cresce e para onde volta.
 * @typedef {{ url: (w: number) => string, mini: () => string, readonly el: HTMLImageElement | null,
 *   alt?: string, legenda?: string, ver?: string, baixar?: string, proporcao?: number, trocou?: boolean }} Foto
 */

/** Onde a foto está desenhada dentro do <img> (object-fit: contain deixa faixas). @param {HTMLImageElement} el */
function desenhada(el) {
  const r = el.getBoundingClientRect(), e = Math.min(r.width / el.naturalWidth, r.height / el.naturalHeight), w = el.naturalWidth * e;
  return { x: r.left + (r.width - w) / 2, y: r.top + (r.height - el.naturalHeight * e) / 2, w };
}

let abrindo = false;
/**
 * Dois toques antes de o visor chegar (a rede lenta, quem toca duas vezes para ampliar) abrem um só.
 * @type {typeof monta}
 */
export async function abre(fotos, i, o) {
  if (abrindo || document.querySelector('.pswp')) return;
  abrindo = true;
  try { await monta(fotos, i, o); } finally { abrindo = false; }
}

/**
 * @param {Foto[]} fotos @param {number} i
 * @param {{ leves: number[], maiores: number[], ciclo?: boolean, aoTrocar?: (i: number) => void, aoFalhar?: () => void }} o
 *   `leves`: as larguras de abrir, da menor para a maior, já prontas no site; `maiores`, as da
 *   foto parada na tela e do zoom; `aoFalhar`: troca os endereços das fotos pelos de reserva
 */
async function monta(fotos, i, o) {
  const PhotoSwipe = await prepara();
  const gira = (/** @type {number} */ k) => (o.ciclo ? (k + fotos.length) % fotos.length : k);

  // A proporção vem da miniatura. Sem ela à mão, busca-se antes de a foto entrar na tela.
  /** @param {number} k @returns {Promise<void>} */
  const mede = k => {
    const f = fotos[gira(k)];
    if (!f || f.proporcao) return Promise.resolve();
    const el = f.el;
    if (el && el.naturalWidth) { f.proporcao = el.naturalWidth / el.naturalHeight; return Promise.resolve(); }
    return new Promise(ok => {
      const im = new Image();
      im.onload = () => { f.proporcao = im.naturalWidth / im.naturalHeight; if (p) p.refreshSlideContent(gira(k)); ok(); };
      im.onerror = () => ok();
      im.src = f.mini();
    });
  };
  const LADO = 6400;
  /** @param {Foto} f */
  const dados = f => {
    const r = f.proporcao || 1.5, width = r >= 1 ? LADO : Math.round(LADO * r), leves = o.leves, fixa = f.url(leves[0]) === f.url(leves[1]);
    const conjunto = (/** @type {number[]} */ ws) => ws.map(w => `${f.url(w)} ${w}w`).join(', ');
    return {
      src: f.url(leves[leves.length - 1]), srcset: fixa ? undefined : conjunto(leves), ate: leves[leves.length - 1],
      cheio: fixa ? '' : conjunto([...leves, ...(redeLenta() ? o.maiores.slice(0, 1) : o.maiores)]),
      width, height: Math.round(width / r), msrc: f.mini(), alt: f.alt || '', element: f.el, foto: f,
      thumbCropped: !!f.el && getComputedStyle(f.el).objectFit === 'cover',
    };
  };

  /** @type {any} */
  let p = null;
  // Um instante de espera vale mais que abrir com a foto esticada.
  await Promise.race([mede(i), new Promise(r => { setTimeout(r, 400); })]);

  p = new PhotoSwipe({
    dataSource: fotos, index: i, loop: !!o.ciclo, bgOpacity: 1, wheelToZoom: true, preload: [1, 4], showHideAnimationType: 'zoom', returnFocus: false,
    // As contas do zoom são sobre a foto inteira na tela: um toque chega perto, a pinça vai além.
    secondaryZoomLevel: (/** @type {any} */ z) => z.fit * 2.5, maxZoomLevel: (/** @type {any} */ z) => z.fit * 6,
    ...botoesDoVisor(), closeTitle: 'Fechar (Esc)', zoomTitle: 'Ampliar (Z)', arrowPrevTitle: 'Anterior', arrowNextTitle: 'Próxima', errorMsg: 'A foto não carregou.', indexIndicatorSep: ' de ',
  });
  p.addFilter('itemData', (/** @type {any} */ _, /** @type {number} */ k) => dados(fotos[k]));
  // A miniatura no lugar da foto que ainda vem, em todas, e não só na primeira.
  p.addFilter('placeholderSrc', (/** @type {any} */ src, /** @type {any} */ c) => src || c.data.msrc || false);
  p.addFilter('thumbBounds', (/** @type {any} */ caixa, /** @type {any} */ d) => (d.element && !d.thumbCropped && d.element.naturalWidth ? desenhada(d.element) : caixa));

  // ---- A foto parada na tela sobe de resolução; ampliada, na hora ----
  const subida = subidaDeFoto();
  const naTela = (/** @type {any} */ c) => p.currSlide && p.currSlide.content === c;
  /** @param {any} c */
  const sobe = c => {
    const d = c.data, el = c.element;
    if (!d.cheio || !el) return;
    // A maior foi recusada pelo Google: fica a que estava à vista.
    const antes = d.srcset, erro = el.onerror;
    el.onerror = () => { el.onerror = erro; d.srcset = antes; el.srcset = antes; };
    el.srcset = d.srcset = d.cheio;
    d.cheio = '';
    subida.larga();
  };
  /** @param {any} c */
  const agenda = c => {
    subida.larga();
    if (!c || !c.data || !c.data.cheio) return;
    subida.agenda(maior => {
      const el = c.element;
      if (!naTela(c) || !el || !c.data.cheio || redeLenta() || parseFloat(el.sizes) * devicePixelRatio <= c.data.ate) return false;
      maior.sizes = el.sizes;
      maior.srcset = c.data.cheio;
      return true;
    }, () => { if (naTela(c)) sobe(c); });
  };
  p.on('loadComplete', (/** @type {any} */ e) => { if (e.slide && e.slide.isActive && !e.isError) agenda(e.content); });
  p.on('zoomPanUpdate', (/** @type {any} */ { slide: s }) => { if (s.content && s.content.data && s.currZoomLevel > s.zoomLevels.initial * 1.01) sobe(s.content); });
  // O endereço falhou (o site, não a foto): uma vez por foto, vale o de reserva.
  p.on('loadError', (/** @type {any} */ { content: c }) => {
    const f = c.data.foto;
    if (!o.aoFalhar || !f || f.trocou) return;
    f.trocou = true;
    o.aoFalhar();
    setTimeout(() => p.refreshSlideContent(c.index));
  });

  // ---- Ver no evento, baixar, tela cheia ----
  p.on('uiRegister', () => {
    p.element.setAttribute('aria-label', 'Foto em tela cheia');
    if (document.fullscreenEnabled) p.ui.registerElement({
      name: 'cheia', order: 9, isButton: true, title: 'Tela cheia', html: ICONE_CHEIA,
      onClick: () => { if (document.fullscreenElement) document.exitFullscreen(); else p.element.requestFullscreen().catch(() => { /* o navegador não deixou */ }); },
    });
    if (fotos.some(f => f.baixar)) p.ui.registerElement({
      name: 'vz-base', className: 'vz-base pswp__hide-on-close', order: 20, isButton: false, appendTo: 'root',
      onInit: (/** @type {HTMLElement} */ el) => {
        const faz = (/** @type {string} */ tag, /** @type {string} */ classe, /** @type {string} */ texto) => { const n = /** @type {any} */ (document.createElement(tag)); n.className = classe; n.textContent = texto; el.appendChild(n); return n; };
        const legenda = faz('span', 'vz-ev', ''), ver = faz('a', 'vz-b', 'Ver no evento'), baixar = faz('a', 'vz-b vz-baixar', 'Baixar'), toast = faz('div', 'vz-toast', '');
        ver.dataset.vz = 'ver';
        baixar.dataset.vz = 'baixar';
        baixar.download = '';
        toast.setAttribute('role', 'status');
        p.element.appendChild(toast);
        // Arrastar a partir de um botão não troca a foto.
        for (const b of [ver, baixar]) b.addEventListener('pointerdown', (/** @type {Event} */ e) => e.stopPropagation());
        let some = 0;
        baixar.addEventListener('click', () => {
          baixar.classList.remove('vz-pulso');
          void baixar.offsetWidth;
          baixar.classList.add('vz-pulso');
          toast.textContent = 'Download iniciado';
          toast.classList.add('on');
          clearTimeout(some);
          some = window.setTimeout(() => toast.classList.remove('on'), 2600);
        });
        const pinta = () => { const f = fotos[p.currIndex]; legenda.textContent = f.legenda || ''; ver.href = f.ver || ''; ver.hidden = !f.ver; baixar.href = f.baixar || ''; };
        p.on('change', pinta);
        pinta();
      },
    });
  });

  // ---- O voltar do celular fecha a foto, e não a página ----
  let empilhada = false;
  const rolagem = history.scrollRestoration;
  const volta = () => { history.scrollRestoration = rolagem; if (empilhada) { empilhada = false; p.close(); } else removeEventListener('popstate', volta); };
  p.on('afterInit', () => {
    // Fechar durante a animação de abrir: o PhotoSwipe ignora o pedido, e era preciso repetir.
    const fecha = p.close.bind(p);
    p.close = () => { if (p.opener.isOpening) p.on('openingAnimationEnd', fecha); else fecha(); };
    try {
      history.scrollRestoration = 'manual';
      history.pushState({ vz: 1 }, '', location.href);
      empilhada = true;
      addEventListener('popstate', volta);
    } catch { history.scrollRestoration = rolagem; }
  });
  p.on('change', () => {
    const k = p.currIndex;
    for (const d of [-1, 1, 2, 3]) mede(k + d);
    const c = p.currSlide && p.currSlide.content;
    subida.larga();
    if (c && c.element && c.element.complete && c.element.naturalWidth) agenda(c);
    if (o.aoTrocar) o.aoTrocar(k);
  });
  /** @type {HTMLElement | null} */
  let foco = null;
  p.on('close', () => {
    subida.larga();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* já saiu */ });
    // A página volta onde está a foto que se via: é para ela que a animação encolhe.
    const el = fotos[p.currIndex].el;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) el.scrollIntoView({ block: 'center', behavior: 'instant' });
      foco = el.closest('a,button,[tabindex]');
    }
    if (empilhada) { empilhada = false; history.back(); } else removeEventListener('popstate', volta);
  });
  p.on('destroy', () => { if (foco) foco.focus({ preventScroll: true }); });
  p.init();
}

/** @type {any} */ (window).fotosVisor = { prepara, abre };
