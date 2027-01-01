// O prazo que o site promete para uma foto oculta sair do ar. Ocultar grava no
// KV e a mudança leva até 2 minutos para chegar a todo o site (cache do isolate
// 30 s + cacheTtl do KV 30 s + propagação do KV), o mesmo prazo do aviso do
// painel. Prometer "na hora" nos textos legais seria prometer o que a
// infraestrutura não entrega. TERMS_VERSION não muda por causa disto: o prazo é
// um esclarecimento, não um novo termo.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { termsHTML } from '../src/ui/terms.js';
import { privacyHTML } from '../src/ui/privacy.js';

const texto = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const arquivo = nome => readFileSync(new URL(`../${nome}`, import.meta.url), 'utf8');

describe('prazo de saída de uma foto oculta: "em até 2 minutos", nunca "na hora"', () => {
  it('Termos e Privacidade dizem 2 minutos para sair da galeria e do mapa do site', () => {
    for (const [nome, html] of [['termos', termsHTML()], ['privacidade', privacyHTML()]]) {
      const t = texto(html);
      expect(t, nome).toMatch(/sai da galeria e do mapa do site em até 2 minutos/);
      expect(t, nome).not.toMatch(/mapa do site na hora/);
      expect(t, nome).not.toMatch(/sitemap na hora/);
    }
  });

  it('Termos e Privacidade descrevem o "Pedir remoção" por aprovação: a foto fica até o dono decidir', () => {
    for (const [nome, html] of [['termos', termsHTML()], ['privacidade', privacyHTML()]]) {
      const t = texto(html);
      expect(t, nome).toMatch(/continua na galeria até eu decidir/);
      expect(t, nome).toMatch(/responsável por um menor/);
      expect(t, nome).not.toMatch(/sai da galeria em até 2 minutos, enquanto eu analiso|limite (diário )?de fotos que/);
    }
  });

  it('os documentos não prometem "na hora" para a foto oculta sair do HTML e do sitemap', () => {
    for (const nome of ['CHANGELOG.md', 'README.md', '.claude/rules/remocao.md', 'docs/REFERENCIA.md']) {
      expect(arquivo(nome), nome).not.toMatch(/sitemap\s+na hora/);
    }
    expect(arquivo('.claude/rules/remocao.md')).toMatch(/2 minutos/);
  });
});
