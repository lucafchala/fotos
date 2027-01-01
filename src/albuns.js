// As regras de um álbum: domínio próprio, endereços, e se o público já pode vê-lo
// (`albumAbertoAoPublico`).

import { DOMINIOS_DE_ALBUM } from './config.js';

/** @typedef {import('./tipos.js').Evento} Evento */

// O endereço público de um álbum que tem domínio próprio (entrenos2026.com):
// é ele que vai no canonical, no cartão de link, no sitemap e no QR code. Os
// outros álbuns seguem em fotos.lucafchala.com. Ver DOMINIOS_DE_ALBUM.
/**
 * @param {string} slug
 * @returns {string} origem sem barra no fim
 */
export function origemDoAlbum(slug) {
  const dono = paiDoAlbum(slug) || slug;
  for (const [dominio, a] of Object.entries(DOMINIOS_DE_ALBUM)) if (a.slug === dono) return `https://${dominio}`;
  return 'https://fotos.lucafchala.com';
}

// ---------------------------------------------------------------------------
// O evento só para aprovados mora no domínio do álbum (v6.3.0)
// ---------------------------------------------------------------------------
// Ele é um projeto à parte (a pasta do Drive fica FORA da do álbum, que é
// pública por link), mas para quem visita é um evento do álbum:
// "entrenos2026.com/<slug>", com o visual de lá. As funções de endereço acima
// e abaixo só recebem o slug; quem diz de que álbum o filho é é este registro,
// atualizado a cada leitura da lista de projetos (getEvents e saveEvents). Toda
// página lê a lista antes de desenhar, então o registro está sempre em dia.
/** @type {Map<string, string>} */
let _filhos = new Map();
/** @param {Evento[]} lista */
export function lembraFilhos(lista) {
  /** @type {Map<string, string>} */
  const m = new Map();
  for (const e of Array.isArray(lista) ? lista : []) {
    if (!e || e.accessType !== 'aprovacao' || typeof e.albumPai !== 'string' || typeof e.slug !== 'string') continue;
    if (e.albumPai !== e.slug && temDominioProprio(e.albumPai)) m.set(e.slug, e.albumPai);
  }
  _filhos = m;
}
/**
 * O álbum com domínio próprio de que este projeto é um evento só para
 * aprovados, ou ''.
 * @param {string | undefined} slug
 */
export function paiDoAlbum(slug) {
  return (slug && _filhos.get(slug)) || '';
}
/**
 * Os eventos só para aprovados de um álbum.
 * @param {Evento[]} eventos
 * @param {string} slugDoAlbum
 */
export function filhosDoAlbum(eventos, slugDoAlbum) {
  return (Array.isArray(eventos) ? eventos : []).filter(e => e && e.accessType === 'aprovacao' && e.albumPai === slugDoAlbum && e.slug !== slugDoAlbum);
}

/**
 * A "marca" das páginas de um álbum com domínio próprio (v3.7.1, pedido do
 * dono: "o principal é o entrenos; o fotos é só a base de operações"): ícone,
 * ícone da tela inicial, nome no cartão de link. Sem domínio próprio: null (as
 * páginas seguem com a marca do fotos e o manifest dele).
 * @param {string} slug
 * @returns {{ icone: string, apple: string, siteName: string, nome: string, aviso?: string } | null}
 */
export function marcaDoAlbum(slug) {
  const dono = paiDoAlbum(slug) || slug;
  const a = Object.values(DOMINIOS_DE_ALBUM).find(x => x.slug === dono);
  return a ? { icone: '/icon-entrenos.svg', apple: '/apple-touch-entrenos.png', siteName: `${a.titulo} · ${a.linha}`, nome: a.titulo, aviso: a.aviso } : null;
}

/**
 * Quem faz o álbum, numa frase: para as páginas que pedem alguma coisa a quem entra.
 * @param {{ autoria?: string, aviso?: string }} album
 */
export const quemFazOAlbum = album => [album.autoria, album.aviso].filter(Boolean).join(' ');

/**
 * O começo dos links da galeria NESTA página (v3.8.3): no domínio do próprio
 * álbum, a raiz ("entrenos2026.com/piauifut"); em qualquer outro endereço,
 * "/galeria/<slug>".
 * @param {string} slug
 * @param {string} [host] o host do pedido
 */
export function baseDaGaleria(slug, host = '') {
  const h = String(host || '').toLowerCase().replace(/^www\./, '');
  const doHost = Object.hasOwn(DOMINIOS_DE_ALBUM, h) ? DOMINIOS_DE_ALBUM[h].slug : '';
  if (doHost && doHost === slug) return '';
  // O evento só para aprovados, no domínio do álbum: "entrenos2026.com/<slug>".
  if (doHost && paiDoAlbum(slug) === doHost) return `/${slug}`;
  return `/galeria/${slug}`;
}

/**
 * O endereço público de um evento do álbum (canonical, cartão de link).
 * @param {string} slug @param {string} cap
 */
export function enderecoDoEvento(slug, cap) {
  if (paiDoAlbum(slug)) return `${origemDoAlbum(slug)}/${slug}/${cap}`;
  const temDominio = Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === slug);
  return temDominio ? `${origemDoAlbum(slug)}/${cap}` : `${origemDoAlbum(slug)}/galeria/${slug}/${cap}`;
}

/**
 * O endereço PRINCIPAL da galeria de um álbum (v3.7.1, pedido do dono): com
 * domínio próprio, a raiz dele ("https://entrenos2026.com/", sem
 * /galeria/<slug>); senão, /galeria/<slug> no site.
 * @param {string} slug
 */
export function enderecoDoAlbum(slug) {
  const origem = origemDoAlbum(slug);
  if (paiDoAlbum(slug)) return `${origem}/${slug}`;
  return Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === slug) ? `${origem}/` : `${origem}/galeria/${slug}`;
}

/**
 * O link de UMA foto (v3.9.0): a página do evento (ou do álbum) com
 * "?foto=<ID>". É o formato único do site: a galeria, o compartilhar, a
 * busca pelo rosto e os e-mails usam este; o servidor lê o parâmetro e o
 * cartão do WhatsApp mostra a própria foto. O "#foto=" antigo continua
 * abrindo na galeria.
 * @param {string} slug
 * @param {string} cap '' = a galeria do álbum, sem capítulo
 * @param {string} id
 */
export function enderecoDaFoto(slug, cap, id) {
  return `${cap ? enderecoDoEvento(slug, cap) : enderecoDoAlbum(slug)}?foto=${encodeURIComponent(id)}`;
}

// ---------------------------------------------------------------------------
// "O público pode ver este álbum?" — UMA definição para o site inteiro (v3.8.8)
// ---------------------------------------------------------------------------
// Era uma regra escrita em vários lugares, e eles discordavam: a raiz do
// domínio do álbum olhava "visível E fora do Em breve"; a galeria, só o "Em
// breve"; a home e o /api/recentes, só o "visível". Um álbum com domínio
// próprio marcado como oculto, mas com "Em breve" desmarcado, mostrava "em
// breve" na raiz e abria inteiro em /galeria/<slug>; visível e "Em breve",
// tinha o título na home. Agora as quatro perguntas abaixo saem daqui, e
// nenhuma rota decide acesso lendo `comingSoon` ou `visible` por conta própria:
//
//   albumAbertoAoPublico  as FOTOS abrem para quem não é dono nem tem a prévia?
//   albumListado          o álbum aparece nas listas (home, /api/recentes)?
//   albumLancado          aberto E listado (sitemaps, destaque, busca)
//   albumSurpresa         domínio próprio ainda fechado: nem o título aparece
//
// Projeto comum: "Em breve" fecha as fotos, e "oculto" só tira das listas —
// segue abrindo por link direto (é o que mantém a prévia enviada a um cliente).
// Álbum com domínio próprio (DOMINIOS_DE_ALBUM): oculto TAMBÉM é fechado. Ele
// não tem "prévia por link"; antes do lançamento é surpresa, e quem o vê é o
// dono, a editora e quem tem a senha da prévia.
/** @param {string | undefined} slug */
function temDominioProprio(slug) {
  return Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === slug);
}

/** @param {Evento | undefined | null} e */
export function albumAbertoAoPublico(e) {
  if (!e || e.comingSoon) return false;
  // O evento só para aprovados (v6.3.0) nunca abre ao público: com isso fecham
  // sozinhos a galeria, as fotos, os downloads, os buscadores, os sitemaps, o
  // IndexNow e o destaque. Quem entra (o aprovado, com o cookie) é decidido em
  // podeVerGaleria, em src/galeria-acesso.js.
  if (e.accessType === 'aprovacao') return false;
  return e.visible !== false || !temDominioProprio(e.slug);
}

// Um álbum está LANÇADO quando o público pode abri-lo E ele está nas listas:
// visível e fora do "Em breve". Antes disso, o domínio do álbum mostra "em
// breve", o destaque do site não aparece e só o dono (logado) vê a galeria e
// testa a busca pelo rosto. Lançar é desmarcar "Em breve" e marcar "Visível".
/** @param {Evento | undefined | null} e */
export function albumLancado(e) {
  return albumAbertoAoPublico(e) && /** @type {Evento} */ (e).visible !== false;
}

// Álbum com domínio próprio (DOMINIOS_DE_ALBUM) ainda não lançado (v3.5): é
// surpresa. Nem a página do projeto (/<slug>) existe para o público — só o
// dono, logado, a vê. Os outros projetos "Em breve" seguem como sempre.
/** @param {Evento | undefined | null} e */
export function albumSurpresa(e) {
  return !!e && temDominioProprio(e.slug) && !albumAbertoAoPublico(e);
}

// Aparece nas listas públicas (a home e o /api/recentes)? Visível e não é
// surpresa. Um projeto comum em "Em breve" segue listado: o cartão "Em breve"
// é o aviso de que as fotos estão chegando.
/** @param {Evento | undefined | null} e */
export function albumListado(e) {
  // O evento só para aprovados não vai para a home nem para o /api/recentes:
  // ele aparece no álbum dele, como um cartão com cadeado (src/ui/album.js).
  return !!e && e.visible !== false && !albumSurpresa(e) && e.accessType !== 'aprovacao';
}

// Lançamento marcado (v3.5): o painel grava `lancarEm` (ISO, UTC). Chegada a
// hora, o projeto passa a valer como lançado — fora do "Em breve", visível e
// fixado — em TODO o site ao mesmo tempo, porque a troca acontece aqui, na
// leitura (getEvents), e não numa tarefa agendada que poderia atrasar ou
// falhar. A próxima gravação pelo painel torna a troca permanente (o objeto
// derivado já vem sem `lancarEm`). Sem lançamento vencido, devolve a MESMA
// lista (nenhuma cópia por visita).
/** @param {Evento} e @param {number} agora */
function lancamentoVenceu(e, agora) {
  if (!e || typeof e.lancarEm !== 'string' || !e.lancarEm) return false;
  const t = Date.parse(e.lancarEm);
  return Number.isFinite(t) && t <= agora;
}
/**
 * @param {Evento[]} eventos
 * @param {number} [agora]
 * @returns {Evento[]}
 */
export function comLancamentos(eventos, agora = Date.now()) {
  if (!Array.isArray(eventos) || !eventos.some(e => lancamentoVenceu(e, agora))) return eventos;
  return eventos.map(e => (lancamentoVenceu(e, agora)
    ? { ...e, comingSoon: false, visible: true, pinned: true, lancarEm: '', lancarContagem: false }
    : e));
}
