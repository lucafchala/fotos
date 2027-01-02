// Projetos no painel: criar, editar, apagar, agenda, categorias e as mudanças
// em lote.

import {
  DEFAULT_EVENT, DOMINIOS_DE_ALBUM, GALERIA_ABERTURA_MAX, GALERIA_ESTILOS, GALERIA_RECADO_MAX, CONTROLE_DIAS_MAX, ACESSO_APARELHOS_MAX,
  LANCAMENTO_MAX_DIAS,
} from './config.js';
import {
  normalizaOcultas, normalizaFaixa, normalizaPendentes, normalizaCreditos, normalizaAjusteHorario, periodoValido, pastaDoDrive, listaCapitulos,
  politicaDaGaleria, medeCapas, idDaCapa,
} from './drive.js';
import { toHttps, youtubeIdFrom, youtubeMaisFrom } from './urls.js';
import { ACCESS_TYPES, exigeAprovacao } from './termos.js';
import { albumLancado } from './albuns.js';
import { RESERVED_SLUGS, validateSlug, generateId } from './slug.js';
import { getEvents, saveEvents, getCategories, saveAgenda, limpaAgenda, saveCategories, MAX_CATEGORIES, MAX_CATEGORY_LEN } from './projetos.js';
import { noteDegraded, noteKvFailure } from './degradacao.js';
import { deleteCounters } from './contadores.js';
import { chavePixValida } from './pix.js';
import { normalizaBuscaLeituras, apagaBuscaDoProjeto, apagaEstadoDoIndexador } from './busca.js';
import { normalizaDisponivelAte } from './controle.js';
import { MAX_URL_LENGTH, EVENT_STATUSES, normalizePhotosAlert, semHashes } from './projeto-regras.js';
import { checkAuth, readJsonBody, jsonOk, jsonErr } from './respostas.js';
import { aplicaSenhaPrevia, aplicaSenhaEditora } from './rota-previa.js';
import { aplicaControle, salvaListaDoControle } from './rota-entrada.js';
import { apagaCopiasDasOcultadas } from './foto-copias.js';
import { marcaIndiceParaApagar, cancelaApagarIndice, apagaIndiceDoAlbum, temIndiceDeRosto } from './saidas.js';
import { apagaInscricoes } from './aviso.js';
import { credAws } from './rosto.js';
import { apagaSnapshotsDoProjeto, acertaPastasDoProjeto, lerSnapshot } from './snapshot.js';
import { apagaMosaico } from './mosaico.js';
import { apagaApagadasDoProjeto } from './sumiram.js';
import { apagaAcessoDoProjeto, moveAcessoDoProjeto } from './acesso.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

// ---------------------------------------------------------------------------
// Event field normalization (shared by create + update)
// ---------------------------------------------------------------------------
/**
 * O link da pasta colado sem "https://" (como o navegador o mostra) é
 * completado, só no domínio do Drive.
 * @param {unknown} v
 */
function linkDoDrive(v) {
  const s = String(v ?? '').trim();
  return toHttps((/^drive\.google\.com\//i.test(s) ? 'https://' + s : s).slice(0, MAX_URL_LENGTH));
}

/**
 * Link que viraria vazio é recusado: gravado assim, apagava o do projeto, com
 * aviso de sucesso, e ele ficava sem galeria.
 * @param {Record<string, any>} body
 */
function erroDoLinkDoDrive(body) {
  return String(body.driveUrl ?? '').trim() && !linkDoDrive(body.driveUrl)
    ? 'O link do Google Drive não foi reconhecido, e nada foi salvo. Cole o endereço inteiro, começando por https://.'
    : '';
}

// Fill any field absent (undefined/null) on an existing event with the default,
// so the normalizer's fallbacks are always well-defined for legacy records.
/**
 * @param {Record<string, any>} ev
 */
function withEventDefaults(ev) {
  /** @type {Record<string, any>} */
  const out = { ...DEFAULT_EVENT };
  for (const k of Object.keys(DEFAULT_EVENT)) {
    if (ev[k] !== undefined && ev[k] !== null) out[k] = ev[k];
  }
  // Campo sem padrão (buscaLeituras): fora de DEFAULT_EVENT, para projeto antigo
  // continuar sem ele. Sem esta cópia, salvar pelo painel apagaria a escolha.
  if (Array.isArray(ev.buscaLeituras)) out.buscaLeituras = ev.buscaLeituras;
  return out;
}

// Normalize the scalar/flag fields common to create and update. A field present
// in `body` is sanitized; an absent one falls back to `base` (DEFAULT_EVENT on
// create, the existing event on update). Callers handle id/slug/photos/
// thumbnail/timestamps separately. `cats` is the list of valid categories.
/**
 * @param {Record<string, any>} body corpo JSON do painel — forma não garantida
 * @param {Record<string, any>} base
 * @param {string[]} cats
 */
export function normalizeEventFields(body, base, cats) {
  const b = withEventDefaults(base);
  return normalizaLancamento(camposDoEvento(body, b, cats), b);
}

/**
 * Os campos do formulário, cada um com o seu normalizador.
 * @param {Record<string, any>} body
 * @param {Record<string, any>} b o evento base, já com os padrões
 * @param {string[]} cats
 */
function camposDoEvento(body, b, cats) {
  // `v` é `any` de propósito: vem de JSON.parse do corpo, e é justamente o que
  // cada normalizador abaixo existe para domar.
  /**
   * @param {string} key
   * @param {(v: any) => any} norm
   */
  const pick = (key, norm) => (body[key] !== undefined ? norm(body[key]) : b[key]);
  // As duas listas da galeria saem juntas: a pendência é SEMPRE um subconjunto
  // das ocultas (ver normalizaPendentes). Quem devolve o evento inteiro com
  // `fotosOcultas` menor não pode deixar uma pendência órfã para trás.
  const fotosOcultas = pick('fotosOcultas', normalizaOcultas);
  return {
    title: pick('title', v => String(v).slice(0, 200)),
    longDescription: pick('longDescription', v => String(v).slice(0, 5000)),
    driveUrl: pick('driveUrl', linkDoDrive),
    driveUrlInstagram: pick('driveUrlInstagram', v => (v ? toHttps(String(v).slice(0, MAX_URL_LENGTH)) : '')),
    // Pasta só com os vídeos do evento (opcional): um atalho para quem já
    // baixou as fotos. Os vídeos continuam também dentro da pasta principal.
    driveUrlVideos: pick('driveUrlVideos', v => (v ? toHttps(String(v).slice(0, MAX_URL_LENGTH)) : '')),
    // Vídeo que toca na página do projeto, no lugar das fotos de capa. O
    // painel manda o link colado; grava-se só o ID (ver youtubeIdFrom).
    youtubeId: pick('youtubeId', v => youtubeIdFrom(String(v).slice(0, MAX_URL_LENGTH))),
    // Os demais vídeos (#209), abaixo da descrição. Ver youtubeMaisFrom.
    youtubeMais: pick('youtubeMais', v => youtubeMaisFrom(v)),
    date: pick('date', v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')),
    eventCredits: pick('eventCredits', v => String(v).slice(0, 200)),
    projectUrl: pick('projectUrl', v => (v ? toHttps(String(v).slice(0, MAX_URL_LENGTH)) : '')),
    // Data prometida de entrega ao cliente — usada só para destacar atraso no
    // painel (issue #139); nunca aparece nas páginas públicas.
    promisedDate: pick('promisedDate', v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')),
    visible: pick('visible', v => v !== false),
    comingSoon: pick('comingSoon', v => v === true),
    status: pick('status', v => (EVENT_STATUSES.includes(v) ? v : b.status)),
    accessType: pick('accessType', v => (ACCESS_TYPES.includes(v) ? v : b.accessType)),
    // Evento só para aprovados (v6.3.0): o álbum com domínio próprio onde ele
    // aparece, quantos aparelhos cada pessoa aprovada pode ter, e o cartão com
    // cadeado na linha do tempo. `acessoGeracao` NÃO entra aqui: só o "Fechar
    // todos" a muda (src/acesso.js).
    albumPai: pick('albumPai', v => (typeof v === 'string' && Object.values(DOMINIOS_DE_ALBUM).some(a => a.slug === v) ? v : '')),
    aparelhosPorPessoa: pick('aparelhosPorPessoa', v => {
      const n = Math.floor(Number(v));
      return Number.isFinite(n) ? Math.min(ACESSO_APARELHOS_MAX, Math.max(1, n)) : (b.aparelhosPorPessoa || 2);
    }),
    cartaoNoAlbum: pick('cartaoNoAlbum', v => v !== false),
    // "Sem categoria" (o vazio) também vale: antes caía no "senão, fica a
    // anterior", e o formulário não conseguia tirar a categoria de um evento.
    category: pick('category', v => (v === '' || cats.includes(v) ? v : b.category)),
    internalNotes: pick('internalNotes', v => String(v).slice(0, 5000)),
    // Texto alternativo das fotos de capa, na mesma ordem de `photos` (no máximo 6).
    photoAlts: pick('photoAlts', v => (Array.isArray(v) ? v.slice(0, 6).map(t => String(t ?? '').trim().slice(0, 140)) : [])),
    pinned: pick('pinned', v => v === true),
    photosAlert: body.photosAlert !== undefined ? normalizePhotosAlert(body.photosAlert, b.photosAlert) : b.photosAlert,
    // Opções da galeria (v3.1): uma página por subpasta de primeiro nível, e o
    // nome amigável do arquivo baixado. Ambas desligadas por padrão — o álbum
    // existente continua exatamente como era.
    galeriaCapitulos: pick('galeriaCapitulos', v => v === true),
    nomesAmigaveis: pick('nomesAmigaveis', v => v === true),
    // Atualização da lista do Drive (v3.1): automática (relê quando passa o
    // período) ou congelada (mostra a última foto durável até o dono tocar em
    // "Atualizar agora"). Qualquer outro valor cai no padrão.
    galeriaAtualizacaoAuto: pick('galeriaAtualizacaoAuto', v => v !== false),
    galeriaPeriodo: pick('galeriaPeriodo', periodoValido),
    // IDs do Drive das fotos que a galeria esconde do público (#235). O
    // visualizador do dono muda um por vez (POST /api/galeria/ocultar); aqui
    // passa quem devolve o evento inteiro (o formulário, o "Ocultar" da lista).
    fotosOcultas,
    // Faixa de fotos da página do projeto (#249): ids na ordem da marcação.
    faixaFotos: pick('faixaFotos', normalizaFaixa),
    // Créditos por pasta de autor ("pasta = Nome", uma linha por autor). Vazio
    // = só o autor padrão. Ver normalizaCreditos (drive.js).
    galeriaCreditos: pick('galeriaCreditos', normalizaCreditos),
    // Texto de abertura do índice da galeria por capítulos (v3.1): vazio = o
    // índice simples de sempre. Ver galeriaIndiceHTML.
    // Busca pelo rosto (v3.2): desligada por padrão; só vale em álbum público e
    // com as chaves da AWS no Worker (ver docs/ROSTO.md).
    buscaRosto: pick('buscaRosto', v => v === true),
    // Busca nas fotos (v3.7): texto e "coisas", lidos pelo indexador.
    buscaTexto: pick('buscaTexto', v => v === true),
    // Quais leituras (texto, coisas) este projeto pede ao indexador. Ausente = a
    // variável global ROSTO_LEITURAS, como antes; ver normalizaBuscaLeituras.
    buscaLeituras: pick('buscaLeituras', normalizaBuscaLeituras),
    // Destaque máximo no site (v3.3): faixa, cartão da home e popup — só
    // depois do lançamento (ver albumEmDestaque em src/ui/destaque.js).
    destaqueMaximo: pick('destaqueMaximo', v => v === true),
    // Lançamento marcado (v3.5): ISO em UTC, conferido em normalizaLancamento.
    // Chegada a hora, getEvents trata o álbum como lançado (comLancamentos).
    // A data só aparece em público se `lancarContagem` estiver ligado.
    lancarEm: pick('lancarEm', v => (typeof v === 'string' ? v.trim().slice(0, 40) : '')),
    lancarContagem: pick('lancarContagem', v => v === true),
    // Controle de acesso por projeto (#136, src/controle.js): quais métodos estão
    // ligados e por quantos dias vale o cookie. A senha (hash) e as gerações NÃO
    // entram aqui: aplicaControle as trata, e só o servidor mexe nas gerações.
    controleEmail: pick('controleEmail', v => v === true),
    controleAprovacao: pick('controleAprovacao', v => v === true),
    controleDias: pick('controleDias', v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 1 ? Math.min(CONTROLE_DIAS_MAX, n) : 0; }),
    // Validade da galeria (#441): ISO em UTC, ou vazio. Nada é apagado depois dela.
    disponivelAte: pick('disponivelAte', normalizaDisponivelAte),
    // "Apoie o projeto" (v3.3, Pix estático): só chave aceita (sem CPF — ela
    // aparece na página); nome e cidade do recebedor como o banco mostra.
    pixChave: pick('pixChave', v => chavePixValida(v)),
    pixNome: pick('pixNome', v => String(v).replace(/\p{Cc}/gu, '').trim().slice(0, 40)),
    pixCidade: pick('pixCidade', v => String(v).replace(/\p{Cc}/gu, '').trim().slice(0, 30)),
    // Apresentação do álbum (v3.3): o estilo da primeira tela e o recado final.
    galeriaEstilo: pick('galeriaEstilo', v => (GALERIA_ESTILOS.includes(v) ? v : GALERIA_ESTILOS[0])),
    galeriaRecado: pick('galeriaRecado', v => String(v).replace(/\r\n?/g, '\n').trim().slice(0, GALERIA_RECADO_MAX)),
    // Ordem das subpastas do Drive no índice (um nome por linha); ver comOrdemDoDono.
    // Tags acima do título (uma por linha; ver tagsTopoFrom).
    tagsTopo: pick('tagsTopo', v => String(v).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\p{Cc}/gu, '').trim().slice(0, 40)).filter(Boolean).slice(0, 8).join('\n')),
    galeriaOrdem: pick('galeriaOrdem', v => String(v).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\p{Cc}/gu, '').trim().slice(0, 120)).filter(Boolean).slice(0, 60).join('\n')),
    // Ajuste de relógio por pasta de autor (#440): `pasta = ±HH:MM`; ver normalizaAjusteHorario.
    galeriaAjusteHorario: pick('galeriaAjusteHorario', normalizaAjusteHorario),
    galeriaAbertura: pick('galeriaAbertura', v => String(v).replace(/\r\n?/g, '\n').trim().slice(0, GALERIA_ABERTURA_MAX)),
    // Fotos escondidas A PEDIDO de um visitante e ainda sem decisão do dono.
    // O painel não as edita pelo formulário (usa os botões do pedido); aqui só
    // se preserva o que já existe, podado pelo subconjunto acima.
    ocultasPendentes: normalizaPendentes(pick('ocultasPendentes', v => v), fotosOcultas),
  };
}

/**
 * O evento só para aprovados (v6.3.0) precisa de um álbum com domínio próprio
 * onde aparecer, e não pode ter a MESMA pasta do Drive do álbum (a do álbum é
 * pública por link, e aparece na página dele). Uma subpasta da pasta do álbum
 * também vazaria, mas conferir isso pede o Drive: o painel avisa em texto.
 * Devolve a mensagem de erro, ou ''.
 * @param {Record<string, any>} evento
 * @param {Evento[]} eventos
 */
export function erroDoEventoSoParaAprovados(evento, eventos) {
  if (evento.accessType !== 'aprovacao') return '';
  if (!evento.albumPai) return 'Escolha o álbum onde o evento só para aprovados aparece.';
  if (evento.albumPai === evento.slug) return 'O evento só para aprovados não pode ser o próprio álbum.';
  const pai = eventos.find(e => e.slug === evento.albumPai);
  const minha = pastaDoDrive(String(evento.driveUrl || ''));
  const doPai = pai ? pastaDoDrive(String(pai.driveUrl || '')) : null;
  if (minha && doPai && minha.id === doPai.id) return 'A pasta do Drive deste evento é a mesma do álbum, que é pública por link. Use uma pasta FORA da pasta do álbum.';
  return '';
}

/**
 * A pasta do evento só para aprovados é um evento (subpasta de 1º nível) do
 * álbum pai? Aí ela seria vista pela pasta do álbum, aberta por link, sem
 * aprovação nenhuma. Confere pela lista de capítulos do pai (a guardada,
 * quando há); sem a chave da Drive API ou com o Drive fora, não barra — o
 * painel avisa por escrito do mesmo jeito.
 * @param {Env} env @param {Evento} evento @param {Evento[]} eventos
 */
export async function pastaDentroDoAlbum(env, evento, eventos) {
  if (evento.accessType !== 'aprovacao' || !(env.GOOGLE_DRIVE_API_KEY || '').trim()) return false;
  const pai = eventos.find(e => e.slug === evento.albumPai);
  const minha = pastaDoDrive(String(evento.driveUrl || ''));
  const doPai = pai ? pastaDoDrive(String(pai.driveUrl || '')) : null;
  if (!pai || !minha || !doPai) return false;
  try {
    const caps = await listaCapitulos(env, doPai, { slug: String(pai.slug || ''), ...politicaDaGaleria(pai) });
    return caps.caps.some(c => c.id === minha.id);
  } catch {
    return false;
  }
}
const ERRO_PASTA_DENTRO_DO_ALBUM = 'A pasta do Drive deste evento está dentro da pasta do álbum, que é aberta por link: as fotos seriam vistas sem aprovação. Mova a pasta para FORA da pasta do álbum.';

/**
 * A data de lançamento marcada (v3.5), conferida:
 * - vazia ou inválida: nenhum lançamento marcado;
 * - no futuro, até LANCAMENTO_MAX_DIAS: guardada em ISO (UTC);
 * - mais longe que isso: engano de digitação (ano errado), descartada;
 * - no passado: NÃO lança agora (seria engano, e lançar é irreversível para o
 *   público). Se o projeto já estava lançado — o painel ficou aberto desde
 *   antes da hora e salvou com o formulário antigo —, mantém o lançamento em
 *   vez de devolvê-lo ao "Em breve".
 * @param {Record<string, any>} out
 * @param {Record<string, any>} base
 * @param {number} [agora]
 */
export function normalizaLancamento(out, base, agora = Date.now()) {
  const t = out.lancarEm ? Date.parse(out.lancarEm) : NaN;
  if (!Number.isFinite(t) || t > agora + LANCAMENTO_MAX_DIAS * 864e5) {
    out.lancarEm = '';
    return out;
  }
  if (t > agora) {
    out.lancarEm = new Date(t).toISOString();
    return out;
  }
  out.lancarEm = '';
  out.lancarContagem = false;
  if (albumLancado(/** @type {any} */ (base))) {
    out.comingSoon = base.comingSoon;
    out.visible = base.visible;
    out.pinned = base.pinned;
  }
  return out;
}

// Mensagem do painel para um slug recusado. O reservado ganha a sua: "URL
// inválida" para `sobre`, que tem formato perfeito, mandaria o dono procurar o
// erro de digitação que não existe.
/**
 * @param {unknown} slug
 */
function slugRecusado(slug) {
  return typeof slug === 'string' && RESERVED_SLUGS.has(slug)
    ? `A URL /${slug} já é uma página do site. Escolha outra.`
    : 'URL inválida.';
}

// Map a photos array to sanitized https URLs (max 6). Shared by create + update.
/**
 * @param {any[]} arr
 */
function normalizePhotos(arr) {
  return arr.slice(0, 6).map(u => toHttps(String(u).slice(0, MAX_URL_LENGTH))).filter(Boolean);
}

// ---------------------------------------------------------------------------
// API: Create event
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleCreateEvent(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const { slug, title, driveUrl } = body;
  if (!slug || !validateSlug(slug)) return jsonErr(slugRecusado(slug), 400);
  if (!title || typeof title !== 'string') return jsonErr('Título obrigatório.', 400);
  if (!driveUrl || typeof driveUrl !== 'string') return jsonErr('Link do Drive obrigatório.', 400);
  const erroDrive = erroDoLinkDoDrive(body);
  if (erroDrive) return jsonErr(erroDrive, 400);

  const events = await getEvents(env, true);
  if (events.find(e => e.slug === slug)) return jsonErr('Já existe um projeto com essa URL.', 409);
  const cats = await getCategories(env);

  const photos = Array.isArray(body.photos)
    ? normalizePhotos(body.photos)
    : (body.thumbnailUrl ? [toHttps(String(body.thumbnailUrl).slice(0, MAX_URL_LENGTH))] : []);

  const event = {
    id: generateId(),
    slug,
    ...normalizeEventFields(body, DEFAULT_EVENT, cats),
    photos,
    thumbnailUrl: photos[0] || '',
    createdAt: new Date().toISOString(),
  };
  await poeProporcoes(env, event);

  const erroSenha = await aplicaSenhaPrevia(body, event) || await aplicaSenhaEditora(body, event) || await aplicaControle(body, event, null);
  if (erroSenha) return jsonErr(erroSenha, 400);
  const erroAprovacao = erroDoEventoSoParaAprovados(event, events);
  if (erroAprovacao) return jsonErr(erroAprovacao, 400);
  if (await pastaDentroDoAlbum(env, event, events)) return jsonErr(ERRO_PASTA_DENTRO_DO_ALBUM, 400);
  events.push(event);
  const erroLista = await saveEvents(env, events, { antes: () => salvaListaDoControle(env, body, event, null) });
  if (erroLista) return erroLista;
  // O endereço pode ter sido de um projeto excluído: a marca de apagar dele
  // não pode atingir o índice deste.
  if (/** @type {any} */ (event).buscaRosto === true) {
    try { await cancelaApagarIndice(env, slug); } catch (e) { noteDegraded('índice de rostos: marca de apagar não cancelada', 'salve o projeto de novo para repetir', e); }
  }
  return jsonOk(semHashes(event), 201);
}

/**
 * Proporção das capas (#254), medida aqui porque é o único momento em que a
 * lista de capas muda e o dono está do outro lado: uma chamada ao Drive por
 * capa NOVA, nenhuma por visita. Campo vazio sai do registro.
 * @param {Env} env
 * @param {Record<string, any>} ev
 */
async function poeProporcoes(env, ev) {
  const capas = Array.isArray(ev.photos) && ev.photos.length ? ev.photos : (ev.thumbnailUrl ? [ev.thumbnailUrl] : []);
  const mapa = await medeCapas(env, capas, idDaCapa, ev.capasProporcao);
  if (Object.keys(mapa).length) ev.capasProporcao = mapa;
  else delete ev.capasProporcao;
}

// ---------------------------------------------------------------------------
// API: Update event
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} path
 */
export async function handleUpdateEvent(request, env, path) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const id = path.replace('/api/events/', '');
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);

  const existing = events[idx];
  // O formulário manda o `updatedAt` do que abriu: sem a conferência, salvar um
  // painel aberto há tempo desfazia o que outro aparelho fez. Quem manda só os
  // campos que mudam (Ocultar, Destacar, Lançar) não manda o campo.
  if (typeof body.updatedAt === 'string' && body.updatedAt !== String(existing.updatedAt || '')) {
    return jsonErr('Nada foi salvo: este projeto mudou depois que você o abriu (outro aparelho ou outra aba). O que você digitou continua aqui: copie, recarregue a página e edite de novo.', 409);
  }
  const erroDrive = erroDoLinkDoDrive(body);
  if (erroDrive) return jsonErr(erroDrive, 400);
  const cats = await getCategories(env);

  // Veio a lista de fotos (o formulário manda a lista inteira): a capa segue a
  // lista. Esvaziar a lista TIRA a capa — antes a antiga ficava, e uma foto
  // retirada (num pedido de remoção, por exemplo) seguia no card da galeria e
  // no topo da página do projeto. A exceção é o registro antigo que só tem
  // `thumbnailUrl`, sem `photos`: quem devolve o evento inteiro (o "Ocultar"
  // do painel) devolve a capa dele junto, e ela fica.
  const fotosVieram = body.photos !== undefined && Array.isArray(body.photos);
  const newPhotos = fotosVieram ? normalizePhotos(body.photos) : (existing.photos || []);
  const capaEnviada = typeof body.thumbnailUrl === 'string' ? (normalizePhotos([body.thumbnailUrl])[0] || '') : '';
  const capa = newPhotos[0] || (fotosVieram ? capaEnviada : (existing.thumbnailUrl || ''));

  /** @type {Record<string, any>} */
  const updated = {
    ...existing,
    ...normalizeEventFields(body, existing, cats),
    photos: newPhotos,
    thumbnailUrl: capa,
    updatedAt: new Date().toISOString(),
  };
  const erroSenha = await aplicaSenhaPrevia(body, updated) || await aplicaSenhaEditora(body, updated) || await aplicaControle(body, updated, existing);
  if (erroSenha) return jsonErr(erroSenha, 400);

  // Allow slug update only if no other event uses it
  if (body.slug && body.slug !== existing.slug) {
    // Os pedidos, as pessoas e os aparelhos aprovados (D1) e as selfies (R2)
    // estão presos ao slug: trocá-lo deixaria tudo órfão.
    if (exigeAprovacao(existing)) return jsonErr('O endereço de um evento só para aprovados não muda: os acessos aprovados estão presos a ele.', 400);
    // O método "Aprovação" do controle de acesso (#136) guarda as pessoas
    // aprovadas pelo endereço, como o evento só para aprovados.
    if (existing.controleAprovacao === true) return jsonErr('O endereço de um projeto com o método "Aprovação" não muda: as pessoas aprovadas estão presas a ele. Desligue o método antes, ou crie outro projeto.', 400);
    // A coleção leva o endereço no nome: trocado, quem saiu da busca voltaria a
    // ser achado e o álbum seria indexado (e pago) de novo.
    if (existing.buscaRosto === true || await temIndiceDeRosto(env, existing.slug)) return jsonErr('O endereço de um projeto com busca pelo rosto (ligada agora ou antes) não muda: o índice e os pedidos de quem saiu da busca estão presos a ele. Crie outro projeto.', 400);
    if (!validateSlug(body.slug)) return jsonErr(slugRecusado(body.slug), 400);
    if (events.some((e, i) => i !== idx && e.slug === body.slug)) return jsonErr('URL já está em uso.', 409);
    updated.slug = body.slug;
  }

  const erroAprovacao = erroDoEventoSoParaAprovados(updated, events);
  if (erroAprovacao) return jsonErr(erroAprovacao, 400);
  if (await pastaDentroDoAlbum(env, updated, events)) return jsonErr(ERRO_PASTA_DENTRO_DO_ALBUM, 400);
  await poeProporcoes(env, updated);
  events[idx] = updated;
  // A lista de e-mails do controle vai antes, com a vez de gravar já garantida:
  // refeita do começo, ela não veria mais quem saiu, e o cookie dessa pessoa
  // seguiria valendo.
  const erroLista = await saveEvents(env, events, { antes: () => salvaListaDoControle(env, body, updated, existing) });
  if (erroLista) return erroLista;
  // Foto ocultada pelo formulário do painel: as cópias dela saem do R2.
  await apagaCopiasDasOcultadas(env, existing.fotosOcultas, updated.fotosOcultas);
  await acertaAsPastas(env, existing, updated);
  await acertaOFimDoIndice(env, existing, updated);
  if (updated.slug !== existing.slug) {
    try { await moveAcessoDoProjeto(env, existing.slug, updated.slug); } catch (e) { noteDegraded('acesso: os dados não acompanharam a troca de endereço', `${existing.slug} → ${updated.slug}`, e); }
  }
  return jsonOk(semHashes(updated));
}

/**
 * Pasta do projeto trocada, ou galeria por capítulos ligada ou desligada: as
 * listas guardadas do arranjo anterior deixam de valer em /f/.
 * @param {Env} env
 * @param {Record<string, any>} antes
 * @param {Record<string, any>} depois
 */
async function acertaAsPastas(env, antes, depois) {
  const raiz = pastaDoDrive(String(depois.driveUrl || ''));
  if (!raiz) return;
  const trocou = (pastaDoDrive(String(antes.driveUrl || '')) || {}).id !== raiz.id;
  if (!trocou && !antes.galeriaCapitulos === !depois.galeriaCapitulos) return;
  let vivas = [raiz.id];
  if (depois.galeriaCapitulos) {
    vivas = [`c:${raiz.id}`];
    const foto = await lerSnapshot(env, vivas[0], 'v1');
    try { if (foto) vivas.push(...JSON.parse(foto.dados).caps.map((/** @type {any} */ c) => c.id)); } catch (e) { console.error('galeria: foto dos capítulos ilegível', e); }
  }
  await acertaPastasDoProjeto(env, String(antes.slug || ''), vivas, { enfileira: trocou });
}

/**
 * O índice de rostos acompanha o interruptor do painel (v3.8.9). Busca
 * desligada (ou slug trocado: a coleção leva o slug no nome): o índice daquele
 * slug fica marcado (com ROSTO_APAGA_INDICE = false ele fica guardado: nada o
 * apaga sozinho). Busca ligada: a marca do slug atual sai. Nunca lança: o evento já foi salvo; o que falhar aqui fica
 * registrado, e o dono resolve salvando de novo.
 * @param {Env} env
 * @param {Record<string, any>} antes
 * @param {Record<string, any>} depois
 */
async function acertaOFimDoIndice(env, antes, depois) {
  const tinha = antes.buscaRosto === true, tem = depois.buscaRosto === true;
  const trocouSlug = antes.slug !== depois.slug;
  try {
    if (tinha && (!tem || trocouSlug)) await marcaIndiceParaApagar(env, antes.slug, 'desligado');
    if (tem && (!tinha || trocouSlug)) await cancelaApagarIndice(env, depois.slug);
  } catch (e) {
    noteDegraded('índice de rostos: marca de apagar não gravada', 'salve o projeto de novo para repetir', e);
  }
}

/**
 * Projeto excluído: as inscrições de aviso saem na hora. O índice de rostos
 * (as duas coleções na Rekognition) só é MARCADO enquanto ROSTO_APAGA_INDICE =
 * false (regra do dono): fica guardado, e apagar é ação manual dele na AWS.
 * @param {Env} env
 * @param {Record<string, any>} removido
 */
async function apagaRostosEAvisosDoProjeto(env, removido) {
  const slug = removido.slug;
  const cred = credAws(env);
  try {
    if (cred || removido.buscaRosto === true) await marcaIndiceParaApagar(env, slug, 'excluido');
    if (cred) await apagaIndiceDoAlbum(env, cred, slug);
  } catch (e) {
    noteDegraded('índice de rostos do projeto excluído não foi apagado', 'o cron diário tenta de novo', e);
  }
  try {
    await apagaInscricoes(env, slug);
  } catch (e) {
    noteDegraded('inscrições de aviso do projeto excluído não foram apagadas', 'elas vencem sozinhas (AVISO_INSCRICAO_TTL_S)', e);
  }
}

// ---------------------------------------------------------------------------
// API: Delete event
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} path
 */
export async function handleDeleteEvent(request, env, path) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const id = path.replace('/api/events/', '');
  const events = await getEvents(env, true);
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) return jsonErr('Projeto não encontrado.', 404);

  const [removed] = events.splice(idx, 1);
  await saveEvents(env, events);
  // Todos os contadores do projeto, não só o de visitas: `drive_clicks:<slug>`
  // ficava para trás na versão em KV e ressurgia somado se um projeto novo
  // reaproveitasse o slug. Os downloads da galeria, pelo mesmo motivo.
  await deleteCounters(env, [`views:${removed.slug}`, `drive_clicks:${removed.slug}`, `galeria_views:${removed.slug}`, `baixar_redes:${removed.slug}`, `baixar_max:${removed.slug}`, `galeria_views:${removed.slug}:*`, `foto:${removed.slug}:*`]);
  // A foto durável da lista do Drive (nomes de arquivo e autores) vai junto.
  await apagaSnapshotsDoProjeto(env, removed.slug);
  await apagaApagadasDoProjeto(env, removed.slug);
  await apagaBuscaDoProjeto(env, removed.slug);
  await apagaEstadoDoIndexador(env, removed.slug);
  await apagaRostosEAvisosDoProjeto(env, removed);
  await apagaMosaico(env, removed);
  // Evento só para aprovados (v6.3.0): pedidos, pessoas, aparelhos (com os
  // cancelamentos) e a lista de nomes (D1), e os quadros do rosto (R2).
  // Roda para qualquer projeto: um que já foi "Só aprovados" e mudou de tipo
  // também deixou linhas lá.
  try { await apagaAcessoDoProjeto(env, removed.slug); } catch (e) { noteDegraded('acesso: dados do projeto excluído não saíram', removed.slug, e); }
  return jsonOk({ deleted: true });
}

// ---------------------------------------------------------------------------
// API: selo de agenda (#211)
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleSaveAgenda(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (body.texto !== undefined && typeof body.texto !== 'string') return jsonErr('Texto inválido.', 400);
  const texto = limpaAgenda(body.texto ?? '');
  try {
    await saveAgenda(env, texto);
  } catch (e) {
    noteKvFailure('escrita', e, 'selo de agenda');
    return jsonErr('Não foi possível salvar agora (banco de dados). Tente de novo mais tarde.', 503);
  }
  return jsonOk({ texto });
}

/** @typedef {Record<string, [string, string]>} Revs id do projeto → `updatedAt` de antes e de depois */

/**
 * Carimba a mudança em lote e a anota: o painel só adianta o `updatedAt` que tem
 * se era o de antes, para a conferência do formulário não acusar o próprio dono.
 * @param {Evento} e @param {Revs} revs
 */
function carimba(e, revs) {
  const antes = String(e.updatedAt || '');
  e.updatedAt = new Date().toISOString();
  revs[String(e.id)] = [antes, e.updatedAt];
}

// ---------------------------------------------------------------------------
// API: Categories (list / create / delete) + bulk category assignment
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleGetCategories(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  return jsonOk({ categories: await getCategories(env) });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleCreateCategory(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const name = String(body.name || '').trim().replace(/\s+/g, ' ').slice(0, MAX_CATEGORY_LEN);
  if (!name) return jsonErr('Nome da categoria obrigatório.', 400);

  const cats = await getCategories(env);
  if (cats.some(c => c.toLowerCase() === name.toLowerCase())) {
    return jsonErr('Já existe uma categoria com esse nome.', 409);
  }
  if (cats.length >= MAX_CATEGORIES) return jsonErr(`Máximo de ${MAX_CATEGORIES} categorias.`, 409);

  cats.push(name);
  await saveCategories(env, cats);
  return jsonOk({ categories: cats }, 201);
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleDeleteCategory(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const name = String(body.name || '');
  const cats = await getCategories(env);
  if (!cats.includes(name)) return jsonErr('Categoria não encontrada.', 404);

  // Clear the deleted category from any event that referenced it. Antes de a
  // categoria sair: refeito do começo (outra gravação no meio), o pedido não a
  // acharia mais, e os projetos ficariam apontando para ela.
  const events = await getEvents(env, true);
  /** @type {Revs} */
  const revs = {};
  let cleared = 0;
  for (const e of events) {
    if (e.category === name) { e.category = ''; carimba(e, revs); cleared++; }
  }
  if (cleared > 0) await saveEvents(env, events);
  const remaining = cats.filter(c => c !== name);
  await saveCategories(env, remaining);

  return jsonOk({ categories: remaining, cleared, revs });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleBulkCategory(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
  if (ids.length === 0) return jsonErr('Nenhum projeto selecionado.', 400);

  const category = String(body.category || '');
  const cats = await getCategories(env);
  if (category !== '' && !cats.includes(category)) return jsonErr('Categoria inválida.', 400);

  const idSet = new Set(ids);
  const events = await getEvents(env, true);
  /** @type {Revs} */
  const revs = {};
  let updated = 0;
  for (const e of events) {
    if (idSet.has(e.id) && e.category !== category) {
      e.category = category;
      carimba(e, revs);
      updated++;
    }
  }
  if (updated > 0) await saveEvents(env, events);
  return jsonOk({ updated, category, revs });
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleBulkAccessType(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
  if (ids.length === 0) return jsonErr('Nenhum projeto selecionado.', 400);

  const accessType = body.accessType;
  if (!ACCESS_TYPES.includes(accessType)) return jsonErr('Tipo de acesso inválido.', 400);
  // "Só aprovados" pede o álbum onde o evento aparece: escolhe-se projeto a
  // projeto, no formulário.
  if (accessType === 'aprovacao') return jsonErr('"Só aprovados" se escolhe no formulário do projeto, junto com o álbum onde ele aparece.', 400);

  const idSet = new Set(ids);
  const events = await getEvents(env, true);
  /** @type {Revs} */
  const revs = {};
  let updated = 0, pulados = 0;
  for (const e of events) {
    // "Só aprovados" também não SAI em lote: um clique na seleção abria o evento fechado.
    if (idSet.has(e.id) && exigeAprovacao(e)) { pulados++; continue; }
    if (idSet.has(e.id) && (e.accessType || 'public') !== accessType) {
      e.accessType = accessType;
      carimba(e, revs);
      updated++;
    }
  }
  if (updated > 0) await saveEvents(env, events);
  return jsonOk({ updated, accessType, revs, pulados });
}
