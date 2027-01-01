// Minifica no BUILD os scripts grandes servidos como arquivo imutável e grava em
// `src/content/min.js` o endereço (com o hash do texto-fonte) e o texto minificado de cada
// um. O Worker só conhece esse arquivo: o fonte legível não entra no pacote.
//
// Roda sozinho no deploy: `[build] command` do wrangler.toml chama
// `npm run build:min` antes de empacotar (`wrangler deploy`, `dev`,
// `versions upload`). O arquivo gerado também vai commitado, e
// `tests/script-min.test.js` reprova se ele ficar atrás do fonte.
//
// Só `minify`: nomes de topo não são renomeados (é um script clássico, e o
// painel compartilha `let events/categories/backupUltimo` com o <script>
// inline), então o comportamento é o mesmo; `target` baixo o bastante para
// não reescrever sintaxe que os celulares aceitam.

import { renameSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';
import { GALERIA_JS } from '../src/ui/galeria-js.js';
import { GALERIA_EXTRA_JS } from '../src/ui/galeria-js-extra.js';
import { PAINEL_JS } from '../src/ui/painel-js.js';
import { RETRO_JS } from '../src/ui/retro-js.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** @type {Record<string, { path: string, js: string }>} */
const min = {};
for (const a of [GALERIA_JS, GALERIA_EXTRA_JS, PAINEL_JS, RETRO_JS]) {
  const { code } = await transform(a.texto, { minify: true, target: 'es2020', legalComments: 'none', charset: 'utf8' });
  min[a.nome] = { path: a.path, js: code };
  console.log(`${a.path}: ${a.texto.length} -> ${code.length} bytes`);
}

// Grava ao lado e troca de nome: a suíte também roda isto, e outra execução em
// paralelo leria o arquivo pela metade.
const DESTINO = join(ROOT, 'src/content/min.js');
const PROVISORIO = `${DESTINO}.${process.pid}.tmp`;
writeFileSync(PROVISORIO,
  `// ARQUIVO GERADO — não edite à mão. Gerar: npm run build:min\nexport const SCRIPTS = ${JSON.stringify(min, null, 2)};\n`);
renameSync(PROVISORIO, DESTINO);
