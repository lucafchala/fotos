// O resumo dos capítulos no objeto 'resumos' (01/12/2026). O defeito: o mapa do
// álbum inteiro era lido (da memória do isolate, da Cache API ou do KV, que
// podiam estar velhos), mudado e regravado por quem abria um capítulo. Com dois
// capítulos abertos juntos, a última gravação apagava a outra, e o índice
// mostrava "Sem data" em capítulos que o topo já datava (25 capítulos
// aquecidos, só 6 com ano no índice).
import { describe, it, expect, beforeEach } from 'vitest';
import { registraResumo, lerResumo, limpaCacheCapitulos } from '../src/drive.js';

/** Dublê do objeto: uma chave por capítulo, como src/counters.js. */
function objetoFalso() {
  /** @type {Map<string, any>} */
  const guarda = new Map();
  const obj = {
    chamadas: 0,
    async gravaResumoCap(/** @type {string} */ raiz, /** @type {string} */ cap, /** @type {any} */ r) { obj.chamadas++; guarda.set(`r:${raiz}:${cap}`, r); return obj.resumos(raiz); },
    async resumos(/** @type {string} */ raiz) {
      /** @type {Record<string, any>} */
      const m = {};
      for (const [k, v] of guarda) if (k.startsWith(`r:${raiz}:`)) m[k.slice(raiz.length + 3)] = v;
      return m;
    },
  };
  return obj;
}

/** KV que sempre devolve a mesma leitura velha (a cópia de borda de 5 min). */
function kvVelho(/** @type {string | null} */ valor) {
  return { gravados: 0, async get() { return valor; }, async put() { this.gravados++; } };
}

const lista = (/** @type {string} */ foto, /** @type {number} */ hora) => /** @type {any} */ ({
  v: 3, pasta: 'X', em: '', total: 1, videos: 0, outros: 0, rk: {}, aut: [], ch: 1, truncada: false,
  secoes: [{ caminho: '', fotos: [[foto, 1, 1, '', 0, 0, hora]] }],
});

beforeEach(() => limpaCacheCapitulos());

describe('resumo dos capítulos no objeto', () => {
  it('dois capítulos gravados por isolates diferentes, com o KV velho: os dois ficam', async () => {
    const obj = objetoFalso();
    const env = { WORKERS_PLANO: 'pago', FOTOS: kvVelho(null), COUNTER: { idFromName: () => 'id', get: () => obj } };
    await registraResumo('RAIZ_A', 'CAP_1', lista('F1', 20251028120000), env);
    limpaCacheCapitulos(); // outro isolate: memória vazia, e o KV ainda não tem nada
    await registraResumo('RAIZ_A', 'CAP_2', lista('F2', 20260220120000), env);
    limpaCacheCapitulos();
    const r = await lerResumo('RAIZ_A', env);
    expect(Object.keys(r).sort()).toEqual(['CAP_1', 'CAP_2']);
    expect(r.CAP_1.pm).toBe(202510);
    expect(r.CAP_2.pm).toBe(202602);
  });

  it('o mapa antigo do KV preenche o capítulo que ainda não passou pelo objeto', async () => {
    const obj = objetoFalso();
    const antigo = JSON.stringify({ v: 1, mapa: { CAP_VELHO: { n: 5, capas: [], pm: 202504 } } });
    const env = { WORKERS_PLANO: 'pago', FOTOS: kvVelho(antigo), COUNTER: { idFromName: () => 'id', get: () => obj } };
    await registraResumo('RAIZ_B', 'CAP_NOVO', lista('F3', 20261104120000), env);
    limpaCacheCapitulos();
    const r = await lerResumo('RAIZ_B', env);
    expect(r.CAP_VELHO.pm).toBe(202504);
    expect(r.CAP_NOVO.pm).toBe(202611);
  });

  it('objeto fora do ar: a gravação segue pelo KV, como antes', async () => {
    const kv = kvVelho(null);
    const env = { WORKERS_PLANO: 'pago', FOTOS: kv, COUNTER: { idFromName: () => 'id', get: () => ({ gravaResumoCap: async () => { throw new Error('fora'); }, resumos: async () => { throw new Error('fora'); } }) } };
    await registraResumo('RAIZ_C', 'CAP_1', lista('F4', 20260909120000), env);
    expect(kv.gravados).toBe(1);
    expect((await lerResumo('RAIZ_C', env)).CAP_1.n).toBe(1);
  });

  it('modo grátis (a prévia): não chama o objeto (o orçamento de 49 subrequisições)', async () => {
    const obj = objetoFalso();
    const env = { COUNTER: { idFromName: () => 'id', get: () => obj } };
    await registraResumo('RAIZ_D', 'CAP_1', lista('F5', 20260909120000), env);
    expect(obj.chamadas).toBe(0);
  });
});

describe('o objeto resumos (Counter, no dublê)', () => {
  it('grava por capítulo, lê por álbum e recusa id estranho; a página lê pelo objeto', async () => {
    const { withDurableObjects } = await import('./helpers/do.js');
    const env = withDurableObjects(/** @type {any} */ ({ WORKERS_PLANO: 'pago', FOTOS: kvVelho(null) }));
    const obj = env.COUNTER.get(env.COUNTER.idFromName('resumos'));
    await Promise.all(['CAP_1', 'CAP_2', 'CAP_3'].map((c, i) => obj.gravaResumoCap('RAIZ_E', c, { n: i + 1, capas: [] })));
    await obj.gravaResumoCap('RAIZ_F', 'CAP_9', { n: 9, capas: [] });
    await obj.gravaResumoCap('RAIZ_E', 'x:y', { n: 1, capas: [] });
    await obj.gravaResumoCap('RAIZ_E', 'CAP_4', [1]);
    await obj.gravaResumoCap('../', 'CAP_5', { n: 1, capas: [] });
    expect(await obj.resumos('RAIZ_E')).toEqual({ CAP_1: { n: 1, capas: [] }, CAP_2: { n: 2, capas: [] }, CAP_3: { n: 3, capas: [] } });
    expect(await obj.resumos('')).toEqual({});
    await registraResumo('RAIZ_E', 'CAP_4', lista('F6', 20261104120000), env);
    limpaCacheCapitulos();
    expect(Object.keys(await lerResumo('RAIZ_E', env)).sort()).toEqual(['CAP_1', 'CAP_2', 'CAP_3', 'CAP_4']);
  });
});
