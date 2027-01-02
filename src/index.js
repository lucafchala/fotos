// Entrada do Worker: o roteador e o cron. Cada rota aponta para o handler dela, num
// `rota-*.js` (#255). Rota nova vai num módulo, e módulo nenhum importa este de
// volta (ciclo). Só exporta função e classe: um `export const` aqui derruba o workerd.

import { chaveVapid, SERVICE_WORKER } from './aviso.js';
import { apagaIndicesVencidos } from './saidas.js';
import { varreR2, varreQuadrosDoAcesso } from './foto-rota.js';
import { INDEXNOW_CAMINHO, respostaDaChave, indexNowLigado, ehPassadaDoIndexNow } from './indexnow.js';
import { supportHTML } from './ui/support.js';
import { privacyHTML } from './ui/privacy.js';
import { termsHTML } from './ui/terms.js';
import { aboutHTML } from './ui/about.js';
import { gearHTML } from './ui/gear.js';
import { legalHTML } from './ui/legal.js';
import { docHTML } from './ui/doc.js';
import { findDoc } from './content/legal-docs.js';
import { usoAtualizado } from './r2-limite.js';
import { handleVideoLeve } from './video-leve.js';
import { ehPrevia, fetchDaPrevia } from './previa.js';
import { apagaPreviasSoltas, previasDoCron } from './previa-borrada.js';
import { retomaSumidas } from './sumiram.js';
import { completaMedidas } from './voltaram.js';
import { handleContasPagina, handleContasAPI } from './rota-contas.js';
import { getEvents, getAgenda, EventosIlegiveis } from './projetos.js';
import { CorpoGrandeDemais } from './corpo.js';
import { noteDegraded, guardaDegradacoes, errMessage } from './degradacao.js';
import { toCount } from './contadores.js';
import { sendErrorAlert } from './email.js';
import { insiste, MudouNoMeio } from './gravacao.js';
import { disparoDoCron } from './disparo.js';
import { releAlbunsParados } from './rele-albuns.js';
import { credAws } from './rosto.js';
import { ICONE_ALBUM_SVG } from './ui/em-breve.js';
import { OG_ENTRENOS } from './content/og-entrenos.js';
import { ICONE_ENTRENOS_PNG_B64 } from './content/icone-entrenos-png.js';
import { generateNonce, dataSecurityHeaders, isCrossSiteRequest, htmlSemTransformacao } from './security.js';
import { mintFormToken, stripBody, checkAuth, html, jsonOk, jsonErr, notFound, serverError, errorPage } from './respostas.js';
import { handleConsentExport, pruneOldConsent } from './consentimento.js';
import { handleTitular } from './titular.js';
import { handleRegistraPedido, handleIndicaFoto } from './pedido-de-fora.js';
import { FONT_BY_PATH, handleComingSoonOgImage, handleFont, handleIcon, handleIconePng, handleManifest, handleManifestDoAlbum, handleScript, handleVendor, ICONES_PNG, SCRIPT_BY_PATH, VENDOR_BY_PATH } from './estaticos.js';
import { handleSitemap, indexNowDoCron, handleSitemapGalerias, handleSitemapGaleria, handleRobots, handleLlmsTxt, handleSecurityTxt, handleGpc } from './sitemap.js';
import { pushToKuma, handleHealthz, handleCspReport } from './saude.js';
import { handleGetBackup, handleRestoreBackup } from './backup.js';
import { faxinaDasOcultasNoR2 } from './foto-copias.js';
import { indexadorAutorizado } from './busca-regras.js';
import { handlePrevia, handleEditoraEntrar } from './rota-previa.js';
import {
  handleAcessoPedir, handleAcessoDesistir, handleAcessoPainel, handleAcessoSelfie, handleAcessoDecidir, handleAcessoConferir, handleAcessoConferido, handleAcessoLiberar,
  handleAcessoCancelar, handleAcessoLista, handleAcessoFecharTodos, handleAcessoReligar, handleAcessoPagina, acessoDoCron,
} from './rota-acesso.js';
import { respondeCacheLimpo } from './limpa-navegador.js';
import { handleSair, handleEntradaSenha, handleEntradaCodigo, handleEntradaConfirmar, handleControleLista, handleControleEncerrar } from './rota-entrada.js';
import { handleFoto } from './rota-foto.js';
import { handleTrackDrive, handleDriveLink, handleDriveCode } from './rota-drive.js';
import { handleGaleriaEnvio, handleEnvioPagina, handleEnvioPasse, handleEnvioInicia, handleEnvioParte, handleEnvioEstado } from './rota-envio.js';
import {
  handleRosto, handleBusca, handleBuscaEstado, handleBuscaErro, handleBuscaVolta, handleRostoSaidas, handleRostoProgresso, handleRostoIndexar,
  handleRostoDesfazer, handleBuscaIndexar,
} from './rota-busca.js';
import {
  handleSupportRequest, handleRemovalRequest, pruneResolvedRemovalRequests, handleGetRemovalRequests, handleResolveRequest, handleFotoRemovidaNoAr, handleGaleriaRemocao,
  lembraPedidosParados,
} from './rota-pedidos.js';
import { guardaCopiaDoDia, handleListaCopias, handleBaixaCopia } from './copia-diaria.js';
import { handleOcultasFora, handleOcultaTambem } from './rota-ocultas.js';
import { handleDashboardPage, handleLogin, handleLogout, handleChangePassword, handleRevokeOtherSessions } from './rota-login.js';
import {
  handleCreateEvent, handleUpdateEvent, handleDeleteEvent, handleSaveAgenda, handleGetCategories, handleCreateCategory, handleDeleteCategory,
  handleBulkCategory, handleBulkAccessType,
} from './rota-projetos.js';
import { handleGaleriaApagadas, handleQr, handlePastas, handlePastaFotos } from './rota-pastas.js';
import { handleMetrics, handleMetricsDiario, handleMetricsFotos, handleMetricsDesempenho, handleRelatorioPage, handlePerfBeacon } from './rota-metricas.js';
import { handleGallery, handleRecentes, handleLancamentoICS, handleEventPage, handleDestaque } from './rota-paginas.js';
import { handleCapaDoEvento, handleFaixaDoProjeto, handleDataDoEvento, handleOcultarFoto } from './rota-galeria-dono.js';
import { handleNumeros, handleAjuda, handleGaleriaPagina, handleGaleriaBaixar, handleGaleriaVideo } from './rota-galeria.js';
import { rotaDoDominioDeAlbum } from './rota-dominio.js';
import { limpaMosaicos } from './mosaico.js';
import { handleMosaico, handleMosaicoAlvo, handleMosaicoFotos, handleMosaicoPedaco, handleMosaicoPublica, handleMosaicoTira } from './rota-mosaico.js';
import { handleAviso, avisosDoCron } from './rota-aviso.js';

// Reexportados: os testes e os scripts importam tudo daqui.
export { faxinaDasOcultasNoR2 } from './foto-copias.js';
export { familiaDaBusca, buscaRostoAtiva, buscaTextoAtiva } from './busca-regras.js';
export { aplicaSenhaPrevia, temPrevia, handlePrevia, aplicaSenhaEditora, temEditora, handleEditoraEntrar } from './rota-previa.js';
export {
  handleAcessoPedir, handleAcessoPainel, handleAcessoSelfie, handleAcessoDecidir, handleAcessoConferir, handleAcessoConferido, handleAcessoLiberar,
  handleAcessoCancelar, handleAcessoLista, handleAcessoFecharTodos, handleAcessoReligar, handleAcessoPagina, acessoDoCron,
} from './rota-acesso.js';
export {
  aplicaControle, portaoDoProjeto, handleEntradaSenha, handleEntradaCodigo, handleEntradaConfirmar, handleControleLista, handleControleEncerrar,
} from './rota-entrada.js';
export { podeVerGaleria } from './galeria-acesso.js';
export { handleFoto } from './rota-foto.js';
export { handleTrackDrive, handleDriveLink, handleDriveCode, driveTarget } from './rota-drive.js';
export { handleGaleriaEnvio, albumRecebeEnvio, handleEnvioPagina, handleEnvioPasse, handleEnvioInicia, handleEnvioParte, handleEnvioEstado } from './rota-envio.js';
export {
  handleRosto, handleBusca, autoresDaTurma, handleBuscaEstado, handleBuscaErro, handleRostoSaidas, handleRostoProgresso, handleRostoIndexar,
  handleRostoDesfazer, handleBuscaIndexar,
} from './rota-busca.js';
export { handleSupportRequest, handleRemovalRequest, pruneResolvedRemovalRequests, handleGaleriaRemocao } from './rota-pedidos.js';
export { handleLogin, handleLogout, handleChangePassword, handleRevokeOtherSessions } from './rota-login.js';
export { normalizeEventFields, erroDoEventoSoParaAprovados, pastaDentroDoAlbum, normalizaLancamento } from './rota-projetos.js';
export { handleGaleriaApagadas, handleQr, handlePastas, handlePastaFotos } from './rota-pastas.js';
export { handleMetricsDiario, handleMetricsFotos, handlePerfBeacon } from './rota-metricas.js';
export { ehRobo } from './rota-paginas.js';
export { normalizaDatasEventos, normalizaCapasEventos } from './rota-galeria-dono.js';
export { handleNumeros, handleAjuda, handleGaleriaPagina, vizinhosNaFaixa, handleGaleriaBaixar, handleGaleriaVideo } from './rota-galeria.js';
export { rotaDoDominioDeAlbum } from './rota-dominio.js';

// Reexportados: os testes e os scripts importam tudo daqui.
export { signingSecretProblem, mintDriveNonce, mintFormToken, contentDisposition } from './respostas.js';
export { trimRequests } from './pedidos.js';
export { urlsDoIndexNow, galeriaIndexavel } from './sitemap.js';
export { cronStale, auditSite, handleHealthz, handleCspReport } from './saude.js';
export {
  buildBackup, consentParaBackup, linhaDeConsentimentoRestaurada, neutralizaLinksRestritosNaPrevia, sanitizeRestoredEvent, sanitizeRestoredRequest,
  mergeRestore, handleGetBackup,
} from './backup.js';

// Classes de Durable Object têm de ser exportadas pelo módulo de entrada — é
// como o runtime as encontra a partir dos bindings do wrangler.toml. Sem esta
// linha o deploy sobe com bindings apontando para classes inexistentes.
export { Counter, RateLimiter } from './counters.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 * @typedef {import('./tipos.js').Pedido} Pedido
 */

// Prefill text for the support form, keyed by the ?tema= query param — cosmetic
// only, never trusted server-side beyond seeding the textarea's initial text.
const TEMA_PREFILLS = {
  bug: 'Encontrei um problema na interface do site: ',
  sugestao: 'Tenho uma sugestão para o site: ',
  // Caminho alternativo para quem chega pela Central de Transparência sem
  // saber de qual projeto é a foto (o principal é o botão no rodapé do evento).
  remocao: 'Gostaria de solicitar a remoção de uma foto minha. Evento (se souber): ',
  // "Pedir orçamento" (#210): um modelo curto, para a pessoa só completar.
  orcamento: 'Olá! Quero pedir um orçamento.\n\nTipo de evento: \nData: \nLocal (cidade): \nQuantidade de pessoas (aprox.): \nObservações: ',
};

// KV guarda contador como string; `toCount()` é o portão que transforma lixo/
// ausência em 0, para que um valor corrompido nunca vire "NaN" gravado de
// volta (o que envenenaria a chave permanentemente). Implementação em
// contadores.js; reexportado aqui para não quebrar quem já importava daqui.
export { toCount };

// Regexes de rota, hoisted para não recompilar um RegExp por requisição —
// `fetch()` roda para todo request que chega no Worker.
const LEGAL_DOC_PATH_RE = /^\/legal\/([a-z0-9-]+)$/;
const RESOLVE_REQUEST_PATH_RE = /^\/api\/removal-requests\/([a-f0-9]+)\/resolve$/;
const FOTO_REMOVIDA_PATH_RE = /^\/api\/removal-requests\/([a-f0-9]+)\/foto$/;
const QUAL_FOTO_PATH_RE = /^\/api\/removal-requests\/([a-f0-9]+)\/qual$/;
const SLUG_PATH_RE = /^\/([a-z0-9][a-z0-9-]*)$/;
const GALERIA_PATH_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)$/;
// Evento só para aprovados (v6.3.0): a página de quem aprova e a selfie.
const ACESSO_PAGINA_RE = /^\/acesso\/([a-z0-9][a-z0-9-]*)$/;
const ACESSO_SELFIE_RE = /^\/api\/acesso\/selfie\/([a-z0-9][a-z0-9-]*)\/([a-f0-9]{16})$/;
const GALERIA_BAIXAR_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/baixar\/([A-Za-z0-9_-]{10,200})$/;
const GALERIA_ENVIAR_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/enviar$/;
const GALERIA_CAP_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)$/;
// As páginas de ajuda (v3.9.0): antes do capítulo, que casaria "ajuda".
const GALERIA_AJUDA_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/ajuda(?:\/([a-z]+))?$/;
// "Turma em números" (v3.9.1), também antes do capítulo.
const RELATORIO_RE = /^\/dashboard\/relatorio\/([a-z0-9][a-z0-9-]*)$/;
const GALERIA_NUMEROS_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/numeros$/;
// O mosaico da turma: a página, e cada pedaço dele (src/mosaico.js).
const MOSAICO_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/mosaico(?:\/([0-9a-f]{10})\/([a-z0-9-]{1,12}))?$/;
const GALERIA_CAP_BAIXAR_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)\/baixar\/([A-Za-z0-9_-]{10,200})$/;
// O vídeo tocado no próprio site (v4.4.0): o mesmo id e as mesmas checagens
// do download, mas com Range e sem anexo nem contagem.
const GALERIA_VIDEO_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/video\/([A-Za-z0-9_-]{10,200})$/;
const GALERIA_CAP_VIDEO_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)\/video\/([A-Za-z0-9_-]{10,200})$/;
// Sitemap de imagens de UMA galeria. Na raiz, e não em /galeria/<slug>/…: um
// sitemap só vale para URLs no mesmo diretório ou abaixo dele (sitemaps.org,
// "Sitemap file location"), e a página da galeria fica fora de /galeria/<slug>/.
// Com capítulos: /sitemap-galeria-<slug>.<capítulo>.xml (o ponto separa, pois o
// hífen existe nos dois slugs).
const SITEMAP_GALERIA_RE = /^\/sitemap-galeria-([a-z0-9][a-z0-9-]*)(?:\.([a-z0-9][a-z0-9-]*))?\.xml$/;

// Tira as barras finais com varredura linear, não com /\/+$/. A regex é
// quadrática num caminho só de barras (16 mil barras ≈ 110 ms de CPU), e o
// teto do plano gratuito é 10 ms por requisição — daria para derrubar uma
// invocação com uma URL comprida. CodeQL acusa como js/polynomial-redos.
/** @param {string} pathname */
function stripTrailingSlashes(pathname) {
  let end = pathname.length;
  while (end > 0 && pathname.charCodeAt(end - 1) === 47 /* '/' */) end--;
  return pathname.slice(0, end);
}

// Referência nomeada, não `this.fetch`: `this` some se o handler for
// desestruturado (`const { fetch } = worker`), e o HEAD voltaria a 404.
const worker = {
  // `interno` não vem da rede — o Workers chama fetch(request, env, ctx) com
  // três argumentos, então o quarto só existe nesta autochamada abaixo.
  // Inforjável: não há cabeçalho pelo qual um cliente peça para não ser contado.
  /**
   * @param {Request} request
   * @param {Env} env
   * @param {ExecutionContext} ctx
   * @param {{ headOnly?: boolean }} [interno]
   * @returns {Promise<Response>}
   */
  async fetch(request, env, ctx, interno = {}) {
    if (request.method.toUpperCase() === 'HEAD') {
      const asGet = new Request(request.url, { method: 'GET', headers: request.headers });
      return stripBody(await worker.fetch(asGet, env, ctx, { headOnly: true }));
    }
    const url = new URL(request.url);
    let path = stripTrailingSlashes(url.pathname) || '/';
    const method = request.method.toUpperCase();

    // As fotos pelo próprio site, com cache (v3.8.3, src/foto-rota.js). Antes
    // de tudo: é a rota mais chamada. Desde a v3.8.8 só serve foto de álbum do
    // site, com o endereço assinado (handleFoto).
    if (method === 'GET' && path.startsWith('/f/')) return await handleFoto(request, env, ctx, url, path);

    // Domínio próprio de um álbum (entrenos2026.com): antes de tudo, porque a
    // raiz dele não é a home do site. Ver DOMINIOS_DE_ALBUM em config.js. A
    // raiz pode SERVIR a galeria (o endereço fica "entrenos2026.com", v3.7.1):
    // aí o roteamento segue como se o caminho fosse /galeria/<slug>.
    const desvioDoDominio = await rotaDoDominioDeAlbum(url, path, env, request);
    if (desvioDoDominio instanceof Response) return desvioDoDominio;
    if (desvioDoDominio) path = desvioDoDominio.servir;

    // Heartbeat ao Kuma em toda rota, de propósito: o sinal é "este Worker
    // está atendendo", e restringir a uma rota faria o monitor depender de
    // alguém visitar justamente aquela página. Trava de 1 min em pushToKuma().
    ctx.waitUntil(pushToKuma(env));

    try {
      // O `return await handle…` abaixo é de propósito: sem o await, a rejeição
      // de um handler assíncrono escapa deste catch (sem 500 nem alerta).
      // CSRF: um único portão antes do roteamento, não um guard por handler —
      // uma rota nova escrita daqui a um ano não pode depender de alguém
      // lembrar de chamá-lo. Ver isCrossSiteRequest() para o raciocínio.
      if (method !== 'GET' && isCrossSiteRequest(request)) {
        return jsonErr('Origem não permitida.', 403);
      }

      // Um nonce por requisição, usado tanto no cabeçalho CSP quanto na
      // marcação — se divergissem, seria o mesmo que não ter nonce nenhum.
      const nonce = generateNonce();
      // PWA assets
      if (path === '/manifest.json' && method === 'GET') return await handleManifest();
      // Aviso de fotos novas (v3.8.4, src/aviso.js).
      if (path === '/manifest-album.json' && method === 'GET') return handleManifestDoAlbum(url);
      if (path === '/sw.js' && method === 'GET') {
        return new Response(SERVICE_WORKER, { headers: { ...dataSecurityHeaders('text/javascript; charset=utf-8'), 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' } });
      }
      if (path === '/api/aviso/chave' && method === 'GET') {
        const res = jsonOk({ chave: (await chaveVapid(env)).publica });
        res.headers.set('Cache-Control', 'public, max-age=3600');
        return res;
      }
      if ((path === '/api/aviso/inscrever' || path === '/api/aviso/sair') && method === 'POST') return await handleAviso(request, env, path.endsWith('/sair'));
      if (path === '/icon.svg' && method === 'GET') return await handleIcon();
      if (method === 'GET' && Object.hasOwn(ICONES_PNG, path)) return handleIconePng(path);
      if (path === '/og-coming-soon.png' && method === 'GET') return await handleComingSoonOgImage();
      // O favicon e o cartão de link do álbum com domínio próprio (v3.3).
      if (path === '/icon-entrenos.svg' && method === 'GET') return new Response(ICONE_ALBUM_SVG, { headers: { ...dataSecurityHeaders('image/svg+xml', { store: true }), 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin' } });
      if (path === '/apple-touch-entrenos.png' && method === 'GET') return new Response(Uint8Array.from(atob(ICONE_ENTRENOS_PNG_B64), c => c.charCodeAt(0)), { headers: { ...dataSecurityHeaders('image/png', { store: true }), 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin' } });
      if (path === '/og-entrenos.jpg' && method === 'GET') return new Response(Uint8Array.from(atob(OG_ENTRENOS.b64), c => c.charCodeAt(0)), { headers: { ...dataSecurityHeaders('image/jpeg', { store: true }), 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin' } });
      // Fonte da própria origem (#131). Busca exata num mapa, não prefixo:
      // só os arquivos gerados existem, qualquer outro /fonts/… cai no 404.
      if (method === 'GET' && FONT_BY_PATH.has(path)) return await handleFont(path);
      // Bibliotecas vendorizadas (PhotoSwipe da galeria, #235). Mesmo
      // esquema das fontes: busca exata, nome com hash, cache imutável.
      if (method === 'GET' && VENDOR_BY_PATH.has(path)) return await handleVendor(path);
      // Os scripts da galeria e do painel (#252): mesmo esquema, nome com hash do texto.
      if (method === 'GET' && SCRIPT_BY_PATH.has(path)) return handleScript(path);

      // SEO
      if (path === '/sitemap.xml' && method === 'GET') return await handleSitemap(env);
      if (path === '/sitemap-galerias.xml' && method === 'GET') return await handleSitemapGalerias(env);
      const sitemapGaleriaMatch = path.match(SITEMAP_GALERIA_RE);
      if (sitemapGaleriaMatch && method === 'GET') return await handleSitemapGaleria(env, sitemapGaleriaMatch[1], sitemapGaleriaMatch[2] || '');
      if (path === '/robots.txt' && method === 'GET') return await handleRobots();
      if (path === '/llms.txt' && method === 'GET') return await handleLlmsTxt();
      if (path === INDEXNOW_CAMINHO && method === 'GET') return respostaDaChave();
      // Lista curta para o widget "Galerias recentes" da home lucafchala.com
      // (outra origem, por isso o CORS aberto). Ver handleRecentes().
      if (path === '/api/recentes' && method === 'GET') return await handleRecentes(env);
      // Aviso do lançamento nos outros sites (v3.3): os dados e o script que
      // desenha a faixa. Ver src/ui/destaque.js.
      if (path === '/api/destaque' && method === 'GET') return await handleDestaque(env, 'json');
      if (path === '/destaque.js' && method === 'GET') return await handleDestaque(env, 'js');

      // Security contact (RFC 9116)
      if (path === '/.well-known/security.txt' && method === 'GET') return await handleSecurityTxt();
      // Global Privacy Control — declares the site honors GPC opt-out signals
      if (path === '/.well-known/gpc.json' && method === 'GET') return await handleGpc();

      // Gallery index
      if (path === '/' && method === 'GET') return await handleGallery(env, nonce);

      // Dashboard routes
      if (path === '/dashboard' && method === 'GET') return await handleDashboardPage(request, env, url, nonce);
      const relatorioMatch = path.match(RELATORIO_RE);
      if (relatorioMatch && method === 'GET') return await handleRelatorioPage(request, env, relatorioMatch[1], url, nonce);
      if (path === '/dashboard/login' && method === 'POST') return await handleLogin(request, env, ctx);
      if (path === '/dashboard/logout' && method === 'POST') return await handleLogout(request, env, ctx);

      // API routes (require auth)
      // `insiste`: as rotas que regravam a lista de projetos ou as contas. Se
      // outra gravação passar na frente, o pedido é refeito do começo em cima da
      // versão nova (src/gravacao.js). Rota nova que chame saveEvents ou
      // gravaContas entra por aqui também (tests/gravacao.test.js confere).
      if (path === '/api/events' && method === 'POST') return await insiste(ctx, () => handleCreateEvent(request, env));
      if (path === '/api/events/bulk-category' && method === 'POST') return await insiste(ctx, () => handleBulkCategory(request, env));
      if (path === '/api/events/bulk-access' && method === 'POST') return await insiste(ctx, () => handleBulkAccessType(request, env));
      if (path.startsWith('/api/events/') && method === 'PUT') return await insiste(ctx, () => handleUpdateEvent(request, env, path));
      if (path === '/api/galeria/ocultar' && method === 'POST') return await insiste(ctx, () => handleOcultarFoto(request, env, ctx));
      if (path === '/api/galeria/ocultas-fora' && method === 'GET') return await handleOcultasFora(request, env);
      if (path === '/api/galeria/ocultas-fora' && method === 'POST') return await insiste(ctx, () => handleOcultaTambem(request, env));
      if (path === '/api/galeria/capa' && method === 'POST') return await insiste(ctx, () => handleCapaDoEvento(request, env));
      if (path === '/api/galeria/faixa' && method === 'POST') return await insiste(ctx, () => handleFaixaDoProjeto(request, env));
      if (path === '/api/galeria/data' && method === 'POST') return await insiste(ctx, () => handleDataDoEvento(request, env));
      if (path === '/api/editora/entrar' && method === 'POST') return await handleEditoraEntrar(request, env);
      if (path === '/api/galeria/remocao' && method === 'POST') return await handleGaleriaRemocao(request, env, ctx);
      if (path === '/api/mosaico' && method === 'POST') return await handleMosaicoPublica(request, env, url, ctx);
      if (path === '/api/mosaico' && method === 'DELETE') return await handleMosaicoTira(request, env, url, ctx);
      if (path === '/api/mosaico/fotos' && method === 'GET') return await handleMosaicoFotos(request, env, url, ctx);
      if (path === '/api/mosaico/alvo' && method === 'GET') return await handleMosaicoAlvo(request, env, url);
      if (path === '/api/rosto/buscar' && method === 'POST') return await handleRosto(request, env, 'buscar', ctx);
      if (path === '/api/rosto/atualizar' && method === 'POST') return await handleRosto(request, env, 'atualizar', ctx);
      if (path === '/api/rosto/sair' && method === 'POST') return await handleRosto(request, env, 'sair', ctx);
      if (path === '/api/rosto/saidas' && method === 'GET') return await handleRostoSaidas(request, env, url);
      if (path === '/api/rosto/desfazer' && method === 'POST') return await handleRostoDesfazer(request, env);
      if (path === '/api/rosto/progresso' && method === 'GET') return await handleRostoProgresso(request, env);
      if (path === '/api/rosto/indexar' && method === 'POST') return await handleRostoIndexar(request, env);
      if (path === '/api/busca' && method === 'GET') return await handleBusca(request, env, url);
      if (path === '/api/previa' && method === 'POST') return await handlePrevia(request, env);
      if (path === '/api/busca/indexar' && method === 'POST') return await handleBuscaIndexar(request, env, ctx);
      if (path === '/api/busca/estado' && (method === 'GET' || method === 'POST')) return await handleBuscaEstado(request, env, url);
      if (path === '/api/busca/erro' && method === 'POST') return await handleBuscaErro(request, env);
      if (path === '/api/busca/volta' && (method === 'GET' || method === 'POST')) return await handleBuscaVolta(request, env, url);
      // Versões leves dos vídeos (src/video-leve.js): só o workflow, com o token do indexador.
      if (path === '/api/video-leve' && (method === 'GET' || method === 'POST' || method === 'PUT')) {
        if (!indexadorAutorizado(request, env)) return notFound();
        return await handleVideoLeve(request, env, url, { ok: jsonOk, erro: jsonErr });
      }
      if (path === '/api/galeria/apagadas' && method === 'GET') return await handleGaleriaApagadas(request, env, url);
      if (path === '/api/galeria/envio' && method === 'GET') return await handleGaleriaEnvio(request, env, url, ctx);
      // Envio de fotos pelo site (v4.0.0): o passe, o começo de um arquivo, as
      // partes dele e a pergunta "onde parou?". Ver handleEnvioInicia.
      if (path === '/api/envio/passe' && method === 'POST') return await handleEnvioPasse(request, env, ctx);
      if (path === '/api/envio/inicia' && method === 'POST') return await handleEnvioInicia(request, env, ctx);
      if (path === '/api/envio/parte' && method === 'PUT') return await handleEnvioParte(request, env, ctx, url);
      if (path === '/api/envio/estado' && method === 'POST') return await handleEnvioEstado(request, env);
      if (path === '/api/qr' && method === 'GET') return await handleQr(request, env, url);
      if (path === '/api/pastas' && method === 'GET') return await handlePastas(request, env, url);
      if (path === '/api/pasta-fotos' && method === 'GET') return await handlePastaFotos(request, env, url, ctx);
      if (path.startsWith('/api/events/') && method === 'DELETE') return await insiste(ctx, () => handleDeleteEvent(request, env, path));
      if (path === '/api/categories' && method === 'GET') return await handleGetCategories(request, env);
      if (path === '/api/categories' && method === 'POST') return await handleCreateCategory(request, env);
      if (path === '/api/categories/delete' && method === 'POST') return await insiste(ctx, () => handleDeleteCategory(request, env));
      if (path === '/api/metrics' && method === 'GET') return await handleMetrics(request, env);
      if (path === '/api/metrics/desempenho' && method === 'GET') return await handleMetricsDesempenho(request, env);
      if (path === '/api/metrics/fotos' && method === 'GET') return await handleMetricsFotos(request, env, url);
      if (path === '/api/metrics/diario' && method === 'GET') return await handleMetricsDiario(request, env, url);
      if (path === '/api/settings/password' && method === 'PUT') return await handleChangePassword(request, env, ctx);
      if (path === '/api/sessions/revoke-others' && method === 'POST') return await handleRevokeOtherSessions(request, env);
      if (path === '/api/settings/agenda' && method === 'PUT') return await handleSaveAgenda(request, env);
      if (path === '/api/contas' && (method === 'GET' || method === 'POST')) return await insiste(ctx, () => handleContasAPI(request, env));
      // HEAD chega aqui como GET (ver o topo do fetch): ele não baixa nada, então
      // não pode marcar um backup como feito.
      if (path === '/api/backup' && method === 'GET') return await handleGetBackup(request, env, ctx, interno.headOnly === true);
      if (path === '/api/backup/copias' && method === 'GET') return await handleListaCopias(request, env);
      if (path.startsWith('/api/backup/copias/') && method === 'GET') return await handleBaixaCopia(request, env, path.slice('/api/backup/copias/'.length));
      if (path === '/api/backup/restore' && method === 'POST') return await insiste(ctx, () => handleRestoreBackup(request, env));
      if (path === '/api/consent/export' && method === 'GET') return await handleConsentExport(request, env);
      if (path === '/api/titular' && method === 'POST') return await handleTitular(request, env);

      // Health check — tests Worker startup, KV connectivity, and hashing performance
      if (path === '/api/healthz' && method === 'GET') return await handleHealthz(request, env);

      const icsMatch = path.match(/^\/api\/lancamento\/([a-z0-9][a-z0-9-]*)\.ics$/);
      if (icsMatch && method === 'GET') return await handleLancamentoICS(request, env, icsMatch[1]);

      // Support page. ?tema= pre-fills the message field (used by the "reportar
      // bug"/"sugestão" links on the new-interface banner and footer) — cosmetic
      // only, never trusted server-side.
      if (path === '/suporte' && method === 'GET') {
        // Object.hasOwn: sem ele, `?tema=toString` acha Object.prototype.toString
        // e o textarea abre pré-preenchido com "function toString() { [native
        // code] }". Inofensivo, mas é lixo visível numa página de suporte.
        const tema = url.searchParams.get('tema');
        const msg = tema && Object.hasOwn(TEMA_PREFILLS, tema) ? /** @type {Record<string, string>} */ (TEMA_PREFILLS)[tema] : undefined;
        return html(supportHTML(false, '', msg ? { message: msg } : {}, nonce, await mintFormToken(env, 'suporte')), 200, nonce);
      }
      if (path === '/api/suporte' && method === 'POST') return await handleSupportRequest(request, env, nonce, ctx);

      // Privacy policy
      if (path === '/privacidade' && method === 'GET') return html(privacyHTML(), 200, nonce);

      // Terms of use
      if (path === '/termos' && method === 'GET') return html(termsHTML(), 200, nonce);

      // Central de Transparência — hub de privacidade/termos/segurança/conformidade.
      // /compliance responde igual: é o termo que alguém de fora procuraria.
      if ((path === '/legal' || path === '/compliance') && method === 'GET') return html(legalHTML(), 200, nonce);

      // Cada documento de conformidade tem página própria. Nada aqui manda o
      // visitante para fora do site: ler a política que rege os próprios dados
      // não pode depender de abrir outro serviço.
      const docMatch = path.match(LEGAL_DOC_PATH_RE);
      if (docMatch && method === 'GET') {
        const doc = findDoc(docMatch[1]);
        return doc ? html(docHTML(doc), 200, nonce) : notFound();
      }

      // About page
      if (path === '/sobre' && method === 'GET') return html(aboutHTML(await getAgenda(env), nonce), 200, nonce);

      // Gear list
      if (path === '/contas' && method === 'GET') return await handleContasPagina(request, env, url, nonce, 'html');
      if (path === '/contas.csv' && method === 'GET') return await handleContasPagina(request, env, url, nonce, 'csv');

      if (path === '/equipamentos' && method === 'GET') return html(gearHTML(), 200, nonce);

      // Public API
      if (path === '/api/removal-request' && method === 'POST') return await handleRemovalRequest(request, env, ctx);
      if (path === '/api/track-drive' && method === 'POST') return await handleTrackDrive(request, env, ctx);
      if (path === '/api/perf' && method === 'POST') return await handlePerfBeacon(request, env);
      if (path === '/api/drive-link' && method === 'POST') return await handleDriveLink(request, env, ctx);
      if (path === '/api/drive-code' && method === 'POST') return await handleDriveCode(request, env, ctx);
      // Controle de acesso por projeto (#136): a entrada pública (senha, código por e-mail)
      // e, só para o dono, a lista de e-mails e o "Encerrar todas as entradas".
      if (path === '/api/entrada/senha' && method === 'POST') return await handleEntradaSenha(request, env);
      if (path === '/api/entrada/codigo' && method === 'POST') return await handleEntradaCodigo(request, env, ctx);
      if (path === '/api/entrada/confirmar' && method === 'POST') return await handleEntradaConfirmar(request, env);
      if (path === '/api/controle/lista' && method === 'GET') return await handleControleLista(request, env, url);
      if (path === '/api/controle/encerrar' && method === 'POST') return await insiste(ctx, () => handleControleEncerrar(request, env));
      if (path === '/api/csp-report' && method === 'POST') return await handleCspReport(request, env);

      // Admin API — removal requests
      if (path === '/api/removal-requests' && method === 'GET') return await handleGetRemovalRequests(request, env);
      if (path === '/api/removal-requests' && method === 'POST') return await handleRegistraPedido(request, env);
      const qualFotoMatch = path.match(QUAL_FOTO_PATH_RE);
      if (qualFotoMatch && method === 'PUT') return await handleIndicaFoto(request, env, qualFotoMatch[1]);
      const resolveMatch = path.match(RESOLVE_REQUEST_PATH_RE);
      if (resolveMatch && method === 'PUT') return await insiste(ctx, () => handleResolveRequest(request, env, resolveMatch[1], ctx));
      const fotoRemovidaMatch = path.match(FOTO_REMOVIDA_PATH_RE);
      if (fotoRemovidaMatch && method === 'POST') return await insiste(ctx, () => handleFotoRemovidaNoAr(request, env, fotoRemovidaMatch[1]));

      // Evento só para aprovados (v6.3.0): o pedido com a selfie (público) e o
      // que o dono e a editora fazem com ele.
      if (path === '/api/acesso/pedir' && method === 'POST') return await handleAcessoPedir(request, env, ctx);
      if (path === '/api/acesso/desistir' && method === 'POST') return await handleAcessoDesistir(request, env, url);
      if (path === '/api/acesso/sair' && method === 'POST') return await handleSair(request, env, url);
      if (path === '/api/limpa-cache' && method === 'POST') return respondeCacheLimpo();
      if (path === '/api/acesso/painel' && method === 'GET') return await handleAcessoPainel(request, env, url);
      if (path === '/api/acesso/decidir' && method === 'POST') return await handleAcessoDecidir(request, env);
      if (path === '/api/acesso/conferir' && method === 'POST') return await handleAcessoConferir(request, env);
      if (path === '/api/acesso/conferido' && method === 'POST') return await handleAcessoConferido(request, env);
      if (path === '/api/acesso/liberar' && method === 'POST') return await handleAcessoLiberar(request, env);
      if (path === '/api/acesso/cancelar' && method === 'POST') return await handleAcessoCancelar(request, env);
      if (path === '/api/acesso/lista' && method === 'POST') return await handleAcessoLista(request, env);
      if (path === '/api/acesso/fechar-todos' && method === 'POST') return await insiste(ctx, () => handleAcessoFecharTodos(request, env));
      if (path === '/api/acesso/religar' && method === 'POST') return await insiste(ctx, () => handleAcessoReligar(request, env));
      const selfieMatch = path.match(ACESSO_SELFIE_RE);
      if (selfieMatch && method === 'GET') return await handleAcessoSelfie(request, env, selfieMatch[1], selfieMatch[2]);
      const acessoMatch = path.match(ACESSO_PAGINA_RE);
      if (acessoMatch && method === 'GET') return await handleAcessoPagina(request, env, acessoMatch[1], url, nonce);

      // Galeria própria (#235). Quem vê decide podeVerGaleria(); para quem não
      // pode, o mesmo 404 de uma rota que não existe.
      const galeriaMatch = path.match(GALERIA_PATH_RE);
      if (galeriaMatch && method === 'GET') return await handleGaleriaPagina(request, env, galeriaMatch[1], url, nonce, ctx);
      const baixarMatch = path.match(GALERIA_BAIXAR_RE);
      if (baixarMatch && method === 'GET') return await handleGaleriaBaixar(request, env, baixarMatch[1], baixarMatch[2], url, ctx);
      const capBaixarMatch = path.match(GALERIA_CAP_BAIXAR_RE);
      if (capBaixarMatch && method === 'GET') return await handleGaleriaBaixar(request, env, capBaixarMatch[1], capBaixarMatch[3], url, ctx, capBaixarMatch[2]);
      const videoMatch = path.match(GALERIA_VIDEO_RE);
      if (videoMatch && method === 'GET') return await handleGaleriaVideo(request, env, videoMatch[1], videoMatch[2], ctx);
      const capVideoMatch = path.match(GALERIA_CAP_VIDEO_RE);
      if (capVideoMatch && method === 'GET') return await handleGaleriaVideo(request, env, capVideoMatch[1], capVideoMatch[3], ctx, capVideoMatch[2]);
      // A página de envio (v4.0.0) vem ANTES da rota de evento: "enviar" não é
      // um evento (uma pasta com esse nome ficaria sem página).
      const enviarMatch = path.match(GALERIA_ENVIAR_RE);
      if (enviarMatch && method === 'GET') return await handleEnvioPagina(request, env, enviarMatch[1], url, nonce, ctx);
      const ajudaMatch = path.match(GALERIA_AJUDA_RE);
      if (ajudaMatch && method === 'GET') return await handleAjuda(request, env, ajudaMatch[1], ajudaMatch[2] || '', nonce);
      const numerosMatch = path.match(GALERIA_NUMEROS_RE);
      if (numerosMatch && method === 'GET') return await handleNumeros(request, env, numerosMatch[1], nonce, ctx);
      const mosaicoMatch = path.match(MOSAICO_RE);
      if (mosaicoMatch && method === 'GET') return mosaicoMatch[2] ? await handleMosaicoPedaco(request, env, mosaicoMatch[1], mosaicoMatch[2], mosaicoMatch[3]) : await handleMosaico(request, env, mosaicoMatch[1], nonce);
      const capMatch = path.match(GALERIA_CAP_RE);
      if (capMatch && method === 'GET') return await handleGaleriaPagina(request, env, capMatch[1], url, nonce, ctx, capMatch[2]);

      // Event detail pages — must be last
      const slugMatch = path.match(SLUG_PATH_RE);
      if (slugMatch && method === 'GET') return await handleEventPage(request, env, slugMatch[1], ctx, nonce, interno.headOnly === true);

      return notFound();
    } catch (err) {
      // Corpo acima do teto (lerCorpo, v5.2.2): é o visitante mandando demais,
      // não o site quebrando — 413, sem log de erro nem e-mail ao dono.
      if (err instanceof CorpoGrandeDemais) return jsonErr('Pedido grande demais.', 413);
      // Outra gravação passou na frente e `insiste` não conseguiu refazer: nada
      // foi salvo, e quem pediu fica sabendo. Também não é o site quebrando.
      if (err instanceof MudouNoMeio) return jsonErr(err.message, 409);
      console.error(err);
      // Best-effort admin alert — never lets an alerting failure affect the
      // response the visitor actually gets (fire-and-forget, own try/catch
      // inside sendErrorAlert too; this .catch is just an extra backstop).
      ctx.waitUntil(sendErrorAlert(env, err, { path, method }).catch(() => {}));
      if (err instanceof EventosIlegiveis) {
        return path.startsWith('/api/') ? jsonErr(`Não deu para fazer isso: ${err.message}.`, 503) : errorPage('503', 'Indisponível no momento. Tente de novo mais tarde.', 503);
      }
      return serverError();
    }
  },

  // Cron de 5 em 5 minutos: batimento do Kuma, avisos de fotos novas, disparo
  // do indexador, fotos sumidas, medição do R2 e IndexNow. As tarefas diárias
  // (carimbo cron:last no KV, poda de pedidos e de consentimento) rodam só na
  // execução das 03:00 UTC: gravar no KV a cada 5 min seriam 288 escritas/dia.
  // Configurado em wrangler.toml ([triggers] crons).
  /**
   * @param {ScheduledController} event
   * @param {Env} env
   * @param {ExecutionContext} ctx
   */
  async scheduled(event, env, ctx) {
    // `force` pula a trava de tempo, que serve ao tráfego, não ao cron.
    ctx.waitUntil(pushToKuma(env, { force: true }));
    // Medição do bucket do R2 (src/r2-limite.js): é ela que libera as cópias
    // do primeiro download e as miniaturas (o teto falha fechado sem ela).
    // Não há mais pré-cópia: o original só vai para o R2 quando alguém o baixa.
    if (env.FOTOS_R2) ctx.waitUntil(usoAtualizado(env).catch(e => console.error('r2: medição falhou', e)));
    // Aviso de fotos novas no celular (v3.8.4): o que estiver pendente, em lotes.
    ctx.waitUntil(avisosDoCron(env).catch(e => console.error('aviso falhou', e)));
    // Busca pelo rosto: renova as listas que ninguém abriu e, se algo mudou, chama
    // o indexador. Nesta ordem, para a foto nova sair na mesma passada.
    ctx.waitUntil(getEvents(env).then(async evs => {
      await releAlbunsParados(env, evs).catch(e => console.error('galeria: a releitura dos álbuns parados falhou', errMessage(e)));
      await disparoDoCron(env, evs);
    }).catch(e => console.error('rosto: disparo do cron falhou', errMessage(e))));
    // A prévia borrada das fotos novas (src/previa-borrada.js): uma pasta por execução.
    ctx.waitUntil(previasDoCron(env).catch(e => console.error('prévia borrada: a passada falhou', errMessage(e))));
    // Fotos sumidas do Drive que faltam conferir (v5.2.6): um lote por execução.
    ctx.waitUntil(getEvents(env).then(evs => retomaSumidas(env, evs)).catch(e => noteDegraded('fotos sumidas: fila não andou', '', e)));
    // IndexNow (v3.11.0): avisa Bing e cia. do que entrou ou saiu do site.
    if (indexNowLigado(env) && ehPassadaDoIndexNow(event)) ctx.waitUntil(indexNowDoCron(env));
    // Pedidos de remoção esperando resposta (6.21.0, #499): às 9h de São Paulo, e
    // não à meia-noite do resto das tarefas diárias.
    if (ehHoraDoLembrete(event)) {
      ctx.waitUntil(lembraPedidosParados(env).catch(e => noteDegraded('lembrete de pedidos de remoção falhou', '', e)));
      // Longe da poda da madrugada, que regrava os mesmos pedidos: o KV só aceita uma
      // escrita por segundo em cada chave.
      ctx.waitUntil(completaMedidas(env).catch(e => noteDegraded('pedidos de remoção antigos: as medidas da foto não foram completadas', 'a próxima passada diária tenta de novo', e)));
    }
    if (!ehExecucaoDiaria(event)) return;
    // Cópias do R2 que ninguém pede há 7 dias (miniaturas) e originais com mais
    // de 30 dias (src/foto-rota.js, varreR2). O lifecycle do bucket faz o mesmo.
    ctx.waitUntil(varreR2(env, Date.now()).then(r => { if (r.apagadas) console.log(`r2: ${r.apagadas} cópia(s) sem uso apagadas (${r.originais} originais)`); }).catch(e => console.error('r2: varredura falhou', e)));
    ctx.waitUntil(varreQuadrosDoAcesso(env).catch(e => noteDegraded('acesso: a varredura das fotos do rosto no R2 falhou', 'a próxima passada diária tenta de novo', e)));
    // Carimbo do último disparo diário: o /api/healthz (e o painel de status)
    // detectam um agendamento morto em silêncio — um job parado não emite erro.
    ctx.waitUntil(env.FOTOS.put('cron:last', new Date().toISOString()).catch(e => console.error('cron heartbeat failed', e)));
    // A cópia do dia dos projetos, categorias e contas (6.24.0, #505).
    ctx.waitUntil(guardaCopiaDoDia(env).catch(e => {
      console.error('cópia automática falhou', e);
      return sendErrorAlert(env, e, { path: 'cron:guardaCopiaDoDia' }).catch(() => {});
    }));
    ctx.waitUntil(pruneResolvedRemovalRequests(env).catch(e => {
      console.error('retention prune failed', e);
      return sendErrorAlert(env, e, { path: 'cron:pruneResolvedRemovalRequests' }).catch(() => {});
    }));
    ctx.waitUntil(pruneOldConsent(env).catch(e => {
      console.error('consent prune failed', e);
      return sendErrorAlert(env, e, { path: 'cron:pruneOldConsent' }).catch(() => {});
    }));
    // Índices de rostos marcados para apagar (v3.8.9): projeto excluído ou
    // busca desligada. Com ROSTO_APAGA_INDICE = false só são contados.
    ctx.waitUntil(apagaIndicesVencidos(env, credAws(env)).then(r => {
      if (r.retidos) console.log(`rosto: ${r.retidos} índice(s) marcados para apagar ficam guardados (ROSTO_APAGA_INDICE = false)`);
      if (r.falhas || r.semChave) noteDegraded('índice de rostos por apagar', `${r.falhas} com falha na AWS, ${r.semChave} sem as chaves da AWS no Worker; a próxima passada diária tenta de novo`);
    }).catch(e => noteDegraded('índice de rostos por apagar falhou', '', e)));
    ctx.waitUntil(apagaPreviasSoltas(env).catch(e => console.error('prévia borrada: a faxina falhou', errMessage(e))));
    // A faxina das cópias de fotos ocultas no R2 (v3.8.8): ver a função.
    ctx.waitUntil(faxinaDasOcultasNoR2(env).catch(e => noteDegraded('faxina das fotos ocultas no R2 falhou', '', e)));
    ctx.waitUntil(limpaMosaicos(env).catch(e => noteDegraded('faxina do mosaico da turma falhou', '', e)));
    // Evento só para aprovados (v6.3.0): pedido parado há 7 dias é recusado e
    // a selfie sai do R2; o dono recebe o resumo dos pedidos novos.
    ctx.waitUntil(acessoDoCron(env).catch(e => noteDegraded('acesso: poda dos pedidos falhou', '', e)));
  },
};

/**
 * A execução das 03:00 UTC (a única que faz as tarefas diárias). Sem
 * `scheduledTime` (chamada direta, como nos testes) conta como diária.
 * @param {{ scheduledTime?: number } | undefined} event
 */
export function ehExecucaoDiaria(event) {
  const t = event && event.scheduledTime;
  if (typeof t !== 'number') return true;
  const d = new Date(t);
  return d.getUTCHours() === 3 && d.getUTCMinutes() < 5;
}

/**
 * A execução das 12:00 UTC (9h em São Paulo): o lembrete dos pedidos parados. Uma
 * vez por dia, pelo mesmo motivo de `ehExecucaoDiaria`.
 * @param {{ scheduledTime?: number } | undefined} event
 */
export function ehHoraDoLembrete(event) {
  const t = event && event.scheduledTime;
  if (typeof t !== 'number') return true;
  const d = new Date(t);
  return d.getUTCHours() === 12 && d.getUTCMinutes() < 5;
}

// O que a Cloudflare chama. Em produção é `worker.fetch` direto; numa Prévia de
// PR (Worker Previews, `AMBIENTE = "previa"` — só no bloco [previews] do
// wrangler.toml) a camada de src/previa.js vem por fora: faixa, noindex,
// Turnstile de teste. Ver o comentário no topo de lá.
export default {
  /**
   * @param {Request} request
   * @param {Env} env
   * @param {ExecutionContext} ctxReal
   */
  async fetch(request, env, ctxReal) {
    const { ctx, depoisDeTudo } = coletaTarefas(ctxReal);
    try {
      // Por fora de tudo: a prévia ainda mexe no HTML, e todo HTML passa por aqui.
      return htmlSemTransformacao(request, !ehPrevia(env)
        ? await worker.fetch(request, env, ctx)
        : await fetchDaPrevia(request, env, ctx, {
          rotear: (r, e, c) => worker.fetch(r, e, c),
          // As ações da faixa (gerar métricas, zerar limites) pedem a sessão do
          // painel — a mesma checagem das rotas /api/ de admin.
          autenticado: async (r, e) => (await checkAuth(r, e)) === null,
        }));
    } finally {
      // O que degradou neste pedido vai para o Durable Object (v3.11.0), para
      // o healthz de outro isolate ver. Sem nada novo, nenhuma chamada.
      depoisDeTudo(() => guardaDegradacoes(env));
    }
  },
  /**
   * @param {ScheduledController} event
   * @param {Env} env
   * @param {ExecutionContext} ctxReal
   */
  async scheduled(event, env, ctxReal) {
    const { ctx, depoisDeTudo } = coletaTarefas(ctxReal);
    try {
      return await worker.scheduled(event, env, ctx);
    } finally {
      depoisDeTudo(() => guardaDegradacoes(env));
    }
  },
};

/**
 * Um `ctx` que anota cada tarefa posta em `waitUntil`, e `depoisDeTudo(f)`, que
 * roda `f` quando todas elas (e as que elas puserem) terminarem.
 *
 * Por quê: o cron põe todo o trabalho em `waitUntil` e retorna na hora; o
 * `finally` que copia as degradações rodava ANTES de qualquer tarefa falhar, e
 * a faxina do R2 que falhasse às 03:00 nunca chegava ao Durable Object. O mesmo
 * vale, em menor grau, para o que degrada depois da resposta de um pedido.
 * Só `waitUntil` é usado do ExecutionContext neste Worker; o resto não passa.
 *
 * Limite conhecido: a cópia divide o prazo do `waitUntil` (30 s) com as
 * tarefas. Se uma delas estourar o prazo, a cópia é cortada junto e a
 * degradação daquele pedido só aparece no healthz quando outro pedido ou
 * passada do cron a copiar. Aceitável: o rótulo fica na fila do isolate.
 * @param {ExecutionContext | undefined} ctxReal
 */
export function coletaTarefas(ctxReal) {
  if (!ctxReal || typeof ctxReal.waitUntil !== 'function') {
    return { ctx: /** @type {ExecutionContext} */ (/** @type {unknown} */ (ctxReal)), depoisDeTudo: (/** @type {() => Promise<unknown>} */ _f) => {} };
  }
  /** @type {Promise<unknown>[]} */
  const tarefas = [];
  const ctx = /** @type {ExecutionContext} */ (/** @type {unknown} */ ({
    waitUntil(/** @type {Promise<unknown>} */ p) {
      tarefas.push(Promise.resolve(p).catch(() => {}));
      ctxReal.waitUntil(p);
    },
    passThroughOnException() { ctxReal.passThroughOnException(); },
  }));
  /** @param {() => Promise<unknown>} f */
  const depoisDeTudo = f => {
    ctxReal.waitUntil((async () => {
      // Em laço: uma tarefa pode pôr outra em waitUntil enquanto roda.
      let vistas = 0;
      while (vistas < tarefas.length) {
        const lote = tarefas.slice(vistas);
        vistas = tarefas.length;
        await Promise.allSettled(lote);
      }
      await f();
    })());
  };
  return { ctx, depoisDeTudo };
}
