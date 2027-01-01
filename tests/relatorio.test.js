import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { readTopFotos, deleteCounters, bumpCounter } from '../src/contadores.js';
import { resetDegraded } from '../src/degradacao.js';
import { relatorioHTML, graficoDiario, creditoDoRelatorio } from '../src/ui/relatorio.js';
import { withDurableObjects } from './helpers/do.js';
import { confereNonceDaPagina } from './helpers/nonce.js';

// Downloads por foto (#265) e relatório do projeto (#439).
const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'ab'.repeat(32);
const HOJE = '2026-10-10';
const ctx = { waitUntil() {} };

function fakeKV(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list({ prefix = '' } = {}) {
      return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null };
    },
  };
}

const EVENTOS = [
  { id: '1', slug: 'formatura', title: 'Formatura <Eng>', date: '2026-09-20', visible: true, thumbnailUrl: 'https://lh3.googleusercontent.com/d/CAPA123', driveUrl: 'https://drive.google.com/drive/folders/a' },
  { id: '2', slug: 'casamento', title: 'Casamento', visible: true, galeriaCreditos: 'chala = Luca F. Chala\nana = Ana Souza', driveUrl: 'https://drive.google.com/drive/folders/b' },
];

let env;
beforeEach(async () => {
  resetDegraded();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${HOJE}T15:00:00Z`));
  env = withDurableObjects({ FOTOS: fakeKV() });
  await saveEvents(env, structuredClone(EVENTOS));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); resetDegraded(); });

const sessao = async () => { await env.FOTOS.put(`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() })); return { Cookie: `__Host-session=${TOKEN}` }; };
const get = async (path, logado = true) => worker.fetch(new Request(`${SITE}${path}`, { headers: logado ? await sessao() : {} }), env, ctx);
const baixa = async (slug, id, vezes = 1) => { for (let i = 0; i < vezes; i++) await bumpCounter(env, null, `baixar_max:${slug}`, 1, { slug, id }); };

describe('contagem por foto', () => {
  it('conta cada foto separada, por projeto, e ordena as 10 mais baixadas', async () => {
    for (let i = 1; i <= 12; i++) await baixa('formatura', `FOTO_${String(i).padStart(2, '0')}_ABCDEFG`, i);
    await baixa('casamento', 'OUTRA_FOTO_ABCDE', 99);
    const top = await readTopFotos(env, 'formatura', 0, 10);
    expect(top).toHaveLength(10);
    expect(top[0]).toEqual({ id: 'FOTO_12_ABCDEFG', n: 12 });
    expect(top.map(f => f.n)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    expect(top.some(f => f.id === 'OUTRA_FOTO_ABCDE')).toBe(false);
  });

  it('um put só por download (3 linhas: total, dia, foto) e uma linha por foto, não por visita', async () => {
    await baixa('formatura', 'FOTO_UM_ABCDEFG'); // cria
    const st = env.COUNTER._instances.get('contadores').ctx.storage;
    const put = vi.spyOn(st, 'put');
    await baixa('formatura', 'FOTO_UM_ABCDEFG', 5);
    expect(put).toHaveBeenCalledTimes(5);
    // um `put` por download: total, balde do dia e a linha da foto juntos
    for (const c of put.mock.calls) expect(Object.keys(c[0]).sort()).toEqual(['baixar_max:formatura', `d:${HOJE}:baixar_max:formatura`, 'foto:formatura:FOTO_UM_ABCDEFG']);
    expect([...(await st.list({ prefix: 'foto:' })).keys()]).toEqual(['foto:formatura:FOTO_UM_ABCDEFG']);
  });

  it('período: 7 dias não vê o que foi baixado há 20; total vê', async () => {
    await baixa('formatura', 'FOTO_ANTIGA_ABCD', 4);
    vi.setSystemTime(new Date('2026-10-30T15:00:00Z'));
    await baixa('formatura', 'FOTO_NOVA_ABCDEF', 2);
    expect((await readTopFotos(env, 'formatura', 7)).map(f => f.id)).toEqual(['FOTO_NOVA_ABCDEF']);
    expect((await readTopFotos(env, 'formatura', 30)).map(f => [f.id, f.n])).toEqual([['FOTO_ANTIGA_ABCD', 4], ['FOTO_NOVA_ABCDEF', 2]].sort((a, b) => b[1] - a[1]));
    expect((await readTopFotos(env, 'formatura', 0)).length).toBe(2);
  });

  it('apagar o projeto leva as contagens por foto', async () => {
    await baixa('formatura', 'FOTO_UM_ABCDEFG', 3);
    await baixa('casamento', 'FOTO_UM_ABCDEFG', 1);
    await deleteCounters(env, ['foto:formatura:*']);
    expect(await readTopFotos(env, 'formatura', 0)).toEqual([]);
    expect(await readTopFotos(env, 'casamento', 0)).toHaveLength(1);
  });

  it('não mexe nas métricas de "fotos baixadas" do projeto', async () => {
    await bumpCounter(env, null, 'baixar_max:formatura', 3); // sem foto: segue contando só o projeto
    await baixa('formatura', 'FOTO_UM_ABCDEFG', 3);
    const r = await (await get('/api/metrics')).json();
    expect(r.find(m => m.slug === 'formatura').baixarMax).toBe(6);
    expect((await readTopFotos(env, 'formatura', 0))[0].n).toBe(3);
  });
});

describe('GET /api/metrics/fotos', () => {
  it('sem sessão: 401', async () => {
    expect((await get('/api/metrics/fotos?slug=formatura', false)).status).toBe(401);
  });
  it('slug inválido: 400; com sessão devolve as mais baixadas com miniatura lh3', async () => {
    expect((await get('/api/metrics/fotos?slug=../x')).status).toBe(400);
    await baixa('formatura', 'FOTO_UM_ABCDEFG', 2);
    await baixa('formatura', 'FOTO_DOIS_ABCDEF', 5);
    const r = await get('/api/metrics/fotos?slug=formatura&dias=total');
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.dias).toBe('total');
    expect(d.fotos[0]).toEqual({ id: 'FOTO_DOIS_ABCDEF', n: 5, thumb: 'https://lh3.googleusercontent.com/d/FOTO_DOIS_ABCDEF=w360' });
    expect((await (await get('/api/metrics/fotos?slug=formatura&dias=7')).json()).dias).toBe(7);
  });
});

describe('página do relatório', () => {
  it('sem sessão: vai para o painel, sem dado nenhum', async () => {
    const r = await get('/dashboard/relatorio/formatura', false);
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe('/dashboard');
  });
  it('projeto que não existe: 404', async () => {
    expect((await get('/dashboard/relatorio/nao-existe')).status).toBe(404);
  });
  it('o script do relatório leva o nonce do cabeçalho', async () => {
    await confereNonceDaPagina(await get('/dashboard/relatorio/formatura'));
  });

  it('com sessão: números do período, miniaturas, crédito único e botão de imprimir', async () => {
    await bumpCounter(env, null, 'views:formatura', 7);
    await bumpCounter(env, null, 'galeria_views:formatura', 3);
    await baixa('formatura', 'FOTO_DOIS_ABCDEF', 2);
    const r = await get('/dashboard/relatorio/formatura?dias=7');
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).toContain('Formatura &lt;Eng&gt;');
    expect(h).toContain('<b>7</b><span>acessos');
    expect(h).toContain('<b>3</b><span>aberturas da galeria');
    expect(h).toContain('<b>2</b><span>fotos baixadas');
    expect(h).toContain('FOTO_DOIS_ABCDEF=w360');
    expect(h).toContain('CAPA123');
    expect(h).toContain('Fotos de Luca F. Chala');
    expect(h).not.toContain('<ul><li>');
    expect(h).toContain('Imprimir / salvar PDF');
    expect(h).toContain('@media print');
    expect(h).toContain('<svg class="rl-graf"');
    expect((h.match(/class="rl-b"/g) || []).length).toBe(1);
  });
  it('dois fotógrafos nos créditos: lista os dois', async () => {
    const h = await (await get('/dashboard/relatorio/casamento')).text();
    expect(h).toContain('>Fotos de<ul>');
    expect(h).toContain('<li>Luca F. Chala</li>');
    expect(h).toContain('<li>Ana Souza</li>');
  });
});

describe('peças do relatório', () => {
  it('crédito: um nome (ou o texto do projeto) em uma linha; vários, lista', () => {
    expect(creditoDoRelatorio(['Luca F. Chala'], '')).toEqual({ linha: 'Fotos de Luca F. Chala', lista: [] });
    expect(creditoDoRelatorio(['Luca F. Chala'], 'Foto: Luca Chala')).toEqual({ linha: 'Foto: Luca Chala', lista: [] });
    expect(creditoDoRelatorio(['A', 'B'], 'x').lista).toEqual(['A', 'B']);
  });
  it('gráfico: uma barra por dia com valor, sem dia com zero', () => {
    const svg = graficoDiario(['2026-10-08', '2026-10-09', '2026-10-10'], [0, 5, 10]);
    expect((svg.match(/<rect/g) || []).length).toBe(2);
    expect(svg).toContain('máx. 10');
  });
  it('projeto sem nenhuma foto baixada: mensagem, sem quebrar', () => {
    const h = relatorioHTML({ projeto: { slug: 'x', title: 'X', date: '', thumbnailUrl: '' }, dias: ['2026-10-10'], acessosPorDia: [0], totais: { acessos: 0, aberturas: 0, baixadas: 0 }, top: [], fotografos: ['Luca F. Chala'], creditoDoProjeto: '', geradoEm: '2026-10-10', nonce: 'n' });
    expect(h).toContain('Nenhuma foto baixada');
  });
});
