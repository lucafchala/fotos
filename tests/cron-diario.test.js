// O cron das 03:00 (scheduled() em src/index.js). Cada tarefa diária tem teste
// próprio, mas chamada direto: se a chamada sumir do cron, nada acusa. Aqui se
// roda o cron e se confere o EFEITO de cada uma.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { chaveDaSelfie } from '../src/acesso.js';
import { limpaMemoDoR2 } from '../src/r2-limite.js';
import { ctxColetor } from './helpers/ctx.js';
import { d1Sqlite } from './helpers/d1.js';
import { r2Falso } from './helpers/r2.js';
import { withDurableObjects } from './helpers/do.js';

const DIA = 86400_000;
const AGORA = Date.parse('2026-12-20T03:00:00Z');
const ha = (/** @type {number} */ dias) => new Date(AGORA - dias * DIA).toISOString();

/** @type {any} */ let env;
/** @type {ReturnType<typeof d1Sqlite>} */ let db;
/** @type {ReturnType<typeof r2Falso>} */ let r2;
/** @type {Map<string, string>} */ let kv;

beforeEach(() => {
  vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
  vi.spyOn(console, 'log').mockImplementation(() => {});
  limpaMemoDoR2();
  db = d1Sqlite();
  r2 = r2Falso({ [chaveDaSelfie('festa', 'a'.repeat(16), 1)]: 'JPEG', 'w/VELHA/350.webp': 'x', 'w/NOVA/350.webp': 'x' });
  // O dublê não carimba a data: a varredura decide por ela.
  const listar = r2.list;
  r2.list = async o => {
    const p = await listar(o);
    return { ...p, objects: p.objects.map(x => ({ ...x, uploaded: new Date(AGORA - (x.key.includes('VELHA') ? 8 : 1) * DIA) })) };
  };
  kv = new Map([['events', '[]']]);
  env = withDurableObjects({
    FOTOS: {
      async get(/** @type {string} */ k) { return kv.get(k) ?? null; },
      async put(/** @type {string} */ k, /** @type {string} */ v) { kv.set(k, v); },
      async delete(/** @type {string} */ k) { kv.delete(k); },
      async list() { return { keys: [], list_complete: true }; },
    },
    CONSENT_DB: db,
    FOTOS_R2: r2,
  });
  const aceite = db.sqlite.prepare("INSERT INTO image_use_consent (id, created_at, event_slug, terms_version) VALUES (?, ?, 'x', 'v')");
  aceite.run('vencido', ha(1826));
  aceite.run('no-prazo', ha(1824));
  db.sqlite.prepare("INSERT INTO acesso_pedido (id, slug, nome, criado_em) VALUES (?, 'festa', 'Fulana', ?)").run('a'.repeat(16), ha(8));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

const roda = async (/** @type {number} */ scheduledTime) => {
  const ctx = ctxColetor();
  await worker.scheduled(/** @type {any} */ ({ scheduledTime }), env, /** @type {any} */ (ctx));
  await ctx.drena();
};
const aceites = () => db.sqlite.prepare('SELECT id FROM image_use_consent ORDER BY id').all().map((/** @type {any} */ l) => l.id);
const pedido = () => /** @type {any} */ (db.sqlite.prepare('SELECT status FROM acesso_pedido').get()).status;

describe('cron das 03:00', () => {
  it('poda o consentimento vencido e só ele', async () => {
    await roda(AGORA);
    expect(aceites()).toEqual(['no-prazo']);
  });

  it('recusa o pedido de acesso parado e apaga a selfie dele', async () => {
    await roda(AGORA);
    expect(pedido()).toBe('recusado');
    expect([...r2.objetos.keys()].filter(k => k.startsWith('acesso/'))).toEqual([]);
  });

  it('apaga a cópia do R2 sem uso', async () => {
    await roda(AGORA);
    expect(r2.objetos.has('w/VELHA/350.webp')).toBe(false);
    expect(r2.objetos.has('w/NOVA/350.webp')).toBe(true);
  });

  it('mede o uso do R2 (sem medição o teto não libera cópia nenhuma)', async () => {
    await roda(AGORA);
    expect(JSON.parse(String(kv.get('r2:uso')))).toMatchObject({ em: AGORA });
  });

  it('fora das 03:00 nada é apagado, mas o R2 é medido', async () => {
    await roda(AGORA + 3600_000);
    expect(aceites()).toEqual(['no-prazo', 'vencido']);
    expect(pedido()).toBe('pendente');
    expect(r2.objetos.has('w/VELHA/350.webp')).toBe(true);
    expect(kv.has('r2:uso')).toBe(true);
  });
});
