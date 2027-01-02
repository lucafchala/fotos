// A retrospectiva, no navegador: histórias em tela cheia com as fotos do álbum, no espírito do
// Spotify Wrapped e do Recap do Google Fotos. Há três: a da turma (as capas dos eventos, na
// abertura do álbum), a de cada pessoa (o resultado da busca pelo rosto) e os melhores
// momentos (as favoritas, em qualquer galeria). No fim sai em vídeo vertical ou imagem,
// feitos no aparelho: nada vai ao servidor.
//
// Aqui mora o tocador: o relógio, os gestos, o som e o painel do fim. As cenas estão em
// cenas.js, a música em trilha.js, e o arquivo de vídeo em ../video.js, que vem à parte.
// Carregado no toque (src/ui/retro.js no álbum, videoDasFavoritas na galeria).

import { carrega, chaveDe, entre, fotoDa, guardadas, H, monta, pintaEm, solta, veste, W } from './cenas.js';
import { CSS } from './estilo.js';
import { TAXA, trilha } from './trilha.js';

const IC = {
  x: 'M6 6l12 12M18 6L6 18',
  pausa: 'M9 6v12M15 6v12',
  toca: 'M8 5.500v13l11-6.500z',
  som: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  mudo: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
};

/** @param {string} tag @param {string} [classe] @param {Node} [pai] @param {string} [texto] @returns {any} */
function el(tag, classe, pai, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto) e.textContent = texto;
  if (pai) pai.appendChild(e);
  return e;
}
/** @param {HTMLElement} bt @param {keyof typeof IC} nome */
function icone(bt, nome) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', IC[nome]);
  s.appendChild(p);
  bt.replaceChildren(s);
}

/** O aparelho comprime vídeo neste tamanho? @param {number} larg @param {number} alt */
async function sabeVideo(larg, alt) {
  if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return false;
  try { return !!(await VideoEncoder.isConfigSupported({ codec: 'avc1.640028', width: larg, height: alt, bitrate: 7_000_000, framerate: 30 })).supported; } catch { return false; }
}
/** E som? O iPhone só a partir do iOS 26: antes disso o vídeo sai mudo. */
async function sabeSom() {
  if (typeof AudioEncoder !== 'function') return false;
  try { return !!(await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: TAXA, numberOfChannels: 2, bitrate: 160_000 })).supported; } catch { return false; }
}

/** @type {Promise<any> | null} */
let pedido = null;
/** O montador de vídeo (../video.js), buscado uma vez. @returns {Promise<any>} */
function montador() {
  if (!pedido) pedido = new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = ENDERECO_DO_VIDEO;
    s.onload = () => ok(/** @type {any} */ (window).fotosVideo);
    s.onerror = () => { pedido = null; s.remove(); falha(new Error('rede')); };
    document.head.appendChild(s);
  });
  return pedido;
}

/**
 * @param {any} D a história: `pessoal` ou `melhores` (nenhum dos dois: a da turma), `titulo`,
 *   `selo`, `endereco`, `eventos` ([{ nome, ano, fotos: [{ id, k, sim, b, r }] }]), `capa`, `total`,
 *   `nEventos`, `som` (o AudioContext nascido no toque) e `volta` (o botão que recebe o foco
 *   no fim)
 */
function abre(D) {
  if (document.querySelector('dialog.rt')) return;
  const roupa = veste(D);
  if (!document.getElementById('rt-css')) el('style', '', document.head, CSS).id = 'rt-css';
  const dlg = el('dialog', 'rt', document.body), palco = el('div', 'rt-palco', dlg), tela = el('canvas', 'rt-tela', palco);
  dlg.setAttribute('aria-label', D.melhores ? 'Os melhores momentos' : D.pessoal ? 'A minha retrospectiva' : 'A nossa retrospectiva');
  tela.setAttribute('aria-hidden', 'true');
  const barras = el('div', 'rt-barras', palco);
  barras.setAttribute('aria-hidden', 'true');
  const [antes, depois, bSom, bPausa, bX] = [['rt-zona rt-antes', 'Voltar'], ['rt-zona rt-depois', 'Avançar'], ['rt-ic rt-som', ''], ['rt-ic rt-pausa', 'Pausar'], ['rt-ic rt-x', 'Fechar a retrospectiva']].map(([classe, nome]) => {
    const b = el('button', classe, palco);
    b.type = 'button';
    b.setAttribute('aria-label', nome);
    return b;
  });
  icone(bX, 'x');
  icone(bPausa, 'pausa');
  const fala = el('p', 'rt-fala', palco), espera = el('div', 'rt-espera', palco);
  fala.setAttribute('aria-live', 'polite');

  const R = monta(D);
  /** @type {{ nome: string, ini: number, fim: number, barra: HTMLElement }[]} */
  const grupos = [];
  for (const c of R.cenas) {
    const u = grupos[grupos.length - 1];
    if (u && u.nome === c.grupo) u.fim = c.ini + c.dur;
    else grupos.push({ nome: c.grupo, ini: c.ini, fim: c.ini + c.dur, barra: el('b', '', el('i', '', barras)) });
  }

  let T = 0, ultimo = 0, parado = false, segura = false, atual = -1, vivo = true, quadro = 0, fazendo = false;
  /** @type {HTMLElement | null} */
  let fim = null;
  /** @type {Blob | null} */
  let video = null;
  const c = tela.getContext('2d', { alpha: false });
  // A tela de verdade do aparelho, até o tamanho do vídeo.
  const mede = () => {
    const w = Math.min(W, Math.round(palco.clientWidth * Math.min(3, devicePixelRatio || 1)));
    if (tela.width !== w) { tela.width = w; tela.height = Math.round(w * H / W); }
  };
  // As fotos das próximas cenas vão chegando, e as que passaram saem da memória.
  /** @param {number} i */
  function adianta(i) {
    const perto = R.cenas.slice(Math.max(0, i - 1), i + 9).flatMap(x => x.fotos);
    solta(new Set(perto.map(chaveDe)));
    for (const v of perto) carrega(fotoDa(v), v.larg);
  }
  const traz = (/** @type {any[]} */ vagas) => Promise.all(vagas.map(v => carrega(fotoDa(v), v.larg)));
  const carregada = (/** @type {any} */ cena) => cena.fotos.every((/** @type {any} */ v) => { const g = guardadas.get(chaveDe(v)); return g && (g.im || g.falhou); });
  // Para o vídeo: nenhum quadro é pintado sem as fotos dele.
  let feita = -1;
  const preparaEm = (/** @type {number} */ t) => {
    let i = R.cenas.length - 1;
    while (i > 0 && R.cenas[i].ini > t) i--;
    if (i === feita) return null;
    feita = i;
    adianta(i);
    return traz(R.cenas.slice(Math.max(0, i - 1), i + 1).flatMap(x => x.fotos));
  };

  // ---- O som ----
  // O contexto de áudio nasce no toque (o iPhone só aceita assim) e chega em D.som. A
  // música segue o relógio da história: parou, para; pulou, pula.
  /** @type {AudioContext | null} */
  const ac = D.som || null;
  const vol = ac && ac.createGain();
  /** @type {AudioBuffer | null} */
  let musica = null;
  /** @type {AudioBufferSourceNode | null} */
  let fonte = null;
  let de = 0, desdeQuando = 0, mudo = false;
  try { mudo = localStorage.getItem('rt-mudo') === '1'; } catch { /* sem armazenamento */ }
  const comSom = trilha(R).then(m => { musica = m; }, () => { /* segue sem som */ });
  bSom.hidden = !ac;
  const poeMudo = (/** @type {boolean} */ m) => { mudo = m; if (vol) vol.gain.value = m ? 0 : .9; icone(bSom, m ? 'mudo' : 'som'); bSom.setAttribute('aria-label', m ? 'Ligar o som' : 'Tirar o som'); };
  poeMudo(mudo);
  bSom.addEventListener('click', () => {
    poeMudo(!mudo);
    if (ac && !mudo) ac.resume();
    try { localStorage.setItem('rt-mudo', mudo ? '1' : '0'); } catch { /* idem */ }
  });
  if (ac && vol) vol.connect(ac.destination);
  /** @param {boolean} anda */
  function afina(anda) {
    if (!ac || !vol || !musica) return;
    if (!anda) { if (ac.state === 'running') ac.suspend(); return; }
    if (ac.state === 'suspended') ac.resume();
    if (fonte && Math.abs(de + ac.currentTime - desdeQuando - T) < .1) return;
    if (fonte) { fonte.stop(); fonte.disconnect(); }
    fonte = ac.createBufferSource();
    fonte.buffer = musica;
    fonte.connect(vol);
    fonte.start(0, T);
    de = T;
    desdeQuando = ac.currentTime;
  }

  // ---- O relógio ----
  let travadoDesde = 0;
  /** @param {number} agora */
  function bate(agora) {
    quadro = requestAnimationFrame(bate);
    const d = Math.min(.1, (agora - ultimo) / 1000);
    ultimo = agora;
    if (fazendo) afina(false);
    if (fazendo || fim || document.hidden) return;
    const i = pintaEm(c, tela.width, R, T), cena = R.cenas[i], prox = R.cenas[i + 1];
    // A próxima cena só entra com as fotos dela; passados 6 s, segue sem.
    const pede = !carregada(cena) || (prox && T + d >= prox.ini && !carregada(prox));
    travadoDesde = pede ? travadoDesde || agora : 0;
    const trava = !!pede && agora - travadoDesde < 6000;
    espera.hidden = !(trava && agora - travadoDesde > 350);
    if (i !== atual) { atual = i; fala.textContent = cena.fala; adianta(i); }
    // A cena nova chega de baixo: os botões, no alto, mudam de cor quando ela os alcança.
    palco.classList.toggle('rt-claro', !!(cena.entra && T - cena.ini < .42 && R.cenas[i - 1] ? R.cenas[i - 1].claro : cena.claro));
    const anda = !trava && !parado && !segura;
    if (anda) T += d;
    afina(anda);
    for (const g of grupos) g.barra.style.transform = `scaleX(${entre(T, g.ini, g.fim)})`;
    if (T >= R.total) { T = R.total - .001; painel(); }
  }
  const vaiPara = (/** @type {number} */ t) => { T = Math.max(0, Math.min(R.total - .05, t)); if (fim) { fim.remove(); fim = null; } atual = -1; };
  const aoFim = () => { T = R.total - .001; painel(); };
  // Tocar à direita passa para a próxima parte; à esquerda, volta ao começo desta ou à de
  // antes. Na da turma, a montagem são dezenas de fotos: passa inteira.
  /** @param {1 | -1} d */
  function pula(d) {
    const partes = D.pessoal || D.melhores ? R.cenas.map(x => x.ini) : grupos.map(g => g.ini);
    let i = partes.length - 1;
    while (i > 0 && partes[i] > T + .01) i--;
    if (d < 0) vaiPara(T - partes[i] > 1.2 || !i ? partes[i] : partes[i - 1]);
    else if (partes[i + 1] !== undefined) vaiPara(partes[i + 1]);
    else aoFim();
  }
  const poePausa = (/** @type {boolean} */ p) => { parado = p; icone(bPausa, p ? 'toca' : 'pausa'); bPausa.setAttribute('aria-label', p ? 'Continuar' : 'Pausar'); };

  // ---- Os gestos: segurar pausa; soltar rápido é toque ----
  let desde = 0;
  for (const z of [antes, depois]) {
    z.addEventListener('pointerdown', () => { segura = true; desde = Date.now(); });
    z.addEventListener('click', (/** @type {MouseEvent} */ e) => { segura = false; if (!e.detail || Date.now() - desde < 350) { poePausa(false); pula(z === depois ? 1 : -1); } });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) z.addEventListener(ev, () => { segura = false; });
    z.addEventListener('contextmenu', (/** @type {Event} */ e) => e.preventDefault());
  }
  bPausa.addEventListener('click', () => poePausa(!parado));
  bX.addEventListener('click', () => dlg.close());
  dlg.addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
    if (fim || fazendo) return;
    if (e.key === 'ArrowRight') pula(1);
    else if (e.key === 'ArrowLeft') pula(-1);
    else if (e.key === ' ' && e.target !== bPausa && e.target !== bSom) poePausa(!parado);
    else if (e.key === 'm' || e.key === 'M') bSom.click();
    else return;
    e.preventDefault();
  });

  // ---- O fim: vídeo, imagem, trocar fotos ----
  const nome = D.melhores ? 'melhores-momentos' : 'retrospectiva';
  const podeMandar = (/** @type {File} */ arq) => { try { return !!navigator.canShare?.({ files: [arq] }); } catch { return false; } };
  /** @param {File} arq @param {any} botao */
  function manda(arq, botao) {
    if (podeMandar(arq)) {
      navigator.share({ files: [arq] }).catch(e => { if (e && e.name !== 'AbortError') botao.firstChild.textContent = 'Toque de novo para compartilhar'; });
      return;
    }
    const a = el('a', '', dlg);
    a.href = URL.createObjectURL(arq);
    a.download = arq.name;
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }
  async function painel() {
    if (fim) return;
    const meu = fim = el('div', 'rt-fim', palco);
    // Quem pulou até aqui vê o último quadro, e não o de onde estava.
    const noFim = () => { if (fim && vivo) pintaEm(c, tela.width, R, R.total - .001); };
    adianta(R.cenas.length - 1);
    noFim();
    traz(R.cenas[R.cenas.length - 1].fotos).then(noFim);
    palco.classList.remove('rt-claro');
    for (const g of grupos) g.barra.style.transform = 'scaleX(1)';
    // 1080 × 1920; no aparelho que não dá conta, 720 × 1280.
    const [grande, pequeno, comAac] = await Promise.all([sabeVideo(W, H), sabeVideo(720, 1280), sabeSom()]);
    if (!meu || !meu.isConnected) return;
    /** @type {number[]} */
    const larguras = [];
    if (grande) larguras.push(W);
    if (pequeno) larguras.push(720);
    const botao = (/** @type {string} */ txt, /** @type {Node} */ pai, /** @type {string} */ classe, /** @type {() => void} */ f) => { const b = el('button', 'rt-b ' + classe, pai); b.type = 'button'; el('span', '', b, txt); b.addEventListener('click', f); return b; };
    const arquivo = () => new File([/** @type {Blob} */ (video)], nome + '.mp4', { type: 'video/mp4' });
    const txtVideo = () => (podeMandar(arquivo()) ? 'Compartilhar o vídeo' : 'Baixar o vídeo');
    /** @type {any} */
    let bv = null;
    if (larguras.length) bv = botao(video ? txtVideo() : 'Fazer o vídeo para os stories', meu, 'rt-b1 rt-prog', async () => {
      if (fazendo) return;
      if (video) { manda(arquivo(), bv); return; }
      fazendo = true;
      const diz = (/** @type {string} */ t) => { bv.firstChild.textContent = t; };
      diz('Montando o vídeo…');
      let semRede = false;
      const folha = document.createElement('canvas'), g = folha.getContext('2d', { alpha: false });
      try {
        const [{ fazVideo }] = await Promise.all([montador(), comSom]);
        for (const w of larguras) {
          if (video || !vivo) break;
          folha.width = w; folha.height = w * H / W;
          feita = -1;
          try {
            video = await fazVideo({ tela: folha, segundos: R.total, musica: comAac ? musica : null, prepara: preparaEm, desenha: (/** @type {number} */ s) => pintaEm(g, w, R, s), avisa: (/** @type {number} */ p) => { bv.style.setProperty('--p', String(p)); diz(`Montando o vídeo… ${Math.round(p * 100)}%`); return vivo; } });
          } catch { /* tenta a resolução menor */ }
        }
      } catch { semRede = true; }
      folha.width = folha.height = 0;
      fazendo = false;
      if (!vivo) return;
      bv.style.removeProperty('--p');
      adianta(R.cenas.length - 1);
      bv.disabled = !video && !semRede;
      diz(video ? txtVideo() : semRede ? 'Sem conexão. Toque de novo' : 'Não deu para montar o vídeo neste aparelho');
      if (video) fala.textContent = 'O vídeo está pronto.';
    });
    const linha = el('div', 'rt-linha', meu);
    const bi = botao('Compartilhar a imagem', bv ? linha : meu, bv ? 'rt-b2' : 'rt-b1', () => {
      if (fazendo) return;
      const x = document.createElement('canvas');
      x.width = W; x.height = H;
      pintaEm(x.getContext('2d', { alpha: false }), W, R, R.total - .001);
      x.toBlob(b => { if (b) manda(new File([b], nome + '.jpg', { type: 'image/jpeg' }), bi); }, 'image/jpeg', .92);
    });
    if (!bv) meu.insertBefore(bi, linha);
    if (D.pessoal) botao('Trocar fotos', linha, 'rt-b2', escolhe);
    botao('Ver de novo', linha, 'rt-b2', () => { if (!fazendo) { poePausa(false); vaiPara(0); } });
    el('p', 'rt-nota', meu, 'Feito no seu aparelho. Nada é enviado: só sai daqui se você compartilhar.' + (bv && !comAac ? ' Aqui o vídeo sai sem som: ponha uma música no Instagram.' : ''));
    (bv || bi).focus({ preventScroll: true });
  }

  // Não gostou de uma foto? Cada toque põe a próxima do mesmo evento.
  function escolhe() {
    if (fazendo) return;
    const q = el('div', 'rt-escolhe', palco), h = el('h2', '', q, 'Trocar fotos');
    h.tabIndex = -1;
    el('p', '', q, 'Toque numa foto para pôr outra do mesmo evento.');
    const grade = el('div', 'rt-grade', q);
    /** @type {any[]} */
    const vistas = [];
    for (const cena of R.cenas) for (const v of cena.troca || []) {
      const fotos = v.ev.fotos;
      if (fotos.length < 2 || cena.grupo === 'fim' || vistas.some(x => x.ev === v.ev && fotoDa(x) === fotoDa(v))) continue;
      vistas.push(v);
      const b = el('button', 'rt-opc', grade), im = el('img', '', b);
      b.type = 'button';
      im.alt = '';
      el('span', '', b, v.ev.nome);
      const poe = () => {
        const f = fotoDa(v);
        im.src = `/f/${encodeURIComponent(f.id)}/400${f.k ? `?k=${encodeURIComponent(f.k)}` : ''}`;
        b.setAttribute('aria-label', `Trocar a foto: ${v.ev.nome} (${v.i % fotos.length + 1} de ${fotos.length})`);
      };
      poe();
      b.addEventListener('click', () => {
        // A mesma foto em outras cenas (a grade do fim) troca junto.
        const velha = fotoDa(v), nova = (v.i + 1) % fotos.length;
        for (const w of R.cenas.flatMap(x => x.fotos)) if (w !== v && w.ev === v.ev && fotoDa(w) === velha) w.i = nova;
        v.i = nova;
        video = null;
        poe();
      });
    }
    const ok = el('button', 'rt-b rt-b1', q, 'Pronto, ver de novo');
    ok.type = 'button';
    ok.addEventListener('click', () => { q.remove(); poePausa(false); vaiPara(0); });
    h.focus();
  }

  // ---- Abrir e fechar ----
  /** @type {WakeLockSentinel | null} */
  let trava = null;
  // A tela não apaga no meio da história, e o som não toca com a aba escondida.
  const visto = () => {
    if (document.hidden) { afina(false); return; }
    if (vivo) navigator.wakeLock?.request('screen').then(x => { if (vivo) trava = x; else x.release(); }).catch(() => { /* sem trava, segue */ });
  };
  document.addEventListener('visibilitychange', visto);
  addEventListener('resize', mede);
  dlg.addEventListener('close', () => {
    vivo = false;
    cancelAnimationFrame(quadro);
    document.removeEventListener('visibilitychange', visto);
    removeEventListener('resize', mede);
    trava?.release().catch(() => { /* já solta */ });
    ac?.close();
    guardadas.clear();
    dlg.remove();
    document.documentElement.style.overflow = '';
    if (D.volta && D.volta.isConnected) D.volta.focus();
  });
  visto();
  document.documentElement.style.overflow = 'hidden';
  dlg.style.setProperty('--rt-sol', roupa.sol);
  dlg.tabIndex = -1;
  dlg.showModal();
  dlg.focus();
  mede();
  adianta(0);
  // A letra certa antes do primeiro quadro; passado 1,5 s, a do aparelho.
  Promise.race([Promise.all(roupa.letras.map(f => document.fonts.load(f, 'aã'))), new Promise(r => { setTimeout(r, 1500); })])
    .catch(() => { /* a do aparelho */ }).then(() => { if (vivo) { ultimo = performance.now(); quadro = requestAnimationFrame(bate); } });
}

/** @type {any} */ (window).fotosRetro = { abre };
