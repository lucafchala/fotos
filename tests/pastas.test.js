// "Pastas e links…" do painel (v6.4.0). O que estes testes prendem:
//  1. a árvore (arvoreDePastas, src/drive.js): dois níveis, em ordem natural,
//     com o resourceKey no link; uma subpasta que falha não derruba as outras;
//     o teto de subpastas abertas e o aviso de lista cortada;
//  2. a API (/api/pastas): só o dono; os links do site e, no evento só para
//     aprovados, as duas páginas de aprovar; Drive fora do ar ainda devolve a
//     pasta do projeto; nada de cache;
//  3. o painel: o item "Pastas e links…" e o atalho "Pedidos de acesso" no
//     menu de quem deve tê-los, e a janela monta os nomes por textContent.

import { aposAbertura } from './helpers/trechos.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { arvoreDePastas, limpaCacheDrive } from '../src/drive.js';
import { saveEvents } from '../src/projetos.js';
import { PAINEL_PASTAS_MAX, DOMINIOS_DE_ALBUM } from '../src/config.js';
import { cardProjetoPainel, ICONES } from '../src/ui/painel-cartao.js';
import { dashboardHTML } from './helpers/painel-inline.js';
import { withDurableObjects } from './helpers/do.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'f'.repeat(64);
const RAIZ = 'PASTARAIZ_00000001';
const pasta = (id, name, resourceKey) => ({ id, name, mimeType: 'application/vnd.google-apps.folder', ...(resourceKey ? { resourceKey } : {}) });
const [DOMINIO, { slug: ALBUM }] = Object.entries(DOMINIOS_DE_ALBUM)[0];

function fakeKV(inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}

const EVENTOS = [
  { id: '1', slug: 'formatura', title: 'Formatura', accessType: 'public', galeriaCapitulos: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`, driveUrlInstagram: 'https://drive.google.com/drive/folders/PASTAREDES_0000001', driveUrlVideos: 'https://drive.google.com/drive/folders/PASTAVIDEOS_000001?resourcekey=0-abc' },
  { id: '2', slug: 'festa-teste', title: 'Festa teste', accessType: 'aprovacao', albumPai: ALBUM, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` },
  { id: '3', slug: 'sem-pasta', title: 'Sem pasta', accessType: 'public', driveUrl: '' },
];

let env;
let arvore;
let falha;
let chamadas;
let inteiras;
let naRaiz;
let falhaSoltas;
let maisPaginas;

beforeEach(async () => {
  limpaCacheDrive();
  falha = new Set();
  chamadas = [];
  inteiras = 0;
  naRaiz = [];
  falhaSoltas = maisPaginas = false;
  arvore = {
    // Fora de ordem de propósito: a janela mostra em ordem natural.
    [RAIZ]: [pasta('PASTACAP_10_000001', '10 - Pista'), pasta('PASTACAP_02_000001', '2 - Cerimônia', '0-rk2')],
    PASTACAP_10_000001: [pasta('PASTAMAG_10_00001', 'mag'), pasta('PASTACHA_10_00001', 'chala')],
    PASTACAP_02_000001: [pasta('PASTACHA_02_00001', 'chala')],
  };
  vi.stubGlobal('fetch', vi.fn(async input => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.pathname === '/drive/v3/files') {
      const id = (url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1];
      chamadas.push(id);
      if (!(url.searchParams.get('q') || '').includes("mimeType = 'application/vnd.google-apps.folder'")) {
        // Só a conta das fotos soltas pede a pasta inteira, e só a da raiz.
        expect(id).toBe(RAIZ);
        inteiras++;
        if (falhaSoltas) return new Response('{}', { status: 500 });
        return Response.json({ files: [...(arvore[id] || []), ...naRaiz], ...(maisPaginas ? { nextPageToken: 'x' } : {}) });
      }
      if (falha.has(id)) return new Response('{}', { status: 500 });
      return Response.json({ files: arvore[id] || [] });
    }
    return new Response('nao esperado', { status: 599 });
  }));
  env = withDurableObjects({
    FOTOS: fakeKV({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) }),
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123',
    SIGNING_SECRET: 's'.repeat(48),
  });
  await saveEvents(env, structuredClone(EVENTOS));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('arvoreDePastas', () => {
  it('dois níveis, em ordem natural, com o resourceKey guardado', async () => {
    const a = await arvoreDePastas(env, { id: RAIZ, resourceKey: '' });
    expect(a.truncada).toBe(false);
    expect(a.itens.map(p => p.nome)).toEqual(['2 - Cerimônia', '10 - Pista']);
    expect(a.itens[0].rk).toBe('0-rk2');
    expect(a.itens[1].filhas.map(f => f.nome)).toEqual(['chala', 'mag']);
    expect(a.itens.every(p => p.aberta && !p.falhou)).toBe(true);
  });

  it('uma subpasta que falha não derruba as outras', async () => {
    falha.add('PASTACAP_10_000001');
    const a = await arvoreDePastas(env, { id: RAIZ, resourceKey: '' });
    const pista = a.itens.find(p => p.nome === '10 - Pista');
    expect(pista.falhou).toBe(true);
    expect(pista.filhas).toEqual([]);
    expect(a.itens.find(p => p.nome === '2 - Cerimônia').filhas.map(f => f.nome)).toEqual(['chala']);
  });

  it('a raiz que falha lança (a API transforma em aviso)', async () => {
    falha.add(RAIZ);
    await expect(arvoreDePastas(env, { id: RAIZ, resourceKey: '' })).rejects.toThrow();
  });

  it('abre só até o teto de subpastas e avisa que a lista foi cortada', async () => {
    arvore[RAIZ] = Array.from({ length: PAINEL_PASTAS_MAX + 3 }, (_, i) => pasta(`PASTAMUITAS_${String(i).padStart(4, '0')}`, `Evento ${i + 1}`));
    const a = await arvoreDePastas(env, { id: RAIZ, resourceKey: '' });
    expect(a.itens).toHaveLength(PAINEL_PASTAS_MAX + 3);
    expect(a.itens.filter(p => p.aberta)).toHaveLength(PAINEL_PASTAS_MAX);
    expect(a.truncada).toBe(true);
    // a raiz + uma por subpasta aberta: nunca mais que isso
    expect(chamadas).toHaveLength(1 + PAINEL_PASTAS_MAX);
  });
});

const api = (query, { dono = true } = {}) => worker.fetch(
  new Request(`${SITE}/api/pastas?${query}`, { headers: dono ? { Cookie: `__Host-session=${TOKEN}` } : {} }),
  env, { waitUntil() {} },
);

describe('GET /api/pastas', () => {
  it('só o dono, e nem chega ao Drive sem sessão', async () => {
    expect((await api('slug=formatura', { dono: false })).status).toBe(401);
    expect(chamadas).toEqual([]);
  });

  it('projeto desconhecido: 404', async () => {
    expect((await api('slug=nao-existe')).status).toBe(404);
  });

  it('projeto comum: a galeria, a pasta, os capítulos com as pastas de dentro e as pastas extras; sem cache', async () => {
    const r = await api('slug=formatura');
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const j = await r.json();
    expect(j.aprovacao).toBe(false);
    expect(j.raiz).toBe(`https://drive.google.com/drive/folders/${RAIZ}`);
    expect(j.site).toEqual([{ rotulo: 'Galeria no site', url: `${SITE}/galeria/formatura` }]);
    expect(j.itens.map(p => p.nome)).toEqual(['2 - Cerimônia', '10 - Pista']);
    expect(j.itens[0].url).toBe('https://drive.google.com/drive/folders/PASTACAP_02_000001?resourcekey=0-rk2');
    expect(j.itens[1].filhas).toEqual([
      { nome: 'chala', url: 'https://drive.google.com/drive/folders/PASTACHA_10_00001' },
      { nome: 'mag', url: 'https://drive.google.com/drive/folders/PASTAMAG_10_00001' },
    ]);
    expect(j.outras).toEqual([
      { rotulo: 'Pasta "para redes"', url: 'https://drive.google.com/drive/folders/PASTAREDES_0000001' },
      { rotulo: 'Pasta dos vídeos', url: 'https://drive.google.com/drive/folders/PASTAVIDEOS_000001?resourcekey=0-abc' },
    ]);
    expect(j.erro).toBe('');
  });

  it('evento só para aprovados: a página da festa no domínio do álbum e as duas páginas de aprovar', async () => {
    const j = await (await api('slug=festa-teste')).json();
    expect(j.aprovacao).toBe(true);
    expect(j.site).toEqual([
      { rotulo: 'Página da festa (o pedido de acesso)', url: `https://${DOMINIO}/festa-teste` },
      { rotulo: 'Pedidos de acesso: você aprova aqui', url: `${SITE}/acesso/festa-teste` },
      { rotulo: 'Pedidos de acesso: a editora aprova aqui (senha dela)', url: `https://${DOMINIO}/acesso/festa-teste` },
    ]);
    expect(j.itens.find(p => p.nome === '10 - Pista').filhas.map(f => f.nome)).toEqual(['chala', 'mag']);
  });

  it('Drive fora do ar: ainda devolve a pasta do projeto, com o aviso', async () => {
    falha.add(RAIZ);
    const r = await api('slug=formatura');
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.raiz).toBe(`https://drive.google.com/drive/folders/${RAIZ}`);
    expect(j.itens).toEqual([]);
    expect(j.erro).not.toBe('');
  });

  describe('fotos soltas na raiz de uma galeria por capítulos (#266)', () => {
    const solto = (id, name, mimeType, extra = {}) => ({ id, name, mimeType, ...extra });

    it('conta fotos e vídeos, e não pastas nem documentos', async () => {
      naRaiz = [
        solto('SOLTA_000000000001', 'a.jpg', 'image/jpeg'),
        solto('SOLTA_000000000002', 'b.mov', 'video/quicktime'),
        solto('SOLTA_000000000003', 'c.heic', 'application/octet-stream', { hasThumbnail: true }),
        solto('SOLTA_000000000004', 'leia.pdf', 'application/pdf'),
      ];
      const j = await (await api('slug=formatura')).json();
      expect([j.soltas, j.soltasMais]).toEqual([3, false]);
      expect(inteiras).toBe(1);
    });

    it('pasta com mais de uma página: o número é o mínimo', async () => {
      naRaiz = [solto('SOLTA_000000000001', 'a.jpg', 'image/jpeg')];
      maisPaginas = true;
      const j = await (await api('slug=formatura')).json();
      expect([j.soltas, j.soltasMais]).toEqual([1, true]);
    });

    it('sem capítulos a foto da raiz aparece no site: nem pergunta', async () => {
      naRaiz = [solto('SOLTA_000000000001', 'a.jpg', 'image/jpeg')];
      const j = await (await api('slug=festa-teste')).json();
      expect(j.soltas).toBe(0);
      expect(inteiras).toBe(0);
    });

    it('a conta que falha não derruba a janela', async () => {
      falhaSoltas = true;
      const j = await (await api('slug=formatura')).json();
      expect(j.erro).toBe('');
      expect(j.soltas).toBe(0);
      expect(j.itens).toHaveLength(2);
    });
  });

  it('projeto sem pasta: nada do Drive, e nenhuma chamada a ele', async () => {
    const j = await (await api('slug=sem-pasta')).json();
    expect(j.raiz).toBe('');
    expect(j.itens).toEqual([]);
    expect(j.site).toEqual([]);
    expect(chamadas).toEqual([]);
  });
});

describe('o painel', () => {
  const h = { esc: s => String(s), safeUrl: s => s, rotulo: s => s, atrasado: () => false, icones: ICONES };
  const BASE = { id: 'abc123', slug: 'formatura-2026', title: 'Formatura 2026', status: 'entregue', visible: true, accessType: 'public', driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`, photos: [] };

  it('"Pastas e links…" e "Pedidos de acesso" saíram do menu do card e moram no topo da tela de edição', () => {
    // O card (menu "⋯" de cinco itens) não os tem mais.
    const comum = cardProjetoPainel(BASE, h);
    expect(comum).not.toContain('data-action="pastas"');
    expect(comum).not.toContain('Pedidos de acesso');
    expect(ICONES.pasta).toContain('<svg');
    // O topo da edição: o botão de pastas (aparece com pasta ou "só aprovados")
    // e o link dos pedidos (só "só aprovados"), decididos por atualizaAcoesForm.
    const pagina = dashboardHTML([BASE], [], 'NONCE');
    expect(pagina).toMatch(/id="fa-pastas" data-onclick="formPastas" hidden>[\s\S]*?Pastas e links…/);
    const pedidos = aposAbertura(pagina, 'id="fa-pedidos" href="#"');
    expect(pedidos?.tag.endsWith('hidden')).toBe(true);
    expect(pedidos?.resto).toContain('Pedidos de acesso');
    expect(pagina).toContain("document.getElementById('fa-pastas').hidden = !(e.driveUrl || e.accessType === 'aprovacao');");
    expect(pagina).toContain("ped.hidden = !(e.accessType === 'aprovacao' || e.controleAprovacao === true);");
    expect(pagina).toContain('function formPastas(btn) { if (editingId) abrePastas(editingId, btn); }');
  });

  it('o script da página abre a janela pela API e monta os nomes sem innerHTML', () => {
    const html = dashboardHTML([BASE], [], 'NONCE');
    for (const trecho of ["acao === 'pastas'", 'function abrePastas', '/api/pastas?slug=', 'Pasta do projeto', 'pa-alerta']) expect(html).toContain(trecho);
    const corpo = html.slice(html.indexOf('function abreFolha'), html.indexOf('// ---- Row action helpers ----'));
    // O único innerHTML é o esqueleto fixo; o que vem do Drive entra por textContent.
    expect(corpo.match(/innerHTML/g)).toHaveLength(1);
    expect(corpo).toContain('textContent = texto');
  });
});
