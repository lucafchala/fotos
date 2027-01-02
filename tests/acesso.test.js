// Evento só para aprovados (v6.3.0): a festa de formatura dentro do álbum, que
// só abre para quem pediu acesso com uma selfie e foi aprovado pelo dono ou
// pela editora. O que estes testes prendem:
//  1. sem o cookie de acesso, a festa é a tela do cadeado (ou o 404): nunca
//     uma foto, nunca o link do Drive; e ela não aparece nas listas do site;
//  2. o pedido: isca, token, Turnstile, aceite, selfie; o limite por IP cabe a
//     turma pedindo junta do Wi-Fi da escola;
//  3. a selfie: só o dono e a editora a veem; decidir (ou 7 dias parada) a
//     apaga; só vai à Amazon se o pedido pede a busca;
//  4. aprovado, só o aparelho que pediu entra; o limite de aparelhos por nome,
//     cancelar, liberar, "fechar todos" e o "Em breve" valem;
//  5. o cartão com cadeado no álbum não leva `ix-card` nem `data-cap` (o
//     indexador da busca pelo rosto do álbum oficial não segue o link);
//  6. o nome contra a lista: sem acento, sem o nome do meio, com partícula.
// Nomes FICTÍCIOS: a lista real (menores de idade) nunca entra no repositório.
import { confereNonceDaPagina } from './helpers/nonce.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mintDriveNonce, mintFormToken, podeVerGaleria, familiaDaBusca, erroDoEventoSoParaAprovados, acessoDoCron } from '../src/index.js';
import { saveEvents, getEvents } from '../src/projetos.js';
import { albumAbertoAoPublico, albumListado, baseDaGaleria, enderecoDoAlbum } from '../src/albuns.js';
import { degradedHealth } from '../src/degradacao.js';
import { varreQuadrosDoAcesso } from '../src/foto-rota.js';
import {
  chaveDoNome, nomeConfere, achaNaLista, normalizaLista, nomeLimpo, descreveAparelho, quadroDoPedido, chaveDaSelfie,
  esqueceCancelados, temAcesso, podaPedidos, nomeDoCookie, apagaAcessoDoProjeto,
} from '../src/acesso.js';
import { albumHTML, cartaoFechadoHTML, posicaoDoFechado } from '../src/ui/album.js';
import { capitulosDoIndice } from '../scripts/rosto-indexa.mjs';
import { assinadorDeFotos, urlFoto } from '../src/foto-rota.js';
import { limpaCacheDrive } from '../src/drive.js';
import { ACESSO_PEDIDOS_IP_HORA } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { r2Falso } from './helpers/r2.js';

const TOKEN_DONO = 'd'.repeat(64);
const SEGREDO = 's'.repeat(48);
const DOMINIO = 'https://entrenos2026.com';
const SITE = 'https://fotos.lucafchala.com';
const ALBUM = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true, galeriaAbertura: 'Oi, turma.',
  driveUrl: 'https://drive.google.com/drive/folders/RAIZ_DO_ALBUM_01', visible: true, comingSoon: false,
};
const FESTA = {
  id: '2', slug: 'festa-de-teste', title: 'Festa de formatura', accessType: 'aprovacao', albumPai: 'entrenos2026',
  galeriaCapitulos: true, galeriaAbertura: 'Só a turma.', date: '2026-12-05',
  driveUrl: 'https://drive.google.com/drive/folders/PASTA_DA_FESTA_1', visible: true, comingSoon: false, aparelhosPorPessoa: 2,
};
// Um JPEG mínimo (o começo de um): é o que o servidor confere.
const SELFIE = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(600, 7)]).toString('base64');
const DESAFIO = 'virar-sorrir';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function fakeKV(/** @type {Record<string, string>} */ inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
    _store: store,
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}

/** @type {any} */
let env;
/** @type {ReturnType<typeof d1Sqlite>} */
let db;
/** @type {ReturnType<typeof r2Falso>} */
let r2;
/** @type {string[]} */
let chamadas;
let turnstileOk = true;
let ipSeq = 0;

beforeEach(async () => {
  esqueceCancelados();
  chamadas = [];
  turnstileOk = true;
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
    const u = new URL(typeof i === 'string' ? i : i.url);
    chamadas.push(u.host);
    if (u.host === 'challenges.cloudflare.com') return Response.json({ success: turnstileOk });
    return new Response('{}', { status: 404 });
  }));
  db = d1Sqlite();
  r2 = r2Falso();
  env = withDurableObjects({
    FOTOS: fakeKV({ [`admin_session:${TOKEN_DONO}`]: JSON.stringify({ createdAt: Date.now() }) }),
    TURNSTILE_SECRET_KEY: 'ts-secret',
    SIGNING_SECRET: SEGREDO,
    CONSENT_DB: db,
    FOTOS_R2: r2,
  });
  await saveEvents(env, [structuredClone(ALBUM), structuredClone(FESTA)]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

/** O que roda depois da resposta (o registro do aceite): o teste espera. */
const esperas = /** @type {Promise<any>[]} */ ([]);
const ctx = { waitUntil(/** @type {Promise<any>} */ p) { esperas.push(p); }, passThroughOnException() {} };
const ip = () => `198.51.100.${(++ipSeq % 250) + 1}`;
/** @param {string} url @param {{ cookie?: string, metodo?: string, json?: any, ip?: string, ua?: string }} [o] */
async function pede(url, o = {}) {
  /** @type {Record<string, string>} */
  const headers = { 'CF-Connecting-IP': o.ip || ip(), 'User-Agent': o.ua || UA_IPHONE };
  if (o.cookie) headers.Cookie = o.cookie;
  if (o.json) headers['Content-Type'] = 'application/json';
  return worker.fetch(new Request(url, { method: o.metodo || (o.json ? 'POST' : 'GET'), headers, body: o.json ? JSON.stringify(o.json) : undefined, redirect: 'manual' }), env, ctx);
}
const DONO = `__Host-session=${TOKEN_DONO}`;
const cookieDe = (/** @type {Response} */ r, /** @type {string} */ nome) => {
  const linha = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('Set-Cookie') || '']).find(c => c.startsWith(`${nome}=`));
  return linha ? linha.split(';')[0] : '';
};
/** @param {Record<string, any>} [extra] @param {{ ip?: string, ua?: string }} [o] */
/** O pedido como a página manda: três quadros e o desafio que veio no token. */
async function pedir(extra = {}, o = {}) {
  const desafio = typeof extra.desafio === 'string' ? extra.desafio : DESAFIO;
  return pede(`${DOMINIO}/api/acesso/pedir`, {
    ...o,
    json: {
      slug: FESTA.slug, nome: 'Fulana de Tal Exemplo', recado: '', quadros: [SELFIE, SELFIE, SELFIE], desafio, aceite: true,
      form_token: await mintFormToken(env, `acesso:${FESTA.slug}:${desafio}`, { preAged: true }), turnstileToken: 'tok', company_website: '', ...extra,
    },
  });
}
const pedidos = () => /** @type {any[]} */ (db.sqlite.prepare('SELECT * FROM acesso_pedido ORDER BY criado_em').all());
const selfies = () => [...r2.objetos.keys()].filter(k => k.startsWith('acesso/'));
/** As três chaves do R2 de um pedido. @param {string} id */
const quadrosDe = id => [1, 2, 3].map(n => chaveDaSelfie(FESTA.slug, id, n));
/** @param {string} id @param {'aprovar' | 'recusar'} decisao @param {string} [cookie] */
const decide = (id, decisao, cookie = DONO) => pede(`${DOMINIO}/api/acesso/decidir`, { cookie, json: { slug: FESTA.slug, id, decisao } });
/** O fluxo inteiro: pede, o dono aprova, o aparelho volta e recebe o cookie. @param {Record<string, any>} [extra] */
async function entra(extra = {}) {
  const r = await pedir(extra);
  expect(r.status).toBe(200);
  const pedido = cookieDe(r, `pedido_${FESTA.slug}`);
  const id = pedidos().at(-1).id;
  expect((await decide(id, 'aprovar')).status).toBe(200);
  const volta = await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido });
  expect(volta.status).toBe(303);
  const acesso = cookieDe(volta, nomeDoCookie(FESTA.slug));
  expect(acesso).toMatch(new RegExp(`^acesso_${FESTA.slug}=`));
  return { acesso, pedido, id };
}
const vePagina = async (/** @type {string} */ cookie) => podeVerGaleria(new Request(`${DOMINIO}/${FESTA.slug}`, { headers: { Cookie: cookie } }), env, FESTA.slug);

describe('a regra: a festa nunca é pública', () => {
  it('fechada ao público e fora das listas', () => {
    expect(albumAbertoAoPublico(/** @type {any} */ (FESTA))).toBe(false);
    expect(albumListado(/** @type {any} */ (FESTA))).toBe(false);
  });

  it('o endereço é o do álbum: entrenos2026.com/<slug>', async () => {
    await getEvents(env);
    expect(baseDaGaleria(FESTA.slug, 'entrenos2026.com')).toBe(`/${FESTA.slug}`);
    expect(baseDaGaleria(FESTA.slug, 'fotos.lucafchala.com')).toBe(`/galeria/${FESTA.slug}`);
    expect(enderecoDoAlbum(FESTA.slug)).toBe(`${DOMINIO}/${FESTA.slug}`);
  });

  it('sem cookie: a galeria e os capítulos são a tela do cadeado, sem foto nem link do Drive', async () => {
    for (const caminho of [`/${FESTA.slug}`, `/${FESTA.slug}/um-capitulo`]) {
      const r = await pede(`${DOMINIO}${caminho}`);
      expect(r.status, caminho).toBe(200);
      const html = await r.text();
      expect(html, caminho).toContain('Pedir acesso');
      expect(html, caminho).not.toContain('PASTA_DA_FESTA_1');
      expect(html, caminho).not.toMatch(/lh3\.googleusercontent|drive\.google\.com\/drive/);
      expect(r.headers.get('Cache-Control'), caminho).toMatch(/no-store/);
      expect(html, caminho).toMatch(/noindex/);
      // A marca do álbum (o ícone da tela inicial é o do entrenos).
      expect(html, caminho).toContain('<link rel="apple-touch-icon" href="/apple-touch-entrenos.png">');
      // A confirmação do rosto abre a câmera ao vivo: só esta tela libera a
      // câmera, e só para a própria origem; sem campo de arquivo (sem galeria).
      expect(r.headers.get('Permissions-Policy'), caminho).toContain('camera=(self)');
      expect(html, caminho).not.toContain('type="file"');
      expect(html, caminho).toMatch(/data-desafio="(virar-sorrir|sorrir-virar)"/);
    }
  });

  it('os scripts da tela do cadeado levam o nonce do cabeçalho', async () => {
    await confereNonceDaPagina(await pede(`${DOMINIO}/${FESTA.slug}`));
  });

  it('no site principal, a galeria leva ao endereço no domínio do álbum (o cookie mora lá)', async () => {
    const r = await pede(`${SITE}/galeria/${FESTA.slug}/um-capitulo?foto=abc`);
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe(`${DOMINIO}/${FESTA.slug}/um-capitulo?foto=abc`);
  });

  it('as rotas que leem a festa dão 404 sem cookie: números, busca, ajuda, envio, Drive', async () => {
    for (const caminho of [`/galeria/${FESTA.slug}/numeros`, `/galeria/${FESTA.slug}/ajuda`, `/galeria/${FESTA.slug}/enviar`, `/api/galeria/${FESTA.slug}`, `/api/busca?slug=${FESTA.slug}&q=bolo`]) {
      const r = await pede(`${SITE}${caminho}`);
      expect([302, 400, 404], caminho).toContain(r.status);
      if (r.status === 302) expect(r.headers.get('Location'), caminho).not.toMatch(/drive\.google/);
      const corpo = await r.text();
      expect(corpo, caminho).not.toContain('PASTA_DA_FESTA_1');
    }
    const drive = await pede(`${SITE}/api/drive-link`, { json: { slug: FESTA.slug, turnstileToken: 'tok', aceite: true } });
    expect(drive.status).not.toBe(200);
    expect(await drive.text()).not.toContain('PASTA_DA_FESTA_1');
  });

  it('a home e o /api/recentes não mostram a festa', async () => {
    for (const caminho of ['/', '/api/recentes']) {
      const r = await pede(`${SITE}${caminho}`);
      expect(await r.text(), caminho).not.toContain(FESTA.slug);
    }
  });

  it('o projeto exige o álbum pai e uma pasta que não seja a dele', () => {
    const eventos = /** @type {any[]} */ ([ALBUM, FESTA]);
    expect(erroDoEventoSoParaAprovados(/** @type {any} */ ({ ...FESTA, albumPai: '' }), eventos)).toMatch(/Escolha o álbum/);
    expect(erroDoEventoSoParaAprovados(/** @type {any} */ ({ ...FESTA, driveUrl: ALBUM.driveUrl }), eventos)).toMatch(/FORA da pasta do álbum/);
    expect(erroDoEventoSoParaAprovados(/** @type {any} */ (FESTA), eventos)).toBe('');
  });
});

describe('o pedido', () => {
  it('grava o pedido, os três quadros no R2, o desafio e o cookie do pedido; nenhuma chamada à Amazon', async () => {
    const r = await pedir({ recado: 'namorada do Beltrano' });
    expect(r.status).toBe(200);
    expect(cookieDe(r, `pedido_${FESTA.slug}`)).not.toBe('');
    const [p] = pedidos();
    expect(p).toMatchObject({ slug: FESTA.slug, nome: 'Fulana de Tal Exemplo', recado: 'namorada do Beltrano', status: 'pendente', aparelho: 'iPhone · Safari' });
    expect(p.desafio).toBe(DESAFIO);
    // Outro desafio sorteado, com o token dele: passa, e fica gravado.
    expect((await pedir({ nome: 'Ciclana Outra Pessoa', desafio: 'boca-virar' })).status).toBe(200);
    expect(pedidos().find(x => x.nome === 'Ciclana Outra Pessoa').desafio).toBe('boca-virar');
    expect(p.conferencia).toBe('');
    expect(selfies().slice(0, 3)).toEqual(quadrosDe(p.id));
    expect(chamadas.filter(h => /amazonaws/.test(h))).toEqual([]);
  });

  it('grava a prova do aceite (o texto exato da caixa, o nome, a data), sem IP nem dado da conexão', async () => {
    // Sem `busca` (a página de antes da 6.6.0): o aceite antigo, sem busca ao enviar.
    const { ACESSO_ACEITE_V1: ACESSO_ACEITE } = await import('../src/ui/acesso.js');
    expect((await pedir({ nome: 'Fulana de Tal Exemplo' })).status).toBe(200);
    await Promise.all(esperas.splice(0));
    const linhas = /** @type {any[]} */ (db.sqlite.prepare("SELECT * FROM image_use_consent WHERE drive_target = 'acesso'").all());
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ event_slug: FESTA.slug, consent_text: ACESSO_ACEITE, consenter_name: 'Fulana de Tal Exemplo', ip: '', user_agent: '', country: '', city: '', referrer: '', accept_language: '' });
    // Pedido recusado antes de gravar (sem aceite): nenhuma prova.
    expect((await pedir({ aceite: false })).status).toBe(400);
    await Promise.all(esperas.splice(0));
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM image_use_consent WHERE drive_target = 'acesso'").get().n).toBe(1);
  });

  it('sem Turnstile, sem aceite, sem os três quadros, sem nome, com outro desafio ou com token velho: recusado, nada gravado', async () => {
    turnstileOk = false;
    expect((await pedir()).status).toBe(403);
    turnstileOk = true;
    expect((await pedir({ aceite: false })).status).toBe(400);
    expect((await pedir({ quadros: [] })).status).toBe(400);
    expect((await pedir({ quadros: [SELFIE, SELFIE] })).status).toBe(400);
    expect((await pedir({ quadros: [Buffer.from('não é jpeg').toString('base64'), SELFIE, SELFIE] })).status).toBe(400);
    // O desafio vai no escopo do token: trocar o desafio (ou mandar um que não existe) é recusado.
    expect((await pedir({ form_token: await mintFormToken(env, `acesso:${FESTA.slug}:boca-virar`, { preAged: true }) })).status).toBe(400);
    expect((await pedir({ desafio: 'boca-virar', form_token: await mintFormToken(env, `acesso:${FESTA.slug}:${DESAFIO}`, { preAged: true }) })).status).toBe(400);
    expect((await pedir({ desafio: 'virar-virar' })).status).toBe(400);
    expect((await pedir({ desafio: 'piscar-sorrir' })).status).toBe(400);
    expect((await pedir({ nome: 'A' })).status).toBe(400);
    expect((await pedir({ form_token: 'x' })).status).toBe(400);
    expect((await pedir({ form_token: await mintFormToken(env, 'acesso:outro-evento', { preAged: true }) })).status).toBe(400);
    expect(pedidos()).toEqual([]);
    expect(selfies()).toEqual([]);
  });

  it('o desafio da câmera vence em 2 h (os outros formulários valem dias)', async () => {
    const form_token = await mintFormToken(env, `acesso:${FESTA.slug}:${DESAFIO}`, { preAged: true });
    const agora = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(agora + 125 * 60_000);
    const tarde = await pedir({ form_token });
    expect(tarde.status).toBe(400);
    expect((await tarde.json()).error).toContain('ficou aberta muito tempo');
    vi.spyOn(Date, 'now').mockReturnValue(agora + 110 * 60_000);
    expect((await pedir({ form_token })).status).toBe(200);
  });

  it('a isca: robô leva "ok" e nada é gravado', async () => {
    const r = await pedir({ company_website: 'http://spam.example' });
    expect(r.status).toBe(200);
    expect(pedidos()).toEqual([]);
    expect(selfies()).toEqual([]);
  });

  it('só para evento só para aprovados: o álbum público não recebe pedido', async () => {
    const r = await pedir({ slug: ALBUM.slug, form_token: await mintFormToken(env, `acesso:${ALBUM.slug}:${DESAFIO}`, { preAged: true }) });
    expect(r.status).toBe(404);
  });

  it(`a turma pedindo junta do mesmo Wi-Fi: 200 pedidos de um IP passam (limite ${ACESSO_PEDIDOS_IP_HORA}/h)`, async () => {
    expect(ACESSO_PEDIDOS_IP_HORA).toBeGreaterThanOrEqual(200);
    for (let i = 0; i < 200; i++) {
      const r = await pedir({ nome: `Pessoa Numero ${String.fromCharCode(65 + (i % 26))}${i}` }, { ip: '203.0.113.50' });
      expect(r.status, `pedido ${i + 1}`).toBe(200);
    }
    expect(pedidos()).toHaveLength(200);
  }, 60_000);

  it('a tela depois do pedido: "aguardando"; recusado, a tela diz e o cookie do pedido sai', async () => {
    const r = await pedir();
    const pedido = cookieDe(r, `pedido_${FESTA.slug}`);
    const espera = await (await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido })).text();
    expect(espera).toContain('Fulana de Tal Exemplo');
    expect(espera).not.toContain('Pedir acesso');
    expect((await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido })).headers.get('Permissions-Policy')).toContain('camera=()');
    expect((await decide(pedidos()[0].id, 'recusar')).status).toBe(200);
    const depois = await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido });
    expect(depois.status).toBe(200);
    expect(cookieDe(depois, `pedido_${FESTA.slug}`)).toBe(`pedido_${FESTA.slug}=`);
    expect(await vePagina(pedido)).toBe(false);
  });
});

describe('quem pediu cancela o próprio pedido (6.31.0, #528)', () => {
  const pagina = async (/** @type {string} */ q = '', cookie = '') => (await pede(`${DOMINIO}/${FESTA.slug}${q}`, { cookie })).text();
  /** O formulário da página, como o navegador manda: sem script. */
  const cancela = (/** @type {string} */ cookie, { slug = FESTA.slug, origem = 'same-origin', host = DOMINIO } = {}) => worker.fetch(new Request(`${host}/api/acesso/desistir`, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ slug }).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': ip(), 'Sec-Fetch-Site': origem, ...(cookie ? { Cookie: cookie } : {}) },
  }), env, ctx);
  const quadros = () => [...r2.objetos.keys()].filter(k => k.startsWith('acesso/'));
  const fez = async () => cookieDe(await pedir(), `pedido_${FESTA.slug}`);

  it('o pedido e as três fotos saem na hora, a página diz, e dá para pedir de novo', async () => {
    const cookie = await fez();
    expect(quadros()).toHaveLength(3);
    const espera = await pagina('', cookie);
    expect(espera).toContain('<summary>Cancelar o pedido</summary>');
    expect(espera).toContain(`<form id="ac-desiste" method="post" action="/api/acesso/desistir"><input type="hidden" name="slug" value="${FESTA.slug}"></form>`);
    const r = await cancela(cookie);
    expect(r.status).toBe(303);
    expect(r.headers.get('Location')).toBe(`/${FESTA.slug}?pedido=cancelado`);
    expect(cookieDe(r, `pedido_${FESTA.slug}`)).toBe(`pedido_${FESTA.slug}=`);
    expect(pedidos()).toEqual([]);
    expect(quadros()).toEqual([]);
    const depois = await pagina('?pedido=cancelado');
    expect(depois).toContain('<p class="ac-aviso" role="status">Pedido cancelado. As fotos do seu rosto foram apagadas.</p>');
    expect(depois).toContain('id="ac-form"');
    expect(await fez()).toBeTruthy();
    expect(pedidos()).toHaveLength(1);
  });

  it('quem aprova, com a tela aberta desde antes, lê o que houve', async () => {
    const cookie = await fez(), { id } = pedidos()[0];
    await cancela(cookie);
    for (const decisao of ['aprovar', 'recusar']) {
      const r = await decide(id, decisao);
      expect(r.status).toBe(404);
      expect((await r.json()).error).toBe('Este pedido não está mais aqui: quem pediu cancelou.');
    }
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM acesso_pessoa').get()).toEqual({ n: 0 });
  });

  it('a tela logo depois de enviar tem o mesmo botão, ligado ao formulário de fora', async () => {
    const html = await pagina();
    const doPedido = html.slice(html.indexOf('<form id="ac-form"'), html.indexOf('</form>'));
    expect(doPedido).toContain('<button type="submit" form="ac-desiste"');
    expect(doPedido).not.toContain('<form id="ac-desiste"');
    expect(html).toContain('</form>\n<form id="ac-desiste"');
    expect(html).not.toContain('Pedido cancelado');
  });

  it('só o aparelho que pediu: sem o cookie, com um adulterado ou vindo de outro site, nada sai', async () => {
    const cookie = await fez();
    for (const [c, origem, status] of /** @type {[string, string, number][]} */ ([['', 'same-origin', 303], [cookie.slice(0, -3) + 'xyz', 'same-origin', 303], [cookie, 'cross-site', 403]])) {
      const r = await cancela(c, { origem });
      expect(r.status, origem + c).toBe(status);
      if (status === 303) expect(r.headers.get('Location')).toBe(`/${FESTA.slug}`);
    }
    expect(pedidos()).toHaveLength(1);
    expect(quadros()).toHaveLength(3);
    for (const slug of [ALBUM.slug, 'nao-existe', '../x']) expect((await cancela(cookie, { slug })).status, slug).toBe(404);
  });

  it('decidido antes: vale a decisão, e a página a mostra', async () => {
    const cookie = await fez();
    expect((await decide(pedidos()[0].id, 'aprovar')).status).toBe(200);
    const r = await cancela(cookie);
    expect(r.headers.get('Location')).toBe(`/${FESTA.slug}`);
    expect(cookieDe(r, `pedido_${FESTA.slug}`)).toBe('');
    expect(pedidos()[0].status).toBe('aprovado');
    // A volta à página troca o pedido pelo acesso, como sempre.
    expect(cookieDe(await pede(`${DOMINIO}/${FESTA.slug}`, { cookie }), nomeDoCookie(FESTA.slug))).toBeTruthy();
  });

  it('quem entrou na hora não apaga as fotos antes de quem aprova conferir', async () => {
    const cookie = await fez();
    db.sqlite.prepare("UPDATE acesso_pedido SET status = 'aprovado', auto = 1").run();
    expect((await cancela(cookie)).headers.get('Location')).toBe(`/${FESTA.slug}`);
    expect(quadros()).toHaveLength(3);
    expect(pedidos()).toHaveLength(1);
  });

  it('o R2 não apagou: nada é dito como apagado, e dá para tentar de novo', async () => {
    const cookie = await fez();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const apaga = r2.delete;
    r2.delete = async () => { throw new Error('R2 fora'); };
    const r = await cancela(cookie);
    expect(r.headers.get('Location')).toBe(`/${FESTA.slug}?pedido=falhou`);
    expect(pedidos()).toHaveLength(1);
    const html = await pagina('?pedido=falhou', cookie);
    expect(html).toContain('Não deu para cancelar agora. Tente de novo daqui a pouco.');
    expect(html).toContain('Cancelar o pedido');
    expect(JSON.stringify(degradedHealth())).toContain('não conseguiu cancelar');
    r2.delete = apaga;
    expect((await cancela(cookie)).headers.get('Location')).toBe(`/${FESTA.slug}?pedido=cancelado`);
    expect(quadros()).toEqual([]);
  });

  it('num projeto comum com aprovação, volta para a tela do pedido, e não para a das outras entradas', async () => {
    const projeto = { ...ALBUM, id: '3', slug: 'ensaio', title: 'Ensaio', galeriaCapitulos: false, controleAprovacao: true, controleAcesso: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_DO_ENSAIO_1' };
    await saveEvents(env, [structuredClone(ALBUM), structuredClone(FESTA), projeto]);
    const r = await cancela('', { slug: 'ensaio', host: SITE });
    expect(r.status).toBe(303);
    expect(r.headers.get('Location')).toBe('/galeria/ensaio?entrar=pedido');
  });
});

// Num celular emprestado, a festa ficava aberta ali por até um ano (6.33.0, #533).
describe('"Sair deste aparelho", no evento da turma', () => {
  const sai = (/** @type {string} */ cookie) => worker.fetch(new Request(`${DOMINIO}/api/acesso/sair`, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ slug: FESTA.slug }).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': ip(), 'Sec-Fetch-Site': 'same-origin', Cookie: cookie },
  }), env, ctx);
  const aparelhos = () => db.sqlite.prepare("SELECT COUNT(*) AS n FROM acesso_aparelho WHERE cancelado_em = ''").get()?.n;

  it('o aparelho perde o acesso e a vaga, e uma cópia do cookie não entra mais', async () => {
    const { acesso, pedido } = await entra();
    const dentro = await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: acesso });
    // A faixa não pode afrouxar isto: a festa não fica guardada no aparelho.
    expect(dentro.headers.get('Cache-Control')).toContain('no-store');
    const pagina = await dentro.text();
    expect(pagina).toContain('<summary>Sair deste aparelho</summary>');
    expect(pagina).toContain('Para voltar, peça acesso de novo.');
    expect(aparelhos()).toBe(1);
    const r = await sai(`${acesso}; ${pedido}`);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain(`<a id="segue" href="/${FESTA.slug}?saiu=1">`);
    expect(cookieDe(r, nomeDoCookie(FESTA.slug))).toBe(`${nomeDoCookie(FESTA.slug)}=`);
    expect(cookieDe(r, `pedido_${FESTA.slug}`)).toBe(`pedido_${FESTA.slug}=`);
    expect(aparelhos()).toBe(0);
    expect(await vePagina(acesso)).toBe(false);
    // O pedido antigo também não devolve o acesso.
    expect((await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido })).status).toBe(200);
    const depois = await (await pede(`${DOMINIO}/${FESTA.slug}?saiu=1`)).text();
    expect(depois).toContain('<p class="ac-aviso" role="status">Você saiu deste aparelho.</p>');
    expect(depois).toContain('id="ac-form"');
  });

  it('só este aparelho: o outro da mesma pessoa continua dentro', async () => {
    const um = await entra(), dois = await entra();
    await sai(um.acesso);
    expect(await vePagina(um.acesso)).toBe(false);
    expect(await vePagina(dois.acesso)).toBe(true);
    expect(aparelhos()).toBe(1);
  });

  it('com o banco fora, o aparelho sai assim mesmo, e o dono fica sabendo da vaga', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { acesso } = await entra();
    env.CONSENT_DB = { prepare() { throw new Error('D1 fora'); }, batch() { throw new Error('D1 fora'); } };
    const r = await sai(acesso);
    expect(r.status).toBe(200);
    expect(cookieDe(r, nomeDoCookie(FESTA.slug))).toBe(`${nomeDoCookie(FESTA.slug)}=`);
    expect(JSON.stringify(degradedHealth())).toContain('a vaga de quem saiu não foi liberada');
  });

  it('a editora e o dono não veem a saída: eles entram por outra porta', async () => {
    const { acesso } = await entra();
    expect(await (await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: `${DONO}; ${acesso}` })).text()).not.toContain('Sair deste aparelho');
  });
});

describe('a selfie', () => {
  it('os outros dois quadros (?q=2, ?q=3) também só para o dono; o painel traz o desafio e nenhuma conferência', async () => {
    await pedir();
    const [p] = pedidos();
    for (const q of ['2', '3']) {
      const url = `${DOMINIO}/api/acesso/selfie/${FESTA.slug}/${p.id}?q=${q}`;
      expect((await pede(url, { cookie: DONO })).status).toBe(200);
      expect((await pede(url)).status).not.toBe(200);
    }
    const painel = await (await pede(`${DOMINIO}/api/acesso/painel?slug=${FESTA.slug}`, { cookie: DONO })).json();
    expect(painel.pendentes[0]).toMatchObject({ desafio: DESAFIO, conferencia: null });
    expect(painel.busca).toBe(false);
  });

  it('só o dono e a editora a veem; sem cache', async () => {
    await pedir();
    const id = pedidos()[0].id;
    const url = `${DOMINIO}/api/acesso/selfie/${FESTA.slug}/${id}`;
    expect((await pede(url)).status).toBe(401);
    const r = await pede(url, { cookie: DONO });
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('image/jpeg');
    expect(r.headers.get('Cache-Control')).toMatch(/no-store/);
  });

  it('decidir (aprovar ou recusar) apaga a selfie na hora', async () => {
    await pedir({ nome: 'Fulana de Tal Exemplo' });
    await pedir({ nome: 'Ciclano Outro Nome' });
    const [a, b] = pedidos();
    expect(selfies()).toHaveLength(6);
    expect((await decide(a.id, 'aprovar')).status).toBe(200);
    expect(selfies()).toEqual(quadrosDe(b.id));
    expect((await decide(b.id, 'recusar')).status).toBe(200);
    expect(selfies()).toEqual([]);
    expect((await pede(`${DOMINIO}/api/acesso/selfie/${FESTA.slug}/${a.id}`, { cookie: DONO })).status).toBe(404);
  });

  it('pedido parado há 7 dias: o cron recusa e apaga a selfie', async () => {
    await pedir();
    const [p] = pedidos();
    const poda = await podaPedidos(env, Date.now() + 8 * 86400_000);
    expect(poda.recusados).toBe(1);
    expect(selfies()).toEqual([]);
    expect(pedidos()[0]).toMatchObject({ id: p.id, status: 'recusado' });
  });

  it('o cron diário manda um resumo ao dono, sem o nome de ninguém, com o link da página dos pedidos', async () => {
    await pedir();
    // O aviso imediato do pedido (6.6.0) corre antes, sem a chave do Resend: aqui só o resumo.
    await Promise.all(esperas.splice(0));
    /** @type {string[]} */
    const corpos = [];
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i, /** @type {any} */ o) => {
      const u = new URL(typeof i === 'string' ? i : i.url);
      chamadas.push(u.host);
      if (u.host === 'api.resend.com') corpos.push(String(o && o.body));
      return Response.json({ id: 'x' });
    }));
    env.RESEND_API_KEY = 're_teste';
    env.ADMIN_EMAIL = 'dono@example.com';
    await acessoDoCron(env);
    expect(corpos).toHaveLength(1);
    // O e-mail vai ao dono: o link é o do site principal, onde a sessão dele vale.
    expect(corpos[0]).toContain(`${SITE}/acesso/${FESTA.slug}`);
    expect(corpos[0]).not.toContain('Fulana');
    // Sem pedido novo nas últimas 24 h, nada sai.
    db.sqlite.prepare("UPDATE acesso_pedido SET criado_em = '2026-01-01T00:00:00.000Z'").run();
    await acessoDoCron(env);
    expect(corpos).toHaveLength(1);
  });
});

describe('aprovado: só o aparelho que pediu entra', () => {
  it('troca o pedido pelo cookie de acesso; o cookie abre a galeria e diz quem entrou', async () => {
    const { acesso } = await entra();
    expect(await vePagina(acesso)).toBe(true);
    expect(await vePagina('')).toBe(false);
    // Outro aparelho (sem o cookie) não entra; o cookie não vale para o álbum
    // nem para outro evento.
    expect(await vePagina(acesso.replace(/.$/, c => (c === 'a' ? 'b' : 'a')))).toBe(false);
  });

  it('a foto (/f/), mesmo com o endereço assinado: 404 sem o cookie, sem ir ao Google; com ele, sai privada', async () => {
    const aoGoogle = /** @type {string[]} */ ([]);
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
      const u = new URL(typeof i === 'string' ? i : i.url);
      chamadas.push(u.host);
      if (u.host === 'challenges.cloudflare.com') return Response.json({ success: turnstileOk });
      if (u.host === 'lh3.googleusercontent.com') { aoGoogle.push(u.pathname); return new Response('IMG', { headers: { 'Content-Type': 'image/webp' } }); }
      return new Response('{}', { status: 404 });
    }));
    const ID = 'FOTO_DA_FESTA_0001';
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, FESTA.slug, [ID]));
    for (const base of [DOMINIO, SITE]) {
      const r = await pede(`${base}${foto}`);
      expect(r.status, base).toBe(404);
    }
    expect(aoGoogle).toEqual([]);
    const { acesso } = await entra();
    const com = await pede(`${DOMINIO}${foto}`, { cookie: acesso });
    expect(com.status).toBe(200);
    expect(await com.text()).toBe('IMG');
    expect(com.headers.get('Cache-Control')).toMatch(/^private,/);
    expect(com.headers.get('X-Robots-Tag')).toBe('noindex');
    // O cookie da festa não abre a foto de outro projeto fechado.
    const outra = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, 'outro-fechado', [ID]));
    await saveEvents(env, [structuredClone(ALBUM), structuredClone(FESTA), { ...structuredClone(FESTA), id: '3', slug: 'outro-fechado', driveUrl: 'https://drive.google.com/drive/folders/OUTRA_PASTA_0001' }]);
    expect((await pede(`${DOMINIO}${outra}`, { cookie: acesso })).status).toBe(404);
  });

  it('o cookie de acesso é HttpOnly, Secure, de 1 ano', async () => {
    const r = await pedir();
    const pedido = cookieDe(r, `pedido_${FESTA.slug}`);
    await decide(pedidos()[0].id, 'aprovar');
    const volta = await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido });
    const linha = volta.headers.getSetCookie().find(c => c.startsWith('acesso_'));
    expect(linha).toMatch(/; Path=\/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax$/);
    // A resposta com o cookie pode se perder (rede fraca, dois toques): o
    // mesmo cookie de pedido entrega de novo o MESMO acesso, enquanto o
    // aparelho valer.
    const deNovo = await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido });
    expect(deNovo.status).toBe(303);
    expect(cookieDe(deNovo, nomeDoCookie(FESTA.slug))).toBe(cookieDe(volta, nomeDoCookie(FESTA.slug)));
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM acesso_aparelho').get().n).toBe(1);
    // Liberado o aparelho, o pedido não entrega mais nada.
    const aparelho = /** @type {any} */ (db.sqlite.prepare('SELECT id FROM acesso_aparelho').get()).id;
    expect((await pede(`${DOMINIO}/api/acesso/liberar`, { cookie: DONO, json: { slug: FESTA.slug, aparelho } })).status).toBe(200);
    const depois = await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido });
    expect(depois.headers.getSetCookie().find(c => c.startsWith('acesso_') && !c.startsWith('acesso_festa-de-teste=;'))).toBeUndefined();
  });

  it('o mesmo nome num 3º aparelho fica bloqueado (limite de 2)', async () => {
    await entra();
    await entra();
    await pedir();
    const terceiro = pedidos().at(-1);
    const r = await decide(terceiro.id, 'aprovar');
    expect(r.status).toBe(409);
    const painel = await (await pede(`${DOMINIO}/api/acesso/painel?slug=${FESTA.slug}`, { cookie: DONO })).json();
    expect(painel.pendentes[0]).toMatchObject({ id: terceiro.id, aparelhosDoNome: 2, bloqueado: true });
  });

  it('liberar um aparelho tira o acesso dele (só dele) e abre a vaga', async () => {
    const um = await entra();
    const dois = await entra();
    // O valor do cookie é "<pessoa>.<aparelho>.<geração>.<assinatura>".
    const aparelho = decodeURIComponent(um.acesso.split('=')[1]).split('.')[1];
    const painel = await (await pede(`${DOMINIO}/api/acesso/painel?slug=${FESTA.slug}`, { cookie: DONO })).json();
    expect(painel.pessoas).toHaveLength(1);
    expect(painel.pessoas[0].aparelhos.map((/** @type {any} */ a) => a.id)).toContain(aparelho);
    expect((await pede(`${DOMINIO}/api/acesso/liberar`, { cookie: DONO, json: { slug: FESTA.slug, aparelho } })).status).toBe(200);
    esqueceCancelados();
    expect(await vePagina(um.acesso)).toBe(false);
    expect(await vePagina(dois.acesso)).toBe(true);
    await pedir();
    expect((await decide(pedidos().at(-1).id, 'aprovar')).status).toBe(200);
  });

  it('cancelar a pessoa derruba todos os aparelhos dela', async () => {
    const { acesso } = await entra();
    expect(await vePagina(acesso)).toBe(true);
    const painel = await (await pede(`${DOMINIO}/api/acesso/painel?slug=${FESTA.slug}`, { cookie: DONO })).json();
    expect((await pede(`${DOMINIO}/api/acesso/cancelar`, { cookie: DONO, json: { slug: FESTA.slug, pessoa: painel.pessoas[0].id } })).status).toBe(200);
    esqueceCancelados();
    expect(await vePagina(acesso)).toBe(false);
  });

  it('"fechar todos" derruba todo mundo (a geração sobe)', async () => {
    const { acesso } = await entra();
    expect((await pede(`${DOMINIO}/api/acesso/fechar-todos`, { cookie: DONO, json: { slug: FESTA.slug, confirma: 'nao' } })).status).toBe(400);
    expect(await vePagina(acesso)).toBe(true);
    const r = await pede(`${DOMINIO}/api/acesso/fechar-todos`, { cookie: DONO, json: { slug: FESTA.slug, confirma: 'FECHAR' } });
    expect(r.status).toBe(200);
    expect(await vePagina(acesso)).toBe(false);
  });

  it('"Em breve" fecha a festa até para quem foi aprovado', async () => {
    const { acesso } = await entra();
    const eventos = await getEvents(env, true);
    /** @type {any} */ (eventos.find(e => e.slug === FESTA.slug)).comingSoon = true;
    await saveEvents(env, eventos);
    const ev = (await getEvents(env, true)).find(e => e.slug === FESTA.slug);
    expect(await temAcesso(new Request(DOMINIO, { headers: { Cookie: acesso } }), env, /** @type {any} */ (ev), SEGREDO)).toBeNull();
    expect(await vePagina(acesso)).toBe(false);
    const tela = await (await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: acesso })).text();
    expect(tela).toContain('Você já tem acesso.');
    expect(tela).not.toContain('Pedir acesso');
  });
});

describe('de ponta a ponta: o álbum, a festa e o painel pelas rotas de verdade', () => {
  // A árvore do Drive: o álbum com um capítulo; a festa, numa pasta FORA dele,
  // com outro.
  const arq = (/** @type {string} */ id) => ({ id, name: `${id}.jpg`, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000 } });
  const pasta = (/** @type {string} */ id, /** @type {string} */ name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' });
  const ARVORE = /** @type {Record<string, any[]>} */ ({
    RAIZ_DO_ALBUM_01: [pasta('CAP_DO_ALBUM_0001', 'Viagem')],
    CAP_DO_ALBUM_0001: [arq('FOTO_DO_ALBUM_001')],
    PASTA_DA_FESTA_1: [pasta('CAP_DA_FESTA_0001', 'Pista')],
    CAP_DA_FESTA_0001: [arq('FOTO_DA_FESTA_001')],
  });
  beforeEach(() => {
    limpaCacheDrive();
    env.GOOGLE_DRIVE_API_KEY = 'AIzaChaveDeTeste123';
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
      const u = new URL(typeof i === 'string' ? i : i.url);
      chamadas.push(u.host);
      if (u.host === 'challenges.cloudflare.com') return Response.json({ success: turnstileOk });
      if (u.pathname === '/drive/v3/files') {
        const q = u.searchParams.get('q') || '';
        const id = q.match(/^'([^']+)' in parents/)?.[1] || '';
        const soPastas = q.includes("mimeType = 'application/vnd.google-apps.folder'");
        return Response.json({ files: (ARVORE[id] || []).filter(f => !soPastas || f.mimeType.endsWith('.folder')) });
      }
      return new Response('{}', { status: 404 });
    }));
  });

  it('o índice do álbum mostra o cartão com cadeado (sem `ix-card`); desligado no painel, some', async () => {
    const r = await pede(`${DOMINIO}/`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toMatch(new RegExp(`<a class="al-card al-fechado[^"]*" href="/${FESTA.slug}">`));
    expect(html).not.toContain('PASTA_DA_FESTA_1');
    // O que o indexador lê: o índice no site principal. Ele segue o capítulo
    // do álbum, e não a festa (o cartão está lá, mas sem `ix-card`).
    const noSite = await (await pede(`${SITE}/galeria/${ALBUM.slug}`)).text();
    expect(noSite).toContain('al-fechado');
    expect(capitulosDoIndice(noSite, ALBUM.slug)).toEqual(['viagem']);
    await saveEvents(env, [structuredClone(ALBUM), { ...structuredClone(FESTA), cartaoNoAlbum: false }]);
    limpaCacheDrive();
    expect(await (await pede(`${DOMINIO}/`)).text()).not.toContain('al-fechado');
  });

  it('a festa com o cookie: o índice e o capítulo abrem, dizem quem entrou, não mostram a pasta do Drive nem saem no cache compartilhado', async () => {
    const { acesso } = await entra();
    for (const caminho of [`/${FESTA.slug}`, `/${FESTA.slug}/pista`]) {
      const r = await pede(`${DOMINIO}${caminho}`, { cookie: acesso });
      expect(r.status, caminho).toBe(200);
      const html = await r.text();
      expect(html, caminho).not.toContain('Pedir acesso');
      expect(html, caminho).not.toContain('PASTA_DA_FESTA_1');
      expect(html, caminho).not.toContain('drive.google.com/drive');
      expect(html, caminho).not.toContain('drive.google.com/file');
      expect(r.headers.get('Cache-Control') || '', caminho).not.toMatch(/public|s-maxage/);
      if (caminho === `/${FESTA.slug}`) {
        expect(html).toContain('Você entrou como');
        expect(html).toContain('Fulana de Tal Exemplo');
        expect(html).toContain('Voltar ao álbum');
      } else {
        expect(html).toContain('FOTO_DA_FESTA_001');
      }
    }
  });

  it('o D1 fora: a tela diz que o pedido está fora do ar (não "pedir de novo")', async () => {
    const r = await pedir();
    const pedido = cookieDe(r, `pedido_${FESTA.slug}`);
    env.CONSENT_DB = { prepare() { throw new Error('D1 fora'); } };
    const tela = await pede(`${DOMINIO}/${FESTA.slug}`, { cookie: pedido });
    expect(tela.status).toBe(200);
    expect(await tela.text()).toContain('fora do ar');
  });

  it('o painel: cria com o álbum (aparelhos no teto de 5), recusa sem ele, recusa a pasta dentro do álbum, não troca o endereço, não aceita em massa', async () => {
    const novo = { slug: 'outra-festa', title: 'Outra festa', driveUrl: 'https://drive.google.com/drive/folders/OUTRA_PASTA_0001', accessType: 'aprovacao', albumPai: ALBUM.slug, aparelhosPorPessoa: 9 };
    const sem = await pede(`${SITE}/api/events`, { cookie: DONO, json: { ...novo, albumPai: 'nao-e-album' } });
    expect(sem.status).toBe(400);
    expect((await sem.json()).error).toMatch(/Escolha o álbum/);
    const dentro = await pede(`${SITE}/api/events`, { cookie: DONO, json: { ...novo, driveUrl: 'https://drive.google.com/drive/folders/CAP_DO_ALBUM_0001' } });
    expect(dentro.status).toBe(400);
    expect((await dentro.json()).error).toMatch(/dentro da pasta do álbum/);
    const ok = await pede(`${SITE}/api/events`, { cookie: DONO, json: novo });
    expect(ok.status).toBe(201);
    const criado = await ok.json();
    expect(criado).toMatchObject({ accessType: 'aprovacao', albumPai: ALBUM.slug, aparelhosPorPessoa: 5, cartaoNoAlbum: true });
    expect((await getEvents(env)).some(e => e.slug === 'outra-festa')).toBe(true);
    const troca = await pede(`${SITE}/api/events/${criado.id}`, { cookie: DONO, metodo: 'PUT', json: { slug: 'novo-endereco' } });
    expect(troca.status).toBe(400);
    expect((await troca.json()).error).toMatch(/não muda/);
    const paraDentro = await pede(`${SITE}/api/events/${criado.id}`, { cookie: DONO, metodo: 'PUT', json: { driveUrl: 'https://drive.google.com/drive/folders/CAP_DO_ALBUM_0001' } });
    expect(paraDentro.status).toBe(400);
    const massa = await pede(`${SITE}/api/events/bulk-access`, { cookie: DONO, json: { ids: [ALBUM.id], accessType: 'aprovacao' } });
    expect(massa.status).toBe(400);
    expect((await getEvents(env)).find(e => e.slug === ALBUM.slug)?.accessType).toBe('public');
  });
});

describe('quem aprova', () => {
  it('o painel dos pedidos: sem dono nem editora, 401; o dono vê pedidos e a lista', async () => {
    expect((await pede(`${DOMINIO}/api/acesso/painel?slug=${FESTA.slug}`)).status).toBe(401);
    await pede(`${DOMINIO}/api/acesso/lista`, { cookie: DONO, json: { slug: FESTA.slug, nomes: '# Turma\n1. FULANA DE TAL EXEMPLO\n2. Joana Maria da Silva Prado' } });
    await pedir({ nome: 'Fulana Exemplo' });
    await pedir({ nome: 'Mae da Fulana' });
    const painel = await (await pede(`${DOMINIO}/api/acesso/painel?slug=${FESTA.slug}`, { cookie: DONO })).json();
    expect(painel.lista).toEqual(['Fulana de Tal Exemplo', 'Joana Maria da Silva Prado']);
    const porNome = Object.fromEntries(painel.pendentes.map((/** @type {any} */ p) => [p.nome, p.naLista]));
    expect(porNome).toEqual({ 'Fulana Exemplo': 'Fulana de Tal Exemplo', 'Mae da Fulana': '' });
    expect(JSON.stringify(painel)).not.toMatch(/selfie":"\/9j/);
  });

  it('a página /acesso no domínio do álbum: sem login, leva a /entrar', async () => {
    const r = await pede(`${DOMINIO}/acesso`);
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe('/entrar');
    const dono = await pede(`${DOMINIO}/acesso`, { cookie: DONO });
    expect(dono.status).toBe(200);
    expect(dono.headers.get('Cache-Control')).toMatch(/no-store/);
  });
});

describe('o cartão com cadeado no álbum', () => {
  const caps = [{ id: 'CAP_VIAGEM_0001', slug: 'viagem', nome: 'Viagem' }, { id: 'CAP_FORMATU_001', slug: 'formatura', nome: 'Formatura' }];
  const resumo = /** @type {any} */ ({ CAP_VIAGEM_0001: { n: 3, capas: [], p: [202605, 202605], a: {} }, CAP_FORMATU_001: { n: 2, capas: [], p: [202612, 202612], a: {} } });
  const fechado = { slug: FESTA.slug, titulo: 'Festa de formatura', data: '2026-11-20', href: `/${FESTA.slug}` };
  /** @param {string} estilo */
  const pagina = (estilo, capitulos = caps) => albumHTML({
    event: /** @type {any} */ ({ ...ALBUM, galeriaEstilo: estilo }), titulo: 'Entre Nós', caps: capitulos, resumo, ocultasSet: new Set(), restrito: false, indexavel: false,
    origem: DOMINIO, base: '/galeria/entrenos2026', barraDono: '', avisoTrunc: '', botaoRosto: false, rostoDialog: '', scripts: '', fechados: [fechado],
  });

  it('sem `ix-card` nem `data-cap`: o indexador do álbum oficial não segue o link', () => {
    const cartao = cartaoFechadoHTML(fechado, false);
    expect(cartao).not.toMatch(/ix-card|data-cap|ix-sub|<img/);
    for (const estilo of ['linha', 'mosaico']) {
      const html = pagina(estilo);
      expect(html).toContain('Só para a turma');
      expect(capitulosDoIndice(html, 'entrenos2026')).toEqual(['viagem', 'formatura']);
      expect(html).not.toContain(`data-cap="${FESTA.slug}"`);
    }
  });

  it('conta na abertura e no título da linha do tempo: o mesmo número nos dois', () => {
    // Mais que EVENTOS_COMPACTOS: é a grade por ano que escreve a conta no título.
    const muitos = Array.from({ length: 9 }, (_, i) => ({ id: `CAP_EVENTO_000${i}`, slug: `evento-${i}`, nome: `Evento ${i}` }));
    const html = pagina('mosaico', muitos);
    expect(html).toContain('<p class="al-meta">10 eventos</p>');
    expect(html).toContain('>Os 10 eventos</h2>');
  });

  it('entra na linha pela data do evento', () => {
    expect(posicaoDoFechado(caps, resumo, '2026-11-20')).toBe(1);
    expect(posicaoDoFechado(caps, resumo, '2027-01-01')).toBe(2);
    expect(posicaoDoFechado(caps, resumo, '')).toBe(2);
    const html = pagina('linha');
    expect(html.indexOf('Viagem')).toBeLessThan(html.indexOf('Festa de formatura'));
    expect(html.indexOf('Festa de formatura')).toBeLessThan(html.indexOf('>Formatura<'));
  });

  it('a página da festa: sem pasta do Drive, sem Pix, sem aviso; "voltar ao álbum" e quem entrou', async () => {
    await getEvents(env);
    const html = albumHTML({
      event: /** @type {any} */ ({ ...FESTA, pixChave: 'chave', pixNome: 'Nome', pixCidade: 'SP' }), titulo: 'Festa de formatura', caps, resumo, ocultasSet: new Set(),
      restrito: false, indexavel: false, origem: DOMINIO, base: `/${FESTA.slug}`, barraDono: '', avisoTrunc: '', botaoRosto: false, rostoDialog: '', scripts: '', acessoComo: 'Fulana de Tal Exemplo',
    });
    expect(html).not.toContain('PASTA_DA_FESTA_1');
    // As marcas no HTML (não no CSS, que vem igual em toda página do álbum).
    expect(html).not.toMatch(/data-acao="mandar-fotos"|class="al-btn al-b2 al-mandar"|id="av-btn"|br\.gov\.bcb\.pix|og-entrenos/);
    expect(html).toContain('Voltar ao álbum');
    expect(html).toContain('Você entrou como <b>Fulana de Tal Exemplo</b>');
  });
});

describe('a busca pelo rosto: só dentro, e a saída vale para a família', () => {
  it('sair na festa sai do álbum, e vice-versa (os outros projetos com a busca ligada)', () => {
    const eventos = /** @type {any[]} */ ([{ ...ALBUM, buscaRosto: true }, { ...FESTA, buscaRosto: true }, { ...FESTA, slug: 'outra-coisa', albumPai: 'outro-album', buscaRosto: true }]);
    expect(familiaDaBusca(eventos, FESTA.slug)).toEqual(['entrenos2026']);
    expect(familiaDaBusca(eventos, 'entrenos2026')).toEqual([FESTA.slug]);
    expect(familiaDaBusca(/** @type {any[]} */ ([ALBUM, { ...FESTA, buscaRosto: true }]), FESTA.slug)).toEqual([]);
  });
});

describe('o nome contra a lista (nomes fictícios)', () => {
  const lista = ['Joana Maria da Silva Prado', 'Pedro Henrique Uña Barros', "Ana Clara D'Avila Souza", 'Rafael Oliveira Santos e Lima'];

  it('sem acento, caixa ou espaço extra; o nome do meio é opcional', () => {
    expect(chaveDoNome('  JOÃO   da  Silva ')).toBe(chaveDoNome('joao da silva'));
    expect(achaNaLista('Joana Prado', lista)).toBe('Joana Maria da Silva Prado');
    expect(achaNaLista('joana maria prado', lista)).toBe('Joana Maria da Silva Prado');
    expect(achaNaLista('Pedro Una Barros', lista)).toBe('Pedro Henrique Uña Barros');
    expect(achaNaLista('Ana Davila Souza', lista)).toBe("Ana Clara D'Avila Souza");
    expect(achaNaLista("Ana D'Avila Souza", lista)).toBe("Ana Clara D'Avila Souza");
    expect(achaNaLista('Rafael Lima', lista)).toBe('Rafael Oliveira Santos e Lima');
  });

  it('não casa: só o primeiro nome, sobrenome trocado, a mãe', () => {
    expect(achaNaLista('Joana', lista)).toBe('');
    expect(achaNaLista('Joana Barros', lista)).toBe('');
    expect(achaNaLista('Prado Joana', lista)).toBe('');
    expect(achaNaLista('Mae da Joana', lista)).toBe('');
    expect(nomeConfere('Joana Silva Maria Prado', 'Joana Maria da Silva Prado')).toBe(false);
  });

  it('a lista colada como veio: título, numeração, negrito e a nota final ficam de fora', () => {
    const texto = [
      '# Formandos 2026', '', '## 3ª série X', '1. JOANA MARIA DA SILVA PRADO', '2. PEDRO HENRIQUE UÑA BARROS', '- Ana Clara D\'Avila Souza',
      '', '**Para conferir:** os nomes 33 a 38 estão apagados na foto.', '3. joana maria da silva prado',
    ].join('\n');
    expect(normalizaLista(texto)).toEqual(['Joana Maria da Silva Prado', 'Pedro Henrique Uña Barros', "Ana Clara D'Avila Souza"]);
  });

  it('o nome digitado: 2 letras no mínimo, sem controle; o aparelho em poucas palavras', () => {
    expect(nomeLimpo('  Fulana  de   Tal ')).toBe('Fulana de Tal');
    expect(nomeLimpo('x')).toBe('');
    expect(nomeLimpo(123)).toBe('');
    expect(descreveAparelho(UA_IPHONE)).toBe('iPhone · Safari');
    expect(quadroDoPedido(SELFIE)).toMatchObject({ b64: SELFIE });
    expect(quadroDoPedido('aGVsbG8=')).toBeNull();
  });
});

// Achados da revisão de código (12/12/2026): cada um visto falhando com o
// defeito de volta.
describe('revisão: os cancelados e o cookie preso ao projeto', () => {
  it('apagar a festa e criar outra com o mesmo slug: os cookies da anterior param de valer', async () => {
    const { acesso } = await entra();
    expect(await vePagina(acesso)).toBe(true);
    // Mesmo slug, projeto novo (id novo), e a lista de cancelados sumiu com o anterior.
    await saveEvents(env, [structuredClone(ALBUM), { ...structuredClone(FESTA), id: 'projeto-recriado' }]);
    expect(await vePagina(acesso)).toBe(false);
  });

  it('cancelar e liberar gravam só no D1 (nenhuma escrita no KV) e valem na hora', async () => {
    const a = await entra({ nome: 'Fulana de Tal Exemplo' });
    const pessoa = /** @type {any} */ (db.sqlite.prepare('SELECT id FROM acesso_pessoa').get()).id;
    expect((await pede(`${DOMINIO}/api/acesso/cancelar`, { cookie: DONO, json: { slug: FESTA.slug, pessoa } })).status).toBe(200);
    expect(await vePagina(a.acesso)).toBe(false);
    expect(await env.FOTOS.get(`acesso-cancelados:${FESTA.slug}`)).toBeNull();
  });

  it('o D1 fora: quem tem o cookie não entra (falha fechada), em vez de passar sem a lista', async () => {
    const { acesso } = await entra();
    esqueceCancelados();
    const real = env.CONSENT_DB;
    env.CONSENT_DB = { prepare() { throw new Error('D1 fora'); }, batch() { throw new Error('D1 fora'); } };
    expect(await vePagina(acesso)).toBe(false);
    env.CONSENT_DB = real;
    esqueceCancelados();
    expect(await vePagina(acesso)).toBe(true);
  });

  it('a senha de prévia esquecida no projeto não abre a festa (foto, busca, galeria)', async () => {
    const { aplicaSenhaPrevia } = await import('../src/index.js');
    const festa = structuredClone(FESTA);
    expect(await aplicaSenhaPrevia({ previaSenhaNova: 'senha-da-previa-2026' }, festa)).toBe('');
    await saveEvents(env, [structuredClone(ALBUM), festa]);
    const r = await pede(`${SITE}/api/previa`, { json: { slug: FESTA.slug, senha: 'senha-da-previa-2026' } });
    const previa = (r.headers.get('Set-Cookie') || '').split(';')[0];
    expect(previa).toMatch(new RegExp(`^previa_${FESTA.slug}=`));
    // O Google responde à foto: o 404 tem de vir da regra, não de uma foto que falta.
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
      const u = new URL(typeof i === 'string' ? i : i.url);
      if (u.host === 'lh3.googleusercontent.com') return new Response('IMG', { headers: { 'Content-Type': 'image/webp' } });
      return new Response('{}', { status: 404 });
    }));
    const ID = 'FOTO_DA_FESTA_001';
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, FESTA.slug, [ID]));
    expect((await pede(`${DOMINIO}${foto}`, { cookie: previa })).status).toBe(404);
    // O mesmo endereço, com a editora (que entra), sai: a foto existe.
    expect((await pede(`${DOMINIO}${foto}`, { cookie: DONO })).status).toBe(200);
    expect(await vePagina(previa)).toBe(false);
  });
});

describe('revisão: decidir, a página e os nomes', () => {
  it('recusar ao mesmo tempo em que o outro aprova: 409, não "recusado"', async () => {
    await pedir();
    const [p] = pedidos();
    const real = env.CONSENT_DB;
    // A corrida: entre a leitura e a escrita da recusa, a aprovação do outro grava.
    env.CONSENT_DB = new Proxy(real, {
      get(alvo, k) {
        if (k !== 'prepare') return typeof alvo[k] === 'function' ? alvo[k].bind(alvo) : alvo[k];
        return (/** @type {string} */ sql) => {
          if (sql.startsWith("UPDATE acesso_pedido SET status = 'recusado'")) db.sqlite.prepare("UPDATE acesso_pedido SET status = 'aprovado'").run();
          return alvo.prepare(sql);
        };
      },
    });
    const r = await decide(p.id, 'recusar');
    env.CONSENT_DB = real;
    expect(r.status).toBe(409);
  });

  it('a página dos pedidos mostra todos (até o teto do formulário), não só 200', async () => {
    const ins = db.sqlite.prepare("INSERT INTO acesso_pedido (id, slug, nome, status, criado_em) VALUES (?, ?, ?, 'pendente', ?)");
    for (let i = 0; i < 260; i++) ins.run(i.toString(16).padStart(16, '0'), FESTA.slug, `Pessoa Numero ${i}`, new Date(Date.now() + i).toISOString());
    const painel = await (await pede(`${DOMINIO}/api/acesso/painel?slug=${FESTA.slug}`, { cookie: DONO })).json();
    expect(painel.pendentes).toHaveLength(260);
    expect(painel.pendentes[0]).toMatchObject({ podeProcurar: true });
  });

  it('a inicial do nome do meio vale pelo nome, nos dois sentidos; o apóstrofo sem apóstrofo segue valendo', () => {
    expect(nomeConfere('Ana Souza', 'Ana M. Souza')).toBe(true);
    expect(nomeConfere('Ana Maria Souza', 'Ana M. Souza')).toBe(true);
    expect(nomeConfere('Ana M. Souza', 'Ana Maria Souza')).toBe(true);
    expect(nomeConfere('Joana D Ippolito', "Joana D'Ippolito")).toBe(true);
    expect(nomeConfere('Ana Souza', 'Bruna Souza')).toBe(false);
  });

  it('a lista colada de uma planilha: colunas por tabulação e número com espaço', () => {
    expect(normalizaLista('1\tAna Souza\n2\tBruno Lima\n3 Carla Dias\n04 - Davi Reis\n5. Eva Melo\nFelipe Rocha\t3ºA\nGabi\tNunes'))
      .toEqual(['Ana Souza', 'Bruno Lima', 'Carla Dias', 'Davi Reis', 'Eva Melo', 'Felipe Rocha', 'Gabi Nunes']);
    // Duas colunas de nome (a segunda pode ser o responsável): só a primeira.
    expect(normalizaLista('Ana Souza\tMaria Souza')).toEqual(['Ana Souza']);
  });
});

describe('as fotos do rosto no R2 nunca ficam para trás', () => {
  const liberado = async () => {
    await pedir();
    const [p] = pedidos();
    db.sqlite.prepare("UPDATE acesso_pedido SET status = 'aprovado', auto = 1, decidido_em = ? WHERE id = ?").run(new Date().toISOString(), p.id);
    return p.id;
  };

  it('apagar o projeto apaga também os quadros de quem entrou sozinho', async () => {
    await liberado();
    expect(selfies()).toHaveLength(3);
    await apagaAcessoDoProjeto(env, FESTA.slug);
    expect(selfies()).toEqual([]);
    expect(pedidos()).toEqual([]);
  });

  it('o R2 recusou o delete: fica registrado, e a varredura apaga depois do prazo', async () => {
    await pedir();
    const [p] = pedidos();
    const apagar = r2.delete;
    r2.delete = async () => { throw new Error('R2 fora'); };
    expect((await decide(p.id, 'recusar')).status).toBe(200);
    r2.delete = apagar;
    expect(selfies()).toHaveLength(3);
    expect(degradedHealth().map(d => d.label)).toContain('acesso: uma foto do rosto não saiu do R2');
    // Dentro do prazo, nada sai (um pedido esperando não pode perder as fotos).
    await varreQuadrosDoAcesso(env, Date.now() + 5 * 86400_000);
    expect(selfies()).toHaveLength(3);
    await varreQuadrosDoAcesso(env, Date.now() + 8 * 86400_000);
    expect(selfies()).toEqual([]);
  });
});

describe('o prazo das fotos do rosto, no pior caso', () => {
  // O envio logo depois da passada diária: o caso em que a foto mais espera.
  for (const [nome, passada] of /** @type {const} */ ([['a poda dos pedidos', podaPedidos], ['a varredura do R2', varreQuadrosDoAcesso]])) {
    it(`${nome} apaga antes de a foto completar 7 dias`, async () => {
      await pedir();
      const enviado = Date.now();
      let dia = 0;
      // Passadas de 24 h em 24 h, a primeira um minuto antes do envio.
      while (selfies().length && dia < 10) await passada(env, enviado - 60_000 + ++dia * 86400_000);
      expect(dia * 86400_000 - 60_000).toBeLessThanOrEqual(7 * 86400_000);
    });
  }
});

describe('o limite de aparelhos vale com aprovações ao mesmo tempo', () => {
  it('três pedidos do mesmo nome aprovados juntos: uma pessoa, dois aparelhos', async () => {
    await pedir(); await pedir(); await pedir();
    const respostas = await Promise.all(pedidos().map(p => decide(p.id, 'aprovar')));
    expect(respostas.map(r => r.status).sort()).toEqual([200, 200, 409]);
    const conta = (/** @type {string} */ t) => /** @type {any} */ (db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get()).n;
    expect(conta('acesso_pessoa')).toBe(1);
    expect(conta('acesso_aparelho')).toBe(2);
    // O recusado pelo limite segue esperando, com as fotos.
    expect(pedidos().filter(p => p.status === 'pendente')).toHaveLength(1);
    expect(selfies()).toHaveLength(3);
  });
});

describe('trocar o endereço leva junto o que há do acesso', () => {
  it('um projeto que já teve aprovação: depois de trocar e apagar, não sobra nome nem foto', async () => {
    const projeto = { id: '9', slug: 'projeto-antigo', title: 'Projeto', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/PASTA_QUALQUER_01', visible: true };
    await saveEvents(env, [structuredClone(ALBUM), projeto]);
    db.sqlite.prepare("INSERT INTO acesso_pessoa (id, slug, nome, chave, criada_em) VALUES ('p1', 'projeto-antigo', 'Fulana de Tal', 'fulana de tal', '2026-12-01')").run();
    await r2.put('acesso/projeto-antigo/0123456789abcdef.jpg', 'quadro');
    const put = await pede(`${SITE}/api/events/9`, { metodo: 'PUT', cookie: DONO, json: { slug: 'projeto-novo' } });
    expect(put.status).toBe(200);
    const slugs = () => /** @type {any[]} */ (db.sqlite.prepare('SELECT slug FROM acesso_pessoa').all()).map(x => x.slug);
    expect(slugs()).toEqual(['projeto-novo']);
    expect(selfies()).toEqual(['acesso/projeto-novo/0123456789abcdef.jpg']);
    expect((await pede(`${SITE}/api/events/9`, { metodo: 'DELETE', cookie: DONO })).status).toBe(200);
    expect(slugs()).toEqual([]);
    expect(selfies()).toEqual([]);
  });
});

// Os casos acima limpam o cache à mão ou só olham o resultado final: aqui o
// cache está quente (a pessoa acabou de abrir a página), como em produção.
describe('revisão: na hora, só no D1', () => {
  it('cancelar e liberar valem com o cache quente, sem escrever no KV', async () => {
    const um = await entra({ nome: 'Fulana de Tal Exemplo' });
    const dois = await entra({ nome: 'Beltrano de Tal Exemplo' });
    expect(await vePagina(um.acesso)).toBe(true);
    expect(await vePagina(dois.acesso)).toBe(true);
    const put = vi.spyOn(env.FOTOS, 'put');
    const aparelho = decodeURIComponent(um.acesso.split('=')[1]).split('.')[1];
    expect((await pede(`${DOMINIO}/api/acesso/liberar`, { cookie: DONO, json: { slug: FESTA.slug, aparelho } })).status).toBe(200);
    expect(await vePagina(um.acesso)).toBe(false);
    const pessoa = decodeURIComponent(dois.acesso.split('=')[1]).split('.')[0];
    expect((await pede(`${DOMINIO}/api/acesso/cancelar`, { cookie: DONO, json: { slug: FESTA.slug, pessoa } })).status).toBe(200);
    expect(await vePagina(dois.acesso)).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });

  it('"fechar todos" também marca pessoas e aparelhos como cancelados no D1', async () => {
    await entra();
    expect((await pede(`${DOMINIO}/api/acesso/fechar-todos`, { cookie: DONO, json: { slug: FESTA.slug, confirma: 'FECHAR' } })).status).toBe(200);
    for (const [tabela, campo] of [['acesso_pessoa', 'cancelada_em'], ['acesso_aparelho', 'cancelado_em']]) {
      expect(/** @type {any} */ (db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${tabela} WHERE ${campo} = ''`).get()).n, tabela).toBe(0);
    }
  });

  // O pedido vai completo (nonce e aceite), para que só a regra da festa o recuse.
  it('o link do Drive da festa não sai, nem para um pedido completo', async () => {
    const pedeLink = async (/** @type {string} */ slug) => pede(`${SITE}/api/drive-link`, {
      json: { slug, turnstileToken: 'tok', consent: true, driveNonce: await mintDriveNonce(env, slug) },
    });
    expect((await pedeLink(ALBUM.slug)).status).toBe(200);
    const r = await pedeLink(FESTA.slug);
    expect(r.status).toBe(403);
    expect(await r.text()).not.toContain('PASTA_DA_FESTA_1');
  });
});
