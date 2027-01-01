import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { stripImageMetadata } from '../src/metadados.js';
import { resetDegraded } from '../src/degradacao.js';
import { withDurableObjects } from './helpers/do.js';
import { pedidosGravados, relogioAdiantavel } from './helpers/pedidos.js';

const seg = (m, corpo) => [0xFF, m, (corpo.length + 2) >> 8, (corpo.length + 2) & 255, ...corpo];
const EXIF = seg(0xE1, [...Buffer.from('Exif\0\0GPS-SECRETO')]);
// Progressivo: dois SOS com DHT no meio, reinícios (FF D0) e 0xFF literal (FF 00).
const IMAGEM = [
  ...seg(0xDB, Array(65).fill(1)), ...seg(0xC2, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]),
  ...seg(0xC4, [0, 1, 2]), ...seg(0xDD, [0, 1]),
  ...seg(0xDA, [1, 1, 0, 0, 0, 0]), 0x12, 0xFF, 0x00, 0x34, 0xFF, 0xD0, 0x56, 0xFF, 0xD1, 0x78,
  ...seg(0xC4, [0x10, 3, 4]),
  ...seg(0xDA, [1, 1, 0, 1, 63, 0]), 0x9A, 0xFF, 0x00, 0xBC,
];
const EOI = [0xFF, 0xD9];
const limpa = bytes => stripImageMetadata(Buffer.from(bytes).toString('base64'));
const bytesDe = r => [...Buffer.from(r.base64, 'base64')];

describe('JPEG: nada depois do fim da imagem vai junto', () => {
  it('corta o vídeo e a segunda imagem colados depois do EOI, sem tocar na imagem', () => {
    const segundo = [0xFF, 0xD8, ...EXIF, ...IMAGEM, ...EOI];
    const video = [0, 0, 0, 0x18, ...Buffer.from('ftypmp42 +23.5505-046.6333/')];
    const r = limpa([0xFF, 0xD8, ...EXIF, ...IMAGEM, ...EOI, ...segundo, ...video]);
    expect(r.stripped).toBe(true);
    expect(bytesDe(r)).toEqual([0xFF, 0xD8, ...IMAGEM, ...EOI]);
  });

  it('também limpa metadado posto entre os scans', () => {
    const corte = IMAGEM.lastIndexOf(0xDA) - 1;
    const r = limpa([0xFF, 0xD8, ...IMAGEM.slice(0, corte), ...EXIF, ...IMAGEM.slice(corte), ...EOI]);
    expect(bytesDe(r)).toEqual([0xFF, 0xD8, ...IMAGEM, ...EOI]);
  });

  it('arquivo cortado, sem EOI, continua sendo aceito inteiro', () => {
    const r = limpa([0xFF, 0xD8, ...IMAGEM]);
    expect(bytesDe(r)).toEqual([0xFF, 0xD8, ...IMAGEM]);
  });
});

describe('pedido de remoção com foto anexada', () => {
  const mails = [];
  beforeEach(() => {
    resetDegraded();
    mails.length = 0;
    relogioAdiantavel();
    vi.stubGlobal('fetch', vi.fn(async (url, o) => {
      if (new URL(String(url)).host === 'api.resend.com') { mails.push(JSON.parse(o.body)); return Response.json({ id: '1' }); }
      return Response.json({ success: true });
    }));
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  const ambiente = () => {
    const m = new Map([['events', '[]']]);
    return withDurableObjects({
      _m: m,
      FOTOS: {
        async get(k) { return m.get(k) ?? null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
        async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
      },
      TURNSTILE_SECRET_KEY: 't', RESEND_API_KEY: 'k', ADMIN_EMAIL: 'dono@example.com',
    });
  };
  const pede = (env, tamanho) => {
    const foto = Buffer.concat([Buffer.from([0xFF, 0xD8, ...seg(0xDB, Array(65).fill(1)), ...seg(0xDA, [1, 1, 0, 0, 63, 0])]), Buffer.alloc(tamanho - 100, 7), Buffer.from(EOI)]);
    return worker.fetch(new Request('https://fotos.lucafchala.com/api/removal-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9' },
      body: JSON.stringify({ eventSlug: 'festa', method: 'upload', fileName: 'a.jpg', fileBase64: foto.toString('base64'), email: 'ana@example.com', phone: '11999999999', consent: true, turnstileToken: 'z' }),
    }), env, { waitUntil() {}, passThroughOnException() {} });
  };

  it('2 MB passam: o dono recebe o anexo e o pedido é gravado', async () => {
    const env = ambiente();
    const r = await pede(env, 2 * 1024 * 1024);
    expect(r.status).toBe(200);
    expect(mails.filter(m => m.attachments)).toHaveLength(1);
    expect(await pedidosGravados(env._m)).toHaveLength(1);
  });

  it('3 MB são recusados dizendo o limite e a saída', async () => {
    const r = await pede(ambiente(), 3 * 1024 * 1024);
    expect(r.status).toBe(413);
    expect((await r.json()).error).toMatch(/máx\. 2 MB.*número ou link/);
    expect(mails).toHaveLength(0);
  });
});
