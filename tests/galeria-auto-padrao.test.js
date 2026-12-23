// Atualização automática da lista de fotos: projeto NOVO nasce desligado no
// painel; projeto antigo sem o campo segue ligado (o servidor lê `!== false`).
import { describe, it, expect } from 'vitest';
import { dashboardHTML } from './helpers/painel-inline.js';
import { politicaDaGaleria } from '../src/drive.js';

describe('padrão da atualização automática', () => {
  it('o interruptor do formulário nasce desmarcado', () => {
    const h = dashboardHTML(/** @type {any} */ ([]), [], 'N');
    expect(h).toContain('id="f-galeria-auto" aria-describedby="dica-galeria-auto-curta dica-galeria-auto-mais">');
    // Ao abrir: só projeto que já existe vem marcado.
    expect(h).toContain("checked = !!e && e.galeriaAtualizacaoAuto !== false");
  });

  it('projeto antigo sem o campo continua com a atualização ligada', () => {
    expect(politicaDaGaleria({}).auto).toBe(true);
    expect(politicaDaGaleria({ galeriaAtualizacaoAuto: false }).auto).toBe(false);
  });
});
