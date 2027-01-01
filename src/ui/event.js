// A página de um projeto (/<slug>): capa, o portão do Drive, pedido de remoção.

import { escape, jsonParaScript, FOOTER_CSS, CAMPOS_CSS, footerLegalLinksHTML, igCreditButtonHTML, fontPreloadHTML, fontFaceCSS, photoPreconnectHTML, analyticsBeaconHTML } from '../html.js';
import { PERSON_LD, socialMetaHTML, previewDescription, OG_IMAGE_W, OG_IMAGE_H } from '../cartao.js';
import { formatDatePT, formatDateCurta, hojeEmSaoPaulo } from '../datas.js';
import { youtubeMaisFrom, tagsTopoFrom, safeUrl } from '../urls.js';
import { ACCESS_DECLARATIONS, isRestrictedAccess, NOME_CONSENTIMENTO_MIN } from '../termos.js';
import { perfBootScript } from '../perf-pagina.js';
import { faixaDestaqueHTML, contagemDestaqueHTML, DESTAQUE_CSS } from './destaque.js';
import { honeypotFieldHTML, HONEYPOT_CSS } from '../security.js';
import { TURNSTILE_SITE_KEY, PEDIDO_PRAZO_DIAS } from '../config.js';
import { MOTIVOS_HTML } from './motivos-remocao.js';
import { SUBIDA_JS, PIXELS_JS } from './subida.js';
import { pastaDoDrive, idDaCapa, comCapasVisiveis, projetoDoAutorPadrao } from '../drive.js';
import { capaDoSite, capaDoSiteSrcset, capaDoCartaoDeLink } from '../foto-rota.js';

// Larguras das fotos do carrossel/hero, da menor para a maior. A última é a
// que o servidor emite no src (e o fallback de quem não entende srcset); o
// script da página troca o sufixo da maior pela largura da tela.
const PHOTO_WIDTHS = [800, 1200, 1600];
// Acima da de abertura: a foto parada sobe para a que cobre a tela, e a ampliada, para
// a que cobre a foto ampliada (src/ui/subida.js).
const PHOTO_MAIORES = [2048, 2560, 3200, 4096, 5120, 6400];

const SITE_URL = 'https://fotos.lucafchala.com';

/**
 * Proporção da caixa da capa (#254), a partir de `capasProporcao` (medido no
 * Drive quando o dono salva). Foto única: a dela. Carrossel: a mediana — a
 * caixa continua FIXA entre um slide e outro (a troca de foto não pode mexer
 * na altura da página), só que no tamanho da maioria das capas daquele
 * evento, não num 3:2 que ninguém escolheu. Qualquer capa sem medida → null,
 * e o CSS fica no 3:2 de sempre.
 * @param {import('../tipos.js').Evento} event
 * @param {string[]} photos
 * @returns {number | null}
 */
export function proporcaoDaCapa(event, photos) {
  const mapa = event && typeof event.capasProporcao === 'object' && event.capasProporcao ? event.capasProporcao : null;
  if (!mapa || !photos.length) return null;
  const rs = [];
  for (const u of photos) {
    const r = mapa[idDaCapa(u)];
    if (typeof r !== 'number' || !Number.isFinite(r) || r < 0.2 || r > 5) return null;
    rs.push(r);
  }
  rs.sort((a, b) => a - b);
  const meio = rs.length >> 1;
  const r = rs.length % 2 ? rs[meio] : (rs[meio - 1] + rs[meio]) / 2;
  return Math.round(r * 1000) / 1000;
}

/**
 * @param {import('../tipos.js').Evento} registro
 * @param {number|string} year
 * @param {string|null} analyticsToken
 * @param {string} [nonce]
 * @param {string} [driveNonce]
 * @param {string} [removalFormToken]
 * @param {import('../tipos.js').Evento | null} [destaque] o álbum em destaque máximo (faixa no topo)
 * @param {((id: string) => string) | null} [assinaCapa] de `assinadorDeCapas`; sem ele, as capas saem do lh3
 */
export function eventHTML(registro, year, analyticsToken, nonce = '', driveNonce = '', removalFormToken = '', destaque = null, assinaCapa = null) {
  // Foto oculta não aparece nem de capa (6.13.1).
  const event = comCapasVisiveis(registro);
  // Category-specific self-declaration required at the gateway, on top of the Terms
  // acceptance. Empty for 'public' (and any legacy event without accessType).
  const declaration = /** @type {Record<string, string>} */ (ACCESS_DECLARATIONS)[event.accessType] || '';

  // "Em breve" sem data = evento futuro ainda sem data marcada, então cai no
  // caso "fotos não ficaram prontas" — não dá pra dizer "adiantando" sem data.
  // Comparação de texto contra o "hoje" de São Paulo (#192): `new Date(date)`
  // lê AAAA-MM-DD como meia-noite UTC, que é 21:00 da véspera em São Paulo —
  // na noite anterior a página já pedia desculpas pela demora. No próprio dia
  // do evento as fotos também não existem, então hoje ainda é "adiantando".
  const eventIsFuture = typeof event.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.date)
    && event.date >= hojeEmSaoPaulo();
  // safeUrl aplicado aqui na origem, não na interpolação: photos.length decide
  // o layout (bolinhas, contador "1/N") e displayPhotos fornece as URLs —
  // filtrar só a segunda faria as duas divergirem em tamanho. escape() fecha o
  // atributo mas não mata o esquema (javascript:), daí o par escape(safeUrl(x))
  // — vale também para photosJSON, que o lightbox usa sem parsing de HTML.
  const photos = (Array.isArray(event.photos) && event.photos.length > 0)
    ? event.photos.map(safeUrl).filter(Boolean)
    : (safeUrl(event.thumbnailUrl) ? [safeUrl(event.thumbnailUrl)] : []);

  // Teasers, not downloads — request right-sized Drive thumbnails so the page loads fast.
  const displayPhotos = photos.map(/** @param {string} u */ u => capaDoSite(event, u, PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1], { assina: assinaCapa }));

  // A 1ª foto sai com srcset: o browser escolhe a largura pela tela ANTES de
  // qualquer JS rodar. As seguintes são escolhidas pelo carrossel (fotoUrl, no
  // script abaixo) com a mesma escada — num Wi-Fi de evento, centenas de
  // celulares baixando 1600 px cada um é o que satura o link do local.
  const proporcao = proporcaoDaCapa(event, photos);
  const firstSrcset = photos.length ? capaDoSiteSrcset(event, photos[0], PHOTO_WIDTHS, { assina: assinaCapa }) : '';
  const firstSrcsetAttr = firstSrcset ? ` srcset="${escape(firstSrcset)}" sizes="100vw"` : '';
  // WebP (~30% menor que o JPEG na mesma largura) para todo navegador que o
  // decodifica — Chrome/Android e Safari/iOS 14+ igualmente; quem não decodifica
  // pula o <source> e fica no JPEG. O <picture> tem display:contents (CSS),
  // então o layout do hero/carrossel continua vendo só a <img>.
  const firstWebp = photos.length ? capaDoSiteSrcset(event, photos[0], PHOTO_WIDTHS, { webp: true, assina: assinaCapa }) : '';
  /** @param {string} img */
  const comWebp = img => firstWebp
    ? `<picture><source type="image/webp" srcset="${escape(firstWebp)}" sizes="100vw">${img}</picture>`
    : img;

  const photosJSON  = jsonParaScript(displayPhotos);
  // Texto alternativo por foto (opcional); a que não tem usa o título do projeto.
  const altsDoEvento = Array.isArray(event.photoAlts) ? event.photoAlts : [];
  const altDe = /** @param {number} i */ i => String(altsDoEvento[i] || '').trim() || String(event.title || '');
  // Vale no lugar do alt para o leitor de tela: a descrição vai junto.
  const rotuloAmpliar = `Ampliar foto: ${altDe(0)}`;
  const altsJSON = jsonParaScript(displayPhotos.map((_, i) => altDe(i)));
  const slugJSON    = jsonParaScript(event.slug || '');
  // Imagem do cartão de link. O PNG de "em breve" tem exatamente OG_IMAGE_W ×
  // OG_IMAGE_H (ver handleComingSoonOgImage), então nos dois caminhos as
  // dimensões são conhecidas e o WhatsApp monta o cartão grande.
  const ogImage = event.comingSoon
    ? { url: `${SITE_URL}/og-coming-soon.png`, width: OG_IMAGE_W, height: OG_IMAGE_H }
    : capaDoCartaoDeLink(event, photos[0], assinaCapa, SITE_URL);

  // Fatos que abrem a descrição do cartão, na ordem em que importam a quem
  // recebe o link: quando foi, com quem foi feito, que tipo de projeto é e se
  // o acesso é restrito. O crédito vem logo depois da data porque é a primeira
  // informação que o destinatário procura quando o evento é de uma instituição
  // — e porque o WhatsApp corta o resto.
  const restrictedAccess = isRestrictedAccess(event);
  // Galeria própria aberta a todos nos álbuns públicos com pasta do Drive:
  // o botão sai pronto, sem portão. Restritos ganham o botão depois do portão.
  const galeriaPublica = !restrictedAccess && !event.comingSoon && !!pastaDoDrive(event.driveUrl);
  // Faixa de fotos escolhidas à mão pelo dono (#249): só ids do Drive, nunca as
  // ocultas, e só onde a galeria é pública. Miniaturas quadradas de tamanho
  // fixo (120 px, 2x no lh3) para a faixa não mexer o layout; cada uma abre a
  // galeria naquela foto. Sem fotos marcadas, nada entra na página.
  const ocultasDaFaixa = new Set(Array.isArray(event.fotosOcultas) ? event.fotosOcultas : []);
  const faixaIds = galeriaPublica && Array.isArray(event.faixaFotos)
    ? event.faixaFotos.filter(/** @param {unknown} id */ id => typeof id === 'string' && /^[\w-]{10,}$/.test(id) && !ocultasDaFaixa.has(id)).slice(0, 24)
    : [];
  const faixaHTML = faixaIds.length
    ? `<section class="faixa" aria-label="Algumas fotos do projeto"><ul class="faixa-lista">${faixaIds.map(/** @param {string} id @param {number} i */ (id, i) =>
        `<li><a href="/galeria/${escape(event.slug)}?foto=${escape(id)}" aria-label="Abrir a foto ${i + 1} na galeria"><img src="https://lh3.googleusercontent.com/d/${escape(id)}=w240-h240-c" width="120" height="120" alt="" loading="lazy" decoding="async" data-onerror="heroImgError"></a></li>`).join('')}</ul></section>`
    : '';
  // Galeria própria em qualquer acesso (4.7.0): público e família ganham o
  // MESMO botão "Ver e baixar as fotos", que abre a janela no modo galeria.
  // Nos restritos o portão (aceite) fica dentro dela e libera o passe. Desde
  // 01/12/2026 (pedido do dono) o botão não leva ao Drive; o modo `drive` do
  // portão só sobra para quando o passe da galeria não vem.
  const temGaleria = !event.comingSoon && !!pastaDoDrive(event.driveUrl);
  // Projeto sem texto próprio ficava só com a data ("7 de setembro de 2024"),
  // curto demais para o buscador, que então monta um trecho qualquer. Entra a
  // assinatura, com o nome completo e o @: é por eles que procuram o fotógrafo.
  const textoDoCartao = event.longDescription
    || (projetoDoAutorPadrao(event.galeriaCreditos) ? 'Fotos de Luca Ferriani Chala (@lucafchala).' : '');
  const ogDescription = previewDescription([
    event.comingSoon ? 'Em breve' : '',
    event.date ? formatDatePT(event.date) : '',
    event.eventCredits ? `Em colaboração com ${event.eventCredits}` : '',
    event.category || '',
    restrictedAccess ? 'Acesso restrito' : '',
  ], textoDoCartao) || 'Fotografias de Luca F. Chala.';

  // Banner de novas fotos
  //
  // Guarda no SINK, além da normalização na escrita: o registro pode ser
  // anterior a ela. `toISOString()` LANÇA RangeError para data fora da faixa
  // do JavaScript, e `addedAt + horas` com um número de horas absurdo sai da
  // faixa — era um 500 na página pública por causa de um aviso decorativo. Uma
  // data fora da faixa vira `Invalid Date`, cujo getTime() é NaN; é isso que
  // cada passo abaixo confere antes de seguir.
  const alert = event.photosAlert;
  const alertAddedMs = alert ? new Date(alert.addedAt).getTime() : NaN;
  const alertExpiresMs = alert && alert.expiresAfterHours
    ? new Date(alertAddedMs + alert.expiresAfterHours * 3600000).getTime()
    : NaN;
  const showBanner = !!(alert && alert.active) && (!alert.expiresAfterHours || Date.now() < alertExpiresMs);
  // Sem data legível o banner sai sem o "há X horas" — que viraria "há NaN dias".
  // (`addedAt` nulo conta como ilegível: `new Date(null)` é 1970, não "sem data".)
  // jsonParaScript, e não JSON.stringify: `Date.parse` aceita texto entre
  // parênteses, então uma data "legível" pode trazer `</script>` junto.
  const alertAddedAtJSON  = jsonParaScript(showBanner && alert.addedAt && Number.isFinite(alertAddedMs) ? String(alert.addedAt) : '');
  const alertExpiresJSON  = jsonParaScript(showBanner && Number.isFinite(alertExpiresMs)
    ? new Date(alertExpiresMs).toISOString()
    : null);

  // Pasta só de vídeos: ganha a própria opção no portão, e o projeto passa a
  // se anunciar como "fotos e vídeos" (os vídeos também estão na pasta
  // principal — a opção separada é o atalho de quem já baixou as fotos).
  const hasVideos = !!event.driveUrlVideos;
  const ctaLabel = hasVideos ? 'Acessar fotos e vídeos' : 'Acessar fotos';
  const bannerText = alert && alert.kind === 'videos' ? 'Novos vídeos adicionados' : 'Novas fotos adicionadas';

  // Vídeo do YouTube no lugar das fotos de capa. Sai só a miniatura com um
  // botão de play; o iframe (youtube-nocookie) entra no clique. Assim quem só
  // abre a página não fala com o Google, e a página não paga o peso do
  // player antes de alguém querer assistir. Sem JS, o link abre no YouTube.
  // A miniatura de 480 px ocupava a largura toda e saía borrada (6.18.4): o
  // navegador escolhe a de 1280 px (WebP, metade do peso do JPEG) quando a tela
  // pede. Ela só existe em vídeo HD; sem ela, conferirCapaDeVideo (no script da
  // página) volta para a do `src`.
  const ytId = /^[A-Za-z0-9_-]{11}$/.test(event.youtubeId || '') ? event.youtubeId : '';
  const videoHeroHTML = ytId
    ? `<div class="hero hero-video" id="yt-hero">
        <a class="yt-facade" href="https://www.youtube.com/watch?v=${escape(ytId)}" target="_blank" rel="noopener" data-action="playVideo" data-yt="${escape(ytId)}" aria-label="Assistir ao vídeo de ${escape(event.title)}">
          <img src="https://i.ytimg.com/vi/${escape(ytId)}/hqdefault.jpg" srcset="https://i.ytimg.com/vi/${escape(ytId)}/hqdefault.jpg 480w, https://i.ytimg.com/vi_webp/${escape(ytId)}/maxresdefault.webp 1280w" sizes="100vw" alt="" fetchpriority="high" decoding="async" data-onerror="heroImgError" data-onload="conferirCapaDeVideo">
          <span class="yt-play"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 20 12 7 20 7 4"/></svg></span>
        </a>
      </div>`
    : '';

  // Os demais vídeos (#209): mesma fachada, abaixo da descrição. A capa não
  // se repete aqui, e "em breve" não mostra nenhum (como a capa). Registro
  // antigo sem o campo, ou com lixo restaurado, vira lista vazia.
  const maisVideos = event.comingSoon ? [] : youtubeMaisFrom(event.youtubeMais).filter(v => v.id !== ytId);
  const maisVideosHTML = maisVideos.length
    ? `<section class="mais-videos" aria-label="Mais vídeos">
        <h2 class="mv-titulo">Mais vídeos</h2>
        <div class="mv-grade">${maisVideos.map((v, i) => `
          <div class="mv${v.lista ? ' mv-link' : v.vertical ? ' mv-vertical' : ''}" id="yt-mais-${i}">
            ${v.lista
              // Playlist: só o link para o YouTube, sem player nem miniatura.
              ? `<a class="mv-lista" href="https://www.youtube.com/playlist?list=${escape(v.id)}" target="_blank" rel="noopener">${iconPlay()} Ver playlist no YouTube</a>`
              : `<a class="yt-facade" href="https://www.youtube.com/watch?v=${escape(v.id)}" target="_blank" rel="noopener" data-action="playVideo" data-yt="${escape(v.id)}" data-alvo="yt-mais-${i}" aria-label="Assistir ao vídeo ${i + 2} de ${escape(event.title)}">
              <img src="https://i.ytimg.com/vi/${escape(v.id)}/hqdefault.jpg" alt="" loading="lazy" decoding="async" data-onerror="heroImgError">
              <span class="yt-play"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 20 12 7 20 7 4"/></svg></span>
            </a>`}
          </div>`).join('')}
        </div>
      </section>`
    : '';

  // As tags acima do título: a data e "Com vídeos" por padrão; o dono escolhe
  // quais e em que ordem (`tagsTopo`, uma por linha; ver tagsTopoFrom).
  const temVideos = (hasVideos || ytId || maisVideos.length) && !event.comingSoon;
  const tagsDoTopo = tagsTopoFrom(event.tagsTopo).map(t => {
    if (t.tipo === 'data') return event.date ? `<span class="date-chip">${escape(formatDateCurta(event.date))}</span>` : '';
    if (t.tipo === 'videos') return temVideos ? `<span class="video-chip">${iconPlay()} Com vídeos</span>` : '';
    return `<span class="tag-chip">${escape(t.texto)}</span>`;
  }).join('\n      ');

  const heroHTML = videoHeroHTML && !event.comingSoon
    ? videoHeroHTML
    : event.comingSoon
    ? photos.length > 0
      ? `<div class="hero">${comWebp(`<img src="${escape(displayPhotos[0])}"${firstSrcsetAttr} alt="${escape(event.title)}" class="hero-blur-img" fetchpriority="high" decoding="async" data-onerror="heroImgError">`)}<div class="hero-soon-ov">${clockIcon(56)}<span>Em breve</span></div></div>`
      : `<div class="hero"><div class="hero-ph hero-soon">${clockIcon(56)}<span>Em breve</span></div></div>`
    : photos.length === 0
      ? `<div class="hero"><div class="hero-ph">${camIcon(48)}</div></div>`
      : photos.length === 1
        ? `<div class="hero hero-foto">${comWebp(`<img src="${escape(displayPhotos[0])}"${firstSrcsetAttr} alt="${escape(altDe(0))}" fetchpriority="high" decoding="async" data-onerror="heroImgError" tabindex="0" role="button" aria-label="${escape(rotuloAmpliar)}" data-action="openLightbox" data-i="0" data-keydown="openLightbox0">`)}</div>`
        : `<div class="carousel" id="carousel">
          ${comWebp(`<img id="c-img" src="${escape(displayPhotos[0])}"${firstSrcsetAttr} alt="${escape(altDe(0))}" fetchpriority="high" decoding="async" data-onload="cImgLoad" data-onerror="cImgError" tabindex="0" role="button" aria-label="${escape(rotuloAmpliar)}" data-action="openLightbox" data-keydown="openLightbox">`)}
          <button class="c-btn c-prev" data-action="cGoPrev" aria-label="Anterior">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <button class="c-btn c-next" data-action="cGoNext" aria-label="Próxima">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
          <div class="c-dots">${photos.map((_, i) => `<span class="c-dot${i === 0 ? ' on' : ''}" data-action="cGoto" data-i="${i}"></span>`).join('')}</div>
          <div class="c-count" id="c-count">1 / ${photos.length}</div>
          <div class="swipe-hint" id="swipe-hint">deslize ←→</div>
        </div>`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#0a0a0a">
  <title>${escape(event.title)} · Fotos de Luca F. Chala</title>
  <meta name="robots" content="max-image-preview:large">
  <link rel="canonical" href="${SITE_URL}/${escape(event.slug)}">
  ${socialMetaHTML({
    title: event.title,
    description: ogDescription,
    url: `${SITE_URL}/${event.slug}`,
    type: 'article',
    image: ogImage.url,
    imageAlt: `Foto de ${event.title}`,
    imageWidth: ogImage.width,
    imageHeight: ogImage.height,
  })}
  ${event.date ? `<meta property="article:published_time" content="${escape(event.date)}">` : ''}
  <!-- article:author quer o PERFIL, não o nome: /sobre é a página que declara
       og:type=profile, então o par fecha em vez de repetir a string. -->
  <meta property="article:author" content="${SITE_URL}/sobre">
  ${fontPreloadHTML()}
  <link rel="preconnect" href="https://drive.google.com">
  ${photoPreconnectHTML()}
  ${perfBootScript('event', !!analyticsToken, nonce)}
  <script type="application/ld+json" nonce="${nonce}">${jsonParaScript([
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
        // Sem ano utilizável (#196) a trilha pula o degrau em vez de "1970".
        ...(year ? [{ '@type': 'ListItem', position: 2, name: year, item: `${SITE_URL}/?year=${year}` }] : []),
        // Sem escape() aqui: o valor é serializado por JSON.stringify e o bloco
        // inteiro sai com < e > neutralizados na linha de baixo. escape() antes
        // disso injetava ENTIDADE HTML dentro do JSON — um slug com "&" virava
        // "&amp;" no item da trilha, uma URL que não existe. O PhotoGallery
        // abaixo já fazia certo; eram os dois discordando sobre o mesmo campo.
        { '@type': 'ListItem', position: year ? 3 : 2, name: event.title, item: `${SITE_URL}/${event.slug}` },
      ],
    },
    // Mesmo conjunto de fatos do cartão de link, na forma que o buscador lê.
    // creditText (e não contributor) porque o campo do painel aceita tanto
    // instituição quanto fotógrafo colaborador ou projeto — declarar
    // Organization onde pode haver Person seria afirmar o que não se sabe.
    {
      '@context': 'https://schema.org',
      '@type': 'PhotoGallery',
      name: event.title,
      url: `${SITE_URL}/${event.slug}`,
      inLanguage: 'pt-BR',
      description: ogDescription,
      author: PERSON_LD,
      ...(ogImage.url ? { image: ogImage.url } : {}),
      ...(event.date ? { datePublished: event.date } : {}),
      ...(event.eventCredits ? { creditText: event.eventCredits } : {}),
      ...(event.category ? { genre: event.category } : {}),
    },
  ])}</script>
  <style>
    ${destaque ? DESTAQUE_CSS : ''}
    ${fontFaceCSS()}
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    :root{
      --bg-page:#0a0a0a; --text:#f0ebe5; --text-2:#bbb; --text-muted:#999; --text-dim:#8c8c8c; --text-dim-2:#888888;
      --bg-card:#141414; --bg-card-2:#1c1c1c; --bg-card-hover:#242424; --bg-card-border:#3a3a3a;
      --border-dim:#191919; --border-dim-2:#444; --border-hair:#111;
      --footer-link:#888; --accent:#c0a060; --accent-hover:#d4b070; --cta-bg:#c0a060; --cta-text:#0a0a0a;
      --thumb-bg:#1a1816; --ease:cubic-bezier(.22,1,.36,1);
      --ok-bg:#0d1a0d; --ok-border:#1a3a1a; --ok-text:#8ac88a; --ok-text-strong:#a8d8a8; --ok-text-muted:#6aaa6a; --ok-dot:#5aaa5a;
      --err-bg:#1a0a0a; --err-border:#2e1a1a; --err-text:#cc8888; --err-text-strong:#e0a0a0;
      --warn-bg:#1d1606; --warn-border:#4a3a12; --warn-text:#d8b25a; --warn-text-strong:#f0d080;
      --disabled-bg:#1a1a1a; --disabled-border:#232323; --disabled-text:#6a6a6a; --disabled-text-2:#8a8a8a;
    }
    @media (prefers-color-scheme: light) {
      :root{
        --bg-page:#f0ece8; --text:#1a1715; --text-2:#4a4744; --text-muted:#6b6460; --text-dim:#66605b; --text-dim-2:#6b6560;
        --bg-card:#fff; --bg-card-2:#f6f3ef; --bg-card-hover:#efece7; --bg-card-border:#ddd9d4;
        --border-dim:#ddd9d4; --border-dim-2:#c8c2ba; --border-hair:#e5e1db;
        --footer-link:#6b6460; --accent:#8a6428; --accent-hover:#a67d38; --cta-bg:#8a6428; --cta-text:#faf7f3;
        --thumb-bg:#e8e2da;
        --ok-bg:#eaf6ea; --ok-border:#b8dab8; --ok-text:#2a702e; --ok-text-strong:#1b5e20; --ok-text-muted:#2f7533; --ok-dot:#2e7d32;
        --err-bg:#fdecec; --err-border:#f2c6c6; --err-text:#b3261e; --err-text-strong:#8c1d18;
        --warn-bg:#fdf3dc; --warn-border:#e8d1a0; --warn-text:#7a5a17; --warn-text-strong:#5c4310;
        --disabled-bg:#e5e1db; --disabled-border:#ddd9d4; --disabled-text:#9a9490; --disabled-text-2:#8a8480;
      }
    }
    body{font-family:'Inter',sans-serif;background:var(--bg-page);color:var(--text);min-height:100vh}
    :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    /* Caixas de marcar e opções no tom do tema: no escuro nasciam brancas. */
    input,textarea{color-scheme:dark}
    @media (prefers-color-scheme: light){input,textarea{color-scheme:light}}
    ${HONEYPOT_CSS}
    .hero-stage{position:relative}
    /* Chrome sobre a foto (back-pill, controles do carrossel) fica sempre
       escuro/translúcido nos dois temas — contraste contra a FOTO, não contra
       a página, então nunca usa as vars de tema. Idem .c-btn/.c-dots/.c-count. */
    .back-pill{position:absolute;top:.75rem;left:.75rem;z-index:3;display:inline-flex;align-items:center;gap:.375rem;min-height:44px;text-decoration:none;color:#f0ebe5;font-size:.875rem;font-weight:500;background:rgba(10,10,10,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);padding:0 1rem 0 .75rem;border-radius:999px;transition:background .16s var(--ease)}
    .back-pill:hover{background:rgba(10,10,10,.88)}
    .back-pill svg{width:16px;height:16px;flex-shrink:0}
    /* hero */
    .hero{width:100%;max-height:72vh;overflow:hidden;background:var(--thumb-bg);position:relative;display:flex;align-items:center;justify-content:center}
    /* max-width/max-height + width/height auto: a foto encolhe pra caber
       mantendo a proporção real, em vez de ser cortada — aspect-ratio+cover
       às vezes cortava cabeças em foto de grupo. */
    .hero img{max-width:100%;max-height:72vh;width:auto;height:auto;display:block;transition:opacity .25s ease;cursor:zoom-in}
    /* Caixa da capa (foto única e carrossel), com o tamanho reservado ANTES de
       a foto chegar: sem ela o hero nascia com altura 0 e a página inteira
       descia quando a capa carregava — CLS 0,334 no PageSpeed (#141). Desde a
       v4.1.0 o evento guarda a proporção medida de cada capa (#254, logo
       abaixo: proporcaoDaCapa); sem medida, a caixa é 3:2, a da maioria
       delas. Em qualquer caso a foto encolhe para caber INTEIRA
       (contain), nunca cortada: foto de outra proporção ganha faixa escura do
       lado ou em cima, como já acontecia no desktop. Fixa, a caixa também não
       muda de altura de uma foto do carrossel para a outra. */
    .hero-foto,.carousel{aspect-ratio:3/2;max-height:72vh}
    .hero-foto img,.carousel img{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain}
    .hero-blur-img{width:100%;max-height:72vh;aspect-ratio:3/2;object-fit:cover;display:block;filter:blur(16px);transform:scale(1.08);cursor:default}
    ${proporcao ? `/* proporção medida no Drive (#254) */ .hero-foto,.carousel,.hero-blur-img{aspect-ratio:${proporcao}}` : ''}
    .faixa{margin:1.25rem 0 .75rem;height:120px}
    .faixa-lista{list-style:none;margin:0;padding:0;display:flex;gap:.5rem;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scrollbar-width:none;height:120px}
    .faixa-lista::-webkit-scrollbar{display:none}
    .faixa-lista li{flex:0 0 120px;scroll-snap-align:start}
    .faixa-lista a{display:block;width:120px;height:120px;border-radius:8px;overflow:hidden;background:var(--bg-card)}
    .faixa-lista img{display:block;width:120px;height:120px;object-fit:cover}
    .hero-soon-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;color:#f0ebe5;filter:drop-shadow(0 1px 6px rgba(0,0,0,.6))}
    /* Sobre a foto borrada, claro nos dois temas e com sombra, como no cartão da
       home: o cinza do tema sumia (menos de 2:1 em capa de tom médio). */
    .hero-soon-ov span{font-size:.9375rem;font-weight:600;letter-spacing:0}
    .hero-video{aspect-ratio:16/9;max-height:72vh}
    /* Mais vídeos (#209): 16:9 por padrão; vertical (Shorts/reels) em 9:16,
       sem faixa preta, com largura contida para não ocupar a tela inteira. */
    .mais-videos{margin:1.5rem 0}
    .mv-titulo{font-size:.875rem;font-weight:500;letter-spacing:0;color:var(--text-muted);margin-bottom:.75rem}
    .mv-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:.75rem;align-items:start}
    .mv{position:relative;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden}
    .mv-vertical{aspect-ratio:9/16;max-width:280px}
    .mv .yt-facade,.mv iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
    .mv img{width:100%;height:100%;object-fit:cover;display:block}
    .mv.mv-link{aspect-ratio:auto;background:none;border-radius:0;overflow:visible}
    .mv-lista{display:inline-flex;align-items:center;gap:.5rem;font-size:.875rem;font-weight:500;color:var(--text);text-decoration:none;padding:.75rem 1rem;min-height:44px;border:1px solid var(--border,rgba(128,128,128,.4));border-radius:10px}
    .mv-lista:hover,.mv-lista:focus-visible{background:var(--accent);color:#fff;border-color:var(--accent)}
    .mv-lista svg{width:12px;height:12px}
    .hero-video .yt-facade,.hero-video iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
    .hero-video img{width:100%;height:100%;max-height:none;object-fit:cover;cursor:pointer}
    .yt-play{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:72px;height:72px;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;display:flex;align-items:center;justify-content:center;transition:background .18s,transform .18s;backdrop-filter:blur(4px)}
    .yt-play svg{width:30px;height:30px;margin-left:4px}
    .yt-facade:hover .yt-play,.yt-facade:focus-visible .yt-play{background:var(--accent);transform:translate(-50%,-50%) scale(1.06)}
    .hero-ph{height:260px;display:flex;align-items:center;justify-content:center;color:var(--text-dim)}
    .hero-soon{flex-direction:column;gap:1rem;color:var(--text-dim);height:320px}
    .hero-soon span{font-size:.875rem;font-weight:500;letter-spacing:0;color:var(--text-dim)}
    /* Duas classes: com uma só, .btn-drive vem depois e ganha. O botão ficava dourado como o de baixar
       e, no hover, creme sobre branco (1,07 de contraste). */
    .btn-drive.btn-soon{background:var(--bg-card);color:var(--text-muted);border:1px solid var(--bg-card-border)}
    /* Desfaz o hover de .btn-drive: no toque ele fica "preso", sem mouseleave. */
    .btn-drive.btn-soon:hover,.btn-drive.btn-soon:active{background:var(--bg-card);transform:none}
    /* carousel */
    .carousel{position:relative;width:100%;max-height:72vh;overflow:hidden;background:var(--thumb-bg);user-select:none;-webkit-user-select:none;display:flex;align-items:center;justify-content:center}
    .carousel img{display:block;transition:opacity .25s ease;cursor:zoom-in}
    .hero picture,.carousel picture{display:contents}
    .c-btn{position:absolute;top:50%;transform:translateY(-50%);background:rgba(0,0,0,.55);border:none;color:#fff;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:2;transition:background .2s;backdrop-filter:blur(2px)}
    .c-btn:hover{background:rgba(0,0,0,.8)}
    .c-prev{left:.75rem}.c-next{right:.75rem}
    /* Enquanto a próxima foto não chega, o contador pulsa: a navegação sempre
       responde, mesmo quando a rede não. */
    .c-pending .c-count{opacity:.55;animation:cpulse 1s ease-in-out infinite}
    @keyframes cpulse{0%,100%{opacity:.35}50%{opacity:.75}}
    @media(prefers-reduced-motion:reduce){.c-pending .c-count{animation:none}}
    .c-dots{position:absolute;bottom:2.5rem;left:50%;transform:translateX(-50%);display:flex;gap:.4rem;z-index:2}
    .c-dot{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.3);background-clip:content-box;box-sizing:content-box;padding:5px;cursor:pointer;transition:background .2s}
    .c-dot.on{background:#fff;background-clip:content-box}
    .c-count{position:absolute;bottom:.75rem;right:.875rem;font-size:.75rem;font-weight:500;font-variant-numeric:tabular-nums;color:rgba(255,255,255,.7);background:rgba(10,10,10,.55);padding:.25rem .5rem;border-radius:20px;backdrop-filter:blur(4px)}
    .swipe-hint{position:absolute;bottom:.75rem;left:.875rem;font-size:.75rem;color:rgba(255,255,255,.8);background:rgba(10,10,10,.55);padding:.25rem .5rem;border-radius:20px;backdrop-filter:blur(4px);opacity:0;transition:opacity .4s;pointer-events:none;z-index:2}
    .swipe-hint.show{opacity:1}
    /* content */
    main{max-width:680px;margin:0 auto;padding:2.25rem 1.5rem 2.5rem}
    .meta{margin-bottom:.75rem;display:flex;align-items:center;gap:.5rem 1rem;flex-wrap:wrap}
    .tag-chip{font-size:.8125rem;font-weight:500;letter-spacing:0;white-space:nowrap;color:var(--text-muted)}
    .date-chip{font-size:.8125rem;font-weight:400;letter-spacing:0;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--text-dim)}
    .video-chip{display:inline-flex;align-items:center;gap:.375rem;font-size:.8125rem;font-weight:500;letter-spacing:0;color:var(--text-muted)}
    .video-chip svg{width:10px;height:10px}
    h1{font-size:clamp(1.5rem,6vw,2.25rem);font-weight:500;line-height:1.15;margin:.25rem 0 2rem}
    .desc{font-size:.95rem;line-height:1.85;color:var(--text-2);white-space:pre-wrap;word-break:break-word;margin-bottom:2.75rem}
    .drive-wrap{margin-bottom:3rem}
    /* Borda transparente: em cores forçadas (alto contraste) o fundo some, e é ela que mostra o botão. */
    .btn-drive{display:inline-flex;align-items:center;gap:.5rem;min-height:48px;background:var(--cta-bg);color:var(--cta-text);border:1px solid transparent;padding:.75rem 1.5rem;border-radius:10px;font-size:.9375rem;font-weight:500;letter-spacing:0;text-decoration:none;cursor:pointer;transition:background-color .16s var(--ease),transform .16s var(--ease);width:100%;justify-content:center}
    @media(min-width:400px){.btn-drive{width:auto}}
    /* O hover puxa o fundo para a cor do texto da página: com opacity, a letra clareava junto e o
       contraste caía abaixo de 4,5 no tema claro. Igual nos outros botões cheios. */
    .btn-drive:hover{background:color-mix(in srgb,var(--cta-bg) 88%,var(--text));transform:translateY(-1px);text-decoration:none}
    .btn-drive-alt{margin-top:.5rem;min-height:44px;background:none;border:none;color:var(--text-2);text-decoration:underline;text-underline-offset:3px;cursor:pointer;font:inherit;font-size:.875rem;padding:0}
    .btn-drive svg{width:16px;height:16px;flex-shrink:0}
    /* sticky mobile CTA */
    .sticky-cta{display:none}
    .sticky-cta svg{width:16px;height:16px;flex-shrink:0}
    @media(max-width:559px){
      .sticky-cta{display:flex;align-items:center;justify-content:center;gap:.5rem;position:fixed;left:1rem;right:1rem;bottom:1rem;z-index:40;background:var(--cta-bg);color:var(--cta-text);border:1px solid transparent;min-height:48px;padding:.75rem;border-radius:10px;font-size:.9375rem;font-weight:500;text-decoration:none;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35);transform:translateY(160%);visibility:hidden;transition:transform .25s ease,visibility 0s .25s}
      /* Fora da tela, também fora do Tab: só com o transform, o foco ia para um
         botão que ninguém vê. Aparece na hora e some depois da descida. */
      .sticky-cta.show{transform:translateY(0);visibility:visible;transition:transform .25s ease}
      /* Clearance for the fixed CTA lives at the very end of the page (after
         the footer), not as dead space between the credits and the footer —
         it only matters once someone scrolls all the way down anyway. */
      footer{padding-bottom:6rem}
    }
    /* credits */
    .credits{border-top:1px solid var(--border-dim);padding-top:2.25rem}
    .credits-title{font-size:.875rem;font-weight:500;letter-spacing:0;color:var(--text-muted);margin-bottom:.75rem}
    .credits-list{display:flex;flex-direction:column;gap:.5rem;margin-bottom:1rem}
    .credits-list a,.credits-list span{font-size:.875rem;line-height:1.5;color:var(--text-muted);text-decoration:none;transition:color .2s;display:block}
    .credits-list a.ig-credit-btn{display:inline-flex}
    .credits-list .credit-link{display:inline-flex;align-items:center;gap:.5rem;min-height:44px;word-break:break-all}
    .credits-list .credit-link svg{flex-shrink:0}
    .credits-list span strong,.credits-list a strong{color:var(--text);font-weight:500}
    .credits-list a:hover{color:var(--text-2)}
    .ig-credit-btn{display:inline-flex;align-items:center;gap:.5rem;min-height:44px;background:var(--bg-card-2);border:1px solid var(--bg-card-border);color:var(--text);text-decoration:none;padding:0 1rem;border-radius:999px;font-size:.875rem;font-weight:400;transition:border-color .16s var(--ease),background .16s var(--ease)}
    .ig-credit-btn:hover{background:var(--bg-card-hover);border-color:var(--text-dim)}
    .ig-credit-icon{display:inline-flex;flex-shrink:0}
    .ig-credit-text strong{font-weight:500;color:var(--text)}
    /* Na lista de créditos o botão do Instagram vira mais uma linha do grupo,
       não um pill solto — a versão na guide-box do modal mantém o visual original. */
    .credits-list .ig-credit-btn{display:inline-flex;align-items:center;background:none;border:none;padding:0;border-radius:0;color:var(--text-muted);gap:.5rem}
    .credits-list .ig-credit-btn:hover{background:none;border-color:transparent;color:var(--text-2);transform:none}
    .credits-list .ig-credit-text strong{color:var(--text)}
    /* banner */
    .photos-banner{background:var(--ok-bg);border-bottom:1px solid var(--ok-border);padding:.75rem 1.5rem;display:flex;align-items:center;justify-content:center;gap:.625rem}
    .banner-inner{display:flex;align-items:center;gap:.5rem;font-size:.82rem;color:var(--ok-text);max-width:680px;width:100%}
    .banner-dot{width:7px;height:7px;border-radius:50%;background:var(--ok-dot);flex-shrink:0;animation:pulse 2s infinite}
    @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
    .banner-text strong{color:var(--ok-text-strong)}
    .banner-time{color:var(--ok-text-muted)}
    /* footer — plain links, industry-standard, no button chrome. Emphasis on
       Share/removal comes from contrast + weight + being the top row, not
       from a button shape. */
    footer{padding:2rem 1.5rem 3rem;border-top:1px solid var(--border-hair);margin-top:2rem;display:flex;flex-direction:column;align-items:center;gap:.5rem}
    .footer-brand{display:inline-flex;align-items:center;min-height:44px;color:var(--footer-link);font-size:.9375rem;font-weight:500;letter-spacing:0;text-decoration:none;transition:color .2s;flex-shrink:0}
    .footer-brand:hover{color:var(--text-2)}
    .footer-actions-primary{display:flex;align-items:center;gap:0 1.5rem;flex-wrap:wrap;justify-content:center}
    .action-btn{display:inline-flex;align-items:center;gap:.5rem;min-height:44px;background:none;border:none;color:var(--text-2);padding:0;font-family:inherit;font-size:.875rem;font-weight:500;letter-spacing:0;cursor:pointer;text-decoration:none;transition:color .2s;white-space:nowrap}
    .action-btn:hover{color:var(--text);text-decoration:underline;text-underline-offset:3px}
    .action-btn svg{width:16px;height:16px;flex-shrink:0}
    ${FOOTER_CSS}
    ${CAMPOS_CSS}
    /* shared modal base — the scrim behind the sheet stays a fixed dark
       translucency regardless of theme (dimming, not page chrome); only the
       sheet itself (the card floating on it) follows the vars. */
    .modal-ov{position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:85;display:none;align-items:flex-end;justify-content:center}
    .modal-ov.open{display:flex}
    @media(min-width:580px){.modal-ov{align-items:center;padding:1.5rem}}
    .modal-sheet{background:var(--bg-card);width:100%;max-width:500px;border-radius:18px 18px 0 0;max-height:92vh;max-height:92dvh;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:1.5rem 1.5rem max(3rem,calc(2rem + env(safe-area-inset-bottom)))}
    @media(min-width:580px){.modal-sheet{border-radius:14px;max-height:90vh;max-height:90dvh;padding-bottom:2.25rem}}
    .modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:1.5rem}
    .modal-head h2{font-size:.975rem;font-weight:600}
    .m-close{background:none;border:1px solid var(--border-dim);color:var(--text-dim);width:40px;height:40px;margin:-4px -4px -4px 0;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:border-color .2s,color .2s}
    .m-close:hover{border-color:var(--border-dim-2);color:var(--text-2)}
    /* drive modal */
    .guide-box{border:1px solid var(--bg-card-border);background:var(--bg-card-2);border-radius:12px;padding:1rem 1.25rem;margin-bottom:1.25rem}
    .guide-title{font-size:.9375rem;font-weight:500;letter-spacing:0;color:var(--text);margin-bottom:.75rem}
    .guide-note{font-size:.85rem;line-height:1.65;color:var(--text-2);margin-bottom:.875rem}
    .guide-note:last-child{margin-bottom:0}
    .guide-credit{color:var(--text-muted)}
    /* Destaques da janela (02/12/2026, pedido do dono: "ninguém vê aquilo
       direito"): "sem print" e "marque no Instagram" no topo, em dourado, com
       uma entrada curta e um brilho que se espalha duas vezes ao abrir. A
       animação recomeça a cada abertura (o .modal-ov sai de display:none). */
    .destaques{display:grid;gap:.6rem;margin-bottom:1.1rem}
    .destaque{display:flex;align-items:center;gap:.75rem;margin:0;padding:.75rem .9rem;border-radius:12px;border:1px solid rgba(192,160,96,.5);border:1px solid color-mix(in srgb,var(--accent) 50%,transparent);background:rgba(192,160,96,.14);background:color-mix(in srgb,var(--accent) 13%,var(--bg-card));color:var(--text-2);font-size:.875rem;line-height:1.45}
    .destaque strong{color:var(--text);font-weight:600}
    .destaque-ic{flex:none;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:var(--accent);color:var(--cta-text)}
    .destaques .ig-credit-btn{width:100%;justify-content:center;min-height:48px;border:1.5px solid var(--accent);background:rgba(192,160,96,.14);background:color-mix(in srgb,var(--accent) 13%,var(--bg-card));color:var(--text);font-weight:500}
    .destaques .ig-credit-btn:hover{background:rgba(192,160,96,.24);background:color-mix(in srgb,var(--accent) 24%,var(--bg-card));border-color:var(--accent-hover)}
    .destaques .ig-credit-icon{color:var(--accent)}
    .destaques .ig-credit-text strong{font-weight:700}
    .modal-ov.open .destaques>*{animation:destaqueEntra .32s cubic-bezier(.23,1,.32,1) .08s both,destaqueBrilho 1.1s ease-out .5s 2}
    .modal-ov.open .destaques>:nth-child(2){animation-delay:.18s,.75s}
    @keyframes destaqueEntra{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}
    @keyframes destaqueBrilho{0%{box-shadow:0 0 0 0 rgba(192,160,96,.55)}100%{box-shadow:0 0 0 12px rgba(192,160,96,0)}}
    .drive-verifying{display:block;margin-top:1rem}
    .dv-msg{color:var(--err-text);font-size:.85rem;line-height:1.6}
    .dv-retry{background:none;border:none;color:var(--err-text-strong);text-decoration:underline;text-underline-offset:2px;cursor:pointer;font:inherit;padding:0}
    .dv-contact{color:var(--err-text);font-size:.85rem;line-height:1.6;margin-top:.625rem;padding-top:.625rem;border-top:1px solid var(--err-border)}
    .dv-contact a{color:var(--err-text-strong);text-decoration:underline;text-underline-offset:2px;font-weight:600}
    .dv-wait{color:var(--text-muted,var(--text));font-size:.85rem;line-height:1.6}
    .drive-email{margin-top:1rem}
    .drive-email .de-note{font-size:.85rem;line-height:1.6;color:var(--text)}
    .drive-name-nota{font-size:.82rem;line-height:1.5;color:var(--text-2);margin:.4rem 0 0}
    .drive-email .de-row{display:flex;gap:.5rem;margin-top:.5rem;align-items:stretch}
    .drive-email .de-row input{flex:1;min-width:0}
    .drive-email .de-btn{flex:none;padding:.6rem .9rem;border-radius:8px;border:1px solid var(--border-dim);background:var(--bg-card);color:var(--text);font:inherit;font-size:.85rem;cursor:pointer}
    .drive-email .de-btn:disabled{opacity:.5;cursor:default}
    .drive-email #drive-email-code{letter-spacing:.3em;font-variant-numeric:tabular-nums}
    .drive-email .de-motivo{font-size:.85rem;line-height:1.55;margin-top:.5rem;padding:.55rem .75rem;border-radius:8px;background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-text)}
    .drive-email .de-msg{font-size:.8rem;line-height:1.5;margin-top:.5rem;color:var(--text)}
    .spin{width:14px;height:14px;border:2px solid var(--border-dim);border-top-color:var(--text-muted);border-radius:50%;animation:spin .7s linear infinite;flex-shrink:0}
    @keyframes spin{to{transform:rotate(360deg)}}
    .drive-consent{display:flex;align-items:flex-start;gap:.5rem;cursor:pointer;margin-top:1.25rem;font-size:.85rem;color:var(--text-2);line-height:1.5;border-radius:8px}
    .drive-consent input{width:18px;height:18px;accent-color:var(--accent);flex-shrink:0;margin-top:1px}
    .drive-consent a{color:var(--accent)}
    .flash-warn{animation:flashWarn 1.3s ease}
    @keyframes flashWarn{0%,100%{box-shadow:none}25%,65%{box-shadow:0 0 0 2px #a9714a}}
    .drive-name-toggle{background:none;border:none;color:var(--text-dim-2);font-family:inherit;font-size:.8rem;cursor:pointer;min-height:32px;margin-top:.25rem;padding:0;text-decoration:underline}
    .drive-name-toggle:hover{color:var(--text-muted)}
    #drive-gate-hint{font-size:.82rem;color:var(--warn-text);line-height:1.5;margin-top:.875rem}
    .drive-dl-tip{font-size:.82rem;color:var(--text-2);line-height:1.55;margin-top:1rem;padding:.7rem .875rem;background:var(--bg-card);border-radius:8px}
    .drive-dl-tip strong{color:var(--text)}
    /* Como baixar: três passos curtos, na janela da galeria (4.7.0; na
       4.6.0 ficavam soltos na página, embaixo do botão). */
    .passos-baixar{list-style:none;counter-reset:passo;margin:1rem 0 0;padding:0;display:flex;flex-direction:column;gap:.5rem;font-size:.875rem;color:var(--text-2);line-height:1.4;text-align:left}
    .passos-baixar li{counter-increment:passo;display:flex;align-items:baseline;gap:.625rem}
    .passos-baixar li::before{content:counter(passo);flex:none;width:1.375rem;height:1.375rem;border-radius:50%;background:var(--bg-card);color:var(--text);font-size:.75rem;font-weight:600;display:inline-flex;align-items:center;justify-content:center;transform:translateY(-.0625rem)}
    .passos-baixar strong{color:var(--text)}
    /* Entre os passos e a nota há texto escondido do outro modo: o espaço vem da nota. */
    #modal.modo-galeria .guide-credit{margin-top:.875rem}
    /* Janela em dois modos (4.7.0): galeria (padrão quando há galeria) e
       Drive. .so-galeria e .so-drive somem no modo do outro; na galeria
       pública o aceite não tem papel, e some também. */
    #modal:not(.modo-galeria) .so-galeria,#modal.modo-galeria .so-drive{display:none}
    #modal.modo-galeria.galeria-livre .gate-aceite{display:none}
    .drive-consent-note{font-size:.8rem;color:var(--text-dim);line-height:1.5;margin-top:.875rem}
    .drive-consent-note a{color:var(--footer-link)}
    .drive-locked .btn-drive-go,.drive-locked .btn-drive-opt{background:var(--disabled-bg);border-color:var(--disabled-border);color:var(--disabled-text);cursor:not-allowed}
    .drive-locked .btn-drive-go:hover,.drive-locked .btn-drive-opt:hover{background:var(--disabled-bg);transform:none;border-color:var(--disabled-border)}
    .drive-locked .btn-drive-opt svg{color:var(--text-dim)}
    .drive-locked .drive-opt-text strong{color:var(--disabled-text-2)}
    .drive-locked .drive-opt-text span{color:var(--text-dim)}
    .btn-drive-go{display:flex;align-items:center;justify-content:center;gap:.65rem;background:var(--cta-bg);color:var(--cta-text);border:1px solid transparent;padding:.875rem 1.5rem;border-radius:9px;font-size:.875rem;font-weight:600;cursor:pointer;margin-top:1rem;width:100%;text-decoration:none;transition:background .18s,transform .15s,box-shadow .3s}
    .btn-drive-go:hover{background:color-mix(in srgb,var(--cta-bg) 88%,var(--text));transform:translateY(-1px)}
    .btn-drive-go svg{width:18px;height:18px;flex-shrink:0}
    .drive-opts{display:flex;flex-direction:column;gap:.5rem;margin-top:1rem}
    .btn-drive-opt{display:flex;align-items:center;gap:.875rem;background:var(--bg-card-2);border:1px solid var(--bg-card-border);color:var(--text);padding:.9rem 1.1rem;border-radius:10px;text-decoration:none;transition:border-color .18s,background .18s,box-shadow .3s;width:100%}
    .btn-drive-opt:hover{border-color:var(--border-dim-2);background:var(--bg-card-hover)}
    .btn-drive-opt svg{width:20px;height:20px;flex-shrink:0;color:var(--text-muted)}
    .drive-opt-text{display:flex;flex-direction:column;gap:.15rem}
    .drive-opt-text strong{font-size:.875rem;font-weight:600;color:var(--text)}
    .drive-opt-text span{font-size:.72rem;color:var(--disabled-text-2);font-weight:400}
    .btn-icon{display:inline-flex}
    .btn-spin{display:none}
    .drive-loading .btn-icon{display:none}
    .drive-loading .btn-spin{display:inline-flex}
    .drive-attn{animation:driveAttn 1.6s ease-in-out infinite}
    @keyframes driveAttn{0%,100%{box-shadow:0 0 0 0 rgba(192,160,96,0)}50%{box-shadow:0 0 0 5px rgba(192,160,96,.22)}}
    /* removal modal */
    .rem-intro{font-size:.875rem;color:var(--text-muted);line-height:1.6;margin-bottom:1.5rem}
    .rem-field{display:flex;flex-direction:column;gap:.45rem;margin-bottom:1.125rem}
    .rem-field label,.rem-lbl{font-size:.875rem;font-weight:500;letter-spacing:0;color:var(--text-muted)}
    .rem-obrig{color:var(--err-text,#c0392b)}
    .modal-head h2:focus{outline:none}
    .rem-field input[type=text],.rem-field input[type=email],.rem-field input[type=tel],.rem-field input[type=url],.rem-field input[type=number],.rem-field select,.rem-field textarea{width:100%;background:var(--bg-card);border:1px solid var(--border-dim);color:var(--text);padding:.75rem .875rem;border-radius:8px;font-size:.875rem;outline:none;transition:border-color .2s;-webkit-appearance:none}
    .rem-field input:focus,.rem-field select:focus,.rem-field textarea:focus{border-color:var(--bg-card-border)}
    /* o "outline:none" acima vencia o :focus-visible global: o anel volta, igual ao do site */
    .rem-field input:focus-visible,.rem-field select:focus-visible,.rem-field textarea:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .rem-field input.bad,.rem-field select.bad,.rem-field textarea.bad{border-color:var(--err-border)}
    .rem-field textarea{resize:vertical;min-height:80px;line-height:1.5}
    /* A seta do menu: sem ela, parece um campo de escrever. */
    .rem-field select{-webkit-appearance:auto;appearance:auto}
    .rem-field input[type=file]{color:var(--text-muted);font-size:.8rem;width:100%}
    .radio-group{display:flex;flex-direction:column;gap:.5rem}
    .radio-opt{display:flex;align-items:center;gap:.625rem;cursor:pointer;padding:.5rem .75rem;border:1px solid var(--border-dim);border-radius:8px;transition:border-color .2s;min-height:44px}
    .radio-opt:has(input:checked){border-color:var(--bg-card-border);background:var(--bg-card)}
    .radio-opt input[type=radio]{width:16px;height:16px;accent-color:var(--text);flex-shrink:0}
    .radio-opt span{font-size:.875rem;color:var(--text-2)}
    .form-error{background:var(--err-bg);border:1px solid var(--err-border);color:var(--err-text);padding:.6rem .8rem;border-radius:8px;font-size:.78rem;line-height:1.5;margin-top:1rem}
    .adblock-warn{background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-text);padding:.7rem .85rem;border-radius:8px;font-size:.78rem;line-height:1.55;margin-top:1rem}
    #drive-adblock{margin-top:0;margin-bottom:1rem}
    .adblock-warn strong{color:var(--warn-text-strong)}
    .adblock-warn a{color:var(--warn-text-strong)}
    .adblock-warn button{background:none;border:none;color:var(--warn-text-strong);text-decoration:underline;cursor:pointer;font:inherit;padding:0}
    .noscript-banner{background:var(--warn-bg);border-bottom:1px solid var(--warn-border);color:var(--warn-text);padding:.85rem 1.25rem;font-size:.82rem;line-height:1.55;text-align:center}
    .noscript-banner strong{color:var(--warn-text-strong)}
    .noscript-banner a{color:var(--warn-text-strong)}
    /* A barra dos botões vai até o fim da folha: com o recheio da folha embaixo
       dela, os campos apareciam por baixo ao rolar. O scroll-padding tira de trás
       da barra o campo que recebe o foco. */
    .rem-sheet-foot{display:flex;gap:.75rem;margin:1.25rem -1.5rem 0;position:sticky;bottom:0;background:var(--bg-card);padding:.875rem 1.5rem max(1.25rem,calc(.75rem + env(safe-area-inset-bottom)));border-top:1px solid var(--border-dim)}
    #rem-modal .modal-sheet{padding-bottom:0;scroll-padding-bottom:7rem}
    #rem-modal .rem-success{padding-bottom:max(3rem,calc(2rem + env(safe-area-inset-bottom)))}
    .btn-rem-cancel{flex:1;background:none;border:1px solid var(--border-dim);color:var(--text-muted);padding:.8rem;border-radius:8px;font-size:.875rem;font-weight:500;cursor:pointer;transition:border-color .2s}
    .btn-rem-cancel:hover{border-color:var(--bg-card-border)}
    .btn-rem-submit{flex:2;background:var(--cta-bg);color:var(--cta-text);border:1px solid transparent;padding:.8rem;border-radius:8px;font-size:.875rem;font-weight:600;cursor:pointer;transition:background-color .18s}
    .btn-rem-submit:disabled{opacity:.5;cursor:not-allowed}
    .rem-espera{font-size:.78rem;color:var(--text-muted);line-height:1.5;margin-top:.75rem}
    .btn-rem-submit:not(:disabled):hover{background:color-mix(in srgb,var(--cta-bg) 88%,var(--text))}
    .rem-success{text-align:center;padding:2rem 0;color:var(--ok-text);font-size:.9rem;line-height:1.7}
    .rem-success svg{margin-bottom:.75rem;color:var(--ok-dot)}
    /* cookie notice */
    .cookie-notice{position:fixed;left:1rem;right:1rem;bottom:1rem;max-width:520px;margin:0 auto;background:var(--bg-card);border:1px solid var(--bg-card-border);border-radius:12px;padding:.75rem 1rem;display:none;align-items:center;gap:1rem;font-size:.8125rem;color:var(--text-muted);line-height:1.5;z-index:80;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    /* No desktop o aviso encosta no canto de baixo e deixa o centro livre. */
    @media(min-width:900px){.cookie-notice{left:auto;right:1rem;margin:0;max-width:440px}}
    .cookie-notice.show{display:flex}
    .cookie-notice a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
    .cookie-notice a:hover{text-decoration:underline}
    .cookie-notice button{flex-shrink:0;min-height:44px;background:var(--cta-bg);color:var(--cta-text);border:1px solid transparent;padding:0 1rem;border-radius:8px;font-size:.8125rem;font-weight:500;cursor:pointer;transition:background-color .16s var(--ease)}
    .cookie-notice button:hover{background:color-mix(in srgb,var(--cta-bg) 88%,var(--text))}
    /* lightbox — chrome sits on a full-bleed dark scrim, same "always dark,
       contrast against the photo not the page" rule as the carousel controls. */
    .lightbox-ov{position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:90;display:none;align-items:center;justify-content:center}
    .lightbox-ov.open{display:flex}
    /* A tela inteira é a caixa, e a foto cabe nela (contain): trocar de foto
       não mexe em layout. Clique
       na faixa fora da foto fecha, como no fundo (lbForaDaFoto). */
    #lb-img{width:100%;height:100%;object-fit:contain;transition:transform .2s ease;touch-action:pan-y}
    .lb-close{position:absolute;top:1rem;right:1rem;background:rgba(0,0,0,.55);border:none;color:#fff;width:40px;height:40px;border-radius:50%;font-size:1.4rem;line-height:1;cursor:pointer;z-index:2}
    .lb-prev{left:1rem}.lb-next{right:1rem}
    /* right:auto: sem ele, o right do .c-count esticava o contador numa barra. */
    #lb-count{bottom:1rem;right:auto;left:50%;transform:translateX(-50%)}
    @media (prefers-reduced-motion: reduce){
      *,*::before,*::after{animation-duration:.001ms !important;animation-iteration-count:1 !important;transition-duration:.001ms !important;scroll-behavior:auto !important}
      .banner-dot{animation:none}
      .btn-drive:hover,.btn-drive-go:hover,.ig-credit-btn:hover{transform:none}
    }
  </style>
</head>
<body>
  ${faixaDestaqueHTML(destaque)}
  <div id="drive-turnstile"></div>
  <noscript>
    <div class="noscript-banner">
      Para acessar as fotos, ative o <strong>JavaScript</strong> e desative o bloqueador de anúncios para este site; depois recarregue a página. Precisa de ajuda? <a href="/suporte">Suporte</a>.
    </div>
  </noscript>
  ${showBanner ? `<div class="photos-banner" id="photos-banner">
    <div class="banner-inner">
      <span class="banner-dot"></span>
      <span class="banner-text"><strong>${bannerText}</strong> <span class="banner-time" id="banner-time"></span></span>
    </div>
  </div>` : ''}

  <header class="hero-stage">
    ${heroHTML}
    <a href="/" class="back-pill" aria-label="Voltar para todos os projetos">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
      <span>Todos os projetos</span>
    </a>
  </header>

  <main>
    <div class="meta">
      ${tagsDoTopo}
    </div>
    <h1>${escape(event.title)}</h1>
    ${event.longDescription ? `<div class="desc">${escape(event.longDescription)}</div>` : ''}
    ${maisVideosHTML}
    ${faixaHTML}

    <div class="drive-wrap">
      ${event.comingSoon
        ? `<button type="button" class="btn-drive btn-soon" data-action="openSoonModal">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            As fotos virão em breve
          </button>`
        : temGaleria
          ? `${galeriaPublica
              ? `<a class="btn-drive" href="/galeria/${escape(event.slug)}" data-action="openGaleria">`
              : '<button type="button" class="btn-drive" data-action="openGaleria">'}
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/></svg>
            Ver e baixar as fotos
          ${galeriaPublica ? '</a>' : '</button>'}`
          : `<button class="btn-drive" data-action="openModal">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/></svg>
            ${ctaLabel}
          </button>`}
    </div>

    <div class="credits">
      <div class="credits-title">Créditos</div>
      <div class="credits-list">
        ${event.eventCredits ? `<span>Em colaboração com: <strong>${escape(event.eventCredits)}</strong></span>` : ''}
        ${safeUrl(event.projectUrl) ? `<a href="${escape(safeUrl(event.projectUrl))}" target="_blank" rel="noopener" class="credit-link"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5"/></svg><span>${escape(event.projectUrl)}</span></a>` : ''}
        ${igCreditButtonHTML('1')}
      </div>
    </div>
  </main>

  <footer>
    <a href="/" class="footer-brand">fotos · Luca F. Chala</a>
    <div class="footer-actions-primary">
      <button class="action-btn" id="btn-share-native" style="display:none" data-action="doNativeShare">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
        Compartilhar
      </button>
      <!-- encodeURIComponent ANTES do escape(), e os dois são necessários: o
           valor vai para dentro de uma query string que também é atributo HTML.
           Só com escape() um "&" no título virava "&amp;", que o WhatsApp lê
           como fim do parâmetro — "Turma A & B" chegava como "Veja as fotos de
           Turma A " e o resto da frase, com o link, sumia. -->
      <a href="https://wa.me/?text=${escape(encodeURIComponent(`Veja as fotos de ${event.title} em ${SITE_URL.replace(/^https:\/\//, '')}/${event.slug}`))}" target="_blank" rel="noopener" class="action-btn" id="btn-share-wa">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 104 16.1L2 22z"/></svg>
        WhatsApp
      </a>
      <button class="action-btn" id="btn-copy-link" style="display:none" data-action="copyLink">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
        <span id="copy-label">Copiar link</span>
      </button>
      <button class="action-btn" data-action="openRemModal">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
        Solicitar remoção de foto
      </button>
    </div>
    ${footerLegalLinksHTML()}
  </footer>

  ${temGaleria ? `<button class="sticky-cta" id="sticky-cta" data-action="openGaleria">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/></svg>
    Ver e baixar as fotos
  </button>` : !event.comingSoon ? `<button class="sticky-cta" id="sticky-cta" data-action="openModal" aria-label="${ctaLabel}">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/></svg>
    ${ctaLabel}
  </button>` : ''}

  <!-- DRIVE MODAL -->
  <div class="modal-ov${galeriaPublica ? ' galeria-livre' : ''}" id="modal">
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="modal-titulo">
      <div class="modal-head">
        <h2 id="modal-titulo" tabindex="-1">${temGaleria ? '<span class="so-galeria">Ver e baixar as fotos</span>' : ''}<span class="so-drive">${ctaLabel}</span></h2>
        <button class="m-close" data-action="closeModal" aria-label="Fechar">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="guide-box">
        <div class="destaques">
          ${temGaleria ? `<p class="destaque so-galeria"><span class="destaque-ic" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/><line x1="2" y1="2" x2="22" y2="22"/></svg></span><span><strong>Sem print, por favor.</strong> Baixe a foto: o print perde qualidade e resolução.</span></p>` : ''}
          ${igCreditButtonHTML('2', 'Postou? Marque')}
        </div>
        ${temGaleria ? `<div class="so-galeria">
          <div class="guide-title">Como funciona</div>
          <ol class="passos-baixar" aria-label="Como baixar">
            <li><span>Toque numa foto para ver grande.</span></li>
            <li><span>Marque as que quiser com o <strong>coração</strong>.</span></li>
            <li><span>Em <strong>Favoritas</strong>, toque em <strong>Baixar</strong> (ou use <strong>Baixar tudo</strong>).</span></li>
          </ol>
        </div>` : ''}
        <div class="guide-title so-drive">Antes de acessar</div>
        <p class="guide-note so-drive">Baixe as fotos pelo Google Drive — <strong>evite print de tela</strong>, a foto perde qualidade e resolução. Baixar direto do Drive garante o arquivo original.</p>
        <p class="guide-note so-drive">Não compartilhe o link do Drive diretamente — quem tiver esse link consegue acessar. Para compartilhar esta galeria, use o botão <strong>Compartilhar</strong> no rodapé da página.</p>
        ${event.eventCredits ? `<p class="guide-note guide-credit">Em colaboração com: <strong>${escape(event.eventCredits)}</strong></p>` : ''}
      </div>
      <div id="drive-adblock" class="adblock-warn" style="display:none">
        <strong>Bloqueador de anúncios detectado.</strong> Você ainda pode acessar as fotos, mas a verificação de segurança não carregou. Para registrarmos seu consentimento de uso de imagem corretamente, recomendamos <button type="button" data-action="reload">desativar o bloqueador e recarregar</button> (e ativar o JavaScript, caso esteja desativado).
      </div>
      <div id="drive-gate">
        <!--
          Nome vem ANTES do aceite de propósito: marcar o aceite dispara o
          pedido na hora (maybeFetchDriveLink lê o campo naquele instante), e
          com o campo embaixo o texto digitado depois do aceite era descartado
          em silêncio — o estado já ficava "ready" e não há um segundo pedido.
        -->
        <div class="gate-aceite">
        <button type="button" id="drive-name-toggle" class="drive-name-toggle" style="margin-top:0;margin-bottom:.625rem" data-action="toggleDriveName">+ incluir meu nome (opcional)</button>
        <div id="drive-name-wrap" class="rem-field" style="display:none;margin-top:0;margin-bottom:.75rem">
          <input type="text" id="drive-name" placeholder="Seu nome (opcional)" maxlength="120" autocomplete="name" aria-label="Seu nome" data-onchange="onDriveConsent">
          <p id="drive-name-nota" class="drive-name-nota" style="display:none">Sem a verificação de segurança, este álbum pede o seu nome para o registro do aceite.</p>
        </div>
        ${declaration ? `<label class="drive-consent">
          <input type="checkbox" id="drive-declaration" data-onchange="onDriveConsent">
          <span>${escape(declaration)}</span>
        </label>` : ''}
        <label class="drive-consent">
          <input type="checkbox" id="drive-consent" data-onchange="onDriveConsent">
          <span>Li e aceito os <a href="/termos" target="_blank" rel="noopener">Termos de Uso</a> e autorizo o uso da minha imagem conforme descrito neles.</span>
        </label>
        <p id="drive-gate-hint" style="display:none"></p>
        </div>
        <div id="drive-verify-error" class="drive-verifying gate-aceite" style="display:none">
          <p class="dv-msg">Verificação de segurança demorando mais que o esperado. Desative o bloqueador de anúncios ou a VPN para este site e recarregue a página — ou <button type="button" data-action="showDriveEmail" class="dv-retry">receba um código por e-mail</button>.</p>
          <p class="dv-contact">Se continuar, <a href="/suporte">fale comigo</a> ou, se for urgente, <a href="https://wa.me/5511989211178" target="_blank" rel="noopener">me chame no WhatsApp</a>.</p>
        </div>
        <div id="drive-link-error" class="drive-verifying gate-aceite" style="display:none">
          <p class="dv-msg">Não foi possível liberar o acesso. <button type="button" data-action="retryDriveLink" class="dv-retry">Tentar novamente</button><span id="drive-email-offer"> ou <button type="button" data-action="showDriveEmail" class="dv-retry">receber um código por e-mail</button></span>.</p>
          <p class="dv-contact">Se persistir, <a href="/suporte">fale comigo</a> ou, se for urgente, <a href="https://wa.me/5511989211178" target="_blank" rel="noopener">me chame no WhatsApp</a>.</p>
        </div>
        <div id="drive-wait" class="drive-verifying gate-aceite" style="display:none" role="status" aria-live="polite">
          <p class="dv-wait">Muita gente acessando agora — liberando em <span id="drive-wait-s">5</span> s…</p>
        </div>
        <!--
          Último recurso (handleDriveCode): para quem não passa pelo Turnstile
          (VPN, bloqueador) ou esgotou as tentativas. O objetivo é a foto
          chegar; este caminho existe para ninguém de verdade ficar sem.
        -->
        <div id="drive-email" class="drive-email gate-aceite" style="display:none">
          <p class="de-note">Ao tocar em <strong>Enviar código</strong>, mandamos um código de 6 dígitos para o seu e-mail. Seu e-mail não é guardado pelo site.</p>
          <p id="drive-email-motivo" class="de-motivo" role="status" style="display:none"></p>
          <div class="de-row rem-field" style="margin-top:.5rem">
            <input type="email" id="drive-email-addr" placeholder="seu@email.com" autocomplete="email" inputmode="email" maxlength="254" aria-label="Seu e-mail">
            <button type="button" class="de-btn" id="drive-email-send" data-action="sendDriveCode">Enviar código</button>
          </div>
          <div class="de-row rem-field" id="drive-email-step2" style="display:none;margin-top:.5rem">
            <input type="text" id="drive-email-code" placeholder="000000" autocomplete="one-time-code" inputmode="numeric" maxlength="6" aria-label="Código recebido por e-mail">
            <button type="button" class="de-btn" id="drive-email-ok" data-action="confirmDriveCode">Liberar fotos</button>
          </div>
          <p id="drive-email-msg" class="de-msg" aria-live="polite"></p>
        </div>
        <div id="drive-refreshed-note" class="drive-verifying" style="display:none">
          <p class="dv-msg">Esta página ficou aberta por um tempo e precisou ser atualizada. É só confirmar de novo abaixo.</p>
        </div>
        ${galeriaPublica
          ? `<a id="galeria-link" href="/galeria/${escape(event.slug)}" class="btn-drive-go so-galeria"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/></svg>Abrir a galeria</a>`
          : ''}
        <div id="drive-links-wrap" class="drive-locked" style="margin-top:1rem">
        ${temGaleria && !galeriaPublica
          ? `<a id="galeria-link" href="#" class="btn-drive-go so-galeria" style="margin-top:0" data-action="galeriaLink">
              <span class="btn-icon"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-width="1.2"/></svg></span>
              <span class="btn-spin"><span class="spin"></span></span>
              Abrir a galeria
            </a>`
          : ''}
        ${event.driveUrlInstagram || hasVideos
          ? `<div class="drive-opts so-drive">
              <a id="drive-link" href="#" target="_blank" rel="noopener" class="btn-drive-opt" data-action="driveLink">
                <span class="btn-icon"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg></span>
                <span class="btn-spin"><span class="spin"></span></span>
                <div class="drive-opt-text">${hasVideos
                  ? '<strong>Fotos e vídeos</strong><span>Tudo, nos arquivos originais em alta qualidade</span>'
                  : '<strong>Resolução completa</strong><span>Arquivos originais em alta qualidade</span>'}</div>
              </a>
              ${event.driveUrlInstagram ? `<a id="drive-link-ig" href="#" target="_blank" rel="noopener" class="btn-drive-opt" data-action="driveLink">
                <span class="btn-icon"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="5"/><circle cx="17.5" cy="6.5" r="1.5" fill="currentColor" stroke="none"/></svg></span>
                <span class="btn-spin"><span class="spin"></span></span>
                <div class="drive-opt-text"><strong>Para o Instagram</strong><span>Já redimensionadas e prontas para postar</span></div>
              </a>` : ''}
              ${hasVideos ? `<a id="drive-link-videos" href="#" target="_blank" rel="noopener" class="btn-drive-opt" data-action="driveLink">
                <span class="btn-icon">${iconPlay()}</span>
                <span class="btn-spin"><span class="spin"></span></span>
                <div class="drive-opt-text"><strong>Só os vídeos</strong><span>Para quem já baixou as fotos</span></div>
              </a>` : ''}
            </div>`
          : `<a id="drive-link" href="#" target="_blank" rel="noopener" class="btn-drive-go so-drive" data-action="driveLink">
              <span class="btn-icon"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg></span>
              <span class="btn-spin"><span class="spin"></span></span>
              Ir para o Google Drive
            </a>`}
        </div>
        <p class="drive-dl-tip so-drive">No Drive, selecione todas as fotos (ícone ⋮ ou Ctrl/Cmd+A) e use <strong>"Fazer download"</strong> para baixar tudo de uma vez em um .zip.</p>
        <p class="drive-consent-note gate-aceite">Ao acessar, registramos data, hora e dados técnicos do acesso para comprovação, conforme a <a href="/privacidade" target="_blank" rel="noopener">Política de Privacidade</a>.</p>
      </div>
    </div>
  </div>

  <!-- REMOVAL MODAL -->
  <div class="modal-ov" id="rem-modal">
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="rem-titulo">
      <div class="modal-head">
        <h2 id="rem-titulo" tabindex="-1">Solicitar remoção de foto</h2>
        <button class="m-close" data-action="closeRemModal" aria-label="Fechar">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <div id="rem-form">
        <p class="rem-intro">Identificou uma foto que quer remover? Preencha com suas informações de contato — analisaremos o pedido e você receberá uma confirmação por e-mail. <strong style="color:var(--text-muted)">Respondemos em até ${PEDIDO_PRAZO_DIAS} dias.</strong></p>

        <div class="rem-field">
          <span class="rem-lbl" id="rem-method-lbl">Identificar a foto por</span>
          <div class="radio-group" role="radiogroup" aria-labelledby="rem-method-lbl">
            <label class="radio-opt">
              <input type="radio" name="rem-method" value="url" checked data-onchange="updateRemMethod">
              <span>Link da foto na galeria</span>
            </label>
            <label class="radio-opt">
              <input type="radio" name="rem-method" value="number" data-onchange="updateRemMethod">
              <span>Número da foto</span>
            </label>
            <label class="radio-opt">
              <input type="radio" name="rem-method" value="upload" data-onchange="updateRemMethod">
              <span>Enviar a foto (até 2 MB)</span>
            </label>
          </div>
        </div>

        <div id="rem-number-field" class="rem-field" style="display:none">
          <label for="rem-number">Número da foto</label>
          <input type="number" id="rem-number" min="1" placeholder="Ex: 12">
        </div>
        <div id="rem-url-field" class="rem-field">
          <label for="rem-url">Link da foto (abra a foto na galeria e toque em Compartilhar)</label>
          <input type="url" id="rem-url" placeholder="https://.../galeria/...?foto=...">
        </div>
        <div id="rem-upload-field" class="rem-field" style="display:none">
          <label for="rem-file">Foto</label>
          <!-- Lista explícita, e não image/*: o servidor recusa o que não
               consegue limpar de metadados, e a lista é exatamente o que o
               strip sabe limpar hoje. HEIC entra desde que o strip aprendeu
               ISO-BMFF — era o formato que o iPhone oferecia para depois levar
               415. -->
          <input type="file" id="rem-file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,image/gif">
        </div>

        <div class="rem-field">
          <label for="rem-motivo">Motivo <span class="rem-obrig" aria-hidden="true">*</span></label>
          <select id="rem-motivo" required aria-describedby="rem-error">${MOTIVOS_HTML}</select>
        </div>

        <div class="rem-field">
          <label for="rem-email">E-mail <span class="rem-obrig" aria-hidden="true">*</span></label>
          <input type="email" id="rem-email" placeholder="seu@email.com" autocomplete="email" required aria-describedby="rem-error">
        </div>
        <div class="rem-field">
          <label for="rem-phone">Telefone <span class="rem-obrig" aria-hidden="true">*</span> <span style="color:var(--text-dim);font-size:.65rem">(com DDD)</span></label>
          <input type="tel" id="rem-phone" placeholder="(11) 99999-9999" autocomplete="tel" required aria-describedby="rem-error">
        </div>
        <div class="rem-field">
          <label for="rem-message">Mensagem <span style="color:var(--text-dim)">(opcional)</span></label>
          <textarea id="rem-message" maxlength="1000" placeholder="Se quiser, conte mais…"></textarea>
        </div>

        <p style="font-size:.68rem;color:var(--text-dim);line-height:1.5;margin-top:1rem">Seus dados (e-mail e telefone) são usados exclusivamente para processar esta solicitação e não são compartilhados com terceiros.</p>
        <label style="display:flex;align-items:flex-start;gap:.5rem;margin-top:1rem;cursor:pointer">
          <input type="checkbox" id="rem-consent" style="width:16px;height:16px;accent-color:var(--text);flex-shrink:0;margin-top:2px">
          <span style="font-size:.72rem;color:var(--text-muted);line-height:1.5">Li e concordo com a <a href="/privacidade" target="_blank" rel="noopener" style="color:var(--text-2)">política de privacidade</a> e os <a href="/termos" target="_blank" rel="noopener" style="color:var(--text-2)">termos de uso</a>, e autorizo o uso dos meus dados para processar esta solicitação.</span>
        </label>
        <div id="rem-adblock" class="adblock-warn" style="display:none">
          <strong>Bloqueador de anúncios detectado.</strong> A verificação de segurança necessária para enviar esta solicitação não carregou. Desative o bloqueador para este site e ative o JavaScript (caso esteja desativado), depois <button type="button" data-action="reload">recarregue a página</button>. Se preferir, fale pelo <a href="https://wa.me/5511989211178" target="_blank" rel="noopener">WhatsApp</a>.
        </div>
        ${honeypotFieldHTML()}
        <div id="rem-turnstile" style="margin-top:1rem"></div>
        <div id="rem-error" class="form-error" role="alert" style="display:none"></div>
        <p id="rem-espera" class="rem-espera" aria-live="polite" hidden></p>
        <div class="rem-sheet-foot">
          <button class="btn-rem-cancel" data-action="closeRemModal">Cancelar</button>
          <button class="btn-rem-submit" id="rem-submit" data-action="submitRemoval" aria-describedby="rem-espera" disabled>Enviar solicitação</button>
        </div>
      </div>

      <div id="rem-success" class="rem-success" tabindex="-1" style="display:none">
        <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" display="block" style="margin:0 auto"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11 14 15 10"/></svg>
        Solicitação enviada!<br>
        <span style="font-size:.8rem;color:var(--ok-text-muted)">Respondemos em até ${PEDIDO_PRAZO_DIAS} dias, no e-mail que você informou.</span>
      </div>
    </div>
  </div>

  ${event.comingSoon ? `<!-- COMING SOON MODAL -->
  <div class="modal-ov" id="soon-modal">
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-label="Fotos em breve">
      <div class="modal-head">
        <h2 id="soon-titulo" tabindex="-1">Fotos em breve</h2>
        <button class="m-close" data-action="closeSoonModal" aria-label="Fechar">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      ${eventIsFuture
        ? `<p class="rem-intro">Opa, parece que você está adiantando! Esse evento ainda nem aconteceu — as fotos aparecem por aqui depois dele.</p>`
        : `<p class="rem-intro">Poxa, as fotos deste evento ainda não estão prontas. Peço desculpas pela demora — elas devem ficar disponíveis em breve.</p>
        <a href="/suporte" class="btn-drive-go" style="text-decoration:none">Falar comigo</a>`}
    </div>
  </div>` : ''}

  <!-- LIGHTBOX -->
  <div class="modal-ov lightbox-ov" id="lightbox" role="dialog" aria-modal="true" aria-label="Foto ampliada">
    <button class="lb-close" id="lb-fechar" data-action="closeLightbox" aria-label="Fechar">×</button>
    <button class="c-btn lb-prev" data-action="cGoPrev" aria-label="Anterior" style="display:none">
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
    </button>
    <img id="lb-img" alt="">
    <button class="c-btn lb-next" data-action="cGoNext" aria-label="Próxima" style="display:none">
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
    </button>
    <div class="c-count" id="lb-count" style="display:none"></div>
  </div>

  <aside class="cookie-notice" id="cookie-notice" aria-label="Aviso de cookies">
    <span>Usamos cookies essenciais e medição anônima de acesso. <a href="/privacidade">Saiba mais</a>.</span>
    <button id="cookie-ok" type="button">Entendi</button>
  </aside>
  <script nonce="${nonce}">
    // Daqui até o fecha-script tudo vive dentro de um template literal: uma
    // crase solta, em comentário ou string, encerra a string e quebra o módulo.
    const EVENT_SLUG     = ${slugJSON};
    const TEM_GALERIA    = ${temGaleria ? 'true' : 'false'};
    const GALERIA_LIVRE  = ${galeriaPublica ? 'true' : 'false'};
    const EVENT_TITLE    = ${jsonParaScript(event.title || '')};
    // Nonce assinado para ESTE slug — impede que um token Turnstile válido
    // seja reaproveitado pra varrer os slugs do site sem carregar a página.
    // Vazio quando SIGNING_SECRET não está configurado (ver signingSecret em src/respostas.js).
    const DRIVE_NONCE    = ${JSON.stringify(driveNonce || '')};
    // Álbum de família ou privado (#146): sem o Turnstile, o portão pede o
    // nome antes de liberar, e o servidor recusa sem ele. Com o Turnstile, ou
    // pelo código por e-mail, o nome segue opcional.
    const NOME_SEM_VERIFICACAO = ${restrictedAccess ? 'true' : 'false'};
    const NOME_MIN = ${NOME_CONSENTIMENTO_MIN};
    // Mesma ideia para o formulário de remoção, com um piso de idade: um envio
    // que chega menos de 3 s depois de a página ser servida é automação.
    const REMOVAL_FORM_TOKEN = ${JSON.stringify(removalFormToken || '')};
    // Largura das fotos para ESTA tela, na mesma escada do srcset da 1ª foto
    // (PHOTO_WIDTHS): a menor que cobre a caixa em pixels físicos (largura CSS
    // × devicePixelRatio) — nunca por modelo de aparelho, então Android e
    // iPhone seguem o mesmo critério. A caixa do carrossel e a do lightbox
    // ocupam a largura da janela inteira (100vw), daí innerWidth. A conta é
    // refeita a cada troca de foto: um tablet girado, ou o lightbox aberto
    // com o celular deitado, pede a largura da janela de AGORA, não a da
    // carga. O servidor manda tudo na maior largura; aqui só troca a largura, e
    // só na rota do site (/f/, capaDoSite) e no lh3: outra URL passa intacta.
    const PHOTO_WS = ${JSON.stringify(PHOTO_WIDTHS)};
    const PHOTO_MAX_SUFFIX = '=w' + PHOTO_WS[PHOTO_WS.length - 1];
    const LH3 = 'https://lh3.googleusercontent.com/d/';
    // ---- escolha da largura (início) ----
    // Funções puras: tests/capas.test.js as executa como saem da página.
    function larguraParaTela(cssW, dpr, ws) {
      const need = cssW * (dpr || 1);
      for (let i = 0; i < ws.length; i++) if (need <= ws[i]) return ws[i];
      return ws[ws.length - 1];
    }
    // /f/<id>/<largura>[j]?k=…: o "j" pede JPEG, sem ele vem WebP.
    const ROTA_FOTO = /^(?:https?:[/][/][^/]+)?([/]f[/]([A-Za-z0-9_-]+)[/])([0-9]+)(j?)([?]k=.*)$/;
    function urlNaLargura(u, w, webp, lh3, maxSuffix) {
      const r = ROTA_FOTO.exec(u);
      if (r) return r[1] + w + (webp ? '' : 'j') + r[5];
      if (u.indexOf(lh3) !== 0 || u.slice(-maxSuffix.length) !== maxSuffix) return u;
      return u.slice(0, -maxSuffix.length) + '=w' + w + (webp ? '-rw' : '');
    }
    // A mesma foto, largura e formato direto do Google; '' se não é da rota.
    function voltaAoLh3(u, lh3) {
      const r = ROTA_FOTO.exec(u || '');
      return r ? lh3 + r[2] + '=w' + r[3] + (r[4] ? '' : '-rw') : '';
    }
    // ---- escolha da largura (fim) ----
    const PHOTO_MAIORES = ${JSON.stringify(PHOTO_MAIORES)};
    const ALTS = ${altsJSON};
    // As URLs como o servidor mandou (na maior largura); a da vez sai de fotoUrl().
    const PHOTOS = ${photosJSON};
    // WebP: decide uma vez, por decodificação de verdade (não por user-agent —
    // Android e iPhone recebem o mesmo tratamento pelo que o navegador faz).
    // Até decidir, nada é pré-carregado; decidido, as URLs do lh3 ganham -rw
    // e a vizinhança do carrossel é aquecida já no formato certo.
    let PHOTO_WEBP_READY = false, PHOTO_WEBP = false;
    function fotoUrl(i) {
      return urlNaLargura(PHOTOS[i], larguraParaTela(innerWidth, window.devicePixelRatio, PHOTO_WS), PHOTO_WEBP, LH3, PHOTO_MAX_SUFFIX);
    }
    (function() {
      const t = new Image();
      function pronto(ok) {
        if (PHOTO_WEBP_READY) return;
        PHOTO_WEBP_READY = true;
        PHOTO_WEBP = !!ok;
        if (document.getElementById('carousel')) preloadAround();
      }
      t.onload = function() { pronto(t.width === 1); };
      t.onerror = function() { pronto(false); };
      t.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
    })();
    const ALERT_ADDED_AT = ${alertAddedAtJSON};
    const ALERT_EXPIRES  = ${alertExpiresJSON};

    let lastFocused = null;
    // Foto corrente do carrossel/lightbox. Declarada aqui em cima, antes de
    // qualquer função que a leia: o clique delegado logo abaixo já a usa.
    let cur = 0;
    // Lightbox ampliado? O clique delegado também lê (fora da foto só fecha sem zoom).
    let lbZoomed = false;

${SUBIDA_JS}${PIXELS_JS}    // ---- a foto que sobe de resolução ----
    const subida = subidaDeFoto();
    const LB_ZOOM = 2.2;
    // A largura que o endereço pede; 0 = foto de fora, que não tem versões.
    function larguraDaUrl(u) {
      const r = ROTA_FOTO.exec(u || '');
      const m = r ? [0, r[3]] : /=w([0-9]+)(?:-rw)?$/.exec(u || '');
      return m ? Number(m[1]) : 0;
    }
    // Leva o <img> para a versão que cobre a foto com esse zoom. Parada na tela (zoom 1),
    // espera um instante e só com a rede boa; ampliada, na hora.
    function sobeFoto(img, zoom) {
      const i = cur, tem = larguraDaUrl(img.currentSrc || img.src);
      subida.agenda(function(maior) {
        if (!tem || !img.naturalWidth || (zoom === 1 && (lbZoomed || redeLenta()))) return false;
        const px = pixelsNaTela(img) * zoom;
        const w = larguraQueCobre(px, redeLenta() ? PHOTO_MAIORES.slice(0, 1) : PHOTO_MAIORES);
        if (px <= tem || w <= tem) return false;
        maior.src = urlNaLargura(PHOTOS[i], w, PHOTO_WEBP, LH3, PHOTO_MAX_SUFFIX);
        return true;
      }, function(maior) {
        if (cur !== i || lbZoomed !== (zoom > 1)) return;
        soltaSrcset(img);
        img.src = maior.src;
      }, zoom > 1 ? 0 : undefined);
    }
    // A que está à vista: a ampliada ou a da página. Depois do carregamento, para a
    // maior não disputar a rede com o resto da página.
    function fotoParada(img) {
      const aberto = document.getElementById('lightbox').classList.contains('open');
      if (!img || aberto !== (img.id === 'lb-img')) return;
      if (document.readyState === 'complete') sobeFoto(img, 1);
      else addEventListener('load', function() { sobeFoto(img, 1); }, { once: true });
    }

    // ---- Delegated handlers (CSP: no inline on* attributes) ----
    // 'load'/'error' don't bubble, but a capture-phase listener on document
    // still sees them on the way down — and this script runs synchronously
    // before the event loop gets a chance to fire any queued load/error task
    // for images already in the markup above, so nothing is missed.
    function heroImgError(el) { el.style.opacity = '0'; }
    // O srcset e o <source> WebP só servem à 1ª foto, no endereço em que o
    // servidor os montou; com eles presentes o browser ignoraria a troca de src.
    function soltaSrcset(img) {
      img.removeAttribute('srcset');
      if (img.parentNode && img.parentNode.nodeName === 'PICTURE') {
        img.parentNode.querySelectorAll('source').forEach(function(so) { so.remove(); });
      }
    }
    // Volta segura das capas (#137): a rota /f/ falhou (Worker, KV ou R2 com
    // problema, ou a capa trocada há segundos), então a foto vem do lh3, como
    // era antes. As outras também, até recarregar: insistir na rota custaria um
    // pedido perdido por foto. O lh3 falhando, segue o erro de sempre.
    function capasNoLh3() {
      for (let i = 0; i < PHOTOS.length; i++) PHOTOS[i] = voltaAoLh3(PHOTOS[i], LH3) || PHOTOS[i];
    }
    function voltaCapa(img) {
      const u = img.nodeName === 'IMG' ? voltaAoLh3(img.currentSrc || img.src, LH3) : '';
      if (!u) return false;
      capasNoLh3();
      soltaSrcset(img);
      img.src = u;
      return true;
    }
    // Vídeo sem a miniatura grande: o YouTube responde 404 com uma imagem cinza
    // de 120×90, que o navegador desenha como se fosse boa. A proporção entrega
    // (a grande é 16:9). Sem o srcset, vale a pequena do src.
    function conferirCapaDeVideo(img, falhou) {
      if (!img.hasAttribute('srcset') || img.currentSrc.indexOf('/maxresdefault.') < 0) return false;
      if (!falhou && img.naturalWidth >= img.naturalHeight * 1.5) return false;
      img.removeAttribute('srcset');
      return true;
    }
    // Troca a miniatura pelo player. O ID sai do data-yt, que o servidor só
    // escreve depois de validar o formato.
    function playVideo(el) {
      var id = el.dataset.yt;
      // A capa troca o #yt-hero; os demais vídeos (#209), a própria caixa.
      var hero = document.getElementById(el.dataset.alvo || 'yt-hero');
      if (!hero || !/^[A-Za-z0-9_-]{11}$/.test(id || '')) return;
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1';
      f.title = el.getAttribute('aria-label') || 'Vídeo';
      f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      hero.replaceChildren(f);
      f.focus();
    }
    function cImgLoad(el) { el.style.opacity = '1'; if (window.cImgSettled) cImgSettled(); }
    function cImgError(el) { el.style.opacity = '0'; if (window.cImgSettled) cImgSettled(); }
    document.addEventListener('error', function(e) {
      var t = e.target;
      if (!t || !t.dataset) return;
      if (voltaCapa(t)) return;
      if (t.dataset.onload === 'conferirCapaDeVideo' && conferirCapaDeVideo(t, true)) return;
      if (t.dataset.onerror === 'heroImgError') heroImgError(t);
      else if (t.dataset.onerror === 'cImgError') cImgError(t);
    }, true);
    document.addEventListener('load', function(e) {
      var t = e.target;
      if (!t || !t.dataset) return;
      if (t.dataset.onload === 'cImgLoad') cImgLoad(t);
      else if (t.dataset.onload === 'conferirCapaDeVideo') conferirCapaDeVideo(t, false);
      if (t.id === 'c-img' || t.id === 'lb-img' || t.closest('.hero-foto')) fotoParada(t);
    }, true);
    // A capa pode ter falhado antes de este script existir: a rota é do próprio
    // site, e um 404 volta mais rápido que o resto da página.
    document.querySelectorAll('.hero-foto img, #c-img').forEach(function(img) {
      if (img.complete && !img.naturalWidth) voltaCapa(img);
      else if (img.complete) fotoParada(img);
    });
    document.querySelectorAll('#yt-hero img').forEach(function(img) {
      if (img.complete) conferirCapaDeVideo(img, !img.naturalWidth);
    });
    document.addEventListener('click', function(e) {
      var t = e.target;
      // Modal-scrim clicks: only when the click lands on the scrim itself
      // (not the sheet) — the check the old per-modal ovClick() helpers did.
      if (t.id === 'modal') { closeModal(); return; }
      // Tocar fora do formulário de remoção só fecha se nada foi digitado:
      // no celular o toque fora é acidental e apagaria um formulário longo.
      if (t.id === 'rem-modal') { if (!remTemDados()) closeRemModal(); return; }
      if (t.id === 'soon-modal') { closeSoonModal(); return; }
      if (t.id === 'lightbox') { closeLightbox(); return; }
      if (t.id === 'lb-img' && !lbZoomed && lbForaDaFoto(t, e.clientX, e.clientY)) { closeLightbox(); return; }
      var el = t.closest('[data-action]');
      if (!el) return;
      switch (el.dataset.action) {
        case 'openSoonModal': openSoonModal(); break;
        case 'openModal': openModal('drive'); break;
        case 'openGaleria': e.preventDefault(); openModal('galeria'); break;
        case 'galeriaLink': onGaleriaLinkClick(e); break;
        case 'closeModal': closeModal(); break;
        case 'doNativeShare': doNativeShare(); break;
        case 'copyLink': copyLink(); break;
        case 'openRemModal': openRemModal(); break;
        case 'closeRemModal': closeRemModal(); break;
        case 'submitRemoval': submitRemoval(); break;
        case 'closeSoonModal': closeSoonModal(); break;
        case 'closeLightbox': closeLightbox(); break;
        case 'toggleDriveName': toggleDriveName(); break;
        case 'retryDriveLink': retryDriveLink(); break;
        case 'showDriveEmail': showDriveEmail(); break;
        case 'sendDriveCode': sendDriveCode(); break;
        case 'confirmDriveCode': confirmDriveCode(); break;
        case 'reload': location.reload(); break;
        case 'cGoPrev': cGo(-1); break;
        case 'cGoNext': cGo(1); break;
        case 'cGoto': cGoto(parseInt(el.dataset.i, 10)); break;
        case 'openLightbox': openLightbox(el.dataset.i !== undefined ? parseInt(el.dataset.i, 10) : cur); break;
        // onDriveLinkClick() already calls e.preventDefault() itself when the
        // link isn't ready yet (same as the old onclick="return …" pattern).
        case 'driveLink': onDriveLinkClick(e); break;
        case 'playVideo': e.preventDefault(); playVideo(el); break;
      }
    });
    document.addEventListener('change', function(e) {
      var el = e.target.closest('[data-onchange]');
      if (!el) return;
      switch (el.dataset.onchange) {
        case 'onDriveConsent': onDriveConsent(); break;
        case 'updateRemMethod': updateRemMethod(); break;
      }
    });
    document.addEventListener('keydown', function(e) {
      // Enter e espaço, como num botão. Sem o preventDefault o espaço rolava a página.
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var foto = e.target.closest('[data-keydown]');
      if (!foto) return;
      e.preventDefault();
      openLightbox(foto.dataset.keydown === 'openLightbox0' ? 0 : cur);
    });

    // ---- Ad-block / privacy-extension detection ----
    // Turnstile is what these extensions block; without it the Drive gate and
    // LGPD forms can't run their security check, so we surface a warning
    // instead of letting the flow fail silently. (window.__tsBlocked is also
    // set by tsFim(false), below.)
    window.__tsBlocked = window.__tsBlocked || false;
    function tsUnavailable() { return window.__tsBlocked || typeof turnstile === 'undefined'; }

    // ---- Turnstile sob demanda ----
    // O script do Turnstile custava ~0,5–1 s de thread principal no celular
    // logo na abertura (o grosso do TBT do PageSpeed), para um portão que a
    // maioria nem abre — no álbum público o caminho principal é a galeria.
    // Agora ele só carrega com um sinal de intenção: o primeiro toque, tecla
    // ou rolagem na página (o desafio ainda fica pronto antes de a pessoa
    // chegar aos Termos, como o pré-aquecimento de antes), ou abrir o portão
    // ou o formulário de remoção direto. Quem espera o script passa por
    // comTurnstile(): roda na hora se ele já carregou (ou já falhou), senão
    // quando terminar. Falhou (bloqueador, rede) = window.__tsBlocked, o mesmo
    // caminho de antes: aviso, 'noscript', código por e-mail.
    const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    let tsEstado = 'fora'; // 'fora' | 'carregando' | 'pronto' | 'falhou'
    const tsEspera = [];
    function tsFim(ok) {
      if (tsEstado === 'pronto' || tsEstado === 'falhou') return;
      tsEstado = ok ? 'pronto' : 'falhou';
      if (!ok) window.__tsBlocked = true;
      else initDriveTurnstile();
      tsEspera.splice(0).forEach(function(f) { f(); });
    }
    function carregaTurnstile() {
      if (tsEstado !== 'fora') return;
      tsEstado = 'carregando';
      const sc = document.createElement('script');
      sc.src = TS_SRC;
      sc.async = true;
      // Carregou mas não definiu o objeto (extensão que troca o script): falhou.
      sc.onload = function() { tsFim(typeof turnstile !== 'undefined'); };
      sc.onerror = function() { tsFim(false); };
      document.head.appendChild(sc);
    }
    function comTurnstile(fn) {
      if (tsEstado === 'pronto' || tsEstado === 'falhou') { fn(); return; }
      tsEspera.push(fn);
      carregaTurnstile();
    }
    ['pointerdown', 'touchstart', 'keydown', 'scroll'].forEach(function(ev) {
      addEventListener(ev, carregaTurnstile, { once: true, passive: true, capture: true });
    });
    function showAdblockWarn(id) { var el = document.getElementById(id); if (el) el.style.display = ''; }
    function hideAdblockWarn(id) { var el = document.getElementById(id); if (el) el.style.display = 'none'; }

    // ---- Banner ----
    function updateBanner() {
      const el = document.getElementById('banner-time');
      const banner = document.getElementById('photos-banner');
      if (!el || !ALERT_ADDED_AT) return;
      if (ALERT_EXPIRES && Date.now() > new Date(ALERT_EXPIRES).getTime()) {
        if (banner) banner.style.display = 'none';
        return;
      }
      const diff = Date.now() - new Date(ALERT_ADDED_AT).getTime();
      const mins  = Math.floor(diff / 60000);
      const hours = Math.floor(diff / 3600000);
      const days  = Math.floor(diff / 86400000);
      if (mins < 1)       el.textContent = '— agora mesmo';
      else if (mins < 60) el.textContent = \`— há \${mins} minuto\${mins !== 1 ? 's' : ''}\`;
      else if (hours < 24)el.textContent = \`— há \${hours} hora\${hours !== 1 ? 's' : ''}\`;
      else                el.textContent = \`— há \${days} dia\${days !== 1 ? 's' : ''}\`;
    }
    if (ALERT_ADDED_AT) { updateBanner(); setInterval(updateBanner, 60000); }

    // ---- Cookie / analytics notice ----
    try {
      if (!localStorage.getItem('fotos:cookie_notice')) {
        const cn = document.getElementById('cookie-notice');
        if (cn) cn.classList.add('show');
      }
    } catch(_) {}
    (function(){
      const ck = document.getElementById('cookie-ok');
      if (ck) ck.addEventListener('click', function(){
        try { localStorage.setItem('fotos:cookie_notice', '1'); } catch(_) {}
        const cn = document.getElementById('cookie-notice');
        if (cn) cn.classList.remove('show');
        updateStickyCta();
      });
    })();

    // ---- Back-pill carries the gallery's filter/search state, when the
    // visitor actually came from there — degrades to the plain "/" it already
    // has whenever the referrer isn't usable (typed URL, another site, or a
    // gallery visit with no active filter). ----
    (function() {
      try {
        if (!document.referrer) return;
        const ref = new URL(document.referrer);
        if (ref.origin === location.origin && ref.pathname === '/' && ref.search) {
          const bp = document.querySelector('.back-pill');
          if (bp) bp.href = '/' + ref.search;
        }
      } catch(_) {}
    })();

    // Chave pública do widget — a mesma de /suporte, de uma constante só (config.js).
    const TS_SITEKEY = ${JSON.stringify(TURNSTILE_SITE_KEY)};
    let driveWidgetId  = null;
    let driveTsToken   = '';
    let driveTimeout   = null;
    let driveLinkState = 'idle'; // idle | loading | ready | error
    // Tocou em "Abrir a galeria" antes de o acesso chegar: ela abre sozinha quando ele
    // chegar, em vez de pedir um segundo toque. Só a galeria: o Drive abre em aba nova, e
    // aba aberta sem toque o navegador bloqueia.
    let abreAoLiberar = false;
    let driveLinkResult = null;  // { driveUrl, driveUrlInstagram, driveUrlVideos } cached after a successful fetch
    let driveAttnTimer = null;
    // Depois de um erro, no máximo UMA tentativa sozinha; a seguinte só pelo
    // botão "Tentar novamente". Sem esse teto o laço era infinito: erro →
    // Turnstile renova a ficha → o callback refaz o pedido → erro de novo. Com
    // um 429 (público de evento no mesmo Wi-Fi) cada celular barrado virava um
    // pedido a cada ~2 s pela hora inteira — o bastante para esgotar as 100 mil
    // requisições/dia do plano gratuito e derrubar o site para todo mundo.
    let driveAutoRetry   = false; // a próxima ficha pode refazer o pedido sozinha?
    let driveAutoRetried = false; // a tentativa automática já foi gasta desde o último gesto?
    // 429 é diferente: o servidor diz QUANDO tentar (retryAfter, do balde de
    // fichas). A página espera esse tempo — com contagem na tela — e tenta de
    // novo sozinha, até DRIVE_MAX_WAITS vezes; daí em diante, botão e e-mail.
    // O ritmo é o do servidor, então a espera não vira martelada.
    const DRIVE_MAX_WAITS = 5;
    let driveWaits = 0;
    let driveWaitTimer = null;
    // Caminho do código por e-mail (driveTsToken === 'email').
    let driveEmailToken = '';
    let driveTsFailed = false; // o Turnstile já chamou o error-callback nesta página
    let driveEmailCode = '';
    let remWidgetId   = null;
    let remTsToken    = '';

    // ---- Pre-warm the Drive gate's Turnstile challenge as soon as the script
    // loads (first gesture), instead of waiting for the modal to open — by the time a visitor
    // taps "Acessar fotos" the token is usually already sitting ready, so the
    // gate reveals near-instantly instead of visibly resolving in front of them.
    function initDriveTurnstile() {
      if (tsUnavailable() || driveWidgetId !== null) return;
      driveWidgetId = turnstile.render('#drive-turnstile', {
        sitekey: TS_SITEKEY,
        appearance: 'interaction-only',
        execution: 'execute', // don't fire on render — we control the timing below
        callback: function(t) {
          driveTsToken = t;
          driveTsFailed = false;
          // Terms/button are already visible — this just clears the stuck-check
          // note (if it had fired) and lets the gate fetch the real link.
          revealDriveGate();
          maybeFetchDriveLink();
        },
        // VPN/bloqueador que quebra o desafio: lembra, para o modal já abrir
        // com a saída (código por e-mail) em vez de esperar os 9 s do timeout.
        'error-callback': function() { driveTsToken = ''; driveTsFailed = true; driveVerifyError(); },
        'expired-callback': function() { driveTsToken = ''; turnstile.execute(driveWidgetId); }, // silent refresh
      });
      turnstile.execute(driveWidgetId);
    }

    // ---- Janela das fotos: modo galeria ou Drive (Terms-gated, low-friction) ----
    // O portão (aceite + Turnstile) só arma quando o modo precisa dele: no
    // Drive sempre, na galeria só dos álbuns restritos. Trocar de modo com a
    // janela aberta não zera o aceite já dado.
    let portaoAtivo = false;
    function openModal(modo) {
      lastFocused = document.activeElement;
      clearCtaAttn();
      document.getElementById('modal').classList.add('open');
      document.body.style.overflow = 'hidden';
      updateStickyCta();
      setModoModal(modo === 'galeria' && TEM_GALERIA ? 'galeria' : 'drive');
    }
    function setModoModal(modo) {
      const m = document.getElementById('modal');
      const galeria = modo === 'galeria' && TEM_GALERIA;
      abreAoLiberar = false;
      m.classList.toggle('modo-galeria', galeria);
      if ((!galeria || !GALERIA_LIVRE) && !portaoAtivo) {
        portaoAtivo = true;
        iniciaPortao();
      }
      focaModo();
    }
    // Foco no botão que abre o que a pessoa escolheu, quando ele já vale; antes
    // disso, no título — senão o teclado e o leitor de tela ficam atrás da janela.
    function focaModo() {
      const galeria = document.getElementById('modal').classList.contains('modo-galeria');
      const alvo = document.getElementById(galeria ? 'galeria-link' : 'drive-link');
      if (alvo && ((galeria && GALERIA_LIVRE) || driveLinkState === 'ready')) { alvo.focus(); return; }
      if (!document.getElementById('modal').contains(document.activeElement)) document.getElementById('modal-titulo').focus();
    }
    function onGaleriaLinkClick(e) {
      if (driveLinkState !== 'ready') { e.preventDefault(); abreAoLiberar = handleBlockedDriveClick('só um instante: a galeria já abre'); return; }
      const gal = document.getElementById('galeria-link');
      // Liberou sem passe da galeria (servidor sem a chave da API do Drive):
      // o Drive é o caminho que sobra.
      if (!gal || gal.getAttribute('href') === '#') { e.preventDefault(); setModoModal('drive'); }
    }
    function iniciaPortao() {
      const consent = document.getElementById('drive-consent');
      const declaration = document.getElementById('drive-declaration');
      const nameWrap = document.getElementById('drive-name-wrap');
      if (nameWrap) nameWrap.style.display = 'none';
      const nameToggle = document.getElementById('drive-name-toggle');
      if (nameToggle) nameToggle.style.display = '';
      const nameInput = document.getElementById('drive-name');
      document.getElementById('drive-verify-error').style.display = 'none';
      // Fechada no meio da espera do 429: a contagem não fica para a próxima.
      clearInterval(driveWaitTimer);
      document.getElementById('drive-wait').style.display = 'none';
      hideAdblockWarn('drive-adblock');

      // Already granted earlier this page session — skip straight to ready,
      // no re-fetch, no re-wait.
      if (driveLinkResult) {
        if (consent) consent.checked = true;
        if (declaration) declaration.checked = true;
        driveLinkState = 'ready';
        setDriveLinkUI('ready', driveLinkResult);
        // O nome (se foi) já está no registro: nada de oferecer outra vez.
        if (nameWrap) nameWrap.style.display = '';
        lockDriveName();
        return;
      }

      if (nameInput) nameInput.value = '';
      if (consent) consent.checked = false;
      if (declaration) declaration.checked = false;
      driveLinkState = 'idle';
      setDriveLinkUI('idle');

      // Terms + button show immediately; Turnstile resolves invisibly in the
      // background. Only a stuck check (no token after 9s) surfaces a note —
      // it never hides the terms or button.
      clearTimeout(driveTimeout);
      driveTimeout = setTimeout(function() { if (!driveTsToken) driveVerifyError(); }, 9000);
      if (driveTsFailed && !driveTsToken) driveVerifyError();
      // O script pode ainda estar chegando (carrega sob demanda): a decisão
      // espera por ele — antes, abrir o portão antes de o script terminar
      // caía no 'noscript' sem precisar.
      comTurnstile(function() {
        if (!document.getElementById('modal').classList.contains('open') || driveLinkResult) return;
        // Only bypass when the Turnstile *script* can't load (e.g. blocked CDN) —
        // that must not brick delivery, so the server has its own (weaker,
        // rate-limited) path for this token value.
        if (tsUnavailable()) { showAdblockWarn('drive-adblock'); driveTsToken = 'noscript'; exigeNome(); maybeFetchDriveLink(); return; }
        if (driveTsToken) {
          // Pre-fetched while the page was idle — nothing left to wait for.
          clearTimeout(driveTimeout);
        }
        // else: initDriveTurnstile()'s callback is still resolving in the
        // background and will call revealDriveGate() once it lands.
      });
    }
    function revealDriveGate() {
      clearTimeout(driveTimeout);
      const e = document.getElementById('drive-verify-error'); if (e) e.style.display = 'none';
    }
    // Browser check is taking unusually long — surface a small note without
    // hiding the terms or the (still visibly-present) button.
    function driveVerifyError() {
      const e = document.getElementById('drive-verify-error'); if (e) e.style.display = '';
    }
    function onDriveConsent() {
      maybeFetchDriveLink();
    }
    // Fires the real gate: only requests the link once Turnstile + consent
    // (+ declaration, when required) are all satisfied — no click needed.
    function maybeFetchDriveLink() {
      if (driveLinkState === 'loading' || driveLinkState === 'ready' || driveLinkState === 'waiting') return;
      if (driveLinkState === 'error' && !driveAutoRetry) return; // ver driveAutoRetry
      const c = document.getElementById('drive-consent');
      const decl = document.getElementById('drive-declaration');
      const consentOk = c && c.checked && (!decl || decl.checked);
      if (consentOk && faltaNome()) {
        // O pedido sai quando o campo do nome muda (data-onchange), já com o
        // nome inteiro: disparar a cada tecla gravaria "Jo" no lugar de "João".
        showDriveHint('escreva o seu nome acima para liberar');
        const nomeEl = document.getElementById('drive-name');
        if (nomeEl) nomeEl.focus();
        return;
      }
      if (consentOk && driveTsToken !== '') {
        fetchDriveLink();
      } else if (consentOk) {
        // Just waiting on a Turnstile token — show the spinner instead of an
        // inert button; the callback re-calls this once the token lands.
        setDriveLinkUI('loading');
      }
    }
    function fetchDriveLink() {
      driveAutoRetry = false; // consumida: só um erro novo pode rearmar
      let status = 0;
      let errData = {};
      // Capturado agora: um callback atrasado do Turnstile pode trocar
      // driveTsToken enquanto o pedido está em voo.
      const viaEmail = driveTsToken === 'email';
      driveLinkState = 'loading';
      setDriveLinkUI('loading');
      const nameEl = document.getElementById('drive-name');
      const decl = document.getElementById('drive-declaration');
      fetch('/api/drive-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: EVENT_SLUG,
          turnstileToken: driveTsToken,
          emailToken: driveTsToken === 'email' ? driveEmailToken : undefined,
          emailCode: driveTsToken === 'email' ? driveEmailCode : undefined,
          driveNonce: DRIVE_NONCE,
          consent: true,
          declaration: decl ? decl.checked : undefined,
          name: nameEl ? nameEl.value : '',
        }),
      })
        .then(function(r) {
          // 410 = nonce da página venceu (aba aberta há horas), não erro do
          // visitante — reloadForFreshNonce() recarrega e o fluxo recomeça.
          if (r.status === 410) { reloadForFreshNonce(); return new Promise(function(){}); }
          status = r.status;
          if (r.ok) return r.json();
          return r.json().catch(function() { return {}; }).then(function(d) { errData = d || {}; return Promise.reject(); });
        })
        .then(function(data) {
          driveLinkResult = data;
          driveLinkState = 'ready';
          driveAutoRetried = false;
          driveWaits = 0;
          hideDriveEmail();
          // Solta a trava anti-laço: uma expiração futura na mesma aba ainda
          // pode se recuperar com uma recarga.
          try { sessionStorage.removeItem('fotos:drive_reloaded'); } catch(_) {}
          // Tranca só no sucesso — no erro o Turnstile renova o token e tenta
          // de novo, e essa tentativa ainda precisa poder levar um nome digitado.
          lockDriveName();
          setDriveLinkUI('ready', data);
        })
        .catch(function() {
          // Código por e-mail: o erro é da pessoa (código errado, vencido) e
          // a mensagem do servidor diz qual — nada de repetir sozinho.
          if (viaEmail) {
            driveLinkState = 'idle';
            if (driveTsToken === 'email') driveTsToken = '';
            setDriveLinkUI('idle');
            setDriveEmailBusy(false);
            driveEmailMsg(errData.error || 'Não foi possível confirmar o código. Tente de novo.');
            return;
          }
          // O servidor pediu o nome (álbum restrito sem o Turnstile, #146):
          // volta ao começo com o campo aberto. Não é erro, e não gasta a
          // tentativa automática.
          if (status === 400 && errData.campo === 'nome') {
            driveLinkState = 'idle';
            setDriveLinkUI('idle');
            exigeNome(true);
            showDriveHint(errData.error || 'escreva o seu nome acima para liberar');
            const nomeEl = document.getElementById('drive-name');
            if (nomeEl) nomeEl.focus();
            return;
          }
          // Passou do teto de álbuns restritos sem o Turnstile (#146): o
          // código por e-mail é o caminho, e já abre pronto para receber.
          if (status === 403 && errData.usarEmail) {
            driveLinkState = 'idle';
            setDriveLinkUI('idle');
            showDriveEmail();
            driveEmailMotivo(errData.error || 'Para abrir este álbum, receba um código por e-mail.');
            return;
          }
          // 429: espera o tempo que o servidor mandou e tenta de novo, com
          // contagem na tela. A ficha do Turnstile não foi gasta (o limite vem
          // antes do siteverify), então a mesma serve na próxima tentativa.
          if (status === 429 && driveWaits < DRIVE_MAX_WAITS) {
            driveWaits++;
            const espera = Math.max(1, Math.min(120, Number(errData.retryAfter) || 5)) + Math.random() * 3;
            driveLinkState = 'waiting';
            setDriveLinkUI('loading');
            driveWaitCountdown(espera);
            return;
          }
          driveLinkState = 'error';
          setDriveLinkUI('error');
          // O código por e-mail só aparece quando ELE resolve: verificação
          // recusada (403), limite (429), servidor fora (5xx) ou rede (0).
          // Projeto inexistente, aceite faltando etc. o código não conserta —
          // oferecer seria mandar a pessoa por um caminho que também recusa.
          const offer = document.getElementById('drive-email-offer');
          if (offer) offer.style.display = (status === 0 || status === 403 || status === 429 || status >= 500) ? '' : 'none';
          // 429 não se resolve em segundos — repetir sozinho só alimenta o
          // limite. Os demais erros (ficha recusada, rede) ganham uma
          // tentativa automática; daí em diante, só pelo botão.
          driveAutoRetry = status !== 429 && !driveAutoRetried;
          driveAutoRetried = true;
          // Turnstile tokens are single-use — this attempt already spent it.
          // Fetch a fresh one in the background, so the retry (automatic or
          // from the button) finds it ready.
          if (driveTsToken !== 'noscript') {
            driveTsToken = '';
            // Sem o reset, execute() devolve na hora a ficha já gasta, e todo
            // "Tentar novamente" repetia a mesma recusa.
            if (driveWidgetId !== null && !tsUnavailable()) { turnstile.reset(driveWidgetId); turnstile.execute(driveWidgetId); }
          }
        });
    }
    // Nonce da página vale 2h; recarregar busca um novo e deixa um bilhete
    // (drive_reopen) para reabrir o modal com aviso ao voltar. O aceite NÃO é
    // remarcado — consentimento tem que ser um ato afirmativo da pessoa.
    // drive_reloaded é a trava anti-laço: sem ela, o Chrome restaura o
    // checkbox marcado ao recarregar, o gate dispara sozinho, toma 410 de
    // novo e recarrega para sempre (visto acontecer com browser de verdade).
    function reloadForFreshNonce() {
      var alreadyTried = null;
      try { alreadyTried = sessionStorage.getItem('fotos:drive_reloaded'); } catch(_) {}
      if (alreadyTried === EVENT_SLUG) {
        // Recarregar não resolveu (segredo rotacionado, relógio torto, algo
        // fora do normal). Melhor a tela de erro, que oferece "tentar de novo"
        // e os contatos, do que recarregar a página eternamente.
        try {
          sessionStorage.removeItem('fotos:drive_reloaded');
          sessionStorage.removeItem('fotos:drive_reopen');
        } catch(_) {}
        driveLinkState = 'error';
        setDriveLinkUI('error');
        // O código por e-mail exige o mesmo nonce que acabou de falhar.
        const offer = document.getElementById('drive-email-offer');
        if (offer) offer.style.display = 'none';
        return;
      }
      try {
        sessionStorage.setItem('fotos:drive_reopen', EVENT_SLUG);
        sessionStorage.setItem('fotos:drive_reloaded', EVENT_SLUG);
      } catch(_) {}
      location.reload();
    }

    function maybeReopenAfterRefresh() {
      var flag = null;
      try {
        flag = sessionStorage.getItem('fotos:drive_reopen');
        sessionStorage.removeItem('fotos:drive_reopen');
      } catch(_) { return; }
      if (flag !== EVENT_SLUG) return;

      // O browser restaura o checkbox marcado ao recarregar — desmarcar evita
      // o gate disparar sozinho (metade do laço em reloadForFreshNonce) e
      // mantém o consentimento como um ato afirmativo da pessoa.
      var consent = document.getElementById('drive-consent');
      if (consent) consent.checked = false;
      var decl = document.getElementById('drive-declaration');
      if (decl) decl.checked = false;
      driveLinkState = 'idle';

      var note = document.getElementById('drive-refreshed-note');
      if (note) note.style.display = '';
      openModal(TEM_GALERIA ? 'galeria' : 'drive');
    }

    // Contagem do 429. Termina pondo o estado em 'idle' e pedindo de novo:
    // com ficha do Turnstile já na mão, sai na hora; sem, o callback dela pede.
    function driveWaitCountdown(segundos) {
      clearInterval(driveWaitTimer);
      const box = document.getElementById('drive-wait');
      const num = document.getElementById('drive-wait-s');
      const fim = Date.now() + segundos * 1000;
      function tick() {
        const falta = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
        if (num) num.textContent = String(falta);
        if (falta > 0) return;
        clearInterval(driveWaitTimer);
        if (box) box.style.display = 'none';
        if (driveLinkState !== 'waiting') return;
        driveLinkState = 'idle';
        maybeFetchDriveLink();
      }
      if (box) box.style.display = '';
      tick();
      driveWaitTimer = setInterval(tick, 500);
    }

    // ---- Código por e-mail (último recurso) ----
    function driveEmailMotivo(t) { const m = document.getElementById('drive-email-motivo'); if (m) { m.textContent = t; m.style.display = t ? '' : 'none'; } }
    function driveEmailMsg(t) { const m = document.getElementById('drive-email-msg'); if (m) m.textContent = t; }
    function setDriveEmailBusy(busy) {
      ['drive-email-send', 'drive-email-ok'].forEach(function(id) {
        const b = document.getElementById(id); if (b) b.disabled = busy;
      });
    }
    function hideDriveEmail() { const box = document.getElementById('drive-email'); if (box) box.style.display = 'none'; }
    function showDriveEmail() {
      ['drive-verify-error', 'drive-link-error', 'drive-wait'].forEach(function(id) {
        const el = document.getElementById(id); if (el) el.style.display = 'none';
      });
      clearInterval(driveWaitTimer);
      if (driveLinkState === 'waiting') driveLinkState = 'error';
      clearTimeout(driveTimeout);
      const box = document.getElementById('drive-email');
      if (box) box.style.display = '';
      const addr = document.getElementById('drive-email-addr');
      if (addr) addr.focus();
    }
    function sendDriveCode() {
      const addrEl = document.getElementById('drive-email-addr');
      const addr = addrEl ? String(addrEl.value || '').trim() : '';
      if (!addr || addr.indexOf('@') < 1) { driveEmailMsg('Digite um e-mail válido.'); if (addrEl) addrEl.focus(); return; }
      setDriveEmailBusy(true);
      driveEmailMsg('Enviando…');
      fetch('/api/drive-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: EVENT_SLUG, email: addr, driveNonce: DRIVE_NONCE }),
      })
        .then(function(r) {
          if (r.status === 410) { reloadForFreshNonce(); return new Promise(function(){}); }
          return r.json().catch(function() { return {}; }).then(function(d) { return { r: r, d: d || {} }; });
        })
        .then(function(x) {
          setDriveEmailBusy(false);
          if (!x.r.ok || !x.d.token) {
            driveEmailMsg(x.d.error || 'Não foi possível enviar o código. Tente de novo.');
            return;
          }
          driveEmailToken = x.d.token;
          const step2 = document.getElementById('drive-email-step2');
          if (step2) step2.style.display = '';
          driveEmailMsg('Código enviado para ' + addr + '. Confira também o spam. Vale por ' + Math.round((x.d.ttl || 900) / 60) + ' minutos.');
          const codeEl = document.getElementById('drive-email-code');
          if (codeEl) codeEl.focus();
        })
        .catch(function() { setDriveEmailBusy(false); driveEmailMsg('Sem conexão. Tente de novo.'); });
    }
    function confirmDriveCode() {
      const c = document.getElementById('drive-consent');
      const decl = document.getElementById('drive-declaration');
      if (!(c && c.checked) || (decl && !decl.checked)) {
        driveEmailMsg('Marque o aceite dos Termos acima e confirme de novo.');
        handleBlockedDriveClick();
        return;
      }
      const codeEl = document.getElementById('drive-email-code');
      const code = codeEl ? String(codeEl.value || '').replace(/[^0-9]/g, '') : '';
      if (code.length !== 6 || !driveEmailToken) { driveEmailMsg('O código tem 6 dígitos.'); if (codeEl) codeEl.focus(); return; }
      driveEmailCode = code;
      driveTsToken = 'email';
      setDriveEmailBusy(true);
      driveEmailMsg('Confirmando…');
      driveLinkState = 'idle';
      fetchDriveLink();
    }

    function retryDriveLink() {
      driveLinkState = 'idle';
      driveWaits = 0;
      driveAutoRetried = false; // gesto da pessoa: devolve a tentativa automática
      if (driveTsToken) maybeFetchDriveLink();
      else setDriveLinkUI('loading'); // waiting on a fresh token; retries itself once it lands
    }
    // Visible state of the link button(s): muted (.drive-locked) until the
    // real href lands, spinner (.drive-loading) while waiting on Turnstile or
    // the fetch. Once ready, an idle timer draws attention after a few seconds.
    function clearDriveAttn() {
      clearTimeout(driveAttnTimer);
      const wrap = document.getElementById('drive-links-wrap');
      if (wrap) wrap.classList.remove('drive-attn');
    }
    function setDriveLinkUI(state, data) {
      const wrap = document.getElementById('drive-links-wrap');
      const err = document.getElementById('drive-link-error');
      if (!wrap) return;
      clearDriveAttn();
      if (state === 'idle') {
        wrap.classList.add('drive-locked');
        wrap.classList.remove('drive-loading');
        if (err) err.style.display = 'none';
      } else if (state === 'loading') {
        wrap.classList.add('drive-locked', 'drive-loading');
        if (err) err.style.display = 'none';
      } else if (state === 'ready') {
        wrap.classList.remove('drive-locked', 'drive-loading');
        if (err) err.style.display = 'none';
        const primary = document.getElementById('drive-link');
        if (primary) primary.href = (data && data.driveUrl) || '#';
        const ig = document.getElementById('drive-link-ig');
        if (ig) ig.href = (data && data.driveUrlInstagram) || '#';
        const videos = document.getElementById('drive-link-videos');
        if (videos) videos.href = (data && data.driveUrlVideos) || '#';
        const gal = document.getElementById('galeria-link');
        if (gal && data && typeof data.galeriaUrl === 'string' && data.galeriaUrl.indexOf('/galeria/') === 0) {
          gal.href = data.galeriaUrl;
          if (abreAoLiberar) { abreAoLiberar = false; location.href = gal.href; }
        }
        focaModo();
        driveAttnTimer = setTimeout(function() { wrap.classList.add('drive-attn'); }, 7000);
      } else if (state === 'error') {
        abreAoLiberar = false;
        wrap.classList.add('drive-locked');
        wrap.classList.remove('drive-loading');
        if (err) err.style.display = '';
      }
    }
    function onDriveLinkClick(e) {
      if (driveLinkState !== 'ready') { e.preventDefault(); handleBlockedDriveClick(); return false; }
      clearDriveAttn();
      onDriveOpen();
      return true;
    }
    function showDriveHint(text) {
      const hint = document.getElementById('drive-gate-hint');
      if (!hint) return;
      hint.textContent = text;
      hint.style.display = '';
      clearTimeout(window.__driveHintTimer);
      window.__driveHintTimer = setTimeout(function() { hint.style.display = 'none'; }, 3500);
    }
    // Clicked while not ready: flash the checkboxes if terms aren't accepted,
    // otherwise it's just Turnstile/network still resolving — say so. Devolve se só
    // falta esperar.
    function handleBlockedDriveClick(espera) {
      const c = document.getElementById('drive-consent');
      const decl = document.getElementById('drive-declaration');
      const acceptOk = !!(c && c.checked) && (!decl || decl.checked);
      if (!acceptOk) {
        showDriveHint('você precisa aceitar os termos e declarações primeiro');
        document.querySelectorAll('.drive-consent').forEach(function(l) {
          l.classList.remove('flash-warn'); void l.offsetWidth; l.classList.add('flash-warn');
        });
      } else if (faltaNome()) {
        showDriveHint('escreva o seu nome acima para liberar');
      } else {
        showDriveHint(espera || 'só um instante, o acesso ainda está carregando');
        return true;
      }
      return false;
    }
    // Mesma regra de nomeDeConsentimento() no servidor (src/termos.js), presa
    // por um teste de par: 2+ caracteres, ao menos uma letra.
    function nomeOk(v) {
      const s = String(v || '').trim();
      return s.length >= NOME_MIN && /\\p{L}/u.test(s);
    }
    let nomeExigido = false; // ligado por exigeNome(), vale até a página recarregar
    // Abre o campo do nome como obrigatório (#146). forcar: o servidor pediu o
    // nome numa página que não esperava pedir (uma aba aberta antes da troca).
    function exigeNome(forcar) {
      if (!NOME_SEM_VERIFICACAO && !forcar) return;
      nomeExigido = true;
      const w = document.getElementById('drive-name-wrap');
      const t = document.getElementById('drive-name-toggle');
      const i = document.getElementById('drive-name');
      const nota = document.getElementById('drive-name-nota');
      if (w) w.style.display = '';
      if (t) t.style.display = 'none';
      if (nota) nota.style.display = '';
      if (i) {
        i.setAttribute('required', '');
        i.setAttribute('placeholder', 'Seu nome');
        i.setAttribute('aria-describedby', 'drive-name-nota');
      }
    }
    // Nome escrito: o recado que o pedia some na hora, sem esperar sair do campo.
    document.addEventListener('input', function(e) {
      const i = document.getElementById('drive-name');
      if (e.target === i && nomeExigido && nomeOk(i.value)) document.getElementById('drive-gate-hint').style.display = 'none';
    });
    function faltaNome() {
      const i = document.getElementById('drive-name');
      return nomeExigido && driveTsToken === 'noscript' && !nomeOk(i ? i.value : '');
    }
    function toggleDriveName() {
      const w = document.getElementById('drive-name-wrap');
      const t = document.getElementById('drive-name-toggle');
      if (!w) return;
      w.style.display = '';
      if (t) t.style.display = 'none';
      const i = document.getElementById('drive-name'); if (i) i.focus();
    }
    // Depois que o link saiu, o nome já foi para o registro (ou ficou de fora) e
    // não há como mandá-lo depois. Some com o convite e congela o que foi
    // enviado, em vez de deixar um campo que aceita texto e não faz nada.
    function lockDriveName() {
      const t = document.getElementById('drive-name-toggle');
      if (t) t.style.display = 'none';
      const w = document.getElementById('drive-name-wrap');
      const i = document.getElementById('drive-name');
      if (!w || !i) return;
      if (i.value.trim() === '') { w.style.display = 'none'; return; }
      i.readOnly = true;
      i.style.opacity = '.6';
      i.title = 'Nome registrado com o seu consentimento.';
    }
    function closeModal() {
      portaoAtivo = false;
      abreAoLiberar = false;
      document.getElementById('modal').classList.remove('open');
      document.body.style.overflow = '';
      clearDriveAttn();
      updateStickyCta();
      if (lastFocused && lastFocused.focus) lastFocused.focus();
    }
    function onDriveOpen() {
      trackDrive(); // simple click counter — navigation follows the real href natively
      closeModal();
    }
    function trackDrive() {
      fetch('/api/track-drive', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: EVENT_SLUG }) }).catch(() => {});
    }

    // ---- Coming soon modal ----
    function openSoonModal() {
      lastFocused = document.activeElement;
      document.getElementById('soon-modal').classList.add('open');
      document.body.style.overflow = 'hidden';
      updateStickyCta();
      document.getElementById('soon-titulo').focus();
    }
    function closeSoonModal() {
      document.getElementById('soon-modal').classList.remove('open');
      document.body.style.overflow = '';
      updateStickyCta();
      if (lastFocused && lastFocused.focus) lastFocused.focus();
    }

    // ---- Carousel ----
    const _preloaded = {};
    // No desktop vale aquecer uma vizinhança maior: clicar rápido no ›› passava
    // do único vizinho pré-carregado e caía numa imagem fria. No mobile fica em
    // ±1 de propósito — lá a conta é de dados do usuário, não de latência.
    function preloadAround() {
      if (PHOTOS.length < 2 || !PHOTO_WEBP_READY) return;
      // Economia de dados ligada (ou rede 2G): nada de pré-carregar vizinhas —
      // a foto da vez continua na MESMA qualidade, só não se baixa o que talvez
      // nem seja visto. Hoje só o Chrome expõe isto (o Safari não tem a API).
      const conn = navigator['connection'];
      if (conn && (conn.saveData || /2g/.test(String(conn.effectiveType || '')))) return;
      const reach = Math.min(innerWidth < 768 ? 1 : 3, Math.floor(PHOTOS.length / 2));
      for (let off = -reach; off <= reach; off++) {
        if (off === 0) continue;
        const i = (((cur + off) % PHOTOS.length) + PHOTOS.length) % PHOTOS.length;
        const u = fotoUrl(i);
        if (_preloaded[u]) continue;
        _preloaded[u] = true;
        const im = new Image(); im.onerror = capasNoLh3; im.src = u;
      }
    }
    // O contador vira o retorno visual da navegação: se a próxima foto ainda não
    // chegou, ele avisa em vez de deixar o toque sem resposta nenhuma.
    function cImgSettled() {
      const car = document.getElementById('carousel');
      if (car) { car.classList.remove('c-pending'); car.removeAttribute('aria-busy'); }
    }
    window.cImgSettled = cImgSettled;
    function cGoto(n) {
      if (!PHOTOS.length) return;
      cur = ((n % PHOTOS.length) + PHOTOS.length) % PHOTOS.length;
      subida.larga();
      lbResetZoom();
      const img = document.getElementById('c-img');
      const car = document.getElementById('carousel');
      if (img) {
        img.style.opacity = '0';
        soltaSrcset(img);
        img.src = fotoUrl(cur);
        img.setAttribute('alt', ALTS[cur] || '');
        // O aria-label vale no lugar do alt: a descrição vai junto.
        img.setAttribute('aria-label', ALTS[cur] ? 'Ampliar foto: ' + ALTS[cur] : 'Ampliar foto');
        // Imagem já em cache decodifica antes do próximo frame: só marcamos
        // como "carregando" se ela realmente não estiver pronta, senão o
        // indicador pisca à toa em toda navegação.
        if (car && !img.complete) { car.classList.add('c-pending'); car.setAttribute('aria-busy', 'true'); }
      }
      document.querySelectorAll('.c-dot').forEach((d, i) => d.classList.toggle('on', i === cur));
      const cnt = document.getElementById('c-count');
      if (cnt) cnt.textContent = (cur + 1) + ' / ' + PHOTOS.length;
      preloadAround();
      const lb = document.getElementById('lightbox');
      if (lb && lb.classList.contains('open')) {
        const lbImg = document.getElementById('lb-img'); if (lbImg) { lbImg.src = fotoUrl(cur); lbImg.setAttribute('alt', ALTS[cur] || ''); }
        const lbCnt = document.getElementById('lb-count'); if (lbCnt) lbCnt.textContent = (cur + 1) + ' / ' + PHOTOS.length;
      }
    }
    function cGo(dir) { if (window.perfCount) window.perfCount('navCount'); cGoto(cur + dir); }

    // ---- Lightbox (preview photos only — not the Drive delivery flow) ----
    let lbLastFocused = null;
    function openLightbox(i) {
      if (!PHOTOS.length) return;
      lbLastFocused = document.activeElement;
      document.getElementById('lightbox').classList.add('open');
      document.body.style.overflow = 'hidden';
      document.querySelector('.lb-prev').style.display = PHOTOS.length > 1 ? '' : 'none';
      document.querySelector('.lb-next').style.display = PHOTOS.length > 1 ? '' : 'none';
      document.getElementById('lb-count').style.display = PHOTOS.length > 1 ? '' : 'none';
      lbResetZoom();
      cGoto(i);
      // O foco entra no visualizador: sem isto, o Tab andava pela página atrás.
      document.getElementById('lb-fechar').focus();
    }
    function closeLightbox() {
      document.getElementById('lightbox').classList.remove('open');
      document.body.style.overflow = '';
      lbResetZoom();
      subida.larga();
      fotoParada(document.querySelector('.hero-foto img, #c-img'));
      if (lbLastFocused && lbLastFocused.focus) lbLastFocused.focus();
    }
    // O <img> do lightbox ocupa a tela inteira e a foto, com object-fit:
    // contain, só parte dela: o clique na faixa escura ao redor é "fora".
    function lbForaDaFoto(img, x, y) {
      const r = img.getBoundingClientRect();
      const nw = img.naturalWidth, nh = img.naturalHeight;
      if (!nw || !nh || !r.width || !r.height) return false;
      const k = Math.min(r.width / nw, r.height / nh);
      const w = nw * k, h = nh * k;
      const l = r.left + (r.width - w) / 2, t = r.top + (r.height - h) / 2;
      return x < l || x > l + w || y < t || y > t + h;
    }
    function lbResetZoom() {
      lbZoomed = false;
      const img = document.getElementById('lb-img');
      if (img) { img.style.transform = ''; img.style.transformOrigin = ''; }
    }
    function lbToggleZoom(x, y) {
      const img = document.getElementById('lb-img');
      if (!img) return;
      lbZoomed = !lbZoomed;
      if (lbZoomed) {
        // Mais pixels para o zoom. Navegar volta ao tamanho de tela (cGoto troca o src).
        sobeFoto(img, LB_ZOOM);
        const r = img.getBoundingClientRect();
        img.style.transformOrigin = ((x - r.left) / r.width * 100) + '% ' + ((y - r.top) / r.height * 100) + '%';
        img.style.transform = 'scale(' + LB_ZOOM + ')';
      } else { img.style.transform = ''; }
    }
    (function() {
      const lbImg = document.getElementById('lb-img');
      if (!lbImg) return;
      let lbTx = 0, lbTy = 0, lbLastTap = 0, lbFimToque = 0;
      // O celular também gera dblclick depois do toque duplo: desfazia o zoom.
      lbImg.addEventListener('dblclick', e => { if (Date.now() - lbFimToque > 800) lbToggleZoom(e.clientX, e.clientY); });
      lbImg.addEventListener('touchstart', e => { lbTx = e.touches[0].clientX; lbTy = e.touches[0].clientY; }, { passive: true });
      lbImg.addEventListener('touchend', e => {
        const now = Date.now(), t = e.changedTouches[0];
        lbFimToque = now;
        // Só dedo parado conta como toque: dois deslizes rápidos não ampliam.
        const parado = Math.abs(t.clientX - lbTx) < 12 && Math.abs(t.clientY - lbTy) < 12;
        if (parado && now - lbLastTap < 300) { lbToggleZoom(t.clientX, t.clientY); lbLastTap = 0; return; }
        lbLastTap = parado ? now : 0;
        if (lbZoomed) return;
        const dx = lbTx - t.clientX;
        if (Math.abs(dx) > 40 && PHOTOS.length > 1) cGo(dx > 0 ? 1 : -1);
      });
    })();
    const car = document.getElementById('carousel');
    if (car) {
      let tx = 0;
      car.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
      car.addEventListener('touchend', e => { if (Math.abs(tx - e.changedTouches[0].clientX) > 40) cGo(tx > e.changedTouches[0].clientX ? 1 : -1); });
      preloadAround();
      // Um tablet girado troca de faixa de largura: reavalia o alcance.
      addEventListener('orientationchange', preloadAround);
      // One-time swipe hint on touch devices.
      try {
        if (('ontouchstart' in window) && !localStorage.getItem('fotos:swipe_hint')) {
          const h = document.getElementById('swipe-hint');
          if (h) { h.classList.add('show'); setTimeout(function(){ h.classList.remove('show'); }, 2600); }
          localStorage.setItem('fotos:swipe_hint', '1');
        }
      } catch(_) {}
    }

    // ---- Removal modal ----
    function remError(msg, fieldId) {
      const box = document.getElementById('rem-error');
      if (box) { box.textContent = msg; box.style.display = ''; }
      if (fieldId) { const f = document.getElementById(fieldId); if (f) { f.classList.add('bad'); f.setAttribute('aria-invalid', 'true'); f.focus(); } }
    }
    function clearRemError() {
      const box = document.getElementById('rem-error');
      if (box) { box.textContent = ''; box.style.display = 'none'; }
      ['rem-number','rem-url','rem-email','rem-phone'].forEach(function(id){ const f=document.getElementById(id); if(f) { f.classList.remove('bad'); f.removeAttribute('aria-invalid'); } });
    }
    // Enquanto a verificação de segurança (Turnstile) não termina, o botão de
    // enviar fica desligado; sem esta linha, nada dizia por quê.
    const REM_ESPERA = 'O envio libera assim que a verificação de segurança terminar. Leva alguns segundos.';
    const REM_TS_ERRO = 'A verificação de segurança não passou. Ela tenta de novo sozinha; se demorar, feche e abra o formulário.';
    function remEspera(txt) {
      const el = document.getElementById('rem-espera');
      if (!el) return;
      el.textContent = txt;
      el.hidden = !txt;
    }
    function openRemModal() {
      lastFocused = document.activeElement;
      clearRemError();
      hideAdblockWarn('rem-adblock');
      document.getElementById('rem-form').style.display = 'block';
      document.getElementById('rem-success').style.display = 'none';
      remTsToken = '';
      const btn = document.getElementById('rem-submit');
      if (btn) btn.disabled = true;
      remEspera(REM_ESPERA);
      document.getElementById('rem-modal').classList.add('open');
      document.body.style.overflow = 'hidden';
      updateStickyCta();
      // O foco entra no diálogo (no título), senão o Tab segue pela página de
      // trás e o leitor de tela não anuncia o formulário.
      const tit = document.getElementById('rem-titulo');
      if (tit) tit.focus();
      setTimeout(() => comTurnstile(() => {
        // No Turnstile (blocked by an ad-blocker / privacy extension): this form
        // requires server-side verification, so warn the visitor and keep submit
        // disabled rather than letting every attempt fail with a 403.
        if (tsUnavailable()) { showAdblockWarn('rem-adblock'); if (btn) btn.disabled = true; remEspera(''); return; }
        if (remWidgetId !== null) { turnstile.reset(remWidgetId); }
        else {
          remWidgetId = turnstile.render('#rem-turnstile', {
            sitekey: TS_SITEKEY,
            callback: (token) => { remTsToken = token; if (btn) btn.disabled = false; remEspera(''); },
            'error-callback': () => { remTsToken = ''; if (btn) btn.disabled = true; remEspera(REM_TS_ERRO); },
            'expired-callback': () => { remTsToken = ''; if (btn) btn.disabled = true; remEspera(REM_ESPERA); },
          });
        }
      }), 80);
    }
    function remTemDados() {
      if (document.getElementById('rem-success').style.display === 'block') return false;
      return ['rem-number','rem-url','rem-email','rem-phone','rem-message'].some(function(id){ const f=document.getElementById(id); return f && f.value.trim() !== ''; })
        || !!((document.getElementById('rem-file') || {}).files || []).length;
    }
    function closeRemModal() {
      document.getElementById('rem-modal').classList.remove('open');
      document.body.style.overflow = '';
      updateStickyCta();
      if (lastFocused && lastFocused.focus) lastFocused.focus();
    }

    function updateRemMethod() {
      const m = document.querySelector('input[name="rem-method"]:checked').value;
      document.getElementById('rem-number-field').style.display = m === 'number' ? '' : 'none';
      document.getElementById('rem-url-field').style.display    = m === 'url'    ? '' : 'none';
      document.getElementById('rem-upload-field').style.display = m === 'upload' ? '' : 'none';
    }

    async function submitRemoval() {
      clearRemError();
      const method = document.querySelector('input[name="rem-method"]:checked').value;
      let value = '', fileName = '', fileBase64 = '';

      if (method === 'number') {
        value = (document.getElementById('rem-number').value || '').trim();
        if (!value) return remError('Informe o número da foto.', 'rem-number');
        value = 'Foto nº ' + value;
      } else if (method === 'url') {
        value = (document.getElementById('rem-url').value || '').trim();
        if (!value) return remError('Informe o link da foto.', 'rem-url');
      } else {
        const file = document.getElementById('rem-file').files[0];
        if (!file) return remError('Selecione uma foto.');
        if (file.size > 2 * 1024 * 1024) return remError('Foto muito grande (máx. 2 MB). Tente colar o link da foto na galeria.');
        fileName = file.name;
        try {
          fileBase64 = await new Promise((res, rej) => {
            const r = new FileReader();
            // readAsDataURL sempre entrega string; o String() diz isso ao tsc (#127).
            r.onload = ev => res(String(ev.target.result || '').split(',')[1] || '');
            r.onerror = () => rej(new Error('read'));
            r.readAsDataURL(file);
          });
        } catch(_) {
          return remError('Não foi possível ler o arquivo. Tente outra foto ou cole o link da foto na galeria.');
        }
        if (!fileBase64) return remError('Não foi possível ler o arquivo. Tente outra foto ou cole o link da foto na galeria.');
      }

      const motivo = document.getElementById('rem-motivo').value;
      if (!motivo) return remError('Escolha o motivo do pedido.', 'rem-motivo');
      const email = (document.getElementById('rem-email').value || '').trim();
      const phone = (document.getElementById('rem-phone').value || '').trim();
      if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email)) {
        return remError('Informe um e-mail válido.', 'rem-email');
      }
      const phoneDigits = phone.replace(/\\D/g, '');
      if (!phone || phoneDigits.length < 10 || phoneDigits.length > 13) {
        return remError('Informe um telefone válido com DDD (ex: (11) 99999-9999).', 'rem-phone');
      }
      if (!document.getElementById('rem-consent').checked) {
        return remError('É necessário concordar com a política de privacidade e os termos de uso.');
      }

      const btn = document.getElementById('rem-submit');
      btn.disabled = true;
      btn.textContent = 'Enviando…';

      try {
        const resp = await fetch('/api/removal-request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventSlug: EVENT_SLUG,
            method,
            value,
            motivo,
            email,
            phone,
            message: (document.getElementById('rem-message').value || '').trim(),
            fileName,
            fileBase64,
            consent: true,
            turnstileToken: remTsToken,
            form_token: REMOVAL_FORM_TOKEN,
            company_website: (document.getElementById('company_website') || {}).value || '',
          }),
        }).catch(() => { throw new Error('Sem conexão. Confira a internet e tente de novo.'); });
        if (!resp.ok) { const e = await resp.json().catch(() => ({})); throw new Error(e.error || 'Erro ao enviar.'); }
        // Um segundo pedido na mesma visita começa do zero, com novo aceite.
        btn.textContent = 'Enviar solicitação';
        ['rem-number','rem-url','rem-file','rem-motivo','rem-email','rem-phone','rem-message'].forEach(function(id){ const c = document.getElementById(id); if (c) c.value = ''; });
        document.getElementById('rem-consent').checked = false;
        document.getElementById('rem-form').style.display = 'none';
        const ok = document.getElementById('rem-success');
        ok.style.display = 'block';
        // O botão que tinha o foco sumiu com o formulário: o foco vai para a
        // confirmação, que o leitor de tela lê.
        ok.focus();
        remTsToken = '';
        if (remWidgetId !== null && typeof turnstile !== 'undefined') { turnstile.reset(remWidgetId); }
      } catch(err) {
        remError(err.message || 'Erro ao enviar. Tente novamente.');
        btn.textContent = 'Enviar solicitação';
        // Tokens are single-use — fetch a fresh one or every retry fails with
        // a stale token. The widget's callback re-enables the button.
        remTsToken = '';
        if (remWidgetId !== null && typeof turnstile !== 'undefined') {
          remEspera(REM_ESPERA);
          turnstile.reset(remWidgetId);
        } else {
          btn.disabled = false;
        }
      }
    }

    // ---- Global: Esc closes, Tab traps focus, arrows drive the carousel ----
    function closeAnyModal(open) {
      if (open.id === 'modal') closeModal();
      else if (open.id === 'rem-modal') closeRemModal();
      else if (open.id === 'soon-modal') closeSoonModal();
      else if (open.id === 'lightbox') closeLightbox();
    }
    document.addEventListener('keydown', function(e) {
      var open = document.querySelector('.modal-ov.open');
      if (e.key === 'Escape' && open) { e.preventDefault(); closeAnyModal(open); return; }
      if (e.key === 'Tab' && open) {
        var sel = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';
        var f = Array.prototype.filter.call(open.querySelectorAll(sel), function(el) { return el.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        // Foco fora da janela (ou, com Shift, no título) também é puxado de volta.
        var a = document.activeElement, fora = !open.contains(a);
        if (e.shiftKey && (fora || a === first || a.getAttribute('tabindex') === '-1')) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (fora || a === last)) { e.preventDefault(); first.focus(); }
        return;
      }
      if ((!open || open.id === 'lightbox') && PHOTOS.length > 1) {
        if (e.key === 'ArrowLeft') cGo(-1);
        else if (e.key === 'ArrowRight') cGo(1);
      }
    });

    // ---- Sticky mobile CTA ----
    function updateStickyCta() {
      var sc = document.getElementById('sticky-cta');
      if (!sc) return;
      var modalOpen = !!document.querySelector('.modal-ov.open');
      var cn = document.getElementById('cookie-notice');
      var cookieOpen = cn && cn.classList.contains('show');
      var scrolled = (window.scrollY || document.documentElement.scrollTop) > 520;
      sc.classList.toggle('show', scrolled && !modalOpen && !cookieOpen);
    }
    window.addEventListener('scroll', updateStickyCta, { passive: true });
    window.addEventListener('resize', updateStickyCta);
    updateStickyCta();

    // Se chegamos aqui por causa de um nonce vencido, reabre o modal com o
    // aviso — ver reloadForFreshNonce().
    maybeReopenAfterRefresh();

    // ---- Idle-attention pulse on the main CTA: draw the eye if the visitor
    // hasn't opened the Drive modal within a while. Cleared the moment they do.
    var ctaAttnTimer = setTimeout(function() {
      document.querySelectorAll('.btn-drive:not(.btn-soon), .sticky-cta').forEach(function(b) { b.classList.add('drive-attn'); });
    }, 11000);
    function clearCtaAttn() {
      clearTimeout(ctaAttnTimer);
      document.querySelectorAll('.btn-drive, .sticky-cta').forEach(function(b) { b.classList.remove('drive-attn'); });
    }

    // ---- Share ----
    function doNativeShare() {
      navigator.share({ title: EVENT_TITLE, url: window.location.href }).catch(function(){});
    }
    function copyLink() {
      var label = document.getElementById('copy-label');
      // Sem navigator.clipboard (navegador embutido antigo), o erro lançava antes
      // de chegar ao plano B.
      const copia = navigator.clipboard ? navigator.clipboard.writeText(window.location.href) : Promise.reject();
      copia.then(function() {
        if (label) { label.textContent = 'Copiado'; setTimeout(function(){ label.textContent = 'Copiar link'; }, 2000); }
      }).catch(function() {
        try {
          var t = document.createElement('textarea');
          t.value = window.location.href;
          document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t);
          if (label) { label.textContent = 'Copiado'; setTimeout(function(){ label.textContent = 'Copiar link'; }, 2000); }
        } catch(_) {}
      });
    }
    (function initShare() {
      if (navigator.share) {
        var n = document.getElementById('btn-share-native');
        var w = document.getElementById('btn-share-wa');
        if (n) n.style.display = '';
        if (w) w.style.display = 'none';
      } else {
        var c = document.getElementById('btn-copy-link');
        if (c) c.style.display = '';
      }
    })();

  </script>
  ${contagemDestaqueHTML(destaque, nonce)}
  ${analyticsBeaconHTML(analyticsToken, nonce)}
</body>
</html>`;
}

/** @param {number} size */
function camIcon(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="12" cy="12" r="4"/><path d="M9 5l1.5-2h3L15 5"/></svg>`;
}

/** @param {number} size */
function clockIcon(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
}

// Triângulo de "play" — marca de vídeo no selo da página e na opção do portão.
function iconPlay() {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
}
