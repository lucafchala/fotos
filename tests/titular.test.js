// "Quais dados meus você tem?" (LGPD, art. 18, I e II, e art. 19): a busca em todos os
// lugares e a resposta pronta (6.32.0, #531). O que falha calado aqui: um lugar que não
// respondeu virar "não há registro", o dado de outra pessoa ir junto na resposta, e um
// lugar novo que ninguém lembrou de procurar.
// Nomes, e-mails e telefones FICTÍCIOS.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import worker from '../src/index.js';
import { comparaNome, comparaTelefone, lePessoa, textoDaResposta, TITULAR_ACHADOS_MAX } from '../src/titular.js';
import { resetDegraded } from '../src/degradacao.js';
import { sessionRecord } from '../src/sessao.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';

const SITE = 'https://fotos.lucafchala.com', T = 'a'.repeat(64);
const ANA = { nome: 'Ana Beltrana Souza', email: 'ana.beltrana@gmail.com', telefone: '(11) 90000-1234' };

/** @type {ReturnType<typeof d1Sqlite>} */
let db;
/** @type {any} */
let env;
/** @type {Map<string, string>} */
let kv;
/** @type {string[]} */
let gravou;

/** Uma linha em qualquer tabela. @param {string} tabela @param {Record<string, any>} linha */
const poe = (tabela, linha) => db.sqlite.prepare(`INSERT INTO ${tabela} (${Object.keys(linha).join(',')}) VALUES (${Object.keys(linha).map(() => '?').join(',')})`).run(...Object.values(linha));
const pedido = (/** @type {string} */ id, x = {}) => kv.set(`removal_request:${id}`, JSON.stringify({ id, eventSlug: 'festa', eventTitle: 'Festa Junina', method: 'number', value: '42', email: 'outra@example.com', phone: '', message: '', resolved: false, createdAt: '2026-12-10T15:00:00.000Z', ...x }));
const aceite = (/** @type {string} */ id, /** @type {string | null} */ nome, x = {}) => poe('image_use_consent', { id, created_at: '2026-11-02T18:30:00.000Z', event_slug: 'festa', event_title: 'Festa Junina', drive_target: 'full', terms_version: '2026-10-01', consent_text: 'Li e aceito.', consenter_name: nome, turnstile_ok: 1, ip: '203.0.113.7', city: 'São Paulo', region: 'SP', country: 'BR', user_agent: 'Navegador X', ...x });

beforeEach(() => {
  resetDegraded();
  db = d1Sqlite();
  gravou = [];
  kv = new Map(Object.entries({
    events: JSON.stringify([
      { id: '1', slug: 'festa', title: 'Festa Junina', accessType: 'public', visible: true, galeriaCreditos: 'camera a = Beto Fulano <beto@example.com>' },
      { id: '2', slug: 'gala', title: 'Baile de Gala', accessType: 'public', visible: true, galeriaCreditos: '' },
    ]),
    [`admin_session:${T}`]: sessionRecord(new Request(SITE, { headers: { 'User-Agent': 'x' } })),
  }));
  env = withDurableObjects({
    CONSENT_DB: db,
    FOTOS: {
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, kv.get(x) ?? null])) : (kv.get(k) ?? null); },
      async getWithMetadata(/** @type {string} */ k) { return { value: kv.get(k) ?? null, metadata: null }; },
      async put(/** @type {string} */ k, /** @type {string} */ v) { gravou.push(k); kv.set(k, v); },
      async delete(/** @type {string} */ k) { gravou.push(k); kv.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
    },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const ctx = /** @type {any} */ ({ waitUntil() {}, passThroughOnException() {} });
/** @param {any} corpo @param {Record<string, string>} [cabecalhos] */
const pede = async (corpo, cabecalhos = {}) => {
  const r = await worker.fetch(new Request(`${SITE}/api/titular`, { method: 'POST', headers: { Cookie: `__Host-session=${T}`, 'User-Agent': 'x', 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin', ...cabecalhos }, body: JSON.stringify(corpo) }), env, ctx);
  return { status: r.status, headers: r.headers, json: /** @type {any} */ (await r.json()) };
};
const achados = (/** @type {any} */ json, /** @type {string} */ id) => (json.grupos.find((/** @type {any} */ g) => g.id === id) || { achados: [] }).achados;

/** A mesma pessoa em cada um dos oito lugares, com outra ao lado em todos. */
function semeia() {
  pedido('p-ana', { email: 'anabeltrana+site@gmail.com', phone: '11 90000-1234', motivo: 'eu', message: 'Não quero esta foto.', fotoNome: 'DSC_1.jpg', resolved: true, resolvedAt: '2026-12-11T15:00:00.000Z', desfecho: 'removida' });
  pedido('p-outra', { message: 'Sou o pai da Carla.' });
  aceite('c-ana', 'ana beltrana de souza');
  aceite('c-outra', 'Carla Outra', { user_agent: 'Navegador da Carla' });
  aceite('c-sem', null);
  aceite('c-acesso', 'Ana Beltrana Souza', { drive_target: 'acesso', ip: '', city: '', region: '', country: '', user_agent: '' });
  for (const [k, nome] of [['ana', 'Ana Beltrana Souza'], ['outra', 'Carla Outra']]) {
    poe('acesso_pedido', { id: `a-${k}`, slug: 'gala', nome, recado: 'Da turma', aparelho: 'iPhone · Safari', status: 'pendente', criado_em: '2026-12-20T10:00:00.000Z' });
    poe('acesso_pessoa', { id: `e-${k}`, slug: 'gala', nome, chave: nome.toLowerCase(), na_lista: 1, criada_em: '2026-12-01T10:00:00.000Z' });
    poe('acesso_aparelho', { id: `d-${k}`, slug: 'gala', pessoa: `e-${k}`, descricao: `Aparelho de ${k}`, criado_em: '2026-12-01T10:00:00.000Z' });
  }
  poe('acesso_lista', { slug: 'gala', nomes: 'Carla Outra\nAna Beltrana Souza', atualizada_em: '2026-12-01T10:00:00.000Z' });
  poe('controle_email', { slug: 'festa', entradas: JSON.stringify([{ k: 'e:anabeltrana@gmail.com', t: 'ana.beltrana@gmail.com' }, { k: 'e:outra@example.com', t: 'outra@example.com' }, { k: 'd:example.com', t: '@example.com' }]) });
  const ev = JSON.parse(String(kv.get('events')));
  ev[0].galeriaCreditos += '\ncamera b = Ana Beltrana Souza <ana.beltrana@gmail.com>';
  ev[1].galeriaCreditos = 'fotos = Ana Beltrana Souza <ana.beltrana@gmail.com>';
  kv.set('events', JSON.stringify(ev));
  for (const [foto, texto] of [['F1', 'turma ana beltrana souza 3b'], ['F2', 'anabeltrana souza'], ['F3', 'souza beltrana ana'], ['F4', 'carla outra']]) {
    poe('busca_foto', { slug: 'festa', foto: `${foto}_1234567890`, texto, em: '2026-12-01T10:00:00.000Z' });
  }
}

describe('quando dois nomes ou telefones são da mesma pessoa', () => {
  it.each(/** @type {[string, string, string][]} */ ([
    ['Ana Souza', 'ANA  SOUZA', 'igual'], ['Ana de Souza', 'ana souza', 'igual'], ['José Araújo', 'jose araujo', 'igual'],
    ['Ana Souza', 'Ana Maria Souza', 'parecido'], ['Ana M. Souza', 'Ana Maria Souza', 'parecido'], ['Ana Souza', 'Ana', 'parecido'],
    ['Ana', 'Ana', 'parecido'], ['Ana', 'Ana Souza', 'parecido'], ['Souza Ana', 'Ana Souza', 'parecido'],
    ['Ana Souza', 'Ana Lima', ''], ['Ana Souza', 'Mariana Souza', ''], ['Ana Souza', '', ''], ['', 'Ana Souza', ''], ['de', 'Ana de Souza', ''],
  ]))('%s × %s: %s', (a, b, esperado) => { expect(comparaNome(a, b)).toBe(esperado); });

  it.each(/** @type {[string, string, string][]} */ ([
    ['(11) 90000-1234', '+55 11 90000 1234', 'igual'], ['011900001234', '+55 11 90000-1234', 'igual'], ['90000-1234', '11 90000-1234', 'parecido'],
    ['(11) 90000-1234', '(21) 90000-1234', ''], ['1234', '11 90000-1234', ''], ['(11) 90000-1234', '', ''],
  ]))('%s × %s: %s', (a, b, esperado) => { expect(comparaTelefone(a, b)).toBe(esperado); });
});

describe('a busca', () => {
  it('acha a pessoa nos oito lugares, e só ela', async () => {
    semeia();
    const { status, headers, json } = await pede(ANA);
    expect(status).toBe(200);
    expect(headers.get('Cache-Control')).toBe('no-store');
    expect(json.falhas).toEqual([]);
    expect(json.grupos.map((/** @type {any} */ g) => g.id)).toEqual(['pedidos', 'aceites', 'acesso', 'pessoas', 'listas', 'emails', 'creditos', 'textos']);
    expect(json.grupos.map((/** @type {any} */ g) => g.achados.length)).toEqual([1, 2, 1, 1, 1, 1, 1, 1]);
    for (const alheio of ['Carla', 'outra@example.com', 'Aparelho de outra', 'Beto']) expect(JSON.stringify(json), alheio).not.toContain(alheio);
    for (const g of json.grupos) expect(g.achados.every((/** @type {any} */ a) => a.igual), g.id).toBe(g.id !== 'textos');
  });

  it('cada achado diz o que está guardado, em português', async () => {
    semeia();
    const { json } = await pede(ANA);
    expect(achados(json, 'pedidos')[0]).toEqual({
      id: 'pedido:p-ana', igual: true, titulo: 'Pedido de 10/12/2026, 12:00',
      linhas: [['Projeto', 'Festa Junina'], ['E-mail', 'anabeltrana+site@gmail.com'], ['Telefone', '11 90000-1234'], ['Foto', 'DSC_1.jpg'], ['Motivo', 'Sou eu na foto'], ['Mensagem', 'Não quero esta foto.'], ['Situação', 'respondido em 11/12/2026, 12:00: a foto foi removida']],
    });
    const [drive, acesso] = ['aceite:c-ana', 'aceite:c-acesso'].map(id => achados(json, 'aceites').find((/** @type {any} */ a) => a.id === id));
    expect(drive.titulo).toBe('Abriu as fotos no Google Drive em 02/11/2026, 15:30');
    expect(drive.linhas).toContainEqual(['Endereço IP', '203.0.113.7']);
    expect(drive.linhas).toContainEqual(['Lugar aproximado', 'São Paulo, SP, BR']);
    expect(acesso.titulo).toMatch(/^Pediu acesso em /);
    expect(acesso.linhas.map((/** @type {any} */ l) => l[0])).toEqual(['Projeto', 'Nome', 'Texto aceito', 'Versão dos Termos', 'Verificação']);
    expect(achados(json, 'acesso')[0].linhas).toEqual([['Projeto', 'Baile de Gala'], ['Nome', 'Ana Beltrana Souza'], ['Recado', 'Da turma'], ['Aparelho', 'iPhone · Safari'], ['Situação', 'esperando a decisão'], ['Fotos do rosto', 'três, ainda guardadas']]);
    expect(achados(json, 'pessoas')[0].linhas).toContainEqual(['Aparelhos', 'Aparelho de ana (desde 01/12/2026, 07:00)']);
    expect(achados(json, 'creditos')[0].linhas).toEqual([['Nome', 'Ana Beltrana Souza'], ['E-mail para avisos', 'ana.beltrana@gmail.com'], ['Projetos', 'Festa Junina; Baile de Gala']]);
    // "anabeltrana souza" é outra palavra; a ordem das palavras não importa.
    expect(achados(json, 'textos')[0].linhas).toEqual([['Fotos com o nome escrito', '2'], ['Endereços', `${SITE}/galeria/festa?foto=F1_1234567890 ${SITE}/galeria/festa?foto=F3_1234567890`]]);
  });

  it('o pedido de acesso conta a decisão, a comparação e se as fotos do rosto ainda existem', async () => {
    const base = { slug: 'gala', nome: ANA.nome, criado_em: '2026-12-20T10:00:00.000Z', decidido_em: '2026-12-21T10:00:00.000Z' };
    poe('acesso_pedido', { ...base, id: 'x1', status: 'aprovado', auto: 1, conferencia: JSON.stringify({ fotos: 3, talvez: 0, em: '2026-12-20T10:00:00.000Z' }) });
    poe('acesso_pedido', { ...base, id: 'x2', status: 'aprovado', auto: 2 });
    poe('acesso_pedido', { ...base, id: 'x3', status: 'recusado', conferencia: JSON.stringify({ presenca: 'saiu', em: '2026-12-20T10:00:00.000Z' }) });
    const { json } = await pede({ nome: ANA.nome });
    const de = (/** @type {string} */ id) => Object.fromEntries(achados(json, 'acesso').find((/** @type {any} */ a) => a.id === `acesso:${id}`).linhas);
    expect(de('x1')).toMatchObject({ Situação: 'aprovado na hora, pela comparação do rosto em 21/12/2026, 07:00', 'Comparação do rosto': 'o rosto aparece em 3 fotos do evento', 'Fotos do rosto': 'três, ainda guardadas' });
    expect(de('x2')['Fotos do rosto']).toBe('já apagadas');
    expect(de('x3')).toMatchObject({ Situação: 'recusado em 21/12/2026, 07:00', 'Comparação do rosto': 'o rosto está entre os de quem saiu da busca', 'Fotos do rosto': 'já apagadas' });
  });

  it('o parecido aparece depois do igual e sem marca; o nome na mensagem de outra pessoa, também', async () => {
    aceite('c1', 'Ana', { created_at: '2026-12-01T10:00:00.000Z' });
    aceite('c2', 'Ana Beltrana Souza');
    pedido('p1', { message: 'Tirem a foto da minha filha Ana Beltrana de Souza, por favor.' });
    const { json } = await pede({ nome: ANA.nome });
    expect(achados(json, 'aceites').map((/** @type {any} */ a) => [a.id, a.igual])).toEqual([['aceite:c2', true], ['aceite:c1', false]]);
    expect(achados(json, 'pedidos').map((/** @type {any} */ a) => [a.id, a.igual])).toEqual([['pedido:p1', false]]);
  });

  it('pelo e-mail, vale a caixa de entrada; pelo telefone sem DDD, só parece', async () => {
    pedido('p1', { email: 'anabeltrana+site@gmail.com' });
    pedido('p2', { phone: '90000-1234' });
    expect(achados((await pede({ email: ANA.email })).json, 'pedidos').map((/** @type {any} */ a) => [a.id, a.igual])).toEqual([['pedido:p1', true]]);
    expect(achados((await pede({ telefone: ANA.telefone })).json, 'pedidos').map((/** @type {any} */ a) => [a.id, a.igual])).toEqual([['pedido:p2', false]]);
  });

  it('um primeiro nome sozinho não traz todas as fotos em que ele está escrito', async () => {
    semeia();
    expect(achados((await pede({ nome: 'Carla' })).json, 'textos')).toEqual([]);
  });

  it('da foto removida há mais de 180 dias não sobra dado de ninguém, e ela não aparece', async () => {
    kv.set('removal_request:velho', JSON.stringify({ id: 'velho', soFoto: true, fotoNome: 'x.jpg', email: ANA.email }));
    expect((await pede(ANA)).json).toEqual({ grupos: [], falhas: [] });
  });

  it('nome comum demais: os 60 primeiros, os iguais na frente, e quantos ficaram de fora', async () => {
    for (let i = 0; i < 70; i++) aceite(`h${i}`, `Ana Pessoa${i}`);
    aceite('certa', 'Ana Beltrana', { created_at: '2020-01-01T00:00:00.000Z' });
    const { json } = await pede({ nome: 'Ana' });
    const [g] = json.grupos;
    expect([g.achados.length, g.mais]).toEqual([TITULAR_ACHADOS_MAX, 11]);
    expect(g.achados.every((/** @type {any} */ a) => a.linhas.length > 3)).toBe(true);
    // O igual vem inteiro mesmo sendo o mais antigo de todos.
    for (let i = 0; i < 70; i++) aceite(`b${i}`, `Ana Beltrana Pessoa${i}`);
    const [exato] = (await pede({ nome: 'Ana Beltrana' })).json.grupos[0].achados;
    expect(exato).toMatchObject({ id: 'aceite:certa', igual: true });
    expect(exato.linhas).toContainEqual(['Nome', 'Ana Beltrana']);
  });
});

describe('a resposta', () => {
  it('leva só o que foi marcado, com para que serve, de onde veio e até quando fica', async () => {
    semeia();
    aceite('c-parecida', 'Ana Souza', { city: 'Cidade da homônima' });
    const { json } = await pede(ANA);
    const escolhidos = json.grupos.flatMap((/** @type {any} */ g) => g.achados).filter((/** @type {any} */ a) => a.igual).map((/** @type {any} */ a) => a.id);
    const r = await pede({ ...ANA, escolhidos });
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const t = r.json.texto;
    expect(t).toContain('procurei no site por: Ana Beltrana Souza, ana.beltrana@gmail.com, (11) 90000-1234.');
    expect(t).toContain('1. PEDIDOS DE REMOÇÃO DE FOTO\nServem para achar a foto, atender ao pedido e responder. Você preencheu no site. Saem 180 dias depois da resposta;');
    expect(t).toContain('- Mensagem: Não quero esta foto.');
    expect(t).toContain('7. CRÉDITOS DE FOTOS');
    expect(t).not.toContain('NOME ESCRITO EM FOTOS');
    expect(t).not.toContain('Cidade da homônima');
    expect(t).not.toContain('Não há nenhum registro');
    for (const fim of ['O QUE NÃO DÁ PARA PROCURAR', 'COM QUEM O SITE DIVIDE', 'https://www.gov.br/anpd/']) expect(t).toContain(fim);
  });

  it('sem nada (ou sem nada que seja da pessoa), diz que não há registro', async () => {
    aceite('c1', 'Ana');
    const r = await pede({ nome: 'Ana Souza', escolhidos: [] });
    expect(r.json.texto).toContain('procurei no site por: Ana Souza. Não há nenhum registro com isso.');
    expect(textoDaResposta({ nome: 'Ana', email: '', telefone: '' }, [], new Date('2026-12-26T02:00:00Z'))).toContain('Em 25/12/2026, procurei');
  });

  it('o que mudou desde a busca não sai pela metade', async () => {
    aceite('c1', 'Ana Souza');
    const r = await pede({ nome: 'Ana Souza', escolhidos: ['aceite:c1', 'aceite:sumiu'] });
    expect([r.status, r.json.error]).toEqual([409, 'Algo mudou desde a busca. Procure de novo.']);
  });
});

describe('o que não respondeu não vira "não há registro"', () => {
  it('banco de dados fora: a busca diz o que faltou ler, e nenhuma resposta sai', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    semeia();
    env.CONSENT_DB = { prepare() { throw new Error(`D1 fora: ... LIKE '${ANA.nome}'`); } };
    const { json } = await pede(ANA);
    expect(json.falhas.sort()).toEqual(['as listas da turma', 'as listas de e-mails', 'o registro de aceites', 'o texto lido nas fotos', 'os acessos aprovados', 'os pedidos de acesso']);
    expect(json.grupos.map((/** @type {any} */ g) => g.id)).toEqual(['pedidos', 'creditos']);
    const r = await pede({ ...ANA, escolhidos: [] });
    expect(r.status).toBe(503);
    expect(r.json.texto).toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain('Beltrana');
  });

  it('KV fora: os pedidos e os créditos entram no que faltou ler', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    semeia();
    const { get } = env.FOTOS;
    env.FOTOS.list = async () => { throw new Error('KV fora'); };
    env.FOTOS.get = async (/** @type {any} */ k) => { if (k === 'events' || k === 'removal_requests') throw new Error('KV fora'); return get(k); };
    const { json } = await pede({ nome: ANA.nome });
    expect(json.falhas).toContain('os pedidos de remoção');
    expect(achados(json, 'aceites').length).toBeGreaterThan(0);
  });
});

describe('quem pode procurar', () => {
  it('sem sessão, 401; de outro site, 403; e nada do conteúdo', async () => {
    semeia();
    for (const [cab, status] of /** @type {[Record<string, string>, number][]} */ ([[{ Cookie: '' }, 401], [{ Cookie: 'editora=x' }, 401], [{ 'Sec-Fetch-Site': 'cross-site' }, 403]])) {
      const r = await pede(ANA, cab);
      expect(r.status).toBe(status);
      expect(JSON.stringify(r.json)).not.toContain('Beltrana');
    }
  });

  it('não grava nada, nem no KV nem no D1', async () => {
    semeia();
    gravou = [];
    const antes = db.sqlite.prepare('SELECT total_changes() AS n').get();
    await pede(ANA);
    await pede({ ...ANA, escolhidos: ['pedido:p-ana'] });
    expect(gravou).toEqual([]);
    expect(db.sqlite.prepare('SELECT total_changes() AS n').get()).toEqual(antes);
  });

  it.each(/** @type {[any, string][]} */ ([
    [{}, 'Escreva um nome, um e-mail ou um telefone.'], [{ nome: 'A' }, 'Escreva o nome com pelo menos duas letras.'], [{ nome: 'de' }, 'Escreva o nome com pelo menos duas letras.'],
    [{ email: 'ana@' }, 'Esse e-mail está incompleto.'], [{ telefone: '9000' }, 'Esse telefone está curto. Escreva com o DDD.'], [{ nome: ['x'] }, 'Escreva um nome, um e-mail ou um telefone.'],
  ]))('%j: %s', async (corpo, erro) => {
    expect(lePessoa(corpo)).toBe(erro);
    const r = await pede(corpo);
    expect([r.status, r.json.error]).toEqual([400, erro]);
  });
});

// Tabela nova do D1: decida aqui se ela guarda nome, e-mail ou telefone de alguém. Se
// guarda, ela entra em LUGARES (src/titular.js).
it('toda tabela do D1 é procurada, ou se sabe por que não', () => {
  const PROCURADAS = ['image_use_consent', 'acesso_pedido', 'acesso_pessoa', 'acesso_aparelho', 'acesso_lista', 'controle_email', 'busca_foto'];
  const SEM_PESSOA = {
    galeria_snapshot: 'a lista de arquivos do Drive; os autores são os dos créditos',
    galeria_apagadas: 'arquivos que sumiram, por 30 dias; os autores são os dos créditos',
    galeria_sumidas_pendentes: 'arquivos a conferir; os autores são os dos créditos',
    foto_previa: 'uns 25 bytes com as cores de cada foto: um borrão, que não mostra ninguém',
  };
  const pasta = new URL('../migrations/', import.meta.url);
  const tabelas = readdirSync(pasta).flatMap(f => [...readFileSync(new URL(f, pasta), 'utf8').matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)/g)].map(m => m[1]));
  expect(tabelas.sort()).toEqual([...PROCURADAS, ...Object.keys(SEM_PESSOA)].sort());
  const fonte = readFileSync(new URL('../src/titular.js', import.meta.url), 'utf8');
  for (const t of PROCURADAS) expect(fonte, t).toContain(`FROM ${t}`);
});
