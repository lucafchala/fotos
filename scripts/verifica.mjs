// Os roteiros de navegador ao mesmo tempo (`npm run verifica`; é o que a CI roda).
// Quase todo o tempo deles é espera (animação, contagem, rede lenta de mentira), e
// os longos saem divididos por PARTE (scripts/roteiro.mjs).
//
//   npm run verifica                     todos
//   npm run verifica -- painel envio     só estes
//   JUNTOS=2 npm run verifica            menos ao mesmo tempo, em máquina fraca
//
// Uma linha por roteiro; do que falhou, a conferência e o motivo. Antes de tudo regera os
// scripts minificados: é o que o Worker serve, e com o antigo o roteiro olharia o código de ontem.

import { execFileSync, spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

/** Roteiro → em quantas partes. Do mais demorado para o mais rápido. */
const ROTEIROS = { galeria: 4, evento: 2, painel: 2, celular: 2, envio: 1, retro: 1, previa: 1, mosaico: 1 };

const raiz = fileURLToPath(new URL('..', import.meta.url));
const pedidos = process.argv.slice(2);
const estranho = pedidos.find(p => !(p in ROTEIROS));
if (estranho) { console.error(`Não conheço o roteiro "${estranho}". Há: ${Object.keys(ROTEIROS).join(', ')}.`); process.exit(2); }

const fila = Object.entries(ROTEIROS).filter(([r]) => !pedidos.length || pedidos.includes(r))
  .flatMap(([r, n]) => Array.from({ length: n }, (_, i) => ({ nome: n > 1 ? `${r} ${i + 1}/${n}` : r, arquivo: `scripts/verifica-${r}.mjs`, parte: `${i + 1}/${n}` })));

/** @param {{ nome: string, arquivo: string, parte: string }} t @returns {Promise<{ ok: boolean, n: number }>} */
const roda = t => new Promise(pronto => {
  const inicio = Date.now();
  const p = spawn(process.execPath, ['--import', './scripts/node-com-workers.mjs', t.arquivo], { cwd: raiz, env: { ...process.env, PARTE: t.parte } });
  let saida = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { saida += d; });
  p.on('close', codigo => {
    const linhas = saida.trim().split('\n');
    const n = Number((linhas.at(-1) || '').match(/^(\d+) ok/)?.[1] || 0);
    const falhas = linhas.filter(l => l.startsWith('FALHA'));
    const ok = codigo === 0 && n > 0;
    console.log(`${ok ? 'ok   ' : 'FALHOU'} ${t.nome} (${n} conferências, ${Math.round((Date.now() - inicio) / 1000)} s)`);
    // Morreu sem dar o veredito: o fim da saída é o que há para ler.
    if (!ok) console.log((falhas.length ? falhas : linhas.slice(-15)).map(l => `  ${l}`).join('\n'));
    pronto({ ok, n });
  });
});

const inicio = Date.now();
execFileSync(process.execPath, ['scripts/build-min.mjs'], { cwd: raiz, stdio: ['ignore', 'ignore', 'inherit'] });
/** @type {{ ok: boolean, n: number }[]} */
const fim = [];
const juntos = Number(process.env.JUNTOS) || availableParallelism() + 2;
await Promise.all(Array.from({ length: juntos }, async () => { for (let t = fila.shift(); t; t = fila.shift()) fim.push(await roda(t)); }));
const ruins = fim.filter(f => !f.ok).length;
console.log(`${ruins ? `${ruins} roteiro(s) com falha` : 'Tudo passou'}: ${fim.reduce((s, f) => s + f.n, 0)} conferências em ${Math.round((Date.now() - inicio) / 1000)} s.`);
process.exit(ruins ? 1 : 0);
