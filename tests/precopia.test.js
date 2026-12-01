// Pré-cópia dos originais para o R2 (v4.9.0, src/precopia.js). O que estes
// testes prendem:
//  1. o cron copia o álbum inteiro (capítulos, vídeo do Live Photo e a pasta
//     do Instagram) para `o/<id>` no R2, sem a foto oculta;
//  2. o que já está no R2 não é baixado de novo;
//  3. orçamento por execução e progresso no KV: o resto vai na próxima;
//  4. "limite" do Google para a execução na hora;
//  5. sem R2 (a prévia) ou sem álbum configurado, nada;
//  6. o teto do bucket (src/r2-limite.js): medido pelo cron, falha fechado,
//     a pré-cópia para antes dele e as outras gravações também.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { precopiaAlbuns, andamentoDaPrecopia, arquivosDaListagem, slugsDaPrecopia, PRECOPIA_POR_VEZ, PRECOPIA_A_CADA_MS, marcoDosOriginais, faxinaUnica, FAXINA_CHAVE } from '../src/precopia.js';
import { varreR2, R2_ORIGINAL_VALIDADE_MS } from '../src/foto-rota.js';
import { limpaCacheDrive, limpaCacheCapitulos } from '../src/drive.js';
import { limpaMemoDoR2, limiteDoR2, r2TemEspaco, resumoDoR2, R2_MEDIR_A_CADA_MS } from '../src/r2-limite.js';

const FOLDER = 'application/vnd.google-apps.folder';
const pasta = (/** @type {string} */ id, /** @type {string} */ name) => ({ id, name, mimeType: FOLDER });
const foto = (/** @type {string} */ id) => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', size: '100', imageMediaMetadata: { width: 3000, height: 2000, time: '2026:06:20 20:00:00' } });

const AGORA = Date.parse('2026-11-20T15:00:00Z');
const ALBUM = {
  slug: 'entrenos2026', galeriaCapitulos: true,
  driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001',
  driveUrlInstagram: 'https://drive.google.com/drive/folders/PASTA_IG_00001',
  fotosOcultas: ['GALA_FOTO_0002'],
  // O estado de hoje: ainda não lançado (lançado, a pré-cópia para).
  comingSoon: true, visible: false,
};

/** @type {Record<string, any[]>} */
let ARVORE;
/** @type {string[]} */
let baixados;
/** @type {Set<string>} */
let recusaComLimite;
function kv() {
  const m = new Map();
  return {
    m,
    async get(/** @type {string} */ k) { return m.has(k) ? m.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); },
    async delete(/** @type {string} */ k) { m.delete(k); },
  };
}
function r2() {
  /** @type {Map<string, string>} */
  const m = new Map();
  return {
    m,
    async list(/** @type {any} */ op) {
      const todas = [...m.keys()].filter(k => k.startsWith(op.prefix || '')).sort();
      const ini = op.cursor ? Number(op.cursor) : 0;
      const lim = op.limit || 1000;
      const fatia = todas.slice(ini, ini + lim);
      const truncated = ini + lim < todas.length;
      return { objects: fatia.map(key => ({ key, size: String(m.get(key)).split('|').pop()?.length || 0 })), truncated, cursor: truncated ? String(ini + lim) : undefined };
    },
    async put(/** @type {string} */ k, /** @type {any} */ corpo, /** @type {any} */ op) {
      const t = typeof corpo === 'string' ? corpo : await new Response(corpo).text();
      m.set(k, `${op && op.httpMetadata ? op.httpMetadata.contentType : ''}|${t}`);
    },
    async delete(/** @type {string | string[]} */ ks) { for (const k of [].concat(/** @type {any} */ (ks))) m.delete(k); },
  };
}
/** @param {any} [extra] */
const ambiente = extra => ({ FOTOS: kv(), FOTOS_R2: r2(), GOOGLE_DRIVE_API_KEY: 'CHAVE', WORKERS_PLANO: 'pago', R2_PRECOPIA_SLUGS: 'entrenos2026', ...extra });

beforeEach(() => {
  limpaMemoDoR2();
  limpaCacheDrive();
  limpaCacheCapitulos();
  baixados = [];
  recusaComLimite = new Set();
  ARVORE = {
    RAIZ_PASTA_0001: [pasta('CAP_FESTA_0001', 'Festa Junina'), pasta('CAP_GALA_00001', 'Gala')],
    CAP_FESTA_0001: [foto('FESTA_FOTO_001'), foto('FESTA_FOTO_002')],
    CAP_GALA_00001: [foto('GALA_FOTO_0001'), foto('GALA_FOTO_0002')],
    PASTA_IG_00001: [foto('IG_FOTO_000001')],
  };
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const arquivo = url.pathname.match(/\/files\/([^/]+)$/)?.[1];
    if (arquivo && url.searchParams.get('alt') === 'media') {
      if (recusaComLimite.has(arquivo)) return Response.json({ error: { code: 403, message: 'quota', errors: [{ reason: 'downloadQuotaExceeded' }] } }, { status: 403 });
      baixados.push(arquivo);
      return new Response(`bytes-de-${arquivo}`, { headers: { 'Content-Type': 'image/jpeg' } });
    }
    const id = (url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1] || '';
    if (!ARVORE[id]) return Response.json({ error: { code: 404, message: 'File not found', errors: [{ reason: 'notFound' }] } }, { status: 404 });
    return Response.json({ files: ARVORE[id] });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('pré-cópia para o R2', () => {
  it('copia o álbum inteiro, a pasta do Instagram junto, sem a foto oculta', async () => {
    const env = ambiente();
    const r = await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    expect(r).toMatchObject({ slug: 'entrenos2026', copiados: 4, completo: true, parou: null });
    expect([...env.FOTOS_R2.m.keys()].sort()).toEqual(['o/FESTA_FOTO_001', 'o/FESTA_FOTO_002', 'o/GALA_FOTO_0001', 'o/IG_FOTO_000001']);
    expect(env.FOTOS_R2.m.get('o/FESTA_FOTO_001')).toBe('image/jpeg|bytes-de-FESTA_FOTO_001');
    // A pasta do Instagram vai primeiro.
    expect(baixados[0]).toBe('IG_FOTO_000001');
    const estado = JSON.parse(env.FOTOS.m.get('precopia:entrenos2026'));
    expect(estado).toMatchObject({ completo: true, copiados: 4, noR2: 4 });
    expect(await andamentoDaPrecopia(env)).toEqual({ albuns: 1, completos: 1, copiados: 4, noR2: 4 });
  });

  it('o que já está no R2 não é baixado de novo; completo, só volta depois do intervalo', async () => {
    const env = ambiente();
    await env.FOTOS_R2.put('o/FESTA_FOTO_001', 'ja');
    await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    expect(baixados).not.toContain('FESTA_FOTO_001');
    baixados = [];
    expect(await precopiaAlbuns(env, [ALBUM], { agora: AGORA + 60_000 })).toBeNull();
    ARVORE.CAP_GALA_00001.push(foto('GALA_FOTO_NOVA'));
    limpaCacheDrive();
    const r = await precopiaAlbuns(env, [ALBUM], { agora: AGORA + PRECOPIA_A_CADA_MS });
    expect(r && r.copiados).toBe(1);
    expect(baixados).toEqual(['GALA_FOTO_NOVA']);
  });

  it('orçamento por execução: o resto vai na próxima', async () => {
    const muitas = Array.from({ length: PRECOPIA_POR_VEZ + 5 }, (_, i) => foto(`MUITAS_${String(i).padStart(6, '0')}`));
    ARVORE.CAP_FESTA_0001 = muitas;
    const env = ambiente();
    const r1 = await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    expect(r1).toMatchObject({ copiados: PRECOPIA_POR_VEZ, completo: false, parou: 'orcamento' });
    const r2_ = await precopiaAlbuns(env, [ALBUM], { agora: AGORA + 300_000 });
    expect(r2_).toMatchObject({ completo: true });
    expect(env.FOTOS_R2.m.size).toBe(PRECOPIA_POR_VEZ + 5 + 2);
  });

  it('"limite" do Google para a execução e não marca a pasta como feita', async () => {
    recusaComLimite.add('IG_FOTO_000001');
    const env = ambiente();
    const r = await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    expect(r).toMatchObject({ copiados: 0, parou: 'limite', completo: false });
    recusaComLimite.clear();
    const r2_ = await precopiaAlbuns(env, [ALBUM], { agora: AGORA + 300_000 });
    expect(r2_).toMatchObject({ copiados: 4, completo: true });
  });

  it('sem R2, sem álbum configurado ou com álbum fora da lista: nada', async () => {
    expect(await precopiaAlbuns(ambiente({ FOTOS_R2: undefined }), [ALBUM])).toBeNull();
    expect(await precopiaAlbuns(ambiente({ R2_PRECOPIA_SLUGS: '' }), [ALBUM])).toBeNull();
    expect(await precopiaAlbuns(ambiente({ R2_PRECOPIA_SLUGS: 'outro' }), [ALBUM])).toBeNull();
    expect(baixados).toEqual([]);
    expect(await andamentoDaPrecopia(ambiente({ R2_PRECOPIA_SLUGS: '' }))).toBeNull();
    expect(slugsDaPrecopia({ R2_PRECOPIA_SLUGS: ' a, b ,,' })).toEqual(['a', 'b']);
  });

  it('arquivosDaListagem: o vídeo do Live Photo entra; o grande demais, não', () => {
    const lista = /** @type {any} */ ({
      rk: { FOTO_LIVE_0001: 'RK1' },
      secoes: [{ fotos: [
        ['FOTO_LIVE_0001', 1, 1, 'a.heic', 500, 0, 0, ['VIDEO_LIVE_001', 'a.mov', 900]],
        ['VIDEO_GIGANTE1', 1, 1, 'b.mov', 600 * 1024 * 1024],
        ['FOTO_OCULTA_01', 1, 1, 'c.jpg', 10],
      ] }],
    });
    expect(arquivosDaListagem(lista, new Set(['FOTO_OCULTA_01']))).toEqual([
      { id: 'FOTO_LIVE_0001', bytes: 500, rk: 'RK1' },
      { id: 'VIDEO_LIVE_001', bytes: 900, rk: '' },
    ]);
  });
});

const GB = 1024 * 1024 * 1024;
describe('teto do R2', () => {
  it('o limite vem de R2_LIMITE_GB (1 a 1000), senão 100 GB', () => {
    expect(limiteDoR2({})).toBe(100 * GB);
    expect(limiteDoR2({ R2_LIMITE_GB: '40' })).toBe(40 * GB);
    expect(limiteDoR2({ R2_LIMITE_GB: '0' })).toBe(100 * GB);
    expect(limiteDoR2({ R2_LIMITE_GB: 'muito' })).toBe(100 * GB);
    expect(limiteDoR2({ R2_LIMITE_GB: '5000' })).toBe(100 * GB);
  });

  it('falha fechado: sem medição, nada grava; o cron mede e libera', async () => {
    const env = ambiente({ R2_PRECOPIA_SLUGS: '' });
    await env.FOTOS_R2.put('w/X/480.webp', '12345');
    expect(await r2TemEspaco(env, 1)).toBe(false);
    await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    const uso = JSON.parse(env.FOTOS.m.get('r2:uso'));
    expect(uso).toMatchObject({ bytes: 5, objetos: 1, em: AGORA });
    limpaMemoDoR2();
    expect(await r2TemEspaco(env, 1)).toBe(true);
    expect(await r2TemEspaco(env, 100 * GB)).toBe(false);
  });

  it('a pré-cópia para antes do teto e soma o que gravou na medição', async () => {
    const env = ambiente({ R2_LIMITE_GB: '1' });
    const inicio = Math.floor(GB * 0.95) - 250;
    await env.FOTOS.put('r2:uso', JSON.stringify({ bytes: inicio, objetos: 9, em: AGORA }));
    const r = await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    // A pasta do Instagram (1 arquivo, 100 bytes) cabe; o lote do capítulo (200), não.
    expect(r).toMatchObject({ copiados: 1, parou: 'teto-r2', completo: false });
    expect(JSON.parse(env.FOTOS.m.get('r2:uso'))).toMatchObject({ bytes: inicio + 100, objetos: 10 });
  });

  it('no teto, a pré-cópia nem começa; medição velha é refeita', async () => {
    const env = ambiente({ R2_LIMITE_GB: '1' });
    await env.FOTOS.put('r2:uso', JSON.stringify({ bytes: GB, objetos: 1, em: AGORA }));
    expect(await precopiaAlbuns(env, [ALBUM], { agora: AGORA })).toBeNull();
    expect(baixados).toEqual([]);
    expect(await resumoDoR2(env)).toMatchObject({ usoGb: 1, limiteGb: 1, cheio: true });
    // Uma hora depois o cron mede de novo: o bucket (vazio) libera.
    limpaMemoDoR2();
    const r = await precopiaAlbuns(env, [ALBUM], { agora: AGORA + R2_MEDIR_A_CADA_MS });
    expect(r).toMatchObject({ copiados: 4, completo: true });
  });

  it('bordas: sem R2 ou KV, sem espaço e sem resumo; R2 que não lista, pré-cópia não roda', async () => {
    expect(await r2TemEspaco(null)).toBe(false);
    expect(await r2TemEspaco({ FOTOS_R2: {} })).toBe(false);
    expect(await resumoDoR2({})).toBeNull();
    const kvQuebrado = { get: async () => { throw new Error('KV fora'); } };
    expect(await r2TemEspaco({ FOTOS: kvQuebrado, FOTOS_R2: {} })).toBe(false);
    expect(await resumoDoR2({ FOTOS: kvQuebrado, FOTOS_R2: {} })).toMatchObject({ usoGb: 0, medidoEm: null, cheio: false });
    limpaMemoDoR2();
    const env = ambiente({ FOTOS_R2: { list: async () => { throw new Error('R2 fora'); } } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await precopiaAlbuns(env, [ALBUM], { agora: AGORA })).toBeNull();
    expect(baixados).toEqual([]);
  });

  it('estado ilegível no KV conta como não começado no andamento', async () => {
    const env = ambiente();
    await env.FOTOS.put('precopia:entrenos2026', '{quebrado');
    expect(await andamentoDaPrecopia(env)).toEqual({ albuns: 1, completos: 0, copiados: 0, noR2: 0 });
  });
});

// Pedido do dono, 01/12/2026: o R2 guarda só o que está em uso.
describe('R2 só com o que está em uso', () => {
  const LANCADO = { ...ALBUM, comingSoon: false, visible: true };

  it('lançado, a pré-cópia para e grava o instante do lançamento (sem laço de cópia)', async () => {
    const env = ambiente();
    expect(await precopiaAlbuns(env, [LANCADO], { agora: AGORA })).toBeNull();
    expect(baixados).toEqual([]);
    expect(env.FOTOS.m.get('r2:lancado:entrenos2026')).toBe(String(AGORA));
    // O instante não muda nas execuções seguintes.
    await precopiaAlbuns(env, [LANCADO], { agora: AGORA + 86400_000 });
    expect(env.FOTOS.m.get('r2:lancado:entrenos2026')).toBe(String(AGORA));
  });

  it('marcoDosOriginais: null antes do lançamento; depois, o instante do lançamento', async () => {
    const env = ambiente();
    expect(await marcoDosOriginais(env, [ALBUM], AGORA)).toBeNull();
    expect(await marcoDosOriginais(env, [LANCADO], AGORA + 1000)).toBe(AGORA + 1000);
    expect(await marcoDosOriginais(env, [LANCADO], AGORA + 9000)).toBe(AGORA + 1000);
    expect(await marcoDosOriginais(ambiente({ R2_PRECOPIA_SLUGS: '' }), [], AGORA)).toBe(0);
  });

  it('varreR2: antes do lançamento nenhum original expira; depois, conta do lançamento', async () => {
    const DIA = 86400_000;
    const velho = new Date(AGORA - 100 * DIA);
    const bucket = {
      m: new Map([['o/A', velho], ['w/A/350.webp', velho], ['w/B/350.webp', new Date(AGORA - DIA)]]),
      async list(/** @type {any} */ op) { return { objects: [...this.m.keys()].filter(k => k.startsWith(op.prefix)).map(key => ({ key, uploaded: this.m.get(key) })), truncated: false }; },
      async delete(/** @type {string[]} */ ks) { for (const k of ks) this.m.delete(k); },
    };
    const env = { FOTOS_R2: bucket, FOTOS: kv() };
    expect(await varreR2(env, AGORA, null)).toMatchObject({ apagadas: 1, originais: 0 });
    expect([...bucket.m.keys()].sort()).toEqual(['o/A', 'w/B/350.webp']);
    // Lançado há 3 dias: o original ainda vale.
    expect(await varreR2(env, AGORA, AGORA - 3 * DIA)).toMatchObject({ originais: 0 });
    // Lançado há mais que a validade, sem download: some.
    expect(await varreR2(env, AGORA, AGORA - R2_ORIGINAL_VALIDADE_MS - DIA)).toMatchObject({ originais: 1 });
    expect(bucket.m.has('o/A')).toBe(false);
  });

  it('faxina única: apaga tudo que não é do álbum, uma vez só', async () => {
    const env = ambiente();
    await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    for (const k of ['o/OUTRO_PROJ_01', 'w/OUTRO_PROJ_01/350.webp', 'w/FESTA_FOTO_001/350.webp']) await env.FOTOS_R2.put(k, 'x');
    const r = await faxinaUnica(env, [ALBUM]);
    expect(r).toEqual({ apagadas: 2, feita: true });
    expect([...env.FOTOS_R2.m.keys()].sort()).toEqual(['o/FESTA_FOTO_001', 'o/FESTA_FOTO_002', 'o/GALA_FOTO_0001', 'o/IG_FOTO_000001', 'w/FESTA_FOTO_001/350.webp']);
    await env.FOTOS_R2.put('o/OUTRO_PROJ_02', 'x');
    expect(await faxinaUnica(env, [ALBUM])).toBeNull();
    expect(env.FOTOS_R2.m.has('o/OUTRO_PROJ_02')).toBe(true);
  });

  it('faxina falha fechada: pasta do álbum que não abre, nada apagado', async () => {
    const env = ambiente();
    await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    await env.FOTOS_R2.put('o/OUTRO_PROJ_01', 'x');
    limpaCacheDrive(); limpaCacheCapitulos();
    delete ARVORE.CAP_GALA_00001;
    ARVORE.RAIZ_PASTA_0001 = [pasta('CAP_FESTA_0001', 'Festa Junina')];
    // Lista com menos da metade do que a pré-cópia contou: suspeita, não apaga.
    ARVORE.CAP_FESTA_0001 = [];
    ARVORE.PASTA_IG_00001 = [];
    expect(await faxinaUnica(env, [ALBUM])).toBeNull();
    expect(env.FOTOS_R2.m.size).toBe(5);
    expect(env.FOTOS.m.get(FAXINA_CHAVE)).toBeUndefined();
  });
});

describe('faxina em várias execuções', () => {
  it('bucket grande: anda por páginas, passa de w/ para o/ e termina', async () => {
    const env = ambiente();
    await precopiaAlbuns(env, [ALBUM], { agora: AGORA });
    for (let i = 0; i < 50 * 1000; i++) await env.FOTOS_R2.put(`w/OUTRO_${String(i).padStart(6, '0')}/350.webp`, 'x');
    await env.FOTOS_R2.put('o/OUTRO_PROJ_01', 'x');
    const r1 = await faxinaUnica(env, [ALBUM]);
    expect(r1 && r1.feita).toBe(false);
    expect(JSON.parse(env.FOTOS.m.get(FAXINA_CHAVE)).fase).toBe('w/');
    const r2_ = await faxinaUnica(env, [ALBUM]);
    expect(r2_ && r2_.feita).toBe(true);
    // O cursor do r2() de teste é uma posição (apagar no meio pula chaves); o
    // do R2 de verdade não. Aqui basta: o/ foi varrido e a faxina terminou.
    expect(env.FOTOS_R2.m.has('o/OUTRO_PROJ_01')).toBe(false);
    expect(env.FOTOS_R2.m.has('o/FESTA_FOTO_001')).toBe(true);
  });
});
