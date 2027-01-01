// Durable Objects: Counter (todos os contadores num objeto, com a série por dia) e
// RateLimiter (janela fixa, balde de fichas, lease e a vez de gravar).

import { DurableObject } from 'cloudflare:workers';
import { toCount } from './contadores.js';
import { hojeEmSaoPaulo, diaMenos } from './datas.js';
import { METRICAS_RETENCAO_DIAS } from './config.js';

// ---------------------------------------------------------------------------
// Série por dia (v2, #215)
// ---------------------------------------------------------------------------
// Além do total (`views:<slug>`), cada incremento soma no balde do DIA de São
// Paulo: `d:<AAAA-MM-DD>:<chave do total>` — por exemplo
// `d:2026-10-10:views:formatura`. O dia vem PRIMEIRO na chave de propósito:
// podar "tudo antes de tal dia" e ler "tudo desde tal dia" viram comparações
// de texto, sem índice nenhum.
//
// Custo, dito sem rodeio: a mesma chamada ao objeto (nenhuma subrequisição a
// mais por visita) e uma linha escrita a mais (o `put` grava as duas chaves
// juntas). No plano gratuito são 100 mil linhas/dia; um evento de 750 pessoas
// gasta uns 1,5 mil a mais. O que a série NÃO tem é dado pessoal: é contagem.
const DIARIO = 'd:';
/** Prefixo dos downloads por foto (ver `incrementFoto`). */
const FOTO = 'foto:';
/** Quantos dias de detalhe cada foto guarda (7/30/90 dias; além disso, só o total). */
const FOTO_DIAS = 90;
/** Teto de fotos contadas por projeto. */
const FOTO_MAX_POR_PROJETO = 3000;
/** Tamanho de `d:AAAA-MM-DD:` — o que vem depois é a chave do total. */
const PREFIXO_DIA = DIARIO.length + 11;
/** @param {string} dia @param {string} key */
const chaveDia = (dia, key) => `${DIARIO}${dia}:${key}`;
/** Quantas degradações a instância `degradacoes` guarda, no máximo. */
const DEGRADACOES_MAX = 40;
/** Dias de desempenho guardados: os mesmos três meses do Analytics Engine. */
const DESEMPENHO_DIAS = 90;
/** Mensagens de erro diferentes por dia; passando disso, só as já vistas contam. */
const DESEMPENHO_ERROS_MAX = 50;

// ---------------------------------------------------------------------------
// Contadores e rate limit em Durable Objects
// ---------------------------------------------------------------------------
// KV não tem incremento atômico (leitura-modificação-escrita corre entre
// isolates) e recusa mais de UMA escrita/s na mesma chave — o primitivo errado
// para os dois.
//
// Plano gratuito (docs Cloudflare, ago/2026): 100 mil requisições/dia e 100
// mil linhas escritas/dia, contra 1000 escritas/dia do KV pra conta inteira.
// Só o backend SQLite é grátis, daí `new_sqlite_classes` no wrangler.toml.

// ---------------------------------------------------------------------------
// UM objeto para TODOS os contadores, não um por chave
// ---------------------------------------------------------------------------
// A versão por chave (`idFromName('views:slug')`) quebrou o painel de
// métricas em produção: chamada de Durable Object é SUBREQUISIÇÃO, e o plano
// gratuito permite 50 por invocação. `/api/metrics` lia 2 contadores por
// projeto — com 28 projetos, 57 chamadas, estourando o teto a partir de ~24
// projetos com "Erro ao carregar métricas". Diferente do KV, chamada de DO
// nunca vem de cache de borda — sem atenuação possível.
//
// Lição: o número de objetos tem de acompanhar o padrão de LEITURA, não só o
// de escrita. O painel quer tudo de uma vez, então tudo mora num objeto só —
// uma subrequisição em vez de N. Custo: escritas de todos os contadores
// serializam num objeto só, irrelevante neste volume. Se um dia apertar,
// fatiar por prefixo (`views:`, `drive_clicks:`), não voltar a um objeto por
// chave.
export class Counter extends DurableObject {
  // Espelho em memória do storage. Incremento é SÍNCRONO sobre ele: quando a
  // gravação começa, a soma já aconteceu — nenhuma intercalação a perde.
  /** @type {Map<string, any>} */
  #counts = new Map();
  /** Último dia em que a poda da série rodou (uma vez por dia, ver #poda). */
  #podadoEm = '';

  /**
   * @param {DurableObjectState} ctx
   * @param {{ FOTOS?: KVNamespace }} env
   */
  constructor(ctx, env) {
    super(ctx, env);
    // Carrega tudo no nascimento do objeto; outros eventos ficam represados
    // até terminar. `list()` é storage do próprio objeto, não subrequisição.
    ctx.blockConcurrencyWhile(async () => {
      this.#counts = await ctx.storage.list();
    });
  }

  /** @param {unknown} v */
  static #valido(v) {
    // isInteger recusa NaN (typeof 'number', envenenaria: NaN+1=NaN);
    // >= 0 recusa negativo.
    return typeof v === 'number' && Number.isInteger(v) && v >= 0;
  }

  /**
   * @param {string} key
   * @param {number} [by]
   * @param {{ slug: string, id: string }} [foto] download de uma foto (#265): conta nela também, no mesmo `put`
   */
  async increment(key, by = 1, foto) {
    // Primeiro toque nesta chave: adota o valor do KV pré-migração, para não
    // zerar o histórico. Dentro de `blockConcurrencyWhile` porque isto lê o
    // KV (I/O externo abre o portão de entrada do objeto) — sem o lock, 100
    // visitas simultâneas assentariam todas do mesmo valor de partida (foi
    // assim que "100 incrementos viraram 3").
    if (!Counter.#valido(this.#counts.get(key))) {
      await this.ctx.blockConcurrencyWhile(async () => {
        // Recheca: outra chamada pode ter assentado enquanto esta esperava.
        if (Counter.#valido(this.#counts.get(key))) return;
        const semente = await this.#seedFromKv(key);
        this.#counts.set(key, semente);
        await this.ctx.storage.put(key, semente);
      });
    }

    // Síncrono até a gravação: quando o `put` começa, as duas somas (total e
    // balde do dia) já aconteceram — nenhuma intercalação perde contagem. As
    // duas chaves vão no MESMO `put`: ou gravam juntas ou nenhuma grava.
    const dia = hojeEmSaoPaulo();
    const dk = chaveDia(dia, key);
    const atual = Counter.#valido(this.#counts.get(key)) ? this.#counts.get(key) : 0;
    const atualDia = Counter.#valido(this.#counts.get(dk)) ? this.#counts.get(dk) : 0;
    const next = atual + by;
    this.#counts.set(key, next);
    this.#counts.set(dk, atualDia + by);
    /** @type {Record<string, any>} */
    const grava = { [key]: next, [dk]: atualDia + by };
    const reg = foto ? this.#registroFoto(foto.slug, foto.id, dia) : null;
    if (reg) grava[reg[0]] = reg[1];
    await this.ctx.storage.put(grava);
    if (dia !== this.#podadoEm) await this.#poda(dia);
    return next;
  }

  // Downloads POR FOTO (#265). Uma linha por foto baixada (`foto:<slug>:<id>`),
  // NÃO uma por visita nem uma por foto-e-dia: o valor é `{ t, d }` — `t` o
  // total e `d` os últimos FOTO_DIAS dias (`{ 'AAAA-MM-DD': n }`). Custo: UMA
  // linha escrita a mais por download, no MESMO `put` do total e do balde do dia
  // (`increment(chave, 1, { slug, id })`): nenhuma subrequisição a mais. O teto de
  // FOTO_MAX_POR_PROJETO linhas por projeto limita o armazenamento e a memória
  // do espelho; passando dele, a foto nova deixa de ser contada (as já contadas
  // seguem). Apagar o projeto leva tudo pelo prefixo (`foto:<slug>:*`).
  /**
   * @param {string} slug
   * @param {string} id
   * @param {string} dia
   * @returns {[string, { t: number, d: Record<string, number> }]|null} chave e valor novo, já no espelho
   */
  #registroFoto(slug, id, dia) {
    const k = `${FOTO}${slug}:${id}`;
    const antigo = this.#counts.get(k);
    /** @type {{ t: number, d: Record<string, number> }} */
    let reg;
    if (Counter.#fotoValida(antigo)) {
      reg = antigo;
    } else {
      const prefixo = `${FOTO}${slug}:`;
      let n = 0;
      for (const chave of this.#counts.keys()) if (chave.startsWith(prefixo)) n++;
      if (n >= FOTO_MAX_POR_PROJETO) return null;
      reg = { t: 0, d: {} };
    }
    const corte = diaMenos(dia, FOTO_DIAS - 1);
    /** @type {Record<string, number>} */
    const d = {};
    for (const [dd, v] of Object.entries(reg.d)) if (dd >= corte && Counter.#valido(v)) d[dd] = v;
    d[dia] = (d[dia] || 0) + 1;
    const novo = { t: reg.t + 1, d };
    this.#counts.set(k, novo);
    return [k, novo];
  }

  /** @param {unknown} v @returns {v is { t: number, d: Record<string, number> }} */
  static #fotoValida(v) {
    const o = /** @type {any} */ (v);
    return !!o && typeof o === 'object' && Counter.#valido(o.t) && !!o.d && typeof o.d === 'object';
  }

  // As `n` fotos mais baixadas do projeto. `desde` ('AAAA-MM-DD') limita ao
  // período; ausente, é o total. Uma chamada, lida do espelho em memória.
  /**
   * @param {string} slug
   * @param {string|null} desde
   * @param {number} [n]
   */
  async topFotos(slug, desde, n = 10) {
    const prefixo = `${FOTO}${slug}:`;
    /** @type {{ id: string, n: number }[]} */
    const lista = [];
    for (const [k, v] of this.#counts) {
      if (!k.startsWith(prefixo) || !Counter.#fotoValida(v)) continue;
      let q = v.t;
      if (desde) {
        q = 0;
        for (const [dd, x] of Object.entries(v.d)) if (dd >= desde && Counter.#valido(x)) q += x;
      }
      if (q > 0) lista.push({ id: k.slice(prefixo.length), n: q });
    }
    lista.sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
    return lista.slice(0, n);
  }

  // Poda da série: no primeiro incremento de cada dia, apaga os baldes mais
  // velhos que METRICAS_RETENCAO_DIAS. Sem isto, storage de Durable Object não
  // expira nunca (ver RateLimiter) e a série cresceria para sempre. `#podadoEm`
  // é marcado ANTES do primeiro `await`, então duas visitas simultâneas na
  // virada do dia não podam duas vezes. Se o objeto reiniciar, a poda roda de
  // novo uma vez — idempotente.
  /** @param {string} hoje */
  async #poda(hoje) {
    this.#podadoEm = hoje;
    const corte = diaMenos(hoje, METRICAS_RETENCAO_DIAS);
    /** @type {string[]} */
    const velhas = [];
    for (const k of this.#counts.keys()) {
      if (k.startsWith(DIARIO) && k.slice(DIARIO.length, DIARIO.length + 10) < corte) velhas.push(k);
    }
    for (const k of velhas) this.#counts.delete(k);
    // A API apaga até 128 chaves por chamada.
    for (let i = 0; i < velhas.length; i += 128) await this.ctx.storage.delete(velhas.slice(i, i + 128));
  }

  // A série inteira desde `desde` numa chamada só (#215: chamada de DO é
  // subrequisição — o painel não pode pedir um dia ou um projeto por vez).
  // `totais` traz junto o total de chaves que o painel também quer (os modos
  // do portão), para continuar sendo UMA chamada. `primeiroDia` é o dia mais
  // antigo que a série tem: o painel diz "contagem diária desde…".
  /**
   * @param {string} desde 'AAAA-MM-DD'
   * @param {string[]} [totais]
   */
  async serie(desde, totais = []) {
    /** @type {Record<string, number>} */
    const serie = {};
    let primeiroDia = '';
    for (const [k, v] of this.#counts) {
      if (!k.startsWith(DIARIO) || !Counter.#valido(v)) continue;
      const dia = k.slice(DIARIO.length, DIARIO.length + 10);
      if (!primeiroDia || dia < primeiroDia) primeiroDia = dia;
      if (dia >= desde) serie[k] = v;
    }
    /** @type {Record<string, number>} */
    const tot = {};
    for (const k of totais) tot[k] = Counter.#valido(this.#counts.get(k)) ? this.#counts.get(k) : 0;
    return { serie, primeiroDia, totais: tot };
  }

  // Best-effort: se o KV não responder, começa do zero em vez de recusar a
  // contagem — perder histórico é ruim, deixar de contar é pior.
  /** @param {string} key */
  async #seedFromKv(key) {
    if (!this.env.FOTOS) return 0;
    try {
      return toCount(await this.env.FOTOS.get(key));
    } catch {
      return 0;
    }
  }

  /** @param {string} key */
  async value(key) {
    const v = this.#counts.get(key);
    return Counter.#valido(v) ? v : 0;
  }

  // Tudo de uma vez para o painel — UMA subrequisição, independente de
  // quantos projetos existam. `missing` são as chaves nunca vistas por este
  // objeto; o chamador usa isso para assentar do KV (ver `seed()`), porque ler
  // o KV aqui dentro gastaria a cota de subrequisição DESTE objeto.
  /** @param {string[]} keys */
  async snapshot(keys) {
    /** @type {Record<string, number>} */
    const out = {};
    /** @type {string[]} */
    const missing = [];
    for (const k of keys) {
      const v = this.#counts.get(k);
      if (Counter.#valido(v)) out[k] = v;
      else missing.push(k);
    }
    return { counts: out, missing };
  }

  // Assenta contagens que viviam no KV pré-migração. Só grava o que ainda não
  // existe — idempotente, seguro repetir.
  /** @param {Record<string, unknown>} map */
  async seed(map) {
    for (const [k, raw] of Object.entries(map)) {
      if (Counter.#valido(this.#counts.get(k))) continue;
      const n = toCount(raw);
      this.#counts.set(k, n);
      await this.ctx.storage.put(k, n);
    }
  }

  // Apaga os totais E a série diária deles: um projeto excluído não pode
  // deixar baldes órfãos ocupando o objeto até a poda (400 dias).
  // Uma chave terminada em "*" é um PREFIXO: `galeria_views:formatura:*` leva os
  // contadores de todos os capítulos do projeto (galeria por capítulos, v3.1).
  /** @param {string[]} keys */
  async remove(keys) {
    const exatas = new Set(keys.filter(k => !k.endsWith('*')));
    const prefixos = keys.filter(k => k.endsWith('*')).map(k => k.slice(0, -1));
    const casa = (/** @type {string} */ base) => exatas.has(base) || prefixos.some(p => base.startsWith(p));
    const apagar = [...exatas];
    for (const k of this.#counts.keys()) {
      const base = k.startsWith(DIARIO) ? k.slice(PREFIXO_DIA) : k;
      if (casa(base) && !exatas.has(k)) apagar.push(k);
    }
    for (const k of apagar) this.#counts.delete(k);
    for (let i = 0; i < apagar.length; i += 128) await this.ctx.storage.delete(apagar.slice(i, i + 128));
  }

  // Degradações (v3.11.0, src/degradacao.js `guardaDegradacoes`): a cópia que
  // sobrevive à troca de isolate. Só na instância `degradacoes` — um objeto
  // separado do dos contadores, para não misturar com a série. Cada rótulo é
  // uma chave `g:<rótulo>` com o instante e o detalhe; a gravação poda o que
  // passou da janela e guarda no máximo DEGRADACOES_MAX.
  /**
   * @param {{ label: string, at: number, detail: string, tipo?: string }[]} lista
   * @param {number} ttlMs
   */
  async registraDegradacoes(lista, ttlMs) {
    /** @type {Record<string, { at: number, detail: string, tipo?: string }>} */
    const novas = {};
    for (const d of (Array.isArray(lista) ? lista : []).slice(0, 50)) {
      if (!d || typeof d.label !== 'string' || !d.label || !Number.isFinite(d.at)) continue;
      novas[`g:${d.label.slice(0, 160)}`] = { at: d.at, detail: String(d.detail || '').slice(0, 160), ...(d.tipo ? { tipo: String(d.tipo).slice(0, 80) } : {}) };
    }
    if (Object.keys(novas).length) await this.ctx.storage.put(novas);
    const agora = Date.now();
    /** @type {Map<string, { at: number }>} */
    const todas = await this.ctx.storage.list({ prefix: 'g:' });
    const vivas = [...todas].filter(([, v]) => v && agora - v.at <= ttlMs).sort((a, b) => b[1].at - a[1].at);
    const ficam = new Set(vivas.slice(0, DEGRADACOES_MAX).map(([k]) => k));
    const saem = [...todas.keys()].filter(k => !ficam.has(k));
    for (let i = 0; i < saem.length; i += 128) await this.ctx.storage.delete(saem.slice(i, i + 128));
  }

  /**
   * As degradações ainda dentro da janela.
   * @param {number} ttlMs
   * @returns {Promise<{ label: string, at: number, detail: string }[]>}
   */
  async degradacoes(ttlMs) {
    const agora = Date.now();
    /** @type {Map<string, { at: number, detail: string, tipo?: string }>} */
    const todas = await this.ctx.storage.list({ prefix: 'g:' });
    return [...todas].filter(([, v]) => v && agora - v.at <= ttlMs).map(([k, v]) => ({ label: k.slice(2), at: v.at, detail: v.detail, ...(v.tipo ? { tipo: v.tipo } : {}) }));
  }

  // Desempenho para os visitantes (#134), no objeto 'desempenho'. UMA chave por
  // dia de São Paulo (`p:<dia>`), com quantas amostras deram cada valor já
  // arredondado: dá o p75 sem guardar visita nenhuma, e a gravação é uma linha
  // por amostra. O corpo vem do cliente e pode ser forjado: os valores têm teto
  // e passo (config de quem chama), e as mensagens de erro, um máximo por dia.
  /**
   * @param {string} pagina
   * @param {Record<string, number>} medidas valores já arredondados
   * @param {{ k: string, m: string }[]} erros
   */
  async somaDesempenho(pagina, medidas, erros) {
    const dia = hojeEmSaoPaulo();
    const k = `p:${dia}`;
    if (!this.#counts.has(k)) {
      const corte = `p:${diaMenos(dia, DESEMPENHO_DIAS - 1)}`;
      const velhas = [...this.#counts.keys()].filter(x => x.startsWith('p:') && x < corte);
      for (const v of velhas) this.#counts.delete(v);
      for (let i = 0; i < velhas.length; i += 128) await this.ctx.storage.delete(velhas.slice(i, i + 128));
    }
    // Lido de novo depois do `await` da poda: outra amostra pode ter criado o dia.
    const d = this.#counts.get(k) || { m: {}, e: {} };
    for (const [nome, v] of Object.entries(medidas)) {
      const caixa = d.m[`${pagina}:${nome}`] || (d.m[`${pagina}:${nome}`] = {});
      caixa[v] = (caixa[v] || 0) + 1;
    }
    for (const { k: tipo, m } of erros) {
      const chave = `${tipo}:${m}`;
      if (!Object.hasOwn(d.e, chave) && Object.keys(d.e).length >= DESEMPENHO_ERROS_MAX) continue;
      d.e[chave] = (Object.hasOwn(d.e, chave) ? d.e[chave] : 0) + 1;
    }
    this.#counts.set(k, d);
    await this.ctx.storage.put(k, d);
  }

  /**
   * Os dias guardados desde `desde`, como estão. Quem soma é o painel.
   * @param {string} desde 'AAAA-MM-DD'
   * @returns {Promise<{ m: Record<string, Record<string, number>>, e: Record<string, number> }[]>}
   */
  async desempenho(desde) {
    return [...this.#counts].filter(([k]) => k.startsWith('p:') && k >= `p:${desde}`).map(([, v]) => v);
  }

  // O resumo dos capítulos de um álbum (01/12/2026), no objeto 'resumos': UMA
  // chave por capítulo (`r:<raiz>:<cap>`). Antes, o mapa do álbum inteiro era
  // lido, mudado e regravado por quem abria um capítulo; dois capítulos
  // abertos juntos (isolates diferentes, leitura velha da memória, da Cache
  // API ou do KV) faziam a última gravação apagar a outra, e o índice ficava
  // com "Sem data" em capítulos que o topo já datava. Aqui cada put é de uma
  // chave só: não há o que perder.

  /**
   * Grava o resumo de UM capítulo e devolve o mapa do álbum inteiro.
   * @param {string} raiz
   * @param {string} cap
   * @param {unknown} resumo
   * @returns {Promise<Record<string, any>>}
   */
  async gravaResumoCap(raiz, cap, resumo) {
    if (Counter.#idDrive(raiz) && Counter.#idDrive(cap) && resumo && typeof resumo === 'object' && !Array.isArray(resumo)) {
      const k = `r:${raiz}:${cap}`;
      this.#counts.set(k, resumo);
      await this.ctx.storage.put(k, resumo);
    }
    return this.resumos(raiz);
  }

  /**
   * O resumo de cada capítulo do álbum, { [cap]: ResumoCap }.
   * @param {string} raiz
   * @returns {Promise<Record<string, any>>}
   */
  async resumos(raiz) {
    /** @type {Record<string, any>} */
    const mapa = {};
    if (!Counter.#idDrive(raiz)) return mapa;
    const prefixo = `r:${raiz}:`;
    /** @type {Map<string, any>} */
    const todas = await this.ctx.storage.list({ prefix: prefixo });
    for (const [k, v] of todas) mapa[k.slice(prefixo.length)] = v;
    return mapa;
  }

  /** @param {unknown} v */
  static #idDrive(v) {
    return typeof v === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(v);
  }

}

// Rate limit de janela fixa, um objeto por par (chave, IP). A troca em
// relação ao KV não é só de cota: checagem e incremento acontecem na mesma
// chamada serializada, então some a corrida em que duas requisições liam o
// mesmo contador e ambas passavam.
//
// ATENÇÃO ao ciclo de vida: a versão em KV gravava com
// `expirationTtl: windowSecs`, então cada registro sumia sozinho. Storage de
// Durable Object NÃO expira — sem o alarme abaixo, todo IP que já tocou o
// site deixaria um objeto para sempre.
export class RateLimiter extends DurableObject {
  /**
   * Só olha: a janela atual ainda está abaixo do limite? Não grava nada.
   * Par de `check()` para quem quer contar SÓ as falhas (a trava diária da
   * prévia e da editora): olha antes, confere a senha, e só a errada chama
   * `check()`. Senha certa não gasta a cota do dia.
   * @param {number} limit
   * @param {number} windowSecs
   * @returns {Promise<boolean>} true se pode passar
   */
  async peek(limit, windowSecs) {
    const janela = Math.floor(Date.now() / (windowSecs * 1000));
    /** @type {{ janela: number, contagem: number } | undefined} */
    const rec = await this.ctx.storage.get('w');
    const guardada = rec && rec.janela === janela ? rec.contagem : 0;
    const atual = Number.isInteger(guardada) && guardada >= 0 ? guardada : 0;
    return atual < limit;
  }

  /**
   * @param {number} limit máximo de passagens permitidas na janela
   * @param {number} windowSecs tamanho da janela, em segundos
   * @returns {Promise<boolean>} true se pode passar
   */
  async check(limit, windowSecs) {
    const janela = Math.floor(Date.now() / (windowSecs * 1000));
    // storage.get devolve `unknown` — dado que já esteve em disco. A anotação
    // é o que ESPERAMOS; a validação abaixo trata quando não é isso.
    /** @type {{ janela: number, contagem: number } | undefined} */
    const rec = await this.ctx.storage.get('w');

    // Guardar o número da janela junto do total dispensa comparar relógio com
    // prazo de validade. Contagem é validada, não adotada: um registro com
    // `contagem: NaN` passaria em `NaN >= limit` (falso) e desligaria o limite
    // em silêncio — lixo vira 0, falha FECHADA (lado certo pra controle de abuso).
    const guardada = rec && rec.janela === janela ? rec.contagem : 0;
    const atual = Number.isInteger(guardada) && guardada >= 0 ? guardada : 0;
    if (atual >= limit) return false;

    // A contagem nova é gravada ANTES de qualquer outro `await`. Nada de
    // `await` entre a leitura acima e este `put`: é isso que faz a
    // leitura-modificação-escrita ser atômica. Já esteve na ordem inversa, com
    // o `setAlarm()` no meio — e durante ele outra chamada entrava, lia a
    // mesma contagem 0 e também passava: 50 chamadas simultâneas com limite 10
    // deixavam passar 11 em ~6% dos objetos (medido no workerd, 13 de 200).
    await this.ctx.storage.put('w', { janela, contagem: atual + 1 });

    // Alarme armado só quando a janela COMEÇA (`atual === 0`): `setAlarm()` é
    // cobrado como escrita, e rearmar a cada chamada dobraria o custo à toa.
    if (atual === 0) {
      // Uma janela inteira de folga: o que importa não é apagar no instante
      // exato, é nunca apagar um registro ainda sendo contado — apagar cedo
      // devolveria o limite pra quem acabou de estourá-lo.
      await this.ctx.storage.setAlarm(Date.now() + windowSecs * 2000);
    }
    return true;
  }

  /**
   * Balde de fichas (token bucket) — o limite "moderno" do portão do Drive.
   *
   * A janela fixa de `check()` é um corte seco: estourou, só na hora cheia
   * seguinte. Num evento, o público inteiro chega junto pelo MESMO IP (o
   * Wi-Fi do local), e um corte seco vira uma hora sem fotos para quem chegou
   * depois. O balde aguenta a rajada até `capacity` e devolve fichas
   * continuamente (`perHour` por hora): quem esvazia espera SEGUNDOS, e a
   * resposta diz quantos (`retryAfter`), para o cliente tentar de novo na
   * hora certa em vez de martelar.
   *
   * Mesmas regras de atomicidade de `check()`: nenhum `await` entre a leitura
   * e a gravação. Recusa não grava nada (não gasta linha escrita do DO).
   *
   * @param {number} capacity fichas no balde cheio (a rajada que cabe)
   * @param {number} perHour fichas devolvidas por hora (o ritmo sustentado)
   * @returns {Promise<{ ok: boolean, retryAfter: number }>} retryAfter em segundos (0 quando ok)
   */
  async take(capacity, perHour) {
    const agora = Date.now();
    const porMs = perHour / 3_600_000;
    /** @type {{ fichas: number, t: number, cap: number, porMs: number } | undefined} */
    const rec = await this.ctx.storage.get('b');

    // Registro inválido (NaN, negativo, do futuro) vira balde cheio — o mesmo
    // que "registro novo", e a próxima gravação o substitui por um válido. O
    // limite volta a valer na hora; nada fica envenenado para sempre.
    let fichas = capacity;
    if (rec && Number.isFinite(rec.fichas) && rec.fichas >= 0 && Number.isFinite(rec.t) && rec.t <= agora) {
      fichas = Math.min(capacity, rec.fichas + (agora - rec.t) * porMs);
    }
    if (fichas < 1) {
      return { ok: false, retryAfter: Math.max(1, Math.ceil((1 - fichas) / porMs / 1000)) };
    }

    await this.ctx.storage.put('b', { fichas: fichas - 1, t: agora, cap: capacity, porMs });
    // Alarme só quando o balde nasce: `setAlarm()` custa uma escrita. O
    // alarme se reagenda sozinho enquanto o balde não encher (ver alarm()).
    if (!rec) await this.ctx.storage.setAlarm(agora + Math.ceil(1 / porMs));
    return { ok: true, retryAfter: 0 };
  }

  /**
   * Devolve UMA ficha ao balde (v3.8.8): o trabalho que ela pagaria não
   * aconteceu (a busca pelo rosto que a AWS recusou com "devagar": nada foi
   * cobrado). Sem isto, numa rajada, as tentativas recusadas esvaziavam o teto
   * de custo no lugar das buscas de verdade. Nunca passa de `capacity`. Balde
   * que não existe ou está inválido fica como está: vale como cheio, e não há
   * o que devolver. Mesma regra de atomicidade de `take()`: nenhum `await`
   * entre a leitura e a gravação.
   * @param {number} capacity
   * @param {number} perHour
   */
  async devolve(capacity, perHour) {
    const agora = Date.now();
    const porMs = perHour / 3_600_000;
    /** @type {{ fichas: number, t: number, cap: number, porMs: number } | undefined} */
    const rec = await this.ctx.storage.get('b');
    if (!rec || !Number.isFinite(rec.fichas) || rec.fichas < 0 || !Number.isFinite(rec.t) || rec.t > agora) return;
    const fichas = Math.min(capacity, rec.fichas + (agora - rec.t) * porMs + 1);
    await this.ctx.storage.put('b', { fichas, t: agora, cap: capacity, porMs });
  }

  /**
   * Lease (item 1g): direito exclusivo, por `ms`, de fazer um trabalho caro
   * (reler a lista do Drive). Atômico pelo mesmo motivo de `check()`: leitura
   * e gravação sem `await` no meio. Quem pergunta e NÃO ganha não grava nada.
   * Quando o prazo passa, o alarme recolhe o objeto.
   * @param {number} ms
   * @returns {Promise<boolean>} true se este chamador ganhou
   */
  async lease(ms) {
    const agora = Date.now();
    /** @type {number | undefined} */
    const ate = await this.ctx.storage.get('l');
    if (typeof ate === 'number' && ate > agora) return false;
    const novo = agora + Math.max(1000, Math.floor(ms));
    await this.ctx.storage.put('l', novo);
    await this.ctx.storage.setAlarm(novo + 1000);
    return true;
  }

  /**
   * Quem ganhou o lease e TERMINOU (bem ou mal) o devolve: com `ms` <= 0 o
   * objeto é apagado e o próximo pode ganhar; com `ms` > 0, encurta o que
   * sobrou para essa folga. Sem isto, uma leitura que já acabou seguraria
   * todo o prazo do lease (45 s) e a próxima troca de lista esperaria por ele.
   * Se o isolate morre no meio, ninguém chama isto e o prazo inteiro é o freio.
   * @param {number} ms
   */
  async solta(ms) {
    if (ms <= 0) {
      await this.ctx.storage.deleteAll();
      return;
    }
    const novo = Date.now() + Math.floor(ms);
    await this.ctx.storage.put('l', novo);
    await this.ctx.storage.setAlarm(novo + 1000);
  }

  /**
   * Guarda um valor UMA vez e devolve sempre o primeiro (v3.8.9): duas
   * chamadas ao mesmo tempo, de isolates diferentes, recebem o mesmo valor. É
   * o que o KV não dá (lá, a última gravação vence, e quem leu antes fica com
   * outro valor). Usado para a chave do aviso de fotos novas (src/aviso.js),
   * que precisa ser a mesma para sempre: quem se inscreveu com uma chave não
   * recebe aviso assinado por outra. Sem alarme: o objeto não é recolhido.
   * Atômico como `check()`: nenhum `await` entre a leitura e a gravação.
   * @param {string} valor
   * @returns {Promise<string>}
   */
  async guardaUmaVez(valor) {
    /** @type {string | undefined} */
    const guardado = await this.ctx.storage.get('u');
    if (typeof guardado === 'string' && guardado) return guardado;
    await this.ctx.storage.put('u', String(valor));
    return String(valor);
  }

  // -- A vez de gravar uma chave do KV (6.19.10, src/gravacao.js) --------------
  // `v`: { rev, vez? } — o número da última versão gravada e quem está gravando
  // agora ({ rev, ate }). `t`: o texto dessa versão ('' = grande demais para
  // copiar). Sem alarme: o objeto não é recolhido.

  /** A última versão gravada (`rev` 0: nenhuma ainda). */
  async leVersao() {
    /** @type {{ rev: number } | undefined} */
    const v = await this.ctx.storage.get('v');
    const t = await this.ctx.storage.get('t');
    return { rev: v && Number.isSafeInteger(v.rev) ? v.rev : 0, texto: typeof t === 'string' ? t : '' };
  }

  /**
   * Pede a vez de gravar. Atômico como `check()`: nenhum `await` entre a leitura
   * e a gravação.
   * @param {{ rev: number | null, visto: number | null }} de a versão de onde o texto novo partiu (ver Versao, em gravacao.js)
   * @param {number} prazoMs quanto dura a vez
   * @param {number} sumidaMs por quanto tempo uma vez que ninguém confirmou ainda conta
   * @returns {Promise<{ ok: true, rev: number } | { ok: false, rev: number, motivo: 'ocupada' | 'velha' }>}
   */
  async reservaVersao(de, prazoMs, sumidaMs) {
    const agora = Date.now();
    /** @type {{ rev: number, vez?: { rev: number, ate: number } } | undefined} */
    const v = await this.ctx.storage.get('v');
    const rev = v && Number.isSafeInteger(v.rev) ? v.rev : 0;
    const vez = v && v.vez && Number.isSafeInteger(v.vez.rev) && Number.isFinite(v.vez.ate) ? v.vez : null;
    if (vez && vez.ate > agora) return { ok: false, rev, motivo: 'ocupada' };
    // Alguém pediu a vez e sumiu: a gravação dele pode ter chegado ao KV. Até a
    // cópia velha vencer em todo lugar, só passa quem já leu a dele.
    const piso = vez && vez.ate + sumidaMs > agora ? vez.rev : rev;
    // Texto sem número não se compara: basta ninguém ter gravado desde a leitura.
    const velha = typeof de.rev === 'number' ? de.rev < piso : typeof de.visto === 'number' && de.visto < rev;
    if (velha) return { ok: false, rev, motivo: 'velha' };
    const nova = Math.max(rev, vez ? vez.rev : 0, de.rev || 0) + 1;
    await this.ctx.storage.put('v', { rev, vez: { rev: nova, ate: agora + prazoMs } });
    return { ok: true, rev: nova };
  }

  /**
   * O KV aceitou a versão `rev`: ela passa a ser a última. Vez que já é de outro
   * não muda nada.
   * @param {number} rev @param {string} texto
   */
  async confirmaVersao(rev, texto) {
    /** @type {{ vez?: { rev: number } } | undefined} */
    const v = await this.ctx.storage.get('v');
    if (!v || !v.vez || v.vez.rev !== rev) return false;
    await this.ctx.storage.put({ v: { rev }, t: String(texto) });
    return true;
  }

  /** A gravação não aconteceu: devolve a vez. @param {number} rev */
  async soltaVersao(rev) {
    /** @type {{ rev: number, vez?: { rev: number } } | undefined} */
    const v = await this.ctx.storage.get('v');
    if (v && v.vez && v.vez.rev === rev) await this.ctx.storage.put('v', { rev: v.rev });
  }

  // Zera o objeto: janela, balde e alarme. Só a PRÉVIA chama (a ação "Zerar
  // os limites deste aparelho", src/previa.js), e cada prévia tem os Durable
  // Objects dela — em produção nenhuma rota chega aqui. Objeto vazio é
  // recolhido pelo runtime, como depois do alarme.
  async zera() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  // Sem registro, o runtime recolhe o Durable Object sozinho — a limpeza
  // automática que o `expirationTtl` do KV fazia; um IP de passagem não
  // custa armazenamento eterno.
  //
  // Balde (take) só é apagado CHEIO: balde cheio é indistinguível de balde
  // novo, então apagar não devolve fichas a ninguém. Antes disso, o alarme
  // se reagenda para o instante em que ele enche.
  async alarm() {
    /** @type {{ fichas: number, t: number, cap: number, porMs: number } | undefined} */
    const b = await this.ctx.storage.get('b');
    if (b && Number.isFinite(b.fichas) && Number.isFinite(b.t) && Number.isFinite(b.cap) && b.porMs > 0) {
      const cheioEm = b.t + Math.max(0, b.cap - b.fichas) / b.porMs;
      if (cheioEm > Date.now()) {
        await this.ctx.storage.setAlarm(Math.ceil(cheioEm) + 1000);
        return;
      }
    }
    await this.ctx.storage.deleteAll();
  }
}
