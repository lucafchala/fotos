// Regras que o código já cumpria e que nenhum teste prendia (dez/2026).
//
// Uma revisão por mutação estragou o `src/` de propósito, uma linha por vez, e
// rodou a suíte inteira: nas mudanças abaixo, os 3.582 testes continuaram
// verdes. Tirar o login do CSV de consentimentos, por exemplo, passava. Cada
// teste daqui cai quando a linha que ele prende muda. Os que precisam da festa
// e da busca pelo rosto estão em tests/acesso-rosto.test.js.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { handleRemovalRequest, mintFormToken } from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { verifySession, clientFingerprint } from '../src/sessao.js';
import { checkRateLimit } from '../src/limites.js';
import { sha256Hex } from '../src/cripto.js';
import { validatePassword, signToken } from '../src/security.js';
import { cookieDeAcesso, leAcesso, temAcesso, cancelados, esqueceCancelados, fechaTodosNoD1, apagaAcessoDoProjeto } from '../src/acesso.js';
import { cookieDeControle, leControle, gravaListaDeEmails } from '../src/controle.js';
import { handleEntradaSenha, handleEntradaConfirmar, handleControleLista, aplicaControle } from '../src/rota-entrada.js';
import { assinadorDeFotos } from '../src/foto-rota.js';
import { hashSenhaPrevia } from '../src/senha-previa.js';
import { aplicaSenhaEditora, autorizaNoAlbum, handleEditoraEntrar } from '../src/rota-previa.js';
import { validaLancamento } from '../src/contas.js';
import { mergeRestore } from '../src/backup.js';
import { sessaoDoGoogle } from '../src/envio.js';
import { ACESSO_COOKIE_DIAS, CONTROLE_SENHA_ERROS_DIA, CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA, FORM_LIMIT_PER_HOUR, PREVIA_TENTATIVAS_POR_DIA } from '../src/config.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { pedidosGravados, relogioAdiantavel } from './helpers/pedidos.js';

const SITE = 'https://fotos.lucafchala.com';
const SEGREDO = 's'.repeat(48);
const TOKEN = 'd'.repeat(64);
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1';
const ALBUM = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true, visible: true, comingSoon: false,
  driveUrl: 'https://drive.google.com/drive/folders/RAIZ_DO_ALBUM_01',
};
const FESTA = {
  id: '2', slug: 'festa-de-teste', title: 'Festa de formatura', accessType: 'aprovacao', albumPai: 'entrenos2026', galeriaCapitulos: true,
  visible: true, comingSoon: false, driveUrl: 'https://drive.google.com/drive/folders/PASTA_DA_FESTA_1',
};
const ctx = { waitUntil() {}, passThroughOnException() {} };

/** @param {Record<string, string>} [inicial] */
function fakeKV(inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
    _store: store,
    async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete(/** @type {string} */ k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}
/** @type {any} */ let env;
/** @type {ReturnType<typeof d1Sqlite>} */ let db;
beforeEach(async () => {
  esqueceCancelados();
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
    const host = new URL(typeof i === 'string' ? i : i.url).host;
    return host === 'challenges.cloudflare.com' ? Response.json({ success: true }) : Response.json({ id: 'x' });
  }));
  db = d1Sqlite();
  env = withDurableObjects({ FOTOS: fakeKV(), SIGNING_SECRET: SEGREDO, TURNSTILE_SECRET_KEY: 'ts', CONSENT_DB: db });
  await saveEvents(env, [structuredClone(ALBUM), structuredClone(FESTA)]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
/** @param {string} cookie @param {Record<string, string>} [mais] */
const com = (cookie, mais = {}) => new Request(`${SITE}/`, { headers: { Cookie: cookie, 'User-Agent': UA, ...mais } });

describe('dados pessoais só com a sessão do painel', () => {
  it.each(['/api/removal-requests', '/api/consent/export'])('GET %s sem sessão: 401, e nada do conteúdo', async rota => {
    env.FOTOS._store.set('removal_request:p1', JSON.stringify({ id: 'p1', email: 'titular@example.com', createdAt: '2026-12-01T00:00:00.000Z' }));
    const r = await worker.fetch(new Request(SITE + rota), env, ctx);
    expect(r.status).toBe(401);
    const corpo = await r.text();
    expect(corpo).not.toContain('titular@example.com');
    expect(corpo).not.toContain('consent_text');
  });

  it('a lista de e-mails autorizados de um projeto, sem sessão: 401, e nenhum endereço', async () => {
    await gravaListaDeEmails(db, ALBUM.slug, [{ k: 'e:ana@example.com', t: 'ana@example.com' }]);
    const url = new URL(`${SITE}/api/controle/lista?slug=${ALBUM.slug}`);
    const r = await handleControleLista(new Request(url), env, url);
    expect(r.status).toBe(401);
    expect(await r.text()).not.toContain('ana@example.com');
  });
});

describe('a sessão do painel', () => {
  /** @param {Record<string, any>} rec */
  const sessao = rec => env.FOTOS._store.set(`admin_session:${TOKEN}`, JSON.stringify({ v: 1, createdAt: Date.now(), lastSeen: Date.now(), fp: clientFingerprint(com('')), ...rec }));
  const guardada = () => env.FOTOS._store.has(`admin_session:${TOKEN}`);

  it('vale no navegador que a abriu; em outro, é recusada e apagada', async () => {
    sessao({});
    expect(await verifySession(env, com(`__Host-session=${TOKEN}`))).toBe(true);
    expect(await verifySession(env, com(`__Host-session=${TOKEN}`, { 'User-Agent': 'curl/8.0' }))).toBe(false);
    expect(guardada()).toBe(false);
  });

  it('parada há mais de 2 h: recusada e apagada, mesmo dentro das 24 h', async () => {
    sessao({ createdAt: Date.now() - 4 * 3600_000, lastSeen: Date.now() - 3600_000 });
    expect(await verifySession(env, com(`__Host-session=${TOKEN}`))).toBe(true);
    sessao({ createdAt: Date.now() - 4 * 3600_000, lastSeen: Date.now() - 3 * 3600_000 });
    expect(await verifySession(env, com(`__Host-session=${TOKEN}`))).toBe(false);
    expect(guardada()).toBe(false);
  });
});

describe('a senha do painel', () => {
  it('abaixo de 20 caracteres pede três tipos, não só abaixo de 13', () => {
    expect(validatePassword('bzkwrtmjxvhgdnp')).toMatchObject({ ok: false, error: expect.stringContaining('três tipos') });
    expect(validatePassword('bzkwrtmjxvhgdnpbzkwr')).toEqual({ ok: true });
  });
});

describe('o pedido de remoção', () => {
  // SIGNING_SECRET fora: sem ele o token do formulário é pulado (tests/removal-request.test.js).
  const envia = (/** @type {Record<string, any>} */ extra) => {
    delete env.SIGNING_SECRET;
    env.RESEND_API_KEY = 're_teste';
    return handleRemovalRequest(new Request(`${SITE}/api/removal-request`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
      body: JSON.stringify({ eventSlug: ALBUM.slug, method: 'number', value: 'IMG_0042', email: 'ana@example.com', phone: '11900000000', message: '', consent: true, turnstileToken: 'tok', company_website: '', ...extra }),
    }), env);
  };
  beforeEach(() => { relogioAdiantavel(); });

  it('o limite por IP recusa com o endereço de contato, e nada é gravado', async () => {
    for (let i = 0; i < FORM_LIMIT_PER_HOUR; i++) await checkRateLimit(env, '203.0.113.9', 'removal', FORM_LIMIT_PER_HOUR, 3600);
    const r = await envia({});
    expect(r.status).toBe(429);
    expect((await r.json()).error).toContain('privacidade@lucafchala.com');
    expect(pedidosGravados(env.FOTOS._store)).toEqual([]);
  });

  it('sem o campo do aceite: recusado, e nada é gravado', async () => {
    expect((await envia({ consent: undefined })).status).toBe(400);
    expect(pedidosGravados(env.FOTOS._store)).toEqual([]);
  });

  it('a foto anexada só viaja no e-mail: o registro guardado não a tem', async () => {
    // Um PNG de 1×1: o limpador de metadados o aceita.
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    expect((await envia({ method: 'upload', value: '', fileName: 'eu.png', fileBase64: png })).status).toBe(200);
    const [p] = pedidosGravados(env.FOTOS._store);
    expect(p).toMatchObject({ method: 'upload', fileName: 'eu.png', fileBase64: null });
    expect([...env.FOTOS._store.values()].join('')).not.toContain(png.slice(0, 40));
  });
});

describe('o cookie de quem foi aprovado', () => {
  const PESSOA = 'a'.repeat(16), APARELHO = 'b'.repeat(16);
  const evento = /** @type {any} */ (FESTA);
  const cookie = async () => (await cookieDeAcesso(SEGREDO, evento, { pessoa: PESSOA, aparelho: APARELHO })).split(';')[0];
  const semeia = () => {
    db.sqlite.prepare("INSERT INTO acesso_pessoa (id, slug, nome, chave, criada_em) VALUES (?, ?, 'Fulana de Tal', 'fulana de tal', '2026-12-01')").run(PESSOA, FESTA.slug);
    db.sqlite.prepare("INSERT INTO acesso_aparelho (id, slug, pessoa, criado_em) VALUES (?, ?, ?, '2026-12-01')").run(APARELHO, FESTA.slug, PESSOA);
  };

  it('a geração nova do evento derruba o cookie, mesmo sem ninguém cancelado no D1', async () => {
    const c = com(await cookie());
    expect(await leAcesso(c, SEGREDO, evento)).toEqual({ pessoa: PESSOA, aparelho: APARELHO });
    expect(await leAcesso(c, SEGREDO, { ...evento, acessoGeracao: 1 })).toBeNull();
    expect(await temAcesso(c, env, { ...evento, acessoGeracao: 1 }, SEGREDO)).toBeNull();
  });

  it('a assinatura vence no prazo do cookie, não depois', async () => {
    const c = com(await cookie());
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + (ACESSO_COOKIE_DIAS - 1) * 86400_000 });
    expect(await leAcesso(c, SEGREDO, evento)).not.toBeNull();
    vi.setSystemTime(Date.now() + 2 * 86400_000);
    expect(await leAcesso(c, SEGREDO, evento)).toBeNull();
  });

  it('pessoa cancelada fica fora, mesmo que a linha do aparelho não diga', async () => {
    semeia();
    const c = com(await cookie());
    expect(await temAcesso(c, env, evento, SEGREDO)).not.toBeNull();
    db.sqlite.prepare("UPDATE acesso_pessoa SET cancelada_em = '2026-12-20'").run();
    esqueceCancelados();
    expect(await temAcesso(c, env, evento, SEGREDO)).toBeNull();
  });

  it('"Fechar todos" vale na hora: o cache de cancelados não segura ninguém dentro', async () => {
    semeia();
    expect((await cancelados(env, FESTA.slug))?.size).toBe(0);
    await fechaTodosNoD1(env, FESTA.slug);
    expect([.../** @type {Set<string>} */ (await cancelados(env, FESTA.slug))].sort()).toEqual([`a:${APARELHO}`, `p:${PESSOA}`]);
  });

  it('com o D1 fora, a cópia dos cancelados vale 5 min; depois, ninguém entra', async () => {
    semeia();
    const inicio = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: inicio });
    await cancelados(env, FESTA.slug);
    env.CONSENT_DB = { prepare() { throw new Error('D1 fora'); } };
    vi.setSystemTime(inicio + 4 * 60_000);
    expect(await cancelados(env, FESTA.slug)).not.toBeNull();
    vi.setSystemTime(inicio + 6 * 60_000);
    expect(await cancelados(env, FESTA.slug)).toBeNull();
    expect(await temAcesso(com(await cookie()), env, evento, SEGREDO)).toBeNull();
  });

  it('apagar o projeto apaga também a lista de nomes e a de e-mails, só as dele', async () => {
    for (const slug of [FESTA.slug, 'outra-festa']) {
      db.sqlite.prepare("INSERT INTO acesso_lista (slug, nomes, atualizada_em) VALUES (?, 'Fulana de Tal', '2026-12-01')").run(slug);
      db.sqlite.prepare("INSERT INTO controle_email (slug, entradas) VALUES (?, '[\"ana@example.com\"]')").run(slug);
    }
    await apagaAcessoDoProjeto(env, FESTA.slug);
    for (const tabela of ['acesso_lista', 'controle_email']) {
      expect(db.sqlite.prepare(`SELECT slug FROM ${tabela}`).all().map((/** @type {any} */ l) => l.slug), tabela).toEqual(['outra-festa']);
    }
  });
});

describe('o cookie de quem entrou pela senha ou pelo e-mail', () => {
  const projeto = /** @type {any} */ ({ id: '4', slug: 'projeto-fechado', accessType: 'public', controleSenha: `pbkdf2:100000:${'a'.repeat(32)}:${'b'.repeat(64)}`, controleEmail: true, controleDias: 7 });
  const cookie = async (/** @type {'s' | 'e'} */ m) => (await cookieDeControle(SEGREDO, projeto, m)).split(';')[0];

  it('a assinatura vence nos dias que o dono escolheu, não depois', async () => {
    const c = com(await cookie('s'));
    const inicio = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: inicio + 6 * 86400_000 });
    expect(await leControle(c, SEGREDO, projeto)).toBe('s');
    vi.setSystemTime(inicio + 8 * 86400_000);
    expect(await leControle(c, SEGREDO, projeto)).toBeNull();
  });

  it('o limite de senhas erradas do dia vale para o projeto inteiro: trocar de IP não dá mais tentativas', async () => {
    const fechado = { ...ALBUM, id: '5', slug: 'projeto-com-senha', controleSenha: await hashSenhaPrevia('abre-te-sesamo') };
    await saveEvents(env, [fechado]);
    const tenta = async (/** @type {string} */ ip) => handleEntradaSenha(new Request(`${SITE}/api/entrada/senha`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
      body: JSON.stringify({ slug: fechado.slug, senha: 'abre-te-sesamo', turnstileToken: 'tok', company_website: '', form_token: await mintFormToken(env, `entrada:${fechado.slug}`, { preAged: true }) }),
    }), env);
    expect((await tenta('198.51.100.1')).status).toBe(200);
    for (let i = 0; i < CONTROLE_SENHA_ERROS_DIA; i++) await checkRateLimit(env, `global:${fechado.slug}`, 'entrada-senha-dia', CONTROLE_SENHA_ERROS_DIA, 86400);
    const r = await tenta('198.51.100.2');
    expect(r.status).toBe(429);
    expect(r.headers.get('Set-Cookie')).toBeNull();
  });

  it('o limite por endereço vale para códigos diferentes: pedir outro código não zera as tentativas', async () => {
    const porEmail = { ...ALBUM, id: '6', slug: 'projeto-por-email', controleEmail: true };
    await saveEvents(env, [porEmail]);
    const email = 'ana@example.com';
    await gravaListaDeEmails(db, porEmail.slug, [{ k: `e:${email}`, t: email }]);
    const hash = (await sha256Hex(email)).slice(0, 32);
    // Cada código tem a própria assinatura, como os que o site manda.
    const confirma = async (/** @type {string} */ code) => handleEntradaConfirmar(new Request(`${SITE}/api/entrada/confirmar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
      body: JSON.stringify({
        slug: porEmail.slug, email, code,
        token: `${await signToken(SEGREDO, { purpose: 'entrada-email', scope: `${porEmail.slug}|${hash}|${code}`, ttlSecs: 600 })}~${await signToken(SEGREDO, { purpose: 'entrada-endereco', scope: `${porEmail.slug}|${hash}`, ttlSecs: 600 })}`,
      }),
    }), env);
    expect((await confirma('111111')).status).toBe(200);
    for (let i = 0; i < CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA; i++) await checkRateLimit(env, hash, 'entrada-codigo-email', CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA, 3600);
    const r = await confirma('222222');
    expect(r.status).toBe(429);
    expect(r.headers.get('Set-Cookie')).toBeNull();
  });

  it('desligar a entrada por e-mail muda a geração: religar depois não ressuscita os cookies antigos', async () => {
    const antes = { ...projeto, controleGeracaoEmail: 2 };
    const desligado = { ...antes, controleEmail: false };
    expect(await aplicaControle({}, desligado, antes)).toBe('');
    expect(desligado.controleGeracaoEmail).toBe(3);
    const igual = { ...antes };
    await aplicaControle({}, igual, antes);
    expect(igual.controleGeracaoEmail).toBe(2);
  });

  it('o método desligado não abre mais, mesmo com o outro ligado', async () => {
    const c = com(await cookie('e'));
    expect(await leControle(c, SEGREDO, projeto)).toBe('e');
    expect(await leControle(c, SEGREDO, { ...projeto, controleEmail: false })).toBeNull();
  });
});

describe('a assinatura das fotos', () => {
  it('só sai para as fotos pedidas nesta página, mesmo com outra do álbum já assinada na memória', async () => {
    const [a, b] = ['foto-visivel-000000000001', 'foto-oculta-0000000000002'];
    await assinadorDeFotos(SEGREDO, ALBUM.slug, [a, b]);
    const assina = await assinadorDeFotos(SEGREDO, ALBUM.slug, [a]);
    expect(assina(a)).toMatch(new RegExp(`^${ALBUM.slug}\\.`));
    expect(assina(b)).toBe('');
  });
});

describe('a editora do álbum', () => {
  const FILHO = { ...ALBUM, id: '3', slug: 'projeto-filho', albumPai: ALBUM.slug };
  const entra = (/** @type {string} */ senha, ip = '203.0.113.9') => handleEditoraEntrar(new Request('https://entrenos2026.com/api/editora/entrar', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': ip }, body: `slug=${ALBUM.slug}&senha=${senha}`,
  }), env);
  /** @type {string} */ let cookie;
  beforeEach(async () => {
    const album = structuredClone(ALBUM);
    expect(await aplicaSenhaEditora({ editoraSenhaNova: 'mag-edita-2026' }, /** @type {any} */ (album))).toBe('');
    await saveEvents(env, [album, structuredClone(FESTA), FILHO]);
    cookie = ((await entra('mag-edita-2026')).headers.get('Set-Cookie') || '').split(';')[0];
    expect(cookie).toMatch(/^editora_entrenos2026=/);
  });

  it('é editora da festa do álbum, não de qualquer projeto que o tenha como pai', async () => {
    expect(await autorizaNoAlbum(com(cookie), env, ALBUM.slug)).toBeNull();
    expect(await autorizaNoAlbum(com(cookie), env, FESTA.slug)).toBeNull();
    expect((await autorizaNoAlbum(com(cookie), env, FILHO.slug))?.status).toBe(401);
  });

  it('com a sessão impossível de conferir (503), o cookie dela não vira passe', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const get = env.FOTOS.get;
    env.FOTOS.get = async (/** @type {string} */ k) => { if (k.startsWith('admin_session:')) throw new Error('KV GET failed: 503'); return get(k); };
    expect((await autorizaNoAlbum(com(`${cookie}; __Host-session=${TOKEN}`), env, ALBUM.slug))?.status).toBe(503);
  });

  it('o limite do dia vale para o álbum inteiro: trocar de IP não dá mais tentativas', async () => {
    for (let i = 0; i < PREVIA_TENTATIVAS_POR_DIA; i++) await checkRateLimit(env, `global:${ALBUM.slug}`, 'editora-dia', PREVIA_TENTATIVAS_POR_DIA, 86400);
    const r = await entra('mag-edita-2026', '198.51.100.77');
    expect(r.headers.get('Location')).toBe('/entrar?erro=muitas');
    expect(r.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('o domínio do álbum com o KV fora', () => {
  it('serve a galeria: um álbum lançado não volta a "em breve"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Isolate frio: sem a cópia da lista que os outros testes deixaram.
    vi.resetModules();
    const { rotaDoDominioDeAlbum } = await import('../src/rota-dominio.js');
    const fora = { FOTOS: { async get() { throw new Error('KV GET failed: 503'); } } };
    expect(await rotaDoDominioDeAlbum(new URL('https://entrenos2026.com/'), '/', /** @type {any} */ (fora))).toEqual({ servir: '/galeria/entrenos2026' });
  });
});

describe('as contas', () => {
  const HOJE = '2026-12-24';
  it('doação e rendimento com data futura são recusados, não só gasto', () => {
    for (const tipo of ['doacao', 'rendimento', 'gasto']) {
      const b = { tipo, valor: '50', descricao: 'x' };
      expect(validaLancamento({ ...b, data: '2026-12-25' }, HOJE), tipo).toEqual({ erro: expect.stringContaining('futuro') });
      expect('lancamento' in validaLancamento({ ...b, data: HOJE }, HOJE), tipo).toBe(true);
    }
  });
  it('"a devolver" só existe em gasto', () => {
    const b = { data: HOJE, valor: '50', descricao: 'x', devolver: true };
    expect(validaLancamento({ ...b, tipo: 'gasto' }, HOJE)).toMatchObject({ lancamento: { devolver: true } });
    for (const tipo of ['rendimento', 'previsto']) expect(validaLancamento({ ...b, tipo }, HOJE), tipo).toMatchObject({ lancamento: { devolver: false } });
  });
});

describe('restaurar um backup', () => {
  it('no empate de data, o projeto que está no ar fica', () => {
    const em = '2026-12-01T10:00:00.000Z';
    const r = mergeRestore([{ id: 'a', slug: 'a', title: 'no ar', updatedAt: em }], [{ id: 'a', slug: 'a', title: 'do arquivo', updatedAt: em }]);
    expect(r.updated).toBe(0);
    expect(r.events[0].title).toBe('no ar');
  });
});

describe('o envio para o Drive', () => {
  it('a sessão tem de ser do host exato do Google, não de um vizinho dele', () => {
    const caminho = '/upload/drive/v3/files?upload_id=x';
    expect(sessaoDoGoogle(`https://www.googleapis.com${caminho}`)).toBe(true);
    for (const host of ['storage.googleapis.com', 'googleapis.com', 'www.googleapis.com.example.com', 'naogoogleapis.com']) expect(sessaoDoGoogle(`https://${host}${caminho}`), host).toBe(false);
  });
});
