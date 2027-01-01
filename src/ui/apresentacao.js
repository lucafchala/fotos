// "Apresentação" (▶, 6.37.0): as fotos passam sozinhas em tela cheia, para a TV da sala ou
// para deixar rodando. A ideia vem das galerias de fotógrafo (Pixieset, Pic-Time) e do
// Google Fotos. Roda por cima do visor da galeria, então a qualidade, os vídeos e o
// "voltar" são os de sempre.

// Vai no segundo arquivo da galeria (galeria-js-extra.js), que só chega depois da grade.
// Fora de crase, dollar-chave e barra invertida: é JS dentro de template literal.
export const APRESENTACAO_JS = `
  // ---- Apresentação ----
  const SHOW_MS = 5000;
  const SHOW_VIDEO_MAX_MS = 30000;
  /** @type {(() => void) | null} */
  let paraShow = null;
  /** @param {any} pswp */
  function apresenta(pswp) {
    if (paraShow || !pswp || !pswp.element) return;
    const palco = pswp.element, raiz = document.documentElement;
    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let relogio = 0, vivo = true;
    /** @type {any} */
    let trava = null;
    const dica = document.createElement('div');
    dica.className = 'g-show-dica';
    dica.setAttribute('role', 'status');
    dica.textContent = matchMedia('(pointer: coarse)').matches ? 'Toque na tela para parar' : 'Clique ou aperte espaço para parar';
    palco.appendChild(dica);
    palco.classList.add('g-show');
    raiz.classList.add('g-apresenta');
    // A tela não apaga no meio (onde o navegador deixa); trocar de aba solta a trava.
    function acorda() {
      if (!vivo || document.hidden || !navigator.wakeLock) return;
      navigator.wakeLock.request('screen').then(function (t) { if (vivo) trava = t; else t.release(); }).catch(function () { /* sem trava, segue */ });
    }
    function passa() {
      clearInterval(relogio);
      const vai = function () { if (vivo) pswp.goTo((pswp.currIndex + 1) % pswp.getNumItems()); };
      if (document.startViewTransition && !calmo) document.startViewTransition(vai); else vai();
    }
    // Conta a partir de a foto estar na tela: rede lenta não encurta a vez dela. Vídeo
    // fica até acabar.
    function conta() {
      clearInterval(relogio);
      if (pswp.getNumItems() < 2) return;
      const el = pswp.currSlide && pswp.currSlide.content && pswp.currSlide.content.element;
      const video = el && el.querySelector ? el.querySelector('video') : null;
      const desde = Date.now();
      let pronta = 0;
      relogio = setInterval(function () {
        if (document.hidden) return;
        const agora = Date.now();
        const ok = video ? video.readyState >= 2 : !el || (el.complete !== false && el.naturalWidth !== 0);
        if (!pronta && (ok || agora - desde > 15000)) pronta = agora;
        const fica = video && video.duration > 0 ? Math.min(Math.max(video.duration * 1000, SHOW_MS), SHOW_VIDEO_MAX_MS) : SHOW_MS;
        if (pronta && agora - pronta >= fica) passa();
      }, 250);
    }
    // O toque que para não chega ao visor: lá ele ampliaria ou esconderia a barra.
    function toque(e) {
      e.stopPropagation();
      if (e.type === 'click') { window.removeEventListener('click', toque, true); return; }
      if (paraShow) paraShow();
    }
    function tecla(e) {
      if (e.key !== ' ' && e.key !== 'p' && e.key !== 'P') return;
      e.preventDefault();
      e.stopPropagation();
      if (paraShow) paraShow();
    }
    function saiuDaTelaCheia() { if (!document.fullscreenElement && paraShow) paraShow(); }
    paraShow = function () {
      vivo = false;
      paraShow = null;
      clearInterval(relogio);
      dica.remove();
      palco.classList.remove('g-show');
      raiz.classList.remove('g-apresenta');
      window.removeEventListener('pointerdown', toque, true);
      window.removeEventListener('keydown', tecla, true);
      document.removeEventListener('visibilitychange', acorda);
      document.removeEventListener('fullscreenchange', saiuDaTelaCheia);
      if (trava) trava.release().catch(function () { /* já solta */ });
    };
    window.addEventListener('pointerdown', toque, true);
    window.addEventListener('click', toque, true);
    window.addEventListener('keydown', tecla, true);
    document.addEventListener('visibilitychange', acorda);
    document.addEventListener('fullscreenchange', saiuDaTelaCheia);
    pswp.on('change', function () { if (vivo) conta(); });
    pswp.on('destroy', function () {
      if (vivo && paraShow) paraShow();
      if (document.fullscreenElement) document.exitFullscreen().catch(function () { /* já saiu */ });
    });
    acorda();
    conta();
  }
`;

export const APRESENTACAO_CSS = `.g-show{cursor:none}
    .g-show .pswp__hide-on-close,.g-show .pswp__g-legenda{opacity:0!important;pointer-events:none!important}
    .g-show-dica{position:absolute;left:50%;top:max(18px,env(safe-area-inset-top));transform:translateX(-50%);z-index:30;padding:.6rem 1.1rem;border-radius:999px;background:rgba(0,0,0,.62);color:#fff;font:500 14px/1.3 'Inter',sans-serif;white-space:nowrap;pointer-events:none;animation:g-show-dica 4.5s ease-out forwards}
    @keyframes g-show-dica{0%,75%{opacity:1}100%{opacity:0}}
    /* A foto chega um nada mais perto enquanto está na tela; a troca esmaece. */
    .g-show .pswp__item[aria-hidden="false"] .pswp__img{animation:g-show-perto 7s ease-out both}
    @keyframes g-show-perto{to{transform:scale(1.035)}}
    html.g-apresenta::view-transition{pointer-events:none}
    html.g-apresenta::view-transition-old(root),html.g-apresenta::view-transition-new(root){animation-duration:.9s}
    @media (prefers-reduced-motion:reduce){.g-show .pswp__item .pswp__img{animation:none}}`;
