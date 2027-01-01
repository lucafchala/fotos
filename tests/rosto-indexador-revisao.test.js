// Defeitos do indexador e das rotas que ele chama (revisão de dez/2026). Tudo
// pelo `principal()` de verdade, com o site, o Drive e a AWS de mentira.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AQUECE_LARGURAS } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';

const SITE = 'https://site.test';
const SLUG = 'album';
const TOKEN = 't'.repeat(40);
const F = (/** @type {number} */ n) => `FOTO_TESTE_${String(n).padStart(4, '0')}`;

const pagina = (/** @type {string} */ cap, /** @type {string[]} */ ids) => `<html><script type="application/json" id="g-dados">${JSON.stringify({ slug: SLUG, cap, secoes: [{ fotos: ids.map(id => [id, 3000, 2000, `${id}.jpg`, 1000]) }] })}</script></html>`;
const indice = (/** @type {string[]} */ caps) => caps.map(c => `<a class="ix-card" href="/galeria/${SLUG}/${c}">x</a>`).join('');
const erroAws = (/** @type {string} */ tipo) => new Response(JSON.stringify({ __type: tipo, message: tipo }), { status: 400 });

/**
 * @param {{ fotos?: number, paginas?: Record<string, string>, estado?: any, indexadas?: Record<string, string[]>,
 *   semColecao?: boolean, falha?: (op: string, corpo: any) => Response | null, indexar?: (n: number) => number }} [o]
 */
function mundo(o = {}) {
  const paginas = o.paginas || { '': pagina('', Array.from({ length: o.fotos ?? 3 }, (_, i) => F(i + 1))) };
  /** @type {{ op: string, corpo: any }[]} */ const aws = [];
  /** @type {any[]} */ const gravados = [];
  /** @type {any[]} */ const envios = [];
  /** @type {any[]} */ const erros = [];
  let tentativas = 0;
  let estado = { quentesLarguras: AQUECE_LARGURAS.join(','), vistas: [], descritas: [], qualidade: '', ...(o.estado || {}) };
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.origin === SITE) {
      if (url.pathname === '/api/busca/estado') {
        if (init.method === 'POST') { const p = JSON.parse(init.body); estado = { ...estado, ...p }; gravados.push(p); return Response.json({ ok: true }); }
        return Response.json(estado);
      }
      if (url.pathname === '/api/busca/erro') { erros.push(JSON.parse(init.body)); return Response.json({ ok: true }); }
      if (url.pathname === '/api/busca/indexar') {
        const status = o.indexar ? o.indexar(++tentativas) : 200;
        if (status !== 200) return new Response('x', { status });
        envios.push(JSON.parse(init.body));
        return Response.json({ ok: true, marcadas: 0 });
      }
      if (url.pathname.startsWith('/f/')) return new Response('x');
      const cap = url.pathname === `/galeria/${SLUG}` ? '' : url.pathname.replace(`/galeria/${SLUG}/`, '');
      return new Response(paginas[cap] ?? 'nao ha', { status: paginas[cap] === undefined ? 404 : 200 });
    }
    if (url.host === 'lh3.googleusercontent.com') return new Response('BYTES');
    const op = init.headers['X-Amz-Target'].split('.')[1];
    const corpo = JSON.parse(init.body);
    aws.push({ op, corpo });
    const falhou = o.falha && o.falha(op, corpo);
    if (falhou) return falhou;
    if (o.semColecao && op === 'ListFaces') return erroAws('ResourceNotFoundException');
    if (op === 'ListFaces') return Response.json({ Faces: Object.entries(o.indexadas || {}).flatMap(([ext, ids]) => ids.map(FaceId => ({ FaceId, ExternalImageId: ext }))) });
    if (op === 'IndexFaces') return Response.json({ FaceRecords: [{ Face: { FaceId: `face-${corpo.ExternalImageId}` } }] });
    return Response.json({});
  }));
  return { aws, gravados, envios, erros, estado: () => estado, ops: (/** @type {string} */ op) => aws.filter(c => c.op === op) };
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('ROSTO_PASSO_MS', '0');
  vi.stubEnv('ROSTO_SLUGS', SLUG);
  vi.stubEnv('ROSTO_SITE', SITE);
  vi.stubEnv('ROSTO_INDEXADOR_TOKEN', TOKEN);
  vi.stubEnv('AWS_ACCESS_KEY_ID', 'AKIDTESTE');
  vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'segredo');
  vi.stubEnv('GITHUB_ACTIONS', 'true');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

async function principal() {
  vi.resetModules();
  await (await import('../scripts/rosto-indexa.mjs')).principal();
}

describe('busca nas fotos desligada no painel', () => {
  it('não paga DetectText nem DetectLabels', async () => {
    vi.stubEnv('ROSTO_LEITURAS', 'texto,coisas');
    const m = mundo({ estado: { rosto: true, texto: false } });
    await principal();
    expect(m.ops('IndexFaces')).toHaveLength(3);
    expect(m.ops('DetectText')).toHaveLength(0);
    expect(m.ops('DetectLabels')).toHaveLength(0);
  });
});

describe('foto com rosto novo e sem descrição', () => {
  it('vai ao site em `novas`, para o aviso e o "Ver minhas fotos"', async () => {
    const m = mundo({ estado: { leituras: [] } });
    vi.stubEnv('ROSTO_LEITURAS', 'texto,coisas');
    await principal();
    expect(m.ops('IndexFaces')).toHaveLength(3);
    expect(m.envios.flatMap(e => e.novas).map(n => n.foto).sort()).toEqual([F(1), F(2), F(3)]);
    expect(m.envios.flatMap(e => e.itens)).toEqual([]);
  });

  it('o site marca as fotos novas sem criar linha na busca', async () => {
    const EVENTO = { id: '1', slug: SLUG, title: 'Álbum', accessType: 'public', galeriaCapitulos: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001' };
    const store = new Map([['events', JSON.stringify([EVENTO])]]);
    const kv = { async get(/** @type {string} */ k) { return store.get(k) ?? null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); }, async delete(/** @type {string} */ k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
    vi.resetModules();
    const worker = (await import('../src/index.js')).default;
    const db = d1Sqlite();
    const env = withDurableObjects({ FOTOS: kv, CONSENT_DB: db, ROSTO_INDEXADOR_TOKEN: TOKEN });
    const res = await worker.fetch(new Request('https://fotos.lucafchala.com/api/busca/indexar', {
      method: 'POST', headers: { 'X-Rosto-Indexador': TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: SLUG, itens: [], remover: [], novas: [{ foto: F(1), cap: 'ev' }, { foto: F(2), cap: 'ev' }] }),
    }), /** @type {any} */ (env), /** @type {any} */ ({ waitUntil() {} }));
    expect(res.status).toBe(200);
    expect(store.has(`rosto-novas:${SLUG}`)).toBe(true);
    expect(JSON.parse(/** @type {string} */ (store.get(`aviso:pendente:${SLUG}`)))).toMatchObject({ n: 2, caps: { ev: 2 } });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM busca_foto').get()).toMatchObject({ n: 0 });
  });
});

describe('o site recusa o envio das leituras', () => {
  it('não derruba o indexador: grava o estado, sem dar por lidas as fotos que não chegaram', async () => {
    const m = mundo({ fotos: 120, indexar: () => 503 });
    await principal();
    const fim = m.estado();
    expect(fim.vistas.length).toBe(fim.noDia);
    expect(fim.descritas).toEqual([]);
    expect(m.erros[0].erros[0].tipo).toBe('envio da busca HTTP 503');
    // Depois da falha, os rostos seguem, sem pagar leitura que não teria destino.
    expect(m.ops('IndexFaces')).toHaveLength(120);
    expect(m.ops('DetectText').length).toBeLessThan(100);
  });

  it('falha passageira: o lote vai de novo no fim, e nada é lido duas vezes', async () => {
    const m = mundo({ fotos: 95, indexar: n => (n === 1 ? 503 : 200) });
    await principal();
    const mandados = m.envios.flatMap(e => e.itens).map(i => i.foto);
    expect(mandados.length).toBeGreaterThanOrEqual(90);
    expect(m.estado().descritas.sort()).toEqual(mandados.sort());
  });
});

describe('execução só de rostos', () => {
  it('grava o progresso no meio', async () => {
    vi.stubEnv('ROSTO_DESCREVER', '0');
    const m = mundo({ fotos: 250, falha: op => (op === 'IndexFaces' ? Response.json({ FaceRecords: [] }) : null) });
    await principal();
    expect(m.gravados.some(g => g.noDia > 0 && g.vistas.length > 0 && g.vistas.length < 250)).toBe(true);
  });
});

describe('leitura que a AWS recusa sempre', () => {
  it('as outras são pagas 3 vezes no máximo, e não a cada volta', async () => {
    vi.stubEnv('ROSTO_LEITURAS', 'texto,coisas');
    const m = mundo({ fotos: 1, falha: op => (op === 'DetectText' ? erroAws('AccessDeniedException') : op === 'DetectLabels' ? Response.json({ Labels: [] }) : null) });
    for (let volta = 0; volta < 5; volta++) await principal();
    expect(m.ops('IndexFaces')).toHaveLength(1);
    expect(m.ops('DetectLabels')).toHaveLength(3);
    expect(m.estado().descritas).toEqual([F(1)]);
  });

  it('o site guarda a contagem das tentativas', async () => {
    const { estadoDoIndexadorLimpo } = await import('../src/busca.js');
    expect(estadoDoIndexadorLimpo({ tentativas: [`${F(1)}@2`, 'lixo'] }).tentativas).toEqual([`${F(1)}@2`]);
  });
});

describe('a mesma foto em dois capítulos', () => {
  it('é paga uma vez, e não vira "movida de capítulo"', async () => {
    const paginas = { '': indice(['a', 'b']), a: pagina('a', [F(1)]), b: pagina('b', [F(1)]) };
    const m = mundo({ paginas });
    await principal();
    await principal();
    expect(m.ops('IndexFaces')).toHaveLength(1);
    expect(m.ops('DetectText')).toHaveLength(1);
    expect(m.estado().movidas).toEqual([]);
  });
});

describe('busca pelo rosto desligada: foto oculta ou removida', () => {
  const estado = { rosto: false, texto: false, vistas: [`:${F(1)}`, `:${F(2)}`], ocultas: [F(2)] };
  const indexadas = { [`:${F(1)}`]: ['r1'], [`:${F(2)}`]: ['r2'] };

  it('o rosto dela sai do índice; os outros ficam', async () => {
    const m = mundo({ paginas: { '': pagina('', [F(1)]) }, estado, indexadas });
    await principal();
    expect(m.ops('DeleteFaces').map(c => c.corpo.FaceIds)).toEqual([['r2']]);
    expect(m.ops('IndexFaces')).toHaveLength(0);
    expect(m.ops('CreateCollection')).toHaveLength(0);
  });

  it('álbum que veio vazio: só a oculta sai, nenhuma é dada como removida', async () => {
    const m = mundo({ paginas: { '': pagina('', []) }, estado: { ...estado, ausentes: [`${F(1)}@2000-01-01`] }, indexadas });
    await principal();
    expect(m.ops('DeleteFaces').map(c => c.corpo.FaceIds)).toEqual([['r2']]);
  });

  it('álbum sem índice nenhum: segue sem erro', async () => {
    const m = mundo({ paginas: { '': pagina('', [F(1)]) }, estado, semColecao: true });
    await principal();
    expect(m.ops('DeleteFaces')).toHaveLength(0);
  });
});

describe('o cron não dispara sem fim', () => {
  const EV = { slug: SLUG, buscaTexto: true };
  /** O KV depois de uma volta completa do indexador. */
  const depoisDaVolta = (/** @type {any} */ estado) => new Map([
    [`rosto-estado:${SLUG}`, JSON.stringify(estado)], [`rosto-visto:${SLUG}`, JSON.stringify({ visto: 'a'.repeat(16), em: new Date().toISOString() })],
  ]);
  async function cron(/** @type {Map<string, string>} */ store, /** @type {any} */ ev, /** @type {number} */ agora = Date.now()) {
    const { disparoDoCron } = await import('../src/disparo.js');
    const env = { GH_ACTIONS_TOKEN: 'g'.repeat(40), FOTOS: { async get(/** @type {string} */ k) { return store.get(k) ?? null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); } } };
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ u) => (String(u).endsWith('/dispatches') ? new Response(null, { status: 204 }) : Response.json({ total_count: 0 }))));
    return disparoDoCron(/** @type {any} */ (env), [ev], agora);
  }

  it('projeto só com busca nas fotos passa a ter contagem', async () => {
    const m = mundo({ estado: { rosto: false, texto: true } });
    await principal();
    expect(m.estado().progresso).toMatchObject({ total: 3, pendentes: 0, semRosto: true });
    const store = depoisDaVolta(m.estado());
    expect((await cron(store, EV)).disparou).toBe(false);
    // Quem liga a busca pelo rosto depois ainda não teve os rostos contados.
    expect((await cron(store, { ...EV, buscaRosto: true })).disparou).toBe(true);
  });

  it('projeto nunca contado: um disparo, e outro só horas depois', async () => {
    const store = new Map();
    expect((await cron(store, EV)).disparou).toBe(true);
    store.delete('rosto:disparo:cron');
    expect(await cron(store, EV)).toMatchObject({ disparou: false, motivo: 'recente' });
  });

  it('o teto do dia é o do indexador (ROSTO_MAX_DIA), não o padrão', async () => {
    vi.stubEnv('ROSTO_MAX_DIA', '2');
    const m = mundo();
    await principal();
    expect(m.estado().progresso).toMatchObject({ pendentes: 1, maxDia: 2 });
    const store = depoisDaVolta(m.estado());
    expect((await cron(store, { slug: SLUG, buscaRosto: true })).disparou).toBe(false);
  });
});
