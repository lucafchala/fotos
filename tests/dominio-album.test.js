// Domínio próprio de um álbum (entrenos2026.com). O que estes testes prendem:
//  1. a raiz desse domínio MOSTRA a galeria do álbum (sem redirecionar: o
//     endereço fica o domínio, v3.7.1), e o endereço antigo leva à raiz;
//  2. www. vai para o domínio sem www., preservando caminho e query;
//  3. o painel volta para o domínio principal (a sessão mora lá);
//  4. o resto do site responde igual nesse domínio — e o domínio principal
//     não muda nada;
//  5. sem o projeto (ou com ele oculto), a raiz mostra "em breve", não um 404.
import { describe, it, expect, vi } from 'vitest';
import worker, { rotaDoDominioDeAlbum } from '../src/index.js';
import { DOMINIOS_DE_ALBUM } from '../src/config.js';
import { saveEvents } from '../src/projetos.js';
import { withDurableObjects } from './helpers/do.js';

const SLUG = DOMINIOS_DE_ALBUM['entrenos2026.com'].slug;
const ctx = { waitUntil: () => {} };

function kv(events = []) {
  const store = new Map(Object.entries({ events: JSON.stringify(events) }));
  return { async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true }; } };
}

const ALBUM = [{ id: '1', slug: SLUG, title: 'Entre Nós', accessType: 'public' }];
/** @param {string} endereco @param {RequestInit} [init] @param {any[]} [eventos] */
function pede(endereco, init, eventos = ALBUM) {
  const env = withDurableObjects({ FOTOS: kv(eventos) });
  return worker.fetch(new Request(endereco, init), env, ctx);
}
const envCom = (eventos = ALBUM) => withDurableObjects({ FOTOS: kv(eventos) });

describe('domínio de álbum (entrenos2026.com)', () => {
  it('aponta para um slug válido de projeto', () => {
    expect(SLUG).toMatch(/^[a-z0-9][a-z0-9-]*$/);
  });

  it('a raiz mostra a galeria do álbum ali mesmo, sem redirecionar', async () => {
    expect(await rotaDoDominioDeAlbum(new URL('https://entrenos2026.com/?utm_source=qr'), '/', envCom())).toEqual({ servir: `/galeria/${SLUG}` });
    const res = await pede('https://entrenos2026.com/?utm_source=qr');
    expect(res.headers.get('Location')).toBeNull();
    expect([301, 302, 404]).not.toContain(res.status);
    const head = await pede('https://entrenos2026.com/', { method: 'HEAD' });
    expect(head.headers.get('Location')).toBeNull();
  });

  // "Não é 301 nem 404" aceitava um 500: aqui a pasta responde e a galeria sai.
  it('a raiz responde 200 com a galeria desenhada', async () => {
    const RAIZ = 'RAIZ_DO_ALBUM_01';
    vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ i) => {
      const u = new URL(typeof i === 'string' ? i : i.url);
      const pai = (u.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1];
      if (u.host !== 'www.googleapis.com' || !pai) return new Response('', { status: 404 });
      return Response.json({ files: pai === RAIZ ? [{ id: 'CAPITULO0000001', name: 'Cap 1', mimeType: 'application/vnd.google-apps.folder' }] : [] });
    }));
    const env = withDurableObjects({ GOOGLE_DRIVE_API_KEY: 'AIzaTeste', FOTOS: kv([{ ...ALBUM[0], galeriaCapitulos: true, galeriaAbertura: 'Abertura marcada.', driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` }]) });
    // A lista de projetos tem cache no isolate: salvar troca a dos testes de cima.
    await saveEvents(env, JSON.parse(String(await env.FOTOS.get('events'))));
    const res = await worker.fetch(new Request('https://entrenos2026.com/'), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Abertura marcada.');
    vi.unstubAllGlobals();
  });

  it('o endereço antigo da galeria leva à raiz (301), com a query junto', async () => {
    const res = await pede(`https://entrenos2026.com/galeria/${SLUG}?utm_source=qr`);
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe('/?utm_source=qr');
    // Mesmo um redirecionamento sai com os cabeçalhos de segurança.
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    // O capítulo também ganhou o endereço curto (v3.8.3): o longo leva a ele.
    const cap = await pede(`https://entrenos2026.com/galeria/${SLUG}/piauifut?a=1`);
    expect(cap.status).toBe(301);
    expect(cap.headers.get('Location')).toBe('/piauifut?a=1');
  });

  it('www. vai para o domínio sem www. (301), preservando caminho e query', async () => {
    const res = await pede('https://www.entrenos2026.com/galeria/x/cap?a=1');
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe('https://entrenos2026.com/galeria/x/cap?a=1');
  });

  it('maiúsculas no host não escapam do desvio', async () => {
    expect(await rotaDoDominioDeAlbum(new URL('https://EntreNos2026.COM/'), '/', envCom())).toEqual({ servir: `/galeria/${SLUG}` });
  });

  it('o painel volta para o domínio principal', async () => {
    for (const caminho of ['/dashboard', '/dashboard/qualquer']) {
      const res = await pede(`https://entrenos2026.com${caminho}`);
      expect(res.status).toBe(302);
      expect(res.headers.get('Location')).toBe('https://fotos.lucafchala.com/dashboard');
    }
  });

  it('o resto do site responde igual nesse domínio', async () => {
    const res = await pede('https://entrenos2026.com/privacidade');
    expect(res.status).toBe(200);
    expect(await rotaDoDominioDeAlbum(new URL('https://entrenos2026.com/galeria/x'), '/galeria/x', envCom())).toBeNull();
  });

  it('o domínio principal e domínios parecidos não mudam', async () => {
    const res = await pede('https://fotos.lucafchala.com/');
    expect(res.status).toBe(200);
    for (const host of ['entrenos2026.com.evil.example', 'xentrenos2026.com', 'fotos.lucafchala.com']) {
      expect(await rotaDoDominioDeAlbum(new URL(`https://${host}/`), '/', envCom())).toBeNull();
    }
  });

  it('o cartão do "em breve" leva a imagem com endereço absoluto', async () => {
    vi.resetModules();
    const frio = (await import('../src/index.js')).default;
    const res = await frio.fetch(new Request('https://entrenos2026.com/'), envCom([]), ctx);
    expect(await res.text()).toContain('<meta property="og:image" content="https://entrenos2026.com/og-entrenos.jpg">');
  });

  it('sem o projeto, ou com ele oculto, a raiz mostra "em breve" (200, noindex), não um 404', async () => {
    for (const eventos of [[], [{ ...ALBUM[0], visible: false }]]) {
      // Isolate frio: getEvents tem cache de módulo, e o teste anterior
      // serviria a lista dele (com o projeto) no lugar desta.
      vi.resetModules();
      const { default: frio } = await import('../src/index.js');
      const res = await frio.fetch(new Request('https://entrenos2026.com/'), envCom(eventos), ctx);
      expect(res.status).toBe(200);
      expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
      const h = await res.text();
      expect(h).toContain('<h1>Entre Nós</h1>');
      expect(h).toContain('Turma 2026 · Colégio Santa Cruz');
      expect(h).toContain('Fotos de Luca F. Chala e Mag');
      expect(h).not.toContain('<script');
    }
  });

  it('o robots.txt do domínio anuncia só o sitemap do álbum, com os endereços de lá', async () => {
    const txt = await (await pede('https://entrenos2026.com/robots.txt')).text();
    expect(txt).toContain('# robots.txt — entrenos2026.com');
    expect(txt).toContain(`Sitemap: https://entrenos2026.com/sitemap-galeria-${SLUG}.xml`);
    expect(txt).not.toContain('fotos.lucafchala.com/sitemap');
    expect(txt).toContain('Disallow: /galeria/*/baixar/');
    const principal = await (await pede('https://fotos.lucafchala.com/robots.txt')).text();
    expect(principal).toContain('Sitemap: https://fotos.lucafchala.com/sitemap-galerias.xml');
  });

  it('o /sitemap.xml do domínio do álbum é o do álbum; o do domínio principal não muda', async () => {
    expect(await rotaDoDominioDeAlbum(new URL('https://entrenos2026.com/sitemap.xml'), '/sitemap.xml', envCom())).toEqual({ servir: `/sitemap-galeria-${SLUG}.xml` });
    expect(await rotaDoDominioDeAlbum(new URL('https://fotos.lucafchala.com/sitemap.xml'), '/sitemap.xml', envCom())).toBeNull();
    // Álbum ainda fechado: 404, e nunca a lista do outro domínio.
    vi.resetModules();
    const { default: frio } = await import('../src/index.js');
    const res = await frio.fetch(new Request('https://entrenos2026.com/sitemap.xml'), envCom([{ ...ALBUM[0], visible: false }]), ctx);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('https://fotos.lucafchala.com/sobre');
  });

  it('o /sitemap.xml não lista página de projeto que redireciona (Search Console)', async () => {
    const drive = 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001';
    const eventos = [
      { ...ALBUM[0], driveUrl: drive, galeriaCapitulos: true, galeriaAbertura: 'Abertura' },
      { id: '2', slug: 'so-aprovados', title: 'A', accessType: 'aprovacao', driveUrl: drive },
      { id: '3', slug: 'formatura', title: 'F', accessType: 'public', driveUrl: drive },
    ];
    vi.resetModules();
    const { default: frio } = await import('../src/index.js');
    const xml = await (await frio.fetch(new Request('https://fotos.lucafchala.com/sitemap.xml'), envCom(eventos), ctx)).text();
    expect(xml).toContain('https://fotos.lucafchala.com/formatura<');
    expect(xml).not.toContain(`https://fotos.lucafchala.com/${SLUG}<`);
    expect(xml).not.toContain('https://fotos.lucafchala.com/so-aprovados<');
    const pagina = await frio.fetch(new Request(`https://fotos.lucafchala.com/${SLUG}`, { redirect: 'manual' }), envCom(eventos), ctx);
    expect([301, 302]).toContain(pagina.status);
  });

  it('os sitemaps do domínio principal deixam o álbum de domínio próprio de fora', async () => {
    const drive = 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001';
    const eventos = [{ ...ALBUM[0], driveUrl: drive }, { id: '2', slug: 'formatura', title: 'F', accessType: 'public', driveUrl: drive }];
    vi.resetModules();
    const { default: frio } = await import('../src/index.js');
    for (const caminho of ['/sitemap.xml', '/sitemap-galerias.xml']) {
      const xml = await (await frio.fetch(new Request(`https://fotos.lucafchala.com${caminho}`), envCom(eventos), ctx)).text();
      expect(xml).toContain('formatura');
      // A página do projeto (fotos.lucafchala.com/<slug>) continua; a galeria não.
      expect(xml).not.toContain(`galeria/${SLUG}`);
      expect(xml).not.toContain(`sitemap-galeria-${SLUG}`);
    }
  });
});

describe('a marca do Entre Nós nas páginas do álbum (v3.7.1)', () => {
  it('ícone, ícone da tela inicial e nome no cartão são do álbum; sem o manifest do fotos', async () => {
    const { marcaDoAlbum } = await import('../src/albuns.js');
    expect(marcaDoAlbum(SLUG)).toEqual({ icone: '/icon-entrenos.svg', apple: '/apple-touch-entrenos.png', siteName: 'Entre Nós · Turma 2026 · Colégio Santa Cruz', nome: 'Entre Nós', aviso: 'Não é um site do Colégio Santa Cruz.' });
    expect(marcaDoAlbum('outro-projeto')).toBeNull();
    const { galeriaHTML } = await import('../src/ui/galeria.js');
    const listagem = { v: 3, pasta: 'RAIZ_PASTA_0001', em: new Date().toISOString(), truncada: false, secoes: [{ nome: '', caminho: '', fotos: [['FOTO_AAAAAAAA01', 100, 100, 'a.jpg', 1]] }], total: 1, videos: 0, outros: 0, rk: {}, aut: ['Luca F. Chala'] };
    const h = galeriaHTML(/** @type {any} */ ({ event: { slug: SLUG, title: 'Entre Nós · Turma 2026', accessType: 'public' }, listagem, erro: null, nonce: 'N', dono: false, capitulo: { slug: 'gala', nome: 'Gala', anterior: null, proximo: null } }));
    expect(h).toContain('<link rel="icon" type="image/svg+xml" href="/icon-entrenos.svg">');
    expect(h).toContain('<link rel="apple-touch-icon" href="/apple-touch-entrenos.png">');
    expect(h).not.toContain('rel="manifest"');
    expect(h).toContain('<title>Gala · Entre Nós · Turma 2026</title>');
    expect(h).toContain('<meta property="og:site_name" content="Entre Nós · Turma 2026 · Colégio Santa Cruz">');
    expect(h).toContain('<p class="g-autores"><span class="g-autores-k">Fotos de</span> Luca F. Chala</p>');
  });

  it('o ícone da tela inicial é um PNG de verdade', async () => {
    const res = await pede('https://entrenos2026.com/apple-touch-entrenos.png');
    expect(res.headers.get('Content-Type')).toBe('image/png');
    const b = new Uint8Array(await res.arrayBuffer());
    expect([...b.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});
