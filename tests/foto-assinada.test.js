// As fotos pelo próprio site, PRESAS aos álbuns do site (v3.8.8).
//
// Até a 3.8.7 a rota /f/<id>/<largura> servia qualquer ID do Drive, sem
// conferir nada (revisão de nov/2026, achados 1 e 2):
//  - era um proxy aberto: qualquer imagem pública do Google saía com o domínio
//    do álbum na frente, e cada pedido gravava uma cópia eterna no R2;
//  - uma foto oculta ou removida continuava saindo por ela (cache de 7 dias,
//    cópia no R2 que nada apagava), e a foto de um álbum ainda fechado abria
//    para quem tivesse o ID.
// O que estes testes prendem, de ponta a ponta (página → endereço → rota):
//  1. as páginas emitem o endereço com `k=<álbum>.<assinatura>`, para as fotos
//     que listam, e a rota serve esses endereços;
//  2. sem assinatura válida: 404, SEM buscar no Google e SEM gravar no R2;
//  3. foto oculta: 404 para o público; ocultar apaga as cópias do R2;
//  4. álbum fechado ao público (a regra única, albumAbertoAoPublico): 404,
//     menos para quem a galeria também deixa entrar;
//  5. o navegador guarda por horas, não dias;
//  6. as capas da página do projeto usam a mesma rota (#137), só quando ela as
//     serve ao público, e `CAPAS_NO_SITE = "0"` volta todas para o lh3;
//  7. o que vai para o buscador e para o cartão de link (sitemap de imagens,
//     JSON-LD, og:image) também é desta rota (6.18.2): a foto ocultada passa a
//     dar 404 no endereço que o Google guardou, e a ferramenta de remoção dele
//     só aceita endereço de domínio verificado, o que o lh3 nunca vai ser.
import { limpaMemoDoR2 } from '../src/r2-limite.js';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker, { aplicaSenhaPrevia } from '../src/index.js';
import { saveEvents } from '../src/projetos.js';
import { degradedHealth } from '../src/degradacao.js';
import { limpaCacheDrive } from '../src/drive.js';
import { assinadorDeFotos, apagaCopiasDaFoto, capaDoSite, capaDoSiteSrcset, lerChaveFoto, urlFoto, FOTO_CACHE_S } from '../src/foto-rota.js';
import { assinadorDeCapas, assinaturasDasCapas } from '../src/foto-copias.js';
import { galeriaIndiceHTML } from '../src/ui/galeria-indice.js';
import { ASSINATURA_CURTA_LEN } from '../src/security.js';
import { withDurableObjects } from './helpers/do.js';
import { r2Falso } from './helpers/r2.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'e'.repeat(64);
const SEGREDO = 's'.repeat(48);
const RAIZ = 'RAIZ_PASTA_0001';
const CAP = 'CAPA_PASTA_0001';
const F1 = 'FOTO_A1_000001';
const F2 = 'FOTO_A2_000001';
const F3 = 'FOTO_A3_000001';
// Uma imagem pública QUALQUER do Drive, de fora do site.
const DE_FORA = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';

const arq = (/** @type {string} */ id, /** @type {string} */ nome) => ({ id, name: nome, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000 } });
const ARVORE = /** @type {Record<string, any[]>} */ ({
  [RAIZ]: [{ id: CAP, name: 'Evento A', mimeType: 'application/vnd.google-apps.folder' }],
  [CAP]: [arq(F1, 'a1.jpg'), arq(F2, 'a2.jpg'), arq(F3, 'a3.jpg')],
});
const EVENTO = {
  id: '1', slug: 'formatura', title: 'Formatura 2026', accessType: 'public', galeriaCapitulos: true,
  driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`,
};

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
/** @type {string[]} */
let aoGoogle; // pedidos de imagem ao lh3
/** @type {Promise<any>[]} */
let pend;
/** @type {any} */
let ctx;
/** @type {ReturnType<typeof r2Falso>} */
let r2;

beforeEach(async () => {
  limpaCacheDrive();
  aoGoogle = [];
  pend = [];
  ctx = { waitUntil: (/** @type {Promise<any>} */ p) => { pend.push(p); } };
  r2 = r2Falso();
  vi.stubGlobal('fetch', vi.fn(async (/** @type {any} */ input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'lh3.googleusercontent.com') {
      aoGoogle.push(url.pathname);
      return new Response('IMG', { headers: { 'Content-Type': 'image/webp' } });
    }
    if (url.pathname === '/drive/v3/files') {
      const id = (url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1] || '';
      const soPastas = (url.searchParams.get('q') || '').includes("mimeType = 'application/vnd.google-apps.folder'");
      return Response.json({ files: (ARVORE[id] || []).filter(f => !soPastas || f.mimeType.endsWith('.folder')) });
    }
    return new Response('nao esperado', { status: 599 });
  }));
  env = withDurableObjects({
    // O teto do R2 (src/r2-limite.js) falha fechado: sem medição, nada grava.
    FOTOS: fakeKV({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }), 'r2:uso': JSON.stringify({ bytes: 0, objetos: 0, em: Date.now() }) }),
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123',
    SIGNING_SECRET: SEGREDO,
    FOTOS_R2: r2,
  });
  await saveEvents(env, [structuredClone(EVENTO)]);
  limpaMemoDoR2();
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const fundo = async () => { await Promise.all(pend.splice(0)); await new Promise(r => setTimeout(r, 0)); };
/** @param {string} path @param {{ dono?: boolean, cookie?: string, method?: string, body?: any }} [o] */
async function pede(path, o = {}) {
  /** @type {Record<string, string>} */
  const headers = { 'CF-Connecting-IP': '203.0.113.9' };
  const c = [o.dono ? `__Host-session=${TOKEN}` : '', o.cookie || ''].filter(Boolean).join('; ');
  if (o.indexador) headers['X-Rosto-Indexador'] = o.indexador;
  if (c) headers.Cookie = c;
  if (o.body) headers['Content-Type'] = 'application/json';
  const res = await worker.fetch(new Request(SITE + path, { method: o.method || 'GET', headers, ...(o.body ? { body: JSON.stringify(o.body) } : {}) }), env, ctx);
  await fundo();
  return res;
}
/** O endereço assinado de uma foto, como as páginas o montam. */
async function endereco(/** @type {string} */ id, w = 480, slug = 'formatura', segredo = SEGREDO) {
  return urlFoto(id, w, await assinadorDeFotos(segredo, slug, [id]));
}
/** Todos os endereços /f/ de um HTML (atributos já desescapados). */
const fotosDoHtml = (/** @type {string} */ h) => [...h.replace(/&amp;/g, '&').matchAll(/\/f\/[A-Za-z0-9_-]{10,}\/[0-9]+j?(\?k=[A-Za-z0-9._-]*)?/g)].map(m => m[0]);

describe('1. as páginas emitem o endereço assinado, e a rota o serve', () => {
  it('índice do álbum: toda capa sai com k=<álbum>.<assinatura> e abre', async () => {
    // A página do evento primeiro: é ela que grava o resumo (as capas do índice).
    vi.stubGlobal('caches', (await import('./helpers/caches.js')).fakeCaches());
    expect((await pede('/galeria/formatura/evento-a')).status).toBe(200);
    limpaCacheDrive();
    const h = await (await pede('/galeria/formatura')).text();
    const fotos = fotosDoHtml(h);
    expect(fotos.length).toBeGreaterThan(0);
    for (const u of fotos) expect(u, u).toMatch(new RegExp(`\\?k=formatura\\.[\\w-]{${ASSINATURA_CURTA_LEN}}$`));
    const res = await pede(fotos[0]);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('IMG');
  });

  it('página do evento: os dados levam a assinatura de cada foto (`as`), e o endereço que o script monta abre', async () => {
    const h = await (await pede('/galeria/formatura/evento-a')).text();
    const dados = JSON.parse(/** @type {RegExpMatchArray} */ (h.match(/<script type="application\/json" id="g-dados"[^>]*>([^<]+)<\/script>/))[1]);
    const sec = dados.secoes[0];
    expect(sec.fotos.map((/** @type {any[]} */ f) => f[0])).toEqual([F1, F2, F3]);
    expect(sec.as).toHaveLength(3 * ASSINATURA_CURTA_LEN);
    // O que o script faz (src/ui/galeria-js.js, `lh3`): fatia `as` na ordem das fotos.
    const k = (/** @type {number} */ i) => `${dados.slug}.${sec.as.slice(i * ASSINATURA_CURTA_LEN, (i + 1) * ASSINATURA_CURTA_LEN)}`;
    expect((await pede(`/f/${F2}/400?k=${k(1)}`)).status).toBe(200);
    // A assinatura é DA foto: a da primeira não abre a segunda.
    expect((await pede(`/f/${F2}/400?k=${k(0)}`)).status).toBe(404);
    // O script da página lê `as` para montar o endereço (sem isso, 404 em tudo).
    // O script vem como arquivo (#252): o endereço está no HTML, o texto na rota.
    const src = /** @type {RegExpMatchArray} */ (h.match(/<script src="(\/galeria\.[0-9a-f]{10}\.js)"/))[1];
    // (o texto LEGÍVEL: a rota serve a versão minificada, e esta a olha pelo nome do código)
    expect(src).toBe(GALERIA_JS.path);
    expect(GALERIA_JS.texto).toContain("'?k=' + (K[id] || D.slug)");
  });

  it('o modelo do índice não deixa nenhum endereço de foto sem assinatura', async () => {
    const resumo = { [CAP]: { n: 3, capas: [F1, F2, F3] } };
    const caps = { v: /** @type {1} */ (1), pasta: RAIZ, em: '2026-11-01T12:00:00.000Z', truncada: false, caps: [{ id: CAP, rk: '', bruto: 'Evento A', nome: 'Evento A', slug: 'evento-a' }] };
    const evento = /** @type {any} */ ({ ...EVENTO, galeriaAbertura: 'Oi, turma.', capasEventos: { 'evento-a': F3 }, photos: [`https://lh3.googleusercontent.com/d/${F2}`] });
    const { idsDeFotoDoIndice } = await import('../src/ui/album.js');
    const assina = await assinadorDeFotos(SEGREDO, 'formatura', idsDeFotoDoIndice(evento, resumo));
    for (const estilo of ['mosaico', 'tela-cheia', 'recordacao', 'linha']) {
      for (const ev of [evento, { ...evento, galeriaAbertura: '' }]) {
        const h = galeriaIndiceHTML({ event: { ...ev, galeriaEstilo: estilo }, caps, resumo, ocultas: [], dono: false, indexavel: true, nonce: 'N', assina });
        const fotos = fotosDoHtml(h);
        expect(fotos.length, estilo).toBeGreaterThan(0);
        for (const u of fotos) expect(u, `${estilo}: ${u}`).toMatch(/\?k=formatura\.[\w-]{8}$/);
      }
    }
  });
});

describe('2. sem assinatura válida: 404, sem Google e sem R2', () => {
  const nada = async (/** @type {string} */ path) => {
    const res = await pede(path);
    expect(res.status, path).toBe(404);
    expect(res.headers.get('Cache-Control'), path).toBe('no-store');
    expect(aoGoogle, path).toEqual([]);
    expect(r2.gravadas, path).toEqual([]);
  };

  it('endereço antigo, sem `k`', async () => {
    await nada(`/f/${F1}/480`);
  });

  it('proxy aberto fechado: uma imagem de fora do site não sai, nem com o nome de um álbum de verdade', async () => {
    await nada(`/f/${DE_FORA}/1600`);
    await nada(`/f/${DE_FORA}/1600?k=formatura`);
    await nada(`/f/${DE_FORA}/1600?k=formatura.AAAAAAAA`);
    // Nem com a assinatura de OUTRA foto do álbum.
    const k = lerChaveFoto(new URL(SITE + await endereco(F1)).searchParams.get('k'));
    await nada(`/f/${DE_FORA}/1600?k=formatura.${k && k.assinatura}`);
  });

  it('assinatura de outro álbum, de outro segredo, cortada ou de álbum que não existe', async () => {
    await saveEvents(env, [structuredClone(EVENTO), { ...structuredClone(EVENTO), id: '2', slug: 'outro' }]);
    const doOutro = new URL(SITE + await endereco(F1, 480, 'outro')).searchParams.get('k') || '';
    await nada(`/f/${F1}/480?k=formatura.${doOutro.split('.')[1]}`);
    await nada(await endereco(F1, 480, 'formatura', 'x'.repeat(48)));
    await nada((await endereco(F1)).slice(0, -1));
    await nada(await endereco(F1, 480, 'nao-existe'));
    await nada(`/f/${F1}/480?k=${'a'.repeat(300)}`);
  });

  it('com a assinatura certa: abre, vai ao Google uma vez e guarda no R2', async () => {
    const res = await pede(await endereco(F1));
    expect(res.status).toBe(200);
    expect(aoGoogle).toEqual([`/d/${F1}=w480-rw`]);
    expect(r2.gravadas).toEqual([`w/${F1}/480.webp`]);
  });
});

describe('3. foto oculta', () => {
  const oculta = (/** @type {string} */ foto, valor = true) => pede('/api/galeria/ocultar', { method: 'POST', dono: true, body: { slug: 'formatura', foto, oculta: valor } });

  it('ocultar apaga do R2 as miniaturas e o original DESTA foto, e só dela', async () => {
    for (const k of [`w/${F1}/480.webp`, `w/${F1}/1600.jpg`, `w/${F1}/999.webp`, `o/${F1}`, `w/${F2}/480.webp`, `o/${F2}`]) await r2.put(k, 'x');
    expect((await oculta(F1)).status).toBe(200);
    expect([...r2.objetos.keys()].sort()).toEqual([`o/${F2}`, `w/${F2}/480.webp`]);
  });

  it('a faxina diária apaga as cópias de foto que já estava oculta (ocultada antes desta versão, ou com o R2 fora na hora)', async () => {
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: [F1] }, { ...structuredClone(EVENTO), id: '2', slug: 'outro', fotosOcultas: [F3] }]);
    for (const k of [`w/${F1}/480.webp`, `o/${F1}`, `w/${F2}/480.webp`, `w/${F3}/800.jpg`]) await r2.put(k, 'x');
    const { faxinaDasOcultasNoR2 } = await import('../src/index.js');
    await faxinaDasOcultasNoR2(env);
    expect([...r2.objetos.keys()]).toEqual([`w/${F2}/480.webp`]);
    // Sem foto oculta, nem toca no bucket; sem bucket, nada.
    await saveEvents(env, [structuredClone(EVENTO)]);
    r2.apagadas.length = 0;
    expect(await faxinaDasOcultasNoR2(env)).toBe(0);
    expect(r2.apagadas).toEqual([]);
    expect(await faxinaDasOcultasNoR2({ ...env, FOTOS_R2: undefined })).toBe(0);
  });

  it('a rota para de servir a foto oculta, mesmo com a assinatura certa e a cópia no R2', async () => {
    const u = await endereco(F1);
    expect((await pede(u)).status).toBe(200);
    await oculta(F1);
    // Uma cópia que tivesse sobrado (outro data center, corrida) não sai.
    await r2.put(`w/${F1}/480.webp`, 'SOBROU');
    aoGoogle.length = 0;
    const res = await pede(u);
    expect(res.status).toBe(404);
    expect(aoGoogle).toEqual([]);
    // As outras seguem.
    expect((await pede(await endereco(F2))).status).toBe(200);
  });

  it('o dono ainda vê a oculta (o visualizador dele a mostra), sem cache e SEM recriar a cópia no R2', async () => {
    await oculta(F1);
    r2.gravadas.length = 0;
    const res = await pede(await endereco(F1), { dono: true });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(r2.gravadas).toEqual([]);
  });

  it('mostrar de novo: a foto volta a sair', async () => {
    await oculta(F1);
    await oculta(F1, false);
    expect((await pede(await endereco(F1))).status).toBe(200);
  });
});

describe('4. álbum fechado ao público', () => {
  it('"Em breve": 404 para o público mesmo com o endereço assinado; o dono vê, só no navegador dele', async () => {
    await saveEvents(env, [{ ...structuredClone(EVENTO), comingSoon: true }]);
    const u = await endereco(F1);
    const publico = await pede(u);
    expect(publico.status).toBe(404);
    expect(aoGoogle).toEqual([]);
    const dono = await pede(u, { dono: true });
    expect(dono.status).toBe(200);
    expect(dono.headers.get('Cache-Control')).toBe(`private, max-age=${FOTO_CACHE_S}`);
  });

  it('o indexador, com o token dele, pede a foto do álbum ainda fechado e a cópia fica no R2 (aquecimento, v3.8.11); token errado, 404', async () => {
    env.ROSTO_INDEXADOR_TOKEN = 't'.repeat(40);
    await saveEvents(env, [{ ...structuredClone(EVENTO), comingSoon: true }]);
    const u = await endereco(F1);
    expect((await pede(u, { indexador: 'x'.repeat(40) })).status).toBe(404);
    expect(aoGoogle).toEqual([]);
    const res = await pede(u, { indexador: 't'.repeat(40) });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('private');
    expect(aoGoogle).toHaveLength(1);
    // Lançado o álbum, o público recebe a cópia sem nova ida ao Google.
    await saveEvents(env, [{ ...structuredClone(EVENTO), comingSoon: false }]);
    expect((await pede(u)).status).toBe(200);
    expect(aoGoogle).toHaveLength(1);
    // Sem assinatura, nem o indexador.
    expect((await pede(u.split('?')[0], { indexador: 't'.repeat(40) })).status).toBe(404);
  });

  it('álbum com domínio próprio oculto (a surpresa): a mesma regra da galeria', async () => {
    await saveEvents(env, [{ ...structuredClone(EVENTO), slug: 'entrenos2026', comingSoon: false, visible: false }]);
    expect((await pede(await endereco(F1, 480, 'entrenos2026'))).status).toBe(404);
    await saveEvents(env, [{ ...structuredClone(EVENTO), slug: 'entrenos2026', comingSoon: false, visible: true }]);
    expect((await pede(await endereco(F1, 480, 'entrenos2026'))).status).toBe(200);
  });

  it('quem entrou pela senha da prévia vê as fotos; sem o cookie, não', async () => {
    const ev = /** @type {any} */ ({ ...structuredClone(EVENTO), comingSoon: true });
    expect(await aplicaSenhaPrevia({ previaSenhaNova: 'surpresa-2026' }, ev)).toBe('');
    await saveEvents(env, [ev]);
    const entra = await pede('/api/previa', { method: 'POST', body: { slug: 'formatura', senha: 'surpresa-2026' } });
    expect(entra.status).toBe(200);
    const cookie = String(entra.headers.get('Set-Cookie')).split(';')[0];
    const u = await endereco(F1);
    expect((await pede(u)).status).toBe(404);
    const res = await pede(u, { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toMatch(/^private, /);
  });
});

describe('5. por quanto tempo fica guardada', () => {
  it('4 horas no navegador, sem `immutable` (eram 7 dias): a remoção vale em horas', async () => {
    expect(FOTO_CACHE_S).toBe(4 * 3600);
    const res = await pede(await endereco(F1));
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=14400');
  });
});

describe('6. as capas da página do projeto (#137)', () => {
  const LH3 = 'https://lh3.googleusercontent.com/d/';
  // A 2ª capa é de fora da pasta do álbum: o dono pode escolher qualquer foto.
  const CAPAS = [LH3 + F1, LH3 + DE_FORA];
  const salva = (/** @type {any} */ extra = {}) => saveEvents(env, [{ ...structuredClone(EVENTO), photos: CAPAS, ...extra }]);
  /** O HTML da página do projeto sem os nonces, que mudam a cada pedido. */
  const pagina = async (/** @type {any} */ o = {}) => (await (await pede('/formatura', o)).text());

  it('a página emite as capas assinadas, e a rota serve cada uma, com cache e cópia no R2', async () => {
    await salva();
    const fotos = [...new Set(fotosDoHtml(await pagina()))];
    // 1ª foto: 3 larguras em WebP e em JPEG; 2ª: só a do carrossel.
    expect(fotos).toHaveLength(7);
    for (const u of fotos) {
      expect(u).toMatch(/\?k=formatura\.[\w-]{8}$/);
      const res = await pede(u);
      expect(res.status, u).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe(`public, max-age=${FOTO_CACHE_S}`);
    }
    expect(r2.gravadas).toContain(`w/${F1}/1200.webp`);
    expect(r2.gravadas).toContain(`w/${DE_FORA}/1600.jpg`);
  });

  it('assinatura trocada, cortada ou da outra capa: 404, sem Google e sem R2', async () => {
    await salva();
    const u = fotosDoHtml(await pagina()).find(x => x.includes(F1)) || '';
    const daOutra = fotosDoHtml(await pagina()).find(x => x.includes(DE_FORA)) || '';
    for (const ruim of [`${u.split('?')[0]}?k=formatura.AAAAAAAA`, u.slice(0, -1), u.split('?')[0], `${u.split('?')[0]}?${daOutra.split('?')[1]}`]) {
      expect((await pede(ruim)).status, ruim).toBe(404);
    }
    expect(aoGoogle).toEqual([]);
    expect(r2.gravadas).toEqual([]);
  });

  it('CAPAS_NO_SITE = "0": nenhuma capa pela rota, tudo no lh3 como antes', async () => {
    await salva();
    env.CAPAS_NO_SITE = '0';
    const h = await pagina();
    expect(fotosDoHtml(h)).toEqual([]);
    expect(h).toContain(`<img id="c-img" src="${LH3}${F1}=w1600" srcset="${LH3}${F1}=w800 800w, `);
    env.CAPAS_NO_SITE = '1';
    expect(fotosDoHtml(await pagina()).length).toBeGreaterThan(0);
  });

  it('o que a rota não serve ao público sai do lh3, como antes: "Em breve", capa de fora do Google; a oculta não sai', async () => {
    await salva({ comingSoon: true });
    let h = await pagina();
    expect(fotosDoHtml(h)).toEqual([]);
    expect(h).toContain(`${LH3}${F1}=w1600`);

    await salva({ fotosOcultas: [F1] });
    h = await pagina();
    expect(h.includes(F1)).toBe(false);
    expect(fotosDoHtml(h).every(u => u.includes(DE_FORA))).toBe(true);

    await salva({ photos: ['https://exemplo.com/capa.jpg'] });
    h = await pagina();
    expect(fotosDoHtml(h)).toEqual([]);
    expect(h).toContain('src="https://exemplo.com/capa.jpg"');
    // Só a miniatura do cadastro, sem "Fotos de capa": não é capa do evento.
    await salva({ photos: [], thumbnailUrl: LH3 + F2 });
    h = await pagina();
    expect(fotosDoHtml(h)).toEqual([]);
    expect(h).toContain(`${LH3}${F2}=w1600`);
  });

  it('família/privado: a página só assina as capas, e a assinatura delas não abre outra foto do álbum', async () => {
    await salva({ accessType: 'family' });
    const h = await pagina();
    const ids = new Set(fotosDoHtml(h).map(u => u.split('/')[2]));
    expect([...ids].sort()).toEqual([DE_FORA, F1].sort());
    const k = fotosDoHtml(h)[0].split('?')[1];
    expect((await pede(`/f/${F2}/1600?${k}`)).status).toBe(404);
  });

  it('com controle de acesso, quem não entrou recebe a tela de entrada, sem nenhum endereço assinado', async () => {
    await salva({ controleAprovacao: true });
    const h = await pagina();
    expect(h).not.toContain('id="c-img"');
    expect(fotosDoHtml(h)).toEqual([]);
    // O dono entra e vê as capas pela rota.
    expect(fotosDoHtml(await pagina({ dono: true })).length).toBeGreaterThan(0);
  });

  it('a home usa a rota (cartão, destaque e fundo), e cada endereço é servido', async () => {
    await salva({ thumbnailUrl: LH3 + F1, pinned: true });
    const home = await (await pede('/')).text();
    const fotos = [...new Set(fotosDoHtml(home))];
    expect(fotos.length).toBeGreaterThan(0);
    expect(home).not.toContain(`<img src="${LH3}`);
    for (const u of fotos) expect((await pede(u)).status, u).toBe(200);
  });

  it('álbum que só tem capa de evento escolhida: a home também a serve pela rota, sem passar pelo Google', async () => {
    // O Entre Nós é assim: a capa dele na home vinha do lh3, com o IP de quem abre.
    await salva({ thumbnailUrl: '', photos: [], galeriaAbertura: 'Oi, turma.', capasEventos: { [CAP]: F1, outro: F2 }, destaqueMaximo: true });
    const home = await (await pede('/')).text();
    const fotos = [...new Set(fotosDoHtml(home))];
    expect(home.includes('class="dq-c-img"')).toBe(true);
    expect(fotos.length).toBeGreaterThan(0);
    expect(home.includes(LH3 + F1)).toBe(false);
    for (const u of fotos) expect((await pede(u)).status, u).toBe(200);
    // A escolhida que está oculta não ganha assinatura.
    const assina = await assinadorDeCapas(env, { ...EVENTO, photos: [], capasEventos: { a: F1, b: F2 }, fotosOcultas: [F1] });
    expect([assina && assina(F1), !!(assina && assina(F2))]).toEqual(['', true]);
  });

  it('a home fica no lh3 no que a rota não serve: "Em breve", interruptor desligado e álbum fora das listas', async () => {
    await salva({ thumbnailUrl: LH3 + F1, comingSoon: true });
    let home = await (await pede('/')).text();
    expect(fotosDoHtml(home)).toEqual([]);
    expect(home).toContain(`${LH3}${F1}=`);
    await salva({ thumbnailUrl: LH3 + F1 });
    env.CAPAS_NO_SITE = '0';
    home = await (await pede('/')).text();
    env.CAPAS_NO_SITE = '1';
    expect(fotosDoHtml(home)).toEqual([]);
    expect(home).toContain(`${LH3}${F1}=`);
    expect((await assinaturasDasCapas(env, [{ ...EVENTO, photos: CAPAS, visible: false }])).size).toBe(0);
    expect((await assinaturasDasCapas(env, /** @type {any} */ ([null, { ...EVENTO, photos: CAPAS }]))).size).toBe(1);
  });

  it('o cartão de link sai do site, recortado, com cópia própria no R2', async () => {
    await salva({ thumbnailUrl: LH3 + F1 });
    for (const h of [await pagina(), await (await pede('/')).text()]) {
      const og = (h.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || '';
      expect(og).toMatch(new RegExp(`^https://fotos\\.lucafchala\\.com/f/${F1}/og\\?k=formatura\\.[\\w-]{8}$`));
      expect(h).toContain('<meta property="og:image:width" content="1200">');
      const res = await pede(og.replace('https://fotos.lucafchala.com', ''));
      expect(res.status).toBe(200);
    }
    expect(aoGoogle).toContain(`/d/${F1}=w1200-h630-c`);
    expect(r2.gravadas).toContain(`w/${F1}/og.jpg`);
    // A assinatura vale para o recorte também: trocada, 404.
    expect((await pede(`/f/${F1}/og?k=formatura.AAAAAAAA`)).status).toBe(404);
    // Sem a rota, o cartão volta ao lh3.
    env.CAPAS_NO_SITE = '0';
    expect(await pagina()).toContain(`<meta property="og:image" content="${LH3}${F1}=w1200-h630-c"`);
    env.CAPAS_NO_SITE = '1';
  });

  it('capaDoSite: só capa DESTE evento, e só com a assinatura', async () => {
    const ev = { ...EVENTO, photos: CAPAS };
    // Um assinador que aceitaria qualquer foto: a conferência é também da função.
    const assina = await assinadorDeFotos(SEGREDO, 'formatura', [F1, F2, DE_FORA]);
    expect(capaDoSite(ev, LH3 + F1, 1200, { assina })).toBe(`/f/${F1}/1200j?k=${assina(F1)}`);
    expect(capaDoSite(ev, `${LH3}${F1}=w400`, 1200, { assina, webp: true })).toBe(`/f/${F1}/1200?k=${assina(F1)}`);
    expect(capaDoSite(ev, LH3 + F2, 1200, { assina, webp: true })).toBe(`${LH3}${F2}=w1200-rw`);
    expect(capaDoSiteSrcset(ev, LH3 + F2, [800, 1200], { assina })).toBe(`${LH3}${F2}=w800 800w, ${LH3}${F2}=w1200 1200w`);
    expect(capaDoSite(ev, LH3 + F1, 1200)).toBe(`${LH3}${F1}=w1200`);
    expect(capaDoSite(ev, LH3 + F1, 1200, { assina: () => '' })).toBe(`${LH3}${F1}=w1200`);
    expect(capaDoSite(ev, `https://drive.google.com/file/d/${F1}/view`, 1200, { assina })).toBe(`https://drive.google.com/file/d/${F1}/view`);
    expect(capaDoSiteSrcset(ev, 'https://exemplo.com/x.jpg', [800], { assina })).toBe('');
  });

  it('assinadorDeCapas: sem o segredo, a foto oculta e a que não é capa continuam de fora', async () => {
    const assina = await assinadorDeCapas({ ...env, SIGNING_SECRET: undefined }, { ...EVENTO, photos: CAPAS, fotosOcultas: [F1] });
    expect(assina && assina(DE_FORA)).toBe('formatura');
    expect(assina && assina(F1)).toBe('');
    expect(assina && assina(F2)).toBe('');
  });
});

describe('7. o que o buscador e o cartão de link recebem (6.18.2)', () => {
  const LH3 = 'lh3.googleusercontent.com';
  const doSitemap = (/** @type {string} */ xml) => [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
  const metaOg = (/** @type {string} */ h) => (h.match(/<meta property="og:image" content="([^"]+)"/) || [])[1]?.replace(/&amp;/g, '&') || '';
  const dadosLd = (/** @type {string} */ h) => JSON.parse(/** @type {RegExpMatchArray} */ (h.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/))[1]);
  /** O endereço, sem o domínio, para pedir ao Worker. */
  const caminho = (/** @type {string} */ u) => { const x = new URL(u); return x.pathname + x.search; };
  const MAPA = '/sitemap-galeria-formatura.evento-a.xml';

  it('sitemap de imagens: o endereço que a grade usa, no domínio do site, e a rota serve cada um', async () => {
    const xml = await (await pede(MAPA)).text();
    const fotos = doSitemap(xml);
    expect(fotos.map(u => u.split('/')[4])).toEqual([F1, F2, F3]);
    expect(xml).not.toContain(LH3);
    const h = await (await pede('/galeria/formatura/evento-a')).text();
    const dados = JSON.parse(/** @type {RegExpMatchArray} */ (h.match(/<script type="application\/json" id="g-dados"[^>]*>([^<]+)<\/script>/))[1]);
    // Google: o endereço do sitemap tem de ser o da página, senão são duas imagens.
    expect(dados.grade).toContain(1600);
    fotos.forEach((u, i) => {
      const as = dados.secoes[0].as.slice(i * ASSINATURA_CURTA_LEN, (i + 1) * ASSINATURA_CURTA_LEN);
      expect(u).toBe(`${SITE}/f/${dados.secoes[0].fotos[i][0]}/1600?k=${dados.slug}.${as}`);
    });
    for (const u of fotos) {
      const r = await pede(caminho(u));
      expect([r.status, r.headers.get('Cache-Control')], u).toEqual([200, `public, max-age=${FOTO_CACHE_S}`]);
    }
  });

  it('foto ocultada: sai do sitemap, e o endereço que o Google guardou passa a dar 404', async () => {
    const antes = doSitemap(await (await pede(MAPA)).text()).find(u => u.includes(F2)) || '';
    expect((await pede(caminho(antes))).status).toBe(200);
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: [F2] }]);
    limpaCacheDrive();
    expect(doSitemap(await (await pede(MAPA)).text()).some(u => u.includes(F2))).toBe(false);
    for (const u of [antes, antes.replace('/1600?', '/og?')]) expect((await pede(caminho(u))).status, u).toBe(404);
  });

  it('dados da galeria: a foto no domínio do site, com crédito e direito do autor, e sem o convite a licenciar', async () => {
    const ld = dadosLd(await (await pede('/galeria/formatura/evento-a')).text());
    expect(JSON.stringify(ld)).not.toContain(LH3);
    expect(ld.associatedMedia).toHaveLength(3);
    for (const m of ld.associatedMedia) {
      expect(m).toMatchObject({ '@type': 'ImageObject', creditText: 'Luca F. Chala', copyrightNotice: '© Luca F. Chala' });
      expect(m.creator['@id']).toBe('https://lucafchala.com/#person');
      expect((await pede(caminho(m.contentUrl))).status, m.contentUrl).toBe(200);
      // `license` põe o selo "Licenciável" no Google Imagens: foto de gente não
      // se oferece para uso de terceiros (Termos, seção 4).
      expect(m).not.toHaveProperty('license');
      expect(m).not.toHaveProperty('acquireLicensePage');
    }
    // A página do evento faz parte do álbum, não da página do projeto.
    expect(ld.isPartOf.url).toBe(`${SITE}/galeria/formatura`);
  });

  it('cartão de link do evento, do índice e de uma foto: o recorte do site, em JPEG, e a rota o serve', async () => {
    // A página do evento primeiro: é ela que grava o resumo (as capas do índice).
    vi.stubGlobal('caches', (await import('./helpers/caches.js')).fakeCaches());
    for (const [pagina, id] of [['/galeria/formatura/evento-a', F1], ['/galeria/formatura', F1], [`/galeria/formatura/evento-a?foto=${F3}`, F3]]) {
      const h = await (await pede(pagina)).text();
      const og = metaOg(h);
      expect(og, pagina).toMatch(new RegExp(`^https://fotos\\.lucafchala\\.com/f/${id}/og\\?k=formatura\\.[\\w-]{${ASSINATURA_CURTA_LEN}}$`));
      expect(h).toContain('<meta property="og:image:width" content="1200">');
      expect((await pede(caminho(og))).status, pagina).toBe(200);
      expect(r2.gravadas).toContain(`w/${id}/og.jpg`);
    }
    // O Google só entrega o recorte uma vez por foto; depois é a cópia do site.
    expect(aoGoogle).toEqual([`/d/${F1}=w1200-h630-c`, `/d/${F3}=w1200-h630-c`]);
  });

  it('a capa do projeto no cartão da galeria: pelo site só quando a rota a serve; senão, pelo lh3, como antes', async () => {
    const capa = `https://${LH3}/d/${DE_FORA}`;
    const salva = (/** @type {any} */ extra) => saveEvents(env, [{ ...structuredClone(EVENTO), galeriaCapitulos: false, thumbnailUrl: capa, ...extra }]);
    ARVORE[RAIZ].push(arq(F1, 'a1.jpg'));
    try {
      await salva({ photos: [capa] });
      const og = metaOg(await (await pede('/galeria/formatura')).text());
      expect(og.startsWith(`${SITE}/f/${DE_FORA}/og?k=formatura.`)).toBe(true);
      expect((await pede(caminho(og))).status).toBe(200);
      // Só no campo da miniatura, fora das "Fotos de capa": a rota responde 404.
      await salva({ photos: [] });
      limpaCacheDrive();
      expect(metaOg(await (await pede('/galeria/formatura')).text())).toBe(`${capa}=w1200-h630-c`);
    } finally { ARVORE[RAIZ].pop(); }
  });

  it('álbum com domínio próprio: as fotos saem no domínio dele', async () => {
    await saveEvents(env, [{ ...structuredClone(EVENTO), slug: 'entrenos2026' }]);
    limpaCacheDrive();
    const xml = await (await pede('/sitemap-galeria-entrenos2026.evento-a.xml')).text();
    const fotos = doSitemap(xml);
    expect(fotos).toHaveLength(3);
    for (const u of fotos) expect(u).toMatch(/^https:\/\/entrenos2026\.com\/f\/[\w-]+\/1600\?k=entrenos2026\.[\w-]+$/);
    const ld = dadosLd(await (await pede('/galeria/entrenos2026/evento-a')).text());
    expect(ld.associatedMedia[0].contentUrl).toBe(fotos[0]);
    // Mesmo endereço, pedido no domínio do álbum: a rota não olha o domínio.
    const r = await worker.fetch(new Request(fotos[0], { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, ctx);
    expect(r.status).toBe(200);
  });
});

describe('sem o segredo de assinatura no Worker', () => {
  it('a assinatura fica desligada (como o nonce do Drive), mas o álbum e a foto oculta continuam conferidos', async () => {
    delete env.SIGNING_SECRET;
    const u = await endereco(F1, 480, 'formatura', '');
    expect(u).toBe(`/f/${F1}/480?k=formatura`);
    expect((await pede(u)).status).toBe(200);
    expect((await pede(`/f/${F1}/480`)).status).toBe(404);
    expect((await pede(`/f/${F1}/480?k=nao-existe`)).status).toBe(404);
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: [F1] }]);
    expect((await pede(u)).status).toBe(404);
    await saveEvents(env, [{ ...structuredClone(EVENTO), comingSoon: true }]);
    expect((await pede(u)).status).toBe(404);
  });
});

describe('as peças', () => {
  it('assinadorDeFotos: uma assinatura por (álbum, foto), estável, e nada para o que não foi pedido', async () => {
    const a = await assinadorDeFotos(SEGREDO, 'formatura', [F1, F2, F1, 'curto']);
    expect(a(F1)).toMatch(/^formatura\.[\w-]{8}$/);
    expect(a(F1)).not.toBe(a(F2));
    expect(a(F3)).toBe('');
    expect(a('curto')).toBe('');
    expect((await assinadorDeFotos(SEGREDO, 'formatura', [F1]))(F1)).toBe(a(F1));
    expect((await assinadorDeFotos(SEGREDO, 'outro', [F1]))(F1).split('.')[1]).not.toBe(a(F1).split('.')[1]);
    expect((await assinadorDeFotos(SEGREDO, 'Slug Inválido', [F1]))(F1)).toBe('');
  });

  it('os resultados das buscas e o visor em tela cheia montam o endereço com o `k` que veio do servidor', async () => {
    const m = await import('../src/ui/indice-comum.js');
    const scripts = Object.entries(m).filter(([nome, v]) => nome.startsWith('SCRIPT') && typeof v === 'string').map(([, v]) => String(v)).join('\n');
    // Nenhum endereço de foto montado no navegador sem o `k`.
    const semK = scripts.split('\n').filter(l => l.includes("'/f/'") && !l.includes("'?k='"));
    expect(semK).toEqual([]);
    expect(scripts).toContain("a.setAttribute('data-k', r.k || '')");
    expect(scripts).toContain("k = el.getAttribute('data-k') || ''");
    // Lista guardada antes da v3.8.8 (sem `k`) não é reaproveitada.
    expect(scripts).toContain('comChave(s.j.resultados)');
  });

  it('lerChaveFoto: <slug>.<assinatura>, ou só o slug; lixo é null', () => {
    expect(lerChaveFoto('formatura.Ab3dE9xZ')).toEqual({ slug: 'formatura', assinatura: 'Ab3dE9xZ' });
    expect(lerChaveFoto('formatura')).toEqual({ slug: 'formatura', assinatura: '' });
    for (const lixo of [null, '', '.abc', 'Com Espaço.x', '../x', 'a'.repeat(201)]) expect(lerChaveFoto(lixo)).toBeNull();
  });

  it('apagaCopiasDaFoto: sem bucket não faz nada; com erro do R2, LANÇA (quem chama registra)', async () => {
    expect(await apagaCopiasDaFoto({}, [F1])).toBe(0);
    const quebrado = { list: async () => { throw new Error('R2 fora'); }, delete: async () => {} };
    await expect(apagaCopiasDaFoto({ FOTOS_R2: quebrado }, [F1])).rejects.toThrow('R2 fora');
    // ID que não é do Drive nem chega ao bucket.
    const list = vi.fn(async () => ({ objects: [], truncated: false }));
    await apagaCopiasDaFoto({ FOTOS_R2: { list, delete: async () => {} } }, ['../../x']);
    expect(list).not.toHaveBeenCalled();
  });

  it('R2 fora ao ocultar: a foto sai do site do mesmo jeito, e o /api/healthz acusa a cópia que ficou', async () => {
    env.FOTOS_R2 = { get: async () => null, put: async () => ({}), list: async () => { throw new Error('R2 fora'); }, delete: async () => {} };
    const res = await pede('/api/galeria/ocultar', { method: 'POST', dono: true, body: { slug: 'formatura', foto: F1, oculta: true } });
    expect(res.status).toBe(200);
    expect((await pede(await endereco(F1))).status).toBe(404);
    expect(JSON.stringify(degradedHealth())).toContain('cópia de foto oculta não apagada do R2');
  });
});
