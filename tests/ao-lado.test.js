// A versão da foto nas pastas ao lado da do projeto, "Para o Instagram" e "Só os
// vídeos" (6.29.0, #522). A página do evento oferece as duas: removida a foto a
// pedido, o arquivo de lá continuava à vista e o painel não dizia. Ver src/ao-lado.js.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker from '../src/index.js';
import { limpaCacheDrive } from '../src/drive.js';
import { arquivosNoDrive, lugaresDasFotos } from '../src/mesma-foto.js';
import { lembraPedidosParados } from '../src/rota-pedidos.js';
import { opcoesDaLista } from '../src/sumiram.js';
import { AO_LADO_ESPERA_MS } from '../src/config.js';
import { degradedHealth, getEvents, resetDegraded, sessionRecord } from '../src/utils.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { painel } from './helpers/painel-dom.js';

const SITE = 'https://fotos.lucafchala.com', T = 'a'.repeat(64), PEDIDO = 'c'.repeat(16);
const IG = 'PASTA_INSTAGRAM_01', VIDEOS = 'PASTA_VIDEOS_0001', FOTO = 'FOTO_ORIGINAL_01', VIDEO = 'VIDEO_ORIGINAL_1', COPIA = 'FOTO_NO_ALBUM_01';
const link = (/** @type {string} */ p) => 'https://drive.google.com/drive/folders/' + p;
const eventos = () => [
  { id: '1', slug: 'fnusc', title: 'FNUSC', accessType: 'public', visible: true, driveUrl: link('PASTA_FNUSC_01'), driveUrlInstagram: link(IG), driveUrlVideos: link(VIDEOS) },
  { id: '2', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', visible: true, driveUrl: link('PASTA_ALBUM_01') },
];
const pedido = (/** @type {any} */ x = {}) => ({
  id: PEDIDO, origem: 'galeria', method: 'galeria', eventId: '1', eventSlug: 'fnusc', eventTitle: 'FNUSC', fotoId: FOTO, fotoNome: 'FNUSC-222.jpg', fotoMedidas: [6000, 4000, 9_000_000],
  email: 'x@example.com', motivo: 'eu', resolved: false, createdAt: '2026-12-20T12:00:00.000Z', ...x,
});
/** Os projetos com a foto já fora do site. */
const ocultos = () => eventos().map(e => ({ ...e, fotosOcultas: [FOTO] }));
const removido = (/** @type {any} */ x = {}) => pedido({ resolved: true, desfecho: 'removida', resolvedAt: '2026-12-21T12:00:00.000Z', ...x });
const arq = (/** @type {string} */ id, /** @type {string} */ name, size = 500_000, mimeType = 'image/jpeg') => ({ id, name, mimeType, size: String(size), imageMediaMetadata: { width: 1080, height: 1350 } });

/** @type {Record<string, any[]>} o que há em cada pasta ao lado */
let pastas;
/** @type {Record<string, 'lixeira' | 'sumiu'>} o que o Drive diz de cada arquivo, se não está lá */
let estado;
/** @type {string[]} as pastas ao lado que foram lidas (a do projeto, o aviso ao autor lê) */
let lidas;
/** @type {any[]} */
let emails;
/** @type {(id: string) => Promise<Response> | Response | null} */
let antesDeListar;

function ambiente(/** @type {any[]} */ pedidos, lista = eventos()) {
  /** @type {Map<string, any>} */
  const m = new Map([['events', JSON.stringify(lista)], ['admin_session:' + T, sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } }))], ...pedidos.map(p => /** @type {[string, string]} */ ([`removal_request:${p.id}`, JSON.stringify(p)]))]);
  const env = withDurableObjects({
    SIGNING_SECRET: 's'.repeat(48), GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123', RESEND_API_KEY: 're_x', ADMIN_EMAIL: 'dono@example.com', CONSENT_DB: d1Sqlite(),
    FOTOS: {
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, m.get(x) ?? null])) : (m.get(k) ?? null); },
      async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); }, async delete(/** @type {string} */ k) { m.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
    },
  });
  const guarda = (/** @type {string} */ chave, /** @type {string} */ slug, /** @type {any[]} */ fotos) => env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run(chave, slug, 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos }] }));
  guarda('p1', 'fnusc', [[FOTO, 6000, 4000, 'FNUSC-222.jpg', 9_000_000], [VIDEO, 1920, 1080, 'MVI_01.MP4', 80_000_000, 0, 0, 42]]);
  return { env, m, guarda };
}
const pede = async (/** @type {any} */ env, /** @type {string} */ caminho, metodo = 'GET', /** @type {any} */ corpo = undefined) => {
  const r = await worker.fetch(new Request(SITE + caminho, { method: metodo, headers: { Cookie: '__Host-session=' + T, 'User-Agent': 'x', Origin: SITE, 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) }), env, /** @type {any} */ ({ waitUntil() {} }));
  return { status: r.status, json: await r.json() };
};
const remove = (/** @type {any} */ env) => pede(env, `/api/removal-requests/${PEDIDO}/resolve`, 'PUT', { desfecho: 'removida' });

beforeEach(() => {
  limpaCacheDrive(); resetDegraded(); lidas = []; emails = []; estado = {}; antesDeListar = () => null;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  pastas = {
    [IG]: [arq('IG_DA_222_0001', 'FNUSC-222_lowres.jpg'), arq('IG_DA_223_0001', 'FNUSC-223_lowres.jpg')],
    [VIDEOS]: [arq('COPIA_VIDEO_001', 'MVI_01.MP4', 80_000_000, 'video/mp4'), arq('OUTRO_VIDEO_001', 'MVI_01.MP4', 79_999_999, 'video/mp4'), arq('OUTRO_VIDEO_002', 'MVI_02.MP4', 80_000_000, 'video/mp4')],
  };
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input, /** @type {any} */ init) => {
    const url = new URL(String(input && input.url || input));
    if (url.host === 'api.resend.com') { emails.push(JSON.parse(init.body)); return Response.json({ id: 'm' }); }
    if (url.pathname === '/drive/v3/files') {
      const id = String((url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1]);
      if (id === IG || id === VIDEOS) lidas.push(id);
      return await antesDeListar(id) || Response.json({ files: pastas[id] || [] });
    }
    const f = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/)?.[1];
    if (!f) return new Response('nao esperado', { status: 599 });
    return estado[f] === 'sumiu' ? new Response('{}', { status: 404 }) : Response.json({ trashed: estado[f] === 'lixeira', parents: ['x'] });
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('logo depois de remover', () => {
  it('a resposta traz o arquivo da pasta principal e a versão do Instagram, só a da foto', async () => {
    const { env } = ambiente([pedido()]);
    const { status, json } = await remove(env);
    expect(status).toBe(200);
    expect(json.noDrive).toEqual([{ id: FOTO, onde: 'FNUSC' }, { id: 'IG_DA_222_0001', onde: 'FNUSC · Para o Instagram' }]);
    expect((await getEvents(env, true))[0].fotosOcultas).toEqual([FOTO]);
  });

  it('do vídeo, a cópia na pasta de vídeos: mesmo nome e mesmos bytes; o atalho para o original não se repete', async () => {
    pastas[VIDEOS].push(arq(VIDEO, 'MVI_01.MP4', 80_000_000, 'video/mp4'));
    const { env } = ambiente([pedido({ fotoId: VIDEO, fotoNome: 'MVI_01.MP4', fotoMedidas: [1920, 1080, 80_000_000] })]);
    expect((await remove(env)).json.noDrive).toEqual([{ id: VIDEO, onde: 'FNUSC' }, { id: 'COPIA_VIDEO_001', onde: 'FNUSC · Só os vídeos' }]);
  });

  it('a pasta de vídeos dentro da principal: o mesmo arquivo não aparece duas vezes', async () => {
    const { env, guarda } = ambiente([pedido({ fotoId: VIDEO, fotoNome: 'MVI_01.MP4', fotoMedidas: [1920, 1080, 80_000_000] })]);
    guarda('p1b', 'fnusc', [['COPIA_VIDEO_001', 1920, 1080, 'MVI_01.MP4', 80_000_000, 0, 0, 42]]);
    expect((await remove(env)).json.noDrive).toEqual([{ id: VIDEO, onde: 'FNUSC' }, { id: 'COPIA_VIDEO_001', onde: 'FNUSC' }]);
  });

  it('pedido feito no álbum: vale a pasta do projeto em que a cópia está', async () => {
    const { env, guarda } = ambiente([pedido({ eventId: '2', eventSlug: 'entrenos2026', fotoId: COPIA })]);
    guarda('capA', 'entrenos2026', [[COPIA, 6000, 4000, 'FNUSC-222.jpg', 9_000_000]]);
    expect((await remove(env)).json.noDrive.map((/** @type {any} */ a) => a.onde).sort()).toEqual(['Entre Nós', 'FNUSC', 'FNUSC · Para o Instagram']);
  });

  it('manter a foto não lê pasta nenhuma', async () => {
    const { env } = ambiente([pedido()]);
    const { json } = await pede(env, `/api/removal-requests/${PEDIDO}/resolve`, 'PUT', { desfecho: 'mantida_na_galeria' });
    expect(json.noDrive).toBeUndefined();
    expect(lidas).toEqual([]);
  });

  it('"Ocultar agora", a que ainda aparecia, também', async () => {
    const { env } = ambiente([removido()]);
    expect((await pede(env, `/api/removal-requests/${PEDIDO}/foto`, 'POST', { ocultar: true })).json.noDrive).toHaveLength(2);
  });

  it('sem pasta ao lado, ou com a mesma da galeria: nada é lido', async () => {
    const [a, b] = eventos();
    // Na segunda volta, a pasta do projeto É a do Instagram: o link certo colado no campo errado.
    for (const e of [{ ...a, driveUrlInstagram: '', driveUrlVideos: undefined }, { ...a, driveUrl: a.driveUrlInstagram, driveUrlVideos: 'https://youtube.com/x' }]) {
      const { env } = ambiente([pedido()], /** @type {any} */ ([e, b]));
      expect((await remove(env)).json.noDrive).toEqual([{ id: FOTO, onde: 'FNUSC' }]);
    }
  });

  it('o Drive não respondeu: a foto saiu do mesmo jeito, e a saúde do site diz qual pasta conferir', async () => {
    antesDeListar = () => new Response('{}', { status: 500 });
    const { env } = ambiente([pedido()]);
    const { status, json } = await remove(env);
    expect(status).toBe(200);
    expect(json.noDrive).toEqual([{ id: FOTO, onde: 'FNUSC' }]);
    expect(JSON.stringify(degradedHealth())).toMatch(/fnusc, \\"Para o Instagram\\".*|uma pasta ao lado/);
  });

  it('pasta grande, ainda não lida: a resposta não espera mais que o prazo', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    antesDeListar = () => new Promise(() => {});
    const { env } = ambiente([pedido()]);
    let pronto = false;
    const r = remove(env).then(x => { pronto = true; return x; });
    await vi.advanceTimersByTimeAsync(AO_LADO_ESPERA_MS - 100);
    expect(pronto).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect((await r).json.noDrive).toEqual([{ id: FOTO, onde: 'FNUSC' }]);
  });
});

describe('no Google (6.30.0, #525)', () => {
  const endereco = (/** @type {any} */ x = {}) => remove(ambiente([pedido()], /** @type {any} */ (eventos().map(e => ({ ...e, ...x })))).env).then(r => r.json.noGoogle);

  it('a resposta traz o começo do endereço da foto e o da cópia, cada um no seu domínio', async () => {
    const { env, guarda } = ambiente([pedido()]);
    guarda('capA', 'entrenos2026', [[COPIA, 6000, 4000, 'FNUSC-222.jpg', 9_000_000]]);
    expect((await remove(env)).json.noGoogle).toEqual([`https://fotos.lucafchala.com/f/${FOTO}/`, `https://entrenos2026.com/f/${COPIA}/`]);
    // O arquivo já tinha saído da pasta: o Google pode ter a foto do mesmo jeito.
    const semLista = ambiente([pedido()]);
    semLista.env.CONSENT_DB.sqlite.prepare('DELETE FROM galeria_snapshot').run();
    expect((await remove(semLista.env)).json.noGoogle).toEqual([`https://fotos.lucafchala.com/f/${FOTO}/`]);
  });

  it('galeria que o Google não lê (família, oculta, em breve): nada a pedir', async () => {
    expect(await endereco()).toHaveLength(1);
    for (const x of [{ accessType: 'family' }, { accessType: 'private' }, { visible: false }, { comingSoon: true }]) expect(await endereco(x), JSON.stringify(x)).toBeUndefined();
  });

  it('manter a foto não fala em Google; "Ocultar agora" fala, e diz se envolve menor', async () => {
    const { env } = ambiente([pedido()]);
    expect((await pede(env, `/api/removal-requests/${PEDIDO}/resolve`, 'PUT', { desfecho: 'mantida_na_galeria' })).json.noGoogle).toBeUndefined();
    const oculta = async (/** @type {any} */ x) => (await pede(ambiente([removido(x)]).env, `/api/removal-requests/${PEDIDO}/foto`, 'POST', { ocultar: true })).json;
    expect(await oculta({ prioridade: true })).toMatchObject({ prioridade: true, noGoogle: [`https://fotos.lucafchala.com/f/${FOTO}/`] });
    expect((await oculta({ prioridade: false })).prioridade).toBeUndefined();
  });

  describe('na folha que aparece depois de remover', () => {
    const corpo = async (/** @type {any} */ r) => {
      const p = painel(eventos(), (m, url) => (m === 'PUT' ? [200, { ...removido(), resolvedEmailStatus: 'sent', ...r }] : url.startsWith('/api/removal-requests') ? [200, []] : [200, {}]), ['resolveRequest', 'abreFolha', 'toast', 'copiaEndereco']);
      /** @type {{ titulo?: string, avisos: string[], el: Record<string, any> }} */
      const visto = { avisos: [], el: {} };
      p.g.toast = (/** @type {string} */ m) => visto.avisos.push(m);
      p.g.abreFolha = (/** @type {string} */ _c, /** @type {string} */ titulo) => {
        visto.titulo = titulo;
        return { q: (/** @type {string} */ s) => (visto.el[s] ||= { classList: { add() {} }, addEventListener() {} }) };
      };
      await p.g.resolveRequest(PEDIDO, null, 'removida');
      return { ...visto, p, html: String(visto.el['#pa-corpo']?.innerHTML || '') };
    };
    const u = `https://fotos.lucafchala.com/f/${FOTO}/`;

    it('envolve menor: a folha abre mesmo sem nada no Drive, com o passo a passo à vista', async () => {
      const { titulo, html } = await corpo({ prioridade: true, noGoogle: [u] });
      expect(titulo).toBe('Falta tirar do Google');
      expect(html).toContain('<details class="pa-google" open><summary>Envolve menor: tire também do Google</summary>');
      expect(html).toContain(`<code>${u}</code><button type="button" class="btn-sm" data-endereco="${u}">Copiar</button>`);
      expect(html).toContain('https://search.google.com/search-console/removals');
      expect(html).not.toContain('Quem tem o link da pasta');
      expect(html).toContain('e cole o endereço:</p>');
      // A cópia no álbum é de outra propriedade do Search Console: escolher o site vem antes.
      const doAlbum = `https://entrenos2026.com/f/${COPIA}/`;
      expect((await corpo({ prioridade: true, noGoogle: [u, u + 'x/'] })).html).toContain('e cole cada endereço:</p>');
      expect((await corpo({ prioridade: true, noGoogle: [u, doAlbum] })).html).toContain('e cole cada endereço (antes, escolha o site dele no alto da página):</p>');
    });

    it('nos outros pedidos, recolhido; e sem nada no Drive, só o aviso de sempre', async () => {
      const comDrive = await corpo({ noDrive: [{ id: FOTO, onde: 'FNUSC' }], noGoogle: [u] });
      expect(comDrive.titulo).toBe('Falta apagar do Drive');
      expect(comDrive.html).toContain('<details class="pa-google"><summary>A foto já aparece no Google?</summary>');
      const so = await corpo({ noGoogle: [u] });
      expect(so.titulo).toBeUndefined();
      expect(so.avisos).toEqual(['Foto removida da galeria. A pessoa foi avisada por e-mail.']);
      // Galeria fechada: a folha do Drive não fala em Google.
      expect((await corpo({ noDrive: [{ id: FOTO, onde: 'FNUSC' }], prioridade: true })).html).not.toMatch(/pa-google|Google/);
    });
  });
});

describe('no cartão resolvido', () => {
  it('a lista de sempre não lê o Drive: só avisa que há pasta ao lado; com pastas=1, traz o que resta lá', async () => {
    const { env } = ambiente([removido(), pedido({ id: 'd'.repeat(16) })]);
    const rapida = (await pede(env, '/api/removal-requests')).json;
    expect(lidas).toEqual([]);
    expect(rapida.map((/** @type {any} */ r) => [r.id[0], r.pastasAoLado, r.noDrive?.length])).toEqual([['c', true, 1], ['d', undefined, undefined]]);
    const completa = (await pede(env, '/api/removal-requests?pastas=1')).json;
    expect(completa[0].noDrive.map((/** @type {any} */ a) => a.id)).toEqual([FOTO, 'IG_DA_222_0001']);
    expect(completa[1].noDrive).toBeUndefined();
  });

  it('o que o dono já apagou some, mesmo que a lista guardada da pasta seja de antes', async () => {
    const { env } = ambiente([removido()]);
    for (const e of /** @type {const} */ (['lixeira', 'sumiu'])) {
      estado = { IG_DA_222_0001: e };
      expect((await pede(env, '/api/removal-requests?pastas=1')).json[0].noDrive, e).toEqual([{ id: FOTO, onde: 'FNUSC' }]);
    }
  });

  it('a principal já saiu do Drive: a do Instagram ainda é achada, pelo nome que o pedido guardou', async () => {
    const { env } = ambiente([removido()]);
    env.CONSENT_DB.sqlite.prepare('DELETE FROM galeria_snapshot').run();
    expect((await pede(env, '/api/removal-requests?pastas=1')).json[0].noDrive).toEqual([{ id: 'IG_DA_222_0001', onde: 'FNUSC · Para o Instagram' }]);
  });
});

describe('o painel', () => {
  const noDrive = [{ id: FOTO, onde: 'FNUSC' }], comIg = [...noDrive, { id: 'IG_DA_222_0001', onde: 'FNUSC · Para o Instagram' }];
  const abre = async (/** @type {any[][]} */ respostas) => {
    const p = painel(eventos(), (_m, url) => (url.startsWith('/api/removal-requests') ? [200, respostas[url.endsWith('pastas=1') ? 1 : 0]] : [200, {}]), ['loadRequests']);
    await new Promise(ok => setTimeout(ok, 0)); // a página já faz uma leitura ao abrir
    p.pedidos.length = 0;
    await p.g.loadRequests();
    await new Promise(ok => setTimeout(ok, 0));
    return p;
  };

  it('desenha com o que tem e completa quando as pastas foram lidas', async () => {
    const p = await abre([[removido({ noDrive, pastasAoLado: true })], [removido({ noDrive: comIg, pastasAoLado: true })]]);
    expect(p.pedidos.map(x => x.url)).toEqual(['/api/removal-requests', '/api/removal-requests?pastas=1']);
    expect(p.el('requests-body').innerHTML).toContain('/IG_DA_222_0001/view" target="_blank" rel="noopener noreferrer">FNUSC · Para o Instagram</a>');
  });

  it('sem pasta ao lado, não pede a segunda vez', async () => {
    const p = await abre([[removido({ noDrive })], []]);
    expect(p.pedidos.map(x => x.url)).toEqual(['/api/removal-requests']);
  });

  it('a segunda leitura que chega depois de outra ação não desenha por cima', async () => {
    /** @type {(v: any) => void} */
    let solta = () => {};
    let vez = 0;
    const p = painel(eventos(), (_m, url) => {
      if (!url.startsWith('/api/removal-requests')) return [200, {}];
      if (url.endsWith('pastas=1')) return new Promise(ok => { solta = ok; });
      return [200, ++vez <= 2 ? [removido({ noDrive, pastasAoLado: true })] : []];
    }, ['loadRequests']);
    await p.g.loadRequests(); // o do teste; a página já tinha feito um ao abrir
    const atrasada = solta;
    await p.g.loadRequests();
    expect(p.el('requests-body').innerHTML).toContain('Nenhum pedido de remoção ainda.');
    atrasada([200, [removido({ noDrive: comIg, pastasAoLado: true })]]);
    await new Promise(ok => setTimeout(ok, 0));
    expect(p.el('requests-body').innerHTML).toContain('Nenhum pedido de remoção ainda.');
  });
});

describe('o lembrete de segunda-feira', () => {
  const as9 = (/** @type {string} */ dia) => new Date(dia + 'T12:00:03Z');

  it('às segundas, lista o que saiu do site e ainda está no Drive; nos outros dias, nada', async () => {
    const { env } = ambiente([removido()], ocultos());
    for (const dia of ['2026-12-26', '2026-12-27', '2026-12-29']) expect(await lembraPedidosParados(env, as9(dia)), dia).toBe(false);
    expect(lidas).toEqual([]);
    expect(await lembraPedidosParados(env, as9('2026-12-28'))).toBe(true);
    expect(emails).toHaveLength(1);
    expect(emails[0].subject).toBe('Foto removida a pedido ainda está no Drive');
    expect(emails[0].html).toContain('Falta apagar do Drive</h2>');
    expect(emails[0].html).toContain(`A do pedido de <strong>FNUSC</strong>: <a href="https://drive.google.com/file/d/${FOTO}/view">FNUSC</a>, <a href="https://drive.google.com/file/d/IG_DA_222_0001/view">FNUSC · Para o Instagram</a>.`);
    expect(emails[0].html).not.toContain('x@example.com');
  });

  it('tudo apagado, ou 180 dias depois: nenhum e-mail', async () => {
    const apagado = ambiente([removido()], ocultos());
    apagado.env.CONSENT_DB.sqlite.prepare('DELETE FROM galeria_snapshot').run();
    pastas = {};
    expect(await lembraPedidosParados(apagado.env, as9('2026-12-28'))).toBe(false);
    expect(await lembraPedidosParados(ambiente([removido({ soFoto: true })], ocultos()).env, as9('2026-12-28'))).toBe(false);
  });

  it('com outro motivo para o e-mail, os dois assuntos vão juntos, e a que está no ar não é repetida', async () => {
    const { env } = ambiente([removido(), pedido({ id: 'd'.repeat(16), fotoId: 'FOTO_ABERTA_0001', createdAt: '2026-12-25T12:00:00.000Z' })], ocultos());
    await lembraPedidosParados(env, as9('2026-12-28'));
    expect(emails[0].subject).toBe('Pedido de remoção esperando resposta');
    expect(emails[0].html).toContain('ainda estão no Drive');
    const noAr = ambiente([removido()]); // sem fotosOcultas: ainda aparece no site
    await lembraPedidosParados(noAr.env, as9('2026-12-28'));
    expect(emails[1].subject).toBe('Foto removida a pedido ainda aparece no site');
    expect(emails[1].html).not.toContain('ainda estão no Drive');
  });
});

describe('Live Photo', () => {
  const foto = [FOTO, 6000, 4000, 'IMG_01.HEIC', 9_000_000, 0, 0, ['VIDEO_DO_LIVE_01', 'IMG_01.MOV', 3_000_000]];

  it('o vídeo é outro arquivo: também entra no que falta apagar', async () => {
    const { env } = ambiente([]);
    env.CONSENT_DB.sqlite.prepare('UPDATE galeria_snapshot SET dados = ?').run(JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: [foto] }] }));
    const lugares = await lugaresDasFotos(env, [{ id: FOTO }]);
    expect(arquivosNoDrive(/** @type {any} */ (eventos()), lugares?.get(FOTO) || [])).toEqual([{ id: FOTO, onde: 'FNUSC' }, { id: 'VIDEO_DO_LIVE_01', onde: 'FNUSC (vídeo do Live Photo)' }]);
  });

  it('apagada só a foto oculta, o vídeo dela não vira item da galeria, e ninguém recebe aviso de volta', async () => {
    const { env } = ambiente([], ocultos());
    const evento = structuredClone((await getEvents(env, true))[0]);
    const lista = (/** @type {any[]} */ ...fotos) => ({ v: 3, em: new Date().toISOString(), ch: 1, secoes: [{ nome: '', fotos }] });
    const [, ...resto] = foto;
    const outra = ['FOTO_VISIVEL_001', ...resto.slice(0, 6), ['VIDEO_VISIVEL_01', 'IMG_02.MOV', 2_000_000]];
    await opcoesDaLista(evento, 40).aoMudar(env, lista(foto, outra), lista(['VIDEO_DO_LIVE_01', 0, 0, 'IMG_01.MOV', 3_000_000, 0, 0, 3], ['VIDEO_VISIVEL_01', 0, 0, 'IMG_02.MOV', 2_000_000, 0, 0, 3]));
    expect(evento.fotosOcultas).toEqual([FOTO, 'VIDEO_DO_LIVE_01']);
    expect((await getEvents(env, true))[0].fotosOcultas).toEqual([FOTO, 'VIDEO_DO_LIVE_01']);
    expect(emails.filter(e => /voltou/.test(e.subject))).toEqual([]);
  });
});
