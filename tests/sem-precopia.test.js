// Sem pré-cópia de originais (cron) e um balde só para o download e o vídeo
// da galeria. O original vai para o R2 só quando alguém o baixa.
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import * as config from '../src/config.js';
import { fonteDoServidor } from './helpers/fonte.js';

const SRC = new URL('../src/', import.meta.url);

describe('sem pré-cópia', () => {
  it('o módulo da pré-cópia saiu do repositório', () => {
    expect(existsSync(new URL('precopia.js', SRC))).toBe(false);
  });
  it('nada no servidor chama pré-cópia nem a faxina dela', () => {
    const fonte = fonteDoServidor();
    expect(fonte).not.toMatch(/precopia|faxinaUnica|marcoDosOriginais/);
    expect(fonte).not.toMatch(/aquece\.js|aqueceAlbuns/);
  });
});

describe('balde da galeria', () => {
  it('o vídeo usa os valores do balde de download, sem constante própria', () => {
    expect(config.GALERIA_BAIXAR_BUCKET).toEqual({ capacity: 6000, perHour: 20000 });
    expect('GALERIA_VIDEO_BUCKET' in config).toBe(false);
  });
});
