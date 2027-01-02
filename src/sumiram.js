// Fotos que sumiram da pasta do Drive (v3.1). A pasta é colaborativa de
// propósito (qualquer pessoa com o link envia E apaga), então cada releitura
// da lista é comparada com a foto durável anterior (D1, snapshot.js):
//
//   - listagem NOVA truncada não conclui nada (a foto pode estar no que não foi lido);
//   - foto OCULTA que some não é sumiço: é o fim de uma remoção (#511);
//   - cada id que sumiu entra numa FILA durável (D1, `galeria_sumidas_pendentes`)
//     e é conferido com `files.get` (trashed,parents) em lotes de no máximo
//     SUMIRAM_CONFERIR_MAX por passada (a releitura que viu o sumiço e o cron):
//     inexistente ou na lixeira = APAGADA; existe fora da lixeira = MOVIDA (só
//     log; as miniaturas `w/` saem do R2, o original não); resposta
//     inconclusiva = "indefinida", tentada de novo (SUMIRAM_TENTATIVAS_MAX);
//   - as apagadas vão para `galeria_apagadas` (30 dias; painel "Fotos apagadas
//     recentemente"); a chave primária é o que impede avisar a mesma foto duas vezes;
//   - UM e-mail-resumo ao dono por releitura (teto do dia: SUMIRAM_AVISO_DIA) e,
//     se o autor tem e-mail nos créditos, uma cópia só com as fotos dele
//     (teto AUTOR_AVISO_DIA, como os avisos do item 1c).
//
// Roda dentro da requisição que releu a lista, então tudo é best-effort e
// contado na conta das 50 subrequisições: a folga é o que SOBROU do teto de
// páginas da listagem (`ch` = páginas usadas). Sem folga, não confere nada e
// só registra no healthz. Nunca lança.

import {
  AUTOR_AVISO_DIA, SUMIRAM_AVISO_DIA, SUMIRAM_CONFERIR_MAX, SUMIRAM_COPIAS_MAX, SUMIRAM_FILA_MAX,
  SUMIRAM_RETENCAO_DIAS, SUMIRAM_RETENTA_MIN, SUMIRAM_TENTATIVAS_MAX,
} from './config.js';
import { consultaArquivo, emailDoAutor, normalizaOcultas, opcoesBasicasDaLista } from './drive.js';
import { checkRateLimit } from './limites.js';
import { dataHoraBR } from './datas.js';
import { errMessage, noteDegraded } from './degradacao.js';
import { sendSumiramEmail } from './email.js';
import { apagaCopiasDaFoto, apagaMiniaturasDaFoto } from './foto-rota.js';
import { fotosDaListagem, insereSumida } from './snapshot.js';
import { ocultaAsQueVoltaram } from './voltaram.js';

/**
 * As opções de `listaPasta` para a galeria de um projeto, já com a detecção de
 * fotos sumidas e a do arquivo removido a pedido que voltou (voltaram.js) ligadas.
 * @param {Record<string, any>} event
 * @param {number} maxChamadas
 * @param {{ nome: string } | null} [capitulo] o capítulo que está sendo lido (nome, para o e-mail e o painel)
 */
export function opcoesDaLista(event, maxChamadas, capitulo = null) {
  return {
    ...opcoesBasicasDaLista(event, maxChamadas),
    aoMudar: async (/** @type {any} */ env, /** @type {any} */ anterior, /** @type {any} */ nova) => {
      const info = { evento: event, capitulo: capitulo ? String(capitulo.nome || '') : '', maxChamadas };
      await ocultaAsQueVoltaram(env, info, anterior, nova);
      await detectaSumidas(env, info, anterior, nova);
    },
  };
}

/** Subrequisições que a passada reserva: entrar na fila e ler o lote, gravar o resultado, ficha do teto, envio ao dono. */
const RESERVA = 4;
const COLUNAS_FILA = 'foto_id, nome, autor, capitulo, secao, captura, rk, de, ate, tentativas';

/**
 * @typedef {{ foto_id: string, nome: string, autor: string, capitulo: string, secao: string, captura: string, rk: string, de: string, ate: string, tentativas: number }} LinhaFila
 */

/**
 * Confere um lote da fila no Drive (uma subrequisição por foto) e grava o
 * resultado numa só ida ao D1:
 *   - APAGADA: sai do R2 (miniaturas e original, como desde a v3.8.8), entra
 *     em `galeria_apagadas` e sai da fila;
 *   - MOVIDA: o arquivo existe em outra pasta, mas saiu do álbum: só as
 *     miniaturas (`w/`) saem do R2 (o original `o/` fica) e sai da fila;
 *   - INDEFINIDA (o Drive não respondeu de forma conclusiva) ou o R2 recusou
 *     apagar: continua na fila, com `tentativas` + 1 e a próxima tentativa daqui
 *     a SUMIRAM_RETENTA_MIN minutos; esgotadas as SUMIRAM_TENTATIVAS_MAX, sai
 *     da fila e o healthz registra.
 * Lança se o D1 falhar: quem chama registra, e a fila segue como estava.
 * @param {import('./tipos.js').Env} env
 * @param {{ evento: Record<string, any>, capitulo: string }} info
 * @param {LinhaFila[]} lote
 * @returns {Promise<{ novas: { id: string, nome: string, autor: string, secao: string, captura: string }[], removidas: number }>}
 */
async function processaLote(env, info, lote) {
  const slug = String(info.evento.slug || '');
  if (!lote.length) return { novas: [], removidas: 0 };
  const estados = await Promise.all(lote.map(l => consultaArquivo(env, l.foto_id, l.rk)));
  const apagadas = lote.filter((_, i) => estados[i] === 'apagada');
  const movidas = lote.filter((_, i) => estados[i] === 'movida');
  let indefinidas = lote.filter((_, i) => estados[i] === 'indefinida');
  if (movidas.length) console.log(`galeria: ${movidas.length} foto(s) movida(s) para fora da pasta (${slug}), sem aviso`);

  // Apagada ou movida no Drive: a rota /f/ já não serve (a foto saiu da lista
  // durável); aqui saem as cópias. Se o R2 recusar, a foto fica na fila e a
  // passada seguinte tenta de novo (nada fica calado).
  let apagadasOk = apagadas;
  let movidasOk = movidas;
  if (apagadas.length) {
    try {
      await apagaCopiasDaFoto(env, apagadas.map(l => l.foto_id));
    } catch (e) {
      noteDegraded('cópia de foto apagada no Drive não saiu do R2', `${slug} — ${apagadas.length} foto(s), volta à fila`, e);
      indefinidas = [...indefinidas, ...apagadas];
      apagadasOk = [];
    }
  }
  if (movidas.length) {
    try {
      await apagaMiniaturasDaFoto(env, movidas.map(l => l.foto_id));
    } catch (e) {
      noteDegraded('miniaturas de foto movida no Drive não saíram do R2', `${slug} — ${movidas.length} foto(s), volta à fila`, e);
      indefinidas = [...indefinidas, ...movidas];
      movidasOk = [];
    }
  }

  const db = /** @type {D1Database} */ (env.CONSENT_DB);
  const agora = new Date().toISOString();
  const proxima = new Date(Date.now() + SUMIRAM_RETENTA_MIN * 60_000).toISOString();
  const sai = (/** @type {string} */ id) => db.prepare('DELETE FROM galeria_sumidas_pendentes WHERE slug = ? AND foto_id = ?').bind(slug, id);
  /** @type {D1PreparedStatement[]} */
  const lista = [];
  if (apagadasOk.length) {
    const corte = new Date(Date.now() - SUMIRAM_RETENCAO_DIAS * 86_400_000).toISOString();
    lista.push(db.prepare('DELETE FROM galeria_apagadas WHERE sumiu_em < ?').bind(corte));
    for (const l of apagadasOk) {
      lista.push(db.prepare(
        'INSERT OR IGNORE INTO galeria_apagadas (slug, foto_id, nome, autor, capitulo, secao, captura, sumiu_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(slug, l.foto_id, l.nome, l.autor, l.capitulo, l.secao, l.captura, agora));
    }
  }
  const primeiroInsert = apagadasOk.length ? 1 : 0;
  let removidas = 0;
  for (const l of [...apagadasOk, ...movidasOk]) { lista.push(sai(l.foto_id)); removidas++; }
  let desistiu = 0;
  for (const l of indefinidas) {
    if (l.tentativas + 1 >= SUMIRAM_TENTATIVAS_MAX) {
      lista.push(sai(l.foto_id));
      removidas++; desistiu++;
    } else {
      lista.push(db.prepare('UPDATE galeria_sumidas_pendentes SET tentativas = tentativas + 1, proxima = ? WHERE slug = ? AND foto_id = ?').bind(proxima, slug, l.foto_id));
    }
  }
  if (desistiu) noteDegraded('fotos sumidas sem conferência', `${slug} — ${desistiu} foto(s) sem resposta conclusiva do Drive após ${SUMIRAM_TENTATIVAS_MAX} tentativas; saíram da fila`);
  if (!lista.length) return { novas: [], removidas: 0 };
  const res = await db.batch(lista);
  const novas = apagadasOk
    .filter((_, i) => Number(res[primeiroInsert + i] && res[primeiroInsert + i].meta && res[primeiroInsert + i].meta.changes) > 0)
    .map(l => ({ id: l.foto_id, nome: l.nome, autor: l.autor, secao: l.secao, captura: l.captura }));
  return { novas, removidas };
}

/**
 * O e-mail-resumo ao dono e as cópias aos autores (cada um com seu teto).
 * @param {import('./tipos.js').Env} env
 * @param {{ evento: Record<string, any>, capitulo: string }} info
 * @param {{ id: string, nome: string, autor: string, secao: string, captura: string }[]} novas
 * @param {number} naoConferidas
 * @param {string} de
 * @param {string} ate
 * @param {number} folgaInicial
 */
async function avisa(env, info, novas, naoConferidas, de, ate, folgaInicial) {
  const slug = String(info.evento.slug || '');
  let folga = folgaInicial;
  // Linha antiga da fila já vinha por extenso: segue como está.
  const porExtenso = (/** @type {string} */ t) => (/^\d{4}-/.test(t) ? dataHoraBR(t) : t);
  de = porExtenso(de);
  ate = porExtenso(ate);
  const projeto = String(info.evento.title || slug);

  // Ao dono: um resumo.
  if (env.RESEND_API_KEY && env.ADMIN_EMAIL) {
    if (await checkRateLimit(env, 'conta', 'sumiram-aviso-dia', SUMIRAM_AVISO_DIA, 86400)) {
      await tenta(slug, () => sendSumiramEmail(env, { to: String(env.ADMIN_EMAIL), projeto, capitulo: info.capitulo, itens: novas, naoConferidas, de, ate }));
    } else {
      noteDegraded('aviso de fotos sumidas pulado', `teto de ${SUMIRAM_AVISO_DIA}/dia atingido (${slug}) — a lista fica no painel`);
    }
  }

  // Aos autores com e-mail: só as fotos de cada um.
  /** @type {Map<string, typeof novas>} */
  const porAutor = new Map();
  for (const i of novas) porAutor.set(i.autor, [...(porAutor.get(i.autor) || []), i]);
  let copias = 0;
  for (const [autor, fotos] of porAutor) {
    const para = emailDoAutor(info.evento.galeriaCreditos, autor);
    if (!para || !env.RESEND_API_KEY) continue;
    if (copias >= SUMIRAM_COPIAS_MAX || folga < 2) {
      noteDegraded('cópia a autor de fotos sumidas pulada', `${slug} — sem folga de subrequisições`);
      break;
    }
    folga -= 2;
    if (!await checkRateLimit(env, 'conta', 'autor-aviso-dia', AUTOR_AVISO_DIA, 86400)) {
      noteDegraded('aviso ao autor pulado', `teto de ${AUTOR_AVISO_DIA}/dia atingido (${slug}) — volta na virada UTC`);
      break;
    }
    copias++;
    await tenta(slug, () => sendSumiramEmail(env, { to: para, paraAutor: true, projeto, capitulo: info.capitulo, itens: fotos, de, ate }));
  }
}

/**
 * @param {import('./tipos.js').Env} env
 * @param {{ evento: Record<string, any>, capitulo: string, maxChamadas: number }} info
 * @param {import('./drive.js').ListagemDrive} anterior a foto durável de antes
 * @param {import('./drive.js').ListagemDrive} nova a lista recém-lida
 */
export async function detectaSumidas(env, info, anterior, nova) {
  const slug = String(info.evento.slug || '');
  try {
    if (!env.CONSENT_DB || !anterior || (anterior.v !== 2 && anterior.v !== 3) || !Array.isArray(anterior.secoes) || !nova || nova.truncada) return;
    const presentes = new Set();
    for (const s of nova.secoes) {
      for (const f of s.fotos) {
        presentes.add(f[0]);
        // O vídeo de um Live Photo deixa de ser item quando a foto aparece:
        // não é um arquivo que sumiu.
        if (Array.isArray(f[7])) presentes.add(f[7][0]);
      }
    }
    // Foto oculta não sumiu: alguém a tirou do ar, e o dono pode ter apagado ou
    // movido o arquivo depois. O aviso convidaria o autor a mandá-la de novo (#511).
    const ocultas = new Set(normalizaOcultas(info.evento.fotosOcultas));
    const sumidas = fotosDaListagem(anterior).filter(x => !presentes.has(x.f[0]) && !ocultas.has(x.f[0]));
    if (!sumidas.length) return;

    // Folga de subrequisições: o que a listagem não gastou do teto dela, menos
    // a leitura da foto anterior (já feita). Gasta em ordem de prioridade:
    // RESERVA (fila, gravação, ficha do teto, envio ao dono), depois as
    // conferências do lote, depois as cópias aos autores (2 cada).
    let folga = info.maxChamadas - (typeof nova.ch === 'number' ? nova.ch : info.maxChamadas) - 1;
    if (folga < 1) {
      noteDegraded('fotos sumidas sem conferência', `${slug} — ${sumidas.length} foto(s), sem folga de subrequisições nesta leitura`);
      return;
    }
    // ISO na fila: é por texto que o D1 acha o começo e o fim do período.
    const de = String(anterior.em);
    const ate = String(nova.em);
    const agoraIso = new Date().toISOString();
    const db = env.CONSENT_DB;

    // Entra na fila TUDO que sumiu (até o teto): a foto durável avança depois
    // desta passada e a diferença não se refaz. O que não couber no lote
    // desta passada é conferido nas seguintes (o cron de 5 em 5 minutos).
    if (sumidas.length > SUMIRAM_FILA_MAX) {
      noteDegraded('fotos sumidas: fila cheia', `${slug} — ${sumidas.length} sumiram de uma vez; só as primeiras ${SUMIRAM_FILA_MAX} entraram na fila de conferência`);
    }
    const insere = sumidas.slice(0, SUMIRAM_FILA_MAX).map(x => insereSumida(db, { slug, capitulo: info.capitulo, de, ate, rk: anterior.rk }, x));
    if (folga < RESERVA) {
      await db.batch(insere);
      noteDegraded('fotos sumidas sem conferência', `${slug} — ${sumidas.length} foto(s) na fila, sem folga de subrequisições para conferir agora`);
      return;
    }
    folga -= RESERVA;
    const porVez = Math.min(folga, SUMIRAM_CONFERIR_MAX);
    folga -= porVez;
    const res = await db.batch([
      ...insere,
      db.prepare(`SELECT ${COLUNAS_FILA} FROM galeria_sumidas_pendentes WHERE slug = ? AND capitulo = ? AND proxima <= ? ORDER BY tentativas, desde, foto_id LIMIT ?`)
        .bind(slug, info.capitulo, agoraIso, porVez),
      db.prepare('SELECT COUNT(*) AS n FROM galeria_sumidas_pendentes WHERE slug = ? AND capitulo = ?').bind(slug, info.capitulo),
    ]);
    const lote = /** @type {LinhaFila[]} */ ((res[insere.length].results || []));
    const total = Number((/** @type {any} */ ((res[insere.length + 1].results || [])[0] || {})).n) || 0;
    const { novas, removidas } = await processaLote(env, info, lote);
    const naoConferidas = Math.max(0, total - removidas);
    if (!novas.length && !naoConferidas) return;
    await avisa(env, info, novas, naoConferidas, de, ate, folga);
  } catch (e) {
    // Sem o objeto do erro e sem endereço no texto.
    noteDegraded('fotos sumidas: aviso não saiu', `${slug} — ${errMessage(e).replace(/[^\s@<>"']+@[^\s@<>"']+/g, '<e-mail>').slice(0, 120)}`);
  }
}

/**
 * O cron (de 5 em 5 minutos): confere mais um lote da fila de fotos sumidas.
 * É o que esvazia o que uma passada não coube (mais de SUMIRAM_CONFERIR_MAX
 * de uma vez) e o que o Drive deixou "indefinido", sem depender de a pasta
 * mudar de novo. Uma leitura da fila por execução; com fila vazia não gasta
 * mais nada. Um projeto/capítulo por vez, no máximo SUMIRAM_CONFERIR_MAX
 * consultas ao Drive (a conta do cron é a de uma invocação, 50).
 * @param {import('./tipos.js').Env} env
 * @param {Record<string, any>[]} eventos os projetos de hoje (projeto apagado: a fila dele é descartada)
 * @returns {Promise<number>} quantas fotos saíram da fila
 */
export async function retomaSumidas(env, eventos) {
  if (!env.CONSENT_DB) return 0;
  const db = env.CONSENT_DB;
  const agoraIso = new Date().toISOString();
  const grupo = await db.prepare(
    'SELECT slug, capitulo, MIN(de) AS de, MAX(ate) AS ate FROM galeria_sumidas_pendentes WHERE proxima <= ? GROUP BY slug, capitulo ORDER BY MIN(desde) LIMIT 1',
  ).bind(agoraIso).first();
  if (!grupo) return 0;
  const slug = String(grupo.slug);
  const capitulo = String(grupo.capitulo);
  const evento = eventos.find(e => e && e.slug === slug);
  if (!evento) {
    await db.prepare('DELETE FROM galeria_sumidas_pendentes WHERE slug = ?').bind(slug).run();
    return 0;
  }
  const info = { evento, capitulo };
  try {
    const res = await db.batch([
      db.prepare(`SELECT ${COLUNAS_FILA} FROM galeria_sumidas_pendentes WHERE slug = ? AND capitulo = ? AND proxima <= ? ORDER BY tentativas, desde, foto_id LIMIT ?`)
        .bind(slug, capitulo, agoraIso, SUMIRAM_CONFERIR_MAX),
      db.prepare('SELECT COUNT(*) AS n FROM galeria_sumidas_pendentes WHERE slug = ? AND capitulo = ?').bind(slug, capitulo),
    ]);
    const lote = /** @type {LinhaFila[]} */ (res[0].results || []);
    const total = Number((/** @type {any} */ ((res[1].results || [])[0] || {})).n) || 0;
    const { novas, removidas } = await processaLote(env, info, lote);
    // Só avisa o que acabou de ser confirmado como apagado: o "não conferidas"
    // já foi dito na passada que viu o sumiço, e repeti-lo a cada 5 minutos
    // seria spam.
    if (novas.length) await avisa(env, info, novas, Math.max(0, total - removidas), String(grupo.de || ''), String(grupo.ate || ''), 6);
    return removidas;
  } catch (e) {
    noteDegraded('fotos sumidas: fila não andou', `${slug} — ${errMessage(e).replace(/[^\s@<>"']+@[^\s@<>"']+/g, '<e-mail>').slice(0, 120)}`);
    return 0;
  }
}

/** Um envio que falha não derruba os outros nem a leitura da lista. @param {string} slug @param {() => Promise<unknown>} envia */
async function tenta(slug, envia) {
  try {
    await envia();
  } catch (e) {
    noteDegraded('aviso de fotos sumidas não saiu', `${slug} — ${errMessage(e).replace(/[^\s@<>"']+@[^\s@<>"']+/g, '<e-mail>').slice(0, 120)}`);
  }
}

/**
 * "Fotos apagadas recentemente" de um projeto (últimos 30 dias, a mais nova
 * primeiro). Poda as antigas na mesma ida ao banco.
 * @param {import('./tipos.js').Env} env
 * @param {string} slug
 * @returns {Promise<{ fotoId: string, nome: string, autor: string, capitulo: string, secao: string, captura: string, sumiuEm: string }[]>}
 */
export async function listaApagadas(env, slug) {
  if (!env.CONSENT_DB) return [];
  try {
    const db = env.CONSENT_DB;
    const corte = new Date(Date.now() - SUMIRAM_RETENCAO_DIAS * 86_400_000).toISOString();
    const [, lista] = await db.batch([
      db.prepare('DELETE FROM galeria_apagadas WHERE sumiu_em < ?').bind(corte),
      db.prepare('SELECT foto_id, nome, autor, capitulo, secao, captura, sumiu_em FROM galeria_apagadas WHERE slug = ? ORDER BY sumiu_em DESC, nome LIMIT 500').bind(slug),
    ]);
    return (lista.results || []).map((/** @type {any} */ r) => ({
      fotoId: String(r.foto_id), nome: String(r.nome), autor: String(r.autor), capitulo: String(r.capitulo),
      secao: String(r.secao), captura: String(r.captura), sumiuEm: String(r.sumiu_em),
    }));
  } catch (e) {
    noteDegraded('fotos apagadas: leitura falhou', `${slug} — ${errMessage(e).slice(0, 120)}`);
    return [];
  }
}

/** Apaga as linhas de um projeto (projeto apagado). @param {import('./tipos.js').Env} env @param {string} slug */
export async function apagaApagadasDoProjeto(env, slug) {
  if (!env.CONSENT_DB || !slug) return;
  try {
    await env.CONSENT_DB.batch([
      env.CONSENT_DB.prepare('DELETE FROM galeria_apagadas WHERE slug = ?').bind(slug),
      env.CONSENT_DB.prepare('DELETE FROM galeria_sumidas_pendentes WHERE slug = ?').bind(slug),
    ]);
  } catch (e) {
    console.error('galeria: apagar a lista de fotos apagadas falhou', e);
  }
}
