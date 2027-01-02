// Foto durável da última listagem do Drive (D1, tabela `galeria_snapshot`,
// migrations/0003). Uma linha por pasta; regravada só quando o conteúdo muda.
// Não é KV de propósito: a cota de escrita do KV é da conta toda (~1000/dia).
//
// Tudo é best-effort: sem o binding `CONSENT_DB`, ou com o D1 falhando, a
// galeria funciona como antes (lista do Drive guardada em memória/Cache API) —
// só perde a opção de "congelar" a lista. Nunca derruba a página.
//
// Custo de subrequisição (conta do plano gratuito, src/config.js): cada
// operação no D1 conta como uma. Ler = 1; gravar = 1; marcar como conferida = 1.

import { AUTOR_PADRAO, FOTO_ALBUM_MEM_S, GALERIA_SNAPSHOT_CONFERE_S, SUMIRAM_FILA_MAX } from './config.js';
import { ehPromessaDeOutroPedido, noteDegraded } from './degradacao.js';

/** @typedef {{ CONSENT_DB?: D1Database }} EnvSnapshot */

/**
 * SHA-256 (16 primeiros hex) do conteúdo da listagem SEM o instante da leitura:
 * duas leituras iguais do Drive dão o mesmo hash.
 * @param {object} dados
 */
export async function hashDaListagem(dados) {
  const texto = JSON.stringify({ ...dados, em: '' });
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @param {EnvSnapshot} env
 * @param {string} chave
 * @param {string} ctx
 * @returns {Promise<{ hash: string, em: string, dados: string } | null>} null = sem foto (ou de outro contexto)
 */
export async function lerSnapshot(env, chave, ctx) {
  if (!env.CONSENT_DB) return null;
  try {
    const r = await env.CONSENT_DB.prepare('SELECT ctx, hash, em, dados FROM galeria_snapshot WHERE chave = ?').bind(chave).first();
    if (!r || r.ctx !== ctx) return null;
    return { hash: String(r.hash), em: String(r.em), dados: String(r.dados) };
  } catch (e) {
    console.error('galeria: leitura da foto da lista falhou', e);
    return null;
  }
}

/** Só o hash — não traz o JSON (que pode passar de 500 KB) quando basta comparar. @param {EnvSnapshot} env @param {string} chave @param {string} ctx */
async function lerHash(env, chave, ctx) {
  if (!env.CONSENT_DB) return null;
  try {
    const r = await env.CONSENT_DB.prepare('SELECT ctx, hash FROM galeria_snapshot WHERE chave = ?').bind(chave).first();
    return r && r.ctx === ctx ? String(r.hash) : null;
  } catch (e) {
    console.error('galeria: leitura do hash da lista falhou', e);
    return null;
  }
}

// O D1 aceita linhas de até 2 MB; a lista de 6000 fotos fica em ~600 KB.
// Acima de 1,5 MB não grava (e avisa no log) em vez de falhar na hora.
const TETO_BYTES = 1_500_000;

/**
 * A listagem guardada na foto durável, com o `em` da última CONFERÊNCIA (a
 * coluna), não o da última mudança (o JSON): a lista que o Drive confirmou
 * agora há pouco não é "velha" só porque ninguém mexeu na pasta.
 * @template {{ em: string }} T
 * @param {T} dados o JSON da foto, já lido
 * @param {{ em: string }} foto a linha
 * @returns {T}
 */
export function comEmConferido(dados, foto) {
  const coluna = Date.parse(foto.em);
  return coluna > Date.parse(dados.em) ? { ...dados, em: new Date(coluna).toISOString() } : dados;
}

/**
 * Releitura sem mudança: marca a foto como conferida agora, no máximo uma vez
 * a cada GALERIA_SNAPSHOT_CONFERE_S (o WHERE não toca a linha recém-marcada).
 * @param {EnvSnapshot} env
 * @param {string} chave
 * @param {string} ctx
 * @param {string} em o instante da releitura
 */
async function marcaConferida(env, chave, ctx, em) {
  const t = Date.parse(em);
  if (!env.CONSENT_DB || !Number.isFinite(t)) return;
  const limite = new Date(t - GALERIA_SNAPSHOT_CONFERE_S * 1000).toISOString();
  await env.CONSENT_DB.prepare('UPDATE galeria_snapshot SET em = ? WHERE chave = ? AND ctx = ? AND em < ?')
    .bind(new Date(t).toISOString(), chave, ctx, limite).run();
}

/**
 * Grava a listagem como a foto da pasta. Sem `forcar`, só grava se o conteúdo
 * mudou (1 leitura do hash; 1 escrita só quando mudou). Com `forcar` (o dono
 * tocou em "Atualizar agora") o "em" anda sempre, mas o JSON só é regravado
 * quando o conteúdo mudou (#268).
 * @param {EnvSnapshot} env
 * @param {string} chave
 * @param {string} ctx
 * @param {{ em: string }} dados
 * @param {{ forcar?: boolean, slug?: string, antes?: string | null, aoMudar?: (anterior: unknown) => Promise<void> }} [opts] `antes`: o hash que o chamador JÁ leu do D1 (null = não havia linha; ausente = ler aqui) — poupa uma subrequisição; `slug`: o projeto dono
 *   (apagar o projeto apaga a linha); `aoMudar`: chamado com a listagem ANTERIOR quando o conteúdo mudou e havia uma
 *   (é daqui que sai a detecção de fotos sumidas). Nunca lança e roda antes da gravação.
 * @returns {Promise<boolean>} true se gravou
 */
export async function gravaSnapshot(env, chave, ctx, dados, { forcar = false, slug = '', antes: antesLido, aoMudar } = {}) {
  if (!env.CONSENT_DB) return false;
  try {
    const hash = await hashDaListagem(dados);
    const antes = antesLido !== undefined ? antesLido : await lerHash(env, chave, ctx);
    if (antes === hash && !forcar) { await marcaConferida(env, chave, ctx, dados.em); return false; }
    if (antes === hash) {
      // "Atualizar agora" sem mudança (#268): o conteúdo já está lá, igual. Só
      // o instante anda (a coluna `em`, que comEmConferido já prefere ao JSON) —
      // regravar ~600 KB de JSON para trocar uma data era peso à toa no D1.
      await env.CONSENT_DB.prepare('UPDATE galeria_snapshot SET em = ?, slug = ? WHERE chave = ? AND ctx = ?')
        .bind(dados.em, slug, chave, ctx).run();
      return true;
    }
    /** @type {any} */
    let gravar = dados;
    const cortada = /** @type {any} */ (dados).truncada === true && Array.isArray(/** @type {any} */ (dados).secoes);
    if ((aoMudar || cortada) && antes !== null) {
      const foto = await lerSnapshot(env, chave, ctx);
      if (foto) {
        try {
          const anterior = JSON.parse(foto.dados);
          if (cortada) gravar = comAsCortadas(gravar, anterior);
          if (aoMudar) await aoMudar(anterior);
        } catch (e) { console.error('galeria: comparação com a foto anterior falhou', e); }
      }
    }
    const json = JSON.stringify(gravar);
    if (json.length > TETO_BYTES) {
      console.error('galeria: lista grande demais para a foto durável', chave, json.length);
      return false;
    }
    await env.CONSENT_DB.prepare(
      'INSERT INTO galeria_snapshot (chave, slug, ctx, hash, em, dados) VALUES (?, ?, ?, ?, ?, ?) '
      + 'ON CONFLICT(chave) DO UPDATE SET slug = excluded.slug, ctx = excluded.ctx, hash = excluded.hash, em = excluded.em, dados = excluded.dados',
    ).bind(chave, slug, ctx, hash, dados.em, json).run();
    return true;
  } catch (e) {
    console.error('galeria: gravação da foto da lista falhou', e);
    return false;
  }
}

// Pasta que saiu do álbum: a linha não é apagada, só deixa de ser do projeto
// (`~slug`; slug de projeto nunca tem "~"). Se a pasta volta, volta junto, sem
// reler o Drive.
const FORA = '~';

/** AAAAMMDDHHMMSS → "AAAA-MM-DD HH:MM:SS" ('' sem data). @param {number | undefined} n */
function capturaLegivel(n) {
  const t = String(n || '');
  return /^\d{14}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)} ${t.slice(8, 10)}:${t.slice(10, 12)}:${t.slice(12, 14)}` : '';
}

/**
 * Lista cortada por cima de uma completa: o que ficou de fora segue guardado em
 * `faltam` (a página não mostra). Assim não dá 404 em /f/ e, quando a lista
 * completa voltar, o que foi apagado nesse meio ainda entra na fila de sumidas.
 * @param {any} nova
 * @param {any} anterior
 */
function comAsCortadas(nova, anterior) {
  const base = anterior.truncada ? anterior.faltam || []
    : (anterior.secoes || []).map((/** @type {any} */ s) => ({ ...s, aut: anterior.aut }));
  const presentes = new Set(fotosDaListagem(nova).map(x => x.f[0]));
  const faltam = base.map((/** @type {any} */ s) => ({ ...s, fotos: s.fotos.filter((/** @type {any} */ f) => !presentes.has(f[0])) }))
    .filter((/** @type {any} */ s) => s.fotos.length);
  return faltam.length ? { ...nova, faltam, rk: { ...anterior.rk, ...nova.rk } } : nova;
}

/**
 * Os arquivos de uma listagem guardada, com a seção e o autor de cada um.
 * @param {any} d
 * @returns {{ f: any, secao: string, autor: string }[]}
 */
export function fotosDaListagem(d) {
  const out = [];
  for (const s of (d && Array.isArray(d.secoes) ? [...d.secoes, ...(d.faltam || [])] : [])) {
    for (const f of s.fotos) out.push({ f, secao: String(s.nome || ''), autor: (s.aut || d.aut || [])[f[5] || 0] || AUTOR_PADRAO });
  }
  return out;
}

/**
 * A entrada de uma foto na fila de sumidas (sumiram.js confere no Drive).
 * @param {D1Database} db
 * @param {{ slug: string, capitulo: string, de: string, ate: string, rk?: Record<string, string> }} q
 * @param {{ f: any, secao: string, autor: string }} x
 */
export function insereSumida(db, q, x) {
  return db.prepare(
    'INSERT OR IGNORE INTO galeria_sumidas_pendentes (slug, foto_id, nome, autor, capitulo, secao, captura, rk, de, ate, desde) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(q.slug, x.f[0], x.f[3], x.autor, q.capitulo, x.secao, capturaLegivel(x.f[6]),
    (q.rk && q.rk[x.f[0]]) || '', q.de, q.ate, new Date().toISOString());
}

/**
 * Acerta quais linhas guardadas valem para o projeto: as de `vivas` (ids de
 * pasta) ficam, as outras saem, e as fotos delas entram antes na fila de
 * sumidas (no mesmo lote: ou as duas coisas, ou nenhuma). Só chamar com uma
 * lista de pastas em que se possa confiar — nunca vazia nem truncada.
 * @param {EnvSnapshot} env
 * @param {string} slug
 * @param {string[]} vivas
 * @param {{ enfileira?: boolean }} [o] `enfileira: false`: nenhum arquivo saiu do lugar
 */
export async function acertaPastasDoProjeto(env, slug, vivas, { enfileira = true } = {}) {
  const db = env.CONSENT_DB;
  if (!db || !slug || !vivas.length) return;
  try {
    const fora = FORA + slug;
    const viva = new Set(vivas);
    const r = await db.prepare('SELECT chave, slug FROM galeria_snapshot WHERE slug IN (?, ?)').bind(slug, fora).all();
    const linhas = /** @type {{ chave: string, slug: string }[]} */ (r.results || []);
    const sair = linhas.filter(l => l.slug === slug && !viva.has(l.chave));
    const voltar = linhas.filter(l => l.slug === fora && viva.has(l.chave));
    if (!sair.length && !voltar.length) return;
    const muda = (/** @type {string} */ chave, /** @type {string} */ de, /** @type {string} */ para) =>
      db.prepare('UPDATE galeria_snapshot SET slug = ? WHERE chave = ? AND slug = ?').bind(para, chave, de);
    const lote = [...sair.map(l => muda(l.chave, slug, fora)), ...voltar.map(l => muda(l.chave, fora, slug))];
    if (enfileira && sair.length) {
      const d = await db.prepare("SELECT chave, em, dados FROM galeria_snapshot WHERE slug IN (?, ?) AND chave NOT LIKE 'c:%'").bind(slug, fora).all();
      const todas = /** @type {{ chave: string, em: string, dados: string }[]} */ (d.results || []).map(l => ({ ...l, d: JSON.parse(l.dados) }));
      // Foto que continua em outra pasta do álbum não sumiu.
      const presentes = new Set(todas.filter(l => viva.has(l.chave)).flatMap(l => fotosDaListagem(l.d).map(x => x.f[0])));
      const saindo = new Set(sair.map(l => l.chave));
      const ate = new Date().toISOString();
      const sumidas = todas.filter(l => saindo.has(l.chave)).flatMap(l => fotosDaListagem(l.d)
        .filter(x => !presentes.has(x.f[0]))
        .map(x => insereSumida(db, { slug, capitulo: '', de: l.em, ate, rk: l.d.rk }, x)));
      if (sumidas.length > SUMIRAM_FILA_MAX) {
        noteDegraded('fotos sumidas: fila cheia', `${slug} — ${sumidas.length} saíram de uma vez; só as primeiras ${SUMIRAM_FILA_MAX} entraram na fila de conferência`);
      }
      lote.unshift(...sumidas.slice(0, SUMIRAM_FILA_MAX));
    }
    await db.batch(lote);
    idsDoAlbumMem.delete(slug);
  } catch (e) {
    console.error('galeria: acerto das pastas do projeto falhou', e);
  }
}

/** Apaga as fotos de todas as pastas de um projeto (projeto apagado). @param {EnvSnapshot} env @param {string} slug */
export async function apagaSnapshotsDoProjeto(env, slug) {
  if (!env.CONSENT_DB || !slug) return;
  try {
    await env.CONSENT_DB.prepare('DELETE FROM galeria_snapshot WHERE slug IN (?, ?)').bind(slug, FORA + slug).run();
  } catch (e) {
    console.error('galeria: apagar a foto da lista falhou', e);
  }
}

/**
 * Quais galerias a foto durável (D1) mostra VAZIAS: a linha da pasta tem
 * `total` 0 e não foi cortada pelo teto de chamadas. Uma consulta só, sem ir
 * ao Drive: serve para tirar dos sitemaps a galeria que a página já marca
 * `noindex` (o sitemap dela daria 404). Sem D1, sem linha ou com falha, devolve
 * vazio (a galeria segue listada, como antes). Até 90 pastas por consulta.
 * @param {EnvSnapshot} env
 * @param {{ slug: string, pasta: string }[]} galerias o slug e o id da pasta raiz do Drive
 * @returns {Promise<Set<string>>} os slugs das galerias vazias
 */
export async function galeriasVaziasNoSnapshot(env, galerias) {
  /** @type {Set<string>} */
  const vazias = new Set();
  const alvo = galerias.slice(0, 90);
  if (!env.CONSENT_DB || !alvo.length) return vazias;
  try {
    const { results } = await env.CONSENT_DB.prepare(
      `SELECT chave, slug FROM galeria_snapshot WHERE chave IN (${alvo.map(() => '?').join(',')}) `
      + "AND json_extract(dados, '$.total') = 0 AND json_extract(dados, '$.truncada') = 0",
    ).bind(...alvo.map(g => g.pasta)).all();
    for (const r of results || []) {
      const g = alvo.find(x => x.pasta === r.chave && x.slug === r.slug);
      if (g) vazias.add(g.slug);
    }
  } catch (e) {
    console.error('galeria: leitura das galerias vazias falhou', e);
  }
  return vazias;
}

/** Fotos já confirmadas no álbum, por isolate: `slug/id` → vale até (ms). */
const noAlbumMem = new Map();
const NO_ALBUM_MEM_MAX = 4000;

/**
 * Os ids de cada álbum, por isolate (01/12/2026): UMA consulta por álbum a
 * cada FOTO_ALBUM_MEM_S, em vez de uma por miniatura. No ensaio de carga com
 * os 25 capítulos já lidos (cada um uma linha grande no D1), a consulta por
 * foto varria todas as linhas a cada pedido, e o D1, um banco só, fazia fila:
 * a mediana das miniaturas foi de ~195 ms (frio) a ~706 ms (quente).
 * @type {Map<string, { ate: number, ids: Set<string> }>}
 */
const idsDoAlbumMem = new Map();
/** @type {Map<string, Promise<Set<string> | null>>} */
const idsEmVoo = new Map();
const IDS_ALBUM_MAX = 20;
/** Maior que isto (soma dos JSON do álbum), não guarda: segue por foto. */
const IDS_ALBUM_MAX_BYTES = 16 * 1024 * 1024;
const ID_NO_JSON = /"([A-Za-z0-9_-]{10,200})"/g;

/** Esquece a memória do isolate (testes). */
export function limpaMemoDoAlbum() { noAlbumMem.clear(); idsDoAlbumMem.clear(); idsEmVoo.clear(); }

/**
 * Põe uma leitura "em voo" para o álbum (testes): é como o teste imita a
 * promessa de um pedido que já acabou, que o Workers rejeita em quem a espera.
 * @param {string} slug
 * @param {Promise<Set<string> | null>} p
 */
export function semeiaVooDoAlbum(slug, p) { idsEmVoo.set(slug, p); }

/**
 * Os ids (todo texto entre aspas com cara de id do Drive) da listagem durável
 * do álbum, ou null (sem linhas, grande demais ou D1 fora). É o mesmo teste
 * da consulta por foto (`instr(dados, '"<id>"')`), feito na memória.
 * @param {EnvSnapshot} env
 * @param {string} slug
 * @returns {Promise<Set<string> | null>}
 */
export function idsDoAlbum(env, slug) {
  const mem = idsDoAlbumMem.get(slug);
  if (mem && mem.ate > Date.now()) return Promise.resolve(mem.ids);
  const voo = idsEmVoo.get(slug);
  // A leitura em voo pode ser de um pedido que já acabou (uma miniatura
  // cancelada no meio, por exemplo): o Workers rejeita essa promessa em quem a
  // espera, e ela nunca mais resolve. Sem isto, o isolate ficava com ela
  // guardada e TODA foto do álbum saía 503 dali em diante (lançamento do
  // Entre Nós, 08/12/2026). Relê no próprio pedido, como `voos` em src/drive.js.
  if (voo) return voo.catch(e => {
    if (!ehPromessaDeOutroPedido(e)) throw e;
    if (idsEmVoo.get(slug) === voo) idsEmVoo.delete(slug);
    return idsDoAlbum(env, slug);
  });
  /** @type {Promise<Set<string> | null>} */
  const p = (async () => {
    try {
      const r = await /** @type {any} */ (env.CONSENT_DB).prepare("SELECT dados FROM galeria_snapshot WHERE slug = ? AND chave NOT LIKE 'c:%'").bind(slug).all();
      const linhas = r && Array.isArray(r.results) ? r.results : [];
      if (!linhas.length) return null;
      let bytes = 0;
      /** @type {Set<string>} */
      const ids = new Set();
      for (const l of linhas) {
        const d = typeof l.dados === 'string' ? l.dados : '';
        bytes += d.length;
        if (bytes > IDS_ALBUM_MAX_BYTES) return null;
        for (const m of d.matchAll(ID_NO_JSON)) ids.add(m[1]);
      }
      if (idsDoAlbumMem.size >= IDS_ALBUM_MAX) idsDoAlbumMem.clear();
      idsDoAlbumMem.set(slug, { ate: Date.now() + FOTO_ALBUM_MEM_S * 1000, ids });
      return ids;
    } catch (e) {
      console.error('galeria: leitura dos ids do álbum falhou', e);
      return null;
    }
  })().finally(() => { if (idsEmVoo.get(slug) === p) idsEmVoo.delete(slug); });
  idsEmVoo.set(slug, p);
  return p;
}

/**
 * A foto está na listagem durável do álbum? (v5.2.6; a rota /f/ pergunta antes
 * de servir.) Uma consulta pela coluna `slug` (indexada) que procura o id,
 * entre aspas, no JSON de cada pasta do projeto: não chama o Drive, não traz o
 * JSON (volta só um 0/1 por pasta) e uma pasta é uma linha. As linhas de
 * capítulos (`c:…`) guardam só a lista de pastas, não fotos.
 *
 * `true` = está; `false` = o projeto TEM foto durável e a foto não está nela
 * (apagada ou movida no Drive); `null` = não dá para dizer (sem D1, sem foto
 * durável do projeto ainda, ou D1 falhou): quem chama NÃO bloqueia. Falhar
 * aberto só nesses casos é de propósito: sem a lista não há como saber, e
 * derrubar a galeria inteira por isso seria pior que servir uma foto apagada
 * até a próxima leitura.
 * Só o "está" é lembrado (FOTO_ALBUM_MEM_S): foto nova que entrou no Drive e
 * ainda não foi lida volta a ser consultada a cada pedido, então aparece assim
 * que a lista for relida.
 * @param {EnvSnapshot} env
 * @param {string} slug
 * @param {string} id
 * @returns {Promise<boolean | null>}
 */
export async function fotoNoSnapshot(env, slug, id) {
  if (!env.CONSENT_DB || !slug || !id) return null;
  const k = `${slug}/${id}`;
  const ate = noAlbumMem.get(k);
  if (ate && ate > Date.now()) return true;
  // O caso comum: o id está no conjunto do álbum (uma consulta por minuto).
  // Fora dele (foto que acabou de entrar ou que saiu), a consulta exata,
  // como antes: a nova aparece assim que a lista é relida, e a apagada some.
  // O conjunto é só um atalho: se falhar por qualquer motivo, a consulta
  // exata abaixo decide (nunca um 503 na foto por causa dele).
  /** @type {Set<string> | null} */
  let ids = null;
  try { ids = await idsDoAlbum(env, slug); } catch (e) { console.error('galeria: ids do álbum indisponíveis; segue pela consulta exata', e); }
  if (ids && ids.has(id)) return true;
  try {
    const r = await env.CONSENT_DB.prepare("SELECT instr(dados, ?) > 0 AS tem FROM galeria_snapshot WHERE slug = ? AND chave NOT LIKE 'c:%'")
      .bind(`"${id}"`, slug).all();
    const linhas = r && Array.isArray(r.results) ? r.results : [];
    if (!linhas.length) {
      // Todas as pastas com lista saíram do álbum (pasta trocada): o que
      // estava nelas não sai; o resto ainda não foi lido.
      const saiu = await env.CONSENT_DB.prepare("SELECT 1 AS um FROM galeria_snapshot WHERE slug = ? AND chave NOT LIKE 'c:%' AND instr(dados, ?) > 0 LIMIT 1")
        .bind(FORA + slug, `"${id}"`).first();
      return saiu ? false : null;
    }
    if (!linhas.some(l => Number(l.tem) === 1)) return false;
    if (noAlbumMem.size >= NO_ALBUM_MEM_MAX) noAlbumMem.clear();
    noAlbumMem.set(k, Date.now() + FOTO_ALBUM_MEM_S * 1000);
    return true;
  } catch (e) {
    console.error('galeria: conferência da foto na lista durável falhou', e);
    return null;
  }
}

/**
 * As pastas do projeto cuja listagem durável tem este arquivo (a foto, ou o
 * vídeo de um Live Photo). Serve ao link antigo de download, sem capítulo
 * (#266): diz em que capítulo a foto está sem ir ao Drive, que custaria uma
 * leitura por capítulo. Sem D1, sem linha ou com falha: lista vazia.
 * @param {EnvSnapshot} env
 * @param {string} slug
 * @param {string} id
 * @returns {Promise<string[]>}
 */
export async function pastasComArquivo(env, slug, id) {
  if (!env.CONSENT_DB || !slug || !id) return [];
  try {
    const r = await env.CONSENT_DB.prepare("SELECT chave FROM galeria_snapshot WHERE slug = ? AND chave NOT LIKE 'c:%' AND instr(dados, ?) > 0 LIMIT 10")
      .bind(slug, `"${id}"`).all();
    return (r && Array.isArray(r.results) ? r.results : []).map(l => String(l.chave));
  } catch (e) {
    console.error('galeria: procura do arquivo na lista durável falhou', e);
    return [];
  }
}
