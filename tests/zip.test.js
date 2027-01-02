// O ZIP do "Baixar todas" (src/navegador/zip.js): o que entra é o que sai, e o erro de uma foto
// desfaz o arquivo em vez de entregar um ZIP pela metade. Baixar de verdade, no navegador,
// está em scripts/verifica-novidades.mjs.

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { juntaEmZip, nomesLivres } from '../src/navegador/zip.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';

/** @param {[string, Uint8Array<ArrayBuffer>][]} lista */
async function* fotos(lista) { for (const [nome, bytes] of lista) yield new File([bytes], nome); }

/** Os arquivos de um ZIP, lidos pelo índice do fim, como o sistema faz. @param {Buffer} zip */
function le(zip) {
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = zip.readUInt32LE(fim + 16);
  return Array.from({ length: zip.readUInt16LE(fim + 10) }, () => {
    const tam = zip.readUInt32LE(p + 24), nl = zip.readUInt16LE(p + 28), el = zip.readUInt16LE(p + 30), cl = zip.readUInt16LE(p + 32), off = zip.readUInt32LE(p + 42);
    const ini = off + 30 + zip.readUInt16LE(off + 26) + zip.readUInt16LE(off + 28);
    const r = { nome: zip.subarray(p + 46, p + 46 + nl).toString('utf8'), metodo: zip.readUInt16LE(p + 10), bytes: zip.subarray(ini, ini + tam) };
    p += 46 + nl + el + cl;
    return r;
  });
}

describe('o ZIP das fotos (#248)', () => {
  const grande = new Uint8Array(70000).map((_, i) => (i * 7) & 255);

  it('os bytes e os nomes saem iguais, sem compressão', async () => {
    const blob = await juntaEmZip(fotos([['IMG_001.JPG', grande], ['ação.txt', new TextEncoder().encode('olá')]]), null);
    expect(blob?.type).toBe('application/zip');
    const r = le(Buffer.from(await /** @type {Blob} */ (blob).arrayBuffer()));
    expect(r.map(x => [x.nome, x.metodo])).toEqual([['IMG_001.JPG', 0], ['ação.txt', 0]]);
    expect(Buffer.compare(r[0].bytes, Buffer.from(grande))).toBe(0);
    expect(r[1].bytes.toString()).toBe('olá');
  });

  it('o unzip do sistema aceita o arquivo e confere o CRC', async () => {
    const blob = /** @type {Blob} */ (await juntaEmZip(fotos([['um.bin', grande], ['dois.bin', new Uint8Array(0)]]), null));
    const arq = join(mkdtempSync(join(tmpdir(), 'zip-')), 't.zip');
    writeFileSync(arq, Buffer.from(await blob.arrayBuffer()));
    let saida;
    try { saida = execFileSync('unzip', ['-t', arq], { encoding: 'utf8' }); } catch (e) { if (/** @type {any} */ (e).code === 'ENOENT') return; throw e; }
    expect(saida).toContain('No errors detected');
  });

  it('nome repetido ganha (2), e barra não vira pasta', () => {
    const nome = nomesLivres();
    expect(['a.jpg', 'A.jpg', 'a.jpg', 'x/y.jpg', 'sem-ponto', 'sem-ponto', ''].map(nome)).toEqual(['a.jpg', 'A (2).jpg', 'a (3).jpg', 'x_y.jpg', 'sem-ponto', 'sem-ponto (2)', 'arquivo']);
  });

  it('no disco: grava aos poucos e fecha; se uma foto falha, desfaz o arquivo e o erro sai igual', async () => {
    const disco = () => {
      const r = { bytes: /** @type {Uint8Array[]} */ ([]), fechado: false, desfeito: /** @type {unknown} */ (null), saida: /** @type {any} */ (null) };
      r.saida = new WritableStream({ write: b => { r.bytes.push(b); }, close: () => { r.fechado = true; }, abort: m => { r.desfeito = m; } });
      return r;
    };
    const bom = disco();
    expect(await juntaEmZip(fotos([['a.bin', grande]]), bom.saida)).toBe(null);
    expect([bom.fechado, le(Buffer.concat(bom.bytes)).map(x => x.nome)]).toEqual([true, ['a.bin']]);
    const ruim = disco(), falha = new Error('Cancelado.');
    await expect(juntaEmZip((async function* () { yield new File([grande], 'a.bin'); throw falha; })(), ruim.saida)).rejects.toBe(falha);
    expect([ruim.fechado, ruim.desfeito]).toEqual([false, falha]);
  });
});

describe('botão de ZIP só no computador', () => {
  it('o script da galeria liga o ZIP a ponteiro fino fora do iOS e reaproveita a fila e a contagem', () => {
    const js = GALERIA_JS.texto + GALERIA_EXTRA_JS.texto; // downloads vivem no arquivo extra (#254)
    expect(js).toMatch(/!IOS && matchMedia\('\(hover:hover\) and \(pointer:fine\)'\)/);
    expect(js).toMatch(/noComputador\(\) && com\.length > 1/);
    expect(js).toContain('buscaNaFila(grupo[k], v, minha, botao, contadas.has(grupo[k].id))');
    expect(js).toContain("'cancela-zip'");
  });
});
