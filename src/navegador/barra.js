// A barra da hora: uma alça na lateral da galeria, que aparece ao rolar. Arrastar voa pelo evento
// inteiro, com a hora de cada ponto, como no Google Fotos. Só em galeria longa.

/**
 * @typedef {{ main: HTMLElement, topo: () => number, ocupada: () => boolean, vistas: () => { i: number }[], horas: { dia: string, p: number[] } }} Galeria
 *   `vistas`: as fotos à vista (o filtro tira umas), cada uma com a posição na galeria inteira; `horas`:
 *   de src/ui/galeria.js, [posição, minutos desde a meia-noite de `dia`] em sequência, um ponto a cada mudança
 */
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const CSS = `
.g-hora{position:fixed;z-index:35;right:0;top:0;width:52px;height:56px;padding:0;border:0;background:none;touch-action:none;cursor:grab;opacity:0;pointer-events:none;transition:opacity .25s;-webkit-tap-highlight-color:transparent}
.g-hora[hidden]{display:none}
.g-hora.on,.g-hora.puxa,.g-hora:focus-visible{opacity:1;pointer-events:auto}
.g-hora i{position:absolute;right:0;top:5px;width:34px;height:46px;border-radius:23px 0 0 23px;background:var(--accent);box-shadow:0 2px 12px rgba(0,0,0,.35);transition:width .16s cubic-bezier(.23,1,.32,1)}
.g-hora i::before,.g-hora i::after{content:"";position:absolute;left:13px;width:9px;height:9px;border:solid var(--accent-text);border-width:2px 0 0 2px}
.g-hora i::before{top:14px;transform:rotate(45deg)}.g-hora i::after{bottom:14px;transform:rotate(225deg)}
.g-hora.puxa i{width:42px}
.g-hora b{position:absolute;right:56px;top:9px;padding:.45rem .85rem;border-radius:999px;background:#111;color:#f0ebe5;font:600 1.05rem/1.1 inherit;font-family:inherit;font-variant-numeric:tabular-nums;white-space:nowrap;opacity:0;transform:translateX(8px);transition:opacity .14s,transform .14s;pointer-events:none;box-shadow:0 4px 18px rgba(0,0,0,.35)}
.g-hora.puxa b{opacity:1;transform:none}
.g-horas{position:fixed;z-index:34;right:46px;top:0;bottom:0;width:0;pointer-events:none;opacity:0;transition:opacity .18s}
.g-horas.on{opacity:1}
.g-horas span{position:absolute;right:0;transform:translateY(-50%);padding:.12rem .5rem;border-radius:999px;background:rgba(17,17,17,.72);color:#f0ebe5;font-size:.72rem;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.g-hora,.g-hora *,.g-horas{transition:none}}`;

/** @param {Galeria} G */
function cria(G) {
  const estilo = document.createElement('style');
  estilo.textContent = CSS;
  const alca = document.createElement('button'), horas = document.createElement('div');
  alca.type = 'button';
  alca.className = 'g-hora';
  alca.setAttribute('role', 'slider');
  alca.setAttribute('aria-orientation', 'vertical');
  alca.setAttribute('aria-label', 'Ir para outra hora do evento');
  alca.innerHTML = '<b></b><i aria-hidden="true"></i>';
  horas.className = 'g-horas';
  horas.setAttribute('aria-hidden', 'true');
  document.head.append(estilo);
  document.body.append(alca, horas);
  const balao = /** @type {HTMLElement} */ (alca.firstElementChild);

  const { p } = G.horas, d0 = Date.UTC(Number(G.horas.dia.slice(0, 4)), Number(G.horas.dia.slice(4, 6)) - 1, Number(G.horas.dia.slice(6, 8)));
  const variosDias = p.some((m, i) => i % 2 && m >= 1440);
  /** Os minutos da foto na posição i: os do último ponto antes dela. @param {number} i */
  function minutos(i) {
    let a = 0, b = p.length / 2 - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (p[m * 2] <= i) a = m; else b = m - 1; }
    return p[a * 2 + 1];
  }
  const doisDigitos = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const dia = (/** @type {number} */ m) => (variosDias ? SEMANA[new Date(d0 + m * 60000).getUTCDay()] + ' ' : '');
  const hora = (/** @type {number} */ m) => `${dia(m)}${doisDigitos(Math.floor(m / 60) % 24)}:${doisDigitos(m % 60)}`;

  /** O trecho da página que a barra percorre, e o trilho dela na tela (acima do botão de voltar ao topo). */
  const mede = () => { const r = G.main.getBoundingClientRect(), y0 = r.top + scrollY - G.topo(), y1 = r.bottom + scrollY - innerHeight; return { y0, vao: Math.max(1, y1 - y0), a: Math.max(70, G.topo() + 12), b: innerHeight - 140 }; };
  let some = 0, puxando = false, pega = 0;
  const longa = () => G.main.offsetHeight > innerHeight * 6;
  function poe() {
    alca.hidden = !longa();
    const m = mede(), f = Math.min(1, Math.max(0, (scrollY - m.y0) / m.vao));
    alca.style.transform = `translateY(${m.a + (m.b - m.a) * f}px)`;
    const v = G.vistas(), t = v.length ? hora(minutos(v[Math.round(f * (v.length - 1))].i)) : '';
    balao.textContent = t;
    alca.setAttribute('aria-valuenow', String(Math.round(f * 100)));
    alca.setAttribute('aria-valuetext', t);
  }
  let marcado = 0;
  addEventListener('scroll', () => {
    if (marcado) return;
    marcado = requestAnimationFrame(() => {
      marcado = 0;
      poe();
      if (G.ocupada() || alca.hidden) { alca.classList.remove('on'); return; }
      if (scrollY > mede().y0) alca.classList.add('on');
      clearTimeout(some);
      if (!puxando) some = window.setTimeout(() => alca.classList.remove('on'), 1600);
    });
  }, { passive: true });

  function mostraHoras() {
    const m = mede(), v = G.vistas();
    horas.replaceChildren();
    // Uma marca por hora cheia, e por dia quando o evento tem vários; sem encostar uma na outra.
    let ultimo = -99, antes = '';
    v.forEach(({ i }, k) => {
      const q = minutos(i), t = variosDias ? dia(q).trim() : `${doisDigitos(Math.floor(q / 60) % 24)}h`, y = m.a + 28 + (m.b - m.a) * k / Math.max(1, v.length - 1);
      if (t === antes || y - ultimo < 30) return;
      antes = t;
      ultimo = y;
      const s = document.createElement('span');
      s.textContent = t;
      s.style.top = `${y}px`;
      horas.append(s);
    });
    horas.classList.add('on');
  }
  alca.addEventListener('pointerdown', e => {
    e.preventDefault();
    clearTimeout(some);
    puxando = true;
    pega = e.clientY - alca.getBoundingClientRect().top;
    alca.setPointerCapture(e.pointerId);
    alca.classList.add('puxa');
    mostraHoras();
  });
  alca.addEventListener('pointermove', e => {
    if (!puxando) return;
    const m = mede(), f = Math.min(1, Math.max(0, (e.clientY - pega - m.a) / (m.b - m.a)));
    scrollTo({ top: m.y0 + m.vao * f, behavior: 'instant' });
  });
  poe();
  const solta = () => { if (!puxando) return; puxando = false; alca.classList.remove('puxa'); horas.classList.remove('on'); some = window.setTimeout(() => alca.classList.remove('on'), 1600); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) alca.addEventListener(t, solta);
  alca.addEventListener('keydown', e => {
    const passo = /** @type {Record<string, number>} */ ({ ArrowDown: 1, ArrowRight: 1, PageDown: 5, ArrowUp: -1, ArrowLeft: -1, PageUp: -5 })[e.key];
    if (!passo) return;
    e.preventDefault();
    scrollBy({ top: mede().vao * 0.02 * passo, behavior: 'instant' });
  });
}

/** @type {any} */ (window).fotosBarra = cria;
export {};
