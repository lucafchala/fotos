// Prestação de contas (v6.11.0). O que importa travar, porque erraria calado:
// a soma, o que a página pública NÃO pode mostrar (doação individual, o que
// falta devolver ao dono, o registro de mudanças), e quem pode mexer.
import { describe, it, expect, vi } from 'vitest';
import { withDurableObjects } from './helpers/do.js';
import { centavosDe, reais, validaLancamento, normalizaContas, totais, duracao, meta, META, reaisCheios, visaoPublica, importaCSV, leCSV, COLUNAS_CSV, contasVazias } from '../src/contas.js';
import { contasHTML } from '../src/ui/contas.js';
import { validateSlug } from '../src/utils.js';

const HOJE = '2026-12-22';
const l = (/** @type {any} */ o) => ({ id: 'x', tipo: 'gasto', data: '2026-12-01', descricao: 'Servidor', categoria: 'servidor', centavos: 100, original: '', devolver: false, estimado: false, nota: '', ...o });
const LIVRO = {
  ...contasVazias(), rev: 3, publicado: true, atualizadoEm: '2026-12-22T12:00:00.000Z',
  historico: [{ em: '2026-12-22T12:00:00.000Z', texto: 'SEGREDO-DO-HISTORICO' }],
  lancamentos: [
    l({ id: 'd1', tipo: 'doacao', descricao: '', categoria: '', centavos: 12345, data: '2026-12-20' }),
    l({ id: 'd2', tipo: 'doacao', descricao: '', categoria: '', centavos: 20055, data: '2026-12-21' }),
    l({ id: 'r1', tipo: 'rendimento', descricao: 'CDB', categoria: '', centavos: 150 }),
    l({ id: 'g1', centavos: 6682, descricao: 'Domínio', categoria: 'dominio', original: 'US$ 11,17', devolver: true }),
    l({ id: 'g2', centavos: 3000 }),
    l({ id: 'p1', tipo: 'previsto', centavos: 5000, descricao: 'Amazon', categoria: 'rosto', data: '2027-01-03' }),
  ],
};

describe('dinheiro', () => {
  it('lê valores em português e com ponto; recusa o ambíguo', () => {
    for (const [v, c] of /** @type {[any, number][]} */ ([['66,82', 6682], ['1.330,67', 133067], ['R$ 50', 5000], ['50,5', 5050], ['11.17', 1117], [36.5, 3650]])) expect(centavosDe(v), String(v)).toBe(c);
    for (const v of ['', '0', '-5', '1,234', '12.34.5', '1e3', 'abc', '5,5,5', null, Infinity]) expect(centavosDe(v), String(v)).toBeNull();
    // Um ponto e três casas é milhar, como se escreve aqui.
    expect(centavosDe('1.330')).toBe(133000);
  });
  it('escreve com milhar, centavos e sinal', () => {
    expect(reais(133067)).toBe('R$ 1.330,67');
    expect(reais(5)).toBe('R$ 0,05');
    expect(reais(-100000000)).toBe('−R$ 1.000.000,00');
  });
  it('todo gasto sai das doações; o previsto só reserva; o adiantado é interno', () => {
    expect(totais(/** @type {any} */ (LIVRO))).toEqual({
      recebido: 32400, nDoacoes: 2, rendimentos: 150, pago: 9682, saldo: 22868, reservado: 5000, livre: 17868, aDevolver: 6682, guardado: 29550,
    });
  });
});

describe('até quando o saldo paga o site', () => {
  const livro = (/** @type {number} */ saldo, /** @type {any[]} */ ...fixos) => ({ ...contasVazias(), lancamentos: [l({ id: 'd', tipo: 'doacao', centavos: saldo }), ...fixos.map((f, i) => l({ id: `f${i}`, tipo: 'fixo', cada: 'mes', ...f }))] });
  it('paga as cobranças em ordem até uma não caber; sem custo fixo, não diz nada', () => {
    expect(duracao(livro(10000), HOJE)).toBeNull();
    // 19/01, 19/02 e 19/03 cabem (90); o domínio de 25/03 não.
    expect(duracao(livro(10000, { centavos: 3000, data: '2027-01-19' }, { centavos: 2000, data: '2027-03-25', cada: 'ano' }), HOJE)).toEqual({ ate: '2027-03-25', alem: false, meses: 3, semSaldo: false });
  });
  it('data velha anda sozinha, e a cobrança de hoje não conta de novo', () => {
    expect(duracao(livro(6000, { centavos: 3000, data: '2020-01-22' }), HOJE)).toMatchObject({ ate: '2027-03-22', meses: 3 });
  });
  it('dia 31 cai no fim do mês curto e volta ao 31', () => {
    expect(duracao(livro(200, { centavos: 100, data: '2026-12-31' }), HOJE)?.ate).toBe('2027-02-28');
    expect(duracao(livro(300, { centavos: 100, data: '2026-12-31' }), HOJE)?.ate).toBe('2027-03-31');
  });
  it('saldo no vermelho e saldo enorme', () => {
    expect(duracao(livro(10, { centavos: 100, data: '2026-12-30' }), HOJE)).toEqual({ ate: '2026-12-30', alem: false, meses: 0, semSaldo: false });
    expect(duracao(livro(99_000_000, { centavos: 1, data: '2027-01-01' }), HOJE)).toMatchObject({ alem: true, meses: 120 });
  });
  it('sem saldo livre, nem a página nem o cálculo dizem que o site está pago', () => {
    // Só o domínio anual, longe: antes a página dizia "cerca de 10 meses" com −R$ 150.
    const dominio = l({ id: 'f', tipo: 'fixo', cada: 'ano', centavos: 6682, data: '2027-11-06', descricao: 'Domínio' });
    for (const gasto of [10000, 25000]) {
      const c = { ...contasVazias(), lancamentos: [l({ id: 'd', tipo: 'doacao', centavos: 10000 }), l({ id: 'g', centavos: gasto }), dominio] };
      expect(duracao(c, HOJE)).toMatchObject({ semSaldo: true });
      const h = contasHTML({ v: visaoPublica(c, HOJE), previa: false, noAlbum: true });
      expect(h).toContain('não há saldo livre');
      expect(h).not.toContain('O site está pago até');
      expect(h).toContain('0 de 24 meses pagos');
    }
  });
  it('próxima cobrança a mais de um ano é erro de digitação', () => {
    const b = { tipo: 'fixo', valor: '75', descricao: 'Domínio', cada: 'ano' };
    expect('lancamento' in validaLancamento({ ...b, data: '2027-12-22' }, HOJE)).toBe(true);
    expect(validaLancamento({ ...b, data: '2072-11-06' }, HOJE)).toEqual({ erro: expect.stringContaining('até um ano') });
  });
  it('o custo que se repete não mexe no saldo, exige a frequência e aceita data futura', () => {
    expect(totais(livro(10000, { centavos: 3000 }))).toMatchObject({ saldo: 10000, livre: 10000, pago: 0 });
    const b = { tipo: 'fixo', data: '2027-01-19', valor: '37,24', descricao: 'Servidor', categoria: 'servidor' };
    expect(validaLancamento(b, HOJE)).toEqual({ erro: expect.stringContaining('por mês ou por ano') });
    expect(validaLancamento({ ...b, cada: 'mes' }, HOJE)).toMatchObject({ lancamento: { cada: 'mes', centavos: 3724 } });
    expect(importaCSV(contasVazias(), 'tipo,data,valor,descricao,cada\nfixo,2027-01-19,"37,24",Servidor,mês', HOJE, () => 'n')).toMatchObject({ lancamentos: [{ cada: 'mes' }] });
  });
  it('a página diz o prazo e que é estimativa', () => {
    const h = contasHTML({ v: visaoPublica(livro(10000, { centavos: 3000, data: '2027-01-19', descricao: 'Servidor' }), HOJE), previa: false, noAlbum: true });
    expect(h).toContain('<h2>O site está pago até</h2><b>Abril de 2027</b>');
    expect(h).toContain('3 de 24 meses pagos');
    expect(h).toContain('não conta doações futuras');
    expect(h).toContain('por mês');
  });
});

describe('a meta: o site no ar até o fim de 2028', () => {
  const livro = (/** @type {number} */ saldo, /** @type {any[]} */ ...fixos) => ({ ...contasVazias(), lancamentos: [l({ id: 'd', tipo: 'doacao', centavos: saldo }), ...fixos.map((f, i) => l({ id: `f${i}`, tipo: 'fixo', cada: 'mes', ...f }))] });
  const pagina = (/** @type {any} */ c, hoje = HOJE, noAlbum = true) => contasHTML({ v: visaoPublica(c, hoje), previa: false, noAlbum });
  const mensal = { centavos: 3000, data: '2027-01-19' }, anual = { centavos: 2401, data: '2027-05-21', cada: 'ano' };
  it('soma as cobranças até a meta e tira o saldo livre', () => {
    // 24 mensalidades (19/01/2027 a 19/12/2028) e 2 anuais.
    expect(meta(livro(10000, mensal, anual), HOJE)).toEqual({ ate: META, custo: 76802, falta: 66802, meses: 24, porMes: 3201 });
    expect(reaisCheios(66802)).toBe('R$ 669');
  });
  it('o vermelho entra no que falta; meta paga não pede mais; sem custo ou com a data passada, não há meta', () => {
    const c = livro(100, mensal);
    c.lancamentos.push(l({ id: 'g', centavos: 1100 }));
    expect(meta(c, HOJE)?.falta).toBe(72000 + 1000);
    expect(meta(livro(100), HOJE)).toBeNull();
    expect(meta(livro(100, mensal), META)).toBeNull();
    const paga = pagina(livro(72000, mensal));
    expect(paga).toContain('A meta foi alcançada');
    expect(paga).not.toContain('#apoiar');
    expect(pagina(livro(72000, mensal), META)).not.toContain('#apoiar');
  });
  it('o topo mostra o prazo, o custo por mês e o botão; nem o saldo nem o total que falta; o saldo continua na página', () => {
    const h = pagina(livro(10000, mensal));
    const topo = h.slice(h.indexOf('ct-topo duas'), h.indexOf('ct-grade"'));
    expect(topo).toContain('dezembro de 2028');
    expect(topo).toContain('cerca de <strong>R$ 30 por mês</strong>');
    expect(h).not.toMatch(/Faltam|R\$ 620/);
    expect(topo).toContain('href="/#apoiar"');
    expect(topo).not.toContain('R$ 100');
    expect(h.slice(h.indexOf('ct-grade"'))).toContain('<dt>Saldo</dt><dd>R$ 100,00</dd>');
    expect(pagina(livro(10000, mensal), HOJE, false)).toContain('href="https://entrenos2026.com/#apoiar"');
  });
});

describe('validação', () => {
  it('doação guarda só data e valor: nome digitado por engano não entra', () => {
    const r = validaLancamento({ tipo: 'doacao', data: '2026-12-21', valor: '50', descricao: 'Fulana', nota: 'da Fulana', original: 'Fulana' }, HOJE);
    expect(JSON.stringify(r)).not.toContain('Fulana');
    expect(r).toMatchObject({ lancamento: { tipo: 'doacao', centavos: 5000, descricao: '', nota: '' } });
  });
  it('recusa tipo, data e valor ruins, e gasto sem descrição', () => {
    const ok = { tipo: 'gasto', data: '2026-12-01', valor: '10', descricao: 'x' };
    expect('lancamento' in validaLancamento(ok, HOJE)).toBe(true);
    for (const m of [{ tipo: 'toString' }, { data: '2026-02-30' }, { data: '2026-12-23' }, { valor: 'dez' }, { descricao: ' ' }]) expect(validaLancamento({ ...ok, ...m }, HOJE), JSON.stringify(m)).toHaveProperty('erro');
    expect('lancamento' in validaLancamento({ ...ok, tipo: 'previsto', data: '2027-01-03' }, HOJE)).toBe(true);
  });
  it('KV estragado não derruba: linha ruim sai, o resto fica', () => {
    expect(normalizaContas('x')).toEqual(contasVazias());
    const c = normalizaContas({ publicado: 'sim', lancamentos: [null, l({ id: '../x' }), l({ centavos: -1 }), l({ id: 'a' }), l({ id: 'a' })] });
    expect(c.publicado).toBe(false);
    expect(c.lancamentos.map(x => x.id)).toEqual(['a']);
  });
});

describe('CSV', () => {
  const novoId = () => { let n = 0; return () => `n${++n}`; };
  it('lê vírgula, ponto e vírgula, aspas e BOM', () => {
    expect(leCSV('\uFEFFa;b\r\n"x;1";"diz ""oi"""\r\n\r\n')).toEqual([['a', 'b'], ['x;1', 'diz "oi"']]);
    expect(leCSV('a,b\n"1.330,67",y')).toEqual([['a', 'b'], ['1.330,67', 'y']]);
  });
  it('importar duas vezes o mesmo arquivo não duplica', () => {
    const csv = `${COLUNAS_CSV.join(',')}\ng1,gasto,06/11/2026,Domínio,dominio,"66,82","US$ 11,17",sim,sim,'-obs\n`;
    const c = contasVazias();
    const r1 = importaCSV(c, csv, HOJE, novoId());
    expect(r1).toMatchObject({ novos: 1, atualizados: 0, lancamentos: [{ id: 'g1', data: '2026-11-06', centavos: 6682, devolver: true, estimado: true, nota: '-obs' }] });
    if ('erro' in r1) throw new Error(r1.erro);
    expect(importaCSV({ ...c, lancamentos: r1.lancamentos }, csv, HOJE, novoId())).toMatchObject({ novos: 0, atualizados: 1 });
  });
  it('o que saiu do arquivo só sai das contas quando se pede para substituir', () => {
    const c = { ...contasVazias(), lancamentos: [l({ id: 'a' }), l({ id: 'b' })] };
    const csv = 'id,tipo,data,valor\na,doacao,2026-12-21,50';
    const ids = (/** @type {any} */ r) => r.lancamentos.map((/** @type {any} */ x) => x.id);
    const soma = importaCSV(c, csv, HOJE, novoId());
    expect(ids(soma)).toEqual(['a', 'b']);
    expect(soma).toMatchObject({ removidos: [] });
    const troca = importaCSV(c, csv, HOJE, novoId(), true);
    expect(ids(troca)).toEqual(['a']);
    expect(troca).toMatchObject({ atualizados: 1, removidos: [{ id: 'b' }] });
    // Arquivo com erro não apaga nada.
    expect(importaCSV(c, 'id,tipo,data,valor\na,doacao,2026-12-21,x', HOJE, novoId(), true)).toEqual({ erro: expect.any(String) });
  });
  it('aspa que não fecha recusa o arquivo, em vez de engolir e apagar as linhas seguintes', () => {
    const c = { ...contasVazias(), lancamentos: [l({ id: 'a' }), l({ id: 'b' })] };
    const cortado = 'id,tipo,data,descricao,valor,nota\na,gasto,2026-12-01,Servidor,"1,00","ver fatura\nb,gasto,2026-12-01,Servidor,"1,00",';
    expect(leCSV('a,b\n1,"x')).toBeNull();
    expect(leCSV('a,b\n1,"x"y')).toBeNull();
    expect(leCSV('a,b\n1,"x"')).toEqual([['a', 'b'], ['1', 'x']]);
    expect(importaCSV(c, cortado, HOJE, novoId(), true)).toEqual({ erro: expect.stringContaining('aspa') });
  });
  it('coluna que falta no arquivo mantém o que já estava lançado; coluna vazia limpa', () => {
    const antes = l({ id: 'a', categoria: 'servidor', devolver: true, estimado: true, nota: 'n', original: 'US$ 1' });
    const c = { ...contasVazias(), lancamentos: [antes] };
    expect(importaCSV(c, 'id,tipo,data,valor\na,gasto,2026-12-01,"9,00"', HOJE, novoId())).toMatchObject({ lancamentos: [{ centavos: 900, descricao: antes.descricao, categoria: 'servidor', devolver: true, estimado: true, nota: 'n', original: 'US$ 1' }] });
    expect(importaCSV(c, 'id,tipo,data,valor,devolver,nota\na,gasto,2026-12-01,"9,00",,', HOJE, novoId())).toMatchObject({ lancamentos: [{ devolver: false, nota: '', estimado: true }] });
  });
  it('tudo ou nada: uma linha errada recusa o arquivo e diz qual', () => {
    expect(importaCSV(contasVazias(), 'tipo,data,valor\ndoacao,2026-12-21,50\ndoacao,2026-12-21,cinquenta', HOJE, novoId())).toEqual({ erro: expect.stringMatching(/^Linha 3: /) });
    expect(importaCSV(contasVazias(), 'tipo,valor\ndoacao,50', HOJE, novoId())).toEqual({ erro: expect.stringContaining('data') });
  });
});

describe('a página pública', () => {
  const pagina = (/** @type {any} */ livro) => contasHTML({ v: visaoPublica(livro, HOJE), previa: false, noAlbum: true });
  it('mostra o total e os gastos; nada de doação individual, devolução ou histórico', () => {
    const h = pagina(LIVRO);
    for (const s of ['R$ 324,00', 'Doações recebidas (2)', 'R$ 228,68', 'R$ 66,82', 'US$ 11,17', 'R$ 178,68']) expect(h, s).toContain(s);
    for (const s of ['123,45', '200,55', 'SEGREDO-DO-HISTORICO', 'devolver', 'adiant', '295,50']) expect(h, s).not.toContain(s);
  });
  it('com valor aproximado, a página diz que ele é arredondado para cima e corrigido depois', () => {
    const com = (/** @type {boolean} */ estimado) => pagina({ ...contasVazias(), lancamentos: [l({ id: 'g', estimado })] });
    expect(com(true)).toContain('arredondados para cima');
    expect(com(false)).not.toContain('arredondados para cima');
  });
  it('texto do dono sai escapado', () => {
    const mau = '<img src=x onerror=alert(1)>';
    const h = pagina({ ...LIVRO, nota: mau, onde: mau, lancamentos: [l({ descricao: mau, nota: mau, original: mau })] });
    expect(h).not.toContain('<img');
  });
  it('sem doação nenhuma ainda não quebra', () => { expect(pagina(contasVazias())).toContain('R$ 0,00'); });
  it('"contas" é nome reservado', () => { expect(validateSlug('contas')).toBe(false); });
});

describe('rotas', () => {
  const TOKEN = 'a'.repeat(64);
  /** @param {any} [livro] */
  const kv = (livro) => {
    const m = new Map([['events', '[]'], [`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() })]]);
    if (livro) m.set('contas', JSON.stringify(livro));
    return { m, async get(/** @type {string} */ k) { return m.get(k) ?? null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); }, async delete(/** @type {string} */ k) { m.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
  };
  // Isolate frio: o livro tem cache de módulo de 30 s.
  const pede = async (/** @type {any} */ FOTOS, /** @type {string} */ url, /** @type {any} */ o = {}) => {
    vi.resetModules();
    const { default: w } = await import('../src/index.js');
    const h = { 'Content-Type': 'application/json', 'Sec-Fetch-Site': o.site || 'same-origin', ...(o.dono ? { Cookie: `__Host-session=${TOKEN}` } : {}) };
    return w.fetch(new Request(url, { method: o.corpo ? 'POST' : 'GET', headers: h, body: o.corpo ? JSON.stringify(o.corpo) : undefined }), withDurableObjects({ FOTOS }), /** @type {any} */ ({ waitUntil() {} }));
  };
  const SITE = 'https://fotos.lucafchala.com';

  it('fora do ar: 404 para o público (HTML e CSV); o dono vê a prévia', async () => {
    const FOTOS = kv({ ...LIVRO, publicado: false });
    for (const u of [`${SITE}/contas`, `${SITE}/contas.csv`, 'https://entrenos2026.com/contas']) expect((await pede(FOTOS, u)).status, u).toBe(404);
    const r = await pede(FOTOS, `${SITE}/contas`, { dono: true });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('Só você está vendo');
  });
  it('publicada: abre no site e no domínio do álbum, e o CSV soma as doações', async () => {
    const FOTOS = kv(LIVRO);
    for (const u of [`${SITE}/contas`, 'https://entrenos2026.com/contas']) expect((await pede(FOTOS, u)).status, u).toBe(200);
    const csv = await (await pede(FOTOS, 'https://entrenos2026.com/contas.csv')).text();
    expect(csv).toContain('"324,00"');
    expect(csv).not.toMatch(/123,45|devolver|SEGREDO/);
  });
  it('KV fora: 503, nunca "sem contas"', async () => {
    const FOTOS = kv(LIVRO);
    const get = FOTOS.get;
    FOTOS.get = async k => { if (k === 'contas') throw new Error('KV GET failed: 503'); return get(k); };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await pede(FOTOS, `${SITE}/contas`)).status).toBe(503);
    vi.restoreAllMocks();
  });
  it('a API exige sessão e a mesma origem', async () => {
    const FOTOS = kv(LIVRO);
    const antes = FOTOS.m.get('contas');
    const corpo = { acao: 'ajustar', rev: 3, publicado: false };
    expect((await pede(FOTOS, `${SITE}/api/contas`)).status).toBe(401);
    expect((await pede(FOTOS, `${SITE}/api/contas`, { corpo })).status).toBe(401);
    expect((await pede(FOTOS, `${SITE}/api/contas`, { corpo, dono: true, site: 'cross-site' })).status).toBe(403);
    expect(FOTOS.m.get('contas')).toBe(antes);
  });
  it('lança, edita e apaga, com o registro; rev velha é 409 e não grava', async () => {
    const FOTOS = kv();
    const api = (/** @type {any} */ corpo) => pede(FOTOS, `${SITE}/api/contas`, { corpo, dono: true });
    let r = await (await api({ acao: 'salvar', rev: 0, lancamento: { tipo: 'gasto', data: '2026-12-01', valor: '10', descricao: 'Servidor' } })).json();
    expect(r).toMatchObject({ rev: 1, publicado: false, totais: { saldo: -1000 } });
    const { id } = r.lancamentos[0];
    r = await (await api({ acao: 'salvar', rev: 1, lancamento: { id, tipo: 'gasto', data: '2026-12-01', valor: '12', descricao: 'Servidor' } })).json();
    expect(r.lancamentos).toHaveLength(1);
    expect(r.historico[1].texto).toContain('R$ 10,00 (Servidor) → ');
    const antes = FOTOS.m.get('contas');
    expect((await api({ acao: 'apagar', rev: 1, id })).status).toBe(409);
    expect(FOTOS.m.get('contas')).toBe(antes);
    r = await (await api({ acao: 'apagar', rev: 2, id })).json();
    expect(r.lancamentos).toEqual([]);
    expect(r.historico[2].texto).toMatch(/^Apagou: /);
  });
  it('"Já me devolvi" tira a marca de todos, sem mexer no saldo, e registra o valor', async () => {
    const FOTOS = kv({ ...contasVazias(), rev: 1, lancamentos: [
      l({ id: 'd', tipo: 'doacao', centavos: 10000 }), l({ id: 'x', tipo: 'gasto', descricao: 'X', centavos: 3000, devolver: true }), l({ id: 'y', tipo: 'gasto', descricao: 'Y', centavos: 1050, devolver: true }),
    ] });
    const api = (/** @type {any} */ corpo) => pede(FOTOS, `${SITE}/api/contas`, { corpo, dono: true });
    const r = await (await api({ acao: 'devolvido', rev: 1 })).json();
    expect(r.totais).toMatchObject({ saldo: 5950, aDevolver: 0, guardado: 5950 });
    expect(r.historico[0].texto).toContain('Devolvido: Gasto de 01/12/2026, R$ 30,00');
    expect(r.historico.at(-1).texto).toBe('Devolveu para si o que adiantou: R$ 40,50');
    expect((await api({ acao: 'devolvido', rev: r.rev })).status).toBe(400);
  });
  it('importar substituindo registra cada lançamento que saiu', async () => {
    const FOTOS = kv({ ...contasVazias(), rev: 1, lancamentos: [l({ id: 'd1', tipo: 'doacao', centavos: 6000 }), l({ id: 'd2', tipo: 'doacao', centavos: 2000 })] });
    const r = await (await pede(FOTOS, `${SITE}/api/contas`, { dono: true, corpo: { acao: 'importar', rev: 1, substituir: true, csv: 'id,tipo,data,valor\nd2,doacao,2026-12-21,20' } })).json();
    expect(r).toMatchObject({ removidos: 1, atualizados: 1, totais: { recebido: 2000 } });
    expect(r.historico.map((/** @type {any} */ h) => h.texto).join('|')).toContain('Saiu na importação: Doação de');
  });
  it('o backup leva o livro; restaurar só acrescenta e não publica', async () => {
    const bak = await (await pede(kv(LIVRO), `${SITE}/api/backup`, { dono: true })).json();
    expect(bak.contas.lancamentos).toHaveLength(6);
    const FOTOS = kv({ ...contasVazias(), rev: 1, lancamentos: [l({ id: 'g1', centavos: 999 })] });
    const r = await (await pede(FOTOS, `${SITE}/api/backup/restore`, { dono: true, corpo: bak })).json();
    expect(r.contasAdded).toBe(5);
    const c = JSON.parse(/** @type {string} */ (FOTOS.m.get('contas')));
    expect(c.publicado).toBe(false);
    expect(c.lancamentos.find((/** @type {any} */ x) => x.id === 'g1').centavos).toBe(999);
  });
});

describe('a página pública no computador', () => {
  const pagina = (/** @type {any} */ c) => contasHTML({ v: visaoPublica(c, HOJE), previa: false, noAlbum: true });
  it('sem custo fixo nem "onde está", a coluna da esquerda não existe; com eles, sim', () => {
    expect(pagina(LIVRO)).not.toContain('class="ct-col"');
    expect(pagina({ ...LIVRO, onde: 'Numa conta separada.' })).toContain('<div class="ct-col"><section');
  });
  it('as observações ocupam a linha inteira', () => {
    expect(pagina({ ...LIVRO, nota: 'Um recado.' })).toContain('<section class="ct-card ct-larga" aria-labelledby="ct-nota">');
  });
});
