// "Há um ano", na abertura do álbum: os eventos deste mês nos anos anteriores (src/ui/album.js).
import { describe, it, expect } from 'vitest';
import { albumHTML, haUmAnoHTML } from '../src/ui/album.js';

/** @param {[string, string, number, Record<string, any>?][]} evs id, nome, mês (AAAAMM) */
const monta = evs => ({
  caps: evs.map(([id, nome]) => ({ id, slug: id.toLowerCase(), nome })),
  resumo: /** @type {any} */ (Object.fromEntries(evs.map(([id, , am, extra = {}]) => [id, { n: 12, p: am ? [am, am] : [0, 0], pm: am, capas: [`CAPA_${id}_0000000`], a: {}, ...extra }]))),
});
const HOJE = '2026-06-15';
const nomes = (/** @type {string} */ h) => [...h.matchAll(/<b>([^<]*)<\/b>/g)].map(m => m[1]);
/** @param {ReturnType<typeof monta>} d */
const secao = (d, hoje = HOJE) => haUmAnoHTML(d.caps, d.resumo, id => d.resumo[id].capas, '/galeria/a', () => 'assina', hoje);

describe('"Há um ano" no álbum', () => {
  it('mostra os do mesmo mês em outros anos, do mais recente para o mais antigo', () => {
    const h = secao(monta([['A', 'Junina 2023', 202306], ['B', 'Junina 2025', 202506], ['C', 'Formatura', 202512], ['D', 'Deste mês', 202606], ['E', 'Copa', 202406]]));
    expect(nomes(h)).toEqual(['Junina 2025', 'Copa', 'Junina 2023']);
    expect(h).toContain('>Em junho, nos outros anos</h2>');
    expect(h).toContain('há um ano · 12 fotos');
    expect(h).toContain('há 3 anos · 12 fotos');
    // Não são ix-card: o indexador e o "N novas" contariam o evento duas vezes.
    expect(h).not.toContain('ix-card');
    expect(h).toContain('/f/CAPA_B_0000000/');
  });

  it('com um ano só, o título diz quanto tempo faz', () => {
    expect(secao(monta([['B', 'Junina', 202506]]))).toContain('>Há um ano, em junho</h2>');
    expect(secao(monta([['B', 'Junina', 202306], ['C', 'Copa', 202306]]))).toContain('>Há 3 anos, em junho</h2>');
  });

  it('sem nenhum, não há seção', () => {
    const d = monta([['A', 'Este ano', 202606], ['B', 'Outro mês', 202507], ['C', 'Sem data', 0], ['D', 'Do futuro', 202706]]);
    expect(secao(d)).toBe('');
  });

  it('evento de mês incerto, ou sem foto à vista, fica de fora', () => {
    // O dono corrigiu só o ano ("2025"): o mês pode estar errado.
    const d = monta([['A', 'Só o ano', 202506, { rotulo: '2025' }], ['B', 'Com o mês', 202506, { rotulo: 'jun 2025' }], ['C', 'Sem foto', 202506, { capas: [] }]]);
    expect(nomes(secao(d))).toEqual(['Com o mês']);
  });

  it('na página: vale a foto que o dono escolheu, a oculta não aparece, e o álbum fechado não mostra', () => {
    const d = monta([['A', 'Junina', 202506, { capas: ['CAPA_OCULTA_0001', 'CAPA_A_SEGUNDA_02'] }], ['B', 'Copa', 202506]]);
    const pagina = (/** @type {any} */ extra = {}) => albumHTML(/** @type {any} */ ({
      event: { slug: 'a', title: 'Álbum', accessType: 'public', galeriaAbertura: 'x', capasEventos: { b: 'CAPA_ESCOLHIDA_01' } }, titulo: 'Álbum', ...d, ocultasSet: new Set(['CAPA_OCULTA_0001']),
      restrito: false, indexavel: true, origem: 'https://x.test', barraDono: '', avisoTrunc: '', botaoRosto: false, rostoDialog: '', scripts: '', nonce: 'n', assina: () => 'k', hoje: HOJE, ...extra,
    }));
    const parte = (/** @type {string} */ h) => { const i = h.indexOf('<section class="al-sec al-ha"'); return i < 0 ? '' : h.slice(i, h.indexOf('</section>', i)); };
    const h = parte(pagina());
    expect(nomes(h).sort()).toEqual(['Copa', 'Junina']);
    expect(h).toContain('/f/CAPA_ESCOLHIDA_01/');
    expect(h).toContain('/f/CAPA_A_SEGUNDA_02/');
    expect(h).not.toContain('CAPA_OCULTA');
    expect(parte(pagina({ restrito: true }))).toBe('');
    expect(parte(pagina({ hoje: '2026-02-01' }))).toBe('');
  });
});
