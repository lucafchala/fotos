// Monta no BUILD os scripts servidos como arquivo imutável e grava em `src/content/min.js` o
// endereço (com o hash) e o texto minificado de cada um. O Worker só conhece esse arquivo: o
// fonte legível não entra no pacote.
//
// Roda sozinho no deploy: `[build] command` do wrangler.toml chama
// `npm run build:min` antes de empacotar (`wrangler deploy`, `dev`,
// `versions upload`). O arquivo gerado também vai commitado, e
// `tests/script-min.test.js` reprova se ele ficar atrás do fonte.
//
// Há dois tipos:
//   - Texto (a galeria e o painel, `src/ui/*-js*.js`): script clássico dentro de crase. Só
//     `minify`: nomes de topo não são renomeados (o painel compartilha `let events` com o
//     <script> inline), e o `target` é baixo o bastante para não reescrever sintaxe que os
//     celulares aceitam.
//   - Módulo (`src/navegador/`): módulos de verdade, com as bibliotecas do npm que eles usam,
//     juntados num arquivo só. As licenças delas vão no fim do arquivo.

import { renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';
import { PAINEL_JS } from '../src/ui/painel-js.js';
import { VENDOR } from '../src/content/vendor.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const TEXTOS = [GALERIA_JS, GALERIA_EXTRA_JS, PAINEL_JS];
// O nome, a entrada, o navegador mais antigo que precisa dele (quem faz vídeo já é recente) e o
// endereço de outro módulo que ele busca sozinho, que por isso vem antes na lista.
/** @type {{ nome: string, entrada: string, target: string, busca?: Record<string, string> }[]} */
const MODULOS = [
  { nome: 'visor', entrada: 'visor.js', target: 'es2021' },
  { nome: 'qr', entrada: 'qr.js', target: 'es2022' },
  { nome: 'ordena', entrada: 'ordena.js', target: 'es2022' },
  { nome: 'busca', entrada: 'busca.js', target: 'es2021' },
  { nome: 'vitais', entrada: 'vitais.js', target: 'es2021' },
  { nome: 'zip', entrada: 'zip.js', target: 'es2021' },
  { nome: 'selecao', entrada: 'selecao.js', target: 'es2021' },
  { nome: 'grade', entrada: 'grade.js', target: 'es2021' },
  { nome: 'barra', entrada: 'barra.js', target: 'es2021' },
  { nome: 'previa', entrada: 'previa.js', target: 'es2021' },
  { nome: 'mosaico', entrada: 'mosaico/ver.js', target: 'es2022' },
  { nome: 'monta', entrada: 'mosaico/monta.js', target: 'es2022' },
  { nome: 'video', entrada: 'video.js', target: 'es2022' },
  { nome: 'retro', entrada: 'retro/retro.js', target: 'es2021', busca: { ENDERECO_DO_VIDEO: 'video' } },
];

const noVendor = (/** @type {string} */ fonte) => JSON.stringify(/** @type {{ path: string }} */ (VENDOR.find(v => v.source === fonte)).path);
const DO_VENDOR = { PHOTOSWIPE: noVendor('vendor/photoswipe/photoswipe.esm.min.js'), CSS_DO_PHOTOSWIPE: noVendor('vendor/photoswipe/photoswipe.css') };

/** O que vai em src/content/min.js. @returns {Promise<Record<string, { path: string, js: string }>>} */
export async function geraScripts() {
  /** @type {Record<string, { path: string, js: string }>} */
  const r = {};
  for (const a of TEXTOS) {
    const { code } = await transform(a.texto, { minify: true, target: 'es2020', legalComments: 'none', charset: 'utf8' });
    r[a.nome] = { path: a.path, js: code };
  }
  for (const { nome, entrada, target, busca = {} } of MODULOS) {
    const { outputFiles: [f] } = await build({
      define: { ...DO_VENDOR, ...Object.fromEntries(Object.entries(busca).map(([constante, outro]) => [constante, JSON.stringify(r[outro].path)])) },
      // O PhotoSwipe não entra no pacote: é buscado no endereço que a galeria já usa.
      external: ['/vendor/*'],
      entryPoints: [join(ROOT, 'src/navegador', entrada)], absWorkingDir: ROOT,
      bundle: true, minify: true, format: 'iife', platform: 'browser', target, charset: 'utf8', legalComments: 'eof', write: false, logLevel: 'error',
    });
    r[nome] = { path: `/${nome}.${createHash('sha256').update(f.text).digest('hex').slice(0, 10)}.js`, js: f.text };
  }
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const scripts = await geraScripts();
  for (const { path, js } of Object.values(scripts)) console.log(`${path}: ${js.length} bytes`);
  // Grava ao lado e troca de nome: a suíte também roda isto, e outra execução em
  // paralelo leria o arquivo pela metade.
  const DESTINO = join(ROOT, 'src/content/min.js');
  const PROVISORIO = `${DESTINO}.${process.pid}.tmp`;
  writeFileSync(PROVISORIO,
    `// ARQUIVO GERADO — não edite à mão. Gerar: npm run build:min\nexport const SCRIPTS = ${JSON.stringify(scripts, null, 2)};\n`);
  renameSync(PROVISORIO, DESTINO);
}
