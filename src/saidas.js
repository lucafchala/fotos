// Busca pelo rosto: o que o SITE guarda sobre quem saiu e sobre o fim do
// índice (v3.8.9). A Rekognition guarda os rostos (src/rosto.js); aqui ficam,
// no KV, só as anotações que o painel e o cron precisam:
//
//   rosto-saiu:<slug>:<marca>   uma saída da busca: a data, quantos rostos ela
//                               apagou e quantas fotos tinha a lista (nos
//                               METADADOS: listar já traz tudo). `<marca>` é o
//                               FaceId da marca no índice. O VALOR é
//                               `{"v":2,"fotos":[...]}` (v5.2.7): os ids das
//                               fotos de onde saíram rostos, só para o
//                               "desfazer" reindexar essas e mais nenhuma. Sem
//                               rosto, sem nome, nunca vai ao navegador (o
//                               painel só recebe a contagem) e some quando a
//                               saída é desfeita. Valor `1` = saída anterior à
//                               5.2.7, sem lista.
//   rosto-reindexar:<slug>      as fotos que o indexador deve reindexar (as de
//                               uma saída desfeita). O indexador as tira daqui
//                               ao terminar (POST /api/busca/estado).
//   rosto-geracao:<slug>        quantas vezes o dono pediu para refazer o índice
//                               INTEIRO. Desde a 5.2.7 só sobe numa saída antiga
//                               sem lista, e só com a confirmação do dono.
//   rosto-apagar:<slug>         o índice deste álbum deve ser apagado a partir
//                               de `quando` (projeto excluído: já; busca
//                               desligada: ROSTO_APAGA_APOS_DESLIGAR_H depois).
//
// Por que o dono vê e desfaz: a saída aceita QUALQUER foto de rosto (não há
// como provar de quem é a selfie sem pedir documento a um menor). Quem tem
// rostos recortados do álbum tira os outros da busca. O teto do dia
// (ROSTO_SAIR_POR_DIA) limita o estrago; a lista com "desfazer" o conserta.
import { apagaColecoes, desfazSaida } from './rosto.js';
import { ROSTO_APAGA_APOS_DESLIGAR_H, ROSTO_APAGA_INDICE, ROSTO_SAIDA_FOTOS_MAX, ROSTO_REINDEXA_POR_DIA_ESTIMADO } from './config.js';
import { leEstadoDoIndexador } from './busca.js';

const FOTO_RE = /^(?:[a-z0-9][a-z0-9-]{0,80})?:[A-Za-z0-9_-]{10,200}$/;
const FACE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** @param {string} slug */
const prefixoDasSaidas = slug => `rosto-saiu:${slug}:`;

/** @param {unknown} lista @returns {string[]} */
const fotosValidas = lista => [...new Set((Array.isArray(lista) ? lista : []).filter(x => typeof x === 'string' && FOTO_RE.test(x)))];

/**
 * O que está guardado de uma saída: a lista de fotos (null: saída anterior à
 * 5.2.7, ou lista que passou do teto, sem como saber quais eram).
 * @param {unknown} bruto
 * @returns {string[] | null}
 */
function fotosDoValor(bruto) {
  if (typeof bruto !== 'string' || bruto === '1') return null;
  try {
    const j = JSON.parse(bruto);
    return j && j.v === 2 && Array.isArray(j.fotos) ? fotosValidas(j.fotos) : null;
  } catch { return null; }
}

/**
 * Anota uma saída. A mesma marca de novo (a pessoa repetiu o pedido) soma os
 * rostos apagados, junta as fotos e mantém a primeira data. Se a anterior não
 * tinha lista, esta também fica sem: a lista seria parcial, e parcial engana.
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @param {string} marca
 * @param {number} removidas
 * @param {number} [agora]
 * @param {string[]} [fotos] as fotos de onde saíram rostos (sem este argumento,
 *   a saída fica sem lista)
 */
export async function registraSaida(env, slug, marca, removidas, agora = Date.now(), fotos) {
  if (!FACE_ID.test(marca)) return;
  const chave = prefixoDasSaidas(slug) + marca;
  let t = agora, n = Math.max(0, Math.floor(removidas) || 0);
  /** @type {string[] | null} */
  let lista = Array.isArray(fotos) ? fotosValidas(fotos) : null;
  try {
    const antes = await env.FOTOS.getWithMetadata(chave);
    const m = antes && antes.metadata;
    if (m && typeof m.t === 'number') {
      t = m.t; n += Number(m.n) || 0;
      const anterior = fotosDoValor(antes.value);
      lista = anterior === null || lista === null ? null : fotosValidas([...anterior, ...lista]);
    }
  } catch { /* sem a anterior, vale esta */ }
  if (lista && lista.length > ROSTO_SAIDA_FOTOS_MAX) lista = null;
  await env.FOTOS.put(chave, lista ? JSON.stringify({ v: 2, fotos: lista }) : '1', { metadata: lista ? { t, n, f: lista.length } : { t, n } });
}

/**
 * O indexador achou rostos de quem saiu em fotos que entraram depois da saída
 * e os apagou: a lista da saída ganha essas fotos (só se ela já tinha lista).
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @param {Record<string, unknown>} porMarca marca → fotos
 */
export async function juntaFotosDaSaida(env, slug, porMarca) {
  for (const [marca, fotos] of Object.entries(porMarca || {}).slice(0, 200)) {
    if (!FACE_ID.test(marca)) continue;
    const chave = prefixoDasSaidas(slug) + marca;
    const antes = await env.FOTOS.getWithMetadata(chave);
    const m = antes && antes.metadata;
    const anterior = antes && fotosDoValor(antes.value);
    if (!m || anterior === null) continue; // não existe, ou é sem lista
    const lista = fotosValidas([...anterior, ...fotosValidas(fotos)]);
    if (lista.length === anterior.length) continue;
    if (lista.length > ROSTO_SAIDA_FOTOS_MAX) { await env.FOTOS.put(chave, '1', { metadata: { t: m.t, n: m.n } }); continue; }
    await env.FOTOS.put(chave, JSON.stringify({ v: 2, fotos: lista }), { metadata: { t: m.t, n: m.n, f: lista.length } });
  }
}

/**
 * As saídas de um álbum, da mais recente para a mais antiga. `fotos` é só a
 * CONTAGEM da lista guardada (null: saída sem lista).
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @returns {Promise<{ id: string, em: number, removidas: number, fotos: number | null }[]>}
 */
export async function listaSaidas(env, slug) {
  /** @type {{ id: string, em: number, removidas: number, fotos: number | null }[]} */
  const saidas = [];
  let cursor;
  do {
    /** @type {any} */
    const r = await env.FOTOS.list({ prefix: prefixoDasSaidas(slug), ...(cursor ? { cursor } : {}) });
    for (const k of r.keys) {
      const id = String(k.name).slice(prefixoDasSaidas(slug).length);
      if (!FACE_ID.test(id)) continue;
      const m = k.metadata || {};
      saidas.push({ id, em: Number(m.t) || 0, removidas: Number(m.n) || 0, fotos: typeof m.f === 'number' ? m.f : null });
    }
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return saidas.sort((a, b) => b.em - a.em);
}

/** @param {{ FOTOS: any }} env @param {string} slug */
export async function geracaoDoIndice(env, slug) {
  return Math.max(0, Math.floor(Number(await env.FOTOS.get(`rosto-geracao:${slug}`)) || 0));
}

/** @param {{ FOTOS: any }} env @param {string} slug @returns {Promise<string[]>} */
export async function fotosParaReindexar(env, slug) {
  try { return fotosValidas(JSON.parse((await env.FOTOS.get(`rosto-reindexar:${slug}`)) || '[]')); } catch { return []; }
}

/**
 * O indexador reindexou estas fotos: saem da fila.
 * @param {{ FOTOS: any }} env @param {string} slug @param {unknown} feitas
 */
export async function tiraDaFilaDeReindexar(env, slug, feitas) {
  const feitasSet = new Set(fotosValidas(feitas));
  if (!feitasSet.size) return;
  const resto = (await fotosParaReindexar(env, slug)).filter(k => !feitasSet.has(k));
  if (resto.length) await env.FOTOS.put(`rosto-reindexar:${slug}`, JSON.stringify(resto));
  else await env.FOTOS.delete(`rosto-reindexar:${slug}`);
}

/**
 * Quantos dias o indexador levaria para refazer o índice inteiro (o que uma
 * saída sem lista exigiria), pela estimativa de fotos por dia de produção.
 * @param {{ FOTOS: any, CONSENT_DB?: any }} env @param {string} slug
 */
export async function diasParaRefazerTudo(env, slug) {
  const { vistas } = await leEstadoDoIndexador(env, slug);
  return Math.max(1, Math.ceil(vistas.length / ROSTO_REINDEXA_POR_DIA_ESTIMADO));
}

/**
 * O dono desfaz uma saída: a marca sai do índice, a anotação some e o
 * indexador reindexa SÓ as fotos da lista da saída (v5.2.7). Antes da 5.2.7 a
 * geração subia e o indexador apagava todos os rostos e indexava o álbum
 * inteiro de novo (semanas de teto diário e uma indexação paga por foto).
 *
 * Saída sem lista (anterior à 5.2.7): NÃO reindexa nada sozinha. Sem
 * `reindexarTudo`, nada muda e a resposta é `sem-lista` (o painel mostra o
 * aviso e a estimativa de dias). Com `reindexarTudo: true` (confirmação
 * explícita do dono) vale o comportamento antigo: a geração sobe.
 * @param {{ FOTOS: any, CONSENT_DB?: any }} env
 * @param {import('./aws.js').CredAws} cred
 * @param {string} slug
 * @param {string} marca
 * @param {{ fetch?: typeof fetch, reindexarTudo?: boolean }} [opcoes]
 * @returns {Promise<{ tipo: 'nao-existe' } | { tipo: 'sem-lista', dias: number } | { tipo: 'ok', fotos: number, reindexaTudo: boolean }>}
 */
export async function desfazUmaSaida(env, cred, slug, marca, opcoes = {}) {
  if (!FACE_ID.test(marca)) return { tipo: 'nao-existe' };
  const chave = prefixoDasSaidas(slug) + marca;
  // Só o que está na lista deste álbum: o id não vira um "apague este rosto".
  const valor = await env.FOTOS.get(chave);
  if (valor === null) return { tipo: 'nao-existe' };
  const fotos = fotosDoValor(valor);
  if (fotos === null && !opcoes.reindexarTudo) return { tipo: 'sem-lista', dias: await diasParaRefazerTudo(env, slug) };
  // A fila antes de a marca sair: se a AWS falhar, as fotos já estão na fila
  // e o pedido de novo é seguro.
  if (fotos) {
    const fila = fotosValidas([...(await fotosParaReindexar(env, slug)), ...fotos]);
    await env.FOTOS.put(`rosto-reindexar:${slug}`, JSON.stringify(fila.slice(0, 20000)));
  }
  await desfazSaida(cred, slug, marca, opcoes);
  if (fotos === null) await env.FOTOS.put(`rosto-geracao:${slug}`, String((await geracaoDoIndice(env, slug)) + 1));
  await env.FOTOS.delete(chave);
  return { tipo: 'ok', fotos: fotos ? fotos.length : 0, reindexaTudo: fotos === null };
}

/**
 * Marca o índice de um álbum para ser apagado.
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @param {'excluido' | 'desligado'} motivo
 * @param {number} [agora]
 */
export async function marcaIndiceParaApagar(env, slug, motivo, agora = Date.now()) {
  const quando = motivo === 'excluido' ? agora : agora + ROSTO_APAGA_APOS_DESLIGAR_H * 3600_000;
  await env.FOTOS.put(`rosto-apagar:${slug}`, JSON.stringify({ motivo, quando }));
}

/** A busca foi religada antes do prazo: o índice fica. @param {{ FOTOS: any }} env @param {string} slug */
export async function cancelaApagarIndice(env, slug) {
  await env.FOTOS.delete(`rosto-apagar:${slug}`);
}

/**
 * Quando o índice deste álbum será apagado (0 = não está marcado).
 * @param {{ FOTOS: any }} env @param {string} slug
 */
export async function indiceSeraApagadoEm(env, slug) {
  try {
    const j = JSON.parse((await env.FOTOS.get(`rosto-apagar:${slug}`)) || 'null');
    return j && Number(j.quando) > 0 ? Number(j.quando) : 0;
  } catch { return 0; }
}

/** Todas as chaves de um prefixo. @param {{ FOTOS: any }} env @param {string} prefix */
async function apagaPrefixo(env, prefix) {
  let cursor, n = 0;
  do {
    /** @type {any} */
    const r = await env.FOTOS.list({ prefix, ...(cursor ? { cursor } : {}) });
    for (const k of r.keys) { await env.FOTOS.delete(k.name); n++; }
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return n;
}

/**
 * Apaga o índice de um álbum de vez: as duas coleções na Rekognition e tudo o
 * que o KV guardava sobre ele. A marca `rosto-apagar` só sai no FIM: se a AWS
 * falhar no meio, a próxima passada repete (apagar de novo o que já não existe
 * é sucesso).
 * @param {{ FOTOS: any }} env
 * @param {import('./aws.js').CredAws} cred
 * @param {string} slug
 * @param {{ fetch?: typeof fetch, podeApagar?: boolean }} [opcoes] `podeApagar`
 *   só nos testes; no site vale ROSTO_APAGA_INDICE.
 * @returns {Promise<boolean>} false: apagar está bloqueado, e nada mudou (nem
 *   na AWS, nem no KV: a lista de quem saiu fica junto com o índice).
 */
export async function apagaIndiceDoAlbum(env, cred, slug, opcoes = {}) {
  if (!(opcoes.podeApagar ?? ROSTO_APAGA_INDICE)) return false;
  await apagaColecoes(cred, slug, opcoes);
  await apagaPrefixo(env, prefixoDasSaidas(slug));
  for (const k of [`rosto-sair:${slug}`, `rosto-geracao:${slug}`, `rosto-reindexar:${slug}`, `rosto-novas:${slug}`, `rosto-apagar:${slug}`]) await env.FOTOS.delete(k);
  return true;
}

/**
 * O cron: apaga os índices marcados cujo prazo venceu. Nunca lança; o que
 * falhou fica marcado para a próxima passada, e volta na lista de falhas.
 * Com ROSTO_APAGA_INDICE = false nada é apagado: os vencidos só são contados
 * em `retidos` (não é falha, e não chega à AWS).
 * @param {{ FOTOS: any }} env
 * @param {import('./aws.js').CredAws | null} cred
 * @param {number} [agora]
 * @param {{ fetch?: typeof fetch, podeApagar?: boolean }} [opcoes]
 * @returns {Promise<{ apagados: number, falhas: number, semChave: number, retidos: number }>}
 */
export async function apagaIndicesVencidos(env, cred, agora = Date.now(), opcoes = {}) {
  let apagados = 0, falhas = 0, semChave = 0, retidos = 0;
  const podeApagar = opcoes.podeApagar ?? ROSTO_APAGA_INDICE;
  /** @type {string[]} */
  const nomes = [];
  try {
    let cursor;
    do {
      /** @type {any} */
      const r = await env.FOTOS.list({ prefix: 'rosto-apagar:', ...(cursor ? { cursor } : {}) });
      for (const k of r.keys) nomes.push(String(k.name));
      cursor = r.list_complete ? undefined : r.cursor;
    } while (cursor);
  } catch (e) {
    console.error('rosto: não listou os índices a apagar', e);
    return { apagados, falhas: 1, semChave, retidos };
  }
  for (const nome of nomes) {
    const slug = nome.slice('rosto-apagar:'.length);
    try {
      const j = JSON.parse((await env.FOTOS.get(nome)) || 'null');
      if (!j || !(Number(j.quando) <= agora)) continue;
      if (!podeApagar) { retidos++; continue; }
      // Sem as chaves da AWS não há como apagar: fica marcado (e contado).
      if (!cred) { semChave++; continue; }
      await apagaIndiceDoAlbum(env, cred, slug, { ...opcoes, podeApagar });
      apagados++;
    } catch (e) {
      falhas++;
      console.error('rosto: não apagou um índice marcado', e);
    }
  }
  return { apagados, falhas, semChave, retidos };
}
