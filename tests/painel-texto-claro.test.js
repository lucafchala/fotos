// Painel: texto sem jargão e rótulos em caixa normal (revisão de UI/UX de
// 30/11/2026). O que a revisão achou, nas telas do Worker local:
//   - rótulos em MAIÚSCULAS espaçadas (campos, títulos dos grupos de Ajustes,
//     selos de status, cabeçalho da tabela de métricas, selos dos pedidos):
//     cansam a leitura e dão cara de modelo pronto; o selo de status tinha
//     .58rem (9 px) — ilegível no celular;
//   - "••••••••" como placeholder da senha parece um valor já preenchido;
//   - a ajuda dos pedidos de remoção era um bloco de ~80 palavras;
//   - "(D1)" e "cache" na dica da galeria automática, jargão de quem programa.

import { describe, it, expect } from 'vitest';
import { paginas } from './helpers/paginas.js';

const { dashboard, login } = paginas();

/** O font-size, em rem, da regra CSS que começa a linha com `seletor{` (não a de um seletor mais longo). */
function tamanho(html, seletor) {
  const i = html.indexOf('\n    ' + seletor + '{');
  expect(i, seletor).toBeGreaterThan(-1);
  const regra = html.slice(i, html.indexOf('}', i));
  const m = regra.match(/font-size:([\d.]+)rem/);
  return m ? Number(m[1]) : NaN;
}

describe('painel: rótulos em caixa normal', () => {
  it('nenhum estilo do painel nem do login põe o texto em maiúsculas', () => {
    expect(dashboard).not.toMatch(/text-transform:\s*uppercase/);
    expect(login).not.toMatch(/text-transform:\s*uppercase/);
  });

  it('os selos e rótulos pequenos têm pelo menos .72rem (antes, .58 a .7)', () => {
    for (const sel of ['.status-badge', '.req-badge', '.grupo-titulo', '.resumo-lab', '.metrics-table th', '.field label,.rotulo-campo']) {
      expect(tamanho(dashboard, sel), sel).toBeGreaterThanOrEqual(0.72);
    }
  });

  it('os selos dos pedidos começam com maiúscula, já que o CSS não faz mais isso', () => {
    expect(dashboard).toContain("r.resolved ? 'Resolvido' : 'Pendente'");
    expect(dashboard).toContain('req-badge prio">Prioridade');
  });
});

describe('painel: texto de gente', () => {
  it('nenhum campo de senha tem "••••••••" como placeholder', () => {
    expect(login).not.toContain('placeholder="••');
    expect(dashboard).not.toContain('placeholder="••');
  });

  it('a ajuda dos pedidos de remoção vem em passos, não num bloco só', () => {
    expect(dashboard).toContain('<ul class="secao-sub secao-passos">');
    expect(dashboard).toContain('<li><strong>Remover da galeria</strong> esconde a foto em até 2 minutos, aqui e nos outros projetos em que ela estiver.');
    expect(dashboard).not.toContain('Pedidos de outros tipos:');
  });

  it('a dica da galeria automática não fala em D1 nem em cache', () => {
    const i = dashboard.indexOf('id="dica-galeria-auto"');
    const dica = dashboard.slice(i, dashboard.indexOf('</div>', i));
    expect(dica).not.toMatch(/\bD1\b|cache/);
  });
});
