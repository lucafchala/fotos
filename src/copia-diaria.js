// A cópia automática dos dados do site (6.24.0, #505).
//
// A lista de projetos, com tudo o que há neles, mora numa chave só do KV, e o KV
// não guarda versões: um erro que a apagasse só tinha volta pelo último arquivo
// que o dono tivesse baixado. As categorias e a prestação de contas, igual.
//
// Uma cópia por dia, nas tarefas diárias do cron, no formato do backup (v3), para o
// painel restaurá-la pelo caminho de sempre. Fica no próprio KV, com validade: some
// sozinha. No R2 não: é lá que vivem as fotos, com rotas públicas que o servem.
//
// Os pedidos de remoção e os aceites ficam de fora: são dados de terceiros, com
// prazo próprio, e o D1 (onde estão os aceites) já volta no tempo sozinho.

import { COPIA_DIAS } from './config.js';
import { getEvents, getCategories } from './projetos.js';
import { hojeEmSaoPaulo } from './datas.js';
import { noteDegraded, errMessage } from './degradacao.js';
import { getContas } from './rota-contas.js';
import { dataSecurityHeaders } from './security.js';
import { checkAuth, jsonOk, jsonErr } from './respostas.js';

/** @typedef {import('./tipos.js').Env} Env */

const PREFIXO = 'copia:';
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Guarda a cópia de hoje. Lança se o KV recusar (o cron alerta o dono).
 * @param {Env} env
 * @param {Date} [agora]
 * @returns {Promise<string>} o dia gravado, ou vazio se não havia o que guardar
 */
export async function guardaCopiaDoDia(env, agora = new Date()) {
  const [events, categories, contas] = await Promise.all([
    getEvents(env, true), getCategories(env),
    getContas(env, true).then(c => (c.rev ? c : null), e => { noteDegraded('cópia automática sem a prestação de contas', errMessage(e).slice(0, 120), e); return null; }),
  ]);
  // Lista vazia é site novo ou estrago. No estrago, as cópias boas é que valem.
  if (!events.length) return '';
  const dia = hojeEmSaoPaulo(agora);
  const texto = JSON.stringify({ version: 3, backupAt: agora.toISOString(), automatica: true, eventCount: events.length, events, categories, ...(contas ? { contas } : {}) });
  await env.FOTOS.put(PREFIXO + dia, texto, { expirationTtl: COPIA_DIAS * 86400, metadata: { projetos: events.length } });
  return dia;
}

/**
 * GET /api/backup/copias: os dias que têm cópia, do mais novo para o mais velho.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleListaCopias(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const { keys } = await env.FOTOS.list({ prefix: PREFIXO });
  const copias = keys.map(k => ({ dia: k.name.slice(PREFIXO.length), projetos: Number(/** @type {any} */ (k.metadata)?.projetos) || 0 }));
  return jsonOk(copias.filter(c => DIA_RE.test(c.dia)).sort((a, b) => (a.dia < b.dia ? 1 : -1)));
}

/**
 * GET /api/backup/copias/<AAAA-MM-DD>: a cópia daquele dia, um arquivo de backup.
 * @param {Request} request
 * @param {Env} env
 * @param {string} dia
 */
export async function handleBaixaCopia(request, env, dia) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const texto = DIA_RE.test(dia) ? await env.FOTOS.get(PREFIXO + dia) : null;
  if (!texto) return jsonErr('Essa cópia não existe mais.', 404);
  return new Response(texto, {
    headers: { ...dataSecurityHeaders('application/json; charset=utf-8'), 'Content-Disposition': `attachment; filename="fotos-copia-${dia}.json"` },
  });
}
