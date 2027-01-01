// O renderizador dos documentos legais: escapa antes de formatar e rebaixa a texto todo
// link de GitHub.

import { escape } from '../utils.js';
import { DOC_PATH_TO_SLUG } from '../content/legal-docs.js';

/**
 * Uma entrada do índice lateral (só h2 e h3 entram).
 * @typedef {{ id: string, level: number, title: string }} ItemIndice
 */

// Subconjunto de Markdown sob medida para os documentos de conformidade — não
// uma lib genérica, pra não trazer superfície de XSS por um parser completo.
//
// Regra central: escapar PRIMEIRO, formatar DEPOIS. Todo texto passa por
// escape() antes das regras inline rodarem, então um `<script>` no markdown
// já virou `&lt;script&gt;` antes delas agirem — nenhuma consegue reconstituir
// uma tag.

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------
// Três destinos sobrevivem: caminho relativo pra outro documento (vira rota
// interna), URL absoluta do próprio site (vira relativa) e https externa
// (mantida, com rel="noopener"). Qualquer outra coisa — caminho de repo, link
// quebrado, qualquer coisa apontando pro GitHub — vira texto puro, sem
// depender de revisão manual de cada markdown.
const SITE_HOST = 'fotos.lucafchala.com';
// Filtro que NEGA: qualquer menção a github.com em qualquer ponto do href (de
// propósito sem âncora nem parser) vira texto puro. Testa também a forma com
// %XX decodificado (`gith%75b.com`). É negação, não lista de permitidos, por
// isso conta pedaços em vez de `includes`/regex, que o CodeQL lê como
// sanitização de URL incompleta.
const GITHUB = 'github.com';
const mencionaGithub = (/** @type {string} */ href) => {
  const baixo = href.toLowerCase();
  let decodificado = baixo;
  try { decodificado = decodeURIComponent(baixo); } catch { /* % solto: fica o cru */ }
  return baixo.split(GITHUB).length > 1 || decodificado.split(GITHUB).length > 1;
};

/**
 * @param {unknown} raw
 * @returns {string|null}
 */
export function resolveDocHref(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  const href = raw.trim();

  // Âncora dentro da própria página.
  if (href.startsWith('#')) return href;

  // Substring match deliberado: é regra de negação, então pegar demais é
  // seguro (vira texto puro); pegar de menos, não.
  if (mencionaGithub(href)) return null;

  // Documento irmão, em qualquer das formas relativas que os markdowns usam.
  // Object.hasOwn antes de indexar, pelo mesmo motivo do `?tema=` em index.js:
  // sem ele, um link para `constructor` (ou `toString`) acha o membro do
  // Object.prototype, o valor é truthy e o href publicado vira
  // "/legal/function Object() { [native code] }".
  const withoutAnchor = href.split('#')[0];
  if (Object.hasOwn(DOC_PATH_TO_SLUG, withoutAnchor)) {
    return '/legal/' + /** @type {Record<string, string>} */ (DOC_PATH_TO_SLUG)[withoutAnchor];
  }

  // `//exemplo.com/x` também começa com `/`, mas é protocol-relative — o
  // browser resolve como https://exemplo.com/x. Excluir aqui manda pro
  // new URL() abaixo em vez de pular a validação de esquema/host e sair
  // sem rel="noopener" (isExternal() só casa ^https://).
  if (href.startsWith('/') && !href.startsWith('//')) return href;

  // Antes de tratar o resto como URL: mailto: não sobrevive à checagem de
  // esquema abaixo e precisa passar aqui.
  if (/^mailto:/i.test(href)) return href;

  // Daqui pra frente quem decide é o parser (new URL), não um prefix match:
  // startsWith('https://fotos.lucafchala.com') aceitaria hosts como
  // fotos.lucafchala.com.exemplo.com ou fotos.lucafchala.com@exemplo.com.
  let url;
  try {
    url = new URL(href);
  } catch {
    return null; // caminho de repo, link quebrado etc. — não é URL, vira texto
  }

  // Só https. `javascript:`, `data:` e `http:` param aqui.
  if (url.protocol !== 'https:') return null;

  // Próprio site → relativa, para não sair e voltar.
  //
  // `startsWith('//')` de novo aqui, e não é redundância com a checagem lá em
  // cima: `new URL('https://fotos.lucafchala.com//evil.example/x').pathname` é
  // "//evil.example/x", então o caminho de "mesmo host" reintroduzia justamente
  // o href protocol-relative que a checagem lá em cima existe para barrar — e o browser
  // resolve isso como https://evil.example/x, fora do site, sem rel="noopener".
  if (url.host === SITE_HOST) {
    const relativa = (url.pathname + url.search + url.hash) || '/';
    return relativa.startsWith('//') ? '/' + relativa.replace(/^\/+/, '') : relativa;
  }

  // Externa legítima. Devolve o texto original, sem a normalização do parser,
  // para o href publicado ser exatamente o que o documento escreveu.
  return href;
}

/** @param {string} href */
function isExternal(href) {
  return /^https:\/\//i.test(href);
}

// Desfaz escape() numa única passada: encadear replaces (&amp; primeiro,
// depois &quot;) desescapa duas vezes — `&amp;quot;` viraria aspas de verdade
// em vez do literal `&quot;`, abrindo o atributo href.
const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&lt;': '<', '&gt;': '>' };
const UNESCAPE_RE = /&(?:amp|quot|#x27|lt|gt);/g;

/** @param {string} s */
function unescapeEntities(s) {
  return s.replace(UNESCAPE_RE, /** @param {string} m */ m => /** @type {Record<string, string>} */ (ENTITIES)[m]);
}

// ---------------------------------------------------------------------------
// Formatação inline — roda SOBRE texto já escapado
// ---------------------------------------------------------------------------
const INLINE_CODE_RE = /`([^`]+)`/g;
const INLINE_LINK_RE = /\[([^\]]+)\]\(([^)\s]+)\)/g;
// Endereço solto, `<https://…>`, já escapado. O `&` só entra como `&amp;`: o
// `&gt;` do fecho nunca é engolido, e não há por onde o motor recuar.
const INLINE_AUTOLINK_RE = /&lt;(https:\/\/[^\s&]+(?:&amp;[^\s&]+)*)&gt;/g;
const INLINE_BOLD_RE = /\*\*([^*]+)\*\*/g;
const INLINE_ITALIC_RE = /(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g;
const INLINE_CODE_RESTORE_RE = /\uE000(\d+)\uE001/g;
const INLINE_ESCAPE_RE = /\\([\\_*[\]()#|-])/g;
const INLINE_ESCAPE_RESTORE_RE = /\uE002(\d+)\uE003/g;

/** @param {string} escaped */
function inline(escaped) {
  let s = escaped;

  // Código inline primeiro, pra não receber negrito/link. Marcador usa
  // caracteres de uso privado (não " CODE0 ") pra não injetar espaços nem
  // colidir com as regras seguintes.
  /** @type {string[]} */
  const codes = [];
  s = s.replace(INLINE_CODE_RE, /** @param {string} _ @param {string} code */ (_, code) => {
    codes.push(code);
    return '\uE000' + (codes.length - 1) + '\uE001';
  });

  // `\_` e companhia: a barra é do Markdown, não do texto. A linha de assinatura
  // dos modelos saía como "\_\_\_" (6.18.4). Marcador, e não o caractere direto,
  // para o `\*` não abrir itálico logo abaixo.
  /** @type {string[]} */
  const literais = [];
  s = s.replace(INLINE_ESCAPE_RE, /** @param {string} _ @param {string} c */ (_, c) => {
    literais.push(c);
    return '\uE002' + (literais.length - 1) + '\uE003';
  });

  // Links: [rótulo](destino). O destino já vem escapado, então desfazemos o
  // escape só para analisá-lo, e reescapamos ao emitir o atributo.
  const liga = (/** @type {string} */ label, /** @type {string} */ target) => {
    const raw = unescapeEntities(target);
    const href = resolveDocHref(raw);
    if (!href) return label; // rebaixado a texto puro
    const attrs = isExternal(href) ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escape(href)}"${attrs}>${label}</a>`;
  };
  s = s.replace(INLINE_LINK_RE, /** @param {string} whole @param {string} label @param {string} target */ (whole, label, target) => liga(label, target));
  // O endereço solto saía como texto, com os sinais de menor e maior à vista: o
  // da ANPD, para onde o titular reclama, não abria (6.18.4). Passa pelas mesmas
  // regras do link com rótulo; o rótulo é o endereço sem o https:// nem a barra.
  s = s.replace(INLINE_AUTOLINK_RE, /** @param {string} _ @param {string} url */ (_, url) => liga(url.slice('https://'.length).replace(/\/$/, ''), url));

  s = s.replace(INLINE_BOLD_RE, '<strong>$1</strong>');
  s = s.replace(INLINE_ITALIC_RE, '$1<em>$2</em>');

  s = s.replace(INLINE_ESCAPE_RESTORE_RE, /** @param {string} _ @param {string} i */ (_, i) => literais[Number(i)]);
  s = s.replace(INLINE_CODE_RESTORE_RE, /** @param {string} _ @param {string} i */ (_, i) => `<code>${codes[Number(i)]}</code>`);
  return s;
}

/** @param {unknown} raw */
function text(raw) {
  return inline(escape(raw));
}

// ---------------------------------------------------------------------------
// Blocos
// ---------------------------------------------------------------------------
const TABLE_ROW_TRIM_RE = /^\||\|$/g;

/** @param {string} line */
function tableRowCells(line) {
  // Descarta pipe inicial/final e divide. Não trata pipe escapado — os
  // documentos não usam.
  return line.replace(TABLE_ROW_TRIM_RE, '').split('|').map(c => c.trim());
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const HR_RE = /^\s*(?:---|\*\*\*|___)\s*$/;
const UL_RE = /^\s*[-*]\s+(.*)$/;
const OL_RE = /^\s*\d+\.\s+(.*)$/;
const QUOTE_RE = /^>\s?(.*)$/;
const TABLE_SEP_RE = /^\|?[\s:|-]+\|[\s:|-]*$/;
const FENCE_RE = /^```/;
/** Espaços no começo da linha. @param {string} l */
const recuoDe = l => l.length - l.trimStart().length;

/**
 * @param {unknown} md
 * @param {{ ids: Map<string, number>, tabelas: number, titulo: string }} [estado]
 *   o que vale para o documento inteiro: a citação é renderizada numa chamada
 *   própria e não pode repetir a âncora nem o nome de tabela de quem está fora
 * @returns {{ html: string, toc: ItemIndice[] }}
 */
export function renderMarkdown(md, estado = { ids: new Map(), tabelas: 0, titulo: '' }) {
  const lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  // Índice de headings, para a navegação lateral da página do documento.
  /** @type {ItemIndice[]} */
  const toc = [];
  /** @param {string} title */
  const headingId = title => {
    const base = title.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'secao';
    const n = (estado.ids.get(base) || 0) + 1;
    estado.ids.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };

  while (i < lines.length) {
    const line = lines[i];

    // --- bloco de código cercado ---
    if (FENCE_RE.test(line)) {
      const body = [];
      i++;
      while (i < lines.length && !FENCE_RE.test(lines[i])) { body.push(lines[i]); i++; }
      i++; // fecha
      // Também rola na própria caixa (ver a tabela): recebe foco pelo teclado.
      out.push(`<pre tabindex="0"><code>${escape(body.join('\n'))}</code></pre>`);
      continue;
    }

    if (!line.trim()) { i++; continue; }

    if (HR_RE.test(line)) { out.push('<hr>'); i++; continue; }

    // --- heading ---
    const h = line.match(HEADING_RE);
    if (h) {
      const level = Math.min(h[1].length, 6);
      const raw = h[2].trim().replace(/\s*#+\s*$/, '');
      const id = headingId(raw.replace(/[*`[\]()]/g, ''));
      estado.titulo = raw.replace(/[*`]/g, '');
      if (level === 2 || level === 3) toc.push({ id, level, title: estado.titulo });
      out.push(`<h${level} id="${escape(id)}">${text(raw)}</h${level}>`);
      i++;
      continue;
    }

    // --- tabela ---
    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1])) {
      const head = tableRowCells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(tableRowCells(lines[i]));
        i++;
      }
      // A tabela rola na própria caixa: sem foco, quem usa teclado não via as
      // últimas colunas; sem nome, o leitor de tela anunciava só "região". O
      // número separa duas tabelas da mesma seção. O canto vazio do cabeçalho é
      // <td>: um <th> sem texto vira um cabeçalho sem nome.
      estado.tabelas++;
      const nome = `Tabela ${estado.tabelas}${estado.titulo ? `: ${estado.titulo}` : ''} (role para o lado)`;
      // Cabeçalho todo vazio (as fichas de duas colunas) não vira linha: saía uma
      // faixa em branco no topo da tabela.
      const cabeca = head.some(Boolean)
        ? `<thead><tr>${head.map(c => (c ? `<th scope="col">${text(c)}</th>` : '<td></td>')).join('')}</tr></thead>`
        : '';
      out.push(
        `<div class="table-wrap" tabindex="0" role="region" aria-label="${escape(nome)}"><table>${cabeca}<tbody>` +
        rows.map(r => '<tr>' + r.map(c => `<td>${text(c)}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>'
      );
      continue;
    }

    // --- citação ---
    if (QUOTE_RE.test(line)) {
      const body = [];
      // match() uma vez em vez de test()+match(): evita o trabalho duplo e não
      // depende dos dois concordarem se alguém adicionar a flag /g depois.
      for (;;) {
        const m = i < lines.length ? lines[i].match(QUOTE_RE) : null;
        if (!m) break;
        body.push(m[1]);
        i++;
      }
      // Recursivo: as citações dos documentos contêm títulos, listas e tabelas
      // (é onde moram os avisos "não é parecer jurídico" e os modelos de termo).
      out.push(`<blockquote>${renderMarkdown(body.join('\n'), estado).html}</blockquote>`);
      continue;
    }

    // --- listas ---
    const isUl = UL_RE.test(line);
    const isOl = !isUl && OL_RE.test(line);
    if (isUl || isOl) {
      const re = isUl ? UL_RE : OL_RE;
      // Tudo o que vem recuado 2 ou mais é da entrada: a continuação do texto e,
      // dali em diante, lista ou bloco de código dentro dela. Achatada, a lista
      // de dentro fechava a de fora, e os passos seguintes recomeçavam do 1.
      const recuo = recuoDe(line);
      // A numeração é a do documento, mesmo quando uma linha em branco separa
      // as entradas em duas listas.
      const inicio = isOl ? parseInt(line, 10) : 1;
      const items = [];
      // Mesmo motivo da citação acima: uma passada de regex, e o grupo de
      // captura vem do próprio casamento que autorizou a iteração.
      for (;;) {
        const m = i < lines.length && recuoDe(lines[i]) < recuo + 2 ? lines[i].match(re) : null;
        if (!m) break;
        i++;
        const dentro = [];
        let cercado = false;
        while (i < lines.length && (cercado || (lines[i].trim() && recuoDe(lines[i]) >= recuo + 2))) {
          if (FENCE_RE.test(lines[i].trim())) cercado = !cercado;
          dentro.push(lines[i]);
          i++;
        }
        const corte = dentro.findIndex(l => UL_RE.test(l) || OL_RE.test(l) || FENCE_RE.test(l.trim()));
        const frase = corte < 0 ? dentro : dentro.slice(0, corte);
        const blocos = corte < 0 ? [] : dentro.slice(corte);
        const menor = Math.min(...blocos.filter(l => l.trim()).map(recuoDe));
        // Caixa de seleção dos modelos de termo: vira um quadrado visível em
        // vez de um "( )" solto, que numa página renderizada some.
        const item = [m[1], ...frase.map(l => l.trim())].join(' ')
          .replace(/^\[( |x|X)\]\s*/, (_, x) => (x === ' ' ? '☐ ' : '☑ '));
        const filhos = blocos.length ? renderMarkdown(blocos.map(l => l.slice(menor)).join('\n'), estado).html : '';
        items.push(`<li>${text(item)}${filhos}</li>`);
      }
      out.push(isUl ? `<ul>${items.join('')}</ul>` : `<ol${inicio > 1 ? ` start="${inicio}"` : ''}>${items.join('')}</ol>`);
      continue;
    }

    // --- parágrafo ---
    const para = [];
    while (
      i < lines.length && lines[i].trim() &&
      !HEADING_RE.test(lines[i]) && !HR_RE.test(lines[i]) &&
      !UL_RE.test(lines[i]) && !OL_RE.test(lines[i]) &&
      !QUOTE_RE.test(lines[i]) && !FENCE_RE.test(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    out.push(`<p>${text(para.join(' '))}</p>`);
  }

  return { html: out.join('\n'), toc };
}
