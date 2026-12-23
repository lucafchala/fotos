// Repetidas dentro de um atalho no teto de fotos: a que não coube não pode ser
// lembrada como se tivesse entrado (a seguinte quebrava a galeria inteira).

import { describe, it, expect, afterEach, vi } from 'vitest';
import { percorre } from '../src/drive.js';
import { GALERIA_MAX_FOTOS } from '../src/config.js';

const id = (/** @type {string} */ p, /** @type {number} */ n) => p + String(n).padStart(20, '0');
const foto = (/** @type {number} */ n, /** @type {string} */ nome, size = 10) => ({ id: id('foto_', n), name: nome, mimeType: 'image/jpeg', size: String(size), imageMediaMetadata: { width: 3, height: 2, time: '2025:06:14 21:03:11' } });

afterEach(() => vi.unstubAllGlobals());

describe('teto de fotos com repetidas num atalho', () => {
  it('devolve a lista truncada em vez de lançar', async () => {
    const todas = Array.from({ length: GALERIA_MAX_FOTOS }, (_, i) => foto(i, `u${i}.jpg`));
    todas.push(foto(90000, 'dup.jpg', 10), foto(90001, 'dup.jpg', 20));
    vi.stubGlobal('fetch', async (/** @type {string} */ u) => {
      const q = new URL(u).searchParams;
      if ((q.get('q') || '').includes('raiz_')) return Response.json({ files: [{ id: id('atalho', 1), name: 'x', mimeType: 'application/vnd.google-apps.shortcut', shortcutDetails: { targetId: id('dest_', 1), targetMimeType: 'application/vnd.google-apps.folder' } }] });
      const de = Number(q.get('pageToken') || 0);
      return Response.json({ files: todas.slice(de, de + 1000), ...(de + 1000 < todas.length ? { nextPageToken: String(de + 1000) } : {}) });
    });
    const r = await percorre('chave', { id: id('raiz_', 1), resourceKey: '' }, 50, new Map());
    expect(r.total).toBe(GALERIA_MAX_FOTOS);
    expect(r.truncada).toBe(true);
  });
});
