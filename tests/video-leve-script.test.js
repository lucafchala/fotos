// O script do workflow das versões leves (scripts/video-leve.mjs).
// O que estes testes prendem:
//  1. Só os VÍDEOS da página entram (o número na posição 9 é a duração).
//  2. O ffmpeg tira os metadados do original (GPS), usa faststart e não
//     aumenta vídeo pequeno.
//  3. Os logs são públicos: nenhum console.log interpola dado do álbum.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { videosDaPagina, argsDoFfmpeg, SAIDAS } from '../scripts/video-leve.mjs';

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

describe('os logs públicos', () => {
  it('nenhum console.log interpola id, álbum, capítulo ou endereço', () => {
    const fonte = readFileSync(new URL('../scripts/video-leve.mjs', import.meta.url), 'utf8');
    const logs = fonte.match(/console\.log\([^;]*\);/g) || [];
    expect(logs.length).toBeGreaterThan(0);
    for (const l of logs) expect(l).not.toMatch(/\$\{(id|slug|cap|base|site|url)\b/);
  });
});
