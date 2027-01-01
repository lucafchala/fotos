#!/usr/bin/env node
// Indexador da busca pelo rosto (v3.2). Roda no GitHub Actions
// (.github/workflows/rosto.yml), nunca no Worker: indexar uma foto custa
// baixar a miniatura e uma chamada à AWS, e o plano grátis do Worker tem 10 ms
// de CPU e 50 subrequisições por invocação.
//
// O que ele faz, por álbum (ROSTO_SLUGS):
//   1. lê as páginas PÚBLICAS da galeria (o índice e cada capítulo) e tira a
//      lista de fotos do JSON `g-dados` — a mesma lista que o visitante vê,
//      já sem as fotos ocultas e sem vídeo;
//   2. cria a coleção `fotos-<slug>` na Rekognition, se faltar;
//   3. indexa as fotos novas (miniatura de 2400 px, até 100 rostos, sem filtro
//      de qualidade para não perder rosto pequeno de foto de grupo) e apaga do
//      índice os rostos das fotos OCULTAS no painel e das que estão fora do
//      álbum há ROSTO_AUSENTE_DIAS.
//
// O ESTADO (quais fotos já foram vistas, inclusive as sem rosto, que a
// Rekognition não guarda) mora no SITE desde a v3.8.8: GET e POST
// /api/busca/estado, com o ROSTO_INDEXADOR_TOKEN (src/busca.js). Antes era um
// arquivo no cache do GitHub Actions — e o repositório é público: o workflow
// de um pull request vindo de um fork consegue restaurar um cache do
// repositório, e o arquivo tinha o ID de toda foto do álbum, inclusive antes
// do lançamento. Sem o token o indexador não roda, nem à mão: até a 6.17.0 um
// arquivo local guardava o estado nesse caso. Nenhum workflow usava, e duas casas para
// o mesmo estado convidavam a pagar de novo por foto já indexada.
//
// O LOG É PÚBLICO (os logs do Actions de um repositório público abrem para
// qualquer conta do GitHub). Por isso este script só imprime CONTAGENS: nunca
// o slug de um álbum, o nome de um evento, o ID de uma foto, o nome de uma
// coleção ou a mensagem crua de um erro (que pode levar qualquer um deles).
// Uma falha entra na contagem pelo TIPO (`tipoDoErro`). Antes de acrescentar
// um console.log aqui, releia este parágrafo — tests/rosto-indexador.test.js
// reprova qualquer linha que leve um desses dados.
//
// LEITURA INCOMPLETA NÃO APAGA NADA (v3.8.8). "Saiu do álbum" só vale quando o
// álbum foi lido inteiro: se uma página veio sem a lista de fotos (o Drive
// falhou naquele instante) ou o álbum veio vazio, nenhum rosto é apagado e
// nada sai da busca nesta execução. Antes, uma falha passageira do Drive
// apagava do índice os rostos do evento (ou do álbum todo), e a execução
// seguinte pagava para indexar tudo de novo.
//
// O ÍNDICE NUNCA É APAGADO SOZINHO (v6.0.0, regra do dono de 30/11/2026: "nunca
// pode ocorrer de refazer a indexação porque apagou sozinho"). Este script:
//   - NÃO tem caminho que apague o índice inteiro. Antes da 6.0.0 apagava tudo e
//     indexava de novo quando o filtro de qualidade mudava ou quando o dono
//     desfazia uma saída da busca (cerca de 17 dias de busca vazia no álbum de
//     5.013 fotos, e cada foto paga de novo);
//   - reconhece a foto pelo ID do Drive, não pelo capítulo: pasta de capítulo
//     renomeada ou foto movida de evento não apaga nem indexa nada de novo (o
//     site corrige o capítulo nos resultados: `movidas`);
//   - foto que só SUMIU da lista (apagada, movida para fora, pasta sem acesso,
//     falha do Drive que veio como lista "inteira") guarda rostos e descrição
//     por ROSTO_AUSENTE_DIAS e sai das buscas pelo site (`ausentes`); se
//     voltar nesse prazo, nada é pago de novo. Só a foto OCULTA no painel (ação
//     do dono, que a Política promete tirar do índice) sai na hora;
//   - muitas fotos sumindo de uma vez (ROSTO_AUSENTES_AVISO) viram aviso no
//     painel, para o dono conferir a pasta dentro do prazo.
// tests/rosto-indice-nunca-apaga.test.js prova cada um destes pontos.
//
// UMA VOLTA POR CHAMADA (01/2027). Antes de abrir cada álbum, pergunta ao site se
// ele mudou desde a última volta completa (GET /api/busca/volta); se não, passa
// adiante. Na própria execução só repete enquanto sobra trabalho E a volta
// andou: o que falha sempre espera o próximo pedido do site, que vai espaçando.
//
// Variáveis: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION (padrão
// sa-east-1), ROSTO_SLUGS (os slugs dos álbuns, separados por vírgula),
// ROSTO_SITE (padrão https://fotos.lucafchala.com), ROSTO_INDEXADOR_TOKEN (lê
// o álbum antes do lançamento, manda o que leu e guarda o estado; só o modo
// ROSTO_SECO dispensa), ROSTO_MAX_NOVAS (padrão 3000 por execução),
// ROSTO_MAX_MINUTOS (padrão 35: passou disso, para de pegar foto nova, envia o
// que tem e grava o estado — a volta seguinte continua de onde parou),
// ROSTO_TOTAL_MINUTOS (por quanto tempo pode começar outra volta; vazio, uma só),
// ROSTO_TUDO=1 (lê os álbuns mesmo sem mudança), ROSTO_SECO=1 (só conta).

import { rekognition, base64, ErroAws } from '../src/aws.js';
import { colecoes, idExterno, lerIdExterno, MARCA_SAIU, limpaRostosDeQuemSaiu } from '../src/rosto.js';
import { ROSTO_REGIAO_PADRAO, BUSCA_LOTE_MAX, ROSTO_FOTOS_POR_DIA, AQUECE_LARGURAS, AQUECE_FOTOS_POR_EXECUCAO, ROSTO_AUSENTE_DIAS, ROSTO_AUSENTES_AVISO } from '../src/config.js';
import { ASSINATURA_CURTA_LEN } from '../src/security.js';

// Filtro de qualidade do IndexFaces. NONE (v3.7.3): todo rosto que a Amazon
// detecta entra, até o pequeno, de lado, tremido ou no escuro — melhor um
// rosto ruim no índice que uma foto da pessoa que a busca não acha. Trocar
// este valor vale só para as fotos que entrarem depois: desde a 6.0.0 nada é
// apagado para indexar de novo (o estado ainda guarda `qualidade`, por
// compatibilidade, mas ninguém a usa para apagar).
const QUALIDADE = 'NONE';
import { descreveFoto } from '../src/busca.js';

const UA = 'fotos-rosto-indexador/1.0 (bot; +https://github.com/lucafchala/fotos)';
const ID_RE = /^[A-Za-z0-9_-]{10,200}$/;

/** As fotos (não vídeos) do JSON g-dados de uma página, com o autor de cada uma. @param {string} html */
export function fotosDaPagina(html) {
  const m = html.match(/<script type="application\/json" id="g-dados"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  const dados = JSON.parse(m[1]);
  const nomes = Array.isArray(dados.autores) ? dados.autores.map(String) : [];
  /** @type {string[]} */
  const ids = [];
  /** @type {Map<string, string>} */
  const autores = new Map();
  // O `k` do endereço de cada foto (/f/, v3.8.8): o álbum e a assinatura, que a
  // página traz num campo só por seção (`as`), na ordem das fotos.
  /** @type {Map<string, string>} */
  const chaves = new Map();
  const slugDaPagina = typeof dados.slug === 'string' ? dados.slug : '';
  for (const sec of Array.isArray(dados.secoes) ? dados.secoes : []) {
    const assinaturas = typeof sec.as === 'string' ? sec.as : '';
    for (const [i, f] of (Array.isArray(sec.fotos) ? sec.fotos : []).entries()) {
      // Formato da página (fotoDaPagina em src/ui/galeria.js): o "extra"
      // numérico na posição 9 é a duração de um vídeo; o autor é o índice na
      // posição 7 (ausente = 0).
      if (!Array.isArray(f) || typeof f[9] === 'number') continue;
      if (typeof f[0] === 'string' && ID_RE.test(f[0])) {
        ids.push(f[0]);
        autores.set(f[0], nomes[typeof f[7] === 'number' ? f[7] : 0] || '');
        const a = assinaturas.slice(i * ASSINATURA_CURTA_LEN, (i + 1) * ASSINATURA_CURTA_LEN).trim();
        if (slugDaPagina) chaves.set(f[0], a ? `${slugDaPagina}.${a}` : slugDaPagina);
      }
    }
  }
  return { cap: typeof dados.cap === 'string' ? dados.cap : '', ids, autores, chaves };
}

/** Os slugs dos capítulos no índice. @param {string} html @param {string} slug */
export function capitulosDoIndice(html, slug) {
  const re = new RegExp(`<a class="ix-card[^"]*" href="/galeria/${slug.replace(/[^a-z0-9-]/g, '')}/([a-z0-9][a-z0-9-]*)"`, 'g');
  return [...new Set([...html.matchAll(re)].map(x => x[1]))];
}

/**
 * Um erro do próprio indexador, com um rótulo curto que PODE ir ao log (sem
 * endereço, sem ID, sem nome de álbum).
 */
class ErroDoIndexador extends Error {
  /** @param {string} rotulo */
  constructor(rotulo) {
    super(rotulo);
    this.name = 'ErroDoIndexador';
    this.rotulo = rotulo;
  }
}

/**
 * O TIPO de um erro, para o log público: nunca a mensagem crua (ver o topo).
 * @param {unknown} e
 * @returns {string}
 */
export function tipoDoErro(e) {
  // Pelo nome da classe, e não por `instanceof`: o erro pode vir de outra cópia
  // do módulo (os testes recarregam o script) e ainda assim só o tipo pode sair.
  const o = /** @type {any} */ (e);
  if (o instanceof ErroAws || (o && o.name === 'ErroAws' && typeof o.tipo === 'string')) return `AWS ${String(o.tipo).replace(/[^A-Za-z0-9]/g, '').slice(0, 60) || 'erro'}`;
  if (o instanceof ErroDoIndexador) return o.rotulo;
  return o instanceof Error && /^[A-Za-z]{1,40}$/.test(o.name) ? o.name : 'erro';
}

/**
 * A mensagem INTEIRA de um erro, com a causa (o "fetch failed" do Node esconde
 * o ECONNRESET em `cause`). NUNCA vai ao log: só ao site, em particular
 * (mandaErros), para o dono ler no painel (R1, #299).
 * @param {unknown} e
 * @returns {string}
 */
export function mensagemDoErro(e) {
  const partes = [];
  let o = /** @type {any} */ (e);
  for (let i = 0; o != null && i < 3; i++) {
    const m = o instanceof Error ? `${o.name}: ${o.message}` : (typeof o === 'object' && typeof o.message === 'string' ? o.message : String(o));
    const extra = o && typeof o === 'object' && typeof o.code === 'string' ? ` (${o.code})` : '';
    partes.push(m + extra);
    o = o && typeof o === 'object' ? o.cause : null;
  }
  return partes.join(' ← ').slice(0, 600);
}

/**
 * Manda ao site os erros com a mensagem inteira (POST /api/busca/erro, com o
 * token). Falhar aqui não derruba nada: o log público já tem o tipo.
 * @param {string} site
 * @param {string} slug '' quando o erro não é de um álbum
 * @param {{ tipo: string, mensagem: string, vezes: number }[]} erros
 */
export async function mandaErros(site, slug, erros) {
  const token = process.env.ROSTO_INDEXADOR_TOKEN || '';
  if (!token || !erros.length || process.env.ROSTO_SECO === '1') return;
  try {
    const r = await fetch(`${site}/api/busca/erro`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'X-Rosto-Indexador': token },
      body: JSON.stringify({ slug, erros: erros.slice(0, 10) }),
    });
    if (!r.ok) console.log(`Os erros não foram guardados no site: HTTP ${r.status}.`);
  } catch (e) {
    console.log(`Os erros não foram guardados no site: ${tipoDoErro(e)}.`);
  }
}

/**
 * O começo da volta num álbum: por que lê-lo ('' = nada mudou) e como ele está
 * agora. `null` = o site não disse (rota fora, ou site antigo): lê, por garantia.
 * @param {string} site @param {string} slug @param {string} token
 * @returns {Promise<{ porque: string, assinatura: string } | null>}
 */
async function comecaVolta(site, slug, token) {
  try {
    const r = await fetch(`${site}/api/busca/volta?slug=${encodeURIComponent(slug)}`, { headers: { 'User-Agent': UA, 'X-Rosto-Indexador': token } });
    if (!r.ok) return null;
    const j = /** @type {any} */ (await r.json());
    return j && typeof j.porque === 'string' ? { porque: j.porque, assinatura: typeof j.assinatura === 'string' ? j.assinatura : '' } : null;
  } catch { return null; }
}

/** O fim da volta: o álbum foi lido inteiro. Falhar aqui só repete a leitura. @param {string} site @param {string} slug @param {string} token @param {string} assinatura */
async function terminaVolta(site, slug, token, assinatura) {
  try {
    const r = await fetch(`${site}/api/busca/volta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'X-Rosto-Indexador': token },
      body: JSON.stringify({ slug, assinatura }),
    });
    if (!r.ok) console.log(`O fim da volta não foi anotado no site: HTTP ${r.status}.`);
  } catch (e) { console.log(`O fim da volta não foi anotado no site: ${tipoDoErro(e)}.`); }
}

/** O slug do álbum em processamento, para o erro que derruba a execução. */
let slugAtual = '';

/** @param {string} url @param {string} oQue rótulo para o erro (sem o endereço) */
async function pagina(url, oQue) {
  // Com ROSTO_INDEXADOR_TOKEN, lê também o álbum ainda em "Em breve" (antes do
  // lançamento, para o dono testar a busca).
  const token = process.env.ROSTO_INDEXADOR_TOKEN || '';
  const r = await fetch(url, { headers: { 'User-Agent': UA, ...(token ? { 'X-Rosto-Indexador': token } : {}) } });
  if (!r.ok) throw new ErroDoIndexador(`${oQue} HTTP ${r.status}`);
  return r.text();
}

/**
 * Todas as fotos visíveis do álbum, como ExternalImageId → id do Drive, e o
 * capítulo e o autor de cada uma (para a busca nas fotos e a moderação).
 * `completo: false` quando alguma página veio sem a lista de fotos, ou o álbum
 * veio vazio: aí NADA pode ser dado como "saiu do álbum" (ver o topo).
 * @param {string} site @param {string} slug
 * @returns {Promise<{ todas: Map<string, string>, info: Map<string, { cap: string, autor: string, k?: string }>, eventos: number, completo: boolean }>}
 */
async function fotosDoAlbum(site, slug) {
  const base = `${site}/galeria/${slug}`;
  const inicio = await pagina(base, 'página do álbum');
  /** @type {Map<string, string>} */
  const todas = new Map();
  /** @type {Map<string, { cap: string, autor: string, k?: string }>} */
  const info = new Map();
  const unica = fotosDaPagina(inicio);
  if (unica) {
    for (const id of unica.ids) { todas.set(idExterno('', id), id); info.set(id, { cap: '', autor: unica.autores.get(id) || '', k: unica.chaves.get(id) || '' }); }
    return { todas, info, eventos: 0, completo: todas.size > 0 };
  }
  const caps = capitulosDoIndice(inicio, slug);
  let completo = caps.length > 0;
  for (const cap of caps) {
    const p = fotosDaPagina(await pagina(`${base}/${cap}`, 'página de um evento'));
    // Página sem a lista (o Drive não respondeu para ela): leitura incompleta.
    if (!p) { completo = false; continue; }
    for (const id of p.ids) { todas.set(idExterno(cap, id), id); info.set(id, { cap, autor: p.autores.get(id) || '', k: p.chaves.get(id) || '' }); }
  }
  return { todas, info, eventos: caps.length, completo: completo && todas.size > 0 };
}

/**
 * Manda ao site o que a Rekognition leu (busca nas fotos e moderação) e as
 * fotos que saíram do álbum, em lotes. Precisa do ROSTO_INDEXADOR_TOKEN.
 * @param {string} site @param {string} slug
 * @param {any[]} itens @param {string[]} remover
 * @param {{ foto: string, cap: string }[]} [novas] rosto novo sem descrição: só para o aviso
 */
async function enviaBusca(site, slug, itens, remover, novas = []) {
  const token = process.env.ROSTO_INDEXADOR_TOKEN || '';
  if (!token) return { marcadas: 0 };
  let marcadas = 0;
  for (let i = 0; i < Math.max(itens.length, remover.length, novas.length); i += BUSCA_LOTE_MAX) {
    const r = await fetch(`${site}/api/busca/indexar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'X-Rosto-Indexador': token },
      body: JSON.stringify({ slug, itens: itens.slice(i, i + BUSCA_LOTE_MAX), remover: remover.slice(i, i + BUSCA_LOTE_MAX), novas: novas.slice(i, i + BUSCA_LOTE_MAX) }),
    });
    if (!r.ok) throw new ErroDoIndexador(`envio da busca HTTP ${r.status}`);
    const j = /** @type {any} */ (await r.json());
    marcadas += Number(j.marcadas) || 0;
  }
  return { marcadas };
}

// ---------------------------------------------------------------------------
// O estado: no site
// ---------------------------------------------------------------------------
/**
 * @typedef {{ vistas: Set<string>, descritas: Set<string>, qualidade: string, geracao: number, limpar: boolean, dia: string, noDia: number, quentes: Set<string>, quentesLarguras: string, ausentes: Map<string, string>, movidas: Set<string>, geracaoPedida: number, rosto: boolean, ocultas: Set<string>, leituras: string[] | null, progresso: { total: number, pendentes: number, semRosto?: boolean, maxDia?: number } | null, texto: boolean, tentativas: Map<string, number> }} Estado
 *   `geracao` e `limpar` são guardados; `geracaoPedida`, `rosto` e `ocultas`
 *   só vêm do site (o pedido antigo de refazer o índice, que desde a 6.0.0
 *   nada usa; se a busca pelo rosto está ligada no painel; as fotos ocultas no
 *   painel) e não são gravados de volta. `ausentes`: ID do Drive → o dia
 *   (AAAA-MM-DD, UTC) em que a foto sumiu do álbum; `movidas`: a chave de hoje
 *   (`capítulo:id`) das fotos indexadas noutro capítulo (v6.0.0).
 */

/** @param {Map<string, string>} m */
const listaDeAusentes = m => [...m].map(([id, dia]) => `${id}@${dia}`).sort();

/** @param {Map<string, number>} m */
const listaDeTentativas = m => [...m].map(([id, n]) => `${id}@${n}`).sort();

/** @param {Estado} e */
// `progresso` é só a conta (total e pendentes): o instante em que foi contada é
// carimbado pelo site, quando a conta muda.
const textoDoEstado = e => JSON.stringify({ vistas: [...e.vistas].sort(), descritas: [...e.descritas].sort(), qualidade: e.qualidade, geracao: e.geracao, limpar: e.limpar, dia: e.dia, noDia: e.noDia, quentes: [...e.quentes].sort(), quentesLarguras: e.quentesLarguras, ausentes: listaDeAusentes(e.ausentes), movidas: [...e.movidas].sort(), tentativas: listaDeTentativas(e.tentativas), progresso: e.progresso ? { total: e.progresso.total, pendentes: e.progresso.pendentes, semRosto: e.progresso.semRosto, maxDia: e.progresso.maxDia } : null });

/**
 * Dias inteiros entre duas datas AAAA-MM-DD (0 se alguma for inválida).
 * @param {string} de @param {string} ate
 */
export function diasEntre(de, ate) {
  const a = Date.parse(`${de}T00:00:00Z`), b = Date.parse(`${ate}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.floor((b - a) / 86_400_000) : 0;
}

/**
 * Onde o estado de um álbum é lido e gravado. Grava só quando mudou (uma
 * execução sem foto nova não escreve nada).
 * @param {{ site: string, slug: string, token: string }} o
 */
function guardaDoEstado(o) {
  let gravado = '';
  return {
    /** @returns {Promise<Estado>} */
    async le() {
      const r = await fetch(`${o.site}/api/busca/estado?slug=${encodeURIComponent(o.slug)}`, { headers: { 'User-Agent': UA, 'X-Rosto-Indexador': o.token } });
      // Sem o estado NÃO se segue: indexar "do zero" pagaria de novo por
      // cada foto. A execução para, e a próxima tenta outra vez.
      if (!r.ok) throw new ErroDoIndexador(`leitura do estado HTTP ${r.status}`);
      /** @type {any} */
      const bruto = await r.json();
      const progressoDoSite = bruto && bruto.progresso;
      const lista = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
      /** @type {Estado} */
      const numero = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
      const estado = {
        vistas: new Set(lista(bruto && bruto.vistas)), descritas: new Set(lista(bruto && bruto.descritas)), qualidade: bruto && typeof bruto.qualidade === 'string' ? bruto.qualidade : '',
        dia: bruto && typeof bruto.dia === 'string' ? bruto.dia : '', noDia: numero(bruto && bruto.noDia), quentes: new Set(lista(bruto && bruto.quentes)),
        quentesLarguras: bruto && typeof bruto.quentesLarguras === 'string' ? bruto.quentesLarguras : '',
        geracao: numero(bruto && bruto.geracao), limpar: !!bruto && bruto.limpar === true,
        geracaoPedida: numero(bruto && bruto.geracaoPedida),
        // Só um `false` dito pelo site desliga: site antigo (sem o campo) segue indexando.
        rosto: !(bruto && bruto.rosto === false),
        // Idem: busca nas fotos desligada não paga leitura (leiturasDoProjeto).
        texto: !(bruto && bruto.texto === false),
        ausentes: new Map(lista(bruto && bruto.ausentes).map(x => x.split('@')).filter(p => p.length === 2 && ID_RE.test(p[0]) && /^\d{4}-\d{2}-\d{2}$/.test(p[1])).map(([id, dia]) => [id, dia])),
        movidas: new Set(lista(bruto && bruto.movidas)),
        tentativas: new Map(lista(bruto && bruto.tentativas).map(x => x.split('@')).filter(p => p.length === 2 && ID_RE.test(p[0]) && numero(Number(p[1]))).map(([id, n]) => [id, Number(n)])),
        // Site antigo (sem o campo): nenhuma foto sai na hora.
        ocultas: new Set(lista(bruto && bruto.ocultas)),
        // Leituras escolhidas pelo projeto (buscaLeituras); null = sem campo, vale a global.
        leituras: Array.isArray(bruto && bruto.leituras) ? lista(bruto.leituras) : null,
        progresso: progressoDoSite && typeof progressoDoSite === 'object' ? { total: numero(progressoDoSite.total), pendentes: numero(progressoDoSite.pendentes), ...(progressoDoSite.semRosto === true ? { semRosto: true } : {}), ...(numero(progressoDoSite.maxDia) ? { maxDia: numero(progressoDoSite.maxDia) } : {}) } : null,
      };
      gravado = textoDoEstado(estado);
      return estado;
    },
    /** @param {Estado} estado */
    async grava(estado) {
      const texto = textoDoEstado(estado);
      if (texto === gravado) return;
      const r = await fetch(`${o.site}/api/busca/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'X-Rosto-Indexador': o.token },
        body: JSON.stringify({ slug: o.slug, vistas: [...estado.vistas], descritas: [...estado.descritas], qualidade: estado.qualidade, geracao: estado.geracao, limpar: estado.limpar, dia: estado.dia, noDia: estado.noDia, quentes: [...estado.quentes], quentesLarguras: estado.quentesLarguras, ausentes: listaDeAusentes(estado.ausentes), movidas: [...estado.movidas], ...(estado.tentativas.size ? { tentativas: listaDeTentativas(estado.tentativas) } : {}), progresso: estado.progresso }),
      });
      if (!r.ok) throw new ErroDoIndexador(`gravação do estado HTTP ${r.status}`);
      gravado = texto;
    },
  };
}

const espera = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));

/**
 * A foto para indexar: 2400 px (rosto pequeno em foto de grupo ainda tem
 * pixels para a Rekognition). O Drive devolve no formato do original, e PNG
 * ou foto muito detalhada passa do teto de 5 MB da API mesmo a 1600 px; daí
 * em diante pede JPEG (`-rj`) e desce de tamanho até caber.
 * @param {string} id
 */
async function miniatura(id) {
  for (const t of ['w2400', 'w2400-rj', 'w1600-rj', 'w1200-rj', 'w800-rj']) {
    const r = await fetch(`https://lh3.googleusercontent.com/d/${id}=${t}`, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new ErroDoIndexador(`miniatura HTTP ${r.status}`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length <= 5_000_000) return bytes;
  }
  throw new ErroDoIndexador('miniatura acima de 5 MB');
}

/** Chamada com nova tentativa quando a AWS pede calma. @type {typeof rekognition} */
async function aws(cred, op, corpo) {
  for (let i = 0; ; i++) {
    try {
      return await rekognition(cred, op, corpo);
    } catch (e) {
      if (i < 5 && e instanceof ErroAws && /Throttling|ProvisionedThroughput/.test(e.tipo)) { await espera(PASSO_MS * 4 * 2 ** i); continue; }
      throw e;
    }
  }
}

/** Os rostos já no índice: ExternalImageId → FaceIds. */
async function rostosIndexados(cred, colecao) {
  /** @type {Map<string, string[]>} */
  const mapa = new Map();
  let NextToken;
  do {
    const r = await aws(cred, 'ListFaces', { CollectionId: colecao, MaxResults: 4096, ...(NextToken ? { NextToken } : {}) });
    for (const f of r.Faces || []) {
      const k = String(f.ExternalImageId || '');
      mapa.set(k, [...(mapa.get(k) || []), f.FaceId]);
    }
    NextToken = r.NextToken;
  } while (NextToken);
  return mapa;
}

// O intervalo entre o começo de uma foto e o da seguinte: com PARALELAS fotos
// ao mesmo tempo, cada operação fica em no máximo 4 por segundo (a cota padrão
// é 5/s). ROSTO_PASSO_MS existe para os testes.
/**
 * Quais leituras da "busca nas fotos" o indexador faz em cada foto nova.
 * Cada uma é uma chamada paga ao Rekognition (US$ 0,0013 em São Paulo, 11/2026):
 * - `texto` (DetectText): palavras visíveis, como número de camisa e faixa;
 * - `coisas` (DetectLabels): objetos e cenas, como "bolo" e "palco";
 * - `moderacao` (DetectModerationLabels): avisa o dono da foto imprópria que
 *   a turma mandar (nada é escondido sozinho, v3.8.12).
 * Vem da variável ROSTO_LEITURAS ("texto,moderacao"); vazia, as três. Nome
 * desconhecido é ignorado, e uma lista só de nomes desconhecidos vale como
 * vazia, para um erro de digitação não desligar a moderação sem ninguém ver.
 * @param {string|undefined} valor
 * @returns {Set<'texto'|'coisas'|'moderacao'>}
 */
export function leiturasDaBusca(valor) {
  const todas = /** @type {const} */ (['texto', 'coisas', 'moderacao']);
  const pedidas = String(valor || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const validas = todas.filter(l => pedidas.includes(l));
  return new Set(validas.length ? validas : todas);
}

/**
 * As leituras de UM projeto. O campo `buscaLeituras` do projeto (vem na resposta
 * de /api/busca/estado, como `leituras`) vence a global: `texto` e `coisas`
 * são as que o projeto escolheu. Sem o campo (projeto antigo), vale a global.
 * `moderacao` é sempre a global, nunca por projeto.
 * @param {string[] | null | undefined} doProjeto
 * @param {Set<'texto'|'coisas'|'moderacao'>} global
 * @returns {Set<'texto'|'coisas'|'moderacao'>}
 */
export function leiturasDoProjeto(doProjeto, global, textoLigado) {
  // Busca nas fotos desligada no painel (o site manda `texto: false`): ler
  // texto e coisas só gastaria, ninguém consulta. Sem o campo (site antigo),
  // segue como antes.
  if (textoLigado === false) return new Set(global.has('moderacao') ? ['moderacao'] : []);
  if (!Array.isArray(doProjeto)) return global;
  /** @type {('texto'|'coisas'|'moderacao')[]} */
  const escolhidas = ['texto', 'coisas'].filter(l => doProjeto.includes(l));
  if (global.has('moderacao')) escolhidas.push('moderacao');
  return new Set(escolhidas);
}

const PASSO_MS = Number.isFinite(Number(process.env.ROSTO_PASSO_MS)) && process.env.ROSTO_PASSO_MS !== undefined && process.env.ROSTO_PASSO_MS !== '' ? Number(process.env.ROSTO_PASSO_MS) : 250;
const PARALELAS = 4;
// Sem lote de leituras para mandar, o progresso é gravado a cada tantas fotos:
// se o job cair, a conta do teto e as fotos sem rosto não são pagas de novo.
const GRAVA_A_CADA = 100;
// Uma leitura recusada sempre fazia as outras da mesma foto serem pagas de novo
// a cada volta: na 3ª, fica o que deu certo.
const LEITURA_TENTATIVAS = 3;

/** A AWS recusou o pedido em si (não é pico nem falha passageira dela). @param {unknown} e */
const recusaDaAws = e => tipoDoErro(e).startsWith('AWS ') && !/Throttl|Throughput|LimitExceeded|InternalServer|ServiceUnavailable|Timeout/.test(tipoDoErro(e));

/**
 * Uma volta por todos os álbuns de ROSTO_SLUGS.
 * @returns {Promise<boolean>} sobrou trabalho que outra volta já consegue fazer
 */
export async function principal() {
  const cred = {
    chave: process.env.AWS_ACCESS_KEY_ID || '',
    segredo: process.env.AWS_SECRET_ACCESS_KEY || '',
    regiao: process.env.AWS_REGION || ROSTO_REGIAO_PADRAO,
  };
  const slugs = String(process.env.ROSTO_SLUGS || '').split(',').map(s => s.trim()).filter(s => /^[a-z0-9][a-z0-9-]*$/.test(s));
  const site = (process.env.ROSTO_SITE || 'https://fotos.lucafchala.com').replace(/\/+$/, '');
  const token = process.env.ROSTO_INDEXADOR_TOKEN || '';
  const maxNovas = Number(process.env.ROSTO_MAX_NOVAS) || 3000;
  const maxDia = Number(process.env.ROSTO_MAX_DIA) || ROSTO_FOTOS_POR_DIA;
  const maxAquece = process.env.ROSTO_AQUECE === '0' ? 0 : AQUECE_FOTOS_POR_EXECUCAO;
  const seco = process.env.ROSTO_SECO === '1';
  const inicio = Date.now();
  const limiteMs = (Number(process.env.ROSTO_MAX_MINUTOS) || 35) * 60000;
  const acabouOTempo = () => Date.now() - inicio > limiteMs;
  // Busca nas fotos (v3.7): texto, coisas e moderação, uma vez por foto.
  // ROSTO_DESCREVER=0 desliga as três (só rostos); ROSTO_LEITURAS escolhe
  // quais rodam (ver leiturasDaBusca).
  const leituras = leiturasDaBusca(process.env.ROSTO_LEITURAS);
  const descrever = process.env.ROSTO_DESCREVER !== '0' && !!token && leituras.size > 0;
  if (!slugs.length) { console.log('ROSTO_SLUGS vazio: nada a fazer.'); return false; }
  if (!seco && (!cred.chave || !cred.segredo)) throw new ErroDoIndexador('faltam AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY');
  // Sem o token não há onde ler nem guardar o estado: ver o topo.
  if (!seco && !token) throw new ErroDoIndexador('falta ROSTO_INDEXADOR_TOKEN (sem ele o estado não tem onde ficar)');

  let sobrou = false;
  for (const [n, slug] of slugs.entries()) {
    // O rótulo do álbum no log: a posição na lista, nunca o slug.
    const album = `álbum ${n + 1} de ${slugs.length}`;
    slugAtual = slug;
    const col = colecoes(slug).principal;
    // Antes de ler o álbum: o que mudar durante a leitura fica para a próxima volta.
    const volta = seco ? null : await comecaVolta(site, slug, token);
    if (volta && !volta.porque && process.env.ROSTO_TUDO !== '1') { console.log(`${album}: nada mudou desde a última volta.`); continue; }
    const { todas: fotos, info, eventos, completo } = await fotosDoAlbum(site, slug);
    console.log(`${album}: ${fotos.size} fotos${eventos ? ` em ${eventos} eventos` : ''}.`);
    if (seco) continue;
    const guarda = guardaDoEstado({ site, slug, token });
    const estado = await guarda.le();
    // Leituras deste projeto (ver leiturasDoProjeto): só fotos novas seguem a regra.
    const leiturasAqui = leiturasDoProjeto(estado.leituras, leituras, estado.texto);
    const descreveAqui = descrever && leiturasAqui.size > 0;
    // Busca pelo rosto desligada no painel (v3.8.9): nenhum rosto é indexado e
    // a coleção nem é criada. O índice que existe fica, menos os rostos de foto
    // oculta ou fora do álbum (abaixo). A busca nas fotos (texto e moderação) segue, se estiver ligada aqui.
    const comRosto = estado.rosto;
    if (!comRosto) console.log(`${album}: busca pelo rosto desligada no painel; nenhum rosto é indexado.`);
    if (comRosto) {
      try { await aws(cred, 'CreateCollection', { CollectionId: col }); console.log(`${album}: coleção criada.`); } catch (e) {
        if (!(e instanceof ErroAws && e.tipo === 'ResourceAlreadyExistsException')) throw e;
      }
    }
    /** @type {Map<string, string[]>} */
    // Desligada, a lista ainda é lida se o álbum já teve rosto ou tem foto
    // oculta: o rosto de foto oculta ou removida sai do índice mesmo assim.
    const indexados = comRosto ? await rostosIndexados(cred, col)
      : estado.vistas.size || estado.ocultas.size
        ? await rostosIndexados(cred, col).catch(e => { if (e instanceof ErroAws && e.tipo === 'ResourceNotFoundException') return /** @type {Map<string, string[]>} */ (new Map()); throw e; })
        : new Map();
    // As marcas de quem saiu da busca (src/rosto.js) moram no mesmo índice e
    // NUNCA são apagadas aqui. Só o dono as tira (desfazer, no painel).
    indexados.delete(MARCA_SAIU);
    // O índice NUNCA é apagado de uma vez (v6.0.0; ver o topo). Antes da 6.0.0,
    // aqui morava o "refazer o índice": filtro de qualidade novo ou saída
    // desfeita no painel apagavam TODOS os rostos para indexar de novo. As
    // duas marcas seguem gravadas, por compatibilidade, e nada as usa.
    if (comRosto) {
      estado.qualidade = QUALIDADE;
      estado.geracao = Math.max(estado.geracao, estado.geracaoPedida);
      await guarda.grava(estado);
    }
    const vistas = estado.vistas;
    for (const k of indexados.keys()) vistas.add(k);
    const descritas = estado.descritas;
    const idsNoAlbum = new Set(fotos.values());
    // A foto é a do Drive (o ID), não a chave `capítulo:id`: o capítulo vem do
    // nome da pasta e muda quando o dono a renomeia. As chaves com que cada
    // foto foi processada (as dos rostos no índice e as de `vistas`):
    /** @type {Map<string, string[]>} */
    const chavesPorId = new Map();
    for (const k of vistas) {
      const x = lerIdExterno(k);
      if (x) chavesPorId.set(x.id, [...(chavesPorId.get(x.id) || []), k]);
    }
    const hojeUtc = new Date().toISOString().slice(0, 10);

    // Quem sai do índice nesta execução: a foto OCULTA no painel (na hora: é
    // o que a Política promete) e a que está fora do álbum há
    // ROSTO_AUSENTE_DIAS. Foto que só sumiu da lista entra em `ausentes` e
    // guarda rostos e descrição; o site já a tira das buscas.
    /** @type {Set<string>} */
    const saem = new Set();
    let sumiramAgora = 0;
    const processadas = new Set([...chavesPorId.keys(), ...descritas]);
    for (const id of processadas) {
      if (idsNoAlbum.has(id)) continue;
      if (estado.ocultas.has(id)) { saem.add(id); continue; }
      // "Saiu do álbum" só com o álbum lido INTEIRO (ver o topo).
      if (!completo) continue;
      const desde = estado.ausentes.get(id);
      if (!desde) { estado.ausentes.set(id, hojeUtc); sumiramAgora++; } else if (diasEntre(desde, hojeUtc) >= ROSTO_AUSENTE_DIAS) saem.add(id);
    }
    const ausentesAntes = new Map(estado.ausentes);
    // Voltou ao álbum (ou já saiu do índice): deixa de ser ausente.
    for (const id of [...estado.ausentes.keys()]) if (idsNoAlbum.has(id) || saem.has(id) || !processadas.has(id)) estado.ausentes.delete(id);
    // Mudou de capítulo: nada é apagado nem indexado de novo; o site troca o
    // capítulo nos resultados. Só com o álbum inteiro (senão a lista sairia curta).
    const movidasAntes = [...estado.movidas].sort().join('\n');
    if (completo) {
      estado.movidas = new Set();
      for (const [k, id] of fotos) {
        const chaves = chavesPorId.get(id);
        // A mesma foto em dois capítulos não é "movida": uma chave dela segue no álbum.
        if (chaves && !chaves.some(c => fotos.has(c))) estado.movidas.add(k);
      }
    }
    if (sumiramAgora) console.log(`${album}: ${sumiramAgora} fotos sumiram do álbum; rostos e descrição ficam guardados por ${ROSTO_AUSENTE_DIAS} dias (se voltarem, nada é refeito).`);
    if (estado.movidas.size && [...estado.movidas].sort().join('\n') !== movidasAntes) console.log(`${album}: ${estado.movidas.size} fotos estão noutro capítulo (pasta renomeada ou foto movida); nada é apagado nem indexado de novo.`);
    /** @type {{ tipo: string, mensagem: string, vezes: number }[]} */
    const avisos = [];
    if (sumiramAgora >= ROSTO_AUSENTES_AVISO) {
      avisos.push({ tipo: 'fotos sumiram do álbum', vezes: sumiramAgora, mensagem: `${sumiramAgora} fotos sumiram do álbum de uma vez. Os rostos e a descrição delas ficam guardados por ${ROSTO_AUSENTE_DIAS} dias e elas já não aparecem nas buscas. Confira se a pasta (ou a subpasta de um autor) perdeu o compartilhamento ou foi movida: se as fotos voltarem nesse prazo, nada é indexado de novo.` });
    }

    if (saem.size) {
      const apagar = [...indexados].filter(([k]) => { const x = lerIdExterno(k); return !!x && saem.has(x.id); }).flatMap(([, ids]) => ids);
      for (let i = 0; i < apagar.length; i += 4096) await aws(cred, 'DeleteFaces', { CollectionId: col, FaceIds: apagar.slice(i, i + 4096) });
      if (apagar.length) console.log(`${album}: ${apagar.length} rostos apagados (fotos ocultas no painel, ou fora do álbum há ${ROSTO_AUSENTE_DIAS} dias).`);
    }
    if (!completo) console.log(`${album}: leitura incompleta do álbum; nenhuma foto é dada como fora do álbum nesta execução.`);
    // Quem saiu do índice é esquecido: se voltar (o dono desfez o "ocultar"), é foto nova.
    for (const id of saem) for (const k of chavesPorId.get(id) || []) vistas.delete(k);
    /** @type {Set<string>} os IDs já processados que continuam no álbum */
    const idsVistos = new Set([...chavesPorId.keys()].filter(id => !saem.has(id)));

    // Uma foto entra se falta o rosto OU (com a busca ligada) a descrição.
    const faltaRosto = (/** @type {string} */ id) => comRosto && !idsVistos.has(id);
    // O teto do dia (ROSTO_FOTOS_POR_DIA): o que esta execução ainda pode
    // processar hoje (UTC). A conta é gravada com o progresso.
    const hoje = hojeUtc;
    const jaHoje = estado.dia === hoje ? estado.noDia : 0;
    const restaHoje = Math.max(0, maxDia - jaHoje);
    // A mesma foto em dois capítulos entra uma vez só: seria paga duas.
    /** @type {Map<string, string>} ID → a primeira chave dela */
    const primeiraChave = new Map();
    for (const [k, id] of fotos) if (!primeiraChave.has(id)) primeiraChave.set(id, k);
    const umaPorFoto = [...primeiraChave].map(([id, k]) => /** @type {[string, string]} */ ([k, id]));
    const pendentes = umaPorFoto.filter(([, id]) => faltaRosto(id) || (descreveAqui && !descritas.has(id)));
    const novas = pendentes.slice(0, Math.min(maxNovas, restaHoje));
    // Quanto falta da leitura dos rostos (o que o painel mostra): só as fotos
    // sem rosto indexado; a descrição (texto, coisas) não entra nessa conta.
    const pendentesRosto = comRosto ? umaPorFoto.filter(([, id]) => faltaRosto(id)) : [];
    let indexadasAgora = 0;
    if (pendentes.length > novas.length && restaHoje < maxNovas) console.log(`${album}: teto do dia (${maxDia} fotos): ${pendentes.length - novas.length} ficam para depois.`);
    // Só quem vai processar algo mexe na conta: execução sem foto nova não grava nada.
    if (novas.length) { estado.dia = hoje; estado.noDia = jaHoje; }
    // Vai indexar rostos: a limpeza dos de quem saiu da busca (no fim) fica
    // DEVIDA desde já, e gravada — se a execução cair no meio, a próxima limpa.
    if (novas.some(([, id]) => faltaRosto(id)) && !estado.limpar) { estado.limpar = true; await guarda.grava(estado); }
    let rostos = 0;
    /** @type {Map<string, number>} as falhas, por tipo (nunca por foto) */
    const falhas = new Map();
    /** @type {Map<string, string>} a 1ª mensagem inteira de cada tipo: só para o site, nunca para o log */
    const primeiraMensagem = new Map();
    /** @type {any[]} */
    let lote = [];
    // Sem leitura nenhuma para mandar, o site ainda precisa saber que chegaram
    // rostos novos: é daí que saem o aviso no celular e o "Ver minhas fotos".
    /** @type {{ foto: string, cap: string }[]} */
    let soRosto = [];
    let marcadas = 0;
    // O que esta volta conseguiu, para saber se vale outra em seguida.
    let andou = 0;
    // Até PARALELAS fotos ao mesmo tempo, começando uma a cada PASSO_MS.
    let parou = false;
    /** @param {unknown} e */
    const contaFalha = e => {
      // Só o TIPO entra na contagem: a chave da foto e a mensagem não vão ao log.
      const tipo = tipoDoErro(e);
      falhas.set(tipo, (falhas.get(tipo) || 0) + 1);
      if (!primeiraMensagem.has(tipo)) primeiraMensagem.set(tipo, mensagemDoErro(e));
    };
    // Uma gravação por vez (duas juntas podiam chegar fora de ordem). Se o site
    // não guarda o estado, não se começa foto nova: seria pagar sem anotar.
    let semGravar = 0, naoGravou = false;
    let fila = Promise.resolve();
    const gravaProgresso = () => {
      semGravar = 0;
      fila = fila.then(() => guarda.grava(estado)).catch(e => { naoGravou = true; contaFalha(e); });
      return fila;
    };
    // O envio que falha não derruba o processo. A foto só entra em `descritas`
    // depois que o site recebeu: o lote é tentado de novo no fim e, se falhar
    // outra vez, a próxima execução relê. Enquanto isso não se paga leitura nova.
    let descrevendo = descreveAqui;
    /** @type {{ itens: any[], novas: { foto: string, cap: string }[] }} */
    const atrasado = { itens: [], novas: [] };
    /** @param {any[]} itens @param {string[]} remover @param {{ foto: string, cap: string }[]} novos */
    const envia = async (itens, remover, novos) => {
      try {
        const r = await enviaBusca(site, slug, itens, remover, novos);
        marcadas += r.marcadas;
        for (const i of itens) descritas.add(i.foto);
        andou += itens.length;
        return true;
      } catch (e) {
        contaFalha(e);
        descrevendo = false;
        return false;
      }
    };
    /** @param {string} k @param {string} id */
    const processa = async (k, id) => {
      try {
        const bytes = await miniatura(id);
        const imagem = { Bytes: base64(bytes) };
        // A foto fica "vista" assim que o IndexFaces responde, mesmo que uma
        // leitura da descrição falhe depois: senão a próxima execução pagava
        // o IndexFaces de novo (a foto sem rosto não aparece no ListFaces).
        const indexa = !faltaRosto(id) ? null : aws(cred, 'IndexFaces', { CollectionId: col, Image: imagem, ExternalImageId: k, MaxFaces: 100, QualityFilter: QUALIDADE, DetectionAttributes: [] })
          .then(/** @param {any} r */ r => {
            const n = (r && r.FaceRecords || []).length;
            rostos += n; vistas.add(k); indexadasAgora++; andou++;
            // Com leitura ligada, quem anuncia a foto é o item descrito.
            if (n && !descreveAqui && !descritas.has(id)) soRosto.push({ foto: id, cap: (info.get(id) || { cap: '' }).cap });
            return r;
          });
        // Cada chamada vale por si: a que falha não joga fora as outras, já pagas.
        const respostas = await Promise.allSettled([
          indexa,
          descrevendo && leiturasAqui.has('texto') && !descritas.has(id) ? aws(cred, 'DetectText', { Image: imagem }) : null,
          descrevendo && leiturasAqui.has('coisas') && !descritas.has(id) ? aws(cred, 'DetectLabels', { Image: imagem, MaxLabels: 30, MinConfidence: 70 }) : null,
          descrevendo && leiturasAqui.has('moderacao') && !descritas.has(id) ? aws(cred, 'DetectModerationLabels', { Image: imagem, MinConfidence: 70 }) : null,
        ]);
        const falha = respostas.find(r => r.status === 'rejected');
        if (falha) contaFalha(falha.reason);
        const leiturasDela = respostas.slice(1);
        const [texto, rotulos, moderacao] = leiturasDela.map(r => (r.status === 'fulfilled' ? r.value : null));
        if (texto || rotulos || moderacao) {
          let completa = leiturasDela.every(r => r.status === 'fulfilled');
          if (!completa && leiturasDela.some(r => r.status === 'rejected' && recusaDaAws(r.reason))) {
            const vezes = (estado.tentativas.get(id) || 0) + 1;
            estado.tentativas.set(id, vezes);
            completa = vezes >= LEITURA_TENTATIVAS;
          }
          if (completa) {
            estado.tentativas.delete(id);
            const d = descreveFoto({ texto, rotulos, moderacao });
            const i = info.get(id) || { cap: '', autor: '' };
            lote.push({ foto: id, cap: i.cap, autor: i.autor, ...d });
          }
        }
      } catch (e) {
        contaFalha(e);
      }
      semGravar++;
      if (lote.length >= BUSCA_LOTE_MAX || soRosto.length >= BUSCA_LOTE_MAX) {
        const envio = lote; lote = [];
        const novos = soRosto; soRosto = [];
        if (!await envia(envio, [], novos)) { atrasado.itens.push(...envio); atrasado.novas.push(...novos); }
        // Progresso gravado a cada lote: se o job cair, o que foi feito fica.
        await gravaProgresso();
      } else if (semGravar >= GRAVA_A_CADA) await gravaProgresso();
    };
    /** @type {Set<Promise<void>>} */
    const emCurso = new Set();
    let feitas = 0;
    for (const [k, id] of novas) {
      if (acabouOTempo()) { parou = true; break; }
      while (emCurso.size >= PARALELAS) await Promise.race(emCurso);
      if (naoGravou) break;
      if (!faltaRosto(id) && !descrevendo) continue;
      const t = processa(k, id).finally(() => { emCurso.delete(t); });
      emCurso.add(t);
      feitas++;
      estado.noDia++;
      if (feitas % 100 === 0) console.log(`${album}: ${feitas} de ${novas.length}…`);
      await espera(PASSO_MS);
    }
    await Promise.all(emCurso);
    if (parou) console.log(`${album}: limite de tempo: ${feitas} de ${novas.length} nesta execução; a próxima continua.`);
    // O que sobrou do lote, e as fotos que saíram do índice nesta execução (a
    // busca nas fotos as esquece). A que só sumiu fica na tabela, e o site a
    // tira dos resultados (`ausentes`).
    const remover = [...saem].filter(id => descritas.has(id));
    const restoItens = [...atrasado.itens, ...lote];
    const restoNovas = [...atrasado.novas, ...soRosto];
    const enviado = !(restoItens.length || remover.length || restoNovas.length) || await envia(restoItens, remover, restoNovas);
    // A retirada que o site não recebeu fica anotada, para a próxima mandar.
    const porRemover = new Set(enviado ? [] : remover);
    for (const id of porRemover) {
      const desde = ausentesAntes.get(id);
      if (desde) estado.ausentes.set(id, desde);
    }
    // Quem saiu da busca não volta pelas fotos novas (v3.8.9): os rostos
    // parecidos com cada marca são apagados. Roda quando esta execução indexou
    // rostos ou quando uma anterior ficou devendo a limpeza. As marcas são
    // lidas DE NOVO aqui: quem saiu durante esta execução entra (a saída, no
    // site, só apaga o que já estava no índice naquele instante).
    if (comRosto && (rostos > 0 || estado.limpar)) {
      const marcas = (await rostosIndexados(cred, col)).get(MARCA_SAIU) || [];
      const limpos = await limpaRostosDeQuemSaiu((op, corpo) => aws(cred, op, corpo), col, marcas);
      estado.limpar = false;
      if (limpos) console.log(`${album}: ${limpos} rostos apagados (de quem saiu da busca).`);
    }
    // Esquece só o que saiu do índice (se voltar, é foto nova). A foto que só
    // sumiu continua em `vistas` e `descritas`: voltando, nada é pago de novo.
    for (const id of saem) if (!porRemover.has(id)) descritas.delete(id);
    for (const id of [...estado.tentativas.keys()]) if (saem.has(id)) estado.tentativas.delete(id);
    // As miniaturas no R2 do site não custam AWS: a que saiu da lista é
    // aquecida de novo se voltar.
    if (completo) for (const id of [...estado.quentes]) if (!idsNoAlbum.has(id)) estado.quentes.delete(id);
    // Aquece as miniaturas no R2 do site (ver AQUECE_LARGURAS): cada foto que
    // ainda não foi aquecida é pedida ao site nas larguras do celular. Só com o
    // token (é ele que abre o álbum ainda fechado) e enquanto há tempo.
    if (token) {
      // A lista de larguras mudou (v3.9.3): a foto "quente" só tinha as
      // larguras antigas. Recomeça; as que já estavam no R2 saem de lá, sem Google.
      const larguras = AQUECE_LARGURAS.join(',');
      if (estado.quentesLarguras !== larguras) { estado.quentes.clear(); estado.quentesLarguras = larguras; }
      const frias = [...idsNoAlbum].filter(id => !estado.quentes.has(id)).slice(0, maxAquece);
      let aquecidas = 0, semAquecer = 0;
      /** @param {string} id */
      const aquece = async id => {
        const k = (info.get(id) || {}).k || '';
        let ok = !!k;
        for (const w of ok ? AQUECE_LARGURAS : []) {
          try {
            const r = await fetch(`${site}/f/${id}/${w}?k=${encodeURIComponent(k)}`, { headers: { 'User-Agent': UA, 'X-Rosto-Indexador': token } });
            await r.arrayBuffer();
            if (!r.ok) ok = false;
          } catch { ok = false; }
        }
        if (ok) { estado.quentes.add(id); aquecidas++; andou++; } else semAquecer++;
      };
      /** @type {Set<Promise<void>>} */
      const aquecendo = new Set();
      for (const id of frias) {
        if (acabouOTempo()) break;
        while (aquecendo.size >= PARALELAS) await Promise.race(aquecendo);
        const t = aquece(id).finally(() => { aquecendo.delete(t); });
        aquecendo.add(t);
        await espera(PASSO_MS);
      }
      await Promise.all(aquecendo);
      if (aquecidas || semAquecer) console.log(`${album}: miniaturas aquecidas: ${aquecidas} fotos${semAquecer ? `, ${semAquecer} ficaram para a próxima` : ''}.`);
    }
    // Progresso: o total do álbum e o que ainda falta depois desta execução (o
    // instante é carimbado pelo site). Só conta com o álbum lido INTEIRO e com
    // fotos: lista pela metade daria um total errado. Sem a busca pelo rosto a
    // conta é das leituras: sem ela o cron do site dispararia sem fim.
    if (completo && fotos.size) {
      const restam = comRosto
        ? Math.max(0, pendentesRosto.length - indexadasAgora)
        : descreveAqui ? umaPorFoto.filter(([, id]) => !descritas.has(id)).length : 0;
      estado.progresso = { total: fotos.size, pendentes: restam, ...(comRosto ? {} : { semRosto: true }), ...(maxDia !== ROSTO_FOTOS_POR_DIA ? { maxDia } : {}) };
      if (comRosto) console.log(`${album}: leitura dos rostos: ${fotos.size - restam} de ${fotos.size} fotos (${Math.floor((fotos.size - restam) * 100 / fotos.size)}%).`);
    }
    await guarda.grava(estado);
    // Lido pela metade não conta como volta: o site pede outra.
    if (completo && volta && volta.assinatura) await terminaVolta(site, slug, token, volta.assinatura);
    const faltaFoto = feitas < pendentes.length && estado.noDia < maxDia;
    const faltaAquecer = !!token && maxAquece > 0 && [...idsNoAlbum].some(id => !estado.quentes.has(id));
    if (andou && !naoGravou && (faltaFoto || faltaAquecer)) sobrou = true;
    const totalDeFalhas = [...falhas.values()].reduce((a, b) => a + b, 0);
    console.log(`${album}: ${feitas} fotos processadas, ${rostos} rostos indexados, ${totalDeFalhas} falhas.`);
    if (totalDeFalhas) console.log(`${album}: falhas por tipo: ${[...falhas].sort((a, b) => b[1] - a[1]).map(([t, q]) => `${t} × ${q}`).join(', ')}.`);
    if (totalDeFalhas || avisos.length) await mandaErros(site, slug, [...avisos, ...[...falhas].sort((a, b) => b[1] - a[1]).map(([tipo, vezes]) => ({ tipo, vezes, mensagem: primeiraMensagem.get(tipo) || '' }))]);
    if (descreveAqui) console.log(`${album}: busca nas fotos: ${marcadas} marcadas pela moderação (só o dono é avisado).`);
  }
  return sobrou;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Só o tipo do erro: a mensagem crua pode levar o endereço de uma página.
  // A mensagem inteira vai só ao site (mandaErros), para o painel.
  const fim = Date.now() + (Number(process.env.ROSTO_TOTAL_MINUTOS) || 0) * 60_000;
  const voltas = async () => { while (await principal() && Date.now() < fim) console.log('Ainda sobrou trabalho: outra volta.'); };
  voltas().catch(async e => {
    console.error(`O indexador parou: ${tipoDoErro(e)}.`);
    const site = (process.env.ROSTO_SITE || 'https://fotos.lucafchala.com').replace(/\/+$/, '');
    await mandaErros(site, slugAtual, [{ tipo: tipoDoErro(e), mensagem: mensagemDoErro(e), vezes: 1 }]);
    process.exit(1);
  });
}
