// Grava um aceite de texto (busca pelo rosto, envio, evento da turma) no
// registro de consentimento.

import { generateId } from './slug.js';
import { noteDegraded } from './degradacao.js';
import { TERMS_VERSION, ACCESS_TYPES } from './termos.js';
import { getTermsHash } from './consentimento.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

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
 *   inclui a busca do rosto nas fotos da festa, ao enviar o pedido.
 *   Gravado com `semRede`: sem IP, localização, User-Agent nem origem.
 * @param {{ alvo: 'envio' | 'rosto' | 'rostosair' | 'acesso', texto: string, declaracao: string | null, nome: string | null, termos: boolean, semRede?: boolean }} aceite
 */
export function registraAceite(request, env, ctx, event, aceite) {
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
        aceite.alvo, ACCESS_TYPES.includes(event.accessType) ? event.accessType : 'public', TERMS_VERSION, aceite.termos ? await getTermsHash() : '', aceite.texto, aceite.declaracao, aceite.nome, 1,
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
