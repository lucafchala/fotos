// Registro de consentimento de uso de imagem (D1, `image_use_consent`): as
// colunas, o hash dos Termos, a exportação em CSV e a retenção.

import { termsHTML } from './ui/terms.js';
import { csvResponse } from './utils.js';
import { checkAuth, jsonErr } from './respostas.js';

/**
 * @typedef {import('./utils.js').Env} Env
 */

export const CONSENT_RETENTION_DAYS = 1825; // image-use consent rows purged after this (~5 anos — prazo prescricional de reparação civil)

// Hash curto para chaves de KV (dedupe). Não é segredo, só precisa espalhar bem.
/**
 * @param {string} text
 */
export async function shortHash(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf).slice(0, 8)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// Image-use consent audit log (Cloudflare D1)
// ---------------------------------------------------------------------------
// Cached SHA-256 (hex) of the exact Terms text shown, so each consent row pins
// the content — not just the version. Computed once per isolate.
/** @type {string|null} */
let _termsHashHex = null;
export async function getTermsHash() {
  if (_termsHashHex) return _termsHashHex;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(termsHTML()));
  _termsHashHex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  return _termsHashHex;
}

export const CONSENT_COLS = [
  'created_at', 'event_slug', 'event_title', 'drive_target', 'access_type',
  'terms_version', 'terms_hash', 'consent_text', 'declaration_text', 'consenter_name',
  'turnstile_ok', 'ip', 'country', 'region', 'city', 'timezone', 'asn', 'as_org', 'colo',
  'user_agent', 'accept_language', 'referrer', 'page_url',
];

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleConsentExport(request, env) {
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
export async function pruneOldConsent(env) {
  if (!env.CONSENT_DB) return;
  const cutoff = new Date(Date.now() - CONSENT_RETENTION_DAYS * 86400_000).toISOString();
  await env.CONSENT_DB.prepare('DELETE FROM image_use_consent WHERE created_at < ?').bind(cutoff).run();
}
