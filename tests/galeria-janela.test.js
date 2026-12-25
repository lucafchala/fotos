// Janela da galeria (4.7.0): o botão "Ver e baixar as fotos" abre uma janela
// no modo galeria, com o passo a passo, tanto nos álbuns públicos quanto nos
// de família. Desde 01/12/2026 não há mais caminho para o Drive. Antes, o
// projeto de família mostrava só o botão do Drive, e a galeria aparecia
// escondida dentro dele.
import { describe, it, expect } from 'vitest';
import { eventHTML } from '../src/ui/event.js';

const PASTA = 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001';
const base = { id: 'a', slug: 'turma', title: 'Turma', accessType: 'public', date: '2026-01-01', driveUrl: PASTA };
const pagina = ev => eventHTML(ev, '2026', null, 'NONCE');
const janela = html => html.slice(html.indexOf('<!-- DRIVE MODAL -->'), html.indexOf('<!-- REMOVAL MODAL -->'));

describe('janela da galeria', () => {
  // 02/12/2026 (dono: "ninguém vê aquilo direito"): "sem print" e "marque no
  // Instagram" em destaque no topo da janela, antes do passo a passo, com
  // animação ao abrir (e sem ela para quem pede menos movimento).
  it('os destaques "sem print" e "marque no Instagram" abrem a janela, antes do passo a passo', () => {
    const html = pagina(base);
    const j = janela(html);
    const d = j.indexOf('<div class="destaques">');
    expect(d).toBeGreaterThan(-1);
    expect(d).toBeLessThan(j.indexOf('Como funciona'));
    expect(j.indexOf('Sem print, por favor.')).toBeGreaterThan(d);
    expect(j.indexOf('Postou? Marque: <strong>@lucafchala</strong>')).toBeGreaterThan(d);
    expect(j.split('instagram.com/lucafchala').length - 1).toBe(1); // o botão mudou de lugar, não duplicou
    expect(html).toMatch(/\.modal-ov\.open \.destaques>\*\{animation:destaqueEntra [^}]*destaqueBrilho/);
    expect(html).toMatch(/prefers-reduced-motion: reduce\)\{\s*\*,\*::before,\*::after\{animation-duration:\.001ms/);
  });

  it('público: o botão principal abre a janela da galeria, com link de verdade sem JS', () => {
    const html = pagina(base);
    expect(html).toContain('<a class="btn-drive" href="/galeria/turma" data-action="openGaleria">');
    expect(html).not.toContain('Prefere o Google Drive');
    expect(html).toContain('<button class="sticky-cta" id="sticky-cta" data-action="openGaleria">');
    // Fora da tela ele também sai do Tab (6.18.2): só deslocado, o foco sumia.
    expect(html).toMatch(/\.sticky-cta\{display:flex;[^}]*transform:translateY\(160%\);visibility:hidden;[^}]*\}/);
    expect(html).toMatch(/\.sticky-cta\.show\{transform:translateY\(0\);visibility:visible;/);
    // Os passos moraram na página na 4.6.0; agora só dentro da janela.
    const fora = html.replace(janela(html), '');
    expect(fora).not.toContain('class="passos-baixar"');
  });

  it('público: a janela tem o passo a passo e abre a galeria sem portão', () => {
    const j = janela(pagina(base));
    expect(j).toContain('class="modal-ov galeria-livre" id="modal"');
    expect(j).toContain('class="passos-baixar"');
    // 02/12/2026 (dono): o guia de tamanhos de download saiu da janela.
    expect(j).not.toContain('Para redes sociais');
    expect(j).not.toContain('Salvar no Fotos');
    expect(j).toMatch(/<a id="galeria-link" href="\/galeria\/turma" class="btn-drive-go so-galeria">/);
    expect(j).not.toContain('data-action="modoDrive"');
    expect(j).not.toContain('data-action="modoGaleria"');
    expect(j).not.toContain('id="galeria-tip"');
  });

  it('família: o mesmo botão e a mesma janela, com a galeria atrás do aceite', () => {
    const html = pagina({ ...base, accessType: 'family' });
    expect(html).toContain('<button type="button" class="btn-drive" data-action="openGaleria">');
    expect(html).toContain('Ver e baixar as fotos');
    expect(html).not.toContain('Prefere o Google Drive');
    const j = janela(html);
    expect(j).not.toContain('galeria-livre');
    expect(j).toContain('class="passos-baixar"');
    // Dentro do bloco trancado: herda o cinza e o carregando até o passe chegar.
    expect(j).toMatch(/id="drive-links-wrap" class="drive-locked"[^]*?<a id="galeria-link" href="#" class="btn-drive-go so-galeria"[^>]*data-action="galeriaLink"/);
    expect(j).toContain('id="drive-consent"');
    expect(html).toContain('const TEM_GALERIA    = true;');
    expect(html).toContain('const GALERIA_LIVRE  = false;');
  });

  it('sem pasta do Drive: continua só o botão do Drive, sem modo galeria', () => {
    const html = pagina({ ...base, driveUrl: 'https://drive.google.com/file/d/ARQUIVO/view' });
    expect(html).not.toContain('data-action="openGaleria"');
    expect(html).not.toContain('class="so-galeria"');
    expect(html).toContain('<button class="btn-drive" data-action="openModal">');
    expect(html).toContain('const TEM_GALERIA    = false;');
  });

  it('em breve: nada de galeria', () => {
    const html = pagina({ ...base, comingSoon: true });
    expect(html).not.toContain('data-action="openGaleria"');
    expect(html).toContain('data-action="openSoonModal"');
  });

  it('o título da janela segue o modo (aria-labelledby, não um rótulo fixo)', () => {
    const j = janela(pagina(base));
    expect(j).toContain('aria-labelledby="modal-titulo"');
    expect(j).toContain('<h2 id="modal-titulo" tabindex="-1"><span class="so-galeria">Ver e baixar as fotos</span><span class="so-drive">Acessar fotos</span></h2>');
  });
});
