/* global atob, TransformStream, ReadableStream */
// A limpeza da posição usa TransformStream e um fluxo feito em JS: aqui ela roda no
// workerd de verdade, com o Content-Length que o download manda (6.35.0).
import { describe, it, expect } from 'vitest';
import { semPosicao } from '../../src/sem-posicao.js';
import { comTamanho } from '../../src/data-download.js';

// O mesmo HEIC de tests/sem-posicao.test.js, com uma posição inventada.
const HEIC = Uint8Array.from(atob(
  'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAgdtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAAEZpbG9jAAAAAERAAAMAAQAAAAACKwABAAAAAAAAAD0AAgAAAA' +
  'ACaAABAAAAAAAAAVoAAwAAAAADwgABAAAAAAAAAWIAAABiaWluZgAAAAAAAwAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAACppbmZlAgAAAQADAABtaW1lAGFwcGxp' +
  'Y2F0aW9uL3JkZit4bWwAAAAAAA5waXRtAAAAAAABAAAA/GlwcnAAAADcaXBjbwAAAHVodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQApQg' +
  'EBA3AAAAMAkAAAAwAAAwAeoCCBBZbqrprm4CGgwIAAAAyAAAADAIRiAAEABkQBwXPBiQAAABNjb2xybmNseAABAA0ABoAAAAAUaXNwZQAAAAAAAABAAAAAQAAAAChjbGFwAAAAEAAAAAEAAAAQAAAA' +
  'Af///9AAAAAC////0AAAAAIAAAAQcGl4aQAAAAADCAgIAAAAGGlwbWEAAAAAAAAAAQABBYECAwWEAAAAKGlyZWYAAAAAAAAADmNkc2MAAgABAAEAAAAOY2RzYwADAAEAAQAAAwFtZGF0AAAAOSgBrw' +
  'tIXDiQ9f6nzRsAbfd4h0ydXyd1FCDp3USXiq2E6MXVTyiCnTvrWYZ9H7d0gLn9+deQtKMq5gAAAAZFeGlmAABNTQAqAAAACAAFAQ8AAgAAAAsAAABKARAAAgAAABEAAABVATIAAgAAABQAAABmh2kA' +
  'BAAAAAEAAAB6iCUABAAAAAEAAAC3AAAAAEZhYnJpY2FudGUAQ2VsdWxhciBkZSBUZXN0ZQAyMDI2OjEyOjA1IDIxOjMwOjAwAAACkAMAAgAAABQAAACUpDQAAgAAAA8AAACoMjAyNjoxMjowNSAyMT' +
  'ozMDowMABMZW50ZSBkZSBUZXN0ZQAABwAAAAEAAAAEAgMAAAABAAIAAAACUwAAAAACAAUAAAADAAABDQADAAIAAAACVwAAAAAEAAUAAAADAAABJQAGAAUAAAABAAABPQAdAAIAAAALAAABRQAAAAwA' +
  'AAABAAAAIgAAAAEAABYuAAAAZAAAABQAAAABAAAAHgAAAAEAABDhAAAAZAAAHeYAAAAKMjAyNjoxMjowNQA8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIj48cmRmOlJERiB4bWxucz' +
  'pyZGY9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMiPjxyZGY6RGVzY3JpcHRpb24geG1sbnM6ZXhpZj0iaHR0cDovL25zLmFkb2JlLmNvbS9leGlmLzEuMC8iIHht' +
  'bG5zOnhtcD0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wLyIgZXhpZjpHUFNMYXRpdHVkZT0iMTIsMzQuOTQ2M1MiIHhtcDpDcmVhdG9yVG9vbD0iQXBwIGRlIFRlc3RlIj48ZXhpZjpHUFNMb2' +
  '5naXR1ZGU+MjAsMzAuNzIwMVc8L2V4aWY6R1BTTG9uZ2l0dWRlPjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4='), c => c.charCodeAt(0));
const texto = (/** @type {Uint8Array} */ b) => String.fromCharCode(...b);

describe('no workerd', () => {
  it('o HEIC sai inteiro e sem a posição, chegando em pedaços ou de uma vez', async () => {
    expect(texto(HEIC)).toContain('12,34.9463S');
    for (const n of [100, HEIC.length]) {
      const { readable, writable } = new TransformStream();
      const w = writable.getWriter();
      const manda = (async () => { for (let i = 0; i < HEIC.length; i += n) await w.write(HEIC.slice(i, i + n)); await w.close(); })();
      const r = new Response(await semPosicao(readable, 'heif'), { headers: { 'Content-Length': String(HEIC.length) } });
      const b = new Uint8Array(await r.arrayBuffer());
      await manda;
      expect(b.length).toBe(HEIC.length);
      expect(texto(b)).not.toContain('12,34.9463S');
      expect(texto(b)).toContain('Celular de Teste');
    }
  });

  // Sem o tamanho declarado, um arquivo cortado no meio chegava como se fosse inteiro.
  it('com o tamanho declarado, o arquivo inteiro passa e o cortado vira erro', async () => {
    const corpo = (/** @type {number} */ n) => new ReadableStream({ start(c) { c.enqueue(HEIC.slice(0, n)); c.close(); } });
    expect((await new Response(comTamanho(corpo(HEIC.length), HEIC.length)).arrayBuffer()).byteLength).toBe(HEIC.length);
    await expect(new Response(comTamanho(corpo(400), HEIC.length)).arrayBuffer()).rejects.toThrow();
    expect((await new Response(comTamanho(corpo(400), 0)).arrayBuffer()).byteLength).toBe(400);
  });
});
