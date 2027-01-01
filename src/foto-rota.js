// As fotos pelo próprio site (v3.8.3): GET /f/<id>/<largura>[j]?k=<álbum>.<assinatura>
//
// Por quê: a miniatura do lh3.googleusercontent.com leva de 0,7 a 2 s (o
// Google redimensiona na hora) e, com mil pessoas abrindo o álbum no mesmo
// dia, cada uma pediria o mesmo arquivo ao Google. Aqui o primeiro pedido de
// cada tamanho vai ao Google; os seguintes saem do cache da Cloudflare, no
// data center de quem pede, e do R2 (binding FOTOS_R2), na chave
// `w/<id>/<largura>.<webp|jpg>`. Sem o objeto (ou sem o binding), segue para o
// Google.
//
// PRESA AOS ÁLBUNS DO SITE (v3.8.8). Até a 3.8.7 a rota servia QUALQUER ID do
// Drive: era um proxy aberto (qualquer imagem pública do Google, com o nosso
// domínio na frente e uma cópia eterna no R2), e uma foto oculta ou removida
// continuava saindo daqui. Agora o endereço leva `k=<slug>.<assinatura>`, e
// quem chama (handleFoto, em rota-foto.js) confere, NESTA ordem e antes de
// qualquer leitura de cache, do R2 ou do Google:
//   1. a assinatura: HMAC de (álbum, foto) com o segredo do site, emitida só
//      pelas páginas que montam o endereço (`assinadorDeFotos`);
//   2. o álbum: existe e o público pode vê-lo (a regra única do site,
//      albumAbertoAoPublico) — fechado, só quem a galeria também deixaria ver;
//   3. a foto não está em `fotosOcultas` (oculta, só o dono e a editora).
// Sem isso: 404, sem buscar no Google e sem gravar no R2. A assinatura não tem
// prazo (o endereço precisa ser estável para o cache do navegador), por isso
// os itens 2 e 3 são conferidos a cada pedido.
//
// Sem limite por IP de propósito (ver a auditoria em config.js: ver fotos não
// pode barrar 300 pessoas atrás do mesmo Wi-Fi). O que limita o abuso: a
// assinatura, só larguras de uma lista fechada (cache finito por foto) e só
// imagem como resposta.
import { r2TemEspaco } from './r2-limite.js';
import { PRAZO_FOTO_GOOGLE_MS, PRAZO_COPIA_ORIGINAL_MS, ACESSO_CORTE_DIAS } from './config.js';
import { idDriveValido, idDaCapa, urlLh3 } from './drive.js';
import { sizedDriveThumb, driveSrcset } from './urls.js';
import { ogImageFor, OG_IMAGE_W, OG_IMAGE_H } from './cartao.js';
import { assinaCurta, confereCurta } from './security.js';

/** As larguras servidas; o pedido sobe para a próxima da lista. */
export const FOTO_LARGURAS = [160, 200, 240, 300, 320, 360, 400, 480, 500, 600, 640, 700, 800, 900, 960, 1000, 1200, 1280, 1600, 2048, 2400, 2560, 3200, 4096, 5120, 6400];
/**
 * Quanto a foto fica no navegador e no cache da Cloudflare: 4 h (v3.8.8). Eram
 * 7 dias com `immutable`, e uma foto removida continuava aparecendo por uma
 * semana em quem já a tinha visto. Com 4 h, a remoção vale "em horas": quem
 * volta no mesmo dia ainda usa o que já baixou, e depois disso o navegador pede
 * de novo — e o pedido passa de novo pela conferência (álbum aberto, foto não
 * oculta). O preço é baixar a miniatura outra vez depois de 4 h, do cache da
 * Cloudflare ou do R2, sem chamar o Google. A cópia que dura é a do R2, e ela
 * é apagada quando a foto é ocultada ou removida (apagaCopiasDaFoto).
 */
export const FOTO_CACHE_S = 4 * 3600;

const ROTA = /^\/f\/([A-Za-z0-9_-]{10,200})\/(?:([0-9]{1,5})(j?)(c?)|og)$/;

/**
 * A capa dos vídeos (v6.1.7, pedido do dono em 02/12/2026: "pega um frame
 * bom"). A miniatura que o Drive dá é o primeiro quadro, e muito vídeo começa
 * preto. O workflow video-leve escolhe um quadro bom e grava em
 * `v/<id>/capa/<largura>.<webp|jpg>`, nestas larguras (a maior por último:
 * ela existir quer dizer que o conjunto está completo). A página pede a
 * miniatura de vídeo com o sufixo `c` (`/f/<id>/<w>c`); sem a capa no R2, sai
 * a de sempre. `v/` não entra na varredura do R2 e sai com o vídeo
 * (apagaCopiasDaFoto).
 */
export const CAPA_LARGURAS = [160, 200, 300, 400, 500, 600, 700, 800, 1000, 1280, 1600];

/** @param {string} id @param {number} w @param {boolean} jpeg */
export function chaveCapa(id, w, jpeg) {
  return `v/${id}/capa/${w}.${jpeg ? 'jpg' : 'webp'}`;
}

/** A largura guardada da capa para um pedido: a próxima acima, ou a maior. @param {number} w */
export function larguraDaCapa(w) {
  return CAPA_LARGURAS.find(x => x >= w) || CAPA_LARGURAS[CAPA_LARGURAS.length - 1];
}

const SLUG_DA_CHAVE = /^[a-z0-9][a-z0-9-]{0,99}$/;

/**
 * O endereço de uma foto no próprio site (WebP), para as páginas. `assina` vem
 * de `assinadorDeFotos`; sem ele o endereço sai sem `k` e a rota responde 404.
 * @param {string} id @param {number} w
 * @param {(id: string) => string} [assina]
 */
export function urlFoto(id, w, assina) {
  const k = assina ? assina(id) : '';
  return `/f/${id}/${larguraServida(Math.round(w))}${k ? `?k=${k}` : ''}`;
}

/**
 * O parâmetro `k` de um endereço: `<slug>.<assinatura>`, ou só `<slug>` (sem
 * o segredo de assinatura no Worker).
 * @param {unknown} k
 * @returns {{ slug: string, assinatura: string } | null}
 */
export function lerChaveFoto(k) {
  if (typeof k !== 'string' || !k || k.length > 200) return null;
  const ponto = k.indexOf('.');
  const slug = ponto < 0 ? k : k.slice(0, ponto);
  if (!SLUG_DA_CHAVE.test(slug)) return null;
  return { slug, assinatura: ponto < 0 ? '' : k.slice(ponto + 1) };
}

// As assinaturas já calculadas neste isolate: a página de um evento pede até
// 6 mil de uma vez, e a seguinte pede as mesmas. Trocou o segredo, esvazia.
/** @type {Map<string, Map<string, string>>} */
const assinaturas = new Map();
let totalDeAssinaturas = 0;
let segredoDasAssinaturas = '';
const ASSINATURAS_MAX = 60_000;
const ASSINATURAS_LOTE = 500;

/**
 * Assina as fotos de um álbum e devolve a função (síncrona, para os modelos
 * de página) que dá o `k` de cada uma: `<slug>.<assinatura>`. ID que não foi
 * pedido aqui sai '' (a página não pode assinar o que não listou). Sem o
 * segredo, o `k` é só o slug: a assinatura fica desligada, como o nonce do
 * Drive e os tokens de formulário (o /api/healthz acusa), e o resto da
 * conferência da rota continua valendo.
 * @param {string | null} secret
 * @param {string} slug
 * @param {Iterable<string>} ids
 * @returns {Promise<(id: string) => string>}
 */
export async function assinadorDeFotos(secret, slug, ids) {
  if (!SLUG_DA_CHAVE.test(slug)) return () => '';
  if (!secret) return () => slug;
  if (secret !== segredoDasAssinaturas || totalDeAssinaturas > ASSINATURAS_MAX) {
    assinaturas.clear();
    totalDeAssinaturas = 0;
    segredoDasAssinaturas = secret;
  }
  // Um mapa por álbum, com o ID como chave: no caminho quente (a página de
  // 6 mil fotos já assinada neste isolate) cada foto custa uma consulta, sem
  // montar texto nem conferir o formato de novo (o que está aqui já passou).
  // Percorrida duas vezes (aqui e, se preciso, em `pedidas`): um iterador de uso único não serviria.
  const lista = Array.isArray(ids) ? ids : [...ids];
  let doAlbum = assinaturas.get(slug);
  if (!doAlbum) { doAlbum = new Map(); assinaturas.set(slug, doAlbum); }
  /** @type {string[]} */
  const faltam = [];
  /** @type {Set<string>} */
  const vistas = new Set();
  for (const id of lista) {
    if (doAlbum.has(id)) continue;
    if (typeof id !== 'string' || vistas.has(id) || !idDriveValido(id)) continue;
    vistas.add(id);
    faltam.push(id);
  }
  // Em lotes: milhares de promessas pendentes de uma vez só gastam memória.
  for (let i = 0; i < faltam.length; i += ASSINATURAS_LOTE) {
    const lote = faltam.slice(i, i + ASSINATURAS_LOTE);
    const feitas = await Promise.all(lote.map(id => assinaCurta(secret, 'foto', `${slug}|${id}`)));
    lote.forEach((id, j) => { /** @type {Map<string, string>} */ (doAlbum).set(id, feitas[j]); });
    totalDeAssinaturas += lote.length;
  }
  const mapa = doAlbum;
  // Só o que ESTA chamada pediu (a página não assina o que não listou). O
  // conjunto é montado na primeira consulta: quem só usa `crua` não paga por ele.
  /** @type {Set<string> | null} */
  let pedidas = null;
  /** @type {((id: string) => string) & { crua?: (id: string) => string }} */
  const assina = id => {
    if (!pedidas) pedidas = new Set(lista);
    const a = pedidas.has(id) ? mapa.get(id) : '';
    return a ? `${slug}.${a}` : '';
  };
  // Só a assinatura, sem o álbum na frente e sem conferir se o ID foi pedido
  // nesta chamada: é para quem percorre A MESMA lista que passou aqui (a página
  // de um evento junta milhares num campo só: assinaturasDaSecao, em
  // src/ui/galeria.js). Nunca para um ID que veio de fora.
  assina.crua = id => mapa.get(id) || '';
  return assina;
}

/**
 * A assinatura do endereço confere com (álbum, foto)?
 * @param {string} secret @param {string} slug @param {string} id @param {string} assinatura
 */
export function assinaturaDaFotoConfere(secret, slug, id, assinatura) {
  return confereCurta(secret, assinatura, 'foto', `${slug}|${id}`);
}

/**
 * A foto é uma das capas que o dono escolheu para o projeto ("Fotos de capa" e
 * a capa de cada evento)? Elas não precisam estar na lista do álbum.
 * @param {Record<string, any>} evento
 * @param {string} id
 */
export function fotoDeCapaDoEvento(evento, id) {
  if ((Array.isArray(evento.photos) ? evento.photos : []).some((/** @type {unknown} */ u) => idDaCapa(u) === id)) return true;
  const por = evento.capasEventos && typeof evento.capasEventos === 'object' ? Object.values(evento.capasEventos) : [];
  return por.some(v => v === id);
}

/**
 * O endereço de uma capa: a rota do site (`/f/`, com R2 e cache) quando o ID é
 * capa DESTE evento e veio assinado; senão o que `sizedDriveThumb` sempre deu
 * (o lh3, ou a URL de fora intacta). Quem decide o que pode ser assinado é
 * `assinadorDeCapas` (foto-copias.js); sem `assina`, tudo segue no Google.
 * @param {Record<string, any>} evento
 * @param {string} url
 * @param {number} largura
 * @param {{ webp?: boolean, assina?: ((id: string) => string) | null }} [opcoes]
 */
export function capaDoSite(evento, url, largura, { webp = false, assina = null } = {}) {
  const direto = sizedDriveThumb(url, largura, { webp });
  if (!assina || !driveSrcset(url, [largura])) return direto;
  const id = idDaCapa(url);
  const k = id && fotoDeCapaDoEvento(evento, id) ? assina(id) : '';
  return k ? `/f/${id}/${larguraServida(largura)}${webp ? '' : 'j'}?k=${k}` : direto;
}

/**
 * O `srcset` da mesma capa, com a mesma escolha (site ou lh3) em toda largura.
 * '' para URL que não é do lh3, como em `driveSrcset`.
 * @param {Record<string, any>} evento
 * @param {string} url
 * @param {number[]} larguras
 * @param {{ webp?: boolean, assina?: ((id: string) => string) | null }} [opcoes]
 */
export function capaDoSiteSrcset(evento, url, larguras, opcoes = {}) {
  if (!driveSrcset(url, larguras)) return '';
  return larguras.map(w => `${capaDoSite(evento, url, w, opcoes)} ${w}w`).join(', ');
}

/**
 * A imagem do cartão de link (WhatsApp, Instagram…) da capa: o recorte 1200×630
 * pela rota do site, porque o robô do WhatsApp nem sempre consegue a imagem no
 * lh3 e o cartão sai só com texto (#137). O endereço é absoluto: quem lê é outro
 * servidor. Sem assinatura, ou capa de fora, o que `ogImageFor` sempre deu.
 * @param {Record<string, any>} evento
 * @param {string} url
 * @param {((id: string) => string) | null | undefined} assina
 * @param {string} site origem do endereço, sem barra no fim
 */
export function capaDoCartaoDeLink(evento, url, assina, site) {
  return cartaoPeloSite(url, assina ? id => (fotoDeCapaDoEvento(evento, id) ? assina(id) : '') : null, site);
}

/**
 * O mesmo recorte para as páginas da galeria e do álbum (6.18.2), onde o cartão
 * pode ser qualquer foto da lista, e não só uma capa: aqui quem diz o que pode
 * sair do site é a assinatura da própria página.
 * @param {string} url
 * @param {((id: string) => string) | null | undefined} assina
 * @param {string} site origem do endereço, sem barra no fim
 */
export function cartaoPeloSite(url, assina, site) {
  const direto = ogImageFor(url);
  const id = assina && direto.width ? idDaCapa(url) : '';
  const k = id && assina ? assina(id) : '';
  return k ? { ...direto, url: `${site}/f/${id}/og?k=${k}` } : direto;
}

/** A maior largura da grade (GALERIA_LARGURAS_GRADE): a página a tem no `srcset`. */
const LARGURA_PARA_BUSCADOR = 1600;

/**
 * O endereço de uma foto para o buscador (o sitemap de imagens e os dados da
 * galeria): absoluto, no domínio do site e igual ao que a página mostra.
 *
 * No domínio do site, e não no lh3 (6.18.2), por duas regras do Google: o
 * sitemap de imagens só vale para domínio verificado no Search Console, e a
 * ferramenta de remoção também. Pelo lh3, tirar uma foto da busca com urgência
 * era impossível. Além disso, a foto ocultada aqui passa a dar 404, e é assim
 * que o Google a esquece; no lh3 ela continua abrindo enquanto estiver no Drive.
 * Foto que a página não assinou sai pelo lh3, como antes.
 * @param {string} id
 * @param {(id: string) => string} assina
 * @param {string} site origem do endereço, sem barra no fim
 * @param {{ capaDeVideo?: boolean }} [opcoes] `capaDeVideo`: a miniatura de um vídeo (CAPA_LARGURAS)
 */
export function fotoParaBuscador(id, assina, site, { capaDeVideo = false } = {}) {
  const w = capaDeVideo ? 800 : LARGURA_PARA_BUSCADOR;
  const k = assina(id);
  return k ? `${site}/f/${id}/${w}${capaDeVideo ? 'c' : ''}?k=${k}` : urlLh3(id, w);
}

/** @param {number} w */
export function larguraServida(w) {
  return FOTO_LARGURAS.find(x => x >= w) || FOTO_LARGURAS[FOTO_LARGURAS.length - 1];
}

/**
 * @param {string} path
 * @returns {{ id: string, w: number, jpeg: boolean, capa: boolean, og?: boolean } | null}
 */
export function lerRotaFoto(path) {
  const m = ROTA.exec(path);
  if (!m || !idDriveValido(m[1])) return null;
  // `/og`: o recorte 1200×630 do cartão de link (capaDoCartaoDeLink), em JPEG.
  if (!m[2]) return { id: m[1], w: OG_IMAGE_W, jpeg: true, capa: false, og: true };
  const pedida = Number(m[2]);
  if (!(pedida >= 1)) return null;
  return { id: m[1], w: larguraServida(pedida), jpeg: m[3] === 'j', capa: m[4] === 'c' };
}

/**
 * @param {string} tipo @param {string} [origem]
 * @param {'navegador' | 'nunca'} [privado] ver respondeFoto
 */
function cabecalhos(tipo, origem = '', privado = undefined) {
  return {
    'Content-Type': tipo,
    // Sem `immutable`: passado o prazo, o navegador pede de novo (ver FOTO_CACHE_S).
    'Cache-Control': privado === 'nunca' ? 'private, no-store' : `${privado ? 'private' : 'public'}, max-age=${FOTO_CACHE_S}`,
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-site',
    ...(privado ? { 'X-Robots-Tag': 'noindex' } : {}),
    ...(origem ? { 'X-Foto-Origem': origem } : {}),
  };
}

/**
 * @param {Request} request
 * @param {{ FOTOS_R2?: any }} env
 * @param {{ waitUntil(p: Promise<any>): void }} ctx
 * @param {{ id: string, w: number, jpeg: boolean, capa?: boolean, og?: boolean }} alvo
 * @param {{ fetch?: typeof fetch, cache?: any, privado?: 'navegador' | 'nunca', renova?: boolean }} [deps]
 *   `fetch` e `cache`: para os testes. `privado`: quem chama já conferiu o
 *   acesso (handleFoto) e esta resposta não é do público:
 *    - 'navegador' (álbum ainda fechado, visto pela prévia, pela editora ou
 *      pelo dono): só o navegador de quem pediu guarda;
 *    - 'nunca' (foto OCULTA, vista pelo dono ou pela editora): ninguém guarda,
 *      e nada é gravado no cache da Cloudflare nem no R2 — ocultar apagou as
 *      cópias de lá, e ver a foto no painel não pode trazê-las de volta.
 *   `renova: false`: a cópia do R2 é servida, mas não ganha prazo novo.
 * @returns {Promise<Response>}
 */
export async function respondeFoto(request, env, ctx, alvo, deps = {}) {
  const f = deps.fetch || fetch;
  const cache = deps.cache !== undefined ? deps.cache : (typeof caches !== 'undefined' ? /** @type {any} */ (caches).default : null);
  const privado = deps.privado;
  const guarda = privado !== 'nunca';
  // A chave do cache é a da largura servida: /f/X/350 e /f/X/360 viram uma só
  // (e o `k` não entra: a conferência já foi feita, o arquivo é o mesmo).
  const u = new URL(request.url);
  // A capa do vídeo, quando o workflow já a gravou (CAPA_LARGURAS). Sem ela,
  // segue o caminho de sempre (o primeiro quadro, pelo Google).
  if (alvo.capa && env.FOTOS_R2) {
    const cw = larguraDaCapa(alvo.w);
    const chaveC = new Request(`${u.origin}/f/${alvo.id}/${cw}${alvo.jpeg ? 'j' : ''}c`, { method: 'GET' });
    const tipoC = alvo.jpeg ? 'image/jpeg' : 'image/webp';
    if (cache) {
      const guardada = await cache.match(chaveC).catch(() => null);
      if (guardada) return new Response(guardada.body, { headers: cabecalhos(tipoC, 'cache', privado) });
    }
    try {
      const obj = await env.FOTOS_R2.get(chaveCapa(alvo.id, cw, alvo.jpeg));
      if (obj) {
        if (cache && guarda) {
          const [paraQuemPediu, paraOCache] = obj.body.tee();
          ctx.waitUntil(cache.put(chaveC, new Response(paraOCache, { headers: cabecalhos(tipoC, 'capa') })).catch(() => {}));
          return new Response(paraQuemPediu, { headers: cabecalhos(tipoC, 'capa', privado) });
        }
        return new Response(obj.body, { headers: cabecalhos(tipoC, 'capa', privado) });
      }
    } catch (e) {
      console.error('foto: capa do vídeo no R2 falhou, vai ao primeiro quadro', e);
    }
  }
  const nome = alvo.og ? 'og' : String(alvo.w);
  const chave = new Request(`${u.origin}/f/${alvo.id}/${nome}${alvo.jpeg && !alvo.og ? 'j' : ''}`, { method: 'GET' });
  if (cache) {
    const guardada = await cache.match(chave).catch(() => null);
    // Os cabeçalhos são os DESTE pedido: a cópia foi guardada como pública.
    if (guardada) return new Response(guardada.body, { headers: cabecalhos(guardada.headers.get('Content-Type') || (alvo.jpeg ? 'image/jpeg' : 'image/webp'), 'cache', privado) });
  }
  // 1. R2, quando existir.
  if (env.FOTOS_R2) {
    try {
      const chaveR2 = `w/${alvo.id}/${nome}.${alvo.jpeg ? 'jpg' : 'webp'}`;
      let obj = await env.FOTOS_R2.get(chaveR2);
      if (obj) {
        const tipoR2 = alvo.jpeg ? 'image/jpeg' : 'image/webp';
        // Miniatura que alguém ainda pede, mas já passou da metade do prazo:
        // regrava (renova o `uploaded`), para a varredura só apagar o que
        // ninguém pede. Uma regravação por miniatura a cada meio prazo.
        if (guarda && deps.renova !== false && precisaRenovar(obj.uploaded)) {
          const bytes = await obj.arrayBuffer();
          ctx.waitUntil(Promise.resolve(env.FOTOS_R2.put(chaveR2, bytes, { httpMetadata: { contentType: tipoR2 } })).catch((/** @type {unknown} */ e) => console.error('foto: renovar a cópia do R2 falhou', e)));
          obj = { body: new Response(bytes).body };
        }
        if (cache && guarda) {
          const [paraQuemPediu, paraOCache] = obj.body.tee();
          ctx.waitUntil(cache.put(chave, new Response(paraOCache, { headers: cabecalhos(tipoR2, 'r2') })).catch(() => {}));
          return new Response(paraQuemPediu, { headers: cabecalhos(tipoR2, 'r2', privado) });
        }
        return new Response(obj.body, { headers: cabecalhos(tipoR2, 'r2', privado) });
      }
    } catch (e) {
      console.error('foto: R2 falhou, vai ao Google', e);
    }
  }
  // 2. O Google (lh3), com o cache da Cloudflare na frente.
  const origem = `https://lh3.googleusercontent.com/d/${alvo.id}=w${alvo.w}${alvo.og ? `-h${OG_IMAGE_H}-c` : alvo.jpeg ? '' : '-rw'}`;
  let r;
  try {
    r = await f(origem, { signal: AbortSignal.timeout(PRAZO_FOTO_GOOGLE_MS), ...(guarda ? { cf: { cacheEverything: true, cacheTtl: FOTO_CACHE_S } } : {}) });
  } catch {
    return new Response('Foto indisponível agora.', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const tipo = r.headers.get('Content-Type') || '';
  if (!r.ok || !tipo.startsWith('image/')) {
    // 404/403 do Google (foto apagada ou fechada) ou página de erro: não vira
    // cache e não repassa o corpo de lá.
    return new Response('Foto indisponível.', { status: r.status === 404 || r.status === 403 ? 404 : 502, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  if (!guarda) return new Response(r.body, { headers: cabecalhos(tipo, 'google', privado) });
  // A cópia que vai para o cache e para o R2 leva os cabeçalhos PÚBLICOS; a
  // resposta de quem pediu, os dele.
  const publica = new Response(r.body, { headers: cabecalhos(tipo, 'google') });
  const res = privado ? new Response(publica.clone().body, { headers: cabecalhos(tipo, 'google', privado) }) : publica;
  if (cache) ctx.waitUntil(cache.put(chave, publica.clone()).catch(() => {}));
  // Com o R2: a primeira vez de cada tamanho também vai para lá (a miniatura
  // é pequena; a cópia em memória não pesa). Daí em diante o Google não é
  // mais chamado para ela, nem em outro data center.
  if (env.FOTOS_R2) {
    const copia = publica.clone();
    // Só dentro do teto do bucket (src/r2-limite.js); fora dele, nada grava.
    ctx.waitUntil(copia.arrayBuffer()
      .then(async b => (await r2TemEspaco(env, b.byteLength)) ? env.FOTOS_R2.put(`w/${alvo.id}/${nome}.${alvo.jpeg ? 'jpg' : 'webp'}`, b, { httpMetadata: { contentType: tipo } }) : null)
      .catch((/** @type {unknown} */ e) => console.error('foto: cópia no R2 falhou', e)));
  }
  return res;
}

// Validade das cópias no R2 (pedido do dono em 01/12/2026: o R2 guarda
// só o que está em uso). Tudo no bucket deriva do Drive e volta numa ida ao
// Google, na primeira vez que alguém pede:
//  - miniaturas (`w/…`): quem é pedido renova a cópia (respondeFoto), menos a
//    capa escolhida pelo dono: ela não é conferida contra a lista do álbum, e
//    renovando sozinha uma foto apagada do Drive ficaria no ar para sempre.
//    Vencida, sai na varredura e volta do Google, se ainda existir lá;
//  - originais (`o/…`, o "Baixar" e o vídeo): entram no R2 no primeiro
//    download e ficam R2_ORIGINAL_VALIDADE_MS (30 dias) a partir da gravação.
//    Não renovam: depois disso saem (lifecycle do bucket, e a varredura e a
//    checagem de idade aqui como garantia). Ver docs/REFERENCIA.md.
// O que ninguém pede some na varredura diária (varreR2).
export const R2_PREVIA_VALIDADE_MS = 7 * 24 * 3600 * 1000;
export const R2_ORIGINAL_VALIDADE_MS = 30 * 24 * 3600 * 1000;
/** @param {Date | number | undefined} uploaded @param {number} [validade] */
function precisaRenovar(uploaded, validade = R2_PREVIA_VALIDADE_MS) {
  const t = uploaded instanceof Date ? uploaded.getTime() : Number(uploaded);
  return Number.isFinite(t) && Date.now() - t > validade / 2;
}
/**
 * Um original com mais de R2_ORIGINAL_VALIDADE_MS desde a gravação está
 * vencido: não se serve dele (vai ao Drive e é regravado).
 * @param {Date | number | undefined} uploaded @param {number} [agora]
 */
export function originalVencido(uploaded, agora = Date.now()) {
  const t = uploaded instanceof Date ? uploaded.getTime() : Number(uploaded);
  return Number.isFinite(t) && agora - t > R2_ORIGINAL_VALIDADE_MS;
}
const VARREDURA_PAGINAS = 30;

/**
 * Uma passada da varredura num prefixo. Até VARREDURA_PAGINAS páginas de 1000;
 * o resto fica para a próxima chamada (cursor no KV).
 * @param {any} env @param {string} prefixo @param {string} chaveCursor
 * @param {(t: number) => boolean} vencido
 */
async function varrePrefixo(env, prefixo, chaveCursor, vencido) {
  let cursor;
  if (env.FOTOS) {
    try { cursor = (await env.FOTOS.get(chaveCursor)) || undefined; } catch { cursor = undefined; }
  }
  let apagadas = 0, vistas = 0, paginas = 0;
  /** @type {boolean} */
  let truncada;
  do {
    /** @type {any} */
    let pagina;
    try {
      pagina = await env.FOTOS_R2.list({ prefix: prefixo, limit: 1000, ...(cursor ? { cursor } : {}) });
    } catch (e) {
      // Cursor guardado que o R2 recusa travaria a varredura todo dia: recomeça.
      if (!cursor || paginas) throw e;
      console.error('r2: cursor recusado, recomeçando a varredura', e);
      pagina = await env.FOTOS_R2.list({ prefix: prefixo, limit: 1000 });
    }
    const velhas = [];
    for (const o of pagina.objects || []) {
      vistas++;
      const t = o.uploaded instanceof Date ? o.uploaded.getTime() : Number(o.uploaded);
      if (Number.isFinite(t) && vencido(t)) velhas.push(o.key);
    }
    if (velhas.length) { await env.FOTOS_R2.delete(velhas); apagadas += velhas.length; }
    truncada = !!pagina.truncated;
    cursor = truncada ? pagina.cursor : undefined;
    paginas++;
  } while (truncada && paginas < VARREDURA_PAGINAS);
  if (env.FOTOS) {
    try {
      if (truncada && cursor) await env.FOTOS.put(chaveCursor, cursor);
      else await env.FOTOS.delete(chaveCursor);
    } catch (e) { console.error('r2: cursor da varredura não gravou', e); }
  }
  return { apagadas, vistas };
}

/**
 * A varredura diária: apaga as miniaturas sem uso há mais que a validade e os
 * originais com mais de R2_ORIGINAL_VALIDADE_MS desde a gravação.
 * @param {{ FOTOS_R2?: any, FOTOS?: any }} env
 * @param {number} [agora]
 * @returns {Promise<{ apagadas: number, vistas: number, originais: number }>}
 */
export async function varreR2(env, agora = Date.now()) {
  if (!env || !env.FOTOS_R2) return { apagadas: 0, vistas: 0, originais: 0 };
  const w = await varrePrefixo(env, 'w/', 'r2:varredura', t => agora - t > R2_PREVIA_VALIDADE_MS);
  const o = await varrePrefixo(env, 'o/', 'r2:varredura:o', t => agora - t > R2_ORIGINAL_VALIDADE_MS);
  return { apagadas: w.apagadas + o.apagadas, vistas: w.vistas + o.vistas, originais: o.apagadas };
}

/**
 * Rede de segurança dos quadros do rosto (`acesso/`): o que passou do prazo do
 * pedido sai, tenha ou não linha no D1. Sem ela, um delete que o R2 recusou (ou
 * um projeto excluído na hora errada) deixava a foto lá para sempre. Pela idade
 * do objeto: quem ainda está no prazo foi gravado há menos que isso.
 * @param {{ FOTOS_R2?: any, FOTOS?: any }} env
 * @param {number} [agora]
 */
export async function varreQuadrosDoAcesso(env, agora = Date.now()) {
  if (!env || !env.FOTOS_R2) return { apagadas: 0, vistas: 0 };
  return varrePrefixo(env, 'acesso/', 'r2:varredura:acesso', t => agora - t > ACESSO_CORTE_DIAS * 86400_000);
}

/** O nome antigo (só miniaturas); hoje só os testes chamam. */
export async function varrePreviasVelhas(/** @type {any} */ env, agora = Date.now()) {
  if (!env || !env.FOTOS_R2) return { apagadas: 0, vistas: 0 };
  const w = await varrePrefixo(env, 'w/', 'r2:varredura', t => agora - t > R2_PREVIA_VALIDADE_MS);
  return { apagadas: w.apagadas, vistas: w.vistas };
}

/** Original maior que isto (vídeo longo) não vai para o R2: fica no Drive. */
export const R2_ORIGINAL_MAX = 512 * 1024 * 1024;

/**
 * O ORIGINAL guardado no R2 (o "Baixar" da galeria), se existir.
 * @param {{ FOTOS_R2?: any }} env @param {string} id
 * @returns {Promise<{ body: ReadableStream | null, size: number, tipo: string, uploaded?: Date } | null>}
 */
export async function originalDoR2(env, id) {
  if (!env.FOTOS_R2) return null;
  try {
    const o = await env.FOTOS_R2.get(`o/${id}`);
    if (!o || originalVencido(o.uploaded)) return null;
    return { body: o.body, size: Number(o.size) || 0, tipo: (o.httpMetadata && o.httpMetadata.contentType) || 'application/octet-stream', uploaded: o.uploaded };
  } catch (e) {
    console.error('baixar: R2 falhou, vai ao Drive', e);
    return null;
  }
}

/**
 * O intervalo de um pedido `Range` (v4.4.0, vídeo tocado no site). Só UM
 * intervalo de bytes — o que o `<video>` pede: `bytes=a-b`, `bytes=a-` ou
 * `bytes=-n`. Sem cabeçalho, `null` (o arquivo inteiro); vários intervalos ou
 * forma estranha, `'invalido'` (416).
 * @param {string | null} cabecalho
 * @returns {null | 'invalido' | { offset: number, length?: number } | { suffix: number }}
 */
export function intervaloPedido(cabecalho) {
  if (cabecalho === null || cabecalho === undefined) return null;
  const m = /^bytes=(\d{0,15})-(\d{0,15})$/.exec(String(cabecalho).trim());
  if (!m || (!m[1] && !m[2])) return 'invalido';
  if (!m[1]) {
    const n = Number(m[2]);
    return n > 0 ? { suffix: n } : 'invalido';
  }
  const a = Number(m[1]);
  if (!m[2]) return { offset: a };
  const b = Number(m[2]);
  return b >= a ? { offset: a, length: b - a + 1 } : 'invalido';
}

/**
 * Onde o intervalo cai num arquivo de `total` bytes: primeiro e último byte
 * (inclusive). `null` quando não cabe (416).
 * @param {{ offset: number, length?: number } | { suffix: number }} intervalo
 * @param {number} total
 * @returns {{ inicio: number, fim: number } | null}
 */
export function fatiaDoTotal(intervalo, total) {
  if (!(total > 0)) return null;
  if ('suffix' in intervalo) return { inicio: Math.max(0, total - intervalo.suffix), fim: total - 1 };
  if (intervalo.offset >= total) return null;
  const fim = intervalo.length === undefined ? total - 1 : Math.min(total - 1, intervalo.offset + intervalo.length - 1);
  return { inicio: intervalo.offset, fim };
}

/**
 * O vídeo que já está no R2 (a cópia do primeiro download ou do primeiro
 * play), com o intervalo pedido. `null` quando não está lá ou o R2 falhou —
 * aí o vídeo sai do Drive, como antes.
 * @param {{ FOTOS_R2?: R2Bucket }} env
 * @param {string} id
 * @param {null | { offset: number, length?: number } | { suffix: number }} intervalo
 * @param {string} [chave] a chave no R2 (padrão: o original, `o/<id>`; a
 *   versão leve passa `v/<id>/<q>.mp4`, src/video-leve.js)
 * @returns {Promise<{ body: ReadableStream, total: number, tipo: string, fatia: { inicio: number, fim: number } | null, uploaded?: Date } | 'fora' | null>}
 */
export async function videoDoR2(env, id, intervalo, chave = `o/${id}`) {
  if (!env.FOTOS_R2) return null;
  // A validade é a do original (`o/`); a versão leve não vence (video-leve.js).
  const vencida = (/** @type {Date | number | undefined} */ em) => chave.startsWith('o/') && originalVencido(em);
  try {
    // Sem intervalo, um get comum. Com intervalo, o head diz o tamanho antes:
    // pedir ao R2 um trecho que não existe é erro, e aqui vira 416.
    if (!intervalo) {
      const o = await env.FOTOS_R2.get(chave);
      if (!o || !o.body || vencida(o.uploaded)) return null;
      return { body: o.body, total: Number(o.size) || 0, tipo: (o.httpMetadata && o.httpMetadata.contentType) || 'application/octet-stream', fatia: null, uploaded: o.uploaded };
    }
    const h = await env.FOTOS_R2.head(chave);
    if (!h || vencida(h.uploaded)) return null;
    const total = Number(h.size) || 0;
    const fatia = fatiaDoTotal(intervalo, total);
    if (!fatia) return 'fora';
    const o = await env.FOTOS_R2.get(chave, { range: { offset: fatia.inicio, length: fatia.fim - fatia.inicio + 1 } });
    if (!o || !o.body) return null;
    return { body: o.body, total, tipo: (h.httpMetadata && h.httpMetadata.contentType) || 'application/octet-stream', fatia, uploaded: h.uploaded };
  } catch (e) {
    console.error('video: R2 falhou, vai ao Drive', e);
    return null;
  }
}

/**
 * O original já está no R2? Para a sonda "pronto?" (`p=1`) do download, que
 * só quer saber se o arquivo sai: um `head` (sem corpo) no lugar de ir ao
 * Drive. No pico é a diferença entre zero e uma chamada ao Google por foto
 * baixada — e é o Google que trava com muita gente baixando. Falha do R2 é
 * "não sei": a sonda segue para o Drive, como antes.
 * @param {{ FOTOS_R2?: any }} env
 * @param {string} id
 */
export async function originalNoR2(env, id) {
  if (!env.FOTOS_R2) return false;
  try {
    const h = await env.FOTOS_R2.head(`o/${id}`);
    return !!h && !originalVencido(h.uploaded);
  } catch (e) {
    console.error('baixar: R2 falhou na sonda, vai ao Drive', e);
    return false;
  }
}

/**
 * Copia o original do Drive para o R2, depois de entregar o primeiro download
 * (v3.8.3). Uma segunda leitura do Drive, direto para o R2: o site não segura
 * o arquivo na memória (dividir o mesmo corpo entre o visitante e o R2 faria
 * isso quando o celular é mais lento que o R2).
 * @param {{ FOTOS_R2?: any }} env
 * @param {string} id
 * @param {string} url o endereço do original no Drive (com a chave)
 * @param {Record<string, string>} headers
 * @param {number} tamanho Content-Length do Drive
 * @param {string} tipo
 * @param {typeof fetch} [f]
 * @param {string} [origem] a foto de que este arquivo é uma variante
 */
export async function copiaOriginalParaR2(env, id, url, headers, tamanho, tipo, f = fetch, origem = id) {
  if (!env.FOTOS_R2 || !(tamanho > 0) || tamanho > R2_ORIGINAL_MAX) return false;
  // O teto do bucket (src/r2-limite.js): cheio, o original segue no Google.
  if (!(await r2TemEspaco(env, tamanho))) return false;
  try {
    const r = await f(url, { headers, signal: AbortSignal.timeout(PRAZO_COPIA_ORIGINAL_MS) });
    if (!r.ok || !r.body) return false;
    await env.FOTOS_R2.put(`o/${id}`, r.body, { httpMetadata: { contentType: tipo } });
    // Versão "para redes" ou vídeo do Live Photo: a marca diz de que foto é,
    // para sair junto com ela (apagaCopiasDaFoto).
    if (origem !== id) await env.FOTOS_R2.put(`l/${origem}/${id}`, '');
    return true;
  } catch (e) {
    console.error('baixar: cópia do original no R2 falhou', e);
    return false;
  }
}

/**
 * Apaga do R2 as cópias de fotos que saíram do site (v3.8.8): as miniaturas
 * (`w/<id>/…`, todas as larguras e os dois formatos — listadas pelo prefixo,
 * para não depender da lista de larguras de hoje), o original (`o/<id>`) e as
 * variantes ligadas a ele (`l/<id>/…` diz quais).
 * Chamado quando a foto é ocultada, removida por um pedido ou some do Drive.
 * Sem isso a cópia ficava para sempre, mesmo com o arquivo apagado no Google.
 * LANÇA se o R2 recusar: quem chama registra (uma remoção que não apagou a
 * cópia não pode passar calada).
 * @param {{ FOTOS_R2?: any }} env
 * @param {Iterable<string>} ids
 * @param {{ originais?: boolean }} [opts] `originais: false` poupa o `o/<id>`
 * @returns {Promise<number>} quantos objetos foram apagados
 */
export async function apagaCopiasDaFoto(env, ids, { originais = true } = {}) {
  if (!env || !env.FOTOS_R2) return 0;
  const lista = [...new Set(ids)].filter(id => typeof id === 'string' && idDriveValido(id));
  let apagados = 0;
  for (const id of lista) {
    /** @type {string[]} */
    const chaves = originais ? [`o/${id}`] : [];
    // As versões leves de um vídeo (`v/<id>/…`, src/video-leve.js) saem junto
    // com o original.
    for (const prefixo of originais ? [`w/${id}/`, `v/${id}/`, `l/${id}/`] : [`w/${id}/`]) {
      /** @type {string | undefined} */
      let cursor;
      do {
        const pagina = await env.FOTOS_R2.list({ prefix: prefixo, ...(cursor ? { cursor } : {}) });
        for (const o of pagina.objects || []) {
          chaves.push(o.key);
          if (o.key.startsWith('l/')) chaves.push(`o/${o.key.slice(prefixo.length)}`);
        }
        cursor = pagina.truncated ? pagina.cursor : undefined;
      } while (cursor);
    }
    // O R2 apaga até 1000 chaves por chamada.
    for (let i = 0; i < chaves.length; i += 1000) await env.FOTOS_R2.delete(chaves.slice(i, i + 1000));
    apagados += chaves.length;
  }
  return apagados;
}

/**
 * Só as miniaturas (`w/<id>/…`): a foto saiu do álbum (apagada ou movida no
 * Drive) e a rota /f/ não a serve mais; o original (`o/<id>`) NÃO é tocado.
 * Mesmas regras de `apagaCopiasDaFoto` (lança se o R2 recusar).
 * @param {{ FOTOS_R2?: any }} env
 * @param {Iterable<string>} ids
 * @returns {Promise<number>}
 */
export function apagaMiniaturasDaFoto(env, ids) {
  return apagaCopiasDaFoto(env, ids, { originais: false });
}
