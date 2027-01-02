// O formulário da página do evento pede o LINK da foto, e o site guardava só o
// texto: sem miniatura, sem "Remover da galeria", sem as cópias. Também não havia
// como dizer "sou responsável por um menor", que a política promete atender
// primeiro (6.23.0, #503). Agora o pedido vale o mesmo que o da galeria.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker from '../src/index.js';
import { codigoDoLink, fotoDoLink } from '../src/mesma-foto.js';
import { resetDegraded, degradedHealth } from '../src/degradacao.js';
import { sessionRecord } from '../src/sessao.js';
import { GALERIA_REMOCAO_MOTIVOS } from '../src/config.js';
import { MOTIVOS_HTML } from '../src/ui/motivos-remocao.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { pedidosGravados } from './helpers/pedidos.js';
import { painel } from './helpers/painel-dom.js';
import { paginas } from './helpers/paginas.js';

const SITE = 'https://fotos.lucafchala.com', T = 'a'.repeat(64);
const FOTO = '1AbCdEfGh_-2xyzXYZ0123456789abcd', COPIA = '1ZzYyXxWwV_copia_no_album_0123456';
const eventos = () => [
  { id: '1', slug: 'fnusc', title: 'FNUSC', accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_FNUSC_01' },
  { id: '2', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', visible: true, galeriaCapitulos: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_ALBUM_01' },
];
const f = (/** @type {string} */ id, nome = 'LFC-222.jpg', bytes = 12_875_810) => [id, 5707, 3804, nome, bytes];
/** @type {any[]} */
let emails;

function ambiente({ banco = true } = {}) {
  const store = new Map([['events', JSON.stringify(eventos())], ['admin_session:' + T, sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } }))]]);
  const env = withDurableObjects({
    RESEND_API_KEY: 're_x', ADMIN_EMAIL: 'dono@example.com', TURNSTILE_SECRET_KEY: 'x',
    FOTOS: {
      _store: store,
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, store.get(x) ?? null])) : (store.get(k) ?? null); },
      async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); }, async delete(/** @type {string} */ k) { store.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
    },
    ...(banco ? { CONSENT_DB: d1Sqlite() } : {}),
  });
  if (banco) {
    const guarda = (/** @type {string} */ chave, /** @type {string} */ slug, /** @type {any} */ dados) => env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run(chave, slug, 'x', 'h', 'e', JSON.stringify(dados));
    guarda('p1', 'fnusc', { v: 3, secoes: [{ nome: '', fotos: [f(FOTO), f('1OutraFoto_0123456789abcdefghijkl', 'LFC-223.jpg', 9)] }] });
    guarda('c:raiz', 'entrenos2026', { v: 1, caps: [{ id: 'capA', nome: 'Fórum FNUSC', slug: 'forum-fnusc' }] });
    guarda('capA', 'entrenos2026', { v: 3, secoes: [{ nome: 'Dia 1', fotos: [f(COPIA)] }] });
  }
  return env;
}
/** @type {Promise<any>[]} */
let pend;
const ctx = /** @type {any} */ ({ waitUntil: (/** @type {Promise<any>} */ p) => pend.push(p) });
const manda = async (/** @type {any} */ env, /** @type {any} */ extra = {}) => {
  const r = await worker.fetch(new Request(SITE + '/api/removal-request', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SITE, 'CF-Connecting-IP': '203.0.113.7' },
    body: JSON.stringify({ eventSlug: 'fnusc', method: 'url', value: `${SITE}/galeria/fnusc?foto=${FOTO.slice(0, 10)}`, motivo: 'eu', email: 'ana@example.com', phone: '11989211178', message: '', consent: true, turnstileToken: 't', ...extra }),
  }), env, ctx);
  await Promise.allSettled(pend);
  return { status: r.status, json: await r.json(), pedido: pedidosGravados(env.FOTOS._store)[0] };
};

beforeEach(() => {
  resetDegraded(); emails = []; pend = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ url, /** @type {any} */ o) => {
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return Response.json({ success: true });
    if (url === 'https://api.resend.com/emails') { emails.push(JSON.parse(o.body)); return Response.json({ id: 'm' }); }
    return new Response('fora do teste', { status: 599 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('o campo escondido do formulário (6.36.1)', () => {
  it('preenchido, o pedido da página do evento é gravado e avisado, com a marca', async () => {
    const env = ambiente();
    const r = await manda(env, { company_website: 'Empresa da Ana' });
    expect(r.status).toBe(200);
    expect(r.pedido).toMatchObject({ email: 'ana@example.com', fotoId: FOTO, isca: true });
    expect(emails.find(e => e.to[0] === 'dono@example.com').html).toContain('campo escondido');
  });

  it('preenchido, a mensagem do suporte sai por e-mail', async () => {
    const r = await worker.fetch(new Request(SITE + '/api/suporte', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: SITE, 'CF-Connecting-IP': '203.0.113.8' },
      body: new URLSearchParams({ name: 'Ana', email: 'ana@example.com', message: 'Tirem a minha foto, por favor.', consent: '1', 'cf-turnstile-response': 't', company_website: 'Empresa da Ana' }),
    }), ambiente(), ctx);
    expect(r.status).toBe(200);
    expect(emails).toHaveLength(1);
    expect(emails[0].html).toContain('Tirem a minha foto');
    expect(emails[0].html).toContain('campo escondido');
  });
});

describe('o código da foto no link', () => {
  const curto = FOTO.slice(0, 10);
  it.each([
    ['o link do Compartilhar', `https://entrenos2026.com/fnusc?foto=${curto}`, curto],
    ['com outros parâmetros antes', `https://fotos.lucafchala.com/galeria/fnusc?utm=x&foto=${curto}&y=1`, curto],
    ['o antigo, com #', `https://fotos.lucafchala.com/galeria/fnusc#foto=${FOTO}`, FOTO],
    ['no meio de um texto', `é essa aqui: https://entrenos2026.com/fnusc?foto=${curto} obrigada`, curto],
    ['o endereço da imagem', `https://fotos.lucafchala.com/f/${FOTO}/1600?k=abc`, FOTO],
    ['o do download', `https://fotos.lucafchala.com/galeria/fnusc/baixar/${FOTO}`, FOTO],
    ['o arquivo no Drive', `https://drive.google.com/file/d/${FOTO}/view?usp=sharing`, FOTO],
    ['o Drive antigo', `https://drive.google.com/open?id=${FOTO}`, FOTO],
    ['a página da galeria, sem foto', 'https://fotos.lucafchala.com/galeria/fnusc', ''],
    ['a pasta do Drive', `https://drive.google.com/drive/folders/${FOTO}`, ''],
    ['um texto qualquer', 'a terceira foto da festa', ''],
    ['código curto demais', 'https://entrenos2026.com/fnusc?foto=abc', ''],
  ])('%s', (_, link, codigo) => expect(codigoDoLink(link)).toBe(codigo));

  it('só acha foto que está numa galeria de projeto que existe, e não adivinha', async () => {
    const env = ambiente();
    const evs = /** @type {any[]} */ (eventos());
    const link = `x?foto=${curto}`;
    expect(await fotoDoLink(env, evs, link, 'fnusc')).toEqual({ slug: 'fnusc', id: FOTO, nome: 'LFC-222.jpg', medidas: [5707, 3804, 12_875_810], capSlug: '', capitulo: '' });
    expect(await fotoDoLink(env, evs.slice(1), link, 'fnusc'), 'projeto apagado').toBeNull();
    expect(await fotoDoLink(env, evs, 'x?foto=1NaoExiste', 'fnusc')).toBeNull();
    // Duas fotos com o mesmo começo: o link curto não diz qual é.
    env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run('p9', 'entrenos2026', 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: [f(curto + '_outra_foto_com_o_mesmo')] }] }));
    expect(await fotoDoLink(env, evs, link, 'fnusc')).toBeNull();
    expect((await fotoDoLink(env, evs, `x?foto=${FOTO}`, 'fnusc'))?.id).toBe(FOTO);
  });

  it('a mesma foto em dois projetos: vale a do projeto da página', async () => {
    const env = ambiente();
    env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run('p9', 'entrenos2026', 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: [f(FOTO)] }] }));
    for (const slug of ['fnusc', 'entrenos2026']) expect((await fotoDoLink(env, /** @type {any[]} */ (eventos()), `x?foto=${FOTO}`, slug))?.slug).toBe(slug);
  });
});

describe('o pedido feito na página do evento', () => {
  it('com o link, vira um pedido da foto: "Remover" tira do ar ela e a cópia', async () => {
    const env = ambiente();
    const { status, pedido } = await manda(env);
    expect(status).toBe(200);
    expect(pedido).toMatchObject({
      method: 'url', origem: 'galeria', eventId: '1', eventSlug: 'fnusc', fotoId: FOTO, fotoNome: 'LFC-222.jpg', fotoMedidas: [5707, 3804, 12_875_810],
      motivo: 'eu', prioridade: false, ocultada: false, email: 'ana@example.com', phone: '11989211178', value: `${SITE}/galeria/fnusc?foto=${FOTO.slice(0, 10)}`,
    });
    const r = await worker.fetch(new Request(`${SITE}/api/removal-requests/${pedido.id}/resolve`, { method: 'PUT', headers: { Cookie: '__Host-session=' + T, 'User-Agent': 'x', Origin: SITE, 'Content-Type': 'application/json' }, body: '{"desfecho":"removida"}' }), env, ctx);
    expect(await r.json()).toMatchObject({ desfecho: 'removida', tambem: ['Entre Nós'], resolvedEmailStatus: 'sent' });
    expect(JSON.parse(String(env.FOTOS._store.get('events'))).map((/** @type {any} */ e) => e.fotosOcultas)).toEqual([[FOTO], [COPIA]]);
  });

  it('o link é de outro projeto: o pedido vai para onde a foto está, com o evento', async () => {
    const { pedido } = await manda(ambiente(), { value: `https://entrenos2026.com/forum-fnusc?foto=${COPIA.slice(0, 10)}` });
    expect(pedido).toMatchObject({ eventId: '2', eventSlug: 'entrenos2026', eventTitle: 'Entre Nós', fotoId: COPIA, capSlug: 'forum-fnusc', capitulo: 'Fórum FNUSC' });
  });

  it('foto que já estava oculta: o pedido diz', async () => {
    const env = ambiente();
    env.FOTOS._store.set('events', JSON.stringify(eventos().map(e => (e.id === '1' ? { ...e, fotosOcultas: [FOTO] } : e))));
    await worker.fetch(new Request(SITE + '/api/healthz'), env, ctx);
    expect((await manda(env)).pedido.ocultada).toBe(true);
  });

  it.each([
    ['link que não é de foto', { value: 'https://fotos.lucafchala.com/galeria/fnusc' }, true],
    ['foto que não está em galeria nenhuma', { value: 'https://fotos.lucafchala.com/galeria/fnusc?foto=1NaoExiste' }, true],
    ['número da foto', { method: 'number', value: `Foto nº ${FOTO}` }, true],
    ['banco fora do ar', {}, false],
  ])('%s: o pedido chega como sempre chegou', async (_, extra, banco) => {
    const { status, pedido } = await manda(ambiente({ banco }), extra);
    expect(status).toBe(200);
    expect(pedido).toMatchObject({ eventSlug: 'fnusc', eventTitle: 'FNUSC', motivo: 'eu', resolved: false });
    for (const k of ['fotoId', 'origem', 'fotoMedidas', 'ocultada']) expect(Object.keys(pedido), k).not.toContain(k);
  });

  it('o banco quebrou no meio: o pedido não se perde, e fica registrado', async () => {
    const env = ambiente();
    env.CONSENT_DB.prepare = () => { throw new Error('D1 fora'); };
    const { status, pedido } = await manda(env);
    expect(status).toBe(200);
    expect(pedido.fotoId).toBeUndefined();
    expect(JSON.stringify(degradedHealth())).toContain('a foto do link não foi procurada');
  });
});

describe('o motivo e a prioridade', () => {
  it('responsável por um menor: prioridade no registro, no assunto e no e-mail, com foto ou sem', async () => {
    for (const extra of [{}, { method: 'number', value: 'Foto nº 12' }]) {
      emails = [];
      const { pedido } = await manda(ambiente(), { motivo: 'menor', ...extra });
      expect(pedido).toMatchObject({ motivo: 'menor', prioridade: true });
      const aoDono = emails.find(e => e.to.includes('dono@example.com'));
      expect(aoDono.subject).toContain('PRIORIDADE (menor)');
      expect(aoDono.html).toContain('PRIORIDADE: o pedido é de responsável por um menor de idade');
      expect(aoDono.html).toContain('Sou responsável por um menor na foto');
    }
  });

  it('página aberta antes de o campo existir: aceito, sem motivo; valor desconhecido: recusado', async () => {
    const { status, pedido } = await manda(ambiente(), { motivo: undefined });
    expect(status).toBe(200);
    expect(Object.keys(pedido)).not.toContain('motivo');
    expect(Object.keys(pedido)).not.toContain('prioridade');
    const ruim = await manda(ambiente(), { motivo: 'porque sim' });
    expect(ruim.status).toBe(400);
    expect(ruim.pedido).toBeUndefined();
  });

  it('os dois formulários oferecem os mesmos motivos, os que o servidor aceita', () => {
    expect([...MOTIVOS_HTML.matchAll(/value="([^"]+)"/g)].map(m => m[1])).toEqual([...GALERIA_REMOCAO_MOTIVOS]);
    expect(paginas().event).toContain(`<select id="rem-motivo" required aria-describedby="rem-error">${MOTIVOS_HTML}</select>`);
    // O da galeria: tests/galeria-remocao-texto.test.js.
  });

  it('o cartão do painel mostra a prioridade e o motivo também sem foto, e o link enviado', async () => {
    const base = { eventSlug: 'fnusc', eventTitle: 'FNUSC', email: 'a@example.com', resolved: false, createdAt: new Date().toISOString() };
    const dados = [
      { ...base, id: 'c'.repeat(16), method: 'number', value: 'Foto nº 12', motivo: 'menor', prioridade: true },
      { ...base, id: 'd'.repeat(16), method: 'url', origem: 'galeria', fotoId: FOTO, value: 'https://x.test/?foto=<b>', motivo: 'eu', prioridade: false },
    ];
    const p = painel(eventos(), (_, url) => (url === '/api/removal-requests' ? [200, dados] : [200, {}]), ['loadRequests']);
    await p.g.loadRequests();
    const [comFoto, semFoto] = p.el('requests-body').innerHTML.split('id="req-').slice(1).sort((/** @type {string} */ a, /** @type {string} */ b) => (a[0] < b[0] ? 1 : -1));
    expect(semFoto).toContain('<span class="req-badge prio">Prioridade</span>');
    expect(semFoto).toContain('Prioridade: menor de idade');
    expect(semFoto).toContain('<strong>Motivo:</strong> Responsável por um menor na foto');
    expect(semFoto).toContain('data-action="resolveRequest"');
    expect(comFoto).toContain('data-desfecho="removida"');
    expect(comFoto).toContain('<strong>Identificação:</strong> https://x.test/?foto=&lt;b&gt;');
    expect(comFoto.match(/<strong>Motivo:<\/strong>/g)).toHaveLength(1);
  });
});
