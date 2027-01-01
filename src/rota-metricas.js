// Métricas do painel, o relatório do projeto para o cliente e o beacon de
// desempenho.
//
// O estado daqui (`perfErrJanela`, `perfSomaJanela`) existe uma vez só, por isolate.

import { getEvents } from './projetos.js';
import { readCounters, readSerie, readTopFotos } from './contadores.js';
import { hojeEmSaoPaulo, diaMenos } from './datas.js';
import { validateSlug } from './slug.js';
import { verifySession } from './sessao.js';
import { noteKvFailure } from './degradacao.js';
import { limparMensagemErro, PERF_ERR_MAX } from './perf-pagina.js';
import { checkAuth, jsonOk, jsonErr, adminHtml, redirect, notFound, readJsonBody } from './respostas.js';
import { alvoDaGaleria, urlLh3, parseCreditos, comCapasVisiveis, normalizaOcultas } from './drive.js';
import { METRICAS_DIAS_MAX, GATE_METODOS } from './config.js';
import { relatorioHTML } from './ui/relatorio.js';
import { PAINEL_INDISPONIVEL_HTML } from './rota-login.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

// ---------------------------------------------------------------------------
// API: Metrics
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleMetrics(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const events = await getEvents(env, true);

  // Uma leitura em lote, não duas por projeto: chamada de Durable Object é
  // subrequisição (limite de 50/invocação no plano free), e 28 projetos já
  // estourava esse teto no laço antigo. Ver src/counters.js.
  const chaves = events.flatMap(e => [`views:${e.slug}`, `drive_clicks:${e.slug}`]);
  // Os downloads da galeria nasceram no Durable Object (nunca estiveram no
  // KV): sem assentamento, chave ausente é zero — e nenhuma leitura de KV a
  // mais por projeto.
  const chavesBaixar = events.flatMap(e => [`galeria_views:${e.slug}`, `baixar_redes:${e.slug}`, `baixar_max:${e.slug}`]);
  const [contagens, baixados] = await Promise.all([
    readCounters(env, chaves),
    readCounters(env, chavesBaixar, { legado: false }),
  ]);

  const metrics = events.map(e => ({
    slug: e.slug,
    title: e.title,
    views: contagens[`views:${e.slug}`] || 0,
    driveClicks: contagens[`drive_clicks:${e.slug}`] || 0,
    galeriaViews: baixados[`galeria_views:${e.slug}`] || 0,
    baixarRedes: baixados[`baixar_redes:${e.slug}`] || 0,
    baixarMax: baixados[`baixar_max:${e.slug}`] || 0,
  }));
  metrics.sort((a, b) => b.views - a.views);
  return jsonOk(metrics);
}

// ---------------------------------------------------------------------------
// API: Métricas por dia (v2, #215)
// ---------------------------------------------------------------------------
// A série diária dos contadores para o gráfico do painel: uma chamada ao
// Durable Object, não uma por dia nem por projeto (#215 — chamada de DO é
// subrequisição, 50 por invocação no gratuito). Devolve os dias em ordem e,
// para cada projeto, os vetores de visitas e de cliques no Drive alinhados a
// eles — o navegador só desenha. Projeto sem nenhum acesso no período não vem
// (o painel trata ausente como zeros). `primeiroDia` é o dia mais antigo que a
// série tem: antes dele, só o total existe.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleMetricsDiario(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const pedido = parseInt(url.searchParams.get('dias') || '', 10);
  const n = Number.isInteger(pedido) ? Math.min(METRICAS_DIAS_MAX, Math.max(1, pedido)) : 90;
  const hoje = hojeEmSaoPaulo();
  const dias = [];
  for (let i = n - 1; i >= 0; i--) dias.push(diaMenos(hoje, i));
  const indice = new Map(dias.map((d, i) => [d, i]));

  const chavesGate = GATE_METODOS.map(m => `gate:${m}`);
  const [events, { serie, primeiroDia, totais }] = await Promise.all([
    getEvents(env, true),
    readSerie(env, dias[0], chavesGate),
  ]);
  const conhecidos = new Set(events.map(e => e.slug));

  const zeros = () => new Array(n).fill(0);
  /** @type {Record<string, { views: number[], driveClicks: number[], galeria: number[], baixarRedes: number[], baixarMax: number[] }>} */
  const projetos = {};
  // Tipo do contador → campo do projeto na resposta. A galeria (aberturas e
  // downloads) entra ao lado das visitas e do Drive.
  /** @type {Record<string, 'views'|'driveClicks'|'galeria'|'baixarRedes'|'baixarMax'>} */
  const CAMPO = { views: 'views', drive_clicks: 'driveClicks', galeria_views: 'galeria', baixar_redes: 'baixarRedes', baixar_max: 'baixarMax' };
  /** Aberturas por dia de cada capítulo, por projeto (só existe com capítulos ligados). @type {Record<string, Record<string, number[]>>} */
  const capitulos = {};
  /** @type {Record<string, number[]>} */
  const gate = Object.fromEntries(GATE_METODOS.map(m => [m, zeros()]));
  for (const [k, v] of Object.entries(serie)) {
    // `d:AAAA-MM-DD:<chave>` — ver src/counters.js.
    const i = indice.get(k.slice(2, 12));
    if (i === undefined) continue;
    const chave = k.slice(13);
    const sep = chave.indexOf(':');
    const tipo = chave.slice(0, sep);
    const resto = chave.slice(sep + 1);
    if (tipo === 'galeria_views' && resto.includes(':')) {
      // Abertura de um CAPÍTULO (`galeria_views:<projeto>:<capítulo>`): o "_" e
      // o ":" nunca existem num slug de projeto, então a divisão é sem dúvida.
      const corte = resto.indexOf(':');
      const proj = resto.slice(0, corte);
      if (!conhecidos.has(proj)) continue;
      const porCap = capitulos[proj] || (capitulos[proj] = {});
      (porCap[resto.slice(corte + 1)] || (porCap[resto.slice(corte + 1)] = zeros()))[i] += v;
    } else if (CAMPO[tipo]) {
      if (!conhecidos.has(resto)) continue;
      const p = projetos[resto] || (projetos[resto] = { views: zeros(), driveClicks: zeros(), galeria: zeros(), baixarRedes: zeros(), baixarMax: zeros() });
      p[CAMPO[tipo]][i] += v;
    } else if (tipo === 'gate' && gate[resto]) {
      gate[resto][i] += v;
    }
  }
  const gateTotal = Object.fromEntries(GATE_METODOS.map(m => [m, totais[`gate:${m}`] || 0]));
  // O nome da subpasta, com acento e maiúscula (#266): o painel só tinha o
  // slug. Da lista de capítulos já guardada; se falhar, o painel usa o slug.
  /** @type {Record<string, Record<string, string>>} */
  const nomesCapitulos = {};
  await Promise.all(events.filter(e => e.galeriaCapitulos && capitulos[e.slug]).slice(0, 8).map(async e => {
    try {
      const a = await alvoDaGaleria(env, e, '');
      if (a.kind === 'ok' && a.caps) nomesCapitulos[e.slug] = Object.fromEntries(a.caps.caps.map(c => [c.slug, c.nome]));
    } catch (err) { console.error('metricas: nomes dos capítulos indisponíveis', err); }
  }));
  return jsonOk({ hoje, dias, primeiroDia, projetos, capitulos, nomesCapitulos, gate, gateTotal });
}

// ---------------------------------------------------------------------------
// API: desempenho para os visitantes (#134), só o dono
// ---------------------------------------------------------------------------
// O próprio Worker soma as amostras no Durable Object 'desempenho' (counters.js,
// `somaDesempenho`) e o painel lê de lá. O Analytics Engine recebe a amostra
// inteira, mas ler de volta pediria um token de API só para isto.
/** Passo e teto de cada medida: poucas caixas por dia, seja o que for que chegue.
 * @type {Record<string, { passo: number, max: number }>} */
const PERF_CAIXAS = { lcp: { passo: 100, max: 30000 }, inp: { passo: 10, max: 3000 }, cls: { passo: 0.01, max: 2 } };
const PERF_DIAS = 7;

/** @param {Env} env */
const objetoDesempenho = env => /** @type {any} */ (env.COUNTER.get(env.COUNTER.idFromName('desempenho')));

/**
 * O valor arredondado PARA CIMA até o passo: na dúvida, o painel mostra o pior.
 * @param {string} nome
 * @param {number} v
 */
function caixaDePerf(nome, v) {
  const { passo, max } = PERF_CAIXAS[nome];
  // O toFixed tira o resto de ponto flutuante (0,07 / 0,01 = 7,000000000000001).
  return Number((Math.min(max, Math.ceil(Number((v / passo).toFixed(6))) * passo)).toFixed(2));
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleMetricsDesempenho(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  /** @type {{ m: Record<string, Record<string, number>>, e: Record<string, number> }[]} */
  let dias;
  try {
    dias = await objetoDesempenho(env).desempenho(diaMenos(hojeEmSaoPaulo(), PERF_DIAS - 1));
  } catch (err) {
    console.error('metricas: leitura do desempenho falhou', err);
    return jsonErr('Não deu para ler o desempenho agora.', 502);
  }
  /** @type {Record<string, Record<string, { p75: number, n: number }>>} */
  const paginas = {};
  for (const pagina of ['gallery', 'event']) {
    for (const nome of Object.keys(PERF_CAIXAS)) {
      /** @type {Map<number, number>} */
      const soma = new Map();
      for (const d of dias) for (const [v, q] of Object.entries(d.m[`${pagina}:${nome}`] || {})) soma.set(Number(v), (soma.get(Number(v)) || 0) + q);
      const n = [...soma.values()].reduce((a, b) => a + b, 0);
      if (!n) continue;
      let falta = Math.ceil(n * 0.75), p75 = 0;
      for (const [v, q] of [...soma].sort((a, b) => a[0] - b[0])) { p75 = v; falta -= q; if (falta <= 0) break; }
      (paginas[pagina] || (paginas[pagina] = {}))[nome] = { p75, n };
    }
  }
  /** @type {Map<string, number>} */
  const erros = new Map();
  for (const d of dias) for (const [chave, q] of Object.entries(d.e)) erros.set(chave, (erros.get(chave) || 0) + q);
  return jsonOk({
    dias: PERF_DIAS, paginas,
    erros: [...erros].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([chave, n]) => ({ tipo: chave.slice(0, chave.indexOf(':')), msg: chave.slice(chave.indexOf(':') + 1), n })),
  });
}

// ---------------------------------------------------------------------------
// API: fotos mais baixadas por projeto (#265) — só o dono
// ---------------------------------------------------------------------------
// `?slug=<projeto>&dias=7|30|90|total` (padrão 30). Cada item leva a miniatura
// lh3. A contagem mora numa linha por foto no Durable Object (counters.js,
// `incrementFoto`); 90 dias é o detalhe que cada foto guarda, além disso só o
// total.
/** @param {string|null} v @returns {number} 0 = total */
function periodoDeFotos(v) {
  if (v === 'total') return 0;
  const n = parseInt(v || '', 10);
  return Number.isInteger(n) ? Math.min(90, Math.max(1, n)) : 30;
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleMetricsFotos(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const dias = periodoDeFotos(url.searchParams.get('dias'));
  const top = await readTopFotos(env, slug, dias, 10);
  return jsonOk({ slug, dias: dias || 'total', fotos: top.map(f => ({ id: f.id, n: f.n, thumb: urlLh3(f.id, 360) })) });
}

// ---------------------------------------------------------------------------
// Página: relatório do projeto para o cliente (#439) — só o dono
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 */
export async function handleRelatorioPage(request, env, slug, url, nonce) {
  /** @type {boolean} */
  let authed;
  try {
    authed = await verifySession(env, request);
  } catch (e) {
    noteKvFailure('leitura', e, 'relatório do projeto');
    return adminHtml(PAINEL_INDISPONIVEL_HTML, 503, nonce);
  }
  // Sem sessão: o login do painel. O relatório nunca é público.
  if (!authed) return redirect('/dashboard');

  const events = await getEvents(env, true);
  const event = events.find(e => e.slug === slug);
  if (!event) return notFound();

  const pedido = parseInt(url.searchParams.get('dias') || '', 10);
  const n = Number.isInteger(pedido) ? Math.min(90, Math.max(1, pedido)) : 30;
  const hoje = hojeEmSaoPaulo();
  const dias = [];
  for (let i = n - 1; i >= 0; i--) dias.push(diaMenos(hoje, i));
  const indice = new Map(dias.map((d, i) => [d, i]));

  // O relatório vai para o cliente: foto oculta não entra, nem de capa nem entre
  // as mais baixadas (pede a mais para ainda sobrarem 10).
  const ocultas = new Set(normalizaOcultas(event.fotosOcultas));
  const [{ serie }, maisBaixadas] = await Promise.all([readSerie(env, dias[0]), readTopFotos(env, slug, n, 10 + ocultas.size)]);
  const top = maisBaixadas.filter(f => !ocultas.has(f.id)).slice(0, 10);
  const acessosPorDia = new Array(n).fill(0);
  const totais = { acessos: 0, aberturas: 0, baixadas: 0 };
  for (const [k, v] of Object.entries(serie)) {
    // `d:AAAA-MM-DD:<tipo>:<slug>` (counters.js); capítulo (`tipo:slug:cap`) não casa.
    const i = indice.get(k.slice(2, 12));
    if (i === undefined) continue;
    const chave = k.slice(13);
    if (chave === `views:${slug}`) { acessosPorDia[i] += v; totais.acessos += v; }
    else if (chave === `galeria_views:${slug}`) totais.aberturas += v;
    else if (chave === `baixar_redes:${slug}` || chave === `baixar_max:${slug}`) totais.baixadas += v;
  }
  const fotografos = [...new Set(parseCreditos(event.galeriaCreditos).values())];
  return adminHtml(relatorioHTML({
    projeto: { slug, title: String(event.title || ''), date: String(event.date || ''), thumbnailUrl: String(comCapasVisiveis(event).thumbnailUrl || '') },
    dias, acessosPorDia, totais, top, fotografos, creditoDoProjeto: String(event.eventCredits || ''),
    geradoEm: hoje, nonce,
  }), 200, nonce);
}

// Beacon de performance real dos visitantes (um por visita, amostrado a 10%
// no cliente — ver perfBootScript em perf-pagina.js). Além dos tempos de carga leva
// INP e CLS (PerformanceObserver) e até PERF_ERR_MAX erros de JavaScript da
// visita, já sem URL/e-mail/token (ver limparMensagemErro).
//
// Não escreve em KV de propósito: a cota (1000/dia) é compartilhada com
// eventos/sessões/consentimento. Vai para log estruturado (grátis, visível em
// `wrangler tail`), para o Durable Object 'desempenho' (só a contagem, que o
// painel lê) e opcionalmente Analytics Engine se o binding PERF existir. O
// ritmo de escrita em KV continua exatamente zero. Sem rate limit por KV também de
// propósito — custaria mais do que o beacon economiza; quem limita o volume é a
// amostragem no cliente, mais um teto por minuto de erros registrados no
// próprio isolate (em memória, sem I/O), para que um loop de erro de um
// visitante não vire inundação de log.
//
// Sem cookie, sem identificador e sem consentimento: o beacon é anônimo (nem
// IP vai para o log) e não há modo "Não rastrear" a honrar. Continue assim.
const PERF_ERR_POR_MIN = 120;
const perfErrJanela = { desde: 0, n: 0 };
// O mesmo teto para as somas no Durable Object: cada uma é um pedido cobrado, e
// este endereço é público.
const PERF_SOMAS_POR_MIN = 120;
const perfSomaJanela = { desde: 0, n: 0 };

/**
 * Valida a lista de erros do corpo: só strings, no máximo PERF_ERR_MAX, sem
 * repetição, sem URL. Qualquer outra forma (objeto, número, null) é descartada.
 * @param {unknown} v
 * @returns {{ k: 'error' | 'rejection', m: string }[]}
 */
export function errosDoBeacon(v) {
  if (!Array.isArray(v)) return [];
  /** @type {{ k: 'error' | 'rejection', m: string }[]} */
  const out = [];
  const vistos = new Set();
  // Percorre só o começo: um array de 100 mil itens não custa CPU.
  for (const e of v.slice(0, PERF_ERR_MAX * 4)) {
    if (out.length >= PERF_ERR_MAX) break;
    if (!e || typeof e !== 'object' || typeof e.m !== 'string') continue;
    const m = limparMensagemErro(e.m);
    if (!m || vistos.has(m)) continue;
    vistos.add(m);
    out.push({ k: e.k === 'rejection' ? 'rejection' : 'error', m });
  }
  return out;
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handlePerfBeacon(request, env) {
  // sendBeacon não espera resposta; 204 encerra sem corpo.
  const done = () => new Response(null, { status: 204 });

  // Checagem de Origin barata e sem estado (em vez de rate limit por KV):
  // corta outro site despejando beacons forjados no dataset. Comparado contra
  // o host do próprio request, não SITE_URL fixo, para não quebrar
  // workers.dev nem `wrangler dev`. Origin ausente passa — nem todo cliente
  // manda o header, e barrar por ausência não pararia um atacante (curl omite).
  const origin = request.headers.get('Origin');
  if (origin) {
    let sameOrigin;
    try { sameOrigin = new URL(origin).host === new URL(request.url).host; } catch { sameOrigin = false; }
    if (!sameOrigin) return done();
  }

  const body = await readJsonBody(request);
  if (!body) return done();

  // Só números plausíveis passam: o corpo vem do cliente e pode ser forjado.
  // Um valor absurdo aqui envenenaria a média sem que nada pareça quebrado.
  /** @param {unknown} v @param {number} max */
  const num = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null);
  const nav = body.nav && typeof body.nav === 'object' ? body.nav : {};
  const sample = {
    page: body.page === 'event' ? 'event' : 'gallery',
    fcp: num(body.fcp, 120000),
    lcp: num(body.lcp, 120000),
    ttfb: num(nav.ttfb, 120000),
    load: num(nav.load, 300000),
    imgCount: num(body.imgCount, 500),
    imgP50: num(body.imgP50, 300000),
    imgP95: num(body.imgP95, 300000),
    filterMs: num(body.filterMs, 60000),
    navCount: num(body.navCount, 10000),
    vw: num(body.vw, 20000),
    // INP em ms; CLS é adimensional (0 = nada se mexeu), três casas.
    inp: num(body.inp, 60000),
    cls: typeof body.cls === 'number' && Number.isFinite(body.cls) && body.cls >= 0 && body.cls <= 100
      ? Math.round(body.cls * 1000) / 1000 : null,
    colo: request.cf?.colo ?? null,
    country: request.cf?.country ?? null,
  };

  console.log(`perf ${JSON.stringify(sample)}`);

  // Erros de JS: teto por minuto neste isolate (memória, sem I/O). Passou do
  // teto, descarta os erros e mantém as métricas.
  let erros = errosDoBeacon(body.errs);
  if (erros.length) {
    const agora = Date.now();
    if (agora - perfErrJanela.desde >= 60000) { perfErrJanela.desde = agora; perfErrJanela.n = 0; }
    if (perfErrJanela.n + erros.length > PERF_ERR_POR_MIN) erros = [];
    else perfErrJanela.n += erros.length;
  }
  for (const e of erros) {
    console.log(`perf-error ${JSON.stringify({ page: sample.page, k: e.k, m: e.m, colo: sample.colo, country: sample.country })}`);
  }

  if (env.COUNTER) {
    const agora = Date.now();
    if (agora - perfSomaJanela.desde >= 60000) { perfSomaJanela.desde = agora; perfSomaJanela.n = 0; }
    /** @type {Record<string, number>} */
    const medidas = {};
    for (const nome of Object.keys(PERF_CAIXAS)) {
      const v = /** @type {any} */ (sample)[nome];
      if (typeof v === 'number') medidas[nome] = caixaDePerf(nome, v);
    }
    if ((erros.length || Object.keys(medidas).length) && ++perfSomaJanela.n <= PERF_SOMAS_POR_MIN) {
      try { await objetoDesempenho(env).somaDesempenho(sample.page, medidas, erros); }
      catch (e) { console.error('perf: soma no Durable Object falhou', e); }
    }
  }

  if (env.PERF && typeof env.PERF.writeDataPoint === 'function') {
    try {
      env.PERF.writeDataPoint({
        blobs: [sample.page, sample.colo, sample.country],
        // Posições antigas intactas; inp e cls entram no fim.
        doubles: [sample.fcp, sample.lcp, sample.ttfb, sample.imgP50, sample.imgP95, sample.filterMs, sample.inp, sample.cls].map(v => v ?? -1),
        indexes: [sample.page],
      });
      // Um ponto por erro, com índice próprio: não polui AVG() das métricas.
      for (const e of erros) {
        env.PERF.writeDataPoint({
          blobs: [sample.page, sample.colo, sample.country, e.k, e.m],
          doubles: [1],
          indexes: ['error'],
        });
      }
    } catch (e) { console.error('perf writeDataPoint failed', e); }
  }
  return done();
}
