// A busca pelo rosto com a sequência de selfies da câmera: o servidor aceita
// até ROSTO_SELFIES_MAX imagens, une as buscas (sem duplicata, a maior
// semelhança) e mantém a forma de uma imagem só. No navegador, a câmera tem
// fallback para o input de arquivo.
import { describe, it, expect } from 'vitest';
import { imagensDaBusca, uneBuscasDeRosto } from '../src/rosto.js';
import { ROSTO_SELFIES_MAX } from '../src/config.js';
import { rostoHTML, SCRIPT_ROSTO, ROSTO_CSS } from '../src/ui/indice-comum.js';

describe('imagensDaBusca: uma ou várias selfies', () => {
  it('uma imagem só (o cliente antigo) vira lista de uma', () => {
    expect(imagensDaBusca({ imagem: 'AAAA' })).toEqual(['AAAA']);
  });

  it('a lista vale até ROSTO_SELFIES_MAX', () => {
    expect(ROSTO_SELFIES_MAX).toBe(3);
    expect(imagensDaBusca({ imagens: ['a', 'b', 'c', 'd'] })).toEqual(['a', 'b', 'c']);
  });
});

describe('uneBuscasDeRosto: a união das selfies', () => {
  it('uma busca só volta igual (compatível com 1 imagem)', () => {
    const r = { tipo: /** @type {const} */ ('ok'), resultados: [{ cap: 'c', id: 'F1', sim: 91 }], faces: ['R1'] };
    expect(uneBuscasDeRosto([r])).toEqual(r);
  });

  it('junta as fotos sem duplicar e fica com a maior semelhança', () => {
    const a = { tipo: /** @type {const} */ ('ok'), resultados: [{ cap: 'c1', id: 'F1', sim: 80 }, { cap: 'c1', id: 'F2', sim: 70 }], faces: ['R1'] };
    const b = { tipo: /** @type {const} */ ('ok'), resultados: [{ cap: 'c1', id: 'F1', sim: 88 }, { cap: 'c2', id: 'F3', sim: 75 }], faces: ['R1', 'R2'] };
    const u = uneBuscasDeRosto([a, b]);
    expect(u.tipo).toBe('ok');
    if (u.tipo !== 'ok') return;
    expect(u.resultados).toEqual([{ cap: 'c1', id: 'F1', sim: 88 }, { cap: 'c2', id: 'F3', sim: 75 }, { cap: 'c1', id: 'F2', sim: 70 }]);
    expect(u.faces).toEqual(['R1', 'R2']);
  });

  it('uma selfie sem rosto é ignorada; erro só se nenhuma tiver rosto', () => {
    const ok = { tipo: /** @type {const} */ ('ok'), resultados: [{ cap: 'c', id: 'F9', sim: 85 }], faces: [] };
    expect(uneBuscasDeRosto([{ tipo: 'sem-rosto' }, ok, { tipo: 'sem-rosto' }])).toEqual({ tipo: 'ok', resultados: ok.resultados, faces: [] });
    expect(uneBuscasDeRosto([{ tipo: 'sem-rosto' }, { tipo: 'sem-rosto' }])).toEqual({ tipo: 'sem-rosto' });
  });

  it('quem saiu em qualquer selfie vale como saiu', () => {
    const ok = { tipo: /** @type {const} */ ('ok'), resultados: [{ cap: 'c', id: 'F1', sim: 90 }], faces: [] };
    expect(uneBuscasDeRosto([ok, { tipo: 'saiu' }])).toEqual({ tipo: 'saiu' });
  });

  it('sem índice nenhum: sem-indice', () => {
    expect(uneBuscasDeRosto([{ tipo: 'sem-rosto' }, { tipo: 'sem-indice' }])).toEqual({ tipo: 'sem-indice' });
  });
});

describe('câmera na busca pelo rosto (navegador)', () => {
  it('o HTML traz o painel da câmera (com o cancelar e o vídeo)', () => {
    const h = rostoHTML('');
    expect(h).toContain('id="rs-cam"');
    expect(h).toContain('id="rs-video"');
    expect(h).toContain('id="rs-cam-cancelar"');
    expect(h).toContain('playsinline');
  });

  it('o script tem o fallback para o input de arquivo e os três passos', () => {
    expect(SCRIPT_ROSTO).toContain("if (camPodeAbrir()) abreCamera(); else arquivo.click();");
    expect(SCRIPT_ROSTO).toContain("camFalhou = true;");
    expect(SCRIPT_ROSTO).toContain("facingMode: 'user'");
    expect(SCRIPT_ROSTO).toContain("'De frente'");
    expect(SCRIPT_ROSTO).toContain("'Vire um pouco'");
    expect(SCRIPT_ROSTO).toContain("'Agora sorria'");
    expect(SCRIPT_ROSTO).toContain('corpo.imagens = lista;');
    expect(SCRIPT_ROSTO).toContain('camPodeAbrir');
  });

  it('a animação do oval respeita reduced-motion', () => {
    expect(ROSTO_CSS).toContain('@media (prefers-reduced-motion:reduce){.rs-cam-oval.pisca{animation:none}}');
  });

  it('o input de arquivo de sempre continua no HTML', () => {
    expect(rostoHTML('')).toContain('id="rs-arquivo"');
  });
});
