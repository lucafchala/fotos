// Controle de acesso por projeto (#136) e validade da galeria (#441). O que
// estes testes prendem:
//  1. sem método ligado, o projeto é o de sempre (legado intacto), e o evento
//     só para aprovados (Entre Nós) ignora o controle;
//  2. senha: guardada só como hash, certa entra (cookie por projeto, HttpOnly,
//     Secure, Lax, 30 dias), errada e o limite só contam as erradas;
//  3. código por e-mail: só a lista recebe; a resposta é a MESMA para quem está
//     e para quem não está; código errado, expirado, limite de tentativas,
//     limite por endereço, teto do dia; sair da lista derruba a entrada;
//  4. aprovação genérica: o pedido do Entre Nós em qualquer projeto;
//  5. combinados: a tela mostra só o que está ligado e QUALQUER método entra;
//  6. o portão vale para a página, a galeria, as fotos, os downloads, o link do
//     Drive e as buscas; o dono sempre passa;
//  7. a validade: aviso nos últimos 14 dias, depois da data só o dono vê, nada
//     é apagado e mudar a data reabre.
import { confereNonceDaPagina } from './helpers/nonce.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { mintDriveNonce, mintFormToken, podeVerGaleria, portaoDoProjeto, aplicaControle, sanitizeRestoredEvent } from '../src/index.js';
import { saveEvents, getEvents } from '../src/projetos.js';
import { esqueceCancelados, nomeDoCookie } from '../src/acesso.js';
import {
  normalizaListaDeEmails, emailNaLista, chaveDoEmail, validadeDaGaleria, dataCurta, normalizaDisponivelAte, controleLigado, metodosDoControle,
  gravaListaDeEmails,
} from '../src/controle.js';
import { assinadorDeFotos, urlFoto } from '../src/foto-rota.js';
import { EMAIL_CODE_DAILY_CAP, ENTRADA_CODE_DAILY_CAP, EMAIL_TETO_DIA, EMAIL_RESERVA_ALERTAS } from '../src/config.js';
import { checkRateLimit } from '../src/limites.js';
import { cotaDeEmail } from '../src/email.js';
import { dashboardHTML } from './helpers/painel-inline.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { r2Falso } from './helpers/r2.js';

const TOKEN_DONO = 'd'.repeat(64);
const SEGREDO = 's'.repeat(48);
const SITE = 'https://fotos.lucafchala.com';
const SENHA = 'girassol-2026';
const SELFIE = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(600, 7)]).toString('base64');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const DONO = `__Host-session=${TOKEN_DONO}`;
const PROJ = {
  id: 'p1', slug: 'casamento-ana', title: 'Casamento da Ana', accessType: 'public', visible: true, comingSoon: false,
  driveUrl: 'https://drive.google.com/drive/folders/PASTA_DO_CASAMENTO_1',
};
const OUTRO = { ...PROJ, id: 'p2', slug: 'aniversario-beto', title: 'Aniversário do Beto', driveUrl: 'https://drive.google.com/drive/folders/PASTA_DO_ANIVERSARIO' };
const FESTA = {
  id: 'f1', slug: 'festa-de-teste', title: 'Festa de formatura', accessType: 'aprovacao', albumPai: 'entrenos2026', galeriaCapitulos: true, galeriaAbertura: 'Só a turma.',
  driveUrl: 'https://drive.google.com/drive/folders/PASTA_DA_FESTA_1', visible: true, comingSoon: false, aparelhosPorPessoa: 2,
};
const ALBUM = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true, galeriaAbertura: 'Oi, turma.',
  driveUrl: 'https://drive.google.com/drive/folders/RAIZ_DO_ALBUM_01', visible: true, comingSoon: false,
};

function fakeKV(/** @type {Record<string, string>} */ inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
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
/** @type {{ para: string, assunto: string, html: string }[]} */
let emails;
let turnstileOk = true;
let ipSeq = 0;
const esperas = /** @type {Promise<any>[]} */ ([]);
const ctx = { waitUntil(/** @type {Promise<any>} */ p) { esperas.push(p); }, passThroughOnException() {} };
const ip = () => `198.51.100.${(++ipSeq % 250) + 1}`;
/** Espera o que roda depois da resposta (o e-mail do código). */
const assenta = async () => { await Promise.all(esperas.splice(0)); };

/** Um projeto com o controle ligado: a senha entra pelo caminho de verdade (hash). @param {Record<string, any>} [extra] */
async function projeto(extra = {}) {
  const ev = { ...PROJ, ...extra };
  if (extra.senha) {
    delete ev.senha;
    expect(await aplicaControle({ controleSenhaNova: extra.senha }, ev, null)).toBe('');
  }
  return ev;
}

beforeEach(async () => {
  esqueceCancelados();
  emails = [];
  turnstileOk = true;
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i, /** @type {any} */ init) => {
    const u = new URL(typeof i === 'string' ? i : i.url);
    if (u.host === 'challenges.cloudflare.com') return Response.json({ success: turnstileOk });
    if (u.host === 'api.resend.com') {
      const corpo = JSON.parse(String(init?.body || '{}'));
      emails.push({ para: String(corpo.to?.[0] || ''), assunto: String(corpo.subject || ''), html: String(corpo.html || '') });
      return Response.json({ id: 'x' });
    }
    if (u.host === 'lh3.googleusercontent.com') return new Response('IMG', { headers: { 'Content-Type': 'image/webp' } });
    return new Response('{}', { status: 404 });
  }));
  db = d1Sqlite();
  env = withDurableObjects({
    FOTOS: fakeKV({ [`admin_session:${TOKEN_DONO}`]: JSON.stringify({ createdAt: Date.now() }) }),
    TURNSTILE_SECRET_KEY: 'ts-secret',
    SIGNING_SECRET: SEGREDO,
    RESEND_API_KEY: 're_teste',
    CONSENT_DB: db,
    FOTOS_R2: r2Falso(),
  });
  await saveEvents(env, [structuredClone(PROJ), structuredClone(OUTRO)]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

/** @param {any[]} eventos */
const grava = async eventos => { await saveEvents(env, eventos); };
/** @param {string} url @param {{ cookie?: string, metodo?: string, json?: any, ip?: string }} [o] */
async function pede(url, o = {}) {
  /** @type {Record<string, string>} */
  const headers = { 'CF-Connecting-IP': o.ip || ip(), 'User-Agent': UA };
  if (o.cookie) headers.Cookie = o.cookie;
  if (o.json) headers['Content-Type'] = 'application/json';
  return worker.fetch(new Request(url, { method: o.metodo || (o.json ? 'POST' : 'GET'), headers, body: o.json ? JSON.stringify(o.json) : undefined, redirect: 'manual' }), env, ctx);
}
const cookieDe = (/** @type {Response} */ r, /** @type {string} */ nome) => {
  const linha = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('Set-Cookie') || '']).find(c => c.startsWith(`${nome}=`));
  return linha ? linha.split(';')[0] : '';
};
const linhaDoCookie = (/** @type {Response} */ r, /** @type {string} */ nome) => (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('Set-Cookie') || '']).find(c => c.startsWith(`${nome}=`)) || '';

/** O corpo que a página manda na senha. @param {Record<string, any>} [extra] @param {string} [slug] */
async function corpoDaEntrada(extra = {}, slug = PROJ.slug) {
  return { slug, form_token: await mintFormToken(env, `entrada:${slug}`, { preAged: true }), turnstileToken: 'tok', company_website: '', ...extra };
}
const entraPorSenha = async (/** @type {string} */ senha, /** @type {{ ip?: string, slug?: string, cookie?: string }} */ o = {}) =>
  pede(`${SITE}/api/entrada/senha`, { ip: o.ip, cookie: o.cookie, json: await corpoDaEntrada({ senha }, o.slug) });
const pedeCodigo = async (/** @type {string} */ email, /** @type {{ ip?: string, extra?: Record<string, any> }} */ o = {}) =>
  pede(`${SITE}/api/entrada/codigo`, { ip: o.ip, json: await corpoDaEntrada({ email, ...(o.extra || {}) }) });
const confirma = (/** @type {Record<string, any>} */ j, /** @type {string} */ ipDe = ip()) => pede(`${SITE}/api/entrada/confirmar`, { ip: ipDe, json: { slug: PROJ.slug, ...j } });
/** O código que o Resend recebeu. */
const codigoDoEmail = () => (/^(\d{6}) é o seu código/.exec(emails.at(-1)?.assunto || '') || [])[1] || '';

/** A galeria/página abre mesmo (não é a tela de entrada nem a de encerrada)? @param {string} caminho @param {string} cookie */
async function abre(caminho, cookie = '') {
  const r = await pede(`${SITE}${caminho}`, { cookie });
  const corpo = await r.text();
  return { status: r.status, entrada: corpo.includes('id="en"'), encerrada: corpo.includes('Esta galeria ficou disponível'), corpo };
}

describe('a tela de entrada', () => {
  it('os scripts dela levam o nonce do cabeçalho', async () => {
    await grava([{ ...PROJ, controleEmail: true }, OUTRO]);
    await confereNonceDaPagina(await pede(`${SITE}/${PROJ.slug}`));
  });
});

// Num celular emprestado, o projeto ficava aberto ali até o cookie vencer (6.33.0, #533).
describe('"Sair deste aparelho"', () => {
  const sai = (/** @type {string} */ cookie, slug = PROJ.slug, origem = 'same-origin') => worker.fetch(new Request(`${SITE}/api/acesso/sair`, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ slug }).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': ip(), 'Sec-Fetch-Site': origem, ...(cookie ? { Cookie: cookie } : {}) },
  }), env, ctx);
  const porSenha = async () => {
    await grava([await projeto({ senha: SENHA }), OUTRO]);
    return cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
  };

  it('quem entrou vê a saída na página do projeto e na galeria; quem não entrou, o dono e o projeto aberto, não', async () => {
    const cookie = await porSenha();
    for (const caminho of [`/${PROJ.slug}`, `/galeria/${PROJ.slug}`]) {
      const r = await pede(`${SITE}${caminho}`, { cookie });
      const corpo = await r.text();
      expect(corpo, caminho).toContain('<summary>Sair deste aparelho</summary>');
      expect(corpo, caminho).toContain('Para voltar, use a senha de novo.');
      expect(corpo, caminho).toContain(`<form method="post" action="/api/acesso/sair"><input type="hidden" name="slug" value="${PROJ.slug}">`);
      expect(r.headers.get('Cache-Control'), caminho).toMatch(/private|no-store/);
      for (const outro of ['', DONO, `${DONO}; ${cookie}`]) expect((await abre(caminho, outro)).corpo, caminho + outro).not.toContain('Sair deste aparelho');
    }
    expect((await abre(`/${OUTRO.slug}`, cookie)).corpo).not.toContain('Sair deste aparelho');
  });

  it('sair apaga os cookies e o que ficou no navegador, e a tela de entrada diz', async () => {
    const cookie = await porSenha();
    const r = await sai(cookie);
    // 200, e não 303: o Safari ignora a ordem de limpar num redirecionamento.
    expect(r.status).toBe(200);
    expect(await r.text()).toContain(`<a id="segue" href="/galeria/${PROJ.slug}?saiu=1">`);
    expect(r.headers.get('Clear-Site-Data')).toBe('"storage"');
    for (const nome of ['ctrl', 'acesso', 'pedido']) expect(linhaDoCookie(r, `${nome}_${PROJ.slug}`), nome).toMatch(/=; Path=\/; Max-Age=0; HttpOnly; Secure; SameSite=Lax$/);
    const depois = await abre(`/galeria/${PROJ.slug}?saiu=1`);
    expect(depois.entrada).toBe(true);
    expect(depois.corpo).toContain('<p class="ac-aviso" role="status">Você saiu deste aparelho.</p>');
    expect((await abre(`/galeria/${PROJ.slug}`)).corpo).not.toContain('Você saiu');
  });

  it('por código de e-mail, a volta é outro código', async () => {
    await grava([{ ...PROJ, controleEmail: true }, OUTRO]);
    await gravaListaDeEmails(db, PROJ.slug, [{ k: 'e:ana@example.com', t: 'ana@example.com' }]);
    const { token } = await (await pedeCodigo('ana@example.com')).json();
    await assenta();
    const cookie = cookieDe(await confirma({ email: 'ana@example.com', code: codigoDoEmail(), token }), `ctrl_${PROJ.slug}`);
    expect((await abre(`/galeria/${PROJ.slug}`, cookie)).corpo).toContain('Para voltar, peça outro código.');
  });

  it('de outro site, 403; num projeto aberto ou que não existe, 404: ninguém é posto para fora por um link', async () => {
    const cookie = await porSenha();
    expect((await sai(cookie, PROJ.slug, 'cross-site')).status).toBe(403);
    for (const slug of [OUTRO.slug, 'nao-existe', '../x', '']) expect((await sai(cookie, slug)).status, slug).toBe(404);
    expect((await pede(`${SITE}/api/acesso/sair`, { cookie })).headers.get('Clear-Site-Data')).toBeNull();
  });

  it('nos últimos dias da validade, a faixa é uma só, com o prazo e a saída', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-10T15:00:00Z'), toFake: ['Date'] });
    const p = await projeto({ senha: SENHA });
    await grava([{ ...p, disponivelAte: '2026-12-20T13:00:00.000Z' }, OUTRO]);
    const cookie = cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
    const { corpo } = await abre(`/galeria/${PROJ.slug}`, cookie);
    expect(corpo.match(/<div class="vd-aviso"/g)).toHaveLength(1);
    expect(corpo).toMatch(/<div class="vd-aviso"><span>Disponível até 20\/12<\/span><details><summary>Sair deste aparelho/);
  });
});

describe('sem método ligado: o projeto é o de sempre', () => {
  it('a página abre, o portão deixa passar e nada de entrada', async () => {
    const r = await abre(`/${PROJ.slug}`);
    expect(r.status).toBe(200);
    expect(r.entrada).toBe(false);
    expect(r.corpo).toContain('Casamento da Ana');
    expect(await portaoDoProjeto(new Request(SITE), env, PROJ)).toBe('ok');
    expect(controleLigado(PROJ)).toBe(false);
  });

  it('a foto de álbum público sai com cache público, como sempre', async () => {
    const ID = 'FOTO_DO_CASAMENTO_01';
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, PROJ.slug, [ID]));
    const r = await pede(`${SITE}${foto}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).not.toMatch(/^private/);
  });

  it('o evento só para aprovados ignora o controle (o Entre Nós segue como é)', async () => {
    const festa = { ...FESTA, controleSenha: 'pbkdf2:100000:' + 'a'.repeat(32) + ':' + 'b'.repeat(64), controleEmail: true, controleAprovacao: true };
    expect(controleLigado(festa)).toBe(false);
    expect(metodosDoControle(festa)).toEqual({ senha: false, email: false, aprovacao: false });
    await grava([ALBUM, festa]);
    expect(await portaoDoProjeto(new Request(SITE), env, festa)).toBe('ok');
    // O cadeado da festa segue sendo o do Entre Nós (câmera, "Só para a turma").
    const r = await pede(`https://entrenos2026.com/${FESTA.slug}`);
    expect([200, 303, 302]).toContain(r.status);
  });
});

describe('a senha', () => {
  it('fica só como hash (PBKDF2), nunca em texto', async () => {
    const ev = await projeto({ controleSenha: undefined, senha: SENHA });
    expect(ev.controleSenha).toMatch(/^pbkdf2:100000:[a-f0-9]{32}:[a-f0-9]{64}$/);
    expect(JSON.stringify(ev)).not.toContain(SENHA);
    expect(await aplicaControle({ controleSenhaNova: '123' }, { ...PROJ }, null)).toMatch(/6 a 100/);
    const tira = { ...ev };
    await aplicaControle({ controleSenhaRemover: true }, tira, ev);
    expect(tira.controleSenha).toBe('');
    const mantem = { ...ev };
    await aplicaControle({ controleSenhaNova: '' }, mantem, ev);
    expect(mantem.controleSenha).toBe(ev.controleSenha);
  });

  it('a certa entra: cookie do projeto (HttpOnly, Secure, Lax, 30 dias) que abre a página; sem ele, a entrada', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA }), OUTRO]);
    const sem = await abre(`/${PROJ.slug}`);
    expect(sem.entrada).toBe(true);
    expect(sem.corpo).toContain('id="en-senha-form"');
    expect(sem.corpo).not.toContain('id="en-email-form"');
    expect(sem.corpo).not.toContain('id="en-aprovacao"');
    expect(sem.corpo).not.toContain('pbkdf2');
    expect(sem.corpo).not.toContain('PASTA_DO_CASAMENTO_1');
    const r = await entraPorSenha(SENHA);
    expect(r.status).toBe(200);
    const linha = linhaDoCookie(r, `ctrl_${PROJ.slug}`);
    expect(linha).toMatch(/HttpOnly/);
    expect(linha).toMatch(/Secure/);
    expect(linha).toMatch(/SameSite=Lax/);
    expect(linha).toMatch(/Max-Age=2592000(;|$)/);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const cookie = cookieDe(r, `ctrl_${PROJ.slug}`);
    const com = await abre(`/${PROJ.slug}`, cookie);
    expect(com.status).toBe(200);
    expect(com.entrada).toBe(false);
    // O cookie é DESTE projeto: no outro, nada.
    expect((await abre(`/${OUTRO.slug}`, cookie)).entrada).toBe(false); // o outro não tem controle
    await grava([await projeto({ controleSenha: undefined, senha: SENHA }), { ...OUTRO, controleSenha: (await projeto({ controleSenha: undefined, senha: SENHA })).controleSenha }]);
    expect((await abre(`/${OUTRO.slug}`, cookie)).entrada).toBe(true);
  });

  it('a duração do cookie é a configurada', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA, controleDias: 7 })]);
    const r = await entraPorSenha(SENHA);
    expect(linhaDoCookie(r, `ctrl_${PROJ.slug}`)).toMatch(/Max-Age=604800(;|$)/);
  });

  it('errada: 403 sem cookie, e a mensagem não diz mais nada', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA })]);
    const r = await entraPorSenha('senha-errada');
    expect(r.status).toBe(403);
    expect(cookieDe(r, `ctrl_${PROJ.slug}`)).toBe('');
    expect((await r.json()).error).toBe('Senha incorreta.');
  });

  it('só a ERRADA gasta o limite: 10 erradas travam o aparelho, não o resto do Wi-Fi', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA })]);
    const wifi = '203.0.113.50';
    for (let i = 0; i < 30; i++) expect((await entraPorSenha(SENHA, { ip: wifi })).status).toBe(200);
    let cookie = '';
    for (let i = 0; i < 10; i++) {
      const r = await entraPorSenha('errada-' + i, { ip: wifi, cookie });
      expect(r.status).toBe(403);
      cookie = cookieDe(r, 'entrada_ap');
    }
    // Travado por erros, nem a certa passa NESTE aparelho (como a senha da prévia).
    expect((await entraPorSenha(SENHA, { ip: wifi, cookie })).status).toBe(429);
    // O colega do mesmo Wi-Fi, com a senha certa, entra.
    expect((await entraPorSenha(SENHA, { ip: wifi })).status).toBe(200);
  });

  it('sem guardar o cookie, o limite por IP (60/h) é o que segura', async () => {
    // Relógio parado: a janela é de hora cheia, e 60 pedidos na virada caíam em duas.
    vi.useFakeTimers({ toFake: ['Date'] });
    await grava([await projeto({ controleSenha: undefined, senha: SENHA })]);
    const ip60 = '203.0.113.60';
    for (let i = 0; i < 60; i++) expect((await entraPorSenha('errada-' + i, { ip: ip60 })).status).toBe(403);
    expect((await entraPorSenha('errada-61', { ip: ip60 })).status).toBe(429);
    expect((await entraPorSenha(SENHA, { ip: ip60 })).status).toBe(429);
  });

  it('isca, token do formulário e Turnstile são conferidos', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA })]);
    const isca = await pede(`${SITE}/api/entrada/senha`, { json: await corpoDaEntrada({ senha: SENHA, company_website: 'x' }) });
    expect(isca.status).toBe(403);
    expect(cookieDe(isca, `ctrl_${PROJ.slug}`)).toBe('');
    const semToken = await pede(`${SITE}/api/entrada/senha`, { json: { slug: PROJ.slug, senha: SENHA, turnstileToken: 'tok', company_website: '' } });
    expect(semToken.status).toBe(400);
    turnstileOk = false;
    const semTs = await entraPorSenha(SENHA);
    expect(semTs.status).toBe(403);
    expect(cookieDe(semTs, `ctrl_${PROJ.slug}`)).toBe('');
  });

  it('trocar a senha derruba quem entrou pela antiga; tirar também', async () => {
    const ev = await projeto({ controleSenha: undefined, senha: SENHA });
    await grava([ev]);
    const cookie = cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(false);
    const nova = { ...ev };
    await aplicaControle({ controleSenhaNova: 'outra-senha-2027' }, nova, ev);
    await grava([nova]);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(true);
  });

  it('"Encerrar as entradas" derruba os cookies; só o dono pode', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA })]);
    const cookie = cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
    expect((await pede(`${SITE}/api/controle/encerrar`, { json: { slug: PROJ.slug } })).status).toBe(401);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(false);
    expect((await pede(`${SITE}/api/controle/encerrar`, { cookie: DONO, json: { slug: PROJ.slug } })).status).toBe(200);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(true);
  });
});

describe('o código por e-mail', () => {
  const comLista = async (/** @type {string} */ lista = 'ana@escola.com.br\n@empresa.com.br\nB.eto@gmail.com', extra = {}) => {
    await grava([{ ...PROJ, controleEmail: true, ...extra }, OUTRO]);
    const l = normalizaListaDeEmails(lista);
    if (!l.ok) throw new Error(l.erro);
    await db.prepare('INSERT INTO controle_email (slug, entradas, atualizado_em) VALUES (?, ?, ?)').bind(PROJ.slug, JSON.stringify(l.entradas), 'x').run();
  };

  it('quem está na lista recebe um código de 6 números e entra com ele', async () => {
    await comLista();
    const r = await pedeCodigo('ana@escola.com.br');
    expect(r.status).toBe(200);
    const { token, ttl } = await r.json();
    expect(ttl).toBe(600);
    await assenta();
    expect(emails).toHaveLength(1);
    expect(emails[0].para).toBe('ana@escola.com.br');
    const code = codigoDoEmail();
    expect(code).toMatch(/^\d{6}$/);
    expect(token).not.toContain(code);
    expect(emails[0].html).toContain('10 minutos');
    const c = await confirma({ email: 'ana@escola.com.br', code, token });
    expect(c.status).toBe(200);
    const linha = linhaDoCookie(c, `ctrl_${PROJ.slug}`);
    expect(linha).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(linha).toMatch(/Max-Age=2592000/);
    expect((await abre(`/${PROJ.slug}`, cookieDe(c, `ctrl_${PROJ.slug}`))).entrada).toBe(false);
  });

  it('o domínio inteiro vale; os pontos do Gmail contam como um endereço só; maiúsculas não importam', async () => {
    await comLista();
    for (const e of ['carlos@empresa.com.br', 'beto@gmail.com', 'Ana@Escola.com.BR']) {
      const r = await pedeCodigo(e);
      expect(r.status, e).toBe(200);
    }
    await assenta();
    expect(emails.map(m => m.para)).toEqual(['carlos@empresa.com.br', 'beto@gmail.com', 'ana@escola.com.br']);
  });

  it('e-mail FORA da lista: a mesma resposta, nenhum e-mail, e o código não abre nada', async () => {
    await comLista();
    const dentro = await pedeCodigo('ana@escola.com.br');
    const fora = await pedeCodigo('intruso@outro.com');
    expect(fora.status).toBe(dentro.status);
    const a = await dentro.json();
    const b = await fora.json();
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
    expect(b.ttl).toBe(a.ttl);
    expect(b.token.length).toBe(a.token.length);
    await assenta();
    expect(emails.map(m => m.para)).toEqual(['ana@escola.com.br']);
    // Nem o código certo do dentro serve para o fora, e qualquer tentativa tem a mesma recusa.
    const code = codigoDoEmail();
    const c = await confirma({ email: 'intruso@outro.com', code, token: b.token });
    expect(c.status).toBe(403);
    expect((await c.json()).error).toMatch(/Código incorreto/);
    const errado = await confirma({ email: 'ana@escola.com.br', code: code === '000000' ? '111111' : '000000', token: a.token });
    expect(errado.status).toBe(403);
    expect((await errado.json()).error).toMatch(/Código incorreto/);
  });

  it('o limite por endereço (3/h) e a recusa do "+" valem igual para quem está e para quem não está na lista', async () => {
    await comLista();
    for (const e of ['ana@escola.com.br', 'intruso@outro.com']) {
      for (let i = 0; i < 3; i++) expect((await pedeCodigo(e)).status, e).toBe(200);
      const r = await pedeCodigo(e);
      expect(r.status, e).toBe(429);
    }
    const mais = await pedeCodigo('ana+teste@escola.com.br');
    expect(mais.status).toBe(400);
    expect((await mais.json()).error).toMatch(/sem o "\+/);
  });

  it('o portão do Drive com o dia esgotado não fecha a entrada de quem está na lista', async () => {
    await comLista();
    for (let i = 0; i < EMAIL_CODE_DAILY_CAP; i++) await checkRateLimit(env, 'conta', 'drive-code-dia', EMAIL_CODE_DAILY_CAP, 86400);
    expect((await pedeCodigo('ana@escola.com.br')).status).toBe(200);
    await assenta();
    expect(emails).toHaveLength(1);
  });

  it('o teto do dia vale para todos (mesma recusa, listado ou não)', async () => {
    await comLista();
    for (let i = 0; i < ENTRADA_CODE_DAILY_CAP; i++) await checkRateLimit(env, 'conta', 'entrada-code-dia', ENTRADA_CODE_DAILY_CAP, 86400);
    for (const e of ['ana@escola.com.br', 'intruso@outro.com']) {
      const r = await pedeCodigo(e);
      expect(r.status, e).toBe(503);
    }
    await assenta();
    expect(emails).toHaveLength(0);
  });

  it('com o teto de e-mails do site gasto, o código da entrada não sai', async () => {
    await comLista();
    for (let i = 0; i < EMAIL_TETO_DIA; i++) await cotaDeEmail(env, 'alerta');
    await pedeCodigo('ana@escola.com.br');
    await assenta();
    expect(emails).toHaveLength(0);
  });

  it('código errado: 403; e só 5 tentativas por código', async () => {
    await comLista();
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    const certo = codigoDoEmail();
    const errado = certo === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) expect((await confirma({ email: 'ana@escola.com.br', code: errado, token })).status).toBe(403);
    const sexta = await confirma({ email: 'ana@escola.com.br', code: certo, token });
    expect(sexta.status).toBe(429);
    expect(cookieDe(sexta, `ctrl_${PROJ.slug}`)).toBe('');
    // Pedir outro código recomeça (o limite é do código).
    const { token: t2 } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    expect((await confirma({ email: 'ana@escola.com.br', code: codigoDoEmail(), token: t2 })).status).toBe(200);
  });

  it('código expirado (10 min): 410, mesmo com o código certo', async () => {
    await comLista();
    vi.useFakeTimers({ now: Date.parse('2026-12-10T15:00:00Z'), toFake: ['Date'] });
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    const code = codigoDoEmail();
    vi.setSystemTime(Date.parse('2026-12-10T15:11:00Z'));
    const r = await confirma({ email: 'ana@escola.com.br', code, token });
    expect(r.status).toBe(410);
    expect((await r.json()).error).toMatch(/expirou/);
    vi.setSystemTime(Date.parse('2026-12-10T15:09:00Z'));
    expect((await confirma({ email: 'ana@escola.com.br', code, token })).status).toBe(200);
  });

  it('o código de um e-mail não serve para outro, nem para outro projeto', async () => {
    await comLista('ana@escola.com.br\ncarlos@empresa.com.br');
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    const code = codigoDoEmail();
    expect((await confirma({ email: 'carlos@empresa.com.br', code, token })).status).toBe(403);
    expect((await pede(`${SITE}/api/entrada/confirmar`, { json: { slug: OUTRO.slug, email: 'ana@escola.com.br', code, token } })).status).toBe(403);
  });

  it('quem sai da lista entre pedir e digitar o código não entra', async () => {
    await comLista('ana@escola.com.br\ncarlos@empresa.com.br');
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    await db.prepare('UPDATE controle_email SET entradas = ? WHERE slug = ?').bind(JSON.stringify([{ k: 'e:carlos@empresa.com.br', t: '' }]), PROJ.slug).run();
    const r = await confirma({ email: 'ana@escola.com.br', code: codigoDoEmail(), token });
    expect(r.status).toBe(403);
    expect(cookieDe(r, `ctrl_${PROJ.slug}`)).toBe('');
  });

  // Por e-mail o escopo não leva hash de senha: só o slug e o id separam os projetos.
  it('o cookie de um projeto, renomeado para outro, não abre o outro', async () => {
    await comLista('ana@escola.com.br', {});
    await grava([{ ...PROJ, controleEmail: true }, { ...OUTRO, controleEmail: true }]);
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    const cookie = cookieDe(await confirma({ email: 'ana@escola.com.br', code: codigoDoEmail(), token }), `ctrl_${PROJ.slug}`);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(false);
    expect((await abre(`/${OUTRO.slug}`, cookie.replace(`ctrl_${PROJ.slug}`, `ctrl_${OUTRO.slug}`))).entrada).toBe(true);
  });

  it('sair da lista derruba a entrada; entrar numa lista nova não ressuscita o cookie antigo', async () => {
    await comLista('ana@escola.com.br\ncarlos@empresa.com.br');
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    const cookie = cookieDe(await confirma({ email: 'ana@escola.com.br', code: codigoDoEmail(), token }), `ctrl_${PROJ.slug}`);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(false);
    // O dono tira a Ana pelo painel (PUT do projeto com a lista nova).
    const id = PROJ.id;
    const put = await pede(`${SITE}/api/events/${id}`, { cookie: DONO, metodo: 'PUT', json: { controleEmails: 'carlos@empresa.com.br' } });
    expect(put.status).toBe(200);
    expect((await getEvents(env, true)).find(e => e.slug === PROJ.slug)?.controleGeracaoEmail).toBe(1);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(true);
  });

  it('sem Resend, o método não abre a porta: 503 e a página avisa', async () => {
    await comLista();
    delete env.RESEND_API_KEY;
    expect((await pedeCodigo('ana@escola.com.br')).status).toBe(503);
    expect((await abre(`/${PROJ.slug}`)).corpo).toContain('fora do ar');
  });

  it('a lista: provedor aberto, apelido, lixo e tamanho são recusados com a causa', () => {
    expect(normalizaListaDeEmails('@gmail.com')).toMatchObject({ ok: false });
    expect(normalizaListaDeEmails('hotmail.com')).toMatchObject({ ok: false });
    expect(normalizaListaDeEmails('ana+x@escola.com')).toMatchObject({ ok: false, erro: expect.stringMatching(/\+/) });
    expect(normalizaListaDeEmails('isso não é e-mail@')).toMatchObject({ ok: false });
    expect(normalizaListaDeEmails(Array.from({ length: 501 }, (_, i) => `p${i}@escola.com`).join('\n'))).toMatchObject({ ok: false });
    const ok = normalizaListaDeEmails('Ana@Escola.com, *@empresa.com.br; empresa.com.br\n\nana@escola.com');
    expect(ok).toMatchObject({ ok: true });
    expect(ok.ok && ok.entradas.map(e => e.k)).toEqual(['e:ana@escola.com', 'd:empresa.com.br']);
    expect(chaveDoEmail('a.b.c@googlemail.com')).toEqual({ ok: true, chave: 'abc@gmail.com', dominio: 'gmail.com' });
    expect(emailNaLista([{ k: 'd:empresa.com.br', t: '' }], 'x@sub.empresa.com.br')).toBe(false);
  });
});

describe('a aprovação (o pedido do Entre Nós em qualquer projeto)', () => {
  const pedir = async (/** @type {Record<string, any>} */ extra = {}) => {
    const desafio = 'virar-sorrir';
    return pede(`${SITE}/api/acesso/pedir`, {
      json: {
        slug: PROJ.slug, nome: 'Fulana de Tal Exemplo', recado: '', quadros: [SELFIE, SELFIE, SELFIE], desafio, aceite: true, busca: true,
        form_token: await mintFormToken(env, `acesso:${PROJ.slug}:${desafio}`, { preAged: true }), turnstileToken: 'tok', company_website: '', ...extra,
      },
    });
  };

  it('a tela leva ao pedido; o pedido, a aprovação do dono e o cookie de acesso (30 dias) abrem o projeto', async () => {
    await grava([{ ...PROJ, controleAprovacao: true }, OUTRO]);
    const entrada = await abre(`/${PROJ.slug}`);
    expect(entrada.entrada).toBe(true);
    expect(entrada.corpo).toContain('id="en-aprovacao"');
    expect(entrada.corpo).toContain('?entrar=pedido');
    const tela = await pede(`${SITE}/${PROJ.slug}?entrar=pedido`);
    const html = await tela.text();
    expect(html).toContain('id="ac-form"');
    expect(html).toContain('Acesso por aprovação');
    expect(html).not.toMatch(/class="selo">[^<]*<\/svg>Só para a turma/);
    expect(html).not.toContain('fotos da festa');
    expect(html).toContain('fotos deste projeto');
    expect(tela.headers.get('Permissions-Policy')).toMatch(/camera=\(self\)/);
    const r = await pedir();
    expect(r.status).toBe(200);
    const pedido = cookieDe(r, `pedido_${PROJ.slug}`);
    expect((await abre(`/${PROJ.slug}`, pedido)).corpo).toContain('Ver o meu pedido');
    const id = /** @type {any} */ (db.sqlite.prepare('SELECT id FROM acesso_pedido').get()).id;
    expect((await pede(`${SITE}/api/acesso/decidir`, { cookie: DONO, json: { slug: PROJ.slug, id, decisao: 'aprovar' } })).status).toBe(200);
    const volta = await pede(`${SITE}/${PROJ.slug}?entrar=pedido`, { cookie: pedido });
    expect(volta.status).toBe(303);
    const linha = linhaDoCookie(volta, nomeDoCookie(PROJ.slug));
    expect(linha).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(linha).toMatch(/Max-Age=2592000(;|$)/);
    const acesso = cookieDe(volta, nomeDoCookie(PROJ.slug));
    expect((await abre(`/${PROJ.slug}`, acesso)).entrada).toBe(false);
    expect((await abre(`/${PROJ.slug}`, '')).entrada).toBe(true);
    // O pedido ficou registrado com o texto do PROJETO, não o da festa.
    expect(/** @type {any} */ (db.sqlite.prepare('SELECT COUNT(*) AS n FROM acesso_pedido').get()).n).toBe(1);
  });

  it('a página de quem aprova abre para o dono; ligar só a aprovação não pede nada a quem não tem o método', async () => {
    await grava([{ ...PROJ, controleAprovacao: true }]);
    expect((await pede(`${SITE}/acesso/${PROJ.slug}`, { cookie: DONO })).status).toBe(200);
    expect((await pede(`${SITE}/acesso/${PROJ.slug}`)).status).toBe(302);
    await grava([structuredClone(PROJ)]);
    expect((await pede(`${SITE}/acesso/${PROJ.slug}`, { cookie: DONO })).status).toBe(404);
    expect((await pedir()).status).toBe(404);
  });

  it('o Entre Nós segue com o cookie de um ano', async () => {
    await grava([ALBUM, FESTA]);
    const { cookieDeAcesso } = await import('../src/acesso.js');
    expect(await cookieDeAcesso(SEGREDO, /** @type {any} */ (FESTA), { pessoa: 'a'.repeat(16), aparelho: 'b'.repeat(16) })).toMatch(/Max-Age=31536000(;|$)/);
  });
});

describe('os três métodos juntos: qualquer um entra', () => {
  it('a tela mostra os três, e senha, e-mail ou aprovação bastam', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA, controleEmail: true, controleAprovacao: true })]);
    await db.prepare('INSERT INTO controle_email (slug, entradas, atualizado_em) VALUES (?, ?, ?)').bind(PROJ.slug, JSON.stringify([{ k: 'e:ana@escola.com.br', t: 'ana@escola.com.br' }]), 'x').run();
    const t = await abre(`/${PROJ.slug}`);
    for (const id of ['en-senha-form', 'en-email-form', 'en-codigo-form', 'en-aprovacao']) expect(t.corpo, id).toContain(`id="${id}"`);
    expect(t.corpo).toContain('Qualquer uma serve');
    expect(t.corpo).toContain('company_website');
    expect(t.corpo).toContain('https://challenges.cloudflare.com/');
    // Senha.
    const s = await entraPorSenha(SENHA);
    expect((await abre(`/${PROJ.slug}`, cookieDe(s, `ctrl_${PROJ.slug}`))).entrada).toBe(false);
    // E-mail.
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    const e = await confirma({ email: 'ana@escola.com.br', code: codigoDoEmail(), token });
    expect((await abre(`/${PROJ.slug}`, cookieDe(e, `ctrl_${PROJ.slug}`))).entrada).toBe(false);
  });

  it('só a senha ligada: a tela não oferece o que não está ligado', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA })]);
    const t = (await abre(`/${PROJ.slug}`)).corpo;
    expect(t).toContain('id="en-senha-form"');
    for (const id of ['en-email', 'en-codigo-form', 'en-aprovacao']) expect(t, id).not.toContain(`id="${id}`);
  });

  it('desligar um método fecha o cookie dele (o do outro segue)', async () => {
    const ev = await projeto({ controleSenha: undefined, senha: SENHA, controleEmail: true });
    await grava([ev]);
    const cookie = cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(false);
    await grava([{ ...ev, controleSenha: '' }]);
    expect((await abre(`/${PROJ.slug}`, cookie)).entrada).toBe(true);
  });
});

describe('o portão vale em toda rota, e o dono sempre passa', () => {
  const ID = 'FOTO_DO_CASAMENTO_01';

  it('galeria, downloads, ajuda, buscas, foto e link do Drive: nada sai sem a entrada', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA, controleAprovacao: true }), OUTRO]);
    const g = await abre(`/galeria/${PROJ.slug}`);
    expect(g.entrada).toBe(true);
    expect(g.corpo).not.toContain('PASTA_DO_CASAMENTO_1');
    for (const caminho of [`/galeria/${PROJ.slug}/baixar/${ID}`, `/galeria/${PROJ.slug}/ajuda`, `/galeria/${PROJ.slug}/numeros`, `/api/galeria/${PROJ.slug}`, `/api/busca?slug=${PROJ.slug}&q=bolo`]) {
      const r = await pede(`${SITE}${caminho}`);
      expect([400, 404], caminho).toContain(r.status);
    }
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, PROJ.slug, [ID]));
    expect((await pede(`${SITE}${foto}`)).status).toBe(404);
    const drive = await pede(`${SITE}/api/drive-link`, { json: { slug: PROJ.slug, turnstileToken: 'tok', consent: true } });
    expect(drive.status).toBe(403);
    expect(await drive.text()).not.toContain('PASTA_DO_CASAMENTO_1');
    const codigo = await pede(`${SITE}/api/drive-code`, { json: { slug: PROJ.slug, email: 'a@b.com', driveNonce: 'x' } });
    expect(codigo.status).not.toBe(200);
  });

  it('com a entrada: a foto sai PRIVADA, o link do Drive passa pelo portão, a galeria não é mais a entrada', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA })]);
    const cookie = cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, PROJ.slug, [ID]));
    const r = await pede(`${SITE}${foto}`, { cookie });
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toMatch(/^private,/);
    expect((await abre(`/galeria/${PROJ.slug}`, cookie)).entrada).toBe(false);
    const req = new Request(`${SITE}/galeria/${PROJ.slug}`, { headers: { Cookie: cookie } });
    expect(await podeVerGaleria(req, env, PROJ.slug)).toBe(true);
    expect(await podeVerGaleria(new Request(`${SITE}/galeria/${PROJ.slug}`), env, PROJ.slug)).toBe(false);
    const drive = await pede(`${SITE}/api/drive-link`, { cookie, json: { slug: PROJ.slug, turnstileToken: 'tok', consent: true } });
    expect(await drive.text()).not.toContain('ainda não estão disponíveis');
  });

  it('o dono logado passa em tudo: página, galeria, foto, portão', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA, controleEmail: true, disponivelAte: '2020-01-01T00:00:00.000Z' })]);
    expect((await abre(`/${PROJ.slug}`, DONO)).status).toBe(200);
    expect((await abre(`/${PROJ.slug}`, DONO)).entrada).toBe(false);
    expect((await abre(`/${PROJ.slug}`, DONO)).encerrada).toBe(false);
    expect((await abre(`/galeria/${PROJ.slug}`, DONO)).entrada).toBe(false);
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, PROJ.slug, [ID]));
    expect((await pede(`${SITE}${foto}`, { cookie: DONO })).status).toBe(200);
    expect(await podeVerGaleria(new Request(SITE, { headers: { Cookie: DONO } }), env, PROJ.slug)).toBe(true);
  });

  it('o controle não vaza: o hash e a lista não aparecem em lugar público', async () => {
    await grava([await projeto({ controleSenha: undefined, senha: SENHA, controleEmail: true })]);
    for (const c of ['/api/recentes', '/', `/${PROJ.slug}`, '/sitemap.xml', '/sitemap-galerias.xml']) {
      const corpo = await (await pede(`${SITE}${c}`)).text();
      expect(corpo, c).not.toMatch(/pbkdf2|controleSenha/);
    }
    // Nem no sitemap: o projeto controlado não se indexa.
    expect(await (await pede(`${SITE}/sitemap.xml`)).text()).not.toContain(PROJ.slug);
    const r = await pede(`${SITE}/${PROJ.slug}`);
    expect(r.headers.get('X-Robots-Tag')).toMatch(/noindex/);
  });

  it('a restauração de um backup descarta hash inválido e número absurdo', () => {
    const lim = sanitizeRestoredEvent({ ...PROJ, controleSenha: 'senha-em-claro', controleDias: 99999, controleGeracaoEmail: -4, disponivelAte: 'ontem', controleEmail: 'sim' });
    expect(lim.controleSenha).toBe('');
    expect(lim.controleDias).toBe(365);
    expect(lim.controleGeracaoEmail).toBe(0);
    expect(lim.disponivelAte).toBe('');
    expect(lim.controleEmail).toBe(false);
  });
});

// Os testes acima pedem sem o nonce e com as buscas desligadas: a recusa viria
// de qualquer jeito. Aqui o pedido é completo, e só o portão separa o não do sim.
describe('o portão é o que recusa: o mesmo pedido, com a entrada, passa', () => {
  const comBuscas = async (/** @type {Record<string, any>} */ extra = {}) => {
    env.AWS_ACCESS_KEY_ID = 'AKIDTESTE';
    env.AWS_SECRET_ACCESS_KEY = 'segredo';
    await grava([await projeto({ controleSenha: undefined, senha: SENHA, buscaTexto: true, buscaRosto: true, ...extra })]);
    return cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
  };
  const corpoDoRosto = async () => ({
    slug: PROJ.slug, imagem: SELFIE, aceite: true, turnstileToken: 'tok', company_website: '',
    form_token: await mintFormToken(env, 'busca-rosto', { preAged: true }),
  });

  it('o link do Drive: sem o cookie 403; com ele, o link', async () => {
    const cookie = await comBuscas();
    const pedeLink = async (/** @type {string} */ c) => pede(`${SITE}/api/drive-link`, {
      cookie: c, json: { slug: PROJ.slug, turnstileToken: 'tok', consent: true, driveNonce: await mintDriveNonce(env, PROJ.slug) },
    });
    const sem = await pedeLink('');
    expect(sem.status).toBe(403);
    expect(await sem.text()).not.toContain('PASTA_DO_CASAMENTO_1');
    const com = await pedeLink(cookie);
    expect(com.status).toBe(200);
    expect(await com.text()).toContain('PASTA_DO_CASAMENTO_1');
  });

  it('o código por e-mail do Drive: sem o cookie 403 e nada enviado; com ele, sai', async () => {
    const cookie = await comBuscas();
    const pedeCod = async (/** @type {string} */ c) => pede(`${SITE}/api/drive-code`, {
      cookie: c, json: { slug: PROJ.slug, email: 'alguem@exemplo.test', driveNonce: await mintDriveNonce(env, PROJ.slug) },
    });
    expect((await pedeCod('')).status).toBe(403);
    await assenta();
    expect(emails).toHaveLength(0);
    expect((await pedeCod(cookie)).status).toBe(200);
    await assenta();
    expect(emails).toHaveLength(1);
  });

  it('a busca por palavra: sem o cookie 404; com ele, 200', async () => {
    const cookie = await comBuscas();
    const url = `${SITE}/api/busca?slug=${PROJ.slug}&q=bolo`;
    expect((await pede(url)).status).toBe(404);
    expect((await pede(url, { cookie })).status).toBe(200);
  });

  it('a busca pelo rosto: sem o cookie 404; com ele, passa do portão', async () => {
    const cookie = await comBuscas();
    expect((await pede(`${SITE}/api/rosto/buscar`, { json: await corpoDoRosto() })).status).toBe(404);
    expect((await pede(`${SITE}/api/rosto/buscar`, { cookie, json: await corpoDoRosto() })).status).not.toBe(404);
  });

  // Projeto oculto: quem tem a senha da prévia usa as buscas, mas o controle de
  // acesso continua valendo — inclusive no "sair", que não passa pela porta de cima.
  it('projeto oculto: a prévia sozinha não usa a busca de quem não entrou', async () => {
    const { aplicaSenhaPrevia, handlePrevia } = await import('../src/index.js');
    const previa = /** @type {any} */ ({});
    await aplicaSenhaPrevia({ previaSenhaNova: 'previa-2027-ok' }, previa);
    const cookie = await comBuscas({ visible: false, previaSenha: previa.previaSenha });
    const rp = await handlePrevia(new Request(`${SITE}/api/previa`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip() }, body: JSON.stringify({ slug: PROJ.slug, senha: 'previa-2027-ok' }),
    }), env);
    const daPrevia = cookieDe(rp, `previa_${PROJ.slug}`);
    expect(daPrevia).not.toBe('');
    // Só a busca: sair dela ("não quero aparecer") não depende de entrar.
    const busca = async (/** @type {string} */ c) => (await pede(`${SITE}/api/rosto/buscar`, { cookie: c, json: await corpoDoRosto() })).status;
    expect(await busca(daPrevia)).toBe(404);
    expect(await busca(`${daPrevia}; ${cookie}`)).not.toBe(404);
  });
});

describe('a validade da galeria', () => {
  const AGORA = Date.parse('2026-12-10T15:00:00Z');
  const ate = (/** @type {number} */ dias, /** @type {number} */ extra = 0) => new Date(AGORA + dias * 864e5 + extra).toISOString();
  const ID = 'FOTO_DO_CASAMENTO_01';

  it('as datas são de São Paulo, e o estado muda no tempo', () => {
    expect(dataCurta('2026-12-25T02:00:00Z')).toBe('24/12');
    expect(dataCurta('2026-12-25T03:00:00Z')).toBe('25/12');
    expect(validadeDaGaleria({}, AGORA).estado).toBe('sem');
    expect(validadeDaGaleria({ disponivelAte: ate(40) }, AGORA).estado).toBe('ok');
    expect(validadeDaGaleria({ disponivelAte: ate(14) }, AGORA).estado).toBe('aviso');
    expect(validadeDaGaleria({ disponivelAte: ate(14, 1000) }, AGORA).estado).toBe('ok');
    expect(validadeDaGaleria({ disponivelAte: ate(0, -1) }, AGORA).estado).toBe('vencida');
    expect(validadeDaGaleria({ disponivelAte: 'lixo' }, AGORA).estado).toBe('sem');
    expect(normalizaDisponivelAte('2026-12-25T10:00:00-03:00')).toBe('2026-12-25T13:00:00.000Z');
    expect(normalizaDisponivelAte('nada')).toBe('');
    expect(normalizaDisponivelAte('2200-01-01T00:00:00Z')).toBe('');
    expect(normalizaDisponivelAte('')).toBe('');
  });

  it('o painel grava a data pelo mesmo caminho (PUT) e ela volta em ISO', async () => {
    const put = await pede(`${SITE}/api/events/${PROJ.id}`, { cookie: DONO, metodo: 'PUT', json: { disponivelAte: '2026-12-25T10:00:00-03:00', controleDias: 400, controleEmail: true } });
    expect(put.status).toBe(200);
    const ev = await put.json();
    expect(ev.disponivelAte).toBe('2026-12-25T13:00:00.000Z');
    expect(ev.controleDias).toBe(365);
    expect(ev.controleEmail).toBe(true);
  });

  it('antes da data, longe: nada muda; nos últimos 14 dias: o aviso discreto na página e na galeria', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    await grava([{ ...PROJ, disponivelAte: ate(40) }]);
    expect((await abre(`/${PROJ.slug}`)).corpo).not.toContain('vd-aviso');
    await grava([{ ...PROJ, disponivelAte: '2026-12-20T13:00:00.000Z' }]);
    const pag = await abre(`/${PROJ.slug}`);
    expect(pag.status).toBe(200);
    expect(pag.corpo).toContain('Disponível até 20/12');
    const gal = await abre(`/galeria/${PROJ.slug}`);
    expect(gal.corpo).toContain('Disponível até 20/12');
    expect(gal.encerrada).toBe(false);
  });

  it('depois da data: a página e a galeria dizem que encerrou; fotos, downloads, link do Drive e APIs não saem', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    await grava([{ ...PROJ, disponivelAte: '2026-12-09T13:00:00.000Z' }]);
    for (const caminho of [`/${PROJ.slug}`, `/galeria/${PROJ.slug}`]) {
      const r = await pede(`${SITE}${caminho}`);
      const corpo = await r.text();
      expect(r.status, caminho).toBe(410);
      expect(corpo, caminho).toContain('Esta galeria ficou disponível até 09/12.');
      expect(corpo, caminho).toContain('Fale com o fotógrafo.');
      expect(corpo, caminho).not.toContain('PASTA_DO_CASAMENTO_1');
      expect(r.headers.get('Cache-Control')).toBe('no-store');
      expect(r.headers.get('X-Robots-Tag')).toMatch(/noindex/);
    }
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, PROJ.slug, [ID]));
    expect((await pede(`${SITE}${foto}`)).status).toBe(404);
    for (const caminho of [`/galeria/${PROJ.slug}/baixar/${ID}`, `/api/galeria/${PROJ.slug}`, `/api/busca?slug=${PROJ.slug}&q=bolo`]) {
      expect([400, 404], caminho).toContain((await pede(`${SITE}${caminho}`)).status);
    }
    const drive = await pede(`${SITE}/api/drive-link`, { json: { slug: PROJ.slug, turnstileToken: 'tok', consent: true } });
    expect(drive.status).toBe(403);
    // A entrada por senha NÃO reabre a galeria vencida.
    await grava([await projeto({ controleSenha: undefined, senha: SENHA, disponivelAte: '2026-12-09T13:00:00.000Z' })]);
    const cookie = cookieDe(await entraPorSenha(SENHA), `ctrl_${PROJ.slug}`);
    expect((await abre(`/${PROJ.slug}`, cookie)).encerrada).toBe(true);
  });

  it('o dono passa, nada é apagado, e mudar a data reabre', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    await grava([{ ...PROJ, disponivelAte: '2026-12-09T13:00:00.000Z' }]);
    expect((await abre(`/${PROJ.slug}`, DONO)).encerrada).toBe(false);
    expect((await abre(`/${PROJ.slug}`, DONO)).status).toBe(200);
    const foto = urlFoto(ID, 480, await assinadorDeFotos(SEGREDO, PROJ.slug, [ID]));
    expect((await pede(`${SITE}${foto}`, { cookie: DONO })).status).toBe(200);
    expect((await abre(`/${PROJ.slug}`)).encerrada).toBe(true);
    // O projeto, a pasta e o resto seguem lá.
    const ev = (await getEvents(env, true)).find(e => e.slug === PROJ.slug);
    expect(ev?.driveUrl).toBe(PROJ.driveUrl);
    // Mudar a data (pelo painel) reabre na hora; limpar também.
    const put = await pede(`${SITE}/api/events/${PROJ.id}`, { cookie: DONO, metodo: 'PUT', json: { disponivelAte: '2027-01-30T12:00:00-03:00' } });
    expect(put.status).toBe(200);
    expect((await abre(`/${PROJ.slug}`)).encerrada).toBe(false);
    await pede(`${SITE}/api/events/${PROJ.id}`, { cookie: DONO, metodo: 'PUT', json: { disponivelAte: '2026-12-01T12:00:00-03:00' } });
    expect((await abre(`/${PROJ.slug}`)).encerrada).toBe(true);
    await pede(`${SITE}/api/events/${PROJ.id}`, { cookie: DONO, metodo: 'PUT', json: { disponivelAte: '' } });
    expect((await abre(`/${PROJ.slug}`)).encerrada).toBe(false);
  });

  it('a galeria vencida some do sitemap', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    await grava([{ ...PROJ, disponivelAte: '2026-12-09T13:00:00.000Z' }]);
    expect(await (await pede(`${SITE}/sitemap.xml`)).text()).not.toContain(`/${PROJ.slug}`);
  });
});

describe('o painel', () => {
  it('a aba Acesso tem o controle de acesso e a validade, e o script do painel segue válido', () => {
    const html = dashboardHTML(/** @type {any} */ ([]), [], 'N');
    const acesso = html.slice(html.indexOf('id="bf-acesso"'), html.indexOf('id="bf-pagina"'));
    for (const id of ['acesso-controle', 'f-ctl-senha', 'f-ctl-senha-remover', 'f-ctl-email', 'f-ctl-emails', 'f-ctl-aprov', 'f-ctl-dias', 'acesso-validade', 'f-disp-ate']) {
      expect(acesso, id).toContain(`id="${id}"`);
    }
    expect(acesso).toContain('data-onclick="encerraEntradas"');
    for (const campo of ['controleSenhaNova', 'controleSenhaRemover', 'controleEmail', 'controleAprovacao', 'controleDias', 'controleEmails', 'disponivelAte']) {
      expect(html, campo).toContain(`${campo}:`);
    }
    // restoreDraft() roda na carga do script: uma `let` declarada depois dele dava
    // ReferenceError e o rascunho de uma sessão caída não voltava (pegou o verifica:painel).
    expect(html.indexOf('let ctlListaPronta')).toBeGreaterThan(-1);
    expect(html.indexOf('let ctlListaPronta')).toBeLessThan(html.indexOf('try { restoreDraft()'));
    // O horário da validade é o de São Paulo, não o do aparelho.
    expect(html).toContain("v + ':00-03:00'");
  });
});

describe('o token do código não deixa trancar nem multiplicar tentativas', () => {
  const comAna = async () => {
    await grava([{ ...PROJ, controleEmail: true }, OUTRO]);
    const l = /** @type {any} */ (normalizaListaDeEmails('ana@escola.com.br'));
    await db.prepare('INSERT INTO controle_email (slug, entradas, atualizado_em) VALUES (?, ?, ?)').bind(PROJ.slug, JSON.stringify(l.entradas), 'x').run();
    const { token } = await (await pedeCodigo('ana@escola.com.br')).json();
    await assenta();
    return { token, code: codigoDoEmail() };
  };

  it('token inventado com o e-mail de outra pessoa não gasta o limite dela', async () => {
    const { token, code } = await comAna();
    for (let i = 0; i < 20; i++) expect((await confirma({ email: 'ana@escola.com.br', code: '000000', token: `zzzz.lixo${i}` })).status).not.toBe(429);
    expect((await confirma({ email: 'ana@escola.com.br', code, token })).status).toBe(200);
  });

  it('uma variante do mesmo token não vale como outro token', async () => {
    const { token, code } = await comAna();
    expect((await confirma({ email: 'ana@escola.com.br', code, token: `0${token}` })).status).not.toBe(200);
    expect((await confirma({ email: 'ana@escola.com.br', code, token: token.toUpperCase() })).status).not.toBe(200);
    expect((await confirma({ email: 'ana@escola.com.br', code, token })).status).toBe(200);
  });
});

describe('o teto de e-mails do dia gasto', () => {
  it('a tela avisa em vez de dizer "código enviado", igual para quem está e quem não está na lista', async () => {
    await grava([{ ...PROJ, controleEmail: true }, OUTRO]);
    const l = /** @type {any} */ (normalizaListaDeEmails('ana@escola.com.br'));
    await db.prepare('INSERT INTO controle_email (slug, entradas, atualizado_em) VALUES (?, ?, ?)').bind(PROJ.slug, JSON.stringify(l.entradas), 'x').run();
    for (let i = 0; i < EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS; i++) await cotaDeEmail(env);
    const corpos = [];
    for (const e of ['ana@escola.com.br', 'intruso@outro.com']) {
      const r = await pedeCodigo(e);
      expect(r.status, e).toBe(503);
      corpos.push(await r.text());
    }
    expect(corpos[0]).toBe(corpos[1]);
    expect(corpos[0]).toContain('/suporte');
    await assenta();
    expect(emails).toHaveLength(0);
  });
});
