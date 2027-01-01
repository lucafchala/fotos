// O cartão de um projeto na lista do painel, e os ícones. O servidor o usa na primeira
// pintura e o navegador o recebe por `toString()` (docs/PAINEL.md).

/** @type {Record<string, string>} */
export const STATUS_LABELS_SSR = { 'em-edicao': 'Em edição', 'em-revisao': 'Em revisão', 'entregue': 'Entregue', 'arquivado': 'Arquivado' };

// ---------------------------------------------------------------------------
// Ícones do painel
// ---------------------------------------------------------------------------
// SVG em linha: nenhuma requisição a mais, herdam a cor do texto
// (stroke="currentColor") e não dependem de fonte de ícones. Vão para o
// cliente como dado (jsonParaScript), então o card redesenhado no navegador
// usa exatamente os mesmos.
/** @param {string} corpo */
export const svg = corpo => `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
export const ICONES = {
  projetos: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  pedidos: svg('<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z"/>'),
  metricas: svg('<line x1="6" y1="20" x2="6" y2="12"/><line x1="12" y1="20" x2="12" y2="5"/><line x1="18" y1="20" x2="18" y2="9"/>'),
  contas: svg('<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/>'),
  ajustes: svg('<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/>'),
  camera: svg('<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M9 6l1.5-2h3L15 6"/>'),
  editar: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4z"/>'),
  galeria: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>'),
  mais: svg('<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>'),
  destaque: svg('<path d="M12 2l3 7h4l-3.5 5 1.5 7L12 18l-5 3 1.5-7L5 9h4z"/>'),
  ocultar: svg('<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>'),
  mostrar: svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'),
  abrir: svg('<path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>'),
  atalhos: svg('<path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5"/>'),
  pasta: svg('<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>'),
  qr: svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1"/>'),
  duplicar: svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>'),
  excluir: svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>'),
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
    + itemMenu + '"dup">' + h.icones.duplicar + '<span>Duplicar</span></button>'
    + '<div class="menu-sep" role="separator"></div>'
    + '<button type="button" class="menu-item danger" role="menuitem" data-id="' + id + '" data-action="del">' + h.icones.excluir + '<span>Excluir…</span></button>'
    + '</div>'
    + '</div>'
    + '</div>'
    + '</div>';
}
