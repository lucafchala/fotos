// Tudo o que um PR precisa passar fora do navegador, ao mesmo tempo e com a saída
// curta. É o mesmo comando da CI (job `checks`).
//
//   npm run confere                 tudo, em cerca de 1 min
//   npm run confere -- lint tipos   só estes (lint, tipos, unit, workers, bundle)
//
// Do que passou, uma linha; do que falhou, a saída, sem o ruído de sempre (o aviso
// do SQLite do Node e três mensagens do workerd por arquivo de teste).

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { garantePublico } from './publico.mjs';

/** @type {Record<string, string>} */
const PASSOS = {
  lint: 'npx eslint src tests scripts eslint.config.js --max-warnings 0',
  tipos: 'npx tsc -p tsconfig.json && npx tsc -p tsconfig.navegador.json',
  // A cobertura é medida na mesma passada dos testes: os limiares estão no vitest.config.js.
  unit: 'npx vitest run --project unit --coverage',
  workers: 'npx vitest run --project workers',
  bundle: 'npx wrangler versions upload --env= --dry-run --outdir .wrangler/confere',
};
/** Um binding que some do wrangler.toml não quebra o build: o Worker só passa a receber `undefined`. */
const BINDINGS = ['COUNTER', 'RATELIMIT', 'FOTOS', 'CONSENT_DB', 'FOTOS_R2', 'PERF', 'CF_VERSION_METADATA'];
const RUIDO = /ExperimentalWarning: SQLite|--trace-warnings|^Fallback service failed|^cgroup memory limit|^\[vitest-plugin\] "node:inspector"/;

const raiz = fileURLToPath(new URL('..', import.meta.url));
const minificado = () => readFileSync(`${raiz}src/content/min.js`, 'utf8');
const minAntes = minificado();

const pedidos = process.argv.slice(2);
const estranho = pedidos.find(p => !(p in PASSOS));
if (estranho) { console.error(`Não conheço "${estranho}". Há: ${Object.keys(PASSOS).join(', ')}.`); process.exit(2); }

/** O que só o `bundle` vê. @param {string} saida */
function queixasDoBundle(saida) {
  const faltam = BINDINGS.filter(b => !new RegExp(`env\\.${b}( |$)`, 'm').test(saida));
  return [
    ...(faltam.length ? [`sumiu do wrangler.toml: ${faltam.join(', ')}`] : []),
    // O `[build]` do wrangler refaz o arquivo, e o teste script-min, que roda ao
    // mesmo tempo, pode já ler o novo: quem vê o atraso é a comparação.
    ...(minificado() !== minAntes ? ['src/content/min.js estava atrás do fonte. Já foi refeito aqui: falta commitar.'] : []),
  ];
}

/** @param {string} nome @returns {Promise<boolean>} */
const roda = nome => new Promise(pronto => {
  const inicio = Date.now();
  const p = spawn(PASSOS[nome], { cwd: raiz, shell: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  let saida = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { saida += d; });
  p.on('close', codigo => {
    const queixas = nome === 'bundle' && !codigo ? queixasDoBundle(saida) : [];
    const ok = codigo === 0 && !queixas.length;
    const testes = saida.match(/Tests\s+(.+)/)?.[1];
    console.log(`${ok ? 'ok   ' : 'FALHOU'} ${nome}${testes ? `: ${testes.trim()}` : ''} (${Math.round((Date.now() - inicio) / 1000)} s)`);
    for (const q of queixas) console.log(`  ${q}`);
    if (codigo) console.log(saida.split('\n').filter(l => !RUIDO.test(l)).slice(-120).map(l => `  ${l}`).join('\n'));
    pronto(ok);
  });
});

// Antes de abrir os passos: as duas suítes e o bundle precisam da pasta, e montariam cada um a sua.
garantePublico();
const fim = await Promise.all((pedidos.length ? pedidos : Object.keys(PASSOS)).map(roda));
process.exit(fim.every(Boolean) ? 0 : 1);
