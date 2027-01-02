// Saúde do site: autoteste, /api/healthz, o batimento do Kuma e os relatórios
// de CSP.
//
// O estado daqui (`healthzMemo`, `_kumaLastPush`) existe uma vez só, por isolate.

import { verifySession } from './sessao.js';
import { errMessage, degradacoesDeTodos } from './degradacao.js';
import { validateSlug } from './slug.js';
import { getEvents, EventosIlegiveis } from './projetos.js';
import { hashPassword } from './cripto.js';
import { TERMS_VERSION } from './termos.js';
import { lerTexto } from './corpo.js';
import { signingSecretProblem, jsonOk } from './respostas.js';
import { EVENT_STATUSES } from './projeto-regras.js';
import { resumoDoR2 } from './r2-limite.js';
import { saudeDoEnvio, envioLigado } from './envio.js';
import { HEALTHZ_CONTRATO, VERSAO } from './config.js';
import { dataSecurityHeaders } from './security.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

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
 * @param {{ force?: boolean }} [opts] o cron ignora a trava: ele já tem o próprio ritmo (a cada 5 min)
 */
export async function pushToKuma(env, { force = false } = {}) {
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
  // Com o KV fora (medicao.ok) nada fica guardado: o pedido seguinte ao
  // conserto já vê o estado novo. D1 fora ou autoteste com problema ficam
  // guardados como o resto, por HEALTHZ_MEMO_MS.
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
    eventsList = await getEvents(env, true, { soKv: true });
    kv = true;
    events = Array.isArray(eventsList) ? eventsList.length : null;
  } catch (e) {
    // KV unavailable — kv/events keep their pre-failure values, so ok flips false.
    // Lista ilegível: o banco respondeu (kv), mas `events` fica null e ok cai.
    if (e instanceof EventosIlegiveis) kv = true;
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
  // O healthz é público: das degradações saem o rótulo e o tipo do erro. O
  // detalhe fica no log e na segunda versão, só para o dono logado.
  const degradacoes = await degradacoesDeTodos(env);
  const selftest = auditSite(eventsList, env, degradacoes.map(d => ({ ...d, detail: d.tipo || '' })));
  const doDono = degradacoes.length ? auditSite(eventsList, env, degradacoes) : null;
  /** @param {string} linha */
  const problema = linha => {
    for (const s of doDono ? [selftest, doDono] : [selftest]) {
      if (s.problems.length < MAX_SELFTEST_PROBLEMS) s.problems.push(linha);
      s.ok = false;
    }
  };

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
      for (const linha of s.problemas) problema(linha);
    }
  } catch {
    // fica "incerto": desconhecido não é ok, e também não é falha
  }

  // O teto do R2 (src/r2-limite.js). Chegando a 90%, vira problema do
  // self-test (o alerta de sempre); cheio, as cópias param e o site segue
  // servindo do Google.
  const r2 = await resumoDoR2(env).catch(() => null);
  if (r2 && r2.usoGb >= r2.limiteGb * 0.9) {
    problema(`R2 em ${r2.usoGb} GB de ${r2.limiteGb} GB (teto R2_LIMITE_GB)${r2.cheio ? ': cheio, cópias paradas' : ''}`);
  }

  const ok = kv && events !== null;
  return { ok, kv, events, d1, kvLatencyMs, d1LatencyMs, cron, selftest, doDono, envio, r2 };
}

/**
 * Monta a resposta: a medição (talvez reaproveitada) mais o que é deste
 * pedido — colo, país e hora — e o que vem de bindings de env, sem I/O.
 * @param {Request} request
 * @param {Env} env
 * @param {Awaited<ReturnType<typeof medirSaude>>} medicao
 * @param {'hit'|'miss'} cache
 */
async function healthzResposta(request, env, medicao, cache) {
  const { ok, kv, events, d1, kvLatencyMs, d1LatencyMs, cron, doDono, envio, r2 } = medicao;
  // Sessão que não se confere (KV fora) é visitante.
  const selftest = doDono && await verifySession(env, request).catch(() => false) ? doDono : medicao.selftest;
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
