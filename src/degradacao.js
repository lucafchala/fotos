// O registro do que degradou (`noteDegraded`): nada falha calado, e o healthz mostra.

// Cota de escrita do KV: 1000/dia na conta toda, e passada ela a escrita
// LANÇA. Contadores e rate limit já saíram do KV (Durable Objects, ver
// counters.js); o que ainda grava lá — sessões, projetos, pedidos — precisa
// isolar a recusa onde ela acontece e registrá-la aqui embaixo, em vez de
// deixá-la subir até o catch do roteador como 500.
// ---------------------------------------------------------------------------
// Registro de degradações: um lugar só, para nada falhar calado
// ---------------------------------------------------------------------------
// O site continua entregando foto quando algo quebra — por isso o aviso é
// obrigatório: sem ele, "o site está no ar" vira prova de que está tudo bem.
// Era três registradores separados; agora é um: quem degradar chama
// `noteDegraded`, e /api/healthz relata tudo dentro da janela.
//
// Estado de módulo por isolate, MAIS uma cópia num Durable Object (v3.11.0):
// antes era só por isolate, e a degradação sumia no isolate seguinte — o
// healthz (e o painel de status, que o lê a cada 10 min) quase nunca caía no
// mesmo isolate que viu o defeito, e um problema que durou minutos passava
// invisível. A cópia NÃO usa KV (persistir exigiria a escrita que pode estar
// sendo recusada): vai para a instância `degradacoes` do COUNTER, gravada no
// fim do pedido (`guardaDegradacoes`, em waitUntil), no máximo uma vez por
// rótulo a cada DEGRADED_GRAVA_MS por isolate. O healthz junta as duas listas.
const DEGRADED_TTL_MS = 30 * 60_000;
const DEGRADED_GRAVA_MS = 5 * 60_000;
const DEGRADED_OBJ = 'degradacoes';
/** @type {Map<string, { at: number, detail: string, tipo?: string }>} */
const _degraded = new Map();
/** Rótulos ainda não copiados para o Durable Object. @type {Set<string>} */
const _pendentes = new Set();
/** Quando cada rótulo foi copiado pela última vez, neste isolate. @type {Map<string, number>} */
const _gravadas = new Map();
/** Quando a última cópia falhou (0 = nunca). @type {number} */
let _copiaFalhouEm = 0;
// Com o objeto fora, esperar um pouco antes de tentar de novo: sem isto, no
// pico, cada pedido de cada isolate faria uma chamada extra que falha.
const DEGRADED_ESPERA_FALHA_MS = 30_000;

// `label` é a chave de dedup e o texto exibido no painel — escreva como a
// frase que você quer ler às 2h da manhã: o que quebrou, o que parou.
// Tudo passa por `umaLinha()` antes de virar log/texto de painel: `detail`
// carrega erro de sistema externo e identificadores que não são nossos, e uma
// quebra de linha ali forjaria uma entrada de log inteira.
/**
 * @param {unknown} v
 */
export function umaLinha(v) {
  return String(v)
    // Controles C0/C1 e separadores de linha Unicode por código-ponto, não por
    // caractere colado — um intervalo literal aqui fica ilegível no editor.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .trim()
    .slice(0, 160);
}

// Mensagem legível a partir de algo LANÇADO, não necessariamente um Error.
// `catch (e)` entrega `unknown` — string, objeto de lib, ou `undefined` de um
// `throw` sem valor. Ler `.message` direto quebrava justo no caso raro que se
// está tentando registrar. O padrão antigo (`e && e.message ? e.message : e`)
// também mentia: objeto sem `message` virava "[object Object]" no painel.
/**
 * A promessa guardada no isolate nasceu noutro pedido, que já acabou (4.6.0).
 * O Workers não deixa um pedido esperar uma promessa criada por outro: com o
 * flag `handle_cross_request_promise_resolution`, ela rejeita com esta
 * mensagem. Foi o 500 da galeria do FNUSC em 19/11/2026 (`voos` em
 * src/drive.js). Quem compartilha uma promessa entre pedidos pega este erro
 * e faz o trabalho de novo, no próprio pedido.
 * @param {unknown} e
 */
export function ehPromessaDeOutroPedido(e) {
  return /created by a request that has since ended|cross_request_promise/i.test(errMessage(e));
}

/**
 * @param {unknown} err
 * @returns {string}
 */
export function errMessage(err) {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  if (err && typeof err === 'object') {
    const m = /** @type {{ message?: unknown }} */ (err).message;
    if (typeof m === 'string' && m) return m;
  }
  return String(err);
}

// O TIPO do que foi lançado: é o que o healthz, público, mostra no lugar do
// detalhe (que leva número de conta, usuário IAM e endereço de projeto).
/** @param {unknown} err */
function tipoDoLancado(err) {
  const e = /** @type {any} */ (err);
  if (e && e.name === 'ErroAws' && typeof e.tipo === 'string') return `AWS ${e.tipo.replace(/[^A-Za-z0-9]/g, '').slice(0, 60)}`;
  return err instanceof Error && /^[A-Za-z]{1,40}$/.test(err.name) ? err.name : '';
}

/**
 * @param {string} label
 * @param {string} [detail]
 * @param {unknown} [err] o que foi LANÇADO — pode não ser Error.
 */
export function noteDegraded(label, detail = '', err = null) {
  const rotulo = umaLinha(label);
  const texto = umaLinha(detail);
  const agora = Date.now();
  const tipo = tipoDoLancado(err);
  _degraded.set(rotulo, { at: agora, detail: texto, ...(tipo ? { tipo } : {}) });
  if (agora - (_gravadas.get(rotulo) || 0) >= DEGRADED_GRAVA_MS) _pendentes.add(rotulo);
  console.error(`degradado: ${rotulo}${texto ? ` — ${texto}` : ''}`, err || '');
}

// Mais recente primeiro: numa cascata, a última coisa a quebrar costuma ser a
// consequência, e a primeira, a causa — mas quem olha o painel quer ver o que
// está acontecendo agora.
export function degradedHealth(now = Date.now()) {
  const out = [];
  for (const [label, { at, detail, tipo }] of _degraded) {
    if (now - at > DEGRADED_TTL_MS) continue;
    out.push({ label, detail, ...(tipo ? { tipo } : {}), agoSecs: Math.round((now - at) / 1000) });
  }
  return out.sort((a, b) => a.agoSecs - b.agoSecs);
}

export function resetDegraded() { _degraded.clear(); _pendentes.clear(); _gravadas.clear(); _copiaFalhouEm = 0; }

/**
 * Copia para o Durable Object as degradações novas deste isolate (v3.11.0).
 * Chamada no fim de todo pedido e do cron (src/index.js, em waitUntil); sem
 * nada pendente, não faz chamada nenhuma. Nunca lança, e a falha NÃO vira
 * noteDegraded (seria um laço: a cópia falhando registraria outra cópia).
 * @param {{ COUNTER?: any }} env
 */
export async function guardaDegradacoes(env) {
  if (!_pendentes.size || !env || !env.COUNTER) return;
  const agora = Date.now();
  if (agora - _copiaFalhouEm < DEGRADED_ESPERA_FALHA_MS) return;
  const lista = [];
  for (const label of _pendentes) {
    const d = _degraded.get(label);
    if (d) lista.push({ label, at: d.at, detail: d.detail, tipo: d.tipo });
    _gravadas.set(label, agora);
  }
  _pendentes.clear();
  if (!lista.length) return;
  try {
    await env.COUNTER.get(env.COUNTER.idFromName(DEGRADED_OBJ)).registraDegradacoes(lista, DEGRADED_TTL_MS);
  } catch (e) {
    // Volta para a fila: o próximo pedido tenta de novo.
    for (const d of lista) { _pendentes.add(d.label); _gravadas.delete(d.label); }
    _copiaFalhouEm = Date.now();
    console.error('degradações: a cópia no Durable Object falhou', e);
  }
}

/**
 * As degradações de TODOS os isolates (as do Durable Object juntas com as
 * deste), no formato de degradedHealth(): a mais recente de cada rótulo, as
 * mais novas primeiro. Sem o Durable Object (ou com ele fora), só as deste
 * isolate — como antes. Uma subrequisição.
 * @param {{ COUNTER?: any }} env
 * @param {number} [now]
 */
export async function degradacoesDeTodos(env, now = Date.now()) {
  /** @type {Map<string, { at: number, detail: string, tipo?: string }>} */
  const todas = new Map();
  if (env && env.COUNTER) {
    try {
      const guardadas = await env.COUNTER.get(env.COUNTER.idFromName(DEGRADED_OBJ)).degradacoes(DEGRADED_TTL_MS);
      for (const d of Array.isArray(guardadas) ? guardadas : []) {
        if (d && typeof d.label === 'string' && Number.isFinite(d.at)) todas.set(d.label, { at: d.at, detail: String(d.detail || ''), ...(d.tipo ? { tipo: String(d.tipo) } : {}) });
      }
    } catch (e) {
      console.error('degradações: a leitura do Durable Object falhou', e);
    }
  }
  for (const [label, d] of _degraded) {
    const ja = todas.get(label);
    if (!ja || d.at >= ja.at) todas.set(label, d);
  }
  const out = [];
  for (const [label, { at, detail, tipo }] of todas) {
    if (now - at > DEGRADED_TTL_MS) continue;
    out.push({ label, detail, ...(tipo ? { tipo } : {}), agoSecs: Math.max(0, Math.round((now - at) / 1000)) });
  }
  return out.sort((a, b) => a.agoSecs - b.agoSecs);
}

// Atalho para o caso mais comum: uma operação de KV recusada. `op` não é
// cosmético — uma falha de leitura relatada como escrita mandaria quem
// investiga procurar cota de escrita esgotada, sem nada a ver.
/**
 * @param {'escrita'|'leitura'} op
 * @param {unknown} err
 * @param {string} [context]
 */
export function noteKvFailure(op, err, context = '') {
  const motivo = errMessage(err).slice(0, 120);
  noteDegraded(
    `KV: ${op} recusada`,
    `${context ? `${context} — ` : ''}${motivo}${op === 'escrita' ? ' (se for cota diária, volta na virada UTC)' : ''}`,
    err
  );
}
