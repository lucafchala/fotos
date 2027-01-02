// A trilha da retrospectiva: música original, composta pelo código e tocada pelo próprio
// navegador. Sem arquivo para baixar e sem direito autoral de ninguém. As cenas duram
// batidas inteiras, então as fotos trocam no tempo da música.
//
// Cada som é calculado uma vez e somado onde toca: 35 s de música saem em menos de 1 s. Do
// WebAudio só vêm a sala (eco do ambiente) e o compressor.

export const BATIDA = 60 / 124;
// Ré, Lá, Si menor, Sol: um compasso cada. Números MIDI, do grave ao agudo.
const ACORDES = [[50, 57, 62, 66, 69], [45, 57, 61, 64, 69], [47, 54, 59, 62, 69], [43, 55, 59, 62, 66]];
// O que toca em cada parte da história.
const CHEIO = { bumbo: 1, palma: 1, chimbal: 1, baixo: 1, dedilha: 1 };
const ARRANJO = {
  abertura: { dedilha: 1.3 }, numeros: { bumbo: 1, palma: 1, baixo: 1 }, comeco: { bumbo: 1, chimbal: .7, baixo: 1, dedilha: .7 },
  montagem: CHEIO, campeao: Object.assign({ canto: 1 }, CHEIO), achei: {}, fim: CHEIO,
};
export const TAXA = 48000;
/**
 * @param {{ total: number, cenas: { grupo: string, ini: number, dur: number }[] }} R
 * @returns {Promise<AudioBuffer | null>}
 */
export async function trilha(R) {
  const Fora = window.OfflineAudioContext || /** @type {any} */ (window).webkitOfflineAudioContext;
  if (!Fora) return null;
  const N = Math.ceil(R.total * TAXA), DOIS_PI = 2 * Math.PI;
  const novo = function () { return new Float32Array(N); };
  const batE = novo(), batD = novo(), musE = novo(), musD = novo(), envio = novo(), dedos = novo();
  const hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  // Chiado sempre igual: o vídeo sai idêntico ao que se ouviu.
  let semente = 7;
  const sorte = function () { semente = (semente * 16807) % 2147483647; return semente / 1073741824 - 1; };
  const som = function (dur, f) { const a = new Float32Array(Math.round(dur * TAXA)); for (let i = 0; i < a.length; i++) a[i] = f(i / TAXA, i); return a; };
  // Filtro de dois polos; a frequência pode andar (f1) ao longo do som.
  const filtra = function (a, tipo, f0, q, f1) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    for (let i = 0; i < a.length; i++) {
      if (!i || (f1 && i % 64 === 0)) {
        const w = DOIS_PI * Math.min(.45, (f1 ? f0 * Math.pow(f1 / f0, i / a.length) : f0) / TAXA), al = Math.sin(w) / (2 * q), co = Math.cos(w), d = 1 + al;
        if (tipo === 'grave') { b0 = b2 = (1 - co) / 2 / d; b1 = (1 - co) / d; } else if (tipo === 'agudo') { b0 = b2 = (1 + co) / 2 / d; b1 = -(1 + co) / d; } else { b0 = al / d; b1 = 0; b2 = -al / d; }
        a1 = -2 * co / d; a2 = (1 - al) / d;
      }
      const x = a[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      a[i] = y;
    }
    return a;
  };
  // Soma um som pronto na música, no tempo t; lado vai de -1 a 1, e sala é quanto vai para o eco do ambiente.
  const poe = function (e, d, a, t, v, lado, sala) {
    const i0 = Math.round(t * TAXA), ve = v * Math.min(1, 1 - (lado || 0)), vd = v * Math.min(1, 1 + (lado || 0)), vs = v * (sala || 0);
    for (let i = Math.max(0, -i0), n = Math.min(a.length, N - i0); i < n; i++) { const x = a[i]; e[i0 + i] += x * ve; if (d) d[i0 + i] += x * vd; if (vs) envio[i0 + i] += x * vs; }
  };

  // ---- Os sons ----
  let fase = 0;
  const bumbo = som(.36, function (t) { fase += (46 + 112 * Math.exp(-t / .028)) / TAXA; return Math.sin(DOIS_PI * fase) * Math.exp(-t / .09) + sorte() * .25 * Math.exp(-t / .003); });
  const fechado = filtra(som(.05, function (t) { return sorte() * Math.exp(-t / .011); }), 'agudo', 8200, .7);
  const aberto = filtra(som(.2, function (t) { return sorte() * Math.exp(-t / .045); }), 'agudo', 6800, .7);
  const palma = filtra(som(.24, function (t) { return sorte() * (t < .011 ? 1 - t / .011 * .8 : t < .023 ? 1 - (t - .011) / .012 * .8 : Math.exp(-(t - .023) / .055)); }), 'meio', 1600, .8);
  const prato = filtra(som(1.6, function (t) { return sorte() * Math.exp(-t / .42); }), 'agudo', 3400, .7);
  const baque = som(.9, function (t) { return Math.sin(DOIS_PI * (52 * t + 1.1 * (1 - Math.exp(-t / .05)))) * Math.exp(-t / .24); });
  const virada = filtra(som(BATIDA * 4, function (t) { return sorte() * Math.pow(t / (BATIDA * 4), 2.2); }), 'meio', 380, 1.2, 7200);
  /** @type {Record<string, Float32Array>} */
  const feitos = {};
  const uma = function (chave, f) { return feitos[chave] || (feitos[chave] = f()); };
  const triangulo = function (f) { return Math.abs(f - Math.floor(f + .5)) * 4 - 1; };
  const dedo = function (m) { return uma('d' + m, function () { const f = hz(m); return som(.62, function (t) { return (triangulo(f * t) + .35 * Math.sin(DOIS_PI * f * 2 * t) * Math.exp(-t / .07)) * Math.min(1, t / .003) * Math.exp(-t / .13); }); }); };
  const baixo = function (m) { return uma('b' + m, function () { const f = hz(m), n = BATIDA * .24; return filtra(som(n + .08, function (t) { return ((f * t % 1 < .5 ? .5 : -.5) + Math.sin(DOIS_PI * f * t)) * Math.min(1, t / .005) * (t > n ? Math.exp(-(t - n) / .018) : 1); }), 'grave', 460, .8); }); };
  // O acorde sustentado: serras levemente desafinadas, uma para cada lado.
  const cama = function (q, lado, f0, f1, batidas) {
    return uma('c' + q + lado + f0 + f1 + batidas, function () {
      const n = batidas * BATIDA, passos = ACORDES[q].map(function (m) { return hz(m) * Math.pow(2, lado * 7 / 1200) / TAXA; }), fases = passos.map(function (_, i) { return i * .37 % 1; });
      return filtra(som(n + .3, function (t) {
        let s = 0;
        for (let i = 0; i < fases.length; i++) {
          const d = passos[i];
          let p = fases[i] + d;
          if (p >= 1) p -= 1;
          fases[i] = p;
          // Arredonda o salto da serra, que sem isto vira apito.
          s += 2 * p - 1 - (p < d ? 2 * p / d - p / d * p / d - 1 : p > 1 - d ? (p - 1) / d * (p - 1) / d + 2 * (p - 1) / d + 1 : 0);
        }
        return s * Math.min(1, t / .06) * (t > n ? Math.exp(-(t - n) / .07) : 1);
      }), 'grave', f0, .7, f1);
    });
  };

  // ---- A partitura, batida por batida ----
  const naParte = function (t) { let x = R.cenas[0]; for (const q of R.cenas) if (q.ini <= t + .01) x = q; return x; };
  const comecos = R.cenas.filter(function (x, i) { return !i || R.cenas[i - 1].grupo !== x.grupo; });
  const n = Math.round(R.total / BATIDA), silencio = comecos[comecos.length - 1].ini + BATIDA * 4, bumbos = [];
  for (let k = 0; k < n; k++) {
    const t = k * BATIDA, x = naParte(t), a = t >= silencio - .01 ? {} : ARRANJO[x.grupo] || {}, q = Math.floor(k / 4) % 4, ac = ACORDES[q];
    if (k % 4 === 0) {
      const calma = x.grupo === 'achei', abre = x.grupo === 'abertura', dur = Math.min(4, n - k), f = abre ? (k ? [900, 2800] : [420, 900]) : calma ? [700, 1100] : [1300, 1800], v = abre || calma ? .15 : .085;
      poe(musE, null, cama(q, -1, f[0], f[1], dur), t, v, 0, .3);
      poe(musD, null, cama(q, 1, f[0], f[1], dur), t, v, 0, .3);
    }
    if (a.bumbo) { poe(batE, batD, bumbo, t, .78); bumbos.push(t); }
    if (a.palma && k % 2) poe(batE, batD, palma, t, .85, 0, .22);
    if (a.chimbal) {
      for (let i = 0; i < 4; i++) poe(batE, batD, fechado, t + i * BATIDA / 4, (i % 2 ? .1 : .17) * a.chimbal, .2);
      poe(batE, batD, aberto, t + BATIDA / 2, .26 * a.chimbal, -.15);
    }
    // O baixo entra no contratempo, entre um bumbo e outro.
    if (a.baixo) [.5, .75].forEach(function (d, i) { poe(musE, musD, baixo(ac[0] - (ac[0] > 48 ? 12 : 0)), t + d * BATIDA, i ? .3 : .42); });
    if (a.dedilha) [0, .5].forEach(function (d, i) { const s = dedo(ac[[1, 3, 2, 4, 3, 4, 2, 3][(k % 4) * 2 + i]] + 12), v = .2 * a.dedilha; poe(musE, musD, s, t + d * BATIDA, v, i ? .35 : -.35, .5); poe(dedos, null, s, t + d * BATIDA, v); });
    if (a.canto && k % 2 === 0) poe(musE, musD, dedo(ac[(k / 2) % 2 ? 4 : 3] + 24), t, .13, .1, .6);
  }
  // As viradas: o chiado sobe antes de cada parte, e ela abre com um prato.
  const abreCom = function (t) { poe(batE, batD, virada, t - BATIDA * 4, .5, 0, .2); poe(batE, batD, prato, t, .34, 0, .25); poe(batE, batD, baque, t, .5); };
  const solta = function (t, v) { ACORDES[0].forEach(function (m, i) { poe(musE, musD, dedo(m + 12), t + i * .035, v, (i - 2) * .25, .9); }); };
  comecos.forEach(function (x, i) {
    if (i && (x.grupo === 'numeros' || x.grupo === 'montagem' || x.grupo === 'fim')) abreCom(x.ini);
    if (x.grupo === 'achei') { abreCom(x.ini + BATIDA * 8); solta(x.ini + BATIDA * 8, .34); }
  });
  solta(silencio, .36);

  // O eco do dedilhado, e a música que abaixa a cada bumbo.
  const atras = Math.round(BATIDA * .75 * TAXA);
  for (let i = atras; i < N; i++) { dedos[i] += dedos[i - atras] * .36; const e = dedos[i - atras] * .3; musE[i] += e; musD[i] += e; }
  for (const t of bumbos) {
    const i0 = Math.round(t * TAXA), m = Math.round(BATIDA * .62 * TAXA);
    for (let i = 0; i < m && i0 + i < N; i++) { const g = .4 + .6 * i / m; musE[i0 + i] *= g; musD[i0 + i] *= g; envio[i0 + i] *= g; }
  }
  for (let i = 0; i < N; i++) { batE[i] += musE[i]; batD[i] += musD[i]; }

  const c = new Fora(2, N, TAXA), seco = c.createBuffer(2, N, TAXA), manda = c.createBuffer(1, N, TAXA), ar = c.createBuffer(2, TAXA * 1.6, TAXA);
  seco.copyToChannel(batE, 0); seco.copyToChannel(batD, 1); manda.copyToChannel(envio, 0);
  for (let k = 0; k < 2; k++) { const d = ar.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = sorte() * Math.pow(1 - i / d.length, 3.4); }
  const toca = function (b) { const s = c.createBufferSource(); s.buffer = b; s.start(0); return s; };
  const mesa = c.createDynamicsCompressor(), sala = c.createConvolver(), quanto = c.createGain();
  mesa.threshold.value = -14; mesa.ratio.value = 3.5; mesa.attack.value = .005; mesa.release.value = .14;
  sala.buffer = ar;
  quanto.gain.value = .55;
  toca(seco).connect(mesa);
  toca(manda).connect(sala);
  sala.connect(quanto);
  quanto.connect(mesa);
  mesa.connect(c.destination);
  const pronta = await c.startRendering();
  // No volume certo, sem estourar, e sumindo no fim.
  let pico = 0;
  for (let k = 0; k < 2; k++) { const d = pronta.getChannelData(k); for (let i = 0; i < d.length; i++) pico = Math.max(pico, Math.abs(d[i])); }
  for (let k = 0; k < 2; k++) { const d = pronta.getChannelData(k), v = .95 / (pico || 1), f = TAXA * .9; for (let i = 0; i < d.length; i++) d[i] *= v * Math.min(1, (d.length - i) / f); }
  return pronta;
}
