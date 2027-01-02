// O dono monta o mosaico. Escolhida a foto da turma, o resultado aparece em segundos, desenhado com
// as prévias borradas, sem baixar foto nenhuma. Só ao publicar o navegador baixa as miniaturas,
// desenha os ladrilhos de cada nível de zoom e manda tudo num pacote (src/mosaico.js).

import { bytesDoHash } from '../../borrao.js';
import { BLOCO_X, BLOCO_Y, CELA_A, CELA_L, LADRILHO, niveis, tamanhoDaGrade } from '../../mosaico-regras.js';
import { desenhaBorrao, desenhaFoto, emBlob, puxaCores, puxaDo, tela } from './desenho.js';
import { coresDaFoto, encaixa, FX, FY, K } from './encaixe.js';

/** @type {{ slug: string, album: string, tem: boolean }} */
const D = JSON.parse(/** @type {HTMLElement} */ (document.getElementById('mt-dados')).textContent || '{}');
const por = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const num = (/** @type {number} */ n) => n.toLocaleString('pt-BR');
const API = `/api/mosaico?slug=${encodeURIComponent(D.slug)}`;
/** @param {string} t */
const diz = t => { por('mt-msg').textContent = t; };
/** @param {number | null} f */
const barra = f => { por('mt-barra').hidden = f === null; if (f !== null) por('mt-barra').value = f; };
const respira = () => new Promise(ok => setTimeout(ok));

/** @typedef {[id: string, evento: number, proporcao: number, previa: string, k: string]} Foto */
/** @type {Promise<{ eventos: [string, string][], semPrevia: number, fotos: Foto[] }> | null} */
let lista = null;
function pegaLista() {
  if (!lista) lista = fetch(`/api/mosaico/fotos?slug=${encodeURIComponent(D.slug)}`).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Não deu para ler as fotos do álbum.'); return j; });
  lista.catch(() => { lista = null; });
  return lista;
}

/** O que está montado: a foto da turma em 3 por 2, e a foto de cada célula. @type {{ alvo: HTMLCanvasElement, fotos: Foto[], eventos: [string, string][], colunas: number, linhas: number, de: Int32Array } | null} */
let montado = null;
let ocupado = false;

/** A foto da turma cortada em 3 por 2, pelo meio. @param {Blob} arquivo */
async function abreAlvo(arquivo) {
  const im = await createImageBitmap(arquivo), w = Math.min(1800, im.width), h = Math.round(w / 1.5), [c, t] = tela(w, h), e = Math.max(w / im.width, h / im.height);
  t.imageSmoothingQuality = 'high';
  t.drawImage(im, (w - im.width * e) / 2, (h - im.height * e) * 0.4, im.width * e, im.height * e);
  im.close();
  return c;
}

/** @param {HTMLCanvasElement} alvo */
async function monta(alvo) {
  if (ocupado) return;
  ocupado = true;
  por('mt-acoes').hidden = true;
  try {
    por('mt-alvo').src = alvo.toDataURL('image/jpeg', 0.85);
    por('mt-par').hidden = false;
    diz('Lendo as fotos do álbum…');
    const { fotos, eventos, semPrevia } = await pegaLista();
    if (fotos.length < 150) { diz(semPrevia > fotos.length ? `As cores das fotos ainda estão sendo calculadas (faltam ${num(semPrevia)}). Volte em algumas horas.` : 'O álbum tem poucas fotos para um mosaico.'); return; }
    const { colunas, linhas, vezes } = tamanhoDaGrade(fotos.length), cores = new Float32Array(fotos.length * K);
    for (let i = 0; i < fotos.length; i++) { coresDaFoto(bytesDoHash(fotos[i][3]), fotos[i][2], cores, i * K); if (i % 1000 === 0) await respira(); }
    const [c, t] = tela(colunas * FX, linhas * FY), W = c.width;
    t.imageSmoothingQuality = 'high';
    t.drawImage(alvo, 0, 0, W, c.height);
    const px = t.getImageData(0, 0, W, c.height).data, daTurma = new Float32Array(colunas * linhas * K);
    for (let n = 0; n < colunas * linhas; n++) for (let y = 0; y < FY; y++) for (let x = 0; x < FX; x++) for (let q = 0; q < 3; q++) daTurma[n * K + (y * FX + x) * 3 + q] = px[((Math.floor(n / colunas) * FY + y) * W + (n % colunas) * FX + x) * 4 + q];
    diz('Encaixando as fotos…');
    const de = await encaixa(cores, daTurma, { colunas, vezes, aoAndar: barra });
    barra(null);
    montado = { alvo, fotos, eventos, colunas, linhas, de };
    await mostraPrevia();
    const usadas = new Set(de).size;
    por('mt-conta').textContent = `O mosaico: ${num(usadas)} fotos${usadas === colunas * linhas ? ', sem repetir nenhuma' : ''}`;
    diz(semPrevia > fotos.length / 20 ? `Faltam ${num(semPrevia)} fotos novas, que ainda não têm as cores calculadas. Dá para publicar assim, ou esperar algumas horas.` : 'Assim, com borrões, é como ele fica de longe. Ao publicar, entram as fotos de verdade: leva uns minutos, com esta aba aberta.');
    por('mt-acoes').hidden = false;
  } catch (e) {
    diz(e instanceof Error ? e.message : 'Não deu certo. Tente de novo.');
  } finally { barra(null); ocupado = false; }
}

async function mostraPrevia() {
  if (!montado) return;
  const { alvo, fotos, colunas, linhas, de } = montado, cw = 12, ch = 8, c = por('mt-tela'), t = c.getContext('2d', { willReadFrequently: true });
  c.width = colunas * cw;
  c.height = linhas * ch;
  for (let n = 0; n < de.length; n++) { const f = fotos[de[n]]; desenhaBorrao(bytesDoHash(f[3]), f[2], t, (n % colunas) * cw, Math.floor(n / colunas) * ch, cw, ch); if (n % 800 === 0) await respira(); }
  const [, a] = tela(c.width, c.height), d = t.getImageData(0, 0, c.width, c.height);
  a.drawImage(alvo, 0, 0, c.width, c.height);
  puxaCores(d.data, a.getImageData(0, 0, c.width, c.height).data, c.width, c.height, cw, ch, puxaDo(2));
  t.putImageData(d, 0, 0);
}

// ---- As miniaturas ----
let noAr = 0;
/** @type {(() => void)[]} */
const espera = [];
/** A miniatura de uma foto; 'saiu' se ela não está mais no álbum, 'demorou' se não veio em quatro tentativas. @param {string} id @param {string} k @returns {Promise<ImageBitmap | 'saiu' | 'demorou'>} */
async function miniatura(id, k) {
  if (noAr >= 16) await new Promise(ok => espera.push(() => ok(null)));
  noAr++;
  try {
    for (const pausa of [800, 2500, 8000, 0]) {
      const r = await fetch(`/f/${id}/300${k ? `?k=${k}` : ''}`).catch(() => null);
      if (r && r.ok) { const im = await createImageBitmap(await r.blob()).catch(() => null); if (im) return im; }
      // Saiu do álbum: não adianta insistir.
      if (r && r.status === 404) return 'saiu';
      if (pausa) await new Promise(ok => setTimeout(ok, pausa * (0.7 + Math.random() * 0.6)));
    }
    return 'demorou';
  } finally { noAr--; const p = espera.shift(); if (p) p(); }
}

/** Com a aba aberta e a tela acordada. @param {() => Promise<void>} tarefa */
async function semInterromper(tarefa) {
  const segura = (/** @type {BeforeUnloadEvent} */ e) => { e.preventDefault(); };
  addEventListener('beforeunload', segura);
  /** @type {any} */
  let luz = null;
  try { luz = await /** @type {any} */ (navigator).wakeLock?.request('screen'); } catch { /* segue sem */ }
  ocupado = true;
  try { await tarefa(); } finally { removeEventListener('beforeunload', segura); if (luz) luz.release().catch(() => { /* já soltou */ }); ocupado = false; barra(null); }
}
/** @param {string} oQue @param {number} total */
function contador(oQue, total) {
  const t0 = performance.now();
  let n = 0;
  return () => {
    n++;
    barra(n / total);
    if (n % 24 && n < total) return;
    const falta = (performance.now() - t0) / n * (total - n) / 60000;
    diz(`${oQue}: ${num(n)} de ${num(total)} fotos${n > 200 ? ` · ${falta < 1 ? 'menos de 1 minuto' : `uns ${Math.ceil(falta)} minutos`}` : ''}. Deixe esta aba aberta.`);
  };
}

// ---- Publicar ----
async function publica() {
  const m = montado;
  if (!m || ocupado) return;
  por('mt-acoes').hidden = true;
  await semInterromper(async () => {
    const { alvo, fotos, colunas, linhas, de } = m, ns = niveis(colunas, linhas), ultimo = ns.length - 1, fina = ns[ultimo];
    const provaWebp = await emBlob(tela(2, 2)[0], 'image/webp', 0.8), tipo = provaWebp.type === 'image/webp' ? 'image/webp' : 'image/jpeg', q = tipo === 'image/webp' ? 0.78 : 0.8;
    /** @type {Blob[][]} */
    const ladrilhos = ns.map(() => []);
    /** Um ladrilho pronto: puxa as cores e comprime. @param {HTMLCanvasElement} c @param {CanvasRenderingContext2D} t @param {number} nivel @param {number} x @param {number} y */
    const fecha = async (c, t, nivel, x, y) => {
      const n = ns[nivel], [, a] = tela(c.width, c.height), e = alvo.width / n.w, celula = CELA_L / 2 ** (ultimo - nivel);
      a.imageSmoothingQuality = 'high';
      a.drawImage(alvo, x * LADRILHO * e, y * LADRILHO * e, c.width * e, c.height * e, 0, 0, c.width, c.height);
      const d = t.getImageData(0, 0, c.width, c.height);
      // Nos níveis de trás a célula some; aí se puxa por quadrinhos de 2 pontos ou mais.
      const cw = Math.max(3, celula), ch = Math.max(2, celula / 1.5);
      puxaCores(d.data, a.getImageData(0, 0, c.width, c.height).data, c.width, c.height, cw, ch, puxaDo(ultimo - nivel));
      t.putImageData(d, 0, 0);
      ladrilhos[nivel][y * n.nx + x] = await emBlob(c, tipo, q);
    };
    // O nível mais fino, três ladrilhos por vez; cada um, reduzido, vai para a tela do nível de trás.
    let [meio, tMeio] = tela(fina.w / 2, fina.h / 2);
    tMeio.imageSmoothingQuality = 'high';
    const porX = LADRILHO / CELA_L, porY = LADRILHO / CELA_A;
    /** @param {number} i @param {() => void} anda @returns {Promise<number>} quantas fotos não vieram: ficaram com o borrão */
    const desenha = async (i, anda) => {
      const x = i % fina.nx, y = Math.floor(i / fina.nx), [c, t] = tela(LADRILHO, LADRILHO);
      let sem = 0;
      t.imageSmoothingQuality = 'high';
      await Promise.all(Array.from({ length: porX * porY }, async (_, j) => {
        const cx = j % porX, cy = Math.floor(j / porX), f = fotos[de[(y * porY + cy) * colunas + x * porX + cx]], im = await miniatura(f[0], f[4]);
        if (im === 'demorou') sem++;
        if (typeof im === 'string') desenhaBorrao(bytesDoHash(f[3]), f[2], t, cx * CELA_L, cy * CELA_A, CELA_L, CELA_A); else { desenhaFoto(im, t, cx * CELA_L, cy * CELA_A, CELA_L, CELA_A); im.close(); }
        anda();
      }));
      tMeio.drawImage(c, x * LADRILHO / 2, y * LADRILHO / 2, LADRILHO / 2, LADRILHO / 2);
      await fecha(c, t, ultimo, x, y);
      return sem;
    };
    // O Google recusa rajada: o que não veio é tentado de novo no fim, com calma.
    let faltam = Array.from({ length: fina.nx * fina.ny }, (_, i) => i), semFoto = 0;
    for (const pausa of [0, 15_000, 45_000]) {
      if (!faltam.length) break;
      if (pausa) { diz(`${num(semFoto)} ${semFoto === 1 ? 'foto não veio' : 'fotos não vieram'}. Tentando de novo em instantes…`); await new Promise(ok => setTimeout(ok, pausa)); }
      const fila = faltam, anda = contador('Desenhando', fila.length * porX * porY);
      faltam = [];
      semFoto = 0;
      await Promise.all([0, 1, 2].map(async () => { for (let i = fila.shift(); i !== undefined; i = fila.shift()) { const sem = await desenha(i, anda); semFoto += sem; if (sem) faltam.push(i); } }));
    }
    diz('Fechando o pacote…');
    for (let n = ultimo - 1; n >= 0; n--) {
      for (let i = 0; i < ns[n].nx * ns[n].ny; i++) {
        const x = i % ns[n].nx, y = Math.floor(i / ns[n].nx), w = Math.min(LADRILHO, ns[n].w - x * LADRILHO), h = Math.min(LADRILHO, ns[n].h - y * LADRILHO), [c, t] = tela(w, h);
        t.drawImage(meio, x * LADRILHO, y * LADRILHO, w, h, 0, 0, w, h);
        await fecha(c, t, n, x, y);
      }
      if (n) { const [menor, t] = tela(meio.width / 2, meio.height / 2); t.imageSmoothingQuality = 'high'; t.drawImage(meio, 0, 0, menor.width, menor.height); meio = menor; tMeio = t; }
    }
    // O cartão do link, a entrada no álbum e a foto da turma (para refazer) vão no mesmo pacote.
    const cartao = await reduzido(ladrilhos, ns, 1200, 630, 'image/jpeg', 0.85), mini = await reduzido(ladrilhos, ns, 960, 640, tipo, 0.72), blobAlvo = await emBlob(alvo, 'image/jpeg', 0.9);
    /** @type {Map<number, number>} */
    const lugar = new Map();
    for (const p of de) if (!lugar.has(p)) lugar.set(p, lugar.size);
    const todos = ladrilhos.flat(), cabecalho = new TextEncoder().encode(JSON.stringify({
      colunas, linhas, tipo, eventos: m.eventos, fotos: [...lugar.keys()].map(p => [fotos[p][0], fotos[p][1]]), celas: Array.from(de, p => lugar.get(p)),
      tamanhos: todos.map(b => b.size), cartao: cartao.size, mini: mini.size, alvo: blobAlvo.size, tipoDoAlvo: blobAlvo.type,
    })), tamanho = new DataView(new ArrayBuffer(4));
    tamanho.setUint32(0, cabecalho.length);
    const pacote = new Blob([tamanho.buffer, cabecalho, ...todos, cartao, mini, blobAlvo]);
    diz(`Enviando (${(pacote.size / 1048576).toFixed(0)} MB)…`);
    const r = await fetch(API, { method: 'POST', body: pacote, headers: { 'Content-Type': 'application/octet-stream' } }), j = await r.json().catch(() => ({}));
    if (!r.ok) { diz(j.error || 'O envio falhou. Tente publicar de novo.'); por('mt-acoes').hidden = false; return; }
    if (semFoto) { diz(`No ar, mas ${num(semFoto)} ${semFoto === 1 ? 'foto ficou' : 'fotos ficaram'} com o borrão, porque não ${semFoto === 1 ? 'veio' : 'vieram'} a tempo. Recarregue para ver. Montando de novo mais tarde, elas entram.`); return; }
    diz('No ar.');
    setTimeout(() => location.reload(), 400);
  }).catch(e => { diz(`Parou no meio: ${e instanceof Error ? e.message : e}. Tente publicar de novo.`); por('mt-acoes').hidden = false; });
}

/** O mosaico inteiro em w × h, a partir do nível que já tem esse tamanho. @param {Blob[][]} ladrilhos @param {ReturnType<typeof niveis>} ns @param {number} w @param {number} h @param {string} tipo @param {number} q */
async function reduzido(ladrilhos, ns, w, h, tipo, q) {
  const i = Math.max(0, ns.findIndex(n => n.w >= w)), n = ns[i], [inteiro, t] = tela(n.w, n.h), [c, u] = tela(w, h), e = w / n.w;
  for (let k = 0; k < n.nx * n.ny; k++) { const im = await createImageBitmap(ladrilhos[i][k]); t.drawImage(im, (k % n.nx) * LADRILHO, Math.floor(k / n.nx) * LADRILHO); im.close(); }
  u.imageSmoothingQuality = 'high';
  u.drawImage(inteiro, 0, (h - n.h * e) / 2, w, n.h * e);
  return emBlob(c, tipo, q);
}

// ---- Com um no ar: refazer, imprimir, tirar ----
async function alvoGuardado() {
  const r = await fetch(`/api/mosaico/alvo?slug=${encodeURIComponent(D.slug)}`);
  if (!r.ok) throw new Error('A foto da turma não está mais guardada.');
  return abreAlvo(await r.blob());
}
function abreMontagem() {
  por('ms-pagina').hidden = true;
  por('mt').hidden = false;
  document.body.classList.remove('ms-vendo');
  scrollTo(0, 0);
}

/** Um JPEG de 10.368 × 6.912 pontos: uma folha A1 a 300 pontos por polegada. */
async function imprime() {
  if (ocupado) return;
  abreMontagem();
  await semInterromper(async () => {
    const d = JSON.parse(por('ms-dados').textContent), { colunas, linhas } = d, cw = 108, ch = 72, [c, t] = tela(colunas * cw, linhas * ch), anda = contador('Montando o arquivo', colunas * linhas);
    // Um canvas maior do que o aparelho aguenta não dá erro: fica vazio.
    t.fillRect(c.width - 1, c.height - 1, 1, 1);
    if (!t.getImageData(c.width - 1, c.height - 1, 1, 1).data[3]) { diz('Este aparelho não faz um arquivo deste tamanho. Abra esta página num computador.'); return; }
    let semFoto = 0;
    diz('Lendo o mosaico…');
    const alvo = await alvoGuardado(), [cor, tc] = tela(colunas * cw / 4, linhas * ch / 4), nx = colunas / BLOCO_X;
    tc.drawImage(alvo, 0, 0, cor.width, cor.height);
    t.imageSmoothingQuality = 'high';
    const fila = Array.from({ length: nx * linhas / BLOCO_Y }, (_, i) => i);
    await Promise.all([0, 1].map(async () => {
      for (let b = fila.shift(); b !== undefined; b = fila.shift()) {
        const r = await fetch(`${d.base}/c${b}`), celas = r.ok ? await r.json() : [], x0 = (b % nx) * BLOCO_X, y0 = Math.floor(b / nx) * BLOCO_Y;
        await Promise.all(Array.from({ length: BLOCO_X * BLOCO_Y }, async (_, j) => {
          const x = (x0 + j % BLOCO_X) * cw, y = (y0 + Math.floor(j / BLOCO_X)) * ch, f = celas[j], im = f ? await miniatura(f[0], f[1]) : 'saiu', [, um] = tela(cw, ch), [, a] = tela(cw, ch);
          um.imageSmoothingQuality = 'high';
          a.drawImage(cor, x / 4, y / 4, cw / 4, ch / 4, 0, 0, cw, ch);
          const daTurma = a.getImageData(0, 0, cw, ch);
          if (im === 'demorou') semFoto++;
          if (typeof im !== 'string') { desenhaFoto(im, um, 0, 0, cw, ch); im.close(); const px = um.getImageData(0, 0, cw, ch); puxaCores(px.data, daTurma.data, cw, ch, cw, ch, puxaDo(1)); t.putImageData(px, x, y); } else t.putImageData(daTurma, x, y);
          anda();
        }));
      }
    }));
    diz('Gerando o arquivo…');
    const blob = await emBlob(c, 'image/jpeg', 0.9), link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `mosaico-${D.slug}-A1.jpg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    diz(`Pronto: ${(blob.size / 1048576).toFixed(0)} MB, para uma folha A1 (84 × 56 cm a 300 pontos por polegada).${semFoto ? ` ${num(semFoto)} ${semFoto === 1 ? 'foto não veio' : 'fotos não vieram'} a tempo, e no lugar ficou a cor. Para tentar de novo, baixe outra vez.` : ''}`);
  }).catch(e => diz(`Não deu: ${e instanceof Error ? e.message : e}.`));
}

por('mt-arquivo').addEventListener('change', async (/** @type {any} */ e) => {
  const f = e.target.files[0];
  if (!f || ocupado) return;
  diz('Abrindo a foto…');
  const alvo = await abreAlvo(f).catch(() => null);
  if (!alvo) { diz('Este arquivo não abriu como imagem. Tente um JPEG.'); return; }
  por('mt-rotulo').textContent = 'Trocar a foto da turma';
  await monta(alvo);
});
document.addEventListener('click', async e => {
  const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-mt]')), o = b && b.dataset.mt;
  if (!o || ocupado) return;
  if (o === 'publica') publica();
  else if (o === 'outra' && montado) monta(montado.alvo);
  else if (o === 'imprime') imprime();
  else if (o === 'refaz') { abreMontagem(); diz('Abrindo a foto da turma…'); alvoGuardado().then(a => { por('mt-rotulo').textContent = 'Trocar a foto da turma'; return monta(a); }, () => diz('Escolha a foto da turma.')); } else if (o === 'tira' && confirm('Tirar o mosaico do ar? Para ele voltar, é preciso montar de novo.')) {
    const r = await fetch(API, { method: 'DELETE' }).catch(() => null);
    if (r && r.ok) location.reload(); else alert('Não deu para tirar agora. Tente de novo.');
  }
});
