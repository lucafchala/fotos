// Duas mudanças ao mesmo tempo não podem apagar uma à outra (6.19.10, #494). A
// lista de projetos é um texto só no KV: a segunda gravação levava a primeira
// embora com "salvo" nas duas telas, e uma foto ocultada por um pedido de
// remoção podia voltar ao ar. Ver src/gravacao.js.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { aplicaSenhaEditora } from '../src/index.js';
import { getEvents, saveEvents } from '../src/projetos.js';
import { resetDegraded, degradedHealth } from '../src/degradacao.js';
import { sessionRecord } from '../src/sessao.js';
import { gravaVersionado, leVersionado, insiste, MudouNoMeio } from '../src/gravacao.js';
import { getContas, gravaContas } from '../src/rota-contas.js';
import { readJsonBody } from '../src/respostas.js';
import { VEZ_DE_GRAVAR_MS, VEZ_SUMIDA_MS, COPIA_VERSAO_MAX } from '../src/config.js';
import { withDurableObjects, brokenDONamespace } from './helpers/do.js';

const A = '1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', B = '1BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
const SITE = 'https://fotos.lucafchala.com', ALBUM = 'https://entrenos2026.com';
const PASTA = 'https://drive.google.com/drive/folders/';
const album = { id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true, driveUrl: PASTA + 'RAIZ_PASTA_0001', visible: true };
const festa = { id: '2', slug: 'festa', title: 'Festa', accessType: 'public', driveUrl: PASTA + 'RAIZ_PASTA_0002', visible: true };

/**
 * O KV como ele é: um banco, e cada local da Cloudflare com a própria cópia. O
 * local onde se grava vê a gravação na hora; o outro, só quando a cópia vence.
 */
function mundo(/** @type {any[]} */ eventos) {
  /** @type {Map<string, { value: string, metadata: any }>} */
  const banco = new Map([['events', { value: JSON.stringify(eventos), metadata: { rev: 1 } }], ['admin_session:' + 'a'.repeat(64), { value: sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } })), metadata: null }]]);
  const local = () => {
    /** @type {Map<string, any>} */
    const copia = new Map();
    const kv = {
      async getWithMetadata(/** @type {string} */ k) { if (!copia.has(k) && banco.has(k)) copia.set(k, banco.get(k)); return copia.get(k) || { value: null, metadata: null }; },
      async get(/** @type {string} */ k) { return (await kv.getWithMetadata(k)).value; },
      async put(/** @type {string} */ k, /** @type {string} */ v, /** @type {any} */ o) { await new Promise(r => setTimeout(r, 5)); const x = { value: v, metadata: o?.metadata ?? null }; banco.set(k, x); copia.set(k, x); },
      async delete(/** @type {string} */ k) { banco.delete(k); copia.delete(k); },
      async list() { return { keys: [], list_complete: true, cursor: null }; },
      vence() { copia.clear(); },
    };
    return kv;
  };
  return { banco, local, lista: () => JSON.parse(banco.get('events')?.value || '[]') };
}
/** Dois locais que dividem os Durable Objects, como em produção. */
function doisLocais(/** @type {any[]} */ eventos) {
  const m = mundo(eventos);
  const aqui = withDurableObjects({ FOTOS: m.local(), SIGNING_SECRET: 's'.repeat(48) });
  return { ...m, aqui, la: { ...aqui, FOTOS: m.local() } };
}
const ctx = () => { /** @type {Promise<any>[]} */ const p = []; return { waitUntil(/** @type {Promise<any>} */ x) { p.push(x); }, p }; };
/** Um pedido num isolate novo: em outro local da Cloudflare, a memória também é outra. */
async function pede(/** @type {any} */ env, /** @type {string} */ url, /** @type {any} */ corpo, { cookie = '__Host-session=' + 'a'.repeat(64), metodo = 'POST', c = ctx() } = {}) {
  vi.resetModules();
  const w = (await import('../src/index.js')).default;
  const forma = typeof corpo === 'string';
  return w.fetch(new Request(url, { method: metodo, headers: { Cookie: cookie, 'User-Agent': 'x', Origin: new URL(url).origin, 'CF-Connecting-IP': '203.0.113.9', 'Content-Type': forma ? 'application/x-www-form-urlencoded' : 'application/json' }, body: forma ? corpo : JSON.stringify(corpo) }), env, /** @type {any} */ (c));
}
const oculta = (/** @type {any} */ env, /** @type {string} */ foto, slug = 'festa') => pede(env, SITE + '/api/galeria/ocultar', { slug, foto, oculta: true });

beforeEach(() => { resetDegraded(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('duas mudanças quase juntas: as duas ficam', () => {
  it('duas fotos ocultadas ao mesmo tempo', async () => {
    const m = doisLocais([festa]);
    const r = await Promise.all([oculta(m.aqui, A), oculta(m.aqui, B)]);
    expect(r.map(x => x.status)).toEqual([200, 200]);
    expect(m.lista()[0].fotosOcultas.sort()).toEqual([A, B]);
  });

  it('a segunda sai de um local que ainda tem a cópia antiga da lista', async () => {
    const m = doisLocais([festa]);
    await m.la.FOTOS.get('events');
    expect((await oculta(m.aqui, A)).status).toBe(200);
    expect(JSON.parse(await m.la.FOTOS.get('events'))[0].fotosOcultas).toBeUndefined();
    const r = await oculta(m.la, B);
    expect((await r.json()).ocultas).toEqual([A, B]);
    expect(m.lista()[0].fotosOcultas).toEqual([A, B]);
  });

  it('a editora oculta uma foto do álbum enquanto o dono muda outro projeto', async () => {
    const ev = { ...album };
    expect(await aplicaSenhaEditora({ editoraSenhaNova: 'mag-edita-2026' }, ev)).toBe('');
    const m = doisLocais([ev, festa]);
    const entrou = await pede(m.la, ALBUM + '/api/editora/entrar', 'slug=entrenos2026&senha=mag-edita-2026', { cookie: '' });
    const cookie = String(entrou.headers.get('Set-Cookie')).split(';')[0];
    await m.la.FOTOS.get('events');
    const [doDono, daEditora] = await Promise.all([
      pede(m.aqui, SITE + '/api/events/2', { visible: false }, { metodo: 'PUT' }),
      pede(m.la, ALBUM + '/api/galeria/ocultar', { slug: 'entrenos2026', foto: A, oculta: true }, { cookie }),
    ]);
    expect([doDono.status, daEditora.status]).toEqual([200, 200]);
    const [a, f] = m.lista();
    expect(a.fotosOcultas).toEqual([A]);
    expect(f.visible).toBe(false);
  });

  it('o mesmo projeto, com o formulário aberto antes: 409, e a mudança do outro fica', async () => {
    const m = doisLocais([{ ...festa, updatedAt: '2026-12-01T00:00:00.000Z' }]);
    await m.la.FOTOS.get('events');
    expect((await oculta(m.aqui, A)).status).toBe(200);
    const r = await pede(m.la, SITE + '/api/events/2', { title: 'Outra', updatedAt: '2026-12-01T00:00:00.000Z' }, { metodo: 'PUT' });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatch(/mudou depois que você o abriu/);
    expect(m.lista()[0]).toMatchObject({ title: 'Festa', fotosOcultas: [A] });
  });

  it('a prestação de contas: o lançamento feito de outro lugar não some', async () => {
    const m = doisLocais([]);
    const lanca = (/** @type {any} */ env, /** @type {number} */ rev, /** @type {string} */ valor) => pede(env, SITE + '/api/contas', { acao: 'salvar', rev, lancamento: { tipo: 'doacao', data: '2026-12-01', valor } });
    const um = await (await lanca(m.aqui, 0, '10,00')).json();
    await m.la.FOTOS.get('contas');
    expect((await lanca(m.aqui, um.rev, '20,00')).status).toBe(200);
    // O painel do outro lugar abriu com a versão 1, e o KV de lá também está nela.
    expect((await lanca(m.la, um.rev, '30,00')).status).toBe(409);
    expect(JSON.parse(m.banco.get('contas').value).lancamentos.map((/** @type {any} */ l) => l.centavos)).toEqual([1000, 2000]);
  });
});

/**
 * Outra pessoa grava bem no meio: depois de o pedido ler a chave, antes de ele
 * gravar. `outra` roda uma vez só.
 */
function noMeio(/** @type {any} */ env, /** @type {string} */ chave, /** @type {() => Promise<void>} */ outra) {
  const le = env.FOTOS.getWithMetadata;
  let foi = false;
  env.FOTOS.getWithMetadata = async (/** @type {string} */ k) => {
    const r = await le(k);
    if (k === chave && !foi) { foi = true; await outra(); }
    return r;
  };
}
const outroProjeto = (/** @type {any} */ m) => async () => {
  const l = await getEvents(m.la, true);
  l.push({ ...album, title: 'Criado no meio' });
  await saveEvents(m.la, l);
};

describe('outra gravação bem no meio do pedido', () => {
  it('decidir um pedido de remoção: a foto sai, o pedido fecha, e o outro projeto fica', async () => {
    const m = doisLocais([festa]);
    const id = 'c'.repeat(16);
    await m.aqui.FOTOS.put(`removal_request:${id}`, JSON.stringify({ id, origem: 'galeria', eventId: '2', eventSlug: 'festa', fotoId: A, nome: 'x', email: '', createdAt: '2026-12-01T00:00:00.000Z', resolved: false }));
    noMeio(m.aqui, 'events', outroProjeto(m));
    const r = await pede(m.aqui, `${SITE}/api/removal-requests/${id}/resolve`, { desfecho: 'removida' }, { metodo: 'PUT' });
    expect(r.status).toBe(200);
    expect((await r.json()).resolved).toBe(true);
    expect(m.lista().map((/** @type {any} */ e) => [e.title, e.fotosOcultas])).toEqual([['Festa', [A]], ['Criado no meio', undefined]]);
  });

  it('restaurar um backup: o projeto criado no meio não some', async () => {
    const m = doisLocais([festa]);
    noMeio(m.aqui, 'events', outroProjeto(m));
    const r = await pede(m.aqui, SITE + '/api/backup/restore', { events: [{ ...festa, id: '9', slug: 'antiga', title: 'Do backup' }] });
    expect(await r.json()).toMatchObject({ ok: true, added: 1 });
    expect(m.lista().map((/** @type {any} */ e) => e.title).sort()).toEqual(['Criado no meio', 'Do backup', 'Festa']);
  });

  it('excluir uma categoria: ela sai da lista e do projeto, na mesma resposta', async () => {
    const m = doisLocais([{ ...festa, category: 'Ensaio' }]);
    noMeio(m.aqui, 'events', outroProjeto(m));
    const r = await pede(m.aqui, SITE + '/api/categories/delete', { name: 'Ensaio' });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ cleared: 1 });
    expect(m.lista()[0].category).toBe('');
    expect(JSON.parse(m.banco.get('categories').value)).not.toContain('Ensaio');
  });

  it('a prestação de contas: diz que mudou em outra aba, e não que o banco caiu', async () => {
    const m = doisLocais([]);
    noMeio(m.aqui, 'contas', async () => {
      const c = await getContas(m.la, true);
      c.rev++; c.nota = 'Do outro aparelho';
      await gravaContas(m.la, c);
    });
    const r = await pede(m.aqui, SITE + '/api/contas', { acao: 'ajustar', rev: 0, nota: 'Daqui' });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatch(/mudaram em outra aba/);
    expect(JSON.parse(m.banco.get('contas').value).nota).toBe('Do outro aparelho');
  });

  it('o healthz mede só o KV: não pergunta a versão a ninguém', async () => {
    const m = doisLocais([festa]);
    m.aqui.RATELIMIT._resetCalls();
    expect((await (await import('../src/index.js')).default.fetch(new Request(SITE + '/api/healthz'), m.aqui, /** @type {any} */ (ctx()))).status).toBe(200);
    expect(m.aqui.RATELIMIT._calls()).not.toContain('leVersao');
  });
});

describe('o que não pode sair do lugar quando o pedido é refeito', () => {
  it('quem saiu da lista de e-mails perde a entrada, mesmo com outra gravação no meio', async () => {
    // A geração sobe porque alguém saiu da lista. Gravada a lista e refeito o
    // pedido, ninguém mais teria saído, e o cookie dessa pessoa seguiria valendo.
    const m = doisLocais([festa]);
    /** @type {string[]} */
    const ordem = [];
    const eventos = await getEvents(m.aqui, true);
    expect(await saveEvents(m.la, await getEvents(m.la, true))).toBeNull();
    await expect(saveEvents(m.aqui, eventos, { antes: async () => { ordem.push('lista de e-mails'); return null; } })).rejects.toThrow(MudouNoMeio);
    expect(ordem).toEqual([]);
    const fonte = readFileSync(new URL('../src/rota-projetos.js', import.meta.url), 'utf8');
    expect(fonte.match(/salvaListaDoControle\(env/g)).toHaveLength(2);
    expect(fonte.match(/antes: \(\) => salvaListaDoControle\(env/g)).toHaveLength(2);
  });

  it('a resposta de `antes` para tudo: nada é gravado, e a vez volta', async () => {
    const m = doisLocais([festa]);
    const eventos = await getEvents(m.aqui, true);
    eventos[0].title = 'Não era para gravar';
    const r = await saveEvents(m.aqui, eventos, { antes: async () => new Response('não', { status: 400 }) });
    expect(r?.status).toBe(400);
    expect(m.lista()[0].title).toBe('Festa');
    expect(await saveEvents(m.aqui, await getEvents(m.aqui, true))).toBeNull();
  });

  it('o corpo do pedido pode ser lido de novo, e cada leitura dá um objeto novo', async () => {
    const pedido = new Request(SITE, { method: 'POST', body: '{"a":[1]}' });
    const um = await readJsonBody(pedido);
    um?.a.push(2);
    expect(await readJsonBody(pedido)).toEqual({ a: [1] });
  });

  it('a lista que se está mudando não é a que os visitantes veem', async () => {
    const m = doisLocais([festa]);
    const eventos = await getEvents(m.aqui, true);
    eventos[0].visible = false;
    expect((await getEvents(m.aqui))[0].visible).toBe(true);
  });

  it('toda rota que regrava a lista ou as contas passa por `insiste`', () => {
    const src = new URL('../src/', import.meta.url);
    const roteador = readFileSync(new URL('index.js', src), 'utf8');
    /** @type {string[]} */
    const faltam = [];
    let vistas = 0;
    for (const arq of readdirSync(src).filter(f => f.endsWith('.js') && !['index.js', 'projetos.js', 'gravacao.js'].includes(f))) {
      const partes = readFileSync(new URL(arq, src), 'utf8').split(/^(?=(?:export )?(?:async )?function )/m);
      const nome = (/** @type {string} */ p) => /^(?:export )?(?:async )?function (\w+)/.exec(p)?.[1] || '';
      // Quem insiste por dentro, com a gravação dentro do `insiste`, não precisa do roteador.
      const porDentro = (/** @type {string} */ p) => (p.match(/\b(?:saveEvents|gravaContas)\(env/g) || []).length === 1 && /\breturn insiste\(ctx, async \(\) => \{[^]*?\bsaveEvents\(env[^]*?\n {2}\}\);/.test(p);
      let quem = partes.filter(p => /\b(saveEvents|gravaContas)\(env/.test(p) && nome(p) !== 'gravaContas' && !porDentro(p)).map(nome);
      // Função interna (não é a rota): quem a chama é que passa pelo roteador.
      quem = quem.flatMap(n => (n.startsWith('handle') ? [n] : partes.filter(p => p.includes(`${n}(`) && nome(p) !== n).map(nome)));
      for (const n of quem) { vistas++; if (!roteador.includes(`insiste(ctx, () => ${n}(`)) faltam.push(`${arq}: ${n}`); }
    }
    expect(vistas).toBeGreaterThan(14);
    expect(faltam).toEqual([]);
  });
});

describe('a vez de gravar', () => {
  const nota = vi.fn();
  const env = () => withDurableObjects({ FOTOS: mundo([]).local() });
  const objeto = (/** @type {any} */ e) => e.RATELIMIT.get('versao:x');

  /** Partiu da versão `rev`; `null`: de um texto sem número, com o objeto em `visto`. */
  const de = (/** @type {number | null} */ rev, /** @type {number | null} */ visto = rev) => ({ rev, visto });

  it('uma de cada vez: a segunda espera, e quem partiu da velha refaz', async () => {
    const o = objeto(env());
    expect(await o.leVersao()).toEqual({ rev: 0, texto: '' });
    expect(await o.reservaVersao(de(null, 0), 1000, 1000)).toEqual({ ok: true, rev: 1 });
    expect(await o.reservaVersao(de(null, 0), 1000, 1000)).toEqual({ ok: false, rev: 0, motivo: 'ocupada' });
    expect(await o.confirmaVersao(1, 'um')).toBe(true);
    expect(await o.leVersao()).toEqual({ rev: 1, texto: 'um' });
    expect(await o.reservaVersao(de(0), 1000, 1000)).toEqual({ ok: false, rev: 1, motivo: 'velha' });
    expect(await o.reservaVersao(de(1), 1000, 1000)).toEqual({ ok: true, rev: 2 });
    expect(await o.confirmaVersao(1, 'velho')).toBe(false);
  });

  it('texto sem número: passa se ninguém gravou desde a leitura', async () => {
    const o = objeto(env());
    await o.reservaVersao(de(null, 0), 1000, 1000); await o.confirmaVersao(1, 'um');
    expect(await o.reservaVersao(de(null, 0), 1000, 1000)).toEqual({ ok: false, rev: 1, motivo: 'velha' });
    expect(await o.reservaVersao(de(null, 1), 1000, 1000)).toEqual({ ok: true, rev: 2 });
    await o.soltaVersao(2);
    // Não deu para perguntar ao objeto na leitura: grava-se como antes.
    expect(await o.reservaVersao(de(null, null), 1000, 1000)).toEqual({ ok: true, rev: 2 });
  });

  it('quem sumiu no meio prende por pouco tempo, e a gravação dele não se perde', async () => {
    vi.useFakeTimers({ now: 1e12 });
    const o = objeto(env());
    await o.reservaVersao(de(null, 0), 1000, 1000); await o.confirmaVersao(1, 'um');
    expect((await o.reservaVersao(de(1), VEZ_DE_GRAVAR_MS, VEZ_SUMIDA_MS)).rev).toBe(2); // e a aba fecha
    vi.advanceTimersByTime(VEZ_DE_GRAVAR_MS - 1);
    expect(await o.reservaVersao(de(1), VEZ_DE_GRAVAR_MS, VEZ_SUMIDA_MS)).toMatchObject({ motivo: 'ocupada' });
    vi.advanceTimersByTime(1);
    // Um local com a cópia velha não passa por cima do que talvez tenha chegado.
    expect(await o.reservaVersao(de(1), VEZ_DE_GRAVAR_MS, VEZ_SUMIDA_MS)).toMatchObject({ motivo: 'velha' });
    // Quem já leu a versão 2 do KV passa.
    expect(await o.reservaVersao(de(2, 1), 1, VEZ_SUMIDA_MS)).toEqual({ ok: true, rev: 3 });
    vi.advanceTimersByTime(VEZ_SUMIDA_MS + 1);
    // E se ela nunca chegou, passado o prazo o painel volta a gravar.
    expect(await o.reservaVersao(de(1), 1, VEZ_SUMIDA_MS)).toEqual({ ok: true, rev: 4 });
  });

  it('o KV recusou: a vez volta na hora, e nada é dito como salvo', async () => {
    const e = env();
    e.FOTOS.put = async () => { throw new Error('KV PUT failed: 500 Internal Server Error'); };
    await expect(gravaVersionado(e, 'x', null, () => 'um', nota)).rejects.toThrow('500');
    expect(await objeto(e).reservaVersao(de(null, 0), 1, 1)).toEqual({ ok: true, rev: 1 });
  });

  it('duas gravações no mesmo segundo: o KV recusa a segunda (429), e ela espera a vez', async () => {
    vi.useFakeTimers();
    const e = env();
    const de = e.FOTOS.put;
    let n = 0;
    e.FOTOS.put = async (/** @type {any[]} */ ...a) => { if (++n === 1) throw new Error('KV PUT failed: 429 Too Many Requests'); return de(...a); };
    const p = gravaVersionado(e, 'x', null, () => 'um', nota);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toMatchObject({ gravou: true, versao: { rev: 1 } });
    expect(n).toBe(2);
  });

  it('sem o objeto, grava como antes e deixa registrado', async () => {
    const m = mundo([festa]);
    const e = { FOTOS: m.local(), RATELIMIT: brokenDONamespace() };
    const eventos = await getEvents(/** @type {any} */ (e), true);
    eventos[0].title = 'Nova';
    await saveEvents(/** @type {any} */ (e), eventos);
    expect(m.lista()[0].title).toBe('Nova');
    expect(m.banco.get('events')?.metadata).toBeNull(); // sem a vez, não há número a dar
    expect(JSON.stringify(degradedHealth())).toContain('conferência de versão');
    const semNada = { FOTOS: m.local() };
    await saveEvents(/** @type {any} */ (semNada), await getEvents(/** @type {any} */ (semNada), true));
  });

  it('a primeira gravação numerada parte de uma lista sem número', async () => {
    const m = doisLocais([festa]);
    m.banco.set('events', { value: JSON.stringify([festa]), metadata: null });
    expect((await oculta(m.aqui, A)).status).toBe(200);
    expect(m.banco.get('events')?.metadata).toEqual({ rev: 1 });
    expect((await oculta(m.aqui, B)).status).toBe(200);
    expect(m.banco.get('events')?.metadata).toEqual({ rev: 2 });
    expect(m.lista()[0].fotosOcultas).toEqual([A, B]);
  });

  it('KV editado à mão (sem número): vale o KV', async () => {
    const m = doisLocais([festa]);
    await saveEvents(m.aqui, await getEvents(m.aqui, true));
    m.banco.set('events', { value: JSON.stringify([{ ...festa, title: 'À mão' }]), metadata: null });
    m.aqui.FOTOS.vence();
    const eventos = await getEvents(m.aqui, true);
    expect(eventos[0].title).toBe('À mão');
    eventos[0].visible = false;
    await saveEvents(m.aqui, eventos);
    expect(m.lista()[0]).toMatchObject({ title: 'À mão', visible: false });
  });

  it('texto grande demais para o objeto: sem cópia, mas a versão segue conferida', async () => {
    const m = mundo([]);
    const aqui = withDurableObjects({ FOTOS: m.local() });
    const la = { ...aqui, FOTOS: m.local() };
    await gravaVersionado(aqui, 'x', null, () => 'pequeno', nota);
    await la.FOTOS.get('x');
    await gravaVersionado(aqui, 'x', de(1), () => 'g'.repeat(COPIA_VERSAO_MAX + 1), nota);
    const atrasada = await leVersionado(la, 'x', { nota });
    expect(atrasada).toEqual({ texto: 'pequeno', versao: { rev: 1, visto: 2 } });
    await expect(gravaVersionado(la, 'x', atrasada.versao, () => 'por cima', nota)).rejects.toThrow(MudouNoMeio);
    expect(m.banco.get('x')?.value.length).toBe(COPIA_VERSAO_MAX + 1);
  });

  it('não deu para refazer: 409 dizendo que nada foi salvo, sem e-mail de erro', async () => {
    const m = doisLocais([festa]);
    await m.aqui.RATELIMIT.get('versao:events').reservaVersao(de(1), 60_000, 60_000);
    vi.useFakeTimers();
    vi.resetModules();
    const w = (await import('../src/index.js')).default;
    const c = ctx();
    const p = w.fetch(new Request(SITE + '/api/galeria/ocultar', { method: 'POST', headers: { Cookie: '__Host-session=' + 'a'.repeat(64), 'User-Agent': 'x', Origin: SITE, 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: 'festa', foto: A, oculta: true }) }), m.aqui, /** @type {any} */ (c));
    await vi.advanceTimersByTimeAsync(15_000);
    const r = await p;
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatch(/^Nada foi salvo/);
    expect(m.lista()[0].fotosOcultas).toBeUndefined();
    // O alerta por e-mail sai do mesmo lugar que registra o erro: não é um erro.
    expect(vi.mocked(console.error).mock.calls.flat().filter(x => x instanceof Error)).toEqual([]);
  });

  it('outro erro não é refeito', async () => {
    const t = vi.fn(async () => { throw new Error('outro'); });
    await expect(insiste(null, t)).rejects.toThrow('outro');
    expect(t).toHaveBeenCalledTimes(1);
  });
});
