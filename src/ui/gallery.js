// A home: a lista de projetos públicos, a busca e os filtros.

import { capaDoCartao } from '../drive.js';
import { capaDoSite, capaDoSiteSrcset, capaDoCartaoDeLink } from '../foto-rota.js';
import { albumEmDestaque, faixaDestaqueHTML, cartaoDestaqueHTML, contagemDestaqueHTML, DESTAQUE_CSS } from './destaque.js';
import { escape, jsonParaScript, footerLegalLinksHTML, FOOTER_CSS, CAMPOS_CSS, fontPreloadHTML, fontFaceCSS, photoPreconnectHTML, analyticsBeaconHTML } from '../html.js';
import { PERSON_LD, PERSON_LD_COMPLETO, SITE_NAME, socialMetaHTML, previewDescription } from '../cartao.js';
import { formatDateCurta, formatDatePT, sortEvents, eventYear } from '../datas.js';
import { SCRIPTS } from '../content/min.js';
import { perfBootScript } from '../perf-pagina.js';
import { safeUrl } from '../urls.js';
import { albumListado } from '../albuns.js';

const SITE_URL = 'https://fotos.lucafchala.com';
const SITE_TITLE = 'Fotos de Luca F. Chala · Eventos, formaturas e viagens';
const INITIAL = 12; // cards shown before "Carregar mais"

// ---------------------------------------------------------------------------
// Larguras pedidas ao lh3, e como o browser escolhe entre elas
// ---------------------------------------------------------------------------
// `sizes` descreve o espaço que a foto OCUPA, não o arquivo que queremos: o
// browser multiplica pelo DPR da tela e pega o menor candidato que serve. Por
// isso os valores abaixo saem do CSS desta página, e mudar a grade sem mudar
// aqui faz todo mundo baixar o tamanho errado em silêncio.
//
// Grade: 2 colunas até 560px, 3 até 900px, 4 acima — `main` tem max-width
// 1280px com 1rem de padding, então a coluna satura em (1248 - 3*24)/4 ≈ 294px.
// Destaque: largura cheia no mobile; a partir de 900px vira linha e a foto fica
// com 60% dos mesmos 1248px ≈ 749px.
const GRID_WIDTHS = [300, 450, 600, 900];
const GRID_SIZES = '(min-width:1312px) 294px, (min-width:900px) 23vw, (min-width:560px) 30vw, 46vw';
const FEATURED_WIDTHS = [480, 640, 800, 1200, 1600];
const FEATURED_SIZES = '(min-width:1312px) 749px, (min-width:900px) 60vw, 100vw';

// A capa de "em breve" sai com blur(8px) e scale(1.1) por cima. Ela CONTINUA
// sendo a capa do projeto: é dela que vêm a cor dominante do card e a silhueta
// do logo do evento, que é o que o cartão promete antes de existir galeria.
// O que muda é só a resolução pedida — o blur de 8px CSS (≈14px de tela em
// DPR 1.75) já apaga qualquer detalhe mais fino que isso, então largura acima
// do necessário vira byte que ninguém enxerga. 320px deixa margem folgada
// sobre esse limite e ainda pede ~1/4 dos 46 KiB de antes.
const SOON_WIDTHS = [320];
const SOON_FEATURED_WIDTHS = [640];

/**
 * @param {import('../tipos.js').Evento[]} events
 * @param {string|null} analyticsToken
 * @param {string} [nonce]
 * @param {string} [agenda] selo de agenda (#211); vazio, nada aparece
 * @param {Map<string, (id: string) => string>} [assinaturas] de `assinaturasDasCapas`:
 *   o álbum que está aqui tem a capa servida pelo site (/f/, #137); os outros, pelo lh3
 */
export function galleryHTML(events, analyticsToken, nonce = '', agenda = '', assinaturas = new Map()) {
  // Second guard beyond getEvents(): a null/non-object entry here would throw
  // on e.visible and 500 the whole homepage instead of just skipping it.
  const safe = Array.isArray(events) ? events.filter(e => e && typeof e === 'object') : [];
  const visible = sortEvents(safe.filter(e => albumListado(e)));
  // Destaque máximo (v3.3): álbum marcado, lançado ou em contagem (src/ui/destaque.js).
  const destaque = albumEmDestaque(safe);
  /** @type {import('../tipos.js').Evento[]} */
  const pinned = [];
  /** @type {import('../tipos.js').Evento[]} */
  const rest = [];
  for (const e of visible) (e.pinned === true ? pinned : rest).push(e);

  /** @param {import('../tipos.js').Evento} e */
  const yearOf = eventYear;

  // Uma <picture> em vez de uma <img> solta: o `<source type="image/webp">`
  // faz o WebP ser escolhido pelo BROWSER, antes de a requisição sair. Quem não
  // decodifica WebP nunca pede a URL `-rw`, então não dependemos de o lh3
  // acertar a negociação por `Accept` — e se ele devolvesse JPEG mesmo assim, a
  // página continuaria correta, porque o browser decodifica pelo conteúdo real.
  //
  // `capaDoSiteSrcset()` devolve vazio para URL que não é do lh3; aí sai uma <img>
  // simples com o `src` de sempre, que é o comportamento certo para um host
  // cujas larguras não controlamos.
  /**
   * @param {import('../tipos.js').Evento} e o álbum dono da capa
   * @param {string} base URL já normalizada por safeUrl()
   * @param {number[]} widths
   * @param {string} sizes
   * @param {number} fallbackWidth largura do `src`, usado só sem suporte a srcset
   * @param {string} attrs atributos extras da <img> (alt, class, loading…)
   */
  const pictureHTML = (e, base, widths, sizes, fallbackWidth, attrs) => {
    const assina = assinaturas.get(e.slug) || null;
    const src = escape(capaDoSite(e, base, fallbackWidth, { assina }));
    const jpeg = capaDoSiteSrcset(e, base, widths, { assina });
    const webp = capaDoSiteSrcset(e, base, widths, { webp: true, assina });
    const responsive = jpeg ? ` srcset="${escape(jpeg)}" sizes="${escape(sizes)}"` : '';
    const source = webp
      ? `<source type="image/webp" srcset="${escape(webp)}" sizes="${escape(sizes)}">`
      : '';
    return `<picture>${source}<img src="${src}"${responsive} ${attrs}></picture>`;
  };

  // O cartão abre a PÁGINA DO PROJETO (02/12/2026, pedido do dono; desfaz a
  // "galeria direta" de 01/12): a descrição, os créditos e os vídeos moram
  // nela, e o botão "Ver e baixar as fotos" leva à galeria.
  /** @param {import('../tipos.js').Evento} e */
  const destinoDoCartao = e => `/${e.slug}`;

  /**
   * @param {import('../tipos.js').Evento} e
   * @param {{ hidden?: boolean, featured?: boolean, pinned?: boolean, priority?: boolean, year?: string }} [opts]
   */
  const cardHTML = (e, { hidden = false, featured = false, pinned: isPinned = false, priority = false, year = yearOf(e) } = {}) => {
    // safeUrl além do escape(): escape() sozinho fecha o atributo mas não mata
    // o esquema, e thumbnailUrl pode vir de um registro antigo que nunca
    // passou por toHttps(). Aplicado ANTES de dimensionar, para que um
    // `http://lh3…` antigo vire https e ainda assim ganhe srcset.
    const capa = capaDoCartao(e);
    const base = capa ? safeUrl(capa) : '';
    const width = featured ? 1600 : 600;
    // O primeiro card da página é o LCP: sai eager e com prioridade alta. Todos
    // os outros continuam `lazy` — adiantá-los só roubaria banda deste.
    const loadAttrs = priority ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"';
    const title = escape((e.title || '').toLowerCase());
    const catLower = escape((e.category || '').toLowerCase());
    const cls = [
      'card',
      featured ? 'card-featured' : '',
      (featured || isPinned) ? 'card-destaque' : '',
      e.comingSoon ? 'card-soon' : '',
      hidden ? 'hidden' : '',
    ].filter(Boolean).join(' ');
    return `
      <a href="${escape(destinoDoCartao(e))}" class="${cls}"${(featured || isPinned) ? '' : ' data-card'} data-title="${title}" data-cat="${catLower}" data-year="${escape(year)}">
        <div class="thumb${base && !e.comingSoon ? ' loading' : ''}"${base && !e.comingSoon ? ' aria-busy="true"' : ''}>
          ${e.comingSoon
            ? base
              ? `${pictureHTML(e, base, featured ? SOON_FEATURED_WIDTHS : SOON_WIDTHS, featured ? FEATURED_SIZES : GRID_SIZES, featured ? 640 : 320, `alt="" class="thumb-blur" ${loadAttrs}`)}<div class="thumb-soon-ov">${iconClock()}</div><span class="soon-badge">Em breve</span><span class="soon-hint">Clique para saber mais</span>`
              : `<div class="thumb-ph">${iconClock()}</div><span class="soon-badge">Em breve</span><span class="soon-hint">Clique para saber mais</span>`
            : base
              ? pictureHTML(e, base, featured ? FEATURED_WIDTHS : GRID_WIDTHS, featured ? FEATURED_SIZES : GRID_SIZES, width, `alt="" ${loadAttrs}`)
                // #384: no super destaque, a foto inteira (contain, nunca
                // cortada) fica sobre ela mesma ampliada e desfocada, e as
                // faixas dos lados viram continuação da foto. Mesma URL e
                // mesmo srcset: o navegador baixa uma vez só.
                + (featured ? pictureHTML(e, base, FEATURED_WIDTHS, FEATURED_SIZES, width, `alt="" aria-hidden="true" class="thumb-fundo" ${loadAttrs}`) : '')
              : `<div class="thumb-ph">${iconCamera()}</div>`}
          ${(e.driveUrlVideos || e.youtubeId) && !e.comingSoon ? `<span class="video-badge"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>Vídeos</span>` : ''}
        </div>
        <div class="info">
          ${(e.date || featured || isPinned) ? `<div class="meta-line">${e.date ? `<span class="date">${escape(featured ? formatDatePT(e.date) : formatDateCurta(e.date))}</span>` : ''}${(featured || isPinned) ? `<span class="featured-badge">Em destaque</span>` : ''}</div>` : ''}
          <h2>${escape(e.title)}</h2>
          ${e.category ? `<span class="cat-tag">${escape(e.category)}</span>` : ''}
          ${featured && typeof e.longDescription === 'string' && e.longDescription.trim() ? `<p class="feat-desc">${escape(e.longDescription.trim().slice(0, 400))}</p>` : ''}
          ${featured ? `<span class="feat-cta">${e.comingSoon ? 'Saiba mais' : 'Ver as fotos'} <span aria-hidden="true">→</span></span>` : ''}
        </div>
      </a>`;
  };

  // Um único fixado leva o card "super destaque" (largura cheia). Com mais de
  // um, nenhum vira hero — todos entram no grid normal, só que primeiro e com
  // a etiqueta "Em destaque" (senão vários heroes empilhados dominam a página).
  const singlePinned = pinned.length === 1;

  // O LCP da home é a primeira CAPA da ordem de renderização — não o primeiro
  // card. Um evento sem foto abre com o ícone de câmera, que não pinta nada
  // grande; a prioridade tem que pular para o primeiro que tem foto de verdade,
  // senão gastamos `fetchpriority` num SVG e o LCP continua atrás de um `lazy`.
  const lcpCard = [...pinned, ...rest].find(e => capaDoCartao(e) && safeUrl(capaDoCartao(e))) || null;

  const pinnedHTML = pinned.map(e => cardHTML(e, { featured: singlePinned, pinned: true, priority: e === lcpCard })).join('');

  // Remaining cards, grouped by year. Cards beyond INITIAL start hidden, and a
  // year heading starts hidden when its first card is already beyond INITIAL.
  let idx = 0;
  let lastYear = null;
  const restNodes = [];
  for (const e of rest) {
    const y = yearOf(e);
    if (y !== lastYear) {
      lastYear = y;
      const headHidden = idx >= INITIAL;
      // Sem ano utilizável (#196) o grupo ganha um rótulo em vez de "1970".
      restNodes.push(`<h2 class="year-head${headHidden ? ' hidden' : ''}" data-year-head="${escape(y)}">${y ? escape(y) : 'Sem data'}</h2>`);
    }
    restNodes.push(cardHTML(e, { hidden: idx >= INITIAL, year: y, priority: e === lcpCard }));
    idx++;
  }

  const cards = visible.length === 0
    ? `<p class="empty">Em breve…</p>`
    : pinnedHTML + restNodes.join('');

  const presentCats = [...new Set(visible.map(e => e.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const showControls = visible.length > 0;
  const chipsHTML = presentCats.length > 0
    ? `<div class="chips" id="chips" role="group" aria-label="Filtrar por categoria">
        <button class="chip active" data-cat="all">Todos</button>
        ${presentCats.map(c => `<button class="chip" data-cat="${escape(c.toLowerCase())}">${escape(c)}</button>`).join('')}
      </div>`
    : '';
  const controlsHTML = showControls
    ? `<div class="controls-wrap">
        <div class="controls" role="search">
          <input type="search" id="search" class="search-input" placeholder="Buscar" aria-label="Buscar projetos" autocomplete="off">
          ${presentCats.length > 0 ? `<button type="button" id="filters-btn" class="filters-btn" aria-expanded="false"><span class="filters-label">Filtros</span>${iconChevron()}</button>` : ''}
        </div>
        ${presentCats.length > 0 ? `<div class="chips-wrap" id="chips-wrap">${chipsHTML}</div>` : ''}
        <div class="filter-status" id="filter-status">
          <span id="result-count"></span>
          <button type="button" id="clear-filters" class="clear-filters">Limpar filtros</button>
        </div>
      </div>`
    : '';

  // Capa do cartão de link: a primeira foto de projeto já entregue — a de um
  // "em breve" é a versão borrada, que como miniatura de compartilhamento não
  // diz nada.
  const doCartao = visible.find(ev => capaDoCartao(ev) && !ev.comingSoon);
  const ogImage = capaDoCartaoDeLink(doCartao || {}, capaDoCartao(doCartao || {}), doCartao && assinaturas.get(doCartao.slug), SITE_URL);

  // O cartão da home mostra o tamanho e o alcance do acervo em vez de repetir
  // o título: quantos projetos, de que tipo e de que período.
  const ogYears = [...new Set(visible.map(yearOf).filter(Boolean))].sort();
  const ogPeriod = ogYears.length > 1 ? `${ogYears[0]}–${ogYears[ogYears.length - 1]}` : (ogYears[0] || '');
  // É também o resumo que o Google mostra: frase com o nome primeiro, os
  // números depois. Os nomes das categorias ficam de fora (são rótulos
  // internos, como "Escola - eventos").
  const ogNumeros = [
    visible.length > 0 ? `${visible.length} ${visible.length === 1 ? 'projeto' : 'projetos'}` : '',
    ogPeriod ? `de ${ogPeriod.replace('–', ' a ')}` : '',
  ].filter(Boolean).join(' ');
  const ogDescription = previewDescription([], `Fotos de Luca Ferriani Chala (@lucafchala): formaturas, eventos da escola, aniversários e viagens, com galerias para ver e baixar.${ogNumeros ? ` ${ogNumeros}.` : ''}`);

  const ldItems = visible.slice(0, 12).map((e, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    url: `${SITE_URL}/${e.slug}`,
    name: e.title,
  }));
  // O nome do site no Google sai do WebSite da raiz do domínio, e de nenhuma
  // outra página; o domínio entra como segunda opção.
  const ldSite = {
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: ['Fotos de Luca F. Chala', new URL(SITE_URL).hostname],
    url: `${SITE_URL}/`,
    inLanguage: 'pt-BR',
    publisher: PERSON_LD_COMPLETO,
  };
  const ldAcervo = {
    '@type': 'CollectionPage',
    name: SITE_TITLE,
    url: `${SITE_URL}/`,
    inLanguage: 'pt-BR',
    author: PERSON_LD,
    mainEntity: { '@type': 'ItemList', numberOfItems: ldItems.length, itemListElement: ldItems },
  };
  const jsonLd = jsonParaScript({ '@context': 'https://schema.org', '@graph': visible.length > 0 ? [ldSite, ldAcervo] : [ldSite] });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#0a0a0a">
  <title>${SITE_TITLE}</title>
  <meta name="robots" content="max-image-preview:large">
  <link rel="canonical" href="${SITE_URL}/">
  ${socialMetaHTML({
    title: SITE_TITLE,
    description: ogDescription,
    url: `${SITE_URL}/`,
    image: ogImage.url,
    imageAlt: 'Galeria de fotos de Luca F. Chala',
    imageWidth: ogImage.width,
    imageHeight: ogImage.height,
  })}
  <script type="application/ld+json" nonce="${nonce}">${jsonLd}</script>
  ${fontPreloadHTML()}
  ${photoPreconnectHTML()}
  <style>
    ${destaque ? DESTAQUE_CSS : ''}
    ${fontFaceCSS()}
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    :root{
      --bg-page:#0a0a0a;--bg-card:#111;--bg-card-border:#1c1c1c;--bg-input:#111;--bg-wrap:#0a0a0a;
      --text:#f0ebe5;--text-2:#c8c0b8;--text-muted:#999999;--text-dim:#8c8c8c;--text-ph:#808080;
      --border-dim:#1a1a1a;--footer-link:#888;--accent:#c0a060;--accent-hover:#d4b070;
      --bg-destaque:#27221a;--destaque-texto:#c0a060;
      --cta-bg:#c0a060;--cta-text:#0a0a0a;
      --shimmer-a:#181818;--shimmer-b:#222;--thumb-bg:#1a1816;--ease:cubic-bezier(.22,1,.36,1);
    }
    @media (prefers-color-scheme: light) {
      :root{
        --bg-page:#f0ece8;--bg-card:#fff;--bg-card-border:#ddd9d4;--bg-input:#fff;--bg-wrap:#f0ece8;
        --text:#1a1715;--text-2:#4a4744;--text-muted:#6b6460;--text-dim:#66605b;--text-ph:#6b6560;
        --border-dim:#ddd9d4;--footer-link:#6b6460;--accent:#8a6428;--accent-hover:#a67d38;
        --bg-destaque:#f7ebd0;--destaque-texto:#6e4e1c;
        --cta-bg:#8a6428;--cta-text:#faf7f3;
        --shimmer-a:#ececec;--shimmer-b:#f5f5f5;--thumb-bg:#e8e2da;
      }
    }
    body{font-family:'Inter',sans-serif;background:var(--bg-page);color:var(--text);min-height:100vh}
    :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
    header{padding:2.5rem 1.5rem 1.5rem;text-align:center;position:relative}
    .agenda-selo{display:inline-block;margin:1rem 0 0;padding:.25rem .75rem;border:1px solid var(--bg-card-border);border-radius:999px;color:var(--text-muted);font-size:.8125rem;letter-spacing:0}
    .logo{font-size:1.125rem;font-weight:500;letter-spacing:0;line-height:1.2;color:var(--text-2)}
    .logo strong{font-weight:inherit;color:var(--text)}
    main{max-width:1280px;margin:0 auto;padding:.5rem 1rem 5rem}
    /* Sai da tela ao rolar pra baixo (toggle no script). Com transform, e não
       com max-height: encolher a barra mudava a altura da página, e no fim dela
       a rolagem voltava sozinha e reabria a barra, sem parar. O foco pelo
       teclado traz a barra de volta. */
    .controls-wrap{position:sticky;top:0;z-index:10;background:var(--bg-wrap);padding:.75rem 0 0;transition:transform .25s ease}
    .controls-wrap.controls-collapsed:not(:focus-within){transform:translateY(-100%)}
    .controls{display:flex;flex-direction:row;align-items:center;gap:.75rem;padding-bottom:.75rem}
    .search-input{flex:1;min-width:0;max-width:340px;min-height:44px;background:var(--bg-input);border:1px solid var(--bg-card-border);color:var(--text);padding:.5rem 1rem;border-radius:10px;font-family:inherit;font-size:1rem;outline:none;transition:border-color .16s var(--ease);-webkit-appearance:none}
    .search-input::placeholder{color:var(--text-ph)}
    .search-input:focus{border-color:var(--accent)}
    /* o "outline:none" acima vencia o :focus-visible global: o anel volta, igual ao do site */
    .search-input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .filters-btn{flex-shrink:0;display:inline-flex;align-items:center;gap:.5rem;min-height:44px;background:var(--bg-card);border:1px solid var(--bg-card-border);color:var(--text-muted);padding:0 1rem;border-radius:10px;font-size:.875rem;font-weight:500;letter-spacing:0;cursor:pointer;transition:border-color .16s var(--ease),color .16s var(--ease);white-space:nowrap;font-family:inherit}
    .filters-chev{flex-shrink:0;transition:transform .2s var(--ease)}
    .filters-btn[aria-expanded="true"] .filters-chev{transform:rotate(180deg)}
    .filters-btn:hover{border-color:var(--text-dim);color:var(--text-2)}
    .filters-btn.active{border-color:var(--accent);color:var(--accent)}
    .chips-wrap{display:none;padding-bottom:.5rem}
    .chips-wrap.open{display:block}
    .chips{display:flex;gap:.5rem;flex-wrap:wrap}
    .chip{display:inline-flex;align-items:center;min-height:44px;background:var(--bg-card);border:1px solid var(--bg-card-border);color:var(--text-muted);padding:0 1rem;border-radius:999px;font-family:inherit;font-size:.875rem;font-weight:500;letter-spacing:0;cursor:pointer;transition:border-color .16s var(--ease),color .16s var(--ease),background .16s var(--ease)}
    .chip:hover{border-color:var(--text-dim);color:var(--text-2)}
    .chip.active{border-color:var(--accent);color:var(--accent);background:rgba(192,160,96,.08)}
    .filter-status{display:none;align-items:center;gap:.75rem;padding:0 0 .5rem;font-size:.875rem;color:var(--text-muted)}
    .filter-status.show{display:flex}
    .result-count{flex:1}
    .clear-filters{background:none;border:none;color:var(--accent);font-size:.875rem;font-family:inherit;cursor:pointer;padding:0 .25rem;min-height:44px;text-decoration:underline;text-underline-offset:3px}
    .clear-filters:hover{color:var(--accent-hover)}
    .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:1rem;margin-top:1rem}
    @media(min-width:560px){.grid{grid-template-columns:repeat(3,1fr);gap:1.25rem}}
    @media(min-width:900px){.grid{grid-template-columns:repeat(4,1fr);gap:1.5rem}}
    .year-head{grid-column:1/-1;font-size:.875rem;font-weight:500;letter-spacing:0;font-variant-numeric:tabular-nums;color:var(--text-muted);padding:1.5rem 0 .5rem;border-bottom:1px solid var(--border-dim);margin-bottom:.25rem}
    .card.hidden,.year-head.hidden{display:none}
    .card{display:block;text-decoration:none;color:inherit;border-radius:12px;overflow:hidden;background:var(--bg-card);border:1px solid var(--bg-card-border);transition:transform .2s var(--ease),border-color .16s var(--ease)}
    .card:hover{transform:translateY(-2px);border-color:var(--text-dim)}
    /* Em toque não existe hover: sem isto, tocar num card não devolve nada
       até a próxima página pintar. Composto, responde no mesmo quadro. */
    .card:active{transform:scale(.98)}
    /* Caixa de proporção fixa (grade uniforme, não masonry). object-fit:contain
       nunca corta a foto — o espaço sobrando vira barra na cor do card. */
    .thumb{overflow:hidden;background:var(--thumb-bg);position:relative;aspect-ratio:4/3;display:flex;align-items:center;justify-content:center}
    /* Esqueleto em TRÊS tempos, para não anunciar espera que ninguém sentiu:
       0-600ms   bloco chapado — a estrutura já está lá, sem movimento;
       600ms+    a varredura aparece (fade), sinalizando "isto está vindo";
       4s+       .slow acrescenta o rótulo, posto pelo script do <head>.
       A varredura anda em transform, não em background-position: só assim ela
       é composta pela GPU. Na versão anterior o Lighthouse acusava as .thumb
       em "Avoid non-composited animations", e cada quadro passava pelo
       Style & Layout do main thread. */
    .thumb.loading{background:var(--shimmer-a)}
    .thumb.loading::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 0,var(--shimmer-b) 50%,transparent 100%);transform:translateX(-100%);opacity:0;animation:shimmer-in .25s .6s forwards,shimmer 1.4s .6s infinite linear}
    @keyframes shimmer{to{transform:translateX(100%)}}
    @keyframes shimmer-in{to{opacity:1}}
    @media(prefers-reduced-motion:reduce){.thumb.loading::after{animation:none}.card:hover,.card:active,.card:hover .thumb img{transform:none}.filters-chev{transition:none}}
    /* z-index:1 põe o rótulo acima da varredura (::after, z-index auto) e
       abaixo das etiquetas de canto, que já usam 2. */
    .thumb.loading.slow::before{content:"carregando…";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1;font-size:.75rem;font-weight:500;letter-spacing:0;color:var(--text-dim)}
    /* Foto que não veio mostra o MESMO ícone do card sem capa. Antes daqui ela
       virava um retângulo vazio: quem não tem foto se explicava, quem perdeu a
       foto não. Em CSS, e não em marcação, para não pagar o SVG em todo card. */
    .thumb.failed::after{content:"";position:absolute;inset:0;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 24 24' fill='none' stroke='%23252525' stroke-width='1.25'%3E%3Crect x='3' y='5' width='18' height='15' rx='2'/%3E%3Ccircle cx='12' cy='12' r='4'/%3E%3Cpath d='M9 5l1.5-2h3L15 5'/%3E%3C/svg%3E") center no-repeat}
    .thumb.loading img{opacity:0}
    .soon-badge{position:absolute;top:.75rem;right:.75rem;background:rgba(10,10,10,.82);color:#f0ebe5;font-size:.75rem;font-weight:500;letter-spacing:0;line-height:1;padding:.375rem .5rem;border-radius:6px;z-index:2}
    /* Uma única regra de transition: opacity e transform em regras separadas
       faziam a segunda sobrescrever a primeira, e a foto aparecia de estalo. */
    /* O elemento picture é só um invólucro: sem carregar a caixa, o
       height:100% da imagem não teria contra o que resolver e o card
       esticaria. (Sem escrever a tag aqui: marcação dentro do style confunde
       tanto quem lê quanto os testes que varrem o HTML emitido.) */
    .thumb picture{display:block;width:100%;height:100%}
    .thumb img{width:100%;height:100%;object-fit:contain;display:block;transition:opacity .3s var(--ease),transform .4s var(--ease)}
    .card:hover .thumb img{transform:scale(1.03)}
    .thumb-ph{width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--text-dim)}
    .thumb-blur{width:100%;height:100%;object-fit:cover;filter:blur(8px);transform:scale(1.1);display:block}
    .thumb-soon-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#f0ebe5;filter:drop-shadow(0 1px 6px rgba(0,0,0,.45))}
    /* O relógio sozinho não sinalizava "clicável" — hover/foco pinta o ícone
       na cor de destaque e revela uma dica, pro card não parecer morto. */
    .card-soon .thumb-ph,.card-soon .thumb-soon-ov{transition:color .2s ease}
    .card-soon:hover .thumb-ph,.card-soon:hover .thumb-soon-ov,.card-soon:focus-visible .thumb-ph,.card-soon:focus-visible .thumb-soon-ov{color:var(--accent)}
    .soon-hint{position:absolute;bottom:.75rem;left:50%;transform:translate(-50%,4px);font-size:.75rem;font-weight:500;letter-spacing:0;color:#f0ebe5;background:rgba(10,10,10,.82);padding:.375rem .75rem;border-radius:999px;opacity:0;transition:opacity .2s var(--ease),transform .2s var(--ease);white-space:nowrap;pointer-events:none;z-index:2}
    .card-soon:hover .soon-hint,.card-soon:focus-visible .soon-hint{opacity:1;transform:translate(-50%,0)}
    .info{padding:1rem 1rem 1.25rem;display:flex;flex-direction:column;align-items:flex-start;gap:.5rem}
    .meta-line{display:flex;flex-direction:column;align-items:flex-start;gap:.125rem}
    .date{font-size:.8125rem;font-weight:400;letter-spacing:0;font-variant-numeric:tabular-nums;color:var(--text-dim)}
    .info h2{overflow-wrap:anywhere;font-size:1.0625rem;font-weight:500;margin:0;line-height:1.3}
    .cat-tag{display:inline-block;font-size:.8125rem;font-weight:400;letter-spacing:0;color:var(--text-muted)}
    .card-featured{grid-column:1/-1}
    .card-featured .thumb{aspect-ratio:3/2}
    /* Cartão fixado: sem selo sobre a foto. A marca vira texto discreto na linha
       de meta, abaixo da data. */
    /* Card em destaque: só o fundo de outra cor, sem borda (pedido do dono,
       19/11/2026: "só o card de outra cor, sem esse outline"). Cor própria
       (--bg-destaque) e não uma mistura com --bg-card: no tema claro a
       mistura dava o bege da página e o card sumia. No claro, "Em destaque"
       escurece (--destaque-texto) para manter 4,5:1 sobre o dourado. O texto
       fica: cor sozinha não diz nada a quem não a vê. */
    .card-destaque,.card-destaque:hover{border-color:transparent;background:var(--bg-destaque)}
    .card-destaque .featured-badge{color:var(--destaque-texto)}
    .featured-badge{font-size:.8125rem;font-weight:500;letter-spacing:0;color:var(--accent)}
    /* Embaixo, à esquerda: em cima o "Em destaque" (esquerda) e, em card
       estreito, qualquer canto de cima colide com ele. */
    .video-badge{position:absolute;bottom:.75rem;left:.75rem;display:inline-flex;align-items:center;gap:.375rem;background:rgba(10,10,10,.82);color:#f0ebe5;font-size:.75rem;font-weight:500;letter-spacing:0;line-height:1;padding:.375rem .5rem;border-radius:6px;z-index:2}
    .video-badge svg{width:10px;height:10px}
    /* Precisa de height definida (não só min-height): sem isso, height:100%
       da <img> não resolve, cai pra auto, e o card estica pra caber uma
       foto de retrato. */
    @media(min-width:900px){.card-featured{display:flex;flex-direction:row;height:420px}.card-featured .thumb{aspect-ratio:unset;width:60%;flex-shrink:0;height:100%}.card-featured .info{flex:1;padding:2.5rem 2.25rem;display:flex;flex-direction:column;justify-content:flex-end;gap:.75rem;overflow:hidden}.card-featured .info h2{font-size:clamp(2rem,3.2vw,2.75rem);line-height:1.08;font-weight:600;letter-spacing:-.01em;text-wrap:balance}.card-featured .meta-line{flex-direction:row-reverse;justify-content:space-between;width:100%;margin-bottom:auto}.card-featured .date{font-size:.9375rem}.card-featured .feat-desc{-webkit-line-clamp:4}}
    /* #384: o fundo desfocado do super destaque (ver cardHTML) e o painel. */
    .card-featured .thumb picture{position:relative;z-index:1;width:100%;height:100%;display:block}
    .card-featured .thumb picture:has(.thumb-fundo){position:absolute;inset:0;z-index:0}
    .card-featured .thumb img.thumb-fundo{object-fit:cover;filter:blur(28px) saturate(1.1) brightness(.8);transform:scale(1.15)}
    .card-featured:hover .thumb img.thumb-fundo{transform:scale(1.15)}
    .feat-desc{margin:0;font-size:.9375rem;line-height:1.55;color:var(--text-2);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .feat-cta{margin-top:.25rem;font-size:.9375rem;font-weight:500;color:var(--destaque-texto)}
    .feat-cta span{display:inline-block;transition:transform .2s var(--ease)}
    .card-featured:hover .feat-cta span{transform:translateX(3px)}
    @media(prefers-reduced-motion:reduce){.card-featured:hover .feat-cta span{transform:none}}
    .empty{text-align:center;color:var(--text-dim);padding:6rem 0;font-size:.9375rem;letter-spacing:0}
    .load-more{display:block;min-height:44px;margin:2.5rem auto 0;background:transparent;color:var(--text-2);border:1px solid var(--bg-card-border);border-radius:10px;padding:0 1.5rem;font-family:inherit;font-size:.9375rem;font-weight:500;letter-spacing:0;cursor:pointer;transition:border-color .16s var(--ease),color .16s var(--ease)}
    .load-more:hover{border-color:var(--text-dim);color:var(--text)}
    footer{text-align:center;padding:2rem 1rem 2.5rem;border-top:1px solid var(--border-dim);display:flex;flex-direction:column;align-items:center;gap:0}
    footer a{color:var(--footer-link);font-size:.8125rem;text-decoration:none;letter-spacing:0;transition:color .2s}
    footer > a{display:inline-flex;align-items:center;min-height:44px}
    footer a:hover{color:var(--text)}
    ${FOOTER_CSS}
    ${CAMPOS_CSS}
    .cookie-notice{position:fixed;left:1rem;right:1rem;bottom:5rem;max-width:520px;margin:0 auto;background:var(--bg-card);border:1px solid var(--bg-card-border);border-radius:12px;padding:.75rem 1rem;display:none;align-items:center;gap:1rem;font-size:.8125rem;color:var(--text-muted);line-height:1.5;z-index:80;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    /* 6.1.12: no celular o aviso encosta na borda de baixo, baixo e compacto.
       A 5rem do fundo (para não tapar o "Carregar mais") ele caía em cima do
       relógio do cartão do álbum em destaque, no meio da primeira tela. */
    @media(max-width:559px){.cookie-notice{left:0;right:0;bottom:0;max-width:none;border-radius:12px 12px 0 0;border-bottom:0;padding:.5rem .75rem calc(.5rem + env(safe-area-inset-bottom,0px));gap:.75rem;font-size:.75rem;line-height:1.4}}
    @media(min-width:560px){.cookie-notice{bottom:1rem}}
    /* No desktop o aviso encosta no canto de baixo e deixa o centro livre. */
    @media(min-width:900px){.cookie-notice{left:auto;right:1rem;margin:0;max-width:440px}}
    .cookie-notice.show{display:flex}
    .cookie-notice a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
    .cookie-notice a:hover{text-decoration:underline}
    .cookie-notice button{flex-shrink:0;min-height:44px;background:var(--cta-bg);color:var(--cta-text);border:1px solid transparent;padding:0 1rem;border-radius:8px;font-size:.8125rem;font-weight:500;cursor:pointer;transition:background-color .16s var(--ease)}
    .cookie-notice button:hover{background:color-mix(in srgb,var(--cta-bg) 88%,var(--text))}
  </style>
  <!-- A capa só aparece quando o script tira a classe "loading" (é ele que sabe
       que a foto assentou). Sem JS ninguém tira, e a galeria inteira ficava
       invisível — um esqueleto que nunca vira conteúdo. Estas três regras
       devolvem a página a quem bloqueia script: sem varredura, sem rótulo, e a
       foto visível desde o começo. -->
  <noscript><style>
    .thumb.loading{background:var(--bg-card)}
    .thumb.loading::after{display:none}
    .thumb.loading img{opacity:1}
  </style></noscript>
  ${perfBootScript('gallery', !!analyticsToken, nonce)}
  <!-- Prefetch no hover (~200ms) ou no pointerdown, não na carga: só gasta com
       o link que o visitante já demonstrou querer. "prefetch", nunca
       "prerender" — prerender EXECUTA o JS da página, e dispararia o beacon de
       performance e o da Cloudflare por uma visita que talvez não aconteça.
       Do lado do servidor, handleEventPage() ignora "Sec-Purpose: prefetch"
       na contagem, senão a métrica passaria a contar hover. -->
  <script type="speculationrules" nonce="${escape(nonce)}">
    {"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/dashboard*"}},{"not":{"href_matches":"/api/*"}}]},"eagerness":"moderate"}]}
  </script>
</head>
<body>
  ${faixaDestaqueHTML(destaque)}
  <header>
    <div class="logo">fotos · <strong>Luca F. Chala</strong></div>
    ${agenda ? `<p class="agenda-selo">${escape(agenda)}</p>` : ''}
  </header>
  <main>
    <h1 class="sr-only">Galeria de fotos de Luca F. Chala</h1>
    ${cartaoDestaqueHTML(destaque, destaque && assinaturas.get(destaque.slug))}
    ${controlsHTML}
    <div class="grid">${cards}</div>
    <p class="empty" id="no-results" style="display:none">Nenhum projeto com essa busca. Confira a grafia ou toque em “Limpar filtros”.</p>
    ${rest.length > INITIAL ? `<button id="load-more" class="load-more">Carregar mais</button>` : ''}
  </main>
  <footer>
    <a href="https://instagram.com/lucafchala" target="_blank" rel="noopener">@lucafchala</a>
    ${footerLegalLinksHTML()}
  </footer>

  ${contagemDestaqueHTML(destaque, nonce)}
  <aside class="cookie-notice" id="cookie-notice" aria-label="Aviso de cookies">
    <span>Usamos cookies essenciais e medição anônima de acesso. <a href="/privacidade">Saiba mais</a>.</span>
    <button id="cookie-ok" type="button">Entendi</button>
  </aside>

  <script nonce="${nonce}">
    // Daqui até o fecha-script tudo vive dentro de um template literal: uma
    // crase solta, em comentário ou string, encerra a string e quebra o módulo.
    (function(){
      var BATCH = ${INITIAL};
      var shown = BATCH;
      var activeCat = 'all';
      var allCards = [].slice.call(document.querySelectorAll('.card'));
      var batchCards = allCards.filter(function(c){ return c.hasAttribute('data-card'); });
      var searchEl = document.getElementById('search');
      var loadMoreBtn = document.getElementById('load-more');
      var noResults = document.getElementById('no-results');
      var chips = document.getElementById('chips');
      var chipsWrap = document.getElementById('chips-wrap');
      var filtersBtn = document.getElementById('filters-btn');
      var filterStatus = document.getElementById('filter-status');
      var resultCount = document.getElementById('result-count');
      var clearFiltersBtn = document.getElementById('clear-filters');

      function updateFiltersBtn() {
        if (!filtersBtn) return;
        var active = activeCat !== 'all';
        filtersBtn.classList.toggle('active', active);
        var fl = filtersBtn.querySelector('.filters-label'); if (fl) fl.textContent = active ? 'Filtros · 1' : 'Filtros';
        filtersBtn.setAttribute('aria-expanded', chipsWrap && chipsWrap.classList.contains('open') ? 'true' : 'false');
      }
      if (filtersBtn) filtersBtn.addEventListener('click', function() {
        if (chipsWrap) chipsWrap.classList.toggle('open');
        updateFiltersBtn();
      });

      function isFiltering(){
        return (searchEl && searchEl.value.trim() !== '') || activeCat !== 'all';
      }
      // "aniversario" acha "Aniversário".
      function semAcento(s){ return String(s || '').normalize('NFD').replace(/\\p{M}/gu, ''); }
      function textoDe(card){ return card.getAttribute('data-title') + ' ' + card.getAttribute('data-cat'); }
      // A busca que perdoa erro (src/navegador/busca.js) vem quando alguém toca no campo;
      // enquanto não chega, vale só o texto igual.
      var busca = null, buscaPedida = false, achados = null;
      function trazBusca(){
        if (buscaPedida) return;
        buscaPedida = true;
        var s = document.createElement('script');
        s.src = '${SCRIPTS.busca.path}';
        s.onload = function(){ busca = /** @type {any} */ (window).fotosBusca(allCards.map(textoDe)); if (isFiltering()) apply(); };
        s.onerror = function(){ buscaPedida = false; s.remove(); };
        document.head.appendChild(s);
      }
      function matches(card, q, i){
        if (activeCat !== 'all' && card.getAttribute('data-cat') !== activeCat) return false;
        if (!q) return true;
        return achados ? achados.achou[i] : semAcento(textoDe(card)).toLowerCase().indexOf(semAcento(q)) !== -1;
      }
      function syncHeadings(){
        var heads = document.querySelectorAll('[data-year-head]');
        for (var i = 0; i < heads.length; i++){
          var y = heads[i].getAttribute('data-year-head');
          var any = batchCards.some(function(c){ return c.getAttribute('data-year') === y && !c.classList.contains('hidden'); });
          heads[i].classList.toggle('hidden', !any);
        }
      }
      function apply(){
        var _t0 = performance.now();
        var q = searchEl ? searchEl.value.trim().toLowerCase() : '';
        var filtering = isFiltering();
        var idx = 0, matchCount = 0;
        achados = q && busca ? busca(q) : null;
        for (var i = 0; i < allCards.length; i++){
          var card = allCards[i], show;
          if (filtering){
            show = matches(card, q, i);
          } else if (card.hasAttribute('data-card')){
            show = idx < shown; idx++;
          } else {
            show = true;
          }
          card.classList.toggle('hidden', !show);
          if (show) matchCount++;
        }
        if (noResults) noResults.style.display = (filtering && matchCount === 0) ? '' : 'none';
        if (loadMoreBtn) loadMoreBtn.style.display = (!filtering && shown < batchCards.length) ? '' : 'none';
        if (filterStatus) {
          filterStatus.classList.toggle('show', filtering);
          if (filtering && resultCount) {
            var s = matchCount !== 1 ? 's' : '';
            resultCount.textContent = matchCount + ' projeto' + s + (achados && achados.parecido ? ' parecido' : ' encontrado') + s;
          }
        }
        syncHeadings();
        // Pior caso da sessão: é o filtro lento que o usuário sente, não a média.
        if (window.perfMark) {
          var _d = Math.round(performance.now() - _t0);
          var _p = window.__perf;
          if (_p && (_p.marks.filterMs === null || _d > _p.marks.filterMs)) window.perfMark('filterMs', _d);
        }
        syncURL();
      }

      // Reflects q/cat into the URL (no reload) so Back navigation lands on
      // a URL that already encodes filter state — read back by restore below.
      function syncURL() {
        try {
          var p = new URLSearchParams();
          var q = searchEl ? searchEl.value.trim() : '';
          if (q) p.set('q', q);
          if (activeCat !== 'all') p.set('cat', activeCat);
          var qs = p.toString();
          history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
        } catch(_) {}
      }

      if (searchEl) searchEl.addEventListener('focus', trazBusca);
      if (searchEl) searchEl.addEventListener('input', function(){ trazBusca(); shown = BATCH; apply(); });
      if (chips) chips.addEventListener('click', function(ev){
        var chip = ev.target.closest('[data-cat]');
        if (!chip) return;
        activeCat = chip.getAttribute('data-cat');
        var all = chips.querySelectorAll('.chip');
        for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i] === chip);
        shown = BATCH; apply(); updateFiltersBtn();
      });
      if (loadMoreBtn) loadMoreBtn.addEventListener('click', function(){ shown += BATCH; apply(); });
      // Carrega mais sozinho ao chegar perto do fim da lista (v4.5.0): quando o
      // botão "Carregar mais" fica a 600 px da tela, ele é "clicado". O botão
      // continua lá para quem navega pelo teclado e para navegador sem
      // IntersectionObserver. Escondido (busca ou filtro ativo, ou tudo já à
      // mostra), o observador não dispara: elemento com display:none não cruza.
      if (loadMoreBtn && 'IntersectionObserver' in window) {
        var autoMais = new IntersectionObserver(function(entradas){
          for (var i = 0; i < entradas.length; i++) {
            if (!entradas[i].isIntersecting || isFiltering() || shown >= batchCards.length) continue;
            shown += BATCH; apply();
            // Ainda visível depois de carregar (tela alta, poucos cards): o
            // observador não avisa de novo sem mudança, então reobserva.
            autoMais.unobserve(loadMoreBtn);
            if (shown < batchCards.length) autoMais.observe(loadMoreBtn);
          }
        }, { rootMargin: '0px 0px 600px 0px' });
        autoMais.observe(loadMoreBtn);
      }
      if (clearFiltersBtn) clearFiltersBtn.addEventListener('click', function(){
        if (searchEl) searchEl.value = '';
        activeCat = 'all';
        if (chips) {
          var all = chips.querySelectorAll('.chip');
          for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i].getAttribute('data-cat') === 'all');
        }
        if (chipsWrap) chipsWrap.classList.remove('open');
        shown = BATCH; apply(); updateFiltersBtn();
      });

      // Restore q/cat from the URL (syncURL wrote it before navigating away)
      // and shown/scroll from sessionStorage, so Back lands where you left off.
      var GSTATE_KEY = 'fotos:gallery_state';
      var savedY = null;
      try {
        var qp = new URLSearchParams(location.search);
        var qVal = qp.get('q'), catVal = qp.get('cat');
        if (qVal && searchEl) { searchEl.value = qVal; trazBusca(); }
        if (catVal && chips) {
          var chipEls = chips.querySelectorAll('.chip'), found = null;
          for (var ci = 0; ci < chipEls.length; ci++) {
            if (chipEls[ci].getAttribute('data-cat') === catVal) found = chipEls[ci];
          }
          if (found) {
            activeCat = catVal;
            for (var cj = 0; cj < chipEls.length; cj++) chipEls[cj].classList.toggle('active', chipEls[cj] === found);
            if (chipsWrap) chipsWrap.classList.add('open');
          }
        }
      } catch(_) {}
      try {
        var raw = sessionStorage.getItem(GSTATE_KEY);
        if (raw) {
          var saved = JSON.parse(raw);
          if (saved && typeof saved.n === 'number' && saved.n > shown) shown = saved.n;
          if (saved && typeof saved.y === 'number') savedY = saved.y;
        }
      } catch(_) {}
      // ?year=AAAA vem da trilha da página de projeto (breadcrumb e JSON-LD).
      // Sem isto o link largava o visitante no topo da home, como se o ano
      // não existisse. Revela os cartões até o último daquele ano e rola até
      // o título dele; ano sem projeto na galeria cai no comportamento normal.
      var yearHead = null;
      try {
        var yearVal = new URLSearchParams(location.search).get('year');
        if (yearVal && /^\\d{4}$/.test(yearVal)) {
          var ultimoDoAno = -1;
          for (var yi = 0; yi < batchCards.length; yi++) {
            if (batchCards[yi].getAttribute('data-year') === yearVal) ultimoDoAno = yi;
          }
          if (ultimoDoAno >= 0) {
            if (ultimoDoAno + 1 > shown) shown = ultimoDoAno + 1;
            yearHead = document.querySelector('[data-year-head="' + yearVal + '"]');
            savedY = null;
          }
        }
      } catch(_) {}
      updateFiltersBtn();
      apply();
      if (savedY !== null) {
        requestAnimationFrame(function(){ requestAnimationFrame(function(){ scrollTo(0, savedY); }); });
      } else if (yearHead) {
        requestAnimationFrame(function(){ yearHead.scrollIntoView({ block: 'start' }); });
      }

      function saveGalleryState() {
        try { sessionStorage.setItem(GSTATE_KEY, JSON.stringify({ n: shown, y: scrollY || document.documentElement.scrollTop })); } catch(_) {}
      }
      addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') saveGalleryState(); });
      addEventListener('pagehide', saveGalleryState);
      try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch(_) {}

      // Cookie / analytics notice (essential cookies + anonymous measurement)
      try {
        if (!localStorage.getItem('fotos:cookie_notice')) {
          var cn = document.getElementById('cookie-notice');
          if (cn) cn.classList.add('show');
        }
      } catch(_) {}
      var ck = document.getElementById('cookie-ok');
      if (ck) ck.addEventListener('click', function(){
        try { localStorage.setItem('fotos:cookie_notice', '1'); } catch(_) {}
        var cn = document.getElementById('cookie-notice');
        if (cn) cn.classList.remove('show');
      });

      // Esconde a busca ao rolar pra baixo (volta ao rolar pra cima). Só quando
      // ela já está grudada no topo: antes disso sobraria um vão no lugar dela.
      // Não esconde com filtro ativo ou busca focada, pra não sumir
      // "N resultados"/"Limpar filtros" no meio do uso.
      var controlsWrap = document.querySelector('.controls-wrap');
      if (controlsWrap) {
        var lastScrollY = window.scrollY || document.documentElement.scrollTop;
        var controlsTicking = false;
        var grudada = function() {
          var antes = controlsWrap.previousElementSibling;
          return (antes ? antes.getBoundingClientRect().bottom : controlsWrap.parentElement.getBoundingClientRect().top) < 0;
        };
        var onControlsScroll = function() {
          var y = window.scrollY || document.documentElement.scrollTop;
          var delta = y - lastScrollY;
          if (!grudada()) {
            controlsWrap.classList.remove('controls-collapsed');
          } else if (!isFiltering() && document.activeElement !== searchEl) {
            if (delta > 4) controlsWrap.classList.add('controls-collapsed');
            else if (delta < -4) controlsWrap.classList.remove('controls-collapsed');
          }
          lastScrollY = y;
          controlsTicking = false;
        };
        addEventListener('scroll', function(){
          if (!controlsTicking) { controlsTicking = true; requestAnimationFrame(onControlsScroll); }
        }, { passive: true });
      }
    })();
  </script>
  ${analyticsBeaconHTML(analyticsToken, nonce)}
</body>
</html>`;
}

function iconCamera() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="12" cy="12" r="4"/><path d="M9 5l1.5-2h3L15 5"/></svg>`;
}

function iconChevron() {
  return `<svg class="filters-chev" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;
}

function iconClock() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
}
