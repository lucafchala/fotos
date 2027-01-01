// Os atalhos do painel (aba Entre Nós e Ajustes) e a ajuda recolhida dos campos.

import { filhosDoAlbum } from '../albuns.js';
import { DOMINIOS_DE_ALBUM } from '../config.js';
import { escape } from '../html.js';
import { ICONES } from './painel-cartao.js';

/**
 * Ajuda longa (#459): o essencial à vista e o resto em "Saiba mais". O campo
 * descreve os dois pedaços (`aria-describedby="id-curta id-mais"`), nunca a
 * caixa: o texto recolhido some da descrição dela.
 * @param {string} id
 * @param {string} curta HTML que fica à vista (avisos de risco vêm aqui)
 * @param {string} mais HTML recolhido
 * @param {{ classe?: string, estilo?: string }} [opc]
 */
export function ajuda(id, curta, mais, { classe = 'field-hint', estilo = '' } = {}) {
  return '<div class="' + classe + '" id="' + id + '"' + (estilo ? ' style="' + estilo + '"' : '') + '>'
    + '<span id="' + id + '-curta">' + curta + '</span>'
    + '<details class="saiba"><summary aria-describedby="' + id + '-curta">Saiba mais</summary>'
    + '<div id="' + id + '-mais">' + mais + '</div></details></div>';
}

// ---------------------------------------------------------------------------
// Aba "Atalhos" (v6.4.0): todas as funções do site e dos álbuns num lugar só
// ---------------------------------------------------------------------------
// Pedido do dono: "integre todas as funções do site e do entrenos no
// dashboard". Cada função que tem endereço vira um link (noutra aba); o que é
// de um projeto (as pastas do Drive, o QR) abre em janela própria. Desenhada só no servidor, a partir da lista de projetos: nenhum link do
// Drive vai escrito aqui (a janela "Pastas e links…" busca na hora, só para o
// dono). Os endereços do site são relativos (valem no fotos e na prévia
// permanente); os do álbum, os do domínio dele.
/**
 * @param {import('../tipos.js').Evento[]} events
 * @returns {{ albuns: string[], site: string[] }}
 */
export function atalhosBlocos(events) {
  const esc = escape;
  const lista = Array.isArray(events) ? events.filter(Boolean) : [];
  /** @param {string} rotulo @param {string} url @param {string} [dica] */
  const link = (rotulo, url, dica) => '<li><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(rotulo) + '</a>'
    + (dica ? '<span class="at-dica">' + esc(dica) + '</span>' : '') + '</li>';
  /** @param {string} titulo @param {string[]} itens */
  const grupo = (titulo, itens) => '<p class="at-sub">' + esc(titulo) + '</p><ul class="at-lista">' + itens.join('') + '</ul>';
  /** @param {any} e @param {boolean} comQr */
  const botoes = (e, comQr) => !e ? '' : '<div class="at-acoes">'
    + (e.driveUrl ? '<button type="button" class="btn-sm" data-atalho="pastas" data-id="' + esc(e.id) + '">' + ICONES.pasta + '<span>Pastas e links…</span></button>' : '')
    + (comQr ? '<button type="button" class="btn-sm" data-atalho="qr" data-id="' + esc(e.id) + '">' + ICONES.qr + '<span>QR code…</span></button>' : '')
    + '</div>';
  const blocos = [];
  /** @type {string[]} */
  const site = [];
  for (const [dominio, a] of Object.entries(DOMINIOS_DE_ALBUM)) {
    const base = 'https://' + dominio;
    const ev = lista.find(e => e.slug === a.slug);
    blocos.push('<div class="bloco at-bloco">'
      + '<h3>' + esc(a.titulo) + ' <span class="at-dominio">' + esc(dominio) + '</span></h3>'
      + '<p class="bloco-desc">' + esc(a.linha) + '. Cada link abre a função já pronta: é o mesmo link para mandar à turma.</p>'
      + grupo('Para a turma', [
        link('O álbum', base + '/'),
        link('A linha do tempo', base + '/#eventos'),
        link('Mandar suas fotos', base + '/#enviar', 'a lista de eventos com a pasta de cada um'),
        link('Achar minhas fotos pelo rosto', base + '/#rosto'),
        link('Não quero aparecer na busca pelo rosto', base + '/#sair-da-busca'),
        link('Procurar nas fotos', base + '/#buscar', 'por palavra: #busca=bolo já procura'),
        link('Avisar quando chegar foto nova', base + '/#avisar'),
        link('Apoie o projeto (Pix)', base + '/#apoiar'),
        link('A turma em números', base + '/numeros'),
        link('Ajuda', base + '/ajuda'),
      ])
      + grupo('Para quem cuida', [
        link('Entrar como editora', base + '/entrar', 'a Mag, com a senha da editora: ocultar foto, escolher capa, atualizar'),
        link('A galeria do álbum aqui no fotos', '/galeria/' + a.slug, 'você vê antes do lançamento'),
      ])
      + botoes(ev, true)
      + '</div>');
    for (const f of filhosDoAlbum(lista, a.slug)) {
      blocos.push('<div class="bloco at-bloco">'
        + '<h3>' + esc(f.title || f.slug) + ' <span class="at-dominio">só para a turma</span></h3>'
        + '<p class="bloco-desc">O evento com cadeado do álbum. Os links do Drive dele não vão para a turma: quem tem o link vê as fotos sem aprovação.</p>'
        + grupo('Links', [
          link('A página da festa', base + '/' + f.slug, 'quem não entrou vê o pedido de acesso'),
          link('Pedidos de acesso: você aprova aqui', '/acesso/' + f.slug),
          link('Pedidos de acesso: a editora aprova aqui', base + '/acesso/' + f.slug, 'com a senha da editora'),
        ])
        + botoes(f, false)
        + '</div>');
    }
  }
  site.push('<div class="bloco at-bloco">'
    + '<h3>O site <span class="at-dominio">fotos.lucafchala.com</span></h3>'
    + grupo('Páginas', [
      link('A galeria de projetos', '/'),
      link('Suporte', '/suporte', 'WhatsApp, e-mail e o formulário'),
      link('Sobre', '/sobre'),
      link('Equipamentos', '/equipamentos'),
      link('Prestação de contas', '/contas', 'os outros só a veem depois de publicada em Contas'),
      link('Central de transparência', '/legal', 'os documentos de LGPD e segurança'),
      link('Privacidade', '/privacidade'),
      link('Termos de uso', '/termos'),
    ])
    + '</div>');
  site.push('<div class="bloco at-bloco">'
    + '<h3>Operação</h3>'
    + grupo('Saúde e testes', [
      link('Status da rede', 'https://status.lucafchala.com', 'o que está no ar, com o histórico'),
      link('Saúde do site (healthz)', '/api/healthz', 'versão, KV, D1, R2, cron'),
      link('Prévia permanente do fotos', 'https://preview.fotos.lucafchala.com', 'dados próprios, atrás do Cloudflare Access'),
      link('Prévia permanente do álbum', 'https://preview.entrenos2026.com'),
    ])
    + '</div>');
  // Sem link para o GitHub (Actions, código): a regra do site só o admite no
  // rodapé de código-fonte, e o "Invariantes de segurança" da CI reprova.
  return { albuns: blocos, site };
}

/**
 * Os links e botões dos álbuns (hoje, o Entre Nós): é o que a aba "Entre Nós"
 * do painel mostra. Os botões de pastas e QR abrem as janelas do projeto.
 * @param {import('../tipos.js').Evento[]} events
 * @returns {string}
 */
export function atalhosAlbunsHTML(events) {
  return '<div class="grade-blocos">' + atalhosBlocos(events).albuns.join('') + '</div>';
}

/**
 * Os links do site e da operação: Ajustes → Links.
 * @returns {string}
 */
export function atalhosSiteHTML() {
  return '<div class="grade-blocos">' + atalhosBlocos([]).site.join('') + '</div>';
}

/**
 * Tudo junto (álbuns, site, operação): a antiga aba "Atalhos". O painel agora
 * usa as duas metades em lugares diferentes; esta continua para os testes.
 * @param {import('../tipos.js').Evento[]} events
 * @returns {string}
 */
export function atalhosHTML(events) {
  const b = atalhosBlocos(events);
  return '<div class="grade-blocos">' + b.albuns.join('') + b.site.join('') + '</div>';
}
