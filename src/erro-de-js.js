// As mensagens de erro de JavaScript que a página manda junto com a velocidade (/api/perf). O
// navegador limpa antes de mandar (src/navegador/vitais.js) e o servidor limpa de novo, porque
// o corpo pode ser forjado: os dois usam este arquivo.

/** Quantos erros uma visita manda. */
export const PERF_ERR_MAX = 3;
/** Até quantos caracteres de cada um. */
const PERF_ERR_LEN = 200;

/**
 * Deixa de uma mensagem de erro só o que ajuda a achar o defeito: sem URL (com o caminho e a
 * query que ela carrega), sem e-mail, sem token comprido (slug de pedido, id do Drive, sessão) e
 * sem quebra de linha. Mensagem de erro do browser cita valores da página, e a página do evento
 * tem nome de cliente e id de pasta: nada disso deve parar num log.
 * @param {unknown} v
 */
export function limparMensagemErro(v) {
  return String(v == null ? '' : v)
    .slice(0, 2000)
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s)'"]*/gi, '<url>')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<email>')
    .replace(/\?[^\s)'"]+/g, '?')
    .replace(/[A-Za-z0-9_-]{24,}/g, '<tok>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PERF_ERR_LEN);
}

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
