// Ajuste de relógio por pasta de autor (#440). O que estes testes prendem:
//  1. O campo `galeriaAjusteHorario`: linhas `pasta = ±HH:MM`, sinal opcional,
//     inválidas e acima de 72 h descartadas, chave repetida vale a primeira.
//  2. A soma na hora de captura (cruza dia, mês e ano).
//  3. A ORDEM: o deslocamento da pasta de autor entra antes de ordenar; sem o
//     campo a ordem é a de sempre; a foto solta na raiz não muda; a chave do
//     cache leva o ajuste (mudar o campo refaz a lista).
//  4. O campo sobrevive a um PUT parcial (está em DEFAULT_EVENT).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { listaPasta, limpaCacheDrive, normalizaAjusteHorario, parseAjusteHorario, somaMinutosNaHora, opcoesBasicasDaLista } from '../src/drive.js';
import { DEFAULT_EVENT } from '../src/config.js';
import { normalizeEventFields } from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { withDurableObjects } from './helpers/do.js';

const RAIZ = 'RAIZ_PASTA_0001';
const MAG = 'PASTA_MAG_00001';
const CHALA = 'PASTA_CHALA_001';

const img = (id, name, time) => ({
  id, name, mimeType: 'image/jpeg', size: '1000',
  imageMediaMetadata: { width: 3000, height: 2000, ...(time ? { time } : {}) },
});
const pasta = (id, name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' });

const ARVORE = {
  [RAIZ]: [[
    img('RAIZ_FOTO_0001', 'solta.jpg', '2026:03:14 10:00:00'),
    pasta(MAG, ' MAG '),
    pasta(CHALA, 'Chala'),
  ]],
  [MAG]: [[img('MAG_FOTO_00001', 'm1.jpg', '2026:03:14 10:30:00'), img('MAG_SEM_HORA_1', 'm2.jpg')]],
  [CHALA]: [[img('CHALA_FOTO_001', 'c1.jpg', '2026:03:14 10:15:00')]],
};

const CREDITOS = 'chala = Luca F. Chala\nmag = Mag\n';

function stubFetch() {
  vi.stubGlobal('fetch', vi.fn(async input => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'www.googleapis.com' && url.pathname === '/drive/v3/files') {
      const id = (url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1];
      const paginas = ARVORE[id];
      if (!paginas) return Response.json({ error: { code: 404, message: 'x', errors: [{ reason: 'notFound' }] } }, { status: 404 });
      return Response.json({ files: paginas[0] });
    }
    return new Response('x', { status: 599 });
  }));
}

function fakeKV() {
  const store = new Map();
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}

let env;
beforeEach(async () => {
  limpaCacheDrive();
  stubFetch();
  env = withDurableObjects({ FOTOS: fakeKV(), GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste' });
  await saveEvents(env, [{ id: '1', slug: 'formatura', title: 'Formatura 2026', accessType: 'public' }]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const raiz = { id: RAIZ, resourceKey: '' };
const ids = s => s.fotos.map(f => f[0]);
const horaDe = (secao, id) => secao.fotos.find(f => f[0] === id)?.[6];

describe('normalizaAjusteHorario (o campo)', () => {
  it('aceita sinal + ou -, e sem sinal conta como +; grava no formato canônico', () => {
    expect(normalizaAjusteHorario('Câmera do João = +00:12\nPasta X = -1:05\nY = 3:00')).toBe(
      'Câmera do João = +00:12\nPasta X = -01:05\nY = +03:00',
    );
  });

  it('descarta linha inválida, sem chave, minutos acima de 59, acima de 72 h e sem "="', () => {
    const v = [
      'sem igual +00:10',
      '= +00:10',
      'A = 00:60',
      'B = 73:00',
      'C = 72:00',
      'D = abc',
      'E = +1:5',
      'F = ++01:00',
    ].join('\n');
    expect(normalizaAjusteHorario(v)).toBe('C = +72:00');
  });

  it('chave repetida vale a primeira (a chave é a de chavePasta: sem maiúscula nem acento)', () => {
    expect(normalizaAjusteHorario('Mág = +00:10\nmag = -02:00')).toBe('Mág = +00:10');
  });

  it('no máximo 20 linhas e não-texto vira vazio', () => {
    const muitas = Array.from({ length: 30 }, (_, i) => `p${i} = +00:01`).join('\n');
    expect(normalizaAjusteHorario(muitas).split('\n')).toHaveLength(20);
    expect(normalizaAjusteHorario(undefined)).toBe('');
    expect(normalizaAjusteHorario(42)).toBe('');
  });

  it('parseAjusteHorario devolve chave → minutos com sinal', () => {
    const m = parseAjusteHorario('Câmera do João = +00:12\nPasta X = -1:05');
    expect(m.get('camera do joao')).toBe(12);
    expect(m.get('pasta x')).toBe(-65);
    expect(parseAjusteHorario('').size).toBe(0);
  });
});

describe('somaMinutosNaHora', () => {
  it('soma e subtrai na escala AAAAMMDDHHMMSS, cruzando dia, mês e ano', () => {
    expect(somaMinutosNaHora(20260314100000, 12)).toBe(20260314101200);
    expect(somaMinutosNaHora(20260314100000, -65)).toBe(20260314085500);
    expect(somaMinutosNaHora(20251231235900, 2)).toBe(20260101000100);
    expect(somaMinutosNaHora(20260301000000, -1)).toBe(20260228235900);
  });
});

describe('ordem da galeria com ajuste de horário', () => {
  it('sem o campo, a seção fica na ordem de sempre (hora crua)', async () => {
    const d = await listaPasta(env, raiz, { creditos: CREDITOS });
    const rz = d.secoes[0];
    expect(ids(rz)).toEqual(['RAIZ_FOTO_0001', 'CHALA_FOTO_001', 'MAG_FOTO_00001', 'MAG_SEM_HORA_1']);
    expect(horaDe(rz, 'MAG_FOTO_00001')).toBe(20260314103000);
  });

  it('com "mag = -00:20", a foto da Mag (10:30) passa para 10:10 e vem antes da Chala (10:15), com a sem EXIF dela', async () => {
    const d = await listaPasta(env, raiz, { creditos: CREDITOS, ajuste: 'mag = -00:20' });
    const rz = d.secoes[0];
    // a foto da Mag sem EXIF pega a hora da anterior do mesmo autor (10:10) e fica logo depois dela
    expect(ids(rz)).toEqual(['RAIZ_FOTO_0001', 'MAG_FOTO_00001', 'MAG_SEM_HORA_1', 'CHALA_FOTO_001']);
    expect(horaDe(rz, 'MAG_FOTO_00001')).toBe(20260314101000);
  });

  it('a foto solta na raiz (sem pasta de autor) não muda com o ajuste', async () => {
    const d = await listaPasta(env, raiz, { creditos: CREDITOS, ajuste: 'mag = -00:20\nchala = +05:00' });
    expect(horaDe(d.secoes[0], 'RAIZ_FOTO_0001')).toBe(20260314100000);
  });

  it('o ajuste de uma pasta não move as fotos de outra', async () => {
    const d = await listaPasta(env, raiz, { creditos: CREDITOS, ajuste: 'chala = +01:00' });
    const rz = d.secoes[0];
    expect(horaDe(rz, 'CHALA_FOTO_001')).toBe(20260314111500);
    expect(horaDe(rz, 'MAG_FOTO_00001')).toBe(20260314103000);
  });

  it('mudar o campo refaz a lista (a chave do cache leva o ajuste)', async () => {
    const antes = await listaPasta(env, raiz, { creditos: CREDITOS });
    const depois = await listaPasta(env, raiz, { creditos: CREDITOS, ajuste: 'mag = -00:20' });
    expect(ids(antes.secoes[0])).not.toEqual(ids(depois.secoes[0]));
    const voltou = await listaPasta(env, raiz, { creditos: CREDITOS });
    expect(ids(voltou.secoes[0])).toEqual(ids(antes.secoes[0]));
  });
});

describe('o campo no projeto', () => {
  it('está em DEFAULT_EVENT e um PUT parcial não o apaga', () => {
    expect(DEFAULT_EVENT).toHaveProperty('galeriaAjusteHorario', '');
    const existente = { ...DEFAULT_EVENT, galeriaAjusteHorario: 'mag = -00:20' };
    expect(normalizeEventFields({ title: 'Outro título' }, existente, []).galeriaAjusteHorario).toBe('mag = -00:20');
    expect(normalizeEventFields({ galeriaAjusteHorario: 'A = +1:5\nB = +00:10' }, DEFAULT_EVENT, []).galeriaAjusteHorario).toBe('B = +00:10');
  });

  it('chega à listagem pela opção ajuste', () => {
    expect(opcoesBasicasDaLista({ galeriaAjusteHorario: 'mag = -00:20' }, 30).ajuste).toBe('mag = -00:20');
    expect(opcoesBasicasDaLista({}, 30).ajuste).toBe('');
  });
});
