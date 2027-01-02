// O script da galeria, no navegador: a grade, o visor, favoritas, filtros, envio e o pedido
// de remoção. Os downloads e a apresentação vivem em galeria-js-extra.js.
//
// Fonte legível: não entra no Worker. O que se publica é o minificado (script-asset.js).

import { PEDIDO_PRAZO_DIAS } from '../config.js';
import { JS_TEMPO_DO_AVISO } from './folha.js';
import { GALERIA_EXTRA_JS } from './galeria-js-extra.js';
import { scriptAsset } from './script-asset.js';
import { SUBIDA_JS } from './subida.js';
import { botoesDoVisor, icone, iconeNoVisor } from './icone.js';

// O script da página. Sem template literal dentro (o arquivo inteiro já é um),
// sem barra invertida (seria dobrada pelo template) e sem innerHTML com dado do
// Drive: nome de arquivo entra por textContent.
const SCRIPT = `
(function () {
  'use strict';
${SUBIDA_JS}  // A lista de eventos (v3.8.2): fecha com toque fora ou Esc; aberta, o
  // evento atual já aparece.
  const menuEv = /** @type {HTMLDetailsElement | null} */ (document.getElementById('g-ev-menu'));
  if (menuEv) {
    menuEv.addEventListener('toggle', () => {
      // Aberta, a barra sobe para o topo da tela: a lista ganha a altura toda.
      const nav = menuEv.parentElement;
      if (menuEv.open && nav && nav.getBoundingClientRect().top > 8) nav.scrollIntoView({ block: 'start' });
      const a = /** @type {HTMLElement | null} */ (menuEv.open ? menuEv.querySelector('[aria-current]') : null);
      const l = /** @type {HTMLElement | null} */ (menuEv.querySelector('.g-ev-lista'));
      if (a && l) l.scrollTop = Math.max(0, a.offsetTop - (l.clientHeight - a.offsetHeight) / 2);
    });
    document.addEventListener('click', e => { if (menuEv.open && !menuEv.contains(/** @type {Node} */ (e.target))) menuEv.open = false; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuEv.open) { menuEv.open = false; const s = menuEv.querySelector('summary'); if (s) s.focus(); } });
  }
  const dadosEl = document.getElementById('g-dados');
  const main = document.getElementById('g-main');
  if (!dadosEl || !main) return;
  /** @type {{ slug: string, cap: string, titulo: string, amigavel: string[] | null, tentativasMini: number, secoes: { nome: string, fotos: any[][], as?: string }[], autores: string[], ordemAutores: number[], cr0: number, sessao: number, larguras: number[], lbTeto?: number, grade: number[], drive: string, dono: boolean, ocultas: string[], pendentes: string[], remocao: { token: string, ts: string } | null, lightbox: string, core: string, css: string }} */
  const D = JSON.parse(dadosEl.textContent || '{}');
  // Campos novos (v3.8.0) lidos por um apelido sem tipo fixo.
  const DX = /** @type {any} */ (D);
  // Texto alternativo de cada foto: "<evento> — foto i de n" (o mesmo do
  // JSON-LD da página). Nome de arquivo não descreve a foto para ninguém.
  const TOTAL = D.secoes.reduce(function (n, s) { return n + s.fotos.length; }, 0);
  const altDe = function (i, video) { return (D.titulo ? D.titulo + ' — ' : '') + (video ? 'vídeo ' : 'foto ') + (i + 1) + ' de ' + TOTAL; };
  // Duração de vídeo: m:ss (h:mm:ss a partir de uma hora).
  function fmtDur(s) {
    const t = Math.max(0, Math.round(s));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const seg = t % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(seg).padStart(2, '0');
  }
  // Fotos que o dono ocultou do público. Só chega preenchido para o dono.
  const ocultas = new Set(D.ocultas || []);
  // Dentre elas, as escondidas A PEDIDO de um visitante e ainda sem decisão.
  const pendentes = new Set(D.pendentes || []);
  function pintaOculta(f) {
    if (!f._el) return;
    const oc = f.el.classList.toggle('oculta', ocultas.has(f.id));
    const pend = oc && pendentes.has(f.id);
    f.el.classList.toggle('pendente', pend);
    const rotulo = f.el.querySelector('.g-oc');
    if (rotulo) rotulo.textContent = pend ? 'Oculta a pedido' : 'Oculta';
  }
  function textoOcultas() {
    if (!ocultas.size) return 'Nenhuma foto oculta';
    return ocultas.size + (ocultas.size === 1 ? ' oculta' : ' ocultas') + ' para os visitantes' +
      (pendentes.size ? ' (' + pendentes.size + ' a pedido, esperando você decidir em Pedidos)' : '');
  }

  // ---- Dados ----
  /** @typedef {{ id: string, w: number, h: number, nome: string, bytes: number, redes: { nome: string, bytes: number } | null, autor: number, cauda: string, s: number, el: HTMLAnchorElement, img: HTMLImageElement, estimada: boolean, alt: string, video: boolean, dur: number, live: { id: string, nome: string, bytes: number } | null, nova: boolean }} Foto */
  /** @type {Foto[]} */
  const fotos = [];
  // ---- Fotos novas desde a última visita (#250) ----
  // O instante da visita anterior fica só neste aparelho (localStorage, por
  // projeto e capítulo): nada vai ao servidor. Visita nova = mais de D.sessao
  // minutos desde a anterior, para recarregar a página não apagar as marcas.
  // Primeira visita: não há com o que comparar, então nada é marcado.
  const CHAVE_VISITA = 'gal-visita:' + D.slug + ':' + (D.cap || '');
  let visitaAnt = 0;
  (function () {
    const agora = Date.now();
    let p = 0;
    let u = 0;
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_VISITA) || 'null');
      if (v && typeof v.u === 'number') { u = v.u; p = typeof v.p === 'number' ? v.p : 0; }
    } catch (e) { /* sem armazenamento: sem marcas */ }
    if (u && agora - u > D.sessao * 60000) p = u;
    visitaAnt = p;
    try { localStorage.setItem(CHAVE_VISITA, JSON.stringify({ p: p, u: agora })); } catch (e) { /* idem */ }
  })();
  let rw = '';
  // As fotos passam pelo próprio site (v3.8.3): /f/<id>/<largura>. O site
  // guarda cada tamanho no cache da Cloudflare (e, com o R2, lê de lá); o
  // Google só é chamado na primeira vez. Sem WebP, o sufixo "j" pede JPEG.
  // Desde a v3.8.8 o endereço leva "k" = o álbum e a assinatura da foto, que
  // vem nos dados (as): sem ela a rota responde 404.
  const K = {};
  D.secoes.forEach(function (s) {
    const juntas = typeof s.as === 'string' ? s.as : '';
    const n = s.fotos.length ? juntas.length / s.fotos.length : 0;
    s.fotos.forEach(function (f, i) {
      const a = n >= 1 && n === Math.floor(n) ? juntas.slice(i * n, i * n + n).trim() : '';
      K[f[0]] = D.slug + (a ? '.' + a : '');
    });
  });
  // A capa dos vídeos (v6.1.7): o vídeo pede a miniatura com o sufixo "c", e
  // o servidor manda o quadro bom que o workflow escolheu (ou, sem ele ainda,
  // o primeiro quadro, como antes). Vídeo = o número na posição 9.
  const VID = {};
  D.secoes.forEach(function (s) { s.fotos.forEach(function (f) { if (typeof f[9] === 'number') VID[f[0]] = 1; }); });
  const lh3 = function (id, w) { return '/f/' + id + '/' + Math.round(w) + (rw ? '' : 'j') + (VID[id] ? 'c' : '') + '?k=' + (K[id] || D.slug); };
  // Link curto da foto (v3.8.3): #foto= com os 10 primeiros caracteres do ID
  // (o ID inteiro só se dois começarem igual). O link antigo, com o ID
  // inteiro, continua abrindo.
  const prefixos = {};
  D.secoes.forEach(function (s) { s.fotos.forEach(function (f) { const p = String(f[0]).slice(0, 10); prefixos[p] = (prefixos[p] || 0) + 1; }); });
  const codigoDe = function (id) { const p = String(id).slice(0, 10); return prefixos[p] > 1 ? id : p; };
  // O link de uma foto (v3.9.0): "<página>?foto=<código>". O servidor vê o
  // código e o cartão do WhatsApp mostra a própria foto. O #foto= antigo
  // continua abrindo.
  const FOTO_NO_LINK = (function () {
    const q = new URLSearchParams(location.search).get('foto');
    if (q && /^[A-Za-z0-9_-]+$/.test(q)) return q;
    const m = location.hash.match(/^#foto=([A-Za-z0-9_-]+)$/);
    return m ? m[1] : '';
  })();
  const semFotoNaBusca = function () {
    const q = new URLSearchParams(location.search);
    q.delete('foto');
    const s = q.toString();
    return location.pathname + (s ? '?' + s : '');
  };
  const enderecoDaFoto = function (id) { return location.pathname + '?foto=' + codigoDe(id); };
  const semExt = function (n) { return String(n || '').replace(/[.][^.]+$/, ''); };
  const LONGO_ESTIMADO = 4096;
  // O teto do visor sem ampliar (dadosSlide): a maior das AQUECE_LARGURAS.
  const LB_TETO = D.lbTeto || 2048;
  const reduz = function () {
    try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  };

  // Unidades decimais (1 MB = 1.000.000 bytes): é o que o iPhone, o Mac e o
  // Android mostram para o arquivo baixado — o número aqui tem de bater com o
  // da galeria do celular depois.
  function fmtBytes(n) {
    if (!n) return '';
    const mb = n / 1e6;
    if (mb < 1) return Math.max(1, Math.round(n / 1e3)) + ' KB';
    return mb.toLocaleString('pt-BR', { maximumFractionDigits: mb < 10 ? 1 : 0 }) + ' MB';
  }

  // ---- WebP: decide pelo que o navegador faz, não por user-agent ----
  // Primeiro o caminho síncrono: quem CODIFICA WebP num canvas também o
  // decodifica, e a grade sai no mesmo passo do script (a miniatura do LCP é
  // pedida antes). Quem não codifica (Safari antigo) cai na decodificação de
  // verdade, assíncrona, como antes.
  function webpPorCanvas() {
    try {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { return false; }
  }
  function detectaWebp(pronto) {
    if (webpPorCanvas()) { rw = '-rw'; pronto(); return; }
    const t = new Image();
    let feito = false;
    const fim = function (ok) { if (feito) return; feito = true; rw = ok ? '-rw' : ''; pronto(); };
    t.onload = function () { fim(t.width === 1); };
    t.onerror = function () { fim(false); };
    setTimeout(function () { fim(false); }, 1500);
    t.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
  }

  // ---- Grade justificada ----
  /** @type {{ sec: HTMLElement, grade: HTMLElement, lista: Foto[], }[]} */
  const grades = [];
  function monta() {
    // A fileira do servidor (#253) sai: a grade de verdade entra no lugar,
    // com as mesmas fotos e o mesmo endereço (já em cache, ou a caminho).
    const pronta = document.getElementById('g-pre');
    if (pronta) pronta.remove();
    const varias = D.secoes.length > 1;
    D.secoes.forEach(function (sec, s) {
      const secEl = document.createElement('section');
      secEl.className = 'g-sec';
      const cab = document.createElement('div');
      cab.className = 'g-sec-cab' + (varias ? '' : ' sem-titulo');
      if (varias) {
        const h2 = document.createElement('h2');
        h2.textContent = sec.nome || 'Fotos';
        cab.appendChild(h2);
      }
      secEl.appendChild(cab);
      const grade = document.createElement('div');
      grade.className = 'g-grade';
      secEl.appendChild(grade);
      main.appendChild(secEl);
      /** @type {Foto[]} */
      const lista = [];
      sec.fotos.forEach(function (f) {
        const i = fotos.length;
        // Item 1f: f[9] é o extra — número = vídeo (duração em segundos), lista
        // = Live Photo (o vídeo dele).
        const extra = f[9];
        const ehVid = typeof extra === 'number';
        const live = Array.isArray(extra) ? { id: extra[0], nome: extra[1], bytes: extra[2] } : null;
        const nova = !!(f[10] && visitaAnt && D.cr0 + f[10] * 60000 > visitaAnt);
        /** @type {Foto} */
        const foto = /** @type {Foto} */ (/** @type {unknown} */ (new FotoObj(f, s, i, ehVid, extra, live, nova)));
        fotos.push(foto);
        lista.push(foto);
      });
      grades.push({ sec: secEl, grade: grade, lista: lista });
    });
  }

  // v4.4.0: o quadradinho (o <a> com a <img>) só nasce quando a foto chega
  // perto da tela (ver enche) ou quando alguém pede f.el / f.img (visualizador,
  // folha de download). Criar os mil e tantos de uma vez na abertura custava
  // ~0,25 s no celular, e cada um ainda pesava no estilo e na pintura.
  // v4.4.0: um construtor (e não Object.create + Object.assign com um objeto
  // de passagem por foto) e o alt calculado só quando alguém pede: com 3.000
  // fotos, eram ~40 ms da abertura no celular.
  /** @this {any} */
  function FotoObj(f, s, i, ehVid, extra, live, nova) {
    this.id = f[0]; this.w = f[1]; this.h = f[2]; this.nome = f[3]; this.bytes = f[4];
    this.redes = f[5] >= 0 ? { bytes: f[5], nome: f[6] || f[3] } : null;
    this.autor = f[7] || 0; this.cauda = f[8] || ''; this.s = s; this.i = i;
    this.estimada = !(f[1] > 0 && f[2] > 0); this.video = ehVid; this.dur = ehVid ? extra : 0;
    this.live = live; this.nova = nova; this._el = null; this._img = null; this._passada = false; this._t = 0;
    this._w = 0; this._fator = 0; this._fatorAntes = 0; this._baixa = false; this._subindo = 0;
  }
  // A prévia borrada: as cores da foto no fundo do quadradinho, até a miniatura chegar
  // (src/previa-borrada.js). As primeiras vêm na página; as outras, depois da primeira tela.
  /** @type {any} */
  const Previa = /** @type {any} */ (window).fotosPrevia;
  /** @type {any[]} */
  let previas = (Previa && D.previas) || [];
  function borra(f) {
    const h = previas[f.i];
    if (h && h.length && !f._img.classList.contains('ok')) f._el.style.backgroundImage = Previa.css(h);
  }
  function buscaPrevias() {
    if (!Previa || !D.previasMais) return;
    Previa.busca(fotos.map(function (f) { return f.id; })).then(function (todas) {
      if (!todas.length) return;
      previas = todas;
      fotos.forEach(function (f) { if (f._el) borra(f); });
    }).catch(function () { /* sem elas, o fundo é o cinza */ });
  }
  const FOTO_PROTO = FotoObj.prototype;
  Object.defineProperties(FOTO_PROTO, {
    el: { get: function () { if (!this._el) criaEl(this); return this._el; } },
    img: { get: function () { if (!this._el) criaEl(this); return this._img; } },
    alt: { get: function () { return altDe(this.i, this.video); } },
  });
  function criaEl(foto) {
    const i = foto.i;
    const a = document.createElement('a');
    a.className = 'g-t' + (foto.video ? ' g-video' : '') + (foto.nova ? ' nova' : '');
    a.href = '?foto=' + codigoDe(foto.id);
    a.dataset.i = String(i);
    a.dataset.ext = extDoNome(foto.nome).toUpperCase();
    const img = document.createElement('img');
    img.alt = foto.alt;
    img.decoding = 'async';
    // Preguiçosa por padrão; a diagramação torna "eager" só o que cai na
    // primeira tela (ver dimensiona).
    img.loading = 'lazy';
    const fv = document.createElement('span');
    fv.className = 'g-fav';
    fv.setAttribute('aria-hidden', 'true');
    fv.title = 'Favoritar (tecla F)';
    a.appendChild(img);
    a.appendChild(fv);
    if (foto.video || foto.live) {
      const sel = document.createElement('span');
      sel.className = foto.video ? 'g-play' : 'g-live';
      sel.setAttribute('aria-hidden', 'true');
      sel.textContent = foto.video ? (foto.dur > 0 ? fmtDur(foto.dur) : '') : 'LIVE';
      a.appendChild(sel);
    }
    if (foto.nova) {
      const nv = document.createElement('span');
      nv.className = 'g-nova';
      nv.setAttribute('aria-hidden', 'true');
      nv.textContent = 'nova';
      a.appendChild(nv);
    }
    if (D.dono) {
      const oc = document.createElement('span');
      oc.className = 'g-oc';
      oc.textContent = 'Oculta';
      a.appendChild(oc);
    }
    foto._el = a;
    foto._img = img;
    pintaFav(foto);
    borra(foto);
    if (escolha) escolha.pinta(foto);
    if (D.dono) pintaOculta(foto);
    img.addEventListener('load', function () { carregou(foto); });
    // Miniatura que falhou (o site ou o Google recusou na rajada do
    // lançamento) tenta de novo, com espera crescente e sorteada, antes de
    // virar o quadro vazio: a falha não fica em cache, então pedir de novo
    // resolve. Sem isto, só recarregar a página trazia a foto.
    img.addEventListener('error', function () {
      // Cancelada ao esvaziar o bloco (ver esvazia): não é falha.
      if (!img.getAttribute('src')) return;
      // A maior (rede ruim) falhou: volta para a baixa, que está em cache.
      if (foto._subindo) { desceDeVolta(foto); subirDepois = performance.now() + 30000; return; }
      var n = Number(img.getAttribute('data-t') || 0);
      if (n >= D.tentativasMini) { img.classList.add('ok'); a.classList.add('sem-mini'); a.style.backgroundImage = ''; agendaFila(); return; }
      img.setAttribute('data-t', String(n + 1));
      setTimeout(function () {
        var conjunto = img.getAttribute('srcset'), unica = img.getAttribute('src');
        if (conjunto) { img.removeAttribute('srcset'); img.setAttribute('srcset', conjunto); }
        if (unica) { img.removeAttribute('src'); img.setAttribute('src', unica); }
      }, (n + 1) * 2000 + Math.random() * 2000);
    });
  }

  function proporcao(f) {
    return f.w > 0 && f.h > 0 ? Math.min(Math.max(f.w / f.h, 0.25), 5) : 1.5;
  }

  let larguraDiagramada = 0;
  // O tamanho das fotos na grade (src/navegador/grade.js): a fração da altura de sempre. No
  // celular, uma foto deitada por linha, duas, três ou cinco.
  function tamanhos() { return window.innerWidth < 700 ? [1, 0.44, 0.27, 0.165] : [1, 0.62, 0.4]; }
  let tamanho = 0;
  try { tamanho = Math.min(tamanhos().length - 1, Number(sessionStorage.getItem('galeria:tamanho')) || 0); } catch (e) { tamanho = 0; }
  function diagramaTudo() {
    const estilo = getComputedStyle(grades.length ? grades[0].grade : main);
    const W = Math.floor(main.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight));
    if (!W || W < 50) return;
    larguraDiagramada = main.clientWidth;
    const alvo = Math.round((window.innerWidth >= 1200 ? 280 : W < 520 ? 300 : W < 900 ? 260 : 240) * (tamanhos()[tamanho] || tamanhos()[tamanhos().length - 1]));
    const gap = W < 520 ? 3 : 5;
    // Onde cada linha cai na página, aproximado (o título da seção conta como
    // 48 px): decide o que é "primeira tela" na primeira diagramação.
    const pos = { y: main.getBoundingClientRect().top + window.scrollY, primeira: true };
    grades.forEach(function (g) { diagrama(g, W, alvo, gap, pos); });
  }

  // v4.4.0: a grade vira blocos de linhas com altura fixa. Só os blocos perto
  // da tela têm as miniaturas dentro (enche); os outros são caixas vazias da
  // mesma altura, então a rolagem e a barra lateral não mudam. Um vigia só,
  // olhando dezenas de blocos (não milhares de fotos), enche e esvazia.
  const ALTURA_BLOCO = 800;
  /** @type {Map<Element, {linhas: {h: number, topo: number, primeira: boolean, itens: {f: Foto, w: number}[]}[], gap: number, cheio: boolean}>} */
  const blocos = new Map();
  /** @type {WeakMap<Foto, Element>} */
  const blocoDaFoto = new WeakMap();
  const vigiaBlocos = typeof IntersectionObserver === 'function' ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) enche(e.target);
      else esvazia(e.target);
    });
  }, { rootMargin: '1000px 0px' }) : null;
  function enche(el) {
    const b = blocos.get(el);
    if (!b || b.cheio) return;
    b.cheio = true;
    cheios.add(el);
    const frag = document.createDocumentFragment();
    b.linhas.forEach(function (l) {
      const row = document.createElement('div');
      row.className = 'g-linha';
      row.style.height = l.h + 'px';
      l.itens.forEach(function (it) {
        const a = it.f.el;
        a.style.width = it.w + 'px';
        dimensiona(it.f, it.w, l.topo, l.primeira);
        row.appendChild(a);
      });
      frag.appendChild(row);
    });
    el.replaceChildren(frag);
  }
  function esvazia(el) {
    const b = blocos.get(el);
    if (!b || !b.cheio) return;
    // Quem tem o foco (teclado) ou está no visualizador fica.
    if (el.contains(document.activeElement) || vendo) return;
    b.cheio = false;
    cheios.delete(el);
    cadaFotoDoBloco(el, function (f) {
      const img = f._img;
      if (f._subindo) desceDeVolta(f);
      if (!img || img.classList.contains('ok') || f._passada) return;
      f._fator = 0;
      if (img.getAttribute('srcset')) {
        img.removeAttribute('srcset');
        img.removeAttribute('src');
        img.removeAttribute('fetchpriority');
      }
      f._passada = true;
      passadas.push(f);
      // Só as 150 mais recentes (o que o navegador já baixava sozinho antes):
      // um arremesso até o fim de 3.000 fotos não vira 500 MB de dados.
      if (passadas.length > 150) /** @type {Foto} */ (passadas.shift())._passada = false;
    });
    el.replaceChildren();
  }
  // O visualizador e o foco precisam do quadradinho no lugar (a animação de
  // abrir e fechar parte dele).
  function garanteNaGrade(f) {
    // A foto pode estar num bloco que ainda não nasceu (ver completa).
    const antes = blocoDaFoto.get(f);
    if (aCompletar.length && !(antes && antes.isConnected)) completaTudo(null);
    const el = blocoDaFoto.get(f);
    if (el) enche(el);
  }

  // v4.4.0: rolagem rápida, a tela primeiro. Fora da primeira tela da página,
  // a miniatura não pede o arquivo sozinha: um segundo vigia (margem zero)
  // sabe quais blocos estão NA tela, e só eles pedem já, com prioridade alta.
  // Os da margem do vigia grande pedem quando a tela inteira saiu do
  // esqueleto. Bloco que esvazia cancela a miniatura que ainda não chegou (o
  // navegador continuava baixando as que o dedo já tinha passado, na frente
  // das que se vê: ~3,9 s para a tela aparecer depois de rolar até o fim); ela
  // vai para "passadas" (também as que o dedo passou sem pedir), baixadas em
  // segundo plano (4 por vez, a mais perto primeiro) com a rolagem parada e a
  // tela pronta. No arremesso (acima de 6.000 px/s) nem a tela pede.
  /** @type {Set<Element>} */
  const blocosNaTela = new Set();
  /** @type {Set<Element>} */
  const cheios = new Set();
  /** @type {Foto[]} */
  const passadas = [];
  /** @type {Foto[]} */
  let emVoo = [];
  /** @type {Foto[]} */
  let subindo = [];
  let filaMarcada = 0;
  let ultimaRolagem = 0;
  const vigiaTela = vigiaBlocos ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) blocosNaTela.add(e.target);
      else blocosNaTela.delete(e.target);
    });
    agendaFila();
  }) : null;
  // Velocidade da rolagem (px/s, suavizada): no arremesso a tela de agora some
  // no próximo quadro, então não vale pedir as miniaturas dela.
  let velocidade = 0;
  let yAnt = window.scrollY;
  window.addEventListener('scroll', function () {
    const t = performance.now();
    const dt = Math.max(8, t - ultimaRolagem);
    velocidade = dt > 200 ? 0 : velocidade * 0.5 + Math.abs(window.scrollY - yAnt) / dt * 500;
    yAnt = window.scrollY;
    ultimaRolagem = t;
  }, { passive: true });
  function agendaFila() {
    if (!filaMarcada) filaMarcada = requestAnimationFrame(function () { filaMarcada = 0; anda(); });
  }
  /** @param {Element} el @param {(f: Foto) => void} fn */
  function cadaFotoDoBloco(el, fn) {
    const b = blocos.get(el);
    if (b) b.linhas.forEach(function (l) { l.itens.forEach(function (it) { fn(it.f); }); });
  }
  const pronta = function (f) { return !f._img || f._img.classList.contains('ok'); };
  function anda() {
    if (velocidade > 6000 && performance.now() - ultimaRolagem < 150) { setTimeout(agendaFila, 120); return; }
    let falta = 0;
    blocosNaTela.forEach(function (el) {
      enche(el);
      cadaFotoDoBloco(el, function (f) {
        if (!f.img.srcset) {
          f.img.loading = 'eager';
          if (!f.video) f.img.setAttribute('fetchpriority', 'high');
          f._t = performance.now();
          poeSrc(f);
        }
        if (!pronta(f)) falta++;
      });
    });
    // Rede ruim: buraco na tela vem antes de qualquer subida de resolução.
    if (falta) { subindo.slice().forEach(desceDeVolta); return; }
    cheios.forEach(function (el) {
      if (!blocosNaTela.has(el)) cadaFotoDoBloco(el, function (f) { if (!f.img.srcset) poeSrc(f); });
    });
    // As subidas e as passadas, só com o dedo parado (senão a próxima tela
    // espera por elas). As subidas (da tela) antes das passadas.
    emVoo = emVoo.filter(function (f) { return !pronta(f) && !!f.img.getAttribute('src'); });
    subindo = subindo.filter(function (f) {
      if (f._subindo && performance.now() - f._subindo > 15000) { desceDeVolta(f); subirDepois = performance.now() + 30000; }
      return !!f._subindo;
    });
    /** @type {Foto[]} */
    const aSubir = [];
    if (performance.now() >= subirDepois) {
      blocosNaTela.forEach(function (el) {
        cadaFotoDoBloco(el, function (f) { if (f._baixa && !f._subindo && pronta(f) && f._img && f._img.isConnected) aSubir.push(f); });
      });
    }
    if (!passadas.length && !aSubir.length) return;
    if (performance.now() - ultimaRolagem < 400) { setTimeout(agendaFila, 450); return; }
    while (subindo.length < (redeRuim ? 2 : 8) && aSubir.length) sobe(/** @type {Foto} */ (aSubir.shift()));
    if (subindo.length) return;
    while (emVoo.length < (redeRuim ? 2 : 4) && passadas.length) {
      const f = /** @type {Foto} */ (passadas.pop());
      if (!f._passada || f.img.srcset) continue;
      f.img.loading = 'eager';
      f.img.setAttribute('fetchpriority', 'low');
      poeSrc(f);
      emVoo.push(f);
    }
  }

  // v4.4.0: a abertura só cria os blocos das primeiras telas. O resto fica
  // num calço com a mesma altura (e o mesmo data-n), trocado pelos blocos de
  // verdade no tempo ocioso: com 3.000 fotos, criar e vigiar os ~750 blocos de
  // uma vez era a maior parte da tarefa longa de abrir no celular.
  // Safari não tem requestIdleCallback: um quadro de ~12 ms depois de 50 ms.
  const quandoOcioso = window.requestIdleCallback || function (fn) {
    return setTimeout(function () {
      const t = performance.now();
      fn({ didTimeout: false, timeRemaining: function () { return Math.max(0, 12 - (performance.now() - t)); } });
    }, 50);
  };
  /** @type {{calco: Element, resto: {linhas: any[], h: number, n: number}[], gap: number}[]} */
  let aCompletar = [];
  let ociosoMarcado = false;
  function criaBloco(d, gap) {
    const el = document.createElement('div');
    el.className = 'g-bloco';
    el.style.height = d.h + 'px';
    // Quantas fotos o bloco tem, cheio ou não (leitura de testes e depuração).
    el.dataset.n = String(d.n);
    blocos.set(el, { linhas: d.linhas, gap: gap, cheio: false });
    d.linhas.forEach(function (l) { l.itens.forEach(function (it) { blocoDaFoto.set(it.f, el); }); });
    if (vigiaBlocos) vigiaBlocos.observe(el);
    if (vigiaTela) vigiaTela.observe(el);
    return el;
  }
  // Põe os blocos de verdade antes do calço, que encolhe na mesma medida (a
  // página não muda de altura). Sem prazo, vai até o fim (garanteNaGrade).
  /** @param {IdleDeadline | null} prazo */
  function completa(p, prazo) {
    if (!p.calco.isConnected) { p.resto = []; return; }
    const frag = document.createDocumentFragment();
    let h = 0, n = 0;
    // Pelo menos um por vez: o ocioso que vence pelo timeout chega sem tempo.
    while (p.resto.length && (!prazo || !n || prazo.timeRemaining() > 3)) {
      const d = p.resto.shift();
      frag.appendChild(criaBloco(d, p.gap));
      h += d.h;
      n += d.n;
    }
    p.calco.before(frag);
    if (!p.resto.length) { p.calco.remove(); return; }
    p.calco.style.height = (parseFloat(p.calco.style.height) - h) + 'px';
    p.calco.dataset.n = String(Number(p.calco.dataset.n) - n);
  }
  /** @param {IdleDeadline | null} prazo */
  function completaTudo(prazo) {
    let feito = false;
    while (aCompletar.length && (!prazo || !feito || prazo.timeRemaining() > 3)) {
      feito = true;
      completa(aCompletar[0], prazo);
      if (!aCompletar[0].resto.length) aCompletar.shift();
    }
    if (aCompletar.length) agendaResto();
  }
  function agendaResto() {
    if (ociosoMarcado) return;
    ociosoMarcado = true;
    quandoOcioso(function (prazo) { ociosoMarcado = false; completaTudo(prazo); }, { timeout: 1500 });
  }

  function diagrama(g, W, alvo, gap, pos) {
    if (pos && D.secoes.length > 1) pos.y += 48;
    g.grade.querySelectorAll('.g-bloco').forEach(function (el) {
      if (vigiaBlocos) vigiaBlocos.unobserve(el);
      if (vigiaTela) vigiaTela.unobserve(el);
      blocosNaTela.delete(el);
      cheios.delete(el);
      blocos.delete(el);
    });
    aCompletar = aCompletar.filter(function (p) { return !g.grade.contains(p.calco); });
    const mostradas = visiveisDe(g);
    g.sec.hidden = !mostradas.length;
    if (!mostradas.length) { g.grade.replaceChildren(); return; }
    /** @type {{h: number, topo: number, primeira: boolean, itens: {f: Foto, w: number}[]}[]} */
    let linhasBloco = [];
    let alturaBloco = 0;
    let nBloco = 0;
    /** @type {{linhas: any[], h: number, n: number}[]} */
    const descr = [];
    const fechaBloco = function () {
      if (!linhasBloco.length) return;
      descr.push({ linhas: linhasBloco, h: alturaBloco, n: nBloco });
      linhasBloco = [];
      alturaBloco = 0;
      nBloco = 0;
    };
    let linha = [];
    let soma = 0;
    const fecha = function (ultima) {
      const livre = W - gap * (linha.length - 1);
      let h = livre / soma;
      const naoEstica = ultima && h > alvo * 1.15;
      if (naoEstica) h = alvo;
      h = Math.max(40, Math.floor(h));
      let usado = 0;
      const itens = linha.map(function (f, k) {
        let w = Math.floor(proporcao(f) * h);
        if (k === linha.length - 1 && !naoEstica) w = Math.max(20, livre - usado);
        usado += w;
        return { f: f, w: w };
      });
      linhasBloco.push({ h: h, topo: pos ? pos.y : Infinity, primeira: !!pos && pos.primeira, itens: itens });
      alturaBloco += h + gap;
      nBloco += itens.length;
      if (pos) { pos.y += h + gap; pos.primeira = false; }
      if (alturaBloco >= ALTURA_BLOCO) fechaBloco();
      linha = [];
      soma = 0;
    };
    mostradas.forEach(function (f) {
      linha.push(f);
      soma += proporcao(f);
      if (soma * alvo + gap * (linha.length - 1) >= W) fecha(false);
    });
    if (linha.length) fecha(true);
    fechaBloco();
    // Já: os blocos até duas telas abaixo da atual (o vigia olha 1.000 px além).
    const ate = window.scrollY + window.innerHeight * 2 + 1000;
    let k = 0;
    while (k < descr.length && (k === 0 || descr[k].linhas[0].topo < ate)) k++;
    const frag = document.createDocumentFragment();
    /** @type {Element[]} */
    const novos = [];
    for (let j = 0; j < k; j++) { const el = criaBloco(descr[j], gap); frag.appendChild(el); novos.push(el); }
    if (k < descr.length) {
      const resto = descr.slice(k);
      const calco = document.createElement('div');
      calco.className = 'g-bloco';
      calco.style.height = resto.reduce(function (s, d) { return s + d.h; }, 0) + 'px';
      calco.dataset.n = String(resto.reduce(function (s, d) { return s + d.n; }, 0));
      frag.appendChild(calco);
      aCompletar.push({ calco: calco, resto: resto, gap: gap });
      agendaResto();
    }
    g.grade.replaceChildren(frag);
    // O que cai na primeira tela enche já (sem esperar o vigia): é o LCP.
    novos.forEach(function (el) {
      const b = blocos.get(el);
      if (!vigiaBlocos || (b && b.linhas[0].topo < window.scrollY + window.innerHeight * 1.25)) enche(el);
    });
  }

  // A miniatura pede ao Google a menor largura que cobre o quadradinho em
  // pixels físicos: o navegador escolhe pelo srcset + sizes.
  // Teto de densidade das miniaturas (MINIATURA_DPR_TETO, config.js): o
  // "sizes" encolhe pelo fator do degrau do DPR, e o navegador escolhe a
  // miniatura como se a tela fosse no máximo 2×. A escada vem do servidor
  // (D.dpr) para ser a MESMA da pré-carga do LCP.
  // v4.4.0: qualidade máxima que a tela permite, sempre; o teto só volta se
  // o aparelho travar (ficaLeve): tarefas longas seguidas ou miniaturas da
  // tela demorando. Vale para as próximas miniaturas; as já baixadas ficam.
  const fatorLeve = (function () {
    const dpr = window.devicePixelRatio || 1;
    const escada = DX.dpr || [];
    for (let i = 0; i < escada.length; i++) if (dpr >= escada[i][0]) return escada[i][1];
    return 1;
  })();
  let fatorDpr = 1;
  /** @param {string} motivo */
  function ficaLeve(motivo) {
    if (main.dataset.leve || fatorLeve === 1) return;
    main.dataset.leve = motivo;
    if (!redeRuim) fatorDpr = fatorLeve;
  }
  // v4.4.0: rede MUITO ruim (2G, ou 3 das últimas 6 miniaturas da tela
  // levando mais de 6 s). A tela aparece primeiro: as próximas miniaturas
  // pedem 1 pixel físico por pixel da tela (fatorMinimo), e só depois, com a
  // tela inteira pronta e o dedo parado, as da tela sobem para a densidade de
  // antes (cheia, ou a do modo leve), 2 por vez. A foto baixa continua à vista
  // enquanto a maior chega (o navegador só troca quando ela termina). Buraco
  // na tela cancela as subidas em voo. Subida que leva mais de 8 s (ou falha)
  // pausa as subidas por 30 s; 3 subidas seguidas em menos de 1,5 s tiram a
  // página do modo (a rede melhorou).
  const fatorMinimo = (function () {
    const dpr = window.devicePixelRatio || 1;
    return dpr > 1 ? Math.round(1e4 / dpr) / 1e4 : 1;
  })();
  let redeRuim = false;
  let subirDepois = 0;
  let subidasRapidas = 0;
  /** @param {string} motivo */
  function entraRedeRuim(motivo) {
    if (redeRuim) return;
    redeRuim = true;
    main.dataset.rede = motivo;
    fatorDpr = Math.min(fatorDpr, fatorMinimo);
    subidasRapidas = 0;
  }
  function saiDaRedeRuim() {
    if (!redeRuim) return;
    redeRuim = false;
    delete main.dataset.rede;
    fatorDpr = main.dataset.leve ? fatorLeve : 1;
  }
  const fatorSubida = function () { return main.dataset.leve ? fatorLeve : 1; };
  // Rolando rápido numa rede que não dá conta da densidade cheia, a miniatura nova
  // entra leve, para a tela não ficar cinza, e sobe quando o dedo para. Com a rede
  // boa entra cheia sempre. 1,25 pixel por pixel da tela: cai nas larguras que já
  // estão no R2 (AQUECE_LARGURAS).
  const fatorCorrida = Math.min(1, 1.25 / (window.devicePixelRatio || 1));
  /** Quanto levaram as últimas miniaturas cheias, em ms. @type {number[]} */
  const demoras = [];
  /** @param {number} ms */
  function mediuCheia(ms) {
    demoras.push(ms);
    if (demoras.length > 6) demoras.shift();
  }
  function correndo() {
    if (redeRuim || velocidade < 400 || performance.now() - ultimaRolagem > 150 || demoras.length < 3) return false;
    return demoras.slice().sort(function (a, b) { return a - b; })[demoras.length >> 1] > 350;
  }
  // Largura que o navegador escolhe no srcset da grade para um fator.
  /** @param {Foto} f @param {number} k */
  const larguraNaGrade = function (f, k) {
    const precisa = f._w * k * (window.devicePixelRatio || 1);
    for (let i = 0; i < D.grade.length; i++) if (D.grade[i] >= precisa) return D.grade[i];
    return D.grade[D.grade.length - 1];
  };
  /** @param {Foto} f */
  function sobe(f) {
    f._baixa = false;
    const alvo = fatorSubida();
    if (larguraNaGrade(f, alvo) <= larguraNaGrade(f, f._fator)) return;
    f._fatorAntes = f._fator;
    f._fator = alvo;
    f._subindo = performance.now();
    subindo.push(f);
    f.img.sizes = tamanhoNaGrade(f);
  }
  // Volta para a baixa (já em cache): o navegador larga o pedido da maior.
  /** @param {Foto} f */
  function desceDeVolta(f) {
    if (!f._subindo) return;
    f._subindo = 0;
    f._fator = f._fatorAntes;
    f._baixa = true;
    subindo = subindo.filter(function (x) { return x !== f; });
    f.img.sizes = tamanhoNaGrade(f);
  }
  /** @param {number} ms */
  function mediuSubida(ms) {
    mediuCheia(ms);
    if (ms > 8000) { subirDepois = performance.now() + 30000; subidasRapidas = 0; return; }
    subidasRapidas = ms < 1500 ? subidasRapidas + 1 : 0;
    if (subidasRapidas >= 3 && main.dataset.rede === 'medida') saiDaRedeRuim();
  }
  const conexao = /** @type {any} */ (navigator).connection;
  const conexaoRuim = function () { return !!conexao && /^(slow-)?2g$/.test(String(conexao.effectiveType || '')); };
  if (conexaoRuim()) entraRedeRuim('conexao');
  if (conexao && conexao.addEventListener) {
    conexao.addEventListener('change', function () {
      if (conexaoRuim()) entraRedeRuim('conexao');
      else if (main.dataset.rede === 'conexao') { saiDaRedeRuim(); agendaFila(); }
    });
  }
  // Travando (1): três tarefas longas (150 ms ou mais) em 10 s, depois da
  // abertura. Só no Chrome/Android: o Safari não tem "longtask".
  try {
    /** @type {number[]} */
    const longas = [];
    new PerformanceObserver(function (l) {
      l.getEntries().forEach(function (e) {
        if (e.startTime < 4000 || e.duration < 150) return;
        longas.push(e.startTime);
        while (longas[0] < e.startTime - 10000) longas.shift();
        if (longas.length >= 3) ficaLeve('cpu');
      });
    }).observe({ type: 'longtask' });
  } catch (e) { /* sem longtask */ }
  // Travando (2): das últimas 6 miniaturas pedidas para a tela, 4 levaram
  // mais de 2,5 s (rede que não dá conta da densidade cheia).
  /** @type {boolean[]} */
  const lentas = [];
  /** @type {boolean[]} */
  const lentissimas = [];
  /** @param {Foto} f */
  function mediuTela(f) {
    if (!f._t) return;
    const ms = performance.now() - f._t;
    if (!f._baixa) mediuCheia(ms);
    lentas.push(ms > 2500);
    lentissimas.push(ms > 6000);
    f._t = 0;
    if (lentas.length > 6) lentas.shift();
    if (lentissimas.length > 6) lentissimas.shift();
    if (lentissimas.filter(Boolean).length >= 3) entraRedeRuim('medida');
    else if (lentas.filter(Boolean).length >= 4) ficaLeve('rede');
  }
  function dimensiona(f, w, topo, primeiraLinha) {
    if (!f.img.srcset) {
      // Só na primeira vez (antes do src): o que cai na primeira tela baixa já,
      // e a primeira linha — onde está a maior foto da tela, o LCP — vai na
      // frente das outras. O resto espera chegar perto (loading=lazy), sem
      // disputar a banda com o que se vê.
      // Vídeo (v3.8.1): o Google demora para gerar a miniatura de vídeo
      // grande; ela vem depois das fotos e nunca segura a primeira tela.
      const perto = topo < window.innerHeight * 1.25;
      if (f.video) f.img.setAttribute('fetchpriority', 'low');
      else {
        if (perto) f.img.loading = 'eager';
        if (primeiraLinha) f.img.setAttribute('fetchpriority', 'high');
      }
      // v3.9.4: só a primeira tela ganha o srcset já. O resto ganha quando
      // chega perto (ver poeSrc): montar as ~13 URLs de cada uma das mil e
      // tantas miniaturas na abertura travava o celular por meio segundo.
      // v4.4.0: o bloco só enche perto da tela, então o srcset entra já
      // no topo da página; no resto, quem decide a ordem é a fila (anda).
      if (perto) f._t = performance.now();
      if (perto || !vigiaTela) poeSrc(f);
      else agendaFila();
    }
    f._w = w;
    f.img.sizes = tamanhoNaGrade(f);
  }
  // O fator fica na foto quando ela pede o arquivo: mudar de modo vale para
  // as próximas, e a grade se refazendo não troca a que já veio.
  /** @param {Foto} f */
  function tamanhoNaGrade(f) {
    const k = f._fator || fatorDpr;
    return (k === 1 ? f._w : Math.round(f._w * k * 100) / 100) + 'px';
  }
  function poeSrc(f) {
    if (f.img.srcset) return;
    f._passada = false;
    f._fator = correndo() ? Math.min(fatorDpr, fatorCorrida) : fatorDpr;
    f._baixa = f._fator < fatorSubida();
    if (f._w) f.img.sizes = tamanhoNaGrade(f);
    f.img.srcset = D.grade.map(function (x) { return lh3(f.id, x) + ' ' + x + 'w'; }).join(', ');
    f.img.src = lh3(f.id, 400);
  }

  let reflow = 0;
  function agendaDiagrama() {
    if (reflow) return;
    reflow = requestAnimationFrame(function () {
      reflow = 0;
      // Girar o aparelho muda a altura de tudo: a foto do alto da tela fica
      // onde estava, em vez de a rolagem cair noutro ponto do álbum.
      const girou = larguraDiagramada && main.clientWidth !== larguraDiagramada && main.getBoundingClientRect().top < 0;
      const f = girou ? vistas.find(function (x) { return x.el && x.el.isConnected && x.el.getBoundingClientRect().bottom > 80; }) : null;
      const antes = f ? f.el.getBoundingClientRect().top : 0;
      diagramaTudo();
      if (!f) return;
      garanteNaGrade(f);
      window.scrollBy({ top: f.el.getBoundingClientRect().top - antes, behavior: 'instant' });
    });
  }

  function carregou(f) {
    f.img.classList.add('ok');
    // O borrão sai depois de a foto aparecer por cima dele (ver .g-t img).
    if (f.el.style.backgroundImage) setTimeout(function () { f.el.style.backgroundImage = ''; }, 260);
    // Uma medida por vídeo; o bloco pode ser refeito (esvazia), a marca volta.
    if (f.video) { if (f._luz === undefined) f._luz = ehEscura(f.img); if (f._luz) f.el.classList.add('g-escura'); }
    if (f._subindo) {
      const ms = performance.now() - f._subindo;
      f._subindo = 0;
      subindo = subindo.filter(function (x) { return x !== f; });
      mediuSubida(ms);
    }
    mediuTela(f);
    agendaFila();
    // Sem dimensões no Drive (alguns HEIC/RAW): a miniatura dá a proporção, e a
    // grade se refaz uma vez. O tamanho real fica estimado até o visualizador.
    if (f.estimada && f.img.naturalWidth && !f.w) {
      const k = LONGO_ESTIMADO / Math.max(f.img.naturalWidth, f.img.naturalHeight);
      f.w = Math.round(f.img.naturalWidth * k);
      f.h = Math.round(f.img.naturalHeight * k);
      agendaDiagrama();
    }
  }

  // A miniatura de vídeo é o 1º quadro, e muito vídeo começa preto. Reduz a
  // imagem a 8×8 e olha o brilho: quase tudo perto do preto = sem conteúdo.
  // A miniatura vem do próprio site (/f/), então o canvas pode ler os pixels;
  // se não puder (navegador que bloqueia), fica como está.
  let telaLuz = null;
  function ehEscura(img) {
    try {
      if (!telaLuz) { telaLuz = document.createElement('canvas'); telaLuz.width = telaLuz.height = 8; }
      const cx = telaLuz.getContext('2d', { willReadFrequently: true });
      if (!cx || !img.naturalWidth) return false;
      cx.drawImage(img, 0, 0, 8, 8);
      const px = cx.getImageData(0, 0, 8, 8).data;
      let soma = 0, max = 0;
      for (let k = 0; k < px.length; k += 4) {
        const y = 0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2];
        soma += y; if (y > max) max = y;
      }
      return soma / 64 < 14 && max < 40;
    } catch (_) { return false; }
  }

  // ---- Favoritas ----
  // O Safari, e todo navegador do iPhone, apaga o que o site guardou depois de 7 dias de
  // uso sem ninguém abrir o site: as favoritas sumiam caladas (6.36.0). GestureEvent só
  // existe nesse motor. Instalado na Tela de Início, o site tem a contagem dele.
  const SOMEM_EM_7 = 'GestureEvent' in window && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
  // Ficam só neste aparelho (localStorage), e a página tem de funcionar com o
  // armazenamento bloqueado. Até a 4.1 havia também a "seleção" (✓), uma
  // segunda marca que confundia; na 4.4.0 ela se juntou às favoritas: o
  // coração é a única marca, e as favoritas se baixam e se compartilham.
  const CHAVE_SEL_ANTIGA = 'galeria:sel:' + D.slug;
  // Uma lista por álbum, com as de TODOS os eventos: nada sai dela só por não
  // estar nesta página (outro evento, listagem que veio pela metade, foto
  // oculta por um tempo). Quem conta e mostra é que filtra.
  const CHAVE_FAV = 'galeria:fav:' + D.slug;
  // Teto de folga (uns 200 KB). Cheia, recusa a nova: nunca descarta uma antiga.
  const MAX_FAV = 5000;
  const FAV_CHEIA = 'Limite de ' + MAX_FAV + ' favoritas neste álbum';
  /** null: não deu para ler (diferente de lista vazia). */
  function leSalvo(chave) {
    try {
      const salvo = JSON.parse(localStorage.getItem(chave) || '[]');
      if (Array.isArray(salvo)) return new Set(salvo.map(String));
    } catch (e) { /* armazenamento indisponível: vale só nesta visita */ }
    return null;
  }
  function leLista(chave) { return leSalvo(chave) || new Set(); }
  function gravaLista(chave, conjunto) {
    try { localStorage.setItem(chave, JSON.stringify(Array.from(conjunto))); return true; } catch (e) { return false; }
  }
  /** @type {Set<string>} */
  const fav = leLista(CHAVE_FAV);
  // A seleção antiga (até a 4.1) vira favorita uma vez, e a chave sai.
  (function () {
    const antiga = leLista(CHAVE_SEL_ANTIGA);
    if (!antiga.size) return;
    antiga.forEach(function (id) { fav.add(id); });
    gravaLista(CHAVE_FAV, fav);
    try { localStorage.removeItem(CHAVE_SEL_ANTIGA); } catch (e) { /* sem armazenamento */ }
  })();
  let filtroFav = false;
  let filtroNovas = false;
  // Seleção que chegou por link (#sel=id.id.id, #213): a galeria abre só com
  // essas fotos. Vive no fragmento — não vai ao servidor nem é gravada.
  /** @type {Set<string> | null} */
  let filtroLink = null;
  const MAX_LINK = 300;
  let vendo = false;
  /** A escolha de várias fotos (src/navegador/selecao.js), depois de buscada. @type {any} */
  let escolha = null;
  const chips = document.getElementById('g-chips');
  const cab = document.getElementById('g-topo-cab');
  /** @type {HTMLButtonElement[]} */
  let chipsSec = [];
  /** @type {HTMLButtonElement | null} */
  let chipFav = null;

  /** As fotos na ordem em que aparecem agora (todas, ou só as favoritas). */
  let vistas = fotos;

  // Filtro por fotógrafo (-1 = todos): combina com as favoritas e com o link.
  let filtroAutor = -1;
  // Filtro por tipo (6.1.6): '' = tudo, 'foto' ou 'video'. Live Photo é foto.
  let filtroTipo = '';
  // Filtro por ano (v3.7.2): quando TODAS as seções da página são anos ("2026",
  // "2025 - Final"), as etiquetas do topo filtram em vez de rolar até a seção.
  let filtroSec = -1;
  // O ano de cada seção vem do servidor (do caminho: "2024 / Dia 1" é 2024);
  // o filtro é por ano, juntando as seções do mesmo ano (v3.8.2).
  const anosSec = D.secoes.map(function (sec, i) { const m = /^(19|20)[0-9][0-9](?![0-9])/.exec(String(sec.nome || '').trim()); return String(DX.secoes[i].ano || (m ? m[0] : '')); });
  const anosLista = anosSec.filter(function (a, i) { return a && anosSec.indexOf(a) === i; });
  const secoesSaoAnos = D.secoes.length > 1 && anosSec.every(Boolean) && anosLista.length > 1;
  // O ano escolhido fica lembrado neste aparelho (v3.8.3): voltar ao evento
  // reabre no mesmo ano. Quem chega por link de foto (?foto=) vê tudo.
  const CHAVE_ANO = 'gal-ano:' + D.slug + ':' + D.cap;
  function anoLembrado() {
    if (!secoesSaoAnos || FOTO_NO_LINK) return -1;
    try { return anosLista.indexOf(localStorage.getItem(CHAVE_ANO) || ''); } catch (e) { return -1; }
  }
  filtroSec = anoLembrado();
  function filtroAtivo() {
    const a = filtroAutor;
    const sc = filtroSec;
    const t = filtroTipo;
    const l = filtroLink;
    const base = l ? function (f) { return l.has(f.id); } : (filtroFav || filtroNovas) ? function (f) { return (!filtroFav || fav.has(f.id)) && (!filtroNovas || f.nova); } : null;
    if (a < 0 && sc < 0 && !t) return base;
    return function (f) { return (a < 0 || f.autor === a) && (sc < 0 || anosSec[f.s] === anosLista[sc]) && (!t || f.video === (t === 'video')) && (!base || base(f)); };
  }
  function visiveisDe(g) {
    const fn = filtroAtivo();
    return fn ? g.lista.filter(fn) : g.lista;
  }
  function recalculaVistas() {
    const fn = filtroAtivo();
    vistas = fn ? fotos.filter(fn) : fotos;
    mostraSemResultado(fotos.length > 0 && !vistas.length);
    if (escolha) escolha.confere();
  }
  // Filtros que não se cruzam ("2025" + um fotógrafo de 2026): sem isto, página em branco.
  /** @type {HTMLElement | null} */
  let semResultado = null;
  function mostraSemResultado(sim) {
    if (!semResultado) {
      if (!sim) return;
      semResultado = document.createElement('div');
      semResultado.className = 'g-vazio';
      const p = document.createElement('p');
      p.setAttribute('role', 'status');
      p.textContent = 'Nenhuma foto com estes filtros.';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'g-btn';
      b.dataset.acao = 'limpa-filtros';
      b.textContent = 'Limpar filtros';
      semResultado.appendChild(p);
      semResultado.appendChild(b);
      main.parentNode.insertBefore(semResultado, main);
    }
    semResultado.hidden = !sim;
  }
  function limpaFiltros() {
    filtroAutor = -1;
    filtroTipo = '';
    filtroSec = -1;
    filtroNovas = false;
    filtroFav = false;
    document.body.classList.remove('g-so-fav');
    if (!filtroLink) { try { localStorage.removeItem(CHAVE_ANO); } catch (e) { /* sem armazenamento */ } }
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
  }
  // Outra aba pode ter mexido: relê antes de mudar, para não gravar por cima.
  // Se a última gravação falhou, o que vale é a memória.
  let favSoMemoria = false;
  function releFav() {
    const salvo = favSoMemoria ? null : leSalvo(CHAVE_FAV);
    if (!salvo) return;
    fav.clear();
    salvo.forEach(function (id) { fav.add(id); });
  }
  function salvaFav() { favSoMemoria = !gravaLista(CHAVE_FAV, fav); }
  /** @returns {boolean} false se a lista está cheia */
  function guardaFav(id) {
    if (!fav.has(id) && fav.size >= MAX_FAV) return false;
    fav.add(id);
    return true;
  }
  function pintaFav(f) {
    if (!f._el) return;
    const gosto = fav.has(f.id);
    f.el.classList.toggle('fav', gosto);
    // O coração é só visual (aria-hidden): o leitor de tela ouve o estado no nome.
    f.el.setAttribute('aria-label', (f.video ? 'Vídeo ' : f.live ? 'Live Photo ' : 'Foto ') + semExt(f.nome) + (f.video && f.dur > 0 ? ', ' + fmtDur(f.dur) : '') + (f.nova ? ', nova' : '') + (gosto ? ', favorita' : '') + (escolha && escolha.tem(f) ? ', escolhida' : ''));
  }

  /** @returns {boolean} se a foto ficou favorita */
  function alternaFav(f) {
    // O que vale é o que a pessoa vê no coração, mesmo que outra aba já tenha mudado.
    const era = fav.has(f.id);
    releFav();
    let cheia = false;
    if (era) fav.delete(f.id); else cheia = !guardaFav(f.id);
    if (!cheia) salvaFav();
    fotos.forEach(pintaFav);
    atualizaChips();
    avisa(cheia ? FAV_CHEIA : era ? 'Removida das favoritas' : SOMEM_EM_7 ? 'Favorita guardada por 7 dias, só neste aparelho' : 'Favorita guardada, só neste aparelho');
    // Com o visualizador aberto a lista não muda debaixo dele: refaz ao fechar.
    if (filtroFav && !vendo) {
      if (!favoritas().length) ligaFiltroFav(false);
      else { recalculaVistas(); agendaDiagrama(); }
    }
    return !era && !cheia;
  }
  /** Favorita várias de uma vez; se todas já eram, tira todas. */
  function favoritaVarias(lista) {
    releFav();
    const tira = lista.every(function (f) { return fav.has(f.id); });
    let n = 0;
    lista.forEach(function (f) { if (tira) fav.delete(f.id); if (tira || guardaFav(f.id)) n++; });
    salvaFav();
    fotos.forEach(pintaFav);
    atualizaChips();
    avisa(n < lista.length ? FAV_CHEIA : n + (tira ? (n === 1 ? ' removida das favoritas' : ' removidas das favoritas') : (n === 1 ? ' favorita guardada' : ' favoritas guardadas') + (SOMEM_EM_7 ? ' por 7 dias' : '') + ', só neste aparelho'));
    if (!filtroFav) return;
    if (!favoritas().length) ligaFiltroFav(false);
    else { recalculaVistas(); agendaDiagrama(); }
  }
  // ---- Seleção por link (#213) ----
  // As favoritas viram um link com os ids no fragmento: quem abre vê só elas.
  // Num álbum de família ou privado o link não fura nada — o servidor segue
  // pedindo o passe do portão para abrir a galeria.
  function linkDasFavoritas() {
    const ids = fotos.filter(function (f) { return fav.has(f.id); }).map(function (f) { return f.id; });
    return { url: location.origin + location.pathname + '#sel=' + ids.slice(0, MAX_LINK).join('.'), n: Math.min(ids.length, MAX_LINK), cortou: ids.length > MAX_LINK };
  }
  function compartilhaFavoritas() {
    const l = linkDasFavoritas();
    if (!l.n) { avisa('Marque fotos com o coração primeiro'); return; }
    const aviso = l.cortou ? 'Link com as primeiras ' + MAX_LINK + ' favoritas copiado' : 'Link com ' + l.n + (l.n === 1 ? ' foto copiado' : ' fotos copiado');
    const h1 = document.getElementById('g-h1');
    const titulo = (h1 ? (h1.textContent || '') : document.title) + ' — minha seleção';
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      // O corte é avisado depois: a folha do sistema cobriria o aviso.
      navigator.share({ title: titulo, url: l.url }).then(function () { if (l.cortou) avisa('O link levou só as primeiras ' + MAX_LINK + ' favoritas'); }).catch(function () {});
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(l.url).then(function () { avisa(aviso); }, function () { avisa(l.url); });
    } else {
      avisa(l.url);
    }
  }
  /** Lê #sel= do endereço. Devolve quantas fotos do link existem aqui. */
  function leSelecaoDoLink() {
    const m = location.hash.match(/^#sel=([A-Za-z0-9_.-]+)$/);
    if (!m) return -1;
    const pedidas = m[1].split('.').filter(function (id) { return /^[A-Za-z0-9_-]{10,200}$/.test(id); }).slice(0, MAX_LINK);
    const aqui = new Set(pedidas.filter(function (id) { return fotos.some(function (f) { return f.id === id; }); }));
    if (!aqui.size) return 0;
    filtroLink = aqui;
    // O ano lembrado esconderia fotos do link (e no modo link não há como soltá-lo).
    filtroSec = -1;
    document.body.classList.add('g-so-link');
    recalculaVistas();
    return aqui.size;
  }
  function saiDoLink() {
    filtroLink = null;
    filtroSec = anoLembrado();
    document.body.classList.remove('g-so-link');
    history.replaceState(history.state, '', location.pathname + location.search);
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
  }
  /** Guarda as fotos do link nas favoritas deste aparelho. */
  function guardaDoLink() {
    if (!filtroLink) return;
    let novas = 0;
    let cheia = false;
    releFav();
    filtroLink.forEach(function (id) { if (!fav.has(id)) { if (guardaFav(id)) novas++; else cheia = true; } });
    salvaFav();
    fotos.forEach(pintaFav);
    montaChips();
    avisa(cheia ? FAV_CHEIA : novas ? novas + (novas === 1 ? ' foto guardada nas favoritas' : ' fotos guardadas nas favoritas') : 'Já estavam nas suas favoritas');
  }

  function ligaFiltroAutor(k) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-autor';
    filtroAutor = k === filtroAutor ? -1 : k;
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-autor"][aria-pressed="true"]') || chips.querySelector('[data-acao="filtro-autor"]') : null;
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  function ligaFiltroTipo(t) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-tipo';
    filtroTipo = t === filtroTipo ? '' : t;
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-tipo"][data-tipo="' + t + '"]') : null;
      if (alvo) /** @type {HTMLElement} */ (alvo).focus({ preventScroll: true });
    }
  }

  function ligaFiltroSec(k) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-sec';
    filtroSec = k === filtroSec ? -1 : k;
    try { if (filtroSec >= 0) localStorage.setItem(CHAVE_ANO, anosLista[filtroSec]); else localStorage.removeItem(CHAVE_ANO); } catch (e) { /* idem */ }
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-sec"][aria-pressed="true"]') || chips.querySelector('[data-acao="filtro-sec"]') : null;
      if (alvo) /** @type {HTMLElement} */ (alvo).focus({ preventScroll: true });
    }
  }

  function ligaFiltroNovas(liga) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-novas';
    filtroNovas = liga;
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-novas"]') : null;
      if (alvo) /** @type {HTMLElement} */ (alvo).focus({ preventScroll: true });
    }
  }

  function ligaFiltroFav(liga) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-fav';
    filtroFav = liga;
    recalculaVistas();
    document.body.classList.toggle('g-so-fav', liga);
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco && chipFav) chipFav.focus({ preventScroll: true });
  }

  // ---- Faixa de chips: seções (com a contagem) e favoritas ----
  // --recua: quanto o cabeçalho sobe ao rolar. No celular os botões caem para
  // baixo do título, e só eles (e os filtros) ficam; lado a lado, o título fica.
  // Celular deitado, ou zoom alto no computador: não sobra altura, sobe inteiro.
  // Decidido aqui, e não num @media com position:static: ao girar, o Chrome do
  // Android segura o elemento do alto da tela, que é este cabeçalho, e solto ele
  // levava a página de volta ao começo do álbum.
  // --topo: a altura que continua presa, para as seções pararem abaixo dela.
  function medeTopo() {
    if (!cab) return;
    const y0 = cab.getBoundingClientRect().top;
    const h1 = document.getElementById('g-h1');
    const acoes = /** @type {HTMLElement | null} */ (cab.querySelector('.g-acoes'));
    const t = h1 ? h1.getBoundingClientRect() : null;
    const a = acoes && acoes.offsetHeight ? acoes.getBoundingClientRect() : null;
    const fica = !t ? y0 : !a ? t.top : a.top >= t.bottom ? a.top : Math.min(a.top, t.top);
    const recua = window.innerHeight <= 480 ? cab.offsetHeight : Math.max(0, Math.round(fica - y0) - 8);
    document.documentElement.style.setProperty('--recua', recua + 'px');
    document.documentElement.style.setProperty('--topo', (cab.offsetHeight - recua) + 'px');
  }
  function botaoChip(nome, n) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-chip';
    b.appendChild(document.createTextNode(nome));
    const c = document.createElement('small');
    c.textContent = String(n);
    b.appendChild(c);
    return b;
  }
  /** Os fotógrafos com foto na página — só aparecem quando há mais de um. */
  function autoresDaPagina() {
    const n = {};
    fotos.forEach(function (f) { n[f.autor] = (n[f.autor] || 0) + 1; });
    const pos = function (k) { const i = (D.ordemAutores || []).indexOf(k); return i < 0 ? 1000 + k : i; };
    return Object.keys(n).map(Number).sort(function (a, b) { return pos(a) - pos(b); }).map(function (k) { return { k: k, n: n[k] }; });
  }
  function chipsAutores() {
    const l = autoresDaPagina();
    if (l.length < 2 || !chips) return;
    const grupo = document.createElement('span');
    grupo.className = 'g-chips-grupo';
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', 'Fotógrafo');
    const todos = botaoChip('Todos', fotos.length);
    todos.dataset.acao = 'filtro-autor';
    todos.dataset.aut = '-1';
    todos.setAttribute('aria-pressed', String(filtroAutor < 0));
    grupo.appendChild(todos);
    l.forEach(function (a) {
      const b = botaoChip(D.autores[a.k] || 'Fotos', a.n);
      b.dataset.acao = 'filtro-autor';
      b.dataset.aut = String(a.k);
      b.setAttribute('aria-pressed', String(filtroAutor === a.k));
      grupo.appendChild(b);
    });
    chips.appendChild(grupo);
  }
  /** Fotos / Vídeos: só quando a página tem os dois tipos. */
  function chipsTipo() {
    if (!chips) return;
    const nv = fotos.filter(function (f) { return f.video; }).length;
    if (!nv || nv === fotos.length) return;
    const grupo = document.createElement('span');
    grupo.className = 'g-chips-grupo';
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', 'Tipo');
    [['foto', 'Fotos', fotos.length - nv], ['video', 'Vídeos', nv]].forEach(function (x) {
      const b = botaoChip(String(x[1]), Number(x[2]));
      b.dataset.acao = 'filtro-tipo';
      b.dataset.tipo = String(x[0]);
      b.setAttribute('aria-pressed', String(filtroTipo === x[0]));
      grupo.appendChild(b);
    });
    chips.appendChild(grupo);
  }
  /** @type {HTMLElement | null} */
  let notaFav = null;
  function mostraNotaFav(sim) {
    if (!notaFav) {
      if (!sim) return;
      notaFav = document.createElement('p');
      notaFav.className = 'g-nota-fav';
      notaFav.textContent = 'Neste navegador, as favoritas somem se você passar 7 dias sem abrir o site. Para não perder, toque em Compartilhar e mande o link para você.';
      main.parentNode.insertBefore(notaFav, main);
    }
    notaFav.hidden = !sim;
  }
  function montaChips() {
    if (!chips) return;
    mostraNotaFav(SOMEM_EM_7 && filtroFav && !filtroLink && favoritas().length > 0);
    chips.replaceChildren();
    chipsSec = [];
    if (filtroLink) {
      const b = botaoChip('Seleção recebida', filtroLink.size);
      b.dataset.acao = 'sai-link';
      b.setAttribute('aria-pressed', 'true');
      b.title = 'Toque para ver todas as fotos';
      chips.appendChild(b);
      const g = document.createElement('button');
      g.type = 'button';
      g.className = 'g-chip';
      g.dataset.acao = 'guarda-link';
      g.textContent = 'Guardar nas minhas favoritas';
      chips.appendChild(g);
      chipsAutores();
      chipFav = null;
      chips.hidden = false;
      medeTopo();
      return;
    }
    if (secoesSaoAnos) {
      const grupo = document.createElement('span');
      grupo.className = 'g-chips-grupo g-chips-anos';
      grupo.setAttribute('role', 'group');
      grupo.setAttribute('aria-label', 'Ano');
      const todos = botaoChip('Todos os anos', fotos.length);
      todos.dataset.acao = 'filtro-sec';
      todos.dataset.sec = '-1';
      todos.setAttribute('aria-pressed', String(filtroSec < 0));
      grupo.appendChild(todos);
      anosLista.forEach(function (ano, k) {
        const n = D.secoes.reduce(function (t, sec, i) { return t + (anosSec[i] === ano ? sec.fotos.length : 0); }, 0);
        const b = botaoChip(ano, n);
        b.dataset.acao = 'filtro-sec';
        b.dataset.sec = String(k);
        b.setAttribute('aria-pressed', String(filtroSec === k));
        grupo.appendChild(b);
      });
      chips.appendChild(grupo);
    } else if (D.secoes.length > 1 && !filtroFav && !filtroNovas) {
      D.secoes.forEach(function (sec, k) {
        const n = grades[k] ? visiveisDe(grades[k]).length : sec.fotos.length;
        const b = botaoChip(sec.nome || 'Fotos', n);
        // Seção que o filtro esvaziou: o chip levava a lugar nenhum. Escondido
        // e não pulado: a posição em chipsSec é o número da seção.
        b.hidden = !n;
        b.dataset.acao = 'ir-sec';
        b.dataset.sec = String(k);
        chips.appendChild(b);
        chipsSec.push(b);
      });
      (chipsSec.find(function (b) { return !b.hidden; }) || chipsSec[0]).setAttribute('aria-current', 'true');
    }
    chipsAutores();
    chipsTipo();
    const nNovas = fotos.filter(function (f) { return f.nova; }).length;
    if (nNovas) {
      const bn = botaoChip('Só as novas', nNovas);
      bn.dataset.acao = 'filtro-novas';
      bn.setAttribute('aria-pressed', String(filtroNovas));
      bn.title = 'Fotos que chegaram depois da sua última visita';
      chips.appendChild(bn);
    }
    chipFav = null;
    const nFav = favoritas().length;
    if (nFav || filtroFav) {
      const b = botaoChip('Favoritas', nFav);
      b.dataset.acao = 'filtro-fav';
      b.setAttribute('aria-pressed', String(filtroFav));
      b.title = 'Fica só neste aparelho';
      chips.appendChild(b);
      chipFav = b;
      // Com o filtro ligado, o que se faz com elas: baixar (o que era o
      // "Baixar" da seleção) e mandar o link.
      if (filtroFav && nFav) {
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'g-chip g-chip-prim';
        d.dataset.acao = 'baixar-fav';
        d.textContent = 'Baixar';
        chips.appendChild(d);
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'g-chip';
        c.dataset.acao = 'compartilhar-fav';
        c.title = 'Um link que abre a galeria só com estas fotos';
        c.textContent = 'Compartilhar';
        chips.appendChild(c);
        if (favoritas().filter(function (f) { return !f.video; }).length >= VIDEO_MIN && typeof HTMLDialogElement === 'function') {
          const v = document.createElement('button');
          v.type = 'button';
          v.className = 'g-chip';
          v.dataset.acao = 'video-fav';
          v.title = 'Os melhores momentos num vídeo vertical, para os stories';
          v.textContent = 'Fazer um vídeo';
          chips.appendChild(v);
        }
      }
    }
    chips.hidden = !chips.childElementCount;
    medeTopo();
    marcaAtiva();
  }
  function atualizaChips() {
    if (!chips) return;
    if (filtroLink) return;
    const total = favoritas().length;
    if (!!chipFav !== !!(total || filtroFav)) { montaChips(); return; }
    const n = chipFav ? chipFav.querySelector('small') : null;
    if (n) n.textContent = String(total);
  }
  const secVisiveis = new Set();
  function marcaAtiva() {
    if (!chipsSec.length) return;
    let ativa = -1;
    grades.forEach(function (g, k) { if (ativa < 0 && secVisiveis.has(g.sec)) ativa = k; });
    if (ativa < 0) return;
    chipsSec.forEach(function (b, k) {
      if (k === ativa) { b.setAttribute('aria-current', 'true'); centraChip(b); } else b.removeAttribute('aria-current');
    });
  }
  function centraChip(b) {
    if (!chips || chips.scrollWidth <= chips.clientWidth) return;
    const esq = b.getBoundingClientRect().left - chips.getBoundingClientRect().left + chips.scrollLeft;
    chips.scrollTo({ left: esq - (chips.clientWidth - b.offsetWidth) / 2, behavior: reduz() ? 'auto' : 'smooth' });
  }
  function observaSecoes() {
    if (typeof IntersectionObserver !== 'function') return;
    // Uma faixa estreita a 35% da altura da tela: a seção que a cruza é a atual.
    const io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) secVisiveis.add(e.target); else secVisiveis.delete(e.target); });
      marcaAtiva();
    }, { rootMargin: '-35% 0px -60% 0px' });
    grades.forEach(function (g) { io.observe(g.sec); });
  }
  function irParaSecao(k) {
    const g = grades[k];
    if (!g) return;
    g.sec.scrollIntoView({ behavior: reduz() ? 'auto' : 'smooth', block: 'start' });
    chipsSec.forEach(function (b, n) { if (n === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }

  // ---- Voltar ao topo ----
  const botaoTopo = document.getElementById('g-topo');
  let rolagem = 0;
  function atualizaTopo() {
    rolagem = 0;
    if (botaoTopo) botaoTopo.classList.toggle('on', window.scrollY > window.innerHeight * 2);
  }
  window.addEventListener('scroll', function () {
    if (!rolagem) rolagem = requestAnimationFrame(atualizaTopo);
  }, { passive: true });

  // ---- Visualizador (PhotoSwipe) ----
  /** @type {any} */
  let lightbox = null;
  /** @type {Promise<any> | null} */
  let carregandoLb = null;

  // ---- Vídeo no visualizador: player estilo reels (v4.4.0) ----
  // Um <video> comum servido pela própria origem (/galeria/.../video/<id>,
  // com Range): ocupa o slide, começa a tocar MUDO quando o slide fica ativo,
  // toque pausa/continua (ícone grande que some), botão de som redondo (a
  // escolha vale para a sessão), barra fina arrastável e o tempo que falta.
  // O src só entra no primeiro play: os slides vizinhos pré-carregados mostram
  // o pôster (a miniatura lh3 de sempre) sem baixar nada do vídeo.
  // Se o <video> falhar (formato que o navegador não toca, erro do Google),
  // o slide cai no player do Drive, como antes: fachada + iframe no toque.
  const ID_DRIVE_RE = /^[A-Za-z0-9_-]{10,200}$/;
  let somLigado = false;
  try { somLigado = sessionStorage.getItem('g-som') === '1'; } catch (e) { /* sem storage: mudo */ }
  // A versão leve do vídeo (src/video-leve.js): 720p em tela estreita ou rede
  // lenta, 1080p no resto. Sem ela, o servidor entrega o original.
  function qualidadeDoVideo() {
    return redeLenta() || Math.min(window.innerWidth, window.innerHeight) < 700 ? '720' : '1080';
  }
  function urlVideo(f) {
    return '/galeria/' + encodeURIComponent(D.slug) + (D.cap ? '/' + encodeURIComponent(D.cap) : '') + '/video/' + f.id + '?q=' + qualidadeDoVideo();
  }
  function mostraFachada(box, f) {
    if (box.gPlayer) { box.gPlayer.destroi(); box.gPlayer = null; }
    box.replaceChildren();
    box.classList.remove('sem-mini', 'g-reel');
    const img = document.createElement('img');
    img.alt = f.alt;
    img.decoding = 'async';
    img.addEventListener('error', function () { img.remove(); box.classList.add('sem-mini'); });
    img.src = lh3(f.id, 1280);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-vid-play';
    b.setAttribute('aria-label', 'Tocar o vídeo ' + semExt(f.nome));
    b.addEventListener('click', function (ev) { ev.stopPropagation(); tocaNoDrive(box, f); });
    box.appendChild(img);
    box.appendChild(b);
    if (f.dur > 0) {
      const d = document.createElement('span');
      d.className = 'g-vid-dur';
      d.textContent = fmtDur(f.dur);
      box.appendChild(d);
    }
  }
  function tocaNoDrive(box, f) {
    if (D.semDrive) {
      const p = document.createElement('p');
      p.className = 'g-vid-erro';
      p.textContent = 'Este vídeo não abre neste navegador. Tente baixar.';
      box.replaceChildren(p);
      return;
    }
    if (!ID_DRIVE_RE.test(f.id)) return;
    const fr = document.createElement('iframe');
    fr.src = 'https://drive.google.com/file/d/' + f.id + '/preview';
    fr.title = 'Vídeo ' + semExt(f.nome);
    fr.allow = 'fullscreen';
    fr.allowFullscreen = true;
    fr.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(fr);
    fr.focus();
  }
  // Os controles não deixam o PhotoSwipe começar um arrasto (troca de slide)
  // nem tratar o toque como "mostrar/esconder a barra".
  function isolaDoPswp(el) {
    ['pointerdown', 'pointerup', 'mousedown', 'touchstart'].forEach(function (t) {
      el.addEventListener(t, function (ev) { ev.stopPropagation(); });
    });
  }
  function montaPlayer(box, f) {
    box.replaceChildren();
    box.classList.add('g-reel');
    const v = document.createElement('video');
    v.className = 'g-vid-tela';
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.muted = !somLigado;
    v.loop = true;
    v.preload = 'none';
    v.poster = lh3(f.id, 1280);
    v.setAttribute('aria-label', 'Vídeo ' + semExt(f.nome));
    v.disableRemotePlayback = true;
    const ico = document.createElement('span');
    ico.className = 'g-vid-ico';
    ico.setAttribute('aria-hidden', 'true');
    const som = document.createElement('button');
    som.type = 'button';
    som.className = 'g-vid-som';
    const barra = document.createElement('div');
    barra.className = 'g-vid-barra';
    barra.tabIndex = 0;
    barra.setAttribute('role', 'slider');
    barra.setAttribute('aria-label', 'Posição do vídeo');
    barra.setAttribute('aria-valuemin', '0');
    const prog = document.createElement('span');
    prog.className = 'g-vid-prog';
    barra.appendChild(prog);
    const resta = document.createElement('span');
    resta.className = 'g-vid-resta';
    resta.setAttribute('aria-hidden', 'true');
    box.append(v, ico, som, barra, resta);
    isolaDoPswp(som);
    isolaDoPswp(barra);

    let ativo = false;
    let caiu = false;
    const dur = function () { return isFinite(v.duration) && v.duration > 0 ? v.duration : (f.dur || 0); };
    function pintaSom() {
      som.classList.toggle('mudo', v.muted);
      som.setAttribute('aria-pressed', v.muted ? 'false' : 'true');
      som.setAttribute('aria-label', v.muted ? 'Ligar o som' : 'Desligar o som');
    }
    function pintaTempo() {
      const d = dur();
      const t = Math.min(v.currentTime || 0, d || 0);
      prog.style.transform = 'scaleX(' + (d ? t / d : 0) + ')';
      resta.textContent = d ? '-' + fmtDur(d - t) : '';
      barra.setAttribute('aria-valuemax', String(Math.round(d)));
      barra.setAttribute('aria-valuenow', String(Math.round(t)));
      barra.setAttribute('aria-valuetext', fmtDur(t) + ' de ' + fmtDur(d));
    }
    function pintaPausa() { box.classList.toggle('pausado', v.paused); }
    function toca() {
      if (caiu) return;
      if (!v.getAttribute('src')) { v.preload = 'auto'; v.src = urlVideo(f); }
      const p = v.play();
      // Autoplay com som bloqueado (o navegador exige um toque): tenta mudo.
      if (p && p.catch) {
        p.catch(function (err) {
          if (err && err.name === 'NotAllowedError' && !v.muted) { v.muted = true; pintaSom(); v.play().catch(function () { pintaPausa(); }); } else pintaPausa();
        });
      }
    }
    function pausa() { if (!v.paused) v.pause(); }
    function alterna(ev) {
      if (v.paused) toca(); else pausa();
      box.classList.remove('pisca');
      if (!reduz()) { void box.offsetWidth; box.classList.add('pisca'); }
      if (ev) ev.preventDefault();
    }
    function cai() {
      if (caiu) return;
      caiu = true;
      const aindaAtivo = ativo;
      mostraFachada(box, f);
      // O player do Drive só entra num toque (sem autoplay de terceiro).
      if (aindaAtivo) { const b = box.querySelector('.g-vid-play'); if (b) b.focus({ preventScroll: true }); }
    }
    v.addEventListener('error', cai);
    v.addEventListener('play', pintaPausa);
    v.addEventListener('pause', pintaPausa);
    v.addEventListener('waiting', function () { box.classList.add('espera'); });
    ['playing', 'canplay', 'seeked'].forEach(function (t) { v.addEventListener(t, function () { box.classList.remove('espera'); }); });
    v.addEventListener('timeupdate', pintaTempo);
    v.addEventListener('loadedmetadata', pintaTempo);
    v.addEventListener('volumechange', pintaSom);

    // Mouse: o clique nativo no vídeo (o PhotoSwipe não trata clique fora de
    // .pswp__img). Toque: o tapAction (tratado em preparaLightbox), para não
    // alternar duas vezes. Arrasto de mais de 10 px não é clique.
    let ini = null;
    v.addEventListener('pointerdown', function (ev) { ini = { x: ev.clientX, y: ev.clientY, mouse: ev.pointerType === 'mouse' }; });
    v.addEventListener('click', function (ev) {
      const s = ini;
      ini = null;
      if (!s || !s.mouse) return;
      if (Math.abs(ev.clientX - s.x) > 10 || Math.abs(ev.clientY - s.y) > 10) return;
      alterna(ev);
    });

    som.addEventListener('click', function (ev) {
      ev.stopPropagation();
      v.muted = !v.muted;
      somLigado = !v.muted;
      try { sessionStorage.setItem('g-som', somLigado ? '1' : '0'); } catch (e) { /* sem storage */ }
      if (v.paused && ativo) toca();
    });

    function vaiPara(clientX) {
      const r = barra.getBoundingClientRect();
      const d = dur();
      if (!d || !r.width) return;
      const x = Math.min(Math.max(clientX - r.left, 0), r.width);
      v.currentTime = (x / r.width) * d;
      pintaTempo();
    }
    let arrastando = false;
    barra.addEventListener('pointerdown', function (ev) {
      arrastando = true;
      box.classList.add('arrasta');
      try { barra.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura */ }
      vaiPara(ev.clientX);
    });
    barra.addEventListener('pointermove', function (ev) { if (arrastando) vaiPara(ev.clientX); });
    const solta = function () { arrastando = false; box.classList.remove('arrasta'); };
    barra.addEventListener('pointerup', solta);
    barra.addEventListener('pointercancel', solta);
    barra.addEventListener('click', function (ev) { ev.stopPropagation(); });
    // Teclado na barra: setas andam 5 s, Home/End vão às pontas. As teclas
    // não sobem para o PhotoSwipe (que trocaria de slide com as setas).
    barra.addEventListener('keydown', function (ev) {
      const d = dur();
      let alvo = null;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') alvo = v.currentTime + 5;
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') alvo = v.currentTime - 5;
      else if (ev.key === 'Home') alvo = 0;
      else if (ev.key === 'End') alvo = d;
      if (alvo === null || !d) return;
      ev.preventDefault();
      ev.stopPropagation();
      v.currentTime = Math.min(Math.max(alvo, 0), d);
      pintaTempo();
    });

    pintaSom();
    pintaTempo();
    pintaPausa();
    return {
      ativa: function () { ativo = true; toca(); },
      desativa: function () { ativo = false; pausa(); },
      alterna: alterna,
      contem: function (el) { return !!el && (el === v || el === box || (box.contains(el) && !som.contains(el) && !barra.contains(el))); },
      destroi: function () {
        ativo = false;
        pausa();
        v.removeAttribute('src');
        try { v.load(); } catch (e) { /* já solto */ }
      },
    };
  }
  function montaVideo(f) {
    const box = document.createElement('div');
    box.className = 'pswp__content g-vid';
    if (typeof HTMLVideoElement === 'undefined' || !ID_DRIVE_RE.test(f.id)) mostraFachada(box, f);
    else box.gPlayer = montaPlayer(box, f);
    return box;
  }
  // O player do slide atual (ou null).
  function playerAtual() {
    const pswp = lightbox && lightbox.pswp;
    const c = pswp && pswp.currSlide && pswp.currSlide.content;
    return c && c.element && c.element.gPlayer ? c.element.gPlayer : null;
  }

  // O quadro de espera do slide: a miniatura da grade quando ela já carregou
  // (está no cache); se a grade ainda não chegou nessa foto (carga preguiçosa;
  // currentSrc vazio ou o GIF), a mesma URL de 400 px que a grade pediria,
  // pequena e já aquecida no R2. Sem isso o slide ficava cinza até a foto.
  /** @param {Foto} f */
  function miniaturaDe(f) {
    const s = f.img.currentSrc;
    return s && s.indexOf('data:') !== 0 ? s : lh3(f.id, 400);
  }

  function dadosSlide(f) {
    if (f.video) {
      return {
        type: 'video',
        width: f.w || 1280,
        height: f.h || 720,
        msrc: f.img.currentSrc || undefined,
        alt: f.alt,
        element: f.el,
        foto: f,
      };
    }
    const maior = f.w || LONGO_ESTIMADO;
    const larguras = D.larguras.filter(function (x) { return x < maior; });
    larguras.push(maior);
    /** @param {number[]} ls */
    const conjunto = function (ls) { return ls.map(function (x) { return lh3(f.id, x) + ' ' + x + 'w'; }).join(', '); };
    // Rede muito ruim (v4.4.0): a foto abre com 1 pixel físico por pixel da
    // tela e sobe para a resolução cheia quando assenta (sobeNoVisualizador).
    if (redeRuim) {
      const teto = larguras.find(function (x) { return x >= window.innerWidth; }) || maior;
      const baixas = larguras.filter(function (x) { return x <= teto; });
      return {
        src: lh3(f.id, teto),
        srcset: conjunto(baixas),
        gCheio: baixas.length < larguras.length ? conjunto(larguras) : '',
        gAte: teto,
        width: f.w || LONGO_ESTIMADO,
        height: f.h || Math.round(LONGO_ESTIMADO / 1.5),
        msrc: miniaturaDe(f),
        alt: f.alt,
        element: f.el,
      };
    }
    // Passar as fotos rápido (02/12/2026): o visor abre nas larguras que o
    // indexador já deixou no R2 (até LB_TETO, ver AQUECE_LARGURAS), que saem
    // em ~50 ms; acima disso cada foto ia ao Google na primeira vez (0,7 a
    // 2 s) e aparecia borrada até chegar. Parada na tela, ela sobe para o que a
    // tela mostra (agendaSubidaLb); ampliada, até o original.
    const leves = larguras.filter(function (x) { return x <= LB_TETO; });
    if (!leves.length) leves.push(larguras[0]);
    return {
      src: lh3(f.id, Math.min(maior, 1600)),
      srcset: conjunto(leves),
      gCheio: leves.length < larguras.length ? conjunto(larguras) : '',
      gAte: leves[leves.length - 1],
      gRapido: true,
      width: f.w || LONGO_ESTIMADO,
      height: f.h || Math.round(LONGO_ESTIMADO / 1.5),
      msrc: miniaturaDe(f),
      alt: f.alt,
      element: f.el,
    };
  }

  const ICONE_BAIXAR = '${iconeNoVisor('download')}';
  const ICONE_CAPA = '${iconeNoVisor('image')}';
  const ICONE_BAIXAR_SVG = '${icone('download')}';
  const ICONE_CORACAO_PSWP = '${iconeNoVisor('heart')}';
  const ICONE_COMPARTILHAR = '${iconeNoVisor('share')}';
  const ICONE_OCULTAR = '${iconeNoVisor('eyeOff')}';

  // ---- Voltar fecha a camada de cima, como num app ----
  // O visualizador e a folha de download empilham UMA entrada cada no
  // histórico. O "voltar" — botão do Android, gesto do iPhone, tecla do
  // navegador — fecha só a camada de cima, em vez de sair da galeria. Com
  // replaceState puro, o voltar com uma foto aberta levava de volta ao painel.
  // O ouvinte do popstate mora no fim, depois da folha existir.
  function noTopo(marca) {
    return !!(history.state && history.state.g === marca);
  }
  // 02/12/2026 (dono: "quando baixo, fica na pqp da galeria"): o voltar que
  // fecha a camada (o nosso history.back() ou o do usuário) fazia o navegador
  // RESTAURAR a rolagem de quando ela abriu, por cima de onde a galeria tinha
  // ido (a foto que se via, a grade que cresceu). Com a camada aberta a
  // rolagem é nossa ("manual"); na galeria sem camada volta ao "auto" (o
  // recarregar continua voltando ao mesmo ponto).
  function empilha(estado, url) {
    acertaEndereco();
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    history.pushState(estado, '', url || location.href);
  }
  // O endereço acompanha a foto aberta quando ela assenta, e não a cada troca (6.35.4):
  // o Safari lança erro a partir de 100 trocas de endereço em 10 s, e o Chrome ignora as
  // que passam de 200. Com a seta apertada são 30 por segundo. O erro saía no meio da
  // troca de foto, e o contador, a estrela e o endereço paravam na foto errada.
  let enderecoEm = 0;
  function acertaEndereco() {
    clearTimeout(enderecoEm);
    const p = lightbox && lightbox.pswp, f = p && vistas[p.currIndex];
    if (!f || !noTopo('foto')) return;
    try { history.replaceState(history.state, '', enderecoDaFoto(f.id)); } catch (e) { /* no limite: a próxima foto acerta */ }
  }

  // O CSS do visualizador, antes do <style> da página: a mesma ordem de
  // cascata de quando ele vinha no <head> (as regras .pswp da página vencem).
  function carregaCssLb() {
    return new Promise(function (pronto) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = D.css;
      l.addEventListener('load', function () { pronto(true); });
      l.addEventListener('error', function () { pronto(false); });
      document.head.insertBefore(l, document.head.querySelector('style'));
    });
  }

  // Slide de vídeo: sem zoom: a lupa some (classe na raiz do PhotoSwipe).
  function marcaTipoDoSlide() {
    const pswp = lightbox && lightbox.pswp;
    if (!pswp || !pswp.element) return;
    const f = vistas[pswp.currIndex];
    pswp.element.classList.toggle('g-eh-video', !!(f && f.video));
  }

  // A subida da foto aberta: o srcset cheio no lugar do de abertura. O
  // PhotoSwipe já pôs o "sizes" da largura exibida, então o navegador pede a
  // que a tela precisa e troca só quando ela chega.
  /** @param {any} c */
  function sobeNoVisualizador(c) {
    const d = c && c.data;
    const el = c && c.element;
    if (!d || !d.gCheio || !el) return;
    // A maior não veio (o Google recusa rajada): volta a que estava à vista, e fica
    // nela. Sem isto o PhotoSwipe trocava a foto por "A foto não carregou".
    const antes = d.srcset;
    const erroDoVisor = el.onerror;
    el.onerror = function () { el.onerror = erroDoVisor; d.srcset = antes; el.srcset = antes; };
    d.srcset = d.gCheio;
    d.gCheio = '';
    el.srcset = d.srcset;
    subida.larga();
  }
  // Só sobe a foto parada na tela: as vizinhas seguem leves, e passar rápido não
  // espera o Google (src/ui/subida.js).
  const subida = subidaDeFoto();
  /** @param {any} c */
  function agendaSubidaLb(c) {
    subida.larga();
    if (!c || !c.data || !c.data.gCheio) return;
    const naTela = function () {
      const pswp = lightbox && lightbox.pswp;
      return !!(pswp && pswp.currSlide && pswp.currSlide.content === c);
    };
    subida.agenda(function (maior) {
      const el = c.element;
      if (!naTela() || !el || !c.data.gCheio) return false;
      // Já cobre a tela (no celular, quase sempre): a maior fica para o zoom.
      if (parseFloat(el.sizes) * (window.devicePixelRatio || 1) <= c.data.gAte) return false;
      // Rede lenta, economia de dados ou aparelho travando: só ao ampliar.
      if (c.data.gRapido && (redeLenta() || main.dataset.leve)) return false;
      maior.sizes = el.sizes;
      maior.srcset = c.data.gCheio;
      return true;
    }, function () { if (naTela()) sobeNoVisualizador(c); });
  }
  /** @type {Foto | null} */
  let focoAoSair = null;
  function preparaLightbox() {
    if (carregandoLb) return carregandoLb;
    const urlLb = D.lightbox;
    const urlCore = D.core;
    carregandoLb = Promise.all([import(urlLb), carregaCssLb()]).then(function (r) {
      const PhotoSwipeLightbox = r[0].default;
      lightbox = new PhotoSwipeLightbox({
        dataSource: [],
        pswpModule: function () { return import(urlCore); },
        bgOpacity: 1,
        wheelToZoom: true,
        preload: [2, 6],
        showHideAnimationType: 'zoom',
        // O foco volta pelo 'close' abaixo (na foto ATUAL, sem rolar). O
        // padrão devolvia à miniatura que abriu o visor, sem preventScroll: o
        // navegador rolava a galeria de volta até ela depois de ver outras.
        returnFocus: false,
        ${Object.entries(botoesDoVisor()).map(([k, v]) => `${k}: '${v}',`).join('\n        ')}
        closeTitle: 'Fechar (Esc)',
        zoomTitle: 'Ampliar (Z)',
        arrowPrevTitle: 'Anterior',
        arrowNextTitle: 'Próxima',
        errorMsg: 'A foto não carregou.',
        indexIndicatorSep: ' de ',
        // O dono tem um botão a mais (ocultar). Em celular estreito, a lupa
        // sai para a barra caber sem espremer o contador: ali o zoom é a
        // pinça (o toque duplo favorita).
        zoom: !(D.dono && toqueEstreito()),
      });
      lightbox.addFilter('numItems', function () { return vistas.length; });
      lightbox.addFilter('itemData', function (_d, index) { return dadosSlide(vistas[index]); });
      // Quadro de espera em TODOS os slides (o padrão do PhotoSwipe só dá o
      // msrc ao primeiro): quem passa rápido vê a miniatura em vez de cinza.
      lightbox.addFilter('placeholderSrc', function (src, content) {
        return src || (content && content.data && content.data.msrc) || false;
      });
      // Slide de vídeo: a fachada no lugar do <img> (e, ao sair do slide, o
      // player some e ela volta).
      lightbox.on('contentLoad', function (e) {
        const dados = e.content.data;
        if (dados && dados.type === 'video' && dados.foto) {
          e.preventDefault();
          e.content.element = montaVideo(dados.foto);
        }
      });
      // Slide ativo toca; ao sair, pausa (o player do Drive, se entrou, some
      // e a fachada volta). Ao destruir o slide, o vídeo solta a conexão.
      lightbox.on('contentActivate', function (e) {
        const el = e.content.element;
        if (el && el.gPlayer) el.gPlayer.ativa();
      });
      lightbox.on('contentDeactivate', function (e) {
        const dados = e.content.data;
        const el = e.content.element;
        if (el && el.gPlayer) el.gPlayer.desativa();
        else if (dados && dados.type === 'video' && dados.foto && el && el.querySelector('iframe')) mostraFachada(el, dados.foto);
      });
      lightbox.on('contentDestroy', function (e) {
        const el = e.content.element;
        if (el && el.gPlayer) { el.gPlayer.destroi(); el.gPlayer = null; }
      });
      // Toque duplo (celular) e clique duplo (computador) = favoritar
      // (01/12/2026), como nas redes: só GUARDA, nunca tira (tirar é o
      // coração da barra ou F), e um coração salta no ponto. O zoom fica na
      // pinça, na roda do mouse, na lupa e no clique simples do computador.
      lightbox.on('doubleTapAction', function (e) {
        e.preventDefault();
        curteAqui(e.point);
      });
      // Clique simples espera um instante para ver se vem o segundo: só então
      // amplia (ou fecha a foto que não amplia), como o 'zoom-or-close' padrão.
      let cliqueEspera = 0;
      lightbox.on('imageClickAction', function (e) {
        e.preventDefault();
        const pt = e.point ? { x: e.point.x, y: e.point.y } : null;
        if (cliqueEspera) { clearTimeout(cliqueEspera); cliqueEspera = 0; curteAqui(pt); return; }
        cliqueEspera = setTimeout(function () {
          cliqueEspera = 0;
          const p = lightbox && lightbox.pswp;
          if (!p) return;
          const sl = p.currSlide;
          if (sl && sl.isZoomable()) sl.toggleZoom(pt || undefined); else p.close();
        }, 260);
      });
      // Toque no vídeo = pausa/continua (no lugar de esconder a barra).
      lightbox.on('tapAction', function (e) {
        const p = playerAtual();
        const alvo = e.originalEvent && e.originalEvent.target;
        if (p && p.contem(alvo)) { e.preventDefault(); p.alterna(); }
      });
      // Espaço pausa/continua o vídeo do slide (fora de um botão focado).
      lightbox.on('keydown', function (e) {
        const ev = e.originalEvent;
        if (ev && (ev.key === 'p' || ev.key === 'P') && vistas.length > 1) { telaCheia(); comDl(function (d) { d.apresenta(lightbox.pswp); }); return; }
        const p = playerAtual();
        if (!p || !ev || (ev.key !== ' ' && ev.key !== 'k')) return;
        const foco = document.activeElement;
        if (foco && (foco.tagName === 'BUTTON' || foco.getAttribute('role') === 'slider')) return;
        e.preventDefault();
        ev.preventDefault();
        p.alterna();
      });
      lightbox.on('uiRegister', registraUi);
      // Link direto para a foto aberta (?foto=código, v3.9.0): copiar a barra de endereço
      // e mandar para alguém (ou abrir noutra aba) cai na mesma foto. Abrir
      // EMPILHA uma entrada (o "voltar" fecha a foto — ver o popstate acima);
      // trocar de foto só reescreve a entrada, senão o voltar andaria foto
      // por foto.
      lightbox.on('afterInit', function () {
        // Fechar (×, Esc, Voltar) durante a animação de abertura: o PhotoSwipe ignora
        // o pedido, e era preciso repetir. Aqui ele espera a abertura acabar.
        const p = lightbox.pswp;
        const fecha = p.close.bind(p);
        p.close = function () { if (p.opener.isOpening) p.on('openingAnimationEnd', fecha); else fecha(); };
        vendo = true;
        document.body.classList.add('g-vendo');
        const f = vistas[lightbox.pswp.currIndex];
        if (f) empilha({ g: 'foto' }, enderecoDaFoto(f.id));
        marcaTipoDoSlide();
      });
      lightbox.on('destroy', function () {
        vendo = false;
        document.body.classList.remove('g-vendo');
        // Favorita tirada com a foto aberta: a grade filtrada se refaz agora.
        if (filtroFav) {
          if (!favoritas().length) ligaFiltroFav(false);
          else { recalculaVistas(); agendaDiagrama(); }
        }
      });
      lightbox.on('loadComplete', function (e) {
        if (e.slide && e.slide.isActive) agendaSubidaLb(e.content);
      });
      // Ampliou: a cheia na hora (quem amplia quer o detalhe).
      lightbox.on('zoomPanUpdate', function (e) {
        const sl = e.slide;
        if (sl && sl.content && sl.content.data && sl.content.data.gCheio && sl.currZoomLevel > sl.zoomLevels.initial * 1.01) sobeNoVisualizador(sl.content);
      });
      lightbox.on('change', function () {
        if (dl) dl.soltaUmToque();
        subida.larga();
        const atual = lightbox.pswp.currSlide && lightbox.pswp.currSlide.content;
        if (atual && atual.element && atual.element.complete && atual.element.naturalWidth > 0) agendaSubidaLb(atual);
        const f = vistas[lightbox.pswp.currIndex];
        if (f) garanteNaGrade(f);
        clearTimeout(enderecoEm);
        enderecoEm = setTimeout(acertaEndereco, 200);
        marcaTipoDoSlide();
      });
      lightbox.on('close', function () {
        if (dl) dl.soltaUmToque();
        subida.larga();
        const p = playerAtual();
        if (p) p.desativa();
        clearTimeout(enderecoEm);
        // Fechou pela interface (×, Esc, arrastar): tira a entrada que a
        // abertura pôs. Fechou pelo voltar: ela já saiu.
        if (noTopo('foto')) history.back();
        const f = lightbox.pswp ? vistas[lightbox.pswp.currIndex] : null;
        if (f) {
          garanteNaGrade(f);
          // A galeria volta onde está a foto que se via (a animação de fechar
          // encolhe até ela): o 'close' vem antes de o visor medir a miniatura.
          const r = f.el.getBoundingClientRect();
          if (r.bottom < 0 || r.top > innerHeight) f.el.scrollIntoView({ block: 'center', behavior: 'instant' });
          focoAoSair = f;
        }
      });
      // O foco vai no 'destroy': no 'close' o visor ainda prende o foco
      // (trapFocus) e o puxava de volta, e ele acabava no <body>.
      lightbox.on('openingAnimationEnd', function () {
        const show = showPedido;
        showPedido = false;
        comDl(function (d) { if (show) d.apresenta(lightbox.pswp); else d.mostraDicaBaixar(lightbox.pswp); });
      });
      lightbox.on('destroy', function () {
        const f = focoAoSair;
        focoAoSair = null;
        if (f && f.el.isConnected) f.el.focus({ preventScroll: true });
      });
      lightbox.init();
      return lightbox;
    });
    return carregandoLb;
  }

  /** @type {() => void} */
  let sincronizaFavUi = function () {};
  /** @type {() => void} */
  let sincronizaOcultaUi = function () {};

  // ---- Ocultar dos visitantes (só o dono) ----
  // Uma foto por vez, gravada no servidor na hora: o visitante deixa de
  // receber a foto na lista e o download dela vira 404. A foto segue no Drive.
  let ocultando = false;
  function alternaOculta(f) {
    if (ocultando) return;
    ocultando = true;
    const querOculta = !ocultas.has(f.id);
    fetch('/api/galeria/ocultar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: D.slug, cap: D.cap, foto: f.id, oculta: querOculta }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('Erro ' + r.status));
        return j;
      });
    }).then(function (j) {
      ocultas.clear();
      (j.ocultas || []).forEach(function (id) { ocultas.add(id); });
      pendentes.clear();
      (j.pendentes || []).forEach(function (id) { pendentes.add(id); });
      fotos.forEach(pintaOculta);
      const n = document.getElementById('g-n-ocultas');
      if (n) n.textContent = textoOcultas();
      sincronizaOcultaUi();
      const outras = Array.isArray(j.aindaEm) && j.aindaEm.length ? '. A mesma foto segue em: ' + j.aindaEm.join(', ') + '.' : '';
      avisa(querOculta ? 'Oculta para os visitantes (some para todos em até 2 min)' + outras : 'Visível de novo para os visitantes');
    }).catch(function (e) {
      avisa(e && e.message ? e.message : 'Não deu para gravar. Tente de novo.');
    }).then(function () { ocultando = false; });
  }
  /** Favorita a foto aberta pelo toque duplo e mostra o coração no ponto. */
  function curteAqui(pt) {
    const p = lightbox && lightbox.pswp;
    if (!p) return;
    const f = vistas[p.currIndex];
    if (!f) return;
    if (!fav.has(f.id)) {
      const entrou = alternaFav(f);
      sincronizaFavUi();
      if (!entrou) return;
    }
    if (reduz() || !p.element) return;
    const c = document.createElement('span');
    c.className = 'g-pop';
    c.setAttribute('aria-hidden', 'true');
    c.innerHTML = '${icone('heart', { cheio: true })}';
    c.style.left = (pt ? pt.x : innerWidth / 2) + 'px';
    c.style.top = (pt ? pt.y : innerHeight / 2) + 'px';
    p.element.appendChild(c);
    const tira = function () { if (c.parentNode) c.parentNode.removeChild(c); };
    c.addEventListener('animationend', tira);
    setTimeout(tira, 1500);
  }
  /** @type {() => void} */
  let sincronizaCapaUi = function () {};
  function registraUi() {
    const pswp = lightbox.pswp;
    // O PhotoSwipe põe role=dialog no .pswp sem nome: o leitor de tela dizia só
    // "diálogo". Revisão de UI/UX de 30/11/2026 (axe: aria-dialog-name).
    if (pswp.element) pswp.element.setAttribute('aria-label', 'Fotos em tela cheia');
    pswp.ui.registerElement({
      name: 'g-fav', order: 7, isButton: true, title: 'Favoritar (F)', html: ICONE_CORACAO_PSWP,
      onInit: function (el, p) {
        sincronizaFavUi = function () {
          const f = vistas[p.currIndex];
          const on = !!f && fav.has(f.id);
          el.classList.toggle('on', on);
          el.setAttribute('aria-pressed', String(on));
        };
        p.on('change', sincronizaFavUi);
        // "Continuar de onde parou" (v3.8.0): a última foto aberta, só neste
        // aparelho; a página principal do álbum oferece voltar a ela.
        p.on('change', function () {
          const f = vistas[p.currIndex];
          if (!f || !D.cap) return;
          try { localStorage.setItem('gal-ultima:' + D.slug, JSON.stringify({ cap: D.cap, nome: DX.capNome || '', id: f.id, em: Date.now() })); } catch (e) { /* sem armazenamento */ }
        });
        sincronizaFavUi();
      },
      onClick: function (_e, _el, p) {
        const f = vistas[p.currIndex];
        if (!f) return;
        alternaFav(f);
        sincronizaFavUi();
      },
    });
    pswp.ui.registerElement({
      name: 'g-baixar', order: 9, isButton: true, title: 'Baixar', html: ICONE_BAIXAR,
      onClick: function (_e, _el, p) {
        const f = vistas[p.currIndex];
        if (f) comDl(function (d) { d.abreFolha([f]); });
      },
    });
    pswp.ui.registerElement({
      name: 'g-compartilhar', order: 10, isButton: true, title: 'Compartilhar', html: ICONE_COMPARTILHAR,
      onClick: function (_e, _el, p) {
        const f = vistas[p.currIndex];
        if (f) comDl(function (d) { d.compartilhaFoto(f); });
      },
    });
    if (vistas.length > 1 && matchMedia('(min-width: 700px)').matches) {
      pswp.ui.registerElement({
        name: 'g-apresenta', order: 11, isButton: true, title: 'Apresentação (P)',
        html: '${iconeNoVisor('play')}',
        onClick: function (_e, _el, p) { telaCheia(); comDl(function (d) { d.apresenta(p); }); },
      });
    }
    if (D.dono && D.cap) {
      // "Usar como capa do evento" (v3.8.0): a foto vira a capa do cartão do
      // evento na página do álbum; tocar de novo volta à automática.
      pswp.ui.registerElement({
        name: 'g-capa', order: 12, isButton: true, title: 'Usar como capa do evento', html: ICONE_CAPA,
        onInit: function (el, p) {
          const sync = function () {
            const f = vistas[p.currIndex];
            const on = !!f && DX.capa === f.id;
            el.classList.toggle('on', on);
            el.setAttribute('aria-pressed', String(on));
            el.title = on ? 'É a capa do evento: toque para voltar à automática' : 'Usar como capa do evento';
            el.setAttribute('aria-label', el.title);
          };
          p.on('change', sync);
          sync();
          sincronizaCapaUi = sync;
        },
        onClick: function (_e, el, p) {
          const f = vistas[p.currIndex];
          if (!f) return;
          const nova = DX.capa === f.id ? '' : f.id;
          fetch('/api/galeria/capa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: D.slug, cap: D.cap, foto: nova }) })
            .then(function (r) { if (!r.ok) throw new Error('Erro ' + r.status); DX.capa = nova; sincronizaCapaUi(); avisa(nova ? 'Agora é a capa do evento' : 'Capa automática de novo'); })
            .catch(function () { avisa('Não deu para trocar a capa. Tente de novo.'); });
        },
      });
    }
    if (D.dono) {
      // "Na faixa" (#249): marca a foto para a faixa da página do projeto (ordem
      // da marcação, até 24). Só o dono vê; o servidor confere a sessão.
      pswp.ui.registerElement({
        name: 'g-faixa', order: 13, isButton: true, title: 'Pôr na faixa da página do projeto',
        html: '${iconeNoVisor('star')}',
        onInit: function (el, p) {
          const sync = function () {
            const f = vistas[p.currIndex];
            const on = !!f && D.faixa.indexOf(f.id) !== -1;
            el.classList.toggle('on', on);
            el.setAttribute('aria-pressed', String(on));
            el.title = on ? 'Na faixa da página: toque para tirar' : 'Pôr na faixa da página do projeto';
            el.setAttribute('aria-label', el.title);
          };
          p.on('change', sync);
          sync();
          el.sincroniza = sync;
        },
        onClick: function (_e, el, p) {
          const f = vistas[p.currIndex];
          if (!f) return;
          const on = D.faixa.indexOf(f.id) === -1;
          fetch('/api/galeria/faixa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: D.slug, foto: f.id, on: on }) })
            .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Erro ' + r.status); return j; }); })
            .then(function (j) { D.faixa = j.faixa; el.sincroniza(); avisa(on ? 'Na faixa da página' : 'Fora da faixa'); })
            .catch(function (e) { avisa(e.message || 'Não deu para marcar. Tente de novo.'); });
        },
      });
      pswp.ui.registerElement({
        name: 'g-ocultar', order: 11, isButton: true, title: 'Ocultar dos visitantes', html: ICONE_OCULTAR,
        onInit: function (el, p) {
          const sync = function () {
            const f = vistas[p.currIndex];
            const on = !!f && ocultas.has(f.id);
            el.classList.toggle('on', on);
            el.setAttribute('aria-pressed', String(on));
            el.title = on ? 'Oculta: toque para mostrar aos visitantes' : 'Ocultar dos visitantes';
            el.setAttribute('aria-label', el.title);
          };
          sincronizaOcultaUi = sync;
          p.on('change', sync);
          sync();
        },
        onClick: function (_e, _el, p) {
          const f = vistas[p.currIndex];
          if (f) alternaOculta(f);
        },
      });
    }
    // "Baixar" grande e na cor do destaque no canto de baixo (v3.8.0): é o que
    // a maioria quer fazer com a foto aberta. Um toque, tamanho máximo
    // (02/12/2026, pedido do dono: baixar tem de ser mais fácil que o print).
    // O ícone da barra continua abrindo a janela com as opções (para redes,
    // Live Photo, "Baixar arquivo" no iPhone).
    pswp.ui.registerElement({
      name: 'g-baixar-grande', order: 10, isButton: true, appendTo: 'root', title: 'Baixar esta foto no tamanho máximo',
      html: '<span class="g-bg-ic" aria-hidden="true">' + ICONE_BAIXAR_SVG + '</span><span class="g-bg-t">Baixar</span>',
      onClick: function (_e, el, p) {
        const f = vistas[p.currIndex];
        if (f) comDl(function (d) { d.baixaUmToque(f, el); });
      },
    });
    pswp.ui.registerElement({
      name: 'g-legenda', order: 9, isButton: false, appendTo: 'root', html: '',
      onInit: function (el, p) {
        // A legenda (texto) e, só para o visitante, o link discreto "Pedir
        // remoção" logo abaixo dela. O contêiner não recebe toque (pointer-events
        // none: não atrapalha o gesto na foto); só o botão recebe.
        const txt = document.createElement('span');
        txt.className = 'g-leg-t';
        el.appendChild(txt);
        if (D.remocao) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'g-rem-link';
          b.dataset.acao = 'pedir-remocao';
          b.textContent = 'Pedir remoção';
          b.title = 'Pedir para tirar esta foto da galeria';
          el.appendChild(b);
        }
        const sync = function () {
          const f = vistas[p.currIndex];
          if (!f) return;
          const secao = D.secoes.length > 1 ? D.secoes[f.s].nome : '';
          txt.textContent = semExt(f.nome) + (secao ? ' · ' + secao : '');
          const tipo = f.video ? 'Vídeo' + (f.dur > 0 ? ' · ' + fmtDur(f.dur) : '') : f.live ? 'Live Photo' : '';
          if (tipo) {
            const t = document.createElement('span');
            t.className = 'g-leg-a';
            t.textContent = tipo;
            txt.appendChild(t);
          }
          const quem = D.autores && D.autores[f.autor];
          if (quem) {
            // O crédito em destaque (v3.8.0): quem fotografou, maior e claro.
            const l = document.createElement('span');
            l.className = 'g-leg-autor';
            l.textContent = (f.video ? 'Vídeo de ' : 'Foto de ') + quem;
            txt.insertBefore(l, txt.firstChild);
          }
        };
        p.on('change', sync);
        sync();
      },
    });
  }

  function toqueEstreito() {
    try { return matchMedia('(pointer: coarse) and (max-width: 419px)').matches; } catch (e) { return false; }
  }

  function abre(i) {
    const f = vistas[Math.max(0, i)];
    if (f) garanteNaGrade(f);
    preparaLightbox().then(function (lb) {
      // Rede ruim: a vizinha seguinte só, para não disputar com a aberta.
      // Com a rede boa, 10 à frente e 2 atrás: quem passa rápido não alcança
      // a que ainda está chegando (cada uma tem de 20 a 400 KB).
      lb.options.preload = redeRuim ? [0, 1] : [2, 10];
      // Trocou o filtro enquanto o visualizador vinha: o número já é de outra foto.
      const j = f ? vistas.indexOf(f) : 0;
      if (j >= 0) lb.loadAndOpen(j);
    }).catch(function () {
      avisa('O visualizador não carregou. Recarregue a página.');
    });
  }

  // ---- Apresentação (src/ui/apresentacao.js, no arquivo extra) ----
  // A tela cheia se pede dentro do toque; o iPhone não tem, e segue sem ela.
  let showPedido = false;
  function telaCheia() {
    const r = document.documentElement;
    if (r.requestFullscreen) r.requestFullscreen({ navigationUI: 'hide' }).catch(function () { /* segue na janela */ });
  }
  // Da primeira foto à vista em diante.
  function comecaApresentacao() {
    telaCheia();
    showPedido = true;
    const i = vistas.findIndex(function (f) { return f.el && f.el.isConnected && f.el.getBoundingClientRect().bottom > 120; });
    abre(Math.max(0, i));
  }

  // ---- O vídeo das favoritas (src/navegador/retro/, o tocador da retrospectiva) ----
  // Só vem no toque. A letra é a desta página; as cores, as do álbum ou o dourado do site.
  const RETRO = (document.currentScript && document.currentScript.dataset.retro) || '';
  function videoDasFavoritas(bt) {
    const lista = favoritas().filter(function (f) { return !f.video; });
    if (lista.length < VIDEO_MIN) { avisa('Marque pelo menos ' + VIDEO_MIN + ' fotos com o coração'); return; }
    // O som nasce dentro do toque: depois de buscar o tocador, o iPhone já não deixa.
    const Som = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    let som = null;
    try { som = Som ? new Som() : null; if (som) som.resume(); } catch (e) { som = null; }
    const toca = function () {
      const h1 = document.getElementById('g-h1'), meta = document.querySelector('.g-meta'), autores = document.querySelector('.g-autores');
      const noAlbum = Array.from(document.fonts).some(function (x) { return x.family.indexOf('Caveat') >= 0; });
      /** @type {any} */ (window).fotosRetro.abre({
        melhores: true, semMao: !noAlbum, volta: bt, som: som,
        titulo: (h1 && h1.textContent) || D.titulo, selo: D.cap ? D.titulo : ((meta && meta.textContent) || '').split(' · ')[0],
        credito: autores ? autores.textContent.replace('Fotos de', 'Fotos de ').replace('  ', ' ').trim() : '',
        endereco: location.host + location.pathname,
        letra: getComputedStyle(document.body).fontFamily, cor: noAlbum ? {} : { sol: '#d9b56a' },
        eventos: [{ nome: '', fotos: lista.map(function (f) { return { id: f.id, k: K[f.id] || D.slug, r: f.w / f.h }; }) }]
      });
    };
    if (/** @type {any} */ (window).fotosRetro) { toca(); return; }
    bt.disabled = true;
    const s = document.createElement('script');
    s.src = RETRO;
    s.onload = function () { bt.disabled = false; toca(); };
    s.onerror = function () { bt.disabled = false; s.remove(); avisa('Sem conexão. Tente de novo.'); };
    document.head.appendChild(s);
  }

  // ---- Downloads: vivem em /galeria-extra.<hash>.js (#254) ----
  // A folha de baixar, o ZIP, os lotes e a fila (src/ui/galeria-js-extra.js) não
  // fazem falta para a grade aparecer: vêm num segundo arquivo imutável, no
  // tempo ocioso depois da grade ou no primeiro toque em baixar (o que vier
  // antes). Aqui ficam o que o resto da página também usa (extDoNome,
  // favoritas, a folha) e os atalhos que carregam o arquivo sob demanda.
  // Content-Disposition: prefixo da seção + cauda da foto + extensão do
  // arquivo entregue (nomes.js; mesmo cálculo, a lista vem pronta do servidor).
  function extDoNome(n) {
    const m = String(n || '').match(/[.]([A-Za-z0-9]{1,8})$/);
    if (!m) return '';
    const e = m[1].toLowerCase();
    return e === 'jpeg' ? 'jpg' : e;
  }

  // Com menos fotos que isto não há história para contar.
  const VIDEO_MIN = 4;
  function favoritas() {
    return fotos.filter(function (f) { return fav.has(f.id); });
  }

  const folha = document.getElementById('g-folha');

  const GALERIA_EXTRA = '${GALERIA_EXTRA_JS.path}', ZIP = (document.currentScript && document.currentScript.dataset.zip) || '', SELECAO = (document.currentScript && document.currentScript.dataset.selecao) || '';
  /** @type {any} */
  let dl = null;
  /** @type {Promise<any> | null} */
  let dlPedido = null;
  function carregaDl() {
    if (dl) return Promise.resolve(dl);
    if (dlPedido) return dlPedido;
    dlPedido = new Promise(function (ok, falha) {
      // A ponte: o que o arquivo extra usa do principal (ver galeria-js-extra.js).
      /** @type {any} */ (window).__galeriaX = {
        D: D, fotos: fotos, enderecoDaFoto: enderecoDaFoto, semExt: semExt, fmtBytes: fmtBytes,
        noTopo: noTopo, empilha: empilha, avisa: avisa, extDoNome: extDoNome,
        favoritas: favoritas, folha: folha, get vistas() { return vistas; }, zip: ZIP, dl: null,
        // O download começou: a escolha de fotos cumpriu o papel dela.
        comecou: function () { if (escolha) escolha.sai(); }
      };
      const s = document.createElement('script');
      s.src = GALERIA_EXTRA;
      s.onload = function () {
        const x = /** @type {any} */ (window).__galeriaX;
        try { delete /** @type {any} */ (window).__galeriaX; } catch (e) { /* ok */ }
        dl = x && x.dl;
        if (dl) ok(dl); else { dlPedido = null; falha(new Error('extra')); }
      };
      s.onerror = function () { dlPedido = null; s.remove(); falha(new Error('extra')); };
      document.head.appendChild(s);
    });
    return dlPedido;
  }
  /** Roda fn(dl) agora, ou assim que o arquivo extra chegar (sem rede: avisa). */
  function comDl(fn) {
    if (dl) { fn(dl); return; }
    carregaDl().then(fn, function () { avisa('Sem conexão para baixar agora. Tente de novo.'); });
  }

  // ---- Escolher várias: segurar uma foto e arrastar (src/navegador/selecao.js) ----
  function carregaEscolha() {
    const s = document.createElement('script');
    s.src = SELECAO;
    s.onload = function () {
      const cria = /** @type {any} */ (window).fotosSelecao;
      if (typeof cria !== 'function') return;
      escolha = cria({
        main: main, fotos: fotos, vistas: function () { return vistas; }, noTopo: noTopo, empilha: empilha, nomeia: pintaFav,
        topo: function () { return cab ? Math.max(0, cab.getBoundingClientRect().bottom) : 0; },
        ocupada: function () { return vendo || !!(folha && !folha.hidden) || !!document.querySelector('dialog[open]'); },
        ehFavorita: function (f) { return fav.has(f.id); }, favorita: favoritaVarias,
        baixa: function (lista) { comDl(function (d) { d.abreFolha(lista); }); },
      });
    };
    document.head.appendChild(s);
  }

  // ---- O tamanho das fotos: dois dedos, ou o botão (src/navegador/grade.js) ----
  const GRADE = (document.currentScript && document.currentScript.dataset.grade) || '';
  /** @type {any} */
  let grade = null;
  function carregaGrade() {
    const s = document.createElement('script');
    s.src = GRADE;
    s.onload = function () {
      const cria = /** @type {any} */ (window).fotosGrade;
      if (typeof cria !== 'function') return;
      grade = cria({
        main: main, fotos: fotos, quantos: function () { return tamanhos().length; }, nivel: function () { return tamanho; }, garante: garanteNaGrade,
        topo: function () { return cab ? Math.max(0, cab.getBoundingClientRect().bottom) : 0; },
        ocupada: function () { return vendo || !!(folha && !folha.hidden) || !!document.querySelector('dialog[open]'); },
        refaz: function (n) {
          tamanho = n;
          // Vale para os outros eventos desta visita.
          try { sessionStorage.setItem('galeria:tamanho', String(n)); } catch (e) { /* sem armazenamento */ }
          diagramaTudo();
        },
      });
    };
    document.head.appendChild(s);
  }

  // ---- A barra da hora (src/navegador/barra.js) ----
  const BARRA = (document.currentScript && document.currentScript.dataset.barra) || '';
  function carregaBarra() {
    const s = document.createElement('script');
    s.src = BARRA;
    s.onload = function () {
      const cria = /** @type {any} */ (window).fotosBarra;
      if (typeof cria !== 'function') return;
      cria({
        main: main, horas: D.horas, vistas: function () { return vistas; },
        topo: function () { return cab ? Math.max(0, cab.getBoundingClientRect().bottom) : 0; },
        ocupada: function () { return vendo || !!(folha && !folha.hidden) || !!document.querySelector('dialog[open]'); },
      });
    };
    document.head.appendChild(s);
  }

  // ---- Aviso flutuante ----
  const flut = document.getElementById('g-aviso-flut');
  let flutT = 0;
  ${JS_TEMPO_DO_AVISO}
  function avisa(txt) {
    if (!flut) return;
    flut.textContent = txt;
    flut.classList.add('on');
    clearTimeout(flutT);
    flutT = setTimeout(function () { flut.classList.remove('on'); }, tempoDoAviso(txt));
  }

  // Compartilhar manda o endereço desta galeria.
  function compartilhaPagina() {
    // A própria galeria (01/12/2026): quem recebe o link cai direto nas fotos.
    const url = location.origin + location.pathname;
    const h1 = document.getElementById('g-h1');
    const titulo = h1 ? (h1.textContent || '') : document.title;
    if (navigator.share) {
      navigator.share({ title: titulo, url: url }).catch(function () {});
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () { avisa('Link copiado'); }, function () { avisa(url); });
    } else {
      avisa(url);
    }
  }


  // ---- Pedir remoção desta foto (só o visitante) ----
  // O link "Pedir remoção" fica sob a legenda do visualizador. O formulário é
  // um <dialog> modal: o Turnstile só carrega quando ele abre, e o pedido vai
  // para /api/galeria/remocao. O pedido só avisa o fotógrafo: a foto continua
  // na galeria até ele decidir (a resposta chega por e-mail).
  const R = D.remocao;
  const rem = /** @type {HTMLDialogElement | null} */ (document.getElementById('g-rem'));
  const remF = /** @type {HTMLFormElement | null} */ (document.getElementById('g-rem-f'));
  const remOk = document.getElementById('g-rem-ok');
  const remErro = document.getElementById('g-rem-erro');
  const remEnviar = /** @type {HTMLButtonElement | null} */ (document.getElementById('g-rem-enviar'));
  const remMotivo = /** @type {HTMLSelectElement | null} */ (document.getElementById('g-rem-motivo'));
  const remEmail = /** @type {HTMLInputElement | null} */ (document.getElementById('g-rem-email'));
  const remMsg = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('g-rem-msg'));
  /** @type {Foto | null} */
  let remFoto = null;
  /** @type {Element | null} */
  let remFoco = null;
  let remToken = '';
  /** @type {string | null} */
  let remWidget = null;
  let remEnviando = false;
  let remVez = 0;
  // O desafio deu erro: a saída (e-mail e "Tentar de novo") fica até sair um token.
  const remTsErro = document.getElementById('g-rem-ts-erro');
  function remDesafio(token, falhou) {
    remToken = token;
    if (remTsErro) remTsErro.hidden = !falhou;
    remAtualizaBotao();
  }
  function remTentaDeNovo() {
    if (remWidget === null || !window.turnstile) return;
    remDesafio('', false);
    window.turnstile.reset(remWidget);
  }

  // Turnstile sob demanda: o script só entra na página quando o formulário abre.
  const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
  let tsEstado = 'fora';
  const tsEspera = [];
  function tsFim(ok) {
    if (tsEstado === 'pronto' || tsEstado === 'falhou') return;
    tsEstado = ok ? 'pronto' : 'falhou';
    tsEspera.splice(0).forEach(function (fn) { fn(); });
  }
  function comTurnstile(fn) {
    if (tsEstado === 'pronto' || tsEstado === 'falhou') { fn(); return; }
    tsEspera.push(fn);
    if (tsEstado !== 'fora') return;
    tsEstado = 'carregando';
    const sc = document.createElement('script');
    sc.src = TS_SRC;
    sc.async = true;
    // Carregou mas não definiu o objeto (extensão que troca o script): falhou.
    sc.onload = function () { tsFim(typeof window.turnstile !== 'undefined'); };
    sc.onerror = function () { tsFim(false); };
    document.head.appendChild(sc);
  }

  function remMostraErro(txt, campo) {
    if (remErro) remErro.textContent = txt || '';
    [remMotivo, remEmail].forEach(function (c) { if (c) c.removeAttribute('aria-invalid'); });
    if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
  }
  function remAtualizaBotao() {
    if (remEnviar) remEnviar.disabled = remEnviando || !remToken;
    // Diz por que o botão está desligado enquanto a verificação não termina
    // (sem Turnstile, quem fala é a mensagem de erro).
    const espera = document.getElementById('g-rem-espera');
    if (espera) espera.hidden = remEnviando || !!remToken || tsEstado === 'falhou' || !!(remTsErro && !remTsErro.hidden);
  }

  function abreRemocao(f) {
    if (!R || !rem || !remF || typeof rem.showModal !== 'function' || !f) return;
    // Resposta que ainda vem de um pedido anterior não fala nesta janela.
    remVez++;
    if (remEnviar) remEnviar.textContent = 'Enviar pedido';
    remFoto = f;
    remFoco = document.activeElement;
    remToken = '';
    remEnviando = false;
    remF.hidden = false;
    if (remOk) remOk.hidden = true;
    remF.reset();
    remMostraErro('');
    if (remTsErro) remTsErro.hidden = true;
    const img = /** @type {HTMLImageElement | null} */ (document.getElementById('g-rem-img'));
    if (img) img.src = lh3(f.id, 160);
    const nome = document.getElementById('g-rem-nome');
    if (nome) nome.textContent = semExt(f.nome);
    // A mesma folha serve ao vídeo: o texto dele mora em data-video.
    rem.querySelectorAll('[data-video]').forEach(function (/** @type {HTMLElement} */ el) {
      if (el.dataset.foto === undefined) el.dataset.foto = el.textContent || '';
      el.textContent = (f.video ? el.dataset.video : el.dataset.foto) || '';
    });
    remAtualizaBotao();
    empilha({ g: 'rem' });
    rem.showModal();
    if (remMotivo) remMotivo.focus();
    comTurnstile(function () {
      // Bloqueador de anúncios/extensão de privacidade: sem Turnstile o servidor
      // recusaria o envio, então o aviso vem antes e o botão fica desligado.
      if (typeof window.turnstile === 'undefined') {
        remMostraErro('A verificação de segurança não carregou (um bloqueador pode estar impedindo). Desative-o para este site ou escreva para privacidade@lucafchala.com.');
        remAtualizaBotao();
        return;
      }
      if (remWidget !== null) { window.turnstile.reset(remWidget); return; }
      remWidget = window.turnstile.render('#g-rem-ts', {
        sitekey: R.ts,
        callback: function (t) { remDesafio(t, false); },
        'error-callback': function () { remDesafio('', true); },
        'expired-callback': function () { remDesafio('', false); },
      });
    });
  }

  /** @param {boolean} [peloVoltar] a entrada do histórico já saiu */
  function fechaRemocao(peloVoltar) {
    if (!rem || !rem.open) return;
    rem.close();
    if (!peloVoltar && noTopo('rem')) history.back();
    const volta = remFoco;
    remFoco = null;
    if (volta && typeof (/** @type {HTMLElement} */ (volta)).focus === 'function' && document.contains(volta)) (/** @type {HTMLElement} */ (volta)).focus();
  }

  function enviaRemocao() {
    if (!R || !remFoto || remEnviando) return;
    const motivo = remMotivo ? remMotivo.value : '';
    const email = remEmail ? remEmail.value.trim() : '';
    if (!motivo) { remMostraErro('Escolha o motivo do pedido.', remMotivo); return; }
    // Conferência só de forma; o servidor valida de verdade.
    const arroba = email.indexOf('@');
    if (arroba < 1 || email.lastIndexOf('.') < arroba + 2 || email.indexOf(' ') >= 0 || email.length > 200) {
      remMostraErro('Informe um e-mail válido.', remEmail);
      return;
    }
    if (!remToken) { remMostraErro('Aguarde a verificação de segurança terminar.'); return; }
    remMostraErro('');
    remEnviando = true;
    remAtualizaBotao();
    if (remEnviar) remEnviar.textContent = 'Enviando…';
    const hp = /** @type {HTMLInputElement | null} */ (document.getElementById('company_website'));
    const foto = remFoto;
    const vez = remVez;
    fetch('/api/galeria/remocao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: D.slug,
        cap: D.cap,
        foto: foto.id,
        motivo: motivo,
        email: email,
        mensagem: remMsg ? remMsg.value.trim() : '',
        turnstileToken: remToken,
        form_token: R.token,
        company_website: hp ? hp.value : '',
      }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || 'Não foi possível enviar. Tente de novo.');
        return j;
      });
    }, function () { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }).then(function (j) {
      if (vez !== remVez) { avisa('O pedido da outra foto foi enviado'); return; }
      const txt = document.getElementById('g-rem-ok-txt');
      if (txt) {
        txt.textContent = 'Recebemos o pedido. O fotógrafo vai analisar e você recebe a resposta em até ${PEDIDO_PRAZO_DIAS} dias, no e-mail ' + email + '.';
      }
      if (remF) remF.hidden = true;
      if (remOk) remOk.hidden = false;
      const t = document.getElementById('g-rem-ok-t');
      if (t) t.focus();
      remToken = '';
    }).catch(function (e) {
      if (vez !== remVez) { avisa('O pedido da outra foto não foi enviado'); return; }
      remMostraErro(e && e.message ? e.message : 'Não foi possível enviar. Tente de novo.');
      // O token do Turnstile vale uma vez só: pede outro para a próxima tentativa.
      remToken = '';
      if (remWidget !== null && window.turnstile) window.turnstile.reset(remWidget);
    }).then(function () {
      if (vez !== remVez) return;
      remEnviando = false;
      if (remEnviar) remEnviar.textContent = 'Enviar pedido';
      remAtualizaBotao();
    });
  }

  if (R && rem && remF) {
    remF.addEventListener('submit', function (e) { e.preventDefault(); enviaRemocao(); });
    // Esc: o <dialog> cancela sozinho; o fechamento passa por aqui para limpar o histórico.
    rem.addEventListener('cancel', function (e) { e.preventDefault(); fechaRemocao(); });
    // Com o formulário aberto, nenhuma tecla é do visualizador por baixo (setas
    // trocariam a foto, Esc o fecharia). O comportamento nativo da tecla segue.
    window.addEventListener('keydown', function (e) {
      if (rem.open) e.stopPropagation();
    }, true);
  }

  // ---- Eventos ----
  main.addEventListener('click', function (e) {
    const alvo = /** @type {Element} */ (e.target);
    const a = /** @type {HTMLElement | null} */ (alvo.closest('.g-t'));
    if (!a) return;
    const f = fotos[Number(a.dataset.i)];
    if (!f) return;
    if (escolha && escolha.ativa()) { e.preventDefault(); escolha.toca(f, e.shiftKey); return; }
    if (alvo.closest('.g-fav')) { e.preventDefault(); alternaFav(f); return; }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // nova aba: o ?foto= abre lá
    e.preventDefault();
    abre(vistas.indexOf(f));
  });
  // F favorita a foto em foco na grade (o coração só aparece ao passar o mouse).
  main.addEventListener('keydown', function (e) {
    if ((e.key !== 'f' && e.key !== 'F') || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('.g-t'));
    const f = a ? fotos[Number(a.dataset.i)] : null;
    if (f) { e.preventDefault(); alternaFav(f); }
  });
  document.addEventListener('click', function (e) {
    const alvo = /** @type {Element} */ (e.target);
    if (alvo === folha) { if (dl) dl.fechaFolha(); return; }
    const b = /** @type {HTMLElement | null} */ (alvo.closest('[data-acao]'));
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'fechar-folha') { if (dl) dl.fechaFolha(); }
    else if (acao === 'apresentar') comecaApresentacao();
    else if (acao === 'tamanho') { if (grade) grade.proximo(); }
    else if (acao === 'fechar-rem') fechaRemocao();
    else if (acao === 'rem-tentar') remTentaDeNovo();
    else if (acao === 'pedir-remocao') abreRemocao(lightbox && lightbox.pswp ? vistas[lightbox.pswp.currIndex] : null);
    else if (acao === 'baixar-fav') {
      const lista = favoritas();
      if (lista.length) comDl(function (d) { d.abreFolha(lista); }); else avisa('Marque fotos com o coração primeiro');
    }
    else if (acao === 'baixar-tudo') comDl(function (d) { d.abreFolhaTudo(); });
    else if (acao === 'compartilhar') compartilhaPagina();
    else if (acao === 'ir-sec') irParaSecao(Number(b.dataset.sec));
    else if (acao === 'filtro-fav') ligaFiltroFav(!filtroFav);
    else if (acao === 'filtro-novas') ligaFiltroNovas(!filtroNovas);
    else if (acao === 'filtro-autor') ligaFiltroAutor(Number(b.dataset.aut));
    else if (acao === 'filtro-tipo') ligaFiltroTipo(b.dataset.tipo === 'video' ? 'video' : 'foto');
    else if (acao === 'filtro-sec') ligaFiltroSec(Number(b.dataset.sec));
    else if (acao === 'compartilhar-fav') compartilhaFavoritas();
    else if (acao === 'video-fav') videoDasFavoritas(b);
    else if (acao === 'sai-link') saiDoLink();
    else if (acao === 'limpa-filtros') limpaFiltros();
    else if (acao === 'guarda-link') guardaDoLink();
    else if (acao === 'topo') {
      window.scrollTo({ top: 0, behavior: reduz() ? 'auto' : 'smooth' });
      const h1 = document.getElementById('g-h1');
      if (h1) h1.focus({ preventScroll: true });
    }
  });
  // Com a folha aberta, Esc e as setas são dela — não do visualizador por baixo.
  window.addEventListener('keydown', function (e) {
    if (!folha || folha.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); if (dl) dl.fechaFolha(); }
    if (e.key === 'Escape' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();
  }, true);
  // F favorita a foto aberta no visualizador.
  window.addEventListener('keydown', function (e) {
    if (!vendo || (folha && !folha.hidden)) return;
    const pswp = lightbox && lightbox.pswp;
    // O visor só escuta o teclado depois de aberto: o Esc de antes disso é nosso.
    if (e.key === 'Escape' && pswp && pswp.opener.isOpening) pswp.close();
    if ((e.key !== 'f' && e.key !== 'F') || e.metaKey || e.ctrlKey || e.altKey) return;
    const f = pswp ? vistas[pswp.currIndex] : null;
    if (f) { e.preventDefault(); alternaFav(f); sincronizaFavUi(); }
  });
  // Voltar: fecha a camada de cima (ver noTopo). A folha antes da foto.
  window.addEventListener('popstate', function () {
    if (folha && !folha.hidden && !noTopo('folha') && dl) dl.fechaFolha(true);
    if (rem && rem.open && !noTopo('rem')) fechaRemocao(true);
    // A escolha de fotos. Encerrada com a folha por cima, a entrada dela sobrou: pula.
    if (escolha && escolha.ativa()) { if (!noTopo('sel') && !noTopo('folha') && !noTopo('foto') && !noTopo('rem')) escolha.sai(true); }
    else if (noTopo('sel')) history.back();
    if (lightbox && lightbox.pswp && !noTopo('foto') && !noTopo('folha') && !noTopo('rem')) lightbox.pswp.close();
    if (!(history.state && history.state.g) && 'scrollRestoration' in history) history.scrollRestoration = 'auto';
  });

  // ---- Início ----
  detectaWebp(function () {
    monta();
    fotos.forEach(pintaFav);
    const doLink = leSelecaoDoLink();
    if (filtroSec >= 0) recalculaVistas();
    montaChips();
    diagramaTudo();
    if (main) main.classList.remove('g-reserva');
    observaSecoes();
    if (doLink === 0) {
      avisa('As fotos deste link não estão mais nesta galeria');
      history.replaceState(null, '', location.pathname + location.search);
    } else if (doLink > 0) {
      avisa(doLink === 1 ? '1 foto escolhida por quem mandou o link' : doLink + ' fotos escolhidas por quem mandou o link');
    }
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(function () { if (main.clientWidth !== larguraDiagramada) agendaDiagrama(); }).observe(main);
      if (cab) new ResizeObserver(medeTopo).observe(cab);
    } else {
      window.addEventListener('resize', function () { agendaDiagrama(); medeTopo(); });
    }
    if (FOTO_NO_LINK) {
      const f = fotos.find(function (x) { return x.id === FOTO_NO_LINK; }) || fotos.find(function (x) { return codigoDe(x.id) === FOTO_NO_LINK; });
      if (f) {
        // A entrada de chegada vira a da grade, e a abertura empilha a da
        // foto: assim o voltar de quem chegou pelo link fecha a foto e fica
        // na galeria.
        history.replaceState(null, '', semFotoNaBusca());
        abre(vistas.indexOf(f));
      } else {
        avisa('Essa foto não está mais nesta galeria');
        history.replaceState(null, '', semFotoNaBusca());
      }
    }
    buscaPrevias();
    // Aquece o visualizador no tempo ocioso: o primeiro toque abre na hora.
    const ocioso = window.requestIdleCallback || function (fn) { return setTimeout(fn, 1200); };
    // v4.4.0: e o núcleo (pswpModule) também, que antes só vinha no toque.
    ocioso(function () { preparaLightbox().then(function () { return import(D.core); }).catch(function () {}); });
    // O arquivo de downloads também, depois: o primeiro toque em baixar já o acha.
    ocioso(function () { setTimeout(function () { carregaDl().catch(function () {}); }, 600); });
    if (SELECAO && fotos.length > 1) ocioso(carregaEscolha);
    if (GRADE && fotos.length > 3) ocioso(carregaGrade);
    if (BARRA && D.horas && fotos.length > 60) ocioso(carregaBarra);
  });
})();
`;

export const GALERIA_JS = scriptAsset('galeria', SCRIPT);
