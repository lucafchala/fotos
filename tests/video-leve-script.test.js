// O script do workflow das versões leves (scripts/video-leve.mjs).
// O que estes testes prendem:
//  1. Só os VÍDEOS da página entram (o número na posição 9 é a duração).
//  2. O ffmpeg tira os metadados do original (GPS), usa faststart e não
//     aumenta vídeo pequeno.
//  3. Os logs são públicos: nenhum console.log interpola dado do álbum.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { videosDaPagina, argsDoFfmpeg, SAIDAS, instantesDaCapa, lerMedida, notaDoQuadro, argsDaMedida, argsDoQuadro, argsDaLargura } from '../scripts/video-leve.mjs';

const pagina = (/** @type {any} */ dados) => `<script type="application/json" id="g-dados">${JSON.stringify(dados)}</script>`;

describe('videosDaPagina', () => {
  it('pega só os vídeos, de todas as seções', () => {
    const html = pagina({ secoes: [
      { fotos: [['FOTO_000000001', 4000, 3000], ['VIDEO_00000001', 1920, 1080, 0, 0, 0, 0, 0, 0, 12.5]] },
      { fotos: [['VIDEO_00000002', 1080, 1920, 0, 0, 0, 0, 0, 0, 3], ['../errado', 1, 1, 0, 0, 0, 0, 0, 0, 1]] },
    ] });
    expect(videosDaPagina(html)).toEqual(['VIDEO_00000001', 'VIDEO_00000002']);
  });
  it('página sem a lista é null', () => {
    expect(videosDaPagina('<html></html>')).toBe(null);
  });
});

describe('argsDoFfmpeg', () => {
  const args = argsDoFfmpeg('entrada', SAIDAS.map(s => ({ ...s, arquivo: `${s.q}.mp4` })));
  it('uma leitura, uma saída por qualidade, sem metadados, com faststart', () => {
    expect(args.filter(a => a === '-i')).toHaveLength(1);
    expect(args.filter(a => a === '-map_metadata')).toHaveLength(SAIDAS.length);
    expect(args.filter(a => a === '+faststart')).toHaveLength(SAIDAS.length);
    expect(args.slice(-1)[0]).toBe('720.mp4');
  });
  it('o lado menor vai até o teto, sem aumentar', () => {
    const filtro = args[args.indexOf('-filter_complex') + 1];
    expect(filtro).toContain("min(1080,iw)");
    expect(filtro).toContain("min(720,ih)");
  });
});

describe('a capa: um quadro bom, não o primeiro (v6.1.7)', () => {
  it('candidatos de 10% a 70% da duração; vídeo curto, o meio; sem duração, o começo', () => {
    expect(instantesDaCapa(100)).toEqual([10, 20, 30, 40, 50, 60, 70]);
    expect(instantesDaCapa(1)).toEqual([0.5]);
    expect(instantesDaCapa(NaN)).toEqual([0]);
  });
  it('lê a medida do signalstats', () => {
    const txt = 'frame:0    pts:0\nlavfi.signalstats.YMIN=16\nlavfi.signalstats.YLOW=20\nlavfi.signalstats.YAVG=112.5\nlavfi.signalstats.YHIGH=210\n';
    expect(lerMedida(txt)).toEqual({ media: 112.5, baixo: 20, alto: 210 });
    expect(lerMedida('nada')).toBe(null);
  });
  it('tela preta, fade e tela branca perdem para um quadro com imagem', () => {
    const bom = notaDoQuadro({ media: 110, baixo: 25, alto: 220 });
    expect(notaDoQuadro({ media: 16, baixo: 16, alto: 17 })).toBe(0);
    expect(notaDoQuadro({ media: 30, baixo: 16, alto: 200 })).toBeLessThan(bom);
    expect(notaDoQuadro({ media: 232, baixo: 200, alto: 235 })).toBeLessThan(bom);
    expect(notaDoQuadro(null)).toBe(-1);
  });
  it('os argumentos: medida pequena, quadro sem metadados, WebP e JPEG na largura pedida', () => {
    expect(argsDaMedida('v.mp4', 12).join(' ')).toContain('-ss 12 -i v.mp4 -frames:v 1 -vf scale=160:-2,signalstats,metadata=print:file=-');
    const q = argsDoQuadro('v.mp4', 12, 'q.png');
    expect(q).toContain('thumbnail=24');
    expect(q).toContain('-map_metadata');
    expect(q.slice(-1)[0]).toBe('q.png');
    const w = argsDaLargura('q.png', 400, 'webp', 'c.webp');
    expect(w).toContain('scale=400:-2:flags=lanczos');
    expect(w).toContain('libwebp');
    expect(argsDaLargura('q.png', 400, 'jpg', 'c.jpg')).not.toContain('libwebp');
  });
});

describe('os logs públicos', () => {
  it('nenhum console.log interpola id, álbum, capítulo ou endereço', () => {
    const fonte = readFileSync(new URL('../scripts/video-leve.mjs', import.meta.url), 'utf8');
    const logs = fonte.match(/console\.log\([^;]*\);/g) || [];
    expect(logs.length).toBeGreaterThan(0);
    for (const l of logs) expect(l).not.toMatch(/\$\{(id|slug|cap|base|site|url)\b/);
  });
});

describe('lado ímpar do original', () => {
  // Avalia as expressões que vão para o filtro `scale`, sem precisar do ffmpeg.
  const filtro = argsDoFfmpeg('e', [{ lado: 720, max: '1M', buf: '1M', arquivo: 'a.mp4' }]).join(' ');
  const [, w, h] = filtro.match(/scale=w='([^']*)':h='([^']*)'/) || [];
  const conta = (/** @type {string} */ expr, /** @type {number} */ iw, /** @type {number} */ ih) =>
    new Function('iw', 'ih', 'min', 'trunc', 'gte', 'se', `return ${expr.replace(/\bif\(/g, 'se(')}`)(
      iw, ih, Math.min, Math.trunc, (/** @type {number} */ a, /** @type {number} */ b) => a >= b,
      (/** @type {boolean} */ c, /** @type {number} */ a, /** @type {number} */ b) => (c ? a : b));

  it.each([[638, 359], [359, 638], [405, 720], [3840, 2160]])('%ix%i sai com os lados pares', (iw, ih) => {
    for (const lado of [conta(w, iw, ih), conta(h, iw, ih)]) {
      expect(lado === -2 || lado % 2 === 0).toBe(true);
    }
  });
});
