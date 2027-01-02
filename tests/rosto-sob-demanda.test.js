// O indexador sob demanda, de ponta a ponta: o cron do Worker, o script do Actions
// e as rotas entre os dois, todos de verdade. De mentira, só o que é dos outros: o
// Drive, a Amazon e a API do GitHub.
//
// O que se prende: nada mudou = nenhuma execução e nenhuma página aberta; mudou =
// UMA execução; e o que falha não vira laço.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { resetDegraded, degradedHealth } from '../src/degradacao.js';
import { limpaCacheDrive, lerResumo } from '../src/drive.js';
import { releAlbunsParados } from '../src/rele-albuns.js';
import { DISPARO_ESPERAS_S, progressoDosProjetos } from '../src/disparo.js';
import { RELE_ALBUM_S, RELE_POR_PASSADA } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { ctxColetor } from './helpers/ctx.js';
import { rekognitionFalsa } from './helpers/rekognition.js';

const SITE = 'https://fotos.lucafchala.com';
const SLUG = 'album';
const TOKEN = 't'.repeat(40);
const MIN = 60_000;
const RAIZ = 'RAIZ_PASTA_0001', CAP_A = 'CAPA_PASTA_0001', CAP_B = 'CAPB_PASTA_0001';
const F = (/** @type {number} */ n) => `FOTO_DO_ALBUM_${String(n).padStart(4, '0')}`;
const arq = (/** @type {number} */ n) => ({ id: F(n), name: `${n}.jpg`, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000 } });
const pasta = (/** @type {string} */ id, /** @type {string} */ name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' });
const EVENTO = {
  id: '1', slug: SLUG, title: 'Álbum', accessType: 'public', galeriaCapitulos: true, buscaRosto: true,
  driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`,
};

/** KV que respeita a validade, pelo relógio do teste. */
function kv() {
  /** @type {Map<string, { v: string, ate: number }>} */
  const m = new Map();
  const vivo = (/** @type {string} */ k) => { const x = m.get(k); if (x && x.ate <= Date.now()) { m.delete(k); return undefined; } return x; };
  return {
    async get(/** @type {string} */ k) { return vivo(k)?.v ?? null; },
    async getWithMetadata(/** @type {string} */ k) { return { value: vivo(k)?.v ?? null, metadata: null }; },
    async put(/** @type {string} */ k, /** @type {string} */ v, /** @type {any} */ o = {}) { m.set(k, { v, ate: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : Infinity }); },
    async delete(/** @type {string} */ k) { m.delete(k); },
    async list(/** @type {{ prefix?: string }} */ o = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(o.prefix || '')).map(name => ({ name })), list_complete: true }; },
  };
}

/** @type {Record<string, any[]>} */ let arvore;
/** @type {any} */ let env;
/** @type {ReturnType<typeof rekognitionFalsa>} */ let aws;
/** @type {any[]} */ let disparos;
/** @type {string[]} */ let pedidos;
/** @type {string[]} */ let listadas;
/** @type {string[]} */ let log;
let github = 204;
let siteFora = false;
/** A página de um evento que responde 200 sem a lista (o Drive não respondeu para ele). */
let semLista = '';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-05T14:01:00Z') });
  limpaCacheDrive(); resetDegraded();
  disparos = []; pedidos = []; listadas = []; log = []; github = 204; siteFora = false; semLista = '';
  aws = rekognitionFalsa();
  arvore = { [RAIZ]: [pasta(CAP_A, 'Festa'), pasta(CAP_B, 'Viagem')], [CAP_A]: [arq(1), arq(2)], [CAP_B]: [arq(3)] };
  for (let n = 1; n <= 9; n++) aws.imagemDeBytes(`BYTES-${F(n)}`, [`pessoa-${n}`]);
  for (const nivel of /** @type {const} */ (['log', 'warn', 'error'])) vi.spyOn(console, nivel).mockImplementation((...a) => { log.push(a.map(String).join(' ')); });
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'api.github.com') {
      if (url.pathname.endsWith('/runs')) return Response.json({ total_count: 0 });
      disparos.push(JSON.parse(init.body));
      return new Response(null, { status: github });
    }
    if (url.origin === SITE) {
      pedidos.push(`${init.method || 'GET'} ${url.pathname}`);
      if (siteFora) return new Response('x', { status: 500 });
      if (url.pathname === semLista) return new Response('<html>O Google não respondeu.</html>');
      const ctx = ctxColetor();
      const r = await worker.fetch(new Request(url, init), env, /** @type {any} */ (ctx));
      const corpo = await r.arrayBuffer();
      await ctx.drena();
      return new Response(corpo.byteLength ? corpo : null, { status: r.status });
    }
    if (url.pathname === '/drive/v3/files') {
      const q = url.searchParams.get('q') || '';
      const id = String(q.match(/^'([^']+)' in parents/)?.[1]);
      listadas.push(id);
      return Response.json({ files: (arvore[id] || []).filter(f => !q.includes("mimeType = 'application/vnd.google-apps.folder'") || f.mimeType.endsWith('.folder')) });
    }
    if (url.pathname.startsWith('/drive/v3/files/')) return new Response('{}', { status: 404 });
    if (url.host === 'lh3.googleusercontent.com') return new Response(`BYTES-${url.pathname.split('/').pop()?.split('=')[0]}`, { headers: { 'Content-Type': 'image/jpeg' } });
    return aws.atende(input, init) || new Response('nao esperado', { status: 599 });
  }));
  for (const [k, v] of Object.entries({
    ROSTO_PASSO_MS: '0', ROSTO_SLUGS: SLUG, ROSTO_SITE: SITE, ROSTO_INDEXADOR_TOKEN: TOKEN, ROSTO_LEITURAS: 'coisas',
    AWS_ACCESS_KEY_ID: 'AKIDTESTE', AWS_SECRET_ACCESS_KEY: 'segredo',
  })) vi.stubEnv(k, v);
  env = withDurableObjects({
    FOTOS: kv(), CONSENT_DB: d1Sqlite(), WORKERS_PLANO: 'pago', GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123',
    SIGNING_SECRET: 's'.repeat(48), ROSTO_INDEXADOR_TOKEN: TOKEN, GH_ACTIONS_TOKEN: 'g'.repeat(40),
  });
  await saveEvents(env, [structuredClone(EVENTO)]);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const passam = (/** @type {number} */ minutos) => { vi.setSystemTime(Date.now() + minutos * MIN); };

/** Uma passada do cron. @returns {Promise<number>} quantas execuções ela pediu */
async function cron() {
  const antes = disparos.length;
  const ctx = ctxColetor();
  await worker.scheduled(/** @type {any} */ ({ scheduledTime: Date.now() }), env, /** @type {any} */ (ctx));
  await ctx.drena();
  return disparos.length - antes;
}
/** O cron de 5 em 5 minutos, por um tempo; o que ele pede, roda. @returns {Promise<number>} quantas execuções */
async function cronPor(/** @type {number} */ minutos) {
  let n = 0;
  for (let t = 0; t < minutos; t += 5) { passam(5); if (await cron()) { n++; await indexador(); } }
  return n;
}
/** Uma execução do workflow. */
async function indexador() {
  pedidos = [];
  vi.resetModules();
  return (await import('../scripts/rosto-indexa.mjs')).principal();
}
const paginas = () => pedidos.filter(p => p.startsWith('GET /galeria/'));
const indexadas = () => aws.ops('IndexFaces').length;
const noIndice = () => (aws.rostos(`fotos-${SLUG}`) || []).map(r => r.ext).sort();

/** O álbum indexado e em dia. */
async function emDia() {
  expect(await cron()).toBe(1);
  await indexador();
  expect(noIndice()).toEqual([`festa:${F(1)}`, `festa:${F(2)}`, `viagem:${F(3)}`]);
}

describe('álbum parado', () => {
  it('depois da primeira volta, um dia inteiro de cron pede só a volta diária', async () => {
    await emDia();
    expect(await cronPor(23 * 60)).toBe(0);
    expect(await cronPor(65)).toBe(1);
  });

  it('a execução da reserva (agendamento do GitHub) pergunta, e não abre página nenhuma', async () => {
    await emDia();
    passam(60);
    expect(await indexador()).toBe(false);
    expect(pedidos).toEqual(['GET /api/busca/volta']);
    expect(log.at(-1)).toBe('álbum 1 de 1: nada mudou desde a última volta.');
  });

  it('com ROSTO_TUDO=1 (o botão "Indexar agora") lê mesmo sem mudança', async () => {
    await emDia();
    vi.stubEnv('ROSTO_TUDO', '1');
    await indexador();
    expect(paginas()).toHaveLength(3);
    expect(indexadas()).toBe(3);
  });
});

describe('foto nova', () => {
  it('sem ninguém visitar: o cron relê a pasta parada, pede uma volta, e só a nova é paga', async () => {
    await emDia();
    arvore[CAP_B].push(arq(4));
    expect(await cronPor(50)).toBe(0);
    expect(await cronPor(20)).toBe(1);
    expect(noIndice()).toContain(`viagem:${F(4)}`);
    expect(indexadas()).toBe(4);
    expect(await cronPor(120)).toBe(0);
    // O painel mostra a conta de agora, não a da primeira volta.
    expect(await progressoDosProjetos(env, [EVENTO])).toMatchObject({ [SLUG]: { total: 4, pendentes: 0 } });
  });

  it('com alguém abrindo o evento, entra na passada seguinte do cron', async () => {
    await emDia();
    arvore[CAP_A].push(arq(5));
    passam(11);
    await fetch(`${SITE}/galeria/${SLUG}/festa`);
    passam(5);
    expect(await cron()).toBe(1);
  });

  it('que chega durante a volta não se perde: a assinatura é a de antes da leitura', async () => {
    await emDia();
    arvore[CAP_A].push(arq(5));
    // Com a 5 no meio da indexação, uma visita faz o site guardar outra lista.
    aws.falha('IndexFaces', () => {
      env.CONSENT_DB.sqlite.prepare("UPDATE galeria_snapshot SET hash = 'lista-nova', em = ? WHERE chave = ?").run(new Date().toISOString(), CAP_A);
      return null;
    });
    expect(await cronPor(65)).toBe(1);
    aws.semFalhas();
    // Uma ou duas: a leitura da página também pode renovar a lista. E sossega.
    expect(await cronPor(20)).toBeGreaterThanOrEqual(1);
    expect(await cronPor(90)).toBe(0);
  });

  it('num evento que não abriu: a volta pela metade não conta, e o site pede outra', async () => {
    await emDia();
    arvore[CAP_B].push(arq(4));
    semLista = `/galeria/${SLUG}/viagem`;
    expect(await cronPor(65)).toBe(1);
    expect(noIndice()).not.toContain(`viagem:${F(4)}`);
    semLista = '';
    expect(await cronPor(15)).toBe(1);
    expect(noIndice()).toContain(`viagem:${F(4)}`);
  });

  it('o cartão do evento acompanha a releitura sem visita', async () => {
    await emDia();
    arvore[CAP_B].push(arq(4));
    await cronPor(70);
    expect((await lerResumo(RAIZ, env))[CAP_B].n).toBe(2);
  });
});

describe('o que muda no painel também conta', () => {
  it('foto ocultada sai do índice na volta que a passada seguinte pede', async () => {
    await emDia();
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: [F(1)] }]);
    passam(11);
    expect(await cron()).toBe(1);
    await indexador();
    expect(noIndice()).toEqual([`festa:${F(2)}`, `viagem:${F(3)}`]);
    expect(await cronPor(120)).toBe(0);
  });

  it('atualização automática desligada é moderação: o cron não relê a pasta', async () => {
    await emDia();
    await saveEvents(env, [{ ...structuredClone(EVENTO), galeriaAtualizacaoAuto: false }]);
    arvore[CAP_B].push(arq(4));
    listadas = [];
    await cronPor(180);
    expect(listadas).toEqual([]);
  });
});

describe('o que falha não vira laço', () => {
  it('a execução que quebra espaça os pedidos: 10 min, 30 min, 6 h', async () => {
    siteFora = true;
    /** @type {number[]} */
    const quando = [];
    const inicio = Date.now();
    for (let t = 0; t < 15 * 60; t += 5) {
      if (await cron()) { quando.push((Date.now() - inicio) / MIN); await indexador().catch(() => {}); }
      passam(5);
    }
    expect(DISPARO_ESPERAS_S).toEqual([600, 1800, 21600]);
    expect(quando).toEqual([0, 10, 40, 400, 760]);
  });

  it('foto que a AWS recusa sempre não é paga a cada 10 minutos', async () => {
    aws.falha('IndexFaces', c => (String(c.ExternalImageId).endsWith(F(3)) ? aws.erro('InvalidImageFormatException') : null));
    let voltas = 0;
    for (let t = 0; t < 6 * 60; t += 5) {
      if (await cron()) { voltas++; expect(await indexador()).toBe(false); }
      passam(5);
    }
    // Em laço seriam 36 em 6 h, cada uma paga. A primeira anda (2 de 3) e zera a conta.
    expect(voltas).toBe(4);
    expect(noIndice()).toEqual([`festa:${F(1)}`, `festa:${F(2)}`]);
  });

  it('o GitHub recusou o pedido (token vencido): o healthz avisa o dono', async () => {
    github = 401;
    expect(await cron()).toBe(1);
    expect(degradedHealth().map(d => d.label)).toContain('indexador de rostos: o GitHub não aceitou o pedido');
  });
});

describe('a releitura das pastas paradas', () => {
  it('as mais antigas primeiro, no máximo RELE_POR_PASSADA, e cada uma uma vez por prazo', async () => {
    const n = RELE_POR_PASSADA * 2;
    const caps = Array.from({ length: n }, (_, i) => `CAPX_PASTA_${String(i).padStart(4, '0')}`);
    arvore[RAIZ] = caps.map((c, i) => pasta(c, `Evento ${i}`));
    for (const c of caps) arvore[c] = [];
    const evs = [{ ...EVENTO }];
    const lotes = [];
    for (let i = 0; i < 3; i++) { listadas = []; await releAlbunsParados(env, evs); lotes.push(listadas.filter(x => x !== RAIZ)); passam(5); }
    expect(lotes.map(l => l.length)).toEqual([RELE_POR_PASSADA, RELE_POR_PASSADA, 0]);
    expect([...lotes[0], ...lotes[1]].sort()).toEqual([...caps].sort());
    passam(RELE_ALBUM_S / 60);
    listadas = [];
    await releAlbunsParados(env, evs);
    expect(listadas.filter(x => x !== RAIZ).sort()).toEqual([...lotes[0]].sort());
  });

  it('respeita o período que o dono escolheu, e só mexe em álbum com busca', async () => {
    await emDia();
    const diario = [{ ...EVENTO, galeriaPeriodo: 86400 }];
    const semBusca = [{ ...EVENTO, buscaRosto: false }];
    passam(6 * 60);
    expect(await releAlbunsParados(env, diario)).toBe(0);
    expect(await releAlbunsParados(env, semBusca)).toBe(0);
    expect(await releAlbunsParados({ ...env, WORKERS_PLANO: 'gratis' }, [EVENTO])).toBe(0);
    expect(await releAlbunsParados(env, [EVENTO])).toBe(2);
  });

  it('uma pasta que falha não segura as outras', async () => {
    await emDia();
    passam(61);
    const f = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i, /** @type {any} */ init) => (String(i?.url || i).includes(CAP_A) ? new Response('{}', { status: 500 }) : f(i, init))));
    expect(await releAlbunsParados(env, [EVENTO])).toBe(1);
  });
});

describe('as rotas da volta', () => {
  const pede = (/** @type {string} */ caminho, /** @type {any} */ init = {}) => worker.fetch(new Request(SITE + caminho, init), env, /** @type {any} */ ({ waitUntil() {} }));
  const com = { 'X-Rosto-Indexador': TOKEN };

  it('sem o token do indexador, a rota não existe', async () => {
    expect((await pede(`/api/busca/volta?slug=${SLUG}`)).status).toBe(404);
    expect((await pede('/api/busca/volta', { method: 'POST', body: '{}' })).status).toBe(404);
  });

  it('recusa projeto que não existe e assinatura que não é uma', async () => {
    expect((await pede('/api/busca/volta?slug=outro', { headers: com })).status).toBe(404);
    expect((await pede('/api/busca/volta?slug=../x', { headers: com })).status).toBe(400);
    const r = await pede('/api/busca/volta', { method: 'POST', headers: com, body: JSON.stringify({ slug: SLUG, assinatura: 'x' }) });
    expect(r.status).toBe(400);
  });
});

describe('.github/workflows/rosto.yml', () => {
  const yml = readFileSync(new URL('../.github/workflows/rosto.yml', import.meta.url), 'utf8').split('\n').filter(l => !l.trim().startsWith('#')).join('\n');

  it('uma volta por chamada: não dorme, não se chama de novo, não escreve no repositório', () => {
    expect(yml).not.toMatch(/\bsleep\b|workflow run|actions: write/);
    expect(yml).toMatch(/permissions:\n {2}contents: read\n/);
  });

  it('o agendamento é só reserva: no máximo de hora em hora', () => {
    const crons = [...yml.matchAll(/- cron: '([^']+)'/g)].map(m => m[1]);
    expect(crons).toHaveLength(1);
    expect(crons[0]).toMatch(/^\d{1,2} /);
  });

  it('uma execução por vez, e a última volta cabe no tempo do job', () => {
    expect(yml).toMatch(/group: rosto-indexa\n\s+cancel-in-progress: false/);
    const [total, volta, teto] = [/ROSTO_TOTAL_MINUTOS: '(\d+)'/, /ROSTO_MAX_MINUTOS: '(\d+)'/, /timeout-minutes: (\d+)/].map(re => Number(yml.match(re)?.[1]));
    expect(total + volta + 10).toBeLessThanOrEqual(teto);
  });
});
