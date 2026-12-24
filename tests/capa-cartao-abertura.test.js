// Cartão da home para álbum com "Texto de abertura" sem `thumbnailUrl` (o
// Entre Nós estava sem capa): o cartão usa a mesma foto que a abertura do álbum
// usa (primeira "Foto de capa", depois a primeira capa de capítulo escolhida).
// Também prende o reduced-motion do índice da galeria sem abertura.
import { describe, it, expect } from 'vitest';
import { galleryHTML } from '../src/ui/gallery.js';
import { capaDoCartao } from '../src/drive.js';
import { galeriaIndiceHTML } from '../src/ui/galeria-indice.js';

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const base = { slug: 'entrenos2026', title: 'Entre Nós', date: '2026-11-06', accessType: 'public', galeriaCapitulos: true, galeriaAbertura: 'Três anos de Santa Cruz.' };

describe('home: capa do cartão de projeto com abertura', () => {
  it('sem thumbnailUrl, usa a primeira capa de capítulo escolhida (capasEventos)', () => {
    const e = /** @type {any} */ ({ ...base, capasEventos: { 'festa-junina': ID } });
    expect(capaDoCartao(e)).toBe(`https://lh3.googleusercontent.com/d/${ID}=w1200`);
    const h = galleryHTML([e], null, 'N');
    expect(h).toContain(`https://lh3.googleusercontent.com/d/${ID}=w`);
    expect(h).toContain('href="/entrenos2026"');
  });

  it('com thumbnailUrl, a capa do próprio registro continua mandando', () => {
    const url = `https://lh3.googleusercontent.com/d/OUTRA_CAPA_0001=s0`;
    const e = /** @type {any} */ ({ ...base, thumbnailUrl: url, capasEventos: { 'festa-junina': ID } });
    expect(capaDoCartao(e)).toBe(url);
  });

  it('"Foto de capa" do projeto vem antes da capa de capítulo', () => {
    const foto = `https://lh3.googleusercontent.com/d/FOTO_DE_CAPA_0001=s0`;
    const e = /** @type {any} */ ({ ...base, photos: [foto], capasEventos: { 'festa-junina': ID } });
    expect(capaDoCartao(e)).toBe(foto);
  });

  it('sem "Texto de abertura", não inventa capa: continua sem foto', () => {
    const e = /** @type {any} */ ({ ...base, galeriaAbertura: '', capasEventos: { 'festa-junina': ID } });
    expect(capaDoCartao(e)).toBe('');
    expect(galleryHTML([e], null, 'N')).toContain('class="thumb-ph"');
  });
});

describe('índice da galeria: reduced-motion', () => {
  const caps = { caps: [{ id: 'CAP_A_0000000001', slug: 'a', nome: 'A' }] };
  const resumo = { CAP_A_0000000001: { n: 3, capas: [ID] } };
  it('sem abertura, o índice traz a regra de movimento reduzido', () => {
    const h = galeriaIndiceHTML({ event: { slug: 'x-album', title: 'X', accessType: 'public', galeriaCapitulos: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' }, caps: /** @type {any} */ (caps), resumo, ocultas: [], dono: false, indexavel: false });
    expect(h).toContain('@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}');
  });
});
