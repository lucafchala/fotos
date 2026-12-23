// Regras de campo do projeto usadas pelo painel, pelo restore e pelo healthz.

// Teto para campos de URL (photos, driveUrl, driveUrlInstagram, driveUrlVideos, projectUrl).
// Era 500 — curto demais para link do Drive/Fotos com resourcekey ou URL
// assinada (S3/GCS) com token na querystring; truncar no meio não dava erro,
// só salvava um link que não carregava. 2000 cobre com folga.
export const MAX_URL_LENGTH = 2000;

export const EVENT_STATUSES = ['em-edicao', 'em-revisao', 'entregue', 'arquivado'];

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
export function normalizePhotosAlert(pa, fallback) {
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

/**
 * O projeto como vai ao navegador do painel: das senhas, só se existem. O hash
 * não tem o que fazer lá.
 * @template {Record<string, any>} T
 * @param {T} evento
 * @returns {T}
 */
export function semHashes(evento) {
  const out = /** @type {Record<string, any>} */ ({ ...evento });
  for (const k of ['previaSenha', 'editoraSenha', 'controleSenha']) if (out[k]) out[k] = true;
  return /** @type {T} */ (out);
}
