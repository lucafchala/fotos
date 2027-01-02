// Os tipos que quase todo módulo cita em JSDoc: um projeto, um pedido de remoção e os
// bindings do Worker.

/**
 * Um projeto como ele vive no KV. Índice aberto de propósito: a forma real é
 * validada na LEITURA (`parseEvents`), não aqui — o valor pode vir de um
 * restore de backup ou edição manual, e validar na porta seria 500 na galeria
 * inteira.
 * @typedef {Record<string, any>} Evento
 */

/**
 * Bindings do wrangler.toml mais os segredos de `wrangler secret put`.
 * Segredos são opcionais porque a ausência é um estado real e tratado —
 * `auditSite()` acusa cada falta e o site continua entregando foto (ver
 * SIGNING_SECRET no wrangler.toml).
 * @typedef {{
 *   FOTOS: KVNamespace,
 *   COUNTER: DurableObjectNamespace<import('./counters.js').Counter>,
 *   RATELIMIT: DurableObjectNamespace<import('./counters.js').RateLimiter>,
 *   CONSENT_DB?: D1Database,
 *   PERF?: { writeDataPoint: (d: any) => void },
 *   ADMIN_PASSWORD?: string,
 *   TURNSTILE_SECRET_KEY?: string,
 *   RESEND_API_KEY?: string,
 *   ADMIN_EMAIL?: string,
 *   SIGNING_SECRET?: string,
 *   CF_ANALYTICS_TOKEN?: string,
 *   KUMA_PUSH_URL?: string,
 *   GOOGLE_DRIVE_API_KEY?: string,
 *   GOOGLE_OAUTH_CLIENT_ID?: string,
 *   GOOGLE_OAUTH_CLIENT_SECRET?: string,
 *   GOOGLE_OAUTH_REFRESH_TOKEN?: string,
 *   AWS_ACCESS_KEY_ID?: string,
 *   AWS_SECRET_ACCESS_KEY?: string,
 *   AWS_REGION?: string,
 *   ROSTO_INDEXADOR_TOKEN?: string,
 *   GH_ACTIONS_TOKEN?: string,
 *   WORKERS_PLANO?: string,
 *   CF_VERSION_METADATA?: WorkerVersionMetadata,
 *   AMBIENTE?: string,
 *   INDEXNOW?: string,
 *   PREVIA_EMAIL?: string,
 *   FOTOS_R2?: R2Bucket,
 *   R2_LIMITE_GB?: string,
 *   CAPAS_NO_SITE?: string,
 * }} Env
 */

/**
 * Um pedido de remoção / mensagem de suporte, como lido do KV. Índice aberto
 * pelo mesmo motivo de `Evento`: pode vir de um restore.
 * @typedef {Record<string, any>} Pedido
 */

export {};
