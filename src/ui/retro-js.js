// A retrospectiva, no navegador: histórias em tela cheia com as fotos do álbum, no espírito do
// Spotify Wrapped e do Recap do Google Fotos. Há duas: a da turma (as capas dos eventos, na
// abertura do álbum) e a de cada pessoa (o resultado da busca pelo rosto). No fim sai em
// vídeo vertical ou imagem, feitos no aparelho: nada vai ao servidor.
//
// Tudo é pintado num canvas de 1080 × 1920: o que se vê é o que sai no vídeo. Carregado no
// toque (`window.fotosRetroAbre`, src/ui/retro.js). Fonte legível: não entra no Worker
// (script-asset.js). É texto dentro de crase: sem crase, dollar-chave nem barra invertida.

import { PALETA_ALBUM } from '../config.js';
import { MP4_JS } from './mp4-js.js';
import { scriptAsset } from './script-asset.js';
import { SUBIDA_JS } from './subida.js';

const CSS = `.rt{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000;color:#fff;overflow:hidden;font-family:'Open Sans',sans-serif}
.rt:focus{outline:0}
.rt::backdrop{background:#000}
.rt-palco{position:absolute;inset:0;margin:auto;width:min(100vw,calc(100dvh*9/16));height:min(100dvh,calc(100vw*16/9));overflow:hidden;background:#0a0a0a;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}
@media (min-width:700px){.rt-palco{border-radius:18px;height:min(94dvh,calc(100vw*16/9));width:min(100vw,calc(94dvh*9/16))}}
.rt-tela{display:block;width:100%;height:100%}
.rt-barras{position:absolute;z-index:3;left:10px;right:10px;top:max(10px,env(safe-area-inset-top));display:flex;gap:4px}
.rt-barras i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.38);overflow:hidden;box-shadow:0 0 2px rgba(0,0,0,.5)}
.rt-barras b{display:block;height:100%;width:100%;background:#fff;transform:scaleX(0);transform-origin:0 50%}
.rt button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.rt button:focus-visible{outline:3px solid #f9de4b;outline-offset:-3px}
.rt-ic{position:absolute;z-index:4;top:calc(max(10px,env(safe-area-inset-top)) + 8px);width:44px;height:44px;display:grid;place-items:center;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}
.rt-ic svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.rt-x{right:4px}.rt-pausa{right:48px}
/* Sobre o amarelo e o papel, o branco some. */
.rt-claro .rt-ic{color:#243580;filter:none}.rt-claro .rt-barras i{background:rgba(36,53,128,.28);box-shadow:none}.rt-claro .rt-barras b{background:#243580}
.rt-zona{position:absolute;z-index:2;top:0;bottom:0;width:34%}
.rt-antes{left:0}.rt-depois{right:0;width:66%}
.rt-fala{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.rt-espera{position:absolute;z-index:3;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:50%;border:4px solid rgba(255,255,255,.3);border-top-color:#f9de4b;animation:rt-gira .9s linear infinite}
@keyframes rt-gira{to{transform:rotate(1turn)}}
.rt-fim{position:absolute;z-index:5;left:0;right:0;bottom:0;padding:5rem 1.1rem max(1.1rem,env(safe-area-inset-bottom));display:grid;gap:.6rem;background:linear-gradient(180deg,rgba(10,10,10,0),#0a0a0a 4.4rem);animation:rt-sobe .45s cubic-bezier(.2,.8,.3,1)}
@keyframes rt-sobe{from{transform:translateY(40px);opacity:0}}
.rt .rt-b{min-height:50px;padding:.6rem 1rem;border-radius:999px;font-weight:700;font-size:1rem;line-height:1.25;text-align:center}
.rt .rt-b1{background:#f9de4b;color:#141a33}
.rt .rt-b2{background:rgba(255,255,255,.14)}
.rt-linha{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:.6rem}
.rt .rt-linha .rt-b{font-size:.875rem;font-weight:600;padding:.5rem .4rem}
.rt-nota{margin:0;text-align:center;font-size:.8125rem;line-height:1.4;color:#cfc9c2}
.rt-prog{position:relative;overflow:hidden}
.rt-prog::before{content:"";position:absolute;inset:0;background:rgba(20,26,51,.22);transform-origin:0 50%;transform:scaleX(var(--p,0))}
.rt-prog span{position:relative}
.rt-escolhe{position:absolute;z-index:6;inset:0;background:#0a0a0a;display:flex;flex-direction:column}
.rt-escolhe h2{margin:0;padding:calc(max(14px,env(safe-area-inset-top)) + 6px) 60px 0 1.1rem;font-size:1.25rem}
.rt-escolhe p{margin:.3rem 1.1rem .8rem;font-size:.875rem;color:#cfc9c2}
.rt-grade{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 1.1rem 1rem;align-content:start;overscroll-behavior:contain}
.rt .rt-opc{position:relative;padding:0;aspect-ratio:3/4;border-radius:8px;overflow:hidden;background:#1d1d1d}
.rt-opc img{width:100%;height:100%;object-fit:cover;display:block}
.rt-opc span{position:absolute;left:0;right:0;bottom:0;padding:1.2rem .4rem .35rem;font-size:.6875rem;line-height:1.25;text-align:left;background:linear-gradient(transparent,rgba(0,0,0,.82))}
.rt .rt-escolhe .rt-b{margin:0 1.1rem max(1.1rem,env(safe-area-inset-bottom))}
@media (prefers-reduced-motion:reduce){.rt-fim{animation:none}}`;

const SCRIPT = `(function () {
  'use strict';
${SUBIDA_JS}${MP4_JS}
  const COR = ${JSON.stringify({ sol: PALETA_ALBUM.sol, azul: PALETA_ALBUM.azul, noite: PALETA_ALBUM.bg, papel: '#efe7da', claro: PALETA_ALBUM.txt })};
  const TEXTO = "'Open Sans', sans-serif", MAO = "'Caveat', cursive";
  const W = 1080, H = 1920;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Contas de animação ----
  const entre = function (t, a, b) { return Math.min(1, Math.max(0, (t - a) / (b - a))); };
  const facil = function (p) { return 1 - Math.pow(1 - p, 3); };
  const suave = function (p) { return p * p * (3 - 2 * p); };
  const mola = function (p) { return 1 + 2.3 * Math.pow(p - 1, 3) + 1.3 * Math.pow(p - 1, 2); };
  const vai = function (a, b, p) { return a + (b - a) * p; };

  // ---- As fotos ----
  // Do próprio site (/f/, com a assinatura), então o canvas aceita virar arquivo.
  const LENTA = redeLenta();
  /** @type {Map<string, any>} */
  const guardadas = new Map();
  function carrega(foto, larg) {
    const w = LENTA ? 800 : larg, chave = foto.id + '/' + w;
    let g = guardadas.get(chave);
    if (g) return g.espera;
    g = { im: null, fundo: null, falhou: false, espera: null };
    guardadas.set(chave, g);
    g.espera = new Promise(function (ok) {
      const im = new Image();
      im.onload = function () { g.im = im; g.fundo = borrao(im); ok(g); };
      im.onerror = function () { g.falhou = true; ok(null); };
      im.src = '/f/' + encodeURIComponent(foto.id) + '/' + w + (foto.k ? '?k=' + encodeURIComponent(foto.k) : '');
    });
    return g.espera;
  }
  // Foto que já passou sai da memória (volta do cache do navegador se alguém rever): um
  // celular não aguenta dezenas delas abertas.
  function solta(ficam) { guardadas.forEach(function (g, chave) { if (!ficam.has(chave)) guardadas.delete(chave); }); }
  const chaveDe = function (v) { return fotoDa(v).id + '/' + (LENTA ? 800 : v.larg); };
  function pronta(foto, larg) {
    const g = foto && guardadas.get(foto.id + '/' + (LENTA ? 800 : larg));
    return g && g.im ? g : null;
  }
  // O fundo desfocado: a foto encolhida a 18 px e esticada de volta. Sem filter, que o
  // canvas do Safari não tem.
  function borrao(im) {
    const a = document.createElement('canvas'), b = document.createElement('canvas');
    a.width = 18; a.height = 32; b.width = 135; b.height = 240;
    const ca = a.getContext('2d'), cb = b.getContext('2d');
    const e = Math.max(18 / im.naturalWidth, 32 / im.naturalHeight), w = im.naturalWidth * e, h = im.naturalHeight * e;
    ca.imageSmoothingQuality = cb.imageSmoothingQuality = 'high';
    ca.drawImage(im, (18 - w) / 2, (32 - h) / 2, w, h);
    cb.drawImage(a, 0, 0, 135, 240);
    return b;
  }

  // ---- O pincel ----
  /** @type {any} */
  let ctx = null;
  function pinta(cor) { ctx.fillStyle = cor; ctx.fillRect(0, 0, W, H); }
  function fundo(g, escuro) {
    if (!g) { pinta(COR.noite); return; }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(g.fundo, -40, -40, W + 80, H + 80);
    pinta('rgba(10,10,10,' + escuro + ')');
  }
  // Preenche a caixa com a foto, aproximada em volta de um ponto (0 a 1 da foto).
  function cobre(g, x, y, w, h, zoom, px, py) {
    if (!g) return;
    const im = g.im, e = Math.max(w / im.naturalWidth, h / im.naturalHeight) * (zoom || 1), iw = im.naturalWidth * e, ih = im.naturalHeight * e;
    const cx = Math.min(0, Math.max(w - iw, w / 2 - iw * (px === undefined ? .5 : px))), cy = Math.min(0, Math.max(h - ih, h / 2 - ih * (py === undefined ? .45 : py)));
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(im, x + cx, y + cy, iw, ih);
    ctx.restore();
  }
  // A foto de papel: borda branca, sombra e um pouco torta.
  function papel(g, cx, cy, larg, ang, legenda, cabe) {
    if (!g) return;
    const r = Math.min(1.5, Math.max(.8, g.im.naturalWidth / g.im.naturalHeight));
    if (cabe) larg = Math.min(larg, larg * cabe / (larg * (.93 / r + (legenda ? .235 : .07))));
    const b = larg * .035, alt = (larg - 2 * b) / r, pe = legenda ? larg * .2 : b;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang * Math.PI / 180);
    ctx.shadowColor = 'rgba(0,0,0,.38)'; ctx.shadowBlur = 46; ctx.shadowOffsetY = 20;
    ctx.fillStyle = '#fdfbf7';
    ctx.fillRect(-larg / 2, -(alt + b + pe) / 2, larg, alt + b + pe);
    ctx.shadowColor = 'transparent';
    cobre(g, -larg / 2 + b, -(alt + b + pe) / 2 + b, larg - 2 * b, alt, 1);
    if (legenda) escreve(legenda, 0, (alt + b + pe) / 2 - pe * .32, { tam: larg * .115, fonte: MAO, peso: 700, cor: '#2c2a33', larg: larg * .88, max: 1, alinha: 'center' });
    ctx.restore();
  }
  function linhasDe(txt, tam, peso, fonte, larg, max) {
    for (; ; tam -= Math.max(2, tam * .05)) {
      ctx.font = peso + ' ' + Math.round(tam) + 'px ' + fonte;
      const linhas = [];
      let atual = '';
      for (const p of String(txt).split(' ')) {
        const t = atual ? atual + ' ' + p : p;
        if (atual && ctx.measureText(t).width > larg) { linhas.push(atual); atual = p; } else atual = t;
      }
      linhas.push(atual);
      if (tam < 30 || (linhas.length <= max && linhas.every(function (l) { return ctx.measureText(l).width <= larg; }))) return { linhas: linhas, tam: tam };
    }
  }
  // Escreve com a última linha em y; cada linha sobe de trás da de baixo. Devolve o topo.
  function escreve(txt, x, y, o) {
    const m = linhasDe(txt, o.tam, o.peso || 800, o.fonte || TEXTO, o.larg || W - 160, o.max || 3), passo = m.tam * (o.fonte === MAO ? .92 : 1.08), t = o.t === undefined || calmo ? 9 : o.t;
    ctx.textAlign = o.alinha || 'left';
    ctx.textBaseline = 'alphabetic';
    m.linhas.forEach(function (l, i) {
      const ly = y - (m.linhas.length - 1 - i) * passo, p = facil(entre(t, i * .09, i * .09 + .5));
      if (p <= 0) return;
      ctx.save();
      if (p < 1) { ctx.beginPath(); ctx.rect(-W, ly - m.tam * 1.02, W * 3, m.tam * 1.32); ctx.clip(); }
      ctx.fillStyle = o.cor;
      ctx.fillText(l, x, ly + (1 - p) * m.tam * 1.1);
      ctx.restore();
    });
    return y - (m.linhas.length - 1) * passo - m.tam;
  }
  // Escrito à mão: aparece da esquerda para a direita, com um risco embaixo.
  function aMao(txt, x, y, tam, cor, t, risco) {
    const p = calmo ? 1 : suave(entre(t, 0, .8));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-3 * Math.PI / 180);
    const m = linhasDe(txt, tam, 700, MAO, W - x - 70, 1), w = ctx.measureText(m.linhas[0]).width;
    ctx.beginPath();
    ctx.rect(-20, -tam * 1.1, (w + 40) * p, tam * 1.6);
    ctx.clip();
    ctx.textAlign = 'left';
    ctx.fillStyle = cor;
    ctx.fillText(m.linhas[0], 0, 0);
    ctx.restore();
    const q = calmo ? 1 : facil(entre(t, .65, 1.15));
    if (!risco || q <= 0) return;
    ctx.save();
    ctx.translate(x, y + tam * .3);
    ctx.rotate(-3 * Math.PI / 180);
    ctx.strokeStyle = cor;
    ctx.lineWidth = tam * .07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * q * .5, tam * .12, w * q, -tam * .03);
    ctx.stroke();
    ctx.restore();
  }
  const numero = function (n) { return Math.round(n).toLocaleString('pt-BR'); };

  // ---- O roteiro: quais cenas, com quais fotos ----
  // Uma vaga é o lugar de uma foto; trocar a foto é passar para a próxima do mesmo evento.
  function vaga(ev, i, larg) { return { ev: ev, i: i || 0, larg: larg || 1200 }; }
  const fotoDa = function (v) { return v.ev.fotos[v.i % v.ev.fotos.length]; };
  const imagem = function (v) { return pronta(fotoDa(v), v.larg); };
  const rosto = function (f) { return Array.isArray(f.b) && f.b.length === 4 ? f.b : null; };

  function monta(D) {
    const evs = D.eventos, eu = D.pessoal, cenas = [];
    const ultimo = evs[evs.length - 1];
    // Espalhadas pela linha do tempo, sem repetir o começo nem o campeão.
    const espalha = function (lista, n) { return lista.length <= n ? lista : Array.from({ length: n }, function (_, i) { return lista[Math.round(i * (lista.length - 1) / (n - 1))]; }); };
    const campeao = eu ? evs.reduce(function (a, b) { return b.fotos.length > a.fotos.length ? b : a; }) : null;
    const temCampeao = !!campeao && campeao.fotos.length >= 4 && evs.length > 1;
    // As fotos de gente em volta em que o rosto é pequeno: é nelas que a câmera entra.
    const achadas = [];
    if (eu) for (const ev of evs) ev.fotos.forEach(function (f, i) {
      const b = rosto(f);
      if (b && b[2] >= .035 && b[2] <= .13 && f.sim >= 92) achadas.push({ ev: ev, i: i, longe: Math.abs(b[2] - .06) });
    });
    achadas.sort(function (a, b) { return a.longe - b.longe; });
    const abre = D.capa ? vaga({ nome: '', fotos: [D.capa] }, 0, 2048) : vaga(ultimo, 0, 2048);
    cenas.push(abertura(D, abre));
    const meio = espalha(evs.filter(function (e, i) { return !eu || (i > 0 && !(temCampeao && e === campeao)); }), eu ? 9 : 60);
    cenas.push(numeros(D, espalha(evs, 7).map(function (e) { return vaga(e, e.fotos.length > 1 && eu ? 1 : 0, 480); })));
    if (eu) cenas.push(comeco(evs[0], vaga(evs[0])));
    const passo = eu ? 1 : meio.length > 30 ? .52 : meio.length > 15 ? .7 : 1;
    let ano = '';
    meio.forEach(function (e, i) {
      if (!eu && e.ano && e.ano !== ano) { ano = e.ano; cenas.push(cartaoDoAno(ano)); }
      cenas.push(doEvento(e, vaga(e), passo, i));
    });
    if (temCampeao) cenas.push(campea(campeao, [vaga(campeao, 1), vaga(campeao, 2), vaga(campeao, 0)]));
    if (achadas.length) cenas.push(zoom(vaga({ nome: 'O zoom', fotos: achadas.slice(0, 6).map(function (a) { return a.ev.fotos[a.i]; }) }, 0, 2048)));
    const n = eu ? (evs.length >= 9 ? 9 : 6) : 12;
    const fim = [];
    for (let volta = 0; fim.length < n && volta < 9; volta++) for (const e of espalha(evs, n)) if (fim.length < n && volta < e.fotos.length) fim.push(vaga(e, volta, 640));
    cenas.push(fecho(D, fim));
    let t = 0;
    for (const c of cenas) { c.ini = t; t += c.dur; }
    return { cenas: cenas, total: t };
  }

  function abertura(D, v) {
    return { grupo: 'abertura', dur: 3.4, fotos: [v], troca: D.capa ? [] : [v], fala: D.titulo + ': ' + (D.pessoal ? 'a minha retrospectiva' : 'a nossa retrospectiva'), desenha: function (t) {
      const g = imagem(v), b = g && rosto(fotoDa(v));
      pinta(COR.noite);
      cobre(g, 0, 0, W, H, vai(1.14, 1, facil(t / 3.4)), b ? b[0] + b[2] / 2 : .5, .45);
      const s = ctx.createLinearGradient(0, 500, 0, H);
      s.addColorStop(0, 'rgba(10,10,10,0)'); s.addColorStop(.55, 'rgba(10,10,10,.82)'); s.addColorStop(1, 'rgba(10,10,10,.96)');
      ctx.fillStyle = s;
      ctx.fillRect(0, 500, W, H - 500);
      aMao(D.pessoal ? 'a minha retrospectiva' : 'a nossa retrospectiva', 84, 1560, 124, COR.sol, t - .9, true);
      const topo = escreve(D.titulo, 80, 1400, { tam: 168, cor: COR.claro, max: 2, t: t - .25 });
      if (D.selo) escreve(D.selo, 84, topo - 26, { tam: 42, peso: 600, cor: COR.sol, max: 1, t: t - .1 });
    } };
  }

  function numeros(D, vs) {
    const alvo = D.pessoal ? D.total : D.nEventos;
    const depois = D.pessoal ? 'de ' + numero(D.nEventos) + (D.nEventos === 1 ? ' evento' : ' eventos') : D.anos || 'de uma história só';
    return { grupo: 'numeros', claro: true, entra: 'cortina', dur: 3.6, fotos: vs, fala: (D.pessoal ? 'Eu apareci em ' : 'Foram ') + numero(alvo) + (D.pessoal ? ' fotos, ' : ' eventos, ') + depois, desenha: function (t) {
      pinta(COR.sol);
      escreve(D.pessoal ? 'Eu apareci em' : 'Foram', 80, 480, { tam: 84, cor: COR.azul, max: 1, t: t - .15 });
      const p = calmo ? 1 : facil(entre(t, .3, 1.9)), cheio = linhasDe(numero(alvo), 470, 800, TEXTO, W - 150, 1).tam;
      ctx.font = '800 ' + Math.round(cheio) + 'px ' + TEXTO;
      ctx.textAlign = 'left';
      ctx.fillStyle = COR.azul;
      if (t > .25 || calmo) ctx.fillText(numero(alvo * p), 66, 500 + cheio * .86);
      const y = 500 + cheio * .86 + 170;
      escreve(D.pessoal ? 'fotos' : 'eventos', 80, y, { tam: 150, cor: COR.azul, max: 1, t: t - .7 });
      escreve(depois, 84, y + 104, { tam: 66, peso: 600, cor: COR.azul, max: 1, t: t - 1 });
      // Uma fila de fotos que passa embaixo.
      const passo = 330, anda = calmo ? 0 : t * 150, gs = vs.map(imagem).filter(Boolean);
      for (let i = 0; gs.length && i < 6; i++) {
        const e = mola(entre(t, .5 + i * .07, 1.1 + i * .07));
        if (e > 0 || calmo) quadrado(gs[i % gs.length], i * passo + 130 - anda, 1560 + (calmo ? 0 : (1 - e) * 500), 300, i % 2 ? 4 : -4);
      }
    } };
  }
  function quadrado(g, cx, cy, lado, ang) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang * Math.PI / 180);
    ctx.shadowColor = 'rgba(36,53,128,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#fdfbf7';
    ctx.fillRect(-lado / 2, -lado / 2, lado, lado);
    ctx.shadowColor = 'transparent';
    cobre(g, -lado / 2 + 12, -lado / 2 + 12, lado - 24, lado - 24, 1);
    ctx.restore();
  }

  function comeco(ev, v) {
    return { grupo: 'comeco', claro: true, entra: 'cortina', dur: 3.2, fotos: [v], troca: [v], fala: 'Onde tudo começou: ' + ev.nome + (ev.ano ? ', ' + ev.ano : ''), desenha: function (t) {
      const g = imagem(v), p = calmo ? 1 : entre(t, .15, .8);
      pinta(COR.papel);
      escreve('Onde tudo começou', 80, 500, { tam: 112, cor: COR.azul, max: 2, t: t - .1 });
      if (ev.ano) escreve(ev.ano, 84, 580, { tam: 50, peso: 600, cor: COR.azul, max: 1, t: t - .5 });
      if (p <= 0) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 4);
      papel(g, W / 2, 1180, vai(1200, 900, mola(p)), vai(-15, -4, mola(p)) + (calmo ? 0 : t * .5), ev.nome, vai(1300, 1010, mola(p)));
      ctx.restore();
    } };
  }

  function doEvento(ev, v, dur, i) {
    return { grupo: 'montagem', dur: dur, fotos: [v], troca: [v], fala: i ? ev.nome : 'Os eventos: ' + ev.nome, entra: i ? '' : 'fundo', desenha: function (t) {
      const g = imagem(v);
      fundo(g, .5);
      if (g) {
        const soco = calmo ? 1 : vai(1.09, 1, facil(entre(t, 0, .32))) + t * .02, r = g.im.naturalWidth / g.im.naturalHeight, b = rosto(fotoDa(v));
        if (r < .85) cobre(g, 0, 0, W, H, soco, b ? b[0] + b[2] / 2 : .5, b ? b[1] + b[3] / 2 : .45);
        else { const h = Math.min(1100, Math.max(W / r, 860)); cobre(g, 0, 860 - h / 2, W, h, soco, b ? b[0] + b[2] / 2 : .5, .5); }
      }
      const s = ctx.createLinearGradient(0, 1180, 0, H);
      s.addColorStop(0, 'rgba(10,10,10,0)'); s.addColorStop(.5, 'rgba(10,10,10,.8)'); s.addColorStop(1, 'rgba(10,10,10,.9)');
      ctx.fillStyle = s;
      ctx.fillRect(0, 1180, W, H - 1180);
      const topo = escreve(ev.nome, 80, 1610, { tam: 104, cor: COR.claro, max: 2 });
      if (ev.ano) escreve(ev.ano, 84, topo - 22, { tam: 50, peso: 700, cor: COR.sol, max: 1 });
    } };
  }

  function cartaoDoAno(ano) {
    return { grupo: 'montagem', dur: .95, fotos: [], fala: ano, desenha: function (t) {
      pinta(COR.azul);
      const e = calmo ? 1 : vai(1.35, 1, facil(entre(t, 0, .4)));
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(e, e);
      ctx.textAlign = 'center';
      ctx.fillStyle = COR.sol;
      ctx.font = '800 ' + Math.round(linhasDe(ano, 430, 800, TEXTO, W - 140, 1).tam) + 'px ' + TEXTO;
      ctx.fillText(ano, 0, 150);
      ctx.restore();
    } };
  }

  function campea(ev, vs) {
    const n = ev.fotos.length;
    return { grupo: 'campeao', entra: 'cortina', dur: 4, fotos: vs, troca: vs, fala: 'Onde mais apareci: ' + ev.nome + ', ' + n + ' fotos', desenha: function (t) {
      pinta(COR.azul);
      escreve('Onde mais apareci', 84, 330, { tam: 58, peso: 600, cor: COR.claro, max: 1, t: t - .1 });
      const m = linhasDe(ev.nome, 132, 800, TEXTO, W - 160, 2);
      escreve(ev.nome, 80, 350 + m.linhas.length * m.tam * 1.08, { tam: 132, cor: COR.sol, max: 2, t: t - .25 });
      [[330, 960, 600, -8], [760, 1060, 600, 7], [520, 1310, 660, -2]].forEach(function (c, i) {
        const p = calmo ? 1 : mola(entre(t, .6 + i * .3, 1.15 + i * .3));
        if (p > 0) papel(imagem(vs[i]), c[0], c[1] + (1 - p) * 900, c[2], c[3] * p, '');
      });
      aMao('foram ' + numero(n) + ' fotos!', 470, 1690, 130, COR.sol, t - 1.9, true);
    } };
  }

  // A câmera entra na foto e para no rosto de quem procurou.
  function zoom(v) {
    return { grupo: 'achei', entra: 'fundo', dur: 4.6, fotos: [v], troca: [v], fala: 'No meio de todo mundo, achei.', desenha: function (t) {
      const g = imagem(v), b = rosto(fotoDa(v));
      pinta(COR.noite);
      if (!g || !b) return;
      const im = g.im, e0 = W / im.naturalWidth, e1 = Math.min(420 / (b[2] * im.naturalWidth), e0 * 9), p = calmo ? 1 : suave(entre(t, 1.5, 3));
      const e = e0 * Math.pow(e1 / e0, p), fx = (b[0] + b[2] / 2) * im.naturalWidth, fy = (b[1] + b[3] / 2) * im.naturalHeight;
      const cx = vai(im.naturalWidth / 2, fx, p), cy = vai(im.naturalHeight / 2, fy, p), y = 940;
      if (p < 1) { ctx.globalAlpha = 1 - p; ctx.drawImage(g.fundo, -40, -40, W + 80, H + 80); pinta('rgba(10,10,10,.55)'); ctx.globalAlpha = 1; }
      ctx.drawImage(im, W / 2 - cx * e, y - cy * e, im.naturalWidth * e, im.naturalHeight * e);
      const s = ctx.createLinearGradient(0, 1150, 0, H);
      s.addColorStop(0, 'rgba(10,10,10,0)'); s.addColorStop(.45, 'rgba(10,10,10,.7)'); s.addColorStop(1, 'rgba(10,10,10,.92)');
      ctx.fillStyle = s;
      ctx.fillRect(0, 1150, W, H - 1150);
      const some = 1 - entre(t, 1.5, 1.9);
      if (some > 0 && !calmo) { ctx.globalAlpha = some; escreve('No meio de todo mundo…', 80, 1560, { tam: 104, cor: COR.claro, max: 2, t: t - .3 }); ctx.globalAlpha = 1; }
      const q = calmo ? 1 : facil(entre(t, 2.9, 3.5));
      if (q > 0) {
        ctx.strokeStyle = COR.sol; ctx.lineWidth = 14; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(W / 2, y, b[2] * im.naturalWidth * e1 * .82, b[3] * im.naturalHeight * e1 * .78, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q);
        ctx.stroke();
        aMao('achei!', 90, 1600, 230, COR.sol, t - 3.1, true);
      }
    } };
  }

  function fecho(D, vs) {
    const cols = 3, lado = (W - 160 - 2 * 16) / cols, linhas = Math.ceil(vs.length / cols), alt = Math.min(lado * 1.2, (linhas > 3 ? 1000 : 1060) / linhas - 16);
    const frase = D.pessoal ? numero(D.total) + (D.total === 1 ? ' foto minha' : ' fotos minhas') + (D.nEventos > 1 ? ', ' + numero(D.nEventos) + ' eventos' : '') : 'E tem muito mais';
    return { grupo: 'fim', entra: 'cortina', dur: 3.2, fotos: vs, troca: vs, fala: frase + '. ' + (D.pessoal ? 'Ache as suas em ' : 'Veja em ') + D.endereco, desenha: function (t) {
      pinta(COR.noite);
      let y = 250;
      if (D.selo) { escreve(D.selo, 84, y, { tam: 40, peso: 600, cor: COR.sol, max: 1, t: t }); y += 20; }
      const m = linhasDe(D.titulo, 92, 800, TEXTO, W - 160, 2);
      y += m.linhas.length * m.tam * 1.08;
      escreve(D.titulo, 80, y, { tam: 92, cor: COR.claro, max: 2, t: t - .1 });
      y += 50;
      vs.forEach(function (v, i) {
        const p = calmo ? 1 : mola(entre(t, .25 + i * .05, .7 + i * .05));
        if (p <= 0) return;
        const x = 80 + i % cols * (lado + 16), ty = y + Math.floor(i / cols) * (alt + 16), g = imagem(v), b = g && rosto(fotoDa(v));
        ctx.save();
        ctx.translate(x + lado / 2, ty + alt / 2);
        ctx.scale(p, p);
        cobre(g, -lado / 2, -alt / 2, lado, alt, 1, b ? b[0] + b[2] / 2 : .5, b ? b[1] + b[3] / 2 : .42);
        ctx.restore();
      });
      y += linhas * (alt + 16) + 70;
      escreve(frase, 80, y, { tam: 66, cor: COR.claro, max: 1, t: t - .7 });
      escreve(D.pessoal ? 'Ache as suas em' : 'Veja em', 84, y + 74, { tam: 42, peso: 500, cor: '#cfc9c2', max: 1, t: t - .85 });
      escreve(D.endereco, 80, y + 156, { tam: 76, cor: COR.sol, max: 1, t: t - .95 });
    } };
  }

  // Um instante da história inteira, em c. É o mesmo para a tela, o vídeo e a imagem.
  function pintaEm(c, larg, R, T) {
    ctx = c;
    ctx.setTransform(larg / W, 0, 0, larg / W, 0, 0);
    ctx.globalAlpha = 1;
    let i = R.cenas.length - 1;
    while (i > 0 && R.cenas[i].ini > T) i--;
    const cena = R.cenas[i], t = Math.min(T - cena.ini, cena.dur), antes = R.cenas[i - 1], dura = cena.entra === 'cortina' ? .5 : .3;
    if (!calmo && antes && cena.entra && t < dura) {
      antes.desenha(antes.dur);
      const p = suave(t / dura);
      ctx.save();
      if (cena.entra === 'cortina') { ctx.beginPath(); ctx.rect(0, H * (1 - p), W, H); ctx.clip(); cena.desenha(t); } else { ctx.globalAlpha = p; cena.desenha(t); }
      ctx.restore();
    } else cena.desenha(t);
    return i;
  }

  // ---- O tocador ----
  const IC = { x: 'M6 6l12 12M18 6L6 18', pausa: 'M9 6v12M15 6v12', toca: 'M8 5.500v13l11-6.500z' };
  function el(tag, classe, pai, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto) e.textContent = texto;
    if (pai) pai.appendChild(e);
    return e;
  }
  function icone(bt, nome) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', IC[nome]);
    s.appendChild(p);
    bt.replaceChildren(s);
  }

  function abre(D) {
    if (document.querySelector('dialog.rt')) return;
    if (!document.getElementById('rt-css')) { const st = el('style', '', document.head, ${JSON.stringify(CSS)}); st.id = 'rt-css'; }
    const dlg = el('dialog', 'rt', document.body), palco = el('div', 'rt-palco', dlg), tela = el('canvas', 'rt-tela', palco);
    dlg.setAttribute('aria-label', D.pessoal ? 'A minha retrospectiva' : 'A nossa retrospectiva');
    tela.setAttribute('aria-hidden', 'true');
    const barras = el('div', 'rt-barras', palco), antes = el('button', 'rt-zona rt-antes', palco), depois = el('button', 'rt-zona rt-depois', palco), bPausa = el('button', 'rt-ic rt-pausa', palco), bX = el('button', 'rt-ic rt-x', palco);
    barras.setAttribute('aria-hidden', 'true');
    [[antes, 'Voltar'], [depois, 'Avançar'], [bX, 'Fechar a retrospectiva'], [bPausa, 'Pausar']].forEach(function (x) { x[0].type = 'button'; x[0].setAttribute('aria-label', x[1]); });
    icone(bX, 'x');
    icone(bPausa, 'pausa');
    const fala = el('p', 'rt-fala', palco), espera = el('div', 'rt-espera', palco);
    fala.setAttribute('aria-live', 'polite');
    const R = monta(D);
    const grupos = [];
    for (const c of R.cenas) { const u = grupos[grupos.length - 1]; if (u && u.nome === c.grupo) u.fim = c.ini + c.dur; else grupos.push({ nome: c.grupo, ini: c.ini, fim: c.ini + c.dur, barra: null }); }
    grupos.forEach(function (g) { g.barra = el('b', '', el('i', '', barras)); });

    let T = 0, ultimo = 0, parado = false, segura = false, atual = -1, fim = null, vivo = true, quadro = 0;
    /** @type {Blob | null} */
    let video = null;
    let fazendo = false;
    const c = tela.getContext('2d', { alpha: false });
    function mede() {
      // A tela de verdade do aparelho, até o tamanho do vídeo.
      const w = Math.min(W, Math.round(palco.clientWidth * Math.min(3, devicePixelRatio || 1)));
      if (tela.width !== w) { tela.width = w; tela.height = Math.round(w * H / W); }
    }
    // As fotos das próximas cenas vão chegando, e as que passaram saem.
    function adianta(i) {
      const perto = R.cenas.slice(Math.max(0, i - 1), i + 9), ficam = new Set();
      for (const x of perto) for (const v of x.fotos) ficam.add(chaveDe(v));
      solta(ficam);
      for (const x of perto) for (const v of x.fotos) carrega(fotoDa(v), v.larg);
    }
    const carregada = function (cena) { return cena.fotos.every(function (v) { const g = guardadas.get(chaveDe(v)); return g && (g.im || g.falhou); }); };
    // Para o vídeo: nenhum quadro é pintado sem as fotos dele.
    let feita = -1;
    function preparaEm(T) {
      let i = R.cenas.length - 1;
      while (i > 0 && R.cenas[i].ini > T) i--;
      if (i === feita) return null;
      feita = i;
      adianta(i);
      return Promise.all(R.cenas.slice(Math.max(0, i - 1), i + 1).flatMap(function (x) { return x.fotos.map(function (v) { return carrega(fotoDa(v), v.larg); }); }));
    }
    let travadoDesde = 0;
    function bate(agora) {
      quadro = requestAnimationFrame(bate);
      const d = Math.min(.1, (agora - ultimo) / 1000);
      ultimo = agora;
      if (fazendo || fim || document.hidden) return;
      const i = pintaEm(c, tela.width, R, T), cena = R.cenas[i];
      // A próxima cena só entra com as fotos dela; passados 6 s, segue sem.
      const prox = R.cenas[i + 1], pede = !carregada(cena) ? cena : prox && T + d >= prox.ini && !carregada(prox) ? prox : null;
      if (pede) { if (!travadoDesde) travadoDesde = agora; } else travadoDesde = 0;
      const trava = !!pede && agora - travadoDesde < 6000;
      espera.hidden = !(trava && agora - travadoDesde > 350);
      if (i !== atual) { atual = i; fala.textContent = cena.fala; adianta(i); }
      // A cena nova chega de baixo: os botões, no alto, mudam de cor quando ela os alcança.
      palco.classList.toggle('rt-claro', !!(cena.entra && T - cena.ini < .42 && R.cenas[i - 1] ? R.cenas[i - 1].claro : cena.claro));
      if (!trava && !parado && !segura) T += d;
      grupos.forEach(function (g) { g.barra.style.transform = 'scaleX(' + entre(T, g.ini, g.fim) + ')'; });
      if (T >= R.total) { T = R.total - .001; painel(); }
    }
    function vaiPara(t) { T = Math.max(0, Math.min(R.total - .05, t)); if (fim) { fim.remove(); fim = null; } atual = -1; }
    // Tocar à direita passa para a próxima parte; à esquerda, volta ao começo desta ou à de
    // antes. Na pessoal, a montagem anda foto por foto; na da turma, são dezenas: passa inteira.
    function pula(d) {
      const partes = D.pessoal ? R.cenas.map(function (x) { return x.ini; }) : grupos.map(function (g) { return g.ini; });
      let i = partes.length - 1;
      while (i > 0 && partes[i] > T + .01) i--;
      if (d < 0) vaiPara(T - partes[i] > 1.2 || !i ? partes[i] : partes[i - 1]);
      else if (partes[i + 1] !== undefined) vaiPara(partes[i + 1]);
      else { T = R.total - .001; painel(); }
    }
    function poePausa(p) { parado = p; icone(bPausa, p ? 'toca' : 'pausa'); bPausa.setAttribute('aria-label', p ? 'Continuar' : 'Pausar'); }

    // Segurar pausa; soltar rápido é toque.
    let desde = 0;
    for (const z of [antes, depois]) {
      z.addEventListener('pointerdown', function () { segura = true; desde = Date.now(); });
      z.addEventListener('click', function (e) { segura = false; if (!e.detail || Date.now() - desde < 350) { poePausa(false); pula(z === depois ? 1 : -1); } });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) z.addEventListener(ev, function () { segura = false; });
      z.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    bPausa.addEventListener('click', function () { poePausa(!parado); });
    bX.addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('keydown', function (e) {
      if (fim || fazendo) return;
      if (e.key === 'ArrowRight') pula(1); else if (e.key === 'ArrowLeft') pula(-1); else if (e.key === ' ' && e.target !== bPausa) poePausa(!parado); else return;
      e.preventDefault();
    });
    dlg.addEventListener('close', function () { vivo = false; cancelAnimationFrame(quadro); guardadas.clear(); dlg.remove(); document.documentElement.style.overflow = ''; if (D.volta && D.volta.isConnected) D.volta.focus(); });

    // ---- O fim: vídeo, imagem, trocar fotos ----
    const nome = 'retrospectiva';
    const podeMandar = function (arq) { try { return !!(navigator.canShare && navigator.canShare({ files: [arq] })); } catch (e) { return false; } };
    function manda(arq, botao) {
      const baixa = function () {
        const a = el('a', '', dlg);
        a.href = URL.createObjectURL(arq);
        a.download = arq.name;
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      };
      if (!podeMandar(arq)) { baixa(); return; }
      navigator.share({ files: [arq] }).catch(function (e) { if (e && e.name !== 'AbortError') { botao.firstChild.textContent = 'Toque de novo para compartilhar'; } });
    }
    async function painel() {
      if (fim) return;
      fim = el('div', 'rt-fim', palco);
      // 1080 × 1920; no aparelho que não dá conta, 720 × 1280.
      const meu = fim, cfgs = (await Promise.all([codecDeVideo(W, H), codecDeVideo(720, 1280)])).filter(Boolean), cfg = cfgs[0];
      if (!meu.isConnected) return;
      const botao = function (txt, pai, classe, f) { const b = el('button', 'rt-b ' + classe, pai); b.type = 'button'; el('span', '', b, txt); b.addEventListener('click', f); return b; };
      const txtVideo = function () { const a = new File([/** @type {Blob} */ (video)], nome + '.mp4', { type: 'video/mp4' }); return podeMandar(a) ? 'Compartilhar o vídeo' : 'Baixar o vídeo'; };
      let bv = null;
      if (cfg) {
        bv = botao(video ? txtVideo() : 'Fazer o vídeo para os stories', fim, 'rt-b1 rt-prog', async function () {
          if (fazendo) return;
          if (video) { manda(new File([video], nome + '.mp4', { type: 'video/mp4' }), bv); return; }
          fazendo = true;
          const grande = document.createElement('canvas'), g2 = grande.getContext('2d', { alpha: false });
          for (const c of cfgs) {
            if (video || !vivo) break;
            grande.width = c.width; grande.height = c.height;
            feita = -1;
            try {
              video = await fazVideo(grande, preparaEm, function (s) { pintaEm(g2, c.width, R, s); }, R.total, c, function (p) { bv.style.setProperty('--p', String(p)); bv.firstChild.textContent = 'Montando o vídeo… ' + Math.round(p * 100) + '%'; return vivo; });
            } catch (e) { /* tenta a resolução menor */ }
          }
          grande.width = grande.height = 0;
          fazendo = false;
          if (!vivo) return;
          bv.style.removeProperty('--p');
          adianta(R.cenas.length - 1);
          bv.disabled = !video;
          bv.firstChild.textContent = video ? txtVideo() : 'Não deu para montar o vídeo neste aparelho';
          if (video) fala.textContent = 'O vídeo está pronto.';
        });
      }
      const linha = el('div', 'rt-linha', fim);
      const bi = botao('Compartilhar a imagem', cfg ? linha : fim, cfg ? 'rt-b2' : 'rt-b1', function () {
        if (fazendo) return;
        const x = document.createElement('canvas');
        x.width = W; x.height = H;
        pintaEm(x.getContext('2d', { alpha: false }), W, R, R.total - .001);
        x.toBlob(function (b) { if (b) manda(new File([b], nome + '.jpg', { type: 'image/jpeg' }), bi); }, 'image/jpeg', .92);
      });
      if (!cfg) fim.insertBefore(bi, linha);
      if (D.pessoal) botao('Trocar fotos', linha, 'rt-b2', escolhe);
      botao('Ver de novo', linha, 'rt-b2', function () { poePausa(false); vaiPara(0); });
      el('p', 'rt-nota', fim, 'Feito no seu aparelho. Nada é enviado: só sai daqui se você compartilhar.');
      (bv || bi).focus({ preventScroll: true });
    }

    // Não gostou de uma foto? Cada toque põe a próxima do mesmo evento.
    function escolhe() {
      if (fazendo) return;
      const q = el('div', 'rt-escolhe', palco);
      const h = el('h2', '', q, 'Trocar fotos');
      h.tabIndex = -1;
      el('p', '', q, 'Toque numa foto para pôr outra do mesmo evento.');
      const grade = el('div', 'rt-grade', q), vistas = [];
      for (const cena of R.cenas) for (const v of cena.troca || []) {
        const fotos = v.ev.fotos;
        if (fotos.length < 2 || cena.grupo === 'fim' || vistas.some(function (x) { return x.ev === v.ev && fotoDa(x) === fotoDa(v); })) continue;
        vistas.push(v);
        const b = el('button', 'rt-opc', grade), im = el('img', '', b);
        b.type = 'button';
        im.alt = '';
        el('span', '', b, v.ev.nome);
        const poe = function () { const f = fotoDa(v); im.src = '/f/' + encodeURIComponent(f.id) + '/400' + (f.k ? '?k=' + encodeURIComponent(f.k) : ''); b.setAttribute('aria-label', 'Trocar a foto: ' + v.ev.nome + ' (' + (v.i % fotos.length + 1) + ' de ' + fotos.length + ')'); };
        poe();
        b.addEventListener('click', function () {
          // A mesma foto em outras cenas (a grade do fim) troca junto.
          const velha = fotoDa(v), nova = (v.i + 1) % fotos.length;
          for (const x of R.cenas) for (const w of x.fotos) if (w !== v && w.ev === v.ev && fotoDa(w) === velha) w.i = nova;
          v.i = nova;
          video = null;
          poe();
        });
      }
      const ok = el('button', 'rt-b rt-b1', q, 'Pronto, ver de novo');
      ok.type = 'button';
      ok.addEventListener('click', function () { q.remove(); poePausa(false); vaiPara(0); });
      h.focus();
    }

    // A tela não apaga no meio da história.
    /** @type {any} */
    let trava = null;
    const acorda = function () { if (vivo && !document.hidden && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (x) { if (vivo) trava = x; else x.release(); }).catch(function () { /* sem trava, segue */ }); };
    document.addEventListener('visibilitychange', acorda);
    dlg.addEventListener('close', function () { document.removeEventListener('visibilitychange', acorda); if (trava) trava.release().catch(function () { /* já solta */ }); });
    acorda();
    document.documentElement.style.overflow = 'hidden';
    dlg.tabIndex = -1;
    dlg.showModal();
    dlg.focus();
    mede();
    addEventListener('resize', mede);
    dlg.addEventListener('close', function () { removeEventListener('resize', mede); });
    adianta(0);
    Promise.race([Promise.all(['800 90px ' + TEXTO, '600 40px ' + TEXTO, '700 90px ' + MAO].map(function (f) { return document.fonts.load(f, 'aã'); })), new Promise(function (r) { setTimeout(r, 1500); })])
      .catch(function () { /* segue com a letra do aparelho */ }).then(function () { if (!vivo) return; ultimo = performance.now(); quadro = requestAnimationFrame(bate); });
  }

  /** @type {any} */ (window).fotosRetro = { abre: abre, monta: monta };
})();
`;

export const RETRO_JS = scriptAsset('retro', SCRIPT);
