import { chaveVapid, endpointValido, inscreve, desinscreve, marcaFotosNovas, enviaPendentes, apagaInscricoes, SERVICE_WORKER } from './aviso.js';
import { registraSaida, listaSaidas, desfazUmaSaida, geracaoDoIndice, marcaIndiceParaApagar, cancelaApagarIndice, indiceSeraApagadoEm, apagaIndiceDoAlbum, apagaIndicesVencidos } from './saidas.js';
import { varreR2, lerRotaFoto, lerChaveFoto, respondeFoto, originalDoR2, originalNoR2, copiaOriginalParaR2, intervaloPedido, videoDoR2, assinadorDeFotos, assinaturaDaFotoConfere, apagaCopiasDaFoto } from './foto-rota.js';
import { galleryHTML } from './ui/gallery.js';
import { INDEXNOW_CAMINHO, respostaDaChave, indexNowLigado, ehPassadaDoIndexNow, avisaIndexNow } from './indexnow.js';
import { eventHTML } from './ui/event.js';
import { relatorioHTML } from './ui/relatorio.js';
import { loginHTML, dashboardHTML, PAINEL_JS } from './ui/dashboard.js';
import { supportHTML } from './ui/support.js';
import { privacyHTML } from './ui/privacy.js';
import { termsHTML } from './ui/terms.js';
import { paginaDeErroHTML } from './ui/erro.js';
import { aboutHTML } from './ui/about.js';
import { gearHTML } from './ui/gear.js';
import { legalHTML } from './ui/legal.js';
import { docHTML } from './ui/doc.js';
import { findDoc, LEGAL_DOCS } from './content/legal-docs.js';
import { FONTS } from './content/fonts.js';
import { VENDOR } from './content/vendor.js';
import { galeriaHTML, GALERIA_JS } from './ui/galeria.js';
import { GALERIA_EXTRA_JS } from './ui/galeria-extra.js';
import { ajudaHTML } from './ui/ajuda.js';
import { numerosHTML, numerosDoAlbum } from './ui/numeros.js';
import { galeriaIndiceHTML } from './ui/galeria-indice.js';
import { ICON_SVG } from './content/icon-svg.js';
import { ICONES } from './content/icons.js';
import { nomeAmigavel } from './nomes.js';
import { comDataDoDownload, ehJpeg } from './data-download.js';
import { avisaAutor } from './avisoautor.js';
import { qrLinhas } from './qr.js';
import { usoAtualizado } from './r2-limite.js';
import { resumoDoR2 } from './r2-limite.js';
import { handleVideoLeve, qualidadeLeve, chaveLeve, achadoNaMemoria, guardaAchado } from './video-leve.js';
import { ordemDaLinha, mesDoEvento, idsDeFotoDoIndice, comDatasDoDono, DATA_DO_EVENTO_RE, idDaCapa } from './ui/album.js';
import { enviarHTML } from './ui/enviar.js';
import {
  EnvioError, envioLigado, saudeDoEnvio, criaSessao, enviaParte, consultaSessao, cancelaSessao, procuraDuplicata, cabeNoDrive,
  selaSessao, abreSessao, nomeDeArquivo, tipoDoArquivo, bytesConferem, fpValido, dataModificada, limpaAssinatura, descricaoDoEnvio,
} from './envio.js';
import { pastaDoDrive, listaPasta, achaFoto, achaArquivo, ehVideo, temVideo, urlLh3, urlOriginal, erroDaApi, idDriveValido, semOcultas, normalizaOcultas, normalizaFaixa, normalizaPendentes, casaRedesCacheado, pastaInstagram, normalizaCreditos, normalizaAjusteHorario, DriveError, alvoDaGaleria, lerResumo, registraResumo, comPrefixoDeCapitulo, listaCapitulos, comOrdemDoDono, politicaDaGaleria, politicaDoInstagram, periodoValido, pastasDeEnvio, arvoreDePastas, parseCreditos, planoPago, capVazio, chavesDeEnvio, chavePasta, medeCapas, normalizaProporcoes } from './drive.js';

// Validade do passe da galeria própria (12 h: o dia do evento inteiro).
const GALERIA_PASSE_SECS = 12 * 60 * 60;
import { ehPrevia, fetchDaPrevia } from './previa.js';
import { apagaSnapshotsDoProjeto, galeriasVaziasNoSnapshot, fotoNoSnapshot, pastasComArquivo } from './snapshot.js';
import { opcoesDaLista, listaApagadas, apagaApagadasDoProjeto, retomaSumidas } from './sumiram.js';
import { listaPedidos, lePedido, gravaPedido, regravaPedido, migraLegado, podaResolvidos } from './pedidos.js';
import {
  getEvents, saveEvents, getCategories, saveCategories, MAX_CATEGORIES, MAX_CATEGORY_LEN,
  getAgenda, saveAgenda, limpaAgenda, getUltimoBackup, registraUltimoBackup,
  hashPassword, verifyPassword, generateToken, sha256Hex,
  CorpoGrandeDemais, lerCorpo, lerTexto, lerFormulario,
  verifySession, encerraOutrasSessoes, escape, validateSlug, origemDoAlbum, baseDaGaleria, counterStub, enderecoDoAlbum, enderecoDoEvento, albumLancado, albumSurpresa, albumAbertoAoPublico, albumListado, timingSafeEqual, RESERVED_SLUGS, generateId, checkRateLimit, peekRateLimit, takeToken, devolveToken,
  noteKvFailure, noteDegraded, degradacoesDeTodos, guardaDegradacoes, toCount, errMessage,
  bumpCounter, readTopFotos, readCounters, deleteCounters, readSerie, hojeEmSaoPaulo, diaMenos,
  sendRemovalEmail, sendConfirmationEmail, sendResolvedEmail, sendMantidaEmail, sendSupportEmail, sendDriveCodeEmail, sendModeracaoEmail, emailCanonico,
  toHttps, safeUrl, isLikelyImage, sortEvents, eventYear, csvResponse, ipParaLimite, stripImageMetadata,
  TERMS_VERSION, CONSENT_LABEL, ACCESS_TYPES, ACCESS_DECLARATIONS, isRestrictedAccess, exigeAprovacao, aprovacaoLigada, paiDoAlbum, filhosDoAlbum, marcaDoAlbum, nomeDeConsentimento,
  sendErrorAlert, sendLoginAlert, sendNoscriptSweepAlert, sendSaidasAlert, sendPedidosDeAcessoAlert, cotaDeEmail,
  limparMensagemErro, PERF_ERR_MAX,
  SESSION_TTL_SECS, sessionCookie, sessionRecord, sessionTokenFromRequest,
  youtubeIdFrom, youtubeMaisFrom,
} from './utils.js';
import { chavePixValida } from './pix.js';
import {
  temAcesso, leAcesso, cookieDeAcesso, cookieDoPedido, pedidoDoAparelho, apagaCookieDoPedido,
  nomeLimpo, recadoLimpo, normalizaLista, descreveAparelho, quadrosDoPedido, chaveDaSelfie, idValido, gravaConferencia, quadroDeFrente,
  pedeAcesso, contaPendentes, lePedido as lePedidoDeAcesso, entregaAcesso, nomeDaPessoa, painelDoAcesso, aprova, recusa,
  liberaAparelho, cancelaPessoa, fechaTodosNoD1, gravaLista, podaPedidos, resumoDoDia, apagaAcessoDoProjeto, confereLiberado,
} from './acesso.js';
import { disparoDoCron, disparaIndexador, progressoDosProjetos, tokenDeDisparo, DISPARO_PROJETO_S } from './disparo.js';
import { credAws, imagemValida, buscaPorRosto, atualizaPorFaces, sairDaBusca, saiuDaBusca, ehAcelerado, imagensDaBusca, uneBuscasDeRosto, precisaOutraEtapa } from './rosto.js';
import { sorteiaDesafio, desafioValido, conferePresenca, leConferencia, podeConferirDeNovo } from './acesso-prova.js';
import { termosDaBusca, itemDaBusca, buscaNasFotos, apagaBuscaDoProjeto, leEstadoDoIndexador, gravaEstadoDoIndexador, apagaEstadoDoIndexador, errosDoIndexadorLimpos, leErrosDoIndexador, gravaErrosDoIndexador, ajusteDoAlbum, comOAlbumDeHoje, normalizaBuscaLeituras } from './busca.js';
import { emBreveHTML, ICONE_ALBUM_SVG } from './ui/em-breve.js';
import { aguardandoLancamento, esperaHTML, lancamentoICS, nomeDoICS } from './ui/aguarde.js';
import { OG_ENTRENOS } from './content/og-entrenos.js';
import { ICONE_ENTRENOS_PNG_B64 } from './content/icone-entrenos-png.js';
import { albumEmDestaque, destaqueParaApi, DESTAQUE_EMBED_JS } from './ui/destaque.js';
import {
  generateNonce, htmlSecurityHeaders, adminHtmlSecurityHeaders, dataSecurityHeaders,
  isCrossSiteRequest, signToken, verifyToken, validatePassword,
  HONEYPOT_FIELD, honeypotTripped,
} from './security.js';
import {
  SIGNING_SECRET_MIN_LENGTH, DRIVE_NONCE_TTL_SECS,
  FORM_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, DEFAULT_EVENT,
  NOSCRIPT_SWEEP_MIN_SLUGS, NOSCRIPT_SWEEP_WINDOW_SECS, NOSCRIPT_RESTRITOS_POR_IP, HEALTHZ_CONTRATO, VERSAO,
  DRIVE_GATE_BUCKET, DRIVE_GATE_NOSCRIPT_BUCKET, DRIVE_CLICK_BUCKET, FORM_LIMIT_PER_HOUR,
  EMAIL_CODE_TTL_SECS, EMAIL_CODE_SEND_BUCKET, EMAIL_CODE_PER_ADDRESS_PER_HOUR, EMAIL_CODE_DAILY_CAP,
  EMAIL_CODE_VERIFY_BUCKET, EMAIL_RE, GALERIA_MAX_CHAMADAS_IG, GALERIA_MAX_CHAMADAS_IG_PAGO, SITEMAP_PROJETOS_COM_CAPITULOS_PAGO, GALERIA_MAX_OCULTAS, FAIXA_MAX_FOTOS,
  GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA, GALERIA_REMOCAO_EMAIL_POR_IP_DIA, GALERIA_REMOCAO_MOTIVOS,
  DOMINIOS_DE_ALBUM, LANCAMENTO_MAX_DIAS, BUSCA_IP_BUCKET, BUSCA_LOTE_MAX, AVISO_INSCRICAO_IP_BUCKET,
  PREVIA_SENHA_MIN, PREVIA_COOKIE_DIAS, PREVIA_TENTATIVAS_POR_IP_HORA, PREVIA_TENTATIVAS_POR_DIA, GALERIA_ABERTURA_MAX, GALERIA_ESTILOS, GALERIA_RECADO_MAX, ROSTO_BUSCA_IP_BUCKET, ROSTO_BUSCA_GLOBAL_BUCKET, ROSTO_SAIR_POR_IP_DIA, ROSTO_SAIR_POR_DIA, ROSTO_APAGA_INDICE, esperaDaBuscaNoPico, METRICAS_DIAS_MAX, GATE_METODOS, GALERIA_BAIXAR_BUCKET, DOWNLOAD_RETENTATIVA_MS, DOWNLOAD_OCUPADO_MIN_S, DOWNLOAD_OCUPADO_MAX_S, ROBO_UA_RE, SUMIRAM_RETENCAO_DIAS,
  ENVIO_IP_BUCKET, ENVIO_PASSE_IP_BUCKET, ENVIO_PARTE_IP_BUCKET, ENVIO_TETO_ARQUIVOS_DIA, ENVIO_TETO_MB_DIA, ENVIO_PASSE_TTL_SECS,
  ENVIO_MAX_BYTES, ENVIO_PARTE_MAX_BYTES, ENVIO_PARTE_MULTIPLO, ENVIO_DECLARACAO, ROSTO_ACEITE_BUSCA, ROSTO_ACEITE_SAIR,
  CORPO_JSON_MAX, CORPO_FORMULARIO_MAX, CORPO_BACKUP_MAX, CORPO_INDEXADOR_MAX,
  PALETA_ALBUM, CONTROLE_DIAS_MAX, CONTROLE_SENHA_MIN, CONTROLE_SENHA_ERROS_IP_HORA, CONTROLE_SENHA_ERROS_DIA, CONTROLE_CODIGO_TENTATIVAS, CONTROLE_CODIGO_TTL_SECS, CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA, ACESSO_APARELHOS_MAX, ACESSO_PEDIDOS_IP_HORA, ACESSO_PENDENTES_MAX, ACESSO_PEDIDO_VALIDADE_DIAS, ACESSO_CORPO_MAX, ACESSO_CONFERENCIAS_DIA, TURNSTILE_SITE_KEY,
} from './config.js';
import { paginaDoCadeadoHTML, paginaDosPedidosHTML, ACESSO_ACEITE, ACESSO_ACEITE_V1, ACESSO_ACEITE_PROJETO } from './ui/acesso.js';
import { paginaDeEntradaHTML, paginaVencidaHTML, comAvisoDeValidade } from './ui/entrada.js';
import {
  controleLigado, metodosDoControle, cookieDeControle, leControle, normalizaListaDeEmails, emailNaLista, chaveDoEmail,
  leListaDeEmails, gravaListaDeEmails, validadeDaGaleria, normalizaDisponivelAte,
} from './controle.js';

// Classes de Durable Object têm de ser exportadas pelo módulo de entrada — é
// como o runtime as encontra a partir dos bindings do wrangler.toml. Sem esta
// linha o deploy sobe com bindings apontando para classes inexistentes.
export { Counter, RateLimiter } from './counters.js';

/**
 * @typedef {import('./utils.js').Env} Env
 * @typedef {import('./utils.js').Evento} Evento
 * @typedef {import('./utils.js').Pedido} Pedido
 */

const SITE_URL = 'https://fotos.lucafchala.com';
const REMOVAL_RETENTION_DAYS = 180; // resolved removal requests are purged after this
const CONSENT_RETENTION_DAYS = 1825; // image-use consent rows purged after this (~5 anos — prazo prescricional de reparação civil)
// Teto para campos de URL (photos, driveUrl, driveUrlInstagram, driveUrlVideos, projectUrl).
// Era 500 — curto demais para link do Drive/Fotos com resourcekey ou URL
// assinada (S3/GCS) com token na querystring; truncar no meio não dava erro,
// só salvava um link que não carregava. 2000 cobre com folga.
const MAX_URL_LENGTH = 2000;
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
// utils.js; reexportado aqui para não quebrar quem já importava daqui.
export { toCount };

// ---------------------------------------------------------------------------
// Segredo de assinatura dos tokens sem estado
// ---------------------------------------------------------------------------
// Um único segredo cobre o nonce de página do /api/drive-link e o token dos
// formulários públicos; `purpose` no payload separa os usos.
//
// Sem o segredo, os dois controles ficam DESLIGADOS em vez de recusar tudo —
// foge do "fail closed" do resto do arquivo de propósito: um segredo ausente é
// erro de deploy, e fail-closed aqui derrubaria o site inteiro por causa de um
// controle extra, por cima de defesas que continuam de pé (Turnstile, rate
// limit, consentimento). `auditSite()` acusa a falta em /api/healthz até
// alguém rodar `npx wrangler secret put SIGNING_SECRET`.
//
// Piso de TAMANHO na chave: um segredo curto permite varrer o espaço offline a
// partir de um único token assinado e forjar nonce/token à vontade com o
// painel jurando que está protegido. Ver SIGNING_SECRET_MIN_LENGTH em config.js.

// Fonte única da verdade sobre o estado do segredo — `signingSecret()` e o
// relatório do /api/healthz/painel leem daqui, para não divergir.
// `wrangler secret put` aceita valor vazio ou só espaço em branco sem
// reclamar, então cada estado (ausente / vazio / só espaço / curto demais)
// tem mensagem própria: "ausente" e "vazio" pedem ações opostas (criar vs.
// recriar), e o painel da Cloudflare não mostra o valor de um secret — esta
// mensagem é a única forma de distinguir os dois de fora.
/**
 * @param {Partial<Env>} env
 */
export function signingSecretProblem(env) {
  const raw = env?.SIGNING_SECRET;

  if (raw === undefined || raw === null) {
    return 'NÃO EXISTE neste Worker — o binding não chegou (confira se salvou no Worker certo)';
  }
  if (typeof raw !== 'string') {
    return `tipo inesperado (${typeof raw}) — esperado texto`;
  }
  if (raw === '') {
    return 'EXISTE neste Worker, mas o valor está VAZIO — recrie colando o valor';
  }

  const limpo = raw.trim();
  if (!limpo) {
    return `EXISTE, mas só contém espaço em branco (${raw.length} caractere(s)) — recrie colando o valor`;
  }
  if (limpo.length < SIGNING_SECRET_MIN_LENGTH) {
    return `curto demais (${limpo.length} de ${SIGNING_SECRET_MIN_LENGTH} caracteres) — o valor entrou cortado`;
  }
  return null;
}

/**
 * @param {Env} env
 */
function signingSecret(env) {
  // `?? ''` é inalcançável (signingSecretProblem já garantiu que o segredo
  // existe); só está aqui porque tsc não enxerga essa prova entre as funções.
  return signingSecretProblem(env) ? null : (env.SIGNING_SECRET ?? '').trim();
}

// Janela generosa de propósito: é o último passo de uma leitura de Termos, e
// ninguém deve perder acesso por ter lido com calma. Ver DRIVE_NONCE_TTL_SECS.
/**
 * @param {Env} env
 * @param {string} slug
 */
export async function mintDriveNonce(env, slug) {
  const secret = signingSecret(env);
  if (!secret) return '';
  return signToken(secret, { purpose: 'drive', scope: slug, ttlSecs: DRIVE_NONCE_TTL_SECS });
}

// `preAged` emite um token que já nasce com a idade mínima cumprida, para as
// re-renderizações de erro do formulário: sem isso, corrigir e reenviar em
// poucos segundos levava "envio rápido demais" em cima do erro anterior.
// Funciona porque verifyToken deriva o instante de emissão de `exp - ttlSecs`
// — assinar com TTL menor faz o token parecer mais velho do que é.
/**
 * @param {Env} env
 * @param {string} form
 * @param {{ preAged?: boolean }} [opts]
 */
export async function mintFormToken(env, form, { preAged = false } = {}) {
  const secret = signingSecret(env);
  if (!secret) return '';
  return signToken(secret, {
    purpose: 'form',
    scope: form,
    ttlSecs: preAged ? FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS : FORM_TOKEN_TTL_SECS,
  });
}

// HEAD deve responder exatamente como GET — mesmo status, mesmos cabeçalhos,
// sem corpo (RFC 9110 §9.3.2). As rotas abaixo só casam `method === 'GET'`,
// então sem isto todo HEAD caía em 404 (monitor de uptime, verificadores de
// link e crawlers usam HEAD para não baixar o corpo). Delega ao roteamento
// normal com um GET equivalente e descarta o corpo — mesmo custo de KV que um
// GET, o que é correto: cabeçalho inventado sem passar pelo handler mentiria.
/**
 * @param {Response} res
 */
function stripBody(res) {
  return new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
}

// Regexes de rota, hoisted para não recompilar um RegExp por requisição —
// `fetch()` roda para todo request que chega no Worker.
const LEGAL_DOC_PATH_RE = /^\/legal\/([a-z0-9-]+)$/;
const RESOLVE_REQUEST_PATH_RE = /^\/api\/removal-requests\/([a-f0-9]+)\/resolve$/;
const SLUG_PATH_RE = /^\/([a-z0-9][a-z0-9-]*)$/;
const GALERIA_PATH_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)$/;
// Evento só para aprovados (v6.3.0): a página de quem aprova e a selfie.
const ACESSO_PAGINA_RE = /^\/acesso\/([a-z0-9][a-z0-9-]*)$/;
const ACESSO_SELFIE_RE = /^\/api\/acesso\/selfie\/([a-z0-9][a-z0-9-]*)\/([a-f0-9]{16})$/;
const GALERIA_BAIXAR_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/baixar\/([A-Za-z0-9_-]{10,200})$/;
// Galeria por capítulos (v3.1): /galeria/<slug>/<capítulo> e o download dele.
// "baixar" e "sitemap" são slugs reservados (drive.js os evita nos capítulos).
const CAP_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const GALERIA_ENVIAR_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/enviar$/;
const GALERIA_CAP_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)$/;
// As páginas de ajuda (v3.9.0): antes do capítulo, que casaria "ajuda".
const GALERIA_AJUDA_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/ajuda(?:\/([a-z]+))?$/;
// "Turma em números" (v3.9.1), também antes do capítulo.
const RELATORIO_RE = /^\/dashboard\/relatorio\/([a-z0-9][a-z0-9-]*)$/;
const GALERIA_NUMEROS_RE = /^\/galeria\/([a-z0-9][a-z0-9-]*)\/numeros$/;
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
      if (method !== 'GET' && method !== 'HEAD' && isCrossSiteRequest(request)) {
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
      // O script da galeria (#252): mesmo esquema, nome com hash do texto.
      if (method === 'GET' && path === GALERIA_JS.path) return new Response(GALERIA_JS.servido, { headers: { ...dataSecurityHeaders('text/javascript; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' } });
      if (method === 'GET' && path === GALERIA_EXTRA_JS.path) return new Response(GALERIA_EXTRA_JS.servido, { headers: { ...dataSecurityHeaders('text/javascript; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' } });
      // O script do painel (a parte estática; os dados seguem inline): idem.
      if (method === 'GET' && path === PAINEL_JS.path) return new Response(PAINEL_JS.servido, { headers: { ...dataSecurityHeaders('text/javascript; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' } });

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
      if (path === '/api/events' && method === 'POST') return await handleCreateEvent(request, env);
      if (path === '/api/events/bulk-category' && method === 'POST') return await handleBulkCategory(request, env);
      if (path === '/api/events/bulk-access' && method === 'POST') return await handleBulkAccessType(request, env);
      if (path.startsWith('/api/events/') && method === 'PUT') return await handleUpdateEvent(request, env, path);
      if (path === '/api/galeria/ocultar' && method === 'POST') return await handleOcultarFoto(request, env, ctx);
      if (path === '/api/galeria/capa' && method === 'POST') return await handleCapaDoEvento(request, env);
      if (path === '/api/galeria/faixa' && method === 'POST') return await handleFaixaDoProjeto(request, env);
      if (path === '/api/galeria/data' && method === 'POST') return await handleDataDoEvento(request, env);
      if (path === '/api/editora/entrar' && method === 'POST') return await handleEditoraEntrar(request, env);
      if (path === '/api/galeria/remocao' && method === 'POST') return await handleGaleriaRemocao(request, env, ctx);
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
      if (path.startsWith('/api/events/') && method === 'DELETE') return await handleDeleteEvent(request, env, path);
      if (path === '/api/categories' && method === 'GET') return await handleGetCategories(request, env);
      if (path === '/api/categories' && method === 'POST') return await handleCreateCategory(request, env);
      if (path === '/api/categories/delete' && method === 'POST') return await handleDeleteCategory(request, env);
      if (path === '/api/metrics' && method === 'GET') return await handleMetrics(request, env);
      if (path === '/api/metrics/fotos' && method === 'GET') return await handleMetricsFotos(request, env, url);
      if (path === '/api/metrics/diario' && method === 'GET') return await handleMetricsDiario(request, env, url);
      if (path === '/api/settings/password' && method === 'PUT') return await handleChangePassword(request, env, ctx);
      if (path === '/api/sessions/revoke-others' && method === 'POST') return await handleRevokeOtherSessions(request, env);
      if (path === '/api/settings/agenda' && method === 'PUT') return await handleSaveAgenda(request, env);
      // HEAD chega aqui como GET (ver o topo do fetch): ele não baixa nada, então
      // não pode marcar um backup como feito.
      if (path === '/api/backup' && method === 'GET') return await handleGetBackup(request, env, ctx, interno.headOnly === true);
      if (path === '/api/backup/restore' && method === 'POST') return await handleRestoreBackup(request, env);
      if (path === '/api/consent/export' && method === 'GET') return await handleConsentExport(request, env);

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
      if (path === '/equipamentos' && method === 'GET') return html(gearHTML(), 200, nonce);

      // Public API
      if (path === '/api/removal-request' && method === 'POST') return await handleRemovalRequest(request, env);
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
      if (path === '/api/controle/encerrar' && method === 'POST') return await handleControleEncerrar(request, env);
      if (path === '/api/csp-report' && method === 'POST') return await handleCspReport(request, env);

      // Admin API — removal requests
      if (path === '/api/removal-requests' && method === 'GET') return await handleGetRemovalRequests(request, env);
      const resolveMatch = path.match(RESOLVE_REQUEST_PATH_RE);
      if (resolveMatch && method === 'PUT') return await handleResolveRequest(request, env, resolveMatch[1], ctx);

      // Evento só para aprovados (v6.3.0): o pedido com a selfie (público) e o
      // que o dono e a editora fazem com ele.
      if (path === '/api/acesso/pedir' && method === 'POST') return await handleAcessoPedir(request, env, ctx);
      if (path === '/api/acesso/painel' && method === 'GET') return await handleAcessoPainel(request, env, url);
      if (path === '/api/acesso/decidir' && method === 'POST') return await handleAcessoDecidir(request, env);
      if (path === '/api/acesso/conferir' && method === 'POST') return await handleAcessoConferir(request, env);
      if (path === '/api/acesso/conferido' && method === 'POST') return await handleAcessoConferido(request, env);
      if (path === '/api/acesso/liberar' && method === 'POST') return await handleAcessoLiberar(request, env);
      if (path === '/api/acesso/cancelar' && method === 'POST') return await handleAcessoCancelar(request, env);
      if (path === '/api/acesso/lista' && method === 'POST') return await handleAcessoLista(request, env);
      if (path === '/api/acesso/fechar-todos' && method === 'POST') return await handleAcessoFecharTodos(request, env);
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
      if (videoMatch && (method === 'GET' || method === 'HEAD')) return await handleGaleriaVideo(request, env, videoMatch[1], videoMatch[2], ctx);
      const capVideoMatch = path.match(GALERIA_CAP_VIDEO_RE);
      if (capVideoMatch && (method === 'GET' || method === 'HEAD')) return await handleGaleriaVideo(request, env, capVideoMatch[1], capVideoMatch[3], ctx, capVideoMatch[2]);
      // A página de envio (v4.0.0) vem ANTES da rota de evento: "enviar" não é
      // um evento (uma pasta com esse nome ficaria sem página).
      const enviarMatch = path.match(GALERIA_ENVIAR_RE);
      if (enviarMatch && method === 'GET') return await handleEnvioPagina(request, env, enviarMatch[1], url, nonce, ctx);
      const ajudaMatch = path.match(GALERIA_AJUDA_RE);
      if (ajudaMatch && method === 'GET') return await handleAjuda(request, env, ajudaMatch[1], ajudaMatch[2] || '', nonce);
      const numerosMatch = path.match(GALERIA_NUMEROS_RE);
      if (numerosMatch && method === 'GET') return await handleNumeros(request, env, numerosMatch[1], nonce, ctx);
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
      console.error(err);
      // Best-effort admin alert — never lets an alerting failure affect the
      // response the visitor actually gets (fire-and-forget, own try/catch
      // inside sendErrorAlert too; this .catch is just an extra backstop).
      ctx.waitUntil(sendErrorAlert(env, err, { path, method }).catch(() => {}));
      return serverError();
    }
  },

  // Cron de 5 em 5 minutos, só para o batimento do Kuma. As tarefas diárias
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
    // Indexador de rostos (#349): chama o workflow se houver foto por indexar.
    ctx.waitUntil(getEvents(env).then(evs => disparoDoCron(env, evs)).catch(e => console.error('rosto: disparo do cron falhou', errMessage(e))));
    // Fotos sumidas do Drive que faltam conferir (v5.2.6): um lote por execução.
    ctx.waitUntil(getEvents(env).then(evs => retomaSumidas(env, evs)).catch(e => noteDegraded('fotos sumidas: fila não andou', '', e)));
    // IndexNow (v3.11.0): avisa Bing e cia. do que entrou ou saiu do site.
    if (indexNowLigado(env) && ehPassadaDoIndexNow(event)) ctx.waitUntil(indexNowDoCron(env));
    if (!ehExecucaoDiaria(event)) return;
    // Cópias do R2 que ninguém pede há 7 dias (miniaturas) e originais com mais
    // de 30 dias (src/foto-rota.js, varreR2). O lifecycle do bucket faz o mesmo.
    ctx.waitUntil(varreR2(env, Date.now()).then(r => { if (r.apagadas) console.log(`r2: ${r.apagadas} cópia(s) sem uso apagadas (${r.originais} originais)`); }).catch(e => console.error('r2: varredura falhou', e)));
    // Carimbo do último disparo diário: o /api/healthz (e o painel de status)
    // detectam um agendamento morto em silêncio — um job parado não emite erro.
    ctx.waitUntil(env.FOTOS.put('cron:last', new Date().toISOString()).catch(e => console.error('cron heartbeat failed', e)));
    ctx.waitUntil(pruneResolvedRemovalRequests(env).catch(e => {
      console.error('retention prune failed', e);
      return sendErrorAlert(env, e, { path: 'cron:pruneResolvedRemovalRequests' }).catch(() => {});
    }));
    ctx.waitUntil(pruneOldConsent(env).catch(e => {
      console.error('consent prune failed', e);
      return sendErrorAlert(env, e, { path: 'cron:pruneOldConsent' }).catch(() => {});
    }));
    // Índices de rostos marcados para apagar (v3.8.9): projeto excluído cuja
    // exclusão na AWS falhou na hora, e busca desligada há mais que o prazo.
    ctx.waitUntil(apagaIndicesVencidos(env, credAws(env)).then(r => {
      if (r.retidos) console.log(`rosto: ${r.retidos} índice(s) marcados para apagar ficam guardados (ROSTO_APAGA_INDICE = false)`);
      if (r.falhas || r.semChave) noteDegraded('índice de rostos por apagar', `${r.falhas} com falha na AWS, ${r.semChave} sem as chaves da AWS no Worker; a próxima passada diária tenta de novo`);
    }).catch(e => noteDegraded('índice de rostos por apagar falhou', '', e)));
    // A faxina das cópias de fotos ocultas no R2 (v3.8.8): ver a função.
    ctx.waitUntil(faxinaDasOcultasNoR2(env).catch(e => noteDegraded('faxina das fotos ocultas no R2 falhou', '', e)));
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
      if (!ehPrevia(env)) return await worker.fetch(request, env, ctx);
      return await fetchDaPrevia(request, env, ctx, {
        rotear: (r, e, c) => worker.fetch(r, e, c),
        // As ações da faixa (gerar métricas, zerar limites) pedem a sessão do
        // painel — a mesma checagem das rotas /api/ de admin.
        autenticado: async (r, e) => (await checkAuth(r, e)) === null,
      });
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

// ---------------------------------------------------------------------------
// As fotos pelo próprio site: /f/<id>/<largura>?k=<álbum>.<assinatura>
// ---------------------------------------------------------------------------
// A conferência que prende a rota aos álbuns do site (v3.8.8; o porquê está no
// topo de src/foto-rota.js). Tudo aqui acontece ANTES de qualquer leitura do
// cache, do R2 ou do Google: quem não passa leva o 404 de rota inexistente,
// e nada é buscado nem gravado.
/** O 404 da rota das fotos: texto curto, nunca guardado. */
function fotoNaoEncontrada() {
  return new Response('Não encontrada.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

/**
 * A foto é uma das capas que o dono escolheu para o projeto ("Fotos de capa" e
 * a capa de cada evento)? Elas não precisam estar na lista do álbum.
 * @param {Record<string, any>} evento
 * @param {string} id
 */
function fotoDeCapaDoEvento(evento, id) {
  if ((Array.isArray(evento.photos) ? evento.photos : []).some((/** @type {unknown} */ u) => idDaCapa(u) === id)) return true;
  const por = evento.capasEventos && typeof evento.capasEventos === 'object' ? Object.values(evento.capasEventos) : [];
  return por.some(v => v === id);
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 * @param {URL} url
 * @param {string} path
 */
export async function handleFoto(request, env, ctx, url, path) {
  const alvo = lerRotaFoto(path);
  const chave = lerChaveFoto(url.searchParams.get('k'));
  if (!alvo || !chave) return fotoNaoEncontrada();
  // 1. A assinatura: só as páginas do site a emitem, para as fotos que listam.
  // Sem o segredo no Worker ela fica desligada (como o nonce do Drive: o
  // /api/healthz acusa); o álbum e a foto oculta continuam conferidos.
  const secret = signingSecret(env);
  if (secret && !(await assinaturaDaFotoConfere(secret, chave.slug, alvo.id, chave.assinatura))) return fotoNaoEncontrada();
  try {
    // 2. O álbum. A lista de projetos vem da memória do isolate (30 s).
    const evento = (await getEvents(env)).find(e => e.slug === chave.slug);
    if (!evento) return fotoNaoEncontrada();
    // 2b. A foto ainda está na listagem do álbum? (v5.2.6) A conferência é
    // contra a foto durável do D1 (snapshot.js), nunca contra o Drive: foto
    // apagada ou movida no Drive sai da lista na releitura seguinte e daqui
    // deixa de sair, mesmo com o endereço já compartilhado e a cópia no R2.
    // Sem foto durável do projeto (ainda não lida, sem D1, D1 fora) NÃO bloqueia
    // (`null`). Ficam de fora as fotos de capa que o dono escolheu (podem ser de
    // qualquer lugar) e o indexador (aquece o R2 com o token dele).
    if (!fotoDeCapaDoEvento(evento, alvo.id) && !indexadorAutorizado(request, env)
      && await fotoNoSnapshot(env, evento.slug, alvo.id) === false) return fotoNaoEncontrada();
    const oculta = normalizaOcultas(evento.fotosOcultas).includes(alvo.id);
    const aberto = albumAbertoAoPublico(evento);
    // Controle de acesso (#136) e validade (#441): sem a entrada, ou depois da
    // validade, só o dono e a editora (a capa do projeto é pública, como na
    // home). A resposta sai privada: nada de cache compartilhado.
    if (controleLigado(evento) || validadeDaGaleria(evento).estado === 'vencida') {
      if (fotoDeCapaDoEvento(evento, alvo.id) && !oculta && validadeDaGaleria(evento).estado !== 'vencida') return await respondeFoto(request, env, ctx, alvo);
      if (indexadorAutorizado(request, env) && !oculta) return await respondeFoto(request, env, ctx, alvo, { privado: 'navegador' });
      const passa = await portaoDoProjeto(request, env, evento) === 'ok';
      if (!passa) return fotoNaoEncontrada();
      if (oculta && !(!!(await verifySession(env, request)) || await temEditora(request, env, evento))) return fotoNaoEncontrada();
      return await respondeFoto(request, env, ctx, alvo, { privado: oculta ? 'nunca' : 'navegador' });
    }
    if (!oculta && aberto) return await respondeFoto(request, env, ctx, alvo);
    // 3. Foto oculta: só o dono e a editora (o visualizador deles mostra as
    // ocultas, marcadas). Álbum ainda fechado: também quem tem a prévia —
    // os mesmos que a galeria deixa entrar (podeVerGaleria).
    const donoOuEditora = !!(await verifySession(env, request)) || await temEditora(request, env, evento);
    if (oculta) return donoOuEditora ? await respondeFoto(request, env, ctx, alvo, { privado: 'nunca' }) : fotoNaoEncontrada();
    // O indexador (com o token dele) também: é ele que aquece o R2 antes do
    // lançamento (v3.8.11, AQUECE_LARGURAS). A resposta sai privada; a cópia
    // guardada é a de sempre.
    if (donoOuEditora || indexadorAutorizado(request, env) || await temPrevia(request, env, evento)) return await respondeFoto(request, env, ctx, alvo, { privado: 'navegador' });
    // Evento só para aprovados (v6.3.0): o cookie de acesso do aparelho
    // aprovado. Mesma resposta privada (nada de cache compartilhado).
    if (exigeAprovacao(evento) && await temAcesso(request, env, evento, signingSecret(env))) return await respondeFoto(request, env, ctx, alvo, { privado: 'navegador' });
    return fotoNaoEncontrada();
  } catch (e) {
    // KV fora e sem cópia da lista: não dá para saber se a foto pode sair.
    // Falha FECHADA, com 503 curto (a rota fica fora do try do roteador: uma
    // miniatura não dispara e-mail de "erro no site").
    noteKvFailure('leitura', e, 'conferência de uma foto (/f/)');
    return new Response('Foto indisponível agora.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' } });
  }
}

/**
 * Uma vez por dia (o cron das 03:00 UTC): apaga do R2 as cópias de TODA foto
 * que está oculta, em todos os projetos. É a rede de segurança de
 * `apagaCopiasDasOcultadas`, que roda na hora de ocultar e pode falhar (o R2
 * fora por um instante), e é o que limpa as cópias de fotos ocultadas antes
 * da v3.8.8, quando nada as apagava. A foto oculta já não sai pelo site (a
 * rota confere a lista a cada pedido); isto é para a cópia não ficar guardada.
 * Custa uma listagem por foto oculta e, quase sempre, nenhuma exclusão.
 * @param {Env} env
 * @returns {Promise<number>} quantos objetos foram apagados
 */
export async function faxinaDasOcultasNoR2(env) {
  if (!env.FOTOS_R2) return 0;
  /** @type {Set<string>} */
  const ocultas = new Set();
  for (const e of await getEvents(env)) for (const id of normalizaOcultas(e.fotosOcultas)) ocultas.add(id);
  if (!ocultas.size) return 0;
  // `apagaCopiasDaFoto` conta também a chave do original, exista ou não: o
  // que interessa aqui é só se sobrou miniatura (o que a rota servia).
  return apagaCopiasDaFoto(env, ocultas);
}

/**
 * Os achados de uma busca (pelo rosto ou por texto) com o `k` de cada foto: o
 * álbum e a assinatura que o endereço /f/ exige (v3.8.8). A página monta a
 * miniatura e a foto em tela cheia com ele.
 * @template {{ id: string }} T
 * @param {Env} env
 * @param {string} slug
 * @param {T[]} achados
 * @returns {Promise<(T & { k: string })[]>}
 */
async function comChaveDaFoto(env, slug, achados) {
  const assina = await assinadorDeFotos(signingSecret(env), slug, achados.map(a => a.id));
  return achados.map(a => ({ ...a, k: assina(a.id) }));
}

/**
 * As cópias no R2 das fotos que ACABARAM de ser ocultadas (as que estão em
 * `depois` e não estavam em `antes`): miniaturas e original. Um lugar só para
 * os quatro caminhos que escondem foto (o olho do visualizador, o desfecho de
 * um pedido de remoção, a moderação do indexador e o formulário do painel).
 * Nunca lança: a foto já saiu do site (a rota confere `fotosOcultas` a cada
 * pedido); o que falhou aqui fica no /api/healthz.
 * @param {Env} env
 * @param {unknown} antes
 * @param {unknown} depois
 */
async function apagaCopiasDasOcultadas(env, antes, depois) {
  const ja = new Set(normalizaOcultas(antes));
  const novas = normalizaOcultas(depois).filter(id => !ja.has(id));
  if (!novas.length) return;
  try {
    await apagaCopiasDaFoto(env, novas);
  } catch (e) {
    noteDegraded('cópia de foto oculta não apagada do R2', `${novas.length} foto(s): a foto já não sai pelo site, mas o arquivo segue no bucket`, e);
  }
}

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------
/**
 * @param {Env} env
 * @param {string} nonce
 */
async function handleGallery(env, nonce) {
  // getAgenda nunca lança (o selo é enfeite): quem decide se a home cai é só
  // o getEvents, como antes.
  const [events, agenda] = await Promise.all([getEvents(env), getAgenda(env)]);
  const res = html(galleryHTML(events, env.CF_ANALYTICS_TOKEN ?? null, nonce, agenda), 200, nonce);
  // Agent/crawler discovery hints (RFC 8288)
  res.headers.set('Link', `<${SITE_URL}/>; rel="canonical", <${SITE_URL}/sitemap.xml>; rel="sitemap"`);
  return res;
}

// ---------------------------------------------------------------------------
// SEO: sitemap.xml + robots.txt
// ---------------------------------------------------------------------------
/**
 * @param {Env} env
 */
/**
 * Álbum com apresentação: a página do projeto (/<slug>) redireciona para a
 * galeria. Mesma condição de handleEventPage — uma regra só.
 * @param {Evento} e
 */
function temApresentacao(e) {
  return !!(e.galeriaCapitulos && String(e.galeriaAbertura || '').trim() && pastaDoDrive(e.driveUrl) && !isRestrictedAccess(e));
}

/**
 * A página do projeto (/<slug>) responde com redirecionamento? Então ela fica
 * fora do sitemap: o Search Console acusa "Página com redirecionamento".
 * @param {Evento} e
 */
function paginaDoProjetoRedireciona(e) {
  return exigeAprovacao(e) || temApresentacao(e);
}

/**
 * As páginas do /sitemap.xml: as fixas, a de cada projeto público lançado e a
 * galeria de cada álbum indexável do domínio principal. UMA lista para o
 * sitemap e para o IndexNow (urlsDoIndexNow) — o que um anuncia, o outro avisa.
 * @param {Evento[]} events
 * @param {Set<string>} [vazias] slugs das galerias vazias (galeriasVaziasDoSnapshot): saem do sitemap, como já saem do índice de imagens
 * @returns {{ loc: string, lastmod: string }[]}
 */
function paginasDoSitemap(events, vazias = new Set()) {
  // accessType 'private'/'family' são gate de auto-declaração (não confidencial
  // — SECURITY.md), mas o próprio gate existe para restringir a
  // membro/participante, e um sitemap público é a forma mais barata de um
  // crawler achar o slug sem nem visitar a galeria. Fora do sitemap +
  // X-Robots-Tag na própria página (handleEventPage) — a página continua
  // abrindo por link direto, só some da indexação de busca.
  // "Em breve" também fica de fora: a página ainda não tem o que indexar.
  const visible = events.filter(e => albumLancado(e) && !isRestrictedAccess(e) && !controleLigado(e) && validadeDaGaleria(e).estado !== 'vencida');
  /** @type {{ loc: string, lastmod: string }[]} */
  const paginas = [
    '/', '/sobre', '/equipamentos', '/privacidade', '/termos', '/legal',
    ...LEGAL_DOCS.map(d => `/legal/${d.slug}`),
    '/suporte',
  ].map(c => ({ loc: `${SITE_URL}${c}`, lastmod: '' }));
  for (const e of visible) if (!paginaDoProjetoRedireciona(e)) paginas.push({ loc: `${SITE_URL}/${e.slug}`, lastmod: lastmodOf(e) });
  // A galeria própria de cada álbum público (decisão do dono, 29/10/2026): só a
  // URL e o lastmod — as fotos (image:image) ficam no sitemap de cada galeria
  // (handleSitemapGaleria), para este aqui nunca chamar o Drive.
  // Álbum com domínio próprio (entrenos2026.com) fica de fora: o sitemap dele
  // é anunciado no robots.txt do domínio, com os endereços de lá.
  for (const e of events.filter(galeriaIndexavel).filter(x => origemDoAlbum(x.slug) === SITE_URL && !vazias.has(x.slug))) {
    paginas.push({ loc: `${SITE_URL}/galeria/${e.slug}`, lastmod: lastmodOf(e) });
  }
  return paginas;
}

/**
 * Os slugs das galerias indexáveis que a foto durável (D1) mostra vazias: a
 * página delas é `noindex` e o sitemap de imagens dá 404, então não entram nos
 * sitemaps. Uma consulta ao D1, nenhuma chamada ao Drive. Galeria por
 * capítulos fica de fora (a raiz não guarda fotos; cada capítulo decide).
 * @param {Env} env
 * @param {Evento[]} events
 */
async function galeriasVaziasDoSnapshot(env, events) {
  /** @type {{ slug: string, pasta: string }[]} */
  const galerias = [];
  for (const e of events) {
    const pasta = !e.galeriaCapitulos && galeriaIndexavel(e) ? pastaDoDrive(e.driveUrl) : null;
    if (pasta) galerias.push({ slug: e.slug, pasta: pasta.id });
  }
  return galeriasVaziasNoSnapshot(env, galerias);
}

/**
 * @param {Env} env
 */
async function handleSitemap(env) {
  // loc e lastmod escapados: um `&` solto (via restore de backup) torna o XML
  // malformado e o Google descarta o sitemap inteiro.
  const events = await getEvents(env);
  const urls = paginasDoSitemap(events, await galeriasVaziasDoSnapshot(env, events))
    .map(p => `  <url><loc>${escape(p.loc)}</loc>${p.lastmod ? `<lastmod>${escape(p.lastmod)}</lastmod>` : ''}</url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, {
    headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=3600' },
  });
}

/**
 * Tudo o que o IndexNow avisa: as páginas do /sitemap.xml, a galeria dos
 * álbuns de domínio próprio (entrenos2026.com/) e o endereço de cada evento
 * das galerias por capítulos — os mesmos endereços canônicos dos sitemaps.
 * Null quando a lista de eventos de algum álbum não pôde ser lida (Drive
 * fora): melhor não avisar nada do que avisar como retirado o que só não foi
 * lido. Sem teto de projetos abertos como o do sitemap: roda no cron, a cada
 * 15 min, com a listagem de capítulos em cache.
 * @param {Env} env
 * @param {Evento[]} events
 * @returns {Promise<string[] | null>}
 */
export async function urlsDoIndexNow(env, events) {
  const urls = paginasDoSitemap(events, await galeriasVaziasDoSnapshot(env, events)).map(p => p.loc);
  for (const e of events.filter(galeriaIndexavel)) {
    if (origemDoAlbum(e.slug) !== SITE_URL) urls.push(enderecoDoAlbum(e.slug));
    if (!e.galeriaCapitulos) continue;
    const caps = await capitulosOuNulo(env, e);
    if (!caps) return null;
    for (const c of caps.caps) urls.push(enderecoDoEvento(e.slug, c.slug));
  }
  return urls;
}

/**
 * A passada do cron: calcula, avisa, e registra no healthz o que falhou (o
 * aviso que não saiu é refeito na próxima passada).
 * @param {Env} env
 */
async function indexNowDoCron(env) {
  try {
    const r = await avisaIndexNow(env, await urlsDoIndexNow(env, await getEvents(env)));
    if (r.falhas.length) noteDegraded('aviso ao IndexNow falhou', `${r.falhas.join('; ')}; a próxima passada (15 min) tenta de novo`);
    // 429 ("muitos pedidos") não é falha do site: o domínio espera umas horas.
    if (r.adiadas.length) console.log(`IndexNow: ${r.adiadas.join('; ')}; tenta de novo depois da espera`);
  } catch (e) {
    noteDegraded('aviso ao IndexNow falhou', '', e);
  }
}

/** @param {Evento} e */
const lastmodOf = e => String(e.updatedAt || e.date || e.createdAt || '').slice(0, 10);

// Google: até 1000 <image:image> por <url>. A galeria pode ter até
// GALERIA_MAX_FOTOS; o resto o Google acha pela própria página.
const SITEMAP_IMAGENS_POR_URL = 1000;

/**
 * Índice dos sitemaps de imagens das galerias: um por galeria indexável. Só
 * lê a lista de eventos (KV com cache) — nenhuma chamada ao Drive.
 * @param {Env} env
 */
async function handleSitemapGalerias(env) {
  // Sem os álbuns de domínio próprio (ver handleSitemap).
  const todos = await getEvents(env);
  const vazias = await galeriasVaziasDoSnapshot(env, todos);
  const events = todos.filter(galeriaIndexavel).filter(x => origemDoAlbum(x.slug) === SITE_URL && !vazias.has(x.slug));
  /** @type {string[]} */
  const itens = [];
  const entrada = (/** @type {string} */ loc, /** @type {Evento} */ e) => {
    const lastmod = lastmodOf(e);
    return `  <sitemap><loc>${SITE_URL}/${loc}</loc>${lastmod ? `<lastmod>${escape(lastmod)}</lastmod>` : ''}</sitemap>`;
  };
  // Galeria por capítulos: o sitemap do projeto (índice + capítulos) e um por
  // capítulo. Ler a lista de capítulos custa 1 chamada ao Drive no frio, então
  // só os primeiros SITEMAP_PROJETOS_COM_CAPITULOS projetos são abertos por
  // pedido (a conta do plano gratuito); os demais entram só com o sitemap do
  // projeto, e o Google chega aos capítulos por ele.
  let abertos = 0;
  for (const e of events) {
    itens.push(entrada(`sitemap-galeria-${escape(e.slug)}.xml`, e));
    if (!e.galeriaCapitulos || abertos >= (planoPago(env) ? SITEMAP_PROJETOS_COM_CAPITULOS_PAGO : SITEMAP_PROJETOS_COM_CAPITULOS)) continue;
    abertos++;
    const caps = await capitulosOuNulo(env, e);
    for (const c of caps ? caps.caps : []) itens.push(entrada(`sitemap-galeria-${escape(e.slug)}.${escape(c.slug)}.xml`, e));
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${itens.join('\n')}${itens.length ? '\n' : ''}</sitemapindex>\n`;
  return new Response(xml, {
    headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=3600' },
  });
}

const SITEMAP_PROJETOS_COM_CAPITULOS = 8;

/**
 * A lista de capítulos de um projeto, ou null se o Drive não respondeu (o
 * sitemap segue sem eles, em vez de falhar inteiro).
 * @param {Env} env
 * @param {Evento} e
 */
async function capitulosOuNulo(env, e) {
  const pasta = pastaDoDrive(e.driveUrl);
  if (!pasta) return null;
  try {
    return comOrdemDoDono(await listaCapitulos(env, pasta, { slug: String(e.slug || ''), ...politicaDaGaleria(e) }), e.galeriaOrdem);
  } catch (err) {
    if (!(err instanceof DriveError)) throw err;
    return null;
  }
}

/**
 * Sitemap de imagens de UMA galeria pública: a URL da galeria com as fotos
 * (até 1000) em <image:image>. Um por galeria, e não todas no /sitemap.xml, por
 * causa do plano gratuito: cada listagem fria da pasta custa até
 * GALERIA_MAX_CHAMADAS (28) subrequisições, e o teto é 50 por invocação — dois
 * álbuns frios no mesmo pedido já estourariam. Assim cada pedido custa o mesmo
 * que UMA visita à galeria (a listagem de 10 min do listaPasta, compartilhada
 * com a página). Foto oculta nunca entra (semOcultas), e o lastmod é o do
 * evento — ocultar uma foto o atualiza, então o Google relê.
 * @param {Env} env
 * @param {string} slug
 * @param {string} [capSlug]
 */
async function handleSitemapGaleria(env, slug, capSlug = '') {
  const event = (await getEvents(env)).find(e => e.slug === slug);
  const pasta = event && galeriaIndexavel(event) ? pastaDoDrive(event.driveUrl) : null;
  if (!event || !pasta) return notFound();
  if (!event.galeriaCapitulos && capSlug) return notFound();
  const lastmod = lastmodOf(event);
  const lm = lastmod ? `<lastmod>${escape(lastmod)}</lastmod>` : '';
  const indisponivel = () => new Response('Drive indisponível.', {
    status: 503,
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), 'Retry-After': '3600' },
  });

  // Com capítulos e sem capítulo na rota: as URLs do índice e de cada capítulo
  // (sem fotos — elas ficam no sitemap de cada capítulo).
  if (event.galeriaCapitulos && !capSlug) {
    const caps = await capitulosOuNulo(env, event);
    if (!caps) return indisponivel();
    const urls = [`  <url><loc>${escape(enderecoDoAlbum(event.slug))}</loc>${lm}</url>`,
      // O endereço canônico do evento: no domínio próprio, /galeria/<slug>/<evento>
      // responde 301 para /<evento>, e sitemap com redirecionamento é URL perdida.
      ...caps.caps.map(c => `  <url><loc>${escape(enderecoDoEvento(event.slug, c.slug))}</loc>${lm}</url>`)];
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, {
      headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'no-cache' },
    });
  }

  const alvo = await alvoDaGaleria(env, event, capSlug);
  if (alvo.kind === 'nao') return notFound();
  if (alvo.kind === 'erro' || !alvo.pasta) return indisponivel();
  /** @type {import('./drive.js').ListagemDrive} */
  let listagem;
  try {
    listagem = await listaPasta(env, alvo.pasta, opcoesDaLista(event, alvo.maxChamadas, alvo.capitulo));
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    // 503 + Retry-After: o Google mantém a versão anterior e volta depois, em
    // vez de entender que as fotos sumiram.
    return indisponivel();
  }
  // Só fotos: o sitemap de imagens do Google não aceita vídeo (item 1f).
  const fotos = semOcultas(listagem, normalizaOcultas(event.fotosOcultas)).secoes
    .flatMap(s => s.fotos)
    .filter(f => !ehVideo(f))
    .slice(0, SITEMAP_IMAGENS_POR_URL);
  if (!fotos.length) return notFound();
  const pagina = escape(alvo.capitulo ? enderecoDoEvento(event.slug, alvo.capitulo.slug) : enderecoDoAlbum(event.slug));
  // A mesma URL que o visualizador da galeria usa como `src` (até 1600 px).
  const imagens = fotos.map(f => `<image:image><image:loc>${escape(urlLh3(f[0], Math.min(f[1] || 1600, 1600)))}</image:loc></image:image>`);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
    + `  <url><loc>${pagina}</loc>${lm}\n    ${imagens.join('\n    ')}\n  </url>\n`
    + '</urlset>\n';
  return new Response(xml, {
    // no-cache: foto oculta sai do sitemap no próximo pedido, não daqui a 1 h.
    headers: { ...dataSecurityHeaders('application/xml; charset=utf-8', { store: true }), 'Cache-Control': 'no-cache' },
  });
}

/**
 * @param {string} [host] o domínio do robots.txt (o de um álbum, ou o principal)
 * @param {string[]} [sitemaps] os sitemaps anunciados
 */
function handleRobots(host = 'fotos.lucafchala.com', sitemaps = [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/sitemap-galerias.xml`]) {
  // Busca, resposta de IA e treino de modelo: tudo liberado (decisão do dono,
  // 13/11/2026: "quero a galeria indexada em tudo"; até a v3.10 o treino era
  // `ai-train=no` com Disallow para os robôs de treino). O Content-Signal vale
  // em cada grupo (um grupo próprio de um robô ignora o do `*`), por isso os
  // robôs de IA têm grupo próprio com as MESMAS regras do `*`: quem lê só o seu
  // grupo também fica fora do download. robots.txt é aviso, não controle de
  // acesso: o /dashboard tem login e a API limite de taxa. Mesmo assim o
  // painel leva Disallow nos dois grupos (não tem nada a indexar). A /api/
  // NÃO: a página da galeria busca /api/galeria no navegador, e fechar a API
  // impediria o Google de renderizar a página como o visitante a vê.
  // Família e privado não dependem do robots.txt: ficam fora dos sitemaps,
  // levam noindex e o portão pede a declaração de quem abre.
  //
  // O download da galeria (/galeria/<slug>/baixar/<id>) leva Disallow nos dois
  // grupos que podem rastrear: cada pedido dele é um original pela Drive API ou
  // uma cópia pelo lh3 passando PELO Worker — cota do Drive e do plano
  // gratuito gastas por robô. As fotos que o Google indexa são as do lh3
  // (sitemap de imagens e a própria página), que não passam pelo Worker.
  // O Content-Signal faz o Lighthouse acusar "Unknown directive" (robots-txt);
  // fica assim de propósito — o Google ignora a linha, e declarar o uso é
  // decisão do dono.
  const sinal = 'Content-Signal: search=yes, ai-train=yes, ai-input=yes\n';
  const fechado = 'Disallow: /galeria/*/baixar/\nDisallow: /galeria/*/*/baixar/\nDisallow: /dashboard\n';
  const robosDeIA = [
    'OAI-SearchBot', 'ChatGPT-User', 'Claude-Web', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Amazonbot',
    'GPTBot', 'Google-Extended', 'ClaudeBot', 'anthropic-ai', 'CCBot', 'Bytespider', 'Applebot-Extended', 'Meta-ExternalAgent', 'cohere-ai',
  ];
  const body =
    `# robots.txt — ${host}\n` +
    '# RFC 9309 (https://www.rfc-editor.org/rfc/rfc9309).\n' +
    '# Preferências de uso: busca, resposta de IA e treino de IA permitidos (https://contentsignals.org).\n\n' +
    'User-agent: *\n' + sinal + 'Allow: /\n' + fechado + '\n' +
    robosDeIA.map(a => `User-agent: ${a}`).join('\n') + '\n' + sinal + 'Allow: /\n' + fechado + '\n' +
    sitemaps.map(u => `Sitemap: ${u}\n`).join('');
  return new Response(body, {
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

function handleLlmsTxt() {
  // llms.txt provides machine-readable guidelines for LLM scrapers (RFC draft).
  // Complements robots.txt with explicit data usage policies.
  const body =
    'Allow: *\n' +
    'Disallow: /dashboard\n' +
    'Disallow: /api\n' +
    'Disallow: /.well-known\n\n' +
    '# LLM Usage Policy\n' +
    'User-Agent: *\n' +
    'Allow-User-Agent: *\n' +
    'Crawl-delay: 1\n' +
    'Request-limit: 100/1h\n\n' +
    '# Data usage declaration\n' +
    'Usage-Policy: Search, AI answers and AI training allowed on public pages. Family and private albums are not public. Image-use consent required for sensitive content.\n' +
    'Source: https://fotos.lucafchala.com\n' +
    'Maintainer: Luca F. Chala <security@lucafchala.com>\n';
  return new Response(body, {
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

function handleSecurityTxt() {
  const body =
    'Contact: mailto:security@lucafchala.com\n' +
    'Expires: ' + new Date(Date.now() + 365 * 86400_000).toISOString() + '\n' +
    'Encryption: https://keys.openpgp.org/vks/v1/by-fingerprint/48E73F6FA2871E7B86EFEA648EC4329A369B7B33\n' +
    `Canonical: ${SITE_URL}/.well-known/security.txt\n` +
    'Preferred-Languages: en, pt-BR\n';
  return new Response(body, {
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

function handleGpc() {
  // This site never sells or shares personal data, so the GPC "do not
  // sell/share" opt-out is honored by default. https://globalprivacycontrol.org
  const body = JSON.stringify({ gpc: true, lastUpdate: '2026-06-16' });
  return new Response(body, {
    headers: { ...dataSecurityHeaders('application/json; charset=utf-8', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

// Quantos itens a home mostra. Fixo aqui, não por query string: um parâmetro
// viraria chave de cache nova a cada valor e deixaria qualquer um pedir a
// lista inteira por um endpoint que existe para ser pequeno.
const RECENTES_MAX = 5;

/**
 * Últimas galerias públicas, para a home lucafchala.com mostrar projeto novo
 * sem ninguém editar o HTML de lá. Mesma ordem da galeria (fixados primeiro,
 * depois o mais novo) e mesmo filtro do sitemap: o que o sitemap não anuncia
 * (oculto, private/family) também não sai daqui, senão este virava o atalho
 * que o F1 fechou lá.
 *
 * Só os campos que o widget desenha — nada de link do Drive, capa, tipo de
 * acesso ou contador: um endpoint com CORS aberto é lido por qualquer site, e
 * o que não está aqui não precisa ser defendido depois.
 * @param {Env} env
 */
async function handleRecentes(env) {
  const events = await getEvents(env);
  const visible = sortEvents(events.filter(e => albumListado(e) && !isRestrictedAccess(e)));
  const galerias = visible
    .filter(e => typeof e.slug === 'string' && e.slug && typeof e.title === 'string' && e.title)
    .slice(0, RECENTES_MAX)
    .map(e => ({
      slug: e.slug,
      titulo: e.title,
      // Só a data no formato que o widget sabe formatar; o resto (vazio, lixo
      // de restore) vira null e o widget esconde a data em vez de mostrar
      // "Invalid Date".
      data: typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : null,
      url: `${SITE_URL}/${encodeURIComponent(e.slug)}`,
      destaque: e.pinned === true,
      emBreve: !albumAbertoAoPublico(e),
    }));
  return new Response(JSON.stringify({ galerias }), {
    headers: {
      ...dataSecurityHeaders('application/json; charset=utf-8', { store: true }),
      'Access-Control-Allow-Origin': '*',
      // same-origin (o padrão de dataSecurityHeaders) é justamente o que este
      // endpoint não pode ter: ele existe para ser lido de outra origem.
      'Cross-Origin-Resource-Policy': 'cross-origin',
      // 5 min: projeto novo aparece na home logo, e a home não bate no KV a
      // cada visita (getEvents já tem o cache do isolate por baixo).
      'Cache-Control': 'public, max-age=300',
    },
  });
}

// ---------------------------------------------------------------------------
// Event page
// ---------------------------------------------------------------------------

/**
 * A tela de espera do lançamento marcado (v6.8, src/ui/aguarde.js), ou null
 * quando a página segue normal: sem lançamento no futuro, projeto já no ar,
 * Entre Nós (domínio próprio e texto de abertura têm tela própria) ou quem
 * olha é o dono, a editora, a prévia com senha ou o indexador. O servidor
 * decide a cada pedido, pelo relógio dele; a resposta nunca fica em cache.
 * @param {Request} request
 * @param {Env} env
 * @param {Evento | undefined} event
 * @param {string} nonce
 * @returns {Promise<Response | null>}
 */
async function telaDeEspera(request, env, event, nonce) {
  const agora = Date.now();
  const ate = aguardandoLancamento(event, agora);
  if (!event || !ate || temApresentacao(event)) return null;
  if (await verifySession(env, request) || indexadorAutorizado(request, env) || await temPrevia(request, env, event) || await temEditora(request, env, event)) return null;
  const origem = new URL(request.url).origin;
  const res = html(esperaHTML(event, {
    nonce, ate, agora,
    linkICS: event.lancarContagem === true ? `/api/lancamento/${event.slug}.ics` : '',
    ogImage: `${origem}/og-coming-soon.png`,
  }), 200, nonce);
  // Na hora a página tem de ser outra: nada de CDN, nada de bfcache.
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * GET /api/lancamento/<slug>.ics: o lembrete do lançamento para a agenda.
 * Só existe enquanto o projeto espera E o dono ligou "Mostrar contagem" (a
 * data é pública só nesse caso); fora disso, o mesmo 404 de rota inexistente.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 */
async function handleLancamentoICS(request, env, slug) {
  const event = (await getEvents(env)).find(e => e.slug === slug);
  const ate = aguardandoLancamento(event);
  if (!event || !ate || event.lancarContagem !== true || temApresentacao(event)) return notFound();
  const corpo = lancamentoICS(event, ate, `${new URL(request.url).origin}/${event.slug}`);
  return new Response(corpo, {
    headers: {
      ...dataSecurityHeaders('text/calendar; charset=utf-8'),
      'Content-Disposition': `attachment; filename="${nomeDoICS(event.slug)}"`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {ExecutionContext} ctx
 * @param {string} nonce
 * @param {boolean} [headOnly]
 */
async function handleEventPage(request, env, slug, ctx, nonce, headOnly = false) {
  const events = await getEvents(env);
  const event = events.find(e => e.slug === slug);
  if (!event) return notFound();
  // Álbum com domínio próprio antes do lançamento (v3.5): é surpresa — nem o
  // título aparece. O mesmo 404 de projeto inexistente; o dono, logado, vê.
  if (albumSurpresa(event) && !(await verifySession(env, request)) && !(await temPrevia(request, env, event))) return notFound();
  // Lançamento marcado (v6.8): antes da hora, a tela de espera (qualquer projeto).
  const espera = await telaDeEspera(request, env, event, nonce);
  if (espera) return espera;
  // Controle de acesso (#136) e validade (#441): a tela de entrada, ou a
  // página "galeria encerrada", no lugar do projeto.
  const porta = await respondeControle(request, env, event, new URL(request.url), nonce);
  if (porta) return porta;
  // Evento só para aprovados (v6.3.0): esta página mostraria o título, a
  // descrição e as capas a qualquer um, e o portão do Drive. Ela não existe:
  // leva ao endereço do evento no domínio do álbum, onde mora o cookie de
  // acesso (e onde quem não tem acesso vê o pedido).
  if (exigeAprovacao(event)) return redirect(paiDoAlbum(slug) ? enderecoDoAlbum(slug) : `/galeria/${slug}`);
  // Álbum com apresentação (v3.7, pedido do dono): a galeria é a vitrine, mais
  // arrumada que esta página; a página do projeto leva até ela. Lançado, vai
  // para o endereço principal do álbum (o domínio próprio, se houver); antes,
  // fica no mesmo site, onde valem a sessão do dono e a prévia.
  if (temApresentacao(event)) {
    return redirect(albumLancado(event) ? enderecoDoAlbum(slug) : `/galeria/${slug}`);
  }

  // "Não visível" é NÃO LISTADO, não privado: some da galeria/sitemap/
  // auditoria mas segue abrindo por link direto (mantém prévias enviadas a
  // clientes funcionando). Por isso ainda precisa de noindex abaixo.
  const unlisted = event.visible === false;
  // Mesmo raciocínio para 'private'/'family': o gate de declaração já existe
  // para restringir a membro/participante, então a página não deveria aparecer
  // em busca — noindex aqui é o que sobrevive mesmo se o slug vazar por fora
  // do sitemap (link compartilhado, backlink).
  const restricted = isRestrictedAccess(event);

  const year = eventYear(event);

  // Cookie de 1h evita contar a mesma pessoa duas vezes. O incremento em si é
  // exato (Durable Object, ver bumpCounter); o que é aproximado é a noção de
  // "visita" — um navegador por hora, por projeto.
  const cookieName = `fv_${slug}`;
  // HEAD não conta nem seta o cookie: HEAD reexecuta como GET, e monitores de
  // uptime batem por minuto — sem esta exceção, cada sondagem viraria uma
  // "visita", e o GET real seguinte não contaria (o visitante já apareceria
  // como "já contado" pelo cookie de um HEAD).
  const alreadyCounted = (request.headers.get('Cookie') || '').includes(`${cookieName}=1`);
  // A galeria faz prefetch da página do projeto no hover (speculation rules em
  // gallery.js). Isso é uma aposta do BROWSER, não uma visita: contar aqui
  // transformaria /api/metrics em contador de mouse passando por cima, e o
  // Set-Cookie abaixo ainda marcaria "já contado", fazendo a visita de verdade
  // — a que veio depois do clique — não contar. Mesmo motivo do headOnly acima.
  const prefetch = (request.headers.get('Sec-Purpose') || '').includes('prefetch');
  // Robô conhecido (Googlebot, verificado pelo Cloudflare...) não é visita.
  // Lista conservadora: números do painel PODEM incluir robôs desconhecidos.
  const counts = !alreadyCounted && !headOnly && !prefetch && !ehRobo(request);
  if (counts) {
    // Uma chamada ao Durable Object `Counter` por visita contada, fora do
    // caminho da resposta (waitUntil). Ver bumpCounter() em utils.js.
    bumpCounter(env, ctx, `views:${slug}`);
  }

  // Nonce assinado para este slug, gasto no /api/drive-link — amarra "pedi o
  // link" a "carreguei esta página", senão um token Turnstile varreria slugs.
  const [driveNonce, removalFormToken] = await Promise.all([
    mintDriveNonce(env, slug),
    mintFormToken(env, 'remocao'),
  ]);

  const res = html(
    eventHTML(event, year, env.CF_ANALYTICS_TOKEN ?? null, nonce, driveNonce, removalFormToken, ((d) => (d && d.slug !== event.slug ? d : null))(albumEmDestaque(events))),
    200,
    nonce
  );
  if (unlisted || restricted || !albumAbertoAoPublico(event) || controleLigado(event) || validadeDaGaleria(event).estado !== 'sem') res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (counts) res.headers.append('Set-Cookie', `${cookieName}=1; Max-Age=3600; Path=/${slug}; SameSite=Lax`);
  return await comFaixaDeValidade(res, event);
}

// ---------------------------------------------------------------------------
// Dashboard page
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 * @param {string} nonce
 */
async function handleDashboardPage(request, env, url, nonce) {
  // Tudo o que decide o acesso ao painel mora no KV (hash da senha, registro
  // da sessão) — e diferente da galeria, aqui NÃO existe cópia de
  // sobrevivência, de propósito: servir sessão ou hash de cópia seria
  // autenticar contra um estado que pode já ter sido revogado. Com o KV fora,
  // o painel falha FECHADO, mas com um 503 que diz o que houve, e não com a
  // página 500 genérica e um e-mail de "erro no site" para cada tentativa.
  //
  // O `try` cerca só as leituras. Um defeito de RENDERIZAÇÃO lá embaixo tem de
  // continuar indo para o catch do roteador (500 + alerta): rotulá-lo como
  // queda de KV mandaria quem investiga procurar o problema no lugar errado.
  /** @type {string|null} */
  let stored;
  let authed;
  /** @type {[Evento[], string[], string, string|null]|null} */
  let dados = null;
  try {
    // O hash e a sessão não dependem um do outro: lidos juntos (uma ida ao KV,
    // não duas em fila). Sem hash o painel não está configurado e a sessão não
    // vale nada — `authed` exige os dois, como antes.
    const [hash, sessaoValida] = await Promise.all([getAdminHash(env), verifySession(env, request)]);
    stored = hash;
    authed = !!stored && sessaoValida;
    // Eventos, categorias, agenda e o último backup também são independentes:
    // uma rodada só. getAgenda e getUltimoBackup não lançam (nem o selo nem o
    // lembrete de backup podem ser motivo de "painel indisponível"); só o
    // getEvents e o getCategories falham fechado, como antes. O lembrete custa
    // uma leitura de KV por abertura do painel, sem uma ida a mais.
    if (authed) dados = await Promise.all([getEvents(env, true), getCategories(env), getAgenda(env, true), getUltimoBackup(env)]);
  } catch (e) {
    noteKvFailure('leitura', e, 'abertura do painel');
    return adminHtml(PAINEL_INDISPONIVEL_HTML, 503, nonce);
  }

  if (!stored) {
    return adminHtml(paginaDeAviso('Painel não configurado — defina o secret <code>ADMIN_PASSWORD</code> no Worker.'), 503, nonce);
  }
  if (!authed || !dados) {
    // `?error=` só escolhe qual AVISO aparece; nunca decide acesso. Valor
    // desconhecido cai no formulário limpo.
    const erro = url.searchParams.get('error');
    return adminHtml(loginHTML({ error: erro === '1', indisponivel: erro === 'kv', verificacao: erro === 'ts' }, nonce), 200, nonce);
  }

  const [events, categories, agenda, backupUltimo] = dados;
  return adminHtml(dashboardHTML(events, categories, nonce, agenda, backupUltimo), 200, nonce);
}

// Texto de quem chega ao painel com o KV fora. Sem script, sem formulário: não
// há o que o dono possa fazer daqui além de esperar, e dizer isso poupa a
// tentativa de login que falharia de novo pelo mesmo motivo.
const PAINEL_INDISPONIVEL_MSG =
  'O painel está temporariamente indisponível: o banco de dados do site (KV) não respondeu. ' +
  'Nada foi alterado e o site público segue no ar. Tente de novo em alguns minutos.';
const PAINEL_INDISPONIVEL_HTML = paginaDeAviso(PAINEL_INDISPONIVEL_MSG);

// As páginas curtas do painel (KV fora, painel não configurado) eram um <p>
// solto: sem `<meta name="viewport">`, o celular as desenhava numa largura de
// 980 px e o texto saía minúsculo — justamente na hora em que o dono abre o
// painel pelo celular para entender o que caiu. Agora são um documento
// mínimo, com a mesma aparência.
/** @param {string} conteudo HTML já pronto (texto fixo do código, nunca dado de fora) */
function paginaDeAviso(conteudo) {
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Painel</title></head>'
    + `<body><p style="font-family:monospace;padding:40px 24px;max-width:640px;line-height:1.6">${conteudo}</p></body></html>`;
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------
/**
 * Os limites de tentativa de senha do painel, por IP: o de rajada (10 em
 * 10 min) e o diário (60). Valem para o login e para a troca de senha (v5.2.3):
 * quem tem só o cookie não ganha ali um segundo jeito de testar senhas.
 * @param {Env} env
 * @param {string} ip
 */
async function tentativaDeSenhaPermitida(env, ip) {
  if (!await checkRateLimit(env, ip, 'login', 10, 600)) return false;
  return checkRateLimit(env, ip, 'login-day', 60, 86400);
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleLogin(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  // Dois limites: o de rajada (10/10min) sozinho deixa ~1400 tentativas/dia
  // passarem, folgado demais para uma senha só; o diário fecha essa conta.
  // Em série com saída antecipada, de propósito: checkRateLimit INCREMENTA
  // quando deixa passar, então rodar os dois sempre gastaria o orçamento
  // diário dez vezes mais rápido a cada rajada — um IP compartilhado (NAT
  // de escola/operadora) trancaria o painel por 24h com um minuto de tráfego.
  // Sem noteFailedLogin aqui: tentativa já barrada pelo limite não conta
  // de novo como falha (o alerta já saiu, ou sairá, pelas que passaram).
  if (!await tentativaDeSenhaPermitida(env, ip)) return redirect('/dashboard?error=1');

  let body;
  try {
    const text = await lerTexto(request, CORPO_FORMULARIO_MAX);
    body = Object.fromEntries(new URLSearchParams(text));
  } catch {
    return redirect('/dashboard?error=1');
  }

  const password = body.password || '';
  // KV fora: falha FECHADO, mas sem 500. Nada de hash de cópia — autenticar
  // contra um estado velho aceitaria uma senha que o dono já trocou. O aviso
  // na tela de login é o de indisponibilidade, não "senha incorreta": mandar o
  // dono redigitar uma senha certa por causa do banco é a pior pista possível.
  let stored;
  try {
    stored = await getAdminHash(env);
  } catch (e) {
    noteKvFailure('leitura', e, 'login do painel');
    return redirect('/dashboard?error=kv');
  }

  // No trust-on-first-use: with no stored credential and no ADMIN_PASSWORD
  // secret, login is impossible rather than claimable by the first visitor.
  //
  // Hash roda mesmo sem credencial armazenada, para não vazar por timing se
  // o painel tem dono (sem ADMIN_PASSWORD responderia na hora vs. ~50ms).
  const ok = stored
    ? await verifyPassword(password, stored)
    : (await hashPassword(password), false);

  // Turnstile (#167) DEPOIS do PBKDF2, de propósito. O smoke do deploy posta
  // uma senha errada SEM token para medir se o hash cabe no orçamento de CPU;
  // checar o token antes faria esse canário parar de medir. E a resposta de
  // quem não passou na verificação é a MESMA com senha certa ou errada — o
  // resultado do hash só aparece para quem passou. Sem noteFailedLogin aqui:
  // tentativa sem token não conta para o alerta de força bruta.
  // 'indisponivel' segue só com senha e rate limit (ver checkTurnstile).
  const verificacao = await checkTurnstile(body['cf-turnstile-response'] || '', env);
  if (verificacao === 'recusado') return redirect('/dashboard?error=ts');

  if (!ok) {
    ctx?.waitUntil(noteFailedLogin(env, request, ip).catch(() => {}));
    return redirect('/dashboard?error=1');
  }
  // Migração oportunista do hash legado SHA-256 para PBKDF2: falhar aqui não
  // pode impedir um login com senha já conferida — tenta de novo na próxima.
  if (stored && !stored.startsWith('pbkdf2:')) {
    await env.FOTOS.put('admin_password', await hashPassword(password))
      .catch(e => noteKvFailure('escrita', e, 'migração do hash da senha'));
  }

  const token = generateToken();
  // Única escrita do fluxo que não dá para contornar: sem sessão gravada não
  // há login. Reporta a falha (noteKvFailure alimenta o healthz) em vez de
  // deixar um 500 cru sem ninguém saber por quê. `error=kv`, e não `error=1`:
  // a senha estava CERTA, e a tela de "senha incorreta" mandava o dono
  // desconfiar da própria senha no dia em que o problema era a cota do KV.
  try {
    await env.FOTOS.put(`admin_session:${token}`, sessionRecord(request), { expirationTtl: SESSION_TTL_SECS });
  } catch (e) {
    noteKvFailure('escrita', e, 'abertura de sessão do painel');
    return redirect('/dashboard?error=kv');
  }

  const headers = new Headers({
    ...dataSecurityHeaders('text/plain; charset=utf-8'),
    Location: '/dashboard',
  });
  headers.append('Set-Cookie', sessionCookie(token));
  // Mata o cookie legado `session=` junto com a emissão do novo — quem ainda
  // o tivesse ficaria com os dois vivos lado a lado, em loop de login.
  headers.append('Set-Cookie', 'session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');

  return new Response(null, { status: 302, headers });
}

// Contador de falhas por IP, só para alertar (o bloqueio é o rate limit acima).
// Ao cruzar o piso, dispara um e-mail — com cooldown próprio dentro de
// sendLoginAlert, então uma força bruta longa não vira flood. Tudo em
// waitUntil: a resposta ao visitante nunca espera por isto.
const LOGIN_ALERT_THRESHOLD = 5;
const LOGIN_ALERT_WINDOW_SECS = 900;

/**
 * @param {Env} env
 * @param {Request} request
 * @param {string} ip
 */
async function noteFailedLogin(env, request, ip) {
  // Contado no Durable Object `RateLimiter`, não no KV (#193): cada senha
  // errada era um get+put no KV, e o KV tem 1000 escritas/dia para a conta
  // inteira — com o Turnstile indisponível, uma força bruta queimava a cota do
  // painel e do status junto. `check(limite)` deixa passar as primeiras
  // `limite` chamadas da janela e recusa a seguinte: recusou = esta é a
  // falha de número THRESHOLD (ou uma depois dela), e o alerta dispara. O
  // cooldown dentro de sendLoginAlert segura o flood, como antes.
  //
  // Com o objeto fora do ar, checkRateLimit deixa passar (fail-open) e
  // registra a degradação no healthz: perde-se o alerta, nunca o login.
  const abaixoDoPiso = await checkRateLimit(env, ip, 'login-fail', LOGIN_ALERT_THRESHOLD - 1, LOGIN_ALERT_WINDOW_SECS);
  if (!abaixoDoPiso) {
    await sendLoginAlert(env, {
      ip,
      // O objeto não conta além do piso (recusar não incrementa), então o
      // número exato não existe mais — "5 ou mais" é o que se sabe.
      attempts: `${LOGIN_ALERT_THRESHOLD} ou mais`,
      windowMins: Math.round(LOGIN_ALERT_WINDOW_SECS / 60),
      userAgent: (request.headers.get('User-Agent') || '').slice(0, 200),
    });
  }
}

// Stored credential, seeded from the ADMIN_PASSWORD secret when KV is empty
// (fresh deploy / wiped namespace) so there is never an open setup window.
//
// A LEITURA propaga (quem chama responde 503: sem saber se há hash gravado, não
// há como decidir nada). A semeadura não: se o KV recusar gravar o hash, o
// hash recém-calculado vale para ESTA requisição e a próxima tenta de novo —
// recusar o login por causa de uma escrita de conveniência trancaria o dono
// fora do painel justamente no dia de cota estourada.
/**
 * @param {Env} env
 */
async function getAdminHash(env) {
  const stored = await env.FOTOS.get('admin_password');
  if (stored) return stored;
  if (env.ADMIN_PASSWORD) {
    const hash = await hashPassword(env.ADMIN_PASSWORD);
    await env.FOTOS.put('admin_password', hash)
      .catch(e => noteKvFailure('escrita', e, 'semeadura do hash da senha do painel'));
    return hash;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleLogout(request, env, ctx) {
  // Mesmo leitor do `verifySession`: o token revogado aqui TEM de ser o token
  // que autentica o pedido. Com o padrão `(?:__Host-)?session=` que estava
  // aqui, um cookie legado plantado por um vizinho de domínio fazia este delete
  // apagar o registro errado — o logout dizia ter saído e a sessão de verdade
  // seguia aceita. Ver sessionTokenFromCookie() em utils.js.
  const token = sessionTokenFromRequest(request);
  // Este delete é a revogação, não limpeza: o cookie some do browser de
  // qualquer forma, mas sem isto o token continuaria aceito até o TTL de 24h.
  // Falha não pode interromper o logout, mas precisa ficar visível (noteDegraded).
  if (token) {
    await env.FOTOS.delete(`admin_session:${token}`).catch(e => {
      noteDegraded(
        'logout não revogou a sessão',
        'o KV recusou apagar o registro; o cookie saiu do browser, mas o token segue válido até expirar sozinho',
        e,
      );
      // O aviso por e-mail não segura a resposta: o logout já falhou uma vez,
      // não vai também ficar lento por causa do aviso.
      ctx?.waitUntil(sendErrorAlert(env, e, { path: 'POST /dashboard/logout (session delete)' }).catch(() => {}));
    });
  }

  const headers = new Headers(dataSecurityHeaders('text/plain; charset=utf-8'));
  headers.set('Location', '/dashboard');
  // Os dois nomes: o `__Host-` atual e o `session` legado, senão um cookie
  // antigo sobreviveria ao logout e continuaria sendo enviado.
  headers.append('Set-Cookie', sessionCookie('', { clear: true }));
  headers.append('Set-Cookie', 'session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');
  // Limpa também o que ficou no browser: cache de páginas do painel,
  // localStorage e o resto. Sem isto, "sair" num computador emprestado deixa
  // a última tela do painel recuperável pelo botão voltar.
  headers.set('Clear-Site-Data', '"cache", "cookies", "storage"');

  return new Response(null, { status: 302, headers });
}

// ---------------------------------------------------------------------------
// Event field normalization (shared by create + update)
// ---------------------------------------------------------------------------
const EVENT_STATUSES = ['em-edicao', 'em-revisao', 'entregue', 'arquivado'];


// Fill any field absent (undefined/null) on an existing event with the default,
// so the normalizer's fallbacks are always well-defined for legacy records.
/**
 * @param {Record<string, any>} ev
 */
function withEventDefaults(ev) {
  /** @type {Record<string, any>} */
  const out = { ...DEFAULT_EVENT };
  for (const k of Object.keys(DEFAULT_EVENT)) {
    if (ev[k] !== undefined && ev[k] !== null) out[k] = ev[k];
  }
  // Campo sem padrão (buscaLeituras): fora de DEFAULT_EVENT, para projeto antigo
  // continuar sem ele. Sem esta cópia, salvar pelo painel apagaria a escolha.
  if (Array.isArray(ev.buscaLeituras)) out.buscaLeituras = ev.buscaLeituras;
  return out;
}

// Teto do "sumir em N horas" do aviso de novas fotos. O painel oferece no
// máximo 7 dias; o teto existe para o valor que NÃO veio do painel (API direta,
// restore de backup). Sem ele, um número grande o bastante fazia
// `addedAt + horas` passar da data máxima do JavaScript, e o `toISOString()` da
// página do projeto LANÇAVA RangeError — 500 na página pública, com alerta.
const PHOTOS_ALERT_MAX_HOURS = 24 * 365;
const PHOTOS_ALERT_KINDS = ['fotos', 'videos'];

/**
 * @param {any} pa
 * @param {any} fallback
 */
function normalizePhotosAlert(pa, fallback) {
  if (!pa || typeof pa !== 'object' || Array.isArray(pa)) return fallback;
  const horas = parseInt(pa.expiresAfterHours, 10);
  // Data ilegível vira null em vez de ser gravada: é ela que a página soma às
  // horas para decidir se o aviso ainda aparece.
  const addedAt = typeof pa.addedAt === 'string' && Number.isFinite(Date.parse(pa.addedAt))
    ? pa.addedAt.slice(0, 40)
    : null;
  return {
    active: pa.active === true,
    addedAt,
    expiresAfterHours: Number.isInteger(horas) ? Math.min(Math.max(horas, 0), PHOTOS_ALERT_MAX_HOURS) : 0,
    // O que foi acrescentado: muda só o texto do aviso ("Novas fotos" /
    // "Novos vídeos"). Qualquer outro valor vira o padrão, fotos.
    kind: PHOTOS_ALERT_KINDS.includes(pa.kind) ? pa.kind : 'fotos',
  };
}

// Normalize the scalar/flag fields common to create and update. A field present
// in `body` is sanitized; an absent one falls back to `base` (DEFAULT_EVENT on
// create, the existing event on update). Callers handle id/slug/photos/
// thumbnail/timestamps separately. `cats` is the list of valid categories.
/**
 * @param {Record<string, any>} body corpo JSON do painel — forma não garantida
 * @param {Record<string, any>} base
 * @param {string[]} cats
 */
export function normalizeEventFields(body, base, cats) {
  const b = withEventDefaults(base);
  return normalizaLancamento(camposDoEvento(body, b, cats), b);
}

/**
 * Os campos do formulário, cada um com o seu normalizador.
 * @param {Record<string, any>} body
 * @param {Record<string, any>} b o evento base, já com os padrões
 * @param {string[]} cats
 */
function camposDoEvento(body, b, cats) {
  // `v` é `any` de propósito: vem de JSON.parse do corpo, e é justamente o que
  // cada normalizador abaixo existe para domar.
  /**
   * @param {string} key
   * @param {(v: any) => any} norm
   */
  const pick = (key, norm) => (body[key] !== undefined ? norm(body[key]) : b[key]);
  // As duas listas da galeria saem juntas: a pendência é SEMPRE um subconjunto
  // das ocultas (ver normalizaPendentes). Quem devolve o evento inteiro com
  // `fotosOcultas` menor não pode deixar uma pendência órfã para trás.
  const fotosOcultas = pick('fotosOcultas', normalizaOcultas);
  return {
    title: pick('title', v => String(v).slice(0, 200)),
    longDescription: pick('longDescription', v => String(v).slice(0, 5000)),
    driveUrl: pick('driveUrl', v => toHttps(String(v).slice(0, MAX_URL_LENGTH))),
    driveUrlInstagram: pick('driveUrlInstagram', v => (v ? toHttps(String(v).slice(0, MAX_URL_LENGTH)) : '')),
    // Pasta só com os vídeos do evento (opcional): um atalho para quem já
    // baixou as fotos. Os vídeos continuam também dentro da pasta principal.
    driveUrlVideos: pick('driveUrlVideos', v => (v ? toHttps(String(v).slice(0, MAX_URL_LENGTH)) : '')),
    // Vídeo que toca na página do projeto, no lugar das fotos de capa. O
    // painel manda o link colado; grava-se só o ID (ver youtubeIdFrom).
    youtubeId: pick('youtubeId', v => youtubeIdFrom(String(v).slice(0, MAX_URL_LENGTH))),
    // Os demais vídeos (#209), abaixo da descrição. Ver youtubeMaisFrom.
    youtubeMais: pick('youtubeMais', v => youtubeMaisFrom(v)),
    date: pick('date', v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')),
    eventCredits: pick('eventCredits', v => String(v).slice(0, 200)),
    projectUrl: pick('projectUrl', v => (v ? toHttps(String(v).slice(0, MAX_URL_LENGTH)) : '')),
    // Data prometida de entrega ao cliente — usada só para destacar atraso no
    // painel (issue #139); nunca aparece nas páginas públicas.
    promisedDate: pick('promisedDate', v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')),
    visible: pick('visible', v => v !== false),
    comingSoon: pick('comingSoon', v => v === true),
    status: pick('status', v => (EVENT_STATUSES.includes(v) ? v : b.status)),
    accessType: pick('accessType', v => (ACCESS_TYPES.includes(v) ? v : b.accessType)),
    // Evento só para aprovados (v6.3.0): o álbum com domínio próprio onde ele
    // aparece, quantos aparelhos cada pessoa aprovada pode ter, e o cartão com
    // cadeado na linha do tempo. `acessoGeracao` NÃO entra aqui: só o "Fechar
    // todos" a muda (src/acesso.js).
    albumPai: pick('albumPai', v => (typeof v === 'string' && Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === v) ? v : '')),
    aparelhosPorPessoa: pick('aparelhosPorPessoa', v => {
      const n = Math.floor(Number(v));
      return Number.isFinite(n) ? Math.min(ACESSO_APARELHOS_MAX, Math.max(1, n)) : (b.aparelhosPorPessoa || 2);
    }),
    cartaoNoAlbum: pick('cartaoNoAlbum', v => v !== false),
    // "Sem categoria" (o vazio) também vale: antes caía no "senão, fica a
    // anterior", e o formulário não conseguia tirar a categoria de um evento.
    category: pick('category', v => (v === '' || cats.includes(v) ? v : b.category)),
    internalNotes: pick('internalNotes', v => String(v).slice(0, 5000)),
    // Texto alternativo das fotos de capa, na mesma ordem de `photos` (no máximo 6).
    photoAlts: pick('photoAlts', v => (Array.isArray(v) ? v.slice(0, 6).map(t => String(t ?? '').trim().slice(0, 140)) : [])),
    pinned: pick('pinned', v => v === true),
    photosAlert: body.photosAlert !== undefined ? normalizePhotosAlert(body.photosAlert, b.photosAlert) : b.photosAlert,
    // Opções da galeria (v3.1): uma página por subpasta de primeiro nível, e o
    // nome amigável do arquivo baixado. Ambas desligadas por padrão — o álbum
    // existente continua exatamente como era.
    galeriaCapitulos: pick('galeriaCapitulos', v => v === true),
    nomesAmigaveis: pick('nomesAmigaveis', v => v === true),
    // Atualização da lista do Drive (v3.1): automática (relê quando passa o
    // período) ou congelada (mostra a última foto durável até o dono tocar em
    // "Atualizar agora"). Qualquer outro valor cai no padrão.
    galeriaAtualizacaoAuto: pick('galeriaAtualizacaoAuto', v => v !== false),
    galeriaPeriodo: pick('galeriaPeriodo', periodoValido),
    // IDs do Drive das fotos que a galeria esconde do público (#235). O
    // visualizador do dono muda um por vez (POST /api/galeria/ocultar); aqui
    // passa quem devolve o evento inteiro (o formulário, o "Ocultar" da lista).
    fotosOcultas,
    // Faixa de fotos da página do projeto (#249): ids na ordem da marcação.
    faixaFotos: pick('faixaFotos', normalizaFaixa),
    // Créditos por pasta de autor ("pasta = Nome", uma linha por autor). Vazio
    // = só o autor padrão. Ver normalizaCreditos (drive.js).
    galeriaCreditos: pick('galeriaCreditos', normalizaCreditos),
    // Texto de abertura do índice da galeria por capítulos (v3.1): vazio = o
    // índice simples de sempre. Ver galeriaIndiceHTML.
    // Busca pelo rosto (v3.2): desligada por padrão; só vale em álbum público e
    // com as chaves da AWS no Worker (ver docs/ROSTO.md).
    buscaRosto: pick('buscaRosto', v => v === true),
    // Busca nas fotos (v3.7): texto e "coisas", lidos pelo indexador.
    buscaTexto: pick('buscaTexto', v => v === true),
    // Quais leituras (texto, coisas) este projeto pede ao indexador. Ausente = a
    // variável global ROSTO_LEITURAS, como antes; ver normalizaBuscaLeituras.
    buscaLeituras: pick('buscaLeituras', normalizaBuscaLeituras),
    // Destaque máximo no site (v3.3): faixa, cartão da home e popup — só
    // depois do lançamento (ver albumEmDestaque em src/ui/destaque.js).
    destaqueMaximo: pick('destaqueMaximo', v => v === true),
    // Lançamento marcado (v3.5): ISO em UTC, conferido em normalizaLancamento.
    // Chegada a hora, getEvents trata o álbum como lançado (comLancamentos).
    // A data só aparece em público se `lancarContagem` estiver ligado.
    lancarEm: pick('lancarEm', v => (typeof v === 'string' ? v.trim().slice(0, 40) : '')),
    lancarContagem: pick('lancarContagem', v => v === true),
    // Controle de acesso por projeto (#136, src/controle.js): quais métodos estão
    // ligados e por quantos dias vale o cookie. A senha (hash) e as gerações NÃO
    // entram aqui: aplicaControle as trata, e só o servidor mexe nas gerações.
    controleEmail: pick('controleEmail', v => v === true),
    controleAprovacao: pick('controleAprovacao', v => v === true),
    controleDias: pick('controleDias', v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 1 ? Math.min(CONTROLE_DIAS_MAX, n) : 0; }),
    // Validade da galeria (#441): ISO em UTC, ou vazio. Nada é apagado depois dela.
    disponivelAte: pick('disponivelAte', normalizaDisponivelAte),
    // "Apoie o projeto" (v3.3, Pix estático): só chave aceita (sem CPF — ela
    // aparece na página); nome e cidade do recebedor como o banco mostra.
    pixChave: pick('pixChave', v => chavePixValida(v)),
    pixNome: pick('pixNome', v => String(v).replace(/\p{Cc}/gu, '').trim().slice(0, 40)),
    pixCidade: pick('pixCidade', v => String(v).replace(/\p{Cc}/gu, '').trim().slice(0, 30)),
    // Apresentação do álbum (v3.3): o estilo da primeira tela e o recado final.
    galeriaEstilo: pick('galeriaEstilo', v => (GALERIA_ESTILOS.includes(v) ? v : GALERIA_ESTILOS[0])),
    galeriaRecado: pick('galeriaRecado', v => String(v).replace(/\r\n?/g, '\n').trim().slice(0, GALERIA_RECADO_MAX)),
    // Ordem das subpastas do Drive no índice (um nome por linha); ver comOrdemDoDono.
    // Tags acima do título (uma por linha; ver tagsTopoFrom).
    tagsTopo: pick('tagsTopo', v => String(v).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\p{Cc}/gu, '').trim().slice(0, 40)).filter(Boolean).slice(0, 8).join('\n')),
    galeriaOrdem: pick('galeriaOrdem', v => String(v).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\p{Cc}/gu, '').trim().slice(0, 120)).filter(Boolean).slice(0, 60).join('\n')),
    // Ajuste de relógio por pasta de autor (#440): `pasta = ±HH:MM`; ver normalizaAjusteHorario.
    galeriaAjusteHorario: pick('galeriaAjusteHorario', normalizaAjusteHorario),
    galeriaAbertura: pick('galeriaAbertura', v => String(v).replace(/\r\n?/g, '\n').trim().slice(0, GALERIA_ABERTURA_MAX)),
    // Fotos escondidas A PEDIDO de um visitante e ainda sem decisão do dono.
    // O painel não as edita pelo formulário (usa os botões do pedido); aqui só
    // se preserva o que já existe, podado pelo subconjunto acima.
    ocultasPendentes: normalizaPendentes(pick('ocultasPendentes', v => v), fotosOcultas),
  };
}

/**
 * O evento só para aprovados (v6.3.0) precisa de um álbum com domínio próprio
 * onde aparecer, e não pode ter a MESMA pasta do Drive do álbum (a do álbum é
 * pública por link, e aparece na página dele). Uma subpasta da pasta do álbum
 * também vazaria, mas conferir isso pede o Drive: o painel avisa em texto.
 * Devolve a mensagem de erro, ou ''.
 * @param {Record<string, any>} evento
 * @param {Evento[]} eventos
 */
export function erroDoEventoSoParaAprovados(evento, eventos) {
  if (evento.accessType !== 'aprovacao') return '';
  if (!evento.albumPai) return 'Escolha o álbum onde o evento só para aprovados aparece.';
  if (evento.albumPai === evento.slug) return 'O evento só para aprovados não pode ser o próprio álbum.';
  const pai = eventos.find(e => e.slug === evento.albumPai);
  const minha = pastaDoDrive(String(evento.driveUrl || ''));
  const doPai = pai ? pastaDoDrive(String(pai.driveUrl || '')) : null;
  if (minha && doPai && minha.id === doPai.id) return 'A pasta do Drive deste evento é a mesma do álbum, que é pública por link. Use uma pasta FORA da pasta do álbum.';
  return '';
}

/**
 * A pasta do evento só para aprovados é um evento (subpasta de 1º nível) do
 * álbum pai? Aí ela seria vista pela pasta do álbum, aberta por link, sem
 * aprovação nenhuma. Confere pela lista de capítulos do pai (a guardada,
 * quando há); sem a chave da Drive API ou com o Drive fora, não barra — o
 * painel avisa por escrito do mesmo jeito.
 * @param {Env} env @param {Evento} evento @param {Evento[]} eventos
 */
export async function pastaDentroDoAlbum(env, evento, eventos) {
  if (evento.accessType !== 'aprovacao' || !(env.GOOGLE_DRIVE_API_KEY || '').trim()) return false;
  const pai = eventos.find(e => e.slug === evento.albumPai);
  const minha = pastaDoDrive(String(evento.driveUrl || ''));
  const doPai = pai ? pastaDoDrive(String(pai.driveUrl || '')) : null;
  if (!pai || !minha || !doPai) return false;
  try {
    const caps = await listaCapitulos(env, doPai, { slug: String(pai.slug || ''), ...politicaDaGaleria(pai) });
    return caps.caps.some(c => c.id === minha.id);
  } catch {
    return false;
  }
}
const ERRO_PASTA_DENTRO_DO_ALBUM = 'A pasta do Drive deste evento está dentro da pasta do álbum, que é aberta por link: as fotos seriam vistas sem aprovação. Mova a pasta para FORA da pasta do álbum.';

/**
 * A data de lançamento marcada (v3.5), conferida:
 * - vazia ou inválida: nenhum lançamento marcado;
 * - no futuro, até LANCAMENTO_MAX_DIAS: guardada em ISO (UTC);
 * - mais longe que isso: engano de digitação (ano errado), descartada;
 * - no passado: NÃO lança agora (seria engano, e lançar é irreversível para o
 *   público). Se o projeto já estava lançado — o painel ficou aberto desde
 *   antes da hora e salvou com o formulário antigo —, mantém o lançamento em
 *   vez de devolvê-lo ao "Em breve".
 * @param {Record<string, any>} out
 * @param {Record<string, any>} base
 * @param {number} [agora]
 */
export function normalizaLancamento(out, base, agora = Date.now()) {
  const t = out.lancarEm ? Date.parse(out.lancarEm) : NaN;
  if (!Number.isFinite(t) || t > agora + LANCAMENTO_MAX_DIAS * 864e5) {
    out.lancarEm = '';
    return out;
  }
  if (t > agora) {
    out.lancarEm = new Date(t).toISOString();
    return out;
  }
  out.lancarEm = '';
  out.lancarContagem = false;
  if (albumLancado(/** @type {any} */ (base))) {
    out.comingSoon = base.comingSoon;
    out.visible = base.visible;
    out.pinned = base.pinned;
  }
  return out;
}

// Mensagem do painel para um slug recusado. O reservado ganha a sua: "URL
// inválida" para `sobre`, que tem formato perfeito, mandaria o dono procurar o
// erro de digitação que não existe.
/**
 * @param {unknown} slug
 */
function slugRecusado(slug) {
  return typeof slug === 'string' && RESERVED_SLUGS.has(slug)
    ? `A URL /${slug} já é uma página do site. Escolha outra.`
    : 'URL inválida.';
}

// Map a photos array to sanitized https URLs (max 6). Shared by create + update.
/**
 * @param {any[]} arr
 */
function normalizePhotos(arr) {
  return arr.slice(0, 6).map(u => toHttps(String(u).slice(0, MAX_URL_LENGTH))).filter(Boolean);
}

// ---------------------------------------------------------------------------
// API: Create event
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleCreateEvent(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const { slug, title, driveUrl } = body;
  if (!slug || !validateSlug(slug)) return jsonErr(slugRecusado(slug), 400);
  if (!title || typeof title !== 'string') return jsonErr('Título obrigatório.', 400);
  if (!driveUrl || typeof driveUrl !== 'string') return jsonErr('Link do Drive obrigatório.', 400);

  const events = await getEvents(env, true);
  if (events.find(e => e.slug === slug)) return jsonErr('Já existe um evento com essa URL.', 409);
  const cats = await getCategories(env);

  const photos = Array.isArray(body.photos)
    ? normalizePhotos(body.photos)
    : (body.thumbnailUrl ? [toHttps(String(body.thumbnailUrl).slice(0, MAX_URL_LENGTH))] : []);

  const event = {
    id: generateId(),
    slug,
    ...normalizeEventFields(body, DEFAULT_EVENT, cats),
    photos,
    thumbnailUrl: photos[0] || '',
    createdAt: new Date().toISOString(),
  };
  await poeProporcoes(env, event);

  const erroSenha = await aplicaSenhaPrevia(body, event) || await aplicaSenhaEditora(body, event) || await aplicaControle(body, event, null);
  if (erroSenha) return jsonErr(erroSenha, 400);
  const erroAprovacao = erroDoEventoSoParaAprovados(event, events);
  if (erroAprovacao) return jsonErr(erroAprovacao, 400);
  if (await pastaDentroDoAlbum(env, event, events)) return jsonErr(ERRO_PASTA_DENTRO_DO_ALBUM, 400);
  const erroLista = await salvaListaDoControle(env, body, event, null);
  if (erroLista) return erroLista;
  events.push(event);
  await saveEvents(env, events);
  return jsonOk(event, 201);
}

/**
 * Proporção das capas (#254), medida aqui porque é o único momento em que a
 * lista de capas muda e o dono está do outro lado: uma chamada ao Drive por
 * capa NOVA, nenhuma por visita. Campo vazio sai do registro.
 * @param {Env} env
 * @param {Record<string, any>} ev
 */
async function poeProporcoes(env, ev) {
  const capas = Array.isArray(ev.photos) && ev.photos.length ? ev.photos : (ev.thumbnailUrl ? [ev.thumbnailUrl] : []);
  const mapa = await medeCapas(env, capas, idDaCapa, ev.capasProporcao);
  if (Object.keys(mapa).length) ev.capasProporcao = mapa;
  else delete ev.capasProporcao;
}

// ---------------------------------------------------------------------------
// API: Update event
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} path
 */
async function handleUpdateEvent(request, env, path) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const id = path.replace('/api/events/', '');
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) return jsonErr('Evento não encontrado.', 404);

  const existing = events[idx];
  const cats = await getCategories(env);

  // Veio a lista de fotos (o formulário manda a lista inteira): a capa segue a
  // lista. Esvaziar a lista TIRA a capa — antes a antiga ficava, e uma foto
  // retirada (num pedido de remoção, por exemplo) seguia no card da galeria e
  // no topo da página do projeto. A exceção é o registro antigo que só tem
  // `thumbnailUrl`, sem `photos`: quem devolve o evento inteiro (o "Ocultar"
  // do painel) devolve a capa dele junto, e ela fica.
  const fotosVieram = body.photos !== undefined && Array.isArray(body.photos);
  const newPhotos = fotosVieram ? normalizePhotos(body.photos) : (existing.photos || []);
  const capaEnviada = typeof body.thumbnailUrl === 'string' ? (normalizePhotos([body.thumbnailUrl])[0] || '') : '';
  const capa = newPhotos[0] || (fotosVieram ? capaEnviada : (existing.thumbnailUrl || ''));

  /** @type {Record<string, any>} */
  const updated = {
    ...existing,
    ...normalizeEventFields(body, existing, cats),
    photos: newPhotos,
    thumbnailUrl: capa,
    updatedAt: new Date().toISOString(),
  };
  const erroSenha = await aplicaSenhaPrevia(body, updated) || await aplicaSenhaEditora(body, updated) || await aplicaControle(body, updated, existing);
  if (erroSenha) return jsonErr(erroSenha, 400);

  // Allow slug update only if no other event uses it
  if (body.slug && body.slug !== existing.slug) {
    // Os pedidos, as pessoas e os aparelhos aprovados (D1) e as selfies (R2)
    // estão presos ao slug: trocá-lo deixaria tudo órfão.
    if (exigeAprovacao(existing)) return jsonErr('O endereço de um evento só para aprovados não muda: os acessos aprovados estão presos a ele.', 400);
    // O método "Aprovação" do controle de acesso (#136) guarda as pessoas
    // aprovadas pelo endereço, como o evento só para aprovados.
    if (existing.controleAprovacao === true) return jsonErr('O endereço de um projeto com o método "Aprovação" não muda: as pessoas aprovadas estão presas a ele. Desligue o método antes, ou crie outro projeto.', 400);
    if (!validateSlug(body.slug)) return jsonErr(slugRecusado(body.slug), 400);
    if (events.some((e, i) => i !== idx && e.slug === body.slug)) return jsonErr('URL já está em uso.', 409);
    updated.slug = body.slug;
  }

  const erroAprovacao = erroDoEventoSoParaAprovados(updated, events);
  if (erroAprovacao) return jsonErr(erroAprovacao, 400);
  if (await pastaDentroDoAlbum(env, updated, events)) return jsonErr(ERRO_PASTA_DENTRO_DO_ALBUM, 400);
  const erroLista = await salvaListaDoControle(env, body, updated, existing);
  if (erroLista) return erroLista;
  await poeProporcoes(env, updated);
  events[idx] = updated;
  await saveEvents(env, events);
  // Foto ocultada pelo formulário do painel: as cópias dela saem do R2.
  await apagaCopiasDasOcultadas(env, existing.fotosOcultas, updated.fotosOcultas);
  await acertaOFimDoIndice(env, existing, updated);
  return jsonOk(updated);
}

/**
 * O índice de rostos acompanha o interruptor do painel (v3.8.9). Busca
 * desligada (ou slug trocado: a coleção leva o slug no nome): o índice daquele
 * slug fica marcado para ser apagado depois do prazo. Busca ligada: a marca do
 * slug atual sai. Nunca lança: o evento já foi salvo; o que falhar aqui fica
 * registrado, e o dono resolve salvando de novo.
 * @param {Env} env
 * @param {Record<string, any>} antes
 * @param {Record<string, any>} depois
 */
async function acertaOFimDoIndice(env, antes, depois) {
  const tinha = antes.buscaRosto === true, tem = depois.buscaRosto === true;
  const trocouSlug = antes.slug !== depois.slug;
  try {
    if (tinha && (!tem || trocouSlug)) await marcaIndiceParaApagar(env, antes.slug, 'desligado');
    if (tem && (!tinha || trocouSlug)) await cancelaApagarIndice(env, depois.slug);
  } catch (e) {
    noteDegraded('índice de rostos: marca de apagar não gravada', 'salve o projeto de novo para repetir', e);
  }
}

/**
 * Projeto excluído: o índice de rostos (as duas coleções na Rekognition) e as
 * inscrições de aviso vão junto, NA HORA (v3.8.9). Até a 3.8.8 nada disso era
 * apagado: os rostos de um álbum excluído ficavam na AWS sem prazo. A marca é
 * gravada antes: se a AWS falhar agora, o cron diário repete.
 * @param {Env} env
 * @param {Record<string, any>} removido
 */
async function apagaRostosEAvisosDoProjeto(env, removido) {
  const slug = removido.slug;
  const cred = credAws(env);
  try {
    if (cred || removido.buscaRosto === true) await marcaIndiceParaApagar(env, slug, 'excluido');
    if (cred) await apagaIndiceDoAlbum(env, cred, slug);
  } catch (e) {
    noteDegraded('índice de rostos do projeto excluído não foi apagado', 'o cron diário tenta de novo', e);
  }
  try {
    await apagaInscricoes(env, slug);
  } catch (e) {
    noteDegraded('inscrições de aviso do projeto excluído não foram apagadas', 'elas vencem sozinhas (AVISO_INSCRICAO_TTL_S)', e);
  }
}

// ---------------------------------------------------------------------------
// API: Delete event
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} path
 */
async function handleDeleteEvent(request, env, path) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const id = path.replace('/api/events/', '');
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) return jsonErr('Evento não encontrado.', 404);

  const [removed] = events.splice(idx, 1);
  await saveEvents(env, events);
  // Todos os contadores do projeto, não só o de visitas: `drive_clicks:<slug>`
  // ficava para trás na versão em KV e ressurgia somado se um projeto novo
  // reaproveitasse o slug. Os downloads da galeria, pelo mesmo motivo.
  await deleteCounters(env, [`views:${removed.slug}`, `drive_clicks:${removed.slug}`, `galeria_views:${removed.slug}`, `baixar_redes:${removed.slug}`, `baixar_max:${removed.slug}`, `galeria_views:${removed.slug}:*`, `foto:${removed.slug}:*`]);
  // A foto durável da lista do Drive (nomes de arquivo e autores) vai junto.
  await apagaSnapshotsDoProjeto(env, removed.slug);
  await apagaApagadasDoProjeto(env, removed.slug);
  await apagaBuscaDoProjeto(env, removed.slug);
  await apagaEstadoDoIndexador(env, removed.slug);
  await apagaRostosEAvisosDoProjeto(env, removed);
  // Evento só para aprovados (v6.3.0): pedidos, pessoas, aparelhos, a lista
  // de nomes (D1), as selfies pendentes (R2) e a lista de cancelados (KV).
  // Roda para qualquer projeto: um que já foi "Só aprovados" e mudou de tipo
  // também deixou linhas lá.
  try { await apagaAcessoDoProjeto(env, removed.slug); } catch (e) { noteDegraded('acesso: dados do projeto excluído não saíram', removed.slug, e); }
  return jsonOk({ deleted: true });
}

// ---------------------------------------------------------------------------
// API: selo de agenda (#211)
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleSaveAgenda(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (body.texto !== undefined && typeof body.texto !== 'string') return jsonErr('Texto inválido.', 400);
  const texto = limpaAgenda(body.texto ?? '');
  try {
    await saveAgenda(env, texto);
  } catch (e) {
    noteKvFailure('escrita', e, 'selo de agenda');
    return jsonErr('Não foi possível salvar agora (banco de dados). Tente de novo mais tarde.', 503);
  }
  return jsonOk({ texto });
}

// ---------------------------------------------------------------------------
// API: Categories (list / create / delete) + bulk category assignment
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleGetCategories(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  return jsonOk({ categories: await getCategories(env) });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleCreateCategory(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, MAX_CATEGORY_LEN);
  if (!name) return jsonErr('Nome da categoria obrigatório.', 400);

  const cats = await getCategories(env);
  if (cats.some(c => c.toLowerCase() === name.toLowerCase())) {
    return jsonErr('Já existe uma categoria com esse nome.', 409);
  }
  if (cats.length >= MAX_CATEGORIES) return jsonErr(`Máximo de ${MAX_CATEGORIES} categorias.`, 409);

  cats.push(name);
  await saveCategories(env, cats);
  return jsonOk({ categories: cats }, 201);
}

/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleDeleteCategory(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const name = String(body.name || '');
  const cats = await getCategories(env);
  if (!cats.includes(name)) return jsonErr('Categoria não encontrada.', 404);

  const remaining = cats.filter(c => c !== name);
  await saveCategories(env, remaining);

  // Clear the deleted category from any event that referenced it.
  const events = await getEvents(env, true);
  let cleared = 0;
  for (const e of events) {
    if (e.category === name) { e.category = ''; e.updatedAt = new Date().toISOString(); cleared++; }
  }
  if (cleared > 0) await saveEvents(env, events);

  return jsonOk({ categories: remaining, cleared });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleBulkCategory(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
  if (ids.length === 0) return jsonErr('Nenhum evento selecionado.', 400);

  const category = String(body.category || '');
  const cats = await getCategories(env);
  if (category !== '' && !cats.includes(category)) return jsonErr('Categoria inválida.', 400);

  const idSet = new Set(ids);
  const events = await getEvents(env, true);
  let updated = 0;
  for (const e of events) {
    if (idSet.has(e.id) && e.category !== category) {
      e.category = category;
      e.updatedAt = new Date().toISOString();
      updated++;
    }
  }
  if (updated > 0) await saveEvents(env, events);
  return jsonOk({ updated, category });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleBulkAccessType(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
  if (ids.length === 0) return jsonErr('Nenhum evento selecionado.', 400);

  const accessType = body.accessType;
  if (!ACCESS_TYPES.includes(accessType)) return jsonErr('Tipo de acesso inválido.', 400);
  // "Só aprovados" pede o álbum onde o evento aparece: escolhe-se projeto a
  // projeto, no formulário.
  if (accessType === 'aprovacao') return jsonErr('"Só aprovados" se escolhe no formulário do projeto, junto com o álbum onde ele aparece.', 400);

  const idSet = new Set(ids);
  const events = await getEvents(env, true);
  let updated = 0;
  for (const e of events) {
    if (idSet.has(e.id) && (e.accessType || 'public') !== accessType) {
      e.accessType = accessType;
      e.updatedAt = new Date().toISOString();
      updated++;
    }
  }
  if (updated > 0) await saveEvents(env, events);
  return jsonOk({ updated, accessType });
}

// ---------------------------------------------------------------------------
// API: Metrics
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleMetrics(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const events = await getEvents(env, true);

  // Uma leitura em lote, não duas por projeto: chamada de Durable Object é
  // subrequisição (limite de 50/invocação no plano free), e 28 projetos já
  // estourava esse teto no laço antigo. Ver src/counters.js.
  const chaves = events.flatMap(e => [`views:${e.slug}`, `drive_clicks:${e.slug}`]);
  // Os downloads da galeria nasceram no Durable Object (nunca estiveram no
  // KV): sem assentamento, chave ausente é zero — e nenhuma leitura de KV a
  // mais por projeto.
  const chavesBaixar = events.flatMap(e => [`galeria_views:${e.slug}`, `baixar_redes:${e.slug}`, `baixar_max:${e.slug}`]);
  const [contagens, baixados] = await Promise.all([
    readCounters(env, chaves),
    readCounters(env, chavesBaixar, { legado: false }),
  ]);

  const metrics = events.map(e => ({
    slug: e.slug,
    title: e.title,
    views: contagens[`views:${e.slug}`] || 0,
    driveClicks: contagens[`drive_clicks:${e.slug}`] || 0,
    galeriaViews: baixados[`galeria_views:${e.slug}`] || 0,
    baixarRedes: baixados[`baixar_redes:${e.slug}`] || 0,
    baixarMax: baixados[`baixar_max:${e.slug}`] || 0,
  }));
  metrics.sort((a, b) => b.views - a.views);
  return jsonOk(metrics);
}

/**
 * "Fotos apagadas recentemente" de um projeto (últimos 30 dias; ver
 * src/sumiram.js e migrations/0004). Só o dono.
 * @param {Request} request
 * @param {import('./utils.js').Env} env
 * @param {URL} url
 */
export async function handleGaleriaApagadas(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const events = await getEvents(env, true);
  if (!events.some(e => e.slug === slug)) return jsonErr('Projeto não encontrado.', 404);
  return jsonOk({ slug, retencaoDias: SUMIRAM_RETENCAO_DIAS, fotos: await listaApagadas(env, slug) });
}

// ---------------------------------------------------------------------------
// API: QR code do projeto (v3.1, #251)
// ---------------------------------------------------------------------------
// O link público da galeria do projeto (o ÍNDICE de eventos quando a galeria é
// por capítulos) ou o de um capítulo, já como matriz de módulos (src/qr.js): o
// navegador do dono só desenha e baixa PNG/SVG. Sem `cap`, devolve também a
// lista de capítulos (nome e slug) para o seletor — uma leitura do índice, que
// já vem do cache. Projeto sem pasta do Drive não tem galeria: o QR leva à
// página do projeto.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleQr(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const capSlug = String(url.searchParams.get('cap') || '');
  const events = await getEvents(env, true);
  const event = events.find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const titulo = String(event.title || slug);
  const temGaleria = !!pastaDoDrive(event.driveUrl);
  /** @type {{ slug: string, nome: string }[]} */
  let capitulos = [];
  let nomeCap = '';
  if (temGaleria && event.galeriaCapitulos) {
    const alvo = await alvoDaGaleria(env, event, capSlug, false, undefined);
    if (alvo.kind === 'nao') return jsonErr('Capítulo não encontrado.', 404);
    if (alvo.kind === 'ok' && alvo.caps) {
      if (!capSlug) capitulos = alvo.caps.caps.map(c => ({ slug: c.slug, nome: c.nome }));
      else if (alvo.capitulo) nomeCap = alvo.capitulo.nome;
    }
    // Drive fora do ar: o QR do índice continua valendo, só sem a lista.
  } else if (capSlug) {
    return jsonErr('Este projeto não tem galeria por capítulos.', 404);
  }
  const caminho = !temGaleria ? `/${slug}` : capSlug ? `/galeria/${slug}/${capSlug}` : `/galeria/${slug}`;
  // O QR da galeria de um álbum com domínio próprio leva ao domínio dele.
  const alvoUrl = temGaleria && !capSlug ? enderecoDoAlbum(slug) : (temGaleria ? origemDoAlbum(slug) : SITE_URL) + caminho;
  const qr = qrLinhas(alvoUrl);
  return jsonOk({
    slug, url: alvoUrl, titulo: nomeCap ? `${titulo} · ${nomeCap}` : titulo,
    destino: !temGaleria ? 'projeto' : capSlug ? 'capitulo' : event.galeriaCapitulos ? 'indice' : 'galeria',
    n: qr.n, linhas: qr.linhas, capitulos,
  });
}

// ---------------------------------------------------------------------------
// API: "Pastas no Drive…" do painel (v6.4.0)
// ---------------------------------------------------------------------------
// Os links de tudo de um projeto, à mão do dono: a pasta do Drive, cada
// capítulo e as pastas de quem sobe dentro dele (arvoreDePastas, lida na hora),
// as pastas "para redes" e de vídeos, e o endereço público. No evento só para
// aprovados, também as duas páginas de aprovar: a do dono (aqui) e a da
// editora (no domínio do álbum, com a senha dela). Só o dono: a pasta de um
// evento só para aprovados é aberta a quem tem o link, e o link nunca aparece
// no site (RETOMADA, "a pasta fora da raiz").
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handlePastas(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const event = (await getEvents(env, true)).find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const aprovacao = exigeAprovacao(event);
  const raiz = pastaDoDrive(event.driveUrl);
  /** @type {{ rotulo: string, url: string }[]} */
  const site = [];
  if (raiz) site.push({ rotulo: aprovacao ? 'Página da festa (o pedido de acesso)' : 'Galeria no site', url: enderecoDoAlbum(slug) });
  if (aprovacao) {
    site.push({ rotulo: 'Pedidos de acesso: você aprova aqui', url: `${SITE_URL}/acesso/${slug}` });
    const origem = origemDoAlbum(slug);
    if (origem !== SITE_URL) site.push({ rotulo: 'Pedidos de acesso: a editora aprova aqui (senha dela)', url: `${origem}/acesso/${slug}` });
  }
  /** @type {{ rotulo: string, url: string }[]} */
  const outras = [];
  const ig = pastaDoDrive(event.driveUrlInstagram);
  if (ig) outras.push({ rotulo: 'Pasta "para redes"', url: urlDaPasta(ig) });
  const videos = pastaDoDrive(event.driveUrlVideos);
  if (videos) outras.push({ rotulo: 'Pasta dos vídeos', url: urlDaPasta(videos) });
  /** @type {{ nome: string, url: string, aberta: boolean, falhou: boolean, filhas: { nome: string, url: string }[] }[]} */
  let itens = [];
  let truncada = false;
  let erro = '';
  if (raiz) {
    try {
      const a = await arvoreDePastas(env, raiz);
      truncada = a.truncada;
      itens = a.itens.map(p => ({
        nome: p.nome, url: urlDaPasta(p), aberta: p.aberta, falhou: !!p.falhou,
        filhas: p.filhas.map(f => ({ nome: f.nome, url: urlDaPasta(f) })),
      }));
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      erro = e.message;
    }
  }
  const res = jsonOk({
    slug, titulo: String(event.title || slug), aprovacao,
    raiz: raiz ? urlDaPasta(raiz) : '', site, outras, itens, truncada, erro,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

// ---------------------------------------------------------------------------
// API: "Escolher do Drive" (#217): as fotos da pasta, para o dono pôr as capas
// ---------------------------------------------------------------------------
// Lê a MESMA listagem da galeria (memória, cache ou D1): abrir a janela não
// custa uma releitura do Drive. Só fotos: vídeo não é capa. As ocultas ficam de
// fora, porque a capa aparece na home e no cartão do link. Com capítulos, a
// primeira chamada devolve os capítulos e a página escolhe um.
/** Fotos por resposta: a janela pede mais conforme o dono rola. */
export const PASTA_FOTOS_POR_VEZ = 120;
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 * @param {ExecutionContext} ctx
 */
export async function handlePastaFotos(request, env, url, ctx) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const cap = String(url.searchParams.get('cap') || '');
  if (cap && !CAP_SLUG_RE.test(cap)) return jsonErr('Capítulo inválido.', 400);
  const de = Math.max(0, Math.floor(Number(url.searchParams.get('de')) || 0));
  const event = (await getEvents(env, true)).find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const alvo = await alvoDaGaleria(env, event, cap, false, ctx);
  if (alvo.kind === 'nao') return jsonErr('Capítulo não encontrado.', 404);
  if (alvo.kind === 'erro') return jsonErr(alvo.mensagem, 502);
  const caps = alvo.caps ? alvo.caps.caps.map(c => ({ slug: c.slug, nome: c.nome })) : [];
  /** @type {{ id: string, k: string, nome: string }[]} */
  let fotos = [];
  let total = 0;
  if (alvo.pasta) {
    let listagem;
    try {
      listagem = await listaPasta(env, alvo.pasta, { ctx, ...opcoesDaLista(event, alvo.maxChamadas, alvo.capitulo) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      return jsonErr(e.message, 502);
    }
    const todas = semOcultas(listagem, normalizaOcultas(event.fotosOcultas)).secoes
      .flatMap(s => s.fotos.filter(f => !ehVideo(f)).map(f => ({ id: f[0], nome: s.caminho })));
    total = todas.length;
    fotos = await comChaveDaFoto(env, slug, todas.slice(de, de + PASTA_FOTOS_POR_VEZ));
  }
  const res = jsonOk({ caps, fotos, total, proximo: de + fotos.length < total ? de + fotos.length : null });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

// ---------------------------------------------------------------------------
// API: Métricas por dia (v2, #215)
// ---------------------------------------------------------------------------
// A série diária dos contadores para o gráfico do painel: uma chamada ao
// Durable Object, não uma por dia nem por projeto (#215 — chamada de DO é
// subrequisição, 50 por invocação no gratuito). Devolve os dias em ordem e,
// para cada projeto, os vetores de visitas e de cliques no Drive alinhados a
// eles — o navegador só desenha. Projeto sem nenhum acesso no período não vem
// (o painel trata ausente como zeros). `primeiroDia` é o dia mais antigo que a
// série tem: antes dele, só o total existe.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleMetricsDiario(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const pedido = parseInt(url.searchParams.get('dias') || '', 10);
  const n = Number.isInteger(pedido) ? Math.min(METRICAS_DIAS_MAX, Math.max(1, pedido)) : 90;
  const hoje = hojeEmSaoPaulo();
  const dias = [];
  for (let i = n - 1; i >= 0; i--) dias.push(diaMenos(hoje, i));
  const indice = new Map(dias.map((d, i) => [d, i]));

  const chavesGate = GATE_METODOS.map(m => `gate:${m}`);
  const [events, { serie, primeiroDia, totais }] = await Promise.all([
    getEvents(env, true),
    readSerie(env, dias[0], chavesGate),
  ]);
  const conhecidos = new Set(events.map(e => e.slug));

  const zeros = () => new Array(n).fill(0);
  /** @type {Record<string, { views: number[], driveClicks: number[], galeria: number[], baixarRedes: number[], baixarMax: number[] }>} */
  const projetos = {};
  // Tipo do contador → campo do projeto na resposta. A galeria (aberturas e
  // downloads) entra ao lado das visitas e do Drive.
  /** @type {Record<string, 'views'|'driveClicks'|'galeria'|'baixarRedes'|'baixarMax'>} */
  const CAMPO = { views: 'views', drive_clicks: 'driveClicks', galeria_views: 'galeria', baixar_redes: 'baixarRedes', baixar_max: 'baixarMax' };
  /** Aberturas por dia de cada capítulo, por projeto (só existe com capítulos ligados). @type {Record<string, Record<string, number[]>>} */
  const capitulos = {};
  /** @type {Record<string, number[]>} */
  const gate = Object.fromEntries(GATE_METODOS.map(m => [m, zeros()]));
  for (const [k, v] of Object.entries(serie)) {
    // `d:AAAA-MM-DD:<chave>` — ver src/counters.js.
    const i = indice.get(k.slice(2, 12));
    if (i === undefined) continue;
    const chave = k.slice(13);
    const sep = chave.indexOf(':');
    const tipo = chave.slice(0, sep);
    const resto = chave.slice(sep + 1);
    if (tipo === 'galeria_views' && resto.includes(':')) {
      // Abertura de um CAPÍTULO (`galeria_views:<projeto>:<capítulo>`): o "_" e
      // o ":" nunca existem num slug de projeto, então a divisão é sem dúvida.
      const corte = resto.indexOf(':');
      const proj = resto.slice(0, corte);
      if (!conhecidos.has(proj)) continue;
      const porCap = capitulos[proj] || (capitulos[proj] = {});
      (porCap[resto.slice(corte + 1)] || (porCap[resto.slice(corte + 1)] = zeros()))[i] += v;
    } else if (CAMPO[tipo]) {
      if (!conhecidos.has(resto)) continue;
      const p = projetos[resto] || (projetos[resto] = { views: zeros(), driveClicks: zeros(), galeria: zeros(), baixarRedes: zeros(), baixarMax: zeros() });
      p[CAMPO[tipo]][i] += v;
    } else if (tipo === 'gate' && gate[resto]) {
      gate[resto][i] += v;
    }
  }
  const gateTotal = Object.fromEntries(GATE_METODOS.map(m => [m, totais[`gate:${m}`] || 0]));
  // O nome da subpasta, com acento e maiúscula (#266): o painel só tinha o
  // slug. Da lista de capítulos já guardada; se falhar, o painel usa o slug.
  /** @type {Record<string, Record<string, string>>} */
  const nomesCapitulos = {};
  await Promise.all(events.filter(e => e.galeriaCapitulos && capitulos[e.slug]).slice(0, 8).map(async e => {
    try {
      const a = await alvoDaGaleria(env, e, '');
      if (a.kind === 'ok' && a.caps) nomesCapitulos[e.slug] = Object.fromEntries(a.caps.caps.map(c => [c.slug, c.nome]));
    } catch (err) { console.error('metricas: nomes dos capítulos indisponíveis', err); }
  }));
  return jsonOk({ hoje, dias, primeiroDia, projetos, capitulos, nomesCapitulos, gate, gateTotal });
}

// ---------------------------------------------------------------------------
// API: fotos mais baixadas por projeto (#265) — só o dono
// ---------------------------------------------------------------------------
// `?slug=<projeto>&dias=7|30|90|total` (padrão 30). Cada item leva a miniatura
// lh3. A contagem mora numa linha por foto no Durable Object (counters.js,
// `incrementFoto`); 90 dias é o detalhe que cada foto guarda, além disso só o
// total.
/** @param {string|null} v @returns {number} 0 = total */
function periodoDeFotos(v) {
  if (v === 'total') return 0;
  const n = parseInt(v || '', 10);
  return Number.isInteger(n) ? Math.min(90, Math.max(1, n)) : 30;
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleMetricsFotos(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const dias = periodoDeFotos(url.searchParams.get('dias'));
  const top = await readTopFotos(env, slug, dias, 10);
  return jsonOk({ slug, dias: dias || 'total', fotos: top.map(f => ({ id: f.id, n: f.n, thumb: urlLh3(f.id, 360) })) });
}

// ---------------------------------------------------------------------------
// Página: relatório do projeto para o cliente (#439) — só o dono
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 */
async function handleRelatorioPage(request, env, slug, url, nonce) {
  /** @type {boolean} */
  let authed;
  try {
    authed = await verifySession(env, request);
  } catch (e) {
    noteKvFailure('leitura', e, 'relatório do projeto');
    return adminHtml(PAINEL_INDISPONIVEL_HTML, 503, nonce);
  }
  // Sem sessão: o login do painel. O relatório nunca é público.
  if (!authed) return redirect('/dashboard');

  const events = await getEvents(env, true);
  const event = events.find(e => e.slug === slug);
  if (!event) return notFound();

  const pedido = parseInt(url.searchParams.get('dias') || '', 10);
  const n = Number.isInteger(pedido) ? Math.min(90, Math.max(1, pedido)) : 30;
  const hoje = hojeEmSaoPaulo();
  const dias = [];
  for (let i = n - 1; i >= 0; i--) dias.push(diaMenos(hoje, i));
  const indice = new Map(dias.map((d, i) => [d, i]));

  const [{ serie }, top] = await Promise.all([readSerie(env, dias[0]), readTopFotos(env, slug, n, 10)]);
  const acessosPorDia = new Array(n).fill(0);
  const totais = { acessos: 0, aberturas: 0, baixadas: 0 };
  for (const [k, v] of Object.entries(serie)) {
    // `d:AAAA-MM-DD:<tipo>:<slug>` (counters.js); capítulo (`tipo:slug:cap`) não casa.
    const i = indice.get(k.slice(2, 12));
    if (i === undefined) continue;
    const chave = k.slice(13);
    if (chave === `views:${slug}`) { acessosPorDia[i] += v; totais.acessos += v; }
    else if (chave === `galeria_views:${slug}`) totais.aberturas += v;
    else if (chave === `baixar_redes:${slug}` || chave === `baixar_max:${slug}`) totais.baixadas += v;
  }
  const fotografos = [...new Set(parseCreditos(event.galeriaCreditos).values())];
  return adminHtml(relatorioHTML({
    projeto: { slug, title: String(event.title || ''), date: String(event.date || ''), thumbnailUrl: String(event.thumbnailUrl || '') },
    dias, acessosPorDia, totais, top, fotografos, creditoDoProjeto: String(event.eventCredits || ''),
    geradoEm: hoje, nonce,
  }), 200, nonce);
}

// ---------------------------------------------------------------------------
// API: Track Drive click (public)
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleTrackDrive(request, env, ctx) {
  // Ordem importa por causa da cota: checkRateLimit GRAVA no storage do
  // Durable Object (linhas escritas/dia, franquia compartilhada com os
  // contadores), e este endpoint é público e aceita corpo qualquer. Corpo,
  // slug e existência do evento são checados de graça primeiro — só quem
  // passa por tudo isso chega ao rate limit.
  const body = await readJsonBody(request);
  if (!body) return jsonOk({ ok: true });
  const slug = String(body.slug || '').slice(0, 60);
  if (!slug || !validateSlug(slug)) return jsonOk({ ok: true });

  // `comingSoon` não desenha o botão do Drive, então clique nenhum vem de lá
  // legitimamente — um POST direto só inflaria a métrica.
  //
  // KV fora e sem cópia: o clique simplesmente não conta. É um beacon que o
  // cliente nem lê — um 500 aqui só dispararia o alerta de "erro no site" por
  // causa de uma métrica, no meio de uma queda que o healthz já acusa.
  let event;
  try {
    event = (await getEvents(env)).find(e => e.slug === slug);
  } catch (e) {
    noteKvFailure('leitura', e, 'contagem de clique no Drive');
    return jsonOk({ ok: true });
  }
  if (!event || !albumAbertoAoPublico(event)) return jsonOk({ ok: true });

  // Sem este limite, um flood sustentado inflaria a métrica à vontade e
  // gastaria a franquia de escrita do Durable Object com um clique falso por
  // requisição.
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!(await takeToken(env, ip, 'drive-click', DRIVE_CLICK_BUCKET)).ok) return jsonOk({ ok: true });

  // ctx vem do roteador — sem ele, o incremento em voo podia ser descartado
  // junto com a requisição; quem chama sem ctx (teste) aguarda aqui mesmo.
  const work = bumpCounter(env, ctx, `drive_clicks:${slug}`);
  if (work && !(ctx && typeof ctx.waitUntil === 'function')) await work;
  return jsonOk({ ok: true });
}

// Beacon de performance real dos visitantes (um por visita, amostrado a 10%
// no cliente — ver perfBootScript em utils.js). Além dos tempos de carga leva
// INP e CLS (PerformanceObserver) e até PERF_ERR_MAX erros de JavaScript da
// visita, já sem URL/e-mail/token (ver limparMensagemErro).
//
// Não escreve em KV de propósito: a cota (1000/dia) é compartilhada com
// eventos/sessões/consentimento. Vai para log estruturado (grátis, visível em
// `wrangler tail`) e opcionalmente Analytics Engine se o binding PERF existir —
// os erros e as novas métricas pegam carona nessas duas saídas, então o ritmo
// de escrita em KV continua exatamente zero. Sem rate limit por KV também de
// propósito — custaria mais do que o beacon economiza; quem limita o volume é a
// amostragem no cliente, mais um teto por minuto de erros registrados no
// próprio isolate (em memória, sem I/O), para que um loop de erro de um
// visitante não vire inundação de log.
//
// Sem cookie, sem identificador e sem consentimento: o beacon é anônimo (nem
// IP vai para o log) e não há modo "Não rastrear" a honrar. Continue assim.
const PERF_ERR_POR_MIN = 120;
const perfErrJanela = { desde: 0, n: 0 };

/**
 * Valida a lista de erros do corpo: só strings, no máximo PERF_ERR_MAX, sem
 * repetição, sem URL. Qualquer outra forma (objeto, número, null) é descartada.
 * @param {unknown} v
 * @returns {{ k: 'error' | 'rejection', m: string }[]}
 */
export function errosDoBeacon(v) {
  if (!Array.isArray(v)) return [];
  /** @type {{ k: 'error' | 'rejection', m: string }[]} */
  const out = [];
  const vistos = new Set();
  // Percorre só o começo: um array de 100 mil itens não custa CPU.
  for (const e of v.slice(0, PERF_ERR_MAX * 4)) {
    if (out.length >= PERF_ERR_MAX) break;
    if (!e || typeof e !== 'object' || typeof e.m !== 'string') continue;
    const m = limparMensagemErro(e.m);
    if (!m || vistos.has(m)) continue;
    vistos.add(m);
    out.push({ k: e.k === 'rejection' ? 'rejection' : 'error', m });
  }
  return out;
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handlePerfBeacon(request, env) {
  // sendBeacon não espera resposta; 204 encerra sem corpo.
  const done = () => new Response(null, { status: 204 });

  // Checagem de Origin barata e sem estado (em vez de rate limit por KV):
  // corta outro site despejando beacons forjados no dataset. Comparado contra
  // o host do próprio request, não SITE_URL fixo, para não quebrar
  // workers.dev nem `wrangler dev`. Origin ausente passa — nem todo cliente
  // manda o header, e barrar por ausência não pararia um atacante (curl omite).
  const origin = request.headers.get('Origin');
  if (origin) {
    let sameOrigin;
    try { sameOrigin = new URL(origin).host === new URL(request.url).host; } catch { sameOrigin = false; }
    if (!sameOrigin) return done();
  }

  const body = await readJsonBody(request);
  if (!body) return done();

  // Só números plausíveis passam: o corpo vem do cliente e pode ser forjado.
  // Um valor absurdo aqui envenenaria a média sem que nada pareça quebrado.
  /** @param {unknown} v @param {number} max */
  const num = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null);
  const nav = body.nav && typeof body.nav === 'object' ? body.nav : {};
  const sample = {
    page: body.page === 'event' ? 'event' : 'gallery',
    fcp: num(body.fcp, 120000),
    lcp: num(body.lcp, 120000),
    ttfb: num(nav.ttfb, 120000),
    load: num(nav.load, 300000),
    imgCount: num(body.imgCount, 500),
    imgP50: num(body.imgP50, 300000),
    imgP95: num(body.imgP95, 300000),
    filterMs: num(body.filterMs, 60000),
    navCount: num(body.navCount, 10000),
    vw: num(body.vw, 20000),
    // INP em ms; CLS é adimensional (0 = nada se mexeu), três casas.
    inp: num(body.inp, 60000),
    cls: typeof body.cls === 'number' && Number.isFinite(body.cls) && body.cls >= 0 && body.cls <= 100
      ? Math.round(body.cls * 1000) / 1000 : null,
    colo: request.cf?.colo ?? null,
    country: request.cf?.country ?? null,
  };

  console.log(`perf ${JSON.stringify(sample)}`);

  // Erros de JS: teto por minuto neste isolate (memória, sem I/O). Passou do
  // teto, descarta os erros e mantém as métricas.
  let erros = errosDoBeacon(body.errs);
  if (erros.length) {
    const agora = Date.now();
    if (agora - perfErrJanela.desde >= 60000) { perfErrJanela.desde = agora; perfErrJanela.n = 0; }
    if (perfErrJanela.n + erros.length > PERF_ERR_POR_MIN) erros = [];
    else perfErrJanela.n += erros.length;
  }
  for (const e of erros) {
    console.log(`perf-error ${JSON.stringify({ page: sample.page, k: e.k, m: e.m, colo: sample.colo, country: sample.country })}`);
  }

  if (env.PERF && typeof env.PERF.writeDataPoint === 'function') {
    try {
      env.PERF.writeDataPoint({
        blobs: [sample.page, sample.colo, sample.country],
        // Posições antigas intactas; inp e cls entram no fim.
        doubles: [sample.fcp, sample.lcp, sample.ttfb, sample.imgP50, sample.imgP95, sample.filterMs, sample.inp, sample.cls].map(v => v ?? -1),
        indexes: [sample.page],
      });
      // Um ponto por erro, com índice próprio: não polui AVG() das métricas.
      for (const e of erros) {
        env.PERF.writeDataPoint({
          blobs: [sample.page, sample.colo, sample.country, e.k, e.m],
          doubles: [1],
          indexes: ['error'],
        });
      }
    } catch (e) { console.error('perf writeDataPoint failed', e); }
  }
  return done();
}

// ---------------------------------------------------------------------------
// Support page form submission (public)
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} nonce
 * @param {ExecutionContext} ctx
 */
export async function handleSupportRequest(request, env, nonce, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  // Toda resposta de erro precisa de um token novo (senão a correção esbarra
  // num token já gasto), pré-envelhecido para não bater no piso de idade
  // quando o visitante corrige e reenvia rápido — ver mintFormToken().
  /**
   * @param {boolean} ok
   * @param {string} [error]
   * @param {{ name?: string, email?: string, message?: string }} [values]
   * @param {number} [status]
   */
  const page = async (ok, error = '', values = {}, status = 200) =>
    html(
      supportHTML(ok, error, values, nonce, await mintFormToken(env, 'suporte', { preAged: !ok })),
      status,
      nonce
    );

  const allowed = await checkRateLimit(env, ip, 'support', FORM_LIMIT_PER_HOUR, 3600);
  if (!allowed) {
    return page(false, 'Muitas mensagens enviadas. Tente mais tarde.', {}, 429);
  }

  let name, email, message, tsToken, consent, honeypot, formToken;
  const ct = request.headers.get('Content-Type') || '';
  if (ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')) {
    const fd = await lerFormulario(request, CORPO_FORMULARIO_MAX).catch(() => null);
    if (!fd) return page(false, 'Erro ao processar formulário.', {}, 400);
    name = String(fd.get('name') || '').trim().slice(0, 120);
    email = String(fd.get('email') || '').trim().slice(0, 200);
    message = String(fd.get('message') || '').trim().slice(0, 2000);
    tsToken = String(fd.get('cf-turnstile-response') || '');
    consent = String(fd.get('consent') || '');
    honeypot = String(fd.get(HONEYPOT_FIELD) || '');
    formToken = String(fd.get('form_token') || '');
  } else {
    const body = await readJsonBody(request);
    if (!body) return jsonErr('JSON inválido.', 400);
    name = String(body.name || '').trim().slice(0, 120);
    email = String(body.email || '').trim().slice(0, 200);
    message = String(body.message || '').trim().slice(0, 2000);
    tsToken = String(body['cf-turnstile-response'] || '');
    consent = String(body.consent || '');
    honeypot = String(body[HONEYPOT_FIELD] || '');
    formToken = String(body.form_token || '');
  }

  // Echo the submitted values back on every validation failure so a stumble
  // (e.g. a Turnstile hiccup) never makes the visitor retype their message.
  const values = { name, email, message };

  // Bot que preencheu a isca: mostra a tela de sucesso e não envia nada. Dizer
  // "deu errado" só ajudaria a calibrar o bot.
  if (honeypotTripped(honeypot)) return page(true);

  const formSecret = signingSecret(env);
  if (formSecret) {
    const t = await verifyToken(formSecret, formToken, {
      purpose: 'form',
      scope: 'suporte',
      ttlSecs: FORM_TOKEN_TTL_SECS,
      minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    if (!t.ok) {
      // 'too-fast' é quase sempre automação, mas um humano com autofill muito
      // rápido cairia aqui também — daí a mensagem pedir só para reenviar.
      const msg = t.reason === 'too-fast'
        ? 'Envio rápido demais. Tente novamente.'
        : 'O formulário expirou. Recarregue a página e envie novamente.';
      return page(false, msg, values, 403);
    }
  }

  const tsOk = await verifyTurnstile(tsToken, env);
  if (!tsOk) return page(false, 'Verificação de segurança falhou. Recarregue a página e tente novamente.', values, 403);

  if (consent !== '1') {
    return page(false, 'É necessário concordar com a política de privacidade.', values, 400);
  }

  if (!message) {
    return page(false, 'A mensagem não pode estar vazia.', values, 400);
  }

  if (email && !EMAIL_RE.test(email)) {
    return page(false, 'E-mail inválido.', values, 400);
  }

  // Supressão de repetição: o Turnstile barra robô, não a pessoa que aperta
  // enviar 5x com a mesma mensagem. Chave é hash da mensagem por IP; resposta
  // é a tela de sucesso, pois o pedido já chegou da primeira vez.
  const dupKey = `support-dup:${ip}:${await shortHash(message)}`;
  // A supressão é conforto, não controle: com o KV fora, deixar passar custa
  // no máximo um e-mail repetido; propagar a falha custava a MENSAGEM — o
  // e-mail abaixo não depende do KV, e era um 500 que a jogava fora.
  let repetida = false;
  try {
    repetida = !!(await env.FOTOS.get(dupKey));
  } catch (e) {
    noteKvFailure('leitura', e, 'supressão de repetição do formulário de suporte');
  }
  if (repetida) return page(true);

  // Marca de dedupe só é gravada DEPOIS do envio dar certo — senão uma falha
  // do Resend faria o dedupe engolir o reenvio de uma mensagem nunca entregue.
  let sent = false;
  // O que foi LANÇADO, não uma mensagem: `catch` entrega `unknown`, e
  // noteDegraded/sendErrorAlert abaixo querem o erro inteiro.
  /** @type {unknown} */
  let falha = null;
  try {
    sent = await sendSupportEmail(env, { name, email, message });
  } catch (e) {
    falha = e;
  }
  if (sent) {
    await env.FOTOS.put(dupKey, '1', { expirationTtl: 3600 })
      .catch(e => noteKvFailure('escrita', e, 'supressão de repetição do formulário de suporte'));
  }

  if (!sent) {
    // Diferente do pedido de remoção, a mensagem de suporte não fica gravada
    // em lugar nenhum — um envio que falha é uma mensagem perdida de vez, daí
    // não mentir com a tela de sucesso.
    noteDegraded(
      'mensagem de suporte não enviada',
      'o Resend recusou o envio; o formulário de /suporte não está entregando mensagem nenhuma',
      falha,
    );
    ctx?.waitUntil(sendErrorAlert(env, falha || new Error('sendSupportEmail returned false'),
      { path: 'POST /suporte (send)' }).catch(() => {}));
    return page(
      false,
      'Não conseguimos enviar sua mensagem agora. Tente novamente em alguns minutos ou escreva direto para suporte@lucafchala.com.',
      values,
      503,
    );
  }

  return page(true);
}

// Hash curto para chaves de KV (dedupe). Não é segredo, só precisa espalhar bem.
/**
 * @param {string} text
 */
async function shortHash(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf).slice(0, 8)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// API: Change password
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleChangePassword(request, env, ctx) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  // A senha ATUAL (v5.2.3; OWASP ASVS 5.0, V6.2.3). Sem ela, um cookie de
  // sessão roubado (válido por até 24 h) bastava para trocar a senha, e a
  // troca derruba as outras sessões: o ladrão ficava com o painel e o dono,
  // fora dele. Os mesmos limites e o mesmo alerta de força bruta do login.
  const atual = typeof body.atual === 'string' ? body.atual : '';
  if (!atual) return jsonErr('Digite a senha atual.', 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await tentativaDeSenhaPermitida(env, ip)) return jsonErr('Muitas tentativas. Espere alguns minutos e tente de novo.', 429);
  let stored;
  try {
    stored = await getAdminHash(env);
  } catch (e) {
    noteKvFailure('leitura', e, 'troca de senha do painel');
    return jsonErr('A senha não foi trocada: o banco de dados do site não respondeu. A senha antiga continua valendo — tente de novo em alguns minutos.', 503);
  }
  if (!stored || !await verifyPassword(atual, stored)) {
    ctx?.waitUntil(noteFailedLogin(env, request, ip).catch(() => {}));
    // 403, não 401: o painel trata 401 como "sessão vencida" e manda ao login.
    return jsonErr('A senha atual não confere.', 403);
  }

  const { password } = body;
  // O painel dá acesso a dados pessoais (consentimento, pedidos de remoção
  // com e-mail/telefone), então a credencial precisa aguentar ataque offline
  // se o hash vazar. Ver validatePassword() para o raciocínio de cada regra.
  const check = validatePassword(password);
  if (!check.ok) return jsonErr(check.error, 400);

  const hash = await hashPassword(password);
  try {
    await env.FOTOS.put('admin_password', hash);
  } catch (e) {
    // Com o KV recusando a gravação (cota diária esgotada é o caso real), isto
    // virava o 500 genérico do roteador — logo na troca de senha, a reação
    // padrão a "acho que invadiram". A resposta diz o que aconteceu e o que
    // continua valendo, e a varredura de sessões abaixo não roda: sem senha
    // nova, derrubar as outras sessões só deslogaria o próprio dono.
    noteKvFailure('escrita', e, 'troca de senha do painel');
    return jsonErr('A senha não foi trocada: o banco de dados do site não respondeu. A senha antiga continua valendo — tente de novo em alguns minutos.', 503);
  }

  // Trocar senha é reação padrão a "acho que invadiram". Sem esta varredura o
  // cookie roubado continuaria válido por até 24h. A sessão de quem está
  // trocando é preservada; o resto é revogado — pela MESMA função do "Sair dos
  // outros aparelhos", que além de apagar os registros grava o marcador de
  // revogação: só apagar deixava o cookie roubado valer por até 60 s noutro
  // local e, se a renovação do lastSeen caísse nessa janela, ressuscitava a
  // sessão por mais 24 h. Best-effort: falha aqui não desfaz a troca de senha,
  // que já valeu.
  try {
    // Mesmo leitor do `verifySession`: a sessão preservada tem de ser a que
    // está fazendo a troca. Com o padrão antigo, um cookie legado plantado
    // fazia a varredura poupar o token do vizinho e apagar o do próprio admin,
    // deslogando quem acabou de trocar a senha. Ver utils.js.
    const currentToken = sessionTokenFromRequest(request);
    if (currentToken) await encerraOutrasSessoes(env, currentToken);
  } catch (e) {
    // Se a revogação falha, sessões antigas podem continuar abrindo o painel
    // por até 24h enquanto o admin acha que fechou a porta — precisa
    // aparecer, não só um console.error. (A varredura rejeita no 1º delete que
    // falhar, então pode ter sido parcial; o marcador, gravado antes, já vale
    // se foi ele que passou.)
    noteDegraded(
      'troca de senha não encerrou as outras sessões',
      'o KV recusou gravar o marcador de revogação ou apagar os registros; a senha nova já vale, mas sessões antigas podem seguir abertas até expirarem',
      e,
    );
    ctx?.waitUntil(sendErrorAlert(env, e, { path: 'PUT /api/settings/password (session sweep)' }).catch(() => {}));
  }

  return jsonOk({ ok: true });
}

// ---------------------------------------------------------------------------
// API: Sair dos outros aparelhos
// ---------------------------------------------------------------------------
// Encerra o painel em todos os aparelhos menos o de quem pede — o que se faz
// ao perder o celular ou esquecer o painel aberto num computador alheio, sem
// precisar trocar a senha. A implementação é `encerraOutrasSessoes` (utils.js),
// a mesma da troca de senha; ver lá o marcador de revogação.
//
// POST sem corpo: admin-only (checkAuth) e atrás do portão de origem do
// roteador, que vale para todo método que escreve. Custo: 1 put + 1 list + 1
// delete por sessão encerrada (cota de escrita do KV: 1000/dia).
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRevokeOtherSessions(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  // checkAuth acabou de aceitar um token, então ele existe; o teste é só para o
  // tipo — e para nunca varrer "todas menos null".
  const token = sessionTokenFromRequest(request);
  if (!token) return jsonErr('Não autorizado.', 401);

  let encerradas;
  try {
    encerradas = await encerraOutrasSessoes(env, token);
  } catch (e) {
    // Sem o 500 genérico (e o e-mail de "erro no site"): a causa realista é o
    // KV recusando escrita, e o painel só precisa dizer isso. A varredura pode
    // ter sido parcial — repetir é seguro, e o marcador (gravado antes) já vale
    // se foi ele que passou.
    noteKvFailure('escrita', e, 'encerrar as outras sessões do painel');
    return jsonErr('Não deu para encerrar as outras sessões: o banco de dados do site não respondeu. Tente de novo em alguns minutos.', 503);
  }
  return jsonOk({ ok: true, encerradas });
}

// ---------------------------------------------------------------------------
// API: Removal request (public)
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRemovalRequest(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const allowed = await checkRateLimit(env, ip, 'removal', FORM_LIMIT_PER_HOUR, 3600);
  if (!allowed) return jsonErr('Recebemos muitas solicitações deste endereço agora. Tente de novo mais tarde ou escreva para privacidade@lucafchala.com.', 429);

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  // Honeypot antes de qualquer trabalho caro: se o campo isca veio preenchido,
  // é bot, e a resposta é um 200 comum de propósito — um 4xx aqui só ensinaria
  // ao autor do bot que existe um campo a evitar.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true });

  // Token de formulário: prova que este POST veio de um /<slug> que nós
  // renderizamos, e não de um script batendo direto no endpoint. O piso de
  // idade (3 s) derruba automação que preenche e envia instantaneamente.
  const formSecret = signingSecret(env);
  if (formSecret) {
    // `form_token` (com underline) é o nome que o cliente envia (src/ui/event.js).
    const t = await verifyToken(formSecret, String(body.form_token || ''), {
      purpose: 'form',
      scope: 'remocao',
      ttlSecs: FORM_TOKEN_TTL_SECS,
      minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    if (!t.ok) {
      return t.reason === 'expired'
        ? jsonErr('O formulário expirou. Recarregue a página e envie novamente.', 410)
        : jsonErr('Não foi possível validar o envio. Recarregue a página e tente novamente.', 403);
    }
  }

  const tsOk = await verifyTurnstile(body.turnstileToken, env);
  if (!tsOk) return jsonErr('Verificação de segurança falhou. Recarregue e tente novamente.', 403);

  if (body.consent !== true) return jsonErr('É necessário concordar com a política de privacidade.', 400);

  const { eventSlug, method, value, email, phone, message, fileName, fileBase64 } = body;
  if (!eventSlug || !method) return jsonErr('Dados incompletos.', 400);
  // `validateSlug`, não `.slice()`: sem teto, um eventSlug de megabytes ia cru
  // para o registro gravado em `removal_requests` e podia inflar o valor de
  // KV (teto 25MB) até a escrita falhar e derrubar a lista inteira.
  if (!validateSlug(eventSlug)) return jsonErr('Projeto inválido.', 400);
  if (!['number', 'url', 'upload'].includes(method)) return jsonErr('Método inválido.', 400);
  if (method !== 'upload' && (!value || !String(value).trim())) return jsonErr('Identificação obrigatória.', 400);
  if (method === 'upload' && !fileBase64) return jsonErr('Arquivo obrigatório.', 400);
  if (method === 'upload' && fileBase64) {
    // base64 overhead ≈ 4/3; 2 MB raw → ≈ 2.73 MB base64 string
    if (typeof fileBase64 !== 'string' || fileBase64.length > 2_900_000) {
      return jsonErr('Arquivo muito grande (máx. 2 MB).', 413);
    }
    // Confirm it's actually an image (magic bytes), not an arbitrary blob.
    if (!isLikelyImage(fileBase64)) {
      return jsonErr('Envie uma imagem válida (JPEG, PNG, WebP, HEIC, AVIF ou GIF).', 415);
    }
  }

  // Metadados fora antes de virar anexo de e-mail (GPS de onde a foto foi
  // tirada, que não precisamos para atender ao pedido). O portão é a própria
  // capacidade de limpar, não uma segunda lista de formatos aceitos: se
  // `stripped` voltar falso por qualquer motivo — formato desconhecido, arquivo
  // fora do padrão, ou uma assinatura de metadado que sobreviveu à limpeza — a
  // foto simplesmente não vai, em vez de manter duas listas sincronizadas.
  /** @type {Record<string, any>|null} */
  let photoMeta = null;
  let cleanFileBase64 = fileBase64;
  if (method === 'upload' && fileBase64) {
    const stripped = stripImageMetadata(fileBase64);
    if (!stripped.stripped) {
      // Duas causas, conselhos opostos: formato que não sabemos limpar
      // (converter resolve) vs. formato suportado mas arquivo fora do padrão
      // (o parser aborta ao primeiro byte errado em vez de arriscar corromper).
      const sabemosLimpar = ['jpeg', 'png', 'webp', 'heic', 'avif', 'gif'].includes(stripped.format);
      return jsonErr(
        sabemosLimpar
          ? `Este arquivo ${stripped.format.toUpperCase()} tem uma estrutura fora do padrão e não ` +
            'consegui apagar os metadados dele com segurança — e não envio foto sem apagá-los, ' +
            'porque costumam incluir a localização por GPS. Abra a foto, salve/exporte de novo ' +
            '(ou tire um print dela) e envie o novo arquivo. Ou identifique a foto pelo ' +
            'número/link, sem anexo.'
          : 'Não consigo apagar os metadados deste arquivo, e não envio foto sem apagá-los — eles ' +
            'costumam incluir a localização por GPS de onde ela foi tirada. Converta para JPEG, ' +
            'PNG ou WebP e envie de novo. Ou identifique a foto pelo número/link, sem anexo.',
        415
      );
    }
    cleanFileBase64 = stripped.base64;
    photoMeta = { stripped: stripped.stripped, format: stripped.format };
  }

  const emailTrimmed = String(email || '').trim().toLowerCase();
  if (!emailTrimmed || !EMAIL_RE.test(emailTrimmed)) {
    return jsonErr('E-mail inválido.', 400);
  }
  const phoneTrimmed = String(phone || '').trim();
  const phoneDigits = phoneTrimmed.replace(/\D/g, '');
  if (!phoneTrimmed || phoneDigits.length < 10 || phoneDigits.length > 13) {
    return jsonErr('Número de telefone inválido (inclua o DDD).', 400);
  }

  // O título do projeto é enfeite no registro: quem identifica o evento é o
  // `eventSlug`, já validado acima, e `eventTitle` cai nele quando não há
  // título. `getEvents` propaga a falha de leitura quando o KV cai sem cópia
  // no isolate nem na Cache API — e propagar AQUI derrubaria o pedido inteiro
  // por causa de um campo cosmético.
  let event = null;
  try {
    event = (await getEvents(env)).find(e => e.slug === eventSlug) || null;
  } catch {
    noteDegraded(
      'pedido de remoção sem título do projeto',
      'a lista de projetos não pôde ser lida; o registro ficou com o slug'
    );
  }

  const req = {
    id:         generateId(),
    eventSlug,
    eventTitle: event?.title || eventSlug,
    method,
    value:      method !== 'upload' ? String(value || '').slice(0, 500) : null,
    email:      emailTrimmed.slice(0, 200),
    phone:      phoneTrimmed.slice(0, 50),
    message:    String(message || '').slice(0, 1000),
    fileName:   method === 'upload' ? String(fileName || 'foto').slice(0, 200) : null,
    fileBase64: method === 'upload' ? cleanFileBase64 : null,
    resolved:   false,
    createdAt:  new Date().toISOString(),
  };

  // Hold a reference to the new record: the MAX_REQUESTS trim below reorders the
  // array, so we can't rely on it staying last. The trim always keeps it (it's
  // unresolved), and writing email statuses onto this reference persists because
  // the same object is still inside `requests` when re-serialized.
  // O binário nunca é gravado em KV — só viaja no e-mail. `photoMeta` guarda o
  // resultado da limpeza para que, ao revisar o pedido, dê para saber se a foto
  // chegou sem metadado ou se o formato não permitiu tratar.
  // `emailStatus`/`confirmEmailStatus` são preenchidos DEPOIS, pelos dois
  // envios abaixo, e ficam gravados no registro para o painel mostrar por que
  // um pedido não gerou aviso. Declarados aqui porque a forma inferida do
  // literal não os inclui — e sem isso a checagem de tipos não enxerga campos
  // que o painel lê.
  /** @type {Record<string, any> & { emailStatus?: string, confirmEmailStatus?: string|null }} */
  const newReq = { ...req, fileBase64: null, photoMeta };

  const resultado = await registraPedidoPublico(env, req, newReq);
  if (resultado === 'gravado') return jsonOk({ ok: true });
  // KV fora: o e-mail é o único registro que existe deste pedido. Se ele saiu,
  // o pedido chegou a quem tem de agir e o titular recebeu confirmação — o
  // resultado que interessa aconteceu, e um erro aqui só levaria a pessoa a
  // reenviar tudo de novo. `stored: false` não muda nada no cliente; existe
  // para o diagnóstico saber que este pedido não passou pelo painel.
  if (resultado === 'so-email') return jsonOk({ ok: true, stored: false });
  return jsonErr(MSG_PEDIDO_NAO_REGISTRADO, 503);
}

// Nem KV nem e-mail: aqui o pedido realmente não existe em lugar nenhum, e
// fingir sucesso seria o pior desfecho possível — a pessoa iria embora
// achando que exerceu um direito que ninguém registrou. 503, e o caminho que
// não depende de nada nosso.
const MSG_PEDIDO_NAO_REGISTRADO =
  'Não consegui registrar seu pedido agora — é uma falha temporária do sistema, não do que você preencheu. ' +
  'Tente de novo em alguns minutos ou escreva direto para privacidade@lucafchala.com; ' +
  'o prazo de resposta conta a partir do seu e-mail.';

/**
 * O miolo comum dos dois caminhos públicos de pedido de remoção (o formulário
 * do projeto e o "Pedir remoção" da galeria): grava o registro, avisa o dono e
 * confirma ao titular por e-mail, e carimba o status dos envios no registro.
 * Nunca lança: cada falha vira degradação registrada e o resultado diz o que
 * sobrou de registro do pedido.
 *  - 'gravado':  está no painel (e o e-mail seguiu o caminho dele);
 *  - 'so-email': o KV recusou, mas o aviso ao dono saiu — o e-mail é o registro;
 *  - 'perdido':  nem KV nem e-mail — o chamador responde 503.
 * @param {Env} env
 * @param {Pedido} req o pedido com o binário (só o e-mail o leva)
 * @param {Record<string, any> & { emailStatus?: string, confirmEmailStatus?: string|null }} newReq o que vai para o KV
 * @returns {Promise<'gravado' | 'so-email' | 'perdido'>}
 */
async function registraPedidoPublico(env, req, newReq, { semPainel = false } = {}) {
  // Store request (without binary file).
  //
  // A PARTIR DAQUI O PEDIDO É VÁLIDO E O TITULAR JÁ FEZ A PARTE DELE. Ele é
  // registrado por duas vias independentes: o KV, que alimenta o painel, e o
  // e-mail, que é o que faz alguém agir dentro do prazo. Só a primeira depende
  // do KV — e uma queda de KV mandava para o `catch` do roteador, que devolve a
  // página 500 genérica: o pedido sumia, sem aviso a ninguém, e quem exercia um
  // direito da LGPD via "algo deu errado" e nada mais. Perder pedido de titular
  // por indisponibilidade de banco é negar o direito por motivo nosso.
  //
  // `gravado === false` daqui para baixo quer dizer "não está gravado": o
  // e-mail passa a ser o único registro, e a resposta ao titular diz a verdade
  // sobre isso em vez de fingir 500 ou fingir sucesso.
  //
  // Uma chave só deste pedido (#198, src/pedidos.js): gravar não lê nem
  // regrava a lista, então dois pedidos ao mesmo tempo não se apagam. A poda
  // dos resolvidos antigos fica com o cron — antes ela vinha de carona aqui
  // porque a lista inteira era regravada de qualquer jeito.
  let gravado = false;
  let gravadoEm = 0;
  try {
    // `semPainel` (item 1g): passado o teto "normal" do IP (Wi-Fi de evento com
    // centenas de pessoas atrás de um endereço), o pedido segue SÓ por e-mail —
    // sem escrita de KV, que é a cota escassa da conta.
    if (!semPainel) {
      await gravaPedido(env, newReq);
      gravado = true;
      gravadoEm = Date.now();
    }
  } catch (err) {
    noteDegraded(
      'pedido de remoção não gravado no painel',
      'o KV recusou a leitura ou a escrita. O pedido segue só por e-mail e NÃO aparece no painel',
      err
    );
  }

  // Send notification to admin.
  //
  // O AVISO é o que faz alguém agir dentro do prazo, e um pedido de remoção é
  // exercício de direito do titular, com relógio correndo. Falhar aqui deixava
  // o pedido parado no painel esperando que o dono resolvesse abrir a tela por
  // conta própria. Vai para o registro de degradações, que o healthz publica e
  // o painel de status transforma em alerta.
  //
  // Os dois envios não dependem um do outro — vão em paralelo, e o aviso ao
  // dono não espera a confirmação ao titular para sair.
  const [adminMail, confirmMail] = await Promise.allSettled([
    sendRemovalEmail(env, req),
    sendConfirmationEmail(env, req),
  ]);

  if (adminMail.status === 'fulfilled') {
    const sent = adminMail.value;
    newReq.emailStatus = sent ? 'sent' : 'skipped: RESEND_API_KEY não configurada';
    if (!sent) {
      noteDegraded(
        'pedido de remoção sem aviso por e-mail',
        gravado
          ? 'RESEND_API_KEY não configurada. O pedido está salvo no painel, mas ninguém foi avisado'
          : 'RESEND_API_KEY não configurada E o KV recusou a gravação. O pedido NÃO tem registro nenhum'
      );
    }
  } else {
    // Detalhe do erro fica só no registro (que o painel lê), não no log
    // compartilhado — a mensagem da Resend pode carregar dado pessoal do
    // titular (nome, e-mail, telefone).
    newReq.emailStatus = 'error: ' + errMessage(adminMail.reason).slice(0, 200);
    noteDegraded(
      'pedido de remoção sem aviso por e-mail',
      gravado
        ? 'o envio falhou. O pedido está salvo no painel, com o motivo no campo emailStatus'
        : 'o envio falhou E o KV recusou a gravação. O pedido NÃO tem registro nenhum'
    );
  }

  newReq.confirmEmailStatus = confirmMail.status === 'fulfilled'
    ? (confirmMail.value ? 'sent' : null)
    : 'error: ' + errMessage(confirmMail.reason).slice(0, 200);

  // Segunda gravação: só para carimbar o status dos dois envios no registro.
  // Se ela falhar, o pedido em si continua gravado pela primeira — o que se
  // perde é a explicação de por que um pedido não gerou aviso, e isso não vale
  // um erro na cara de quem pediu a remoção.
  //
  // É a MESMA chave da primeira, e o KV recusa (429) a segunda escrita dentro
  // de um segundo — os e-mails costumam voltar antes disso. `regravaPedido`
  // espera o resto da janela: a resposta demora até ~1 s a mais, e em troca o
  // "enviado" que a pessoa vê vale também para o registro do painel.
  if (gravado) {
    try {
      await regravaPedido(env, newReq, gravadoEm);
    } catch (err) {
      noteDegraded(
        'status de e-mail do pedido de remoção não gravado',
        'o pedido está salvo, mas sem o campo que diz se o aviso saiu',
        err
      );
    }
  }

  if (gravado) return 'gravado';
  return newReq.emailStatus === 'sent' ? 'so-email' : 'perdido';
}

// Cap stored removal requests: keep every unresolved request, plus the most
// recent resolved ones up to `max`. Mutates `requests` in place (and returns
// it). Unresolved records are always retained — the email-status write in
// handleRemovalRequest relies on the freshly-pushed request surviving this.
/**
 * @param {Record<string, any>[]} requests
 * @param {number} max
 */
export function trimRequests(requests, max) {
  if (requests.length <= max) return requests;

  // `max` é teto de verdade, não só para os resolvidos: um restore de backup
  // grande (sanitizeRestoredRequest marca tudo como `resolved: false`) podia
  // estourar o limite de 25MB do valor de KV mesmo com só não-resolvidos.
  // Prioridade continua sendo dos não-resolvidos; se nem eles couberem, os
  // mais antigos caem também.
  //
  // Comparador compartilhado com a listagem do painel: duas ordenações do
  // mesmo dado divergiam no registro sem `createdAt` — aqui virava a string
  // "undefined" (que ordena entre 'u' e 'v'), lá lançava.
  const unresolved = requests.filter(r => !r.resolved).sort(porCriacaoDesc);
  const resolved = requests.filter(/** @param {Record<string, any>} r */ r => r.resolved).sort(porCriacaoDesc);

  requests.splice(0, requests.length, ...[...unresolved, ...resolved].slice(0, max));
  return requests;
}

// Ordenação por data de criação, mais novo primeiro, à prova de registro sem
// `createdAt`. `sanitizeRestoredRequest()` só copia o campo quando ele vem como
// string, então um backup sem ele produz um registro válido e sem data — e o
// `b.createdAt.localeCompare(...)` que estava aqui lançava TypeError, derrubando
// a listagem inteira do painel por causa de UM registro. Sem data ordena por
// último, que é onde um registro de origem duvidosa deve mesmo ficar.
/**
 * @param {Pedido} a
 * @param {Pedido} b
 */
function porCriacaoDesc(a, b) {
  return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
}

// Cron diário: primeiro termina a migração do array antigo para uma chave por
// pedido (#198 — ver src/pedidos.js), depois apaga os RESOLVIDOS há mais que o
// prazo de retenção. Pendente nunca sai. Devolve true se algo foi apagado ou
// migrado. Falha do KV sobe: o cron registra e alerta (scheduled()).
//
// A poda roda mesmo que a migração falhe: são chaves diferentes, e um dia de
// migração recusada (cota de escrita, KV fora) não pode virar um dia sem o
// prazo de retenção cumprido. O erro da migração sobe depois da poda.
/**
 * @param {Env} env
 */
export async function pruneResolvedRemovalRequests(env) {
  let migrados = 0;
  /** @type {unknown} */
  let erroDaMigracao = null;
  try {
    ({ migrados } = await migraLegado(env));
  } catch (e) {
    erroDaMigracao = e;
  }
  const apagados = await podaResolvidos(env, Date.now() - REMOVAL_RETENTION_DAYS * 86400_000);
  if (erroDaMigracao) throw erroDaMigracao;
  return migrados > 0 || apagados > 0;
}

/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleGetRemovalRequests(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const requests = await listaPedidos(env);
  return jsonOk(requests.sort(porCriacaoDesc));
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} id
 * @param {ExecutionContext} [ctx]
 */
async function handleResolveRequest(request, env, id, ctx) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  // Só o registro deste pedido (#198): resolver não regrava a lista e não
  // apaga um pedido que chegou enquanto o e-mail saía.
  const req = await lePedido(env, id);
  if (!req) return jsonErr('Solicitação não encontrada.', 404);

  // Já resolvida: devolve o que está gravado, sem reenviar o e-mail. Resolver
  // de novo (retry depois de erro de rede, duas abas do painel) mandava outro
  // "Solicitação atendida" para a pessoa a cada vez.
  if (req.resolved) return jsonOk(req);

  // Pedido da galeria: o corpo traz o que fazer com a foto.
  //  - 'removida': a foto sai da galeria (fica oculta); avisa quem pediu e o autor.
  //  - 'mantida_na_galeria': a foto fica (ou volta) à galeria; avisa quem pediu e o autor.
  //  - 'mantida' / 'devolvida': os nomes do fluxo antigo (o pedido escondia a
  //    foto na hora); seguem aceitos para pedidos abertos antes de 3.1.0.
  // Sem corpo, resolve como sempre (o painel antigo, os testes).
  const corpo = await readJsonBody(request);
  const desfecho = req.origem === 'galeria' && corpo && DESFECHOS_DA_FOTO.includes(corpo.desfecho)
    ? /** @type {Desfecho} */ (corpo.desfecho)
    : null;
  if (desfecho) {
    try {
      const aplicado = await aplicaDesfechoDaFoto(env, req, desfecho);
      if (!aplicado) {
        return jsonErr(`A foto não pôde ser ocultada: o projeto já tem ${GALERIA_MAX_OCULTAS} fotos ocultas (o teto). Devolva alguma à galeria e tente de novo.`, 409);
      }
    } catch (e) {
      noteKvFailure('escrita', e, 'decisão sobre a foto de um pedido da galeria');
      return jsonErr('A foto não foi atualizada: o banco de dados do site não respondeu. O pedido continua aberto — tente de novo em alguns minutos.', 503);
    }
  }

  // O autor da foto, se tem e-mail nos créditos, sabe o desfecho (depois que
  // a foto foi de fato atualizada; o envio é de fundo e não pode falhar a ação).
  if (desfecho && req.fotoId) {
    const ev = (await getEvents(env)).find(e => e.slug === req.eventSlug);
    if (ev) ctx?.waitUntil(avisaAutor(env, ev, { fotoId: req.fotoId, tipo: desfecho, capitulo: typeof req.capSlug === 'string' ? req.capSlug : '', capituloNome: typeof req.capitulo === 'string' ? req.capitulo : '' }));
  }

  // E-mail a quem pediu. 'removida': o de sempre ("atendida"). 'mantida_na_galeria':
  // o aviso de que o pedido foi analisado e a foto fica. Os nomes antigos
  // seguem como eram: 'mantida' manda "atendida", 'devolvida' não manda nada
  // (seria falso dizer "removida").
  let resolvedEmailStatus;
  if (desfecho === 'devolvida') {
    resolvedEmailStatus = null;
  } else {
    try {
      const sent = desfecho === 'mantida_na_galeria' ? await sendMantidaEmail(env, req) : await sendResolvedEmail(env, req);
      resolvedEmailStatus = sent ? 'sent' : null;
    } catch (err) {
      resolvedEmailStatus = 'error: ' + errMessage(err).slice(0, 200);
    }
  }

  const resolvido = {
    ...req,
    resolved: true,
    resolvedAt: new Date().toISOString(),
    resolvedEmailStatus,
    ...(desfecho ? { desfecho } : {}),
  };
  // Uma gravação só, depois do e-mail: o status dele mora no mesmo registro, e
  // o KV recusa uma segunda escrita na mesma chave dentro de um segundo — gravar
  // antes e atualizar depois falharia justamente em produção.
  try {
    await gravaPedido(env, resolvido);
  } catch (e) {
    // Era o 500 genérico. O dono precisa saber se o e-mail já saiu: resolver de
    // novo às cegas mandaria um segundo aviso à pessoa.
    noteKvFailure('escrita', e, 'resolução de pedido de remoção');
    const email = resolvedEmailStatus === 'sent'
      ? 'O e-mail de confirmação JÁ foi enviado — resolver de novo manda outro.'
      : 'Nenhum e-mail de confirmação foi enviado.';
    return jsonErr(`O pedido não foi marcado como resolvido: o banco de dados do site não respondeu. ${email} Tente de novo em alguns minutos.`, 503);
  }
  return jsonOk(resolvido);
}

/**
 * @typedef {'removida' | 'mantida_na_galeria' | 'mantida' | 'devolvida'} Desfecho
 */
const DESFECHOS_DA_FOTO = ['removida', 'mantida_na_galeria', 'mantida', 'devolvida'];

/**
 * O que o dono decidiu sobre a foto de um pedido da galeria.
 *  - 'removida' (e o antigo 'mantida'): a foto termina OCULTA (sai da galeria).
 *  - 'mantida_na_galeria' (e o antigo 'devolvida'): a foto termina VISÍVEL: sai
 *    de `fotosOcultas`.
 * Nos dois casos a foto deixa `ocultasPendentes` (campo só de pedidos abertos
 * antes de 3.1.0; o fluxo novo não o preenche). Uma escrita do evento, e só se
 * algo mudou. Devolve false só quando a foto TERIA de ser ocultada e o projeto
 * já está no teto de fotos ocultas — nesse caso nada é gravado.
 * @param {Env} env
 * @param {Pedido} req
 * @param {Desfecho} desfecho
 * @returns {Promise<boolean>}
 */
async function aplicaDesfechoDaFoto(env, req, desfecho) {
  const foto = typeof req.fotoId === 'string' ? req.fotoId : '';
  if (!foto || !idDriveValido(foto)) return true;
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === req.eventSlug);
  if (idx === -1) return true;
  const ocultasAntes = normalizaOcultas(events[idx].fotosOcultas);
  let ocultas = ocultasAntes;
  if (desfecho === 'devolvida' || desfecho === 'mantida_na_galeria') ocultas = ocultasAntes.filter(id => id !== foto);
  else if (!ocultasAntes.includes(foto)) {
    if (ocultasAntes.length >= GALERIA_MAX_OCULTAS) return false;
    ocultas = [...ocultasAntes, foto];
  }
  const pendentesAntes = normalizaPendentes(events[idx].ocultasPendentes);
  const pendentes = normalizaPendentes(pendentesAntes.filter(p => p.id !== foto), ocultas);
  if (ocultas.length === ocultasAntes.length && pendentes.length === pendentesAntes.length) return true;
  events[idx] = { ...events[idx], fotosOcultas: ocultas, ocultasPendentes: pendentes, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  // "Remover da galeria": além de sair das páginas, as cópias da foto saem do R2.
  await apagaCopiasDasOcultadas(env, ocultasAntes, ocultas);
  return true;
}

// ---------------------------------------------------------------------------
// Health check
// ---------------------------------------------------------------------------
// The daily cron fires at 03:00 UTC. If the last heartbeat is older than one
// full day plus slack, the schedule is treated as silently dead.
const CRON_STALE_MS = 26 * 60 * 60 * 1000; // 26h — one daily run + 2h propagation slack

// ---------------------------------------------------------------------------
// Heartbeat de push para o Uptime Kuma
// ---------------------------------------------------------------------------
// URL vem de SEGREDO (`npx wrangler secret put KUMA_PUSH_URL`): ela embute o
// token do monitor, e este repo é público. Ausente, o heartbeat simplesmente
// não acontece — telemetria de terceiro não pode derrubar o site. Quem usava
// o valor antigo precisa ROTACIONAR o token, não só mover para cá (ele esteve
// legível no histórico do git).
//
// Trava de tempo em vez de push por requisição: cada push é uma subrequisição
// de saída (teto de 50/invocação no plano free — ver src/counters.js), e um
// monitor de disponibilidade não fica mais correto avisado mil vezes por
// minuto. Trava é estado de módulo (por isolate); múltiplos isolates batendo
// na mesma janela é inofensivo.
const KUMA_MIN_INTERVAL_MS = 60_000;
let _kumaLastPush = 0;

/**
 * @param {Env} env
 * @param {{ force?: boolean }} [opts] o cron ignora a trava: ele roda uma vez por dia
 */
async function pushToKuma(env, { force = false } = {}) {
  const url = (env.KUMA_PUSH_URL || '').trim();
  if (!url) return;

  const now = Date.now();
  if (!force && now - _kumaLastPush < KUMA_MIN_INTERVAL_MS) return;
  // Marcado ANTES do await: duas requisições concorrentes no mesmo isolate
  // entrariam as duas se a marca esperasse o fim do fetch.
  _kumaLastPush = now;

  try {
    const res = await fetch(`${url}?status=up&msg=OK`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) console.error(`Kuma push failed: ${res.status}`);
  } catch (e) {
    // Sem noteDegraded: indisponibilidade do Kuma (observador externo) não é
    // degradação deste site, e reportá-la geraria falso positivo no painel.
    console.error('Kuma push error:', errMessage(e));
  }
}

// Pure + unit-tested: is the cron heartbeat stale? A never-written beat
// (null/undefined) is NOT stale — a fresh deploy hasn't reached 03:00 yet, so we
// don't want the status dashboard to cry wolf for the first day. Only an
// existing-but-old beat counts as a real "the cron stopped" signal.
/**
 * @param {string|null|undefined} lastIso
 * @param {number} [now]
 */
export function cronStale(lastIso, now = Date.now()) {
  if (!lastIso) return false;
  const t = new Date(lastIso).getTime();
  if (!Number.isFinite(t)) return true; // present but unparseable → something wrote garbage
  return now - t > CRON_STALE_MS;
}

// Functional self-test over the already-loaded events array (zero extra KV
// reads) plus env booleans — catches things a hard 500 wouldn't (broken Drive
// link, unset form backend). Nominates one healthy event as `sample` for the
// dashboard to deep-probe.
const MAX_SELFTEST_PROBLEMS = 12;
// Quanto o healthz espera o Google antes de dizer "incerto" sobre o envio.
const HEALTHZ_ENVIO_PRAZO_MS = 4000;
/**
 * @param {Evento[]} events
 * @param {Partial<Env>} [env] parcial de propósito: a função existe para acusar binding que falta
 * @param {{label: string, detail?: string, agoSecs?: number}[]} [degradacoes]
 */
export function auditSite(events, env = {}, degradacoes = []) {
  const problems = [];
  const seen = new Set();
  let driveOk = 0, driveBad = 0, live = 0;
  /** @type {string|null} */
  let sample = null;

  for (const e of (Array.isArray(events) ? events : [])) {
    if (!e || typeof e !== 'object') continue;
    if (e.visible === false) continue; // hidden drafts aren't public — don't audit
    const slug = typeof e.slug === 'string' ? e.slug : '';
    const title = typeof e.title === 'string' ? e.title : '';
    if (!slug) { problems.push(`evento público sem slug${title ? ` ("${title}")` : ''}`); continue; }
    // Slug que o roteador nunca entrega a este projeto: reservado por uma
    // página do site (`sobre`) ou fora do formato (só chega por restore antigo
    // ou edição à mão no KV). O card aparece na galeria e leva a outro lugar.
    if (!validateSlug(slug)) problems.push(`slug inválido ou reservado: ${slug.slice(0, 60)} (a página do projeto não abre)`);
    if (seen.has(slug)) problems.push(`slug duplicado: ${slug} (rotas colidem)`); else seen.add(slug);
    if (!title) problems.push(`evento sem título: ${slug}`);
    if (e.status && !EVENT_STATUSES.includes(e.status)) problems.push(`status inválido em ${slug}: ${e.status}`);

    // A live (non-comingSoon) event shows a "baixar fotos" CTA, so its Drive
    // link MUST work. Missing or malformed = Drive access is broken for visitors.
    if (!e.comingSoon) {
      live++;
      const u = typeof e.driveUrl === 'string' ? e.driveUrl : '';
      let valid = /^https:\/\//i.test(u);
      if (valid) { try { new URL(u); } catch { valid = false; } }
      if (!u)            { driveBad++; problems.push(`link do Drive ausente: ${slug}`); }
      else if (!valid)   { driveBad++; problems.push(`link do Drive inválido: ${slug}`); }
      else               { driveOk++; if (!sample) sample = slug; }
    }
  }

  // Form backends (env bindings → zero KV). All three public forms (support,
  // removal, Drive consent) verify a Turnstile token server-side and fail
  // closed, so a missing secret silently breaks every submission.
  const forms = {
    turnstile: !!env.TURNSTILE_SECRET_KEY,
    resend: !!env.RESEND_API_KEY,
    adminEmail: !!env.ADMIN_EMAIL,
    // Mesma função que decide se a chave é usada de fato. Relatar por
    // `!!env.SIGNING_SECRET` seria uma segunda opinião sobre o mesmo fato, e a
    // divergência apareceria como painel verde sobre um segredo recusado.
    signing: signingSecretProblem(env) === null,
  };
  if (!forms.turnstile)  problems.push('Turnstile ausente — suporte/remoção/Drive recusam todos os envios');
  if (!forms.resend)     problems.push('Resend ausente — suporte/remoção não disparam e-mail');
  if (!forms.adminEmail) problems.push('ADMIN_EMAIL ausente — suporte/remoção sem destinatário');
  // Sem SIGNING_SECRET o site segue no ar como se estivesse protegido, então
  // precisa aparecer aqui. Mensagem cita o defeito exato (signingSecretProblem)
  // porque "ausente" e "criado vazio" pedem ações diferentes.
  if (!forms.signing) {
    problems.push(`SIGNING_SECRET ${signingSecretProblem(env)} — nonce do Drive e token dos formulários DESLIGADOS`);
  }

  // Degradações entram sem lista fixa: qualquer chamada a noteDegraded() em
  // qualquer parte do código aparece aqui sozinha, sem editar esta função.
  for (const d of (Array.isArray(degradacoes) ? degradacoes : [])) {
    problems.push(`${d.label} (há ${d.agoSecs}s)${d.detail ? ` — ${d.detail}` : ''}`);
  }

  const trimmed = problems.slice(0, MAX_SELFTEST_PROBLEMS);
  if (problems.length > MAX_SELFTEST_PROBLEMS) trimmed.push(`+${problems.length - MAX_SELFTEST_PROBLEMS} outro(s)`);

  return {
    ok: problems.length === 0,
    problems: trimmed,
    drive: { ok: driveOk, bad: driveBad, live },
    forms,
    sample, // a healthy live event slug for the dashboard to deep-probe (or null)
  };
}

// Qual versão do Worker respondeu, pelo binding de version metadata
// ([version_metadata] no wrangler.toml). O deploy publica cada versão com
// `--tag <sha curto do commit>`, então `tag` liga a resposta ao commit — e o
// painel de status marca "deploy às HH:MM" na linha do tempo, que é onde a
// causa mais comum de regressão aparece. Custo zero: o binding é um objeto
// em memória, sem I/O.
//
// Ausente (binding removido, runtime antigo) é `null` — "não sei", nunca uma
// versão inventada.
/**
 * @param {Env} env
 * @returns {{ id: string, tag: string|null, em: string|null } | null}
 */
function versaoImplantada(env) {
  const v = env.CF_VERSION_METADATA;
  if (!v || typeof v.id !== 'string' || !v.id) return null;
  return {
    id: v.id,
    tag: typeof v.tag === 'string' && v.tag ? v.tag : null,
    em: typeof v.timestamp === 'string' && v.timestamp ? v.timestamp : null,
  };
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleHealthz(request, env) {
  // Sem rate limit de propósito: este endpoint é sondado pelo monitor de
  // status em intervalo fixo, e o trabalho dele é limitado (leituras de KV e
  // um hash) e fica atrás da borda da Cloudflare. O motivo original era a cota
  // de escrita do KV, que o rate limit gastava quando morava lá; hoje ele é um
  // Durable Object, mas limitar o monitor continua sem proteger nada.
  //
  // O que o limita é a memória abaixo (#195): cada pedido fazia duas leituras
  // de KV sem cache, uma consulta ao D1 e um PBKDF2 de 100k. As leituras de KV
  // são 100k/dia para a conta inteira (dividida com o status), então ~50k
  // pedidos anônimos esgotavam a cota da qual a galeria depende. Com a medição
  // reaproveitada por HEALTHZ_MEMO_MS dentro do isolate, uma rajada custa uma
  // medição por isolate a cada 10 s — e o monitor (a cada 10 min) e o smoke
  // (isolate novo a cada deploy) nunca veem a diferença.
  const agora = Date.now();
  const memo = healthzMemo;
  if (memo && memo.env === env && agora - memo.em < HEALTHZ_MEMO_MS) {
    return healthzResposta(request, env, memo.medicao, 'hit');
  }
  const medicao = await medirSaude(env);
  // Só o que deu certo fica guardado. Uma resposta degradada é a que alguém
  // está olhando no meio de um incidente: ela é sempre medida de novo, e o
  // pedido seguinte ao conserto já vê o estado novo.
  healthzMemo = medicao.ok ? { env, em: agora, medicao } : null;
  return healthzResposta(request, env, medicao, 'miss');
}

// Memória do /api/healthz por isolate (#195). A chave inclui o `env`: um
// isolate atende um Worker só, mas a suíte chama o handler com envs
// diferentes no mesmo módulo, e uma medição não pode vazar de um para outro.
const HEALTHZ_MEMO_MS = 10_000;
/** @type {{ env: Env, em: number, medicao: Awaited<ReturnType<typeof medirSaude>> } | null} */
let healthzMemo = null;

/**
 * A parte cara do healthz — KV, D1, PBKDF2, cron e o self-test.
 * @param {Env} env
 */
async function medirSaude(env) {
  // KV é o binding do qual tudo depende; falha de leitura aqui é a única
  // condição que vira ok:false.
  let kv = false;
  /** @type {number|null} */
  let events = null;
  /** @type {any[]} */
  let eventsList = [];
  const kvT0 = Date.now();
  // `fresh: true`: nunca cai para a cópia de sobrevivência, então `kv` reflete
  // o estado real do binding, não estado compartilhado com outras requisições.
  try {
    eventsList = await getEvents(env, true);
    kv = true;
    events = Array.isArray(eventsList) ? eventsList.length : null;
  } catch {
    // KV unavailable — kv/events keep their pre-failure values, so ok flips false
  }
  const kvLatencyMs = Date.now() - kvT0;

  // D1 é opcional/best-effort: ausente ou fora do ar nunca falha o deploy,
  // só é reportado.
  let d1 = 'absent';
  /** @type {number|null} */
  let d1LatencyMs = null;
  if (env.CONSENT_DB) {
    const t0 = Date.now();
    try {
      await env.CONSENT_DB.prepare('SELECT 1').first();
      d1 = 'ok';
    } catch {
      d1 = 'down';
    }
    d1LatencyMs = Date.now() - t0;
  }

  // PBKDF2 roda como canário do orçamento de CPU do login, mas o tempo NÃO é
  // publicado: Workers congela Date.now() durante execução síncrona (mitigação
  // de ataque de temporização), e um hash de 100k iterações é CPU pura sem
  // I/O no meio — então antes/depois sempre mediria 0ms, um número inventado.
  // O sinal real é indireto: se o hash estourasse o orçamento de CPU, o
  // Workers mataria a requisição e esta rota responderia 5xx (coberto pelo
  // smoke test e pelo painel de status).
  await hashPassword('healthcheck');

  // Heartbeat do cron: segunda leitura de KV, detecta agenda diária morta em
  // silêncio.
  // `ageHours` só sai como número quando a marca é uma data legível: com um
  // valor ilegível em KV, `new Date(lixo).getTime()` é NaN, `Math.round(NaN)` é
  // NaN e o JSON.stringify da resposta o serializa como `null` — o mesmo que
  // "nunca rodou", que é a leitura oposta da verdadeira. `cronStale()` já trata
  // esse caso como stale; aqui o campo passa a dizer "não sei" de propósito.
  const cron = await env.FOTOS.get('cron:last').then(last => {
    const t = last ? new Date(last).getTime() : NaN;
    return {
      lastRunAt: last || null,
      ageHours: Number.isFinite(t) ? Math.round((Date.now() - t) / 3600000) : null,
      stale: cronStale(last),
    };
  }).catch(() => null);

  // Self-test funcional sobre o array de eventos já carregado (zero leitura
  // extra de KV): links de Drive quebrados, dados inválidos, backend de
  // formulário não configurado.
  // As degradações de TODOS os isolates (v3.11.0): as deste mais as guardadas
  // no Durable Object. Uma subrequisição; com o objeto fora, só as deste.
  const selftest = auditSite(eventsList, env, await degradacoesDeTodos(env));

  // O envio de fotos pelo site (v4.0.0, src/envio.js): a credencial do Google e
  // o espaço do Drive são as duas coisas que quebram em silêncio — a turma
  // veria "tente de novo" e o dono, nada. O painel de status lê `envio`; os
  // problemas entram no self-test, que é o que já vira alerta. Nunca derruba
  // `ok` (o site entrega foto sem o envio) e tem prazo curto: Google lento é
  // "incerto", não motivo para o healthz atrasar o smoke do deploy.
  /** @type {{ estado: 'desligado'|'ok'|'falha'|'incerto', livreGb: number|null }} */
  let envio = { estado: 'incerto', livreGb: null };
  try {
    const s = await Promise.race([
      saudeDoEnvio(env),
      new Promise(r => setTimeout(() => r(null), HEALTHZ_ENVIO_PRAZO_MS)),
    ]);
    if (s) {
      envio = { estado: s.estado, livreGb: s.livreGb };
      for (const linha of s.problemas) {
        if (selftest.problems.length < MAX_SELFTEST_PROBLEMS) selftest.problems.push(linha);
        selftest.ok = false;
      }
    }
  } catch {
    // fica "incerto": desconhecido não é ok, e também não é falha
  }

  // O teto do R2 (src/r2-limite.js). Chegando a 90%, vira problema do
  // self-test (o alerta de sempre); cheio, as cópias param e o site segue
  // servindo do Google.
  const r2 = await resumoDoR2(env).catch(() => null);
  if (r2 && r2.usoGb >= r2.limiteGb * 0.9 && selftest.problems.length < MAX_SELFTEST_PROBLEMS) {
    selftest.problems.push(`R2 em ${r2.usoGb} GB de ${r2.limiteGb} GB (teto R2_LIMITE_GB)${r2.cheio ? ': cheio, cópias paradas' : ''}`);
    selftest.ok = false;
  }

  const ok = kv && events !== null;
  return { ok, kv, events, d1, kvLatencyMs, d1LatencyMs, cron, selftest, envio, r2 };
}

/**
 * Monta a resposta: a medição (talvez reaproveitada) mais o que é deste
 * pedido — colo, país e hora — e o que vem de bindings de env, sem I/O.
 * @param {Request} request
 * @param {Env} env
 * @param {Awaited<ReturnType<typeof medirSaude>>} medicao
 * @param {'hit'|'miss'} cache
 */
function healthzResposta(request, env, medicao, cache) {
  const { ok, kv, events, d1, kvLatencyMs, d1LatencyMs, cron, selftest, envio, r2 } = medicao;
  // Resto do payload vem de dados já carregados + bindings de env — zero
  // leitura extra de KV. `config` só expõe booleanos, nunca os valores.
  const res = jsonOk({
    // Contrato estável (smoke test + painel já fazem parsing destes nomes),
    // escrito em docs/healthz-contrato.json e conferido pelos dois lados.
    // `hashMs` fica de fora de propósito — ver o comentário do PBKDF2 acima.
    contrato: HEALTHZ_CONTRATO,
    ok, kv, events, d1,
    kvLatencyMs,
    d1LatencyMs,
    cron,
    selftest,
    r2,
    config: {
      resend: !!env.RESEND_API_KEY,
      turnstile: !!env.TURNSTILE_SECRET_KEY,
      consentDb: !!env.CONSENT_DB,
      adminEmail: !!env.ADMIN_EMAIL,
      signing: signingSecretProblem(env) === null,
      envio: envioLigado(env),
    },
    // Envio de fotos pelo site: `desligado` (sem segredos), `ok`, `falha`
    // (credencial recusada ou Drive cheio) ou `incerto` (o Google não respondeu).
    envio,
    termsVersion: TERMS_VERSION,
    // As duas versões juntas (src/config.js, "Versões"): a do site, que diz o
    // que mudou, e a implantação da Cloudflare, que diz qual build está no ar.
    versaoSite: VERSAO,
    versao: versaoImplantada(env),
    colo: request.cf?.colo || null,
    country: request.cf?.country || null,
    now: new Date().toISOString(),
  }, ok ? 200 : 503);
  // Cabeçalho, não campo: o corpo é contrato (docs/healthz-contrato.json), e
  // quem precisa saber se a medição é deste pedido lê aqui.
  res.headers.set('X-Healthz-Cache', cache);
  return res;
}

// ---------------------------------------------------------------------------
// Coletor de violações de CSP
// ---------------------------------------------------------------------------
// Recebe relatórios de violação da política APLICADA (a estrita, sem
// 'unsafe-inline' — #126). Serve para ver em produção o que nenhum roteiro de
// navegador alcança (um script novo que escapou do nonce; uma extensão do
// visitante, que é ruído conhecido) e para detectar tentativa de XSS (script
// externo que ninguém colocou ali). Vai para log estruturado, não KV (mesma
// razão do /api/perf: cota de escrita compartilhada, e este endpoint é
// acionável por qualquer browser). Amostragem no servidor porque o corpo vem
// de fora — um browser hostil pode despejar relatórios à vontade.
const CSP_REPORT_SAMPLE_RATE = 0.2;
const CSP_REPORT_MAX_BYTES = 8192;

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleCspReport(request, env) {
  const done = () => new Response(null, { status: 204, headers: dataSecurityHeaders('text/plain; charset=utf-8') });
  if (Math.random() >= CSP_REPORT_SAMPLE_RATE) return done();

  let raw;
  // Com teto (v5.2.2): o relatório que passa de CSP_REPORT_MAX_BYTES é
  // descartado sem ser lido inteiro.
  try { raw = await lerTexto(request, CSP_REPORT_MAX_BYTES); } catch { return done(); }
  if (!raw || raw.length > CSP_REPORT_MAX_BYTES) return done();

  let parsed;
  try { parsed = JSON.parse(raw); } catch { return done(); }

  // Dois formatos convivem: `report-uri` manda {"csp-report": {...}} e
  // `report-to`/Reporting API manda um array de {type, body}. Aceitar os dois
  // evita depender de qual deles o browser do visitante implementa.
  const reports = Array.isArray(parsed)
    ? parsed.filter(r => r && r.type === 'csp-violation').map(r => r.body || {})
    : [parsed['csp-report'] || parsed];

  for (const r of reports.slice(0, 5)) {
    if (!r || typeof r !== 'object') continue;
    // Só campos conhecidos, truncados: o corpo é entrada não confiável e vai
    // parar num log que alguém vai ler.
    /** @param {unknown} v @param {number} n */
    const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
    console.log('csp-violation ' + JSON.stringify({
      directive: clip(r['effective-directive'] || r.effectiveDirective || r['violated-directive'], 60),
      blocked: clip(r['blocked-uri'] || r.blockedURL, 200),
      document: clip(r['document-uri'] || r.documentURL, 200),
      sample: clip(r['script-sample'] || r.sample, 120),
      line: typeof (r['line-number'] ?? r.lineNumber) === 'number' ? (r['line-number'] ?? r.lineNumber) : null,
    }));
  }
  return done();
}

// ---------------------------------------------------------------------------
// Turnstile verification
// ---------------------------------------------------------------------------
// Três respostas, não duas (#167):
//   'ok'           — a Cloudflare aprovou o token;
//   'recusado'     — token ausente, inválido, vencido ou repetido: o que o
//                    CLIENTE controla;
//   'indisponivel' — sem secret, siteverify fora do ar, ou a Cloudflare
//                    recusando a NOSSA chave: o que o cliente não controla.
// Suporte, remoção e portão do Drive tratam as duas últimas igual e falham
// fechado (verifyTurnstile). O login do painel não: lá o Turnstile é camada a
// mais sobre rate limit, PBKDF2 e alerta por e-mail, e uma queda da
// Cloudflare não pode trancar o dono fora do próprio painel.
/**
 * @param {string} token
 * @param {Env} env
 * @returns {Promise<'ok' | 'recusado' | 'indisponivel'>}
 */
async function checkTurnstile(token, env) {
  const secret = env.TURNSTILE_SECRET_KEY;
  // Secret ausente é erro de deploy — o auditSite já o acusa no healthz.
  if (!secret) return 'indisponivel';
  if (!token) return 'recusado';
  /** @type {any} */
  let data;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
    });
    if (!res.ok) throw new Error(`siteverify respondeu HTTP ${res.status}`);
    data = await res.json();
  } catch (e) {
    noteDegraded('Turnstile não respondeu', 'formulários públicos recusam; o login segue com senha e rate limit', e);
    return 'indisponivel';
  }
  if (data && data.success === true) return 'ok';
  const codigos = Array.isArray(data?.['error-codes']) ? data['error-codes'].map(String) : [];
  if (codigos.some(c => c === 'missing-input-secret' || c === 'invalid-input-secret' || c === 'internal-error')) {
    noteDegraded('Turnstile recusou a configuração', `siteverify: ${codigos.join(', ')}`);
    return 'indisponivel';
  }
  // O motivo da recusa (ex.: timeout-or-duplicate = token vencido ou já
  // usado) vai para o log, sem o token: sem ele não dava para saber por que o
  // login do painel recusou o dono em 30/11/2026.
  console.warn(`Turnstile recusou o token: ${codigos.length ? codigos.join(', ') : 'sem código'}`);
  return 'recusado';
}

/**
 * Falha fechado em tudo que não for 'ok' — é o que os formulários públicos
 * querem: sem verificação, sem envio.
 * @param {string} token
 * @param {Env} env
 */
async function verifyTurnstile(token, env) {
  return (await checkTurnstile(token, env)) === 'ok';
}

// ---------------------------------------------------------------------------
// Image-use consent audit log (Cloudflare D1)
// ---------------------------------------------------------------------------
// Cached SHA-256 (hex) of the exact Terms text shown, so each consent row pins
// the content — not just the version. Computed once per isolate.
/** @type {string|null} */
let _termsHashHex = null;
async function getTermsHash() {
  if (_termsHashHex) return _termsHashHex;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(termsHTML()));
  _termsHashHex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  return _termsHashHex;
}

const CONSENT_COLS = [
  'created_at', 'event_slug', 'event_title', 'drive_target', 'access_type',
  'terms_version', 'terms_hash', 'consent_text', 'declaration_text', 'consenter_name',
  'turnstile_ok', 'ip', 'country', 'region', 'city', 'timezone', 'asn', 'as_org', 'colo',
  'user_agent', 'accept_language', 'referrer', 'page_url',
];

// Public: the only place the real Drive URLs reach the client, and where the
// image-use consent audit row is written. Turnstile tokens are single-use,
// so this is the one place that spends it.
//
// turnstileToken === 'noscript' handles Turnstile blocked client-side
// (ad-blocker): weaker (no captcha) but still rate-limited on its own
// tighter key and audited with turnstile_ok=0.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleDriveLink(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const slug = String(body.slug || '').slice(0, 60);
  if (!slug || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);

  // Três caminhos, cada um com o seu balde: Turnstile (o normal), noscript
  // (Turnstile bloqueado no cliente — sem desafio, balde menor) e código por
  // e-mail (o último recurso, ver handleDriveCode).
  const isNoscript = body.turnstileToken === 'noscript';
  const isEmail = body.turnstileToken === 'email';
  const limite = isNoscript
    ? await takeToken(env, ip, 'drive-gate-noscript', DRIVE_GATE_NOSCRIPT_BUCKET)
    : isEmail
      ? await takeToken(env, ip, 'drive-gate-email', EMAIL_CODE_VERIFY_BUCKET)
      : await takeToken(env, ip, 'drive-gate', DRIVE_GATE_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);

  const events = await getEvents(env);
  const event = events.find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  if (!albumAbertoAoPublico(event)) return jsonErr('As fotos ainda não estão disponíveis.', 403);
  // Controle de acesso (#136) e validade (#441): o link do Drive é "qualquer
  // pessoa com o link", então só sai para quem passou pela porta do projeto.
  if (await portaoDoProjeto(request, env, event) !== 'ok') return jsonErr('As fotos ainda não estão disponíveis.', 403);

  // Turnstile prova que existe um browser, mas não PARA QUAL slug o token foi
  // emitido — sem o nonce (assinado no render de /<slug>) um script podia
  // varrer vários slugs dentro do mesmo rate limit. 'expired' tem código
  // próprio (410): o JS da página recarrega sozinho, em vez de mandar o
  // visitante para uma tela de erro genérica.
  const secret = signingSecret(env);
  if (secret) {
    const nonceCheck = await verifyToken(secret, String(body.driveNonce || ''), {
      purpose: 'drive',
      scope: slug,
      ttlSecs: DRIVE_NONCE_TTL_SECS,
    });
    if (!nonceCheck.ok) {
      return nonceCheck.reason === 'expired'
        ? jsonErr('Esta página expirou. Recarregue para continuar.', 410)
        : jsonErr('Requisição inválida. Recarregue a página e tente novamente.', 403);
    }
  }

  // Como a pessoa provou ser gente — vai para a coluna `turnstile_ok` do
  // registro de consentimento: 0 = nada (noscript), 1 = Turnstile,
  // 2 = código por e-mail. A varredura noscript (#147) conta só o 0.
  /** @type {0|1|2} */
  let verificacao;
  if (isNoscript) {
    verificacao = 0; // recorded as unverified, but still lets access through (conscious bypass)
  } else if (isEmail) {
    if (!secret) return jsonErr('Verificação por e-mail indisponível no momento.', 503);
    const code = String(body.emailCode || '').replace(/[^0-9]/g, '').slice(0, 6);
    const chk = await verifyToken(secret, String(body.emailToken || ''), {
      purpose: 'drive-email',
      scope: `${slug}|${code}`,
    });
    if (!chk.ok) {
      return chk.reason === 'expired'
        ? jsonErr('O código expirou. Peça um novo.', 403)
        : jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
    }
    verificacao = 2;
  } else {
    if (!await verifyTurnstile(body.turnstileToken, env)) return jsonErr('Verificação de segurança falhou. Recarregue a página e tente novamente.', 403);
    verificacao = 1;
  }

  if (body.consent !== true) return jsonErr('É necessário aceitar os Termos de Uso.', 400);
  const declarationText = /** @type {Record<string, string>} */ (ACCESS_DECLARATIONS)[event.accessType] || '';
  if (declarationText && body.declaration !== true) {
    return jsonErr('É necessário confirmar a declaração de acesso.', 400);
  }

  // Álbum restrito sem o Turnstile (#146): o caminho sem desafio pede o nome
  // e respeita o teto de álbuns distintos por IP (config.js). O Turnstile e o
  // código por e-mail não passam por aqui: os dois já provam alguma coisa.
  // `campo` e `usarEmail` dizem à página o que fazer, sem ela ler a frase.
  const nome = String(body.name || '').trim().slice(0, 120);
  if (isNoscript && isRestrictedAccess(event)) {
    if (!nomeDeConsentimento(nome)) {
      return jsonOk({ error: 'Sem a verificação de segurança, este álbum pede o seu nome.', campo: 'nome' }, 400);
    }
    if (await passouDoTetoDeRestritos(env, ip, slug)) {
      return jsonOk({
        error: `Sem a verificação de segurança, cada conexão abre até ${NOSCRIPT_RESTRITOS_POR_IP} álbuns de família ou privados por dia. Para abrir este, receba um código por e-mail.`,
        usarEmail: true,
      }, 403);
    }
  }

  // Audit — non-blocking, always using the server's canonical texts, never
  // whatever the client sends.
  if (env.CONSENT_DB) {
    const cf = request.cf || {};
    const accessType = ACCESS_TYPES.includes(event.accessType) ? event.accessType : 'public';
    const vals = [
      generateId(),
      new Date().toISOString(),
      slug,
      (event.title || '').slice(0, 200),
      driveTarget(event), // granted, no longer "clicked"
      accessType,
      TERMS_VERSION,
      await getTermsHash(),
      CONSENT_LABEL,
      declarationText || null,
      nome || null,
      verificacao,
      ip.slice(0, 64),
      String(request.headers.get('CF-IPCountry') || cf.country || '').slice(0, 8),
      String(cf.region || '').slice(0, 80),
      String(cf.city || '').slice(0, 120),
      String(cf.timezone || '').slice(0, 64),
      cf.asn ? parseInt(String(cf.asn), 10) : null,
      String(cf.asOrganization || '').slice(0, 160),
      String(cf.colo || '').slice(0, 16),
      (request.headers.get('User-Agent') || '').slice(0, 400),
      (request.headers.get('Accept-Language') || '').slice(0, 120),
      (request.headers.get('Referer') || '').slice(0, 400),
      String(body.pageUrl || '').slice(0, 400),
    ];
    const stmt = env.CONSENT_DB.prepare(
      `INSERT INTO image_use_consent
         (id, created_at, event_slug, event_title, drive_target, access_type, terms_version, terms_hash,
          consent_text, declaration_text, consenter_name, turnstile_ok, ip, country, region, city, timezone,
          asn, as_org, colo, user_agent, accept_language, referrer, page_url)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(...vals);
    // Best-effort de propósito (log falhando não pode barrar a foto), mas com
    // barulho: o registro de consentimento é a peça de não-repúdio da LGPD,
    // e perdê-lo em silêncio seria o pior modo de falha do sistema.
    //
    // A checagem de varredura (#147) vem DEPOIS do INSERT, para a linha desta
    // requisição entrar na conta, e só no caminho noscript — com Turnstile de
    // verdade não há o que alertar.
    ctx.waitUntil(stmt.run().then(
      () => (isNoscript ? checkNoscriptSweep(env, ip) : undefined),
      e => {
        noteDegraded(
          'registro de consentimento não gravou',
          `D1 recusou o INSERT (evento ${slug}). As fotos foram entregues, mas sem prova de aceite`,
          e
        );
        return sendErrorAlert(env, e, { path: 'POST /api/drive-link (consent insert)' }).catch(() => {});
      },
    ));
  }

  // Métrica anônima de COMO a pessoa passou pelo portão (v2): só a contagem
  // por modo — sem slug, sem IP. Mostra no painel quantos precisam do caminho
  // sem script (bloqueador) ou do código por e-mail, e é o número que faltava
  // para calibrar os baldes depois de um evento (#230). Fora do caminho da
  // resposta, como os outros contadores.
  bumpCounter(env, ctx, `gate:${GATE_METODOS[verificacao]}`);

  // safeUrl at the sink: these land straight in an <a href> on the client, so a
  // `javascript:` value that reached KV through a restored backup (merged
  // verbatim) or a legacy row would otherwise be one click from executing.
  const temGaleria = !!pastaDoDrive(event.driveUrl) && !!(env.GOOGLE_DRIVE_API_KEY || '').trim();
  const passe = temGaleria ? await cookieGaleria(env, slug) : '';
  const res = jsonOk({
    ok: true,
    driveUrl: safeUrl(event.driveUrl),
    driveUrlInstagram: safeUrl(event.driveUrlInstagram),
    driveUrlVideos: safeUrl(event.driveUrlVideos),
    ...(passe ? { galeriaUrl: `/galeria/${slug}` } : {}),
  });
  if (passe) res.headers.append('Set-Cookie', passe);
  return res;
}

// ---------------------------------------------------------------------------
// Busca pelo rosto (v3.2) — ver src/rosto.js e docs/ROSTO.md
// ---------------------------------------------------------------------------
/**
 * Quem usa as buscas (rosto e palavra) num álbum ainda fechado: o dono e quem
 * tem a prévia — e, no evento só para aprovados (v6.3.0), que nunca "lança",
 * a editora e quem tem o cookie de acesso.
 * @param {Request} request
 * @param {Env} env
 * @param {Evento | undefined} evento
 */
async function liberadoNasBuscas(request, env, evento) {
  if (!evento) return false;
  if (await verifySession(env, request)) return true;
  // Controle de acesso (#136) e validade (#441): as buscas só para quem passou.
  if (await portaoDoProjeto(request, env, evento) !== 'ok') return false;
  if (exigeAprovacao(evento)) return (await temEditora(request, env, evento)) || !!(await temAcesso(request, env, evento, signingSecret(env)));
  return temPrevia(request, env, evento);
}

/**
 * A família da busca pelo rosto (v6.3.0): os OUTROS projetos onde a saída de
 * "não quero aparecer" também vale — o álbum de um evento só para aprovados,
 * ou os eventos só para aprovados de um álbum. Só os com a busca ligada.
 * @param {Evento[]} eventos
 * @param {string} slug
 * @returns {string[]}
 */
export function familiaDaBusca(eventos, slug) {
  const este = eventos.find(e => e.slug === slug);
  if (!este) return [];
  const comBusca = (/** @type {Evento | undefined} */ e) => !!e && e.buscaRosto === true;
  if (exigeAprovacao(este) && este.albumPai && este.albumPai !== slug) {
    const pai = eventos.find(e => e.slug === este.albumPai);
    return comBusca(pai) ? [String(este.albumPai)] : [];
  }
  return filhosDoAlbum(eventos, slug).filter(comBusca).map(e => String(e.slug));
}

/**
 * A busca vale para este projeto? Ligada no painel, álbum público, lançado (ou
 * o dono, logado, testando antes do lançamento) e as chaves da AWS no Worker.
 * Fora disso, as rotas respondem 404 (como se não existissem).
 * @param {Env} env
 * @param {Evento | undefined} evento
 * @param {boolean} [dono]
 */
export function buscaRostoAtiva(env, evento, dono = false) {
  return !!evento && evento.buscaRosto === true && !isRestrictedAccess(evento) && (dono || albumLancado(evento)) && !!credAws(env);
}

/**
 * POST /api/rosto/buscar e /api/rosto/sair. O mesmo portão para as duas:
 * token do formulário, aceite explícito, limite por IP, Turnstile. A selfie
 * vai para a AWS e não é guardada aqui (nem em log: a mensagem de erro da AWS
 * não a contém).
 * @param {Request} request
 * @param {Env} env
 * @param {'buscar' | 'sair' | 'atualizar'} acao `atualizar` (v3.8.3): sem selfie;
 *   os rostos do índice que a busca anterior devolveu ("minhas fotos" com as novas)
 * @param {ExecutionContext} [ctx] para gravar o aceite (buscar e sair) no registro de consentimento
 */
export async function handleRosto(request, env, acao, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true, resultados: [] });
  const formSecret = signingSecret(env);
  if (formSecret) {
    const t = await verifyToken(formSecret, String(body.form_token || ''), {
      purpose: 'form', scope: 'busca-rosto', ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    if (!t.ok) {
      return t.reason === 'expired'
        ? jsonErr('A página ficou aberta tempo demais. Recarregue e tente de novo.', 410)
        : jsonErr('Não foi possível validar o envio. Recarregue a página e tente de novo.', 403);
    }
  }
  if (body.aceite !== true) return jsonErr('Marque a caixa de autorização para usar a busca pelo rosto.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // A busca aceita até ROSTO_SELFIES_MAX quadros (a sequência da câmera); o
  // sair e o resto seguem com uma foto só.
  const imagens = acao === 'buscar' ? imagensDaBusca(body) : [body.imagem];
  if (acao !== 'atualizar' && !(imagens.length && imagens.every(imagemValida))) return jsonErr('Não consegui ler a foto. Tente de novo com outra selfie.', 400);
  if (acao === 'atualizar' && !(Array.isArray(body.faces) && body.faces.length)) return jsonErr('Nada para atualizar.', 400);

  let fichasIp = 0;
  let fichasGlobal = 0;
  const devolveFichas = async () => {
    if (acao !== 'sair') for (let i = 0; i < fichasIp; i++) await devolveToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET);
    for (let i = 0; i < fichasGlobal; i++) await devolveToken(env, 'global', 'rosto-buscar-global', ROSTO_BUSCA_GLOBAL_BUCKET);
  };
  // Uma etapa extra da busca (a próxima selfie): as fichas dela, do IP e do teto
  // global. Sem ficha, não há etapa: a busca devolve o que já achou, sem 429.
  const etapaExtra = async () => {
    const f = await takeToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET);
    if (!f.ok) return false;
    fichasIp++;
    const g = await takeToken(env, 'global', 'rosto-buscar-global', ROSTO_BUSCA_GLOBAL_BUCKET);
    if (!g.ok) { await devolveToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET); fichasIp--; return false; }
    fichasGlobal++;
    return true;
  };
  if (acao === 'sair') {
    if (!await checkRateLimit(env, ip, 'rosto-sair', ROSTO_SAIR_POR_IP_DIA, 86400)) {
      return jsonErr('Muitos pedidos deste endereço hoje. Escreva para privacidade@lucafchala.com.', 429);
    }
  } else {
    // Busca em etapas: só a 1ª selfie paga agora (uma ficha do IP); a próxima
    // paga na hora de entrar (etapaExtra).
    const ficha = await takeToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET);
    if (!ficha.ok) { await devolveFichas(); return tooManyRequests(ficha.retryAfter); }
    fichasIp++;
  }
  if (!(await verifyTurnstile(body.turnstileToken, env))) {
    return jsonErr('Verificação de segurança falhou. Recarregue e tente de novo.', 403);
  }
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  // Controle de acesso (#136) e validade (#441): achar as próprias fotos é ver as
  // fotos. Só "não quero aparecer" (`sair`) segue aberto: é direito do titular.
  if (acao !== 'sair' && await portaoDoProjeto(request, env, evento) !== 'ok') return notFound();
  // Antes do lançamento, só o dono (logado) e quem entrou pela senha da prévia
  // (v3.7.1: a prévia é para quem o dono escolhe testar o álbum inteiro).
  if (!buscaRostoAtiva(env, evento, albumLancado(evento) ? false : await liberadoNasBuscas(request, env, evento))) return notFound();
  // A prova do aceite (o texto exato que a caixa mostrava), gravada em
  // paralelo com a busca e só depois do portão (Turnstile, álbum com a busca
  // ligada). `atualizar` não manda selfie e vale pelo aceite que o gerou.
  if (acao !== 'atualizar') {
    registraAceite(request, env, ctx, /** @type {Evento} */ (evento), acao === 'sair'
      ? { alvo: 'rostosair', texto: ROSTO_ACEITE_SAIR, declaracao: null, nome: null, termos: false }
      : { alvo: 'rosto', texto: ROSTO_ACEITE_BUSCA, declaracao: null, nome: null, termos: false });
  }
  const cred = /** @type {import('./aws.js').CredAws} */ (credAws(env));
  // As fichas que esta busca gastou e que voltam se ela NÃO acontecer (v3.8.8):
  // a do IP e a do teto global. Recusada por excesso — o teto global vazio, ou
  // a AWS pedindo calma — a busca não custou nada, e a pessoa vai tentar de
  // novo: gastar a ficha na recusa fazia o teto acabar em tentativas.

  try {
    if (acao === 'sair') {
      // O teto do dia do site inteiro (ROSTO_SAIR_POR_DIA), depois do
      // Turnstile para um robô não o gastar. Estourou: recusa, e o dono é
      // avisado uma vez por dia para conferir a lista no painel.
      if (!await checkRateLimit(env, 'global', 'rosto-sair-dia', ROSTO_SAIR_POR_DIA, 86400)) {
        noteDegraded('saídas da busca pelo rosto: teto do dia atingido', `${ROSTO_SAIR_POR_DIA} por dia; confira a lista no painel do projeto`);
        if (await checkRateLimit(env, 'global', 'rosto-sair-alerta', 1, 86400)) {
          await sendSaidasAlert(env, { titulo: String(/** @type {any} */ (evento).title || slug), teto: ROSTO_SAIR_POR_DIA }).catch(() => false);
        }
        return jsonErr('Muitos pedidos de saída hoje. Escreva para privacidade@lucafchala.com que eu tiro você da busca.', 429);
      }
      const r = await sairDaBusca(cred, slug, body.imagem);
      if (r.tipo === 'sem-rosto') return jsonErr('Não achei um rosto nessa foto. Tente de frente, com boa luz.', 422);
      // A anotação que o painel lista (a data e a contagem; nunca as fotos).
      // A saída já vale sem ela: a marca está no índice.
      try { await registraSaida(env, slug, r.marca, r.removidas); } catch (e) { noteDegraded('busca pelo rosto: saída não anotada para o painel', 'a saída vale; só não aparece na lista', e); }
      // A saída em família (v6.3.0): quem sai da busca do álbum sai também da
      // do evento só para aprovados dele, e vice-versa. A marca vai para as
      // duas coleções; uma que falhe não desfaz a outra. A resposta conta SÓ
      // as fotos deste projeto: somar as do outro diria, a quem nem entra na
      // festa, em quantas fotos dela um rosto aparece (revisão de segurança,
      // 12/12). A contagem do outro fica na lista de saídas do painel.
      for (const outro of familiaDaBusca(await getEvents(env), slug)) {
        try {
          const o = await sairDaBusca(cred, outro, body.imagem);
          if (o.tipo === 'ok') await registraSaida(env, outro, o.marca, o.removidas).catch(() => {});
        } catch (e) { noteDegraded('busca pelo rosto: saída não chegou ao outro índice da família', outro, e); }
      }
      const res = jsonOk({ ok: true, removidas: r.removidas });
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }
    // Teto de custo do site inteiro (cada busca são de 1 a 6 chamadas pagas).
    const global = await takeToken(env, 'global', 'rosto-buscar-global', ROSTO_BUSCA_GLOBAL_BUCKET);
    if (!global.ok) {
      await devolveFichas();
      return tooManyRequests(global.retryAfter);
    }
    fichasGlobal++;
    if (acao === 'atualizar') {
      const ajuste = await ajusteDoAlbum(env, slug);
      const a = await atualizaPorFaces(cred, slug, body.faces, [...normalizaOcultas(/** @type {any} */ (evento).fotosOcultas), ...ajuste.fora]);
      const res = jsonOk({ ok: true, resultados: await comChaveDaFoto(env, slug, comOAlbumDeHoje(a.resultados, ajuste)) });
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }
    // A coleção ANTIGA de quem saiu (até a 3.8.8) só é consultada se alguém
    // saiu por ela. Na dúvida (KV fora), consulta — o lado seguro é não
    // mostrar quem saiu. Quem saiu desde a 3.8.9 é marca no próprio índice.
    let temSair = true;
    try { temSair = (await env.FOTOS.get(`rosto-sair:${slug}`, { cacheTtl: 60 })) !== null; } catch { temSair = true; }
    // As fotos que sumiram do álbum guardam os rostos no índice por um tempo
    // (v6.0.0, ROSTO_AUSENTE_DIAS) e saem do resultado aqui, como as ocultas;
    // a que mudou de capítulo ganha o capítulo de hoje.
    // No evento só para aprovados (v6.3.0), quem saiu da busca do ÁLBUM também
    // não aparece aqui: uma chamada a mais, à coleção do álbum.
    const pai = paiDoAlbum(slug);
    const paiComBusca = !!pai && (await getEvents(env)).some(e => e.slug === pai && e.buscaRosto === true);
    let paiTemSair = true;
    if (paiComBusca) { try { paiTemSair = (await env.FOTOS.get(`rosto-sair:${pai}`, { cacheTtl: 60 })) !== null; } catch { paiTemSair = true; } }
    const ajuste = await ajusteDoAlbum(env, slug);
    const fora = [...normalizaOcultas(/** @type {any} */ (evento).fotosOcultas), ...ajuste.fora];
    // Busca em etapas: a 1ª selfie; a próxima só se a união ainda achou pouco
    // (precisaOutraEtapa). Quem saiu para na hora (a união já vale saiu).
    /** @type {import('./rosto.js').ResultadoBusca[]} */
    const achados = [];
    for (let i = 0; i < imagens.length; i++) {
      if (i > 0 && !(await etapaExtra())) break;
      const im = /** @type {string} */ (imagens[i]);
      // A saída do ÁLBUM pai vale também para o evento (só aprovados).
      const sais = paiComBusca ? await saiuDaBusca(cred, pai, im, { temSair: paiTemSair }) : 'nao';
      achados.push(sais === 'saiu' ? { tipo: 'saiu' } : sais === 'sem-rosto' ? { tipo: 'sem-rosto' } : await buscaPorRosto(cred, slug, im, fora, { temSair }));
      if (!precisaOutraEtapa(uneBuscasDeRosto(achados), achados[0])) break;
    }
    const r = uneBuscasDeRosto(achados);
    if (r.tipo === 'sem-rosto') return jsonErr('Não achei um rosto nessa foto. Tente de frente, com boa luz.', 422);
    const res = jsonOk({ ok: true, saiu: r.tipo === 'saiu', semIndice: r.tipo === 'sem-indice', resultados: r.tipo === 'ok' ? await comChaveDaFoto(env, slug, comOAlbumDeHoje(r.resultados, ajuste)) : [], faces: r.tipo === 'ok' ? r.faces || [] : [] });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (e) {
    // A AWS pediu calma (cota de buscas por segundo, ROSTO_AWS_TPS): nada foi
    // cobrado, as fichas voltam, e a página espera um tempo SORTEADO antes de
    // tentar de novo (com outro token do Turnstile — este já foi gasto).
    if (ehAcelerado(e)) {
      await devolveFichas();
      return tooManyRequests(esperaDaBuscaNoPico());
    }
    noteDegraded('busca pelo rosto falhou', errMessage(e).replace(/\s+/g, ' ').slice(0, 160), e);
    return jsonErr('A busca pelo rosto não respondeu agora. Tente de novo em alguns minutos.', 503);
  }
}

/**
 * GET /api/galeria/envio?slug= — as pastas de envio de um álbum colaborativo
 * ("Mandar suas fotos", v3.4): evento, ano/banda e o link da pasta no Drive.
 * Só álbum público por capítulos; antes do lançamento, só o dono (o mesmo
 * portão da galeria). Os links são das pastas que a própria pasta pública do
 * álbum já mostra a quem tem o link — nada novo é exposto.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 */
export async function handleGaleriaEnvio(request, env, url, ctx) {
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (!await podeVerGaleria(request, env, slug)) return jsonErr('Não encontrado.', 404);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || isRestrictedAccess(event) || exigeAprovacao(event) || !event.galeriaCapitulos) return jsonErr('Não encontrado.', 404);
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  if (alvo.kind !== 'ok' || !alvo.caps) return jsonErr('O Google Drive não respondeu agora. Tente de novo em instantes.', 503);
  /** @type {import('./drive.js').PastaDeEnvio[]} */
  let achadas;
  try {
    achadas = await pastasDeEnvio(env, alvo.caps, event.galeriaCreditos, { ctx });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return jsonErr('O Google Drive não respondeu agora. Tente de novo em instantes.', 503);
  }
  const pastas = achadas.map(p => ({
    evento: p.evento,
    cap: p.cap,
    rotulo: p.rotulo,
    url: `https://drive.google.com/drive/folders/${p.id}${p.rk ? `?resourcekey=${encodeURIComponent(p.rk)}` : ''}`,
  }));
  const res = jsonOk({ pastas });
  res.headers.set('Cache-Control', 'private, max-age=600');
  return res;
}

// ---------------------------------------------------------------------------
// Envio de fotos pelo site (v4.0.0) — src/envio.js, src/ui/enviar.js, docs/ENVIO.md
// ---------------------------------------------------------------------------
// A turma manda fotos e vídeos pelo próprio álbum, e tudo termina na pasta de
// envio do evento no Google Drive — a mesma que a janela "Mandar suas fotos"
// abria. O Drive segue sendo a fonte da verdade; estas rotas são só a IDA.
//
// As defesas, na ordem em que um pedido as encontra:
//  1. o álbum: as mesmas regras de quem abre a galeria (podeVerGaleria) — antes
//     do lançamento, só o dono, a editora e quem tem a prévia;
//  2. o PASSE: Turnstile + a declaração marcada, uma vez; vale 12 h e é só
//     assinatura (sem estado). O aceite fica no registro de consentimento;
//  3. limite por IP (largo: a turma inteira divide o Wi-Fi da festa) e tetos
//     do DIA por álbum;
//  4. o destino: o ID da pasta tem de estar na lista que o SERVIDOR montou
//     (pastasDeEnvio) — nunca se grava numa pasta que veio do navegador;
//  5. o arquivo: só extensão de foto ou vídeo, tamanho com teto, e os
//     primeiros bytes conferidos na primeira parte;
//  6. o espaço: com o Drive quase cheio, recusa (o Drive cheio pararia também
//     o e-mail da conta).

/**
 * O que um álbum precisa para receber envio pelo site: a credencial do Google
 * no Worker, álbum público por capítulos que este visitante pode ver, e ao
 * menos uma pasta de envio. UMA função para a página e para as rotas.
 * @param {Request} request
 * @param {Env} env
 * @param {unknown} slug
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 * @returns {Promise<{ ok: true, event: Evento, raiz: { id: string, resourceKey: string }, caps: import('./drive.js').CapitulosDrive, destinos: import('./drive.js').PastaDeEnvio[] } | { ok: false, status: 404 | 503 }>}
 */
async function contextoDoEnvio(request, env, slug, ctx) {
  if (!envioLigado(env) || typeof slug !== 'string' || !validateSlug(slug)) return { ok: false, status: 404 };
  if (!await podeVerGaleria(request, env, slug)) return { ok: false, status: 404 };
  const event = (await getEvents(env)).find(e => e.slug === slug);
  // Evento só para aprovados (v6.3.0): só o dono e a editora sobem fotos.
  if (!event || isRestrictedAccess(event) || exigeAprovacao(event) || !event.galeriaCapitulos) return { ok: false, status: 404 };
  // Com `ctx`, lista de capítulos e pastas de envio vencidas são servidas na
  // hora e relidas em segundo plano (v4.2.0): sem ele, a página esperava o
  // Drive inteiro a cada meia hora.
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  if (alvo.kind !== 'ok' || !alvo.caps) return { ok: false, status: 503 };
  /** @type {import('./drive.js').PastaDeEnvio[]} */
  let destinos;
  try {
    destinos = await pastasDeEnvio(env, alvo.caps, event.galeriaCreditos, { ctx });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return { ok: false, status: 503 };
  }
  if (!destinos.length) return { ok: false, status: 404 };
  return { ok: true, event, raiz: alvo.raiz, caps: alvo.caps, destinos };
}

/**
 * Este álbum mostra o botão que leva à página de envio? Sem ler o Drive (a
 * página do álbum não pode esperar por isso): credencial no Worker, álbum
 * público por capítulos e pasta de envio nos créditos.
 * @param {Env} env
 * @param {Evento} event
 */
export function albumRecebeEnvio(env, event) {
  return envioLigado(env) && !isRestrictedAccess(event) && !exigeAprovacao(event) && !!event.galeriaCapitulos && chavesDeEnvio(event.galeriaCreditos).size > 0;
}

/** @param {{ id: string, resourceKey?: string, rk?: string }} p */
const urlDaPasta = p => `https://drive.google.com/drive/folders/${p.id}${p.resourceKey || p.rk ? `?resourcekey=${encodeURIComponent(String(p.resourceKey || p.rk))}` : ''}`;

/**
 * GET /galeria/<slug>/enviar (no domínio do álbum, /enviar).
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 */
export async function handleEnvioPagina(request, env, slug, url, nonce, ctx) {
  const c = await contextoDoEnvio(request, env, slug, ctx);
  if (!c.ok) return c.status === 503 ? errorPage('503', 'O Google Drive não respondeu agora. Tente de novo em instantes.', 503) : notFound();
  const resumo = await lerResumo(c.raiz.id, env);
  /** @type {Record<string, number[]>} */
  const dias = {};
  for (const cap of c.caps.caps) {
    const r = resumo[cap.id];
    if (r && Array.isArray(r.dd) && r.dd.length) dias[cap.slug] = r.dd;
  }
  const evento = url.searchParams.get('evento') || '';
  const pagina = enviarHTML({
    event: c.event,
    destinos: c.destinos.map(d => ({ p: d.id, cap: d.cap, evento: d.evento, rotulo: d.rotulo, url: urlDaPasta(d) })),
    dias,
    volta: baseDaGaleria(slug, url.hostname) || '/',
    urlPasta: urlDaPasta(c.raiz),
    evento: CAP_SLUG_RE.test(evento) ? evento : '',
    token: await mintFormToken(env, 'envio'),
    nonce,
  });
  const res = html(pagina, 200, nonce);
  // Leva o token do formulário e o nonce: nunca em cache compartilhado.
  res.headers.set('Cache-Control', 'private, no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * A resposta de um erro do envio. O texto do Google nunca vai à página; o
 * `codigo` é o que o script lê para decidir (a frase é para a pessoa).
 * @param {unknown} e
 */
function respostaDoErroDeEnvio(e) {
  if (!(e instanceof EnvioError)) throw e;
  /** @param {string} error @param {string} codigo @param {number} status @param {number} [espera] */
  const r = (error, codigo, status, espera = 0) => {
    const res = jsonOk({ error, codigo }, status);
    if (espera) res.headers.set('Retry-After', String(espera));
    return res;
  };
  const FORA = 'O envio pelo site está fora do ar agora. Use a pasta do álbum no Google Drive, no fim da página.';
  switch (e.codigo) {
    case 'cheio': return r('O álbum está sem espaço para receber fotos agora.', 'cheio', 507);
    case 'sessao': return r('Este envio expirou. Começando de novo.', 'sessao', 410);
    case 'desligado': return r(FORA, 'desligado', 503);
    case 'credencial': return r(FORA, 'credencial', 503);
    case 'pasta': return r(FORA, 'pasta', 503);
    default:
      // Google ocupado ou fora: a página espera e tenta de novo (com teto).
      console.error(`envio: ${e.message}`);
      return r('O Google Drive está ocupado. Tentando de novo em instantes.', 'ocupado', 503, 5);
  }
}

/** @param {string} error @param {string} codigo @param {number} status */
const erroDeEnvio = (error, codigo, status) => jsonOk({ error, codigo }, status);

/**
 * A assinatura serve como crédito NESTE álbum? Não pode ser o nome de um
 * crédito que o álbum já tem (ninguém assina como o fotógrafo oficial).
 * @param {Evento} event @param {string} assinatura já limpa
 */
function assinaturaLivre(event, assinatura) {
  const k = chavePasta(assinatura);
  for (const nome of parseCreditos(event.galeriaCreditos).values()) if (chavePasta(nome) === k) return false;
  return true;
}

/**
 * POST /api/envio/passe { slug, form_token, turnstileToken, aceite, nome }.
 * Turnstile e declaração UMA vez; o passe (HMAC, 12 h, preso ao álbum) abre os
 * `inicia` seguintes. O aceite vai para o registro de consentimento (D1), com
 * o texto exato da declaração.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleEnvioPasse(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  // Honeypot: 200 com um passe vazio, que não abre nada.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true, passe: '' });
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const t = await verifyToken(secret, String(body.form_token || ''), {
    purpose: 'form', scope: 'envio', ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
  });
  if (!t.ok) {
    return t.reason === 'expired'
      ? jsonErr('A página ficou aberta tempo demais. Recarregue e escolha as fotos de novo: o que já subiu não se perde.', 400)
      : jsonErr('Não foi possível validar o envio. Recarregue a página e tente de novo.', 400);
  }
  if (body.aceite !== true) return jsonErr('Marque a caixa para confirmar que pode publicar essas fotos.', 400);
  const bruta = typeof body.nome === 'string' ? body.nome.trim() : '';
  const assinatura = limpaAssinatura(bruta);
  if (bruta && !assinatura) return jsonErr('O nome para o crédito pode ter letras, números, espaço, ponto e hífen (de 2 a 40 caracteres). Ou deixe em branco.', 400);
  const limite = await takeToken(env, ip, 'envio-passe', ENVIO_PASSE_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);
  const c = await contextoDoEnvio(request, env, body.slug, ctx);
  if (!c.ok) return c.status === 503 ? erroDeEnvio('O Google Drive não respondeu agora. Tente de novo em instantes.', 'ocupado', 503) : jsonErr('Não encontrado.', 404);
  if (assinatura && !assinaturaLivre(c.event, assinatura)) return jsonErr('Esse nome já é o de um crédito do álbum. Use o seu nome, ou deixe em branco.', 400);
  if (!(await verifyTurnstile(body.turnstileToken, env))) {
    return jsonErr('A verificação de segurança falhou. Recarregue a página e tente de novo.', 400);
  }
  registraAceite(request, env, ctx, c.event, { alvo: 'envio', texto: CONSENT_LABEL, declaracao: ENVIO_DECLARACAO, nome: assinatura || null, termos: true });
  const passe = await signToken(secret, { purpose: 'envio', scope: c.event.slug, ttlSecs: ENVIO_PASSE_TTL_SECS });
  return jsonOk({ ok: true, passe });
}

/**
 * Um aceite no registro de consentimento (D1): o texto exato que a pessoa
 * marcou, a versão dos Termos, o nome assinado (se houver) e de onde veio.
 * - `envio`: quem manda fotos. Responde "quem mandou esta foto?" a um pedido
 *   de remoção.
 * - `rosto` e `rostosair` (02/12/2026): quem usou a busca pelo rosto ou saiu
 *   dela. É a prova do consentimento para o dado biométrico (LGPD, art. 8º,
 *   §2º, e art. 11, I). Nunca a selfie: só o texto aceito e o acesso.
 * Fora do caminho da resposta, com barulho se falhar (como o do portão).
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext | undefined} ctx
 * @param {Evento} event
 * - `acesso` (6.3.0): quem pediu acesso a um evento só para a turma. A caixa
 *   inclui a busca do rosto nas fotos da festa, quando quem aprova pede.
 *   Gravado com `semRede`: sem IP, localização, User-Agent nem origem.
 * @param {{ alvo: 'envio' | 'rosto' | 'rostosair' | 'acesso', texto: string, declaracao: string | null, nome: string | null, termos: boolean, semRede?: boolean }} aceite
 */
function registraAceite(request, env, ctx, event, aceite) {
  if (!env.CONSENT_DB || !ctx) return;
  const db = env.CONSENT_DB;
  // `semRede`: nada da conexão (o pedido de acesso não guarda IP).
  const cf = /** @type {Record<string, any>} */ (aceite.semRede ? {} : (request.cf || {}));
  const ip = aceite.semRede ? '' : (request.headers.get('CF-Connecting-IP') || 'unknown');
  const cab = (/** @type {string} */ nome) => (aceite.semRede ? '' : (request.headers.get(nome) || ''));
  ctx.waitUntil((async () => {
    try {
      await db.prepare(
        `INSERT INTO image_use_consent
           (id, created_at, event_slug, event_title, drive_target, access_type, terms_version, terms_hash,
            consent_text, declaration_text, consenter_name, turnstile_ok, ip, country, region, city, timezone,
            asn, as_org, colo, user_agent, accept_language, referrer, page_url)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(
        generateId(), new Date().toISOString(), event.slug, String(event.title || '').slice(0, 200),
        // 'envio': a pessoa MANDOU fotos; 'rosto'/'rostosair': a busca pelo
        // rosto (as outras linhas são de quem abriu o Drive).
        aceite.alvo, 'public', TERMS_VERSION, aceite.termos ? await getTermsHash() : '', aceite.texto, aceite.declaracao, aceite.nome, 1,
        ip.slice(0, 64), String(cab('CF-IPCountry') || cf.country || '').slice(0, 8),
        String(cf.region || '').slice(0, 80), String(cf.city || '').slice(0, 120), String(cf.timezone || '').slice(0, 64),
        cf.asn ? parseInt(String(cf.asn), 10) : null, String(cf.asOrganization || '').slice(0, 160), String(cf.colo || '').slice(0, 16),
        cab('User-Agent').slice(0, 400), cab('Accept-Language').slice(0, 120),
        cab('Referer').slice(0, 400), '',
      ).run();
    } catch (e) {
      noteDegraded('registro de consentimento não gravou', `D1 recusou o INSERT do aceite (${aceite.alvo}, evento ${event.slug}). O pedido seguiu, mas sem prova de aceite`, e);
    }
  })());
}

/**
 * Soma `by` ao contador do dia e devolve o total DE HOJE (o objeto Counter
 * guarda a série por dia sozinho). Falha aberta: sem o contador o teto do dia
 * não é conferido — o espaço livre do Drive segue conferido.
 * @param {Env} env @param {string} chave @param {number} by
 */
async function somaDoDia(env, chave, by) {
  try {
    const c = counterStub(env);
    await c.increment(chave, by);
    return await c.value(`d:${hojeEmSaoPaulo()}:${chave}`);
  } catch (e) {
    noteDegraded('contador não gravado', `${chave} (teto do dia do envio não conferido) — ${errMessage(e).slice(0, 120)}`, e);
    return 0;
  }
}

/**
 * POST /api/envio/inicia { slug, passe, pasta, nome, tamanho, modificado, fp, assinatura }
 * → { sessao } (o selo), ou { duplicada: true } se a pasta já tem esse arquivo.
 * @param {Request} request
 * @param {Env} env
 * @param {{ waitUntil?: (p: Promise<any>) => void }} [ctx]
 */
export async function handleEnvioInicia(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const slug = body.slug;
  if (typeof slug !== 'string' || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const p = await verifyToken(secret, String(body.passe || ''), { purpose: 'envio', scope: slug });
  if (!p.ok) return erroDeEnvio('A verificação de segurança venceu. Conferindo de novo…', 'passe', 401);

  const nome = nomeDeArquivo(body.nome);
  const tipo = nome ? tipoDoArquivo(nome) : null;
  if (!nome || !tipo) return erroDeEnvio('Só fotos e vídeos (JPG, HEIC, PNG, MP4, MOV…).', 'tipo', 415);
  const tamanho = Number(body.tamanho);
  if (!Number.isSafeInteger(tamanho) || tamanho < 1) return erroDeEnvio('Arquivo vazio.', 'tamanho', 400);
  if (tamanho > ENVIO_MAX_BYTES) return erroDeEnvio('Arquivo grande demais para enviar pelo site.', 'tamanho', 413);
  if (!fpValido(body.fp)) return jsonErr('Pedido inválido. Recarregue a página.', 400);
  if (typeof body.pasta !== 'string' || !idDriveValido(body.pasta)) return jsonErr('Evento inválido. Recarregue a página.', 400);

  const limite = await takeToken(env, ip, 'envio', ENVIO_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);

  const c = await contextoDoEnvio(request, env, slug, ctx);
  if (!c.ok) return c.status === 503 ? erroDeEnvio('O Google Drive não respondeu agora. Tentando de novo em instantes.', 'ocupado', 503) : jsonErr('Não encontrado.', 404);
  // O destino tem de estar na lista do SERVIDOR: o ID veio do navegador.
  const destino = c.destinos.find(d => d.id === body.pasta);
  if (!destino) return jsonErr('Evento inválido. Recarregue a página.', 400);
  const limpa = limpaAssinatura(body.assinatura);
  const assinatura = limpa && assinaturaLivre(c.event, limpa) ? limpa : '';

  try {
    if (await procuraDuplicata(env, destino.id, destino.rk, body.fp)) {
      await devolveToken(env, ip, 'envio', ENVIO_IP_BUCKET);
      return jsonOk({ ok: true, duplicada: true });
    }
    if (!await cabeNoDrive(env, tamanho)) throw new EnvioError('cheio', 'sem margem de espaço no Drive do envio');
    // Tetos do dia, por álbum: arquivos começados e megabytes prometidos.
    const TETO = 'O álbum já recebeu muitas fotos hoje. Tente de novo amanhã, ou mande pela pasta do álbum no Google Drive.';
    if (await somaDoDia(env, `envio:arquivos:${slug}`, 1) > ENVIO_TETO_ARQUIVOS_DIA) return erroDeEnvio(TETO, 'teto', 429);
    if (await somaDoDia(env, `envio:mb:${slug}`, Math.ceil(tamanho / 1048576)) > ENVIO_TETO_MB_DIA) return erroDeEnvio(TETO, 'teto', 429);
    const uri = await criaSessao(env, {
      pasta: destino.id, rk: destino.rk, nome, mime: tipo.mime, tamanho, fp: body.fp,
      descricao: descricaoDoEnvio(assinatura), modificado: dataModificada(body.modificado),
    });
    return jsonOk({ ok: true, sessao: await selaSessao(secret, { u: uri, n: tamanho, s: slug, x: tipo.ext }), pos: 0 });
  } catch (e) {
    return respostaDoErroDeEnvio(e);
  }
}

/**
 * PUT /api/envio/parte?pos=<n> (cabeçalho X-Envio-Sessao: o selo; corpo: os
 * bytes) → { pos } (até onde o Google recebeu) ou { feito: true }.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 * @param {URL} url
 */
export async function handleEnvioParte(request, env, ctx, url) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const s = await abreSessao(secret, request.headers.get('X-Envio-Sessao'));
  // Selo que não é nosso ou vencido: mesma resposta — a página recomeça o arquivo.
  if (!s) return erroDeEnvio('Este envio expirou. Começando de novo.', 'sessao', 410);
  const pos = Number(url.searchParams.get('pos'));
  if (!Number.isSafeInteger(pos) || pos < 0 || pos >= s.n) return jsonErr('Posição inválida.', 400);
  // O tamanho declarado é conferido ANTES de ler o corpo para a memória.
  const declarado = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declarado) && declarado > ENVIO_PARTE_MAX_BYTES) return erroDeEnvio('Parte grande demais.', 'parte', 413);
  const limite = await takeToken(env, ip, 'envio-parte', ENVIO_PARTE_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);
  // Sem Content-Length (corpo em partes), a conferência acima não vale nada:
  // lerCorpo para de ler no primeiro byte além do teto (v5.2.2).
  /** @type {Uint8Array} */
  let bytes;
  try {
    bytes = await lerCorpo(request, ENVIO_PARTE_MAX_BYTES);
  } catch (e) {
    if (e instanceof CorpoGrandeDemais) return erroDeEnvio('Parte grande demais.', 'parte', 413);
    throw e;
  }
  const n = bytes.byteLength;
  if (!n) return jsonErr('Parte vazia.', 400);
  if (n > ENVIO_PARTE_MAX_BYTES) return erroDeEnvio('Parte grande demais.', 'parte', 413);
  // Toda parte, menos a última, em múltiplos de 256 KiB (regra do Drive).
  if (pos + n > s.n || (pos + n < s.n && n % ENVIO_PARTE_MULTIPLO !== 0)) return jsonErr('Parte fora do tamanho.', 400);
  // Os primeiros bytes têm de ser do tipo que a extensão diz. Só agora dá
  // para conferir; recusado, a sessão é cancelada e nada fica no Drive.
  if (pos === 0 && !bytesConferem(s.x, bytes)) {
    ctx.waitUntil(cancelaSessao(s.u));
    return erroDeEnvio('O conteúdo deste arquivo não é o de uma foto ou de um vídeo.', 'tipo', 415);
  }
  try {
    /** @type {Awaited<ReturnType<typeof enviaParte>>} */
    let r;
    try {
      r = await enviaParte(s.u, bytes, pos, s.n);
    } catch (e) {
      if (!(e instanceof EnvioError) || e.codigo !== 'desalinhado') throw e;
      // A página e o Google discordam de onde parou: quem manda é o Google.
      r = await consultaSessao(s.u, s.n);
      if (!r.feito) return jsonOk({ error: 'Retomando de onde parou.', codigo: 'pos', pos: r.pos }, 409);
    }
    if (!r.feito) return jsonOk({ pos: r.pos });
    // Chegou inteiro ao Drive. Conta (para o painel de métricas e para o dono
    // saber que há foto nova); o nome do arquivo não vai a log.
    bumpCounter(env, ctx, `envio:feitos:${s.s}`);
    return jsonOk({ feito: true });
  } catch (e) {
    return respostaDoErroDeEnvio(e);
  }
}

/**
 * POST /api/envio/estado { sessao } → { pos } ou { feito: true }: onde o
 * Google parou. É a pergunta de quem volta (rede caiu, página reaberta).
 * @param {Request} request
 * @param {Env} env
 */
export async function handleEnvioEstado(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const secret = signingSecret(env);
  if (!secret || !envioLigado(env)) return jsonErr('Não encontrado.', 404);
  const s = await abreSessao(secret, body.sessao);
  if (!s) return erroDeEnvio('Este envio expirou. Começando de novo.', 'sessao', 410);
  const limite = await takeToken(env, ip, 'envio-parte', ENVIO_PARTE_IP_BUCKET);
  if (!limite.ok) return tooManyRequests(limite.retryAfter);
  try {
    const r = await consultaSessao(s.u, s.n);
    return jsonOk(r.feito ? { feito: true } : { pos: r.pos });
  } catch (e) {
    return respostaDoErroDeEnvio(e);
  }
}

// ---------------------------------------------------------------------------
// Prévia do álbum com senha (v3.7): o easter egg da página "em breve"
// ---------------------------------------------------------------------------
// A senha fica só como hash. Novas: PBKDF2 (o mesmo `hashPassword` da senha do
// painel), `pbkdf2:<iterações>:<sal>:<hash>`. Antigas (até v3.8.x): sal
// aleatório + UMA passada de SHA-256, `sal$hash`. Ainda conferem, para não
// trancar ninguém no deploy, até o dono digitar a senha de novo no painel.
// Não há regravação automática no login: trocar o hash muda a marca do cookie
// e derrubaria todo mundo que já está dentro da prévia.
const SENHA_PREVIA_ANTIGA_RE = /^[a-f0-9]{32}\$[a-f0-9]{64}$/;
const SENHA_PREVIA_PBKDF2_RE = /^pbkdf2:[0-9]{1,7}:[a-f0-9]{32}:[a-f0-9]{64}$/;
/** @param {unknown} v */
const senhaPreviaValida = v => typeof v === 'string' && (SENHA_PREVIA_PBKDF2_RE.test(v) || SENHA_PREVIA_ANTIGA_RE.test(v));

/** @param {string} senha */
async function hashSenhaPrevia(senha) {
  return hashPassword(senha);
}

/** @param {unknown} guardada @param {string} senha */
async function senhaPreviaConfere(guardada, senha) {
  if (typeof guardada !== 'string') return false;
  if (SENHA_PREVIA_PBKDF2_RE.test(guardada)) return verifyPassword(senha, guardada);
  if (!SENHA_PREVIA_ANTIGA_RE.test(guardada)) return false;
  const [sal, hash] = guardada.split('$');
  return timingSafeEqual(await sha256Hex(`${sal}:${senha}`), hash);
}

/** O pedaço do hash que entra no cookie (os dois formatos). @param {unknown} guardada */
function marcaDoHash(guardada) {
  const s = String(guardada || '');
  if (SENHA_PREVIA_PBKDF2_RE.test(s)) return s.split(':')[3].slice(0, 16);
  return s.split('$')[1]?.slice(0, 16) || '';
}

/**
 * O painel manda `previaSenhaNova` (texto, só quando o dono digita uma nova) e
 * `previaRemover` (true para tirar). Nunca volta ao navegador nem vai para o
 * rascunho do formulário. Devolve a mensagem de erro, ou ''.
 * @param {Record<string, any>} body
 * @param {Record<string, any>} evento modificado aqui
 */
export async function aplicaSenhaPrevia(body, evento) {
  if (body.previaRemover === true) { evento.previaSenha = ''; return ''; }
  if (typeof body.previaSenhaNova !== 'string' || !body.previaSenhaNova) return '';
  const senha = body.previaSenhaNova.normalize('NFC').trim();
  if (senha.length < PREVIA_SENHA_MIN || senha.length > 100) return `A senha da prévia precisa ter de ${PREVIA_SENHA_MIN} a 100 caracteres.`;
  evento.previaSenha = await hashSenhaPrevia(senha);
  return '';
}

/** O pedaço do hash que entra no cookie: trocar a senha derruba as prévias. @param {Evento} e */
const marcaDaSenha = e => marcaDoHash(e.previaSenha);

/**
 * Esta visita tem a prévia (cookie do easter egg) deste projeto?
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} evento
 */
export async function temPrevia(request, env, evento) {
  // O evento só para aprovados não tem prévia por senha, em rota nenhuma (a
  // galeria, /f/, as buscas): quem entra é a editora, o dono ou o aparelho
  // aprovado. Uma senha de prévia esquecida no projeto abriria a festa.
  if (exigeAprovacao(evento)) return false;
  const marca = marcaDaSenha(evento);
  const secret = signingSecret(env);
  if (!marca || !secret) return false;
  const nome = `previa_${String(evento.slug).replace(/[^a-z0-9-]/g, '')}`;
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${nome}=([^;]+)`));
  if (!m) return false;
  return (await verifyToken(secret, m[1], { purpose: 'previa', scope: `${evento.slug}:${marca}` })).ok;
}

/**
 * POST /api/previa {slug, senha} — o campo do easter egg. Senha certa: cookie
 * de PREVIA_COOKIE_DIAS dias e o endereço da galeria. Limites por IP e por dia
 * (o álbum é surpresa: chute não pode virar entrada).
 * @param {Request} request
 * @param {Env} env
 */
export async function handlePrevia(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (!await checkRateLimit(env, ip, 'previa', PREVIA_TENTATIVAS_POR_IP_HORA, 3600)) return jsonErr('Muitas tentativas. Tente de novo mais tarde.', 429);
  // A trava do dia conta SÓ as erradas: olha antes, e só a errada gasta. Se a
  // certa contasse, 25 IPs com 8 chutes cada trancariam o dono até amanhã.
  if (!await peekRateLimit(env, `global:${slug}`, 'previa-dia', PREVIA_TENTATIVAS_POR_DIA, 86400)) return jsonErr('Muitas tentativas hoje. Tente amanhã.', 429);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  const secret = signingSecret(env);
  const senha = typeof body.senha === 'string' ? body.senha.normalize('NFC').trim().slice(0, 100) : '';
  if (!evento || !secret || !evento.previaSenha || !senha || !(await senhaPreviaConfere(evento.previaSenha, senha))) {
    await checkRateLimit(env, `global:${slug}`, 'previa-dia', PREVIA_TENTATIVAS_POR_DIA, 86400);
    return jsonErr('Senha errada.', 403);
  }
  const ttl = PREVIA_COOKIE_DIAS * 86400;
  const token = await signToken(secret, { purpose: 'previa', scope: `${evento.slug}:${marcaDaSenha(evento)}`, ttlSecs: ttl });
  const res = jsonOk({ ok: true, url: `/galeria/${evento.slug}` });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.append('Set-Cookie', `previa_${evento.slug}=${token}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`);
  return res;
}

// ---------------------------------------------------------------------------
// Busca nas fotos (v3.7) — ver src/busca.js e docs/ROSTO.md
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Editora do álbum (v3.8.1): uma senha à parte, para a Mag. Vale SÓ para o
// álbum dela: ver antes do lançamento como dona, ocultar foto, escolher a
// capa de um evento e "Atualizar agora". Nada do painel. Mesma mecânica da
// prévia (hash com sal; cookie assinado, sem sessão guardada; trocar a senha
// derruba quem estava dentro), com finalidade e cookie próprios.
// ---------------------------------------------------------------------------
const EDITORA_COOKIE_DIAS = 30;

/**
 * Aplica a senha nova da editora (ou a tira) ao evento. '' = ok.
 * @param {any} body
 * @param {Evento} evento
 */
export async function aplicaSenhaEditora(body, evento) {
  if (body.editoraRemover === true) { evento.editoraSenha = ''; return ''; }
  if (typeof body.editoraSenhaNova !== 'string' || !body.editoraSenhaNova) return '';
  const senha = body.editoraSenhaNova.normalize('NFC').trim();
  if (senha.length < 8 || senha.length > 100) return 'A senha da editora precisa ter de 8 a 100 caracteres.';
  if (evento.previaSenha && await senhaPreviaConfere(String(evento.previaSenha), senha)) return 'A senha da editora tem de ser diferente da senha da prévia.';
  evento.editoraSenha = await hashSenhaPrevia(senha);
  return '';
}

/** @param {Evento} e */
const marcaDaEditora = e => marcaDoHash(e.editoraSenha);

/**
 * Esta visita é a editora (cookie da senha da editora) deste álbum?
 * @param {Request} request
 * @param {Env} env
 * @param {Evento | undefined} evento
 */
export async function temEditora(request, env, evento) {
  if (!evento) return false;
  // O evento só para aprovados (v6.3.0) é um evento do álbum: a editora do
  // álbum é a editora dele também (aprova os pedidos, oculta foto, vê antes).
  if (evento.accessType === 'aprovacao' && evento.albumPai && evento.albumPai !== evento.slug) {
    const pai = (await getEvents(env)).find(e => e.slug === evento.albumPai);
    if (pai && await temEditora(request, env, pai)) return true;
  }
  const marca = marcaDaEditora(evento);
  const secret = signingSecret(env);
  if (!marca || !secret) return false;
  const nome = `editora_${String(evento.slug).replace(/[^a-z0-9-]/g, '')}`;
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${nome}=([^;]+)`));
  if (!m) return false;
  return (await verifyToken(secret, m[1], { purpose: 'editora', scope: `${evento.slug}:${marca}` })).ok;
}

/**
 * Dono (sessão do painel) ou editora deste álbum? Para as ações que a editora
 * também pode fazer (ocultar foto, capa do evento).
 * @param {Request} request
 * @param {Env} env
 * @param {unknown} slug
 * @returns {Promise<Response | null>} null = pode
 */
async function autorizaNoAlbum(request, env, slug) {
  const erro = await checkAuth(request, env);
  if (!erro) return null;
  if (erro.status !== 401 || typeof slug !== 'string') return erro;
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  return (await temEditora(request, env, evento)) ? null : erro;
}

/**
 * POST /api/editora/entrar (formulário da página /entrar do domínio do
 * álbum): senha certa = cookie de EDITORA_COOKIE_DIAS dias e volta ao álbum.
 * Mesmos limites da prévia. Sem JS: responde com redirecionamento.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleEditoraEntrar(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  /** @type {Record<string, string>} */
  let corpo;
  try { corpo = Object.fromEntries(new URLSearchParams(await lerTexto(request, CORPO_FORMULARIO_MAX))); } catch { corpo = {}; }
  const slug = corpo.slug || '';
  const volta = (/** @type {string} */ q) => new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `/entrar?${q}`, 'Cache-Control': 'no-store' } });
  if (!validateSlug(slug)) return volta('erro=1');
  if (!await checkRateLimit(env, ip, 'editora', PREVIA_TENTATIVAS_POR_IP_HORA, 3600)) return volta('erro=muitas');
  if (!await peekRateLimit(env, `global:${slug}`, 'editora-dia', PREVIA_TENTATIVAS_POR_DIA, 86400)) return volta('erro=muitas');
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  const secret = signingSecret(env);
  const senha = typeof corpo.senha === 'string' ? corpo.senha.normalize('NFC').trim().slice(0, 100) : '';
  if (!evento || !secret || !evento.editoraSenha || !senha || !(await senhaPreviaConfere(String(evento.editoraSenha), senha))) {
    await checkRateLimit(env, `global:${slug}`, 'editora-dia', PREVIA_TENTATIVAS_POR_DIA, 86400);
    return volta('erro=1');
  }
  const ttl = EDITORA_COOKIE_DIAS * 86400;
  const token = await signToken(secret, { purpose: 'editora', scope: `${evento.slug}:${marcaDaEditora(evento)}`, ttlSecs: ttl });
  const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: '/', 'Cache-Control': 'no-store' } });
  res.headers.append('Set-Cookie', `editora_${evento.slug}=${token}; Path=/; Max-Age=${ttl}; HttpOnly; Secure; SameSite=Lax`);
  return res;
}

// ---------------------------------------------------------------------------
// Evento só para aprovados (v6.3.0) — src/acesso.js, src/ui/acesso.js e o guia
// em docs/ALBUM.md, "Evento só para a turma"
// ---------------------------------------------------------------------------
/**
 * O álbum com domínio próprio onde o evento aparece: `{ dominio, slug, titulo, linha }`, ou null.
 * @param {Evento} event
 */
function albumDoEvento(event) {
  const pai = paiDoAlbum(event.slug) || String(event.albumPai || '');
  const achado = Object.entries(DOMINIOS_DE_ALBUM).find(([, a]) => a.slug === pai);
  return achado ? { dominio: achado[0], ...achado[1] } : null;
}

/**
 * Dono (sessão do painel) ou editora (a do álbum vale) de um evento só para
 * aprovados, com o D1 ligado. Devolve o evento, ou a resposta de erro.
 * @param {Request} request
 * @param {Env} env
 * @param {unknown} slug
 * @returns {Promise<{ event: Evento } | Response>}
 */
async function autorizaNoAcesso(request, env, slug) {
  if (typeof slug !== 'string' || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !aprovacaoLigada(event)) return jsonErr('Não encontrado.', 404);
  const erro = await autorizaNoAlbum(request, env, slug);
  if (erro) return erro;
  if (!env.CONSENT_DB) return jsonErr('O banco de dados (D1) não está ligado neste Worker.', 503);
  return { event };
}

/** @param {Record<string, any>} dados */
function jsonSemCache(dados) {
  const res = jsonOk(dados);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

/**
 * A tela do cadeado: quem chega à galeria do evento sem acesso. Também é aqui
 * que o aparelho aprovado troca o pedido pelo cookie de acesso (e volta para
 * o mesmo endereço, já com ele).
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} event
 * @param {URL} url
 * @param {string} nonce
 */
async function respondeCadeado(request, env, event, url, nonce) {
  const slug = String(event.slug);
  const album = albumDoEvento(event);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  // No site principal, leva ao endereço do evento no domínio do álbum: o
  // cookie de acesso mora lá (cookie é por domínio), e um aprovado que abrisse
  // o link de fotos.lucafchala.com pediria acesso de novo. Só nos domínios de
  // produção: no `wrangler dev` (localhost) a página responde ali mesmo.
  if (album && host !== album.dominio && /(^|\.)lucafchala\.com$/.test(host)) {
    const resto = url.pathname.replace(/^\/galeria\/[^/]+/, '');
    return redirect(`https://${album.dominio}/${slug}${resto}${url.search}`);
  }
  const secret = signingSecret(env);
  const db = env.CONSENT_DB;
  const naRaizDoAlbum = !!album && host === album.dominio;
  // O método "Aprovação" de um projeto comum (#136): os textos sem "festa" e
  // "turma", e o "voltar" leva às outras formas de entrar (a mesma página).
  const generico = !exigeAprovacao(event);
  const base = {
    slug, titulo: String(event.title || slug), linha: album ? album.linha : '', nonce, generico,
    voltar: generico ? url.pathname : naRaizDoAlbum ? '/' : album ? `https://${album.dominio}/` : '/',
    marca: album ? marcaDoAlbum(album.slug) : null,
  };
  /**
   * @param {import('./ui/acesso.js').EstadoDoCadeado} estado
   * @param {Record<string, any>} [extra]
   * @param {string[]} [cookies]
   */
  const responde = (estado, extra = {}, cookies = []) => {
    // Só a tela que pede acesso abre a câmera (a confirmação do rosto, ao vivo).
    const camera = estado === 'pedir' || estado === 'recusado';
    const res = new Response(paginaDoCadeadoHTML({ ...base, estado, ...extra }), { status: 200, headers: adminHtmlSecurityHeaders(nonce, { camera }) });
    for (const c of cookies) res.headers.append('Set-Cookie', c);
    return res;
  };
  if (!secret || !db || !env.FOTOS_R2) return responde('indisponivel');
  if (event.comingSoon && await leAcesso(request, secret, event)) return responde('aprovado-em-breve');
  // O desafio da confirmação do rosto é sorteado AQUI e vai dentro do escopo
  // do token do formulário: o pedido só passa com o mesmo desafio que a
  // página mostrou (handleAcessoPedir).
  const formulario = async () => {
    const desafio = sorteiaDesafio();
    return { formToken: await mintFormToken(env, `acesso:${slug}:${desafio}`), desafio, siteKey: TURNSTILE_SITE_KEY, emBreve: event.comingSoon === true };
  };
  const pedidoId = await pedidoDoAparelho(request, secret, slug);
  if (!pedidoId) return responde('pedir', await formulario());
  /** @type {import('./acesso.js').PedidoDeAcesso | null} */
  let pedido;
  try {
    pedido = await lePedidoDeAcesso(db, slug, pedidoId);
    if (pedido && pedido.status === 'pendente') return responde('aguardando', { nome: pedido.nome });
    // Entregue antes também: a resposta com o cookie pode ter se perdido (entregaAcesso).
    if (pedido && pedido.status === 'aprovado') {
      const acesso = await entregaAcesso(db, slug, pedidoId);
      if (acesso) {
        const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `${url.pathname}${url.search}`, 'Cache-Control': 'no-store' } });
        res.headers.append('Set-Cookie', await cookieDeAcesso(secret, event, acesso));
        res.headers.append('Set-Cookie', apagaCookieDoPedido(slug));
        return res;
      }
    }
  } catch (e) {
    noteDegraded('acesso: o pedido não pôde ser lido', slug, e);
    return responde('indisponivel');
  }
  return responde(pedido && pedido.status === 'recusado' ? 'recusado' : 'pedir', await formulario(), [apagaCookieDoPedido(slug)]);
}

/**
 * POST /api/acesso/pedir { slug, nome, recado, quadros: [3 JPEG base64],
 * desafio, aceite, busca, form_token, turnstileToken } — o pedido com a
 * confirmação do rosto (os três quadros da câmera ao vivo). A ordem: isca,
 * desafio e token do formulário (o desafio vai no escopo do token: não dá para
 * trocar), limite por IP (generoso: a turma pode pedir toda junta do Wi-Fi da
 * escola), Turnstile, validação, teto de pendentes e a gravação. Com `busca`
 * (a página da 6.6.0, cujo aceite inclui a busca ao enviar), o quadro de
 * frente vai à Rekognition e quem aparece nas fotos da festa entra na hora
 * (aprovaSeAparece): a resposta traz `aprovado` e o cookie de acesso. Sem ela,
 * ou sem achar, o pedido fica para quem aprova, e o dono recebe o aviso.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 */
export async function handleAcessoPedir(request, env, ctx) {
  const body = await readJsonBody(request, ACESSO_CORPO_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (typeof slug !== 'string' || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // A isca: robô que preenche tudo leva um "ok" e nada é gravado.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true });
  const secret = signingSecret(env);
  if (!secret) return jsonErr('O pedido de acesso está fora do ar agora. Tente mais tarde.', 503);
  const desafio = body.desafio;
  if (!desafioValido(desafio)) return jsonErr('A página ficou aberta muito tempo. Recarregue e tente de novo.', 400);
  const t = await verifyToken(secret, String(body.form_token || ''), {
    purpose: 'form', scope: `acesso:${slug}:${desafio}`, ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
  });
  if (!t.ok) return jsonErr(t.reason === 'too-fast' ? 'Envio rápido demais. Espere um instante e tente de novo.' : 'A página ficou aberta muito tempo. Recarregue e tente de novo.', 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await checkRateLimit(env, ip, 'acesso-pedir', ACESSO_PEDIDOS_IP_HORA, 3600)) return jsonErr('Muitos pedidos daqui agora. Tente de novo daqui a pouco.', 429);
  if (!await verifyTurnstile(String(body.turnstileToken || ''), env)) return jsonErr('A verificação de segurança falhou. Tente de novo.', 403);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !aprovacaoLigada(event)) return jsonErr('Não encontrado.', 404);
  if (body.aceite !== true) return jsonErr('Marque a autorização das fotos.', 400);
  const nome = nomeLimpo(body.nome);
  if (!nome) return jsonErr('Escreva o seu nome completo.', 400);
  const quadros = quadrosDoPedido(body.quadros);
  if (!quadros) return jsonErr('As fotos do rosto não chegaram direito. Faça a confirmação de novo.', 400);
  if (!env.CONSENT_DB || !env.FOTOS_R2) return jsonErr('O pedido de acesso está fora do ar agora. Tente mais tarde.', 503);
  if (await contaPendentes(env.CONSENT_DB, slug) >= ACESSO_PENDENTES_MAX) return jsonErr('Há pedidos demais esperando agora. Tente de novo mais tarde.', 503);
  const id = await pedeAcesso(env, {
    slug, nome, recado: recadoLimpo(body.recado), aparelho: descreveAparelho(request.headers.get('User-Agent')),
    quadros: quadros.map(q => q.bytes), desafio,
  });
  // A prova do aceite (LGPD, art. 8º, §2º): o texto exato da caixa, que inclui
  // a busca do rosto nas fotos da festa (dado biométrico, art. 11, I), a data,
  // a versão dos Termos e o nome digitado. SEM IP nem rede: o pedido promete
  // não guardar IP (Privacidade 3.4), e o registro segue a mesma promessa.
  // `busca: true` vem da página nova (6.6.0), que mostra o aceite com a busca
  // ao enviar; a página aberta antes mostrou o texto antigo e não ganha busca.
  const comBusca = body.busca === true;
  // Num projeto comum (método "Aprovação", #136) o texto é o do projeto, não o da festa.
  registraAceite(request, env, ctx, event, { alvo: 'acesso', texto: comBusca ? (exigeAprovacao(event) ? ACESSO_ACEITE : ACESSO_ACEITE_PROJETO) : ACESSO_ACEITE_V1, declaracao: null, nome, termos: false, semRede: true });
  const auto = comBusca ? await aprovaSeAparece(env, event, id, quadros[0].b64, secret) : null;
  const res = jsonSemCache(auto ? { ok: true, aprovado: true, fotos: auto.fotos, ...(auto.minhas ? { minhas: auto.minhas } : {}) } : { ok: true, aprovado: false });
  res.headers.append('Set-Cookie', await cookieDoPedido(secret, slug, id));
  if (auto) res.headers.append('Set-Cookie', auto.cookie);
  // Ficou para quem aprova: o dono fica sabendo (no máximo um e-mail a cada 15 min).
  else ctx?.waitUntil(avisaPedidoEsperando(env, event).catch(e => console.error('acesso: aviso do pedido falhou', e)));
  return res;
}

/**
 * Aprovação automática (6.6.0, pedido do dono: "aprove automático todo mundo
 * que tem fotos no evento"): o quadro de frente vai à Rekognition (a mesma
 * conferência de "Procurar nas fotos da festa") e, se a pessoa aparece em ao
 * menos uma foto da festa, o pedido é aprovado na hora (a mesma aprovação do
 * dono: apaga os quadros, respeita o limite de aparelhos) e o acesso já sai
 * nesta resposta. Qualquer outra coisa (não aparece, saiu da busca, sem
 * índice, AWS fora, teto do dia) deixa o pedido para quem aprova. O dono
 * aceitou o risco de alguém segurar a foto de um formando na frente da
 * câmera ("se alguém estiver segurando o filho, aí é isso").
 * @param {Env} env @param {Evento} event @param {string} id @param {string} frente base64
 * @param {string} secret
 * @returns {Promise<{ fotos: number, cookie: string, minhas?: { resultados: any[], faces: string[] } } | null>}
 */
async function aprovaSeAparece(env, event, id, frente, secret) {
  if (event.buscaRosto !== true) return null;
  const cred = credAws(env);
  if (!cred) return null;
  if (!await checkRateLimit(env, 'site', 'acesso-conferencia', ACESSO_CONFERENCIAS_DIA, 86400)) return null;
  const slug = String(event.slug);
  /** @type {D1Database} */
  const db = /** @type {D1Database} */ (env.CONSENT_DB);
  try {
    const conferencia = await conferePresenca(cred, await alvoDaConferencia(env, event), frente);
    await gravaConferencia(db, slug, id, conferencia);
    if (!('fotos' in conferencia) || conferencia.fotos < 1) return null;
    const r = await aprova(env, event, id, { auto: true });
    if (!r.ok) return null;
    const a = await entregaAcesso(db, slug, id);
    if (!a) return null;
    return { fotos: conferencia.fotos, cookie: await cookieDeAcesso(secret, event, a), ...(await minhasFotos(env, event, frente, cred)) };
  } catch (e) {
    console.error('acesso: a aprovação automática falhou; o pedido fica para quem aprova', e);
    return null;
  }
}

/**
 * As fotos da pessoa liberada na hora (6.6.1, pedido do dono: "se tiver a
 * cara da pessoa, já mostre as fotos do buscar por rosto"): a mesma busca de
 * "Achar minhas fotos pelo rosto" (buscaPorRosto, com as ocultas e o álbum de
 * hoje), no formato que a galeria guarda no aparelho. A festa já abre em
 * "minhas fotos", sem outra selfie. Falhou: só não vem (o acesso vale igual).
 * @param {Env} env @param {Evento} event @param {string} frente base64
 * @param {NonNullable<ReturnType<typeof credAws>>} cred
 * @returns {Promise<{ minhas?: { resultados: any[], faces: string[] } }>}
 */
async function minhasFotos(env, event, frente, cred) {
  const slug = String(event.slug);
  try {
    let temSair = true;
    try { temSair = (await env.FOTOS.get(`rosto-sair:${slug}`, { cacheTtl: 60 })) !== null; } catch { temSair = true; }
    const ajuste = await ajusteDoAlbum(env, slug);
    const r = await buscaPorRosto(cred, slug, frente, [...normalizaOcultas(/** @type {any} */ (event).fotosOcultas), ...ajuste.fora], { temSair });
    if (r.tipo !== 'ok' || !r.resultados.length) return {};
    return { minhas: { resultados: await comChaveDaFoto(env, slug, comOAlbumDeHoje(r.resultados, ajuste)), faces: (r.faces || []).slice(0, 4) } };
  } catch (e) {
    console.error('acesso: as fotos da pessoa liberada não vieram', e);
    return {};
  }
}

/**
 * O álbum pai da festa entra na conferência (quem saiu da busca lá fica fora
 * aqui) quando ele tem a busca ligada. Uma regra para a conferência pedida
 * por quem aprova e para a automática.
 * @param {Env} env @param {Evento} event
 * @returns {Promise<{ slug: string, pai: string, paiTemSair: boolean }>}
 */
async function alvoDaConferencia(env, event) {
  const slug = String(event.slug);
  const pai = typeof event.albumPai === 'string' ? event.albumPai : '';
  const paiComBusca = !!pai && (await getEvents(env)).some(e => e.slug === pai && e.buscaRosto === true);
  let paiTemSair = true;
  if (paiComBusca) try { paiTemSair = (await env.FOTOS.get(`rosto-sair:${pai}`, { cacheTtl: 60 })) !== null; } catch { paiTemSair = true; }
  return { slug, pai: paiComBusca ? pai : '', paiTemSair };
}

/**
 * Um pedido ficou para quem aprova: e-mail ao dono, no máximo um a cada 15
 * min por evento (o resumo diário segue no cron). Sem nome de ninguém.
 * @param {Env} env @param {Evento} event
 */
async function avisaPedidoEsperando(env, event) {
  const slug = String(event.slug);
  if (!await checkRateLimit(env, 'site', `acesso-aviso:${slug}`, 1, 900)) return;
  const pendentes = await contaPendentes(/** @type {D1Database} */ (env.CONSENT_DB), slug);
  if (!pendentes) return;
  await sendPedidosDeAcessoAlert(env, [{ titulo: String(event.title || slug), novos: 1, pendentes, link: `${SITE_URL}/acesso/${slug}` }], { imediato: true });
}

/**
 * GET /api/acesso/painel?slug= — os pedidos, as pessoas e a lista (dono e editora).
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleAcessoPainel(request, env, url) {
  const a = await autorizaNoAcesso(request, env, url.searchParams.get('slug'));
  if (a instanceof Response) return a;
  return jsonSemCache(await painelDoAcesso(/** @type {D1Database} */ (env.CONSENT_DB), a.event));
}

/**
 * GET /api/acesso/selfie/<slug>/<id>[?q=2|3] — um quadro de um pedido PENDENTE, só para
 * o dono e a editora. Sem cache em lugar nenhum.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} id
 */
export async function handleAcessoSelfie(request, env, slug, id) {
  const a = await autorizaNoAcesso(request, env, slug);
  if (a instanceof Response) return a;
  if (!idValido(id) || !env.FOTOS_R2) return jsonErr('Não encontrada.', 404);
  // ?q=2 e ?q=3: os outros quadros da confirmação do rosto.
  const q = new URL(request.url).searchParams.get('q');
  const n = q === '2' ? 2 : q === '3' ? 3 : 1;
  const obj = await env.FOTOS_R2.get(chaveDaSelfie(slug, id, n));
  if (!obj) return jsonErr('Não encontrada.', 404);
  return new Response(obj.body, { headers: { ...dataSecurityHeaders('image/jpeg'), 'Cache-Control': 'no-store, private', 'Cross-Origin-Resource-Policy': 'same-origin' } });
}

/**
 * POST /api/acesso/decidir { slug, id, decisao: 'aprovar' | 'recusar' }.
 * Decidir apaga os três quadros na hora.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoDecidir(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  if (!idValido(body.id)) return jsonErr('Pedido inválido.', 400);
  const r = body.decisao === 'aprovar' ? await aprova(env, a.event, body.id)
    : body.decisao === 'recusar' ? await recusa(env, a.event.slug, body.id)
      : null;
  if (!r) return jsonErr('Decisão inválida.', 400);
  return r.ok ? jsonSemCache({ ok: true }) : jsonErr(r.erro, r.status);
}

/**
 * POST /api/acesso/conferir { slug, id } — "Procurar nas fotos da festa": o
 * quadro de frente do pedido vai à Rekognition (uma busca na coleção da festa
 * e, se o álbum pai tem a busca, a saída lá), só quando o dono ou a editora
 * pedem. Nada fica na AWS. O resultado fica gravado no pedido; pedir de novo
 * só chama a AWS quando a resposta não foi firme (podeConferirDeNovo). Limite
 * por IP e teto diário do site inteiro (ACESSO_CONFERENCIAS_DIA): o custo.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoConferir(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  if (!idValido(body.id)) return jsonErr('Pedido inválido.', 400);
  const slug = String(a.event.slug);
  const pedido = await lePedidoDeAcesso(/** @type {D1Database} */ (env.CONSENT_DB), slug, body.id);
  if (!pedido || pedido.status !== 'pendente') return jsonErr('Pedido não encontrado.', 404);
  const antes = leConferencia(pedido.conferencia);
  if (!podeConferirDeNovo(antes)) return jsonSemCache({ conferencia: antes });
  if (a.event.buscaRosto !== true) return jsonErr('A busca pelo rosto está desligada neste projeto. Ligue no painel para procurar nas fotos.', 409);
  const cred = credAws(env);
  if (!cred) return jsonErr('A busca pelo rosto não está configurada neste site.', 503);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await checkRateLimit(env, ip, 'acesso-conferir', 120, 3600)) return jsonErr('Muitas conferências seguidas. Espere um pouco.', 429);
  if (!await checkRateLimit(env, 'site', 'acesso-conferencia', ACESSO_CONFERENCIAS_DIA, 86400)) return jsonErr('O limite de conferências de hoje acabou. Amanhã volta.', 429);
  const frente = await quadroDeFrente(env, slug, pedido.id);
  if (!frente) return jsonErr('A foto deste pedido não está mais aqui.', 404);
  const conferencia = await conferePresenca(cred, await alvoDaConferencia(env, a.event), frente);
  await gravaConferencia(/** @type {D1Database} */ (env.CONSENT_DB), slug, pedido.id, conferencia);
  return jsonSemCache({ conferencia });
}

/**
 * POST /api/acesso/conferido { slug, id } — "Está certo" num liberado sozinho
 * (6.6.0): quem aprova conferiu os quadros, e eles saem do R2.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoConferido(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  return (await confereLiberado(env, String(a.event.slug), body.id)) ? jsonSemCache({ ok: true }) : jsonErr('Pedido não encontrado.', 404);
}

/**
 * POST /api/acesso/liberar { slug, aparelho } — o aparelho perde o acesso e
 * sai do limite da pessoa (celular novo).
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoLiberar(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  return (await liberaAparelho(env, a.event.slug, body.aparelho)) ? jsonSemCache({ ok: true }) : jsonErr('Aparelho não encontrado.', 404);
}

/**
 * POST /api/acesso/cancelar { slug, pessoa } — a pessoa perde o acesso em
 * todos os aparelhos.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoCancelar(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  return (await cancelaPessoa(env, a.event.slug, body.pessoa)) ? jsonSemCache({ ok: true }) : jsonErr('Pessoa não encontrada.', 404);
}

/**
 * POST /api/acesso/lista { slug, nomes } — a lista de formandos (texto, um
 * nome por linha). Fica no D1, nunca no repositório.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoLista(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  const lista = normalizaLista(body.nomes);
  await gravaLista(/** @type {D1Database} */ (env.CONSENT_DB), a.event.slug, lista);
  return jsonSemCache({ ok: true, lista });
}

/**
 * POST /api/acesso/fechar-todos { slug, confirma: 'FECHAR' } — o botão de
 * emergência: a geração do evento sobe (todo cookie emitido para de valer na
 * hora) e todo mundo fica cancelado no D1. Quem quiser voltar pede de novo.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleAcessoFecharTodos(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (body.confirma !== 'FECHAR') return jsonErr('Confirme escrevendo FECHAR.', 400);
  const a = await autorizaNoAcesso(request, env, body.slug);
  if (a instanceof Response) return a;
  const events = await getEvents(env, true);
  const ev = events.find(e => e.slug === a.event.slug);
  if (!ev) return jsonErr('Não encontrado.', 404);
  ev.acessoGeracao = (Math.floor(Number(ev.acessoGeracao)) || 0) + 1;
  await saveEvents(env, events);
  await fechaTodosNoD1(/** @type {D1Database} */ (env.CONSENT_DB), ev.slug);
  return jsonSemCache({ ok: true, geracao: ev.acessoGeracao });
}

/**
 * GET /acesso/<slug> — a página de quem aprova. No domínio do álbum, quem não
 * é dono nem editora vai para /entrar; no site, para o painel.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 */
export async function handleAcessoPagina(request, env, slug, url, nonce) {
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !aprovacaoLigada(event)) return notFound();
  const album = albumDoEvento(event);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (await autorizaNoAlbum(request, env, slug)) return redirect(album && host === album.dominio ? '/entrar' : '/dashboard');
  const voltar = album && host === album.dominio ? `/${slug}` : `/galeria/${slug}`;
  return new Response(paginaDosPedidosHTML({ slug, titulo: String(event.title || slug), linha: album ? album.linha : '', voltar, nonce, marca: album ? marcaDoAlbum(album.slug) : null }), { status: 200, headers: adminHtmlSecurityHeaders(nonce) });
}

/**
 * "Você entrou como Fulano" (v6.3.0): o nome da pessoa aprovada deste
 * aparelho, no evento só para aprovados. '' para o dono, a editora, outro tipo
 * de projeto ou se o D1 não responder (a página abre do mesmo jeito).
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} event
 * @param {boolean} dono
 */
async function quemEntrou(request, env, event, dono) {
  if (dono || !aprovacaoLigada(event) || !env.CONSENT_DB) return '';
  const a = await leAcesso(request, signingSecret(env), event);
  if (!a) return '';
  try { return await nomeDaPessoa(env.CONSENT_DB, String(event.slug), a.pessoa); } catch { return ''; }
}

/**
 * O cron diário: poda os pedidos parados (a selfie sai junto) e manda ao dono
 * no máximo um e-mail por dia com os pedidos novos que esperam decisão.
 * @param {Env} env
 */
export async function acessoDoCron(env) {
  if (!env.CONSENT_DB) return;
  const poda = await podaPedidos(env);
  if (poda.recusados) console.log(`acesso: ${poda.recusados} pedido(s) parados há ${ACESSO_PEDIDO_VALIDADE_DIAS} dias recusados, selfies apagadas`);
  const resumo = await resumoDoDia(env.CONSENT_DB);
  if (!resumo.length) return;
  const eventos = await getEvents(env);
  const itens = resumo.map(r => {
    const ev = eventos.find(e => e.slug === r.slug);
    // O e-mail vai ao dono: o link é o do site principal, onde a sessão dele
    // vale (no domínio do álbum, /acesso pede a senha da editora).
    return { titulo: String(ev?.title || r.slug), novos: r.novos, pendentes: r.pendentes, link: `${SITE_URL}/acesso/${r.slug}` };
  });
  await sendPedidosDeAcessoAlert(env, itens);
}

/**
 * A busca por texto e "coisas" vale para este projeto? Mesmo portão da busca
 * pelo rosto: álbum público, opção marcada, banco presente, e antes do
 * lançamento só o dono.
 * @param {Env} env
 * @param {Evento | undefined} evento
 * @param {boolean} [dono]
 */
export function buscaTextoAtiva(env, evento, dono = false) {
  return !!evento && evento.buscaTexto === true && !isRestrictedAccess(evento) && (dono || albumLancado(evento)) && !!env.CONSENT_DB;
}

/**
 * GET /api/busca?slug=&q= — as fotos do álbum com todas as palavras (no texto
 * lido ou nas "coisas"). Só D1: nenhuma chamada à Amazon por visita.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleBusca(request, env, url) {
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (await portaoDoProjeto(request, env, evento) !== 'ok') return jsonErr('Não encontrado.', 404);
  const dono = evento && !albumLancado(evento) ? (!!(await verifySession(env, request)) || await temPrevia(request, env, evento) || await temEditora(request, env, evento) || (exigeAprovacao(evento) && !!(await temAcesso(request, env, evento, signingSecret(env))))) : false;
  if (!buscaTextoAtiva(env, evento, dono)) return jsonErr('Não encontrado.', 404);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ficha = await takeToken(env, ip, 'busca-fotos', BUSCA_IP_BUCKET);
  if (!ficha.ok) return tooManyRequests(ficha.retryAfter);
  const termos = termosDaBusca(url.searchParams.get('q'));
  /** @type {{ cap: string, id: string }[]} */
  let resultados;
  try {
    if (termos.length) {
      // As fotos que sumiram do álbum continuam na tabela (v6.0.0: nada é
      // apagado só porque sumiu) e saem aqui; a movida ganha o capítulo de hoje.
      const ajuste = await ajusteDoAlbum(env, slug);
      const fora = new Set([...normalizaOcultas(/** @type {any} */ (evento).fotosOcultas), ...ajuste.fora]);
      resultados = comOAlbumDeHoje(await buscaNasFotos(/** @type {D1Database} */ (env.CONSENT_DB), slug, termos, fora), ajuste);
    } else resultados = [];
  } catch (e) {
    noteDegraded('busca nas fotos falhou', String(slug), e);
    return jsonErr('A busca não respondeu agora. Tente de novo em instantes.', 503);
  }
  const res = jsonOk({ termos, resultados: await comChaveDaFoto(env, slug, resultados) });
  res.headers.set('Cache-Control', 'private, max-age=60');
  return res;
}

/**
 * Os autores "da turma" de um projeto: o da linha `*` dos créditos (foto fora
 * de pasta de fotógrafo) e os das pastas de envio (chave com "!"). Sem linha
 * `*`, o autor padrão é o dono (AUTOR_PADRAO), que não é turma. O e-mail da
 * moderação diz quais marcadas são da turma, para o dono olhar essas primeiro.
 * @param {Evento} evento
 */
export function autoresDaTurma(evento) {
  const texto = normalizaCreditos(evento.galeriaCreditos);
  const mapa = parseCreditos(evento.galeriaCreditos);
  /** @type {Set<string>} */
  const out = new Set();
  if (/^\*\s*=/m.test(texto) && mapa.has('*')) out.add(/** @type {string} */ (mapa.get('*')));
  for (const [k, nome] of mapa) if (k.startsWith('!')) out.add(nome);
  return out;
}

/**
 * Este pedido é do indexador? O token dele (secret ROSTO_INDEXADOR_TOKEN, 32+
 * caracteres) no cabeçalho X-Rosto-Indexador. UM lugar para as três rotas que
 * o aceitam: ler as páginas do álbum (podeVerGaleria), mandar o que leu das
 * fotos (/api/busca/indexar) e guardar o próprio estado (/api/busca/estado).
 * @param {Request} request
 * @param {Env} env
 */
function indexadorAutorizado(request, env) {
  const token = String(env.ROSTO_INDEXADOR_TOKEN || '');
  const pedido = request.headers.get('X-Rosto-Indexador') || '';
  return token.length >= 32 && !!pedido && timingSafeEqual(pedido, token);
}

/**
 * GET /api/busca/estado?slug= e POST /api/busca/estado { slug, vistas,
 * descritas, qualidade } — a memória do indexador entre execuções (v3.8.8,
 * src/busca.js). Só com o token dele; sem o token, o 404 de rota inexistente.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleBuscaEstado(request, env, url) {
  if (!indexadorAutorizado(request, env)) return notFound();
  const grava = request.method === 'POST';
  const body = grava ? await readJsonBody(request, CORPO_INDEXADOR_MAX) : null;
  if (grava && !body) return jsonErr('JSON inválido.', 400);
  const slug = grava ? /** @type {Record<string, any>} */ (body).slug : url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const eventos = await getEvents(env);
  if (!eventos.some(e => e.slug === slug)) return jsonErr('Projeto não encontrado.', 404);
  if (grava) {
    const gravado = await gravaEstadoDoIndexador(env, slug, body);
    return jsonOk({ ok: true, vistas: gravado.vistas.length, descritas: gravado.descritas.length });
  }
  // Além do estado: se a busca pelo rosto está LIGADA neste projeto (desligada,
  // o indexador não indexa rosto nenhum) e as fotos OCULTAS no painel — só
  // estas saem do índice na hora (v6.0.0); a que só sumiu da lista espera
  // ROSTO_AUSENTE_DIAS. `geracao`/`geracaoPedida` seguem na resposta para o
  // indexador antigo, mas desde a 6.0.0 nada as usa para apagar o índice.
  const evento = /** @type {any} */ (eventos.find(e => e.slug === slug));
  const pedida = await geracaoDoIndice(env, slug);
  const estado = await leEstadoDoIndexador(env, slug);
  // `leituras` só vem quando o projeto tem o campo: ausente, o indexador usa a global.
  const leituras = normalizaBuscaLeituras(evento.buscaLeituras);
  return jsonOk({ ...estado, ...(leituras ? { leituras } : {}), geracao: Math.max(estado.geracao, pedida), geracaoPedida: pedida, rosto: evento.buscaRosto === true, texto: evento.buscaTexto === true, ocultas: normalizaOcultas(evento.fotosOcultas) });
}

/**
 * POST /api/busca/erro { slug?, erros: [{ tipo, mensagem, vezes }] } — o
 * indexador guarda a mensagem INTEIRA dos erros, que o log público do Actions
 * não pode levar (R1, #299). Só com o token dele; sem o token, o 404 de rota
 * inexistente. Só o dono lê, no painel (GET /api/rosto/saidas).
 * @param {Request} request
 * @param {Env} env
 */
export async function handleBuscaErro(request, env) {
  if (!indexadorAutorizado(request, env)) return notFound();
  const body = await readJsonBody(request, CORPO_INDEXADOR_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug == null || body.slug === '' ? '' : body.slug;
  if (slug && !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const gravados = await gravaErrosDoIndexador(env, errosDoIndexadorLimpos(body.erros, slug));
  return jsonOk({ ok: true, gravados });
}

/**
 * GET /api/rosto/saidas?slug= — só o dono: quem saiu da busca pelo rosto deste
 * álbum (a data e quantos rostos a saída apagou; nenhuma foto, nenhum nome) e,
 * se a busca está desligada, quando o índice será apagado.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleRostoSaidas(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // Os erros do indexador deste álbum e os que pararam a execução antes de
  // chegar a um álbum (slug vazio), com a mensagem inteira: só o dono vê (R1).
  const errosIndexador = (await leErrosDoIndexador(env)).filter(e => e && (e.slug === slug || e.slug === ''));
  // Quanto falta da leitura dos rostos deste álbum: o indexador conta
  // no fim de cada execução; sem contagem (nunca rodou), `progresso` é null.
  const { progresso } = await leEstadoDoIndexador(env, slug);
  const res = jsonOk({ saidas: await listaSaidas(env, slug), apagaEm: await indiceSeraApagadoEm(env, slug), apagaBloqueado: !ROSTO_APAGA_INDICE, tetoDoDia: ROSTO_SAIR_POR_DIA, errosIndexador, progresso });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

/**
 * GET /api/rosto/progresso — só o dono: a conta da leitura dos rostos de cada
 * projeto com a busca pelo rosto ligada (total, pendentes) e se o token que
 * dispara o indexador está configurado. Alimenta o cartão e o topo da edição.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRostoProgresso(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const projetos = await progressoDosProjetos(env, await getEvents(env));
  const res = jsonOk({ projetos, token: !!tokenDeDisparo(env), aviso: tokenDeDisparo(env) ? '' : 'token do indexador não configurado' });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

/**
 * POST /api/rosto/indexar { slug } — só o dono: pede ao GitHub uma rodada do
 * indexador só para este projeto. No máximo um pedido por projeto a cada 2 min.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRostoIndexar(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento) return jsonErr('Projeto não encontrado.', 404);
  if (evento.buscaRosto !== true && evento.buscaTexto !== true) return jsonErr('A busca está desligada neste projeto.', 400);
  if (!tokenDeDisparo(env)) return jsonErr('Token do indexador não configurado (segredo GH_ACTIONS_TOKEN no Worker).', 503);
  const chave = `rosto:disparo:${slug}`;
  if (await env.FOTOS.get(chave)) return jsonErr('Indexação já pedida há pouco. Espere 2 minutos.', 429);
  const r = await disparaIndexador(env, { slug });
  if (r.motivo === 'rodando') return jsonOk({ ok: true, rodando: true, mensagem: 'Já tem uma indexação rodando.' });
  if (!r.ok) return jsonErr('O GitHub não aceitou o pedido. Tente de novo em instantes.', 502);
  await env.FOTOS.put(chave, '1', { expirationTtl: DISPARO_PROJETO_S });
  return jsonOk({ ok: true, rodando: false, mensagem: 'Indexação pedida.' });
}

/**
 * POST /api/rosto/desfazer { slug, id } — só o dono: desfaz UMA saída (alguém
 * tirou outra pessoa da busca). A marca sai do índice e o indexador refaz o
 * índice do álbum na próxima execução (custa uma indexação por foto).
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRostoDesfazer(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (!validateSlug(body.slug)) return jsonErr('Projeto inválido.', 400);
  const cred = credAws(env);
  if (!cred) return jsonErr('As chaves da AWS não estão no Worker.', 503);
  try {
    if (!await desfazUmaSaida(env, cred, body.slug, String(body.id || ''))) return jsonErr('Saída não encontrada.', 404);
  } catch (e) {
    noteDegraded('desfazer saída da busca falhou', errMessage(e).replace(/\s+/g, ' ').slice(0, 160), e);
    return jsonErr('A AWS não respondeu agora. Tente de novo em alguns minutos.', 503);
  }
  return jsonOk({ ok: true });
}

/**
 * POST /api/busca/indexar — o indexador (GitHub Actions, com o token dele)
 * manda o que a Rekognition leu de um lote de fotos e as que saíram do álbum.
 * Grava no D1; foto com marca de moderação NOVA vai para o e-mail do dono,
 * que decide se oculta (nada é escondido sozinho, v3.8.12). Uma foto que já
 * foi marcada antes não é avisada de novo.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleBuscaIndexar(request, env, ctx) {
  if (!indexadorAutorizado(request, env)) return notFound();
  const db = env.CONSENT_DB;
  if (!db) return jsonErr('Banco indisponível.', 503);
  const body = await readJsonBody(request, CORPO_INDEXADOR_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento) return jsonErr('Projeto não encontrado.', 404);
  const itens = (Array.isArray(body.itens) ? body.itens : []).slice(0, BUSCA_LOTE_MAX).map(itemDaBusca).filter(x => x !== null);
  const remover = [...new Set((Array.isArray(body.remover) ? body.remover : []).filter((/** @type {unknown} */ x) => typeof x === 'string' && /^[A-Za-z0-9_-]{10,200}$/.test(x)))].slice(0, BUSCA_LOTE_MAX);
  // Chegaram fotos novas ao índice: a marca que faz "minhas fotos" se
  // atualizar nos aparelhos de quem já buscou (v3.8.3) e o aviso no celular de
  // quem pediu (v3.8.4). "Nova" = ainda não estava na busca (uma releitura do
  // álbum inteiro não vira "3.500 fotos novas").
  if (itens.length) {
    try {
      const ja = await db.prepare(`SELECT foto FROM busca_foto WHERE slug = ? AND foto IN (${itens.map(() => '?').join(',')})`).bind(slug, ...itens.map(i => i.foto)).all();
      const existentes = new Set((/** @type {any[]} */ (ja.results || [])).map(r => String(r.foto)));
      const chegaram = itens.filter(i => !existentes.has(i.foto));
      if (chegaram.length) {
        await env.FOTOS.put(`rosto-novas:${slug}`, String(Date.now()));
        await marcaFotosNovas(env, slug, chegaram.map(i => i.cap));
      }
    } catch (e) { noteDegraded('fotos novas: marca não gravada', String(slug), e); }
  }

  // Quais destas já foram marcadas antes (não esconde de novo).
  /** @type {Set<string>} */
  const jaMarcadas = new Set();
  if (itens.length) {
    const r = await db.prepare(`SELECT foto FROM busca_foto WHERE slug = ? AND moderacao != '' AND foto IN (${itens.map(() => '?').join(',')})`)
      .bind(slug, ...itens.map(i => i.foto)).all();
    for (const row of /** @type {any[]} */ (r.results || [])) jaMarcadas.add(String(row.foto));
  }
  const turma = autoresDaTurma(evento);
  const agora = new Date().toISOString();
  // A moderação só marca e avisa o dono (v3.8.12): nunca esconde sozinha.
  /** @type {{ id: string, cap: string, autor: string, rotulos: string, daTurma: boolean }[]} */
  const novas = [];
  const stmts = itens.map(i => {
    const nova = !!i.moderacao && !jaMarcadas.has(i.foto);
    if (nova) novas.push({ id: i.foto, cap: i.cap, autor: i.autor, rotulos: i.moderacao, daTurma: turma.has(i.autor) });
    return db.prepare(`INSERT INTO busca_foto (slug, foto, cap, autor, texto, coisas, moderacao, escondida, em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug, foto) DO UPDATE SET cap = excluded.cap, autor = excluded.autor, texto = excluded.texto, coisas = excluded.coisas,
      moderacao = excluded.moderacao, escondida = MAX(busca_foto.escondida, excluded.escondida), em = excluded.em`)
      .bind(slug, i.foto, i.cap, i.autor, i.texto, i.coisas, i.moderacao, 0, agora);
  });
  if (remover.length) stmts.push(db.prepare(`DELETE FROM busca_foto WHERE slug = ? AND foto IN (${remover.map(() => '?').join(',')})`).bind(slug, ...remover));
  if (stmts.length) await db.batch(stmts);

  if (novas.length) {
    ctx.waitUntil(sendModeracaoEmail(env, { titulo: String(evento.title || slug), slug, origem: origemDoAlbum(slug), fotos: novas })
      .catch(e => noteDegraded('moderação: e-mail ao dono falhou', String(slug), e)));
  }
  return jsonOk({ ok: true, gravadas: itens.length, removidas: remover.length, marcadas: novas.length });
}

/**
 * GET /api/destaque (JSON) e /destaque.js (o script do aviso). CORS aberto e
 * recurso cross-origin: os outros sites (inclusive de outro domínio) leem.
 * @param {Env} env
 * @param {'json' | 'js'} tipo
 */
async function handleDestaque(env, tipo) {
  const corpo = tipo === 'js' ? DESTAQUE_EMBED_JS : JSON.stringify(destaqueParaApi(albumEmDestaque(await getEvents(env))));
  return new Response(corpo, {
    headers: {
      ...dataSecurityHeaders(tipo === 'js' ? 'text/javascript; charset=utf-8' : 'application/json; charset=utf-8', { store: true }),
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=300',
    },
  });
}

// 429 com o tempo de espera: no cabeçalho padrão (Retry-After) e no corpo,
// que é o que o script da página lê para mostrar a contagem e tentar de novo
// sozinho — uma vez, na hora certa, em vez de martelar.
/**
 * @param {number} retryAfter segundos
 */
function tooManyRequests(retryAfter) {
  const res = jsonOk({ error: 'Muita gente acessando agora. Tentando de novo em instantes.', retryAfter }, 429);
  res.headers.set('Retry-After', String(retryAfter));
  return res;
}

// O último recurso do portão do Drive: um código de 6 dígitos por e-mail, para
// quem não passa pelo Turnstile (VPN, bloqueador que quebra o desafio) ou
// esgotou as tentativas. O objetivo do site é a foto chegar — este caminho
// existe para que nenhuma pessoa de verdade fique sem.
//
// Nada é guardado: a resposta é um token HMAC sobre (slug, código, prazo) que
// NÃO contém o código — só quem recebeu o e-mail fecha a assinatura. O e-mail
// em si não vai para o KV nem para o D1; só o hash dele vira nome do objeto do
// limite por endereço. Os limites (por IP, por endereço e o teto do dia, que
// protege a franquia do Resend dividida com suporte e remoção) estão em
// config.js.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleDriveCode(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const slug = String(body.slug || '').slice(0, 60);
  if (!slug || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);

  const secret = signingSecret(env);
  if (!secret || !env.RESEND_API_KEY) return jsonErr('Verificação por e-mail indisponível no momento.', 503);

  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  if (!EMAIL_RE.test(email)) return jsonErr('E-mail inválido.', 400);
  // Apelido (+etiqueta) recusado; pontos do Gmail contam como um endereço só
  // (emailCanonico). Antes de qualquer limite: recusar aqui não gasta ficha.
  const canonico = emailCanonico(email);
  if (!canonico.ok) return jsonErr('Use o seu e-mail sem o "+…" (apelido): o código vai para o mesmo lugar.', 400);

  // O mesmo nonce da página que o portão exige: o código só sai para quem
  // carregou ESTA página, não para um script chamando a API direto.
  const nonceCheck = await verifyToken(secret, String(body.driveNonce || ''), {
    purpose: 'drive', scope: slug, ttlSecs: DRIVE_NONCE_TTL_SECS,
  });
  if (!nonceCheck.ok) {
    return nonceCheck.reason === 'expired'
      ? jsonErr('Esta página expirou. Recarregue para continuar.', 410)
      : jsonErr('Requisição inválida. Recarregue a página e tente novamente.', 403);
  }

  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  if (!albumAbertoAoPublico(event)) return jsonErr('As fotos ainda não estão disponíveis.', 403);
  if (await portaoDoProjeto(request, env, event) !== 'ok') return jsonErr('As fotos ainda não estão disponíveis.', 403);

  // Do mais barato ao mais caro de gastar: IP, endereço, teto do dia.
  const porIp = await takeToken(env, ip, 'drive-code', EMAIL_CODE_SEND_BUCKET);
  if (!porIp.ok) return tooManyRequests(porIp.retryAfter);
  if (!await checkRateLimit(env, await sha256Hex(canonico.chave), 'drive-code-to', EMAIL_CODE_PER_ADDRESS_PER_HOUR, 3600)) {
    return jsonErr('Já enviamos códigos para este e-mail há pouco. Confira a caixa de entrada e o spam.', 429);
  }
  if (!await checkRateLimit(env, 'conta', 'drive-code-dia', EMAIL_CODE_DAILY_CAP, 86400)) {
    noteDegraded('código por e-mail esgotado hoje', `teto de ${EMAIL_CODE_DAILY_CAP}/dia atingido — volta na virada UTC`);
    return jsonErr('A verificação por e-mail atingiu o limite de hoje. Me chame no WhatsApp que eu libero.', 503);
  }
  // E o teto do dia do site inteiro (v3.8.9): o código por e-mail ficava fora
  // dele, e somado aos outros passava da franquia do Resend.
  if (!await cotaDeEmail(env)) {
    return jsonErr('A verificação por e-mail atingiu o limite de hoje. Me chame no WhatsApp que eu libero.', 503);
  }

  const code = codigoAleatorio();
  const token = await signToken(secret, { purpose: 'drive-email', scope: `${slug}|${code}`, ttlSecs: EMAIL_CODE_TTL_SECS });

  try {
    await sendDriveCodeEmail(env, { to: email, code, eventTitle: event.title || slug, ttlMin: Math.round(EMAIL_CODE_TTL_SECS / 60) });
  } catch (e) {
    noteDegraded('código por e-mail não saiu', umaLinhaErro(e));
    ctx?.waitUntil(sendErrorAlert(env, e, { path: 'POST /api/drive-code' }).catch(() => {}));
    return jsonErr('Não foi possível enviar o e-mail agora. Tente de novo em instantes ou me chame no WhatsApp.', 502);
  }
  return jsonOk({ ok: true, token, ttl: EMAIL_CODE_TTL_SECS });
}

// Seis dígitos uniformes. Nada de `x % 1e6`: 2^32 não é múltiplo de 1e6 e o
// resto puxaria para os menores valores (CodeQL js/biased-cryptographic-random).
// Cada dígito sai de 4 bits (0–15, máscara de potência de 2 — sem viés) e
// valores ≥ 10 são descartados.
function codigoAleatorio() {
  let code = '';
  const buf = new Uint8Array(16);
  while (code.length < 6) {
    crypto.getRandomValues(buf);
    for (const b of buf) {
      for (const d of [b & 0x0f, b >> 4]) {
        if (d < 10 && code.length < 6) code += String(d);
      }
    }
  }
  return code;
}

/** @param {unknown} e */
function umaLinhaErro(e) {
  return String(e instanceof Error ? e.message : e).replace(/\s+/g, ' ').slice(0, 160);
}

// ---------------------------------------------------------------------------
// Controle de acesso por projeto (#136, src/controle.js) e validade (#441)
// ---------------------------------------------------------------------------
// O dono liga qualquer combinação de senha, código por e-mail (para quem está
// na lista dele) e pedido com aprovação; a pessoa entra por QUALQUER um. Sem
// nenhum ligado, nada muda. Quem decide é `portaoDoProjeto`, UMA função: a
// galeria, a página do projeto, as fotos (/f/), o link do Drive, as buscas e
// todas as APIs da galeria passam por ela (direto, ou por `podeVerGaleria`).
// A validade fecha a galeria para o público sem apagar nada.

/**
 * Senha do controle e as gerações. A senha vem em `controleSenhaNova` (só
 * quando o dono digita uma) ou `controleSenhaRemover`; o hash é o mesmo da
 * prévia (PBKDF2). Desligar o e-mail derruba os cookies dele (a geração
 * sobe), para religar depois não ressuscitar quem já tinha entrado.
 * @param {Record<string, any>} body
 * @param {Record<string, any>} evento modificado aqui
 * @param {Record<string, any> | null} antes o evento antes da edição
 * @returns {Promise<string>} a mensagem de erro, ou ''
 */
export async function aplicaControle(body, evento, antes) {
  if (body.controleSenhaRemover === true) evento.controleSenha = '';
  else if (typeof body.controleSenhaNova === 'string' && body.controleSenhaNova) {
    const senha = body.controleSenhaNova.normalize('NFC').trim();
    if (senha.length < CONTROLE_SENHA_MIN || senha.length > 100) return `A senha de entrada precisa ter de ${CONTROLE_SENHA_MIN} a 100 caracteres.`;
    evento.controleSenha = await hashSenhaPrevia(senha);
  }
  if (antes && antes.controleEmail === true && evento.controleEmail !== true) {
    evento.controleGeracaoEmail = (Math.floor(Number(antes.controleGeracaoEmail)) || 0) + 1;
  }
  return '';
}

/**
 * Grava a lista de e-mails e domínios do projeto (D1) quando o painel a manda
 * (`controleEmails`, texto). Sem o campo, a lista não muda (só acompanha uma
 * troca de endereço). A lista que ENCOLHE sobe a geração do e-mail: quem saiu
 * da lista perde o cookie. Devolve a resposta de erro, ou null.
 * @param {Env} env
 * @param {Record<string, any>} body
 * @param {Record<string, any>} evento o evento novo (a geração pode subir aqui)
 * @param {Record<string, any> | null} antes
 * @returns {Promise<Response | null>}
 */
async function salvaListaDoControle(env, body, evento, antes) {
  /** @type {D1Database | undefined} */
  const db = env.CONSENT_DB;
  const slugAntigo = antes ? String(antes.slug) : '';
  const trocouSlug = !!antes && slugAntigo !== evento.slug;
  if (body.controleEmails === undefined) {
    if (!trocouSlug || !db) return null;
    try {
      const l = await leListaDeEmails(db, slugAntigo);
      if (l.length) { await gravaListaDeEmails(db, evento.slug, l); await gravaListaDeEmails(db, slugAntigo, []); }
    } catch (e) { noteDegraded('controle: a lista de e-mails não acompanhou a troca de endereço', evento.slug, e); }
    return null;
  }
  const nova = normalizaListaDeEmails(body.controleEmails);
  if (!nova.ok) return jsonErr(nova.erro, 400);
  if (!db) return nova.entradas.length ? jsonErr('O banco de dados (D1) não está ligado neste Worker: a lista de e-mails não pode ser salva.', 503) : null;
  try {
    const velha = await leListaDeEmails(db, slugAntigo || evento.slug);
    const chaves = new Set(nova.entradas.map(x => x.k));
    if (velha.some(x => !chaves.has(x.k))) evento.controleGeracaoEmail = (Math.floor(Number(evento.controleGeracaoEmail)) || 0) + 1;
    await gravaListaDeEmails(db, evento.slug, nova.entradas);
    if (trocouSlug) await gravaListaDeEmails(db, slugAntigo, []);
  } catch (e) {
    noteDegraded('controle: a lista de e-mails não foi salva', evento.slug, e);
    return jsonErr('Não foi possível salvar a lista de e-mails agora. Tente de novo em instantes.', 503);
  }
  return null;
}

/**
 * Esta visita já entrou no controle de acesso (cookie de senha ou de e-mail
 * válido, ou aparelho aprovado pelo método "Aprovação")?
 * @param {Request} request @param {Env} env @param {Evento} evento
 */
async function entrouNoControle(request, env, evento) {
  const secret = signingSecret(env);
  if (await leControle(request, secret, evento)) return true;
  return metodosDoControle(evento).aprovacao && !!(await temAcesso(request, env, evento, secret));
}

/**
 * A porta do projeto, a pergunta de TODA rota que mostra ou entrega foto:
 * `ok` (passa), `vencida` (a galeria passou da validade) ou `entrada` (o
 * projeto pede senha, código ou aprovação). O dono logado e a editora sempre
 * passam; o indexador da busca não passa por aqui (podeVerGaleria o libera
 * antes, com o token dele).
 * @param {Request} request @param {Env} env @param {Evento | undefined | null} evento
 * @returns {Promise<'ok' | 'vencida' | 'entrada'>}
 */
export async function portaoDoProjeto(request, env, evento) {
  if (!evento) return 'ok';
  const vencida = validadeDaGaleria(evento).estado === 'vencida';
  if (!vencida && !controleLigado(evento)) return 'ok';
  if (await verifySession(env, request) || await temEditora(request, env, evento)) return 'ok';
  if (vencida) return 'vencida';
  return await entrouNoControle(request, env, evento) ? 'ok' : 'entrada';
}

/**
 * A resposta da porta quando ela NÃO deixa passar (a página vencida, ou a tela
 * de entrada); null quando passa. `?entrar=pedido` abre o pedido com a
 * confirmação do rosto (o método Aprovação), na mesma tela do evento só para
 * aprovados.
 * @param {Request} request @param {Env} env @param {Evento | undefined | null} evento @param {URL} url @param {string} nonce
 * @returns {Promise<Response | null>}
 */
async function respondeControle(request, env, evento, url, nonce) {
  if (!evento) return null;
  const porta = await portaoDoProjeto(request, env, evento);
  if (porta === 'ok') return null;
  const titulo = String(evento.title || evento.slug);
  if (porta === 'vencida') {
    const res = html(paginaVencidaHTML({ titulo, dia: validadeDaGaleria(evento).dia, nonce }), 410, nonce);
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }
  const metodos = metodosDoControle(evento);
  if (metodos.aprovacao && url.searchParams.get('entrar') === 'pedido') return await respondeCadeado(request, env, evento, url, nonce);
  const secret = signingSecret(env);
  const temPedido = metodos.aprovacao && !!(await pedidoDoAparelho(request, secret, String(evento.slug)));
  const res = new Response(paginaDeEntradaHTML({
    slug: String(evento.slug), titulo, nonce, metodos,
    formToken: await mintFormToken(env, `entrada:${evento.slug}`), siteKey: TURNSTILE_SITE_KEY,
    temPedido, emailIndisponivel: metodos.email && (!secret || !env.RESEND_API_KEY || !env.CONSENT_DB),
  }), { status: 200, headers: adminHtmlSecurityHeaders(nonce) });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * Os últimos dias da validade: a faixa "Disponível até DD/MM" na página.
 * @param {Response} res @param {Evento} evento
 * @returns {Promise<Response>}
 */
async function comFaixaDeValidade(res, evento) {
  const v = validadeDaGaleria(evento);
  if (v.estado !== 'aviso' || res.status !== 200 || !/text\/html/.test(res.headers.get('Content-Type') || '')) return res;
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'private, no-cache');
  return new Response(comAvisoDeValidade(await res.text(), v.dia), { status: res.status, headers });
}

/**
 * O que as três rotas públicas da entrada têm em comum: o corpo, o slug, o
 * segredo e o token do formulário (a página aberta, com idade mínima).
 * @param {Request} request @param {Env} env
 * @returns {Promise<{ body: Record<string, any>, slug: string, secret: string } | Response>}
 */
async function leEntrada(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = String(body.slug || '').slice(0, 60);
  if (!slug || !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const secret = signingSecret(env);
  if (!secret) return jsonErr('A entrada está fora do ar agora. Tente mais tarde.', 503);
  return { body, slug, secret };
}

/** @param {string} secret @param {string} slug @param {unknown} formToken */
async function formularioDaEntradaOk(secret, slug, formToken) {
  const t = await verifyToken(secret, String(formToken || ''), { purpose: 'form', scope: `entrada:${slug}`, ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS });
  if (t.ok) return null;
  return jsonErr(t.reason === 'too-fast' ? 'Envio rápido demais. Espere um instante e tente de novo.' : 'A página ficou aberta muito tempo. Recarregue e tente de novo.', 400);
}

/**
 * POST /api/entrada/senha { slug, senha, form_token, turnstileToken } — entra
 * pela senha do projeto. Só a senha ERRADA gasta o limite (por IP e por dia
 * do projeto): o público de um evento é um IP só (RETOMADA §5.12), e quem
 * acerta não pode esbarrar no limite de quem erra.
 * @param {Request} request @param {Env} env
 */
export async function handleEntradaSenha(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const lido = await leEntrada(request, env);
  if (lido instanceof Response) return lido;
  const { body, slug, secret } = lido;
  // A isca: robô que preenche tudo recebe a mesma recusa de uma senha errada.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonErr('Senha incorreta.', 403);
  const erroForm = await formularioDaEntradaOk(secret, slug, body.form_token);
  if (erroForm) return erroForm;
  if (!await peekRateLimit(env, ip, 'entrada-senha-ip', CONTROLE_SENHA_ERROS_IP_HORA, 3600)) return jsonErr('Muitas tentativas. Tente de novo mais tarde.', 429);
  if (!await peekRateLimit(env, `global:${slug}`, 'entrada-senha-dia', CONTROLE_SENHA_ERROS_DIA, 86400)) return jsonErr('Muitas tentativas hoje. Tente amanhã.', 429);
  if (!await verifyTurnstile(String(body.turnstileToken || ''), env)) return jsonErr('A verificação de segurança falhou. Recarregue e tente de novo.', 403);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  const senha = typeof body.senha === 'string' ? body.senha.normalize('NFC').trim().slice(0, 100) : '';
  const certa = !!evento && metodosDoControle(evento).senha && !!senha && await senhaPreviaConfere(evento.controleSenha, senha);
  if (!certa || !evento) {
    await checkRateLimit(env, ip, 'entrada-senha-ip', CONTROLE_SENHA_ERROS_IP_HORA, 3600);
    await checkRateLimit(env, `global:${slug}`, 'entrada-senha-dia', CONTROLE_SENHA_ERROS_DIA, 86400);
    return jsonErr('Senha incorreta.', 403);
  }
  const res = jsonOk({ ok: true });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.append('Set-Cookie', await cookieDeControle(secret, evento, 's'));
  return res;
}

/**
 * POST /api/entrada/codigo { slug, email, form_token, turnstileToken } — o
 * código de 6 dígitos por e-mail, só para quem está na lista do dono. A
 * resposta é SEMPRE a mesma, esteja o e-mail na lista ou não (um token que
 * não contém o código): o site não revela quem está na lista. A consulta à
 * lista e o envio acontecem depois da resposta, e os limites e o teto do dia
 * valem para todo mundo, listado ou não. O e-mail digitado não é guardado: só o
 * hash dele dá nome ao limite por endereço.
 * @param {Request} request @param {Env} env @param {ExecutionContext} [ctx]
 */
export async function handleEntradaCodigo(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const lido = await leEntrada(request, env);
  if (lido instanceof Response) return lido;
  const { body, slug, secret } = lido;
  if (!env.RESEND_API_KEY || !env.CONSENT_DB) return jsonErr('Verificação por e-mail indisponível no momento.', 503);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  if (!EMAIL_RE.test(email)) return jsonErr('E-mail inválido.', 400);
  const canonico = chaveDoEmail(email);
  if (!canonico.ok) return jsonErr('Use o seu e-mail sem o "+…" (apelido): o código vai para o mesmo lugar.', 400);
  const erroForm = await formularioDaEntradaOk(secret, slug, body.form_token);
  if (erroForm) return erroForm;
  const hash = (await sha256Hex(canonico.chave)).slice(0, 32);
  // A isca responde como se tivesse mandado (e não manda nada).
  const resposta = async (/** @type {string} */ code) => {
    const token = await signToken(secret, { purpose: 'entrada-email', scope: `${slug}|${hash}|${code}`, ttlSecs: CONTROLE_CODIGO_TTL_SECS });
    const res = jsonOk({ ok: true, token, ttl: CONTROLE_CODIGO_TTL_SECS });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  };
  if (honeypotTripped(body[HONEYPOT_FIELD])) return await resposta(codigoAleatorio());
  if (!await verifyTurnstile(String(body.turnstileToken || ''), env)) return jsonErr('A verificação de segurança falhou. Recarregue e tente de novo.', 403);
  // Do mais barato ao mais caro: IP, endereço, teto do dia (só olhado aqui:
  // quem gasta é o envio de verdade, mas a recusa é igual para todo mundo).
  const porIp = await takeToken(env, ip, 'entrada-code', EMAIL_CODE_SEND_BUCKET);
  if (!porIp.ok) return tooManyRequests(porIp.retryAfter);
  if (!await checkRateLimit(env, hash, 'entrada-code-to', EMAIL_CODE_PER_ADDRESS_PER_HOUR, 3600)) {
    return jsonErr('Já enviamos códigos para este e-mail há pouco. Confira a caixa de entrada e o spam.', 429);
  }
  if (!await peekRateLimit(env, 'conta', 'drive-code-dia', EMAIL_CODE_DAILY_CAP, 86400)) {
    noteDegraded('código por e-mail esgotado hoje', `teto de ${EMAIL_CODE_DAILY_CAP}/dia atingido — volta na virada UTC`);
    return jsonErr('A verificação por e-mail atingiu o limite de hoje. Tente amanhã ou use outra forma de entrar.', 503);
  }
  const code = codigoAleatorio();
  const resposta200 = await resposta(code);
  const trabalho = (async () => {
    try {
      const evento = (await getEvents(env)).find(e => e.slug === slug);
      if (!evento || !metodosDoControle(evento).email) return;
      const lista = await leListaDeEmails(/** @type {D1Database} */ (env.CONSENT_DB), slug);
      if (!emailNaLista(lista, email)) return;
      if (!await checkRateLimit(env, 'conta', 'drive-code-dia', EMAIL_CODE_DAILY_CAP, 86400)) { noteDegraded('código por e-mail esgotado hoje', `teto de ${EMAIL_CODE_DAILY_CAP}/dia atingido`); return; }
      if (!await cotaDeEmail(env)) return;
      await sendDriveCodeEmail(env, { to: email, code, eventTitle: String(evento.title || slug), ttlMin: Math.round(CONTROLE_CODIGO_TTL_SECS / 60) });
    } catch (e) {
      noteDegraded('código de entrada não saiu', umaLinhaErro(e));
      await sendErrorAlert(env, e, { path: 'POST /api/entrada/codigo' }).catch(() => {});
    }
  })();
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(trabalho); else await trabalho;
  return resposta200;
}

/**
 * POST /api/entrada/confirmar { slug, email, code, token } — troca o código
 * pelo cookie do projeto. Poucas tentativas: 5 por código, 15 por endereço em
 * 1 h, e um balde por IP. O mesmo erro para código errado e e-mail fora da lista.
 * @param {Request} request @param {Env} env
 */
export async function handleEntradaConfirmar(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const lido = await leEntrada(request, env);
  if (lido instanceof Response) return lido;
  const { body, slug, secret } = lido;
  const code = String(body.code || '').replace(/[^0-9]/g, '').slice(0, 6);
  if (code.length !== 6) return jsonErr('O código tem 6 números.', 400);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  const canonico = EMAIL_RE.test(email) ? chaveDoEmail(email) : { ok: false };
  const token = String(body.token || '');
  if (!canonico.ok || !('chave' in canonico)) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  const porIp = await takeToken(env, ip, 'entrada-confirma', EMAIL_CODE_VERIFY_BUCKET);
  if (!porIp.ok) return tooManyRequests(porIp.retryAfter);
  const hash = (await sha256Hex(canonico.chave)).slice(0, 32);
  const demais = () => jsonErr('Muitas tentativas com este código. Peça um novo.', 429);
  if (!await checkRateLimit(env, (await sha256Hex(token)).slice(0, 32), 'entrada-codigo-tok', CONTROLE_CODIGO_TENTATIVAS, CONTROLE_CODIGO_TTL_SECS)) return demais();
  if (!await checkRateLimit(env, hash, 'entrada-codigo-email', CONTROLE_CODIGO_TENTATIVAS_ENDERECO_HORA, 3600)) return demais();
  // Vencido é vencido, seja qual for o código digitado.
  const exp = parseInt(token.slice(0, Math.max(0, token.indexOf('.'))), 36);
  if (Number.isFinite(exp) && Math.floor(Date.now() / 1000) > exp) return jsonErr('O código expirou. Peça um novo.', 410);
  const chk = await verifyToken(secret, token, { purpose: 'entrada-email', scope: `${slug}|${hash}|${code}` });
  if (!chk.ok) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento || !metodosDoControle(evento).email) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  if (!env.CONSENT_DB) return jsonErr('Verificação por e-mail indisponível no momento.', 503);
  /** @type {boolean} */
  let naLista;
  try { naLista = emailNaLista(await leListaDeEmails(env.CONSENT_DB, slug), email); } catch (e) {
    noteDegraded('controle: a lista de e-mails não respondeu', slug, e);
    return jsonErr('Verificação por e-mail indisponível no momento.', 503);
  }
  if (!naLista) return jsonErr('Código incorreto. Confira o e-mail e tente de novo.', 403);
  const res = jsonOk({ ok: true });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.append('Set-Cookie', await cookieDeControle(secret, evento, 'e'));
  return res;
}

/**
 * GET /api/controle/lista?slug= — a lista de e-mails e domínios, para o painel
 * (só o dono). O painel a manda de volta em `controleEmails` ao salvar.
 * @param {Request} request @param {Env} env @param {URL} url
 */
export async function handleControleLista(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (!env.CONSENT_DB) return jsonErr('O banco de dados (D1) não está ligado neste Worker.', 503);
  try {
    const l = await leListaDeEmails(env.CONSENT_DB, slug);
    return jsonSemCache({ texto: l.map(x => x.t).join('\n'), total: l.length });
  } catch (e) {
    noteDegraded('controle: a lista de e-mails não foi lida', slug, e);
    return jsonErr('Não foi possível ler a lista agora.', 503);
  }
}

/**
 * POST /api/controle/encerrar { slug } — derruba todas as entradas por senha e
 * por e-mail do projeto (a geração sobe). Quem entrou por aprovação é
 * gerenciado em /acesso/<slug>.
 * @param {Request} request @param {Env} env
 */
export async function handleControleEncerrar(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = String(body.slug || '');
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const events = await getEvents(env, true);
  const ev = events.find(e => e.slug === slug);
  if (!ev) return jsonErr('Não encontrado.', 404);
  ev.controleGeracao = (Math.floor(Number(ev.controleGeracao)) || 0) + 1;
  await saveEvents(env, events);
  return jsonSemCache({ ok: true });
}

// O que o aceite liberou, para o registro de consentimento. 'full' e 'both'
// (principal + Instagram) são os valores de antes da pasta de vídeos e
// continuam iguais, para as linhas antigas e novas se lerem do mesmo jeito;
// com vídeos, entra '+videos' no fim.
/**
 * @param {import('./utils.js').Evento} event
 */
export function driveTarget(event) {
  const base = event.driveUrlInstagram ? 'both' : 'full';
  return event.driveUrlVideos ? `${base}+videos` : base;
}

// As concessões sem Turnstile deste IP na janela de 24 h: a conta do alerta de
// varredura (#147) e a do teto de álbuns restritos (#146). Uma função só, para
// as duas contas sobre o mesmo D1 não divergirem (um número no alerta, outro
// no teto). `outrosRestritos` deixa de fora o álbum pedido agora: reabrir um
// álbum que já conta não pode esbarrar no teto. Lança se o D1 falhar; quem
// chama decide o que isso significa.
/**
 * @param {D1Database} db
 * @param {string} ip
 * @param {string} [slugAtual]
 * @returns {Promise<{ slugs: number, total: number, restritos: number, outrosRestritos: number }>}
 */
async function concessoesSemTurnstile(db, ip, slugAtual = '') {
  const desde = new Date(Date.now() - NOSCRIPT_SWEEP_WINDOW_SECS * 1000).toISOString();
  const rede = ipParaLimite(ip);
  if (rede.endsWith('::/64')) {
    // IPv6 conta pelo /64, como o rate limit (#200): o provedor entrega um
    // /64 inteiro a UM cliente, e um script que troca o fim do endereço a
    // cada pedido não somava aqui. A coluna `ip` guarda o endereço como o
    // cliente apresentou (comprimido de jeitos diferentes), então o SQL não
    // consegue agrupar por prefixo: ele traz as concessões noscript da
    // janela que começam pelo mesmo primeiro grupo (LIKE, sem distinção de
    // caixa), e o /64 sai do mesmo ipParaLimite(). Sem migração, e o IP
    // completo continua na coluna para auditoria. Concessão sem Turnstile é
    // rara (é o caminho de quem tem o script bloqueado) e o teto limita o
    // pior caso.
    const { results } = await db.prepare(
      `SELECT ip, event_slug, access_type FROM image_use_consent
        WHERE turnstile_ok = 0 AND created_at >= ? AND ip LIKE ?
        LIMIT 5000`
    ).bind(desde, `${ip.split(':')[0]}:%`).all();
    const daRede = /** @type {{ ip: string, event_slug: string, access_type: string|null }[]} */ (results || [])
      .filter(r => ipParaLimite(r.ip) === rede);
    const restritos = new Set(daRede.filter(r => r.access_type === 'family' || r.access_type === 'private').map(r => r.event_slug));
    return {
      slugs: new Set(daRede.map(r => r.event_slug)).size,
      total: daRede.length,
      restritos: restritos.size,
      outrosRestritos: [...restritos].filter(s => s !== slugAtual).length,
    };
  }
  /** @type {Record<string, unknown> | null} */
  const linha = await db.prepare(
    `SELECT COUNT(DISTINCT event_slug) AS slugs, COUNT(*) AS total,
            COUNT(DISTINCT CASE WHEN access_type IN ('family', 'private') THEN event_slug END) AS restritos,
            COUNT(DISTINCT CASE WHEN access_type IN ('family', 'private') AND event_slug <> ? THEN event_slug END) AS outrosRestritos
       FROM image_use_consent
      WHERE ip = ? AND turnstile_ok = 0 AND created_at >= ?`
  ).bind(slugAtual, ip.slice(0, 64), desde).first();
  return {
    slugs: Number(linha?.slugs) || 0,
    total: Number(linha?.total) || 0,
    restritos: Number(linha?.restritos) || 0,
    outrosRestritos: Number(linha?.outrosRestritos) || 0,
  };
}

// Varredura pelo caminho noscript (#147): quantos projetos DISTINTOS este IP
// abriu sem Turnstile na janela. O limiar e o porquê de não contar volume num
// projeto só estão em config.js. Roda fora do caminho da resposta (waitUntil)
// e nunca lança: falhar aqui não pode afetar a entrega das fotos.
/**
 * @param {Env} env
 * @param {string} ip
 */
async function checkNoscriptSweep(env, ip) {
  if (!env.CONSENT_DB) return;
  try {
    const rede = ipParaLimite(ip);
    const conta = await concessoesSemTurnstile(env.CONSENT_DB, ip);
    if (conta.slugs < NOSCRIPT_SWEEP_MIN_SLUGS) return;
    await sendNoscriptSweepAlert(env, {
      // O /64 junto, quando for IPv6: é ele que vai numa regra de WAF.
      ip: rede.endsWith('::/64') ? `${ip} (rede ${rede})` : ip,
      slugs: conta.slugs,
      restritos: conta.restritos,
      total: conta.total,
      janelaHoras: Math.round(NOSCRIPT_SWEEP_WINDOW_SECS / 3600),
    });
  } catch (e) {
    noteDegraded('checagem de varredura noscript falhou', 'D1 não respondeu à contagem por IP; nenhum alerta sai enquanto isso', e);
  }
}

// O teto de álbuns restritos do caminho noscript (#146; o número e o porquê
// em config.js). Falha aberta, de propósito: sem D1, ou com ele fora, não há
// como contar, e o portão existe para a foto chegar. A falha vai para o
// /api/healthz, como a da checagem de varredura.
/**
 * @param {Env} env
 * @param {string} ip
 * @param {string} slug
 */
async function passouDoTetoDeRestritos(env, ip, slug) {
  if (!env.CONSENT_DB) return false;
  try {
    const { outrosRestritos } = await concessoesSemTurnstile(env.CONSENT_DB, ip, slug);
    return outrosRestritos >= NOSCRIPT_RESTRITOS_POR_IP;
  } catch (e) {
    noteDegraded('teto de álbuns restritos sem Turnstile falhou', 'D1 não respondeu à contagem por IP; o portão liberou sem contar', e);
    return false;
  }
}

/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleConsentExport(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  if (!env.CONSENT_DB) return jsonErr('Registro de consentimentos não configurado.', 503);

  const { results } = await env.CONSENT_DB.prepare(
    `SELECT ${CONSENT_COLS.join(', ')} FROM image_use_consent ORDER BY created_at DESC`
  ).all();
  const date = new Date().toISOString().split('T')[0];
  return csvResponse(`consentimentos-${date}.csv`, CONSENT_COLS, results || []);
}

// Retention: delete consent rows older than the window (~5 years, see
// CONSENT_RETENTION_DAYS). Runs in the daily cron.
/**
 * @param {Env} env
 */
async function pruneOldConsent(env) {
  if (!env.CONSENT_DB) return;
  const cutoff = new Date(Date.now() - CONSENT_RETENTION_DAYS * 86400_000).toISOString();
  await env.CONSENT_DB.prepare('DELETE FROM image_use_consent WHERE created_at < ?').bind(cutoff).run();
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
async function checkAuth(request, env) {
  // Falha FECHADA também com o KV fora — mas 503, não 401 e não 500. O 401
  // faria o painel achar que a sessão expirou e mandar o dono para um login
  // que falharia pelo mesmo motivo; o 500 dispararia um e-mail de "erro no
  // site" por clique. O 503 vira um aviso na tela, e a sessão segue intacta
  // para quando o KV voltar.
  let authed;
  try {
    authed = await verifySession(env, request);
  } catch (e) {
    noteKvFailure('leitura', e, 'verificação de sessão do painel');
    return jsonErr(PAINEL_INDISPONIVEL_MSG, 503);
  }
  if (!authed) return jsonErr('Não autorizado.', 401);
  return null;
}

// Corpo JSON que os handlers podem indexar sem medo, ou `null`.
//
// `request.json()` só LANÇA quando o texto não é JSON. `null`, `42` e `"oi"`
// são JSON perfeitamente válidos e passavam pelo `catch`, e aí a primeira
// leitura de propriedade (`body.slug`, `body[HONEYPOT_FIELD]`) lançava
// TypeError no corpo do handler — capturado só pelo catch-all do `fetch()`,
// que responde 500 e dispara e-mail de alerta ao dono.
//
// Ou seja: quatro bytes (`null`) num POST anônimo para /api/drive-link viravam
// um 500 e queimavam a janela de 15 min do alerta de erro, escondendo uma falha
// de verdade que acontecesse em seguida. Array também fica de fora: nenhum
// handler espera um, e `[].slug` é `undefined` silencioso.
//
// O corpo tem teto (v5.2.2): `max`, ou CORPO_JSON_MAX. Acima dele,
// CorpoGrandeDemais sobe até o roteador, que responde 413 — de propósito não
// vira `null`, para o visitante não ler "JSON inválido" num JSON válido.
/**
 * @param {Request} request
 * @param {number} [max]
 * @returns {Promise<Record<string, any>|null>}
 */
async function readJsonBody(request, max = CORPO_JSON_MAX) {
  let texto;
  try {
    texto = await lerTexto(request, max);
  } catch (e) {
    if (e instanceof CorpoGrandeDemais) throw e;
    return null;
  }
  try {
    const body = JSON.parse(texto);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    return /** @type {Record<string, any>} */ (body);
  } catch {
    return null;
  }
}

// Política de cabeçalhos mora em security.js; estes helpers só escolhem o
// perfil (HTML público, painel, ou dado). `nonce` é opcional para páginas de
// erro (404/500), que não têm script.
/**
 * @param {string} content
 * @param {number} [status]
 * @param {string} [nonce]
 * @param {{ driveFrame?: boolean, camera?: boolean }} [opcoes]
 */
function html(content, status = 200, nonce = '', opcoes) {
  return new Response(content, { status, headers: htmlSecurityHeaders(nonce, opcoes) });
}

/**
 * @param {string} content
 * @param {number} [status]
 * @param {string} [nonce]
 * @param {{ driveFrame?: boolean, camera?: boolean }} [opcoes]
 */
function adminHtml(content, status = 200, nonce = '', opcoes) {
  return new Response(content, { status, headers: adminHtmlSecurityHeaders(nonce, opcoes) });
}

/**
 * O desvio de um domínio de álbum, ou null quando a requisição segue o
 * roteamento normal (outro domínio, ou uma rota que responde igual lá).
 * @param {URL} url
 * @param {string} path
 * @param {Env} env
 * @param {Request} [request] para a prévia com senha (cookie)
 * @returns {Promise<Response | { servir: string } | null>} `servir`: a raiz
 *   mostra a galeria do álbum, sem redirecionar (o endereço fica o domínio)
 */
export async function rotaDoDominioDeAlbum(url, path, env, request) {
  const host = url.hostname.toLowerCase();
  const dominio = host.startsWith('www.') ? host.slice(4) : host;
  if (!Object.hasOwn(DOMINIOS_DE_ALBUM, dominio)) return null;
  if (host !== dominio) {
    return new Response(null, {
      status: 301,
      headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `https://${dominio}${url.pathname}${url.search}` },
    });
  }
  const album = DOMINIOS_DE_ALBUM[dominio];
  if (path === '/') {
    // Projeto ainda não criado (ou oculto): "em breve", não um 404. getEvents
    // tem cache de isolate — a raiz não paga uma leitura de KV por visita.
    let existe;
    /** @type {string} */
    let contagem = '';
    let previa = false;
    /** @type {Evento | undefined} */
    let ev;
    try {
      ev = (await getEvents(env)).find(e => e.slug === album.slug);
      existe = albumAbertoAoPublico(ev);
      // A contagem regressiva só com o interruptor ligado no painel: ela
      // revela a data a quem abrir o endereço (v3.5).
      if (ev && !existe && ev.lancarContagem === true && typeof ev.lancarEm === 'string') contagem = ev.lancarEm;
      // O easter egg da prévia (v3.7) só existe com senha cadastrada.
      previa = !!ev && !existe && !!ev.previaSenha;
    } catch { existe = true; }
    // Quem entrou pela senha da prévia vê o álbum na raiz, como vai ser depois
    // do lançamento.
    if (!existe && request && ev && (await temPrevia(request, env, ev) || await temEditora(request, env, ev))) return { servir: `/galeria/${album.slug}` };
    if (!existe) {
      const nonceEb = contagem || previa ? generateNonce() : '';
      const res = new Response(emBreveHTML({ ...album, contagem, nonce: nonceEb, previa }), { status: 200, headers: htmlSecurityHeaders(nonceEb) });
      // Com contagem, sem cache: na hora do lançamento a página recarrega e
      // tem de receber o redirecionamento para a galeria, não a cópia antiga.
      res.headers.set('Cache-Control', contagem || previa ? 'no-cache' : 'public, max-age=60');
      res.headers.set('X-Robots-Tag', 'noindex');
      return res;
    }
    // Lançado: a galeria NA RAIZ, sem redirecionar (v3.7.1, pedido do dono: o
    // endereço fica só "entrenos2026.com").
    return { servir: `/galeria/${album.slug}` };
  }
  // O endereço antigo da galeria leva à raiz: um endereço só para o álbum.
  if (path === `/galeria/${album.slug}`) {
    return new Response(null, { status: 301, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `/${url.search}` } });
  }
  // O robots.txt do domínio anuncia o sitemap do álbum, com os endereços de lá.
  if (path === '/robots.txt') return handleRobots(dominio, [`https://${dominio}/sitemap-galeria-${album.slug}.xml`]);
  // A chave do IndexNow também mora aqui: o aviso de entrenos2026.com só vale
  // com a chave publicada no próprio domínio (src/indexnow.js).
  if (path === INDEXNOW_CAMINHO) return respostaDaChave();
  // A editora do álbum (v3.8.1): entrar e sair, no próprio domínio.
  if (path === '/entrar') {
    const erro = url.searchParams.get('erro');
    const res = new Response(paginaDaEditora(album, erro), { status: 200, headers: htmlSecurityHeaders('') });
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  }
  if (path === '/sair') {
    const res = new Response(null, { status: 303, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: '/', 'Cache-Control': 'no-store' } });
    res.headers.append('Set-Cookie', `editora_${album.slug}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    return res;
  }
  // Mandar suas fotos (v4.0.0): "entrenos2026.com/enviar".
  if (path === '/enviar') return { servir: `/galeria/${album.slug}/enviar` };
  // O painel mora no domínio principal (é lá que o cookie da sessão vale).
  const ehPainel = path === '/dashboard' || path.startsWith('/dashboard/');
  if (ehPainel) return redirect(`${SITE_URL}/dashboard`);
  // Links curtos (v3.8.3): o evento mora em "entrenos2026.com/piauifut". O
  // endereço longo de antes leva ao curto (o ?foto= e o #foto= vão juntos: o navegador
  // mantém o fragmento no redirecionamento).
  const longo = /^\/galeria\/([a-z0-9-]+)\/([a-z0-9][a-z0-9-]*)$/.exec(path);
  if (longo && longo[1] === album.slug && (!request || request.method === 'GET')) {
    return new Response(null, { status: 301, headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: `/${longo[2]}${url.search}` } });
  }
  // As páginas de ajuda (v3.9.0): "entrenos2026.com/ajuda/rosto".
  const ajuda = /^\/ajuda(?:\/([a-z]+))?$/.exec(path);
  if (ajuda) return { servir: `/galeria/${album.slug}/ajuda${ajuda[1] ? `/${ajuda[1]}` : ''}` };
  if (path === '/numeros') return { servir: `/galeria/${album.slug}/numeros` };
  // Evento só para aprovados (v6.3.0): "entrenos2026.com/<slug>" (e o que vem
  // depois: capítulo, baixar, vídeo) é a galeria DELE, e "/acesso" é a página
  // de quem aprova. Antes do link curto de capítulo: um capítulo do álbum com
  // o mesmo nome do evento ficaria escondido (docs/ALBUM.md avisa).
  const primeiro = /^\/([a-z0-9][a-z0-9-]{0,80})(\/.*)?$/.exec(path);
  if (primeiro) {
    /** @type {Evento[]} */
    const filhos = await getEvents(env).then(l => filhosDoAlbum(l, album.slug), () => []);
    if (primeiro[1] === 'acesso' && !primeiro[2] && filhos.length) return { servir: `/acesso/${filhos[0].slug}` };
    const filho = filhos.find(f => f.slug === primeiro[1]);
    if (filho) return { servir: `/galeria/${filho.slug}${primeiro[2] || ''}` };
  }
  const curto = /^\/([a-z0-9][a-z0-9-]{0,80})$/.exec(path);
  if (curto && !RESERVED_SLUGS.has(curto[1])) return { servir: `/galeria/${album.slug}/${curto[1]}` };
  return null;
}

/**
 * A página /entrar do domínio do álbum: um campo de senha, sem script (o
 * formulário vai direto para POST /api/editora/entrar).
 * @param {{ slug: string, titulo: string }} album
 * @param {string | null} erro
 */
function paginaDaEditora(album, erro) {
  const msg = erro === 'muitas' ? 'Muitas tentativas. Espere um pouco e tente de novo.' : erro ? 'Senha errada.' : '';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex"><meta name="theme-color" content="${PALETA_ALBUM.bg}"><title>Entrar · ${escape(album.titulo)}</title>
<link rel="icon" type="image/svg+xml" href="/icon-entrenos.svg">
<style>*{box-sizing:border-box;margin:0}body{min-height:100vh;display:grid;place-items:center;padding:24px;background:${PALETA_ALBUM.bg};color:${PALETA_ALBUM.txt};font:16px/1.5 system-ui,sans-serif}
form{width:min(22rem,100%);display:flex;flex-direction:column;gap:.8rem}h1{font-size:1.4rem}p{color:${PALETA_ALBUM.txt2};font-size:.92rem}
input{min-height:48px;padding:0 1rem;border-radius:12px;border:1px solid ${PALETA_ALBUM.borda};background:${PALETA_ALBUM.card};color:${PALETA_ALBUM.txt};font:inherit;font-size:16px}
button{min-height:48px;border:0;border-radius:999px;background:${PALETA_ALBUM.sol};color:#141a33;font:inherit;font-weight:700;cursor:pointer}
.erro{color:#f0b46a}a{color:${PALETA_ALBUM.txt2};font-size:.85rem}</style></head><body>
<form method="post" action="/api/editora/entrar"><h1>${escape(album.titulo)}</h1><p>Entrada da editora do álbum.</p>
<input type="hidden" name="slug" value="${escape(album.slug)}">
<label><span class="sr" style="position:absolute;left:-9999px">Senha</span><input type="password" name="senha" autocomplete="current-password" required minlength="8" maxlength="100" placeholder="Senha" aria-label="Senha"></label>
${msg ? `<p class="erro" role="alert">${msg}</p>` : ''}<button type="submit">Entrar</button><a href="/">Voltar ao álbum</a></form></body></html>`;
}

/**
 * @param {string} location
 */
function redirect(location) {
  // Mesmo um 302 sai com os cabeçalhos de segurança: é uma resposta da nossa
  // origem e não há motivo para ela ser a exceção da regra.
  return new Response(null, {
    status: 302,
    headers: { ...dataSecurityHeaders('text/plain; charset=utf-8'), Location: location },
  });
}

/**
 * @param {any} data
 * @param {number} [status]
 */
function jsonOk(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: dataSecurityHeaders('application/json; charset=utf-8'),
  });
}

/**
 * @param {string} message
 * @param {number} [status]
 */
function jsonErr(message, status = 400) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: dataSecurityHeaders('application/json; charset=utf-8'),
  });
}

function handleManifest() {
  const manifest = {
    name: 'fotos · Luca F. Chala',
    short_name: 'fotos',
    description: 'Galeria de fotos de Luca F. Chala',
    // A galeria, não o painel: com `/dashboard` aqui, instalar o PWA a partir
    // da galeria abriria o app direto na tela de login do admin.
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: { ...dataSecurityHeaders('application/manifest+json', { store: true }), 'Cache-Control': 'public, max-age=86400' },
  });
}

const ICONES_PNG = Object.fromEntries(ICONES.map(i => [i.rota, i]));

/** @param {string} rota */
function handleIconePng(rota) {
  const icone = ICONES_PNG[rota];
  const bytes = Uint8Array.from(atob(icone.b64), c => c.charCodeAt(0));
  return new Response(bytes, {
    status: 200,
    headers: { ...dataSecurityHeaders('image/png', { store: true }), 'Cache-Control': 'public, max-age=604800' },
  });
}

function handleIcon() {
  const svg = ICON_SVG;
  return new Response(svg, {
    status: 200,
    headers: { ...dataSecurityHeaders('image/svg+xml', { store: true }), 'Cache-Control': 'public, max-age=604800' },
  });
}

// Static social-preview placeholder for events still marked "comingSoon" — a
// branded "em breve" card, so the cover (which is still subject to change)
// never gets baked into a link preview.
const COMING_SOON_OG_IMAGE_B64 = 'iVBORw0KGgoAAAANSUhEUgAABLAAAAJ2CAIAAADAIuwLAAA5xUlEQVR42u3dW4zd+WHY9/P//89tzmUunOF1yd0lV+LucleyJUuRHEuODTuKGxR+SJTEfspD0dpNigBO+1AUKBr0uQ9RjLopCtct0gugCAHWMiLbBWIpWq0kZCNpL9LeubyTQw5n5syZc+Zc/pc+/LL/jIfcXd7JIT+fhwU5PDNz5ndGmPnqd4tarVYFAACAR09sCAAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAAQQgAAMAjqbqLWzaO4zguiqIoikqlEkVRFEV5nuV54XUFAAB4aIMwSeLBYJjn+TVvT5rNZkhEAAAAHsIg7Pc3f/7nPv2f/MZXnn3m6YX5uaKo9DY2VlfX/sX/8/++8sprjUbj2lYEAABgdwdhFEXj8fif/Pf/3X/9e/+o0+0UeV7kRVEpsiyvtxfeefe9l1/+UbPZ9NICAAA8VEGYJEm/3/8vf+c//x/+x3+yfuXy1ZWrURTleZEkcRzH9Xp9PB57UQEAAB7CIEzTtNvt/u5/8Z+NNnp5nler1aIo2u2ZwXB45uy5/eOJlaIAAAAPYRDGcTwYDH/u0598/Mjh8WSSJEme5+1263vf/+F/9Y/+8aVLy41GI03TmZmZLMu8tAAAAA9TEEaVSrGwMN9sNkejURRFRVHUarX/+Q/+15+98Wa30xkMh1EUxbHLFQEAAG4gsnbLEy2KYjqdFkWRZ3lIwUqlEkXRdJpeXV2tVCpZnoe3eFEBAABuxO6YISyKol6vd7udfn9zdnZ2+zWDRVHMzc7Oz811Op08z4dbW+PxWBYCAAB8rKjVaj3gTzFJks3Nzd/8T//m//6//S+9Xq/RaHQ6nbIJoyja3Nycpmme5/Pz8//4v/lv/89/8X93Oh3bCAEAAD7arpkhrNVq8/PzURQlSbJjhrDT6VQqlSzLFubn6/X69n8FAABgdwdhpVKpVqtxo91pp0WlsrW1tf2fms1mNUnSLK3U2rVazYsKAADwkARhURRJkly4eOlb33yht7Gxb+/S5z/3C1mWhaNlqtXqiy99f2XlahzH7Xb71OnTO6YQAQAAuK5dsIcwSNNsOp0URfGLX/zCX/x//3o4HMZxnOd5u93+1a/8zZde+kH4a61er1WrXlcAAICPtWvaqVartmYa/f5m+5qCbbdaSRx3ut08z/K8MD0IAADwUAVhURRZnmd5nuf5jn/KP3h7luVeUQAAgBsUGwIAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAADscg/tHe5x/JdatyjcTwgAAPAIBGFRFJubg0rlPxZgtVqt1+tebwAAgIc2CKMomk6nS0uL/9f/8T+12q0sy4q86HY7f/wn//prv/8HMzMz195rDwAAIAgfEkVR1Ov1X/+1X5mdnUvTNM/zenvh5Mn3syyLoshLDgAA8NAGYWjCXq9fFJUQhHuSeLi15cUGAAB4+IOwUqkkSZwkSVEUURQlSbLjjBkAAAB2XxAWRSXP87AVMPzhuseH5n+ZI0YBAAB2fRBWk3im04njOI7jPM8bnXa1mux4TBRFnU670+mEJaNxo9NoNLzYAAAAfymdWq3WrnmuUZSm6cLCws99+vksy6OoUhSVJIlfffX11bW1arUapgHDoTK/8NmfrybVoiiKSlGr1c6fv/DW2++UjwEAAGA3BWHZhOPxePsbG43GjtIrimLrL58iEyfJTLOpBgEAAHZrEIYm3HFCzHW3CCZJXKlE2xPRDYQAAADb7cZDZYosyz72YVkm/wAAAD6KyxgAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAEFoCAAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAA11E1BAA8aqIouu7bi6IwOAAIQgB4CNsvz/PyD9dtvziOy/fa/o5CEQBBCAC7pgCLvywEXrVajeO4KIpms5kkyY7MK4piNBqFN06n0zIgoyiK47hMRHEIgCAEgAeuA0P7ZVlWFEUcx7VardFotFqter0+MzOTJEmj0QgdWKvVQhnu+CChA0MZ5nk+HA6n0+lwOByNRtPpNMuy7X0oDgF4GH6AtlotowDAru7APM/zPA/J12q1ut1uq9VqNpsh/MJjKtuWjJbThuXHKWcRw1/D2tHw1zzPp9PpeDze2trq9/uDwWA0GqVpGsowPFIZAiAIAeA+dGC1Wm23251OZ2FhYWZmplarlf8awu/2P1epUqlkWTYajdbX1zc2NobD4Xg8jqIoSZIyOwFAEALAXUzBLMuiKGq1WnNzc4uLi+12O47j0IfXrbIdUffRp4yWGVnOKO74UGFiMKwsXV1dXVtbGwwGaZomSXLdlagAIAgB4HZTMM/zLMuq1erc3Ny+ffvm5uaSJLluB24/CaYoijRNw8rPyWQSx/FwOAxrPrenYBRF7XY7TPc1Go1wCE34COVk447PEsdxeALD4XB5eXltbW08Hoc3ykIABCEA3MkUbDabi4uLS0tL7Xa7UqmE82PKtZrb5+7SNJ1MJv1+P+z9G4/H0+k0z/PQgR+2lDS8bxzH1Wo1ZOHMzEyj0eh0Oo1GI+xI3N6f4UOVn3c0Gl29enVlZWVzc1MWAiAIAeB2UzDUXaPR2L9//759+xqNRojDa3sszNT1er3Nzc3hcDiZTMpi3G7HcTLblXlZLhkNf0iSpFarzczMdDqdubm5drtdrVbLE03LE0dDBKZpevXq1UuXLm1ublpECoAgBIBbrMGwMe/gwYP79+9vNBpZluV5viPAsizb3NxcW1vr9/vlWtDtNwdWbvUU0O3vXp5SE8dxq9XqdDrz8/Ozs7O1Wu3aQK1WqyELz507NxqNwtJTWQiAIASAGyqxMPm2tLT02GOPtdvtMgWvXaK5tra2ubmZZVl44927IbD8yOXMYbvdnpubu+4S1pCF4/F4eXn54sWLYeujJgRAEALAx0jTtN1uP/744wsLC+WZoiHGQlbtOMRl+2WD9yxZQwGGey/KQ27iON6ehWEOczAYnD59em1tzQpSAAQhAHxoZYXJt/379x85ciQsvCxTMEmSSqXS6/UuXry4sbGRZVnoq8p9vRd+xzUYBw4cWFxcDDsJy38Nz3x5efns2bNpmpoqBEAQAsDOsgqHxxw7dmxhYWH7GtEwz7a5uXn27Nm1tbVKpfKgXQQfnkw4gLTT6Rw5cmT73Ga5gnQ4HJ48ebLX69VqNU0IgCAEgP8gTdOFhYVjx441Go3tlwRWq9XRaHTu3LmrV6+GWcEH+YCWsPuxUqnMzc0dPnx4dnY2TdNyBWm4iOLMmTMXL14sb8jw0gNwHyW1Ws0oAHAfCyrMrT3++OPHjh0Le/DKfIqi6NKlS++9916v1wvzhLviK4rjeDgcrqysTKfT2dnZarUaZjvzPK9UKouLizMzM+vr6+EMVd8DAAhCAB7RGgzHb37iE584ePDg9ssbarXa1tbWu+++e/HixUqlUq1Wd9nP1w92PK6trTWbzXa7HWowfMndbndubm5zc3M8HmtCAAQhAI9oDdZqtWeeeWZhYWE6nZbb7Wq12vLy8jvvvDMcDnf1z6kkSabT6ZUrV9I0nZ+fj+M4TBVmWdZsNvfs2bO5uTkcDjUhAIIQgEerBtM07Xa7J06caDabYdNgucvu5MmT586dC0G123fZhSsxer1ev9/vdrvNZjOsic3zPEmSffv2pWm6sbGhCQEQhAA8QjXY6XSeffbZarVabhqs1WqDweCtt95aW1t7yH48JUmytbV19erVRqPR7XbDPGGlUimKYnFxcTqdakIABCEAj1YNJklS1mC1Wl1fX3/77bdHo9FDeStDkiR5nq+srCRJMjs7W36BmhAAQQjAI12D5abByj1fJlreb3FvPleSJCsrK2maLi4uakIABCEAj3QNViqVWq126dKlkydPJklyL6/mCxv58jyP4/hejkO1Wt3Y2JhOp3v27CnfqAkBEIQAPMw1mOd5tVp99tln6/V6WYNxHL///vtnzpy59xdLZFnWbrdbrdZoNKrc26nCJEk2Njb6/f6ePXvKHC2KYs+ePf1+f2trSxMCIAgBeHiE+ySeeeaZdrtdnilar9dPnz59/vz5er1+j59PnudHjhx56qmn9u7d226319bW7vUP4CQZDoeDwWDfvn3bJ0X37NnT6/XcTwiAIATg4ZHn+bFjxxYXF8saDCtF7/3cYJirbLVaTz31VHhi3W53a2trc3PzHjdYaMLt+wnDsHQ6ndXV1fIkUgC4e2JDAMDdDrA0TQ8ePLh///7y9vlwikzYN3jvn1KYnAzPJPy12Wze+3NNyyo+efJkWDhabrM8evRonue+eQAQhADs+hqcm5t7/PHHy7nBarXa6/XuVw2WMfYRf73HTXjx4sVLly5Vq9WwsHY6nS4tLR08eDCMmO8iAAQhALtSnue1Wu3YsWMhBYuiCFe0v/3221EUqZ2yCU+dOrWyshIuYAwV/fjjj8/NzWlCAAQhALtS2K335JNPtlqtcKxoyMKTJ09Op9N7ecPELvh5HMfvv//+cDgM1zCGLDx27Fi1WrV2FABBCMDuq8Gw9HFpaancOlitVs+cOdPr9cLySKO0PQin0+nJkydDCkZRlGVZq9U6cuRIeUUHAAhCAHaHPM+bzeYTTzwRTssMNbiysnLx4kU1eK1ya2U4drVcOLp///49e/ZYOAqAIARg1wgTXIcPH240GmHFYxzHk8nk1KlT5T3sXLcJL126tLa2FpowZPPjjz8e1pEaIgAEIQC7oAbTNJ2fn9+7d295smgcx6dPnx6Px4Lwo4euUqmcOnUqTdM4jkNXt9ttJ44CIAgB2B3CcsfHHnusPFm0VqutrKyUp2gaoo8YunBb/blz58KsYGjC/fv3N5tNp8sAIAgBeKCF6cG9e/fOz8+HSa2wWPTcuXMmuG6wCavV6vLy8sbGRmjCPM8bjcbhw4fDbkxDBIAgBOCB7pkDBw6UZ8kkSbK8vFxeqGCIbiSq8zwPCR2kabq4uNhut504CoAgBODBLZnt6VKpVOI4Ho1Gy8vLavCmojpJkl6vt7a2Vl5LWGa28QFAEALwgJZM6Jaw+S2cJXPu3DlnydxCWlcqlbNnz4YpwbK0O52OSUIABCEAD2LDZFk2NzfXbrfDRFaSJIPB4OrVqy4evIW0Lkdv+yTh0tKSSUIABCEAD2LDRFG0f//+8OcwPbi8vOy+hNtp7EuXLoXdmKG3FxcXy6sdAUAQAvCgpEue561Wa3Z2NqxpDLsHy11whugWAjuO4+FwuP240WazubCwYNUoAIIQgAcuYPbv31+ub0yS5OrVq3YP3mZmF0WxvLwc/hyqe//+/ZbgAiAIAXiA5Hleq9Xm5+fLQ1Cm0+nKyooavM3GTpJkY2NjMBiEkQzTsO6fAEAQAvCgCDNX3W630WiU04NlxpjLus2xLdO63Jm5sLBgVAEQhAA8EMJxMnv37g1/Dm9cXV2tfHB9ArcztnEcr6+vT6fTOI7D0TJ79uyp1+uOlgFAEALwQERLrVbrdDrhPMxwnMz6+rrpwTvzo/qDo2XKScJGoxHu9tDbAAhCAO6nsF600+nUarXt60XDjJbxuSMjXBTF+vp6md9xHM/NzYltAAQhAA+EhYWFcj6wKIp+vy9X7pRQgP1+vzywJ8/zubk5Z40CIAgBuP+5kiRJWMFYqVTiOJ5Op+XVecbnzvy0juPRaDQYDLZfSNhsNm0jBEAQAnA/7YiTOI4Hg8F4PLa97Q4KZ8lsbGyEUd0e4cYZAEEIwH0LlbCBsJwPjKJoc3NTqNyNoe73++XARlHU7XYNMgCCEID7rNVqlZWS5/nm5qZQubPCNsKtra00TcPY5nk+MzPjHFcABCEA9zNUkiSZmZkppwezLBuNRuFgTONzB4Ub6sPYhpFvNpvhZFeDA4AgBOC+BWG5gTCKoq2trfF47MKJuxGEWZZtbm6Gsd0+8uZjARCEANyHRNkxTxVF0Xg8dvTl3TMej8u7PcK5MmYIARCEANwfRVFUq9VyhiqKotFoVBSFOau7VOBbW1vbh7darRoWAAQhAPctCNvtdjjaJJwoMxwO1eBdGuowAVueK1MURavVcq4MAIIQgPv3g+QvbxfMssyY3CVhG+H2/LNXEwBBCMD9Ee5CaLVa5QbCNE3DlfTmrO5SEJYjXKlU8jx30CgAghCA+1wp2xMxyzJLRu9qhG8fYUMNgCAE4AEKQgNyD5rww8YfAAQhAPeuTGq1WnkJYRzHo9FoOp3u0kSJougBf+Y7ju3ZPv6yEABBCMD9qZTtibh743Y6nYYTcR7wuDJDCMAd5P4iAB71oM2ybGlpKY7j9fX1wWAwnU7jOI7j2Ok4AAhCAHg4O7D8c1EUjUbj8OHDhw4dGgwGV69e7fV6w+Ewz3NlCIAgBICHrQYnk0m46j1swAtLRqMoarfb3W43TdPBYLC2tqYMARCEAPDwCNcnDgaDCxcuHD58OI7joijCuTiVSiXP83CvQ7fbnZub21GG4X3DdfDKEABBCMCjbpceKpMkyblz59bX1/fs2TM3N9dqteI4zrKsLMMsy64tw5WVlV6vNxqNKpXK/SpDh8oAIAgBeCAURZGmabVaDX+uVqu7qE+SJNnc3NzY2KhWq+12e2FhYc+ePc1ms1Kp5HledldZhrOzs7Ozs9PptN/vr62tbWxs3PsyjKIojPb28deEAAhCAO61KIrSNB2NRjMzMyFOms1mtVrdLYlSFEWSJEmSFEWxsbHR6/UuXLjQ7XYXFhZmZ2evLcM0TUNG7tmzZ8+ePfe+DMOmx1arFT5+Of52NgIgCAG4P0IClcWyu8qkfLZh2i3LstXV1dXV1Vqt9mFlGCblri3D9fX19fX1kGd3tQzLRa2hCU0PAiAIAbhvQh1VPphwq9frw+EwnNSy68qwXJB5C2W4uLg4Go16vd7a2lq/3w9nlm6v5TvyJMMIb58hNDcIgCAE4D4IdzZsbW2Vk1RxHNdqtV2dKB9RhgsLCwsLC91ut1arXbcMa7Xavn379u3bNxqN+v3+8vLy5uZmWJJ6p57e9hGOomg8HqdpemezEwBBCAA3KsuyMniiKKrX6w/H13VtGV6+fPny5cvNZnN2dvajy7Ber+/bt29paemNN97o9XrVavX2mzDkd61W255/WZb5DgRAEAJwf0RRFG7nC+eaRFE0MzPzkC1i3FGGk8nkw8qwzLOiKCaTSa1WO3jwYK/Xu1MDUhRFo9FIkiRsI4yiaGtrK8/zOzsJCYAgBIAbDcLpdFoecxIOGt11Gwhvvwzn5uaWlpba7XatVsvzPAxIHMdhwvBOnQJaFMXMzEy4L7HMTt+EAAhCAO5PIIVtbJPJpNlshrWjjUbjod/Sdm0ZLi8vX758udVqzc3NLSwshDLs9/vnz5+/g6eARlEUDrapfLCCNJzf41sRAEEIwH0QRVGWZeVVhHmeN5vNZrP5iITK9jIsimI4HG5ubl68eLHVatXr9X6/n2XZnZovDUeMdjqdcr3odDp1CSEAt8n/rQjAbQVhmKcq58GSJGk2m2Hy8NEZh5Bk4QjQOI6Hw+Ha2lpRFHewiouiqNVq5Z0TcRyPRqMsy9xDCIAgBOB+NuGOc2W63e4jO2dV1lpYTXpnw7vdbpcHloZhF4QACEIA7mf/xHG8ubkZ7mGvVCp5nnc6Hede3vEvvyiKbrdbVndRFP1+Xw0CIAgBuJ+iKJpMJmEzWwjCVqs1MzNTHj3KHanBarU6Ozub53kURVEUpWk6GAwe1gNdARCEAOyaIMyyrN/vh/1yIV3m5uZCuhifOzLC2zM7zMoOh8PJZGKEARCEANz/YllbWyv3s21f3Ghw7og8z7vdbrkQd8eAA4AgBOD+2DFhFaazut1uOGvU+NyREU6SZGFhoazBMCWrBgEQhAA8AD9L4jhN016vF6aw8jyv1+t79uwxhXX7Qv51Op1OpxPGM47jra2t4XDo5B4ABCEAD4qVlZXtq0YXFhYceXJHhMEM+RfmY1dWVtI0FdsACEIAHohiSZJkMBiMRqM4jsOkVrfbnZubM0l4m/I8bzQai4uLYSTD+aK9Xk9sAyAIAXhQhFBZXV0NoRImspaWlozMbY5qlmULCwvNZjOcL5okSb/fHw6H4UxXABCEANx/oQAvX748nU7LScKFhYVWq2WS8HZGNUmS/fv3l9cPViqV5eXlcDe98QFAEALwoEiSZDwel5OEeZ7XarXFxUU31N+aENWzs7OtViuMYRzHg8FgY2PDcTIACEIAHkRXrlwJ81ehZ/bt29doNDThLQjJd/DgwXCjY3mczHQ6NT0IgCAE4IELmLDDbfv9E41G48CBA1aN3qxyzW15ME8cx+Px+OrVq6YHARCEADygGVMUxcWLF8tJwjRNDxw4UN6hZ4huqq6PHDmy/a+XL18O57gaHwAEIQAPaMb0er1ykrAoimq1euDAAatGb6qr0zRdXFxst9tZllUqlTA9uLy8bHoQAEEIwAMdM9dOEu7du3d+ft5d6jcoz/N6vX748OFwuGjI7OXl5fF4bHoQAEEIwIMrTAmura1duXKlWq2GScJKpXLkyBF3qd9gUWdZdvjw4e13Dw4Gg4sXL4bxNEQACEIAHuyfLnF88eLFyWRS3kk4Ozv72GOPmST82BpM03RhYWH//v3lWEVRdP78eZswARCEAOwC5aTWpUuXwp630DmHDh3qdrua8CPkeV6tVp988skwjOV068rKit2DAAhCAHZNE1ar1QsXLvT7/XLhaBRFx44dS5LEATPXFaZSn3jiiVarVV41kabpmTNnwm5MQwSAIARg1+RNnuenTp0KJ6OE2ul0Ok8++aTVj9cdrul0un///v3794er58NE69mzZweDgelBAO6SpFarGQUA7srPmCTZ2tqK43hhYSFEYNhMOJlMNjY2kiQxRGUNpmna6XSOHz8ewi9Msa6vr58+fdpAASAIAdiV4jju9XqdTqfVapWXKMzPz/f7fZcolDUYtg4eP368Xq+HUYrjeDKZvP322+GvRgmAu/WT2hAAcLeD5+TJk2X+5Xkex/Hx48drtZq1o5VKpSiKPM8/8YlPdDqdckB2DBoA3CVmCAG4u+I4nk6nW1tbe/fuDUfLhAmx2dnZ1dXV0IeP8vhkWXbs2LGlpaVw/mpRFLVa7dy5c8vLy7VazdZBAAQhALv8h02SDAaDoigWFxfDJFie5zMzM91ud2VlpSiKR7MJw9bBp5566sCBA2UN1uv1lZWV999/v1qt+s4BQBAC8DCI43hjY6NWq83OzoZ9cVmWtVqter1+9erV8IBHrQYnk8mhQ4eOHDmy/VjRzc3Nd999NzzAtw0AghCAh6cJV1dXu91uu93efuhoo9FYX19/1OYJsyx77LHHnnjiiTAUoQan0+nPfvazNE2dLAqAIATgoRKmvNbX12dnZ5vNZjlPODs7Ozc3t7q6mmXZQ9+EYRDCvsEjR45kWVapVEINpmn69ttvj0Yjtw4CIAgBeAjFcZxl2erq6o4mbDabs7Oza2traZo+xE0YNk8WRRH2DW5fKZpl2Ztvvrm5uVmtVtUgAIIQgEeoCfM8bzQaS0tL/X5/a2vroVwwGY6QqVarzzzzzOLi4o4afOONN9QgAIIQgEerCWdmZspzR6vVarh9YWNjI47jh+lUlSiKptPp3Nzc008/3el0yjNF1SAAghCAR7cJW61Wq9Uq5wmjKFpaWgrHzGRZ9hBMFYbwy7Ls0KFDn/jEJ2q1WnmKTLVaHY/Hb731lhoEQBAC8Mg1YZ7nV65cqdfr8/PzoQYrlUo4ZmZ+fn4wGGxtbe3qqcKwTLRWqz311FOPPfZYnufhywy3z29ubv7sZz8bjUZqEABBCMCj2IRRFIXzRefn5yuVSlEU4ZiZRqOxd+/eKIr6/f5unCoME555ni8tLR0/frzb7YZlouGfarXa8vLyO++8k+e5M0UBEIQAPNJZ2Ov1BoPB3NxcvV4vl49WKpWFhYXZ2dnxeDwcDiu75PL6MAGYpunMzMzRo0ePHDkSErfcNFipVE6fPn3mzJkoiuI4VoMACEIAHu2fRkkyHA5XV1dnZmba7XaowfJGir179zabzfF4PBqNQkQ9sClYqVTSNK3X64cOHTp27Njs7GyapmUl1mq1ra2td955Z2Vlxc9fAAQhAPzHJsyybGVlpSiK2dnZsMOwnCqcnZ1dWlpKkmRra2symVQ+WG764KRgmBWM43jv3r2f+MQnFhcXw1ky4Z/iOE6SZGVl5Z133tna2qrVaiYGAXggfoS1Wi2jAMCDI03T2dnZJ554IkyvhV2F4b/hWM7Lly9fvXo1LCJNkiT86/3qwEqlkmVZuEdxYWFh//79nU4nvGXH0z59+vTKykocx5aJAiAIAeBDKytMrB06dOjgwYO1Wm06nVY+mIULU21pmq6urq6srPR6vXAuS1hHem9CK3RgODOmUqm02+2lpaXFxcVms5nneXjy4cmE40OvXLly7ty50WhkYhAAQQgAH19cYQVmq9U6dOhQOG50+2a8MO2W53m/319bW1tdXR2NRiEXy6Wkdza9yuWpZfLVarWFhYWFhYW5ublqtVrOCoZPHRp1fX39/Pnz6+vr4a9qEABBCAA32mChshYWFg4ePDg3Nxfesn0RaVgyOplM+v1+v9/v9XrD4TCEWTh+Zvs+wxvvsR3vVRRFnuchOBuNxuzsbLfbnZ2dbTablUpl+1OqVCqh/QaDwcWLF69cuVLOE3pBARCEAHDTWRhu8Jubm7tuFlYqlXJiME3TwWCwubm5ubk5Go1Go1H5yPChtv9he6SFv5ZvCWtBwzuGCGw2m+12u9vtttvter0eErE8DbWs00qlMhgMLl26dPXq1TRNq9XqfdziCACCEICHoQkrlUrIwm63u3fv3j179oRptzBxV0ZX6LewODPLstFoNB6Pt7a2RqPRZDJJ03QymURRNJ1Oy+Wd24WTt5MkaTQaSZK0Wq1msxlqsFarhc9SdmApfMY8z3u93uXLl3u9nhQEQBACwB3OwrIAm81mOMdlZmYmXE2xfX6vfHyYNizDLMuyUJVh5nBHEEZR1Gw2w+NDzpXThuHj73g+oQMrlcpoNOr1esvLy8PhMOwelIIACEIAuCtZWPngZJdqtRpO+Jybm6vX60mShOm7D4uxHUtGr31AOfW3Yw5wR2SG+cDpdLq5uXnlypV+vz+dTsv+lIIACEIAuOtlGNaFViqVWq02MzOzsLDQ7XZ3LO+8dubwZj/L9tILy1AHg8Ha2trm5uZ0Oi2PNtWBAAhCALjXWVipVMqtfUmS1Ov1drvdbrfDDsB6vb5j4WjlwycAwxLQHR92Op2ORqPhcDgcDgeDQVhuWtm2ZFQKAiAIAeCBKMPtV0QkSdJsNqvV6szMTPnfPM+bzWY4EXS7oijCZYZFUQwGgzzPh8Nhmqbj8TgcQlPZdpypDgRAEALAgxuHlQ+m+MpVo+U8Ya1Wu+4iz+l0Gv5Q3iexnQgEQBACwG7tw8oHVwt+xJkxOx4vAgF4uFUNAQAPtx1FV95Tf4OPB4CHWGwIAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAAlKqGAGB3ieM4iqKiKD76YVEU5Xn+sQ/b8S5xHG9/lzzPP+w5bP/rhz3sbrj2SV7rdp7PjQxvURQ3NbD34OXb/op8xJcfHhaewI2P0o2M+X35ZgDgDvxgbbVaRgFgFxmNRjf4O3ej0ahWqzf4e3wURWmajsfj7W+ZmZm57m/8o9HoYx92l2pwMplMp9OPTpd6vZ4kya2VyccOb/j41Wr1Ln38W3j5iqLY2tr62JfjBh/2sd8YHz04zWbT/0gBBCEAdyWH0jT94he/uHfv3ul0GkXRRxRCtVp9+eWXL168WKvVbmQ+ajqd7t+//wtf+EKapuHd19bWvv/972//LOEJzM3N/dW/+lfLABgMBt/73vfuwbxQqMFnn3326aefnkwm1375WZZtbm5evnz57Nmz/X6/1Wrd7ATpRw9vCKorV66cOXNmdXV1ZmbmRub67vbLVxRFrVb78pe/XK/XoygaDAYvvvhinuc7Pn5RFI1G40tf+lK1Wk2SZH19/aWXXvqI53DtN8aNPOfV1dUf/OAHH/thAXhwWDIKsJtkWfalL33pU5/61HA4/IhVfFmWtVqt8+fPnz17tl6v32AQ7tu376tf/erW1lYURUmSDIfDN998c2VlpWySKIrG4/GJEyd++7d/ezgcViqVer1+6dKl73//+1mW3e0MCE/y2Wef/epXv9rv96+dAwwrObMsW1lZ+Yu/+Itvf/vbtVrtDg5v8YH19fUXX3zxz/7sz/I8T5Lkxpvwbrx8cRxvbW0999xzn/3sZ8ME4LvvvnvmzJnt7xjH8XA4fOaZZ377t397NBp1u91vfetb/+bf/Jt2u/3RJb/jGyM852trswzOt99++6WXXrrxeWkABCEAN2c4HG5sbGxtbSVJ8mHL8/I8v4UNhGma9vv90WgUNrB1Op2nn3764sWLZVoURZEkyYkTJ/r9/nA4jKKoVqsNBoN7+eVPJpONjY3BYBBFUb1e355VYYPcdDpdXFz8+3//73c6nRdeeKHVat3U7OWO4Q1zgOG/4XONRqNOp/PVr371wIEDf/RHf3Sz5XPHX77wwn3nO985fvx4v9+fm5s7ceLEe++912g0tn+Eoiief/758Xi8ubk5Ho+/+93vJkly4x9/Y2MjrBqt1Wq1Wu3aIQ2haAMhgCAE4O6K4zhJklqtNplMvv71r08mkx1HvJTldu7cuRtZL7r9V/84jsNHC/997rnn/u2//bfl9GCapgsLC8eOHcuyLByOUj7+ngmzl1EUNRqNF1544cyZM41GI8xZNZvNT33qU5/5zGem02m/3/+1X/u1H/7wh9tnOG92eL/xjW+E4Q1NWK1Wjx49+ulPfzrP89XV1V/8xV98/fXXv/e9733sPNtdffnyPA9Tc6urq7Ozs3menzhx4s/+7M+2v2OWZZ1O5/jx49PptNVqvf/+++fOnQvjduNjXqlUZmZmfvzjH7/yyis7arN8zhsbGzd+/AwAghCAW++iyWTy3e9+t1zId21U3NShMtt/rV9fX59Op81m8+jRo4uLi71er1qths/41FNPLSwsjMfjy5cvLy0t1ev1+zgC77zzzttvv12e71IUxfe+971/8A/+wec+97nNzc1Wq3Xw4MFLly7dyKLZ6w7vd77znR3DWxTFr//6r//Wb/1WlmVZln3mM5956aWXbqF/7uzLV61W19fXX3/99V/91V8dDodHjhw5ePDghQsXwhce1pQeO3Zs//794/G42+3++Mc/DvOcN/u9UavVTp48+eKLL173zJ7wzdNoNPzPE0AQAnAviqjT6YQZp+v+Zn+zq0bLDzudTk+dOnXgwIH5+flPfvKTL730UrkZ78SJE0mSTCaT8ID7Oxc0MzPTaDSazWaIk9BFJ0+e/MIXvnBHhrfdbofJse1zpP/u3/27r3zlK7Ozs1mWzc3NXTtXdl9evjiOf/SjH335y1/O87zb7T799NOnT58un1uWZc8991y9Xg9zp6+99totRHJIvnCCa6fTue7s4k3dZgHAg8DF9AC72PRDTCaTcFjoLXzMcFzke++9l6ZpFEXPPfdcOEEky7LZ2dlPfvKTRVGsrq5evnz51qLiDtra2hqPx8PhcDAYDIfDXq9XFMWTTz45nU6TJBmNRhcuXLidA06Ka+y4we/WkvuOv3xh1ejJkyfPnTtXr9fTNH3++efL5aZ5nrdarWeeeWYymTSbzXfeeecGz579sM+VZdmHPXM1CLDrmCEE2K2uncLa/k+hK27h5M+wWPHcuXO9Xm9paempp56an58fjUaTyeSTn/zk4uJipVI5derU5uZmtVpN0/R+fflFURw9ejRJkrJLm83mpz/96c985jN5ns/Pz3/jG99YXl6+2UNltptMJuPxePsM4XQ6/dznPre4uLi1tdXtdi9fvjwej29qD+FdevniON7c3HzllVeefPLJ4XD4xBNP7N27d2VlpV6vj0ajY8eOHTp0aDKZtFqtH/3oR2HL5S3PELZarQ/7kkejkQ2EAIIQgLsuy7KZmZnf+73fu/af8jxvt9t//ud//sd//Me30CrlJYSnT5/eu3fvnj17jh079pOf/KQoihMnToS1o2+88cbN3uhwx2M4TdO/9bf+1vZkCqezTCaTK1eufOtb3/rhD394a6kWBiGO4yNHjoxGozLYkiQ5evTo3/gbfyNN0ziO8zz/wQ9+cGtnqNzxly9s8HvllVe+8pWvFEUxOzt7/PjxCxcuNJvNNE2fffbZcITM1atX33jjjVtb5homXX/5l3/5i1/84rWXHCZJsrW19bWvfS3sOJWFAIIQgLsrjuOFhYXrFkWn05mZmbnlX8qjKMqy7PXXX//85z8fx/Hzzz//7//9vw+3UOR5PhgM3n777c985jP3/Zf+arW6/YjOsJgzFNrRo0cvX758+vTpZrN5C88zz/OZmZl/+A//4fYxCbORYc6w1Wr9q3/1r954441b+/h3/OULc3fnzp07efJkeJmef/757373u2E16YkTJ8IpQS+//PLq6urtdPLMzEyn07n27eEWjXt85CwAghDg0ZVl2fnz56/NhjDF1Ov1bvmm+FAXb7311ubm5szMzNNPP91oNA4cOHDgwIEoik6dOtXr9W55E9odEQrkpZde2n6rRBzHi4uLzzzzzBNPPHH06NFf/uVf/sM//MMf//jHMzMzt7aks9FolPcQltvkKpXK2bNnv/3tb//whz+85RNl7sbLF57kj370o+eeey4cK7q0tLSysvL4448fPnx4Op2Gg2dup9miKOr1euESyGtfjtFolGWZ/2ECCEIA7rokSTY3N//ZP/tn4Yrz63bFrYVQ5YP1hxcvXjx9+vSzzz67tLR08ODBo0ePhvM8f/rTn4Y2uL8jEMfxd77znXfffTes3iyf0uHDh3/3d393YWGhWq3+vb/39957771wtcPNlk+apu+99164cTFN0wMHDuzZsydN02q1GuYGu93uLffP3Xj5wubP119/fW1trdlszs/PHz9+fHl5+cSJE61WazweX7hw4d13363X67f2XZFlWbvd/tM//dM/+ZM/ue4po2GG9sMOTQXgwWRpB8AulmVZ+iFu85fyKIryPH/99dfDhezHjx8/duxYOLnkzTffDMVy37/8VqtVq9U6H2i3291u9+zZs9///vdbrdbW1taePXuOHj163cvfP7Y2R6PRP//n//xrX/va7//+73/ta1/7wz/8w3CmaJIkf+fv/J1Op3P7s2F39uULGb+ysvLmm2+Gqctnn322Uqk888wzaZo2Go1XX311c3MzXDF/y4qi+LCnbXoQQBACcE8lSVKtVpPrieP4dhYHhlNV3nzzzeFwmKbpX/krf+XJJ58siuLMmTPLy8u3dkblHXftcwiThGFhZxRFURTdzl7KRqPRaDTq9frs7Oy777777W9/u9PpDAaDY8eO/fW//teHw+Ftbpm7Sy/fj370o6Io0jQ9cuTIoUOHDh06lGXZaDR65ZVXbv+4l7CX8sPEcXzfp44BuCmWjALsVkVRDAaDsB7y2t/yw1xWo9G45Q9eq9UuXbp09uzZ48ePHzx4MHyKn/70p+GMzQdhBMbj8XQ63XExYKPR+Pmf//lwiWKWZb1e75afbXn9YDgU9E//9E9/7ud+bmlpaTAYfOUrX3nttddOnToVltE+IC9f+PLffvvt5eXlffv2dbvdX/qlX2o2m9Vq9Z133jlz5sztbHoMNTiZTLIsGwwGH3YxfaPRcMoogCAE4K7XYL1e//KXv3zd9ZAhJ/r9/muvvXY7v/2Px+Of/vSnJ06cCFvdBoPBm2++Wa1WwxTcfR+BT37yk2ESL8RJHMdzc3Of//znn3rqqeFw2G63L1y4cOrUqVveNbdjPDc2Nl544YXf+Z3fGY/HzWbzb//tv/1P/+k/veUavEsvX3ier7322m/8xm8kSfJLv/RL4R6Rn/zkJ+Px+HaOAgqH1hw7duxLX/rSdcMyfKI333zz8uXLmhBAEAJwV+R5nmXZdDqtVqt/9+/+3Q/rjWaz+d5777366qs3voQvTLUF/+GHRLX65ptvDgaD8Lv+yZMnL168WK/XJ5NJmDfb/uB71oFZlhVFMR6Pf/M3f3P79FoURXEcZ1k2mUy63e7W1tbXv/71ra2tmzqdJQzvtV9XOPzz5Zdf/tznPvcLv/ALvV7v+PHjf+2v/bU///M/v+4JK/f+5dteZT/5yU9+5Vd+JbyC4WjQ1157rV6v31qkhTGvVCpbW1uf+tSnPvvZz17344Qh+oM/+IPz58/f30NoARCEAA+tVqs1OzsbruD7sN+5ww7Am1oqGUKi2+1OJpPJZBIOlQlX212+fPn48ePVavWNN94Yj8dhdqhWq83Ozk4mk62trXv55YcdfWEn23UPugxf9auvvvrNb37z/fffv9klnWF4J5NJ5ZqTVMPE3QsvvPDcc88tLi4WRfFbv/Vbp0+fPnny5I231l16+ba/b6PReP/99y9cuPDss88Oh8NOp/PSSy9dunSp1WrdQr2Hb4zZ2dlydWu47PG6D7aHEEAQAnAXJUny4osvvvXWW9Pp9CN+8w6/xK+trd3gb+ch8C5fvvyNb3wjzI+F3/5DFn7zm988duxYlmUvv/xyWH5Zr9dPnTr1L//lv8yybDgc5nl+DzIgPMk33njj61//ekjWax8zmUzW19fPnz9//vz5cKLMTSVQObxhmnHHIJf7Kv/oj/7oySefHI1GMzMz3W73vr9818rz/IUXXigD/tVXX7212yC2f2N89HMuH3z+/HnrRQF2kajVahkFgF1kNBrdYOSEIrrRnwdRlKbpeDwOf52ZmQm//YedhGmaViqV8ryQsJ2snEa78c9yuz+0oih02kc/plqt1uv1yvWOIb2p4S0HYcfH334De7VavamTWu7Sy3ft+5avWqVSqdfrt7yGc8c3xse6nc8FgCAE4GOEibsb/IX7pubHwj0N175j2JtXHrm5442Ve3sn4fbP+2G2P8/bGd4P+7rKx4QZ1Jv6XHfv5fuwgbqFJ3kLY14+8jY/FwCCEAAAgHvBxfQAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAgCA0BAAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAAEIQAAAAIQgAAAAQhAAAAghAAAABBCAAAgCAEAABAEAIAACAIAQAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAAhCAAAABCEAAACCEAAAAEEIAACAIAQAAEAQAgAAIAgBAAAQhAAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAAAEIQAAAIIQAAAAQQgAAIAgBAAAQBACAAAgCAEAABCEAAAACEIAAADumv8fXfm1AdIGMrEAAAAASUVORK5CYII=';

function handleComingSoonOgImage() {
  const bytes = Uint8Array.from(atob(COMING_SOON_OG_IMAGE_B64), c => c.charCodeAt(0));
  return new Response(bytes, {
    status: 200,
    headers: { ...dataSecurityHeaders('image/png', { store: true }), 'Cache-Control': 'public, max-age=604800' },
  });
}

// Os WOFF2 do Inter, servidos daqui em vez do Google Fonts (#131). O nome leva
// um pedaço do sha256 do arquivo (ver scripts/build-fonts.mjs), então a URL
// muda sempre que o conteúdo muda — daí poder dizer `immutable` por um ano sem
// risco de prender alguém numa fonte velha.
//
// Decodificado uma vez por isolate: o base64 tem ~65 KB por face, e toda
// página pede a fonte. `new Response()` COPIA os bytes que recebe, então
// reaproveitar o mesmo Uint8Array entre respostas é seguro (o teste em
// tests/workers/ prova isso no workerd, não num dublê).
const FONT_BY_PATH = new Map(FONTS.map(f => [f.path, f]));
/** @type {Map<string, Uint8Array>} */
const fontBytes = new Map();

/** @param {string} path */
function handleFont(path) {
  let bytes = fontBytes.get(path);
  if (!bytes) {
    const font = /** @type {typeof FONTS[number]} */ (FONT_BY_PATH.get(path));
    // Laço simples, não `Uint8Array.from(str, fn)`: o callback por byte custava
    // ~6–8 ms de CPU por fonte (medido em node, set/2026) — quase todo o
    // orçamento de 10 ms do plano gratuito, pago na 1ª fonte de cada isolate
    // novo. Numa rajada de público a Cloudflare abre muitos isolates de uma vez.
    const bin = atob(font.b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    fontBytes.set(path, bytes);
  }
  return new Response(bytes, {
    status: 200,
    headers: { ...dataSecurityHeaders('font/woff2', { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}

const VENDOR_BY_PATH = new Map(VENDOR.map(v => [v.path, v]));

/** @param {string} path */
function handleVendor(path) {
  const v = /** @type {typeof VENDOR[number]} */ (VENDOR_BY_PATH.get(path));
  return new Response(v.texto, {
    status: 200,
    headers: { ...dataSecurityHeaders(v.contentType, { store: true }), 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}

// ---------------------------------------------------------------------------
// Galeria própria (#234/#235)
// ---------------------------------------------------------------------------
// Fotos da pasta do Drive dentro do site, com visualizador e downloads
// próprios. Desde 29/10/2026, aberta a todos nos álbuns públicos, sem portão
// (decisão do dono). Família/privado exigem o passe que o portão do Drive
// emite; "Em breve" fica fechado. Fechado, as rotas devolvem o mesmo 404 de
// uma rota inexistente.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 */
export async function podeVerGaleria(request, env, slug) {
  if (await verifySession(env, request)) return true;
  // O indexador da busca pelo rosto (GitHub Actions) lê as páginas do álbum
  // ainda em "Em breve", com um token só dele. Só LEITURA da página pública —
  // não é sessão de dono.
  if (indexadorAutorizado(request, env)) return true;
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return false;
  // Controle de acesso (#136) e validade da galeria (#441): antes de tudo. Dono
  // e editora passam; vencida ou sem a entrada, o mesmo 404 de rota inexistente
  // (as páginas trocam o 404 pela tela de entrada, ver respondeControle).
  if (await portaoDoProjeto(request, env, event) !== 'ok') return false;
  // Fechado ao público ("Em breve", ou o álbum com domínio próprio antes do
  // lançamento — utils.js, albumAbertoAoPublico): só com a prévia de senha (o
  // easter egg, v3.7) ou a editora.
  // O evento só para aprovados (v6.3.0): a editora (a do álbum vale) e quem
  // tem o cookie de acesso de um aparelho aprovado — fora do "Em breve".
  if (exigeAprovacao(event)) return (await temEditora(request, env, event)) || !!(await temAcesso(request, env, event, signingSecret(env)));
  if (!albumAbertoAoPublico(event)) return (await temPrevia(request, env, event)) || temEditora(request, env, event);
  // Álbum público: aberto a todos, sem portão (decisão do dono, 29/10/2026).
  if (!isRestrictedAccess(event)) return true;
  // Família/privado: só com o passe que o portão do Drive emite depois da
  // declaração de acesso. Sem passe, o mesmo 404 de rota inexistente.
  const secret = signingSecret(env);
  if (!secret) return false;
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)galeria=([^;]+)/);
  if (!m) return false;
  const chk = await verifyToken(secret, m[1], { purpose: 'galeria', scope: slug });
  return chk.ok;
}

/**
 * A galeria deste projeto pode entrar no Google (decisão do dono, 29/10/2026)?
 * Só a de álbum PÚBLICO, listado (visible !== false — "não listado" segue fora
 * de busca, como a página do projeto) e publicado (não "Em breve"), com uma
 * pasta do Drive de verdade. UMA regra para o sitemap, o índice de sitemaps
 * de imagens e o noindex da página — família e privado nunca. A página ainda
 * soma o que só ela sabe (dono logado, prévia de PR, pasta lida com fotos).
 * @param {Evento} event
 */
export function galeriaIndexavel(event) {
  return albumLancado(event) && !isRestrictedAccess(event) && !controleLigado(event) && validadeDaGaleria(event).estado !== 'vencida' && !!pastaDoDrive(event.driveUrl);
}

/**
 * Passe da galeria própria, emitido pelo portão do Drive depois do aceite.
 * Cookie preso ao caminho do álbum: não vale para outro slug.
 * @param {Env} env
 * @param {string} slug
 */
async function cookieGaleria(env, slug) {
  const secret = signingSecret(env);
  if (!secret) return '';
  const token = await signToken(secret, { purpose: 'galeria', scope: slug, ttlSecs: GALERIA_PASSE_SECS });
  return `galeria=${token}; Path=/galeria/${slug}; Max-Age=${GALERIA_PASSE_SECS}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * "Turma em números" (v3.9.1, src/ui/numeros.js): a retrospectiva do álbum,
 * do resumo que já existe (sem ler o Drive de novo além da lista de eventos,
 * que tem cache). Mesmo portão da galeria; só álbum com eventos (capítulos).
 * @param {Request} request @param {Env} env @param {string} slug @param {string} nonce @param {ExecutionContext} [ctx]
 */
export async function handleNumeros(request, env, slug, nonce, ctx) {
  if (!await podeVerGaleria(request, env, slug)) return notFound();
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return notFound();
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  if (alvo.kind !== 'ok' || !alvo.caps) return notFound();
  const resumo = comDatasDoDono(await lerResumo(alvo.raiz.id, env), alvo.caps.caps, event.datasEventos);
  const pagina = numerosHTML({ event: { slug, title: String(event.title || '') }, numeros: numerosDoAlbum(alvo.caps.caps, resumo), base: baseDaGaleria(slug, new URL(request.url).hostname), nonce });
  const res = html(pagina, 200, nonce);
  res.headers.set('Cache-Control', 'private, no-cache');
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}

/**
 * As páginas de ajuda do álbum (v3.9.0, src/ui/ajuda.js). O mesmo portão da
 * galeria: antes do lançamento, só quem tem a prévia (ou o dono) vê.
 * @param {Request} request @param {Env} env @param {string} slug @param {string} tema @param {string} nonce
 */
export async function handleAjuda(request, env, slug, tema, nonce) {
  if (!await podeVerGaleria(request, env, slug)) return notFound();
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return notFound();
  const pagina = ajudaHTML({ event, tema, base: baseDaGaleria(slug, new URL(request.url).hostname), nonce });
  if (!pagina) return notFound();
  const res = html(pagina, 200, nonce);
  res.headers.set('Cache-Control', 'private, no-cache');
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug] capítulo (galeria por capítulos); vazio = a galeria do projeto, ou o ÍNDICE nos projetos com capítulos
 */
export async function handleGaleriaPagina(request, env, slug, url, nonce, ctx, capSlug = '') {
  const res = await galeriaPaginaSemFaixa(request, env, slug, url, nonce, ctx, capSlug);
  // Nos últimos dias da validade (#441): a faixa "Disponível até DD/MM".
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  return evento ? await comFaixaDeValidade(res, evento) : res;
}

/** @param {Request} request @param {Env} env @param {string} slug @param {URL} url @param {string} nonce @param {ExecutionContext} [ctx] @param {string} [capSlug] */
async function galeriaPaginaSemFaixa(request, env, slug, url, nonce, ctx, capSlug = '') {
  // Lançamento marcado (v6.8): antes da hora, a tela de espera (qualquer projeto).
  const aguardando = await telaDeEspera(request, env, (await getEvents(env)).find(e => e.slug === slug), nonce);
  if (aguardando) return aguardando;
  // Controle de acesso (#136) e validade (#441): entrada ou "galeria encerrada".
  const portaDoProjeto = await respondeControle(request, env, (await getEvents(env)).find(e => e.slug === slug), url, nonce);
  if (portaDoProjeto) return portaDoProjeto;
  if (!await podeVerGaleria(request, env, slug)) {
    // Evento só para aprovados (v6.3.0): no lugar do 404, a tela do cadeado —
    // o pedido de acesso, sem nada do evento além do título.
    const fechado = (await getEvents(env)).find(e => e.slug === slug);
    return fechado && exigeAprovacao(fechado) ? await respondeCadeado(request, env, fechado, url, nonce) : notFound();
  }
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return notFound();

  /** @type {import('./drive.js').ListagemDrive | null} */
  let listagem = null;
  /** @type {{ codigo: string, mensagem: string } | null} */
  let erro = null;
  // A editora do álbum (v3.8.1) vê e age como dona nas páginas do álbum dela.
  const dono = await verifySession(env, request) || await temEditora(request, env, event);
  // Só o dono força a releitura do Drive: visitante não gasta cota do Google.
  const atualizar = !!dono && url.searchParams.has('atualizar');
  // Onde ler: a pasta do projeto ou a subpasta do capítulo — decidido AQUI, no
  // servidor; capítulo que não existe é o 404 da galeria.
  const alvo = await alvoDaGaleria(env, event, capSlug, atualizar, ctx);
  if (alvo.kind === 'nao') return notFound();
  const volta = `/galeria/${slug}${capSlug ? `/${capSlug}` : ''}`;
  if (alvo.kind === 'ok' && !alvo.pasta) {
    return await respondeIndiceDaGaleria(request, env, ctx, { event, slug, alvo, dono: !!dono, nonce, atualizar, volta });
  }
  const pasta = alvo.kind === 'ok' ? alvo.pasta : null;
  if (alvo.kind === 'erro') {
    erro = { codigo: alvo.codigo, mensagem: alvo.mensagem };
  } else if (pasta) {
    try {
      listagem = await listaPasta(env, pasta, { atualizar, ctx, ...opcoesDaLista(event, alvo.maxChamadas, alvo.capitulo) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      erro = { codigo: e.codigo, mensagem: e.message };
    }
  }
  const capitulo = alvo.kind === 'ok' ? alvo.capitulo : null;
  // O resumo do índice (quantas fotos, as capas) acompanha o que a página leu,
  // SEM as ocultas (#266): a contagem e o "N novas" contavam foto que ninguém vê.
  if (capitulo && listagem && alvo.kind === 'ok') {
    const tarefa = registraResumo(alvo.raiz.id, capitulo.id, semOcultas(listagem, normalizaOcultas(event.fotosOcultas)), env).catch(() => {});
    if (ctx) ctx.waitUntil(tarefa); else await tarefa;
  }
  // Pasta do Instagram: quais fotos têm versão "para redes". Falha dela NUNCA
  // derruba a galeria — só tira a opção (o dono vê o motivo na faixa).
  /** @type {Map<string, import('./drive.js').FotoDrive>} */
  let redes = new Map();
  /** @type {{ mensagem: string, parcial: boolean } | null} */
  let avisoRedes = null;
  const pastaIg = pastaInstagram(event);
  if (listagem && event.driveUrlInstagram && !pastaIg) {
    // Duas causas, uma mensagem para cada: o link não é de pasta, ou é a MESMA
    // pasta da galeria (colar o link errado) — "para redes" entregaria o próprio
    // original como se fosse a versão preparada.
    avisoRedes = pastaDoDrive(event.driveUrlInstagram)
      ? { mensagem: 'A pasta do Instagram é a mesma da galeria: "para redes" fica desligado. Cadastre a pasta com as versões para as redes.', parcial: false }
      : { mensagem: 'O link da pasta do Instagram não é o de uma pasta do Drive: "para redes" fica desligado.', parcial: false };
  } else if (listagem && pastaIg) {
    try {
      const ig = await listaPasta(env, pastaIg, { atualizar, ctx, maxChamadas: planoPago(env) ? GALERIA_MAX_CHAMADAS_IG_PAGO : GALERIA_MAX_CHAMADAS_IG, ...politicaDoInstagram(event) });
      // Casa ANTES de tirar as ocultas: a listagem crua é o mesmo objeto de
      // 10 min em 10 min, e o casamento fica guardado nela.
      redes = await casaRedesCacheado(capitulo ? comPrefixoDeCapitulo(listagem, capitulo.bruto) : listagem, ig);
      if (ig.truncada) avisoRedes = { mensagem: 'A pasta do Instagram é grande demais para ser lida inteira: as últimas fotos podem ficar sem "para redes".', parcial: true };
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      avisoRedes = { mensagem: `Não foi possível ler a pasta do Instagram (${e.message}) — "para redes" fica desligado.`, parcial: false };
    }
  }
  // Depois de reler (as duas pastas), volta para o endereço limpo: recarregar
  // a página não pode virar uma nova leitura forçada a cada F5.
  if (atualizar && listagem) return redirect(volta);
  const ocultas = normalizaOcultas(event.fotosOcultas);
  // Visitante recebe a lista JÁ SEM as ocultas (nem o ID chega à página); o
  // dono vê todas, com as ocultas marcadas, para poder trazê-las de volta.
  const listagemBruta = listagem;
  if (listagem && !dono) listagem = semOcultas(listagem, ocultas);
  const contaGaleria = contaAberturaDaGaleria(request, env, ctx, slug, !dono && !!listagem, capSlug);
  // Indexável: álbum público listado, visto por visitante, fora da prévia, e
  // com fotos (página de erro ou pasta vazia não vai para o Google).
  const indexavel = !dono && !ehPrevia(env) && galeriaIndexavel(event) && !!listagem && listagem.total > 0;
  // Só o visitante pede remoção (o dono tem o "Ocultar" do visualizador), e só
  // com uma galeria para mostrar: o token de formulário (3 s de idade mínima,
  // 2 h de validade) é assinado a cada abertura, sem gravar nada.
  const formToken = !dono && listagem ? await mintFormToken(env, 'galeria-remocao') : '';
  // O player do Drive só entra na CSP (frame-src) de página que tem vídeo.
  const opcoesCsp = listagem && temVideo(listagem) ? { driveFrame: true } : undefined;
  // A faixa com todos os eventos (v3.8.0): os que o índice mostra (o visitante
  // não vê evento que o resumo diz vazio; o atual entra sempre).
  /** @type {{ slug: string, nome: string, ano?: string }[]} */
  let eventosDaFaixa = [];
  /** @type {{ atual: string, auto: string } | null} */
  let dataDoEvento = null;
  if (alvo.kind === 'ok' && capitulo && alvo.caps) {
    const resumoBruto = await lerResumo(alvo.raiz.id, env);
    const resumoFaixa = comDatasDoDono(resumoBruto, alvo.caps.caps, event.datasEventos);
    // Só o dono: o seletor "Ano do evento" (v3.9.0) mostra o ano automático.
    // "Automático" já conta o ano do nome da pasta (anoNoNome), como o visitante vê.
    const mesAuto = mesDoEvento(comDatasDoDono(resumoBruto, alvo.caps.caps, null)[capitulo.id]);
    dataDoEvento = { atual: normalizaDatasEventos(event.datasEventos)[capitulo.slug] || '', auto: mesAuto ? String(Math.floor(mesAuto / 100)) : '' };
    eventosDaFaixa = ordemDaLinha(alvo.caps.caps, resumoFaixa)
      .filter(c => c.id === capitulo.id || dono || !capVazio(resumoFaixa[c.id]))
      .map(c => {
        const mes = mesDoEvento(resumoFaixa[c.id]);
        const ano = mes ? String(Math.floor(mes / 100)) : 'Sem data';
        return ano ? { slug: c.slug, nome: c.nome, ano } : { slug: c.slug, nome: c.nome };
      });
  }
  // O endereço de cada foto leva a assinatura do site (v3.8.8, foto-rota.js):
  // só as fotos DESTA lista (a do visitante já vem sem as ocultas).
  /** @type {string[]} */
  const idsDaPagina = [];
  if (listagem) for (const sec of listagem.secoes) for (const f of sec.fotos) idsDaPagina.push(f[0]);
  const assina = await assinadorDeFotos(signingSecret(env), slug, idsDaPagina);
  // A faixa do álbum em destaque (v6.1.10), com a contagem quando ele ainda
  // não chegou: em toda galeria, menos na do próprio álbum.
  const destaqueDaFaixa = ((d) => (d && d.slug !== event.slug ? d : null))(albumEmDestaque(await getEvents(env)));
  // Busca pelo rosto e nas fotos na galeria de PÁGINA ÚNICA (6.5.0), com a
  // mesma regra do índice dos capítulos (respondeIndiceDaGaleria): o token do
  // formulário só sai quando a busca vale. Na página de um capítulo, elas
  // ficam no índice.
  /** @type {{ token: string, idx: number } | null} */
  let rostoDaPagina = null;
  let buscaDaPagina = false;
  if (!capitulo && listagem && listagem.total > 0) {
    const previa = !dono && !albumLancado(event) && await temPrevia(request, env, event);
    // No evento só para aprovados, chegar aqui já é ter acesso (podeVerGaleria).
    const liberado = !!dono || previa || exigeAprovacao(event);
    if (buscaRostoAtiva(env, event, liberado)) {
      let idx;
      try { idx = Number(await env.FOTOS.get(`rosto-novas:${slug}`, { cacheTtl: 60 })) || 0; } catch { idx = 0; }
      rostoDaPagina = { token: await mintFormToken(env, 'busca-rosto'), idx };
    }
    buscaDaPagina = buscaTextoAtiva(env, event, liberado);
  }
  // A busca pelo rosto da página liga a câmera SÓ nesta página (camera=(self)):
  // a sequência guiada da selfie (indice-comum.js). Sem ela, o input de arquivo.
  const opcoesCam = rostoDaPagina ? { ...(opcoesCsp || {}), camera: true } : opcoesCsp;
  const pagina = galeriaHTML({
    rosto: rostoDaPagina,
    busca: buscaDaPagina,
    acessoComo: await quemEntrou(request, env, event, !!dono),
    destaque: destaqueDaFaixa,
    event, listagem, erro, nonce, dono: !!dono, indexavel, redes, avisoRedes, formToken, listagemBruta, assina,
    capituloNome: capitulo ? capitulo.nome : '', host: new URL(request.url).hostname, fotoDoLink: url.searchParams.get('foto') || '',
    ...(dono && dataDoEvento ? { dataDoEvento } : {}),
    ...(alvo.kind === 'ok' && capitulo ? { capitulo: { slug: capitulo.slug, nome: capitulo.nome, ...vizinhosNaFaixa(eventosDaFaixa, capitulo.slug, resumoNav(alvo.anterior), resumoNav(alvo.proximo)), eventos: eventosDaFaixa } } : {}),
    ...(dono ? { ocultas, pendentes: normalizaPendentes(event.ocultasPendentes, ocultas).map(p => p.id) } : {}),
  });
  /** @type {Response} */
  let res;
  if (dono || isRestrictedAccess(event) || exigeAprovacao(event)) {
    // Dono, família/privado e o evento só para aprovados: o perfil do painel
    // (no-store, noindex) — o que é de passe nunca fica em cache nem vai para busca.
    res = adminHtml(pagina, 200, nonce, opcoesCam);
  } else {
    // Visitante de álbum público: o perfil de página pública. `private`: a
    // página leva o nonce da CSP, e um cache compartilhado o repetiria para
    // todos; `no-cache`: cada visita revalida, então foto oculta some em até 2 min
    // (o prazo da propagação do painel, não "na hora"; a economia de cota é a listagem de 10 min do listaPasta, não este
    // HTML). Sem `no-store`, o voltar/avançar do navegador funciona (bfcache).
    res = html(pagina, 200, nonce, opcoesCam);
    res.headers.set('Cache-Control', 'private, no-cache');
    if (!indexavel) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  for (const c of contaGaleria) res.headers.append('Set-Cookie', c);
  // Lista sendo lida pela primeira vez por outro visitante: 503 curto, sem
  // cache, e a própria página se recarrega (meta refresh) em poucos segundos.
  if (erro && erro.codigo === 'carregando') {
    res = new Response(res.body, { status: 503, headers: res.headers });
    res.headers.set('Retry-After', '5');
    res.headers.set('Cache-Control', 'no-store');
  }
  return res;
}

/** Nome e slug de um capítulo vizinho, para a navegação. @param {import('./drive.js').Capitulo | null} c */
function resumoNav(c) {
  return c ? { slug: c.slug, nome: c.nome } : null;
}

/**
 * O anterior e o próximo do capítulo na MESMA ordem do contador "N de 25" (a
 * faixa, por ano). Antes as setas de baixo seguiam a ordem das pastas e o
 * contador a da faixa: "Festa Junina" era o 25 de 25 e tinha próximo.
 * Sem faixa (um evento só, ou o capítulo fora dela), vale a ordem das pastas.
 * @param {{ slug: string, nome: string }[]} faixa
 * @param {string} slug
 * @param {{ slug: string, nome: string } | null} anterior
 * @param {{ slug: string, nome: string } | null} proximo
 */
export function vizinhosNaFaixa(faixa, slug, anterior, proximo) {
  const i = faixa.findIndex(e => e.slug === slug);
  if (faixa.length < 2 || i < 0) return { anterior, proximo };
  const nav = (/** @type {{ slug: string, nome: string } | undefined} */ e) => (e ? { slug: e.slug, nome: e.nome } : null);
  return { anterior: nav(faixa[i - 1]), proximo: nav(faixa[i + 1]) };
}

/**
 * O ÍNDICE da galeria por capítulos: um cartão por subpasta de primeiro nível.
 * Uma chamada à API (a lista de capítulos, guardada 10 min) mais o resumo do
 * cache — nenhuma listagem de fotos.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext | undefined} ctx
 * @param {{ event: Evento, slug: string, alvo: any, dono: boolean, nonce: string, atualizar: boolean, volta: string }} o
 */
async function respondeIndiceDaGaleria(request, env, ctx, o) {
  const { event, slug, alvo, dono, nonce, atualizar, volta } = o;
  if (atualizar) return redirect(volta);
  const ocultas = normalizaOcultas(event.fotosOcultas);
  const resumo = comDatasDoDono(await lerResumo(alvo.raiz.id, env), alvo.caps.caps, event.datasEventos);
  const contaGaleria = contaAberturaDaGaleria(request, env, ctx, slug, !dono && alvo.caps.caps.length > 0, '');
  const indexavel = !dono && !ehPrevia(env) && galeriaIndexavel(event) && alvo.caps.caps.length > 0;
  // Busca pelo rosto (v3.2): o token do formulário só sai quando a busca vale.
  // Quem entrou pela senha da prévia testa as duas buscas antes do lançamento.
  const previa = !dono && !albumLancado(event) && await temPrevia(request, env, event);
  // `idx` (v3.8.3): quando o indexador mandou fotos novas pela última vez. O
  // aparelho com "minhas fotos" mais antigas que isso atualiza a lista.
  let idxRosto = 0;
  // No evento só para aprovados, chegar aqui já é ter acesso (podeVerGaleria).
  const liberado = dono || previa || exigeAprovacao(event);
  if (buscaRostoAtiva(env, event, liberado)) { try { idxRosto = Number(await env.FOTOS.get(`rosto-novas:${slug}`, { cacheTtl: 60 })) || 0; } catch { idxRosto = 0; } }
  const rosto = buscaRostoAtiva(env, event, liberado) ? { token: await mintFormToken(env, 'busca-rosto'), idx: idxRosto } : null;
  const busca = buscaTextoAtiva(env, event, liberado);
  // As capas levam a assinatura do site no endereço (v3.8.8, foto-rota.js).
  const assina = await assinadorDeFotos(signingSecret(env), slug, idsDeFotoDoIndice(event, resumo));
  // Com o envio pelo site ligado, "Mandar suas fotos" leva à página dele.
  const envioSite = albumRecebeEnvio(env, event) ? `${baseDaGaleria(slug, new URL(request.url).hostname)}/enviar` : '';
  // Os eventos só para a turma (v6.3.0) que aparecem neste álbum: o cartão com
  // cadeado, sem foto (src/ui/album.js, cartaoFechadoHTML).
  const host = new URL(request.url).hostname;
  const fechados = exigeAprovacao(event) ? [] : filhosDoAlbum(await getEvents(env), slug)
    .filter(f => f.cartaoNoAlbum !== false && f.visible !== false)
    .map(f => ({ slug: String(f.slug), titulo: String(f.title || f.slug), data: String(f.date || ''), href: baseDaGaleria(String(f.slug), host) }));
  // Busca pelo rosto ligada: a câmera abre só nesta página (camera=(self)).
  const opcoesCam = rosto ? { camera: true } : undefined;
  const pagina = galeriaIndiceHTML({ event, caps: alvo.caps, resumo, ocultas, dono, indexavel, nonce, rosto, busca, host, assina, envioSite, acessoComo: await quemEntrou(request, env, event, dono), fechados });
  /** @type {Response} */
  let res;
  if (dono || isRestrictedAccess(event) || exigeAprovacao(event)) {
    res = adminHtml(pagina, 200, nonce, opcoesCam);
  } else {
    res = html(pagina, 200, nonce, opcoesCam);
    res.headers.set('Cache-Control', 'private, no-cache');
    if (!indexavel) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  for (const c of contaGaleria) res.headers.append('Set-Cookie', c);
  return res;
}

/**
 * Robô conhecido? Duas fontes: o Cloudflare (`request.cf.botManagement
 * .verifiedBot`, só existe em planos com Bot Management — ausente, vale o
 * User-Agent) e uma lista curta e conservadora de nomes de robô no
 * User-Agent (ROBO_UA_RE em config.js). Serve só à CONTAGEM de visitas e
 * aberturas: não bloqueia nada, e um robô desconhecido ainda conta.
 * @param {Request} request
 */
export function ehRobo(request) {
  const cf = /** @type {any} */ (request).cf;
  if (cf && cf.botManagement && cf.botManagement.verifiedBot === true) return true;
  return ROBO_UA_RE.test(request.headers.get('User-Agent') || '');
}

/**
 * Conta uma abertura da galeria (`galeria_views:<slug>`), com a mesma noção
 * de "visita" da página do projeto: um navegador por hora, por projeto
 * (cookie `gv_<slug>`, preso ao caminho da galeria). O dono, o HEAD e o
 * prefetch não contam, nem robôs conhecidos (`ehRobo`). Com capítulos, conta
 * também `galeria_views:<slug>:<capítulo>`. Devolve os Set-Cookie a pôr na
 * resposta (lista vazia se nada contou).
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext | undefined} ctx
 * @param {string} slug
 * @param {boolean} pode visitante com a lista carregada
 * @param {string} [capSlug]
 * @returns {string[]} os Set-Cookie a pôr na resposta
 */
function contaAberturaDaGaleria(request, env, ctx, slug, pode, capSlug = '') {
  if (!pode || request.method !== 'GET') return [];
  // Robô conhecido não abre galeria: o Google rastreia `/galeria/<slug>` desde a
  // v3 e cada rastreio virava uma "abertura" (e a taxa passava de 100%). O
  // indexador do próprio site, com o token dele, também não (13/12/2026).
  if (ehRobo(request) || indexadorAutorizado(request, env)) return [];
  if ((request.headers.get('Sec-Purpose') || '').includes('prefetch')) return [];
  const cookies = request.headers.get('Cookie') || '';
  /** @type {string[]} */
  const sai = [];
  // O caminho do cookie é o da galeria NESTE endereço (13/12/2026): no domínio
  // do álbum ela mora em "/" e "/<evento>", e o cookie preso a /galeria/<slug>
  // nunca voltava — cada página aberta no entrenos2026.com contava de novo.
  const base = baseDaGaleria(slug, new URL(request.url).hostname);
  // O projeto: uma abertura por navegador por hora, na página inicial ou em
  // qualquer capítulo.
  const nome = `gv_${slug}`;
  if (!cookies.includes(`${nome}=1`)) {
    bumpCounter(env, ctx || null, `galeria_views:${slug}`);
    sai.push(`${nome}=1; Max-Age=3600; Path=${base || '/'}; SameSite=Lax; Secure`);
  }
  // O capítulo: a mesma regra, com o cookie preso ao caminho dele. O "_" nunca
  // existe num slug, então projeto+capítulo não se confundem.
  if (capSlug) {
    const nomeCap = `gv_${slug}_${capSlug}`;
    if (!cookies.includes(`${nomeCap}=1`)) {
      bumpCounter(env, ctx || null, `galeria_views:${slug}:${capSlug}`);
      sai.push(`${nomeCap}=1; Max-Age=3600; Path=${base}/${capSlug}; SameSite=Lax; Secure`);
    }
  }
  return sai;
}

/**
 * Download de uma foto da galeria. Proxy de propósito, e não link direto:
 * (1) o arquivo sai pela Drive API, que leva a chave — ela não pode ir para a
 * página; (2) o `Content-Disposition` é nosso e leva o nome EXATO do arquivo
 * no Drive; (3) sendo da mesma origem, o iPhone consegue montar o arquivo e
 * oferecer "Salvar no Fotos" (Web Share) sem trocar o nome nem os bytes.
 *
 * O site não altera o arquivo, com UMA exceção (02/12/2026, pedido do dono):
 * na foto JPEG, os campos de DATA do EXIF/XMP viram a data do download, no
 * lugar e com o mesmo tamanho, para a foto entrar no rolo do celular no dia
 * em que foi baixada (data-download.js). O resto passa byte a byte.
 *  - `v=max`: o original da pasta do projeto.
 *  - `v=redes`: o arquivo de mesmo nome (sem extensão) da pasta do Instagram
 *    do projeto (`driveUrlInstagram`), já pronto — sem versão, é 404.
 *
 * Só entrega arquivo que ESTÁ na pasta do projeto (`max`) ou na pasta do
 * Instagram DO MESMO projeto (`redes`) — sem essa checagem, o Worker viraria um
 * proxy aberto para qualquer arquivo público do Drive. O `<id>` da rota é
 * sempre o da foto da galeria; o id do arquivo do Instagram vem da listagem,
 * nunca do pedido.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {URL} url
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug] capítulo da foto (projeto com capítulos): só a pasta DELE é lida
 */
export async function handleGaleriaBaixar(request, env, slug, fileId, url, ctx, capSlug = '') {
  const res = await baixaDaGaleria(request, env, slug, fileId, url, ctx, capSlug);
  // Toda resposta do proxy, 200, erro ou 429: nada daqui vai para o índice (nem
  // para o Google Imagens). O Disallow do robots.txt evita o pedido; isto
  // cobre quem chega por link de fora sem ter lido o robots.txt.
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * O link de download de antes dos capítulos (`/galeria/<projeto>/baixar/<id>`),
 * que dava 404 depois que o dono ligava os capítulos (#266). A lista durável
 * (D1) diz em que pasta a foto está e a resposta só REDIRECIONA para a rota do
 * capítulo, que refaz todas as checagens (portão, ocultas, limite). Foto fora
 * da lista, oculta ou sem D1: 404, como antes.
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} event
 * @param {string} fileId
 * @param {URL} url
 * @param {ExecutionContext} [ctx]
 */
async function linkAntigoDeDownload(request, env, event, fileId, url, ctx) {
  const dono = await verifySession(env, request);
  if (!dono) {
    if (normalizaOcultas(event.fotosOcultas).includes(fileId)) return notFound();
    const limite = await takeToken(env, request.headers.get('CF-Connecting-IP') || 'unknown', 'galeria-baixar', GALERIA_BAIXAR_BUCKET);
    if (!limite.ok) return tooManyRequests(limite.retryAfter);
  }
  const pastas = await pastasComArquivo(env, event.slug, fileId);
  if (!pastas.length) return notFound();
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  const cap = alvo.kind === 'ok' && alvo.caps ? alvo.caps.caps.find(c => pastas.includes(c.id)) : undefined;
  if (!cap) return notFound();
  const destino = new URL(`${baseDaGaleria(event.slug, url.hostname)}/${cap.slug}/baixar/${fileId}`, url.origin);
  for (const k of ['v', 'p']) {
    const v = url.searchParams.get(k);
    if (v) destino.searchParams.set(k, v);
  }
  // 302 e sem guardar: a foto pode mudar de capítulo, ou o dono desligá-los.
  return new Response(null, { status: 302, headers: { Location: destino.pathname + destino.search, 'Cache-Control': 'no-store' } });
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {URL} url
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug]
 */
async function baixaDaGaleria(request, env, slug, fileId, url, ctx, capSlug = '') {
  if (!await podeVerGaleria(request, env, slug)) return notFound();
  if (!idDriveValido(fileId)) return notFound();
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !pastaDoDrive(event.driveUrl)) return notFound();
  // Projeto com capítulos: o download SÓ vale com o capítulo na rota (a foto é
  // procurada na pasta dele, nunca numa pasta que o navegador mandou). Sem
  // capítulos, a rota com capítulo não existe. As ocultas/remoção/favoritas
  // seguem por id de foto no projeto. O link antigo, de antes dos capítulos,
  // é levado ao capítulo onde a foto está (#266).
  if (event.galeriaCapitulos && !capSlug) return linkAntigoDeDownload(request, env, event, fileId, url, ctx);
  if (!event.galeriaCapitulos && capSlug) return notFound();
  const variante = url.searchParams.get('v') === 'redes' ? 'redes' : 'max';
  // "Para redes" sem pasta do Instagram no projeto (ou com a MESMA pasta da
  // galeria): não existe. Antes de qualquer chamada ao Google.
  const pastaIg = variante === 'redes' ? pastaInstagram(event) : null;
  if (variante === 'redes' && !pastaIg) return notFound();

  // Limite por IP, ANTES de qualquer leitura do Drive: é a cota do Google e os
  // 10 ms de CPU que ele protege. O dono (logado) não passa por aqui. Custa uma
  // subrequisição (a ficha). Se o Durable Object estiver fora, takeToken falha
  // ABERTO, como no portão: uma pane nossa não pode tirar a foto de quem a quer.
  const dono = await verifySession(env, request);
  if (!dono) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limite = await takeToken(env, ip, 'galeria-baixar', GALERIA_BAIXAR_BUCKET);
    if (!limite.ok) return tooManyRequests(limite.retryAfter);
  }

  /** @type {import('./drive.js').ListagemDrive} */
  let listagem;
  const alvoLista = await alvoDaGaleria(env, event, capSlug, false, ctx);
  if (alvoLista.kind === 'nao') return notFound();
  if (alvoLista.kind === 'erro') return alvoLista.codigo === 'limite' || alvoLista.codigo === 'carregando' ? erroDriveNoDownload(request, new DriveError(alvoLista.codigo, alvoLista.mensagem)) : erroDownload(request, alvoLista.mensagem, 502);
  if (!alvoLista.pasta) return notFound();
  const capitulo = alvoLista.capitulo;
  try {
    listagem = await listaPasta(env, alvoLista.pasta, { ctx, ...opcoesDaLista(event, alvoLista.maxChamadas, alvoLista.capitulo) });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return erroDriveNoDownload(request, e);
  }
  // `foto` é o item da galeria (foto ou vídeo); `arquivo` é o que se entrega —
  // o próprio item ou, no Live Photo, o vídeo dele (item 1f).
  const achado = achaArquivo(listagem, fileId);
  if (!achado) return notFound();
  const foto = achado.foto;
  // Foto oculta é, para o público, foto que não existe (e o vídeo do Live
  // Photo some junto com a foto). O dono ainda baixa.
  if (!dono && normalizaOcultas(event.fotosOcultas).includes(foto[0])) return notFound();
  // O Live Photo e o vídeo não têm versão "para redes".
  if (pastaIg && (achado.live || ehVideo(foto))) return notFound();

  // O arquivo a servir: o próprio (max) ou o par da pasta do Instagram (redes).
  let alvoFoto = achado.arquivo;
  let origem = listagem;
  if (pastaIg) {
    try {
      origem = await listaPasta(env, pastaIg, { ctx, maxChamadas: planoPago(env) ? GALERIA_MAX_CHAMADAS_IG_PAGO : GALERIA_MAX_CHAMADAS_IG, ...politicaDoInstagram(event) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      return erroDriveNoDownload(request, e);
    }
    const par = (await casaRedesCacheado(capitulo ? comPrefixoDeCapitulo(listagem, capitulo.bruto) : listagem, origem)).get(fileId);
    // Sem par, ou (defesa em profundidade) par que não está na listagem da
    // pasta do Instagram: 404, sem buscar nada.
    if (!par || !achaFoto(origem, par[0])) return notFound();
    alvoFoto = par;
  }

  /** @type {Record<string, string>} */
  const headers = {};
  const alvo = urlOriginal(alvoFoto[0], (env.GOOGLE_DRIVE_API_KEY || '').trim());
  const rk = origem.rk && origem.rk[alvoFoto[0]];
  if (rk) headers['X-Goog-Drive-Resource-Keys'] = `${alvoFoto[0]}/${rk}`;

  // O prazo vale só até chegarem os cabeçalhos: um original de 40 MB num
  // celular lento leva mais que isso para ATRAVESSAR, e cortar no meio
  // entregaria arquivo truncado.
  // `p=1` ("pronto?", item 1g): o script da página pergunta antes de baixar,
  // para a fila automática não puxar o arquivo duas vezes. Pede só o primeiro
  // byte (Range) e responde 204; as checagens e o limite por IP são os mesmos.
  const sonda = url.searchParams.get('p') === '1';
  // A sonda de um original que já está no R2 nem chega ao Google: o download
  // que vem em seguida sai do R2 (logo abaixo). Antes ela ia ao Drive sempre —
  // uma chamada à toa por foto, justamente no pico.
  if (sonda && await originalNoR2(env, alvoFoto[0])) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  // Com o R2 (v3.8.3): o original que já foi baixado uma vez sai de lá. O
  // Google nem é chamado (é ele que trava com muita gente baixando).
  const doR2 = sonda ? null : await originalDoR2(env, alvoFoto[0]);
  const buscaArquivo = async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      return await fetch(alvo, { headers: sonda ? { ...headers, Range: 'bytes=0-0' } : headers, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  };
  /** @type {Response} */
  let up;
  if (doR2) {
    up = new Response(doR2.body, { headers: { 'Content-Type': doR2.tipo, ...(doR2.size ? { 'Content-Length': String(doR2.size) } : {}) } });
  } else try {
    up = await buscaArquivo();
  } catch {
    return erroDownload(request, 'O Google não respondeu a tempo. Tente de novo.', 504);
  }
  // Sob pico o Google responde 403 `downloadQuotaExceeded`/`rateLimitExceeded`
  // ou 429 (arquivo muito baixado). UMA nova tentativa curta, com jitter; se
  // ainda recusar, a resposta é "ocupado" — nunca o erro cru do Google.
  /** @type {import('./drive.js').DriveError | null} */
  let falha = null;
  if (!up.ok) {
    falha = await erroDaApi(up);
    if (falha.codigo === 'limite') {
      await new Promise(r => setTimeout(r, DOWNLOAD_RETENTATIVA_MS + Math.floor(Math.random() * DOWNLOAD_RETENTATIVA_MS)));
      try {
        up = await buscaArquivo();
        falha = up.ok ? null : await erroDaApi(up);
      } catch {
        return erroDownload(request, 'O Google não respondeu a tempo. Tente de novo.', 504);
      }
    }
  }
  if (falha) {
    if (falha.codigo === 'limite') return downloadOcupado(request);
    return erroDownload(request, falha.message, up.status === 404 ? 404 : 502);
  }
  if (sonda) {
    try { await up.body?.cancel(); } catch { /* o corpo de 1 byte não importa */ }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }

  const tipo = (up.headers.get('Content-Type') || 'application/octet-stream').split(';')[0].trim();
  // O nome EXATO que o arquivo tem no Drive (padrão) — sem prefixo, sem troca
  // de extensão, sem limpeza. O `Content-Disposition` o leva em UTF-8 (filename*)
  // e o navegador tira sozinho o que o sistema de arquivos não aceita.
  // Com "Nomes amigáveis nos downloads" ligado no projeto, só o NOME muda
  // (nomes.js, calculado aqui a partir da listagem, nunca do cliente); os bytes
  // são os do Drive, sem tocar em nada.
  // (O vídeo do Live Photo leva o nome amigável da foto, com a extensão dele.)
  const nome = event.nomesAmigaveis
    ? nomeAmigavel(listagem, { titulo: event.title, capitulo: capitulo ? capitulo.nome : '' }, foto[0], alvoFoto[3]) || alvoFoto[3]
    : alvoFoto[3];
  const h = new Headers(dataSecurityHeaders(tipo, { store: true }));
  // `no-transform`: nenhum intermediário (CDN, operadora) pode recomprimir a foto.
  h.set('Cache-Control', 'private, no-transform, max-age=3600');
  h.set('Content-Disposition', contentDisposition(nome));
  // Lido pelo script da página para nomear o arquivo do "Salvar no Fotos".
  h.set('X-Nome-Arquivo', encodeURIComponent(nome));
  const tamanho = up.headers.get('Content-Length');
  if (tamanho) h.set('Content-Length', tamanho);
  // Quantas baixadas de cada versão por projeto (#235), no Durable Object —
  // nunca KV por visitante. O dono testando não conta, nem o pedido que não é
  // download (`c=0`: o botão Compartilhar do visualizador e a nova busca do
  // mesmo arquivo depois que o iPhone recusou "Salvar no Fotos" — a primeira
  // já contou). A marca só desliga a contagem: o arquivo servido, o limite por
  // IP e todas as checagens são os mesmos. Só o valor exato "0" vale.
  // Por foto (#265): na MESMA chamada ao objeto e no mesmo `put` — uma linha
  // por foto, não uma por visita, e nenhuma subrequisição a mais.
  if (!dono && url.searchParams.get('c') !== '0') bumpCounter(env, ctx || null, `${variante === 'max' ? 'baixar_max' : 'baixar_redes'}:${slug}`, 1, { slug, id: foto[0] });
  // Primeiro download deste arquivo com o R2 ligado: a cópia vai para lá.
  if (!doR2 && env.FOTOS_R2 && ctx) ctx.waitUntil(copiaOriginalParaR2(env, alvoFoto[0], alvo, headers, Number(tamanho) || 0, tipo));
  // A foto entra no rolo do celular no dia do download (as datas mudam; a
  // original vai num comentário do JPEG, e o tamanho acompanha).
  if (up.body && !achado.live && !ehVideo(foto) && ehJpeg(tipo, alvoFoto[3])) {
    const { corpo, extra } = await comDataDoDownload(up.body);
    if (tamanho && extra) h.set('Content-Length', String(Number(tamanho) + extra));
    return new Response(corpo, { status: 200, headers: h });
  }
  return new Response(up.body, { status: 200, headers: h });
}

/**
 * O vídeo da galeria tocado no próprio site (v4.4.0), no player estilo reels:
 * um `<video>` comum no lugar do iframe do Drive. Mesmas checagens do
 * download (galeria visível, id na pasta DESTE projeto/capítulo, oculta é
 * 404, limite por IP antes do Drive), mais:
 *  - só vídeo que é item da galeria (o vídeo do Live Photo não toca aqui);
 *  - `Range` repassado (206 + `Content-Range`), para o player pular e o
 *    iPhone, que só toca com Range, funcionar;
 *  - sem `Content-Disposition` de anexo e sem contar como download;
 *  - o primeiro play (do byte 0) copia o vídeo para o R2, como o primeiro
 *    download — os seguintes saem de lá, sem o Google.
 * Qualquer erro aqui faz o player da página cair no iframe do Drive, que
 * continua liberado na CSP das páginas com vídeo.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug]
 */
export async function handleGaleriaVideo(request, env, slug, fileId, ctx, capSlug = '') {
  const res = await videoDaGaleria(request, env, slug, fileId, ctx, capSlug);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (request.method === 'HEAD') return new Response(null, { status: res.status, headers: res.headers });
  return res;
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug]
 */
async function videoDaGaleria(request, env, slug, fileId, ctx, capSlug = '') {
  // Diagnóstico (#vídeo travando, 01/12/2026): de onde o vídeo saiu e quanto
  // custou cada etapa, no Server-Timing e em X-Fonte (só números, nada do arquivo).
  const t0 = Date.now();
  /** @param {Response} res @param {string} fonte @param {number} tChecagem @param {number} [tFonte] */
  const marca = (res, fonte, tChecagem, tFonte = Date.now()) => {
    res.headers.set('X-Fonte', fonte);
    res.headers.set('Server-Timing', `checagem;dur=${tChecagem - t0}, ${fonte};dur=${tFonte - tChecagem}`);
    return res;
  };
  if (!await podeVerGaleria(request, env, slug)) return notFound();
  if (!idDriveValido(fileId)) return notFound();
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !pastaDoDrive(event.driveUrl)) return notFound();
  if (!!event.galeriaCapitulos !== !!capSlug) return notFound();
  const intervalo = intervaloPedido(request.headers.get('Range'));
  if (intervalo === 'invalido') return foraDoArquivo(0);

  const dono = await verifySession(env, request);
  // O limite por IP protege o Google: só é tomado antes de ir à lista da pasta
  // ou ao original. A versão leve (R2, src/video-leve.js) sai sem ele — o
  // player faz dezenas de pedidos com Range por vídeo.
  let limitado = !!dono;
  const limita = async () => {
    if (limitado) return null;
    limitado = true;
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limite = await takeToken(env, ip, 'galeria-video', GALERIA_BAIXAR_BUCKET);
    return limite.ok ? null : tooManyRequests(limite.retryAfter);
  };

  /** @type {any[]} */
  let video;
  /** @type {string} */
  let rk;
  const memo = achadoNaMemoria(slug, capSlug, fileId);
  if (memo) {
    video = memo.video;
    rk = memo.rk;
  } else {
    const barrado = await limita();
    if (barrado) return barrado;
    /** @type {import('./drive.js').ListagemDrive} */
    let listagem;
    const alvoLista = await alvoDaGaleria(env, event, capSlug, false, ctx);
    if (alvoLista.kind === 'nao') return notFound();
    if (alvoLista.kind === 'erro') return alvoLista.codigo === 'limite' || alvoLista.codigo === 'carregando' ? erroDriveNoDownload(request, new DriveError(alvoLista.codigo, alvoLista.mensagem)) : erroDownload(request, alvoLista.mensagem, 502);
    if (!alvoLista.pasta) return notFound();
    try {
      listagem = await listaPasta(env, alvoLista.pasta, { ctx, ...opcoesDaLista(event, alvoLista.maxChamadas, alvoLista.capitulo) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      return erroDriveNoDownload(request, e);
    }
    const achado = achaArquivo(listagem, fileId);
    if (!achado || achado.live || !ehVideo(achado.foto)) return notFound();
    video = achado.foto;
    rk = (listagem.rk && listagem.rk[video[0]]) || '';
    guardaAchado(slug, capSlug, fileId, video, rk);
  }
  if (!dono && normalizaOcultas(event.fotosOcultas).includes(video[0])) return notFound();

  const tChecagem = Date.now();
  const q = qualidadeLeve(new URL(request.url).searchParams.get('q'));
  if (q) {
    const leve = await videoDoR2(env, video[0], intervalo, chaveLeve(video[0], q));
    if (leve === 'fora') return foraDoArquivo(0);
    if (leve) return marca(respostaDeVideo(leve.body, leve.tipo, leve.total, leve.fatia), 'leve', tChecagem);
  }
  const barrado = await limita();
  if (barrado) return barrado;
  const doR2 = await videoDoR2(env, video[0], intervalo);
  if (doR2 === 'fora') return foraDoArquivo(Number(video[4]) || 0);
  if (doR2) {
    return marca(respostaDeVideo(doR2.body, doR2.tipo, doR2.total, doR2.fatia), 'r2', tChecagem);
  }

  /** @type {Record<string, string>} */
  const headers = {};
  const alvo = urlOriginal(video[0], (env.GOOGLE_DRIVE_API_KEY || '').trim());
  if (rk) headers['X-Goog-Drive-Resource-Keys'] = `${video[0]}/${rk}`;
  // O Range que vai ao Google é o que ESTE código montou a partir do
  // intervalo lido, nunca o cabeçalho cru do visitante.
  const range = !intervalo ? '' : 'suffix' in intervalo ? `bytes=-${intervalo.suffix}` : `bytes=${intervalo.offset}-${intervalo.length === undefined ? '' : intervalo.offset + intervalo.length - 1}`;
  const busca = async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      return await fetch(alvo, { headers: range ? { ...headers, Range: range } : headers, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  };
  /** @type {Response} */
  let up;
  try {
    up = await busca();
  } catch {
    return erroDownload(request, 'O Google não respondeu a tempo. Tente de novo.', 504);
  }
  if (up.status === 416) {
    try { await up.body?.cancel(); } catch { /* sem corpo útil */ }
    return foraDoArquivo(Number(video[4]) || 0);
  }
  if (!up.ok) {
    const falha = await erroDaApi(up);
    if (falha.codigo === 'limite') return downloadOcupado(request, 'Muita gente vendo este vídeo agora. Tente de novo em alguns minutos.');
    return erroDownload(request, falha.message, up.status === 404 ? 404 : 502);
  }
  const tipo = (up.headers.get('Content-Type') || 'application/octet-stream').split(';')[0].trim();
  const h = new Headers(dataSecurityHeaders(tipo, { store: true }));
  h.set('Cache-Control', 'private, no-transform, max-age=3600');
  h.set('Accept-Ranges', 'bytes');
  for (const k of ['Content-Length', 'Content-Range']) {
    const v = up.headers.get(k);
    if (v) h.set(k, v);
  }
  // Primeiro play (do começo do arquivo), sem cópia no R2: a cópia vai para
  // lá, como no primeiro download. Pulo para o meio não copia (não dispara
  // várias cópias do mesmo vídeo).
  // O Safari abre com "bytes=0-1" (só para ver se o servidor aceita Range)
  // e logo pede o resto: a sonda de 2 bytes não dispara cópia.
  const doComeco = !intervalo || ('offset' in intervalo && intervalo.offset === 0 && (intervalo.length === undefined || intervalo.length > 2));
  const total = totalDoArquivo(up) || Number(video[4]) || 0;
  // O workflow das versões leves (src/video-leve.js) baixa o vídeo inteiro
  // para converter: isso não é um play, e não pode encher o R2 de originais.
  if (doComeco && env.FOTOS_R2 && ctx && !indexadorAutorizado(request, env)) ctx.waitUntil(copiaOriginalParaR2(env, video[0], alvo, headers, total, tipo));
  return marca(new Response(up.body, { status: up.status === 206 ? 206 : 200, headers: h }), 'drive', tChecagem);
}

/**
 * Tamanho total do arquivo pela resposta do Google: o "/total" do
 * `Content-Range` (206) ou o `Content-Length` (200).
 * @param {Response} up
 */
function totalDoArquivo(up) {
  const cr = up.headers.get('Content-Range') || '';
  const m = /\/(\d+)$/.exec(cr);
  if (m) return Number(m[1]);
  return up.status === 200 ? Number(up.headers.get('Content-Length')) || 0 : 0;
}

/**
 * @param {ReadableStream} body
 * @param {string} tipo
 * @param {number} total
 * @param {{ inicio: number, fim: number } | null} fatia
 */
function respostaDeVideo(body, tipo, total, fatia) {
  const h = new Headers(dataSecurityHeaders(tipo, { store: true }));
  h.set('Cache-Control', 'private, no-transform, max-age=3600');
  h.set('Accept-Ranges', 'bytes');
  if (fatia) {
    h.set('Content-Range', `bytes ${fatia.inicio}-${fatia.fim}/${total}`);
    h.set('Content-Length', String(fatia.fim - fatia.inicio + 1));
    return new Response(body, { status: 206, headers: h });
  }
  if (total) h.set('Content-Length', String(total));
  return new Response(body, { status: 200, headers: h });
}

/** 416: o trecho pedido não existe no arquivo. @param {number} total */
function foraDoArquivo(total) {
  const h = new Headers(dataSecurityHeaders('text/plain; charset=utf-8'));
  if (total) h.set('Content-Range', `bytes */${total}`);
  return new Response(null, { status: 416, headers: h });
}

/**
 * "Usar como capa do evento" (v3.8.0), no visualizador do dono: a foto vira a
 * capa do cartão do evento na página do álbum. `foto: ''` volta à automática
 * (a primeira do evento). Guardado em `capasEventos` { [cap]: id }.
 * @param {Request} request
 * @param {Env} env
 */
async function handleCapaDoEvento(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await autorizaNoAlbum(request, env, body.slug);
  if (authErr) return authErr;
  const cap = typeof body.cap === 'string' && CAP_SLUG_RE.test(body.cap) ? body.cap : '';
  if (!cap) return jsonErr('Evento inválido.', 400);
  const foto = typeof body.foto === 'string' ? body.foto : '';
  if (foto && !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === body.slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  const capas = normalizaCapasEventos(events[idx].capasEventos);
  if (foto) capas[cap] = foto; else delete capas[cap];
  events[idx] = { ...events[idx], capasEventos: capas, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  return jsonOk({ capas });
}

/**
 * "Na faixa" (#249): o dono marca, na galeria, as fotos que aparecem na faixa
 * da página do projeto, na ordem da marcação. Só o dono logado (checkAuth, não
 * a editora). { slug, foto, on } marca/desmarca uma; { slug, limpar: true }
 * esvazia. Teto: FAIXA_MAX_FOTOS. Guardado em `faixaFotos`.
 * @param {Request} request
 * @param {Env} env
 */
async function handleFaixaDoProjeto(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  if (typeof body.slug !== 'string') return jsonErr('Projeto inválido.', 400);
  const limpar = body.limpar === true;
  const foto = typeof body.foto === 'string' ? body.foto : '';
  if (!limpar && !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === body.slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  let faixa = limpar ? [] : normalizaFaixa(events[idx].faixaFotos);
  if (!limpar) {
    if (body.on === false) faixa = faixa.filter(id => id !== foto);
    else if (!faixa.includes(foto)) {
      if (faixa.length >= FAIXA_MAX_FOTOS) return jsonErr(`A faixa aceita até ${FAIXA_MAX_FOTOS} fotos. Tire alguma antes.`, 400);
      faixa.push(foto);
    }
  }
  events[idx] = { ...events[idx], faixaFotos: faixa, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  return jsonOk({ faixa });
}

/**
 * "Ano do evento" (v3.9.0), na faixa do dono na página do evento: a data que
 * vale na linha do tempo quando a das fotos está errada. `data: ''` volta à
 * automática (a das fotos). Guardado em `datasEventos` { [cap]: "AAAA" | "AAAA-MM" }.
 * @param {Request} request
 * @param {Env} env
 */
async function handleDataDoEvento(request, env) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await autorizaNoAlbum(request, env, body.slug);
  if (authErr) return authErr;
  const cap = typeof body.cap === 'string' && CAP_SLUG_RE.test(body.cap) ? body.cap : '';
  if (!cap) return jsonErr('Evento inválido.', 400);
  const data = typeof body.data === 'string' ? body.data : '';
  if (data && !DATA_DO_EVENTO_RE.test(data)) return jsonErr('Data inválida: use o ano (2024) ou ano e mês (2024-03).', 400);
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === body.slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  const datas = normalizaDatasEventos(events[idx].datasEventos);
  if (data) datas[cap] = data; else delete datas[cap];
  events[idx] = { ...events[idx], datasEventos: datas, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  return jsonOk({ datas });
}

/**
 * As datas escolhidas por evento, conferidas: slug de capítulo → "AAAA" ou
 * "AAAA-MM", até 200.
 * @param {unknown} v
 * @returns {Record<string, string>}
 */
export function normalizaDatasEventos(v) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, d] of Object.entries(/** @type {Record<string, unknown>} */ (v)).slice(0, 200)) {
    if (CAP_SLUG_RE.test(k) && typeof d === 'string' && DATA_DO_EVENTO_RE.test(d)) out[k] = d;
  }
  return out;
}

/**
 * As capas escolhidas por evento, conferidas: slug de capítulo → ID do Drive,
 * até 200.
 * @param {unknown} v
 * @returns {Record<string, string>}
 */
export function normalizaCapasEventos(v) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, id] of Object.entries(/** @type {Record<string, unknown>} */ (v)).slice(0, 200)) {
    if (CAP_SLUG_RE.test(k) && typeof id === 'string' && idDriveValido(id)) out[k] = id;
  }
  return out;
}

/**
 * Oculta (ou mostra de novo) UMA foto da galeria de um projeto — o caminho
 * de um pedido de remoção (LGPD) ou de uma foto que não devia estar lá. Só o
 * dono. A foto continua no Drive: ocultar tira da galeria e do download do
 * site; para tirar de vez, apaga-se no Drive. Uma escrita de KV por clique.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 */
async function handleOcultarFoto(request, env, ctx) {
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const authErr = await autorizaNoAlbum(request, env, body.slug);
  if (authErr) return authErr;
  const { slug, foto } = body;
  if (typeof foto !== 'string' || !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  // Capítulo da foto (só para o aviso ao autor achá-la): o texto vira slug
  // válido ou é descartado.
  const capOcultar = typeof body.cap === 'string' && CAP_SLUG_RE.test(body.cap) ? body.cap : '';
  if (typeof body.oculta !== 'boolean') return jsonErr('Diga se a foto fica oculta (true) ou visível (false).', 400);

  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.slug === slug);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);
  const atual = normalizaOcultas(events[idx].fotosOcultas);
  const ja = atual.includes(foto);
  if (ja === body.oculta) return jsonOk({ ocultas: atual });
  if (body.oculta && atual.length >= GALERIA_MAX_OCULTAS) {
    return jsonErr(`Este projeto já tem ${GALERIA_MAX_OCULTAS} fotos ocultas. Apague as que não servem no Drive.`, 409);
  }
  const ocultas = body.oculta ? [...atual, foto] : atual.filter(id => id !== foto);
  // Devolver uma foto à galeria encerra a pendência dela (é o "Devolver à
  // galeria" do painel); ocultar de novo não mexe — a pendência é do pedido.
  const pendentes = normalizaPendentes(events[idx].ocultasPendentes, ocultas);
  events[idx] = { ...events[idx], fotosOcultas: ocultas, ocultasPendentes: pendentes, updatedAt: new Date().toISOString() };
  await saveEvents(env, events);
  // Ocultar tira a foto das páginas, do download e de /f/ (a rota confere a
  // lista a cada pedido); as cópias no R2 são apagadas aqui (v3.8.8).
  await apagaCopiasDasOcultadas(env, atual, ocultas);
  // O autor da foto (se tem e-mail nos créditos) é avisado; sem esperar e sem
  // poder falhar a ação.
  ctx?.waitUntil(avisaAutor(env, events[idx], { fotoId: foto, tipo: body.oculta ? 'oculta' : 'restaurada', capitulo: capOcultar }));
  return jsonOk({ ocultas, pendentes: pendentes.map(p => p.id) });
}


/**
 * "Pedir remoção desta foto", feito por um VISITANTE da galeria. O pedido NÃO
 * esconde a foto: só o dono esconde, depois de analisar (decisão do dono,
 * nov/2026). Ele é registrado como qualquer outro pedido de remoção — aparece
 * em Pedidos e gera os dois e-mails (ao dono, na hora; ao visitante, a
 * confirmação) —, e o dono decide no painel: "Remover da galeria" ou "Manter na
 * galeria". "Responsável por um menor" leva assunto de prioridade.
 *
 * Endpoint próprio, e não o /api/removal-request: aquele pede telefone, o
 * aceite da política e uma forma de identificar a foto (número, link ou
 * arquivo) — três campos que aqui não existem (a foto é a que o visitante tem
 * aberta). O miolo comum (gravar, avisar, confirmar) é `registraPedidoPublico`.
 *
 * Ordem, da mais barata à mais cara, e cada passo só roda se o anterior passou:
 * honeypot, token do formulário, limite de pedidos por IP, Turnstile, corpo,
 * acesso ao álbum (as mesmas regras da galeria: família/privado só com o passe,
 * "Em breve" é 404) e a foto estar NA LISTAGEM. Custo no pior caso (listagem
 * fria): ~45 subrequisições dos 50 do plano free; no caso comum, ~10. Escritas
 * de KV: só as do pedido (registro + carimbo dos e-mails), NENHUMA do evento —
 * e nunca uma por visitante.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 */
export async function handleGaleriaRemocao(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  // Honeypot: 200 comum, como no formulário do projeto — um 4xx ensinaria ao
  // bot que existe um campo a evitar.
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true });

  const formSecret = signingSecret(env);
  if (formSecret) {
    const t = await verifyToken(formSecret, String(body.form_token || ''), {
      purpose: 'form',
      scope: 'galeria-remocao',
      ttlSecs: FORM_TOKEN_TTL_SECS,
      minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    if (!t.ok) {
      return t.reason === 'expired'
        ? jsonErr('O formulário expirou. Recarregue a página e envie novamente.', 410)
        : jsonErr('Não foi possível validar o envio. Recarregue a página e tente novamente.', 403);
    }
  }

  // Teto de PEDIDOS por IP/dia (cada um custa 2 escritas de KV). Antes do
  // Turnstile para que um robô com token válido não gaste siteverify à toa.
  // Dois degraus: até GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA o pedido vai ao painel
  // (2 escritas de KV); acima disso vai só por e-mail (0 escritas) até o teto
  // GALERIA_REMOCAO_EMAIL_POR_IP_DIA. Só depois disso o 429, em português claro.
  let semPainel = false;
  if (!await checkRateLimit(env, ip, 'galeria-remocao', GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA, 86400)) {
    if (!await checkRateLimit(env, ip, 'galeria-remocao-email', GALERIA_REMOCAO_EMAIL_POR_IP_DIA, 86400)) {
      return jsonErr('Recebemos muitos pedidos deste endereço hoje. Para os próximos, escreva para privacidade@lucafchala.com.', 429);
    }
    // No plano pago do Workers (v3.8.3) o KV sobra: o pedido vai ao painel
    // também, porque o e-mail pode estar no teto do dia (EMAIL_TETO_DIA).
    semPainel = !planoPago(env);
  }
  if (!(await verifyTurnstile(body.turnstileToken, env))) {
    return jsonErr('Verificação de segurança falhou. Recarregue e tente novamente.', 403);
  }

  const { slug, foto } = body;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (typeof foto !== 'string' || !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  if (!GALERIA_REMOCAO_MOTIVOS.includes(body.motivo)) return jsonErr('Escolha o motivo do pedido.', 400);
  const motivo = /** @type {string} */ (body.motivo);
  const email = String(body.email || '').trim().toLowerCase();
  if (!email || email.length > 200 || !EMAIL_RE.test(email)) return jsonErr('E-mail inválido.', 400);
  const mensagem = String(body.mensagem || '').slice(0, 1000);

  // As regras da galeria, as mesmas de quem abre a página: sem passe, 404.
  if (!await podeVerGaleria(request, env, slug)) return notFound();
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento) return notFound();
  if (!pastaDoDrive(evento.driveUrl)) return notFound();
  // Projeto com capítulos: o pedido TEM de dizer o capítulo, e a foto é
  // procurada só na pasta dele (o ID da pasta nunca vem do navegador).
  const capSlug = typeof body.cap === 'string' ? body.cap : '';
  if (capSlug && !CAP_SLUG_RE.test(capSlug)) return jsonErr('Capítulo inválido.', 400);
  if (!!evento.galeriaCapitulos !== !!capSlug) return notFound();
  const alvoLista = await alvoDaGaleria(env, evento, capSlug, false, ctx);
  if (alvoLista.kind === 'nao') return notFound();
  if (alvoLista.kind === 'erro' || !alvoLista.pasta) {
    return jsonErr('Não consegui conferir a galeria agora. Tente de novo em alguns minutos ou escreva para privacidade@lucafchala.com.', 503);
  }
  const capitulo = alvoLista.capitulo;

  /** @type {import('./drive.js').ListagemDrive} */
  let listagem;
  try {
    listagem = await listaPasta(env, alvoLista.pasta, { ctx, ...opcoesDaLista(evento, alvoLista.maxChamadas, alvoLista.capitulo) });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return jsonErr('Não consegui conferir a galeria agora. Tente de novo em alguns minutos ou escreva para privacidade@lucafchala.com.', 503);
  }
  // A foto TEM de estar na listagem do álbum: o ID vem do navegador.
  const achada = achaFoto(listagem, foto);
  if (!achada) return jsonErr('Essa foto não está mais nesta galeria.', 404);

  // `ocultada` é só informação para o dono: a foto JÁ estava oculta (ele mesmo
  // a escondeu antes). O pedido nunca esconde nada.
  const pedidoId = generateId();
  const ocultada = normalizaOcultas(evento.fotosOcultas).includes(foto);

  const req = {
    id:         pedidoId,
    eventSlug:  slug,
    eventTitle: evento.title || slug,
    method:     'galeria',
    origem:     'galeria',
    // O link da galeria: o dono, logado, abre a foto e decide.
    value:      `${new URL(request.url).origin}/galeria/${slug}${capitulo ? `/${capitulo.slug}` : ''}`,
    fotoId:     foto,
    fotoNome:   String(achada[3] || '').slice(0, 200),
    ...(capitulo ? { capSlug: capitulo.slug, capitulo: capitulo.nome.slice(0, 80) } : {}),
    motivo,
    prioridade: motivo === 'menor',
    ocultada,
    email,
    phone:      '',
    message:    mensagem,
    fileName:   null,
    fileBase64: null,
    resolved:   false,
    createdAt:  new Date().toISOString(),
  };
  /** @type {Record<string, any> & { emailStatus?: string, confirmEmailStatus?: string|null }} */
  const novo = { ...req };
  const resultado = await registraPedidoPublico(env, req, novo, { semPainel });
  if (resultado === 'perdido') return jsonErr(MSG_PEDIDO_NAO_REGISTRADO, 503);
  // Já temos a listagem: o autor da foto é avisado sem nova ida ao Drive. Nada
  // do solicitante (e-mail, mensagem) vai junto.
  ctx?.waitUntil(avisaAutor(env, evento, { fotoId: foto, tipo: 'pedido', motivo, ocultada, listagem, capitulo: capitulo ? capitulo.slug : '', capituloNome: capitulo ? capitulo.nome : '' }));
  return jsonOk({ ok: true });
}

/**
 * `attachment` com o nome em UTF-8 (RFC 6266/5987) e um ASCII de reserva para
 * quem não lê o `filename*`. O nome é o do Drive, SEM limpeza: o `filename*`
 * o leva inteiro (aspas, barras e controles viram %XX, então nada fecha o
 * cabeçalho nem injeta outro), e só o ASCII de reserva perde aspas e acentos.
 * @param {string} nome
 */
export function contentDisposition(nome) {
  const ascii = nome.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '') || 'foto.jpg';
  const utf8 = encodeURIComponent(nome).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

/**
 * "Muita gente baixando esta foto agora" (item 1g): 503 com `Retry-After`
 * sugerido entre DOWNLOAD_OCUPADO_MIN_S e DOWNLOAD_OCUPADO_MAX_S, com jitter
 * (200 pessoas na fila não voltam no mesmo segundo). O corpo JSON leva o mesmo
 * número em `retryAfter` e a marca `ocupado`, que o script da página usa para
 * montar a fila; quem navegou até aqui vê uma página comum.
 * @param {Request} request
 * @param {string} [mensagem]
 * @param {number} [retryAfter]
 */
function downloadOcupado(request, mensagem = 'Muita gente baixando esta foto agora. Tente de novo em alguns minutos.', retryAfter = 0) {
  const espera = retryAfter || DOWNLOAD_OCUPADO_MIN_S + Math.floor(Math.random() * (DOWNLOAD_OCUPADO_MAX_S - DOWNLOAD_OCUPADO_MIN_S + 1));
  const res = (request.headers.get('Accept') || '').includes('text/html')
    ? errorPage('Ops', escape(mensagem), 503)
    : jsonOk({ error: mensagem, ocupado: true, retryAfter: espera }, 503);
  res.headers.set('Retry-After', String(espera));
  return res;
}

/**
 * Falha de DriveError ao preparar um download: "ocupado" para limite do Google
 * e para a lista ainda carregando pela primeira vez; 502 para o resto.
 * @param {Request} request
 * @param {import('./drive.js').DriveError} e
 */
function erroDriveNoDownload(request, e) {
  if (e.codigo === 'limite') return downloadOcupado(request);
  if (e.codigo === 'carregando') return downloadOcupado(request, 'As fotos estão sendo carregadas. Tente de novo em instantes.', 5);
  return erroDownload(request, e.message, 502);
}

/**
 * Erro de download: página para quem abriu o link (navegação), JSON para o
 * script que montava o "Salvar no Fotos" (iPhone).
 * @param {Request} request
 * @param {string} mensagem
 * @param {number} status
 */
function erroDownload(request, mensagem, status) {
  if ((request.headers.get('Accept') || '').includes('text/html')) {
    return errorPage('Ops', escape(mensagem), status);
  }
  return jsonErr(mensagem, status);
}

// ---------------------------------------------------------------------------
// Backup — full site state (v3), with v1/v2-compatible restore
// ---------------------------------------------------------------------------
// v3 acrescenta `consent`: o registro de consentimento do D1, numa forma
// compacta (os nomes das colunas uma vez, cada aceite uma lista de valores) —
// em objetos, os 24 nomes repetidos a cada linha quase dobravam o arquivo.
/**
 * @param {{ events: Evento[], categories: string[], removalRequests: Record<string, any>[], consent?: Record<string, any> }} data
 */
export function buildBackup({ events, categories, removalRequests, consent }) {
  return JSON.stringify({
    version: 3,
    backupAt: new Date().toISOString(),
    eventCount: events.length,
    events,
    categories,
    removalRequests,
    consent: consent || consentAusente('seção não gerada'),
  });
}

// O registro de consentimento no backup (v3). `id` vem primeiro: é por ele que
// o restore deduplica (INSERT OR IGNORE).
const CONSENT_BACKUP_COLS = ['id', ...CONSENT_COLS];

// Teto de linhas do backup pelo painel. O plano gratuito dá 10 ms de CPU por
// requisição, e o custo aqui é JSON: o runtime lê o resultado do D1 e o
// arquivo inteiro é serializado de novo. Medido em node (out/2026), com linhas
// do tamanho das de produção (~740 bytes): 1000 linhas ≈ 5 ms, 2000 ≈ 8,5 ms,
// 5000 ≈ 22 ms — só o JSON, sem os eventos. Estourar o orçamento não "corta" o
// arquivo, derruba o download inteiro; por isso o teto, com folga. Acima
// dele o backup leva as linhas MAIS RECENTES e diz, na seção, que está
// incompleto: o caminho completo é `wrangler d1 export` (docs/RELEASE.md).
// O restore usa o mesmo teto, pelo mesmo orçamento.
//
// No Workers Paid (`WORKERS_PLANO = "pago"`, desde nov/2026) o orçamento padrão
// é de 30 s de CPU, e o teto sobe para CONSENT_BACKUP_MAX_LINHAS_PAGO: pela
// mesma medida, 30 000 linhas ≈ 130 ms de JSON e ~22 MB, abaixo do teto de 32 MB
// do corpo do restore (CORPO_BACKUP_MAX). O registro é a prova LGPD de cada
// aceite; cortar os mais antigos tirava justamente os que uma disputa pede.
const CONSENT_BACKUP_MAX_LINHAS = 1500;
const CONSENT_BACKUP_MAX_LINHAS_PAGO = 30_000;
/** @param {Env} env */
const tetoDoConsentimento = env => (planoPago(env) ? CONSENT_BACKUP_MAX_LINHAS_PAGO : CONSENT_BACKUP_MAX_LINHAS);
// Linhas por chamada de `batch()` no restore. Um batch conta como UMA consulta
// no limite por invocação (50 no gratuito) e roda numa transação: se falhar,
// perde-se só o lote, e restaurar o mesmo arquivo de novo continua dali
// (INSERT OR IGNORE). 1500 linhas = 15 lotes.
const CONSENT_RESTORE_LOTE = 100;

/**
 * @param {string} motivo
 */
function consentAusente(motivo) {
  return { tabela: 'image_use_consent', ausente: true, motivo };
}

// A seção `consent` do backup. Nunca lança: sem D1, ou com ele fora, o backup
// sai mesmo assim (eventos, categorias, pedidos) e a seção DIZ que faltou —
// e o healthz também. Sumir calada faria o dono guardar um arquivo achando
// que tem a prova de aceite dentro.
/**
 * @param {Env} env
 * @returns {Promise<Record<string, any>>}
 */
export async function consentParaBackup(env) {
  if (!env.CONSENT_DB) return consentAusente('Banco do registro de consentimento (D1) não configurado neste ambiente.');
  try {
    const db = env.CONSENT_DB;
    const teto = tetoDoConsentimento(env);
    const [contagem, linhas] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS n FROM image_use_consent').first(),
      db.prepare(`SELECT ${CONSENT_BACKUP_COLS.join(', ')} FROM image_use_consent ORDER BY created_at DESC LIMIT ?`)
        .bind(teto).raw(),
    ]);
    // Um aceite gravado entre as duas consultas não pode fazer o total ficar
    // menor que o que veio.
    const total = Math.max(Number(contagem && contagem.n) || 0, linhas.length);
    const completo = linhas.length >= total;
    return {
      tabela: 'image_use_consent',
      colunas: CONSENT_BACKUP_COLS,
      linhas,
      total,
      completo,
      ...(completo ? {} : {
        motivo: `Só os ${linhas.length} aceites mais recentes de ${total}: acima de ${teto} o backup do painel não cabe no limite de CPU. O registro inteiro sai por "wrangler d1 export" (docs/RELEASE.md).`,
      }),
    };
  } catch (e) {
    noteDegraded('backup sem o registro de consentimento', 'D1 não respondeu à leitura do backup; o arquivo saiu sem a seção consent', e);
    return consentAusente(`O banco do registro de consentimento (D1) não respondeu: ${errMessage(e).slice(0, 200)}`);
  }
}

// Como cada coluna do registro volta de um backup. O restore grava direto no
// D1, sem passar por handleDriveLink, então tudo o que lá é garantido pelo
// servidor (tamanhos, tipos, enum) é conferido aqui. Uma linha fora disto é
// RECUSADA, não aparada: num registro de prova, um valor alterado é pior que
// um valor ausente. Os tetos são os do INSERT (os `.slice()` dele).
// `obrigatoria` = NOT NULL na tabela, ou o que o restore precisa (id).
/** @typedef {{ tipo: 'texto', max: number, re?: RegExp, obrigatoria?: boolean } | { tipo: 'inteiro', min: number, max: number, obrigatoria?: boolean } | { tipo: 'data', obrigatoria: true } | { tipo: 'enum', valores: string[] }} ColunaConsent */
/** @type {Record<string, ColunaConsent>} */
const CONSENT_RESTORE_COLS = {
  id: { tipo: 'texto', max: 64, re: /^[a-f0-9]{1,64}$/, obrigatoria: true },
  created_at: { tipo: 'data', obrigatoria: true },
  event_slug: { tipo: 'texto', max: 60, re: /^[a-z0-9-]{1,60}$/, obrigatoria: true },
  event_title: { tipo: 'texto', max: 200 },
  drive_target: { tipo: 'texto', max: 32, re: /^[a-z+]*$/ },
  access_type: { tipo: 'enum', valores: ACCESS_TYPES },
  terms_version: { tipo: 'texto', max: 40, obrigatoria: true },
  terms_hash: { tipo: 'texto', max: 64, re: /^(?:[a-f0-9]{64})?$/ },
  consent_text: { tipo: 'texto', max: 2000 },
  declaration_text: { tipo: 'texto', max: 2000 },
  consenter_name: { tipo: 'texto', max: 120 },
  turnstile_ok: { tipo: 'inteiro', min: 0, max: 2, obrigatoria: true },
  ip: { tipo: 'texto', max: 64 },
  country: { tipo: 'texto', max: 8 },
  region: { tipo: 'texto', max: 80 },
  city: { tipo: 'texto', max: 120 },
  timezone: { tipo: 'texto', max: 64 },
  asn: { tipo: 'inteiro', min: 0, max: 4294967295 },
  as_org: { tipo: 'texto', max: 160 },
  colo: { tipo: 'texto', max: 16 },
  user_agent: { tipo: 'texto', max: 400 },
  accept_language: { tipo: 'texto', max: 120 },
  referrer: { tipo: 'texto', max: 400 },
  page_url: { tipo: 'texto', max: 400 },
};
const DATA_ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/**
 * Um valor de uma coluna do registro, conferido. `undefined` = recusado.
 * @param {ColunaConsent} spec
 * @param {unknown} v
 * @returns {string|number|null|undefined}
 */
function valorDeConsentimento(spec, v) {
  if (v === null) return spec.tipo !== 'data' && !('obrigatoria' in spec && spec.obrigatoria) ? null : undefined;
  if (spec.tipo === 'inteiro') {
    return typeof v === 'number' && Number.isInteger(v) && v >= spec.min && v <= spec.max ? v : undefined;
  }
  if (typeof v !== 'string') return undefined;
  if (spec.tipo === 'enum') return spec.valores.includes(v) ? v : undefined;
  if (spec.tipo === 'data') return DATA_ISO_UTC.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined;
  if (v.length > spec.max) return undefined;
  if (spec.re && !spec.re.test(v)) return undefined;
  return v;
}

/**
 * Uma linha do backup → os valores na ordem de CONSENT_BACKUP_COLS, ou o
 * motivo de não entrar.
 * @param {string[]} colunas os nomes da seção, já conferidos
 * @param {unknown} linha
 * @param {{ corteMs: number, agoraMs: number }} prazo
 * @returns {{ valores: (string|number|null)[] } | { recusa: 'invalida'|'vencida' }}
 */
export function linhaDeConsentimentoRestaurada(colunas, linha, { corteMs, agoraMs }) {
  if (!Array.isArray(linha) || linha.length !== colunas.length) return { recusa: 'invalida' };
  /** @type {Record<string, unknown>} */
  const porNome = {};
  colunas.forEach((c, i) => { porNome[c] = linha[i]; });
  /** @type {(string|number|null)[]} */
  const valores = [];
  for (const nome of CONSENT_BACKUP_COLS) {
    const v = valorDeConsentimento(CONSENT_RESTORE_COLS[nome], nome in porNome ? porNome[nome] : null);
    if (v === undefined) return { recusa: 'invalida' };
    valores.push(v);
  }
  const quando = Date.parse(String(valores[1]));
  // Um aceite "do futuro" escaparia da poda por anos; um mais velho que a
  // retenção já devia ter sido apagado — restaurá-lo desfaria a poda
  // (docs/legal/politica-de-retencao.md).
  if (quando > agoraMs + 3600_000) return { recusa: 'invalida' };
  if (quando < corteMs) return { recusa: 'vencida' };
  return { valores };
}

// Restore da seção `consent` (v3). Decisão: SIM, reinsere — o registro é a
// prova de aceite (LGPD), e um backup que não o devolve não salva nada no dia
// em que o D1 se perder. Mas só ACRESCENTA: INSERT OR IGNORE por `id`, então
// uma linha que já existe nunca é alterada (o registro é só de inclusão), e
// restaurar o mesmo arquivo duas vezes não duplica nada. Na prévia de PR não
// entra (IP, aparelho e nome de terceiros — como os pedidos de remoção).
/**
 * @param {Env} env
 * @param {unknown} consent
 * @returns {Promise<Record<string, any>>}
 */
async function restauraConsentimento(env, consent) {
  if (!consent || typeof consent !== 'object' || Array.isArray(consent)) return { consentError: 'Seção "consent" inválida.' };
  const c = /** @type {Record<string, any>} */ (consent);
  if (c.ausente === true) return { consentMissingInBackup: true };
  if (!Array.isArray(c.colunas) || !Array.isArray(c.linhas)) return { consentError: 'Seção "consent" sem colunas ou linhas.' };
  if (ehPrevia(env)) return { consentSkipped: c.linhas.length };
  if (!env.CONSENT_DB) return { consentError: 'Registro de consentimentos não configurado.', consentAdded: 0 };

  // Colunas: só nomes conhecidos, sem repetição, e as obrigatórias presentes.
  // Uma lista que não se lê torna TODAS as linhas ilegíveis — aí sim a seção
  // inteira fica de fora, dizendo por quê.
  const colunas = c.colunas;
  const conhecidas = colunas.every(/** @param {unknown} n */ n => typeof n === 'string' && Object.hasOwn(CONSENT_RESTORE_COLS, n));
  const obrigatorias = Object.entries(CONSENT_RESTORE_COLS).filter(([, s]) => 'obrigatoria' in s && s.obrigatoria).map(([n]) => n);
  if (!conhecidas || new Set(colunas).size !== colunas.length || !obrigatorias.every(n => colunas.includes(n))) {
    return { consentError: 'Colunas do registro de consentimento desconhecidas, repetidas ou faltando.', consentAdded: 0 };
  }

  const agoraMs = Date.now();
  const prazo = { corteMs: agoraMs - CONSENT_RETENTION_DAYS * 86400_000, agoraMs };
  let rejeitadas = 0, vencidas = 0;
  /** @type {(string|number|null)[][]} */
  const validas = [];
  const linhas = c.linhas.slice(0, tetoDoConsentimento(env));
  for (const linha of linhas) {
    const r = linhaDeConsentimentoRestaurada(colunas, linha, prazo);
    if ('recusa' in r) { if (r.recusa === 'vencida') vencidas++; else rejeitadas++; continue; }
    validas.push(r.valores);
  }

  const db = env.CONSENT_DB;
  const sql = `INSERT OR IGNORE INTO image_use_consent (${CONSENT_BACKUP_COLS.join(', ')}) VALUES (${CONSENT_BACKUP_COLS.map(() => '?').join(',')})`;
  let gravadas = 0, processadas = 0;
  /** @type {Record<string, any>} */
  const out = {};
  try {
    for (let i = 0; i < validas.length; i += CONSENT_RESTORE_LOTE) {
      const lote = validas.slice(i, i + CONSENT_RESTORE_LOTE);
      const res = await db.batch(lote.map(v => db.prepare(sql).bind(...v)));
      for (const r of res) gravadas += Number(r && r.meta && r.meta.changes) || 0;
      processadas += lote.length;
    }
  } catch (e) {
    noteDegraded('restore do registro de consentimento parou', 'D1 recusou um lote do restore; restaurar o mesmo arquivo de novo continua de onde parou', e);
    out.consentError = `O banco do registro de consentimento recusou a gravação: ${errMessage(e).slice(0, 200)}`;
    out.consentNotWritten = validas.length - processadas;
  }
  out.consentAdded = gravadas;
  // Já existiam no D1 (ou vieram repetidas no próprio arquivo — a segunda
  // cópia esbarra na primeira): o OR IGNORE as deixou como estavam.
  out.consentDuplicates = processadas - gravadas;
  if (rejeitadas) out.consentRejected = rejeitadas;
  if (vencidas) out.consentExpired = vencidas;
  if (c.linhas.length > linhas.length) out.consentOverLimit = c.linhas.length - linhas.length;
  if (c.completo === false) out.consentIncompleteBackup = true;
  return out;
}

// Restore is the one path that writes events without going through
// normalizeEventFields(), so a hand-edited backup could inject `javascript:`
// into a public href or a non-object entry could 500 the gallery. Sanitize
// shape, identity and the fields the pages use as sinks; pass everything else
// (unknown fields included) through untouched, and never invent a field the
// backup did not bring.
const RESTORE_URL_FIELDS = ['driveUrl', 'driveUrlInstagram', 'driveUrlVideos', 'projectUrl', 'thumbnailUrl'];

// Campos de TEXTO, com os mesmos tetos de normalizeEventFields(). As páginas
// públicas os tratam como string (`.toLowerCase()` na galeria, `.slice()` e
// `.split()` na data) — um `"title": 2026` num backup editado à mão LANÇAVA
// TypeError dentro de galleryHTML e derrubava a home inteira com 500.
const RESTORE_TEXT_FIELDS = {
  title: 200, longDescription: 5000, eventCredits: 200, internalNotes: 5000, category: MAX_CATEGORY_LEN,
  galeriaAbertura: GALERIA_ABERTURA_MAX, galeriaOrdem: 7200, galeriaAjusteHorario: 2400, tagsTopo: 400, galeriaRecado: GALERIA_RECADO_MAX, pixNome: 40, pixCidade: 30,
};
const RESTORE_DATE_FIELDS = ['date', 'promisedDate'];

/**
 * @param {unknown} v
 */
function textoRestaurado(v) {
  if (typeof v === 'string') return v;
  // Número vira o texto dele ("title": 2026 → "2026"); objeto, lista e
  // booleano não têm leitura honesta como texto e viram vazio.
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}

// Link de Drive falso que a PRÉVIA grava no lugar do real nos álbuns restritos.
// Só precisa ser https e não vazio: a página e `driveTarget` olham se o campo
// existe, e nenhum dos dois abre o álbum.
const DRIVE_FALSO_DA_PREVIA = 'https://drive.google.com/drive/folders/previa-sem-album-real';
const CAMPOS_DRIVE = ['driveUrl', 'driveUrlInstagram', 'driveUrlVideos'];

// O Turnstile da prévia passa para qualquer visitante, então
// `POST /api/drive-link` devolve o `driveUrl` de quem pedir. Restaurar o backup
// de produção ali com os links reais dos álbuns private/family os entregaria a
// qualquer pessoa: nas prévias eles entram trocados por um falso.
/**
 * @param {unknown[]} eventos
 * @returns {unknown[]}
 */
export function neutralizaLinksRestritosNaPrevia(eventos) {
  return eventos.map(ev => {
    if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return ev;
    const e = /** @type {Record<string, any>} */ (ev);
    if (!isRestrictedAccess(e) && !exigeAprovacao(e)) return ev;
    const out = { ...e };
    for (const f of CAMPOS_DRIVE) {
      if (typeof out[f] === 'string' && out[f].trim()) out[f] = DRIVE_FALSO_DA_PREVIA;
    }
    return out;
  });
}

// Um evento do backup só entra com IDENTIDADE utilizável — sem ela ele não é
// dado a preservar, é armadilha:
//   • `id`: é por ele que o painel edita e apaga (`/api/events/<id>`). Sem id,
//     ou com um que não sobrevive a ser um trecho de URL, o evento ficava
//     visível e impossível de editar ou apagar — e o restore nunca apaga.
//   • `slug`: vai cru para o `href` do card (`/<slug>`). Um `/evil.example`
//     virava `href="//evil.example"`, link de protocolo relativo para FORA do
//     site; e um slug reservado (`sobre`) simplesmente nunca abre.
/**
 * @param {any} ev
 */
function identidadeRestauravel(ev) {
  return typeof ev.id === 'string' && /^[\w-]{1,64}$/.test(ev.id) && validateSlug(ev.slug);
}

/**
 * @param {any} ev
 */
export function sanitizeRestoredEvent(ev) {
  const out = { ...ev };
  for (const f of RESTORE_URL_FIELDS) {
    if (out[f] !== undefined) out[f] = toHttps(String(out[f] ?? '').slice(0, MAX_URL_LENGTH));
  }
  if (Array.isArray(out.photos)) {
    out.photos = out.photos.map(/** @param {unknown} u */ u => toHttps(String(u ?? '').slice(0, MAX_URL_LENGTH))).filter(Boolean);
  }
  for (const [f, max] of Object.entries(RESTORE_TEXT_FIELDS)) {
    if (out[f] !== undefined && out[f] !== null) out[f] = textoRestaurado(out[f]).slice(0, max);
  }
  for (const f of RESTORE_DATE_FIELDS) {
    if (out[f] !== undefined && !(typeof out[f] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(out[f]))) out[f] = '';
  }
  // Os dois campos de enum: normalizeEventFields() os valida no caminho
  // normal, mas restore não passa por lá. Desembocam em atributo de HTML no
  // painel (escapado no sink); isto impede o valor absurdo de ser GRAVADO.
  if (out.status !== undefined && !EVENT_STATUSES.includes(out.status)) out.status = DEFAULT_EVENT.status;
  if (out.accessType !== undefined && !ACCESS_TYPES.includes(out.accessType)) out.accessType = DEFAULT_EVENT.accessType;
  // O aviso de novas fotos soma horas a uma data para decidir se aparece — um
  // número absurdo aqui virava RangeError na página do projeto.
  if (out.photosAlert !== undefined) out.photosAlert = normalizePhotosAlert(out.photosAlert, { ...DEFAULT_EVENT.photosAlert });
  // Vira pedaço de URL (src do iframe e da miniatura): só um ID válido passa.
  if (out.youtubeId !== undefined) out.youtubeId = youtubeIdFrom(out.youtubeId);
  if (out.youtubeMais !== undefined) out.youtubeMais = youtubeMaisFrom(out.youtubeMais);
  // Decide o que o público vê na galeria: só IDs do Drive válidos.
  if (out.fotosOcultas !== undefined) out.fotosOcultas = normalizaOcultas(out.fotosOcultas);
  if (out.faixaFotos !== undefined) out.faixaFotos = normalizaFaixa(out.faixaFotos);
  // A pendência só vale sobre uma foto que continua oculta: restaurada junto
  // da lista (ou, sem ela, descartada — nada de ID solto virar "oculta a pedido").
  if (out.ocultasPendentes !== undefined) out.ocultasPendentes = normalizaPendentes(out.ocultasPendentes, out.fotosOcultas ?? []);
  // Créditos viram nome na página, no JSON-LD e no arquivo baixado; as duas
  // opções da galeria são booleanas. Nada de tipo inesperado gravado.
  if (out.galeriaCreditos !== undefined) out.galeriaCreditos = normalizaCreditos(out.galeriaCreditos);
  if (out.galeriaCapitulos !== undefined) out.galeriaCapitulos = out.galeriaCapitulos === true;
  if (out.buscaRosto !== undefined) out.buscaRosto = out.buscaRosto === true;
  if (out.buscaTexto !== undefined) out.buscaTexto = out.buscaTexto === true;
  if (out.buscaLeituras !== undefined) out.buscaLeituras = normalizaBuscaLeituras(out.buscaLeituras);
  if (out.destaqueMaximo !== undefined) out.destaqueMaximo = out.destaqueMaximo === true;
  // Lançamento marcado (v3.5): restaurar um backup NUNCA lança nada. Data que
  // já passou (ou inválida, ou longe demais) vira "sem lançamento marcado".
  if (out.lancarEm !== undefined) {
    const t = typeof out.lancarEm === 'string' ? Date.parse(out.lancarEm) : NaN;
    const agora = Date.now();
    out.lancarEm = Number.isFinite(t) && t > agora && t <= agora + LANCAMENTO_MAX_DIAS * 864e5 ? new Date(t).toISOString() : '';
  }
  if (out.lancarContagem !== undefined) out.lancarContagem = out.lancarContagem === true;
  if (out.previaSenha !== undefined && !senhaPreviaValida(out.previaSenha)) out.previaSenha = '';
  if (out.editoraSenha !== undefined && !senhaPreviaValida(out.editoraSenha)) out.editoraSenha = '';
  if (out.controleSenha !== undefined && !senhaPreviaValida(out.controleSenha)) out.controleSenha = '';
  if (out.controleEmail !== undefined) out.controleEmail = out.controleEmail === true;
  if (out.controleAprovacao !== undefined) out.controleAprovacao = out.controleAprovacao === true;
  if (out.controleDias !== undefined) { const n = Math.floor(Number(out.controleDias)); out.controleDias = Number.isFinite(n) && n >= 1 ? Math.min(CONTROLE_DIAS_MAX, n) : 0; }
  for (const g of ['controleGeracao', 'controleGeracaoEmail']) {
    if (out[g] !== undefined) { const n = Math.floor(Number(out[g])); out[g] = Number.isFinite(n) && n >= 0 && n < 1e9 ? n : 0; }
  }
  if (out.disponivelAte !== undefined) out.disponivelAte = normalizaDisponivelAte(out.disponivelAte);
  if (out.pixChave !== undefined) out.pixChave = chavePixValida(out.pixChave);
  if (out.galeriaEstilo !== undefined && !GALERIA_ESTILOS.includes(out.galeriaEstilo)) out.galeriaEstilo = GALERIA_ESTILOS[0];
  if (out.nomesAmigaveis !== undefined) out.nomesAmigaveis = out.nomesAmigaveis === true;
  if (out.galeriaAtualizacaoAuto !== undefined) out.galeriaAtualizacaoAuto = out.galeriaAtualizacaoAuto !== false;
  if (out.galeriaPeriodo !== undefined) out.galeriaPeriodo = periodoValido(out.galeriaPeriodo);
  // Vira CSS (aspect-ratio) na página do projeto: só ID válido e número na faixa.
  if (out.capasProporcao !== undefined) out.capasProporcao = normalizaProporcoes(out.capasProporcao);
  return out;
}

// Pedidos de remoção restaurados são renderizados no painel e exportados em
// CSV, então um backup adulterado podia plantar tipo inesperado ou registro
// sem `id` (colide no Map de dedupe). Só chaves conhecidas sobrevivem.
const RESTORE_REQUEST_STRINGS = {
  id: 64, eventSlug: 60, eventTitle: 200, method: 20, value: 500,
  email: 200, phone: 50, message: 1000, fileName: 200,
  createdAt: 40, resolvedAt: 40,
  emailStatus: 220, confirmEmailStatus: 220, resolvedEmailStatus: 220,
  // Pedido feito pela galeria (POST /api/galeria/remocao).
  fotoId: 80, fotoNome: 200, motivo: 20, origem: 20, desfecho: 20, capSlug: 60, capitulo: 80,
};

/**
 * @param {any} r
 */
export function sanitizeRestoredRequest(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  // Sem id não há como deduplicar nem resolver depois — o registro é inútil.
  if (typeof r.id !== 'string' || !/^[a-f0-9]{1,64}$/.test(r.id)) return null;

  /** @type {Record<string, any>} */
  const out = { resolved: r.resolved === true };
  for (const [key, max] of Object.entries(RESTORE_REQUEST_STRINGS)) {
    if (typeof r[key] === 'string') out[key] = r[key].slice(0, max);
  }
  // Os dois sinalizadores do pedido da galeria: só booleano de verdade (o
  // painel decide cor e selo por eles). `fotoId` vira parte de uma URL de
  // miniatura, então só um ID do Drive válido sobrevive.
  for (const k of ['prioridade', 'ocultada']) if (r[k] === true) out[k] = true;
  if (out.fotoId !== undefined && !idDriveValido(out.fotoId)) delete out.fotoId;
  if (out.motivo !== undefined && !GALERIA_REMOCAO_MOTIVOS.includes(out.motivo)) delete out.motivo;
  if (out.desfecho !== undefined && !DESFECHOS_DA_FOTO.includes(out.desfecho)) delete out.desfecho;
  // O binário nunca é guardado (só viaja no e-mail); um backup que traga um
  // não vai reintroduzi-lo em KV.
  out.fileBase64 = null;
  return out;
}

/**
 * @param {Evento[]} current
 * @param {any[]} backupEvents
 */
export function mergeRestore(current, backupEvents) {
  const result = [...current];
  let added = 0, updated = 0, skipped = 0;
  for (const raw of backupEvents) {
    // Skip junk entries instead of letting them reach KV (null/string/array).
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { skipped++; continue; }
    // Sem id e slug utilizáveis o evento não entra — nem como novo, nem
    // SUBSTITUINDO um existente de mesmo id (que perderia o slug que tinha).
    if (!identidadeRestauravel(raw)) { skipped++; continue; }
    const bEv = sanitizeRestoredEvent(raw);
    const idx = result.findIndex(e => e.id === bEv.id);
    if (idx === -1) {
      result.push(bEv);
      added++;
    } else {
      const ct = new Date(result[idx].updatedAt || result[idx].createdAt || 0).getTime();
      const bt = new Date(bEv.updatedAt || bEv.createdAt || 0).getTime();
      if (bt > ct) { result[idx] = bEv; updated++; }
    }
  }
  return { events: result, added, updated, skipped };
}

// Marca o instante da entrega em `backup:ultimo` (o lembrete "último backup há N
// dias" do painel). Só depois de o arquivo estar pronto — um backup que falhou
// não conta — e fora do caminho da resposta: o download não espera o KV nem
// falha por ele (a recusa vai para o healthz, ver registraUltimoBackup).
// `headOnly`: HEAD não baixa nada. Uma escrita por download.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 * @param {boolean} [headOnly]
 */
export async function handleGetBackup(request, env, ctx, headOnly = false) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const [events, categories, removalRequests, consent] = await Promise.all([
    getEvents(env, true), getCategories(env), listaPedidos(env), consentParaBackup(env),
  ]);
  const date = new Date().toISOString().split('T')[0];
  const arquivo = buildBackup({ events, categories, removalRequests, consent });
  if (!headOnly) {
    const marcado = registraUltimoBackup(env);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(marcado);
    else await marcado;
  }
  return new Response(arquivo, {
    headers: {
      // no-store importa especialmente aqui: o backup traz TODOS os pedidos de
      // remoção, com e-mail e telefone de cada titular, e o registro de
      // consentimento, com o IP e o aparelho de cada aceite.
      ...dataSecurityHeaders('application/json; charset=utf-8'),
      'Content-Disposition': `attachment; filename="fotos-backup-${date}.json"`,
      // O painel lê isto para avisar, no toast, um backup sem o registro (D1
      // fora) ou só com parte dele (acima do teto) — sem abrir o arquivo.
      'X-Backup-Consentimento': consent.ausente ? 'ausente' : consent.completo ? 'completo' : 'parcial',
    },
  });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
async function handleRestoreBackup(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request, CORPO_BACKUP_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (!Array.isArray(body.events)) return jsonErr('Backup inválido: campo "events" ausente.', 400);

  // `fresh: true` (read-modify-write, como criar/editar/apagar projeto): sem
  // ele, restore podia mesclar sobre cache de até 30s (apagando um projeto
  // criado noutro isolate) ou, pior, sobre a cópia de sobrevivência de até 7
  // dias se o KV estivesse fora — e gravar isso como se fosse o estado atual.
  const current = await getEvents(env, true);
  const doBackup = ehPrevia(env) ? neutralizaLinksRestritosNaPrevia(body.events) : body.events;
  const { events: merged, added, updated, skipped } = mergeRestore(current, doBackup);
  await saveEvents(env, merged);
  // `categories` e `removalRequestsAdded` entram depois, só quando o backup
  // traz essas seções (v2). A forma inferida do literal não as inclui.
  // `skipped` é dito sempre: um evento do backup que não entrou (sem id ou
  // slug utilizável) precisa aparecer na confirmação, não sumir calado.
  /** @type {Record<string, any>} */
  const result = { ok: true, added, updated, skipped, total: merged.length };

  // As seções abaixo são independentes: uma que falha NUNCA impede as outras de
  // rodar nem de aparecer na resposta (`<seção>Error`). E a ordem importa para
  // o plano gratuito (50 subrequisições por invocação): o registro de
  // consentimento é poucas chamadas ao D1 (um lote por 100 aceites) e é a PROVA
  // de aceite — vem ANTES do laço dos pedidos de remoção, que grava uma chave de
  // KV por pedido (até 500) e é quem estoura o teto. Se o teto chegar, são os
  // pedidos que ficam para uma segunda restauração do mesmo arquivo (id que já
  // existe é pulado), não os aceites.

  // v3: o registro de consentimento (D1). Backup v1/v2 não tem a seção.
  if (body.consent !== undefined) {
    try {
      Object.assign(result, await restauraConsentimento(env, body.consent));
    } catch (e) {
      noteDegraded('restore do registro de consentimento falhou', errMessage(e).slice(0, 120), e);
      result.consentError = `Não foi possível restaurar o registro de consentimento: ${errMessage(e).slice(0, 200)}`;
    }
  }

  // v2 sections — optional and backward-compatible (v1 backups simply omit them).
  if (Array.isArray(body.categories)) {
    try {
      const union = [...await getCategories(env)];
      for (const c of body.categories) {
        if (typeof c === 'string' && c && !union.includes(c)) union.push(c);
      }
      // Relatar o que foi GRAVADO, não o que foi juntado: com o backup trazendo
      // mais que MAX_CATEGORIES, o painel confirmava um número que o KV não tinha
      // — e o dono só descobriria a diferença ao procurar uma categoria sumida.
      const saved = union.slice(0, MAX_CATEGORIES);
      await saveCategories(env, saved);
      result.categories = saved.length;
      if (saved.length < union.length) result.categoriesDropped = union.length - saved.length;
    } catch (e) {
      noteDegraded('restore das categorias falhou', errMessage(e).slice(0, 120), e);
      result.categoriesError = `Não foi possível restaurar as categorias: ${errMessage(e).slice(0, 200)}`;
    }
  }

  // Na PRÉVIA de PR, os pedidos de remoção do backup ficam de fora: são dados
  // pessoais de terceiros (e-mail, telefone), e a prévia manda e-mail de
  // verdade — "resolver" um pedido lá escreveria para uma pessoa real sobre
  // um teste. Para testar o fluxo, faça um pedido novo pela própria prévia.
  if (Array.isArray(body.removalRequests) && ehPrevia(env)) {
    result.removalRequestsSkipped = body.removalRequests.length;
  } else if (Array.isArray(body.removalRequests)) {
    let gravados = 0;
    try {
      const byId = new Map((await listaPedidos(env)).map(/** @param {Record<string, any>} r */ r => [r.id, r]));
      /** @type {Record<string, any>[]} */
      const novos = [];
      for (const r of body.removalRequests) {
        const clean = sanitizeRestoredRequest(r);
        if (clean && !byId.has(clean.id)) { byId.set(clean.id, clean); novos.push(clean); }
      }
      // Uma escrita por pedido novo (#198: cada um na sua chave), e a cota é de
      // 1000 escritas/dia na conta inteira — um backup grande não pode gastar o
      // dia de uma vez. Teto de 500, com os pendentes primeiro (trimRequests).
      // Gravados um a um: se o KV recusar no meio, os que já foram ficam, e
      // restaurar o mesmo arquivo de novo continua de onde parou (id que já
      // existe é pulado).
      trimRequests(novos, 500);
      for (const r of novos) { await gravaPedido(env, r); gravados++; }
    } catch (e) {
      noteDegraded('restore dos pedidos de remoção parou', `${gravados} gravados; restaurar o mesmo arquivo de novo continua de onde parou`, e);
      result.removalRequestsError = `A gravação dos pedidos de remoção parou depois de ${gravados}: ${errMessage(e).slice(0, 200)}. Restaure o mesmo arquivo de novo para continuar.`;
    }
    result.removalRequestsAdded = gravados;
  }

  return jsonOk(result);
}

/**
 * @param {string|number} code
 * @param {string} message
 * @param {number} status
 */
function errorPage(code, message, status) {
  return html(paginaDeErroHTML(code, message), status);
}

function notFound() {
  return errorPage('404', 'Página não encontrada.', 404);
}

function serverError() {
  return errorPage('500', 'Algo deu errado. Tente novamente em instantes.', 500);
}

// ---------------------------------------------------------------------------
// Aviso de fotos novas no celular (v3.8.4) — ver src/aviso.js
// ---------------------------------------------------------------------------
/**
 * POST /api/aviso/inscrever { slug, sub: { endpoint, keys: { p256dh, auth } } }
 * e /api/aviso/sair { slug, endpoint }. Só quem pode ver o álbum se inscreve;
 * só serviços de entrega conhecidos; teto por IP.
 * @param {Request} request
 * @param {Env} env
 * @param {boolean} sair
 */
async function handleAviso(request, env, sair) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // A forma do pedido ANTES da ficha (v3.8.9): pedido malformado não gasta o
  // limite do IP, que uma escola inteira divide.
  const sub = body.sub;
  const chaves = sub && sub.keys;
  if (sair ? !endpointValido(body.endpoint) : (!sub || !endpointValido(sub.endpoint) || !chaves || typeof chaves.p256dh !== 'string' || typeof chaves.auth !== 'string'
    || !/^[A-Za-z0-9_-]{80,100}$/.test(chaves.p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(chaves.auth))) {
    return jsonErr('Inscrição inválida.', 400);
  }
  const ficha = await takeToken(env, ip, 'aviso', AVISO_INSCRICAO_IP_BUCKET);
  if (!ficha.ok) return tooManyRequests(ficha.retryAfter);
  if (sair) {
    await desinscreve(env, slug, body.endpoint);
    return jsonOk({ ok: true });
  }
  if (!await podeVerGaleria(request, env, slug)) return jsonErr('Não encontrado.', 404);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  // Sem aviso de foto nova no evento só para aprovados (v6.3.0): o aviso
  // chegaria a um celular que pode já não ter acesso.
  if (!evento || isRestrictedAccess(evento) || exigeAprovacao(evento) || !evento.galeriaCapitulos) return jsonErr('Não encontrado.', 404);
  await inscreve(env, slug, { endpoint: sub.endpoint, keys: { p256dh: chaves.p256dh, auth: chaves.auth } });
  const res = jsonOk({ ok: true });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

/**
 * O cron dos avisos: só os álbuns com algo pendente leem a lista de eventos.
 * @param {Env} env
 */
async function avisosDoCron(env) {
  const evs = (await getEvents(env)).filter(e => e.galeriaCapitulos && !isRestrictedAccess(e) && !exigeAprovacao(e));
  const albuns = [];
  for (const ev of evs) {
    const tem = (await env.FOTOS.get(`aviso:pendente:${ev.slug}`)) || (await env.FOTOS.get(`aviso:envio:${ev.slug}`));
    if (!tem) continue;
    /** @type {Record<string, string>} */
    let nomes = {};
    try {
      const a = await alvoDaGaleria(env, ev, '');
      if (a.kind === 'ok' && a.caps) nomes = Object.fromEntries(a.caps.caps.map(c => [c.slug, c.nome]));
    } catch { nomes = {}; }
    albuns.push({ slug: ev.slug, titulo: String(ev.title || ev.slug), nomes, link: (/** @type {string} */ cap) => (cap ? enderecoDoEvento(ev.slug, cap) : enderecoDoAlbum(ev.slug)) });
  }
  if (!albuns.length) return [];
  const feitos = await enviaPendentes(env, albuns);
  // 403 do serviço de entrega: a inscrição não aceita a chave deste site. Em
  // poucas, é a inscrição (ela sai sozinha depois de AVISO_RECUSAS_MAX). Em
  // muitas de uma vez, é a chave ou a assinatura: o dono precisa saber.
  const recusados = feitos.reduce((n, f) => n + f.recusados, 0);
  if (recusados) noteDegraded('aviso de fotos novas recusado pelo serviço de entrega (403)', `${recusados} inscrições nesta execução`);
  return feitos;
}

/**
 * O manifesto do álbum com domínio próprio (v3.8.4): o iPhone só manda aviso
 * para o site adicionado à Tela de Início, e isso pede um manifesto.
 * @param {URL} url
 */
function handleManifestDoAlbum(url) {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const a = Object.hasOwn(DOMINIOS_DE_ALBUM, host) ? DOMINIOS_DE_ALBUM[host] : null;
  const manifest = {
    name: a ? `${a.titulo} · ${a.linha}` : 'fotos · Luca F. Chala',
    short_name: a ? a.titulo : 'fotos',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: a ? PALETA_ALBUM.bg : '#0a0a0a',
    theme_color: a ? PALETA_ALBUM.bg : '#0a0a0a',
    icons: [
      { src: '/apple-touch-entrenos.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
      { src: '/icon-entrenos.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { ...dataSecurityHeaders('application/manifest+json', { store: true }), 'Cache-Control': 'public, max-age=86400' } });
}
