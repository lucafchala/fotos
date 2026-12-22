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
//      KV, e a página pública só mostra o total. Assim não há como vazar quem
//      doou, nem por um descuido no painel.

/** @typedef {'doacao'|'rendimento'|'gasto'|'previsto'} TipoLancamento */
/**
 * @typedef {{
 *   id: string, tipo: TipoLancamento, data: string, descricao: string, categoria: string,
 *   centavos: number, original: string, devolver: boolean, estimado: boolean, nota: string,
 * }} Lancamento
 */
/** @typedef {{ em: string, texto: string }} RegistroDeMudanca */
/**
 * @typedef {{
 *   rev: number, publicado: boolean, nota: string, onde: string, atualizadoEm: string,
 *   lancamentos: Lancamento[], historico: RegistroDeMudanca[],
 * }} Contas
 */

/** @type {Record<TipoLancamento, string>} */
export const TIPOS = { doacao: 'Doação', rendimento: 'Rendimento', gasto: 'Gasto', previsto: 'Gasto previsto' };
/** @type {Record<string, string>} */
export const CATEGORIAS = {
  dominio: 'Domínio', servidor: 'Servidor', rosto: 'Busca pelo rosto', ferramentas: 'Ferramentas', armazenamento: 'Armazenamento', taxas: 'Taxas e impostos', outros: 'Outros',
};

export const MAX_LANCAMENTOS = 1000;
const MAX_HISTORICO = 200;
const MAX_CENTAVOS = 100_000_000; // R$ 1 milhão: acima disso é dedo a mais

/** @returns {Contas} */
export function contasVazias() {
  return { rev: 0, publicado: false, nota: '', onde: '', atualizadoEm: '', lancamentos: [], historico: [] };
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
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s) || /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const c = Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return c > 0 && c <= MAX_CENTAVOS ? c : null;
}

/** @param {number} c */
export function reais(c) {
  const abs = Math.abs(c);
  return `${c < 0 ? '−' : ''}R$ ${Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+$)/g, '.')},${String(abs % 100).padStart(2, '0')}`;
}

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
  if (tipo !== 'previsto' && b.data > hoje) return { erro: 'Data no futuro: use "Gasto previsto".' };
  const centavos = Number.isInteger(b.centavos) && b.centavos > 0 && b.centavos <= MAX_CENTAVOS ? b.centavos : centavosDe(b.valor);
  if (centavos === null) return { erro: 'Valor inválido. Exemplo: 66,82' };
  const ehGasto = tipo === 'gasto' || tipo === 'previsto';
  // Regra 3 (no topo): de uma doação só ficam a data e o valor.
  if (tipo === 'doacao') return { lancamento: { tipo, data: b.data, descricao: '', categoria: '', centavos, original: '', devolver: false, estimado: false, nota: '' } };
  const descricao = linha(b.descricao, 120);
  if (!descricao) return { erro: 'Escreva o que foi.' };
  return {
    lancamento: {
      tipo, data: b.data, descricao, centavos,
      categoria: ehGasto ? (Object.hasOwn(CATEGORIAS, String(b.categoria)) ? String(b.categoria) : 'outros') : '',
      original: linha(b.original, 40),
      // Gasto previsto ninguém adiantou ainda.
      devolver: tipo === 'gasto' && b.devolver === true,
      estimado: b.estimado === true,
      nota: linha(b.nota, 300),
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
  return c;
}

/** @param {unknown} id */
export const idValido = id => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id);

/** @param {Contas} c @param {string} texto @param {string} agora ISO */
export function registraMudanca(c, texto, agora) {
  c.rev++;
  c.atualizadoEm = agora;
  c.historico = [...c.historico, { em: agora, texto }].slice(-MAX_HISTORICO);
}

/** @param {Omit<Lancamento, 'id'>} l uma linha para o registro de mudanças */
export const resumoDoLancamento = l => `${TIPOS[l.tipo]} de ${dataBR(l.data)}, ${reais(l.centavos)}${l.descricao ? ` (${l.descricao})` : ''}`;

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

/** @param {{ data: string }} a @param {{ data: string }} b */
const maisNovoPrimeiro = (a, b) => b.data.localeCompare(a.data);

/**
 * O que a página pública pode ver. As doações entram só somadas; o registro de
 * mudanças, os ids e o que falta devolver ao dono ficam no painel.
 * @param {Contas} c
 */
export function visaoPublica(c) {
  const datas = c.lancamentos.filter(l => l.tipo === 'doacao').map(l => l.data).sort();
  const semId = (/** @type {Lancamento} */ l) => ({
    data: l.data, descricao: l.descricao, categoria: l.categoria, centavos: l.centavos, original: l.original, estimado: l.estimado, nota: l.nota,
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
    gastos, rendimentos: de('rendimento'), previstos: de('previsto'),
    porCategoria: [...porCategoria].sort((a, b) => b[1] - a[1]),
  };
}

// ---- CSV (o painel exporta, edita na planilha e importa de volta) ----

export const COLUNAS_CSV = ['id', 'tipo', 'data', 'descricao', 'categoria', 'valor', 'original', 'devolver', 'estimado', 'nota'];

/**
 * As linhas da tabela pública: as doações numa linha só, somadas.
 * @param {ReturnType<typeof visaoPublica>} v
 */
export function linhasPublicasCSV(v) {
  const valor = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',');
  return [
    { tipo: 'Doações', data: v.ultima, descricao: `${v.totais.nDoacoes} doações somadas`, categoria: '', valor: valor(v.totais.recebido), original: '', estimado: '', nota: '' },
    ...[['Rendimento', v.rendimentos], ['Gasto', v.gastos], ['Gasto previsto', v.previstos]].flatMap(([tipo, ls]) => /** @type {typeof v.gastos} */ (ls).map(l => ({
      tipo, data: l.data, descricao: l.descricao, categoria: CATEGORIAS[l.categoria] || '', valor: valor(l.centavos), original: l.original,
      estimado: l.estimado ? 'sim' : '', nota: l.nota,
    }))),
  ];
}

/**
 * CSV → linhas de células. Aceita vírgula ou ponto e vírgula (o Excel em
 * português salva com ponto e vírgula), aspas e BOM.
 * @param {string} texto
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
      else if (t[i + 1] === '"') { cel += '"'; i++; } else aspas = false;
    } else if (ch === '"' && !cel) aspas = true;
    else if (ch === sep) fechaCel();
    else if (ch === '\n') fechaLinha();
    else if (ch !== '\r') cel += ch;
  }
  fechaLinha();
  return linhas;
}

/** @param {string | undefined} v */
const sim = v => /^(sim|s|true|1)$/i.test(v || '');

/**
 * Importa um CSV sobre os lançamentos. Tudo ou nada: com uma linha errada,
 * nada entra e o erro diz qual. Linha com `id` atualiza a que existe (importar
 * duas vezes o mesmo arquivo não duplica); sem `id`, entra como nova.
 * @param {Contas} c
 * @param {string} texto
 * @param {string} hoje
 * @param {() => string} novoId
 * @returns {{ novos: number, atualizados: number, lancamentos: Lancamento[] } | { erro: string }}
 */
export function importaCSV(c, texto, hoje, novoId) {
  const linhas = leCSV(texto);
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
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(o.data);
    const r = validaLancamento({
      ...o, data: br ? `${br[3]}-${br[2]}-${br[1]}` : o.data, devolver: sim(o.devolver), estimado: sim(o.estimado),
    }, hoje);
    if ('erro' in r) return { erro: `Linha ${i + 2}: ${r.erro}` };
    if (o.id && !idValido(o.id)) return { erro: `Linha ${i + 2}: id inválido.` };
    if (o.id && noArquivo.has(o.id)) return { erro: `Linha ${i + 2}: id repetido no arquivo.` };
    const id = o.id || novoId();
    noArquivo.add(id);
    if (porId.has(id)) atualizados++; else novos++;
    porId.set(id, { id, ...r.lancamento });
  }
  if (porId.size > MAX_LANCAMENTOS) return { erro: `O limite é de ${MAX_LANCAMENTOS} lançamentos.` };
  return { novos, atualizados, lancamentos: [...porId.values()] };
}
