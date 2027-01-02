// "Mandar suas fotos" (v3.4): numa pasta colaborativa trancada para leitura, a
// turma só envia nas pastas de crédito que começam com "!" ("!turma 2026
// (adicione suas fotos aqui)"), uma em cada evento (e em cada ano ou banda). O
// botão abre um diálogo que leva à pasta certa. O que estes testes prendem:
//  1. quais pastas são de envio (chavesDeEnvio) e como são achadas
//     (pastasDeEnvio): direto no evento ou dentro de ano/banda; pasta de
//     fotógrafo nunca é aberta; teto de chamadas; capítulo que falha não
//     derruba os outros; cache que muda quando entra evento novo;
//  2. a rota: só álbum público por capítulos, antes do lançamento só o dono;
//  3. a página: dica e diálogo só quando há pasta de envio;
//  4. o script: JS válido, sem innerHTML, ordem da linha do tempo, ano/banda
//     num segundo passo, só link do Drive, e o caminho de volta se falhar.
import { trechoEntre } from './helpers/trechos.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { chavesDeEnvio, pastasDeEnvio, limpaCacheEnvio, limpaCacheDrive } from '../src/drive.js';
import { galeriaIndiceHTML } from '../src/ui/galeria-indice.js';
import { SCRIPT_ENVIO, SCRIPT_ENVIO_PAGINA } from '../src/ui/album.js';
import { saveEvents } from '../src/projetos.js';
import { withDurableObjects } from './helpers/do.js';
import { fakeCaches } from './helpers/caches.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'e'.repeat(64);
const RAIZ = 'RAIZ_PASTA_0001';
const ENVIO = '!turma 2026 (adicione suas fotos aqui)';
const CREDITOS = `chala = Luca F. Chala\nmag = Mag <mag@example.com>\nsanta oficial = Colégio Santa Cruz\ncomissao = Comissão de Festas\n${ENVIO} = Turma 2026\n* = Turma 2026`;

const pasta = (/** @type {string} */ id, /** @type {string} */ nome) => ({ id, name: nome, mimeType: 'application/vnd.google-apps.folder' });
/** As 5 pastas de um lugar (evento, ano ou banda); a de envio tem o ID `envio`. @param {string} p @param {string} envio */
const lugar = (p, envio) => [pasta(`${p}_CHALA_01`, 'chala'), pasta(`${p}_MAG_0001`, 'mag'), pasta(`${p}_SANTA_01`, 'santa oficial'), pasta(`${p}_COMIS_01`, 'comissao'), pasta(envio, ENVIO)];

/** @type {Record<string, any[]>} */
const ARVORE = {
  [RAIZ]: [pasta('EVA_PASTA_0001', '01 - Formatura'), pasta('EVB_PASTA_0001', '02 - Interclasse'), pasta('EVC_PASTA_0001', '03 - Sem envio'), pasta('EVD_PASTA_0001', '04 - Festival')],
  EVA_PASTA_0001: lugar('EVA', 'ENVIO_A_00001'),
  // Evento com anos: a pasta de envio está dentro de cada ano.
  EVB_PASTA_0001: [pasta('EVB_2025_0001', '2025'), pasta('EVB_2026_0001', '2026')],
  EVB_2025_0001: lugar('B25', 'ENVIO_B25_001'),
  EVB_2026_0001: lugar('B26', 'ENVIO_B26_001'),
  EVC_PASTA_0001: [pasta('EVC_CHALA_01', 'chala')],
  // Envio direto no evento E dentro de uma banda (com número de ordem).
  EVD_PASTA_0001: [...lugar('EVD', 'ENVIO_D_00001'), pasta('EVD_BANDA_001', '03 - Banda X')],
  EVD_BANDA_001: [pasta('ENVIO_DX_0001', ENVIO)],
};

/** @type {URL[]} */
let chamadas;
/** @type {Set<string>} */
let falham;

const capsDe = (/** @type {string[]} */ ids) => ({
  v: /** @type {1} */ (1), pasta: RAIZ, em: '2026-11-06T12:00:00.000Z', truncada: false,
  caps: ids.map((id, i) => ({ id, rk: '', bruto: `ev ${i}`, nome: ['Formatura', 'Interclasse', 'Sem envio', 'Festival'][i] || `Ev ${i}`, slug: `ev-${i}` })),
});
const abertas = () => chamadas.map(u => (u.searchParams.get('q') || '').match(/^'([^']+)'/)?.[1]);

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
beforeEach(() => {
  limpaCacheEnvio();
  limpaCacheDrive();
  chamadas = [];
  falham = new Set();
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.pathname === '/drive/v3/files') {
      chamadas.push(url);
      const id = (url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1] || '';
      if (falham.has(id)) return Response.json({ error: { code: 500, message: 'x' } }, { status: 500 });
      return Response.json({ files: ARVORE[id] || [] });
    }
    return new Response('nao esperado', { status: 599 });
  }));
  env = withDurableObjects({
    FOTOS: fakeKV({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) }),
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123',
    SIGNING_SECRET: 's'.repeat(48),
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('quais pastas são de envio', () => {
  it('as chaves de crédito que começam com "!" (sem acento, minúsculas); "outros" e "*" não', () => {
    expect([...chavesDeEnvio(CREDITOS)]).toEqual([ENVIO]);
    expect([...chavesDeEnvio('!Turmã  2026 = T\noutros = T\n* = T')]).toEqual(['!turma 2026']);
    expect(chavesDeEnvio('')).toEqual(new Set());
    expect(chavesDeEnvio(42)).toEqual(new Set());
  });
});

describe('pastasDeEnvio', () => {
  const todas = ['EVA_PASTA_0001', 'EVB_PASTA_0001', 'EVC_PASTA_0001', 'EVD_PASTA_0001'];

  it('acha a pasta direto no evento e dentro de cada ano ou banda, sem número de ordem no rótulo', async () => {
    const r = await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    expect(r).toEqual([
      { evento: 'Formatura', cap: 'ev-0', rotulo: '', id: 'ENVIO_A_00001', rk: '' },
      { evento: 'Interclasse', cap: 'ev-1', rotulo: '2025', id: 'ENVIO_B25_001', rk: '' },
      { evento: 'Interclasse', cap: 'ev-1', rotulo: '2026', id: 'ENVIO_B26_001', rk: '' },
      { evento: 'Festival', cap: 'ev-3', rotulo: '', id: 'ENVIO_D_00001', rk: '' },
      { evento: 'Festival', cap: 'ev-3', rotulo: 'Banda X', id: 'ENVIO_DX_0001', rk: '' },
    ]);
  });

  it('só lista pastas, e nunca abre pasta de fotógrafo (chala, mag, santa oficial, comissao)', async () => {
    await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    for (const u of chamadas) expect(u.searchParams.get('q')).toContain("mimeType = 'application/vnd.google-apps.folder'");
    expect(abertas()).toEqual(['EVA_PASTA_0001', 'EVB_PASTA_0001', 'EVB_2025_0001', 'EVB_2026_0001', 'EVC_PASTA_0001', 'EVD_PASTA_0001', 'EVD_BANDA_001']);
  });

  it('sem pasta de envio nos créditos, nenhuma chamada', async () => {
    expect(await pastasDeEnvio(env, capsDe(todas), 'chala = Luca\noutros = Turma')).toEqual([]);
    expect(chamadas).toHaveLength(0);
  });

  it('um evento que falha não derruba os outros', async () => {
    falham.add('EVB_PASTA_0001');
    const r = await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    expect(r.map(p => p.id)).toEqual(['ENVIO_A_00001', 'ENVIO_D_00001', 'ENVIO_DX_0001']);
  });

  it('teto de chamadas ao Drive (plano grátis: 50 por pedido)', async () => {
    const muitos = Array.from({ length: 30 }, (_, i) => `MUITO_${String(i).padStart(4, '0')}_01`);
    for (const id of muitos) ARVORE[id] = [pasta(`${id}_A`, 'Ano A'), pasta(`${id}_B`, 'Ano B')];
    try {
      await pastasDeEnvio(env, capsDe(muitos), CREDITOS);
      expect(chamadas.length).toBeLessThanOrEqual(40);
    } finally {
      for (const id of muitos) delete ARVORE[id];
    }
  });

  it('Workers Paid: o teto sobe e a lista sai inteira', async () => {
    const muitos = Array.from({ length: 30 }, (_, i) => `MUITO_${String(i).padStart(4, '0')}_01`);
    for (const id of muitos) ARVORE[id] = [pasta(`${id}_A`, 'Ano A'), pasta(`${id}_B`, 'Ano B')];
    try {
      await pastasDeEnvio({ ...env, WORKERS_PLANO: 'pago' }, capsDe(muitos), CREDITOS);
      expect(chamadas.length).toBe(90);
    } finally {
      for (const id of muitos) delete ARVORE[id];
    }
  });

  // 6.1.15: havia um corte nos 30 primeiros capítulos. O álbum da turma tem 34,
  // e os 4 últimos sumiam do "Mandar suas fotos" mesmo com pasta de envio.
  it('lê todos os capítulos, mesmo passando de 30', async () => {
    const muitos = Array.from({ length: 34 }, (_, i) => `CAP_${String(i).padStart(4, '0')}_0001`);
    for (const id of muitos) ARVORE[id] = lugar(id, `${id}_ENVIO`);
    try {
      const r = await pastasDeEnvio({ ...env, WORKERS_PLANO: 'pago' }, capsDe(muitos), CREDITOS);
      expect(r).toHaveLength(34);
      expect(r.map(p => p.id)).toEqual(muitos.map(id => `${id}_ENVIO`));
    } finally {
      for (const id of muitos) delete ARVORE[id];
    }
  });

  it('cache: a segunda leitura não chama o Drive; evento novo entra na hora', async () => {
    vi.stubGlobal('caches', fakeCaches());
    await pastasDeEnvio(env, capsDe(todas.slice(0, 2)), CREDITOS);
    const n = chamadas.length;
    await pastasDeEnvio(env, capsDe(todas.slice(0, 2)), CREDITOS);
    expect(chamadas.length).toBe(n);
    // Outro isolate (memória vazia) usa a Cache API.
    limpaCacheEnvio();
    await pastasDeEnvio(env, capsDe(todas.slice(0, 2)), CREDITOS);
    expect(chamadas.length).toBe(n);
    // Evento novo na pasta: a assinatura muda e a lista é lida de novo.
    const r = await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    expect(chamadas.length).toBeGreaterThan(n);
    expect(r.map(p => p.evento)).toContain('Festival');
  });
});

describe('pastasDeEnvio vencida (v4.2.0): servida na hora, relida em segundo plano', () => {
  const todas = ['EVA_PASTA_0001', 'EVB_PASTA_0001', 'EVC_PASTA_0001', 'EVD_PASTA_0001'];
  afterEach(() => { vi.useRealTimers(); });

  it('passada a meia hora, a próxima visita não espera o Drive: a releitura vai para o waitUntil', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T12:00:00Z'));
    vi.stubGlobal('caches', fakeCaches());
    const primeira = await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    const n = chamadas.length;
    expect(n).toBeGreaterThan(0);
    // Outro isolate, 2 h depois: a lista guardada está vencida.
    limpaCacheEnvio();
    vi.setSystemTime(new Date('2026-11-15T14:00:00Z'));
    /** @type {Promise<any>[]} */
    const fila = [];
    const r = await pastasDeEnvio(env, capsDe(todas), CREDITOS, { ctx: { waitUntil: p => { fila.push(p); } } });
    expect(r).toEqual(primeira);
    expect(chamadas.length).toBe(n);
    expect(fila).toHaveLength(1);
    await Promise.all(fila);
    expect(chamadas.length).toBe(2 * n);
    // Relida: a seguinte é fresca, sem Drive e sem fila.
    fila.length = 0;
    await pastasDeEnvio(env, capsDe(todas), CREDITOS, { ctx: { waitUntil: p => { fila.push(p); } } });
    expect(fila).toHaveLength(0);
    expect(chamadas.length).toBe(2 * n);
  });

  it('só o KV, sem Cache API (outro data center): a velha do KV também é servida na hora', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-15T12:00:00Z'));
    await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    const n = chamadas.length;
    limpaCacheEnvio();
    vi.setSystemTime(new Date('2026-11-17T12:00:00Z'));
    /** @type {Promise<any>[]} */
    const fila = [];
    const r = await pastasDeEnvio(env, capsDe(todas), CREDITOS, { ctx: { waitUntil: p => { fila.push(p); } } });
    expect(r.map(p => p.id)).toContain('ENVIO_DX_0001');
    expect(chamadas.length).toBe(n);
    expect(fila).toHaveLength(1);
    await Promise.all(fila);
  });

  it('mais velha que 7 dias conta como "sem lista": lê o Drive na hora', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-01T12:00:00Z'));
    await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    const n = chamadas.length;
    limpaCacheEnvio();
    vi.setSystemTime(new Date('2026-11-09T12:00:00Z'));
    await pastasDeEnvio(env, capsDe(todas), CREDITOS, { ctx: { waitUntil() {} } });
    expect(chamadas.length).toBe(2 * n);
  });

  it('KV, o recurso escasso: a releitura que acha a MESMA lista não regrava (só depois de 24 h)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.stubGlobal('caches', fakeCaches());
    const put = vi.spyOn(env.FOTOS, 'put');
    const conta = () => put.mock.calls.filter(c => String(c[0]).startsWith('envio:')).length;
    vi.setSystemTime(new Date('2026-11-15T12:00:00Z'));
    await pastasDeEnvio(env, capsDe(todas), CREDITOS);
    expect(conta()).toBe(1);
    // Releitura (o dono no cron, ou a vencida) com a mesma estrutura: sem escrita.
    vi.setSystemTime(new Date('2026-11-15T13:00:00Z'));
    await pastasDeEnvio(env, capsDe(todas), CREDITOS, { atualizar: true });
    expect(conta()).toBe(1);
    // Uma pasta de envio nova num evento: a lista mudou, regrava.
    ARVORE.EVC_PASTA_0001.push(pasta('ENVIO_C_00001', ENVIO));
    try {
      await pastasDeEnvio(env, capsDe(todas), CREDITOS, { atualizar: true });
      expect(conta()).toBe(2);
      // Igual, mas o que está no KV passou de 24 h: regrava para não vencer lá.
      vi.setSystemTime(new Date('2026-11-16T14:00:00Z'));
      await pastasDeEnvio(env, capsDe(todas), CREDITOS, { atualizar: true });
      expect(conta()).toBe(3);
    } finally {
      ARVORE.EVC_PASTA_0001.pop();
    }
  });
});

const EVENTO = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', galeriaCapitulos: true,
  driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`, galeriaCreditos: CREDITOS,
};
const api = async (/** @type {Record<string, any>} */ ev, { dono = false, slug = 'entrenos2026' } = {}) => {
  await saveEvents(env, [{ ...EVENTO, ...ev }]);
  /** @type {Record<string, string>} */
  const headers = { 'CF-Connecting-IP': '203.0.113.9' };
  if (dono) headers.Cookie = `__Host-session=${TOKEN}`;
  return worker.fetch(new Request(`${SITE}/api/galeria/envio?slug=${encodeURIComponent(slug)}`, { headers }), env, { waitUntil() {} });
};

describe('GET /api/galeria/envio', () => {
  it('álbum público: evento, rótulo e o link da pasta no Drive', async () => {
    const res = await api({});
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=600');
    const j = await res.json();
    expect(j.pastas).toHaveLength(5);
    // A ordem é a dos capítulos; o diálogo reordena pela linha do tempo da página.
    expect(j.pastas).toContainEqual({ evento: 'Formatura', cap: 'formatura', rotulo: '', url: 'https://drive.google.com/drive/folders/ENVIO_A_00001' });
    expect(j.pastas).toContainEqual({ evento: 'Festival', cap: 'festival', rotulo: 'Banda X', url: 'https://drive.google.com/drive/folders/ENVIO_DX_0001' });
    // Nada de ID cru nem e-mail dos créditos.
    expect(JSON.stringify(j)).not.toContain('@');
  });

  it('antes do lançamento ("Em breve"), só o dono', async () => {
    expect((await api({ comingSoon: true, visible: false })).status).toBe(404);
    expect((await api({ comingSoon: true, visible: false }, { dono: true })).status).toBe(200);
  });

  it('família/privado, sem capítulos ou slug inválido: nada', async () => {
    expect((await api({ accessType: 'family' })).status).toBe(404);
    expect((await api({ galeriaCapitulos: false })).status).toBe(404);
    expect((await api({}, { slug: '../x' })).status).toBe(400);
    expect((await api({}, { slug: 'outro' })).status).toBe(404);
  });

  it('evento só para aprovados: as pastas de envio não saem, nem para o dono', async () => {
    expect((await api({ accessType: 'aprovacao' }, { dono: true })).status).toBe(404);
  });

  it('Drive fora do ar: 503, e a página manda abrir a pasta do álbum', async () => {
    falham.add(RAIZ);
    expect((await api({})).status).toBe(503);
  });
});

describe('a página do álbum', () => {
  const caps = capsDe(['EVA_PASTA_0001', 'EVB_PASTA_0001']);
  const pagina = (/** @type {Record<string, any>} */ ev = {}) => galeriaIndiceHTML({
    event: /** @type {any} */ ({ ...EVENTO, galeriaAbertura: 'Oi.', ...ev }), caps, resumo: {}, ocultas: [], dono: false, indexavel: true, nonce: 'N',
  });

  it('com pasta de envio: a dica nova, o diálogo e o script; o botão continua link para a pasta do álbum', () => {
    const h = pagina();
    // v3.8.7: a dica saiu da abertura (a janela de envio explica); o link continua.
    expect(h).not.toContain('Toque em <b>Mandar suas fotos</b>');
    // Em destaque: botão ao lado do principal (v3.8.7).
    const bi = h.indexOf('<div class="al-btns">');
    const botao = bi === -1 ? null : trechoEntre(h.slice(bi), '<a class="al-btn al-b2 al-mandar" href="https://drive.google.com/drive/folders/', '</a></div');
    expect(botao).toMatch(/^<a class="al-btn al-b2 al-mandar" href="https:\/\/drive\.google\.com\/drive\/folders\/[^"]+" target="_blank" rel="nofollow noopener" data-acao="mandar-fotos"><svg/);
    expect(botao?.endsWith('</svg>Mandar suas fotos</a></div>')).toBe(true);
    expect(h).toContain('<dialog class="rs al-env" id="al-env" aria-labelledby="al-env-t" data-slug="entrenos2026">');
    expect(h).toContain(`<script nonce="N">${SCRIPT_ENVIO}</script>`);
    expect(h).toContain(`href="https://drive.google.com/drive/folders/${RAIZ}" target="_blank" rel="nofollow noopener" data-acao="mandar-fotos"><svg`);
    expect(h).toContain('Fazer upload');
  });

  it('só "outros" (o jeito antigo): a dica antiga, sem diálogo', () => {
    const h = pagina({ galeriaCreditos: 'chala = Luca\noutros = Turma 2026' });
    expect(h).toContain('a pasta <b>outros</b>');
    expect(h).not.toContain('id="al-env"');
  });

  it('família/privado ou sem créditos de envio: nada', () => {
    for (const ev of [{ accessType: 'family' }, { galeriaCreditos: 'chala = Luca' }]) {
      const h = pagina(ev);
      expect(h).not.toContain('id="al-env"');
      expect(h).not.toContain('al-dica">Toque');
    }
  });
});

// DOM mínimo para rodar o script do diálogo de verdade (o projeto não tem jsdom).
class El {
  constructor(/** @type {string} */ tag, /** @type {Record<string, string>} */ attrs = {}) {
    this.tagName = tag.toUpperCase();
    this.attrs = { ...attrs };
    /** @type {El[]} */
    this.children = [];
    this.textContent = '';
    this.className = '';
    this.hidden = false;
    this.open = false;
    /** @type {Record<string, Function[]>} */
    this.ouvintes = {};
    this.focado = false;
  }
  get firstChild() { return this.children[0] || null; }
  appendChild(/** @type {El} */ c) { this.children.push(c); return c; }
  removeChild(/** @type {El} */ c) { this.children = this.children.filter(x => x !== c); return c; }
  getAttribute(/** @type {string} */ k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(/** @type {string} */ t, /** @type {Function} */ f) { (this.ouvintes[t] ||= []).push(f); }
  dispara(/** @type {string} */ t, /** @type {any} */ e = {}) { for (const f of this.ouvintes[t] || []) f({ preventDefault() { e.prevenido = true; }, ...e }); return e; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  focus() { this.focado = true; }
  /** @returns {El[]} */
  todos() { return this.children.flatMap(c => [c, ...c.todos()]); }
  querySelector(/** @type {string} */ s) {
    if (s === 'a') return this.todos().find(c => c.tagName === 'A') || null;
    if (s === '[data-env="fechar"]') return this.todos().find(c => c.attrs['data-env'] === 'fechar') || null;
    if (s === '.al-env-raiz') return this.todos().find(c => c.className === 'al-env-raiz') || null;
    throw new Error(`seletor não simulado: ${s}`);
  }
  /** O texto visível de uma opção (nome + subtítulo). */
  get texto() { return this.textContent + this.children.map(c => c.texto).join('|'); }
}

function montaDOM(/** @type {string[]} */ ordemDosCards) {
  const fechar = new El('button', { 'data-env': 'fechar' });
  const raiz = new El('p');
  raiz.className = 'al-env-raiz';
  const d = new El('dialog', { 'data-slug': 'entrenos2026' });
  d.appendChild(fechar);
  d.appendChild(raiz);
  const ids = { 'al-env': d, 'al-env-lista': new El('ul'), 'al-env-t': new El('p'), 'al-env-msg': new El('p'), 'al-env-voltar': new El('button') };
  const botao = Object.assign(new El('a', { 'data-acao': 'mandar-fotos' }), { href: PASTA_DO_ALBUM });
  const cards = ordemDosCards.map(c => new El('a', { 'data-cap': c }));
  const document = {
    querySelector: (/** @type {string} */ s) => (s === '[data-acao="mandar-fotos"]' ? botao : null),
    getElementById: (/** @type {string} */ id) => /** @type {any} */ (ids)[id] || null,
    querySelectorAll: (/** @type {string} */ s) => (s === '.ix-card[data-cap]' ? cards : []),
    createElement: (/** @type {string} */ t) => new El(t),
  };
  return { document, botao, raiz, ...ids };
}

/** Roda o script com o DOM simulado e um fetch dado (e, se dado, o endereço da página). */
function roda(/** @type {string[]} */ cards, /** @type {Function} */ fetch, /** @type {string} */ hash = '') {
  const dom = montaDOM(cards);
  /** @type {Record<string, Function[]>} */
  const ouvintes = {};
  /** @type {string[]} */
  const trocas = [];
  const location = { hash, pathname: '/', search: '' };
  const janela = hash === ''
    ? { fetch }
    : {
      fetch, location,
      history: { state: null, replaceState(/** @type {any} */ _s, /** @type {string} */ _t, /** @type {string} */ url) { trocas.push(url); location.hash = ''; } },
      addEventListener(/** @type {string} */ t, /** @type {Function} */ f) { (ouvintes[t] ||= []).push(f); },
    };
  new Function('document', 'window', 'fetch', SCRIPT_ENVIO)(dom.document, janela, fetch);
  const vaiPara = (/** @type {string} */ h) => { location.hash = h; for (const f of ouvintes.hashchange || []) f(); };
  return { ...dom, trocas, vaiPara };
}
const espera = () => new Promise(r => setTimeout(r, 0));
const PASTA_DO_ALBUM = 'https://drive.google.com/drive/folders/RAIZ_ALBUM_0001';
const PASTAS = [
  { evento: 'Formatura', cap: 'formatura', rotulo: '', url: 'https://drive.google.com/drive/folders/ENVIO_A_00001' },
  { evento: 'Interclasse', cap: 'interclasse', rotulo: '2025', url: 'https://drive.google.com/drive/folders/ENVIO_B25_001' },
  { evento: 'Interclasse', cap: 'interclasse', rotulo: '2026', url: 'https://drive.google.com/drive/folders/ENVIO_B26_001' },
  { evento: 'Golpe', cap: 'golpe', rotulo: '', url: 'javascript:alert(1)' },
];

describe('o script do diálogo', () => {
  it('é JS válido, sem innerHTML, e só pede à própria origem', () => {
    expect(() => new Function(SCRIPT_ENVIO)).not.toThrow();
    expect(SCRIPT_ENVIO).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write|outerHTML/);
    expect(SCRIPT_ENVIO).toContain("fetch('/api/galeria/envio?slug=' + encodeURIComponent(slug)");
  });

  it('abre o diálogo, lista os eventos em ordem alfabética e leva à pasta certa', async () => {
    const pedidos = [];
    const dom = roda(['interclasse', 'formatura'], async (/** @type {string} */ u) => { pedidos.push(u); return { ok: true, json: async () => ({ pastas: PASTAS }) }; });
    const e = dom.botao.dispara('click', {});
    expect(e.prevenido).toBe(true);
    expect(dom['al-env'].open).toBe(true);
    expect(dom['al-env-msg'].textContent).toBe('Carregando os eventos…');
    await espera(); await espera();
    expect(pedidos).toEqual(['/api/galeria/envio?slug=entrenos2026']);
    expect(dom['al-env-t'].textContent).toBe('Para qual evento?');
    const ops = dom['al-env-lista'].children.map(li => li.children[0]);
    // Ordem alfabética (6.1.15), não a dos cartões da página (lá Interclasse
    // vem primeiro); o link que não é do Drive ("Golpe") some.
    expect(ops.map(o => o.tagName)).toEqual(['A', 'BUTTON']);
    expect(ops[0]).toMatchObject({ href: PASTAS[0].url, target: '_blank', rel: 'nofollow noopener' });
    expect(ops[1].texto).toContain('Interclasse');
    expect(ops[1].texto).toContain('2 pastas');
    // Evento com anos: o segundo passo, com "Voltar".
    ops[1].dispara('click');
    expect(dom['al-env-t'].textContent).toBe('Interclasse');
    expect(dom['al-env-voltar'].hidden).toBe(false);
    const anos = dom['al-env-lista'].children.map(li => li.children[0]);
    expect(anos.map(a => [a.texto, a.href])).toEqual([['2025', PASTAS[1].url], ['2026', PASTAS[2].url]]);
    expect(anos[0].focado).toBe(true);
    dom['al-env-voltar'].dispara('click');
    expect(dom['al-env-t'].textContent).toBe('Para qual evento?');
    // Fechar e abrir de novo não pede a lista outra vez.
    dom['al-env'].children[0].dispara('click');
    expect(dom['al-env'].open).toBe(false);
    dom.botao.dispara('click', {});
    expect(pedidos).toHaveLength(1);
  });

  it('ordem alfabética sem olhar maiúscula e acento, número como número, e "Fotos gerais" primeiro (6.1.15)', async () => {
    const url = (/** @type {string} */ id) => `https://drive.google.com/drive/folders/${id}_ENVIO_0001`;
    const pastas = [
      { evento: 'Shows no recreio', cap: 'shows', rotulo: 'Banda Zenite', url: url('ZEN') },
      { evento: 'Shows no recreio', cap: 'shows', rotulo: 'Banda do Clovis', url: url('CLO') },
      { evento: 'Estudos do Meio', cap: 'estudos', rotulo: 'Xingu', url: url('XIN') },
      { evento: 'Estudos do Meio', cap: 'estudos', rotulo: 'Maranhão', url: url('MAR') },
      { evento: 'Estudos do Meio', cap: 'estudos', rotulo: 'xavantes', url: url('XAV') },
      { evento: 'PiauiFut', cap: 'piauifut', rotulo: 'Dia 10', url: url('D10') },
      { evento: 'PiauiFut', cap: 'piauifut', rotulo: 'Dia 2', url: url('D02') },
      { evento: 'PiauiFut', cap: 'piauifut', rotulo: '', url: url('GER') },
      { evento: 'Apresentação de dança', cap: 'danca', rotulo: '', url: url('DAN') },
      { evento: 'amarelinhos', cap: 'amarelinhos', rotulo: '', url: url('AMA') },
      { evento: 'Dia da Tribo 2025', cap: 'tribo-2025', rotulo: '', url: url('T25') },
      { evento: 'Dia da Tribo 2024', cap: 'tribo-2024', rotulo: '', url: url('T24') },
    ];
    // Os cartões da página em outra ordem: não contam mais.
    const dom = roda(['shows', 'piauifut', 'estudos', 'tribo-2025', 'danca', 'amarelinhos', 'tribo-2024'], async () => ({ ok: true, json: async () => ({ pastas }) }));
    dom.botao.dispara('click', {});
    await espera(); await espera();
    const nomes = () => dom['al-env-lista'].children.map(li => li.children[0].children[0].children[0].textContent);
    expect(nomes()).toEqual(['amarelinhos', 'Apresentação de dança', 'Dia da Tribo 2024', 'Dia da Tribo 2025', 'Estudos do Meio', 'PiauiFut', 'Shows no recreio']);
    const abre = (/** @type {string} */ nome) => dom['al-env-lista'].children.map(li => li.children[0]).find(o => o.texto.startsWith(nome)).dispara('click');
    abre('Estudos do Meio');
    expect(nomes()).toEqual(['Maranhão', 'xavantes', 'Xingu']);
    dom['al-env-voltar'].dispara('click');
    abre('PiauiFut');
    expect(nomes()).toEqual(['Fotos gerais do evento', 'Dia 2', 'Dia 10']);
    dom['al-env-voltar'].dispara('click');
    abre('Shows no recreio');
    expect(nomes()).toEqual(['Banda do Clovis', 'Banda Zenite']);
    // A lista guardada não muda de ordem por ter sido ordenada na tela.
    expect(pastas.map(p => p.rotulo).slice(0, 2)).toEqual(['Banda Zenite', 'Banda do Clovis']);
  });

  // Links diretos (6.2.0, pedido do dono): o álbum com #enviar já abre a
  // janela, e #enviar/<evento>[/<pasta>] já abre no evento ou na pasta.
  describe('link direto (#enviar)', () => {
    const resposta = async () => ({ ok: true, json: async () => ({ pastas: PASTAS }) });
    const ops = (/** @type {any} */ dom) => dom['al-env-lista'].children.map((/** @type {El} */ li) => li.children[0]);

    it('#enviar abre a janela sem toque, com a lista inteira', async () => {
      const dom = roda([], resposta, '#enviar');
      expect(dom['al-env'].open).toBe(true);
      expect(dom['al-env-msg'].textContent).toBe('Carregando os eventos…');
      await espera(); await espera();
      expect(dom['al-env-t'].textContent).toBe('Para qual evento?');
      expect(ops(dom).map((/** @type {El} */ o) => o.tagName)).toEqual(['A', 'BUTTON']);
    });

    it('#enviar/<evento> abre no evento: uma pasta só vira um link; várias, a escolha com "Voltar"', async () => {
      const um = roda([], resposta, '#enviar/formatura');
      await espera(); await espera();
      expect(um['al-env-t'].textContent).toBe('Formatura');
      expect(ops(um).map((/** @type {El} */ o) => [o.texto, o.href])).toEqual([['Abrir a pasta do evento', PASTAS[0].url]]);
      expect(um['al-env-voltar'].hidden).toBe(false);
      expect(um['al-env-msg'].textContent).toBe('');
      um['al-env-voltar'].dispara('click');
      expect(um['al-env-t'].textContent).toBe('Para qual evento?');

      const varios = roda([], resposta, '#enviar/Interclasse');
      await espera(); await espera();
      expect(varios['al-env-t'].textContent).toBe('Interclasse');
      expect(ops(varios).map((/** @type {El} */ o) => o.texto)).toEqual(['2025', '2026']);
    });

    it('#enviar/<evento>/<pasta> abre só aquela pasta; sem maiúscula, acento, hífen ou espaço contar', async () => {
      const url = (/** @type {string} */ id) => `https://drive.google.com/drive/folders/${id}_ENVIO_0001`;
      const pastas = [
        { evento: 'Estudos do Meio', cap: 'estudos-do-meio', rotulo: 'Maranhão', url: url('MAR') },
        { evento: 'Estudos do Meio', cap: 'estudos-do-meio', rotulo: 'Xingu', url: url('XIN') },
        { evento: 'PiauiFut 2025', cap: 'piauifut-2025', rotulo: 'Dia 1 - extra', url: url('D1X') },
        { evento: 'PiauiFut 2025', cap: 'piauifut-2025', rotulo: 'Dia 1', url: url('D01') },
      ];
      const r = async () => ({ ok: true, json: async () => ({ pastas }) });
      for (const [hash, texto, href] of [
        ['#enviar/estudos-do-meio/maranhao', 'Maranhão', url('MAR')],
        ['#enviar/Estudos%20do%20Meio/XINGU', 'Xingu', url('XIN')],
        ['#enviar/piauifut-2025/dia-1-extra', 'Dia 1 - extra', url('D1X')],
        ['#enviar/piauifut-2025/dia-1', 'Dia 1', url('D01')],
      ]) {
        const dom = roda([], r, hash);
        await espera(); await espera();
        expect(ops(dom).map((/** @type {El} */ o) => [o.texto, o.href])).toEqual([[texto, href]]);
      }
      // Pasta que não existe no evento: todas as do evento.
      const dom = roda([], r, '#enviar/estudos-do-meio/abrolhos');
      await espera(); await espera();
      expect(ops(dom).map((/** @type {El} */ o) => o.texto)).toEqual(['Maranhão', 'Xingu']);
    });

    it('evento que não existe: a lista inteira; e o que não é #enviar não abre nada', async () => {
      const dom = roda([], resposta, '#enviar/nao-existe');
      await espera(); await espera();
      expect(dom['al-env-t'].textContent).toBe('Para qual evento?');
      for (const hash of ['#eventos', '#enviarx', '#rosto']) {
        const outro = roda([], resposta, hash);
        expect(outro['al-env'].open).toBe(false);
      }
    });

    it('com a página aberta, um link #enviar/... abre a janela; fechar tira o # do endereço', async () => {
      const dom = roda([], resposta, '#eventos');
      expect(dom['al-env'].open).toBe(false);
      dom.vaiPara('#enviar/interclasse/2026');
      await espera(); await espera();
      expect(dom['al-env'].open).toBe(true);
      expect(ops(dom).map((/** @type {El} */ o) => o.texto)).toEqual(['2026']);
      dom['al-env'].children[0].dispara('click');
      dom['al-env'].dispara('close');
      expect(dom.trocas).toEqual(['/']);
      // O botão, depois, volta à lista inteira (não ao evento do link).
      dom.botao.dispara('click', {});
      expect(dom['al-env-t'].textContent).toBe('Para qual evento?');
    });

    it('lista vazia: #enviar abre a janela com a pasta do álbum', async () => {
      const dom = roda([], async () => ({ ok: true, json: async () => ({ pastas: [] }) }), '#enviar');
      await espera(); await espera();
      expect(dom['al-env'].open).toBe(true);
      expect(ops(dom).map((/** @type {El} */ o) => o.texto)).toEqual(['Abrir a pasta do álbum|As fotos vão para a pasta do álbum no Google Drive']);
    });
  });

  it('com o envio pelo site ligado (sem diálogo), #enviar vai para a página de envio', () => {
    expect(() => new Function(SCRIPT_ENVIO_PAGINA)).not.toThrow();
    for (const [hash, vai] of [['#enviar', true], ['#enviar/festa-junina', true], ['#eventos', false], ['', false]]) {
      /** @type {string[]} */
      const foi = [];
      const location = { hash, replace(/** @type {string} */ u) { foi.push(u); } };
      const document = { querySelector: (/** @type {string} */ s) => (s === 'a.al-mandar' ? { href: 'https://entrenos2026.com/enviar' } : null) };
      new Function('document', 'location', 'window', SCRIPT_ENVIO_PAGINA)(document, location, { addEventListener() {} });
      expect(foi).toEqual(vai ? ['https://entrenos2026.com/enviar'] : []);
    }
  });

  it('Ctrl/Cmd+clique segue o link normal (a pasta do álbum)', () => {
    const dom = roda([], async () => ({ ok: true, json: async () => ({ pastas: PASTAS }) }));
    expect(dom.botao.dispara('click', { ctrlKey: true }).prevenido).toBeUndefined();
    expect(dom['al-env'].open).toBe(false);
  });

  it('se a lista não vem, explica, oferece a pasta do álbum e "Tentar de novo" (v3.7.2)', async () => {
    for (const resposta of [async () => ({ ok: false, json: async () => ({}) }), async () => ({ ok: true, json: async () => ({}) }), async () => { throw new Error('rede'); }]) {
      const dom = roda([], resposta);
      dom.botao.dispara('click', {});
      await espera(); await espera();
      expect(dom['al-env-msg'].textContent).toContain('Não consegui carregar a lista de eventos agora.');
      const ops = dom['al-env-lista'].children.map(li => li.children[0]);
      expect(ops.map(o => o.tagName)).toEqual(['A', 'BUTTON']);
      expect(ops[0]).toMatchObject({ href: PASTA_DO_ALBUM, target: '_blank' });
      expect(ops[1].texto).toContain('Tentar de novo');
      // O "Não achou o evento? Abrir a pasta do álbum" de baixo seria o mesmo link duas vezes.
      expect(dom.raiz.hidden).toBe(true);
    }
  });

  // Revisão de UI/UX de 30/11/2026: lista VAZIA não é falha. O servidor responde
  // 503 quando o Drive falha; `{ pastas: [] }` quer dizer que os créditos marcam
  // uma pasta de envio ("!") que não está dentro de nenhum evento. Antes, a
  // pessoa via "Não consegui carregar" e um "Tentar de novo" que nunca dava
  // certo. Como diz docs/ALBUM.md: sem pasta de envio, o botão abre a pasta do álbum.
  it('lista vazia: o diálogo leva à pasta do álbum, sem "Tentar de novo"', async () => {
    const dom = roda([], async () => ({ ok: true, json: async () => ({ pastas: [] }) }));
    dom.botao.dispara('click', {});
    await espera(); await espera();
    expect(dom['al-env-msg'].textContent).toBe('');
    const ops = dom['al-env-lista'].children.map(li => li.children[0]);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ tagName: 'A', href: PASTA_DO_ALBUM, target: '_blank', rel: 'nofollow noopener' });
    expect(ops[0].texto).toContain('Abrir a pasta do álbum');
  });

  it('lista vazia já conhecida antes do toque: o botão segue como link para a pasta do álbum', async () => {
    const pedidos = [];
    const dom = roda([], async (/** @type {string} */ u) => { pedidos.push(u); return { ok: true, json: async () => ({ pastas: [] }) }; });
    dom.botao.dispara('focus');
    await espera(); await espera();
    const e = dom.botao.dispara('click', {});
    expect(e.prevenido).toBeUndefined();
    expect(dom['al-env'].open).toBe(false);
    expect(pedidos).toHaveLength(1);
  });
});
