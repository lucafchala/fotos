// As rotas da prestação de contas (v6.11.0): a página pública /contas, a tabela
// /contas.csv e a API do painel. As regras do dinheiro estão em src/contas.js.

import {
  normalizaContas, validaLancamento, registraMudanca, resumoDoLancamento, visaoPublica, totais, duracao, meta, importaCSV, linhasPublicasCSV, idValido, reais, anotaApagados, MAX_LANCAMENTOS,
} from './contas.js';
import { contasHTML } from './ui/contas.js';
import { CORPO_JSON_MAX, DOMINIOS_DE_ALBUM } from './config.js';
import { checkAuth, readJsonBody, jsonErr, jsonSemCache, html, adminHtml, notFound, errorPage } from './respostas.js';
import { csvResponse } from './csv.js';
import { generateId } from './slug.js';
import { hojeEmSaoPaulo } from './datas.js';
import { noteDegraded, noteKvFailure } from './degradacao.js';
import { verifySession } from './sessao.js';
import { leVersionado, gravaVersionado, MudouNoMeio } from './gravacao.js';

/** @typedef {import('./tipos.js').Env} Env */
/** @typedef {import('./contas.js').Contas} Contas */

const CHAVE = 'contas';
const CACHE_MS = 30_000;
/** @type {Contas | null} */
let _contas = null;
let _contasAt = 0;
/** De que versão gravada saiu cada livro lido com `fresh` (ver src/gravacao.js). @type {WeakMap<object, import('./gravacao.js').Versao>} */
const _versaoDoLivro = new WeakMap();

/**
 * Lança se o KV não responder: aqui um "sem contas" falso seria uma informação
 * errada sobre dinheiro. Quem só enfeita usa contasPublicadas().
 * @param {Env} env
 * @param {boolean} [fresh] ignora o cache do isolate (o painel)
 */
export async function getContas(env, fresh = false) {
  const agora = Date.now();
  if (!fresh && _contas && agora - _contasAt < CACHE_MS) return _contas;
  if (fresh) {
    const { texto, versao } = await leVersionado(env, CHAVE, { nota: noteDegraded });
    const c = normalizaContas(texto ? JSON.parse(texto) : null);
    _versaoDoLivro.set(c, versao);
    return c;
  }
  const cru = await env.FOTOS.get(CHAVE, { cacheTtl: 30 });
  _contas = normalizaContas(cru ? JSON.parse(cru) : null);
  _contasAt = agora;
  return _contas;
}

/** O link "Prestação de contas" aparece? Nunca lança. @param {Env} env */
export async function contasPublicadas(env) {
  try { return (await getContas(env)).publicado; } catch (e) { console.error('contas: leitura falhou; link omitido', e); return false; }
}

/**
 * Lança MudouNoMeio, sem gravar, se o livro mudou depois que `c` foi lido.
 * @param {Env} env @param {Contas} c o que getContas(env, true) devolveu, mudado
 */
export async function gravaContas(env, c) {
  const { versao } = await gravaVersionado(env, CHAVE, _versaoDoLivro.get(c), () => JSON.stringify(c), noteDegraded);
  _versaoDoLivro.set(c, versao);
  _contas = c;
  _contasAt = Date.now();
}

/**
 * GET /contas e /contas.csv. Antes de publicar, 404 para todo mundo; o dono
 * logado vê a prévia, com um aviso.
 * @param {Request} request @param {Env} env @param {URL} url @param {string} nonce @param {'html'|'csv'} formato
 */
export async function handleContasPagina(request, env, url, nonce, formato) {
  /** @type {Contas} */
  let c;
  let previa = false;
  try {
    c = await getContas(env);
    if (!c.publicado) {
      if (!await verifySession(env, request)) return notFound();
      previa = true;
      c = await getContas(env, true);
    }
  } catch (e) {
    noteKvFailure('leitura', e, 'prestação de contas');
    return errorPage('503', 'As contas não abriram agora. Tente de novo em alguns minutos.', 503);
  }
  const v = visaoPublica(c, hojeEmSaoPaulo());
  if (formato === 'csv') return csvResponse('prestacao-de-contas.csv', ['tipo', 'data', 'descricao', 'categoria', 'valor', 'original', 'estimado', 'nota'], linhasPublicasCSV(v));
  const noAlbum = Object.hasOwn(DOMINIOS_DE_ALBUM, url.hostname.toLowerCase());
  const pagina = contasHTML({ v, previa, noAlbum });
  if (previa) return adminHtml(pagina, 200, nonce);
  const res = html(pagina, 200, nonce);
  res.headers.set('Cache-Control', 'private, no-cache');
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}

/** @param {Contas} c @param {Record<string, number>} [extra] */
const paraOPainel = (c, extra) => jsonSemCache({ ...c, totais: totais(c), duracao: duracao(c, hojeEmSaoPaulo()), meta: meta(c, hojeEmSaoPaulo()), ...extra });

/**
 * GET /api/contas (o livro inteiro) e POST /api/contas `{acao, rev, …}`.
 *
 * `rev` é a versão que o painel tinha na tela: se outra aba gravou no meio, a
 * resposta é 409 e nada muda. Sem isso, a segunda gravação apagaria a primeira
 * calada, e o livro é um JSON só. A gravação confere de novo, com o KV de cada
 * local podendo estar atrasado (src/gravacao.js).
 * @param {Request} request @param {Env} env
 */
export async function handleContasAPI(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  /** @type {Contas} */
  let c;
  try { c = await getContas(env, true); } catch (e) {
    noteKvFailure('leitura', e, 'prestação de contas');
    return jsonErr('Não foi possível ler as contas agora (banco de dados). Tente de novo mais tarde.', 503);
  }
  if (request.method === 'GET') return paraOPainel(c);

  const b = await readJsonBody(request, CORPO_JSON_MAX);
  if (!b) return jsonErr('JSON inválido.', 400);
  if (b.rev !== c.rev) return jsonErr('As contas mudaram em outra aba. Atualize e tente de novo.', 409);
  const agora = new Date().toISOString();
  const hoje = hojeEmSaoPaulo();
  /** @type {Record<string, number>} */
  let extra = {};
  const idsDeAntes = c.lancamentos.map(l => l.id);

  if (b.acao === 'salvar') {
    const r = validaLancamento(b.lancamento, hoje);
    if ('erro' in r) return jsonErr(r.erro, 400);
    const id = b.lancamento.id;
    if (id) {
      const i = c.lancamentos.findIndex(l => l.id === id);
      if (i < 0) return jsonErr('Lançamento não encontrado.', 404);
      const antes = c.lancamentos[i];
      c.lancamentos[i] = { id: antes.id, ...r.lancamento };
      registraMudanca(c, `Editou: ${resumoDoLancamento(antes)} → ${resumoDoLancamento(r.lancamento)}`, agora);
    } else {
      if (c.lancamentos.length >= MAX_LANCAMENTOS) return jsonErr(`O limite é de ${MAX_LANCAMENTOS} lançamentos.`, 400);
      c.lancamentos.push({ id: generateId(), ...r.lancamento });
      registraMudanca(c, `Lançou: ${resumoDoLancamento(r.lancamento)}`, agora);
    }
  } else if (b.acao === 'apagar') {
    const alvo = idValido(b.id) ? c.lancamentos.find(l => l.id === b.id) : null;
    if (!alvo) return jsonErr('Lançamento não encontrado.', 404);
    c.lancamentos = c.lancamentos.filter(l => l !== alvo);
    registraMudanca(c, `Apagou: ${resumoDoLancamento(alvo)}`, agora);
  } else if (b.acao === 'importar') {
    if (typeof b.csv !== 'string') return jsonErr('Arquivo inválido.', 400);
    const r = importaCSV(c, b.csv, hoje, generateId, b.substituir === true);
    if ('erro' in r) return jsonErr(r.erro, 400);
    c.lancamentos = r.lancamentos;
    extra = { novos: r.novos, atualizados: r.atualizados, removidos: r.removidos.length };
    // Um registro por lançamento que saiu, como em "Apagou": é o que permite
    // refazer à mão o que uma importação tirou por engano.
    for (const l of r.removidos) registraMudanca(c, `Saiu na importação: ${resumoDoLancamento(l)}`, agora);
    registraMudanca(c, `Importou um arquivo: ${r.novos} novos, ${r.atualizados} atualizados, ${r.removidos.length} removidos`, agora);
  } else if (b.acao === 'devolvido') {
    const { aDevolver } = totais(c);
    if (!aDevolver) return jsonErr('Não há nada a devolver.', 400);
    // Um registro por gasto: com o clique errado, é o que diz quais remarcar.
    for (const l of c.lancamentos) if (l.devolver) registraMudanca(c, `Devolvido: ${resumoDoLancamento(l)}`, agora);
    c.lancamentos = c.lancamentos.map(l => (l.devolver ? { ...l, devolver: false } : l));
    registraMudanca(c, `Devolveu para si o que adiantou: ${reais(aDevolver)}`, agora);
  } else if (b.acao === 'ajustar') {
    const novo = normalizaContas({ ...c, nota: b.nota ?? c.nota, onde: b.onde ?? c.onde, publicado: b.publicado ?? c.publicado });
    const publicou = novo.publicado !== c.publicado;
    c.nota = novo.nota; c.onde = novo.onde; c.publicado = novo.publicado;
    registraMudanca(c, publicou ? (c.publicado ? 'Publicou a página' : 'Tirou a página do ar') : 'Mudou os textos da página', agora);
  } else return jsonErr('Ação desconhecida.', 400);

  anotaApagados(c, idsDeAntes);
  try { await gravaContas(env, c); } catch (e) {
    if (e instanceof MudouNoMeio) throw e; // o roteador refaz o pedido; o `rev` diz se ainda dá
    noteKvFailure('escrita', e, 'prestação de contas');
    return jsonErr('Não foi possível salvar agora (banco de dados). Tente de novo mais tarde.', 503);
  }
  return paraOPainel(c, extra);
}
