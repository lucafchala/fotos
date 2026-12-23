// Gera as versões leves dos vídeos dos álbuns (v6.1.3; src/video-leve.js).
//
// Roda no GitHub Actions (.github/workflows/video-leve.yml), à mão. Para cada
// vídeo do álbum que ainda não tem as duas versões no R2:
//   1. baixa o original pelo próprio site, com o token do indexador (lê também
//      o álbum ainda oculto; o download não copia o original para o R2);
//   2. o ffmpeg gera, numa passada só, 1080p e 720p (o lado MENOR), H.264,
//      `faststart` (o player começa sem baixar o fim), sem os metadados do
//      original (local do GPS, câmera);
//   3. manda cada uma em partes para /api/video-leve, que grava no R2;
//   4. (v6.1.7) escolhe um quadro bom do vídeo e grava a CAPA em várias
//      larguras (src/foto-rota.js, CAPA_LARGURAS): a miniatura do Drive é o
//      primeiro quadro, e muito vídeo começa preto. Vídeo que já tem as
//      versões leves e só falta a capa baixa a versão leve de 1080p, não o
//      original.
// Pode parar a qualquer hora: a próxima execução pula o que já está lá.
//
// OS LOGS SÃO PÚBLICOS (repositório público): só contagens. Nunca o nome de um
// álbum, de um capítulo, o ID de um vídeo ou a mensagem crua de um erro.
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { open, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { capitulosDoIndice } from './rosto-indexa.mjs';
import { CAPA_LARGURAS } from '../src/foto-rota.js';

const UA = 'fotos-video-leve/1.0 (bot; +https://github.com/lucafchala/fotos)';
const ID_RE = /^[A-Za-z0-9_-]{10,200}$/;
/** Uma parte do envio (o Worker aceita até 95 MB). */
const PARTE = 64 * 1024 * 1024;

/**
 * As qualidades: a altura do lado menor, o teto de bitrate e o buffer. O teto
 * segura o pico (cena com muito movimento) abaixo do que uma rede comum
 * entrega; o `crf` deixa a cena parada bem menor que isso.
 */
export const SAIDAS = [
  { q: '1080', lado: 1080, max: '5M', buf: '10M' },
  { q: '720', lado: 720, max: '2500k', buf: '5M' },
];

/** Os vídeos (ID e duração) do JSON g-dados de uma página, ou null sem a lista. @param {string} html */
export function videosDaPagina(html) {
  const m = html.match(/<script type="application\/json" id="g-dados"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  const dados = JSON.parse(m[1]);
  /** @type {string[]} */
  const ids = [];
  for (const sec of Array.isArray(dados.secoes) ? dados.secoes : []) {
    for (const f of Array.isArray(sec.fotos) ? sec.fotos : []) {
      // Formato da página (fotoDaPagina em src/ui/galeria.js): a duração do
      // vídeo é o número na posição 9.
      if (Array.isArray(f) && typeof f[9] === 'number' && typeof f[0] === 'string' && ID_RE.test(f[0])) ids.push(f[0]);
    }
  }
  return ids;
}

/**
 * Os argumentos do ffmpeg: uma leitura do original, as duas saídas. O lado
 * menor vai até `lado`, sem aumentar vídeo pequeno; a largura acompanha (par).
 * @param {string} entrada @param {{ lado: number, max: string, buf: string, arquivo: string }[]} saidas
 */
export function argsDoFfmpeg(entrada, saidas) {
  // O libx264 em yuv420p exige lado par: o `min` sozinho devolve o lado ímpar
  // de um original ímpar (gravação de tela), e a conversão falhava sempre.
  const par = (/** @type {number} */ n, /** @type {string} */ lado) => `trunc(min(${n},${lado})/2)*2`;
  const escala = (/** @type {number} */ n) => `scale=w='if(gte(iw,ih),-2,${par(n, 'iw')})':h='if(gte(iw,ih),${par(n, 'ih')},-2)'`;
  const ramos = saidas.map((_, i) => `[r${i}]`).join('');
  const filtro = [`[0:v]split=${saidas.length}${ramos}`, ...saidas.map((s, i) => `[r${i}]${escala(s.lado)},format=yuv420p[v${i}]`)].join(';');
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', entrada, '-filter_complex', filtro];
  saidas.forEach((s, i) => {
    args.push('-map', `[v${i}]`, '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-maxrate', s.max, '-bufsize', s.buf, '-profile:v', 'high',
      '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-movflags', '+faststart', s.arquivo);
  });
  return args;
}

/** @param {string[]} args */
function ffmpeg(args) {
  return new Promise((ok, falha) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'ignore'] });
    p.on('error', falha);
    p.on('close', c => (c === 0 ? ok(undefined) : falha(new Error('ffmpeg'))));
  });
}

/** Roda e devolve a saída padrão. @param {string} cmd @param {string[]} args @returns {Promise<string>} */
function saidaDe(cmd, args) {
  return new Promise((ok, falha) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    let txt = '';
    p.stdout.on('data', d => { txt += d; });
    p.on('error', falha);
    p.on('close', c => (c === 0 ? ok(txt) : falha(new Error(cmd))));
  });
}

// --- A capa: um quadro bom, não o primeiro --------------------------------

/** Os instantes candidatos (s): de 10% a 70% da duração; vídeo curto, o meio. @param {number} duracao */
export function instantesDaCapa(duracao) {
  if (!(duracao > 0)) return [0];
  if (duracao < 2) return [duracao / 2];
  return [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map(x => Math.round(duracao * x * 100) / 100);
}

/** Argumentos que medem o brilho e o contraste de um quadro (signalstats). @param {string} entrada @param {number} t */
export function argsDaMedida(entrada, t) {
  return ['-hide_banner', '-loglevel', 'error', '-nostdin', '-ss', String(t), '-i', entrada, '-frames:v', '1',
    '-vf', 'scale=160:-2,signalstats,metadata=print:file=-', '-f', 'null', '-'];
}

/** Lê YAVG, YLOW e YHIGH da saída do metadata=print. @param {string} txt */
export function lerMedida(txt) {
  const v = (/** @type {string} */ k) => { const m = txt.match(new RegExp(`lavfi\\.signalstats\\.${k}=([0-9.]+)`)); return m ? Number(m[1]) : NaN; };
  const m = { media: v('YAVG'), baixo: v('YLOW'), alto: v('YHIGH') };
  return Number.isFinite(m.media) && Number.isFinite(m.baixo) && Number.isFinite(m.alto) ? m : null;
}

/**
 * A nota de um quadro: o contraste (alto − baixo), cortado quando a imagem é
 * escura (tela preta, fade) ou estourada (tela branca, título em fundo claro).
 * @param {{ media: number, baixo: number, alto: number } | null} m
 */
export function notaDoQuadro(m) {
  if (!m) return -1;
  let nota = Math.max(0, m.alto - m.baixo);
  if (m.media < 50) nota *= Math.max(0, m.media - 16) / 34;
  if (m.media > 210) nota *= Math.max(0, 235 - m.media) / 25;
  return nota;
}

/**
 * Os argumentos que tiram o quadro escolhido: `thumbnail` olha os 24 quadros
 * a partir do instante e fica com o mais típico (foge do borrão de um corte).
 * @param {string} entrada @param {number} t @param {string} arquivo
 */
export function argsDoQuadro(entrada, t, arquivo) {
  return ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-ss', String(t), '-i', entrada,
    '-vf', 'thumbnail=24', '-frames:v', '1', '-map_metadata', '-1', arquivo];
}

/** Uma largura da capa, em WebP ou JPEG, sem metadados. @param {string} quadro @param {number} w @param {'webp' | 'jpg'} fmt @param {string} arquivo */
export function argsDaLargura(quadro, w, fmt, arquivo) {
  const cod = fmt === 'webp' ? ['-c:v', 'libwebp', '-quality', '80'] : ['-q:v', '3'];
  return ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', quadro, '-vf', `scale=${w}:-2:flags=lanczos`,
    '-frames:v', '1', '-map_metadata', '-1', ...cod, arquivo];
}

/**
 * Gera a capa de um vídeo e manda cada largura. A maior vai por último: é
 * ela que o GET da API confere.
 * @param {string} entrada @param {string} dir
 * @param {(w: number, fmt: 'webp' | 'jpg', corpo: Buffer) => Promise<unknown>} envia
 */
async function fazCapa(entrada, dir, envia) {
  const duracao = Number((await saidaDe('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', entrada])).trim());
  let melhor = { t: 0, nota: -1 };
  for (const t of instantesDaCapa(duracao)) {
    const nota = notaDoQuadro(lerMedida(await saidaDe('ffmpeg', argsDaMedida(entrada, t)).catch(() => '')));
    if (nota > melhor.nota) melhor = { t, nota };
  }
  const quadro = join(dir, 'quadro.png');
  await ffmpeg(argsDoQuadro(entrada, melhor.t, quadro));
  try {
    for (const w of CAPA_LARGURAS) {
      for (const fmt of /** @type {const} */ (['jpg', 'webp'])) {
        const arq = join(dir, `capa.${fmt}`);
        await ffmpeg(argsDaLargura(quadro, w, fmt, arq));
        const fh = await open(arq);
        try {
          const buf = Buffer.alloc((await fh.stat()).size);
          await fh.read(buf, 0, buf.length, 0);
          await envia(w, fmt, buf);
        } finally {
          await fh.close();
          await rm(arq, { force: true });
        }
      }
    }
  } finally {
    await rm(quadro, { force: true });
  }
}

async function principal() {
  const site = (process.env.VIDEO_SITE || 'https://fotos.lucafchala.com').replace(/\/+$/, '');
  const token = process.env.ROSTO_INDEXADOR_TOKEN || '';
  const slugs = (process.env.VIDEO_SLUGS || '').split(/[\s,]+/).filter(s => /^[a-z0-9][a-z0-9-]{0,99}$/.test(s));
  const ateMs = Date.now() + Number(process.env.VIDEO_MAX_MINUTOS || 300) * 60000;
  if (token.length < 32) throw new Error('sem token');
  if (!slugs.length) throw new Error('sem álbum');
  const h = { 'User-Agent': UA, 'X-Rosto-Indexador': token };
  const pagina = async (/** @type {string} */ url) => {
    const r = await fetch(url, { headers: h });
    if (!r.ok) throw Object.assign(new Error(`página HTTP ${r.status}`), { status: r.status });
    return r.text();
  };
  const api = async (/** @type {string} */ qs, /** @type {RequestInit} */ init = {}) => {
    for (let tentativa = 1; ; tentativa++) {
      const r = await fetch(`${site}/api/video-leve?${qs}`, { ...init, headers: { ...h, ...(init.headers || {}) } });
      if (r.ok) return r.json();
      if (r.status === 507) throw new Error('R2 cheio');
      if (tentativa >= 3 || r.status < 500) throw new Error(`api HTTP ${r.status}`);
      await new Promise(res => setTimeout(res, 5000 * tentativa));
    }
  };
  const n = { videos: 0, prontos: 0, feitos: 0, capas: 0, falhas: 0, mb: 0 };
  const dir = await mkdtemp(join(tmpdir(), 'leve-'));
  const registraFalha = (/** @type {unknown} */ e) => {
    n.falhas++;
    console.log(`falha: ${e instanceof Error ? e.message.replace(/[^a-zA-Z0-9 À-ú]/g, '').slice(0, 40) : 'erro'}`);
  };
  // Na ordem da lista: quem vem primeiro tem o espaço do R2 primeiro.
  let semGaleria = 0;
  let cheio = false;
  for (const slug of slugs) {
    if (cheio) break;
    const base = `${site}/galeria/${slug}`;
    /** @type {{ cap: string, id: string }[]} */
    const lista = [];
    try {
      const inicio = await pagina(base);
      const unica = videosDaPagina(inicio);
      if (unica) for (const id of unica) lista.push({ cap: '', id });
      else {
        for (const cap of capitulosDoIndice(inicio, slug)) {
          // Um capítulo com erro não leva os outros junto.
          try {
            const ids = videosDaPagina(await pagina(`${base}/${cap}`)) || [];
            for (const id of ids) lista.push({ cap, id });
          } catch (e) {
            registraFalha(e);
          }
        }
      }
    } catch (e) {
      // 404 = projeto sem galeria (só Drive). O resto é defeito e reprova.
      if (/** @type {any} */ (e)?.status === 404) semGaleria++;
      else registraFalha(e);
      continue;
    }
    for (const { cap, id } of lista) {
      n.videos++;
      const entrada = join(dir, 'original');
      /** @type {(typeof SAIDAS[number] & { arquivo: string })[]} */
      let saidas = [];
      try {
        const faltam = [];
        for (const s of SAIDAS) if (!(await api(`id=${id}&q=${s.q}`)).existe) faltam.push(s);
        const temCapa = !!(await api(`id=${id}&q=capa`)).existe;
        if (!faltam.length && temCapa) { n.prontos++; continue; }
        if (Date.now() > ateMs) continue;
        saidas = faltam.map(s => ({ ...s, arquivo: join(dir, `${s.q}.mp4`) }));
        // Só falta a capa: a versão leve de 1080p basta (bem menor que o original).
        const r = await fetch(`${base}${cap ? `/${cap}` : ''}/video/${id}${faltam.length ? '' : '?q=1080'}`, { headers: h });
        if (!r.ok || !r.body) throw new Error(`vídeo HTTP ${r.status}`);
        await pipeline(Readable.fromWeb(/** @type {any} */ (r.body)), createWriteStream(entrada));
        if (saidas.length) await ffmpeg(argsDoFfmpeg(entrada, saidas));
        for (const s of saidas) {
          // Abre antes de medir: o tamanho vem do mesmo descritor que é lido
          // (sem a corrida stat → open que o CodeQL aponta).
          const fh = await open(s.arquivo);
          const qs = `id=${id}&q=${s.q}`;
          /** @type {{ n: number, etag: string }[]} */
          const partes = [];
          let total = 0;
          let u = '';
          try {
            total = (await fh.stat()).size;
            ({ u } = await api(`${qs}&acao=inicia&t=${total}`, { method: 'POST' }));
            for (let pos = 0, i = 1; pos < total; pos += PARTE, i++) {
              const buf = Buffer.alloc(Math.min(PARTE, total - pos));
              await fh.read(buf, 0, buf.length, pos);
              partes.push(await api(`${qs}&u=${encodeURIComponent(u)}&n=${i}`, { method: 'PUT', body: buf, headers: { 'Content-Length': String(buf.length) } }));
            }
          } finally {
            await fh.close();
          }
          await api(`${qs}&acao=fim&u=${encodeURIComponent(u)}`, { method: 'POST', body: JSON.stringify({ partes }), headers: { 'Content-Type': 'application/json' } });
          n.mb += total / 1048576;
        }
        if (saidas.length) n.feitos++;
        if (!temCapa) {
          await fazCapa(entrada, dir, async (w, fmt, corpo) => {
            await api(`id=${id}&q=capa&w=${w}&f=${fmt}`, { method: 'PUT', body: corpo, headers: { 'Content-Length': String(corpo.length) } });
            n.mb += corpo.length / 1048576;
          });
          n.capas++;
        }
      } catch (e) {
        if (e instanceof Error && e.message === 'R2 cheio') { console.log('R2 no teto: parei.'); cheio = true; break; }
        registraFalha(e);
      } finally {
        for (const f of [entrada, ...saidas.map(s => s.arquivo)]) await rm(f, { force: true });
      }
    }
  }
  console.log(`projetos: ${slugs.length}; sem galeria: ${semGaleria}`);
  console.log(`vídeos: ${n.videos}; já prontos: ${n.prontos}; convertidos agora: ${n.feitos}; capas novas: ${n.capas}; falhas: ${n.falhas}; enviados: ${Math.round(n.mb)} MB`);
  if (Date.now() > ateMs) console.log('Tempo esgotado: rode de novo para continuar.');
  // R2 no teto deixa vídeo por fazer: verde faria parecer que acabou.
  if (n.falhas || cheio) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  principal().catch(e => {
    console.log(`erro: ${e instanceof Error ? e.message.replace(/[^a-zA-Z0-9 À-ú]/g, '').slice(0, 40) : 'erro'}`);
    process.exit(1);
  });
}
