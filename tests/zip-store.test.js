import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 as crcZlib } from 'node:zlib';
import { ZIP_STORE_JS } from '../src/ui/zip-store.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';

// O MESMO texto que a página roda.
const criaZipStore = new Function(ZIP_STORE_JS + '; return criaZipStore;')();

async function monta(arquivos) {
  const partes = [];
  const z = criaZipStore(async (u8) => { partes.push(u8); });
  const nomes = [];
  for (const [n, b] of arquivos) nomes.push(await z.adiciona(n, b));
  await z.fim();
  return { zip: Buffer.concat(partes), nomes };
}

describe('ZIP store da galeria (#248)', () => {
  it('lê de volta: nomes, tamanhos, CRC e bytes idênticos', async () => {
    const a = new Uint8Array(70000).map((_, i) => (i * 7) & 255);
    const b = new TextEncoder().encode('olá');
    const { zip } = await monta([['IMG_001.JPG', a], ['ação.txt', b]]);
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    const fim = zip.length - 22;
    expect(zip.readUInt32LE(fim)).toBe(0x06054b50);
    expect(zip.readUInt16LE(fim + 10)).toBe(2);
    let p = zip.readUInt32LE(fim + 16);
    const lidos = [];
    for (let i = 0; i < 2; i++) {
      expect(zip.readUInt32LE(p)).toBe(0x02014b50);
      const crc = zip.readUInt32LE(p + 16);
      const tam = zip.readUInt32LE(p + 24);
      const nl = zip.readUInt16LE(p + 28);
      const off = zip.readUInt32LE(p + 42);
      const nome = zip.subarray(p + 46, p + 46 + nl).toString('utf8');
      const dados = zip.subarray(off + 30 + zip.readUInt16LE(off + 26), off + 30 + zip.readUInt16LE(off + 26) + tam);
      expect(crc).toBe(crcZlib(dados));
      expect(zip.readUInt16LE(off + 8)).toBe(0);
      lidos.push([nome, dados]);
      p += 46 + nl;
    }
    expect(lidos[0][0]).toBe('IMG_001.JPG');
    expect(Buffer.compare(lidos[0][1], Buffer.from(a))).toBe(0);
    expect(lidos[1][0]).toBe('ação.txt');
    expect(lidos[1][1].toString()).toBe('olá');
  });

  it('nome repetido ganha (2) e barra vira sublinhado', async () => {
    const { nomes } = await monta([['a.jpg', new Uint8Array(1)], ['A.jpg', new Uint8Array(1)], ['x/y.jpg', new Uint8Array(1)]]);
    expect(nomes).toEqual(['a.jpg', 'A (2).jpg', 'x_y.jpg']);
  });

  it('o unzip do sistema aceita o arquivo e confere o CRC', async () => {
    const { zip } = await monta([['um.bin', new Uint8Array(5000).fill(9)], ['dois.bin', new Uint8Array(0)]]);
    const dir = mkdtempSync(join(tmpdir(), 'zip-'));
    const arq = join(dir, 't.zip');
    writeFileSync(arq, zip);
    let saida;
    try { saida = execFileSync('unzip', ['-t', arq], { encoding: 'utf8' }); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
    expect(saida).toContain('No errors detected');
    expect(readFileSync(arq).length).toBe(zip.length);
  });
});

describe('botão de ZIP só no computador', () => {
  it('o script da galeria liga o ZIP a ponteiro fino fora do iOS e reaproveita a fila e a contagem', () => {
    const js = GALERIA_JS.texto + GALERIA_EXTRA_JS.texto; // downloads vivem no arquivo extra (#254)
    expect(js).toContain('function criaZipStore');
    expect(js).toMatch(/!IOS && matchMedia\('\(hover:hover\) and \(pointer:fine\)'\)/);
    expect(js).toMatch(/noComputador\(\) && com\.length > 1/);
    expect(js).toContain("buscaNaFila(grupo[k], v, minha, botao, contadas.has(grupo[k].id))");
    expect(js).toContain('data-acao');
    expect(js).toContain("'cancela-zip'");
  });
});
