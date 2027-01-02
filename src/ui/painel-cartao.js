// O cartão de um projeto na lista do painel, e os ícones. O servidor o usa na primeira
// pintura e o navegador o recebe por `toString()` (docs/PAINEL.md).

import { icone } from './icone.js';

/** @type {Record<string, string>} */
export const STATUS_LABELS_SSR = { 'em-edicao': 'Em edição', 'em-revisao': 'Em revisão', 'entregue': 'Entregue', 'arquivado': 'Arquivado' };

// ---------------------------------------------------------------------------
// Ícones do painel
// ---------------------------------------------------------------------------
// SVG em linha: nenhuma requisição a mais, herdam a cor do texto
// (stroke="currentColor") e não dependem de fonte de ícones. Vão para o
// cliente como dado (jsonParaScript), então o card redesenhado no navegador
// usa exatamente os mesmos.
export const ICONES = {
  projetos: icone('layoutGrid', { tam: 16 }),
  mosaico: icone('grid3x3', { tam: 16 }),
  pedidos: icone('inbox', { tam: 16 }),
  metricas: icone('chartColumn', { tam: 16 }),
  contas: icone('receiptText', { tam: 16 }),
  ajustes: icone('slidersHorizontal', { tam: 16 }),
  camera: icone('camera', { tam: 16 }),
  editar: icone('pencil', { tam: 16 }),
  galeria: icone('image', { tam: 16 }),
  mais: icone('ellipsis', { tam: 16 }),
  destaque: icone('star', { tam: 16 }),
  ocultar: icone('eyeOff', { tam: 16 }),
  mostrar: icone('eye', { tam: 16 }),
  abrir: icone('externalLink', { tam: 16 }),
  atalhos: icone('link', { tam: 16 }),
  pasta: icone('folder', { tam: 16 }),
  qr: icone('qrCode', { tam: 16 }),
  duplicar: icone('copy', { tam: 16 }),
  excluir: icone('trash2', { tam: 16 }),
};

// ---------------------------------------------------------------------------
// Card de projeto — UMA fonte para o servidor e para o navegador
// ---------------------------------------------------------------------------
// A lista de projetos é desenhada duas vezes: pelo servidor (primeira
// pintura, sem esperar o JS) e pelo script da página (depois de cada ação,
// busca e filtro). Até out/2026 eram dois templates escritos à mão, e cada
// mudança no card precisava cair nos dois — o comentário antigo do CSS
// admitia consertar "só no CSS" para não ter de mexer duas vezes.
//
// Agora a MESMA função faz os dois: o servidor a chama aqui, e o script do
// cliente recebe o código dela (Function.prototype.toString, em
// dashboardHTML). Por isso a regra desta função: NADA de variável de fora
// dela. Tudo o que ela usa chega pelos parâmetros — no navegador não existe o
// escopo deste módulo, e o bundler pode até renomear o que é de fora.
// tests/painel.test.js prova as duas coisas: o texto injetado é esta função,
// e o card que ela devolve é o mesmo dos dois lados.
/**
 * @param {any} e o projeto (evento)
 * @param {{
 *   esc: (s: unknown) => string,
 *   safeUrl: (u: unknown) => string,
 *   rotulo: (st: string) => string,
 *   atrasado: (e: any) => boolean,
 *   icones: Record<string, string>,
 * }} h ajudantes do lado que chama
 * @param {boolean | null} [marcado] null fora do modo de seleção; no modo,
 *   se a caixa vem marcada
 * @returns {string}
 */
export function cardProjetoPainel(e, h, marcado) {
  const id = h.esc(e.id);
  const slug = h.esc(e.slug);
  const titulo = h.esc(e.title);
  const st = e.status || 'entregue';
  const visivel = e.visible !== false;
  const selecao = marcado === true || marcado === false;
  const thumb = e.thumbnailUrl
    ? '<img class="evt-thumb" src="' + h.esc(h.safeUrl(e.thumbnailUrl)) + '" alt="" loading="lazy" data-onerror="hide">'
    : '<div class="evt-thumb-ph">' + h.icones.camera + '</div>';
  // A data do evento é um dia do calendário ("2026-10-04"), não um instante:
  // vira dd/mm/aaaa por texto, sem passar por Date (que a moveria de fuso).
  const d = typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : '';
  const meta = ['<span class="evt-slug">/' + slug + '</span>'];
  if (d) meta.push(d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4));
  if (e.category) meta.push(h.esc(e.category));
  // O prazo só interessa enquanto não entregou (#220: "prazo" no card).
  const prazo = typeof e.promisedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.promisedDate)
    && st !== 'entregue' && st !== 'arquivado' ? e.promisedDate : '';
  if (prazo) meta.push('prazo ' + prazo.slice(8, 10) + '/' + prazo.slice(5, 7));
  // O estado que antes só aparecia na cor de um ícone agora é escrito.
  const selos = ['<span class="status-badge st-' + h.esc(st) + '">' + h.esc(h.rotulo(st)) + '</span>'];
  if (h.atrasado(e)) selos.push('<span class="status-badge st-atrasado">Atrasado</span>');
  if (e.pinned) selos.push('<span class="status-badge st-destaque">Destaque</span>');
  if (!visivel) selos.push('<span class="status-badge st-oculto">Oculto</span>');
  if (e.comingSoon) selos.push('<span class="status-badge st-embreve">Em breve</span>');
  // Lançamento marcado (v3.5): a data no horário de Brasília, só no painel.
  const lancaEm = typeof e.lancarEm === 'string' && e.lancarEm && Date.parse(e.lancarEm) > Date.now() ? new Date(e.lancarEm) : null;
  if (lancaEm) selos.push('<span class="status-badge st-destaque">Lança ' + h.esc(lancaEm.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</span>');
  if (e.accessType === 'private' || e.accessType === 'family') {
    selos.push('<span class="status-badge st-acesso">' + (e.accessType === 'family' ? 'Familiar' : 'Privado') + '</span>');
  }
  // Evento só para aprovados (v6.3.0): o selo, e os pedidos de acesso à mão.
  if (e.accessType === 'aprovacao') selos.push('<span class="status-badge st-acesso">Só aprovados</span>');
  // Os itens do menu vão escritos um a um, sem uma função auxiliar com nome
  // aqui dentro: o deploy empacota com esbuild e `keepNames`, que embrulha
  // toda função nomeada num `__name(...)` definido no topo do bundle — e este
  // código roda no NAVEGADOR, onde `__name` não existe. Os testes (que rodam o
  // fonte sem empacotar) não veriam; tests/painel.test.js aplica a mesma
  // transformação do deploy para pegar isso.
  const itemMenu = '<button type="button" class="menu-item" role="menuitem" data-id="' + id + '" data-action=';
  return '<div class="evt-item' + (visivel ? '' : ' hidden-evt') + (selecao ? ' com-check' : '') + '" id="evt-' + id + '">'
    + (selecao ? '<label class="evt-check-alvo"><input type="checkbox" class="evt-check" data-id="' + id + '" aria-label="Selecionar ' + titulo + '"' + (marcado ? ' checked' : '') + '></label>' : '')
    + thumb
    + '<div class="evt-info">'
    + '<div class="evt-name">' + titulo + '</div>'
    + '<div class="evt-meta">' + meta.join(' · ') + '</div>'
    + '<div class="evt-selos">' + selos.join('') + '</div>'
    + (e.buscaRosto ? '<div class="rosto-ind" data-rosto-slug="' + slug + '" role="status" hidden></div>' : '')
    + '</div>'
    + '<div class="evt-actions">'
    + '<button type="button" class="act act-edit" data-action="edit" data-id="' + id + '">' + h.icones.editar + '<span>Editar</span></button>'
    + '<a class="act act-gal" href="/galeria/' + slug + '" title="Galeria no site (aberta a todos nos álbuns públicos)">' + h.icones.galeria + '<span>Galeria</span></a>'
    + '<div class="mais">'
    + '<button type="button" class="act act-mais" data-action="menu" data-id="' + id + '" aria-haspopup="menu" aria-expanded="false" aria-label="Mais ações: ' + titulo + '">' + h.icones.mais + '</button>'
    + '<div class="menu" role="menu" aria-label="Ações: ' + titulo + '" hidden>'
    + itemMenu + '"pin">' + h.icones.destaque + '<span>' + (e.pinned ? 'Remover destaque' : 'Destacar na galeria') + '</span></button>'
    + itemMenu + '"vis">' + (visivel ? h.icones.ocultar : h.icones.mostrar) + '<span>' + (visivel ? 'Ocultar da galeria' : 'Mostrar na galeria') + '</span></button>'
    + (!visivel || e.comingSoon ? itemMenu + '"lancar">' + h.icones.destaque + '<span>Lançar agora…</span></button>' : '')
    + (e.galeriaCapitulos && e.galeriaAbertura ? '<a class="menu-item" role="menuitem" href="/galeria/' + slug + '/mosaico">' + h.icones.mosaico + '<span>Mosaico da turma</span></a>' : '')
    + itemMenu + '"dup">' + h.icones.duplicar + '<span>Duplicar</span></button>'
    + '<div class="menu-sep" role="separator"></div>'
    + '<button type="button" class="menu-item danger" role="menuitem" data-id="' + id + '" data-action="del">' + h.icones.excluir + '<span>Excluir…</span></button>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '</div>';
}
