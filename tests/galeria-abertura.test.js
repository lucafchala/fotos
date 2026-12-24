// Apresentação do álbum (v3.3): com "Texto de abertura", o índice da galeria por
// capítulos vira a página especial do álbum (src/ui/album.js). O que estes
// testes prendem:
//  1. sem texto, o índice é o de sempre;
//  2. os quatro estilos (mosaico é o padrão; valor inválido cai nele);
//  3. as fotos da abertura: as "Fotos de capa" do projeto, senão as capas dos
//     capítulos — nunca oculta, nunca em álbum família/privado;
//  4. a linha do tempo: período de cada capítulo, ordem por data quando todos
//     têm data, e o formato dos cartões que o script das "N novas" e o
//     indexador da busca pelo rosto leem;
//  5. "Quem fotografou", os números e o recado, sem e-mail e escapados;
//  6. o endereço canônico do álbum com domínio próprio;
//  7. o painel grava os campos novos com tipo e teto.
import { entreTags, entreTagsOuErro, trechoEntre, trechoEntreOuErro } from './helpers/trechos.js';
import { domFalso } from './helpers/dom-falso.js';
import { describe, it, expect } from 'vitest';
import { galeriaIndiceHTML } from '../src/ui/galeria-indice.js';
import { rotuloDoPeriodo, ordemDaLinha, SCRIPT_TROCA } from '../src/ui/album.js';
import { idDaCapa } from '../src/drive.js';
import { normalizeEventFields } from '../src/index.js';
import { capitulosDoIndice } from '../scripts/rosto-indexa.mjs';
import { GALERIA_ABERTURA_MAX, GALERIA_RECADO_MAX, GALERIA_ESTILOS } from '../src/config.js';

const PASTA = 'RAIZ_PASTA_0001';
const EVENTO = {
  slug: 'entrenos2026', title: 'Entre Nós', date: '2026-11-06', accessType: 'public', galeriaCapitulos: true,
  driveUrl: `https://drive.google.com/drive/folders/${PASTA}`,
  galeriaCreditos: 'chala = Luca F. Chala\nmag = Mag <mag@example.com>\n* = Turma 2026',
  galeriaAbertura: 'Oi, turma.',
};
const caps = {
  v: /** @type {1} */ (1), pasta: PASTA, em: '2026-11-06T12:00:00.000Z', truncada: false,
  caps: [1, 2, 3].map(i => ({ id: `CAPITULO000000${i}`, rk: '', bruto: `Cap ${i}`, nome: `Cap ${i}`, slug: `cap-${i}` })),
};
const RESUMO = {
  CAPITULO0000001: { n: 10, capas: ['FOTO_A1_000000', 'FOTO_A2_000000'], p: [202609, 202609], a: { 'Luca F. Chala': 8, Mag: 2 }, cr: [5, 3] },
  CAPITULO0000002: { n: 20, capas: ['FOTO_B1_000000', 'FOTO_B2_000000'], p: [202403, 202606], a: { 'Luca F. Chala': 15, 'Turma 2026': 5 } },
  CAPITULO0000003: { n: 1500, capas: ['FOTO_C1_000000', 'FOTO_C2_000000'], p: [202605, 202606], a: { Mag: 1000, 'Luca F. Chala': 500 } },
};

/** @param {Record<string, any>} [ev] @param {Record<string, any>} [resumo] @param {string[]} [ocultas] @param {any} [rosto] */
const pagina = (ev = {}, resumo = RESUMO, ocultas = [], rosto = null) =>
  galeriaIndiceHTML({ event: /** @type {any} */ ({ ...EVENTO, ...ev }), caps, resumo, ocultas, dono: false, indexavel: true, nonce: 'N', rosto });

/** IDs do Drive nas <img> de um trecho da página. @param {string} h @param {string} abre começo da tag do trecho */
const idsEm = (h, abre) => {
  // As fotos passam pelo próprio site (v3.8.3): src="/f/<id>/<largura>". Na tela
  // cheia, da 2ª em diante o endereço espera em data-src (SCRIPT_TROCA).
  const t = trechoEntre(h, abre, '</div');
  return t ? [...t.matchAll(/ (?:data-)?src="\/f\/([A-Za-z0-9_-]+)\/[0-9]+"/g)].map(x => x[1]) : [];
};
const MOSAICO = '<div class="al-mos"';

describe('apresentação do álbum', () => {
  it('sem texto de abertura, o índice é o de sempre', () => {
    const h = pagina({ galeriaAbertura: '' });
    expect(h).toContain('class="ix-top"');
    expect(h).not.toContain('class="al ');
  });

  it('o padrão é o mosaico, e valor inválido também cai nele', () => {
    expect(GALERIA_ESTILOS[0]).toBe('mosaico');
    for (const galeriaEstilo of [undefined, 'lixo', '<b>']) {
      const h = pagina({ galeriaEstilo });
      expect(h).toContain('<body class="al al-mosaico">');
      expect(trechoEntre(h, MOSAICO, '</div')).not.toBeNull();
    }
  });

  it('os quatro estilos desenham a primeira tela deles', () => {
    expect(pagina({ galeriaEstilo: 'tela-cheia' })).toMatch(/<header class="al-hero"><div class="al-slides" aria-hidden="true">/);
    expect(pagina({ galeriaEstilo: 'recordacao' })).toMatch(/<div class="al-mesa" aria-hidden="true"><div class="al-pol al-p1">/);
    const linha = pagina({ galeriaEstilo: 'linha' });
    expect(linha).toContain('<header class="al-linha-h">');
    expect(linha).toContain('<ol class="al-big">');
    // No estilo linha do tempo o texto vai no cabeçalho, não repetido abaixo.
    expect(linha.match(/<div class="al-intro">/g)).toHaveLength(1);
  });

  it('texto e recado: parágrafos e quebras viram <p>/<br>, tudo escapado', () => {
    const h = pagina({ galeriaAbertura: 'Primeiro <b>oi</b>\nlinha 2\n\n\nSegundo & fim', galeriaRecado: 'Feito com <3\npor nós' });
    expect(h).toContain('<div class="al-intro"><p>Primeiro &lt;b&gt;oi&lt;/b&gt;<br>linha 2</p><p>Segundo &amp; fim</p></div>');
    expect(h).toContain('<p class="al-recado">Feito com &lt;3<br>por nós</p>');
    expect(h).not.toContain('<b>oi');
  });

  it('botão que depende de script fica escondido até o script ligar (o display do .al-btn vencia o hidden)', () => {
    expect(pagina()).toContain('.al-btn[hidden]{display:none}');
  });

  it('o nome do site no Google: só com domínio próprio e com a página aberta à busca', () => {
    const ld = (/** @type {string} */ h) => { const t = entreTags(h, '<script type="application/ld+json"', '</script'); return t && JSON.parse(t); };
    expect(ld(pagina())).toEqual({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Entre Nós', alternateName: ['Entre Nós', 'entrenos2026.com'], url: 'https://entrenos2026.com/', inLanguage: 'pt-BR' });
    expect(ld(pagina({ slug: 'formatura' }))).toBeNull();
    expect(ld(galeriaIndiceHTML({ event: /** @type {any} */ (EVENTO), caps, resumo: RESUMO, ocultas: [], dono: false, indexavel: false, nonce: 'N', rosto: null }))).toBeNull();
  });

  it('título grande, números e créditos sem e-mail', () => {
    const h = pagina();
    expect(h).toContain('<span class="al-kick">Turma 2026 · Colégio Santa Cruz</span><h1 class="al-tit">Entre Nós</h1>');
    expect(pagina({ slug: 'formatura' })).toContain('<span class="al-kick">2026</span><h1 class="al-tit">');
    expect(h).toContain('<p class="al-meta">3 eventos</p>');
    expect(h).not.toMatch(/\d fotógrafos/);
    expect(h).not.toContain('mag@example.com');
  });

  it('fotos da abertura: as de capa do projeto primeiro, completadas pelas capas; sem oculta e sem link de fora', () => {
    const photos = ['https://lh3.googleusercontent.com/d/CAPA_PROJETO_01=w1600', 'https://drive.google.com/file/d/CAPA_PROJETO_02/view', 'https://exemplo.com/x.jpg', 'https://lh3.googleusercontent.com/d/CAPA_OCULTA_003=w800'];
    const h = pagina({ photos, fotosOcultas: ['CAPA_OCULTA_003'] }, RESUMO, ['CAPA_OCULTA_003']);
    expect(idsEm(h, MOSAICO)).toEqual(['CAPA_PROJETO_01', 'CAPA_PROJETO_02', 'FOTO_B1_000000', 'FOTO_C1_000000', 'FOTO_A1_000000']);
    expect(h).not.toContain('exemplo.com');
  });

  it('tela cheia: só a 1ª foto da troca sai com endereço; as outras esperam a vez', () => {
    const slides = entreTagsOuErro(pagina({ galeriaEstilo: 'tela-cheia' }), '<div class="al-slides"', '</div').match(/<img [^>]*>/g) || [];
    expect(slides.length).toBeGreaterThan(1);
    expect(slides[0]).toMatch(/^<img src="\/f\/[^"]+" srcset="[^"]+" sizes="100vw" class="on" .*fetchpriority="high"/);
    for (const img of slides.slice(1)) {
      expect(img).toMatch(/^<img data-src="\/f\/[^"]+" data-srcset="[^"]+" sizes="100vw" alt="" .*fetchpriority="low"/);
      expect(img).not.toMatch(/ src(set)?=| class=/);
    }
  });

  it('sem fotos de capa, a abertura usa a capa de cada capítulo (na ordem da linha do tempo)', () => {
    const h = pagina({ galeriaEstilo: 'tela-cheia' }, RESUMO, ['FOTO_C1_000000']);
    expect(idsEm(h, '<div class="al-slides"')).toEqual(['FOTO_B1_000000', 'FOTO_C2_000000', 'FOTO_A1_000000']);
  });

  describe('a troca de fotos da tela cheia', () => {
    /** A página com o script da troca rodando; `passa(n)` dá n passos de 6 s. */
    const troca = (/** @type {Record<string, any>} */ globais = {}) => {
      const h = pagina({ galeriaEstilo: 'tela-cheia' });
      expect(h).toContain(`<script nonce="N">${SCRIPT_TROCA}</script>`);
      /** @type {Function[]} */
      const relogios = [];
      const p = domFalso(h, { setInterval: (/** @type {Function} */ f, /** @type {number} */ ms) => relogios.push(Object.assign(f, { ms })), ...globais });
      const caixa = p.document.querySelector('.al-slides');
      caixa.getBoundingClientRect = () => ({ bottom: 800 });
      p.roda(SCRIPT_TROCA);
      const fotos = caixa.querySelectorAll('img');
      const comEndereco = () => fotos.map((/** @type {any} */ f) => (f.getAttribute('src') ? 1 : 0)).join('');
      const naTela = () => fotos.map((/** @type {any} */ f) => (f.classList.contains('on') ? 1 : 0)).join('');
      const passa = (n = 1) => { while (n--) relogios.forEach(f => f()); };
      const carregou = () => (p.document.ouvintes.get('janela:load') || []).forEach((/** @type {Function} */ f) => f());
      return { ...p, caixa, fotos, relogios, comEndereco, naTela, passa, carregou };
    };

    it('uma foto por vez: a próxima só baixa depois do load, e a seguinte quando ela entra', () => {
      const t = troca();
      expect(t.fotos).toHaveLength(3);
      expect(t.comEndereco()).toBe('100');
      t.carregou();
      expect([t.comEndereco(), t.naTela(), t.relogios.map((/** @type {any} */ f) => f.ms)]).toEqual(['110', '100', [6000]]);
      t.passa();
      expect([t.comEndereco(), t.naTela()]).toEqual(['111', '010']);
      t.passa(2);
      expect(t.naTela()).toBe('100');
      expect(t.fotos[1].srcset).toMatch(/^\/f\/[^ ]+ 960w, /);
      expect(t.fotos[1].hasAttribute('data-src') || t.fotos[1].hasAttribute('data-srcset')).toBe(false);
    });

    it('foto que não chegou espera; a que falhou é pulada', () => {
      const t = troca();
      t.carregou();
      t.fotos[1].complete = false;
      t.passa(3);
      expect([t.naTela(), t.comEndereco()]).toEqual(['100', '110']);
      Object.assign(t.fotos[1], { complete: true, naturalWidth: 0 });
      t.passa();
      expect([t.naTela(), t.comEndereco()]).toEqual(['100', '111']);
      t.passa();
      expect(t.naTela()).toBe('001');
    });

    it('fora da tela ou com a aba escondida, para; com movimento reduzido ou economia de dados, fica a 1ª', () => {
      const t = troca();
      t.carregou();
      t.document.hidden = true;
      t.passa(2);
      t.document.hidden = false;
      t.caixa.getBoundingClientRect = () => ({ bottom: 0 });
      t.passa(2);
      expect([t.naTela(), t.comEndereco()]).toEqual(['100', '110']);
      for (const globais of [{ matchMedia: () => ({ matches: true }) }, { navigator: { connection: { saveData: true } } }]) {
        const parada = troca(globais);
        expect([parada.document.ouvintes.get('janela:load'), parada.relogios.length, parada.comEndereco()]).toEqual([undefined, 0, '100']);
      }
    });

    it('com uma foto só, sem script', () => {
      const h = pagina({ galeriaEstilo: 'tela-cheia' }, { CAPITULO0000001: { ...RESUMO.CAPITULO0000001, capas: ['FOTO_A1_000000'] } });
      expect(idsEm(h, '<div class="al-slides"')).toEqual(['FOTO_A1_000000']);
      expect(h).not.toContain(SCRIPT_TROCA);
    });
  });

  it('álbum família ou privado: sem foto na abertura e sem o link da pasta', () => {
    for (const accessType of ['family', 'private']) {
      for (const galeriaEstilo of GALERIA_ESTILOS) {
        const h = pagina({ accessType, galeriaEstilo, photos: ['https://lh3.googleusercontent.com/d/CAPA_PROJETO_01=w1600'] });
        expect(h).not.toMatch(/<div class="al-(mos|slides|mesa)"/);
        expect(h).not.toContain('Mandar suas fotos');
      }
    }
  });

  it('botões: "Ver todas as fotos" leva à linha do tempo e "Mandar suas fotos" abre a pasta', () => {
    const h = pagina();
    expect(h).toContain('<a class="al-btn al-b1 al-ver" href="#eventos">Ver todas as fotos</a>');
    expect(h).toContain('id="eventos"');
    expect(h).toContain(`href="https://drive.google.com/drive/folders/${PASTA}" target="_blank" rel="nofollow noopener" data-acao="mandar-fotos"><svg`);
  });

  it('com a pasta "outros" nos créditos, a dica diz onde mandar as fotos', () => {
    expect(pagina()).not.toContain('al-dica">');
    expect(pagina({ galeriaCreditos: 'chala = Luca\noutros = Turma 2026' })).toContain('<p class="al-dica">Para mandar fotos: abra o evento e a pasta <b>outros</b>.</p>');
    expect(pagina({ galeriaCreditos: 'outros = Turma', accessType: 'family' })).not.toContain('al-dica">');
  });

  it('linha do tempo: por data de início, com o período de cada evento', () => {
    const h = pagina();
    expect(capitulosDoIndice(h, 'entrenos2026')).toEqual(['cap-2', 'cap-3', 'cap-1']);
    expect(h).toContain('<span class="al-mes">2024 – 2026</span>');
    expect(h).toContain('<span class="al-mes">mai – jun 2026</span>');
    expect(h).toContain('<span class="al-mes">set 2026</span>');
  });

  it('os cartões têm o que o script das "N novas" e o indexador leem', () => {
    const h = pagina();
    expect(h).toContain('<a class="ix-card al-card" href="/galeria/entrenos2026/cap-1" data-cap="cap-1" data-cr="5,3">');
    expect(h.match(/<span class="ix-sub">/g)).toHaveLength(3);
    expect(h).toContain('<script nonce="N">(function () {\n  var SLUG = "entrenos2026";');
  });

  it('quem fotografou: soma dos capítulos, do maior para o menor; some se falta resumo', () => {
    const h = pagina();
    const quem = trechoEntreOuErro(h, '<div class="al-cred"', '</section');
    expect([...quem.matchAll(/<span>([^<]+)<\/span>/g)].map(x => x[1])).toEqual(['Mag', 'Luca F. Chala', 'Turma 2026']);
    // v3.7.6: só os nomes, sem a contagem de cada um.
    expect(quem).not.toMatch(/<b>|fotos no álbum/);
    const parcial = { ...RESUMO };
    delete parcial.CAPITULO0000003;
    const semTodos = pagina({}, parcial);
    expect(semTodos).not.toContain('<div class="al-cred">');
    expect(semTodos).not.toMatch(/\d fotos · /);
  });

  it('endereço canônico: o domínio do álbum; os outros seguem no principal', () => {
    expect(pagina()).toContain('<link rel="canonical" href="https://entrenos2026.com/">');
    expect(pagina({ slug: 'formatura' })).toContain('<link rel="canonical" href="https://fotos.lucafchala.com/galeria/formatura">');
    expect(pagina({ galeriaAbertura: '' })).toContain('<link rel="canonical" href="https://entrenos2026.com/">');
  });

  it('a busca pelo rosto aparece na apresentação quando vale', () => {
    const h = pagina({}, RESUMO, [], { token: 'TOK' });
    // v3.7.5: a busca pelo rosto vem primeiro e em destaque; "Ver todas as
    // fotos" passa a secundário só quando ela aparece (CSS :has).
    expect(h).toMatch(/class="al-btn al-b1 al-rosto" id="rs-abrir" hidden><svg[^]*?<\/svg>Achar minhas fotos pelo rosto<\/button><a class="al-btn al-b1 al-ver"/);
    expect(h).toContain('.al-btns:has(#rs-abrir:not([hidden])) .al-ver{');
    expect(h).toContain('<dialog class="rs" id="rs"');
    expect(h).toContain('id="rs-dados"');
    expect(pagina()).not.toContain('id="rs-abrir"');
  });

  it('as fontes da apresentação só nesta página', () => {
    expect(pagina()).toContain("font-family:'Open Sans'");
    expect(pagina({ galeriaAbertura: '' })).not.toContain("font-family:'Open Sans'");
  });
});

describe('peças da apresentação', () => {
  it('rótulo do período', () => {
    expect(rotuloDoPeriodo([202606, 202606])).toBe('jun 2026');
    expect(rotuloDoPeriodo([202605, 202606])).toBe('mai – jun 2026');
    expect(rotuloDoPeriodo([202403, 202606])).toBe('2024 – 2026');
    for (const ruim of [undefined, [0, 0], [202613, 202613], [202606, 202605]]) expect(rotuloDoPeriodo(/** @type {any} */ (ruim))).toBe('');
  });

  it('ID da foto de capa: lh3 e Drive; o resto não', () => {
    expect(idDaCapa('https://lh3.googleusercontent.com/d/ABCDEFGHIJ12=w1600')).toBe('ABCDEFGHIJ12');
    expect(idDaCapa('https://drive.google.com/file/d/ABCDEFGHIJ12/view?usp=sharing')).toBe('ABCDEFGHIJ12');
    expect(idDaCapa('https://drive.google.com/uc?export=view&id=ABCDEFGHIJ12')).toBe('ABCDEFGHIJ12');
    for (const ruim of ['https://exemplo.com/d/ABCDEFGHIJ12', 'javascript:alert(1)', 'https://lh3.googleusercontent.com/d/curto', 42]) expect(idDaCapa(ruim)).toBe('');
  });

  it('ordem da linha do tempo: por data só quando todos têm data', () => {
    const cs = [{ id: 'a' }, { id: 'b' }];
    expect(ordemDaLinha(cs, /** @type {any} */ ({ a: { p: [202606, 202606] }, b: { p: [202601, 202601] } })).map(c => c.id)).toEqual(['b', 'a']);
    expect(ordemDaLinha(cs, /** @type {any} */ ({ a: { p: [202606, 202606] }, b: {} })).map(c => c.id)).toEqual(['a', 'b']);
  });
});

describe('campos da apresentação no painel', () => {
  const base = { slug: 'x' };
  it('texto de abertura: aparado, com quebras normalizadas e teto', () => {
    expect(normalizeEventFields({ galeriaAbertura: '  Oi\r\n\r\nTchau  ' }, base, []).galeriaAbertura).toBe('Oi\n\nTchau');
    expect(normalizeEventFields({ galeriaAbertura: 'x'.repeat(GALERIA_ABERTURA_MAX + 50) }, base, []).galeriaAbertura).toHaveLength(GALERIA_ABERTURA_MAX);
    expect(normalizeEventFields({}, base, []).galeriaAbertura).toBe('');
  });

  it('estilo: só um dos quatro; recado: aparado e com teto', () => {
    expect(normalizeEventFields({ galeriaEstilo: 'linha' }, base, []).galeriaEstilo).toBe('linha');
    expect(normalizeEventFields({ galeriaEstilo: '<script>' }, base, []).galeriaEstilo).toBe('mosaico');
    expect(normalizeEventFields({ galeriaRecado: ' Oi\r\nTchau ' }, base, []).galeriaRecado).toBe('Oi\nTchau');
    expect(normalizeEventFields({ galeriaRecado: 'x'.repeat(GALERIA_RECADO_MAX + 9) }, base, []).galeriaRecado).toHaveLength(GALERIA_RECADO_MAX);
  });
});

// v3.8.2: texto antes dos botões; busca junto deles; muitos eventos em grade
// compacta por ano (com os mesmos links que o indexador lê).
describe('abertura com muitos eventos (v3.8.2)', () => {
  const muitos = {
    ...caps,
    caps: Array.from({ length: 12 }, (_, i) => ({ id: `CAPMUITOS00000${String(i).padStart(2, '0')}`, rk: '', bruto: `Ev ${i}`, nome: `Ev ${i}`, slug: `ev-${i}` })),
  };
  /** @type {Record<string, any>} */
  const resumo = {};
  muitos.caps.forEach((c, i) => { resumo[c.id] = { n: i + 1, capas: [`FOTO_M${String(i).padStart(2, '0')}_00000`], p: i < 6 ? [202503, 202503] : [202604, 202604] }; });
  const h = galeriaIndiceHTML({ event: /** @type {any} */ (EVENTO), caps: muitos, resumo, ocultas: [], dono: false, indexavel: true, nonce: 'N', busca: true });

  it('o texto vem antes dos botões, em todo estilo', () => {
    for (const galeriaEstilo of GALERIA_ESTILOS) {
      const p = pagina({ galeriaEstilo, galeriaAbertura: 'Leia isto.' });
      expect(p.indexOf('<div class="al-intro"><p>Leia isto.</p></div>')).toBeGreaterThan(0);
      expect(p.indexOf('<div class="al-intro">')).toBeLessThan(p.indexOf('<div class="al-btns">'));
      expect(p.match(/<div class="al-intro">/g)).toHaveLength(1);
    }
  });

  it('o campo de procurar abre a linha do tempo, no corpo (um só); o resultado vem logo depois', () => {
    expect(h.match(/id="bf-form"/g)).toHaveLength(1);
    const botoes = h.indexOf('<div class="al-btns">');
    const campo = h.indexOf('id="bf-form"');
    expect(campo).toBeGreaterThan(h.indexOf('<main'));
    expect(campo).toBeGreaterThan(h.indexOf('</header>'));
    expect(campo).toBeLessThan(h.indexOf('id="eventos"'));
    expect(h).toContain('<section class="al-sec al-procurar"');
    expect(botoes).toBeLessThan(h.indexOf('</header>'));
    expect(h.indexOf('id="bf-res"')).toBeGreaterThan(campo);
    expect(pagina()).not.toContain('id="bf-form"');
  });

  it('grade por ano, com atalho de cada ano e os mesmos links dos cartões', () => {
    expect(h).toContain('<nav class="al-anos" aria-label="Ir para o ano"><a href="#ano-2025">2025</a><a href="#ano-2026">2026</a></nav>');
    expect(h).toContain('<h3 class="al-ano" id="ano-2025">2025</h3><ol class="al-grade">');
    expect(h.match(/class="ix-card al-card al-mini"/g)).toHaveLength(12);
    expect(h).toContain('<a class="ix-card al-card al-mini" href="/galeria/entrenos2026/ev-0" data-cap="ev-0">');
    expect(h).not.toContain('class="al-tl"');
    expect(capitulosDoIndice(h, 'entrenos2026')).toHaveLength(12);
    // Poucos eventos: a linha do tempo de sempre.
    expect(pagina()).toContain('<ol class="al-tl">');
  });
});

// v3.8.2: pasta de ano com subpastas (o PiauiFut) mantém o ano.
describe('seções com ano no caminho (v3.8.2)', () => {
  it('"2024 / Dia 1" vira "2024 · Dia 1", ano 2024; o "!" sai do título', async () => {
    const { nomeDaSecao } = await import('../src/ui/galeria.js');
    expect(nomeDaSecao({ nome: '2023', caminho: '2023' })).toEqual({ nome: '2023', ano: '2023' });
    expect(nomeDaSecao({ nome: 'Dia 1', caminho: '2024 / Dia 1' })).toEqual({ nome: '2024 · Dia 1', ano: '2024' });
    // Sem ano no caminho (capítulo "PiauiFut 2026" > "!Dia 1"): o "!" sai do mesmo jeito.
    expect(nomeDaSecao({ nome: '!Dia 1', caminho: '!Dia 1' })).toEqual({ nome: 'Dia 1' });
    expect(nomeDaSecao({ nome: '!', caminho: '!' })).toEqual({ nome: '!' });
    expect(nomeDaSecao({ nome: '!Dia 1', caminho: '2026 / !Dia 1' })).toEqual({ nome: '2026 · Dia 1', ano: '2026' });
    expect(nomeDaSecao({ nome: 'Dia 1', caminho: 'Dia 1' })).toEqual({ nome: 'Dia 1' });
    expect(nomeDaSecao({ nome: '', caminho: '' })).toEqual({ nome: '' });
  });
});

// v3.8.5: a separação por data. Um evento sem data não embaralha os outros;
// o ano é o do mês do meio; data absurda (câmera errada) não puxa o evento.
describe('separação por data (v3.8.5)', () => {
  it('o resumo: período sem as pontas, mês do meio, sem data impossível', async () => {
    const { registraResumo, lerResumo, limpaCacheCapitulos } = await import('../src/drive.js');
    limpaCacheCapitulos();
    const foto = (/** @type {number} */ i, /** @type {number} */ hora) => [`FOTOMES${String(i).padStart(8, '0')}`, 6000, 4000, 'x.jpg', 1, 0, hora];
    const fotos = [
      ...Array.from({ length: 40 }, (_, i) => foto(i, 20250610120000)),
      ...Array.from({ length: 20 }, (_, i) => foto(100 + i, 20250815120000)),
      foto(200, 20190101120000), // câmera com a data errada: uma foto em 60
      foto(201, 19800101120000), // impossível
      foto(202, 20991231120000), // no futuro
    ];
    await registraResumo('RAIZ_DATAS_0001', 'CAP_DATAS_0001', /** @type {any} */ ({ secoes: [{ nome: '', caminho: '', fotos }], total: fotos.length, aut: [] }));
    const r = (await lerResumo('RAIZ_DATAS_0001')).CAP_DATAS_0001;
    expect(r.pm).toBe(202506);
    expect(r.p).toEqual([202506, 202508]);
  });

  it('ordem e grade: datados em ordem, o sem data no fim, em "Sem data"', () => {
    const cps = ['A', 'B', 'C', 'D'].map((x, i) => ({ id: `CAPDATA0000000${i}`, rk: '', bruto: x, nome: `Ev ${x}`, slug: `ev-${x.toLowerCase()}` }));
    /** @type {Record<string, any>} */
    const res = {
      CAPDATA00000000: { n: 1, capas: [], p: [202603, 202603], pm: 202603 },
      CAPDATA00000001: { n: 1, capas: [] }, // sem data
      CAPDATA00000002: { n: 1, capas: [], p: [202303, 202606], pm: 202405 }, // vários anos: vale o meio
      CAPDATA00000003: { n: 1, capas: [], p: [202409, 202409] }, // resumo antigo, sem pm
    };
    expect(ordemDaLinha(cps, res).map(c => c.slug)).toEqual(['ev-c', 'ev-d', 'ev-a', 'ev-b']);
    // 12 eventos (mais que EVENTOS_COMPACTOS): a grade por ano.
    const muitos = { ...caps, caps: ['A', 'B', 'C'].flatMap(l => cps.map(c => ({ ...c, id: c.id.replace('CAPDATA', `CAPDAT${l}`), slug: `${c.slug}-${l.toLowerCase()}` }))) };
    /** @type {Record<string, any>} */
    const res2 = {};
    for (const l of ['A', 'B', 'C']) for (const [k, v] of Object.entries(res)) res2[k.replace('CAPDATA', `CAPDAT${l}`)] = v;
    const h = galeriaIndiceHTML({ event: /** @type {any} */ (EVENTO), caps: /** @type {any} */ ({ ...muitos, caps: ordemDaLinha(muitos.caps, res2) }), resumo: res2, ocultas: [], dono: false, indexavel: true, nonce: 'N' });
    const titulos = [...h.matchAll(/<h3 class="al-ano" id="ano-([a-z0-9]+)">([^<]+)<\/h3>/g)].map(m => m[2]);
    expect(titulos).toEqual(['2024', '2026', 'Sem data']);
    expect(h).toContain('<a href="#ano-sem">Sem data</a>');
  });
});
