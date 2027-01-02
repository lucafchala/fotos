// Apresentação de um álbum (v3.3): o índice da galeria por capítulos vira a
// página especial do álbum quando o projeto tem "Texto de abertura". Quatro
// estilos de primeira tela, escolhidos no painel (`galeriaEstilo`):
//   - mosaico (o padrão): colagem de 5 capas;
//   - tela-cheia: as fotos de capa do projeto trocam sozinhas atrás do título;
//   - recordacao: polaroids com o nome do evento e o título manuscrito;
//   - linha: título e texto primeiro; os eventos contam o ano, alternando lados.
// Em todos: o texto, a linha do tempo dos eventos (com o período de cada um,
// pelas datas de captura), "Quem fotografou" e o recado final. Fonte: Open
// Sans, a mais parecida com a do Colégio Santa Cruz (ver scripts/build-fonts.mjs).
//
// Página de servidor, sem framework. O JS é o das "N novas" e o da busca pelo
// rosto (indice-comum.js), mais o do Pix e o do envio de fotos quando ligados. A troca de fotos da tela cheia é CSS puro e
// para com "reduzir movimento". Tudo que vem do painel ou do Drive é escapado.
// As capas e as contagens vêm do RESUMO dos capítulos (drive.js), como os
// cartões do índice simples: nenhuma listagem a mais.

import { hojeEmSaoPaulo, MESES as MESES_INTEIROS } from '../datas.js';
import { enderecoDoAlbum, marcaDoAlbum, paiDoAlbum } from '../albuns.js';
import { jsonParaScript, escape, fontFaceAlbumCSS, photoPreconnectHTML, navegacaoFluidaHTML, footerLegalLinksHTML } from '../html.js';
import { exigeAprovacao } from '../termos.js';
import { socialMetaHTML, previewDescription } from '../cartao.js';
import { urlLh3, pastaDoDrive, parseCreditos, chavesDeEnvio, idDaCapa, comCapasVisiveis, projetoDoAutorPadrao } from '../drive.js';
import { urlFoto, cartaoPeloSite } from '../foto-rota.js';
import { HONEYPOT_CSS } from '../security.js';
import { ROSTO_CSS, ROSTO_FOLHA_CSS, BUSCA_CSS } from './indice-comum.js';
import { GALERIA_ESTILOS, DOMINIOS_DE_ALBUM, PALETA_ALBUM as P, AUTOR_PADRAO } from '../config.js';
import { brCodePix } from '../pix.js';
import { botaoDeAjudaHTML, BOTAO_AJUDA_CSS } from './botao-ajuda.js';
import { anelHTML, retroHTML, RETRO_CSS, RETRO_MIN_EVENTOS } from './retro.js';
import { qrLinhas } from '../qr.js';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * O período de um capítulo, para o rótulo da linha do tempo: "jun 2026",
 * "mai – jun 2026" ou "2024 – 2026". '' sem data.
 * @param {[number, number] | undefined} p AAAAMM inicial e final
 */
export function rotuloDoPeriodo(p) {
  if (!Array.isArray(p) || !(p[0] > 0) || !(p[1] >= p[0])) return '';
  const [a, b] = p;
  const ano = (/** @type {number} */ m) => Math.floor(m / 100);
  const mes = (/** @type {number} */ m) => MESES[(m % 100) - 1] || '';
  if (!mes(a) || !mes(b)) return '';
  if (a === b) return `${mes(a)} ${ano(a)}`;
  if (ano(a) === ano(b)) return `${mes(a)} – ${mes(b)} ${ano(a)}`;
  return `${ano(a)} – ${ano(b)}`;
}

/**
 * Todo ID de foto que a página do álbum (e o índice simples) PODE mostrar: as
 * capas do resumo de cada evento, a capa escolhida por evento e as "Fotos de
 * capa" do projeto. É a lista que o servidor assina antes de montar a página
 * (v3.8.8, foto-rota.js): o que não está aqui sai sem assinatura, e a rota das
 * fotos responde 404 — tests/foto-assinada.test.js confere que nenhum endereço
 * da página renderizada fica de fora.
 * @param {import('../tipos.js').Evento} event
 * @param {Record<string, import('../drive.js').ResumoCap>} resumo
 * @returns {string[]}
 */
export function idsDeFotoDoIndice(event, resumo) {
  /** @type {Set<string>} */
  const ids = new Set();
  for (const r of Object.values(resumo || {})) for (const id of (r && Array.isArray(r.capas) ? r.capas : [])) if (typeof id === 'string') ids.add(id);
  const escolhidas = event.capasEventos && typeof event.capasEventos === 'object' ? Object.values(event.capasEventos) : [];
  for (const e of escolhidas) if (typeof e === 'string') ids.add(e);
  for (const u of (Array.isArray(event.photos) ? event.photos : [])) { const id = idDaCapa(u); if (id) ids.add(id); }
  return [...ids];
}

/**
 * Os capítulos na ordem da linha do tempo: por data de início quando TODOS
 * têm data (senão, a ordem das pastas, que o dono controla pelo nome).
 * @template {{ id: string }} C
 * @param {C[]} caps
 * @param {Record<string, import('../drive.js').ResumoCap>} resumo
 * @returns {C[]}
 */
export function ordemDaLinha(caps, resumo) {
  // v3.8.5: evento sem data (fotos sem a hora gravada) vai para o fim, na
  // ordem das pastas; antes, UM evento assim desligava a ordem por data de
  // todos, e os anos se embaralhavam.
  if (!caps.some(c => mesDoEvento(resumo[c.id]))) return caps;
  return caps.map((c, i) => ({ c, i, d: mesDoEvento(resumo[c.id]) || 999999 }))
    .sort((x, y) => x.d - y.d || x.i - y.i).map(x => x.c);
}

/**
 * A data que o dono escolheu para um evento (v3.9.0): "AAAA" ou "AAAA-MM".
 * Serve quando as fotos vêm com a data errada (câmera com o relógio errado,
 * foto escaneada, pasta de outro ano).
 */
export const DATA_DO_EVENTO_RE = /^(19[5-9][0-9]|20[0-9][0-9])(?:-(0[1-9]|1[0-2]))?$/;

/**
 * O resumo dos eventos com as datas do dono por cima (v3.9.0, `datasEventos`
 * { [cap]: "AAAA" | "AAAA-MM" }). Com só o ano, o mês das fotos fica (ordena
 * os eventos do mesmo ano); sem ele, janeiro. O cartão mostra só o que o dono
 * escolheu ("2024" ou "mar 2024"). Sem escolha do dono, vale o ano escrito no nome da pasta quando as fotos dizem outro (anoNoNome). Evento sem resumo ainda fica como está.
 * @template {{ id: string, slug: string, nome?: string }} C
 * @param {Record<string, import('../drive.js').ResumoCap>} resumo
 * @param {C[]} caps
 * @param {unknown} datas
 * @returns {Record<string, import('../drive.js').ResumoCap>}
 */
export function comDatasDoDono(resumo, caps, datas) {
  const mapa = datas && typeof datas === 'object' && !Array.isArray(datas) ? /** @type {Record<string, unknown>} */ (datas) : {};
  /** @type {Record<string, import('../drive.js').ResumoCap> | null} */
  let out = null;
  for (const c of caps) {
    const v = mapa[c.slug];
    const m = typeof v === 'string' ? DATA_DO_EVENTO_RE.exec(v) : null;
    const r = resumo[c.id];
    if (!r) continue;
    if (m) {
      const mes = m[2] ? Number(m[2]) : (mesDoEvento(r) % 100 || 1);
      const am = Number(m[1]) * 100 + mes;
      out = out || { ...resumo };
      out[c.id] = { ...r, pm: am, p: [am, am], rotulo: m[2] ? `${MESES[mes - 1]} ${m[1]}` : m[1] };
      continue;
    }
    // O ano no nome da pasta (01/12/2026): "Dia da Tribo 2025", "Mostra de PA
    // 2025". Quando as fotos dizem outro ano (relógio da câmera errado, foto
    // de WhatsApp sem data, pasta enviada depois) ou não dizem nenhum, vale o
    // nome, que o dono escreveu. Com o mesmo ano, nada muda.
    const ano = anoNoNome(c.nome);
    const atual = mesDoEvento(r);
    if (!ano || Math.floor(atual / 100) === ano) continue;
    const am = ano * 100 + (atual % 100 || 1);
    out = out || { ...resumo };
    out[c.id] = { ...r, pm: am, p: [am, am], rotulo: String(ano) };
  }
  return out || resumo;
}

/**
 * O ano escrito no nome do evento ("Festa Junina 2026", "PiauiFest2025"), ou 0.
 * Só um ano: com dois ("2024-2025") o nome não decide.
 * @param {unknown} nome
 */
export function anoNoNome(nome) {
  if (typeof nome !== 'string') return 0;
  const anos = nome.match(/(?<![0-9])(19[5-9][0-9]|20[0-9][0-9])(?![0-9])/g) || [];
  const unicos = [...new Set(anos)];
  return unicos.length === 1 ? Number(unicos[0]) : 0;
}

/**
 * O mês (AAAAMM) que situa o evento na linha do tempo: o do meio das fotos
 * (v3.8.5); resumo antigo, sem ele, o primeiro mês. 0 = sem data.
 * @param {import('../drive.js').ResumoCap | undefined} r
 */
export function mesDoEvento(r) {
  if (!r) return 0;
  if (typeof r.pm === 'number' && r.pm > 0) return r.pm;
  return Array.isArray(r.p) && r.p[0] > 0 ? r.p[0] : 0;
}

// Foto do lh3 em WebP (`-rw`) e no tamanho certo para cada tela (v3.7.6):
// o celular baixa a menor que serve, o computador a maior. É o mesmo padrão
// das páginas dos eventos (galeria.js). `larguras` em px; `sizes` diz ao
// navegador quanto da tela a foto ocupa.
// `assina` (v3.8.8): a assinatura do endereço de cada foto (foto-rota.js).
/** @param {string} id @param {number[]} larguras @param {string} sizes @param {(id: string) => string} assina */
const fonteLh3 = (id, larguras, sizes, assina) => `src="${escape(urlFoto(id, larguras[Math.min(1, larguras.length - 1)], assina))}" srcset="${escape(larguras.map(w => `${urlFoto(id, w, assina)} ${w}w`).join(', '))}" sizes="${sizes}"`;

/** Acima disto, os eventos do álbum vão para a grade compacta por ano. */
export const EVENTOS_COMPACTOS = 8;

const ICONE_CADEADO_CARTAO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/**
 * Um evento só para aprovados do álbum (v6.3.0), como aparece na linha do
 * tempo: um cartão com cadeado, SEM foto.
 * @typedef {{ slug: string, titulo: string, data: string, href: string }} EventoFechado
 */

/**
 * Onde o cartão com cadeado entra na linha do tempo: antes do primeiro evento
 * com data depois da dele (ou sem data). Sem data, no fim.
 * @param {{ id: string }[]} caps na ordem da linha
 * @param {Record<string, import('../drive.js').ResumoCap>} resumo
 * @param {string} data "AAAA-MM-DD"
 */
export function posicaoDoFechado(caps, resumo, data) {
  const m = /^(\d{4})-(\d{2})/.exec(String(data || ''));
  if (!m) return caps.length;
  const mes = Number(m[1]) * 100 + Number(m[2]);
  for (let i = 0; i < caps.length; i++) {
    const d = mesDoEvento(resumo[caps[i].id]);
    if (!d || d > mes) return i;
  }
  return caps.length;
}

/**
 * O cartão com cadeado. ⚠️ Sem `ix-card` e sem `data-cap`, de propósito: o
 * indexador da busca pelo rosto segue os links com essas marcas, e com o token
 * dele passa em qualquer portão — as fotos da festa iriam para o índice do
 * álbum oficial (.claude/rules/acesso.md; um teste reprova). Sem `ix-sub` também: o script
 * das "N novas" o procura.
 * @param {EventoFechado} f
 * @param {boolean} mini
 */
export function cartaoFechadoHTML(f, mini) {
  return `<a class="al-card al-fechado${mini ? ' al-mini' : ''}" href="${escape(f.href)}"><span class="al-cad">${ICONE_CADEADO_CARTAO}</span><span class="al-nm"><b>${escape(f.titulo)}</b><span class="al-cad-sub">Só para a turma</span></span></a>`;
}

/** @param {string} data "AAAA-MM-DD" */
function mesDoFechado(data) {
  const m = /^(\d{4})-(\d{2})/.exec(String(data || ''));
  return m ? Number(m[1]) * 100 + Number(m[2]) : 0;
}

/**
 * A grade compacta dos eventos (v3.8.2): por ano (o do primeiro mês com foto),
 * na ordem da linha do tempo. Evento sem data fica no grupo de quem vem antes.
 * Os cartões levam as mesmas marcas da linha do tempo (`ix-card`, `data-cap`,
 * `data-cr`, `.ix-sub`), que os scripts e o indexador procuram.
 * @param {{ id: string, slug: string, nome: string }[]} caps
 * @param {Record<string, import('../drive.js').ResumoCap>} resumo
 * @param {(id: string) => string[]} capasDe
 * @param {string} base
 * @param {(id: string) => string} assina
 * @param {EventoFechado[]} [fechados] os eventos só para a turma (cartão com cadeado)
 */
function gradeDeEventos(caps, resumo, capasDe, base, assina, fechados = []) {
  /** @type {{ ano: string, itens: string[] }[]} */
  const grupos = [];
  const comPosicao = fechados.map(f => ({ f, i: posicaoDoFechado(caps, resumo, f.data) }));
  /** @param {number} k */
  const poeFechados = k => {
    for (const { f } of comPosicao.filter(x => x.i === k)) {
      const mes = mesDoFechado(f.data);
      const ano = mes ? String(Math.floor(mes / 100)) : (grupos.length ? grupos[grupos.length - 1].ano : 'sem');
      const atual = grupos[grupos.length - 1];
      if (!atual || ano !== atual.ano) grupos.push({ ano, itens: [] });
      grupos[grupos.length - 1].itens.push(`<li>${cartaoFechadoHTML(f, true)}</li>`);
    }
  };
  for (const [k, c] of caps.entries()) {
    poeFechados(k);
    const r = resumo[c.id];
    const mes = mesDoEvento(r);
    // Sem data: o grupo "Sem data", no fim (ordemDaLinha já os pôs lá).
    const ano = mes ? String(Math.floor(mes / 100)) : 'sem';
    const atual = grupos[grupos.length - 1];
    if (!atual || ano !== atual.ano) grupos.push({ ano, itens: [] });
    const n = r ? r.n : 0;
    const sub = r ? (n === 1 ? '1 foto' : `${n.toLocaleString('pt-BR')} fotos`) : 'Ver fotos';
    const cr = r && r.cr && r.cr.length ? ` data-cr="${r.cr.join(',')}"` : '';
    const capa = capasDe(c.id)[0];
    const img = capa ? `<img ${fonteLh3(capa, [320, 480, 640], '(max-width:700px) 46vw, 240px', assina)} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '<span class="al-vazio"></span>';
    grupos[grupos.length - 1].itens.push(`<li><a class="ix-card al-card al-mini" href="${escape(`${base}/${c.slug}`)}" data-cap="${escape(c.slug)}"${cr}>${img}<span class="al-nm"><b>${escape(c.nome)}</b><span class="ix-sub">${escape(sub)}</span></span></a></li>`);
  }
  poeFechados(caps.length);
  const rotulo = (/** @type {string} */ a) => (a === 'sem' ? 'Sem data' : a);
  const comTitulo = grupos.length > 1;
  const anos = grupos.filter(g => g.ano !== 'sem');
  const atalhos = anos.length > 1 ? `<nav class="al-anos" aria-label="Ir para o ano">${grupos.map(g => `<a href="#ano-${g.ano}">${rotulo(g.ano)}</a>`).join('')}</nav>` : '';
  const corpo = grupos.map(g => `${comTitulo ? `<h3 class="al-ano" id="ano-${g.ano}">${rotulo(g.ano)}</h3>` : ''}<ol class="al-grade">${g.itens.join('')}</ol>`).join('');
  return `<section class="al-sec" id="eventos" aria-labelledby="al-eventos-t"><span class="al-kick">Linha do tempo</span><h2 id="al-eventos-t">Os ${caps.length + fechados.length} eventos</h2>${atalhos}${corpo}</section>`;
}

/** Quantos eventos "Há um ano" mostra, no máximo. */
const HA_UM_ANO_MAX = 8;
/**
 * "Há um ano" (6.37.0): os eventos deste mesmo mês nos anos anteriores, do mais recente para o
 * mais antigo. Sem nenhum, não há seção. Evento só com o ano (o dono corrigiu a data, ou ela veio
 * do nome da pasta) fica de fora: o mês dele não é certo.
 * Os cartões não são `ix-card`: o indexador e o "N novas" contariam o evento duas vezes.
 * @param {{ id: string, slug: string, nome: string }[]} caps
 * @param {Record<string, import('../drive.js').ResumoCap>} resumo
 * @param {(id: string) => string[]} capasDe @param {string} base @param {(id: string) => string} assina
 * @param {string} hoje AAAA-MM-DD, em São Paulo
 */
export function haUmAnoHTML(caps, resumo, capasDe, base, assina, hoje) {
  const ano = Number(hoje.slice(0, 4)), mes = Number(hoje.slice(5, 7));
  const achados = caps.map(c => ({ c, r: resumo[c.id], am: mesDoEvento(resumo[c.id]), capa: capasDe(c.id)[0] }))
    .filter(x => x.capa && x.am % 100 === mes && Math.floor(x.am / 100) < ano && !/^\d{4}$/.test(String(x.r.rotulo || '')))
    .sort((a, b) => b.am - a.am).slice(0, HA_UM_ANO_MAX)
    .map(x => ({ ...x, ha: ano - Math.floor(x.am / 100) }));
  if (!achados.length) return '';
  const tempo = (/** @type {number} */ n) => (n === 1 ? 'há um ano' : `há ${n} anos`), nomeDoMes = MESES_INTEIROS[mes - 1];
  const um = achados.every(x => x.ha === achados[0].ha), titulo = um ? `${tempo(achados[0].ha).replace('há', 'Há')}, em ${nomeDoMes}` : `Em ${nomeDoMes}, nos outros anos`;
  return `<section class="al-sec al-ha" aria-labelledby="al-ha-t"><h2 id="al-ha-t">${titulo}</h2><ul class="al-ha-l">${achados.map(({ c, r, capa, ha }) => `<li><a class="al-ha-c" href="${escape(`${base}/${c.slug}`)}"><img ${fonteLh3(capa, [320, 480, 640, 960], '(max-width:700px) 76vw, 320px', assina)} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><span class="al-nm"><b>${escape(c.nome)}</b><span>${um ? '' : `${tempo(ha)} · `}${r.n === 1 ? '1 foto' : `${r.n.toLocaleString('pt-BR')} fotos`}</span></span></a></li>`).join('')}</ul></section>`;
}

const ICONE_ENVIAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M20 16v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-3"/></svg>';

const ICONE_SINO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

// Um rosto simples (traço), no botão da busca pelo rosto.
const ICONE_ROSTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="9.5" cy="10" r=".6" fill="currentColor"/><circle cx="14.5" cy="10" r=".6" fill="currentColor"/><path d="M9 15c1.6 1.3 4.4 1.3 6 0"/></svg>';

/**
 * @param {{
 *   event: import('../tipos.js').Evento,
 *   titulo: string,
 *   caps: { id: string, slug: string, nome: string }[],
 *   resumo: Record<string, import('../drive.js').ResumoCap>,
 *   ocultasSet: Set<string>,
 *   restrito: boolean,
 *   indexavel: boolean,
 *   origem: string,
 *   base?: string,
 *   barraDono: string,
 *   avisoTrunc: string,
 *   botaoRosto: boolean,
 *   rostoDialog: string,
 *   buscaFotos?: string,
 *   scripts: string,
 *   nonce?: string,
 *   assina?: (id: string) => string,
 *   envioSite?: string,
 *   fechados?: EventoFechado[],
 *   acessoComo?: string,
 *   contas?: boolean,
 *   hoje?: string,
 * }} p `hoje`: AAAA-MM-DD (o padrão é hoje, em São Paulo)
 */
export function albumHTML(p) {
  const { titulo, resumo, ocultasSet, restrito, indexavel, origem } = p;
  const event = comCapasVisiveis(p.event);
  const assina = typeof p.assina === 'function' ? p.assina : () => '';
  const slug = String(event.slug || '');
  const base = typeof p.base === 'string' ? p.base : `/galeria/${slug}`;
  const estilo = GALERIA_ESTILOS.includes(String(event.galeriaEstilo)) ? String(event.galeriaEstilo) : GALERIA_ESTILOS[0];
  const caps = ordemDaLinha(p.caps, resumo);
  // Evento só para aprovados (v6.3.0): a página da festa, filha do álbum. Sem
  // pasta do Drive, sem números, sem aviso e sem Pix; "voltar ao álbum".
  const soAprovados = exigeAprovacao(event);
  const pai = soAprovados ? paiDoAlbum(slug) : '';
  const baseDoPai = pai ? (base.startsWith('/galeria/') ? `/galeria/${pai}` : '') : '';
  const fechados = soAprovados ? [] : (Array.isArray(p.fechados) ? p.fechados : []);
  // A capa escolhida pelo dono no visualizador ("Usar como capa do evento",
  // v3.8.0) vem primeiro; depois, as do resumo.
  const escolhidas = event.capasEventos && typeof event.capasEventos === 'object' ? /** @type {Record<string, unknown>} */ (event.capasEventos) : {};
  const slugDoId = new Map(p.caps.map(c => [c.id, c.slug]));
  /** @param {string} id */
  const capasDe = id => {
    const doResumo = resumo[id] ? resumo[id].capas : [];
    const e = escolhidas[slugDoId.get(id) || ''];
    const lista = typeof e === 'string' && /^[A-Za-z0-9_-]{10,200}$/.test(e) ? [e, ...doResumo.filter(x => x !== e)] : doResumo;
    return lista.filter(x => !ocultasSet.has(x));
  };

  // Fotos da abertura: primeiro as "Fotos de capa" do projeto, completadas
  // pela primeira capa de cada capítulo (o mosaico pede 5, a tela cheia até 6).
  // Álbum família/privado não mostra foto na abertura.
  const doProjeto = (Array.isArray(event.photos) ? event.photos : []).map(idDaCapa).filter(Boolean);
  const dosCaps = caps.map(c => capasDe(c.id)[0]).filter(Boolean);
  const heroi = restrito ? [] : [...new Set([...doProjeto, ...dosCaps])].slice(0, 6);

  // Números: só quando todos os capítulos já têm resumo (senão, menores que o real).
  const todos = caps.length > 0 && caps.every(c => resumo[c.id]);
  /** @type {Map<string, number>} */
  const porAutor = new Map();
  if (todos) for (const c of caps) for (const [nome, n] of Object.entries(resumo[c.id].a || {})) porAutor.set(nome, (porAutor.get(nome) || 0) + n);
  const autores = todos && porAutor.size ? [...porAutor].sort((a, b) => b[1] - a[1]) : [];
  // Só os eventos (v3.7.2, pedido do dono): contagem de fotos e de fotógrafos
  // na abertura soava como relatório.
  // Os de só aprovados contam: a linha do tempo mostra e conta os dois juntos.
  const nEventos = caps.length ? caps.length + fechados.length : 0;
  const meta = nEventos ? `${nEventos} ${nEventos === 1 ? 'evento' : 'eventos'}` : '';

  const texto = String(event.galeriaAbertura || '').trim();
  const intro = texto.split(/\n\s*\n/).map(t => t.trim()).filter(Boolean)
    .map(t => `<p>${t.split('\n').map(l => escape(l.trim())).join('<br>')}</p>`).join('');
  const recado = String(event.galeriaRecado || '').trim();

  const pasta = restrito || soAprovados ? null : pastaDoDrive(event.driveUrl);
  const urlPasta = pasta ? `https://drive.google.com/drive/folders/${pasta.id}${pasta.resourceKey ? `?resourcekey=${pasta.resourceKey}` : ''}` : '';
  // A página de envio só vale onde o diálogo valeria (pasta de envio e
  // capítulos): quem decide se o envio está LIGADO é o Worker, que só passa
  // `envioSite` quando os segredos do Google existem (`albumRecebeEnvio`).
  const paginaDeEnvio = p.envioSite && urlPasta && caps.length > 0 ? p.envioSite : '';
  const botoes = `<div class="al-btns">${[
    // A busca pelo rosto é o caminho principal (v3.7.5, pedido do dono): vem
    // primeiro e em destaque. Ela só aparece com o script ligado; até lá (ou
    // sem ela), "Ver todas as fotos" é o principal — ver .al-ver no CSS.
    p.botaoRosto ? `<button type="button" class="al-btn al-b1 al-rosto" id="rs-abrir" hidden>${ICONE_ROSTO}Achar minhas fotos pelo rosto</button>` : '',
    caps.length ? '<a class="al-btn al-b1 al-ver" href="#eventos">Ver todas as fotos</a>' : '',
    // "Mandar suas fotos" em destaque (v3.8.7, pedido do dono): botão, ao
    // lado do principal.
    // Com o envio pelo site ligado (v4.0.0), o botão leva à página de envio, na
    // mesma aba: é o próprio álbum, e a pasta do Drive vira o plano B de lá.
    // O `data-acao` some de propósito — é ele que o diálogo antigo procura.
    paginaDeEnvio
      ? `<a class="al-btn al-b2 al-mandar" href="${escape(paginaDeEnvio)}">${ICONE_ENVIAR}Mandar suas fotos</a>`
      : urlPasta ? `<a class="al-btn al-b2 al-mandar" href="${escape(urlPasta)}" target="_blank" rel="nofollow noopener" data-acao="mandar-fotos">${ICONE_ENVIAR}Mandar suas fotos</a>` : '',
  ].join('')}</div>`;
  // A abertura mais limpa (v3.8.7, pedido do dono: "muitos botões"): um botão
  // principal; o resto vira uma linha de links discretos. Desde 02/12/2026
  // (pedido do dono) sem "Ver os eventos" (é só rolar) e sem "Não quero
  // aparecer na busca", que mora só dentro da janela da busca pelo rosto.
  const fechado = restrito || soAprovados;
  const links = [
    pai ? `<a class="al-link" href="${baseDoPai || '/'}">Voltar ao álbum</a>` : '',
    fechado || caps.length < 2 ? '' : `<a class="al-link" href="${base}/numeros">Turma em números</a>`,
    fechado ? '' : `<a class="al-link" href="${base}/ajuda">Dúvidas?</a>`,
    fechado ? '' : `<span class="al-aviso" id="av" data-slug="${escape(slug)}" hidden><button type="button" class="al-link al-aviso-btn" id="av-btn" aria-pressed="false">${ICONE_SINO}<span id="av-txt">Avisar quando chegar foto nova</span></button></span>`,
  ].filter(Boolean).join('');
  const linhaLinks = links ? `<nav class="al-links" aria-label="Mais opções">${links}</nav>${fechado ? '' : '<p class="al-aviso-msg" id="av-msg" role="status"></p>'}` : '';
  // O selo acima do título: o do domínio do álbum ("Turma 2026 · Colégio Santa
  // Cruz"), o mesmo da página "em breve"; senão, o ano do projeto. A festa
  // (filha do álbum) usa o selo do pai.
  const doDominio = Object.values(DOMINIOS_DE_ALBUM).find(a => a.slug === (pai || slug));
  // Pasta trancada para leitura, com só as pastas de envio abertas (o caso do
  // álbum da turma): as de crédito que começam com "!" (v3.4). Com elas, o
  // botão abre o diálogo que leva à pasta certa de cada evento; sem JS, o link
  // continua indo para a pasta do álbum. O crédito `outros` é o jeito antigo.
  const temEnvio = !!urlPasta && caps.length > 0 && !!event.galeriaCapitulos && chavesDeEnvio(event.galeriaCreditos).size > 0;
  const temOutros = !temEnvio && !!urlPasta && parseCreditos(event.galeriaCreditos).has('outros');
  // Com pasta de envio, a janela de "Mandar suas fotos" explica tudo (v3.8.7:
  // a dica saiu da abertura). Só o jeito antigo (pasta `outros`) ainda precisa dela.
  const dicaEnvio = temOutros ? '<p class="al-dica">Para mandar fotos: abra o evento e a pasta <b>outros</b>.</p>' : '';
  const envio = temEnvio && !paginaDeEnvio ? envioHTML(slug, urlPasta) : '';
  const kicker = doDominio ? doDominio.linha : (event.date ? String(event.date).slice(0, 4) : '');
  // O texto de abertura vem ANTES dos botões, em todo estilo (v3.8.2, pedido
  // do dono: a turma tem de ler antes de sair clicando).
  // A busca nas fotos fica junto dos botões (v3.8.2, pedido do dono): o
  // campo vai para a abertura; os resultados, para o corpo da página.
  const corteBusca = (p.buscaFotos || '').indexOf('<section class="rs-res" id="bf-res"');
  const buscaTopo = p.buscaFotos && corteBusca > 0 ? p.buscaFotos.slice(0, corteBusca) : (p.buscaFotos || '');
  const buscaRes = p.buscaFotos && corteBusca > 0 ? p.buscaFotos.slice(corteBusca) : '';
  // Aviso de fotos novas no celular (v3.8.4): o script mostra o botão quando
  // o navegador sabe receber aviso (no iPhone, só com o site na Tela de Início).
  // A retrospectiva da turma (src/ui/retro.js): o anel fica ao lado do título.
  const capaDoAnel = heroi[0] || dosCaps[0] || '';
  const comAnel = !fechado && !!capaDoAnel && dosCaps.length >= RETRO_MIN_EVENTOS && !!assina(capaDoAnel);
  const h1 = `<h1 class="al-tit">${escape(titulo)}</h1>`;
  const cabecalho = () => `${kicker ? `<span class="al-kick">${escape(kicker)}</span>` : ''}${comAnel ? `<div class="al-tit-linha">${h1}${anelHTML(urlFoto(capaDoAnel, 320, assina))}</div>` : h1}${intro ? `<div class="al-intro">${intro}</div>` : ''}${meta ? `<p class="al-meta">${escape(meta)}</p>` : ''}${p.acessoComo ? `<p class="al-meta al-entrou">Você entrou como <b>${escape(p.acessoComo)}</b></p>` : ''}${botoes}${linhaLinks}${dicaEnvio}`;

  /** @type {string} */
  let primeiraTela;
  /** @type {string} */
  let cssEstilo;
  if (estilo === 'tela-cheia') {
    const n = heroi.length;
    // Só a 1ª foto (a do LCP) sai com endereço: as outras são baixadas por
    // SCRIPT_TROCA, uma de cada vez, quando a vez delas chega. Empilhadas com
    // `src`, as seis vinham juntas (1,8 MB no celular), mesmo para quem rolava
    // a página logo. Sem script, fica a 1ª.
    const slide = (/** @type {string} */ id, /** @type {number} */ i) => {
      const fonte = fonteLh3(id, [960, 1600, 2400], '100vw', assina);
      return `<img ${i ? fonte.replace(/^src=/, 'data-src=').replace(' srcset=', ' data-srcset=') : `${fonte} class="on"`} alt="" decoding="async" fetchpriority="${i ? 'low' : 'high'}" referrerpolicy="no-referrer">`;
    };
    primeiraTela = `<header class="al-hero${n ? '' : ' al-sem-foto'}">${n ? `<div class="al-slides" aria-hidden="true">${heroi.map(slide).join('')}</div>` : ''}
    <div class="al-hero-txt">${cabecalho()}</div><a class="al-desce" href="#sobre" aria-label="Rolar para baixo">⌄</a></header>`;
    cssEstilo = cssTelaCheia(n);
  } else if (estilo === 'mosaico') {
    const m = heroi.slice(0, 5);
    primeiraTela = `<header class="al-mos-h">${m.length >= 3 ? `<div class="al-mos" aria-hidden="true">${m.map((id, i) => `<img ${i === 0 ? fonteLh3(id, [640, 960, 1200, 1600], '(max-width:700px) 100vw, 60vw', assina) : fonteLh3(id, [320, 480, 640], '(max-width:700px) 50vw, 25vw', assina)} alt="" decoding="async"${i === 0 ? ' fetchpriority="high"' : ''} referrerpolicy="no-referrer">`).join('')}</div>` : ''}
    <div class="al-mos-txt${m.length >= 3 ? '' : ' al-sem-foto'}">${cabecalho()}</div></header>`;
    cssEstilo = CSS_MOSAICO;
  } else if (estilo === 'recordacao') {
    // Polaroids: um evento em cada, com o nome escrito embaixo.
    const pol = restrito ? [] : caps.map(c => ({ nome: c.nome, id: capasDe(c.id)[1] || capasDe(c.id)[0] })).filter(x => x.id).slice(0, 5);
    primeiraTela = `<header class="al-papel">${pol.length >= 2 ? `<div class="al-mesa" aria-hidden="true">${pol.map((x, i) => `<div class="al-pol al-p${i + 1}"><img ${fonteLh3(x.id, [320, 480, 640], '(max-width:700px) 45vw, 240px', assina)} alt="" decoding="async" referrerpolicy="no-referrer"><span>${escape(x.nome)}</span></div>`).join('')}</div>` : ''}
    <div class="al-pol-txt">${cabecalho()}</div></header>`;
    cssEstilo = CSS_RECORDACAO;
  } else {
    primeiraTela = `<header class="al-linha-h">${cabecalho()}</header>`;
    cssEstilo = CSS_LINHA;
  }

  // A linha do tempo: os cartões levam `ix-card`, `data-cap`, `data-cr` e
  // `.ix-sub` — é o que o script das "N novas" e o indexador da busca pelo
  // rosto procuram (o indexador lê os links /galeria/<slug>/<cap>).
  const grande = estilo === 'linha';
  const itens = caps.map(c => {
    const r = resumo[c.id];
    const cs = capasDe(c.id);
    const periodo = r ? r.rotulo || rotuloDoPeriodo(r.p) : '';
    const n = r ? r.n : 0;
    const sub = r ? (n === 1 ? '1 foto' : `${n.toLocaleString('pt-BR')} fotos`) : 'Ver fotos';
    const cr = r && r.cr && r.cr.length ? ` data-cr="${r.cr.join(',')}"` : '';
    const img = (/** @type {string} */ id, /** @type {number} */ w) => `<img ${fonteLh3(id, w > 600 ? [400, 640, 900, 1200] : [320, 480, 640], w > 600 ? '(max-width:700px) 92vw, 640px' : '(max-width:700px) 46vw, 320px', assina)} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
    const fotosHtml = grande
      ? `<span class="al-fx">${cs[0] ? img(cs[0], 900) : '<span class="al-vazio"></span>'}${cs[1] ? img(cs[1], 500) : ''}</span>`
      : (cs[0] ? img(cs[0], 800) : '<span class="al-vazio"></span>');
    return `<li>${periodo ? `<span class="al-mes">${escape(periodo)}</span>` : ''}<a class="ix-card al-card" href="${escape(`${base}/${c.slug}`)}" data-cap="${escape(c.slug)}"${cr}>${fotosHtml}<span class="al-nm"><b>${escape(c.nome)}</b><span class="ix-sub">${escape(sub)}</span></span></a></li>`;
  });
  // Os eventos só para a turma (v6.3.0) entram na linha pela data, do fim para
  // o começo (a posição de cada um é contada na linha sem os outros).
  for (const f of [...fechados].map(f => ({ f, i: posicaoDoFechado(caps, resumo, f.data) })).sort((a, b) => b.i - a.i)) {
    const mes = mesDoFechado(f.f.data);
    const periodo = mes ? rotuloDoPeriodo([mes, mes]) : '';
    itens.splice(f.i, 0, `<li>${periodo ? `<span class="al-mes">${escape(periodo)}</span>` : ''}${cartaoFechadoHTML(f.f, false)}</li>`);
  }
  const haUmAno = restrito || soAprovados ? '' : haUmAnoHTML(caps, resumo, capasDe, base, assina, p.hoje || hojeEmSaoPaulo());
  // Muitos eventos (v3.8.2): a linha do tempo vira uma grade compacta,
  // separada por ano, com atalhos para cada ano. Poucos: o desenho do estilo.
  const compacta = caps.length > EVENTOS_COMPACTOS;
  const linha = compacta ? gradeDeEventos(caps, resumo, capasDe, base, assina, fechados) : itens.length
    ? `<section class="al-sec" id="eventos" aria-labelledby="al-eventos-t"><span class="al-kick">Linha do tempo</span><h2 id="al-eventos-t">${grande ? 'Evento por evento' : 'A nossa história, evento por evento'}</h2><ol class="${grande ? 'al-big' : 'al-tl'}">${itens.join('')}</ol></section>`
    : '<p class="al-sec al-vazio-msg" id="eventos">As fotos estão chegando. Volte em breve.</p>';

  // Só os nomes, na ordem de quem tem mais fotos (v3.7.6, pedido do dono: a
  // contagem por pessoa soava como relatório).
  const quem = autores.length
    ? `<section class="al-sec" aria-labelledby="al-quem-t"><span class="al-kick">Quem fotografou</span><h2 id="al-quem-t">As fotos são de</h2><div class="al-cred">${autores.slice(0, 8).map(([nome]) => `<div><span>${escape(nome)}</span></div>`).join('')}</div></section>`
    : '';

  // "Apoie o projeto" (Pix estático): só com chave, nome e cidade no painel, e
  // só em álbum público. O QR e o "copia e cola" levam o mesmo código.
  const pix = fechado ? '' : brCodePix({ chave: event.pixChave, nome: event.pixNome, cidade: event.pixCidade });
  const apoio = pix ? apoioHTML(pix, String(event.pixNome || '').trim(), p.contas === true) : '';

  const restritoCartao = restrito || soAprovados;
  const capaOg = heroi[0] || dosCaps[0] || '';
  // Álbum com domínio próprio: o cartão de link especial (sem foto de ninguém).
  const ogImage = doDominio && !restritoCartao
    ? { url: `${origem}/og-entrenos.jpg`, width: 1200, height: 630 }
    : cartaoPeloSite(restritoCartao ? '' : event.thumbnailUrl || (capaOg ? urlLh3(capaOg, 1200) : ''), assina, origem);
  const descricao = restritoCartao
    ? previewDescription([], `Galeria de fotos de ${titulo}.`)
    : previewDescription([meta], texto.split('\n')[0].slice(0, 160) || `Galeria de fotos de ${titulo}.`);
  const marca = marcaDoAlbum(slug);
  // Com domínio próprio, a aba diz só o nome do álbum (o fotos é a base, v3.7.1).
  const tituloPagina = marca ? titulo : `${titulo} — fotos`;
  // O endereço principal: a raiz do domínio próprio, quando há (v3.7.1).
  const canonico = enderecoDoAlbum(slug);
  // O nome do site no Google ("Entre Nós", e não o endereço) sai do WebSite da
  // raiz do domínio. Só com domínio próprio e com a página aberta à busca.
  const ldSite = marca && indexavel
    ? { '@context': 'https://schema.org', '@type': 'WebSite', name: marca.nome, alternateName: [titulo, new URL(canonico).hostname], url: canonico, inLanguage: 'pt-BR' }
    : null;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="robots" content="${indexavel ? 'index,follow,max-image-preview:large' : 'noindex,nofollow'}">
  <meta name="theme-color" content="${P.bg}">
  <meta name="color-scheme" content="dark">
  <link rel="icon" type="image/svg+xml" href="${marca ? marca.icone : '/icon.svg'}">
  <link rel="apple-touch-icon" href="${marca ? marca.apple : '/apple-touch-icon.png'}">
  ${marca ? '<link rel="manifest" href="/manifest-album.json"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="' + escape(titulo) + '">' : ''}
  <title>${escape(tituloPagina)}${!marca && projetoDoAutorPadrao(event.galeriaCreditos) ? ` · ${AUTOR_PADRAO}` : ''}</title>
  <link rel="canonical" href="${escape(canonico)}">
  ${socialMetaHTML({ title: titulo, description: descricao, url: canonico, image: ogImage.url, imageAlt: `Fotos de ${titulo}`, imageWidth: ogImage.width, imageHeight: ogImage.height , ...(marca ? { siteName: marca.siteName } : {}) })}
  ${ldSite ? `<script type="application/ld+json" nonce="${p.nonce || ''}">${jsonParaScript(ldSite)}</script>` : ''}
  ${photoPreconnectHTML()}
  <style>
    ${fontFaceAlbumCSS()}
    ${CSS_BASE}
    ${RETRO_CSS}
    ${cssEstilo}
    ${ROSTO_CSS}
    ${p.rostoDialog ? ROSTO_FOLHA_CSS : ''}
    ${p.buscaFotos ? BUSCA_CSS : ''}
    ${HONEYPOT_CSS}
  </style>
  ${navegacaoFluidaHTML(p.nonce || '')}
</head>
<body class="al al-${estilo}">
  ${p.barraDono}
  ${primeiraTela}
  ${p.avisoTrunc}
  <main id="g-main">
    <span id="sobre"></span>
    ${p.rostoDialog}
    ${buscaTopo ? `<section class="al-sec al-procurar" aria-label="Procurar nas fotos">${buscaTopo}</section>` : ''}
    ${buscaRes ? `<section class="al-sec al-busca" aria-label="Resultado da busca nas fotos">${buscaRes}</section>` : ''}
    ${haUmAno}
    ${envio}
    ${linha}
    ${quem}
    ${apoio}
  </main>
  <footer class="al-fim">
    ${recado ? `<p class="al-recado">${recado.split('\n').map(l => escape(l.trim())).join('<br>')}</p>` : ''}
    ${marca ? `<div class="aj-rodape">${botaoDeAjudaHTML(pai ? baseDoPai : base)}</div>` : ''}
    <span class="al-kick">${escape(titulo)}</span>
    ${marca && marca.aviso ? `<p class="al-aviso">${escape(marca.aviso)}</p>` : ''}
    <div class="al-legal">${footerLegalLinksHTML(marca ? 'https://fotos.lucafchala.com' : '')}</div>
  </footer>
  ${!fechado && (comAnel || p.botaoRosto) ? retroHTML({ titulo: marca ? marca.nome : titulo, selo: kicker, endereco: canonico.replace('https://', '').replace(/\/$/, '') }, p.nonce || '') : ''}
  ${p.scripts}
  ${estilo === 'tela-cheia' && heroi.length > 1 ? `<script nonce="${p.nonce || ''}">${SCRIPT_TROCA}</script>` : ''}
  ${apoio ? `<script nonce="${p.nonce || ''}">${SCRIPT_PIX}</script>` : ''}
  ${envio ? `<script nonce="${p.nonce || ''}">${SCRIPT_ENVIO}</script>` : ''}
  ${paginaDeEnvio ? `<script nonce="${p.nonce || ''}">${SCRIPT_ENVIO_PAGINA}</script>` : ''}
</body>
</html>`;
}

/** O QR de um texto, em SVG (escuro sobre branco, com a margem de 4 módulos). @param {string} texto */
function qrSVG(texto) {
  let q;
  try { q = qrLinhas(texto); } catch { return ''; }
  const m = 4;
  const lado = q.n + 2 * m;
  let d = '';
  q.linhas.forEach((linha, y) => {
    // Um retângulo por sequência de módulos escuros na linha: SVG bem menor.
    for (let x = 0; x < linha.length;) {
      if (linha[x] !== '1') { x++; continue; }
      let f = x;
      while (f < linha.length && linha[f] === '1') f++;
      d += `M${x + m} ${y + m}h${f - x}v1h${x - f}z`;
      x = f;
    }
  });
  return `<svg class="al-pix-qr" viewBox="0 0 ${lado} ${lado}" role="img" aria-label="QR code do Pix" shape-rendering="crispEdges"><rect width="${lado}" height="${lado}" fill="#fff"/><path d="${d}" fill="#141a33"/></svg>`;
}

/** A seção "Apoie o projeto". @param {string} pix o código copia e cola @param {string} nome o recebedor @param {boolean} contas a prestação de contas está publicada */
function apoioHTML(pix, nome, contas) {
  // id="apoiar": o link direto álbum#apoiar (6.2.0) rola até aqui.
  return `<section class="al-sec al-apoio" id="apoiar" aria-labelledby="al-apoio-t">
      <span class="al-kick">Apoie o projeto</span>
      <h2 id="al-apoio-t">Gostou do álbum?</h2>
      <div class="al-pix">
        ${qrSVG(pix)}
        <div class="al-pix-txt">
          <p>O álbum é gratuito e sem anúncios. Se quiser ajudar com o domínio, o servidor, a busca pelo rosto e as ferramentas usadas para fazer o site, qualquer valor é bem-vindo, pelo Pix.</p>${contas ? '\n          <p><a href="/contas">Veja quanto entrou e em que foi gasto</a></p>' : ''}
          <label class="al-pix-rot" for="al-pix-cod">Pix copia e cola</label>
          <textarea id="al-pix-cod" class="al-pix-cod" rows="4" readonly>${escape(pix)}</textarea>
          <button type="button" class="al-btn al-b1" id="al-pix-copiar" hidden>Copiar código Pix</button>
          <p class="al-pix-nota" id="al-pix-ok" role="status"></p>
          <p class="al-pix-nota">${nome ? `Vai direto para ${escape(nome)}. ` : ''}O site não registra quem doou.</p>
        </div>
      </div>
    </section>`;
}

/**
 * A troca de fotos da tela cheia: a cada 6 s entra a próxima, se já chegou; só
 * então a seguinte começa a baixar. Fora da tela ou com a aba escondida, para:
 * quem rolou a página não paga pelas fotos que não vai ver. Com movimento
 * reduzido ou economia de dados ligados, fica a 1ª.
 */
export const SCRIPT_TROCA = `(function () {
  var c = document.querySelector('.al-slides'), f = c ? c.querySelectorAll('img') : [], rede = navigator.connection;
  if (f.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches || (rede && rede.saveData)) return;
  var atual = 0, vez = 1;
  function busca() {
    var m = f[vez], s = m.getAttribute('data-src');
    if (!s) return;
    m.srcset = m.getAttribute('data-srcset') || '';
    m.src = s;
    m.removeAttribute('data-src');
    m.removeAttribute('data-srcset');
  }
  function passo() {
    if (document.hidden || c.getBoundingClientRect().bottom <= 0) return;
    var m = f[vez];
    if (!m.complete) return;
    if (m.naturalWidth && vez !== atual) {
      f[atual].classList.remove('on');
      m.classList.add('on');
      atual = vez;
    }
    vez = (vez + 1) % f.length;
    busca();
  }
  function comeca() { busca(); setInterval(passo, 6000); }
  if (document.readyState === 'complete') comeca(); else addEventListener('load', comeca);
})();`;

// O botão "Copiar" (sem JS, o código continua no campo para copiar à mão).
// Fora de crase, dollar-chave e barra invertida: JS dentro de template literal.
const SCRIPT_PIX = `(function () {
  var b = document.getElementById('al-pix-copiar');
  var t = document.getElementById('al-pix-cod');
  var ok = document.getElementById('al-pix-ok');
  if (!b || !t || !navigator.clipboard) return;
  b.hidden = false;
  b.addEventListener('click', function () {
    navigator.clipboard.writeText(t.value).then(function () {
      ok.textContent = 'Código copiado. Abra o app do banco, escolha Pix copia e cola e cole.';
      b.textContent = 'Copiado';
      setTimeout(function () { b.textContent = 'Copiar código Pix'; }, 3000);
    }, function () { t.select(); ok.textContent = 'Selecione o código e copie.'; });
  });
  t.addEventListener('focus', function () { t.select(); });
})();`;

/**
 * O diálogo "Mandar suas fotos" (v3.4): o script mostra os eventos (e o ano ou
 * a banda, quando há mais de uma pasta no evento) e leva à pasta de envio
 * certa no Drive. Usa o visual do diálogo da busca pelo rosto (`.rs`).
 * @param {string} slug
 * @param {string} urlPasta a pasta do álbum (o caminho de volta)
 */
function envioHTML(slug, urlPasta) {
  return `<dialog class="rs al-env" id="al-env" aria-labelledby="al-env-t" data-slug="${escape(slug)}">
      <p class="rs-t" id="al-env-t">Mandar suas fotos</p>
      <p class="al-env-como">As fotos vão para a pasta do evento no Google Drive. Lá, entre com sua conta Google, toque em <b>+</b> (ou <b>Novo</b>) e escolha <b>Fazer upload</b>.</p>
      <p class="al-env-msg" id="al-env-msg" role="status"></p>
      <ul class="al-env-lista" id="al-env-lista"></ul>
      <p class="al-env-raiz">Não achou o evento? <a href="${escape(urlPasta)}" target="_blank" rel="nofollow noopener">Abrir a pasta do álbum</a></p>
      <div class="rs-acoes"><button type="button" class="rs-btn" id="al-env-voltar" hidden>Voltar</button><button type="button" class="rs-btn" data-env="fechar">Fechar</button></div>
    </dialog>`;
}

// O script do diálogo. Sem JS (ou sem <dialog>), o botão segue como link para a
// pasta do álbum. Os eventos saem em ordem alfabética, e as pastas de dentro
// de um evento (ano, banda, viagem) também, com "Fotos gerais do evento"
// primeiro (6.1.15, pedido do dono; antes era a ordem da linha do tempo da
// página). Tudo por textContent: nome de pasta do Drive nunca vira HTML.
// Fora de crase, dollar-chave e barra invertida: JS dentro de template literal.
export const SCRIPT_ENVIO = `(function () {
  var a = document.querySelector('[data-acao="mandar-fotos"]');
  var d = document.getElementById('al-env');
  if (!a || !d || typeof d.showModal !== 'function' || !window.fetch) return;
  var lista = document.getElementById('al-env-lista');
  var tit = document.getElementById('al-env-t');
  var msg = document.getElementById('al-env-msg');
  var voltar = document.getElementById('al-env-voltar');
  var slug = d.getAttribute('data-slug') || '';
  var pastas = null;
  var carregando = false;
  // Lista vazia não é falha (o servidor responde 503 quando o Drive falha): os
  // créditos marcam uma pasta de envio, mas nenhuma está dentro de um evento.
  // Aí o botão volta a ser o que é sem JS: o link para a pasta do álbum.
  var vazia = false;
  var raiz = d.querySelector('.al-env-raiz');
  // Ordem alfabética como uma pessoa lê: sem diferença de maiúscula e acento
  // ("Ábaco" junto de "Abacate"), e número como número ("Dia 2" antes de "Dia 10").
  function compara(x, y) { return String(x).localeCompare(String(y), 'pt-BR', { sensitivity: 'base', numeric: true }); }
  // Links diretos (6.2.0, pedido do dono: um link para mandar à turma): o
  // álbum com #enviar no fim do endereço já abre esta janela; #enviar/<evento>
  // abre direto no evento (o nome do endereço da página dele, como em
  // #enviar/festa-junina, ou o próprio nome); #enviar/<evento>/<pasta>, numa
  // pasta de dentro (ano, banda, viagem: #enviar/estudos-do-meio/xingu). Sem
  // diferença de maiúscula, acento, hífen ou espaço. Evento que não existe (ou
  // sem pasta de envio): a lista inteira.
  var alvo = null;
  function semHifen(s) { return String(s || '').split('-').join(' ').split('_').join(' ').split(' ').filter(Boolean).join(' '); }
  function igual(x, y) { return compara(semHifen(x), semHifen(y)) === 0; }
  function doEndereco() {
    var l = window.location;
    var h = l && typeof l.hash === 'string' ? l.hash : '';
    if (h !== '#enviar' && h.indexOf('#enviar/') !== 0) return null;
    var partes = h.slice(8).split('/').map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } }).filter(Boolean);
    return { cap: partes[0] || '', sub: partes[1] || '' };
  }
  function limpa() { while (lista.firstChild) lista.removeChild(lista.firstChild); }
  function opcao(el, texto, sub) {
    el.className = 'al-env-op';
    var s = document.createElement('span');
    var b = document.createElement('b');
    b.textContent = texto;
    s.appendChild(b);
    if (sub) { var m = document.createElement('small'); m.textContent = sub; s.appendChild(m); }
    el.appendChild(s);
    var li = document.createElement('li');
    li.appendChild(el);
    lista.appendChild(li);
  }
  function link(texto, url, sub) {
    if (!/^https:[/][/]drive[.]google[.]com[/]/.test(url)) return;
    var x = document.createElement('a');
    x.href = url;
    x.target = '_blank';
    x.rel = 'nofollow noopener';
    opcao(x, texto, sub);
  }
  function botao(texto, sub, fn) {
    var x = document.createElement('button');
    x.type = 'button';
    x.addEventListener('click', fn);
    opcao(x, texto, sub);
  }
  function eventos() {
    limpa();
    voltar.hidden = true;
    if (raiz) raiz.hidden = false;
    msg.textContent = '';
    tit.textContent = 'Para qual evento?';
    var ordem = [];
    var grupos = {};
    pastas.forEach(function (p) {
      if (!grupos[p.cap]) { grupos[p.cap] = []; ordem.push(p.cap); }
      grupos[p.cap].push(p);
    });
    ordem.sort(function (x, y) { return compara(grupos[x][0].evento, grupos[y][0].evento); });
    ordem.forEach(function (cap) {
      var g = grupos[cap];
      if (g.length === 1) link(g[0].evento, g[0].url, g[0].rotulo);
      else botao(g[0].evento, g.length + ' pastas: escolha qual', function () { subpastas(g); });
    });
  }
  // so: a pasta que o link direto pediu (#enviar/<evento>/<pasta>); sem ela,
  // todas as do evento.
  function subpastas(g, so) {
    limpa();
    voltar.hidden = false;
    if (raiz) raiz.hidden = false;
    msg.textContent = '';
    tit.textContent = g[0].evento;
    // Sem rótulo (a pasta direto no evento) vem primeiro: '' antes de tudo.
    (so ? [so] : g.slice().sort(function (p, q) { return compara(p.rotulo || '', q.rotulo || ''); }))
      .forEach(function (p) { link(p.rotulo || (g.length === 1 ? 'Abrir a pasta do evento' : 'Fotos gerais do evento'), p.url, ''); });
    var primeiro = lista.querySelector('a');
    if (primeiro) primeiro.focus();
  }
  // O que mostrar com a lista na mão: o evento do link direto, ou todos.
  function mostra() {
    var achou = alvo && alvo.cap ? pastas.filter(function (p) { return igual(p.cap, alvo.cap) || igual(p.evento, alvo.cap); })[0] : null;
    if (!achou) { eventos(); return; }
    var g = pastas.filter(function (p) { return p.cap === achou.cap; });
    var so = alvo.sub ? g.filter(function (p) { return igual(p.rotulo, alvo.sub); })[0] : null;
    subpastas(g, so || null);
  }
  function pastaDoAlbum(sub) {
    if (raiz) raiz.hidden = true;
    link('Abrir a pasta do álbum', a.href, sub);
  }
  function semPastas() {
    limpa();
    voltar.hidden = true;
    tit.textContent = 'Mandar suas fotos';
    msg.textContent = '';
    pastaDoAlbum('As fotos vão para a pasta do álbum no Google Drive');
  }
  function falhou() {
    limpa();
    tit.textContent = 'Mandar suas fotos';
    msg.textContent = 'Não consegui carregar a lista de eventos agora. Dá para mandar direto pela pasta do álbum.';
    pastaDoAlbum('');
    botao('Tentar de novo', '', function () {
      limpa();
      msg.textContent = 'Carregando os eventos…';
      carrega();
    });
  }
  // A lista começa a vir assim que a página abre (v3.7.2): quando a pessoa
  // toca no botão, ela já chegou. Falhou antes do toque: o toque tenta de novo.
  var errou = false;
  function carrega() {
    if (pastas || carregando) return;
    carregando = true;
    errou = false;
    fetch('/api/galeria/envio?slug=' + encodeURIComponent(slug), { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) {
        carregando = false;
        if (!j || !Array.isArray(j.pastas)) { errou = true; if (d.open) falhou(); return; }
        if (!j.pastas.length) { vazia = true; if (d.open) semPastas(); return; }
        pastas = j.pastas;
        if (d.open) mostra();
      })
      .catch(function () { carregando = false; errou = true; if (d.open) falhou(); });
  }
  function abre() {
    if (!d.open) d.showModal();
    if (pastas) { mostra(); return; }
    if (vazia) { semPastas(); return; }
    limpa();
    voltar.hidden = true;
    tit.textContent = 'Mandar suas fotos';
    msg.textContent = 'Carregando os eventos…';
    carrega();
  }
  a.addEventListener('click', function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || vazia) return;
    e.preventDefault();
    alvo = null;
    abre();
  });
  a.addEventListener('pointerenter', carrega);
  a.addEventListener('focus', carrega);
  if ('requestIdleCallback' in window) window.requestIdleCallback(carrega, { timeout: 2500 });
  else setTimeout(carrega, 1200);
  voltar.addEventListener('click', eventos);
  d.querySelector('[data-env="fechar"]').addEventListener('click', function () { d.close(); });
  function peloEndereco() {
    var x = doEndereco();
    if (!x) return;
    alvo = x;
    abre();
  }
  // Fechou: o endereço volta a ser o do álbum (recarregar não reabre, e o
  // mesmo link tocado de novo abre outra vez).
  d.addEventListener('close', function () {
    if (!doEndereco()) return;
    try { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search); } catch (e) { /* sem histórico */ }
  });
  if (typeof window.addEventListener === 'function') window.addEventListener('hashchange', peloEndereco);
  peloEndereco();
})();`;

// Com o envio pelo site ligado, o botão "Mandar suas fotos" é um link para a
// página de envio (não há diálogo): o link direto #enviar (6.2.0) vai para lá.
// Fora de crase, dollar-chave e barra invertida: JS dentro de template literal.
export const SCRIPT_ENVIO_PAGINA = `(function () {
  var a = document.querySelector('a.al-mandar');
  function vai() {
    var h = location.hash;
    if (a && (h === '#enviar' || h.indexOf('#enviar/') === 0)) location.replace(a.href);
  }
  window.addEventListener('hashchange', vai);
  vai();
})();`;

// Paleta fixa (escura) da apresentação: as fotos dão a cor. O amarelo e o azul
// são os do Colégio Santa Cruz (as cores `yellow` #F9DE4B e `blue` #243580 do
// site da escola); o azul entra pouco: a faixa do recado, o fim da linha do
// tempo e um brilho atrás do título. As variáveis da segunda linha são as que
// o CSS da busca pelo rosto (indice-comum.js) usa.
// As cores do álbum num lugar só: a página do álbum e as de ajuda (v3.9.0).
export const CORES_DO_ALBUM = `:root{--bg:${P.bg};--card:${P.card};--borda:${P.borda};--txt:${P.txt};--txt2:${P.txt2};--mudo:${P.mudo};--sol:${P.sol};--azul:${P.azul};--pad:clamp(16px,4vw,48px);
  --bg-page:var(--bg);--bg-card:var(--card);--border:var(--borda);--text:var(--txt);--text-2:var(--txt2);--text-muted:var(--mudo);--accent:var(--sol);--warn-text:#f0b46a;--esqueleto:${P.esqueleto};color-scheme:dark}`;
// Impressa ou salva em PDF, a página perde o fundo escuro e as letras claras saíam cinza.
// Só nas páginas de texto: na apresentação do álbum elas ficam por cima das fotos.
export const PAPEL_DO_ALBUM = `@media print{:root:root{--bg:#fff;--card:#fff;--borda:#bbb;--txt:#141414;--txt2:#333;--mudo:#555;--sol:#6b5500;color-scheme:light}}`;
const CSS_BASE = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
${CORES_DO_ALBUM}
html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--txt);font-family:'Open Sans',sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;min-height:100vh}
a{color:inherit;text-decoration:none}
::selection{background:var(--sol);color:#141a33}
:focus-visible{outline:2px solid var(--sol);outline-offset:3px}
.al-tit{font-family:'Open Sans',sans-serif;font-weight:600;letter-spacing:-.025em;line-height:1.08;overflow-wrap:anywhere;text-wrap:balance}
.al-kick{display:block;font-size:.9375rem;font-weight:600;line-height:1.4;color:var(--sol);text-wrap:balance}
.al-sec>.al-kick{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.al-meta{color:var(--mudo);font-size:.875rem;line-height:1.4;margin:.25rem 0 0}
.al-btns{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1.5rem}
@media (max-width:520px){.al-btns{flex-direction:column;align-items:stretch}.al-btns .al-btn{justify-content:center}}
.al-dica{margin-top:.75rem;font-size:.8125rem;color:var(--mudo)}.al-dica b{color:var(--txt2);font-weight:600}
.al-env-msg{min-height:1.2em;margin:.3rem 0}
.rs .al-env-lista{list-style:none;margin:.2rem 0 0;display:grid;gap:.5rem}
.al-env-op{display:flex;justify-content:space-between;align-items:center;gap:.75rem;width:100%;min-height:52px;padding:.5rem 1rem;border:1px solid var(--borda);border-radius:12px;background:var(--bg);color:var(--txt);font:inherit;text-align:left;cursor:pointer;transition:border-color .15s cubic-bezier(.22,1,.36,1)}
.al-env-op span{display:flex;flex-direction:column;gap:.125rem;min-width:0}
.al-env-op b{font-size:.9375rem;font-weight:600;overflow-wrap:anywhere}
.al-env-op small{font-size:.8125rem;color:var(--mudo)}
.al-env-op::after{content:'›';flex:none;color:var(--sol);font-size:1.4rem;line-height:1}
@media (hover:hover){.al-env-op:hover{border-color:var(--sol)}}
.rs .al-env-raiz{margin-top:1rem;font-size:.8125rem}.al-env-raiz a{color:var(--txt2);text-decoration:underline;text-underline-offset:3px}
.al-pol-txt .al-dica{text-align:center}
.al-btn{display:inline-flex;align-items:center;min-height:48px;padding:0 1.25rem;border-radius:999px;font:inherit;font-weight:600;font-size:.9375rem;border:1px solid transparent;cursor:pointer;transition:transform .15s cubic-bezier(.22,1,.36,1),background-color .15s cubic-bezier(.22,1,.36,1),border-color .15s cubic-bezier(.22,1,.36,1)}
.al-btn:active{transform:scale(.97)}
.al-b1{background:var(--sol);color:#141a33}
/* O display de cima vencia o atributo hidden: sem JavaScript, "Achar minhas
   fotos" e "Copiar código Pix" apareciam e não faziam nada. */
.al-btn[hidden]{display:none}
.al-rosto{gap:.5rem;justify-content:center}.al-rosto svg{width:1.125rem;height:1.125rem;flex:none}
.al-btns:has(#rs-abrir:not([hidden])) .al-ver{background:rgba(240,235,229,.08);color:var(--txt);border-color:rgba(240,235,229,.24)}
.al-b2{background:rgba(240,235,229,.06);color:var(--sol);border-color:var(--sol)}
@media (hover:hover){.al-b2:hover{background:var(--sol);color:#141a33}.al-b1:hover{filter:brightness(1.06)}}
.al-sec{display:block;position:relative;padding:3.5rem var(--pad) 0;max-width:72rem;margin:0 auto}
.al-sec h2{font-family:'Open Sans',sans-serif;font-weight:600;font-size:clamp(1.5rem,4vw,2.25rem);line-height:1.15;letter-spacing:-.02em;margin:0 0 1.5rem}
.al-sec h2::after{content:"";display:block;width:3rem;height:2px;margin-top:.75rem;background:var(--sol)}
.al-intro{max-width:40rem;font-size:clamp(1rem,2.2vw,1.125rem);line-height:1.65;color:var(--txt2)}
.al-intro p+p{margin-top:1rem}
.al-tit+.al-intro{margin:1rem 0 0}
.al-pol-txt .al-intro{margin-left:auto;margin-right:auto}
.al-procurar{padding-top:2.5rem}
.al-procurar~.al-sec{padding-top:2.5rem}
.al-procurar .bf{margin-top:0;max-width:34rem}
.al-procurar .bf-dica,.al-procurar .bf-sug{display:none}
.al .bf button{border-color:rgba(240,235,229,.24);background:rgba(240,235,229,.08);color:var(--txt)}
.al .bf input{border-color:rgba(240,235,229,.24)}
.al-mandar{gap:.5rem;justify-content:center}.al-mandar svg{width:1.125rem;height:1.125rem;flex:none}
.al-links{display:flex;flex-wrap:wrap;align-items:center;gap:0 1.25rem;margin-top:.5rem}
.al-pol-txt .al-links{justify-content:center}
.al-link{display:inline-flex;align-items:center;gap:.5rem;min-height:44px;padding:0;border:0;background:none;color:var(--txt2);font:inherit;font-size:.9rem;text-decoration:underline;text-decoration-color:var(--borda);text-underline-offset:4px;cursor:pointer}
@media (hover:hover){.al-link:hover{color:var(--sol);text-decoration-color:currentColor}}
.al-link svg{width:1.125rem;height:1.125rem;flex:none;color:var(--sol)}
/* O display da classe vence o atributo hidden: sem esta linha, o botão de
   avisos que o script esconde (navegador de app, Safari fora da Tela de
   Início) continuava na tela, sem fazer nada (verifica:celular, v3.11.0). */
.al-link[hidden]{display:none}
.al-aviso-btn[aria-pressed="true"]{color:var(--txt)}
.al-aviso-btn:disabled{opacity:.6;cursor:default}
.al-aviso-msg{font-size:.8125rem;color:var(--mudo);max-width:34rem;margin-top:.25rem}
.al-aviso-msg:empty{display:none}
/* Com a busca pelo rosto no botão principal, "Ver todas as fotos" sai: os eventos estão logo abaixo (02/12/2026). */
body:has(#rs-abrir:not([hidden])) .al-btns .al-ver{display:none}
.al-anos{display:flex;flex-wrap:wrap;gap:.5rem;margin:1rem 0 .5rem}
.al-anos a{display:inline-flex;align-items:center;min-height:44px;padding:0 1rem;border-radius:999px;border:1px solid var(--borda);color:var(--txt2);font-weight:600;font-size:.875rem;transition:border-color .15s cubic-bezier(.22,1,.36,1),color .15s cubic-bezier(.22,1,.36,1)}
@media (hover:hover){.al-anos a:hover{border-color:var(--sol);color:var(--sol)}}
.al-ano{font-family:'Open Sans',sans-serif;font-size:.9375rem;font-weight:600;color:var(--sol);margin:1.5rem 0 .75rem;scroll-margin-top:1rem}
.al-grade{list-style:none;display:grid;gap:.75rem;grid-template-columns:repeat(auto-fill,minmax(9.5rem,1fr))}
.al-card.al-mini{margin-top:0}
.al-ha-l{list-style:none;display:flex;gap:.75rem;margin:0 calc(-1*var(--pad));padding:0 var(--pad) .25rem;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scroll-padding:0 var(--pad)}
.al-ha-l li{flex:0 0 min(76vw,20rem);scroll-snap-align:start}
.al-ha-c{display:block;border-radius:14px;overflow:hidden;background:var(--card);border:1px solid var(--borda);color:inherit;text-decoration:none}
.al-ha-c img{display:block;width:100%;height:auto;aspect-ratio:3/2;object-fit:cover;background:var(--esqueleto)}
.al-ha-c .al-nm{flex-direction:column;gap:.125rem}
.al-ha-c .al-nm span{font-size:.8125rem;color:var(--mudo)}
.al-mini img,.al-mini .al-vazio{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;background:var(--esqueleto)}
.al-mini .al-nm{flex-direction:column;gap:.125rem;padding:.5rem .75rem .75rem}
/* Quatro linhas, não duas: com o texto ampliado ou mais espaçado o nome do evento perdia o fim. */
.al-mini .al-nm b{font-size:.9375rem;line-height:1.3;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.al-mini .al-nm .ix-sub{font-size:.75rem}
.al-vazio-msg{color:var(--mudo)}
.al-vazio{display:block;width:100%;aspect-ratio:16/9;background:#161616 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238c8c8c' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='5' width='18' height='14' rx='2'/%3E%3Ccircle cx='9' cy='11' r='1.5'/%3E%3Cpath d='m21 16-5-5-8 8'/%3E%3C/svg%3E") center/2rem no-repeat}
.al-sem-foto{padding-top:clamp(3rem,10vh,6rem)}
.al-tl{list-style:none;position:relative;display:grid;gap:1.25rem;grid-template-columns:1fr}
.al-tl::before{content:"";position:absolute;left:7px;top:6px;bottom:6px;width:2px;background:var(--azul)}
.al-tl>li{position:relative;padding-left:2rem}
.al-tl>li::before{content:"";position:absolute;left:0;top:.3rem;width:16px;height:16px;border-radius:50%;background:var(--bg);border:3px solid var(--sol)}
.al-mes{display:block;font-size:.8125rem;font-weight:600;color:var(--sol);min-height:1em}
.al-card{display:block;margin-top:.5rem;border-radius:14px;overflow:hidden;background:var(--card);border:1px solid var(--borda);transition:border-color .15s cubic-bezier(.22,1,.36,1)}
@media (hover:hover){.al-card:hover{border-color:rgba(240,235,229,.4)}}
.al-tl img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:var(--esqueleto)}
.al-nm{display:flex;justify-content:space-between;gap:1rem;align-items:baseline;padding:.75rem 1rem}
.al-nm b{font-family:'Open Sans',sans-serif;font-weight:600;font-size:1.125rem;overflow-wrap:anywhere}
.al-nm .ix-sub{font-size:.8125rem;color:var(--mudo);white-space:nowrap}
.al-cad{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/9;background:repeating-linear-gradient(135deg,rgba(240,235,229,.035) 0 12px,transparent 12px 24px),#161616;color:var(--mudo)}
.al-cad svg{width:2.5rem;height:2.5rem}
.al-mini .al-cad{aspect-ratio:4/3}.al-mini .al-cad svg{width:2rem;height:2rem}
.al-big .al-cad{border-radius:16px;max-width:46rem}
.al-cad-sub{font-size:.8125rem;color:var(--mudo);white-space:nowrap}
.al-mini .al-nm .al-cad-sub{font-size:.75rem}
.ix-novas{display:inline-block;margin-left:.5rem;padding:.0625rem .5rem;border:1px solid ${P.dim};border-radius:999px;font-size:.75rem;color:var(--txt2);white-space:nowrap}
.al .ix-visto-m{opacity:1;color:var(--txt2)}
@media (min-width:760px){.al-tl{grid-template-columns:1fr 1fr;column-gap:2.5rem}.al-tl::before,.al-tl>li::before{display:none}.al-tl>li{padding-left:0}}
.al-cred{display:flex;flex-wrap:wrap;gap:.25rem 1.5rem}
.al-pix{display:grid;grid-template-columns:1fr;gap:1.25rem;align-items:start;background:var(--card);border:1px solid var(--borda);border-radius:16px;padding:1.25rem}
.al-pix-qr{display:block;width:min(220px,60vw);height:auto;border-radius:10px;justify-self:center}
.al-pix-txt p{color:var(--txt2);line-height:1.6}
.al-pix-txt a{display:inline-flex;align-items:center;min-height:44px;color:var(--sol);text-decoration:underline;text-underline-offset:3px}
.al-pix-rot{display:block;margin-top:1rem;font-size:.8125rem;color:var(--mudo)}
.al-pix-cod{display:block;width:100%;margin-top:.25rem;padding:.5rem .75rem;border:1px solid var(--borda);border-radius:10px;background:var(--bg);color:var(--txt2);font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;resize:none;word-break:break-all}
.al-pix .al-btn{margin-top:.75rem}
.al-pix-nota{margin-top:.5rem;font-size:.8125rem;color:var(--mudo)}
/* No celular o texto e o botão de copiar vêm antes do QR: ninguém aponta a
   câmera para a própria tela. */
@media (max-width:759.98px){.al-pix-qr{order:1}}
@media (min-width:760px){.al-pix{grid-template-columns:auto 1fr;padding:1.5rem}.al-pix-qr{width:220px}}
.al-cred div{padding:.25rem 0}
.al-cred span{display:block;font-family:'Open Sans',sans-serif;font-size:1rem;font-weight:400;color:var(--txt2);overflow-wrap:anywhere}
.rs-res{max-width:72rem;margin:0 auto;padding:2.5rem var(--pad) 0}
.rs-res h2{font-family:'Open Sans',sans-serif;font-size:1.5rem;font-weight:600}
.al-fim{margin:4rem 0 0;padding:3rem var(--pad) 2.5rem;text-align:center;border-top:2px solid var(--azul)}
.al-fim .al-kick{color:var(--sol);font-size:.875rem;font-weight:600}
${BOTAO_AJUDA_CSS}
.al-recado{max-width:40rem;margin:0 auto 1.5rem;font-family:'Open Sans',sans-serif;font-style:normal;font-weight:400;font-size:clamp(1.125rem,3vw,1.375rem);line-height:1.5;color:var(--txt2)}
.al-aviso{margin-top:.35rem;font-size:.8125rem;color:var(--mudo)}
.al-legal{margin-top:1.5rem;font-size:.8125rem;color:var(--mudo)}
.al-legal .footer-actions-legal{display:flex;flex-wrap:wrap;justify-content:center;gap:0 .5rem}
.al-legal a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:0 .75rem;color:var(--mudo);text-decoration:none}
@media (hover:hover){.al-legal a:hover{color:var(--txt2);text-decoration:underline;text-underline-offset:3px}}
.al-legal .footer-copyright{margin-top:.5rem}
.al-legal .footer-copyright a{display:inline;min-height:0;min-width:0;padding:0;color:inherit;text-decoration:underline;text-underline-offset:3px}
.ix-dono{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem 1rem;padding:.5rem var(--pad);font-size:.8125rem;color:var(--mudo);background:var(--card);border-bottom:1px solid var(--borda);position:relative;z-index:3}
.ix-dono a{color:var(--txt2);text-decoration:underline;text-underline-offset:2px;padding:.5rem 0}
.ix-dono b{font-weight:600;color:var(--txt2);font-size:.75rem;border:1px solid ${P.dim};border-radius:4px;padding:.125rem .5rem}
.ix-aviso{margin:1rem var(--pad);padding:.75rem 1rem;border:1px solid #4a3a12;background:#1d1606;color:#d8b25a;border-radius:8px;font-size:.875rem}
@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

/** A tela cheia, com a troca de N fotos (SCRIPT_TROCA): 1 s de fusão e a aproximação lenta. @param {number} n */
function cssTelaCheia(n) {
  const troca = n > 1
    ? `.al-slides img{opacity:0;transition:opacity 1s linear}
.al-slides img.on{opacity:1;animation:al-chega 6s linear both}
@keyframes al-chega{from{transform:scale(1.08)}to{transform:scale(1)}}`
    : '';
  return `
.al-hero{position:relative;min-height:100svh;display:flex;align-items:flex-end;overflow:hidden}
.al-slides img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--esqueleto)}
${troca}
/* O texto fica sobre uma faixa preta neutra: .86 já no começo do texto, o que
   garante 4.5:1 mesmo sobre a parte mais clara de qualquer foto. */
.al-hero-txt{position:relative;z-index:1;width:100%;padding:7rem max(var(--pad),calc((100% - 72rem)/2 + var(--pad))) 4rem}
.al-hero:not(.al-sem-foto) .al-hero-txt::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.86) 6rem,rgba(0,0,0,.92))}
.al-hero-txt>*{position:relative}
.al-hero .al-tit{font-size:clamp(2.5rem,9vw,4.5rem);margin:.5rem 0 0}
.al-desce{position:absolute;z-index:1;left:50%;bottom:.5rem;transform:translateX(-50%);display:flex;align-items:center;justify-content:center;width:44px;height:44px;color:var(--mudo);font-size:1.4rem}
.ix-dono+.al-hero{min-height:calc(100svh - 40px)}`;
}

const CSS_MOSAICO = `
.al-mos{position:relative;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(2,clamp(110px,19vw,280px));gap:4px}
.al-mos img{display:block;width:100%;height:100%;object-fit:cover;background:var(--esqueleto)}
.al-mos img:first-child{grid-column:span 2;grid-row:span 2}
.al-mos::after{content:"";position:absolute;inset:auto 0 0;height:45%;background:linear-gradient(transparent,var(--bg));pointer-events:none}
@media (max-width:560px){.al-mos{grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,30vw)}.al-mos img:nth-child(n+4){display:none}}
.al-mos-txt{position:relative;max-width:72rem;margin:-3.5rem auto 0;padding:0 var(--pad)}
.al-mos-h{position:relative}
.al-mos-txt.al-sem-foto{margin-top:0;padding-top:clamp(2.5rem,9vw,5.5rem)}
.al-mos-h .al-tit{font-size:clamp(2.5rem,9vw,4.5rem);margin:.5rem 0 0}`;

const CSS_RECORDACAO = `
.al-papel{background:var(--bg);padding:clamp(2rem,6vh,4rem) var(--pad) 1rem;overflow:hidden}
.al-mesa{position:relative;height:clamp(300px,52vw,520px);max-width:60rem;margin:0 auto}
.al-pol{position:absolute;background:#fbf7ef;padding:10px 10px 38px;box-shadow:0 18px 40px rgba(0,0,0,.45);width:clamp(140px,30vw,300px)}
.al-pol img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#ddd6c8}
.al-pol span{position:absolute;left:6px;right:6px;bottom:6px;text-align:center;font-family:'Caveat',cursive;font-size:clamp(1.1rem,2.6vw,1.6rem);color:#3a3226;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.al-pol::before{content:"";position:absolute;top:-10px;left:50%;width:70px;height:22px;transform:translateX(-50%) rotate(-3deg);background:rgba(240,235,229,.28)}
.al-p1{left:2%;top:6%;transform:rotate(-7deg)}.al-p2{left:23%;top:0;transform:rotate(4deg);z-index:2}.al-p3{left:46%;top:9%;transform:rotate(-3deg);z-index:3}
.al-p4{left:68%;top:2%;transform:rotate(6deg);z-index:1}.al-p5{left:36%;top:38%;transform:rotate(-1deg);z-index:4}
@media (max-width:560px){.al-p1,.al-p4{display:none}.al-p2{left:0}.al-p3{left:44%}.al-p5{left:18%;top:42%}}
.al-pol-txt{text-align:center;max-width:72rem;margin:0 auto;padding:1.5rem 0 0}
.al-recordacao .al-tit{font-family:'Caveat',cursive;font-weight:600;letter-spacing:0;font-size:clamp(3.5rem,14vw,7rem);line-height:.95;margin:.5rem 0 0}
.al-pol-txt .al-btns{justify-content:center}`;

const CSS_LINHA = `
.al-linha-h{max-width:72rem;margin:0 auto;padding:clamp(3rem,10vh,6rem) var(--pad) 0}
.al-linha-h .al-tit{font-size:clamp(2.5rem,9vw,4.5rem);margin:.5rem 0 0}
.al-linha-h .al-intro{margin-bottom:1.2rem}
.al-big{list-style:none;position:relative}
.al-big::before{content:"";position:absolute;left:9px;top:0;bottom:0;width:2px;background:var(--borda)}
.al-big>li{position:relative;padding:0 0 2.6rem 2.6rem}
.al-big>li::before{content:"";position:absolute;left:0;top:.15rem;width:20px;height:20px;border-radius:50%;background:var(--bg);border:4px solid ${P.dim}}
.al-big .al-mes{font-size:.9375rem}
.al-big .al-card{background:none;border:0;border-radius:0;overflow:visible;margin-top:.2rem}
.al-big .al-nm{padding:.7rem 0 0;justify-content:flex-start}
.al-big .al-nm b{font-size:clamp(1.5rem,3.6vw,2.3rem)}
.al-fx{display:grid;grid-template-columns:2fr 1fr;gap:6px;border-radius:16px;overflow:hidden;max-width:46rem}
.al-fx img{display:block;width:100%;height:100%;min-height:0;aspect-ratio:4/3;object-fit:cover;background:var(--esqueleto)}
.al-fx img:only-child{grid-column:span 2;aspect-ratio:16/9}
@media (min-width:900px){
  .al-big::before{left:50%}
  .al-big>li{width:50%;padding:0 3rem 3rem 0;text-align:right}
  .al-big>li::before{left:auto;right:-10px}
  .al-big>li:nth-child(even){margin-left:50%;padding:0 0 3rem 3rem;text-align:left}
  .al-big>li:nth-child(even)::before{right:auto;left:-10px}
  .al-big>li .al-fx{margin-left:auto}.al-big>li:nth-child(even) .al-fx{margin-left:0}
  .al-big>li .al-cad{margin-left:auto}.al-big>li:nth-child(even) .al-cad{margin-left:0}
  .al-big>li .al-nm{justify-content:flex-end}.al-big>li:nth-child(even) .al-nm{justify-content:flex-start}
}`;
