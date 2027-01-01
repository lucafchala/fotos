// Suíte das PÁGINAS RENDERIZADAS.
//
// As páginas deste projeto são template string: `src/ui/**` monta HTML — e,
// dentro dele, blocos <script> inteiros — por concatenação. Isso cria uma
// classe de defeito que nenhuma das outras suítes alcança e que o linter não
// vê, porque para o ESLint aquilo é uma string:
//
//   - uma crase ou um `${` escritos por engano dentro do literal FECHAM o
//     template mais cedo e quebram o JavaScript emitido;
//   - uma barra escapada a mais ou a menos numa regex emitida muda o padrão;
//   - um `</script>` literal no meio de um dado encerra o bloco no browser.
//
// Em todos esses casos `npm test`, `eslint` e `tsc` passam verdes e a página
// chega quebrada ao visitante. É exatamente a armadilha que o docs/VERIFICACAO
// .md descreve: cobertura de template mede se a função foi CHAMADA, não se a
// página está certa.
//
// O que esta suíte faz é barato e pega justamente isso: renderiza cada página,
// extrai os blocos e PARSEIA o que saiu.

import { entreTags, entreTagsOuErro, varreBlocos } from './helpers/trechos.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import vm from 'node:vm';
import { contentSecurityPolicy } from '../src/security.js';
import { dashboardHTML } from './helpers/painel-inline.js';
import { galleryHTML } from '../src/ui/gallery.js';
import { eventHTML } from '../src/ui/event.js';
import { SCRIPT_BUSCA, SCRIPT_ROSTO } from '../src/ui/indice-comum.js';
import { aboutHTML } from '../src/ui/about.js';
import { supportHTML } from '../src/ui/support.js';
import { privacyHTML } from '../src/ui/privacy.js';
import { termsHTML } from '../src/ui/terms.js';
import { perfBootScript } from '../src/perf-pagina.js';
import { degradedHealth, resetDegraded } from '../src/degradacao.js';
import { fontPreloadHTML, fontFaceCSS } from '../src/html.js';
import { TURNSTILE_SITE_KEY } from '../src/config.js';
import { readFileSync, readdirSync } from 'node:fs';

import {
  EVENTO, paginas, variacoes, blocos, contaScriptTags,
  handlersInline, scriptsSemNonce, urlsJavascript, tagsDeAbertura,
} from './helpers/paginas.js';

describe('scripts embutidos nas páginas', () => {
  it.each(Object.keys(paginas()))('o JavaScript emitido por %s é sintaticamente válido', nome => {
    const { js } = blocos(paginas()[nome]);
    for (const [i, src] of js.entries()) {
      if (!src.trim()) continue;
      // `new vm.Script` compila sem executar: é o parser do V8 dizendo se o
      // que saiu do template é JavaScript de verdade.
      expect(() => new vm.Script(src), `${nome} bloco #${i}`).not.toThrow();
    }
  });

  it.each(Object.keys(paginas()))('o script de DADOS emitido por %s é JSON válido', nome => {
    // JSON-LD quebrado não derruba a página, e é justamente por isso que passa
    // despercebido: só o rich-results do Google reclama, meses depois. Mesma
    // coisa com as speculation rules: regra inválida é simplesmente ignorada,
    // e o prefetch some sem nenhum sinal.
    const { dados } = blocos(paginas()[nome]);
    for (const [i, src] of dados.entries()) {
      expect(() => JSON.parse(src), `${nome} bloco #${i}`).not.toThrow();
    }
  });

  it('nenhuma página fecha um <script> cedo demais', () => {
    // Um `</script>` literal dentro de um bloco encerra o script no PARSER DO
    // BROWSER, independentemente de estar dentro de uma string JS. É o motivo
    // de event.js escapar `<` e `>` ao serializar o `photosJSON`.
    for (const [nome, html] of Object.entries(paginas())) {
      const { abre, fecha } = contaScriptTags(html);
      expect(fecha, `${nome}: <script> e </script> desbalanceados`).toBe(abre);
    }
  });
});

describe('dicas de conexão no cabeçalho', () => {
  // Até o #131 o Inter vinha do Google Fonts e estes testes travavam o PAR de
  // preconnects (CSS em fonts.googleapis.com, WOFF2 em fonts.gstatic.com) —
  // meio par já tinha existido em doze cabeçalhos ao mesmo tempo. A fonte
  // agora sai da própria origem, e o que precisa ficar preso é outro par: o
  // preload e o @font-face apontando para o MESMO arquivo. Se divergirem, o
  // browser baixa a fonte duas vezes e avisa "preloaded but not used" — de
  // novo um defeito que só um waterfall de rede mostraria.
  const paginasComFonte = Object.entries(paginas());

  it.each(paginasComFonte.map(([nome]) => nome))(
    '%s pré-carrega a fonte da própria origem e a declara no <style>',
    nome => {
      const html = paginas()[nome];
      expect(html, `${nome}: preload da fonte ausente`).toContain(fontPreloadHTML());
      const css = [...varreBlocos(html, 'style')].map(m => m[0]).join('\n');
      expect(css, `${nome}: @font-face ausente do <style>`).toContain(fontFaceCSS());
      const preload = /<link rel="preload" href="([^"]+)" as="font"/.exec(html);
      const urls = [...css.matchAll(/@font-face\{[^}]*src:url\(([^)]+)\)/g)].map(m => m[1]);
      expect(urls, `${nome}: o preload aponta para um arquivo que nenhum @font-face usa`).toContain(preload?.[1]);
    },
  );

  it.each(paginasComFonte.map(([nome]) => nome))('%s não fala mais com o Google Fonts', nome => {
    // Nem <link>, nem preconnect, nem @import: qualquer menção levaria o IP
    // do visitante de volta a um terceiro que os documentos legais já dizem
    // ter sido eliminado.
    for (const h of ['fonts.googleapis.com', 'fonts.gstatic.com']) expect(paginas()[nome]).not.toContain(h);
  });

  it('a galeria preconecta ao host das miniaturas', () => {
    // Todo card desta página busca a miniatura em lh3.googleusercontent.com.
    // A página de projeto já fazia isso com UMA imagem; a galeria abre com
    // dezenas e não fazia.
    const html = galleryHTML([EVENTO], null, 'NONCE');
    expect(html).toContain('<link rel="preconnect" href="https://lh3.googleusercontent.com">');
  });

  it('a página de projeto continua preconectando ao host das fotos', () => {
    const html = eventHTML(EVENTO, '2026', null, 'NONCE', 'nonce-drive', 'form-token');
    expect(html).toContain('<link rel="preconnect" href="https://lh3.googleusercontent.com">');
  });

  it('nenhuma página preconecta a um host que a CSP não deixa carregar', () => {
    // Preconnect não passa pela CSP (não busca nada), então um host aqui que
    // a política recusa é trabalho de rede jogado fora — e a divergência não
    // apareceria em lugar nenhum. Amarrar os dois lados aqui evita que uma
    // origem removida da CSP fique para trás no cabeçalho.
    const fontes = contentSecurityPolicy('N').split(/[\s;]+/).filter(f => f.startsWith('https://'));
    const permitido = (/** @type {string} */ u) => fontes.some(f => f === u || (f.startsWith('https://*.') && u.endsWith(f.slice('https://*'.length))));
    for (const [nome, html] of paginasComFonte) {
      for (const m of html.matchAll(/<link rel="preconnect" href="([^"]+)"/g)) {
        expect(permitido(m[1]), `${nome}: preconnect a ${m[1]}, que a CSP não permite`).toBe(true);
      }
    }
  });
});

describe('página de projeto: sem onboarding na frente das fotos', () => {
  // O tour de 6 passos saiu: um overlay que aparecia 900 ms depois da carga e
  // tinha que ser dispensado antes de olhar as fotos. Os seis alvos que ele
  // apontava já são controles rotulados ("Acessar fotos", "Solicitar remoção
  // de foto", "WhatsApp", "Copiar link", e os links de rodapé Sobre /
  // Equipamento / Suporte), então não houve UI para repor.
  //
  // O teste existe porque a remoção foi espalhada — CSS, marcação, um bloco de
  // JS e cinco pontos de acoplamento em funções de OUTROS modais. Um pedaço
  // esquecido não quebra nada visível: sobra CSS morto, ou um
  // `getElementById('tour')` que devolve null e só estoura quando alguém abre
  // o lightbox.
  const html = () => eventHTML(EVENTO, '2026', null, 'NONCE', 'nonce-drive', 'form-token');

  it.each(['tour', 'startTour', 'skipTour', 'TOUR_STEPS', 'tour_dismissed'])(
    'não emite nenhum vestígio de %s',
    termo => { expect(html()).not.toContain(termo); },
  );

  it('as ações que o tour ensinava seguem rotuladas por extenso', () => {
    // Se um dia alguém trocar um destes rótulos por só-ícone, o argumento que
    // justificou remover o tour deixa de valer — e este teste avisa.
    const h = html();
    for (const rotulo of ['Acessar fotos', 'Solicitar remoção de foto', 'WhatsApp', 'Copiar link']) {
      expect(h, `rótulo "${rotulo}" sumiu`).toContain(rotulo);
    }
  });

  it('o rodapé perdeu o link do tour e manteve o resto', () => {
    const h = html();
    expect(h).not.toContain('Ver tour novamente');
    for (const rotulo of ['Sobre', 'Equipamento', 'Suporte', 'Legal', 'Código-fonte']) {
      expect(h, `link legal "${rotulo}" sumiu`).toContain(`class="legal-link">${rotulo}</a>`);
    }
  });
});

describe('álbum público: sem o popup "Nova galeria de fotos" (v3.1)', () => {
  // O popup (modal, 4 s de contagem, uma vez por visitante) saiu. Foi espalhado
  // em CSS, marcação, ações do clique delegado e um bloco de JS: um pedaço
  // esquecido deixa CSS morto ou um getElementById que devolve null.
  const evento = { ...EVENTO, slug: 'album-teste', driveUrl: 'https://drive.google.com/drive/folders/PASTA_TESTE_00001' };
  const html = () => eventHTML(evento, '2026', null, 'NONCE', 'nonce-drive', 'form-token');

  it('a página é mesmo de galeria pública (o teste não é vazio)', () => {
    expect(html()).toContain('href="/galeria/album-teste"');
  });

  it.each(['gal-novo', 'galNovo', 'fechaGalNovo', 'gal_novo', 'gn-fechar', 'gn-seg', 'gn-ir', 'Nova galeria de fotos', '<dialog'])(
    'não emite nenhum vestígio de %s',
    termo => { expect(html()).not.toContain(termo); },
  );
});

describe('galeria: prioridade e tamanho das capas', () => {
  // O que estes testes travam saiu de um PageSpeed real: LCP de 6,2 s numa
  // página cujo único número ruim era o peso das fotos. A capa em destaque
  // vinha com 756 KiB (=w1600 para exibir em 661 px), `loading="lazy"` e sem
  // `fetchpriority` — ou seja, o elemento que DEFINE o LCP era o último a ser
  // pedido. Nada disso aparece na suíte de outra forma: a página renderiza,
  // o HTML é válido, e só o waterfall de rede mostra.

  const capa = i => `https://lh3.googleusercontent.com/d/FOTO${i}`;
  const evento = (i, extra = {}) => ({
    ...EVENTO, id: `id${i}`, slug: `evt${i}`, title: `Projeto ${i}`,
    // sortEvents ordena por data decrescente: datas caindo mantêm evento(0) na frente.
    thumbnailUrl: capa(i), date: `2026-01-${String(20 - i)}`, ...extra,
  });
  const galeria = (...eventos) => galleryHTML(eventos, null, 'NONCE');

  // Só as <img> de foto. Duas exclusões, as duas aprendidas na marra:
  //   - o SVG do placeholder não é <img>, então já fica de fora;
  //   - o <style> desta página tem comentários de CSS que CITAM marcação
  //     ("a altura da <img> não resolve"), e isso vai para o HTML tal e qual.
  //     Varrer a página inteira colhe essa citação como se fosse uma tag.
  //
  // Por FAIXA, não por remoção. A versão que apagava o <style> da string com
  // `replace` foi reprovada pelo CodeQL como "Incomplete multi-character
  // sanitization", e com razão: uma passada só de replace pode deixar o padrão
  // de pé — em `<sty<style>le>`, remover o miolo REMONTA um `<style>` no que
  // sobra. Aqui nada é apagado: marcamos onde cada bloco começa e termina e
  // descartamos as tags que caem dentro. É seleção, não higienização, então a
  // classe inteira de defeito deixa de existir em vez de ser remendada.
  const faixasDeEstilo = html => [...varreBlocos(html, 'style')]
    .map(m => [m.index, m.index + m[0].length]);
  const imgs = (html) => {
    const faixas = faixasDeEstilo(html);
    return [...html.matchAll(/<img\b[^>]*>/gi)]
      .filter(m => !faixas.some(([ini, fim]) => m.index >= ini && m.index < fim))
      .map(m => m[0]);
  };

  it('exatamente uma capa é eager e prioritária — a primeira', () => {
    const html = galeria(evento(0), evento(1), evento(2));
    const altas = imgs(html).filter(t => t.includes('fetchpriority="high"'));
    expect(altas).toHaveLength(1);
    // Prioridade alta com loading=lazy se anulam: o browser adia a busca e a
    // dica de prioridade só vale quando ela finalmente sai.
    expect(altas[0]).not.toContain('loading="lazy"');
    expect(altas[0]).toContain('FOTO0');
    for (const outra of imgs(html).filter(t => !t.includes('fetchpriority'))) {
      expect(outra, outra).toContain('loading="lazy"');
    }
  });

  it('a prioridade pula o card sem capa, que não pinta nada grande', () => {
    // `fetchpriority` num ícone de câmera seria desperdiçado e o LCP de
    // verdade — a primeira foto — continuaria atrás de um lazy.
    const html = galeria(evento(0, { thumbnailUrl: '' }), evento(1));
    const altas = imgs(html).filter(t => t.includes('fetchpriority="high"'));
    expect(altas).toHaveLength(1);
    expect(altas[0]).toContain('FOTO1');
  });

  it('oferece WebP por <source>, nunca no src cru', () => {
    // O `-rw` do lh3 só é seguro dentro de um <source type="image/webp">:
    // assim quem não decodifica WebP jamais pede a URL, e não dependemos de o
    // Google acertar a negociação por Accept. Num `src` seria uma aposta.
    const html = galeria(evento(0));
    expect(html).toContain('<source type="image/webp"');
    for (const tag of imgs(html)) {
      expect(tag, `src com -rw fora de um <source>: ${tag}`).not.toMatch(/src="[^"]*-rw"/);
    }
  });

  it('cada candidato do srcset declara a largura que realmente pediu', () => {
    // É a invariante que faz o srcset valer: o browser escolhe comparando o
    // descritor `w` com o `sizes`. Um descritor que não bate com o `=wN` da
    // URL faz ele escolher errado com toda a confiança do mundo.
    const html = galeria(evento(0, { pinned: true }), evento(1), evento(2));
    const sets = [...html.matchAll(/srcset="([^"]+)"/g)].map(m => m[1]);
    expect(sets.length).toBeGreaterThan(0);
    for (const set of sets) {
      for (const cand of set.split(', ')) {
        const [url, desc] = cand.split(' ');
        expect(url, cand).toMatch(/=w(\d+)(-rw)?$/);
        expect(desc, cand).toBe(`${url.match(/=w(\d+)/)[1]}w`);
      }
    }
  });

  it('toda <img> com srcset também manda sizes', () => {
    // Sem `sizes`, um srcset em descritores `w` vale 100vw — o browser pega o
    // maior candidato e o trabalho todo vira download maior que antes.
    const html = galeria(evento(0, { pinned: true }), evento(1));
    for (const tag of [...imgs(html), ...html.match(/<source\b[^>]*>/g) || []]) {
      if (tag.includes('srcset=')) expect(tag, tag).toContain('sizes=');
    }
  });

  it('o card em destaque pede larguras maiores que o card da grade', () => {
    // Um fixado sozinho vira hero de largura cheia; pedir a largura da grade
    // para ele seria servir 300 px numa faixa de 749 px.
    const html = galeria(evento(0, { pinned: true }), evento(1));
    expect(html).toContain('FOTO0=w1600');
    expect(html).not.toContain('FOTO1=w1600');
  });

  it('a capa borrada de "em breve" não baixa tamanho de foto', () => {
    // Ela sai com blur(8px) por cima: é textura, não fotografia.
    const html = galeria(evento(0, { comingSoon: true }));
    expect(html).toContain('FOTO0=w320');
    expect(html).not.toContain('FOTO0=w600');
  });

  it('nenhum handler inline sobrou nas capas', () => {
    // `load`/`error` são capturados por um par de listeners no bloco do <head>.
    // Um onload= aqui seria bloqueado pela CSP estrita (a aplicada, #126) — a
    // varredura de todas as páginas está em "CSP estrita" mais abaixo.
    const html = galeria(evento(0), evento(1));
    expect(html).not.toContain('onload="imgSettled');
    expect(html).not.toContain('onerror="imgSettled');
  });

  it('a galeria continua legível sem JavaScript', () => {
    // A capa só aparece quando o script tira a classe "loading". Sem o
    // <noscript>, quem bloqueia script recebe uma grade de retângulos cinzas
    // que nunca viram foto.
    const html = galeria(evento(0));
    const inner = (entreTags(html, '<noscript', '</noscript', { ci: true }) ?? '').trim();
    const [estilo] = varreBlocos(inner, 'style');
    const ns = estilo && estilo.index === 0 && estilo[0].length === inner.length ? estilo : null;
    expect(ns, 'bloco <noscript> ausente').not.toBeNull();
    expect(ns[2]).toContain('.thumb.loading img{opacity:1}');
  });

  it('o prefetch é prefetch, com nonce, e não alcança o painel', () => {
    // `prerender` executaria o JS da página — beacon de performance e o da
    // Cloudflare disparariam por uma visita que talvez não aconteça.
    const html = galeria(evento(0));
    const bloco = varreBlocos(html, 'script').find(m => m[1].toLowerCase().includes('type="speculationrules"'));
    expect(bloco, 'bloco de speculation rules ausente').toBeDefined();
    expect(bloco[0]).toContain('nonce="NONCE"');
    const regras = JSON.parse(bloco[2]);
    expect(regras.prerender).toBeUndefined();
    expect(regras.prefetch[0].eagerness).toBe('moderate');
    const nots = regras.prefetch[0].where.and.filter(c => c.not).map(c => c.not.href_matches);
    expect(nots).toContain('/dashboard*');
    expect(nots).toContain('/api/*');
  });
});

describe('painel: dado guardado não vira marcação', () => {
  // O restore de backup é o único caminho que grava eventos em KV sem passar
  // por `normalizeEventFields` — o próprio código diz isso. `sanitizeRestored
  // Event` cobre os campos de URL, mas `id` e `status` passavam verbatim, e o
  // painel os interpolava CRUS em `data-id="…"` e `class="st-…"` no template
  // que roda no browser. Um backup adulterado (o cenário plausível é social:
  // "restaura esse arquivo aí") plantava marcação dentro do painel logado.
  //
  // O servidor já escapava esses mesmos campos na primeira renderização; era
  // só o caminho do cliente que não. Divergência entre os dois é o modo de
  // falha clássico de uma página renderizada dos dois lados.
  const HOSTIL = '" onmouseover="alert(1)" x="';

  it('escapa o id do evento no template do cliente', () => {
    const html = dashboardHTML([{ ...EVENTO, id: HOSTIL }], [], 'NONCE');
    expect(html).not.toContain('onmouseover="alert(1)"');
    expect(html).toContain('&quot; onmouseover=&quot;alert(1)&quot;');
  });

  it('escapa o status do evento no template do cliente', () => {
    const html = dashboardHTML([{ ...EVENTO, status: HOSTIL }], [], 'NONCE');
    expect(html).not.toContain('onmouseover="alert(1)"');
  });

  it('um status desconhecido vira texto, não "undefined"', () => {
    // `STATUS_LABELS[st]` devolvia undefined para qualquer status fora da
    // lista — e um backup restaurado pode trazer qualquer coisa. Renderizar a
    // string "undefined" num badge é o tipo de defeito que ninguém reporta.
    const html = dashboardHTML([{ ...EVENTO, status: 'desconhecido' }], [], 'NONCE');
    expect(html).not.toMatch(/>undefined</);
  });

  it('não deixa um esquema javascript: chegar ao src da miniatura', () => {
    // Mesmo contrato das páginas públicas: safeUrl mata o esquema, esc fecha o
    // atributo. Nenhum dos dois sozinho cobre os dois riscos.
    //
    // A asserção é sobre o SINK, não sobre a página inteira: o valor guardado
    // aparece legitimamente dentro do `eventsJSON` que o painel serializa para
    // o cliente re-renderizar. Ali ele é uma string de dados, não marcação — o
    // que precisa estar protegido é o atributo onde ele desemboca.
    const html = dashboardHTML([{ ...EVENTO, thumbnailUrl: 'javascript:alert(1)' }], [], 'NONCE');
    expect(html).not.toMatch(/src=["']javascript:/i);
    expect(html).not.toMatch(/src=["'][^"']*javascript:/i);
  });
});

describe('a própria varredura desta suíte', () => {
  // Achado do CodeQL sobre este arquivo (`Bad HTML filtering regexp`), fechado
  // com o teste que prova o conserto em vez de uma supressão. Um verificador
  // que só enxerga a forma minúscula do problema deixa passar exatamente o que
  // ele deveria pegar — e ainda dá a impressão de estar cobrindo.
  it('enxerga <SCRIPT> em qualquer caixa', () => {
    const { js } = blocos('<SCRIPT>var a = 1;</SCRIPT>');
    expect(js).toEqual(['var a = 1;']);
  });

  it('conta o fechamento em qualquer caixa, e com espaço antes do >', () => {
    // `</script >` é fechamento válido para o parser de HTML.
    expect(contaScriptTags('<script>a</SCRIPT >')).toEqual({ abre: 1, fecha: 1 });
  });

  it('enxerga uma tag de fechamento COM atributos', () => {
    // O tokenizador analisa os atributos de uma tag de fechamento e os
    // descarta — mas a tag fecha. `</script foo="bar">` encerra o bloco, e um
    // padrão que só admite espaço em branco antes do `>` não vê isso.
    expect(contaScriptTags('<script>a</script foo="bar">')).toEqual({ abre: 1, fecha: 1 });
    const { js } = blocos('<script>var a = 1;</script data-x>');
    expect(js).toEqual(['var a = 1;']);
  });

  it('não confunde o fechamento de uma tag de nome diferente', () => {
    expect(contaScriptTags('</scriptish>')).toEqual({ abre: 0, fecha: 0 });
  });

  it('casa o contraexemplo exato que o CodeQL apontou', () => {
    // Vem literalmente do alerta (`</script\t\n bar>`): tabulação, quebra de
    // linha E um atributo solto, tudo dentro da tag de fechamento. Fixado aqui
    // com o valor cru porque um contraexemplo dado pelo próprio analisador é o
    // melhor caso de regressão que existe — não é hipótese nossa sobre o que
    // pode aparecer, é a forma que a ferramenta sabe que quebra o padrão.
    expect(contaScriptTags('<script>a</script\t\n bar>')).toEqual({ abre: 1, fecha: 1 });
    expect(blocos('<script>var a=1;</script\t\n bar>').js).toEqual(['var a=1;']);
  });

  it('casa a tag de fechamento com barra de auto-fechamento', () => {
    // `</script/>` é erro de parsing para a especificação, mas ainda assim é
    // uma tag de fechamento — o tokenizador segue em frente e fecha o bloco.
    expect(contaScriptTags('<script>a</script/>')).toEqual({ abre: 1, fecha: 1 });
  });

  it('não confunde uma tag que só COMEÇA com "script"', () => {
    expect(contaScriptTags('<scriptish>')).toEqual({ abre: 0, fecha: 0 });
  });

  it('reconhece o JSON-LD com o atributo em maiúsculas', () => {
    const { js, jsonld } = blocos('<script TYPE="application/ld+json">{"a":1}</script>');
    expect(jsonld).toEqual(['{"a":1}']);
    expect(js).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Cartão de pré-visualização do link
// ---------------------------------------------------------------------------
// O que o destinatário de um link no WhatsApp vê ANTES de tocar. É o cartão,
// não a página, e ele é montado só a partir do <head> — nenhum script roda no
// scraper. Como o bloco agora sai de uma função só (socialMetaHTML), o que
// esta suíte cobre é o que cada página passa para ela: uma página que esqueça
// de chamá-la volta a ser um link sem cartão, e nada mais no projeto acusaria.

/** @param {string} html */
function metas(html) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const m of html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)">/g)) {
    if (!(m[1] in out)) out[m[1]] = m[2];
  }
  return out;
}

/** Páginas públicas — o painel é noindex e não se compartilha. */
const PUBLICAS = ['gallery', 'event', 'support', 'privacy', 'terms', 'about', 'gear', 'legal', 'doc'];

describe('cartão de pré-visualização do link', () => {
  it.each(PUBLICAS)('%s traz título, descrição, url e origem', nome => {
    const m = metas(paginas()[nome]);
    expect(m['og:title']).toBeTruthy();
    expect(m['og:description']).toBeTruthy();
    expect(m['og:url']).toMatch(/^https:\/\/fotos\.lucafchala\.com\//);
    expect(m['og:site_name']).toBe('fotos · Luca F. Chala');
    expect(m['og:locale']).toBe('pt_BR');
    expect(m['twitter:card']).toBeTruthy();
  });

  it.each(PUBLICAS)('%s repete a descrição do cartão na meta description', nome => {
    // Um texto só para busca e compartilhamento: separados, um envelhece
    // sozinho sem que nada acuse.
    const m = metas(paginas()[nome]);
    expect(m.description).toBe(m['og:description']);
  });

  it.each(PUBLICAS)('a descrição de %s cabe no que um scraper mostra', nome => {
    expect(metas(paginas()[nome])['og:description'].length).toBeLessThanOrEqual(300);
  });

  it('a página do projeto abre o cartão pelos fatos, com o colaborador logo após a data', () => {
    const m = metas(eventHTML(
      { ...EVENTO, eventCredits: 'Colégio Santa Cruz', longDescription: 'Colação de grau.' },
      '2026', null, 'NONCE', 'nonce-drive', 'form-token',
    ));
    expect(m['og:description']).toBe(
      '15 de janeiro de 2026 · Em colaboração com Colégio Santa Cruz · Casamento — Colação de grau.',
    );
  });

  it('projeto sem texto próprio assina com o nome completo e o @', () => {
    const descricao = (/** @type {object} */ extra) =>
      metas(eventHTML({ ...EVENTO, longDescription: '', ...extra }, '2026', null, 'N', 'nd', 'ft')).description;
    // Só a data era curto demais para o buscador, que montava outro trecho.
    expect(descricao({})).toBe('15 de janeiro de 2026 · Casamento — Fotos de Luca Ferriani Chala (@lucafchala).');
    // Com texto próprio, fica o texto.
    expect(descricao({ longDescription: 'Colação de grau.' })).toBe('15 de janeiro de 2026 · Casamento — Colação de grau.');
    // Fotos de outra pessoa (a turma): o nome dele não assina.
    expect(descricao({ galeriaCreditos: '* = Turma 2026' })).toBe('15 de janeiro de 2026 · Casamento');
  });

  it('a página do projeto anuncia acesso restrito', () => {
    const m = metas(eventHTML({ ...EVENTO, accessType: 'family' }, '2026', null, 'N', 'nd', 'ft'));
    expect(m['og:description']).toContain('Acesso restrito');
  });

  it('a página do projeto não promete acesso restrito quando é público', () => {
    const m = metas(eventHTML(EVENTO, '2026', null, 'N', 'nd', 'ft'));
    expect(m['og:description']).not.toContain('Acesso restrito');
  });

  it('a capa do projeto vai recortada no formato do cartão, com as dimensões declaradas', () => {
    // Sem width/height o WhatsApp precisa baixar a imagem para medir e, quando
    // o download demora, cai na miniatura quadrada em vez do cartão grande.
    const m = metas(eventHTML(EVENTO, '2026', null, 'N', 'nd', 'ft'));
    expect(m['og:image']).toBe('https://lh3.googleusercontent.com/d/AAA=w1200-h630-c');
    expect(m['og:image:width']).toBe('1200');
    expect(m['og:image:height']).toBe('630');
    expect(m['og:image:alt']).toBe('Foto de Evento');
    expect(m['twitter:card']).toBe('summary_large_image');
  });

  it('um projeto "em breve" usa o PNG próprio, do mesmo tamanho', () => {
    const m = metas(eventHTML({ ...EVENTO, comingSoon: true }, '2026', null, 'N', 'nd', 'ft'));
    expect(m['og:image']).toBe('https://fotos.lucafchala.com/og-coming-soon.png');
    expect(m['og:image:width']).toBe('1200');
    expect(m['og:description']).toMatch(/^Em breve/);
  });

  it('um projeto sem foto nenhuma usa o cartão padrão, não uma tag vazia', () => {
    const m = metas(eventHTML(
      { ...EVENTO, photos: [], thumbnailUrl: '' }, '2026', null, 'N', 'nd', 'ft',
    ));
    expect(m['og:image']).toBe('https://fotos.lucafchala.com/og-padrao.png');
    expect(m['og:image:width']).toBe('1200');
    expect(m['twitter:card']).toBe('summary_large_image');
  });

  it('a home resume o acervo com o nome primeiro e sem rótulos internos de categoria', () => {
    const h = galleryHTML([EVENTO], null, 'NONCE');
    const m = metas(h);
    expect(m['og:description']).toMatch(/^Fotos de Luca Ferriani Chala \(@lucafchala\): /);
    expect(m['og:description']).toContain('1 projeto');
    expect(m['og:description']).not.toContain('Casamento');
    expect(h).toContain('<title>Fotos de Luca F. Chala · Eventos, formaturas e viagens</title>');
  });

  it('o JSON-LD do projeto carrega os mesmos fatos do cartão', () => {
    const { jsonld } = blocos(eventHTML(
      { ...EVENTO, eventCredits: 'Colégio Santa Cruz' }, '2026', null, 'NONCE', 'nd', 'ft',
    ));
    const galeria = JSON.parse(jsonld[0]).find(n => n['@type'] === 'PhotoGallery');
    expect(galeria.creditText).toBe('Colégio Santa Cruz');
    expect(galeria.datePublished).toBe('2026-01-15');
    expect(galeria.genre).toBe('Casamento');
    // O nome da entidade é o da home (lucafchala.com): mesmo @id, mesmo nome.
    expect(galeria.author.name).toBe('Luca Ferriani Chala');
  });

  it('título e descrição do cartão saem escapados', () => {
    const m = metas(eventHTML(
      { ...EVENTO, title: 'Ensaio "Luz"', eventCredits: '<b>X</b>' }, '2026', null, 'N', 'nd', 'ft',
    ));
    expect(m['og:title']).toBe('Ensaio &quot;Luz&quot;');
    expect(m['og:description']).toContain('&lt;b&gt;X&lt;/b&gt;');
  });
});

// ---------------------------------------------------------------------------
describe('link de compartilhamento do WhatsApp', () => {
  // O valor vai para dentro de uma QUERY STRING que também é atributo HTML, e
  // as duas camadas pedem codificações diferentes. Só `escape()` transformava
  // um "&" do título em "&amp;", que o wa.me lê como fim do parâmetro: "Turma A
  // & B" chegava como "Veja as fotos de Turma A " — sem o resto da frase e, o
  // que importa, SEM O LINK. O botão parecia funcionar; a mensagem é que ia
  // truncada, e ninguém revisa a própria mensagem antes de mandar.
  const comTitulo = titulo => {
    const html = eventHTML({ ...EVENTO, title: titulo }, '2026', null, 'NONCE', 'dn', 'ft');
    const m = html.match(/href="(https:\/\/wa\.me\/[^"]*)"/);
    if (!m) throw new Error('botão do WhatsApp não encontrado na página');
    // O href sai escapado para HTML; desfazer isso é o que o browser faz antes
    // de navegar, e é o texto pós-navegação que estamos afirmando.
    return new URL(m[1].replace(/&amp;/g, '&')).searchParams.get('text');
  };

  it('entrega o título inteiro, com & e tudo, e o link junto', () => {
    const texto = comTitulo('Turma A & B');
    expect(texto).toContain('Turma A & B');
    expect(texto).toContain('/evento');
  });

  it('sobrevive aos caracteres que quebram uma query string', () => {
    for (const titulo of ['A & B', 'A ? B', 'A # B', 'A + B', 'A = B', '100% Ana']) {
      expect(comTitulo(titulo), titulo).toContain(titulo);
    }
  });

  it('o atributo href continua sendo HTML válido', () => {
    // encodeURIComponent resolve a query string mas não fecha o atributo:
    // ele não escapa aspas. escape() por cima é o que fecha. Os dois juntos,
    // nessa ordem — nenhum sozinho basta, e é por isso que o teste olha o
    // conteúdo do href, não a página (o título hostil aparece escapado em
    // vários outros lugares legítimos da marcação).
    const html = eventHTML({ ...EVENTO, title: 'A" onmouseover="alert(1)' }, '2026', null, 'NONCE', 'dn', 'ft');
    const m = html.match(/href="(https:\/\/wa\.me\/[^"]*)"/);
    expect(m, 'o botão tem de continuar sendo renderizado').not.toBeNull();
    // O que torna o valor inerte não é a palavra "onmouseover" sumir — ela
    // continua lá, percent-encoded, e não faz mal nenhum. É a ASPA e o IGUAL
    // não existirem crus: sem eles o atributo não fecha, e sem fechar o
    // atributo não há handler nenhum para o browser reconhecer.
    expect(m[1]).not.toContain('"');
    expect(m[1]).not.toContain('="');
    expect(m[1]).toContain('%22');
    // E o texto chega inteiro do outro lado, literal como foi escrito.
    expect(new URL(m[1]).searchParams.get('text')).toContain('A" onmouseover="alert(1)');
  });
});

// ---------------------------------------------------------------------------
describe('JSON-LD da página de projeto', () => {
  // O bloco é serializado por JSON.stringify e depois tem < e > neutralizados.
  // Passar `escape()` num campo ANTES disso injetava entidade HTML dentro do
  // JSON: um slug com "&" saía como "&amp;" no item da trilha — uma URL que não
  // existe, entregue a um buscador como se fosse canônica. O PhotoGallery já
  // fazia certo; eram os dois blocos discordando sobre o mesmo campo.
  const ld = ev => {
    const html = eventHTML(ev, '2026', null, 'NONCE', 'dn', 'ft');
    return JSON.parse(entreTagsOuErro(html, '<script type="application/ld+json"', '</script'));
  };

  it('não deixa entidade HTML entrar na URL da trilha', () => {
    // Slug com `&` não passa por `validateSlug`, então ele só chega aqui por
    // onde a validação não passa: `mergeRestore` grava o slug do backup
    // verbatim. É por isso que o defeito era invisível — com slug legítimo os
    // dois blocos coincidem, e só um dado restaurado revela a discordância.
    const [breadcrumb, gallery] = ld({ ...EVENTO, slug: 'a&b' });
    const item = breadcrumb.itemListElement[2].item;
    expect(item).toBe('https://fotos.lucafchala.com/a&b');
    expect(item, 'entidade HTML não é URL').not.toContain('&amp;');
    // Trilha e galeria descrevem o MESMO recurso: divergir é o defeito.
    expect(item).toBe(gallery.url);
  });

  it('o autor é a mesma entidade da home (@id), em todas as páginas', () => {
    // Sem o @id o buscador trata cada subdomínio como um autor diferente e a
    // busca pelo nome não liga as fotos ao resto do ecossistema.
    const [, gallery] = ld(EVENTO);
    expect(gallery.author['@id']).toBe('https://lucafchala.com/#person');
    expect(gallery.author.url).toBe('https://lucafchala.com/');
    const sobre = entreTags(aboutHTML('', 'NONCE'), '<script type="application/ld+json"', '</script');
    expect(sobre, '/sobre precisa de JSON-LD').not.toBeNull();
    const perfil = JSON.parse(/** @type {string} */ (sobre));
    expect(perfil['@type']).toBe('ProfilePage');
    expect(perfil.mainEntity['@id']).toBe('https://lucafchala.com/#person');
  });

  it('a busca pelo nome: por extenso e com o @ na home, em /sobre e no rodapé de toda página (6.18.0)', () => {
    const lds = (/** @type {string} */ h) => JSON.parse(entreTagsOuErro(h, '<script type="application/ld+json"', '</script'));
    const home = galleryHTML([EVENTO], null, 'NONCE');
    const [site, acervo] = lds(home)['@graph'];
    // O nome do site só vale na raiz do domínio: a home é a única daqui que o declara.
    expect(site).toMatchObject({ '@type': 'WebSite', name: 'fotos · Luca F. Chala', url: 'https://fotos.lucafchala.com/' });
    expect(site.alternateName).toContain('fotos.lucafchala.com');
    expect(acervo['@type']).toBe('CollectionPage');
    expect(lds(galleryHTML([], null, 'NONCE'))['@graph']).toHaveLength(1);
    const sobre = aboutHTML('', 'NONCE');
    for (const pessoa of [site.publisher, lds(sobre).mainEntity]) {
      expect(pessoa['@id']).toBe('https://lucafchala.com/#person');
      expect(pessoa.name).toBe('Luca Ferriani Chala');
      expect(pessoa.alternateName).toEqual(['Luca F. Chala', 'Luca Chala', 'Luca Ferriani', 'lucafchala', '@lucafchala']);
      for (const rede of ['www.instagram.com', 'www.linkedin.com/in']) expect(pessoa.sameAs).toContain(`https://${rede}/lucafchala`);
    }
    expect(sobre).toContain('<h1>Luca Ferriani Chala</h1>');
    for (const h of [home, sobre]) expect((h.match(/<meta name="description" content="([^"]*)"/) || [])[1]).toMatch(/Luca Ferriani Chala.*@lucafchala/);
    const evento = eventHTML(EVENTO, '2026', null, 'NONCE', 'dn', 'ft');
    expect(lds(evento).map((/** @type {any} */ x) => x['@type'])).not.toContain('WebSite');
    for (const h of [home, sobre, evento, privacyHTML(), termsHTML(), supportHTML('ft')]) {
      expect(h).toContain('<a href="https://lucafchala.com/" rel="author">Luca Ferriani Chala</a>');
      // Uma cópia só do estilo do rodapé: sem ela, o link herda a altura de botão do `footer a`.
      expect(h.split('.footer-copyright a{display:inline;').length).toBe(2);
    }
  });

  it('continua sendo JSON parseável com título hostil', () => {
    const dados = ld({ ...EVENTO, title: '</script><img src=x onerror=alert(1)>' });
    expect(Array.isArray(dados)).toBe(true);
    expect(dados[0].itemListElement[2].name).toContain('</script>');
  });
});

// ---------------------------------------------------------------------------
describe('beacon da Web Analytics', () => {
  // O atributo data-cf-beacon é delimitado por ASPA SIMPLES e JSON.stringify
  // não escapa `'`. Era a mesma linha copiada na galeria e na página de
  // projeto — virou função em html.js justamente porque a correção precisava
  // valer nas duas, e uma delas ficaria para trás (foi como o leitor de cookie
  // de sessão divergiu).
  it('sobrevive a um token com apóstrofo, nas duas páginas', () => {
    for (const [nome, html] of Object.entries({
      gallery: galleryHTML([EVENTO], "tok'en", 'NONCE'),
      event: eventHTML(EVENTO, '2026', "tok'en", 'NONCE', 'dn', 'ft'),
    })) {
      const m = html.match(/data-cf-beacon='([^']*)'/);
      expect(m, `${nome}: o atributo não pode ser quebrado pelo apóstrofo`).not.toBeNull();
      expect(m[1]).toContain('&#x27;');
      // Nada escapou do atributo para virar marcação.
      expect(html).not.toContain("data-cf-beacon='{\"token\":\"tok'");
    }
  });

  it('sai da página quando não há token configurado', () => {
    expect(galleryHTML([EVENTO], null, 'NONCE')).not.toContain('cloudflareinsights');
    expect(eventHTML(EVENTO, '2026', null, 'NONCE', 'dn', 'ft')).not.toContain('cloudflareinsights');
  });
});

// ---------------------------------------------------------------------------
describe('perfBootScript: nonce é condição para existir', () => {
  // A invariante da CI ("todo <script> carrega nonce") lê o TEXTO da marcação,
  // e a versão anterior escondia o buraco dela mesma: `<script${nonce ? ...}>`
  // contém a string "nonce=" mesmo quando o valor está vazio. Um gate que o
  // próprio código engana não é gate.
  beforeEach(() => { resetDegraded(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { vi.restoreAllMocks(); resetDegraded(); });

  it('emite o script com nonce quando ele existe', () => {
    const html = perfBootScript('gallery', false, 'ABC123');
    expect(html).toContain('<script nonce="ABC123">');
    expect(html).toContain('window.imgSettled');
  });

  it('não emite <script> nenhum sem nonce', () => {
    expect(perfBootScript('gallery', false, '')).toBe('');
    expect(perfBootScript('gallery', true)).toBe('');
    // A checagem que importa: não sobra marcação que a CSP estrita bloquearia.
    expect(perfBootScript('event', true, '')).not.toContain('<script');
  });

  it('a omissão entra no registro de degradações, não some calada', () => {
    expect(degradedHealth()).toEqual([]);
    perfBootScript('gallery', true, '');
    const [d] = degradedHealth();
    expect(d.label).toMatch(/script de performance não emitido/);
  });

  it('escapa o nonce ao interpolá-lo no atributo', () => {
    // generateNonce() produz base64url, então isto nunca acontece na prática —
    // mas o valor vai para dentro de um atributo com aspas, e um sink de HTML
    // não deve depender de quem escreve o valor.
    expect(perfBootScript('gallery', false, 'a"b')).toContain('nonce="a&quot;b"');
  });

  it('as duas páginas continuam emitindo o script', () => {
    // Se a mudança tivesse quebrado os chamadores, o sintoma seria o shimmer
    // girando para sempre — invisível para todo o resto da suíte.
    for (const [nome, html] of Object.entries({
      gallery: galleryHTML([EVENTO], null, 'NONCE'),
      event: eventHTML(EVENTO, '2026', null, 'NONCE', 'dn', 'ft'),
    })) {
      expect(html, nome).toContain('window.imgSettled');
      expect(html, nome).toContain('<script nonce="NONCE">');
    }
  });
});

// ---------------------------------------------------------------------------
// Estrutura do HTML: nenhuma tag de fechamento órfã, nenhuma aberta sobrando
// ---------------------------------------------------------------------------
// A página de projeto saiu com duas `</div>` a mais logo depois do lightbox —
// sobra de um refactor. O browser as ignora em silêncio, então nada quebrava
// À VISTA; mas é marcação que ninguém mais sabe a quem pertence, e a próxima
// edição ao redor dela casaria um fechamento com a caixa errada.
//
// Por FAIXAS, não por remoção (mesmo motivo de `imgs()` acima): corpos de
// <script> e <style> e comentários HTML são pulados marcando onde começam e
// terminam, nunca apagados da string. O comentário HTML é achado com indexOf,
// não com regex — a variante de regex é justamente a que o CodeQL reprova.
const TAGS_VAZIAS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** @param {string} html */
function faixasOpacas(html) {
  const faixas = [...varreBlocos(html, 'script'), ...varreBlocos(html, 'style')]
    .map(m => [m.index, m.index + m[0].length]);
  let i = html.indexOf('<!--');
  while (i !== -1) {
    const fim = html.indexOf('-->', i + 4);
    const ate = fim === -1 ? html.length : fim + 3;
    faixas.push([i, ate]);
    i = html.indexOf('<!--', ate);
  }
  return faixas;
}

/** @param {string} html @returns {string[]} */
export function desbalanceamentos(html) {
  const faixas = faixasOpacas(html);
  const opaca = pos => faixas.some(([a, b]) => pos >= a && pos < b);
  const pilha = [];
  const erros = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g)) {
    if (opaca(m.index)) continue;
    const [, fecha, cru, auto] = m;
    const nome = cru.toLowerCase();
    if (TAGS_VAZIAS.has(nome) || auto === '/') continue;
    if (!fecha) { pilha.push(nome); continue; }
    if (pilha[pilha.length - 1] === nome) { pilha.pop(); continue; }
    erros.push(`</${nome}> sem par em ${m.index} (a aberta era <${pilha[pilha.length - 1] || 'nenhuma'}>)`);
  }
  for (const nome of pilha) erros.push(`<${nome}> nunca fechada`);
  return erros;
}

describe('estrutura do HTML emitido', () => {
  // As variações vêm de tests/helpers/paginas.js (a mesma lista do lint dos
  // scripts e da CSP estrita).
  it.each(Object.keys(variacoes()))('%s não tem tag órfã nem tag sem fechar', nome => {
    expect(desbalanceamentos(variacoes()[nome])).toEqual([]);
  });

  it('a própria checagem acusa o defeito que existiu', () => {
    // Sem isto, um verificador quebrado passaria verde sobre qualquer página.
    expect(desbalanceamentos('<div><p>x</p></div></div>')).toHaveLength(1);
    expect(desbalanceamentos('<div><p>x</p>')).toEqual(['<div> nunca fechada']);
    expect(desbalanceamentos('<div><script>if (a < b) document.body.append("</div>")</script></div>')).toEqual([]);
    expect(desbalanceamentos('<div><!-- </div> --><img src="x"><br></div>')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// CSP estrita (#126): nada na página depende de 'unsafe-inline'
// ---------------------------------------------------------------------------
// A política aplicada é `script-src 'self' 'nonce-…'` (src/security.js). Três
// coisas na página, então, deixam de executar SEM aviso nenhum — a página segue
// 200, o teste de string da política segue verde, e o botão não responde: um
// <script> inline sem o nonce da requisição, um atributo `on…=` e um URL
// `javascript:`. Esta varredura olha todas as variações da página RENDERIZADA
// (a mesma lista do lint dos scripts), e os `verifica:*` provam o efeito num
// navegador de verdade, com a política aplicada.
describe('CSP estrita (#126): o que as páginas emitem', () => {
  const todas = variacoes();
  const nomes = Object.keys(todas);

  it.each(nomes)('%s: nenhum handler inline (on…=), nem na marcação nem montado pelo script', nome => {
    expect(handlersInline(todas[nome])).toEqual([]);
  });

  it.each(nomes)('%s: todo <script> carrega o nonce da requisição', nome => {
    expect(scriptsSemNonce(todas[nome], 'NONCE')).toEqual([]);
  });

  it.each(nomes)('%s: nenhum URL javascript:', nome => {
    expect(urlsJavascript(todas[nome])).toEqual([]);
  });

  it('as variações cobrem o que a CSP olha: script com e sem src, de dados e de regras', () => {
    // Uma lista que perdesse as páginas com script deixaria as três varreduras
    // acima verdes sobre o nada.
    const scripts = Object.values(todas).flatMap(h => tagsDeAbertura(h).filter(t => t.tag === 'script'));
    const tipo = (/** @type {{ attrs: { nome: string, valor: string }[] }} */ t) => t.attrs.find(a => a.nome === 'type')?.valor;
    expect(scripts.length).toBeGreaterThan(25);
    expect(scripts.some(t => t.attrs.some(a => a.nome === 'src'))).toBe(true);
    expect(scripts.some(t => !t.attrs.some(a => a.nome === 'src') && t.corpo.trim().length > 200)).toBe(true);
    expect(scripts.some(t => tipo(t) === 'speculationrules')).toBe(true);
    expect(scripts.some(t => tipo(t) === 'application/ld+json')).toBe(true);
    expect(scripts.some(t => tipo(t) === 'application/json')).toBe(true);
    expect(nomes).toEqual(expect.arrayContaining([
      'dashboard', 'login', 'gallery', 'event', 'support', 'privacy', 'terms', 'about', 'gear', 'legal', 'galeria', 'faixaDaPrevia',
    ]));
  }, 30_000);

  describe('a própria varredura', () => {
    // Sem isto, um verificador quebrado passaria verde sobre qualquer página
    // (a mesma lição de `desbalanceamentos`).
    it('acusa um handler em qualquer forma que o tokenizador aceita', () => {
      for (const marcacao of [
        '<button onclick="x()">',
        '<BUTTON ONCLICK="x()">',
        '<img src=a onerror=x()>',
        '<img/onerror=x()>',
        '<a href="x"onclick="y">',
        "<svg onload='x()'>",
        '<body\nonload="x()">',
      ]) expect(handlersInline(marcacao), marcacao).toHaveLength(1);
    });

    it('acusa um handler montado como texto num script que executa, mas não num de dados', () => {
      const montado = `<script nonce="N">el.innerHTML = '<button class="b" onclick="x()">ok</button>';</script>`;
      expect(handlersInline(montado)).toHaveLength(1);
      expect(handlersInline('<script type="application/ld+json" nonce="N">{"a":"<b onclick=1>"}</script>')).toEqual([]);
    });

    it('não confunde delegação (data-on…), propriedade de DOM ou prosa com handler', () => {
      expect(handlersInline('<button data-onclick="abre" data-onerror="esconde">')).toEqual([]);
      expect(handlersInline('<script nonce="N">t.onload = function () { fim(); }; // o antigo onclick="x" saiu</script>')).toEqual([]);
      expect(handlersInline('<p title="clique em onclick=">on = 1 &lt; 2 e 1 < 2 onclick=</p>')).toEqual([]);
      expect(handlersInline('<!-- <img onerror=x> --><p>ok</p>')).toEqual([]);
    });

    it('acusa <script> sem nonce, com nonce vazio ou com outro nonce', () => {
      for (const marcacao of ['<script>1</script>', '<script nonce="">1</script>', '<script nonce="OUTRO">1</script>', '<SCRIPT SRC="x.js"></SCRIPT>', '<script src=x.js></script>']) {
        expect(scriptsSemNonce(marcacao, 'NONCE'), marcacao).toHaveLength(1);
      }
      expect(scriptsSemNonce('<script nonce="NONCE">1</script><script nonce="NONCE" src="https://x/a.js"></script>', 'NONCE')).toEqual([]);
      // Nonce vazio não é nonce: a página que o recebe vazio não se salva por ter `nonce=""`.
      expect(scriptsSemNonce('<script nonce="">1</script>', '')).toHaveLength(1);
    });

    it('acusa javascript: como o navegador o lê (tabs, quebras, caixa, espaço à frente)', () => {
      for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', '  javascript:alert(1)', 'java\tscript:alert(1)', 'java\nscript:alert(1)', '\x01javascript:x']) {
        expect(urlsJavascript(`<a href="${href}">x</a>`), JSON.stringify(href)).toHaveLength(1);
      }
      expect(urlsJavascript('<a href="/javascript:">x</a><p>href="javascript:x"</p>')).toEqual([]);
    });
  });
});

describe('chave pública do Turnstile', () => {
  it('as duas páginas que desenham o widget usam a MESMA chave, a de config.js', () => {
    // Eram duas cópias da mesma string (event.js e support.js). Trocar a chave
    // no painel da Cloudflare atualizaria uma e esqueceria a outra, e o
    // formulário que ficasse com a velha recusaria todo envio.
    expect(eventHTML(EVENTO, '2026', null, 'NONCE', 'dn', 'ft'))
      .toContain(`const TS_SITEKEY = ${JSON.stringify(TURNSTILE_SITE_KEY)};`);
    expect(supportHTML(false, '', {}, 'NONCE', 'ft')).toContain(`data-sitekey="${TURNSTILE_SITE_KEY}"`);
  });

  it('nenhuma página escreve a chave à mão', () => {
    const dir = new URL('../src/ui/', import.meta.url);
    for (const f of readdirSync(dir).filter(n => n.endsWith('.js'))) {
      expect(readFileSync(new URL(f, dir), 'utf8').includes(TURNSTILE_SITE_KEY), f).toBe(false);
    }
  });
});

describe('dado de projeto não fecha o <script> da página', () => {
  // EVENT_TITLE era o único JSON dentro de <script> sem escapar `<`: um título
  // com `</script>` (dashboard ou backup restaurado) fechava o bloco com nonce,
  // e o <script> seguinte rodava, porque a CSP de então tinha
  // 'unsafe-inline' (#126).
  const T = 'Festa </script><script>window.PWNED=1</script><!--';
  const html = () => eventHTML({ ...EVENTO, title: T }, '2026', null, 'NONCE', 'nonce-drive', 'form-token');

  it('o título hostil não aparece cru em lugar nenhum', () => {
    expect(html()).not.toContain('</script><script>window.PWNED');
    expect(html()).not.toContain('PWNED=1</script><!--');
  });

  it('o título continua no script, escapado, com o mesmo valor', () => {
    const m = html().match(/const EVENT_TITLE\s*=\s*(".*?");/);
    expect(m).not.toBeNull();
    expect(JSON.parse(/** @type {RegExpMatchArray} */ (m)[1])).toBe(T);
  });
});


// Num Wi-Fi de evento, centenas de celulares baixando a 1ª foto a 1600 px
// saturavam o link do local. A 1ª foto sai com srcset (o browser escolhe pela
// tela antes do JS) e o carrossel troca a largura das seguintes — conferido no
// Chromium: 390@3 → w1200, 360@2 → w800, desktop → w1600, sem baixar a 1ª duas vezes.
describe('página de projeto: fotos do tamanho da tela', () => {
  const fotos = ['https://lh3.googleusercontent.com/d/AAA', 'https://lh3.googleusercontent.com/d/BBB'];
  const html = eventHTML({ ...EVENTO, photos: fotos }, 2026, '', 'n', 'dn', 'ft');

  it('a 1ª foto do carrossel tem srcset com a escada inteira e src de fallback na maior', () => {
    const img = html.match(/<img id="c-img"[^>]*>/)?.[0] ?? '';
    expect(img).toContain('src="https://lh3.googleusercontent.com/d/AAA=w1600"');
    for (const w of [800, 1200, 1600]) expect(img).toContain(`AAA=w${w} ${w}w`);
    expect(img).toContain('sizes="100vw"');
  });

  it('o carrossel tira o srcset antes de trocar a foto — senão o browser ignora o src novo', () => {
    const i = html.indexOf("img.removeAttribute('srcset');");
    expect(i).toBeGreaterThan(-1);
    expect(html.indexOf('img.src = fotoUrl(cur);', i)).toBeGreaterThan(i);
  });
});

describe('texto alternativo por foto', () => {
  const comAlts = { ...EVENTO, photos: ['https://lh3.googleusercontent.com/d/AAA=w2400', 'https://lh3.googleusercontent.com/d/BBB=w2400'], photoAlts: ['A turma no palco', '', 'sobra'] };

  it('a 1ª foto leva a descrição própria; as demais, a do índice ou o título', () => {
    const html = eventHTML(comAlts, '2026', null, 'N', 'nd', 'ft');
    expect(html).toContain('id="c-img"');
    expect(html).toMatch(/id="c-img"[^>]*alt="A turma no palco"/);
    const alts = JSON.parse(html.match(/const ALTS = (\[.*?\]);/)[1]);
    expect(alts).toEqual(['A turma no palco', EVENTO.title]);
  });

  it('sem descrição nenhuma, cai no título (nada de alt vazio na capa)', () => {
    const html = eventHTML({ ...comAlts, photoAlts: undefined }, '2026', null, 'N', 'nd', 'ft');
    expect(html).toMatch(new RegExp(`id="c-img"[^>]*alt="${EVENTO.title}"`));
  });

  it('lixo vindo de um backup editado à mão não derruba a página nem injeta HTML', () => {
    for (const lixo of ['texto', 42, { a: 1 }, [null, 7, '<img src=x onerror=alert(1)>']]) {
      const html = eventHTML({ ...comAlts, photoAlts: lixo }, '2026', null, 'N', 'nd', 'ft');
      expect(html).not.toContain('<img src=x');
    }
  });
});

// O navegador rejeita o fetch com uma mensagem dele, em inglês ("Failed to
// fetch", "Load failed"), e estas telas mostram `e.message`: a falha de rede
// precisa virar texto nosso logo na saída da chamada.
describe('sem internet, a mensagem é em português', () => {
  const evento = eventHTML(EVENTO, '2026', null, 'N', 'nd', 'ft');
  const extra = readFileSync(new URL('../src/ui/galeria-js-extra.js', import.meta.url), 'utf8');
  const galeria = readFileSync(new URL('../src/ui/galeria-js.js', import.meta.url), 'utf8');
  it.each([
    ['busca nas fotos', SCRIPT_BUSCA, "fetch('/api/busca?slug='", ".then(function (j) {\n        var lista"],
    ['pedido de remoção do projeto', evento, "fetch('/api/removal-request'", 'if (!resp.ok)'],
    ['pedido de remoção da galeria', galeria, "fetch('/api/galeria/remocao'", "getElementById('g-rem-ok-txt')"],
    ['baixar a foto', extra, 'r = await fetch(urlBaixar(f, v, semConta)', 'r.status === 429'],
  ])('%s', (_nome, js, de, ate) => {
    const i = js.indexOf(de);
    expect(i).toBeGreaterThan(-1);
    const fim = js.indexOf(ate, i);
    expect(fim).toBeGreaterThan(i);
    expect(js.slice(i, fim)).toContain('Sem conexão. Confira a internet e tente de novo.');
  });
  it('busca pelo rosto', () => {
    const i = SCRIPT_ROSTO.indexOf("'/api/rosto/buscar'");
    expect(SCRIPT_ROSTO.slice(i, SCRIPT_ROSTO.indexOf('return comNovasTentativas(', i))).toContain('}, semRede);');
  });
});

describe('contador do visualizador da página do projeto', () => {
  it('não herda o `right` do contador do carrossel (virava uma barra larga)', () => {
    const html = eventHTML(EVENTO, '2026', null, 'N', 'nd', 'ft');
    expect(html).toMatch(/#lb-count[{][^}]*right:auto/);
  });
});

describe('visualizador da página do projeto e o teclado', () => {
  it('é um diálogo, e abrir leva o foco para dentro (o Tab andava pela página atrás)', () => {
    const html = eventHTML(EVENTO, '2026', null, 'N', 'nd', 'ft');
    expect(html).toMatch(/id="lightbox" role="dialog" aria-modal="true" aria-label="[^"]+"/);
    const i = html.indexOf('function openLightbox(');
    expect(html.slice(i, html.indexOf('function closeLightbox(', i))).toContain("getElementById('lb-fechar').focus()");
    expect(html).toContain('id="lb-fechar"');
  });
});
