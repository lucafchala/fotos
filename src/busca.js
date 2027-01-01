// Busca nas fotos (v3.7): por TEXTO que aparece na foto (número da camisa,
// faixa, placa) e por COISAS e cenas (palco, bolo, violão), mais a MODERAÇÃO
// automática. Tudo vem da Amazon Rekognition, uma vez por foto, no indexador
// (scripts/rosto-indexa.mjs, GitHub Actions): DetectText, DetectLabels e
// DetectModerationLabels. O resultado chega ao site pelo POST
// /api/busca/indexar (com o token do indexador) e fica na tabela `busca_foto`
// do D1. A busca em si (GET /api/busca) é só uma consulta ao D1: não chama a
// Amazon e não custa nada por visita.
//
// O que é guardado por foto: as palavras lidas (normalizadas), as "coisas" (em
// português e em inglês, normalizadas) e os rótulos de moderação. Nenhum rosto,
// nenhuma imagem, nenhum dado de visitante. Ver docs/ROSTO.md e o RIPD.

import { BUSCA_MAX_RESULTADOS, BUSCA_TEXTO_CONFIANCA_MIN, BUSCA_COISA_CONFIANCA_MIN, BUSCA_MODERACAO_CONFIANCA_MIN, BUSCA_MODERACAO_ESCONDE, BUSCA_LEITURAS_PROJETO } from './config.js';

const ID_RE = /^[A-Za-z0-9_-]{10,200}$/;
const CAP_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

/**
 * Minúsculo, sem acento, só letras e números separados por um espaço.
 * @param {unknown} t
 */
export function normaliza(t) {
  return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

// "Coisas" que a Rekognition devolve em inglês, com o nome que a turma
// procuraria. Fica a palavra em inglês também (quem buscar "stage" acha).
// Lista pensada para eventos de escola; o que não está aqui entra só em inglês.
/** @type {Readonly<Record<string, string>>} */
export const ROTULOS_PT = Object.freeze({
  'Stage': 'palco', 'Concert': 'show', 'Crowd': 'plateia multidao', 'Audience': 'plateia', 'Dance Pose': 'danca', 'Dancing': 'danca',
  'Guitar': 'violao guitarra', 'Bass Guitar': 'baixo', 'Electric Guitar': 'guitarra', 'Drum': 'bateria tambor', 'Microphone': 'microfone',
  'Musical Instrument': 'instrumento', 'Music': 'musica', 'Singing': 'cantando', 'Musician': 'musico banda', 'Piano': 'piano', 'Keyboard': 'teclado',
  'Cake': 'bolo comida', 'Birthday Cake': 'bolo aniversario comida', 'Food': 'comida', 'Dessert': 'doce sobremesa comida', 'Candy': 'doce bala comida', 'Popcorn': 'pipoca comida',
  'Corn': 'milho comida', 'Beverage': 'bebida', 'Pizza': 'pizza comida', 'Ice Cream': 'sorvete comida', 'Bonfire': 'fogueira', 'Fire': 'fogo fogueira',
  'Ball': 'bola jogo', 'Soccer Ball': 'bola futebol jogo', 'Football': 'futebol bola jogo', 'Soccer': 'futebol jogo', 'Basketball': 'basquete jogo', 'Volleyball': 'volei jogo',
  'Sport': 'esporte jogo', 'Game': 'jogo', 'Board Game': 'jogo tabuleiro', 'Meal': 'comida refeicao', 'Snack': 'lanche comida', 'Fruit': 'fruta comida', 'Lunch': 'almoco comida', 'Dinner': 'jantar comida', 'Bread': 'pao comida', 'Sandwich': 'lanche sanduiche comida', 'Team': 'time', 'Field': 'campo', 'Stadium': 'estadio', 'Running': 'correndo', 'Trophy': 'trofeu', 'Medal': 'medalha',
  'Costume': 'fantasia', 'Clown': 'palhaco', 'Mask': 'mascara', 'Hat': 'chapeu', 'Sun Hat': 'chapeu', 'Cowboy Hat': 'chapeu', 'Wig': 'peruca',
  'Dress': 'vestido', 'Suit': 'terno', 'Tie': 'gravata', 'Formal Wear': 'traje gala', 'Gown': 'vestido longo', 'Uniform': 'uniforme',
  'Jersey': 'camisa camiseta', 'Shirt': 'camisa', 'T-Shirt': 'camiseta', 'Glasses': 'oculos', 'Sunglasses': 'oculos escuros',
  'Flag': 'bandeira', 'Banner': 'faixa', 'Balloon': 'balao bexiga', 'Confetti': 'confete', 'Decoration': 'decoracao', 'Lantern': 'lanterna balao',
  'Flower': 'flor', 'Flower Bouquet': 'buque flores', 'Tree': 'arvore', 'Plant': 'planta', 'Grass': 'grama', 'Beach': 'praia', 'Pool': 'piscina',
  'Swimming Pool': 'piscina', 'Sky': 'ceu', 'Night': 'noite', 'Sunset': 'por do sol', 'Light': 'luz', 'Spotlight': 'holofote luz', 'Fireworks': 'fogos',
  'Classroom': 'sala de aula', 'School': 'escola', 'Graduation': 'formatura', 'Diploma': 'diploma', 'Book': 'livro', 'Blackboard': 'lousa quadro',
  'Laughing': 'rindo', 'Smile': 'sorriso', 'Hug': 'abraco', 'Selfie': 'selfie', 'Group Photo': 'foto em grupo', 'Party': 'festa', 'Celebration': 'festa',
  'Theater': 'teatro', 'Performer': 'apresentacao artista', 'Film': 'filme', 'Camera': 'camera', 'Video Camera': 'filmadora', 'Projector': 'projetor',
  'Screen': 'tela', 'Car': 'carro', 'Bus': 'onibus', 'Bicycle': 'bicicleta', 'Dog': 'cachorro', 'Cat': 'gato', 'Animal': 'animal', 'Bird': 'passaro',
  'Gym': 'ginasio', 'Court': 'quadra', 'Indoors': 'dentro', 'Outdoors': 'ao ar livre', 'Night Life': 'balada', 'Accessories': 'acessorios',
});

// Rótulos que estão em quase toda foto de gente: não ajudam a achar nada.
const ROTULOS_IGNORADOS = new Set(['person', 'people', 'human', 'adult', 'male', 'female', 'man', 'woman', 'boy', 'girl', 'child', 'teen',
  'face', 'head', 'body part', 'finger', 'hand', 'arm', 'portrait', 'photography', 'clothing', 'apparel', 'happy', 'blonde', 'hair']);

/**
 * O que guardar de uma foto, a partir das três respostas da Rekognition.
 * @param {{ texto?: any, rotulos?: any, moderacao?: any }} r
 * @returns {{ texto: string, coisas: string, moderacao: string }}
 */
export function descreveFoto({ texto, rotulos, moderacao } = {}) {
  /** @type {Set<string>} */
  const palavras = new Set();
  for (const d of (texto && Array.isArray(texto.TextDetections) ? texto.TextDetections : [])) {
    if (!d || d.Type !== 'WORD' || !(Number(d.Confidence) >= BUSCA_TEXTO_CONFIANCA_MIN)) continue;
    for (const p of normaliza(d.DetectedText).split(' ')) if (p && p.length <= 30) palavras.add(p);
    if (palavras.size >= 80) break;
  }
  /** @type {Set<string>} */
  const coisas = new Set();
  for (const l of (rotulos && Array.isArray(rotulos.Labels) ? rotulos.Labels : [])) {
    if (!l || typeof l.Name !== 'string' || !(Number(l.Confidence) >= BUSCA_COISA_CONFIANCA_MIN)) continue;
    const en = normaliza(l.Name);
    if (!en || ROTULOS_IGNORADOS.has(en)) continue;
    coisas.add(en);
    const pt = ROTULOS_PT[l.Name];
    if (pt) for (const p of normaliza(pt).split(' ')) if (p) coisas.add(p);
    if (coisas.size >= 80) break;
  }
  /** @type {Set<string>} */
  const mod = new Set();
  for (const m of (moderacao && Array.isArray(moderacao.ModerationLabels) ? moderacao.ModerationLabels : [])) {
    if (!m || typeof m.Name !== 'string' || !(Number(m.Confidence) >= BUSCA_MODERACAO_CONFIANCA_MIN)) continue;
    // A categoria de cima (ParentName vazio = já é a de cima) é o que decide.
    const topo = typeof m.ParentName === 'string' && m.ParentName ? m.ParentName : m.Name;
    if (BUSCA_MODERACAO_ESCONDE.includes(topo)) mod.add(m.Name.slice(0, 60));
  }
  return { texto: [...palavras].join(' '), coisas: [...coisas].join(' '), moderacao: [...mod].join(', ') };
}

/**
 * Campo `buscaLeituras` de um projeto: as leituras que ele pede ao indexador
 * ('texto' e/ou 'coisas'). Ausente ou não-array vira undefined (o projeto segue
 * a variável global, como antes; é o caso de todo projeto antigo). Valor
 * desconhecido ou repetido é descartado; a ordem é a de BUSCA_LEITURAS_PROJETO.
 * Array vazio vale: nenhuma leitura própria (a moderação segue global).
 * @param {unknown} v
 * @returns {('texto'|'coisas')[] | undefined}
 */
export function normalizaBuscaLeituras(v) {
  if (!Array.isArray(v)) return undefined;
  return /** @type {('texto'|'coisas')[]} */ (BUSCA_LEITURAS_PROJETO.filter(l => v.includes(l)));
}

/**
 * Os termos de uma busca: até 5 palavras normalizadas (uma palavra pode ser
 * um número de camisa, "7").
 * @param {unknown} q
 */
export function termosDaBusca(q) {
  return [...new Set(normaliza(String(q || '').slice(0, 120)).split(' ').filter(Boolean))].slice(0, 5);
}

/**
 * Um item enviado pelo indexador, conferido (vem de fora do Worker).
 * @param {any} it
 * @returns {{ foto: string, cap: string, autor: string, texto: string, coisas: string, moderacao: string } | null}
 */
export function itemDaBusca(it) {
  if (!it || typeof it !== 'object') return null;
  if (typeof it.foto !== 'string' || !ID_RE.test(it.foto)) return null;
  const cap = typeof it.cap === 'string' && (it.cap === '' || CAP_RE.test(it.cap)) ? it.cap : null;
  if (cap === null) return null;
  const limpo = (/** @type {unknown} */ v, /** @type {number} */ max) => normaliza(v).slice(0, max);
  const moderacao = typeof it.moderacao === 'string' ? it.moderacao.replace(/[^\p{L}\p{N} ,&/-]/gu, '').slice(0, 300) : '';
  const autor = typeof it.autor === 'string' ? it.autor.replace(/\p{Cc}/gu, '').trim().slice(0, 80) : '';
  return { foto: it.foto, cap, autor, texto: limpo(it.texto, 1500), coisas: limpo(it.coisas, 1500), moderacao };
}

/**
 * Apaga a busca de um projeto inteiro (o projeto foi apagado).
 * @param {{ CONSENT_DB?: D1Database }} env
 * @param {string} slug
 */
export async function apagaBuscaDoProjeto(env, slug) {
  if (!env.CONSENT_DB) return;
  try { await env.CONSENT_DB.prepare('DELETE FROM busca_foto WHERE slug = ?').bind(slug).run(); } catch (e) { console.error('busca: não apagou o projeto', e); }
}

/**
 * As fotos do álbum com TODOS os termos (no texto ou nas coisas), sem as
 * ocultas. Uma consulta ao D1, com palavra inteira (" 10 " não acha "100").
 *
 * `instr`, não `LIKE` (v5.2.4): o D1 recusa um padrão de LIKE com mais de 50
 * bytes, e `% termo %` passava disso a partir de 47 letras. Um visitante que
 * digitasse uma palavra longa recebia 503 e marcava a busca como degradada no
 * /api/healthz. O resultado é o mesmo: os termos e as colunas já chegam
 * normalizados (só a-z, 0-9 e espaço), então não há caixa nem curinga para o
 * LIKE tratar. Ver tests/workers/busca-like.workers.test.js.
 * @param {D1Database} db
 * @param {string} slug
 * @param {string[]} termos
 * @param {Set<string>} ocultas
 * @returns {Promise<{ cap: string, id: string }[]>}
 */
export async function buscaNasFotos(db, slug, termos, ocultas) {
  if (!termos.length) return [];
  const cond = termos.map(() => "instr(' ' || texto || ' ' || coisas || ' ', ?) > 0").join(' AND ');
  const r = await db.prepare(`SELECT foto, cap FROM busca_foto WHERE slug = ? AND ${cond} LIMIT ?`)
    .bind(slug, ...termos.map(t => ` ${t} `), BUSCA_MAX_RESULTADOS + ocultas.size)
    .all();
  /** @type {{ cap: string, id: string }[]} */
  const out = [];
  for (const row of /** @type {any[]} */ (r.results || [])) {
    if (ocultas.has(row.foto)) continue;
    out.push({ cap: String(row.cap || ''), id: String(row.foto) });
    if (out.length >= BUSCA_MAX_RESULTADOS) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// O estado do indexador (v3.8.8)
// ---------------------------------------------------------------------------
// O indexador (scripts/rosto-indexa.mjs, GitHub Actions) precisa lembrar, de
// uma execução para a outra, quais fotos já processou: as que têm rosto a
// Rekognition lista, mas as SEM rosto não ficam em lugar nenhum, e sem essa
// memória cada execução (a cada 10 min) pagaria de novo por elas.
//
// Até a 3.8.7 essa memória era um arquivo no cache do GitHub Actions. O
// repositório é público, e um cache do Actions pode ser restaurado pelo
// workflow de um pull request vindo de um fork: o arquivo tinha o ID de toda
// foto do álbum, inclusive antes do lançamento. Agora mora aqui, no KV
// (`rosto-estado:<slug>`), e só entra e sai com o token do indexador
// (GET e POST /api/busca/estado).
//
// Sem estado guardado (a primeira execução depois desta versão, ou a chave
// perdida), a resposta é montada do que o D1 já sabe: toda foto com linha em
// `busca_foto` passou pelo indexador. Assim a troca não reprocessa o álbum.
const ESTADO_MAX_ITENS = 20000;
const VISTA_RE = /^(?:[a-z0-9][a-z0-9-]{0,80})?:[A-Za-z0-9_-]{10,200}$/;
const QUALIDADE_RE = /^[A-Z]{2,12}$/;
const AUSENTE_RE = /^[A-Za-z0-9_-]{10,200}@\d{4}-\d{2}-\d{2}$/;
const TENTATIVA_RE = /^[A-Za-z0-9_-]{10,200}@[1-9]$/;

/** @param {string} slug */
const chaveDoEstado = slug => `rosto-estado:${slug}`;

/**
 * @typedef {{ vistas: string[], descritas: string[], qualidade: string, geracao: number, limpar: boolean, dia: string, noDia: number, quentes: string[], quentesLarguras: string, ausentes: string[], movidas: string[], progresso: Progresso | null, tentativas?: string[] }} EstadoDoIndexador
 *   `tentativas` (só quando há): `id@n`, fotos com uma leitura recusada n vezes.
 *   `progresso`: quantas fotos do álbum a leitura dos rostos ainda
 *   deve (`pendentes`) de `total`, contado pelo indexador no fim da última
 *   execução que mexeu nisso; `em` é quando foi contado. Só o painel lê;
 *   `quentes`: fotos cujas miniaturas já estão no R2 (v3.8.11);
 *   `quentesLarguras`: as AQUECE_LARGURAS com que elas foram aquecidas (v3.9.3);
 *   `dia`/`noDia`: quantas fotos o indexador já processou no dia (UTC), para o
 *   teto ROSTO_FOTOS_POR_DIA;
 *   `geracao`: o último pedido do dono para refazer o índice que o
 *   indexador já atendeu; `limpar`: indexou rostos e ainda não limpou os de quem saiu
 *   (v3.8.9, ver src/rosto.js);
 *   `ausentes` (v6.0.0): `<id>@<AAAA-MM-DD>`, as fotos já processadas que
 *   sumiram do álbum sem ser ocultadas, e o dia em que sumiram. Os rostos
 *   ficam no índice até ROSTO_AUSENTE_DIAS; as buscas já não as mostram;
 *   `movidas` (v6.0.0): `<capítulo>:<id>`, as fotos que hoje estão num
 *   capítulo diferente daquele com que foram indexadas (pasta renomeada, foto
 *   movida). Nada é refeito: as buscas corrigem o capítulo.
 */

/** @param {unknown} v */
const inteiro = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 1e9) : 0);

/**
 * @typedef {{ total: number, pendentes: number, em: string, semRosto?: boolean, maxDia?: number }} Progresso
 */

/**
 * O progresso da leitura dos rostos. `pendentes` nunca passa de `total`.
 * @param {unknown} v
 * @returns {Progresso | null}
 */
export function progressoLimpo(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = /** @type {Record<string, unknown>} */ (v);
  const total = inteiro(o.total);
  const em = typeof o.em === 'string' && Number.isFinite(Date.parse(o.em)) ? o.em : '';
  // `semRosto`: a conta é das leituras, de um projeto sem busca pelo rosto.
  // `maxDia`: o teto do indexador, quando não é o padrão (variável ROSTO_MAX_DIA).
  const maxDia = inteiro(o.maxDia);
  return { total, pendentes: Math.min(inteiro(o.pendentes), total), em, ...(o.semRosto === true ? { semRosto: true } : {}), ...(maxDia ? { maxDia } : {}) };
}

/**
 * Só o que tem a forma esperada, sem repetição e até o teto.
 * @param {unknown} v
 * @returns {EstadoDoIndexador}
 */
export function estadoDoIndexadorLimpo(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? /** @type {Record<string, unknown>} */ (v) : {};
  /** @param {unknown} lista @param {RegExp} re */
  const limpa = (lista, re) => [...new Set((Array.isArray(lista) ? lista : []).filter(x => typeof x === 'string' && re.test(x)))].slice(0, ESTADO_MAX_ITENS);
  const tentativas = limpa(o.tentativas, TENTATIVA_RE);
  return {
    ...(tentativas.length ? { tentativas } : {}),
    vistas: limpa(o.vistas, VISTA_RE),
    descritas: limpa(o.descritas, ID_RE),
    qualidade: typeof o.qualidade === 'string' && QUALIDADE_RE.test(o.qualidade) ? o.qualidade : '',
    geracao: inteiro(o.geracao),
    limpar: o.limpar === true,
    dia: typeof o.dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.dia) ? o.dia : '',
    noDia: inteiro(o.noDia),
    quentes: limpa(o.quentes, ID_RE),
    quentesLarguras: typeof o.quentesLarguras === 'string' && /^[0-9,]{1,100}$/.test(o.quentesLarguras) ? o.quentesLarguras : '',
    ausentes: limpa(o.ausentes, AUSENTE_RE),
    movidas: limpa(o.movidas, VISTA_RE),
    progresso: progressoLimpo(o.progresso),
  };
}

/**
 * O estado guardado; sem ele, o que o D1 sabe (`origem: 'banco'`).
 * @param {{ FOTOS: any, CONSENT_DB?: any }} env
 * @param {string} slug
 * @returns {Promise<EstadoDoIndexador & { origem: 'guardado' | 'banco' | 'vazio' }>}
 */
export async function leEstadoDoIndexador(env, slug) {
  const bruto = await env.FOTOS.get(chaveDoEstado(slug));
  if (bruto) {
    try { return { ...estadoDoIndexadorLimpo(JSON.parse(bruto)), origem: 'guardado' }; } catch { /* ilegível: cai para o banco */ }
  }
  if (env.CONSENT_DB) {
    const r = await env.CONSENT_DB.prepare('SELECT foto, cap FROM busca_foto WHERE slug = ? LIMIT ?').bind(slug, ESTADO_MAX_ITENS).all();
    const linhas = /** @type {any[]} */ (r.results || []);
    if (linhas.length) {
      return { ...estadoDoIndexadorLimpo({ vistas: linhas.map(l => `${l.cap || ''}:${l.foto}`), descritas: linhas.map(l => String(l.foto)) }), origem: 'banco' };
    }
  }
  return { vistas: [], descritas: [], qualidade: '', geracao: 0, limpar: false, dia: '', noDia: 0, quentes: [], quentesLarguras: '', ausentes: [], movidas: [], progresso: null, origem: 'vazio' };
}

/**
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @param {unknown} estado
 * @returns {Promise<EstadoDoIndexador>} o que foi gravado
 */
export async function gravaEstadoDoIndexador(env, slug, estado) {
  const limpo = estadoDoIndexadorLimpo(estado);
  // O teto do dia (ROSTO_FOTOS_POR_DIA) é a conta `dia`/`noDia`, e quem a
  // manda é o indexador. Sem esta conferência, quem tivesse o token do
  // indexador zerava a conta (`noDia: 0`, ou um `dia` que não é hoje) a cada
  // execução, e o indexador voltava a pagar o teto inteiro de novo. No mesmo
  // dia (UTC, o do script) a conta só sobe; um dia que não é hoje não apaga a
  // de hoje, e um dia no futuro não vale.
  const hoje = new Date().toISOString().slice(0, 10);
  let antes = null;
  try { antes = estadoDoIndexadorLimpo(JSON.parse(await env.FOTOS.get(chaveDoEstado(slug)) || 'null')); } catch { /* ilegível: sem conta anterior */ }
  if (antes && antes.dia === hoje) {
    limpo.noDia = Math.max(antes.noDia, limpo.dia === hoje ? limpo.noDia : 0);
    limpo.dia = hoje;
  } else if (limpo.dia > hoje) {
    limpo.dia = '';
    limpo.noDia = 0;
  }
  // O instante da contagem do progresso é do site: o indexador só manda a conta.
  // Fica o de antes se a conta é a mesma; conta nova, instante de agora.
  if (limpo.progresso) {
    const a = antes && antes.progresso;
    limpo.progresso.em = a && a.em && a.total === limpo.progresso.total && a.pendentes === limpo.progresso.pendentes ? a.em : new Date().toISOString();
  }
  await env.FOTOS.put(chaveDoEstado(slug), JSON.stringify({ v: 1, em: new Date().toISOString(), ...limpo }));
  await env.FOTOS.put(chaveDoResumo(slug), JSON.stringify(resumoDoEstado(limpo)));
  await gravaAjusteDoAlbum(env, slug, limpo);
  return limpo;
}

// ---------------------------------------------------------------------------
// O que o cron e o painel leem no lugar do estado inteiro
// ---------------------------------------------------------------------------
// O estado lista foto por foto: 1,5 MB num álbum de 12 mil. Quem só quer a conta
// lê `rosto-resumo:<slug>`, gravado junto com ele. `rosto-visto:<slug>` diz como
// o álbum estava na última volta completa (src/disparo.js) e fica numa chave à
// parte: as duas saem coladas no fim da volta, e o KV recusa a segunda escrita no
// mesmo segundo e na mesma chave.

/** @param {string} slug */
const chaveDoResumo = slug => `rosto-resumo:${slug}`;
/** @param {string} slug */
const chaveDoVisto = slug => `rosto-visto:${slug}`;

/** @typedef {{ progresso: Progresso | null, dia: string, noDia: number }} ResumoDoIndexador */

/** @param {EstadoDoIndexador} e @returns {ResumoDoIndexador} */
const resumoDoEstado = e => ({ progresso: e.progresso, dia: e.dia, noDia: e.noDia });

/**
 * A conta do indexador para um projeto. Estado gravado antes de existir o resumo:
 * lê o inteiro uma vez e guarda.
 * @param {{ FOTOS: any, CONSENT_DB?: any }} env
 * @param {string} slug
 * @returns {Promise<ResumoDoIndexador>}
 */
export async function leResumoDoIndexador(env, slug) {
  const bruto = await env.FOTOS.get(chaveDoResumo(slug));
  if (bruto) {
    try { return resumoDoEstado(estadoDoIndexadorLimpo(JSON.parse(bruto))); } catch { /* ilegível: cai para o estado */ }
  }
  const estado = await leEstadoDoIndexador(env, slug);
  const resumo = resumoDoEstado(estado);
  if (estado.origem === 'guardado') await env.FOTOS.put(chaveDoResumo(slug), JSON.stringify(resumo)).catch(() => {});
  return resumo;
}

/**
 * Como o álbum estava na última volta completa do indexador.
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @returns {Promise<{ visto: string, em: string } | null>}
 */
export async function leVistoDoIndexador(env, slug) {
  try {
    const v = JSON.parse((await env.FOTOS.get(chaveDoVisto(slug))) || 'null');
    return v && VISTO_RE.test(v.visto) && Number.isFinite(Date.parse(v.em)) ? { visto: v.visto, em: v.em } : null;
  } catch { return null; }
}

const VISTO_RE = /^[a-f0-9]{16}$/;

/**
 * Fim de uma volta completa. O instante é o do site.
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @param {unknown} visto a assinatura que o indexador recebeu ANTES de ler o álbum
 * @returns {Promise<boolean>} false = não é uma assinatura
 */
export async function gravaVistoDoIndexador(env, slug, visto) {
  if (typeof visto !== 'string' || !VISTO_RE.test(visto)) return false;
  await env.FOTOS.put(chaveDoVisto(slug), JSON.stringify({ visto, em: new Date().toISOString() }));
  return true;
}

// ---------------------------------------------------------------------------
// O ajuste das buscas ao álbum de hoje (v6.0.0)
// ---------------------------------------------------------------------------
// O índice de rostos e a tabela `busca_foto` guardam a foto com o capítulo de
// quando ela foi processada, e o indexador não apaga nada só porque a foto
// sumiu da lista (ver ROSTO_AUSENTE_DIAS). Quem acerta o resultado é o site,
// na hora da busca: tira as fotos ausentes e troca o capítulo das movidas.
// Mora numa chave pequena e separada (`rosto-album:<slug>`), para a busca não
// ler o estado inteiro (milhares de fotos) a cada pedido; só é regravada
// quando muda.

/** @param {string} slug */
const chaveDoAjuste = slug => `rosto-album:${slug}`;

/**
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @param {EstadoDoIndexador} limpo
 */
async function gravaAjusteDoAlbum(env, slug, limpo) {
  /** @type {Record<string, string>} */
  const caps = {};
  for (const k of limpo.movidas) { const i = k.lastIndexOf(':'); caps[k.slice(i + 1)] = k.slice(0, i); }
  const texto = JSON.stringify({ fora: limpo.ausentes.map(a => a.slice(0, a.lastIndexOf('@'))).sort(), caps });
  if ((await env.FOTOS.get(chaveDoAjuste(slug))) === texto) return;
  await env.FOTOS.put(chaveDoAjuste(slug), texto);
}

/**
 * O que a busca precisa saber do álbum de hoje. Falhou a leitura: nada a
 * ajustar (o resultado sai como o índice o guarda, que é o de antes da 6.0.0).
 * @param {{ FOTOS: any }} env
 * @param {string} slug
 * @returns {Promise<{ fora: Set<string>, caps: Map<string, string> }>}
 */
export async function ajusteDoAlbum(env, slug) {
  try {
    const j = JSON.parse((await env.FOTOS.get(chaveDoAjuste(slug), { cacheTtl: 60 })) || 'null');
    const fora = new Set((j && Array.isArray(j.fora) ? j.fora : []).filter((/** @type {unknown} */ x) => typeof x === 'string' && ID_RE.test(x)));
    /** @type {Map<string, string>} */
    const caps = new Map();
    if (j && j.caps && typeof j.caps === 'object') {
      for (const [id, cap] of Object.entries(j.caps)) if (ID_RE.test(id) && typeof cap === 'string' && /^(?:[a-z0-9][a-z0-9-]{0,80})?$/.test(cap)) caps.set(id, cap);
    }
    return { fora, caps };
  } catch {
    return { fora: new Set(), caps: new Map() };
  }
}

/**
 * Resultados de busca com o álbum de hoje: sem as ausentes, com o capítulo
 * atual das movidas.
 * @template {{ cap: string, id: string }} T
 * @param {T[]} resultados
 * @param {{ fora: Set<string>, caps: Map<string, string> }} ajuste
 * @returns {T[]}
 */
export function comOAlbumDeHoje(resultados, ajuste) {
  return resultados.filter(r => !ajuste.fora.has(r.id)).map(r => (ajuste.caps.has(r.id) ? { ...r, cap: /** @type {string} */ (ajuste.caps.get(r.id)) } : r));
}

/** Projeto apagado: o que o indexador guardou dele vai junto. @param {{ FOTOS: any }} env @param {string} slug */
export async function apagaEstadoDoIndexador(env, slug) {
  if (!slug) return;
  try {
    for (const chave of [chaveDoEstado, chaveDoResumo, chaveDoVisto, chaveDoAjuste]) await env.FOTOS.delete(chave(slug));
  } catch (e) { console.error('busca: não apagou o estado do indexador', e); }
}

// ---------------------------------------------------------------------------
// Erros do indexador, por inteiro e em particular (R1, #299)
// ---------------------------------------------------------------------------
// O log do Actions é público e só leva o TIPO do erro (scripts/rosto-indexa.mjs,
// tipoDoErro). Sem a mensagem, a falha de 17/11/2026 ficou sem causa. A
// mensagem inteira vem para cá (POST /api/busca/erro, só com o token do
// indexador) e só o dono a lê, no painel (GET /api/rosto/saidas). Fica no KV
// por 30 dias, as 30 mais recentes. O healthz NÃO a mostra (ele é público).

const CHAVE_ERROS = 'rosto-erros';
export const ERROS_DO_INDEXADOR_MAX = 30;
const ERROS_DO_INDEXADOR_TTL_S = 30 * 86400;

/** Uma linha só, sem caracteres de controle. @param {unknown} v @param {number} max */
function linhaDoErro(v, max) {
  // eslint-disable-next-line no-control-regex
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim().slice(0, max);
}

/**
 * Os erros que o indexador mandou, limpos. Aceita no máximo 10 por envio.
 * @param {unknown} v
 * @param {string} slug '' quando o erro não é de um álbum (o que parou a execução antes)
 * @param {string} [quando]
 */
export function errosDoIndexadorLimpos(v, slug, quando = new Date().toISOString()) {
  const lista = Array.isArray(v) ? v : [];
  /** @type {{ quando: string, slug: string, tipo: string, mensagem: string, vezes: number }[]} */
  const out = [];
  for (const it of lista.slice(0, 10)) {
    if (!it || typeof it !== 'object') continue;
    const tipo = linhaDoErro(/** @type {any} */ (it).tipo, 80);
    const mensagem = linhaDoErro(/** @type {any} */ (it).mensagem, 600);
    if (!tipo && !mensagem) continue;
    const n = Number(/** @type {any} */ (it).vezes);
    out.push({ quando, slug, tipo: tipo || 'erro', mensagem, vezes: Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 1e6) : 1 });
  }
  return out;
}

/** @param {{ FOTOS: any }} env */
export async function leErrosDoIndexador(env) {
  try {
    const bruto = await env.FOTOS.get(CHAVE_ERROS);
    const v = bruto ? JSON.parse(bruto) : null;
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

/**
 * Junta os novos na frente dos guardados, até o máximo.
 * @param {{ FOTOS: any }} env
 * @param {ReturnType<typeof errosDoIndexadorLimpos>} novos
 */
export async function gravaErrosDoIndexador(env, novos) {
  if (!novos.length) return 0;
  const todos = [...novos, ...await leErrosDoIndexador(env)].slice(0, ERROS_DO_INDEXADOR_MAX);
  await env.FOTOS.put(CHAVE_ERROS, JSON.stringify(todos), { expirationTtl: ERROS_DO_INDEXADOR_TTL_S });
  return novos.length;
}
