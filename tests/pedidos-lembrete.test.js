// O site promete responder um pedido de remoção em até 15 dias, e só o e-mail do
// dia do pedido avisava o dono (6.21.0, #499). Agora há um lembrete, no máximo um
// por dia, e ele também acusa a foto removida a pedido que ainda aparece.
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker from '../src/index.js';
import { ehHoraDoLembrete } from '../src/index.js';
import { lembraPedidosParados } from '../src/rota-pedidos.js';
import { PEDIDO_PRAZO_DIAS, PEDIDO_PRAZO_MENOR_DIAS } from '../src/config.js';
import { resetDegraded, degradedHealth } from '../src/degradacao.js';
import { privacyHTML } from '../src/ui/privacy.js';
import { eventHTML } from '../src/ui/event.js';
import { listaPedidos } from '../src/pedidos.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite } from './helpers/d1.js';
import { painel } from './helpers/painel-dom.js';

const DIA = 86400_000;
const FOTO = '1' + 'x'.repeat(32);
const projeto = { id: '1', slug: 'fnusc', title: 'FNUSC <b>', accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/PASTA_FNUSC_01', fotosOcultas: [FOTO] };
const pedido = (/** @type {any} */ x = {}) => ({ id: 'c'.repeat(16), origem: 'galeria', method: 'galeria', eventId: '1', eventSlug: 'fnusc', eventTitle: 'FNUSC <b>', fotoId: FOTO, fotoNome: 'LFC-222.jpg', motivo: 'eu', email: 'quem@example.com', phone: '11999990000', message: 'Sou a Fulana', createdAt: '2026-12-01T15:00:00.000Z', resolved: false, ...x });
/** @type {any[]} */
let emails;
let respostaDoResend = 200;

function ambiente(/** @type {any[]} */ pedidos, evento = projeto) {
  const m = new Map([['events', JSON.stringify([evento])], ...pedidos.map(p => /** @type {[string, string]} */ ([`removal_request:${p.id}`, JSON.stringify(p)]))]);
  return withDurableObjects({
    RESEND_API_KEY: 're_teste', ADMIN_EMAIL: 'dono@example.com', _m: m,
    FOTOS: {
      async get(/** @type {any} */ k) { return Array.isArray(k) ? new Map(k.map(x => [x, m.get(x) ?? null])) : (m.get(k) ?? null); },
      async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); }, async delete(/** @type {string} */ k) { m.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null }; },
    },
  });
}
/** O cron das 9h de São Paulo, `n` dias depois de 01/12/2026, com alguns segundos de atraso. */
const as9 = (/** @type {number} */ n) => new Date(Date.parse('2026-12-01T12:00:00Z') + n * DIA + (n % 3) * 1700);
/** Em que dias sai e-mail, do dia do pedido até `ate` dias depois. */
async function diasComEmail(/** @type {any} */ env, ate = 31) {
  const dias = [];
  for (let n = 0; n <= ate; n++) if (await lembraPedidosParados(env, as9(n))) dias.push(n);
  return dias;
}

beforeEach(() => {
  resetDegraded(); emails = []; respostaDoResend = 200;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (/** @type {string} */ url, /** @type {any} */ o) => { if (url === 'https://api.resend.com/emails') { if (respostaDoResend === 200) emails.push(JSON.parse(o.body)); return new Response('{}', { status: respostaDoResend }); } throw new Error('fora do teste: ' + url); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('quando o lembrete sai', () => {
  it('nos dias marcados, e depois do prazo a cada 5 dias', async () => {
    expect(await diasComEmail(ambiente([pedido()]))).toEqual([3, 7, 10, 13, 15, 20, 25, 30]);
  });

  it('de menor de idade, desde o dia seguinte', async () => {
    expect(await diasComEmail(ambiente([pedido({ prioridade: true, motivo: 'menor' })]))).toEqual([1, 2, 3, 5, 7, 10, 13, 15, 20, 25, 30]);
  });

  it('conta o dia de São Paulo: o pedido das 23h59 é do dia em que foi feito', async () => {
    expect(await diasComEmail(ambiente([pedido({ createdAt: '2026-12-02T02:59:00.000Z' })]), 7)).toEqual([3, 7]);
    expect(await diasComEmail(ambiente([pedido({ createdAt: '2026-12-02T03:01:00.000Z' })]), 8)).toEqual([4, 8]);
  });

  it('nada esperando: nenhum e-mail, e o resolvido não conta', async () => {
    expect(await diasComEmail(ambiente([]))).toEqual([]);
    expect(await diasComEmail(ambiente([pedido({ resolved: true, desfecho: 'removida' })]))).toEqual([]);
    expect(emails).toHaveLength(0);
  });

  it('pedido sem data (backup antigo) não dispara sozinho, mas entra na lista dos outros', async () => {
    const semData = pedido({ id: 'd'.repeat(16), createdAt: undefined, eventTitle: 'Antigo' });
    expect(await diasComEmail(ambiente([semData]))).toEqual([]);
    await lembraPedidosParados(ambiente([semData, pedido()]), as9(3));
    expect(emails[0].html).toContain('<strong>Antigo</strong>: sem data de pedido');
  });
});

describe('o que ele diz', () => {
  it('o projeto e o prazo; nada de quem pediu', async () => {
    await lembraPedidosParados(ambiente([pedido({ capitulo: 'Sábado' }), pedido({ id: 'd'.repeat(16), prioridade: true, createdAt: '2026-12-03T15:00:00Z' })]), as9(3));
    expect(emails).toHaveLength(1);
    const { to, subject, html } = emails[0];
    expect(to).toEqual(['dono@example.com']);
    expect(subject).toBe('2 pedidos de remoção esperando resposta');
    expect(html).toContain('<strong>FNUSC &lt;b&gt; · Sábado</strong>: responder até 16/12 (faltam 12 dias).');
    // O de menor tem 48 h, e vem primeiro.
    expect(html).toContain('responder até 05/12 (falta 1 dia). <strong style="color:#b00020">Prioridade: menor de idade.</strong>');
    expect(html.indexOf('até 05/12')).toBeLessThan(html.indexOf('até 16/12'));
    for (const dado of ['quem@example.com', '11999990000', 'Fulana', 'LFC-222.jpg', FOTO]) expect(html, dado).not.toContain(dado);
  });

  it('no último dia e com o prazo vencido', async () => {
    const env = ambiente([pedido()]);
    await lembraPedidosParados(env, as9(PEDIDO_PRAZO_DIAS));
    await lembraPedidosParados(env, as9(PEDIDO_PRAZO_DIAS + 5));
    expect(emails[0].html).toContain('o prazo vence hoje');
    expect(emails[0].subject).toBe('Pedido de remoção esperando resposta');
    expect(emails[1].html).toContain('o prazo venceu em 16/12, há 5 dias');
    expect(emails[1].subject).toBe('Prazo vencido · Pedido de remoção esperando resposta');
  });

  it('foto removida a pedido que ainda aparece: avisa todo dia, até alguém resolver', async () => {
    const resolvido = pedido({ resolved: true, desfecho: 'removida' });
    const env = ambiente([resolvido], { ...projeto, fotosOcultas: [] });
    expect(await diasComEmail(env, 3)).toEqual([0, 1, 2, 3]);
    expect(emails[0].subject).toBe('Foto removida a pedido ainda aparece no site');
    expect(emails[0].html).toContain('ainda aparece em: FNUSC &lt;b&gt;.');
    env._m.set('events', JSON.stringify([projeto]));
    expect(await lembraPedidosParados(env, as9(4))).toBe(false);
  });

  it('o Resend recusou: fica registrado na saúde do site', async () => {
    respostaDoResend = 500;
    expect(await lembraPedidosParados(ambiente([pedido()]), as9(3))).toBe(false);
    expect(JSON.stringify(degradedHealth())).toContain('lembrete de pedidos de remoção não saiu');
  });
});

describe('às 9h de São Paulo, uma vez por dia', () => {
  it('só a execução das 12:00 UTC', async () => {
    const horas = Array.from({ length: 288 }, (_, i) => Date.parse('2026-12-04T00:00:00Z') + i * 300_000).filter(t => ehHoraDoLembrete({ scheduledTime: t }));
    expect(horas.map(t => new Date(t).toISOString())).toEqual(['2026-12-04T12:00:00.000Z']);
  });

  it('o cron manda nessa hora, e não na das outras tarefas diárias', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-04T12:00:02Z'), toFake: ['Date'] });
    const env = ambiente([pedido()]);
    /** @type {Promise<any>[]} */
    const p = [];
    const roda = async (/** @type {string} */ h) => { await worker.scheduled(/** @type {any} */ ({ scheduledTime: Date.parse(h) }), env, /** @type {any} */ ({ waitUntil: (/** @type {Promise<any>} */ x) => p.push(x) })); await Promise.allSettled(p); };
    await roda('2026-12-04T03:00:00Z');
    expect(emails).toHaveLength(0);
    await roda('2026-12-04T12:00:00Z');
    expect(emails.map(e => e.subject)).toEqual(['Pedido de remoção esperando resposta']);
    vi.useRealTimers();
  });

  it('a mesma execução completa os pedidos antigos, longe da poda da madrugada (#519)', async () => {
    const env = ambiente([pedido({ resolved: true, desfecho: 'removida', resolvedAt: new Date().toISOString(), fotoMedidas: undefined })]);
    env.CONSENT_DB = d1Sqlite();
    env.CONSENT_DB.sqlite.prepare('INSERT INTO galeria_snapshot VALUES (?,?,?,?,?,?)').run('p', 'x', 'x', 'h', 'e', JSON.stringify({ v: 3, secoes: [{ nome: '', fotos: [[FOTO, 10, 20, 'a.jpg', 30]] }] }));
    const medidas = async () => (await listaPedidos(env))[0].fotoMedidas;
    const roda = async (/** @type {string} */ h) => { /** @type {Promise<any>[]} */ const p = []; await worker.scheduled(/** @type {any} */ ({ scheduledTime: Date.parse(h) }), env, /** @type {any} */ ({ waitUntil: (/** @type {Promise<any>} */ x) => p.push(x) })); await Promise.allSettled(p); };
    await roda('2026-12-04T03:00:00Z');
    expect(await medidas()).toBeUndefined();
    await roda('2026-12-04T12:00:00Z');
    expect(await medidas()).toEqual([10, 20, 30]);
  });
});

describe('o prazo é um só', () => {
  it('a política, os formulários e o guia dos direitos prometem o mesmo que o lembrete conta', () => {
    const guia = readFileSync(new URL('../docs/legal/direitos-do-titular.md', import.meta.url), 'utf8');
    expect(guia).toContain(`| **Pedido envolvendo menor de idade** | **Prioridade** — tratar em ${PEDIDO_PRAZO_MENOR_DIAS * 24} h |`);
    expect(guia).toContain(`| Prometido publicamente no site | **${PEDIDO_PRAZO_DIAS} dias** |`);
    expect(privacyHTML()).toContain(`<strong>${PEDIDO_PRAZO_DIAS} dias</strong>`);
    expect(eventHTML(/** @type {any} */ ({ ...projeto, photos: [], status: 'entregue' }), 2026, '', 'n')).toContain(`Respondemos em até ${PEDIDO_PRAZO_DIAS} dias`);
  });

  it('o cartão do painel diz até quando responder, e quando venceu', async () => {
    const ha = (/** @type {number} */ n) => new Date(Date.now() - n * DIA).toISOString();
    const dia = (/** @type {number} */ n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
    const p = painel([projeto], (_, url) => (url === '/api/removal-requests' ? [200, [pedido({ id: 'a1', createdAt: ha(2) }), pedido({ id: 'b2', createdAt: ha(20) }), pedido({ id: 'c3', createdAt: ha(13) }), pedido({ id: 'd4', resolved: true, desfecho: 'removida' }), pedido({ id: 'e5', createdAt: ha(1), prioridade: true })]] : [200, {}]), ['loadRequests']);
    await p.g.loadRequests();
    const html = p.el('requests-body').innerHTML;
    expect(html).toContain(`<span class="req-prazo">responder até ${dia(13)}</span>`);
    expect(html).toContain(`<span class="req-prazo perto">prazo vencido em ${dia(-5)}</span>`);
    expect(html).toContain(`<span class="req-prazo perto">responder até ${dia(2)}</span>`);
    expect(html).toContain(`<span class="req-prazo perto">responder até ${dia(1)}</span>`);
    expect(html.match(/req-prazo/g)).toHaveLength(4);
  });
});
