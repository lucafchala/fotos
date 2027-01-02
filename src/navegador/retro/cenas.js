// As cenas da retrospectiva: quais fotos entram, em que ordem e por quanto tempo (monta), e
// como cada uma é pintada (pintaEm). Tudo num canvas de 1080 × 1920, com o tempo vindo de
// fora: a tela, o vídeo e a imagem saem do mesmo desenho.

import { PALETA_ALBUM } from '../../config.js';
import { redeLenta } from '../rede.js';
import { BATIDA } from './trilha.js';

// As cores e a letra do álbum; a galeria comum traz as dela (D.cor, D.letra).
const DO_ALBUM = { sol: PALETA_ALBUM.sol, azul: PALETA_ALBUM.azul, noite: PALETA_ALBUM.bg, papel: '#efe7da', claro: PALETA_ALBUM.txt };
let COR = DO_ALBUM, TEXTO = "'Open Sans', sans-serif";
const MAO = "'Caveat', cursive";
/** As cores e a letra desta história (a galeria comum traz as dela). */
export function veste(D) {
  COR = Object.assign({}, DO_ALBUM, D.cor);
  TEXTO = D.letra || "'Open Sans', sans-serif";
  return { sol: COR.sol, letras: ['800 90px ' + TEXTO, '600 40px ' + TEXTO, '700 90px ' + MAO] };
}
export const W = 1080, H = 1920;
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- Contas de animação ----
export const entre = function (t, a, b) { return Math.min(1, Math.max(0, (t - a) / (b - a))); };
const facil = function (p) { return 1 - Math.pow(1 - p, 3); };
const suave = function (p) { return p * p * (3 - 2 * p); };
const mola = function (p) { return 1 + 2.3 * Math.pow(p - 1, 3) + 1.3 * Math.pow(p - 1, 2); };
const vai = function (a, b, p) { return a + (b - a) * p; };

// ---- As fotos ----
// Do próprio site (/f/, com a assinatura), então o canvas aceita virar arquivo.
const LENTA = redeLenta();
/** @type {Map<string, any>} */
export const guardadas = new Map();
export function carrega(foto, larg) {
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
export function solta(ficam) { guardadas.forEach(function (g, chave) { if (!ficam.has(chave)) guardadas.delete(chave); }); }
export const chaveDe = function (v) { return fotoDa(v).id + '/' + (LENTA ? 800 : v.larg); };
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
  if (!ca || !cb) return b;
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
/**
 * Uma cena. `desenha(t)` pinta o instante t (em segundos, contado do começo dela); `fotos` são as
 * vagas que ela usa, e `troca`, as que a pessoa pode trocar; `fala` é o que o leitor de tela diz.
 * @typedef {{ grupo: string, dur: number, fotos: any[], fala: string, desenha: (t: number) => void,
 *   troca?: any[], entra?: string, claro?: boolean, ini?: number }} Cena
 */
// Uma vaga é o lugar de uma foto; trocar a foto é passar para a próxima do mesmo evento.
function vaga(ev, i, larg) { return { ev: ev, i: i || 0, larg: larg || 1200 }; }
export const fotoDa = function (v) { return v.ev.fotos[v.i % v.ev.fotos.length]; };
const imagem = function (v) { return pronta(fotoDa(v), v.larg); };
const rosto = function (f) { return Array.isArray(f.b) && f.b.length === 4 ? f.b : null; };

export function monta(D) {
  if (D.melhores) return emenda(momentos(D));
  const evs = D.eventos, eu = D.pessoal, cenas = [];
  const ultimo = evs[evs.length - 1];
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
  const passo = BATIDA * (eu || meio.length <= 15 ? 2 : 1);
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
  return emenda(cenas);
}
// Cada parte termina num compasso inteiro: o que faltar fica com a última foto da montagem.
function emenda(cenas) {
  const m = cenas.filter(function (c) { return c.grupo === 'montagem'; }), sobra = Math.round(m.reduce(function (s, c) { return s + c.dur; }, 0) / BATIDA) % 4;
  if (sobra) m[m.length - 1].dur += (4 - sobra) * BATIDA;
  let t = 0;
  for (const c of cenas) { c.ini = t; t += c.dur; }
  return { cenas: cenas, total: t };
}
// Até n, espalhadas pela lista inteira (a primeira e a última sempre entram).
function espalha(lista, n) { return lista.length <= n ? lista : Array.from({ length: n }, function (_, i) { return lista[Math.round(i * (lista.length - 1) / (n - 1))]; }); }

// Os melhores momentos: as favoritas de uma galeria, na ordem dela. O desenho varia para
// não cansar: uma foto sozinha, duas deitadas empilhadas, três impressas.
function momentos(D) {
  const vs = espalha(D.eventos[0].fotos, 24).map(function (f) { return vaga({ nome: '', fotos: [f] }); });
  const passo = BATIDA * (vs.length <= 8 ? 4 : 2), deitada = function (v) { return fotoDa(v).r > 1.15; };
  /** @type {Cena[]} */
  const cenas = [abertura(D, vaga({ nome: '', fotos: [fotoDa(vs[0])] }, 0, 2048))];
  for (let i = vs.length > 5 ? 1 : 0, n = 0; i < vs.length; n++) {
    if (n % 3 === 1 && vs.length > 5 && i + 1 < vs.length && deitada(vs[i]) && deitada(vs[i + 1])) { cenas.push(duas([vs[i], vs[i + 1]], BATIDA * 4)); i += 2; } else if (n % 6 === 5 && i + 2 < vs.length) { cenas.push(tres([vs[i], vs[i + 1], vs[i + 2]], BATIDA * 4)); i += 3; } else { cenas.push(doEvento({ nome: '', ano: '' }, vs[i], passo, n)); i++; }
  }
  cenas.push(fecho(D, espalha(vs, vs.length >= 9 ? 9 : vs.length >= 6 ? 6 : 4).map(function (v) { return vaga(v.ev, 0, 640); })));
  return cenas;
}
function duas(vs, dur) {
  return { grupo: 'montagem', dur: dur, fotos: vs, fala: 'Duas fotos', desenha: function (t) {
    pinta(COR.papel);
    vs.forEach(function (v, i) {
      const g = imagem(v);
      if (!g) return;
      const h = Math.min(850, W / (g.im.naturalWidth / g.im.naturalHeight)), p = calmo ? 1 : facil(entre(t, i * .18, i * .18 + .45));
      cobre(g, (1 - p) * (i ? W : -W), i ? H / 2 + 14 : H / 2 - 14 - h, W, h, 1 + (calmo ? 0 : t * .015));
    });
  } };
}
function tres(vs, dur) {
  return { grupo: 'montagem', dur: dur, fotos: vs, fala: 'Três fotos', desenha: function (t) {
    fundo(imagem(vs[0]), .45);
    [[350, 560, 720, -7], [730, 980, 720, 6], [470, 1420, 740, -3]].forEach(function (c, i) {
      const p = calmo ? 1 : mola(entre(t, i * .22, i * .22 + .55));
      if (p > 0) papel(imagem(vs[i]), c[0], c[1] + (1 - p) * 900, c[2], c[3] * p, '', 760);
    });
  } };
}

const chamada = function (D) { return D.melhores ? 'os melhores momentos' : D.pessoal ? 'a minha retrospectiva' : 'a nossa retrospectiva'; };
function abertura(D, v) {
  return { grupo: 'abertura', dur: BATIDA * 8, fotos: [v], troca: D.capa ? [] : [v], fala: D.titulo + ': ' + chamada(D), desenha: function (t) {
    const g = imagem(v), b = g && rosto(fotoDa(v));
    pinta(COR.noite);
    cobre(g, 0, 0, W, H, vai(1.14, 1, facil(t / (BATIDA * 8))), b ? b[0] + b[2] / 2 : .5, .45);
    const s = ctx.createLinearGradient(0, 500, 0, H);
    s.addColorStop(0, 'rgba(10,10,10,0)'); s.addColorStop(.55, 'rgba(10,10,10,.82)'); s.addColorStop(1, 'rgba(10,10,10,.96)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 500, W, H - 500);
    if (D.semMao) escreve(chamada(D), 84, 1530, { tam: 76, peso: 500, cor: COR.sol, max: 1, t: t - .7 }); else aMao(chamada(D), 84, 1560, 124, COR.sol, t - .9, true);
    const topo = escreve(D.titulo, 80, 1400, { tam: 168, cor: COR.claro, max: 2, t: t - .25 });
    if (D.selo) escreve(D.selo, 84, topo - 26, { tam: 42, peso: 600, cor: COR.sol, max: 1, t: t - .1 });
  } };
}

function numeros(D, vs) {
  const alvo = D.pessoal ? D.total : D.nEventos;
  const depois = D.pessoal ? 'de ' + numero(D.nEventos) + (D.nEventos === 1 ? ' evento' : ' eventos') : D.anos || 'de uma história só';
  return { grupo: 'numeros', claro: true, entra: 'cortina', dur: BATIDA * 8, fotos: vs, fala: (D.pessoal ? 'Eu apareci em ' : 'Foram ') + numero(alvo) + (D.pessoal ? ' fotos, ' : ' eventos, ') + depois, desenha: function (t) {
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
  return { grupo: 'comeco', claro: true, entra: 'cortina', dur: BATIDA * 8, fotos: [v], troca: [v], fala: 'Onde tudo começou: ' + ev.nome + (ev.ano ? ', ' + ev.ano : ''), desenha: function (t) {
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
  return { grupo: 'montagem', dur: dur, fotos: [v], troca: [v], fala: ev.nome ? (i ? ev.nome : 'Os eventos: ' + ev.nome) : 'Foto ' + (i + 1), entra: i ? '' : 'fundo', desenha: function (t) {
    const g = imagem(v), meio = ev.nome ? 860 : H / 2;
    fundo(g, .5);
    if (g) {
      const soco = calmo ? 1 : vai(1.09, 1, facil(entre(t, 0, .32))) + t * .02, r = g.im.naturalWidth / g.im.naturalHeight, b = rosto(fotoDa(v));
      if (r < .85) cobre(g, 0, 0, W, H, soco, b ? b[0] + b[2] / 2 : .5, b ? b[1] + b[3] / 2 : .45);
      else { const h = Math.min(1100, Math.max(W / r, ev.nome ? 860 : 0)); cobre(g, 0, meio - h / 2, W, h, soco, b ? b[0] + b[2] / 2 : .5, .5); }
    }
    if (!ev.nome) return;
    const s = ctx.createLinearGradient(0, 1180, 0, H);
    s.addColorStop(0, 'rgba(10,10,10,0)'); s.addColorStop(.5, 'rgba(10,10,10,.8)'); s.addColorStop(1, 'rgba(10,10,10,.9)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 1180, W, H - 1180);
    const topo = escreve(ev.nome, 80, 1610, { tam: 104, cor: COR.claro, max: 2 });
    if (ev.ano) escreve(ev.ano, 84, topo - 22, { tam: 50, peso: 700, cor: COR.sol, max: 1 });
  } };
}

function cartaoDoAno(ano) {
  return { grupo: 'montagem', dur: BATIDA * 2, fotos: [], fala: ano, desenha: function (t) {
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
  return { grupo: 'campeao', entra: 'cortina', dur: BATIDA * 8, fotos: vs, troca: vs, fala: 'Onde mais apareci: ' + ev.nome + ', ' + n + ' fotos', desenha: function (t) {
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
  return { grupo: 'achei', entra: 'fundo', dur: BATIDA * 12, fotos: [v], troca: [v], fala: 'No meio de todo mundo, achei.', desenha: function (t) {
    const g = imagem(v), b = rosto(fotoDa(v));
    pinta(COR.noite);
    if (!g || !b) return;
    const im = g.im, e0 = W / im.naturalWidth, e1 = Math.min(420 / (b[2] * im.naturalWidth), e0 * 9), p = calmo ? 1 : suave(entre(t, BATIDA * 3, BATIDA * 7.6));
    const e = e0 * Math.pow(e1 / e0, p), fx = (b[0] + b[2] / 2) * im.naturalWidth, fy = (b[1] + b[3] / 2) * im.naturalHeight;
    const cx = vai(im.naturalWidth / 2, fx, p), cy = vai(im.naturalHeight / 2, fy, p), y = 940;
    if (p < 1) { ctx.globalAlpha = 1 - p; ctx.drawImage(g.fundo, -40, -40, W + 80, H + 80); pinta('rgba(10,10,10,.55)'); ctx.globalAlpha = 1; }
    ctx.drawImage(im, W / 2 - cx * e, y - cy * e, im.naturalWidth * e, im.naturalHeight * e);
    const s = ctx.createLinearGradient(0, 1150, 0, H);
    s.addColorStop(0, 'rgba(10,10,10,0)'); s.addColorStop(.45, 'rgba(10,10,10,.7)'); s.addColorStop(1, 'rgba(10,10,10,.92)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 1150, W, H - 1150);
    const some = 1 - entre(t, BATIDA * 3, BATIDA * 4);
    if (some > 0 && !calmo) { ctx.globalAlpha = some; escreve('No meio de todo mundo…', 80, 1560, { tam: 104, cor: COR.claro, max: 2, t: t - .3 }); ctx.globalAlpha = 1; }
    const q = calmo ? 1 : facil(entre(t, BATIDA * 8, BATIDA * 9.2));
    if (q > 0) {
      ctx.strokeStyle = COR.sol; ctx.lineWidth = 14; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(W / 2, y, b[2] * im.naturalWidth * e1 * .82, b[3] * im.naturalHeight * e1 * .78, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q);
      ctx.stroke();
      aMao('achei!', 90, 1600, 230, COR.sol, t - BATIDA * 8, true);
    }
  } };
}

function fecho(D, vs) {
  const cols = vs.length === 4 ? 2 : 3, lado = (W - 160 - 2 * 16) / cols, linhas = Math.ceil(vs.length / cols), alt = Math.min(lado * 1.2, (linhas > 3 ? 1000 : 1060) / linhas - 16);
  const frase = D.pessoal ? numero(D.total) + (D.total === 1 ? ' foto minha' : ' fotos minhas') + (D.nEventos > 1 ? ', ' + numero(D.nEventos) + ' eventos' : '') : D.credito || 'E tem muito mais';
  const convite = D.pessoal ? 'Ache as suas em' : D.melhores ? 'Veja todas em' : 'Veja em';
  return { grupo: 'fim', entra: 'cortina', dur: BATIDA * 8, fotos: vs, troca: vs, fala: frase + '. ' + convite + ' ' + D.endereco, desenha: function (t) {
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
    escreve(convite, 84, y + 74, { tam: 42, peso: 500, cor: '#cfc9c2', max: 1, t: t - .85 });
    escreve(D.endereco, 80, y + 156, { tam: 76, cor: COR.sol, max: 1, t: t - .95 });
  } };
}

// Um instante da história inteira, em c. É o mesmo para a tela, o vídeo e a imagem.
export function pintaEm(c, larg, R, T) {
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
