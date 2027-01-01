// O portão do Drive: o link liberado com aceite, o código por e-mail e a
// contagem de cliques. É o único lugar em que o endereço real do Drive sai.

import { getEvents } from './projetos.js';
import { validateSlug, generateId } from './slug.js';
import { albumAbertoAoPublico } from './albuns.js';
import { takeToken, checkRateLimit, ipParaLimite } from './limites.js';
import { noteKvFailure, noteDegraded } from './degradacao.js';
import { bumpCounter } from './contadores.js';
import { safeUrl } from './urls.js';
import { TERMS_VERSION, CONSENT_LABEL, ACCESS_TYPES, ACCESS_DECLARATIONS, isRestrictedAccess, nomeDeConsentimento } from './termos.js';
import { sendErrorAlert, sendDriveCodeEmail, emailCanonico, cotaDeEmail, sendNoscriptSweepAlert } from './email.js';
import { sha256Hex } from './cripto.js';
import {
  DRIVE_CLICK_BUCKET, DRIVE_NONCE_TTL_SECS, NOSCRIPT_RESTRITOS_POR_IP, DRIVE_GATE_BUCKET, DRIVE_GATE_NOSCRIPT_BUCKET, EMAIL_CODE_VERIFY_BUCKET,
  GATE_METODOS, EMAIL_CODE_TTL_SECS, EMAIL_CODE_SEND_BUCKET, EMAIL_CODE_PER_ADDRESS_PER_HOUR, EMAIL_CODE_PER_IP_PER_DAY, EMAIL_CODE_DAILY_CAP, EMAIL_RE,
  NOSCRIPT_SWEEP_WINDOW_SECS, NOSCRIPT_SWEEP_MIN_SLUGS,
} from './config.js';
import { readJsonBody, jsonOk, signingSecret, verifyTurnstile, tooManyRequests, jsonErr, SITE_URL } from './respostas.js';
import { pastaDoDrive } from './drive.js';
import { verifyToken, signToken } from './security.js';
import { getTermsHash } from './consentimento.js';
import { portaoDoProjeto, codigoAleatorio, umaLinhaErro } from './rota-entrada.js';
import { cookieGaleria } from './galeria-acesso.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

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
    if (!await verifyTurnstile(body.turnstileToken, env)) return jsonErr('A verificação de segurança não passou. Tente de novo.', 403);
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
      // Montada aqui: a página não a manda, e o corpo do pedido não é prova.
      `${SITE_URL}/${slug}`,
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
  if (!await checkRateLimit(env, ip, 'drive-code-ip-dia', EMAIL_CODE_PER_IP_PER_DAY, 86400)) {
    return jsonErr('Muitos códigos pedidos desta rede hoje. Me chame no WhatsApp que eu libero.', 429);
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

// O que o aceite liberou, para o registro de consentimento. 'full' e 'both'
// (principal + Instagram) são os valores de antes da pasta de vídeos e
// continuam iguais, para as linhas antigas e novas se lerem do mesmo jeito;
// com vídeos, entra '+videos' no fim.
/**
 * @param {import('./tipos.js').Evento} event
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
