// Vídeo do YouTube no lugar das fotos de capa de um projeto. O que importa
// provar: (1) só um ID válido é gravado — nada do link colado chega a um
// src/href; (2) a página não carrega o player antes do clique; (3) a CSP e a
// Permissions-Policy liberam exatamente os dois hosts que o recurso usa.
import { describe, it, expect } from 'vitest';
import { youtubeIdFrom } from '../src/utils.js';
import { normalizeEventFields, mergeRestore } from '../src/index.js';
import { DEFAULT_EVENT } from '../src/config.js';
import { eventHTML } from '../src/ui/event.js';
import { galleryHTML } from '../src/ui/gallery.js';
import { contentSecurityPolicy, htmlSecurityHeaders } from '../src/security.js';

const ID = 'dQw4w9WgXcQ';

describe('youtubeIdFrom', () => {
  it.each([
    [ID],
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://www.youtube.com/watch?feature=share&v=${ID}&t=10s`],
    [`https://m.youtube.com/watch?v=${ID}`],
    [`https://youtu.be/${ID}?si=abc`],
    [`youtu.be/${ID}`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://www.youtube-nocookie.com/embed/${ID}`],
    [`https://www.youtube.com/live/${ID}`],
    [`  https://youtu.be/${ID}  `],
  ])('extrai o ID de %s', entrada => {
    expect(youtubeIdFrom(entrada)).toBe(ID);
  });

  it.each([
    [''],
    ['https://vimeo.com/123456'],
    [`https://evil.example/watch?v=${ID}`],
    [`https://youtube.com.evil.example/watch?v=${ID}`],
    [`javascript:alert(1)//youtu.be/${ID}`],
    ['https://www.youtube.com/watch?v=curto'],
    [`https://www.youtube.com/watch?v=${ID}"onerror="x`],
    ['https://www.youtube.com/'],
    [null],
    [{ v: ID }],
  ])('recusa %s', entrada => {
    expect(youtubeIdFrom(entrada)).toBe('');
  });
});

describe('youtubeId no projeto', () => {
  it('o painel manda o link e fica gravado só o ID', () => {
    expect(normalizeEventFields({ youtubeId: `https://youtu.be/${ID}` }, DEFAULT_EVENT, []).youtubeId).toBe(ID);
    expect(normalizeEventFields({ youtubeId: 'https://vimeo.com/1' }, DEFAULT_EVENT, []).youtubeId).toBe('');
    expect(normalizeEventFields({}, DEFAULT_EVENT, []).youtubeId).toBe('');
    // Update sem o campo mantém o vídeo.
    expect(normalizeEventFields({ title: 'x' }, { youtubeId: ID }, []).youtubeId).toBe(ID);
  });

  it('o restore de backup também só aceita ID válido', () => {
    const { events } = mergeRestore([], [
      { id: 'a', slug: 'a', youtubeId: `x"><script>alert(1)</script>` },
      { id: 'b', slug: 'b', youtubeId: `https://youtu.be/${ID}` },
    ]);
    expect(events.find(e => e.id === 'a').youtubeId).toBe('');
    expect(events.find(e => e.id === 'b').youtubeId).toBe(ID);
  });
});

describe('página do projeto com vídeo', () => {
  const base = {
    id: 'v', slug: 'fnusc', title: 'FNUSC', driveUrl: 'https://drive.google.com/x',
    photos: ['https://lh3.googleusercontent.com/d/AAA', 'https://lh3.googleusercontent.com/d/BBB'],
  };

  it('o vídeo toma o lugar das fotos de capa, sem carregar o player antes do clique', () => {
    const html = eventHTML({ ...base, youtubeId: ID }, '2026', null, 'NONCE');
    expect(html).toContain('id="yt-hero"');
    expect(html).toContain(`src="https://i.ytimg.com/vi/${ID}/hqdefault.jpg"`);
    expect(html).toContain(`href="https://www.youtube.com/watch?v=${ID}"`); // sem JS, abre no YouTube
    expect(html).not.toContain('id="carousel"');
    expect(html).not.toMatch(/<iframe[^>]+youtube/);
    expect(html).toContain('class="video-chip"');
  });

  it('a capa oferece a miniatura grande, e quem não tem volta para a pequena', () => {
    const html = eventHTML({ ...base, youtubeId: ID }, '2026', null, 'NONCE');
    expect(html).toContain(`srcset="https://i.ytimg.com/vi/${ID}/hqdefault.jpg 480w, https://i.ytimg.com/vi_webp/${ID}/maxresdefault.webp 1280w" sizes="100vw"`);
    const ini = html.indexOf('function conferirCapaDeVideo(');
    const fim = html.indexOf('// Troca a miniatura pelo player', ini);
    expect(ini).toBeGreaterThan(0);
    expect(fim).toBeGreaterThan(ini);
    const conferir = /** @type {(img: unknown, falhou: boolean) => boolean} */ (new Function(`${html.slice(ini, fim)}; return conferirCapaDeVideo;`)());
    /** @param {string} atual @param {number} l @param {number} a */
    const img = (atual, l, a) => ({
      srcset: true, currentSrc: atual, naturalWidth: l, naturalHeight: a,
      hasAttribute() { return this.srcset; }, removeAttribute() { this.srcset = false; },
    });
    const grande = `https://i.ytimg.com/vi_webp/${ID}/maxresdefault.webp`;
    const pequena = `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`;
    // Vídeo HD: a grande chegou e fica.
    const boa = img(grande, 1280, 720);
    expect(conferir(boa, false)).toBe(false);
    expect(boa.srcset).toBe(true);
    // Sem versão grande, o YouTube manda uma imagem cinza de 120×90 com 404, e
    // o navegador a desenha como se fosse boa. Também quando nem isso vem.
    for (const [l, a, falhou] of /** @type {const} */ ([[120, 90, false], [36.6, 27.4, false], [0, 0, true]])) {
      const cinza = img(grande, l, a);
      expect(conferir(cinza, falhou)).toBe(true);
      expect(cinza.srcset).toBe(false);
      expect(conferir(cinza, falhou), 'depois de voltar, não volta de novo').toBe(false);
    }
    // A pequena é 4:3 de nascença: não é sinal de falha.
    expect(conferir(img(pequena, 480, 360), false)).toBe(false);
  });

  it('projeto "em breve" continua mostrando o em breve, não o vídeo', () => {
    const html = eventHTML({ ...base, youtubeId: ID, comingSoon: true }, '2026', null, 'NONCE');
    expect(html).not.toContain('id="yt-hero"');
    expect(html).toContain('hero-soon-ov');
  });

  it('um ID adulterado no KV não vira vídeo nem atributo quebrado', () => {
    const html = eventHTML({ ...base, youtubeId: 'x" onerror="alert(1)' }, '2026', null, 'NONCE');
    expect(html).not.toContain('id="yt-hero"');
    expect(html).not.toContain('onerror="alert(1)');
    expect(html).toContain('id="carousel"');
  });

  it('sem vídeo, a capa segue sendo o carrossel de fotos', () => {
    const html = eventHTML(base, '2026', null, 'NONCE');
    expect(html).not.toContain('id="yt-hero"');
    expect(html).toContain('id="carousel"');
  });

  it('a galeria marca o card com o selo "Vídeos"', () => {
    const html = galleryHTML([{ ...base, youtubeId: ID }], null, 'NONCE');
    expect(html).toContain('class="video-badge"');
  });
});

describe('cabeçalhos para o player', () => {
  it('a CSP libera só a miniatura e o player nocookie', () => {
    const csp = contentSecurityPolicy('n');
    const diretiva = (/** @type {string} */ nome) => csp.split('; ').find(d => d.startsWith(nome + ' ')) || '';
    expect(diretiva('frame-src')).toBe('frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com');
    expect(diretiva('img-src')).toContain('https://i.ytimg.com');
    for (const h of ['https://youtube.com', 'https://www.youtube.com']) expect(csp).not.toContain(h);
    expect(diretiva('media-src')).toBe("media-src 'none'");
  });

  it('a Permissions-Policy delega autoplay e tela cheia só ao player', () => {
    const pp = htmlSecurityHeaders('n')['Permissions-Policy'];
    expect(pp).toContain('autoplay=(self "https://www.youtube-nocookie.com")');
    expect(pp).toContain('fullscreen=(self "https://www.youtube-nocookie.com" "https://drive.google.com")');
    expect(pp).toContain('camera=()');
  });
});

// #209 — vídeos além da capa, em `youtubeMais`. Campo NOVO ao lado de
// `youtubeId` (não uma lista no lugar dele): uma reversão automática do
// deploy volta a um código que só conhece `youtubeId`, e a capa não pode sumir.
describe('mais vídeos do YouTube (#209)', async () => {
  const { youtubeMaisFrom, MAX_VIDEOS_EXTRAS } = await import('../src/utils.js');
  const { eventHTML: pagina } = await import('../src/ui/event.js');
  const A = 'aaaaaaaaaaa', B = 'bbbbbbbbbbb', C = 'ccccccccccc';

  it('lê links colados, Shorts como vertical, sufixo "vertical", e recusa lixo e repetição', () => {
    expect(youtubeMaisFrom([
      `https://youtu.be/${A}`,
      `https://www.youtube.com/shorts/${B}`,
      `https://www.youtube.com/watch?v=${C} vertical`,
      'https://exemplo.com/nada', `https://youtu.be/${A}`, '',
    ])).toEqual([{ id: A, vertical: false }, { id: B, vertical: true }, { id: C, vertical: true }]);
  });

  it('aceita o formato gravado (restore) e texto com um link por linha; teto de 5', () => {
    expect(youtubeMaisFrom([{ id: A, vertical: true }, { id: 'x', vertical: true }, { id: B }])).toEqual([{ id: A, vertical: true }, { id: B, vertical: false }]);
    expect(youtubeMaisFrom(`https://youtu.be/${A}\nhttps://youtu.be/${B}`)).toHaveLength(2);
    const muitos = Array.from({ length: 9 }, (_, i) => `https://youtu.be/${String(i).repeat(11)}`);
    expect(youtubeMaisFrom(muitos)).toHaveLength(MAX_VIDEOS_EXTRAS);
    expect(youtubeMaisFrom(null)).toEqual([]);
    expect(youtubeMaisFrom({ id: A })).toEqual([]);
  });

  it('a página mostra os extras abaixo da descrição, sem repetir a capa, sem player antes do clique', () => {
    const html = pagina({ id: 'x', slug: 'x', title: 'X', accessType: 'public', photos: [], youtubeId: A,
      youtubeMais: [{ id: A, vertical: false }, { id: B, vertical: false }, { id: C, vertical: true }] }, '2026', null);
    expect(html).toContain('id="yt-mais-0"');
    expect(html).toContain(`data-yt="${B}" data-alvo="yt-mais-0"`);
    expect(html).toContain('class="mv mv-vertical" id="yt-mais-1"');
    expect(html).not.toContain(`data-alvo="yt-mais-0" aria-label="Assistir ao vídeo 2 de X"><img src="https://i.ytimg.com/vi/${A}`);
    expect(html.match(/<iframe/g)).toBeNull();
  });

  it('registro antigo sem o campo e projeto "em breve" não mostram a seção', () => {
    const base = { id: 'x', slug: 'x', title: 'X', accessType: 'public', photos: [], youtubeId: A };
    expect(pagina(base, '2026', null)).not.toContain('class="mais-videos"');
    expect(pagina({ ...base, comingSoon: true, youtubeMais: [{ id: B, vertical: false }] }, '2026', null)).not.toContain('class="mais-videos"');
  });
});

// Playlists em `youtubeMais`: guardadas como { id, vertical:false, lista:true }.
describe('playlists do YouTube em "Mais vídeos"', async () => {
  const { youtubeMaisFrom, youtubeListaIdFrom } = await import('../src/utils.js');
  const { eventHTML: pagina } = await import('../src/ui/event.js');
  const L = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
  const A = 'aaaaaaaaaaa';

  it.each([
    [L],
    [`https://www.youtube.com/playlist?list=${L}`],
    [`https://youtube.com/playlist?list=${L}&si=x`],
    [`https://www.youtube.com/embed/videoseries?list=${L}`],
  ])('extrai a lista de %s', entrada => {
    expect(youtubeListaIdFrom(entrada)).toBe(L);
  });

  it.each([
    [''],
    [`https://www.youtube.com/watch?v=${A}&list=${L}`], // é o vídeo, como sempre foi
    [`https://youtu.be/${A}?list=${L}`],
    [`https://evil.example/playlist?list=${L}`],
    [`https://youtube.com.evil.example/playlist?list=${L}`],
    ['https://www.youtube.com/playlist?list=RDdQw4w9WgXcQ'], // mix automático não toca embutido
    [`https://www.youtube.com/playlist?list=${L}"onerror="x`],
    ['https://www.youtube.com/playlist'],
    [null],
  ])('recusa %s como lista', entrada => {
    expect(youtubeListaIdFrom(entrada)).toBe('');
  });

  it('mistura vídeo e lista; link de watch com list= segue sendo o vídeo; repetição cai', () => {
    expect(youtubeMaisFrom([
      `https://youtu.be/${A}`,
      `https://www.youtube.com/playlist?list=${L}`,
      `https://www.youtube.com/watch?v=${A}&list=${L}`,
      `https://www.youtube.com/playlist?list=${L} vertical`,
    ])).toEqual([{ id: A, vertical: false }, { id: L, vertical: false, lista: true }]);
  });

  it('o formato gravado volta inteiro (restore) e lixo marcado como lista é descartado', () => {
    expect(youtubeMaisFrom([{ id: L, vertical: true, lista: true }, { id: A, lista: true }, { id: L.slice(0, 5), lista: true }]))
      .toEqual([{ id: L, vertical: false, lista: true }]);
  });

  it('a página mostra só o link "Ver playlist no YouTube": sem player, sem fachada, sem miniatura', () => {
    const html = pagina({ id: 'x', slug: 'x', title: 'X', accessType: 'public', photos: [],
      youtubeMais: [{ id: L, vertical: false, lista: true }] }, '2026', null);
    expect(html).toContain(`class="mv-lista" href="https://www.youtube.com/playlist?list=${L}" target="_blank" rel="noopener"`);
    expect(html).toContain('Ver playlist no YouTube');
    expect(html).not.toContain(`data-lista=`);
    expect(html).not.toContain(`i.ytimg.com/vi/${L}`);
    expect(html).not.toMatch(/<iframe/);
  });
});
