// O destaque em CONTAGEM (v6.1.10): antes do lançamento, o álbum de domínio
// próprio com a data marcada e "Mostrar contagem" ligado aparece na faixa e no
// cartão, com o relógio que corre sozinho. O popup espera o lançamento.

import { describe, it, expect, vi } from 'vitest';
import { emContagem, albumEmDestaque, faixaDestaqueHTML, cartaoDestaqueHTML, popupDestaqueHTML, contagemDestaqueHTML, destaqueParaApi, DESTAQUE_EMBED_JS } from '../src/ui/destaque.js';
import { withDurableObjects } from './helpers/do.js';

const AGORA = Date.parse('2026-12-03T12:00:00Z');
const LANCA = '2026-12-09T19:00:00.000Z';
const ALBUM = {
  id: '1', slug: 'entrenos2026', title: 'Entre Nós', accessType: 'public', destaqueMaximo: true,
  comingSoon: true, visible: false, lancarEm: LANCA, lancarContagem: true,
};
const ctx = { waitUntil() {} };
/** @param {object[]} eventos */
function kv(eventos) {
  const store = new Map([['events', JSON.stringify(eventos)]]);
  return { async get(/** @type {string} */ k) { return store.has(k) ? store.get(k) : null; }, async put(/** @type {string} */ k, /** @type {string} */ v) { store.set(k, v); },
    async delete() {}, async list() { return { keys: [], list_complete: true, cursor: null }; } };
}
async function frio() {
  vi.resetModules();
  return (await import('../src/index.js')).default;
}

describe('quem está em contagem', () => {
  it('domínio próprio, data no futuro e contagem ligada', () => {
    expect(emContagem(ALBUM, AGORA)).toBe(LANCA);
    expect(albumEmDestaque([ALBUM], AGORA)?.slug).toBe('entrenos2026');
  });

  it('sem contagem, data passada, sem data, sem domínio próprio, sem destaque ou restrito: nada', () => {
    for (const muda of [{ lancarContagem: false }, { lancarEm: '2026-12-01T00:00:00Z' }, { lancarEm: undefined }, { lancarEm: 'amanhã' }, { slug: 'formatura' }]) {
      expect(emContagem({ ...ALBUM, ...muda }, AGORA), JSON.stringify(muda)).toBe('');
    }
    for (const muda of [{ lancarContagem: false }, { destaqueMaximo: false }, { accessType: 'family' }, { slug: 'formatura' }]) {
      expect(albumEmDestaque([{ ...ALBUM, ...muda }], AGORA), JSON.stringify(muda)).toBeNull();
    }
  });

  it('o evento só para aprovados nunca é o destaque, nem em contagem (mostraria título e capa a todos)', async () => {
    // A festa mora no domínio do álbum (origemDoAlbum dá o entrenos): passaria pela contagem.
    const festa = { ...ALBUM, id: '9', slug: 'festa-de-formatura', accessType: 'aprovacao', albumPai: 'entrenos2026' };
    // Lida a lista de projetos, a festa passa a "morar" no domínio do álbum.
    const { getEvents } = await import('../src/utils.js');
    await getEvents({ FOTOS: kv([ALBUM, festa]) });
    expect(emContagem(festa, AGORA)).toBe(LANCA);
    expect(albumEmDestaque([festa], AGORA)).toBeNull();
    expect(albumEmDestaque([{ ...festa, comingSoon: false, visible: true }], AGORA)).toBeNull();
  });

  it('já lançado não está em contagem (vale o destaque normal)', () => {
    const lancado = { ...ALBUM, comingSoon: false, visible: true };
    expect(emContagem(lancado, AGORA)).toBe('');
    expect(albumEmDestaque([lancado], AGORA)?.slug).toBe('entrenos2026');
  });
});

describe('as peças em contagem', () => {
  it('faixa: data e relógio, link para o domínio do álbum', () => {
    vi.useFakeTimers({ now: AGORA });
    try {
      const h = faixaDestaqueHTML(ALBUM);
      expect(h).toContain('href="https://entrenos2026.com/"');
      expect(h).toContain(`data-dq-ate="${LANCA}"`);
      expect(h).toContain('chega em');
      expect(h).toContain('Abrir o site');
      expect(h).not.toContain('está no ar');
      const c = cartaoDestaqueHTML(ALBUM);
      expect(c).toContain('class="dq-relogio"');
      expect(c).toContain('role="timer"');
      expect(c).toContain('Abrir o site');
      expect(popupDestaqueHTML(ALBUM, 'N')).toBe('');
      expect(contagemDestaqueHTML(ALBUM, 'N')).toContain('<script nonce="N">');
      expect(destaqueParaApi(ALBUM)).toMatchObject({ ativo: true, url: 'https://entrenos2026.com/', ate: LANCA });
    } finally {
      vi.useRealTimers();
    }
  });

  it('lançado: sem relógio nem script, texto de sempre', () => {
    const lancado = { ...ALBUM, comingSoon: false, visible: true };
    expect(faixaDestaqueHTML(lancado)).toContain('está no ar');
    expect(faixaDestaqueHTML(lancado)).not.toContain('data-dq-ate');
    expect(cartaoDestaqueHTML(lancado)).not.toContain('dq-relogio');
    expect(contagemDestaqueHTML(lancado, 'N')).toBe('');
    expect(contagemDestaqueHTML(null, 'N')).toBe('');
    expect(destaqueParaApi(lancado)).not.toHaveProperty('ate');
  });

  it('o script dos outros sites conhece a contagem e continua JS válido', () => {
    expect(() => new Function(DESTAQUE_EMBED_JS)).not.toThrow();
    expect(DESTAQUE_EMBED_JS).toContain('d.ate');
    expect(DESTAQUE_EMBED_JS).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
  });
});

describe('rotas em contagem', () => {
  // A data de lançamento no futuro de verdade: as rotas usam Date.now().
  const futuro = { ...ALBUM, lancarEm: new Date(Date.now() + 5 * 86400_000).toISOString() };

  it('home: faixa, cartão e relógio; sem popup', async () => {
    const w = await frio();
    const h = await (await w.fetch(new Request('https://fotos.lucafchala.com/'), withDurableObjects({ FOTOS: kv([futuro]) }), ctx)).text();
    expect(h).toContain('class="dq-faixa"');
    expect(h).toContain('class="dq-cartao"');
    expect(h).toContain('dq-relogio');
    expect(h).not.toContain('id="dq-pop"');
    expect(h).toMatch(/<script nonce="[^"]+">(?:(?!<\/script>)[\s\S])*data-dq-ate/);
  });

  it('/api/destaque: ativo, com a data', async () => {
    const w = await frio();
    const r = await w.fetch(new Request('https://fotos.lucafchala.com/api/destaque'), withDurableObjects({ FOTOS: kv([futuro]) }), ctx);
    const j = await r.json();
    expect(j).toMatchObject({ ativo: true, slug: 'entrenos2026', ate: futuro.lancarEm });
  });

  it('página de outro projeto e galeria de outro álbum: a faixa com o relógio', async () => {
    const outro = { id: '2', slug: 'formatura', title: 'Formatura', accessType: 'public', visible: true, driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0002' };
    let w = await frio();
    const ev = await (await w.fetch(new Request('https://fotos.lucafchala.com/formatura'), withDurableObjects({ FOTOS: kv([futuro, outro]) }), ctx)).text();
    expect(ev).toContain('class="dq-faixa"');
    expect(ev).toContain('data-dq-ate');
    w = await frio();
    const gal = await (await w.fetch(new Request('https://fotos.lucafchala.com/galeria/formatura'), withDurableObjects({ FOTOS: kv([futuro, outro]) }), ctx)).text();
    expect(gal).toContain('class="dq-faixa"');
    expect(gal).toContain('data-dq-ate');
  });

  it('o domínio do álbum continua na página "Em breve"', async () => {
    const w = await frio();
    const raiz = await w.fetch(new Request('https://entrenos2026.com/'), withDurableObjects({ FOTOS: kv([futuro]) }), ctx);
    expect(await raiz.text()).toContain('O álbum da turma está chegando');
  });
});
