// Esperas que parecem menores (13/12/2026, pedido do dono: "se o Turnstile
// demorar, mostre ele para a pessoa entender, ou coloque um spinner" e
// "aplique táticas de fazer o carregamento parecer menor em tudo"). O que
// estes testes prendem:
//  1. o pedido de acesso: a verificação começa a carregar já na etapa do nome,
//     o lugar dela diz o que está acontecendo (com o indicador girando), e
//     "Enviar pedido" tocado antes da hora espera e envia sozinho, sem a frase
//     antiga que mandava esperar;
//  2. a página de quem aprova: blocos no lugar dos pedidos até a lista chegar,
//     o botão tocado gira, e o cartão decidido sai de vista na hora;
//  3. o painel: as janelas de pastas e de QR mostram o indicador.
// O comportamento no navegador (o envio automático com a verificação lenta)
// é conferido pelo roteiro da festa com o Turnstile simulado.

import { describe, it, expect } from 'vitest';
import { paginaDoCadeadoHTML, paginaDosPedidosHTML } from '../src/ui/acesso.js';
import { dashboardHTML } from './helpers/painel-inline.js';
import { varreBlocos } from './helpers/trechos.js';

const scriptsDe = html => varreBlocos(html, 'script').filter(b => /^ nonce="[^"]*"$/.test(b[1])).map(b => b[2]);

describe('o pedido de acesso', () => {
  const html = paginaDoCadeadoHTML({ estado: 'pedir', evento: { slug: 'festa', title: 'Festa' }, slug: 'festa', titulo: 'Festa', nonce: 'N', formToken: 'FT', siteKey: 'SK', desafio: 'virar-sorrir' });

  it('o lugar da verificação mostra o que está acontecendo, com o indicador girando', () => {
    expect(html).toMatch(/<div id="ac-ts" class="ac-ts"><p class="ac-ts-espera" id="ac-ts-espera" role="status"><span class="spin" id="ac-ts-spin" aria-hidden="true"><\/span><span id="ac-ts-txt">Preparando a verificação de segurança…<\/span><\/p><div id="ac-ts-w"><\/div><\/div>/);
    expect(html).toContain('@keyframes ac-gira');
  });

  it('a verificação carrega desde a etapa do nome e o envio antes da hora espera e sai sozinho', () => {
    const js = scriptsDe(html).join('\n');
    expect(js).toContain('if (n >= 1) carregaVerificacao();');
    expect(js).toContain("ocupado(enviar, 'Verificando…');");
    expect(js).toContain('if (esperaVerif) { esperaVerif = false; envia(); }');
    expect(js).toContain("ocupado(tirar, 'Abrindo a câmera…');");
    expect(js).not.toContain('Espere a verificação de segurança terminar.');
    // 6.6.1: liberado na hora, as fotos da pessoa ficam onde a galeria guarda "minhas fotos".
    expect(js).toContain("var chave = 'rs-res:' + f.getAttribute('data-slug');");
    expect(js).toContain("destino += '#minhas-fotos';");
  });

  it('os scripts da página não usam nada que um template literal estragaria', () => {
    for (const js of scriptsDe(html)) expect(() => new Function(js)).not.toThrow();
  });
});

describe('a página de quem aprova', () => {
  const html = paginaDosPedidosHTML({ slug: 'festa', titulo: 'Festa', linha: '', voltar: '/', nonce: 'N' });

  it('blocos no lugar dos pedidos até a lista chegar', () => {
    expect(html).toContain('<div id="pd-pendentes" class="pd-lista" aria-busy="true"><div class="pd-esq" aria-hidden="true"></div><div class="pd-esq" aria-hidden="true"></div></div>');
    expect(html).toContain("pend.removeAttribute('aria-busy');");
  });

  it('o botão tocado gira e o cartão decidido sai de vista na hora (e volta se der erro)', () => {
    const js = scriptsDe(html).join('\n');
    expect(js).toContain("var card = some ? b.closest('.pd-card') : null;");
    expect(js).toContain("if (card) card.classList.remove('saindo');");
    expect(js).toContain("decisao: 'aprovar' }); }, true);");
    expect(js).toContain("decisao: 'recusar' }); }, true));");
    for (const s of scriptsDe(html)) expect(() => new Function(s)).not.toThrow();
  });
});

describe('o painel', () => {
  it('as janelas de pastas e de QR mostram o indicador enquanto carregam', () => {
    const html = dashboardHTML([], [], 'NONCE');
    expect(html).toContain('<p id="pa-aviso" role="status" aria-live="polite"><span class="spinner spinner-claro" aria-hidden="true"></span><span></span></p>');
    expect(html).toContain("'Lendo as pastas no Drive…', abridor)");
    expect(html).toContain("'Lendo as fotos…', abridor)");
    expect(html).toContain('<span class="spinner spinner-claro" aria-hidden="true"></span>Gerando o QR code…');
  });
});
