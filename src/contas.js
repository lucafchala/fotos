// Prestação de contas (v6.11.0): o livro das doações do álbum e dos gastos.
//
// Aqui só tem conta e validação, sem rede: quem lê e grava é src/rota-contas.js.
//
// Três regras que este arquivo segura, porque errariam caladas:
//   1. Dinheiro é inteiro, em centavos. 0.1 + 0.2 num livro de contas é bug.
//   2. Todo gasto do site é coberto pelas doações (decisão do dono, 22/12/2026),
//      mesmo o que ele adiantou: esse fica marcado `devolver` até o dinheiro
//      voltar para ele. A marca é interna: serve para o painel dizer quanto
//      transferir, e não vai para a página pública.
//   3. Doação não tem nome nem descrição: o campo é descartado aqui, antes do
//      KV, e a página pública só mostra o total. Os textos livres e públicos
//      (`nota`, `onde`) são do dono: nome escrito neles aparece na página.

/** @typedef {'doacao'|'rendimento'|'gasto'|'previsto'|'fixo'} TipoLancamento */
/**
 * @typedef {{
 *   id: string, tipo: TipoLancamento, data: string, descricao: string, categoria: string,
 *   centavos: number, original: string, devolver: boolean, estimado: boolean, nota: string, cada: ''|'mes'|'ano',
 * }} Lancamento
 */
/** @typedef {{ em: string, texto: string }} RegistroDeMudanca */
/**
 * @typedef {{
 *   rev: number, publicado: boolean, nota: string, onde: string, atualizadoEm: string,
 *   lancamentos: Lancamento[], historico: RegistroDeMudanca[], apagados: string[],
 * }} Contas
 */

/** @type {Record<TipoLancamento, string>} */
export const TIPOS = { doacao: 'Doação', rendimento: 'Rendimento', gasto: 'Gasto', previsto: 'Gasto previsto', fixo: 'Custo que se repete' };
/** @type {Record<string, string>} */
export const REPETE = { mes: 'por mês', ano: 'por ano' };
/** @type {Record<string, string>} */
export const CATEGORIAS = {
  dominio: 'Domínio', servidor: 'Servidor', rosto: 'Busca pelo rosto', ferramentas: 'Ferramentas', armazenamento: 'Armazenamento', taxas: 'Taxas e impostos', outros: 'Outros',
};

export const MAX_LANCAMENTOS = 1000;
// Maior que MAX_LANCAMENTOS: uma importação que troca tudo registra cada
// lançamento que saiu, e não pode empurrar o próprio registro para fora.
const MAX_HISTORICO = 1500;
const MAX_APAGADOS = 2000;
const MAX_CENTAVOS = 100_000_000; // R$ 1 milhão: acima disso é dedo a mais

/** @returns {Contas} */
export function contasVazias() {
  return { rev: 0, publicado: false, nota: '', onde: '', atualizadoEm: '', lancamentos: [], historico: [], apagados: [] };
}

/** @param {unknown} v @param {number} max */
const linha = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** @param {unknown} v */
function dataValida(v) {
  if (typeof v !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/**
 * "1.330,67", "1330.67", "R$ 50" → centavos. `null` quando não dá para ter
 * certeza: num livro de contas, recusar é melhor que adivinhar.
 * @param {unknown} v
 * @returns {number | null}
 */
export function centavosDe(v) {
  if (typeof v === 'number') v = Number.isFinite(v) ? v.toFixed(2) : '';
  if (typeof v !== 'string') return null;
  const s = v.replace(/R\$|\s/g, '');
  const m = /^([1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s) || /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const c = Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return c > 0 && c <= MAX_CENTAVOS ? c : null;
}

/** @param {number} c */
export function reais(c) {
  const abs = Math.abs(c);
  return `${c < 0 ? '−' : ''}R$ ${Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+$)/g, '.')},${String(abs % 100).padStart(2, '0')}`;
}

/** Sem centavos, para cima: o que falta é estimativa, e pedir a menos deixaria faltar. @param {number} c */
export const reaisCheios = c => reais(Math.ceil(c / 100) * 100).replace(/,00$/, '');

/** @param {string} iso AAAA-MM-DD */
export const dataBR = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * Um lançamento conferido, ou o motivo de não valer.
 * @param {any} b `valor` (texto) ou `centavos` (inteiro)
 * @param {string} hoje AAAA-MM-DD em São Paulo
 * @returns {{ lancamento: Omit<Lancamento, 'id'> } | { erro: string }}
 */
export function validaLancamento(b, hoje) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { erro: 'Lançamento inválido.' };
  if (!Object.hasOwn(TIPOS, String(b.tipo))) return { erro: 'Tipo inválido.' };
  const tipo = /** @type {TipoLancamento} */ (b.tipo);
  if (!dataValida(b.data)) return { erro: 'Data inválida.' };
  if (tipo !== 'previsto' && tipo !== 'fixo' && b.data > hoje) return { erro: 'Data no futuro: use "Gasto previsto".' };
  const centavos = Number.isInteger(b.centavos) && b.centavos > 0 && b.centavos <= MAX_CENTAVOS ? b.centavos : centavosDe(b.valor);
  if (centavos === null) return { erro: 'Valor inválido. Exemplo: 66,82' };
  const ehGasto = tipo === 'gasto' || tipo === 'previsto' || tipo === 'fixo';
  // Regra 3 (no topo): de uma doação só ficam a data e o valor.
  if (tipo === 'doacao') return { lancamento: { tipo, data: b.data, descricao: '', categoria: '', centavos, original: '', devolver: false, estimado: false, nota: '', cada: '' } };
  const descricao = linha(b.descricao, 120);
  if (!descricao) return { erro: 'Escreva o que foi.' };
  if (tipo === 'fixo' && !Object.hasOwn(REPETE, String(b.cada))) return { erro: 'Diga se o custo se repete por mês ou por ano.' };
  // Ano digitado errado (2072) sumiria da estimativa sem ninguém notar.
  if (tipo === 'fixo' && b.data > cobranca(hoje, 'ano', 1)) return { erro: 'A próxima cobrança tem de ser em até um ano.' };
  return {
    lancamento: {
      tipo, data: b.data, descricao, centavos,
      categoria: ehGasto ? (Object.hasOwn(CATEGORIAS, String(b.categoria)) ? String(b.categoria) : 'outros') : '',
      original: linha(b.original, 40),
      // Gasto previsto ninguém adiantou ainda.
      devolver: tipo === 'gasto' && b.devolver === true,
      estimado: b.estimado === true,
      nota: linha(b.nota, 300),
      cada: tipo === 'fixo' ? b.cada : '',
    },
  };
}

/**
 * O que está no KV (ou num backup), de volta à forma certa. Linha estragada
 * sai; nunca lança, porque a página pública depende disto.
 * @param {any} v
 * @returns {Contas}
 */
export function normalizaContas(v) {
  const c = contasVazias();
  if (!v || typeof v !== 'object' || Array.isArray(v)) return c;
  c.rev = Number.isInteger(v.rev) && v.rev > 0 ? v.rev : 0;
  c.publicado = v.publicado === true;
  c.nota = typeof v.nota === 'string' ? v.nota.trim().slice(0, 1000) : '';
  c.onde = linha(v.onde, 300);
  c.atualizadoEm = typeof v.atualizadoEm === 'string' && !Number.isNaN(Date.parse(v.atualizadoEm)) ? v.atualizadoEm : '';
  const vistos = new Set();
  for (const l of Array.isArray(v.lancamentos) ? v.lancamentos : []) {
    if (!l || !idValido(l.id) || vistos.has(l.id)) continue;
    const r = validaLancamento(l, '2099-12-31');
    if ('erro' in r) continue;
    vistos.add(l.id);
    c.lancamentos.push({ id: l.id, ...r.lancamento });
  }
  c.historico = (Array.isArray(v.historico) ? v.historico : [])
    .filter((/** @type {any} */ h) => h && typeof h.em === 'string' && typeof h.texto === 'string')
    .map((/** @type {any} */ h) => ({ em: h.em.slice(0, 40), texto: h.texto.slice(0, 300) })).slice(-MAX_HISTORICO);
  c.apagados = (Array.isArray(v.apagados) ? v.apagados : []).filter(idValido).slice(-MAX_APAGADOS);
  return c;
}

/** @param {unknown} id */
export const idValido = id => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id);

/**
 * Guarda os ids que saíram, para um backup antigo não os trazer de volta.
 * @param {Contas} c @param {string[]} idsDeAntes
 */
export function anotaApagados(c, idsDeAntes) {
  const vivos = new Set(c.lancamentos.map(l => l.id));
  c.apagados = [...new Set([...c.apagados, ...idsDeAntes])].filter(id => !vivos.has(id)).slice(-MAX_APAGADOS);
}

/** @param {Contas} c @param {string} texto @param {string} agora ISO */
export function registraMudanca(c, texto, agora) {
  c.rev++;
  c.atualizadoEm = agora;
  c.historico = [...c.historico, { em: agora, texto }].slice(-MAX_HISTORICO);
}

/** @param {Omit<Lancamento, 'id'>} l uma linha para o registro de mudanças */
export const resumoDoLancamento = l => `${TIPOS[l.tipo]} de ${dataBR(l.data)}, ${reais(l.centavos)}${l.cada ? ` ${REPETE[l.cada]}` : ''}${l.descricao ? ` (${l.descricao})` : ''}`;

/** @param {Lancamento[]} ls */
const soma = ls => ls.reduce((n, l) => n + l.centavos, 0);

/** @param {Contas} c */
export function totais(c) {
  const de = (/** @type {TipoLancamento} */ t) => c.lancamentos.filter(l => l.tipo === t);
  const doacoes = de('doacao'), gastos = de('gasto'), previstos = de('previsto');
  const recebido = soma(doacoes), rendimentos = soma(de('rendimento'));
  const pago = soma(gastos), reservado = soma(previstos);
  const saldo = recebido + rendimentos - pago;
  const aDevolver = soma(gastos.filter(l => l.devolver));
  return {
    recebido, nDoacoes: doacoes.length, rendimentos, pago, saldo, reservado, livre: saldo - reservado,
    // Quanto do dinheiro guardado é do Luca, e quanto deve haver guardado até
    // ele se devolver.
    aDevolver, guardado: saldo + aDevolver,
  };
}

/**
 * A n-ésima cobrança depois de `data`. Dia 31 num mês curto cai no último dia,
 * e a conta sai sempre da data original: somando de mês em mês, o dia 31
 * viraria 28 em fevereiro e ficaria 28 para sempre.
 * @param {string} data @param {'mes'|'ano'} cada @param {number} n
 */
function cobranca(data, cada, n) {
  const [a, m, d] = data.split('-').map(Number);
  const meses = m - 1 + n * (cada === 'ano' ? 12 : 1);
  const ano = a + Math.floor(meses / 12), mes = meses % 12;
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

const MAX_ANOS = 10;

/**
 * A meta das doações (decisão do dono, 22/12/2026): o site no ar por mais dois
 * anos, até se formar quem estava no 1º ano do ensino médio nas fotos. Depois
 * desta data a página deixa de pedir.
 */
export const META = '2028-12-31';

/** Meses inteiros entre duas datas. @param {string} de @param {string} ate */
function mesesEntre(de, ate) {
  const [a1, m1, d1] = de.split('-').map(Number), [a2, m2, d2] = ate.split('-').map(Number);
  return Math.max(0, (a2 - a1) * 12 + m2 - m1 - (d2 < d1 ? 1 : 0));
}

/**
 * As cobranças dos custos que se repetem, depois de hoje e até `limite`, em
 * ordem de data.
 * @param {Contas} c @param {string} hoje @param {string} limite
 */
function cobrancasAte(c, hoje, limite) {
  /** @type {{ em: string, centavos: number }[]} */
  const cobrancas = [];
  for (const l of c.lancamentos.filter(x => x.tipo === 'fixo')) {
    const cada = l.cada === 'ano' ? 'ano' : 'mes';
    // Salta direto para perto de hoje: uma data digitada em 2020 não custa nada.
    const passados = (Number(hoje.slice(0, 4)) - Number(l.data.slice(0, 4))) * (cada === 'ano' ? 1 : 12);
    for (let n = Math.max(0, passados - 12); ; n++) {
      const em = cobranca(l.data, cada, n);
      if (em > limite) break;
      if (em > hoje) cobrancas.push({ em, centavos: l.centavos });
    }
  }
  return cobrancas.sort((a, b) => a.em.localeCompare(b.em));
}

/**
 * Quanto falta entrar para pagar o site até a META. `null` sem custo que se
 * repete ou com a data já passada. Saldo no vermelho entra no que falta.
 * @param {Contas} c @param {string} hoje AAAA-MM-DD em São Paulo
 * @returns {{ ate: string, custo: number, falta: number, meses: number, porMes: number } | null}
 */
export function meta(c, hoje) {
  const custo = cobrancasAte(c, hoje, META).reduce((n, x) => n + x.centavos, 0);
  if (!custo) return null;
  const porMes = c.lancamentos.reduce((n, l) => n + (l.tipo !== 'fixo' ? 0 : l.cada === 'ano' ? l.centavos / 12 : l.centavos), 0);
  return { ate: META, custo, falta: Math.max(0, custo - totais(c).livre), meses: mesesEntre(hoje, META), porMes: Math.ceil(porMes) };
}

/**
 * Até quando o saldo livre paga os custos que se repetem: paga as cobranças em
 * ordem de data até uma não caber. `null` sem nenhuma cobrança à frente. É uma
 * estimativa sobre o que já entrou: não conta doação futura.
 *
 * Custo fixo NÃO é gasto: não entra no saldo (cada cobrança é lançada como
 * gasto quando acontece). Por isso só contam as datas depois de hoje; a data
 * lançada pode ficar velha sem estragar a conta.
 * @param {Contas} c @param {string} hoje AAAA-MM-DD em São Paulo
 * @returns {{ ate: string, alem: boolean, meses: number, semSaldo: boolean } | null}
 *   `ate`: a primeira cobrança que não cabe (com `alem`, o limite da
 *   simulação). `semSaldo`: não sobra nada livre, e então `ate` não é prazo
 *   nenhum: dizer "pago até" com o saldo zerado seria mentira.
 */
export function duracao(c, hoje) {
  const limite = cobranca(hoje, 'ano', MAX_ANOS);
  const cobrancas = cobrancasAte(c, hoje, limite);
  if (!cobrancas.length) return null;
  let sobra = totais(c).livre;
  const semSaldo = sobra <= 0;
  let ate = limite, alem = true;
  for (const x of cobrancas) {
    sobra -= x.centavos;
    if (sobra < 0) { ate = x.em; alem = false; break; }
  }
  return { ate, alem, meses: mesesEntre(hoje, ate), semSaldo };
}

/** @param {{ data: string }} a @param {{ data: string }} b */
const maisNovoPrimeiro = (a, b) => b.data.localeCompare(a.data);

/**
 * O que a página pública pode ver. As doações entram só somadas; o registro de
 * mudanças, os ids e o que falta devolver ao dono ficam no painel.
 * @param {Contas} c
 * @param {string} hoje AAAA-MM-DD em São Paulo
 */
export function visaoPublica(c, hoje) {
  const datas = c.lancamentos.filter(l => l.tipo === 'doacao').map(l => l.data).sort();
  const semId = (/** @type {Lancamento} */ l) => ({
    data: l.data, descricao: l.descricao, categoria: l.categoria, centavos: l.centavos, original: l.original, estimado: l.estimado, nota: l.nota, cada: l.cada,
  });
  const de = (/** @type {TipoLancamento} */ t) => c.lancamentos.filter(l => l.tipo === t).sort(maisNovoPrimeiro).map(semId);
  const gastos = de('gasto');
  /** @type {Map<string, number>} */
  const porCategoria = new Map();
  for (const g of gastos) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) || 0) + g.centavos);
  const { recebido, nDoacoes, rendimentos, pago, saldo, reservado, livre } = totais(c);
  return {
    atualizadoEm: c.atualizadoEm, nota: c.nota, onde: c.onde, totais: { recebido, nDoacoes, rendimentos, pago, saldo, reservado, livre },
    primeira: datas[0] || '', ultima: datas[datas.length - 1] || '',
    gastos, rendimentos: de('rendimento'), previstos: de('previsto'), fixos: de('fixo'), duracao: duracao(c, hoje), meta: meta(c, hoje),
    porCategoria: [...porCategoria].sort((a, b) => b[1] - a[1]),
  };
}

// ---- CSV (o painel exporta, edita na planilha e importa de volta) ----

export const COLUNAS_CSV = ['id', 'tipo', 'data', 'descricao', 'categoria', 'valor', 'original', 'devolver', 'estimado', 'nota', 'cada'];

/**
 * As linhas da tabela pública: as doações numa linha só, somadas.
 * @param {ReturnType<typeof visaoPublica>} v
 */
export function linhasPublicasCSV(v) {
  const valor = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',');
  return [
    { tipo: 'Doações', data: v.ultima, descricao: v.totais.nDoacoes === 1 ? '1 doação' : `${v.totais.nDoacoes} doações somadas`, categoria: '', valor: valor(v.totais.recebido), original: '', estimado: '', nota: '' },
    ...[['Rendimento', v.rendimentos], ['Gasto', v.gastos], ['Gasto previsto', v.previstos], ['Custo por mês', v.fixos.filter(l => l.cada === 'mes')], ['Custo por ano', v.fixos.filter(l => l.cada === 'ano')]].flatMap(([tipo, ls]) => /** @type {typeof v.gastos} */ (ls).map(l => ({
      tipo, data: l.data, descricao: l.descricao, categoria: CATEGORIAS[l.categoria] || '', valor: valor(l.centavos), original: l.original,
      estimado: l.estimado ? 'sim' : '', nota: l.nota,
    }))),
  ];
}

/**
 * CSV → linhas de células. Aceita vírgula ou ponto e vírgula (o Excel em
 * português salva com ponto e vírgula), aspas e BOM. `null` quando as aspas
 * não casam (arquivo cortado ou editado à mão): o resto viraria uma célula só, e com
 * `substituir` a importação apagaria tudo o que ela engoliu.
 * @param {string} texto
 * @returns {string[][] | null}
 */
export function leCSV(texto) {
  const t = texto.replace(/^\uFEFF/, '');
  const cabeca = t.split(/\r?\n/, 1)[0];
  const sep = cabeca.split(';').length > cabeca.split(',').length ? ';' : ',';
  /** @type {string[][]} */
  const linhas = [];
  /** @type {string[]} */
  let atual = [];
  let cel = '', aspas = false;
  const fechaCel = () => { atual.push(cel); cel = ''; };
  const fechaLinha = () => { fechaCel(); if (atual.some(c => c.trim())) linhas.push(atual); atual = []; };
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch !== '"') cel += ch;
      else if (t[i + 1] === '"') { cel += '"'; i++; } else {
        aspas = false;
        // Depois da aspa que fecha só cabe o fim da célula: outra coisa é sinal
        // de que ela era a abertura da célula de uma linha seguinte.
        if (i + 1 < t.length && ![sep, '\r', '\n'].includes(t[i + 1])) return null;
      }
    } else if (ch === '"' && !cel) aspas = true;
    else if (ch === sep) fechaCel();
    else if (ch === '\n') fechaLinha();
    else if (ch !== '\r') cel += ch;
  }
  if (aspas) return null;
  fechaLinha();
  return linhas;
}

/** @param {string | undefined} v */
const sim = v => /^(sim|s|true|1)$/i.test(v || '');

/**
 * Importa um CSV sobre os lançamentos. Tudo ou nada: com uma linha errada,
 * nada entra e o erro diz qual. Linha com `id` atualiza a que existe (importar
 * duas vezes o mesmo arquivo não duplica); sem `id`, entra como nova. O que não
 * está no arquivo fica, a menos que `substituir` peça para sair: sem isso, tirar
 * uma linha da planilha e importar de novo parecia corrigir as contas, e o
 * lançamento continuava lá, somando.
 * @param {Contas} c
 * @param {string} texto
 * @param {string} hoje
 * @param {() => string} novoId
 * @param {boolean} [substituir] o arquivo passa a ser a lista inteira
 * @returns {{ novos: number, atualizados: number, removidos: Lancamento[], lancamentos: Lancamento[] } | { erro: string }}
 */
export function importaCSV(c, texto, hoje, novoId, substituir = false) {
  const linhas = leCSV(texto);
  if (!linhas) return { erro: 'O arquivo tem aspas (") que não fecham direito. Nada foi importado.' };
  const cols = (linhas.shift() || []).map(s => s.trim().toLowerCase());
  const faltam = ['tipo', 'data', 'valor'].filter(k => !cols.includes(k));
  if (faltam.length) return { erro: `Faltam colunas no arquivo: ${faltam.join(', ')}.` };
  if (!linhas.length) return { erro: 'O arquivo não tem lançamentos.' };
  const porId = new Map(c.lancamentos.map(l => [l.id, l]));
  const noArquivo = new Set();
  let novos = 0, atualizados = 0;
  for (const [i, cels] of linhas.entries()) {
    /** @type {Record<string, string>} */
    const o = {};
    // O apóstrofo é a defesa contra fórmula que a exportação põe (csvCell).
    cols.forEach((k, j) => { o[k] = (cels[j] || '').trim().replace(/^'(?=[-=+@])/, ''); });
    // Coluna que o arquivo não tem mantém o que já está lançado: sem isso, uma
    // planilha sem a coluna "devolver" zerava o que falta devolver, calada.
    const antes = porId.get(o.id);
    const tem = (/** @type {string} */ k) => !antes || cols.includes(k);
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(o.data);
    const r = validaLancamento({
      ...antes, centavos: undefined, ...o, data: br ? `${br[3]}-${br[2]}-${br[1]}` : o.data,
      devolver: tem('devolver') ? sim(o.devolver) : antes?.devolver, estimado: tem('estimado') ? sim(o.estimado) : antes?.estimado,
      cada: !tem('cada') ? antes?.cada : /^m[eê]s$/i.test(o.cada || '') ? 'mes' : (o.cada || '').toLowerCase(),
    }, hoje);
    if ('erro' in r) return { erro: `Linha ${i + 2}: ${r.erro}` };
    if (o.id && !idValido(o.id)) return { erro: `Linha ${i + 2}: id inválido.` };
    if (o.id && noArquivo.has(o.id)) return { erro: `Linha ${i + 2}: id repetido no arquivo.` };
    const id = o.id || novoId();
    noArquivo.add(id);
    if (porId.has(id)) atualizados++; else novos++;
    porId.set(id, { id, ...r.lancamento });
  }
  const removidos = substituir ? c.lancamentos.filter(l => !noArquivo.has(l.id)) : [];
  for (const l of removidos) porId.delete(l.id);
  if (porId.size > MAX_LANCAMENTOS) return { erro: `O limite é de ${MAX_LANCAMENTOS} lançamentos.` };
  return { novos, atualizados, removidos, lancamentos: [...porId.values()] };
}
