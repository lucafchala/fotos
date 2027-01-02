// Os ícones do site, da Lucide (lucide.dev, licença ISC). Grava em src/content/lucide.js só os
// que o código usa.
//
//   npm run build:lucide      depois de usar um ícone novo. O nome é o do site da Lucide, em
//                             camelCase: "circle-alert" → icone('circleAlert')

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LUCIDE = join(ROOT, 'node_modules/lucide-static');

/** @param {string} dir @returns {string[]} */
const fontes = dir => readdirSync(dir).flatMap(n => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return p.endsWith('content') ? [] : fontes(p);
  return p.endsWith('.js') ? [p] : [];
});

/** Os nomes que o código usa, em ordem. */
function usados() {
  const nomes = new Set();
  for (const f of fontes(join(ROOT, 'src'))) {
    const t = readFileSync(f, 'utf8');
    for (const re of [/\bicone(?:NoVisor|EmCss)?\('(\w+)'/g, /\bLUCIDE\.(\w+)/g]) for (const [, n] of t.matchAll(re)) nomes.add(n);
    for (const [, lista] of t.matchAll(/import \{([^}]*)\} from '[./]*content\/lucide\.js'/g)) for (const n of lista.split(',')) nomes.add(n.trim().split(' ')[0]);
  }
  return [...nomes].sort();
}

/** O texto de src/content/lucide.js. */
export function geraLucide() {
  const arquivoDe = new Map(readdirSync(join(LUCIDE, 'icons')).map(f => [f.slice(0, -4).replace(/-(\w)/g, (_, c) => c.toUpperCase()), f]));
  const { version } = JSON.parse(readFileSync(join(LUCIDE, 'package.json'), 'utf8'));
  const licenca = readFileSync(join(LUCIDE, 'LICENSE'), 'utf8').trim().split('\n').map(l => `// ${l}`.trimEnd()).join('\n');
  const linhas = usados().map(n => {
    const f = arquivoDe.get(n);
    if (!f) throw new Error(`a Lucide não tem o ícone "${n}"`);
    const corpo = readFileSync(join(LUCIDE, 'icons', f), 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '').replace(/\s*\n\s*/g, '').replaceAll(' />', '/>');
    return `export const ${n} = '${corpo}';`;
  });
  return `// ARQUIVO GERADO: não edite à mão. Gerar: npm run build:lucide\n//\n// Lucide ${version} (https://lucide.dev)\n${licenca}\n\n${linhas.join('\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const texto = geraLucide();
  writeFileSync(join(ROOT, 'src/content/lucide.js'), texto);
  console.log(`src/content/lucide.js: ${texto.split('\nexport').length - 1} ícones, ${texto.length} bytes`);
}
