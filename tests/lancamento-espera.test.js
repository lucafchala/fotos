// A tela de espera do lançamento marcado, para QUALQUER projeto (v6.8): antes
// da hora, a página do projeto e a galeria mostram título, capa, contagem,
// data e "Adicionar à agenda"; na hora, a página de verdade. O que estes
// testes prendem:
//  1. o SERVIDOR decide, pelo relógio dele: antes da hora a espera, depois a
//     página normal; nada vem de cache (no-store) e a data só sai com
//     "Mostrar contagem" ligado (desligado: mesma tela, sem relógio, data nem agenda);
//  2. sem lançamento marcado nada muda, e o dono logado continua vendo tudo;
//  3. o Entre Nós (domínio próprio, texto de abertura) segue com a tela dele;
//  4. o .ics é válido (CRLF, 75 octetos, escapes) e só existe com a espera.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { aguardandoLancamento, esperaHTML, lancamentoICS, dataPorExtenso, faltaPorExtenso, SCRIPT_ESPERA } from '../src/ui/aguarde.js';
import { withDurableObjects } from './helpers/do.js';

const AGORA = Date.parse('2099-11-07T15:00:00.000Z');
const LANCA = '2099-11-20T23:00:00.000Z'; // 20h em Brasília
const PROJETO = {
  id: '3', slug: 'formatura', title: 'Formatura, "A&B" <3', accessType: 'public', category: 'Formatura',
  driveUrl: 'https://drive.google.com/drive/folders/PASTA_FORMATURA_01', thumbnailUrl: 'https://lh3.googleusercontent.com/d/CAPA123',
  comingSoon: true, visible: true, pinned: false, lancarEm: LANCA, lancarContagem: true,
};
const ENTRE_NOS = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós · Turma 2026', accessType: 'public', galeriaCapitulos: true,
  driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001', galeriaAbertura: 'Oi, turma.',
  comingSoon: true, visible: false, pinned: false, lancarEm: LANCA, lancarContagem: true,
};
const ctx = { waitUntil() {} };
const TOKEN = 'e'.repeat(64);
function kv(/** @type {any[]} */ eventos) {
  const store = new Map([['events', JSON.stringify(eventos)], [`admin_session:${TOKEN}`, JSON.stringify({ createdAt: Date.now() })]]);
  return { async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete() {}, async list() { return { keys: [], list_complete: true, cursor: null }; } };
}
/** @param {any[]} eventos @param {string} url @param {boolean} [dono] */
async function pede(eventos, url, dono = false) {
  vi.resetModules();
  const w = (await import('../src/index.js')).default;
  /** @type {Record<string, string>} */
  const headers = { 'CF-Connecting-IP': '203.0.113.7' };
  if (dono) headers.Cookie = `__Host-session=${TOKEN}`;
  return w.fetch(new Request(url, { headers }), withDurableObjects({ FOTOS: kv(eventos) }), ctx);
}
const SITE = 'https://fotos.lucafchala.com';
afterEach(() => { vi.useRealTimers(); });

describe('aguardandoLancamento: a regra', () => {
  it('só com data futura válida e o projeto ainda fechado', () => {
    expect(aguardandoLancamento(/** @type {any} */ (PROJETO), AGORA)).toBe(LANCA);
    expect(aguardandoLancamento(/** @type {any} */ (PROJETO), Date.parse(LANCA))).toBe('');
    expect(aguardandoLancamento(/** @type {any} */ (PROJETO), Date.parse(LANCA) + 1)).toBe('');
    for (const muda of [{ lancarEm: '' }, { lancarEm: 'lixo' }, { lancarEm: undefined }]) {
      expect(aguardandoLancamento(/** @type {any} */ ({ ...PROJETO, ...muda }), AGORA)).toBe('');
    }
    expect(aguardandoLancamento(null, AGORA)).toBe('');
  });
  it('projeto já no ar, Entre Nós e evento só para aprovados ficam de fora', () => {
    expect(aguardandoLancamento(/** @type {any} */ ({ ...PROJETO, comingSoon: false }), AGORA)).toBe('');
    expect(aguardandoLancamento(/** @type {any} */ (ENTRE_NOS), AGORA)).toBe('');
    expect(aguardandoLancamento(/** @type {any} */ ({ ...PROJETO, accessType: 'aprovacao' }), AGORA)).toBe('');
  });
});

describe('antes da hora, no servidor', () => {
  it('a página do projeto e a galeria mostram a espera, sem cache', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    for (const url of [`${SITE}/formatura`, `${SITE}/galeria/formatura`]) {
      const res = await pede([PROJETO], url);
      const h = await res.text();
      expect(res.status, url).toBe(200);
      expect(res.headers.get('Cache-Control'), url).toBe('no-store');
      expect(res.headers.get('X-Robots-Tag'), url).toContain('noindex');
      expect(h, url).toContain('Formatura, &quot;A&amp;B&quot; &lt;3');
      expect(h, url).toContain('sexta-feira, 20 de novembro de 2099, às 20h');
      expect(h, url).toContain(`data-ate="${LANCA}"`);
      expect(h, url).toContain('Adicionar à agenda');
      expect(h, url).toContain('Copiar link');
      expect(h, url).toContain('aria-live="polite"');
      expect(h, url).toContain('prefers-reduced-motion');
      expect(h, url).toContain('lh3.googleusercontent.com/d/CAPA123');
      const nonce = h.match(/<script nonce="([^"]+)">/)?.[1];
      expect(res.headers.get('Content-Security-Policy'), url).toContain(`'nonce-${nonce}'`);
      // 13 dias, 8 h: o relógio já sai calculado pelo servidor (sem "–").
      expect(h, url).toMatch(/id="r-d">13</);
      expect(h, url).toContain('Faltam 13 dias e 8 horas.');
    }
  });

  it('o relógio usa a hora do servidor (data-agora), não a do aparelho', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    const h = await (await pede([PROJETO], `${SITE}/formatura`)).text();
    expect(h).toContain(`data-agora="${AGORA}"`);
    expect(SCRIPT_ESPERA).toContain('desvio');
    expect(SCRIPT_ESPERA).toContain('location.reload');
  });

  it('com a contagem desligada: mesma tela, sem relógio, data nem agenda; o .ics some', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    const p = { ...PROJETO, lancarContagem: false };
    const res = await pede([p], `${SITE}/formatura`);
    // Tira tudo do primeiro <script> ao último </script>, sem regex (CodeQL).
    const t = await res.text();
    const ini = t.indexOf('<script'), fim = t.lastIndexOf('</script>');
    const h = ini > -1 && fim > ini ? t.slice(0, ini) + t.slice(fim + '</script>'.length) : t;
    expect(res.status).toBe(200);
    expect(h).toContain('Em breve');
    expect(h).toContain('Copiar link');
    expect(h).not.toMatch(/id="relogio"|2099|Adicionar à agenda|data-ate|\.ics/);
    expect((await pede([p], `${SITE}/api/lancamento/formatura.ics`)).status).toBe(404);
    expect(await (await pede([p], `${SITE}/api/recentes`)).text()).not.toContain('2099');
  });

  it('o dono logado continua vendo a página de verdade', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    const res = await pede([PROJETO], `${SITE}/formatura`, true);
    const h = await res.text();
    expect(res.status).toBe(200);
    expect(h).not.toContain('Adicionar à agenda');
    expect(h).toContain('As fotos virão em breve');
  });

  it('sem lançamento marcado nada muda', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    const sem = { ...PROJETO, lancarEm: '', lancarContagem: false };
    const res = await pede([sem], `${SITE}/formatura`);
    const h = await res.text();
    expect(res.status).toBe(200);
    expect(h).toContain('As fotos virão em breve');
    expect(h).not.toContain('Adicionar à agenda');
    expect(res.headers.get('Cache-Control')).not.toBe('no-store');
    expect((await pede([sem], `${SITE}/galeria/formatura`)).status).toBe(404);
    expect((await pede([sem], `${SITE}/api/lancamento/formatura.ics`)).status).toBe(404);
  });
});

describe('na hora', () => {
  it('depois da hora o servidor entrega a página normal (nada de espera)', async () => {
    vi.useFakeTimers({ now: Date.parse(LANCA) + 1000, toFake: ['Date'] });
    const res = await pede([PROJETO], `${SITE}/formatura`);
    const h = await res.text();
    expect(res.status).toBe(200);
    expect(h).not.toContain('Adicionar à agenda');
    expect(h).not.toContain('As fotos virão em breve');
    expect((await pede([PROJETO], `${SITE}/api/lancamento/formatura.ics`)).status).toBe(404);
  });
  it('um segundo antes ainda é a espera, e o relógio mostra 00:00:01', async () => {
    vi.useFakeTimers({ now: Date.parse(LANCA) - 1000, toFake: ['Date'] });
    const h = await (await pede([PROJETO], `${SITE}/formatura`)).text();
    expect(h).toContain('Adicionar à agenda');
    expect(h).toMatch(/id="r-s">01</);
  });
});

describe('Entre Nós não muda', () => {
  it('a página e a galeria seguem fechadas ao público; o domínio mantém a tela dele', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    for (const url of [`${SITE}/entrenos2026`, `${SITE}/galeria/entrenos2026`]) {
      const res = await pede([ENTRE_NOS], url);
      expect(res.status, url).toBe(404);
      expect(await res.text(), url).not.toContain('Adicionar à agenda');
    }
    const dom = await pede([ENTRE_NOS], 'https://entrenos2026.com/');
    const h = await dom.text();
    expect(h).toContain('O álbum da turma está chegando');
    expect(h).not.toContain('Adicionar à agenda');
    expect(dom.headers.get('Cache-Control')).toBe('no-cache');
    expect((await pede([ENTRE_NOS], `${SITE}/api/lancamento/entrenos2026.ics`)).status).toBe(404);
  });
  it('o roteador não põe a tela de espera nem o .ics num projeto com apresentação', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    const comAbertura = { ...PROJETO, galeriaCapitulos: true, galeriaAbertura: 'Bem-vindos' };
    const res = await pede([comAbertura], `${SITE}/galeria/formatura`);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('Adicionar à agenda');
    expect((await pede([comAbertura], `${SITE}/api/lancamento/formatura.ics`)).status).toBe(404);
  });
  it('com texto de abertura fora do domínio próprio também segue o caminho antigo', () => {
    const comAbertura = { ...PROJETO, galeriaCapitulos: true, galeriaAbertura: 'Bem-vindos' };
    // a regra de dados deixa passar; é o roteador que exclui (temApresentacao)
    expect(aguardandoLancamento(/** @type {any} */ (comAbertura), AGORA)).toBe(LANCA);
  });
});

describe('o .ics', () => {
  it('é válido: CRLF, campos obrigatórios, hora em UTC, escapes e linhas de até 75 octetos', () => {
    const ics = lancamentoICS({ slug: 'formatura', title: 'Formatura; turma, 2099 — ação com acentuação bem comprida para forçar a dobra da linha' }, LANCA, 'https://fotos.lucafchala.com/formatura', AGORA);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(ics).toContain('UID:lancamento-formatura@fotos.lucafchala.com\r\n');
    expect(ics).toContain('DTSTAMP:20991107T150000Z\r\n');
    expect(ics).toContain('DTSTART:20991120T230000Z\r\n');
    expect(ics).toContain('DTEND:20991120T233000Z\r\n');
    expect(ics).toContain('TRIGGER:-PT15M\r\n');
    for (const l of ics.split('\r\n')) expect(new TextEncoder().encode(l).length, l).toBeLessThanOrEqual(75);
    const desdobrado = ics.replace(/\r\n /g, '');
    expect(desdobrado).toContain('SUMMARY:Fotos: Formatura\\; turma\\, 2099 — ação com acentuação');
    expect(desdobrado.match(/^BEGIN:/gm)).toHaveLength(3);
    expect(desdobrado.match(/^END:/gm)).toHaveLength(3);
  });
  it('a rota entrega text/calendar como anexo, sem cache, só enquanto espera', async () => {
    vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
    const res = await pede([PROJETO], `${SITE}/api/lancamento/formatura.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="formatura-lancamento.ics"');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const t = await res.text();
    expect(t).toContain('DTSTART:20991120T230000Z');
    expect(t).toContain('URL:https://fotos.lucafchala.com/formatura');
    expect((await pede([PROJETO], `${SITE}/api/lancamento/outro.ics`)).status).toBe(404);
  });
});

describe('textos', () => {
  it('data por extenso em Brasília e frases do leitor de tela', () => {
    expect(dataPorExtenso(LANCA)).toBe('sexta-feira, 20 de novembro de 2099, às 20h');
    expect(dataPorExtenso('2099-11-20T23:30:00Z')).toBe('sexta-feira, 20 de novembro de 2099, às 20h30');
    expect(faltaPorExtenso(60_000)).toBe('Faltam 1 minuto.');
    expect(faltaPorExtenso(86_400_000 + 3_600_000 + 120_000)).toBe('Faltam 1 dia, 1 hora e 2 minutos.');
    expect(faltaPorExtenso(0)).toBe('Faltam 0 minutos.');
  });
  it('sem capa: a tela sai sem imagem; capa de fora do Google não vira <img> perigosa', () => {
    const sem = esperaHTML(/** @type {any} */ ({ ...PROJETO, thumbnailUrl: '', photos: [] }), { nonce: 'N', ate: LANCA, agora: AGORA });
    expect(sem).not.toContain('<img');
    const mau = esperaHTML(/** @type {any} */ ({ ...PROJETO, thumbnailUrl: 'javascript:alert(1)', photos: [] }), { nonce: 'N', ate: LANCA, agora: AGORA });
    expect(mau).not.toContain('javascript:');
  });
  it('o anúncio muda no máximo por minuto (a comparação é por minuto, não por segundo)', () => {
    expect(SCRIPT_ESPERA).toContain('minutos !== ultimoMinuto');
    expect(SCRIPT_ESPERA).not.toMatch(/[`\\]|\$\{/);
  });
});
