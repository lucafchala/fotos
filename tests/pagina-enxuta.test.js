// A página sai sem os comentários do código (`semComentarios`, src/respostas.js). O que se
// prende aqui: o código que sobra é o MESMO. O juiz é o esbuild, que ignora comentário e
// espaço: minificados, o antes e o depois têm de ser iguais, em toda página do site. Uma linha
// começada por `//` dentro de uma crase, por exemplo, sumiria calada e reprova aqui.

import { describe, it, expect } from 'vitest';
import { transformSync } from 'esbuild';
import { brotliCompressSync, constants } from 'node:zlib';
import { semComentarios, html } from '../src/respostas.js';
import { paginas, variacoes } from './helpers/paginas.js';
import { SCRIPT_NOVAS, SCRIPT_ROSTO, SCRIPT_VISOR, SCRIPT_AVISO, SCRIPT_BUSCA, ROSTO_CSS, BUSCA_CSS } from '../src/ui/indice-comum.js';
import { SCRIPT_ENVIO, SCRIPT_ENVIO_PAGINA, SCRIPT_TROCA } from '../src/ui/album.js';
import { SCRIPT_ENVIAR } from '../src/ui/enviar.js';

const BLOCO = /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/g;
/** @param {string} pagina */
const blocos = pagina => [...pagina.matchAll(BLOCO)].map(m => ({ tag: m[1], atributos: m[2], corpo: m[3] }));
/** @param {{ tag: string, atributos: string, corpo: string }} b */
const essencia = b => (b.tag === 'script' && /\b(?:type|src)=/.test(b.atributos) ? b.corpo
  : transformSync(b.corpo, { loader: b.tag === 'style' ? 'css' : 'js', minify: true, legalComments: 'none', charset: 'utf8' }).code);
/** O que há fora de <script>, <style> e comentário. @param {string} pagina */
function resto(pagina) {
  const partes = [];
  let i = 0;
  for (const m of pagina.matchAll(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g)) { partes.push(pagina.slice(i, m.index)); i = m.index + m[0].length; }
  return partes.concat(pagina.slice(i)).join('');
}

const soltos = { SCRIPT_NOVAS: SCRIPT_NOVAS('album'), SCRIPT_ROSTO, SCRIPT_VISOR, SCRIPT_AVISO, SCRIPT_BUSCA, SCRIPT_ENVIO, SCRIPT_ENVIO_PAGINA, SCRIPT_TROCA, SCRIPT_ENVIAR };
const TODAS = {
  ...variacoes(),
  ...Object.fromEntries(Object.entries(soltos).map(([n, s]) => [n, `<script nonce="N">${s}</script>`])),
  estilos: `<style>${ROSTO_CSS}${BUSCA_CSS}</style>`,
};

describe('a página sem comentários é a mesma página', () => {
  it.each(Object.entries(TODAS))('%s', (_nome, antes) => {
    const depois = semComentarios(antes);
    const a = blocos(antes), d = blocos(depois);
    expect(d.length).toBe(a.length);
    a.forEach((b, i) => {
      expect(d[i].atributos).toBe(b.atributos);
      expect(essencia(d[i])).toBe(essencia(b));
    });
    expect(resto(depois)).toBe(resto(antes));
    expect(depois).not.toContain('<!--');
    for (const b of d) if (!/\b(?:type|src)=/.test(b.atributos)) expect(b.corpo).not.toMatch(b.tag === 'style' ? /\/\*/ : /^[ \t]*\/\//m);
  });
});

describe('o que não é comentário fica', () => {
  it('texto da página, dado em JSON e texto dentro do script passam inteiros', () => {
    const igual = [
      '<p>// oi /* tudo */ bem</p>',
      '<script type="application/json" id="d">{"t":"\n// x\n/* y */"}</script>',
      '<script nonce="N">const T = "// oi /* x */ <!-- y -->"; f(a / b); // no fim da linha fica</script>',
    ];
    for (const p of igual) expect(semComentarios(p)).toBe(p);
  });
  it('código entre dois comentários fica, mesmo começando com um', () => {
    const js = ['  /** @type {any} */ (window).x = 1;', 'f();', '/* some */', '  /*', '   * some', '   */', 'g();', '// some', 'h(/* fica */);'];
    expect(semComentarios(`<script nonce="N">\n${js.join('\n')}\n</script>`)).toBe('<script nonce="N">\n  /** @type {any} */ (window).x = 1;\nf();\ng();\nh(/* fica */);\n</script>');
  });
  it('comentário sem fim fica como está, e muitos deles não travam', () => {
    for (const p of ['<p>a</p><!-- aberto <script>x</script>', '<script>\n/* aberto\nx();\n</script>', '<style>a{} /* aberto</style>']) expect(semComentarios(p)).toBe(p);
    const t = Date.now();
    for (const s of ['<!--', '<script', '<style>', '<script>\n/*\n']) semComentarios(s.repeat(60_000));
    expect(Date.now() - t).toBeLessThan(1500);
  });
  it('vale para toda página que passa por html(), e a de projeto encolhe de verdade', async () => {
    const antes = paginas().event;
    const servida = await html(antes, 200, 'N').text();
    expect(servida).toBe(semComentarios(antes));
    const br = (/** @type {string} */ s) => brotliCompressSync(s, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length;
    expect(br(servida)).toBeLessThan(br(antes) * 0.8);
  });
});
