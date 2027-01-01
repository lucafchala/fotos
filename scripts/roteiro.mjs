// O que todo roteiro de navegador faz igual: achar o Chromium, anotar cada
// conferência, não deixar um cenário quebrado derrubar os outros e dar o veredito.
//
// Variáveis, em qualquer roteiro:
//   SO_CENARIO=<trecho>  só os cenários com esse trecho no nome
//   PARTE=2/4            um em cada quatro; é como scripts/verifica.mjs divide os longos
//   TUDO=1               imprime também o que passou (o normal é só o que falhou)
//   CHROMIUM_PATH        outro executável

import { existsSync, readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { chromium } from 'playwright-core';

/**
 * O Chromium instalado na máquina. Nas sessões na nuvem ele não é o da revisão que
 * o playwright-core espera, e sem o caminho o `launch` nem abre. `undefined` (CI,
 * depois do `playwright-core install`) deixa o Playwright achar o dele.
 */
export function chromiumLocal() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  const dir = readdirSync(base).filter(d => /^chromium-\d+$/.test(d)).sort().pop();
  // O Playwright mudou a pasta de chrome-linux para chrome-linux64.
  return dir && ['chrome-linux64', 'chrome-linux'].map(p => `${base}/${dir}/${p}/chrome`).find(p => existsSync(p));
}

/**
 * O Chromium dos roteiros, sem saída para a internet: o que escapar da interceptação
 * (o navegador buscando uma página de antemão, um aviso na saída) falha na hora, em
 * vez de ir ao Google de verdade.
 * @param {import('playwright-core').LaunchOptions} [opcoes]
 */
export const abreNavegador = (opcoes = {}) => chromium.launch({
  executablePath: chromiumLocal(),
  ...opcoes,
  args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost', ...(opcoes.args || [])],
});

/** @param {string} url o `import.meta.url` do roteiro */
export function roteiro(url) {
  const arquivo = basename(new URL(url).pathname);
  const so = process.env.SO_CENARIO || '';
  const [parte, partes] = (process.env.PARTE || '1/1').split('/').map(Number);
  if (!(parte >= 1 && parte <= partes)) throw new Error(`PARTE=${process.env.PARTE}: o formato é 1/4`);
  /** @type {{ ok: boolean, nome: string, detalhe: string }[]} */
  const resultados = [];
  let vez = 0, rodados = 0;

  /** @param {boolean} ok @param {string} nome @param {unknown} [detalhe] */
  const registra = (ok, nome, detalhe = '') => { resultados.push({ ok: !!ok, nome, detalhe: typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe) }); };

  /**
   * Uma exceção no meio vira FALHA registrada, e os outros cenários rodam.
   * @param {string} nome @param {() => Promise<void>} fn
   */
  async function cenario(nome, fn) {
    if (so && !nome.includes(so)) return;
    if (vez++ % partes !== parte - 1) return;
    rodados++;
    try {
      await fn();
    } catch (e) {
      // A linha do roteiro onde quebrou: "Execution context was destroyed" sozinho não diz qual `evaluate` morreu (#302).
      const linha = ((e instanceof Error && e.stack) || '').split('\n').find(l => l.includes(arquivo));
      registra(false, `${nome}: o cenário quebrou no meio`, String(e instanceof Error ? e.message : e).split('\n')[0].slice(0, 300) + (linha ? ` (${linha.trim().slice(linha.trim().lastIndexOf(arquivo)).replace(/\)$/, '')})` : ''));
    }
  }

  /** Imprime o veredito e encerra o processo: 0 se tudo passou. @returns {never} */
  function fim() {
    if (so && partes === 1) registra(rodados > 0, `SO_CENARIO="${so}" acha algum cenário`, 'nenhum cenário tem esse trecho no nome');
    const falhas = resultados.filter(r => !r.ok);
    for (const r of process.env.TUDO ? resultados : falhas) console.log(`${r.ok ? 'OK   ' : 'FALHA'} ${r.nome}${r.detalhe && !r.ok ? ` — ${r.detalhe.slice(0, 600)}` : ''}`);
    console.log(`${resultados.length - falhas.length} ok, ${falhas.length} falha(s)`);
    process.exit(falhas.length ? 1 : 0);
  }

  return { registra, cenario, fim, resultados };
}
