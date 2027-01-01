// ---------------------------------------------------------------------------
// Primitivas de segurança compartilhadas: cabeçalhos, CSP, checagem de
// origem, tokens assinados, higienização de nomes de arquivo, política de
// senha. Centralizado porque esses controles falham em silêncio (cabeçalho
// esquecido numa rota nova, CSP divergente) sem que nenhum teste funcional
// perceba.
// ---------------------------------------------------------------------------

// Origens externas que o site realmente precisa carregar. Escritas uma vez, aqui,
// e reaproveitadas na CSP (e na Permissions-Policy): origem nova ou removida é
// uma linha só, e a política não diverge do que as páginas de fato pedem.
const CSP_TURNSTILE = 'https://challenges.cloudflare.com';
const CSP_CF_INSIGHTS_SCRIPT = 'https://static.cloudflareinsights.com';
const CSP_CF_INSIGHTS_CONNECT = 'https://cloudflareinsights.com';
const CSP_IMAGES = "https://*.googleusercontent.com https://drive.google.com";
// Vídeo de projeto (youtubeId): a miniatura vem do i.ytimg.com e o player é o
// embed de privacidade aprimorada, que só carrega quando a pessoa clica em
// play. Nenhum outro host do YouTube precisa entrar.
const CSP_YT_THUMB = 'https://i.ytimg.com';
const CSP_YT_PLAYER = 'https://www.youtube-nocookie.com';
// Vídeo da galeria (item 1f): o player do Drive (/file/d/<id>/preview) é um
// iframe que só entra na página quando a pessoa toca no play. A origem só vai
// para `frame-src` das páginas de galeria COM vídeo (opção `driveFrame`); o
// resto do site nunca a vê.
const CSP_DRIVE_PLAYER = 'https://drive.google.com';

// 2 anos (não 1) porque é o que a lista de preload do Chrome exige — mas
// `preload` em si não está declarado de propósito: é praticamente irreversível
// (remoção leva meses) e cabe ao dono decidir, não a um commit.
const HSTS = 'max-age=63072000; includeSubDomains';

// Nega tudo que o site não usa — lista longa de propósito, porque qualquer API
// nova do browser nasce liberada por padrão. Diretivas que o Chrome não
// reconhece (ambient-light-sensor, battery, etc.) foram removidas: ele só loga
// "Unrecognized feature" sem negar nada de fato.
const PERMISSIONS_POLICY = [
  // autoplay/encrypted-media/fullscreen/picture-in-picture só para o player
  // do YouTube: sem isto o iframe não toca ao clicar (autoplay) e perde o
  // botão de tela cheia. O `allow` do iframe não passa do que está aqui.
  'accelerometer=()', `autoplay=(self "${CSP_YT_PLAYER}")`,
  'camera=()', 'display-capture=()', `encrypted-media=(self "${CSP_YT_PLAYER}")`,
  `fullscreen=(self "${CSP_YT_PLAYER}" "${CSP_DRIVE_PLAYER}")`, 'gamepad=()', 'geolocation=()', 'gyroscope=()',
  'hid=()', 'idle-detection=()', 'local-fonts=()', 'magnetometer=()',
  // O Turnstile pede picture-in-picture no iframe dele; negar só enchia o
  // console de "Permissions policy violation" (v3.9.3).
  'microphone=()', 'midi=()', 'payment=()', `picture-in-picture=(self "${CSP_YT_PLAYER}" "${CSP_TURNSTILE}")`,
  // A tela acesa é da apresentação e da retrospectiva: sem isto ela apaga no meio.
  'publickey-credentials-get=()', 'screen-wake-lock=(self)', 'serial=()',
  // Sem web-share (v3.9.3): o Chrome não reconhece a diretiva e avisava em
  // toda página; o padrão dela já é 'self', que é o que o site usa.
  'storage-access=()', 'usb=()',
  'xr-spatial-tracking=()',
].join(', ');

// Cabeçalhos que valem para QUALQUER resposta, inclusive 404 e 500. Uma página
// de erro sem `nosniff` ou sem `X-Frame-Options` continua sendo uma página
// servida pela nossa origem.
function baseHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Strict-Transport-Security': HSTS,
    'Permissions-Policy': PERMISSIONS_POLICY,
    // Isola o processo/agent cluster desta origem de outras do mesmo site.
    'Origin-Agent-Cluster': '?1',
    // Adobe crossdomain.xml legado — nunca servimos um, mas declarar `none`
    // impede que um dia um arquivo desses seja interpretado se aparecer.
    'X-Permitted-Cross-Domain-Policies': 'none',
  };
}

// Nonce por requisição para os blocos <script> inline. 128 bits em base64url:
// o requisito da CSP é ser imprevisível, não ter formato específico.
export function generateNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// CSP das páginas HTML: a estrita, e a única (#126).
//
// `script-src` aceita só 'self', o nonce da requisição e as duas origens que o
// site carrega de propósito (Turnstile e a Web Analytics, esta por host). Não
// há 'unsafe-inline': um <script> sem nonce, um atributo `onclick="…"` e um
// URL `javascript:` não executam — é isso que impede um escape esquecido de
// virar código rodando na origem do site. Toda página emite os <script> com
// `nonce="${nonce}"` e liga os eventos por delegação (`data-onclick`,
// `data-action`…); o que fugir disso é bloqueado e relatado.
//
// CUIDADO: por CSP Level 3, a presença de um nonce faz o browser DESCARTAR
// 'unsafe-inline' — `'unsafe-inline' 'nonce-abc'` vira só `'nonce-abc'`. Logo,
// acrescentar 'unsafe-inline' de volta ao lado do nonce, "para destravar uma
// página", não destrava nada: o browser o ignora e o texto da política passa a
// mentir. Script que não roda se conserta dando o nonce a ele; handler inline,
// trocando-o por listener delegado. Nunca mexendo aqui. (Teste de unidade que
// só olha a STRING da política não vê isso: o efeito só aparece num browser de
// verdade, e por isso os roteiros `verifica:*` reprovam com QUALQUER mensagem
// de CSP no console.)
//
// O inverso vale para estilo: `style-src` tem 'unsafe-inline' e NUNCA nonce —
// com um nonce ali o browser descartaria o 'unsafe-inline' e todo style="…" e
// todo <style> das páginas morreria.
/**
 * @param {string} nonce
 * @param {{ driveFrame?: boolean }} [opcoes] `driveFrame`: galeria com vídeo — libera o `<video>` da própria origem e, como reserva, o player do Drive
 */
export function contentSecurityPolicy(nonce, { driveFrame = false } = {}) {
  // Sem nonce (páginas de erro, sem script) a fonte é omitida em vez de virar
  // um 'nonce-' vazio, que o browser trataria como token sintaticamente
  // inválido.
  const nonceSrc = nonce ? ` 'nonce-${nonce}'` : '';

  return [
    "default-src 'self'",
    `script-src 'self'${nonceSrc} ${CSP_TURNSTILE} ${CSP_CF_INSIGHTS_SCRIPT}`,
    // 'unsafe-inline' aqui é seguro: CSS não executa script sob esta CSP
    // (sem 'unsafe-eval', script-src fechado). Sem nonce, pelo aviso acima.
    "style-src 'self' 'unsafe-inline'",
    // Só a própria origem: o Inter sai de /fonts/ desde o #131. Voltar a
    // carregar fonte de terceiro exige reabrir isto E refazer o registro de
    // operadores (docs/legal/ROPA.md) — o IP do visitante iria junto.
    "font-src 'self'",
    `img-src 'self' data: blob: ${CSP_IMAGES} ${CSP_YT_THUMB}`,
    // data: porque o Turnstile testa o navegador com fetch('data:,'); sem
    // isto, dois erros de CSP no console em toda página com o widget (v3.9.3).
    // Ler um data: não manda nada para fora.
    `connect-src 'self' data: ${CSP_TURNSTILE} ${CSP_CF_INSIGHTS_CONNECT}`,
    `frame-src ${CSP_TURNSTILE} ${CSP_YT_PLAYER}${driveFrame ? ` ${CSP_DRIVE_PLAYER}` : ''}`,
    // Nada abaixo é usado pelo site: negar explicitamente evita que um dia um
    // <object>/<embed> injetado tenha para onde ir.
    "object-src 'none'",
    // O player de vídeo da galeria (v4.4.0) é um <video> servido pela
    // própria origem (/galeria/.../video/<id>): só as páginas com vídeo
    // ganham 'self'; o resto do site continua sem mídia nenhuma.
    driveFrame ? "media-src 'self'" : "media-src 'none'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'", // era 'self'; nenhuma página usa <base>, então 'none' é mais apertado
    "form-action 'self'",
    // O browser troca qualquer http:// por https://: um link antigo de foto no
    // KV não vira conteúdo misto.
    'upgrade-insecure-requests',
    // A política aplicada continua relatando: violação de verdade (extensão do
    // visitante, marcação injetada, um script novo que escapou do nonce) chega
    // ao log como `csp-violation` (handleCspReport). `report-to csp` aponta
    // para o endpoint de mesmo nome em `Reporting-Endpoints`, abaixo.
    'report-uri /api/csp-report',
    'report-to csp',
  ].join('; ');
}

// Cabeçalhos de uma página HTML pública. UM cabeçalho de CSP só: a estrita é a
// aplicada, e um `Content-Security-Policy-Report-Only` ao lado dela repetiria
// cada relatório e cada mensagem de console.
/**
 * @param {string} nonce
 * @param {{ driveFrame?: boolean, camera?: boolean }} [opcoes] `camera`: a
 *   tela do pedido de acesso (6.3.0, src/ui/acesso.js) abre a câmera ao vivo
 *   na própria página; só ela ganha `camera=(self)`, e só para a própria
 *   origem. Todo o resto do site continua com `camera=()`.
 */
export function htmlSecurityHeaders(nonce, opcoes) {
  const base = baseHeaders();
  if (opcoes && opcoes.camera) base['Permissions-Policy'] = PERMISSIONS_POLICY.replace('camera=()', 'camera=(self)');
  return {
    ...base,
    'Content-Type': 'text/html; charset=utf-8',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-site',
    // Sem COEP de propósito: as fotos vêm de lh3.googleusercontent.com, que
    // não manda CORP, e `require-corp` apagaria a galeria inteira.
    'Content-Security-Policy': contentSecurityPolicy(nonce, opcoes),
    'Reporting-Endpoints': 'csp="/api/csp-report"',
  };
}

// Cabeçalhos das páginas autenticadas (painel e login). Além do que a página
// pública leva: nada de cache em disco compartilhado, nada de indexação e
// nenhum referrer vazando URL de painel para terceiros.
/**
 * @param {string} nonce
 * @param {{ driveFrame?: boolean, camera?: boolean }} [opcoes]
 */
export function adminHtmlSecurityHeaders(nonce, opcoes) {
  return {
    ...htmlSecurityHeaders(nonce, opcoes),
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
    Expires: '0',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
  };
}

/**
 * Página HTML com `no-transform`: a Cloudflare a entrega como saiu daqui.
 *
 * Sem isto ela põe em toda página o script de detecção de robôs dela
 * (/cdn-cgi/challenge-platform/…), que num celular lento trava a tela de 0,3 a
 * 1,1 s e ainda grava cookie. Não protege nada: o resultado só serve a uma regra
 * de firewall do plano Enterprise. O painel do plano Free não o desliga, e este
 * cabeçalho é o jeito documentado de não o receber:
 * https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/#if-your-origin-sends-a-no-transform-header
 *
 * O mesmo cabeçalho desliga a compressão da borda; quem comprime passa a ser o
 * Worker, sozinho, conforme o `Content-Encoding`. Para escolher é preciso saber
 * o que o navegador aceita, e só o `cf.clientAcceptEncoding` diz: o
 * `Accept-Encoding` que chega aqui é o da própria Cloudflare. Sem isso, ou com
 * quem não aceita nenhuma (curl, alguns robôs), a resposta sai como sempre saiu
 * e a borda resolve. Mandar brotli a quem não lê seria uma página em branco.
 * @param {Request} request
 * @param {Response} res
 * @returns {Response}
 */
export function htmlSemTransformacao(request, res) {
  if (!res.body || !(res.headers.get('Content-Type') || '').startsWith('text/html') || res.headers.has('Content-Encoding')) return res;
  const aceita = String(request.cf?.clientAcceptEncoding || '').toLowerCase().split(',')
    .map(c => c.replace(/\s/g, '')).filter(c => !/;q=0(\.0*)?$/.test(c)).map(c => c.split(';')[0]);
  const codificacao = ['br', 'gzip'].find(c => aceita.includes(c));
  if (!codificacao) return res;
  const saida = new Response(res.body, res);
  const cache = saida.headers.get('Cache-Control');
  saida.headers.set('Cache-Control', cache ? `${cache}, no-transform` : 'no-transform');
  saida.headers.set('Content-Encoding', codificacao);
  saida.headers.append('Vary', 'Accept-Encoding');
  return saida;
}

// Cabeçalhos de respostas que NÃO são HTML (JSON, CSV, texto, imagem).
//
// `default-src 'none'` protege contra content-sniffing (browser induzido a
// renderizar o corpo como documento). `no-store` é o que importa de fato:
// /api/metrics, /api/backup e /api/consent/export devolvem dados pessoais.
/**
 * @param {string} contentType
 * @param {{ store?: boolean }} [opts]
 */
export function dataSecurityHeaders(contentType, { store = false } = {}) {
  // Record<string, string>: o bloco `no-store` abaixo acrescenta chaves que não
  // estão no literal, e a forma inferida as recusaria.
  /** @type {Record<string, string>} */
  const headers = {
    ...baseHeaders(),
    'Content-Type': contentType,
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; sandbox",
  };
  if (!store) {
    headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0';
    headers.Pragma = 'no-cache';
    headers.Expires = '0';
  }
  return headers;
}

// ---------------------------------------------------------------------------
// CSRF
// ---------------------------------------------------------------------------
// SameSite=Strict no cookie de sessão não basta: (1) SameSite é *site*, não
// origem — um subdomínio comprometido ainda conta como same-site; (2) não
// protege endpoints públicos sem cookie (/api/removal-request, /api/suporte,
// /api/drive-link). Sec-Fetch-Site cobre os dois — é o browser dizendo de onde
// veio a requisição, inforjável por script.
//
// Sinal ausente passa de propósito: quem não manda Sec-Fetch-Site nem Origin
// não é um browser, e um não-browser não sofre CSRF.
/** @param {Request} request */
export function isCrossSiteRequest(request) {
  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (secFetchSite) {
    // 'none' = navegação iniciada pelo usuário (URL digitada, favorito).
    // 'same-site' é recusado de propósito: é justamente o caso (1) acima.
    return !(secFetchSite === 'same-origin' || secFetchSite === 'none');
  }
  const origin = request.headers.get('Origin');
  if (origin) {
    try {
      // Comparado com o host do próprio request, não com um domínio fixo: o
      // mesmo Worker atende produção, *.workers.dev e o localhost do
      // `wrangler dev`. Fixar o domínio quebraria os dois últimos.
      return new URL(origin).host !== new URL(request.url).host;
    } catch {
      return true; // Origin presente mas ilegível — trate como hostil
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Tokens assinados (HMAC-SHA256, sem estado)
// ---------------------------------------------------------------------------
// Amarram uma chamada de API a uma página que nós renderizamos (nonce do
// /api/drive-link, token dos formulários públicos). Sem estado de propósito:
// um nonce em KV gastaria a cota de escrita (1000/dia, compartilhada com
// eventos/sessões/consentimento); HMAC dá a mesma garantia com zero I/O.
//
// Não impedem reuso do token em si — o objetivo é só obrigar o atacante a
// carregar a página de cada slug (visível, contado, com rate limit) em vez de
// varrer slugs com um token só.

const encoder = new TextEncoder();
const keyCache = new Map();

/** @param {string} secret */
async function hmacKey(secret) {
  let key = keyCache.get(secret);
  if (!key) {
    key = await crypto.subtle.importKey(
      'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    keyCache.set(secret, key);
  }
  return key;
}

// Uint8Array, não ArrayBuffer: o spread abaixo precisa de algo iterável, e um
// ArrayBuffer cru não é. Os dois chamadores já embrulham com `new Uint8Array(sig)`.
/** @param {Uint8Array} bytes */
function b64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Comparação em tempo constante sobre strings ASCII. Duplicada de cripto.js de
// propósito: security.js não importa cripto.js para que a dependência aponte só
// num sentido (utils -> security), sem ciclo.
/**
 * @param {string} a
 * @param {string} b
 */
function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Assina `purpose|scope|exp`. `purpose` separa os usos (um token de formulário
// não vale como nonce de Drive nem vice-versa) e `scope` amarra ao recurso
// (o slug do evento).
/**
 * @param {string} secret
 * @param {{ purpose: string, scope?: string, ttlSecs: number }} opts
 */
export async function signToken(secret, { purpose, scope = '', ttlSecs }) {
  const exp = Math.floor(Date.now() / 1000) + ttlSecs;
  const payload = `${purpose}|${scope}|${exp}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload));
  return `${exp.toString(36)}.${b64url(new Uint8Array(sig))}`;
}

// Devolve um motivo em vez de um booleano: o chamador precisa distinguir
// "expirou" (recarregue a página — recuperável, e é o que acontece com uma aba
// aberta desde ontem) de "assinatura inválida" (alguém forjando).
/**
 * @param {string} secret
 * @param {unknown} token
 * @param {{ purpose: string, scope?: string, ttlSecs?: number|null, minAgeSecs?: number }} opts
 */
export async function verifyToken(secret, token, { purpose, scope = '', ttlSecs = null, minAgeSecs = 0 }) {
  if (typeof token !== 'string' || !token) return { ok: false, reason: 'missing' };
  const dot = token.indexOf('.');
  if (dot <= 0) return { ok: false, reason: 'malformed' };

  const exp = parseInt(token.slice(0, dot), 36);
  // Só a grafia que nós emitimos: `parseInt` aceita maiúscula, zero à esquerda
  // e lixo no fim, e cada variante seria outra chave nos limites por token.
  if (!Number.isFinite(exp) || exp.toString(36) !== token.slice(0, dot)) return { ok: false, reason: 'malformed' };

  const payload = `${purpose}|${scope}|${exp}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload));
  // Assinatura primeiro, prazo depois: só faz sentido falar em "expirado" de um
  // token que era nosso. Um token forjado com exp no futuro tem que cair em
  // 'invalid', não vazar que a única coisa errada era a data.
  if (!timingSafeEqualStr(token.slice(dot + 1), b64url(new Uint8Array(sig)))) {
    return { ok: false, reason: 'invalid' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (now > exp) return { ok: false, reason: 'expired' };

  // Idade mínima (anti-bot nos formulários): o token não carrega o instante de
  // emissão, mas ele é derivável de `exp - ttlSecs` — desde que quem verifica
  // passe o mesmo TTL usado na emissão. Por isso cada TTL vive numa constante
  // exportada, usada nos dois lados; um valor divergente aqui não "falha
  // aberto", ele reprova envio legítimo, que é o erro seguro de se cometer.
  if (minAgeSecs > 0) {
    if (ttlSecs === null) return { ok: false, reason: 'malformed' };
    const age = now - (exp - ttlSecs);
    if (age < minAgeSecs) return { ok: false, reason: 'too-fast' };
  }
  return { ok: true, reason: 'ok' };
}

// ---------------------------------------------------------------------------
// Assinatura curta e sem prazo (v3.8.8)
// ---------------------------------------------------------------------------
// Para amarrar um ENDEREÇO a algo que nós emitimos, quando o endereço precisa
// ser estável: o token acima leva o prazo e muda a cada emissão, e a foto em
// /f/<id>/<largura> tem de ter sempre o mesmo endereço para o cache do
// navegador servir. São os primeiros ASSINATURA_CURTA_LEN caracteres (base64url)
// do HMAC-SHA256 de `purpose|scope`, com o mesmo segredo dos tokens.
//
// 8 caracteres = 48 bits. Não há como conferir um chute sem o segredo, então
// adivinhar é só pela rede: 2^48 pedidos por endereço. Curta de propósito: a
// página de um evento leva uma assinatura por foto (6 mil fotos = 48 KB).
//
// Sem prazo quer dizer que a assinatura NÃO revoga nada sozinha: quem a usa
// precisa conferir, a cada pedido, o que pode ter mudado desde a emissão (em
// /f/: o álbum ainda aberto ao público, a foto não oculta).
export const ASSINATURA_CURTA_LEN = 8;

/**
 * @param {string} secret
 * @param {string} purpose
 * @param {string} scope
 */
export async function assinaCurta(secret, purpose, scope) {
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(`${purpose}|${scope}`));
  return b64url(new Uint8Array(sig)).slice(0, ASSINATURA_CURTA_LEN);
}

/**
 * @param {string} secret
 * @param {unknown} assinatura
 * @param {string} purpose
 * @param {string} scope
 */
export async function confereCurta(secret, assinatura, purpose, scope) {
  if (typeof assinatura !== 'string' || assinatura.length !== ASSINATURA_CURTA_LEN) return false;
  return timingSafeEqualStr(assinatura, await assinaCurta(secret, purpose, scope));
}

// ---------------------------------------------------------------------------
// Higienização de nome de arquivo
// ---------------------------------------------------------------------------
// O nome vem do formulário público de remoção e vira o filename de um anexo de
// e-mail. Sem tratar, um `../../.bashrc` ou um nome com CRLF viaja para dentro
// do cabeçalho MIME que o Resend monta. Também barramos a dupla extensão
// clássica ("foto.jpg.exe") normalizando para uma extensão de imagem conhecida.
const SAFE_IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'avif'];

/**
 * @param {unknown} name
 * @param {string} [fallback]
 */
export function sanitizeFilename(name, fallback = 'foto.jpg') {
  if (typeof name !== 'string' || !name.trim()) return fallback;

  // Só a última parte do caminho, com separadores dos dois mundos.
  const base = name.split(/[/\\]/).pop() || '';
  // Fora: caracteres de controle (inclui o CR/LF que quebraria o cabeçalho MIME
  // do anexo), aspas e os reservados de sistema de arquivos. O `^\.+` derruba
  // nomes iniciados por ponto, incluindo o `..` de travessia que sobrar.
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\x00-\x1f\x7f<>:"|?*]/g, '').replace(/^\.+/, '').trim();
  if (!cleaned) return fallback;

  const dot = cleaned.lastIndexOf('.');
  const stem = (dot > 0 ? cleaned.slice(0, dot) : cleaned).slice(0, 100) || 'foto';
  const ext = (dot > 0 ? cleaned.slice(dot + 1) : '').toLowerCase();
  const safeExt = SAFE_IMAGE_EXTS.includes(ext) ? ext : 'jpg';
  // Pontos internos viram '_': mata "foto.jpg.exe" antes que o nome final
  // dependa de qual extensão o leitor de e-mail resolve olhar.
  return `${stem.replace(/\./g, '_')}.${safeExt}`;
}

// ---------------------------------------------------------------------------
// Política de senha
// ---------------------------------------------------------------------------
// Mínimo de 12 (não os 6 antigos, que aceitavam "123456") para aguentar
// ataque offline se o hash PBKDF2 vazar. Máximo existe porque o hash roda
// dentro do orçamento de CPU do Worker; entrada absurda é timeout barato.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 200;

// Não é lista de "top 10k senhas" (não cabe num Worker); são os padrões óbvios
// mais os termos deste projeto, primeiro palpite de um ataque direcionado.
const WEAK_PATTERNS = [
  /^(.)\1+$/,                       // um caractere repetido
  /^(012|123|234|345|456|567|678|789|890)+/,
  /^(?:qwert|asdfg|zxcvb|qwerty|senha|password|admin|letmein|welcome|master)/i,
  /^(?:fotos|lucafchala|luca|chala|galeria|dashboard|painel)/i,
];

/**
 * @param {unknown} password
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
export function validatePassword(password) {
  if (typeof password !== 'string') return { ok: false, error: 'Senha inválida.' };
  if (password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, error: `Senha muito curta (mínimo de ${PASSWORD_MIN_LENGTH} caracteres).` };
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: `Senha muito longa (máximo de ${PASSWORD_MAX_LENGTH} caracteres).` };
  }
  // Uma frase longa é forte sem variedade de classes, então a exigência de
  // classes só vale abaixo de 20 caracteres. Impor "1 maiúscula + 1 símbolo"
  // numa passphrase de 30 caracteres é atrito sem ganho.
  if (password.length < 20) {
    const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(re => re.test(password)).length;
    if (classes < 3) {
      return {
        ok: false,
        error: 'Use ao menos três tipos de caractere (minúscula, maiúscula, número, símbolo) — ou uma frase com 20+ caracteres.',
      };
    }
  }
  if (new Set(password).size < 5) {
    return { ok: false, error: 'Senha com pouca variedade de caracteres.' };
  }
  if (WEAK_PATTERNS.some(re => re.test(password))) {
    return { ok: false, error: 'Senha previsível demais. Evite sequências, palavras óbvias e o nome do site.' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Honeypot
// ---------------------------------------------------------------------------
// Campo isca invisível que bots preenchem; segunda camada depois do
// Turnstile, sem I/O. O nome soa como um campo de formulário de contato de
// verdade — bots miram em nomes plausíveis. `aria-hidden`/`tabindex="-1"`/
// `autocomplete="off"` mantêm leitor de tela e autofill longe dele, senão o
// autofill do próprio usuário legítimo dispararia a isca.
export const HONEYPOT_FIELD = 'company_website';

export function honeypotFieldHTML() {
  return `<div class="hp-field" aria-hidden="true"><label for="${HONEYPOT_FIELD}">Não preencha este campo</label><input type="text" id="${HONEYPOT_FIELD}" name="${HONEYPOT_FIELD}" tabindex="-1" autocomplete="off" value=""></div>`;
}

// CSS do honeypot. Fora da viewport em vez de `display:none`: bot mais esperto
// checa `display`/`visibility` antes de preencher.
export const HONEYPOT_CSS = '.hp-field{position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden}';

/** @param {unknown} value */
export function honeypotTripped(value) {
  return typeof value === 'string' && value.trim() !== '';
}
