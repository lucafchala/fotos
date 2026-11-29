// Tags acima do título da página do projeto: ordem e conteúdo escolhidos pelo dono.
import { describe, it, expect } from 'vitest';
import { tagsTopoFrom } from '../src/utils.js';
import { normalizeEventFields } from '../src/index.js';
import { DEFAULT_EVENT } from '../src/config.js';
import { eventHTML } from '../src/ui/event.js';

const base = { id: 'x', slug: 'x', title: 'X', accessType: 'public', photos: [], date: '2026-03-10', youtubeId: 'aaaaaaaaaaa' };
const meta = html => (html.match(/<div class="meta">([\s\S]*?)<\/div>\s*<h1>/) || [])[1] || '';

describe('tagsTopoFrom', () => {
  it('vazio é o padrão de sempre: data e vídeos', () => {
    expect(tagsTopoFrom('').map(t => t.tipo)).toEqual(['data', 'videos']);
    expect(tagsTopoFrom(undefined).map(t => t.tipo)).toEqual(['data', 'videos']);
  });
  it('lê data e vídeos (com ou sem acento), e o resto vira texto, na ordem escrita', () => {
    expect(tagsTopoFrom('Showroom\nVÍDEOS\nDATA')).toEqual([
      { tipo: 'texto', texto: 'Showroom' }, { tipo: 'videos', texto: '' }, { tipo: 'data', texto: '' }]);
  });
  it('tem teto de 8 e de 40 caracteres, e ignora linha vazia', () => {
    expect(tagsTopoFrom(Array.from({ length: 12 }, (_, i) => 't' + i).join('\n'))).toHaveLength(8);
    expect(tagsTopoFrom('x'.repeat(100))[0].texto).toHaveLength(40);
    expect(tagsTopoFrom('\n\n a \n')).toHaveLength(1);
  });
});

describe('tags na página', () => {
  it('sem o campo, data e "Com vídeos", como antes', () => {
    const m = meta(eventHTML(base, '2026', null, 'N'));
    expect(m.indexOf('date-chip')).toBeGreaterThan(-1);
    expect(m.indexOf('date-chip')).toBeLessThan(m.indexOf('video-chip'));
  });
  it('a ordem do dono vale, tag omitida some e o texto é escapado', () => {
    const m = meta(eventHTML({ ...base, tagsTopo: 'vídeos\n<b>Oi</b>' }, '2026', null, 'N'));
    expect(m).not.toContain('date-chip');
    expect(m.indexOf('video-chip')).toBeLessThan(m.indexOf('tag-chip'));
    expect(m).toContain('&lt;b&gt;Oi&lt;/b&gt;');
    expect(m).not.toContain('<b>');
  });
  it('o painel grava o texto limpo; atualização sem o campo mantém', () => {
    expect(normalizeEventFields({ tagsTopo: ' A \r\n\n B\u0000 ' }, DEFAULT_EVENT, []).tagsTopo).toBe('A\nB');
    expect(normalizeEventFields({ title: 'x' }, { tagsTopo: 'A' }, []).tagsTopo).toBe('A');
  });
});
