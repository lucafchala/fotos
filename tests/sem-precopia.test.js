// Sem pré-cópia de originais (cron) e um balde só para o download e o vídeo
// da galeria. O original vai para o R2 só quando alguém o baixa.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import * as config from '../src/config.js';

const SRC = new URL('../src/', import.meta.url);

describe('sem pré-cópia', () => {
  it('o módulo da pré-cópia saiu do repositório', () => {
    expect(existsSync(new URL('precopia.js', SRC))).toBe(false);
  });
  it('o cron não chama pré-cópia nem faxina', () => {
    const index = readFileSync(new URL('index.js', SRC), 'utf8');
    expect(index).not.toMatch(/precopia|faxinaUnica|marcoDosOriginais/);
    expect(index).not.toMatch(/aquece\.js|aqueceAlbuns/);
  });
});

describe('balde da galeria', () => {
  it('um só balde para o download e o vídeo, com os valores de sempre', () => {
    expect(config.GALERIA_BAIXAR_BUCKET).toEqual({ capacity: 6000, perHour: 20000 });
    expect('GALERIA_VIDEO_BUCKET' in config).toBe(false);
  });
});
