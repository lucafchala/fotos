// A galeria própria: página, índice de capítulos, download, vídeo, números e
// ajuda.

import { numerosHTML, numerosDoAlbum } from './ui/numeros.js';
import { comDatasDoDono, ordemDaLinha, mesDoEvento, idsDeFotoDoIndice } from './ui/album.js';
import {
  alvoDaGaleria, lerResumo, pastaDoDrive, listaPasta, temVideo, semOcultas, normalizaOcultas, normalizaPendentes, casaRedesCacheado, pastaInstagram,
  DriveError, registraResumo, comPrefixoDeCapitulo, politicaDoInstagram, planoPago, capVazio, achaFoto, achaArquivo, ehVideo, urlOriginal, erroDaApi,
  idDriveValido, idDaCapa, comCapasVisiveis,
} from './drive.js';
import { getEvents } from './projetos.js';
import { baseDaGaleria, albumLancado, filhosDoAlbum } from './albuns.js';
import { verifySession } from './sessao.js';
import { isRestrictedAccess, exigeAprovacao } from './termos.js';
import { bumpCounter } from './contadores.js';
import { takeToken } from './limites.js';
import { escape } from './html.js';
import { html, notFound, signingSecret, mintFormToken, adminHtml, redirect, tooManyRequests, contentDisposition, jsonOk, errorPage, jsonErr } from './respostas.js';
import { podeVerGaleria, faltaSoOPasse, MSG_PASSE_VENCIDO, escopoDaRemocao } from './galeria-acesso.js';
import { ajudaHTML } from './ui/ajuda.js';
import { contasPublicadas } from './rota-contas.js';
import { comFaixaDoProjeto, respondeControle } from './rota-entrada.js';
import { assinadorDeFotos, fotoDeCapaDoEvento, originalDoR2, originalNoR2, copiaOriginalParaR2, intervaloPedido, videoDoR2 } from './foto-rota.js';
import { galeriaHTML } from './ui/galeria.js';
import { ehPrevia } from './previa.js';
import { opcoesDaLista } from './sumiram.js';
import { albumEmDestaque } from './ui/destaque.js';
import {
  GALERIA_MAX_CHAMADAS_IG, GALERIA_MAX_CHAMADAS_IG_PAGO, GALERIA_BAIXAR_BUCKET, DOWNLOAD_RETENTATIVA_MS, DOWNLOAD_OCUPADO_MIN_S,
  DOWNLOAD_OCUPADO_MAX_S,
} from './config.js';
import { galeriaIndexavel } from './sitemap.js';
import { telaDeEspera, ehRobo } from './rota-paginas.js';
import { buscaRostoAtiva, buscaTextoAtiva, indexadorAutorizado } from './busca-regras.js';
import { temPrevia, temEditora } from './rota-previa.js';
import { respondeCadeado, quemEntrou } from './rota-acesso.js';
import { normalizaDatasEventos } from './rota-galeria-dono.js';
import { galeriaIndiceHTML } from './ui/galeria-indice.js';
import { albumRecebeEnvio } from './rota-envio.js';
import { pastasComArquivo } from './snapshot.js';
import { nomeAmigavel } from './nomes.js';
import { comDataDoDownload, comTamanho, ehJpeg } from './data-download.js';
import { formatoComPosicao, semPosicao } from './sem-posicao.js';
import { dataSecurityHeaders } from './security.js';
import { previasDaPasta, previasEmBytes } from './previa-borrada.js';
import { ehDeAntemao, comAvisoDeAbertura, respostaDaAbertura } from './busca-antecipada.js';
import { qualidadeLeve, chaveLeve, achadoNaMemoria, guardaAchado } from './video-leve.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

/**
 * Os eventos só para a turma (v6.3.0) que aparecem no álbum com cadeado. Uma
 * regra só: a linha do tempo mostra estes, e "Turma em números" avisa que os
 * mesmos ficaram fora da conta.
 * @param {Env} env @param {Evento} event
 */
async function eventosFechadosDe(env, event) {
  if (exigeAprovacao(event)) return [];
  return filhosDoAlbum(await getEvents(env), String(event.slug)).filter(f => f.cartaoNoAlbum !== false && f.visible !== false);
}

/**
 * A resposta para quem `podeVerGaleria` recusou: família/privado volta à página do
 * projeto; o resto é o mesmo 404 de uma rota inexistente. Arquivo não redireciona:
 * num link com `download`, o navegador salvaria a página no lugar da foto.
 * @param {Request} request @param {Env} env @param {string} slug @param {{ arquivo?: boolean }} [o]
 */
export async function semAcesso(request, env, slug, { arquivo = false } = {}) {
  if (!await faltaSoOPasse(request, env, slug)) return notFound();
  const res = !arquivo ? redirect(`/${slug}`)
    : (request.headers.get('Accept') || '').includes('text/html') ? errorPage('Entre de novo', `Esta galeria é só para convidados, e o acesso vale 12 horas. Entre pela <a href="/${slug}">página do projeto</a>.`, 403)
    : jsonErr(MSG_PASSE_VENCIDO, 403);
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}

/**
 * "Turma em números" (v3.9.1, src/ui/numeros.js): a retrospectiva do álbum,
 * do resumo que já existe (sem ler o Drive de novo além da lista de eventos,
 * que tem cache). Mesmo portão da galeria; só álbum com eventos (capítulos).
 * @param {Request} request @param {Env} env @param {string} slug @param {string} nonce @param {ExecutionContext} [ctx]
 */
export async function handleNumeros(request, env, slug, nonce, ctx) {
  if (!await podeVerGaleria(request, env, slug)) return await semAcesso(request, env, slug);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return notFound();
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  if (alvo.kind !== 'ok' || !alvo.caps) return notFound();
  const resumo = comDatasDoDono(await lerResumo(alvo.raiz.id, env), alvo.caps.caps, event.datasEventos);
  const pagina = numerosHTML({ event: { slug, title: String(event.title || '') }, numeros: numerosDoAlbum(alvo.caps.caps, resumo), base: baseDaGaleria(slug, new URL(request.url).hostname), nonce, fechados: (await eventosFechadosDe(env, event)).length });
  const res = html(pagina, 200, nonce);
  res.headers.set('Cache-Control', 'private, no-cache');
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}

/**
 * As páginas de ajuda do álbum (v3.9.0, src/ui/ajuda.js). O mesmo portão da
 * galeria: antes do lançamento, só quem tem a prévia (ou o dono) vê.
 * @param {Request} request @param {Env} env @param {string} slug @param {string} tema @param {string} nonce
 */
export async function handleAjuda(request, env, slug, tema, nonce) {
  if (!await podeVerGaleria(request, env, slug)) return await semAcesso(request, env, slug);
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return notFound();
  const pagina = ajudaHTML({ event, tema, base: baseDaGaleria(slug, new URL(request.url).hostname), nonce, contas: !!event.pixChave && await contasPublicadas(env) });
  if (!pagina) return notFound();
  const res = html(pagina, 200, nonce);
  res.headers.set('Cache-Control', 'private, no-cache');
  res.headers.set('X-Robots-Tag', 'noindex');
  return res;
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {URL} url
 * @param {string} nonce
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug] capítulo (galeria por capítulos); vazio = a galeria do projeto, ou o ÍNDICE nos projetos com capítulos
 */
export async function handleGaleriaPagina(request, env, slug, url, nonce, ctx, capSlug = '') {
  const res = await galeriaPaginaSemFaixa(request, env, slug, url, nonce, ctx, capSlug);
  // Os últimos dias da validade (#441) e a saída de quem entrou (#533).
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  return evento ? await comFaixaDoProjeto(res, request, env, evento) : res;
}

/**
 * `?previas` no endereço da galeria: os borrões da lista inteira, para quem já pode vê-la.
 * @param {import('./drive.js').ListagemDrive | null} listagem @param {Record<string, string>} previas @param {boolean} deQuemEntrou não fica no cache do navegador
 */
function respostaDasPrevias(listagem, previas, deQuemEntrou) {
  const headers = dataSecurityHeaders('application/octet-stream', { store: !deQuemEntrou });
  if (!listagem) return new Response(null, { status: 404, headers });
  return new Response(previasEmBytes(listagem, previas), { headers: { ...headers, 'X-Robots-Tag': 'noindex', ...(deQuemEntrou ? {} : { 'Cache-Control': 'private, max-age=3600' }) } });
}

/** @param {Request} request @param {Env} env @param {string} slug @param {URL} url @param {string} nonce @param {ExecutionContext} [ctx] @param {string} [capSlug] */
async function galeriaPaginaSemFaixa(request, env, slug, url, nonce, ctx, capSlug = '') {
  // Lançamento marcado (v6.8): antes da hora, a tela de espera (qualquer projeto).
  const aguardando = await telaDeEspera(request, env, (await getEvents(env)).find(e => e.slug === slug), nonce);
  if (aguardando) return aguardando;
  // Controle de acesso (#136) e validade (#441): entrada ou "galeria encerrada".
  const portaDoProjeto = await respondeControle(request, env, (await getEvents(env)).find(e => e.slug === slug), url, nonce);
  if (portaDoProjeto) return portaDoProjeto;
  if (!await podeVerGaleria(request, env, slug)) {
    // Evento só para aprovados (v6.3.0): no lugar do 404, a tela do cadeado —
    // o pedido de acesso, sem nada do evento além do título.
    const fechado = (await getEvents(env)).find(e => e.slug === slug);
    return fechado && exigeAprovacao(fechado) ? await respondeCadeado(request, env, fechado, url, nonce) : await semAcesso(request, env, slug);
  }
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return notFound();

  /** @type {import('./drive.js').ListagemDrive | null} */
  let listagem = null;
  /** @type {{ codigo: string, mensagem: string } | null} */
  let erro = null;
  // A editora do álbum (v3.8.1) vê e age como dona nas páginas do álbum dela.
  const dono = await verifySession(env, request) || await temEditora(request, env, event);
  // Só o dono força a releitura do Drive: visitante não gasta cota do Google.
  const atualizar = !!dono && url.searchParams.has('atualizar');
  // Onde ler: a pasta do projeto ou a subpasta do capítulo — decidido AQUI, no
  // servidor; capítulo que não existe é o 404 da galeria.
  const alvo = await alvoDaGaleria(env, event, capSlug, atualizar, ctx);
  if (alvo.kind === 'nao') return notFound();
  const volta = `/galeria/${slug}${capSlug ? `/${capSlug}` : ''}`;
  if (alvo.kind === 'ok' && !alvo.pasta) {
    return await respondeIndiceDaGaleria(request, env, ctx, { event, slug, alvo, dono: !!dono, nonce, atualizar, volta });
  }
  const pasta = alvo.kind === 'ok' ? alvo.pasta : null;
  // A prévia borrada (src/previa-borrada.js) não segura a página: sem resposta no prazo, sai sem ela.
  const soPrevias = url.searchParams.has('previas'), previas = pasta ? previasDaPasta(env, pasta.id, soPrevias ? 0 : 150) : {};
  if (alvo.kind === 'erro') {
    erro = { codigo: alvo.codigo, mensagem: alvo.mensagem };
  } else if (pasta) {
    try {
      listagem = await listaPasta(env, pasta, { atualizar, ctx, ...opcoesDaLista(event, alvo.maxChamadas, alvo.capitulo) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      erro = { codigo: e.codigo, mensagem: e.message };
    }
  }
  const capitulo = alvo.kind === 'ok' ? alvo.capitulo : null;
  // O resumo do índice (quantas fotos, as capas) acompanha o que a página leu,
  // SEM as ocultas (#266): a contagem e o "N novas" contavam foto que ninguém vê.
  if (capitulo && listagem && alvo.kind === 'ok') {
    const tarefa = registraResumo(alvo.raiz.id, capitulo.id, semOcultas(listagem, normalizaOcultas(event.fotosOcultas)), env).catch(() => {});
    if (ctx) ctx.waitUntil(tarefa); else await tarefa;
  }
  // Pasta do Instagram: quais fotos têm versão "para redes". Falha dela NUNCA
  // derruba a galeria — só tira a opção (o dono vê o motivo na faixa).
  /** @type {Map<string, import('./drive.js').FotoDrive>} */
  let redes = new Map();
  /** @type {{ mensagem: string, parcial: boolean } | null} */
  let avisoRedes = null;
  const pastaIg = pastaInstagram(event);
  if (listagem && event.driveUrlInstagram && !pastaIg) {
    // Duas causas, uma mensagem para cada: o link não é de pasta, ou é a MESMA
    // pasta da galeria (colar o link errado) — "para redes" entregaria o próprio
    // original como se fosse a versão preparada.
    avisoRedes = pastaDoDrive(event.driveUrlInstagram)
      ? { mensagem: 'A pasta do Instagram é a mesma da galeria: "para redes" fica desligado. Cadastre a pasta com as versões para as redes.', parcial: false }
      : { mensagem: 'O link da pasta do Instagram não é o de uma pasta do Drive: "para redes" fica desligado.', parcial: false };
  } else if (listagem && pastaIg) {
    try {
      const ig = await listaPasta(env, pastaIg, { atualizar, ctx, maxChamadas: planoPago(env) ? GALERIA_MAX_CHAMADAS_IG_PAGO : GALERIA_MAX_CHAMADAS_IG, ...politicaDoInstagram(event) });
      // Casa ANTES de tirar as ocultas: a listagem crua é o mesmo objeto de
      // 10 min em 10 min, e o casamento fica guardado nela.
      redes = await casaRedesCacheado(capitulo ? comPrefixoDeCapitulo(listagem, capitulo.bruto) : listagem, ig);
      if (ig.truncada) avisoRedes = { mensagem: 'A pasta do Instagram é grande demais para ser lida inteira: as últimas fotos podem ficar sem "para redes".', parcial: true };
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      avisoRedes = { mensagem: `Não foi possível ler a pasta do Instagram (${e.message}) — "para redes" fica desligado.`, parcial: false };
    }
  }
  // Depois de reler (as duas pastas), volta para o endereço limpo: recarregar
  // a página não pode virar uma nova leitura forçada a cada F5.
  if (atualizar && listagem) return redirect(volta);
  const ocultas = normalizaOcultas(event.fotosOcultas);
  // Visitante recebe a lista JÁ SEM as ocultas (nem o ID chega à página); o
  // dono vê todas, com as ocultas marcadas, para poder trazê-las de volta.
  const listagemBruta = listagem;
  if (listagem && !dono) listagem = semOcultas(listagem, ocultas);
  if (soPrevias) return respostaDasPrevias(listagem, await previas, !!dono || isRestrictedAccess(event) || exigeAprovacao(event));
  const conta = contaAberturaDaGaleria(request, env, ctx, slug, !dono && !!listagem, capSlug);
  if (url.searchParams.has('abriu')) return respostaDaAbertura(conta.cookies);
  // Indexável: álbum público listado, visto por visitante, fora da prévia, e
  // com fotos (página de erro ou pasta vazia não vai para o Google).
  const indexavel = !dono && !ehPrevia(env) && galeriaIndexavel(event) && !!listagem && listagem.total > 0;
  // Só o visitante pede remoção (o dono tem o "Ocultar" do visualizador), e só
  // com uma galeria para mostrar: o token de formulário (3 s de idade mínima,
  // 2 h de validade) é assinado a cada abertura, sem gravar nada.
  const formToken = !dono && listagem ? await mintFormToken(env, escopoDaRemocao(slug)) : '';
  // O player do Drive só entra na CSP (frame-src) de página que tem vídeo.
  const opcoesCsp = listagem && temVideo(listagem) ? { driveFrame: true } : undefined;
  // A faixa com todos os eventos (v3.8.0): os que o índice mostra (o visitante
  // não vê evento que o resumo diz vazio; o atual entra sempre).
  /** @type {{ slug: string, nome: string, ano?: string }[]} */
  let eventosDaFaixa = [];
  /** @type {{ atual: string, auto: string } | null} */
  let dataDoEvento = null;
  if (alvo.kind === 'ok' && capitulo && alvo.caps) {
    const resumoBruto = await lerResumo(alvo.raiz.id, env);
    const resumoFaixa = comDatasDoDono(resumoBruto, alvo.caps.caps, event.datasEventos);
    // Só o dono: o seletor "Ano do evento" (v3.9.0) mostra o ano automático.
    // "Automático" já conta o ano do nome da pasta (anoNoNome), como o visitante vê.
    const mesAuto = mesDoEvento(comDatasDoDono(resumoBruto, alvo.caps.caps, null)[capitulo.id]);
    dataDoEvento = { atual: normalizaDatasEventos(event.datasEventos)[capitulo.slug] || '', auto: mesAuto ? String(Math.floor(mesAuto / 100)) : '' };
    eventosDaFaixa = ordemDaLinha(alvo.caps.caps, resumoFaixa)
      .filter(c => c.id === capitulo.id || dono || !capVazio(resumoFaixa[c.id]))
      .map(c => {
        const mes = mesDoEvento(resumoFaixa[c.id]);
        const ano = mes ? String(Math.floor(mes / 100)) : 'Sem data';
        return ano ? { slug: c.slug, nome: c.nome, ano } : { slug: c.slug, nome: c.nome };
      });
  }
  // O endereço de cada foto leva a assinatura do site (v3.8.8, foto-rota.js):
  // só as fotos DESTA lista (a do visitante já vem sem as ocultas).
  /** @type {string[]} */
  const idsDaPagina = [];
  if (listagem) for (const sec of listagem.secoes) for (const f of sec.fotos) idsDaPagina.push(f[0]);
  // A capa do projeto vai no cartão de link e pode ser de fora da pasta: a rota
  // /f/ a aceita quando é uma "Foto de capa" (e nunca a oculta).
  const capaDoCartao = idDaCapa(comCapasVisiveis(event).thumbnailUrl);
  if (capaDoCartao && fotoDeCapaDoEvento(event, capaDoCartao)) idsDaPagina.push(capaDoCartao);
  const assina = await assinadorDeFotos(signingSecret(env), slug, idsDaPagina);
  // A faixa do álbum em destaque (v6.1.10), com a contagem quando ele ainda
  // não chegou: em toda galeria, menos na do próprio álbum.
  const destaqueDaFaixa = ((d) => (d && d.slug !== event.slug ? d : null))(albumEmDestaque(await getEvents(env)));
  // Busca pelo rosto e nas fotos na galeria de PÁGINA ÚNICA (6.5.0), com a
  // mesma regra do índice dos capítulos (respondeIndiceDaGaleria): o token do
  // formulário só sai quando a busca vale. Na página de um capítulo, elas
  // ficam no índice.
  /** @type {{ token: string, idx: number } | null} */
  let rostoDaPagina = null;
  let buscaDaPagina = false;
  if (!capitulo && listagem && listagem.total > 0) {
    const previa = !dono && !albumLancado(event) && await temPrevia(request, env, event);
    // No evento só para aprovados, chegar aqui já é ter acesso (podeVerGaleria).
    const liberado = !!dono || previa || exigeAprovacao(event);
    if (buscaRostoAtiva(env, event, liberado)) {
      let idx;
      try { idx = Number(await env.FOTOS.get(`rosto-novas:${slug}`, { cacheTtl: 60 })) || 0; } catch { idx = 0; }
      rostoDaPagina = { token: await mintFormToken(env, 'busca-rosto'), idx };
    }
    buscaDaPagina = buscaTextoAtiva(env, event, liberado);
  }
  // A busca pelo rosto da página liga a câmera SÓ nesta página (camera=(self)):
  // a sequência guiada da selfie (indice-comum.js). Sem ela, o input de arquivo.
  const opcoesCam = rostoDaPagina ? { ...(opcoesCsp || {}), camera: true } : opcoesCsp;
  const pagina = galeriaHTML({
    rosto: rostoDaPagina,
    busca: buscaDaPagina,
    acessoComo: await quemEntrou(request, env, event, !!dono),
    destaque: destaqueDaFaixa,
    event, listagem, erro, nonce, previas: await previas, dono: !!dono, indexavel, redes, avisoRedes, formToken, listagemBruta, assina,
    capituloNome: capitulo ? capitulo.nome : '', host: new URL(request.url).hostname, fotoDoLink: url.searchParams.get('foto') || '',
    ...(dono && dataDoEvento ? { dataDoEvento } : {}),
    ...(alvo.kind === 'ok' && capitulo ? { capitulo: { slug: capitulo.slug, nome: capitulo.nome, ...vizinhosNaFaixa(eventosDaFaixa, capitulo.slug, resumoNav(alvo.anterior), resumoNav(alvo.proximo)), eventos: eventosDaFaixa } } : {}),
    ...(dono ? { ocultas, pendentes: normalizaPendentes(event.ocultasPendentes, ocultas).map(p => p.id) } : {}),
  });
  const corpo = conta.avisa ? comAvisoDeAbertura(pagina, nonce) : pagina;
  /** @type {Response} */
  let res;
  if (dono || isRestrictedAccess(event) || exigeAprovacao(event)) {
    // Dono, família/privado e o evento só para aprovados: o perfil do painel
    // (no-store, noindex) — o que é de passe nunca fica em cache nem vai para busca.
    res = adminHtml(corpo, 200, nonce, opcoesCam);
  } else {
    // Visitante de álbum público: o perfil de página pública. `private`: a
    // página leva o nonce da CSP, e um cache compartilhado o repetiria para
    // todos; `no-cache`: cada visita revalida, então foto oculta some em até 2 min
    // (o prazo da propagação do painel, não "na hora"; a economia de cota é a listagem de 10 min do listaPasta, não este
    // HTML). Sem `no-store`, o voltar/avançar do navegador funciona (bfcache).
    res = html(corpo, 200, nonce, opcoesCam);
    res.headers.set('Cache-Control', 'private, no-cache');
    if (!indexavel) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  for (const c of conta.cookies) res.headers.append('Set-Cookie', c);
  // Lista sendo lida pela primeira vez por outro visitante: 503 curto, sem
  // cache, e a própria página se recarrega (meta refresh) em poucos segundos.
  if (erro && erro.codigo === 'carregando') {
    res = new Response(res.body, { status: 503, headers: res.headers });
    res.headers.set('Retry-After', '5');
    res.headers.set('Cache-Control', 'no-store');
  }
  return res;
}

/** Nome e slug de um capítulo vizinho, para a navegação. @param {import('./drive.js').Capitulo | null} c */
function resumoNav(c) {
  return c ? { slug: c.slug, nome: c.nome } : null;
}

/**
 * O anterior e o próximo do capítulo na MESMA ordem do contador "N de 25" (a
 * faixa, por ano). Antes as setas de baixo seguiam a ordem das pastas e o
 * contador a da faixa: "Festa Junina" era o 25 de 25 e tinha próximo.
 * Sem faixa (um evento só, ou o capítulo fora dela), vale a ordem das pastas.
 * @param {{ slug: string, nome: string }[]} faixa
 * @param {string} slug
 * @param {{ slug: string, nome: string } | null} anterior
 * @param {{ slug: string, nome: string } | null} proximo
 */
export function vizinhosNaFaixa(faixa, slug, anterior, proximo) {
  const i = faixa.findIndex(e => e.slug === slug);
  if (faixa.length < 2 || i < 0) return { anterior, proximo };
  const nav = (/** @type {{ slug: string, nome: string } | undefined} */ e) => (e ? { slug: e.slug, nome: e.nome } : null);
  return { anterior: nav(faixa[i - 1]), proximo: nav(faixa[i + 1]) };
}

/**
 * O ÍNDICE da galeria por capítulos: um cartão por subpasta de primeiro nível.
 * Uma chamada à API (a lista de capítulos, guardada 10 min) mais o resumo do
 * cache — nenhuma listagem de fotos.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext | undefined} ctx
 * @param {{ event: Evento, slug: string, alvo: any, dono: boolean, nonce: string, atualizar: boolean, volta: string }} o
 */
async function respondeIndiceDaGaleria(request, env, ctx, o) {
  const { event, slug, alvo, dono, nonce, atualizar, volta } = o;
  if (atualizar) return redirect(volta);
  const ocultas = normalizaOcultas(event.fotosOcultas);
  const resumo = comDatasDoDono(await lerResumo(alvo.raiz.id, env), alvo.caps.caps, event.datasEventos);
  const conta = contaAberturaDaGaleria(request, env, ctx, slug, !dono && alvo.caps.caps.length > 0, '');
  if (new URL(request.url).searchParams.has('abriu')) return respostaDaAbertura(conta.cookies);
  const indexavel = !dono && !ehPrevia(env) && galeriaIndexavel(event) && alvo.caps.caps.length > 0;
  // Busca pelo rosto (v3.2): o token do formulário só sai quando a busca vale.
  // Quem entrou pela senha da prévia testa as duas buscas antes do lançamento.
  const previa = !dono && !albumLancado(event) && await temPrevia(request, env, event);
  // `idx` (v3.8.3): quando o indexador mandou fotos novas pela última vez. O
  // aparelho com "minhas fotos" mais antigas que isso atualiza a lista.
  let idxRosto = 0;
  // No evento só para aprovados, chegar aqui já é ter acesso (podeVerGaleria).
  const liberado = dono || previa || exigeAprovacao(event);
  if (buscaRostoAtiva(env, event, liberado)) { try { idxRosto = Number(await env.FOTOS.get(`rosto-novas:${slug}`, { cacheTtl: 60 })) || 0; } catch { idxRosto = 0; } }
  const rosto = buscaRostoAtiva(env, event, liberado) ? { token: await mintFormToken(env, 'busca-rosto'), idx: idxRosto } : null;
  const busca = buscaTextoAtiva(env, event, liberado);
  // As capas levam a assinatura do site no endereço (v3.8.8, foto-rota.js).
  const assina = await assinadorDeFotos(signingSecret(env), slug, idsDeFotoDoIndice(event, resumo));
  // Com o envio pelo site ligado, "Mandar suas fotos" leva à página dele.
  const envioSite = albumRecebeEnvio(env, event) ? `${baseDaGaleria(slug, new URL(request.url).hostname)}/enviar` : '';
  // Os eventos só para a turma (v6.3.0) que aparecem neste álbum: o cartão com
  // cadeado, sem foto (src/ui/album.js, cartaoFechadoHTML).
  const host = new URL(request.url).hostname;
  const fechados = (await eventosFechadosDe(env, event)).map(f => ({ slug: String(f.slug), titulo: String(f.title || f.slug), data: String(f.date || ''), href: baseDaGaleria(String(f.slug), host) }));
  // Busca pelo rosto ligada: a câmera abre só nesta página (camera=(self)).
  const opcoesCam = rosto ? { camera: true } : undefined;
  const pagina = galeriaIndiceHTML({ event, caps: alvo.caps, resumo, ocultas, dono, indexavel, nonce, rosto, busca, host, assina, envioSite, acessoComo: await quemEntrou(request, env, event, dono), fechados, contas: !!event.pixChave && await contasPublicadas(env) });
  const corpo = conta.avisa ? comAvisoDeAbertura(pagina, nonce) : pagina;
  /** @type {Response} */
  let res;
  if (dono || isRestrictedAccess(event) || exigeAprovacao(event)) {
    res = adminHtml(corpo, 200, nonce, opcoesCam);
  } else {
    res = html(corpo, 200, nonce, opcoesCam);
    res.headers.set('Cache-Control', 'private, no-cache');
    if (!indexavel) res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  for (const c of conta.cookies) res.headers.append('Set-Cookie', c);
  return res;
}

/**
 * Conta uma abertura da galeria (`galeria_views:<slug>`), com a mesma noção
 * de "visita" da página do projeto: um navegador por hora, por projeto
 * (cookie `gv_<slug>`, preso ao caminho da galeria). O dono e o HEAD não
 * contam, nem robôs conhecidos (`ehRobo`). A página buscada antes do clique
 * também não: ela avisa quando abrir (`avisa`, busca-antecipada.js). Com
 * capítulos, conta também `galeria_views:<slug>:<capítulo>`.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext | undefined} ctx
 * @param {string} slug
 * @param {boolean} pode visitante com a lista carregada
 * @param {string} [capSlug]
 * @returns {{ cookies: string[], avisa: boolean }} os Set-Cookie a pôr na resposta
 */
function contaAberturaDaGaleria(request, env, ctx, slug, pode, capSlug = '') {
  if (!pode || request.method !== 'GET') return { cookies: [], avisa: false };
  // Robô conhecido não abre galeria: o Google rastreia `/galeria/<slug>` desde a
  // v3 e cada rastreio virava uma "abertura" (e a taxa passava de 100%). O
  // indexador do próprio site, com o token dele, também não (13/12/2026).
  if (ehRobo(request) || indexadorAutorizado(request, env)) return { cookies: [], avisa: false };
  const cookies = request.headers.get('Cookie') || '';
  /** @type {[contador: string, cookie: string][]} */
  const falta = [];
  // O caminho do cookie é o da galeria NESTE endereço (13/12/2026): no domínio
  // do álbum ela mora em "/" e "/<evento>", e o cookie preso a /galeria/<slug>
  // nunca voltava — cada página aberta no entrenos2026.com contava de novo.
  const base = baseDaGaleria(slug, new URL(request.url).hostname);
  // O projeto: uma abertura por navegador por hora, na página inicial ou em
  // qualquer capítulo.
  const nome = `gv_${slug}`;
  if (!cookies.includes(`${nome}=1`)) {
    falta.push([`galeria_views:${slug}`, `${nome}=1; Max-Age=3600; Path=${base || '/'}; SameSite=Lax; Secure`]);
  }
  // O capítulo: a mesma regra, com o cookie preso ao caminho dele. O "_" nunca
  // existe num slug, então projeto+capítulo não se confundem.
  if (capSlug) {
    const nomeCap = `gv_${slug}_${capSlug}`;
    if (!cookies.includes(`${nomeCap}=1`)) {
      falta.push([`galeria_views:${slug}:${capSlug}`, `${nomeCap}=1; Max-Age=3600; Path=${base}/${capSlug}; SameSite=Lax; Secure`]);
    }
  }
  if (ehDeAntemao(request)) return { cookies: [], avisa: falta.length > 0 };
  for (const [contador] of falta) bumpCounter(env, ctx || null, contador);
  return { cookies: falta.map(f => f[1]), avisa: false };
}

/**
 * Download de uma foto da galeria. Proxy de propósito, e não link direto:
 * (1) o arquivo sai pela Drive API, que leva a chave — ela não pode ir para a
 * página; (2) o `Content-Disposition` é nosso e leva o nome EXATO do arquivo
 * no Drive; (3) sendo da mesma origem, o iPhone consegue montar o arquivo e
 * oferecer "Salvar no Fotos" (Web Share) sem trocar o nome nem os bytes.
 *
 * O site não altera o arquivo, com UMA exceção (02/12/2026, pedido do dono):
 * na foto JPEG, os campos de DATA do EXIF/XMP viram a data do download, no
 * lugar e com o mesmo tamanho, para a foto entrar no rolo do celular no dia
 * em que foi baixada (data-download.js). O resto passa byte a byte.
 *  - `v=max`: o original da pasta do projeto.
 *  - `v=redes`: o arquivo de mesmo nome (sem extensão) da pasta do Instagram
 *    do projeto (`driveUrlInstagram`), já pronto — sem versão, é 404.
 *
 * Só entrega arquivo que ESTÁ na pasta do projeto (`max`) ou na pasta do
 * Instagram DO MESMO projeto (`redes`) — sem essa checagem, o Worker viraria um
 * proxy aberto para qualquer arquivo público do Drive. O `<id>` da rota é
 * sempre o da foto da galeria; o id do arquivo do Instagram vem da listagem,
 * nunca do pedido.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {URL} url
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug] capítulo da foto (projeto com capítulos): só a pasta DELE é lida
 */
export async function handleGaleriaBaixar(request, env, slug, fileId, url, ctx, capSlug = '') {
  const res = await baixaDaGaleria(request, env, slug, fileId, url, ctx, capSlug);
  // Toda resposta do proxy, 200, erro ou 429: nada daqui vai para o índice (nem
  // para o Google Imagens). O Disallow do robots.txt evita o pedido; isto
  // cobre quem chega por link de fora sem ter lido o robots.txt.
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * O link de download de antes dos capítulos (`/galeria/<projeto>/baixar/<id>`),
 * que dava 404 depois que o dono ligava os capítulos (#266). A lista durável
 * (D1) diz em que pasta a foto está e a resposta só REDIRECIONA para a rota do
 * capítulo, que refaz todas as checagens (portão, ocultas, limite). Foto fora
 * da lista, oculta ou sem D1: 404, como antes.
 * @param {Request} request
 * @param {Env} env
 * @param {Evento} event
 * @param {string} fileId
 * @param {URL} url
 * @param {ExecutionContext} [ctx]
 */
async function linkAntigoDeDownload(request, env, event, fileId, url, ctx) {
  const dono = await verifySession(env, request);
  if (!dono) {
    if (normalizaOcultas(event.fotosOcultas).includes(fileId)) return notFound();
    const limite = await takeToken(env, request.headers.get('CF-Connecting-IP') || 'unknown', 'galeria-baixar', GALERIA_BAIXAR_BUCKET);
    if (!limite.ok) return tooManyRequests(limite.retryAfter);
  }
  const pastas = await pastasComArquivo(env, event.slug, fileId);
  if (!pastas.length) return notFound();
  const alvo = await alvoDaGaleria(env, event, '', false, ctx);
  const cap = alvo.kind === 'ok' && alvo.caps ? alvo.caps.caps.find(c => pastas.includes(c.id)) : undefined;
  if (!cap) return notFound();
  const destino = new URL(`${baseDaGaleria(event.slug, url.hostname)}/${cap.slug}/baixar/${fileId}`, url.origin);
  for (const k of ['v', 'p']) {
    const v = url.searchParams.get(k);
    if (v) destino.searchParams.set(k, v);
  }
  // 302 e sem guardar: a foto pode mudar de capítulo, ou o dono desligá-los.
  return new Response(null, { status: 302, headers: { Location: destino.pathname + destino.search, 'Cache-Control': 'no-store' } });
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {URL} url
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug]
 */
async function baixaDaGaleria(request, env, slug, fileId, url, ctx, capSlug = '') {
  if (!await podeVerGaleria(request, env, slug)) return await semAcesso(request, env, slug, { arquivo: true });
  if (!idDriveValido(fileId)) return notFound();
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !pastaDoDrive(event.driveUrl)) return notFound();
  // Projeto com capítulos: o download SÓ vale com o capítulo na rota (a foto é
  // procurada na pasta dele, nunca numa pasta que o navegador mandou). Sem
  // capítulos, a rota com capítulo não existe. As ocultas/remoção/favoritas
  // seguem por id de foto no projeto. O link antigo, de antes dos capítulos,
  // é levado ao capítulo onde a foto está (#266).
  if (event.galeriaCapitulos && !capSlug) return linkAntigoDeDownload(request, env, event, fileId, url, ctx);
  if (!event.galeriaCapitulos && capSlug) return notFound();
  const variante = url.searchParams.get('v') === 'redes' ? 'redes' : 'max';
  // "Para redes" sem pasta do Instagram no projeto (ou com a MESMA pasta da
  // galeria): não existe. Antes de qualquer chamada ao Google.
  const pastaIg = variante === 'redes' ? pastaInstagram(event) : null;
  if (variante === 'redes' && !pastaIg) return notFound();

  // Limite por IP, ANTES de qualquer leitura do Drive: é a cota do Google e os
  // 10 ms de CPU que ele protege. O dono (logado) não passa por aqui. Custa uma
  // subrequisição (a ficha). Se o Durable Object estiver fora, takeToken falha
  // ABERTO, como no portão: uma pane nossa não pode tirar a foto de quem a quer.
  const dono = await verifySession(env, request);
  if (!dono) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limite = await takeToken(env, ip, 'galeria-baixar', GALERIA_BAIXAR_BUCKET);
    if (!limite.ok) return tooManyRequests(limite.retryAfter);
  }

  /** @type {import('./drive.js').ListagemDrive} */
  let listagem;
  const alvoLista = await alvoDaGaleria(env, event, capSlug, false, ctx);
  if (alvoLista.kind === 'nao') return notFound();
  if (alvoLista.kind === 'erro') return alvoLista.codigo === 'limite' || alvoLista.codigo === 'carregando' ? erroDriveNoDownload(request, new DriveError(alvoLista.codigo, alvoLista.mensagem)) : erroDownload(request, alvoLista.mensagem, 502);
  if (!alvoLista.pasta) return notFound();
  const capitulo = alvoLista.capitulo;
  try {
    listagem = await listaPasta(env, alvoLista.pasta, { ctx, ...opcoesDaLista(event, alvoLista.maxChamadas, alvoLista.capitulo) });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return erroDriveNoDownload(request, e);
  }
  // `foto` é o item da galeria (foto ou vídeo); `arquivo` é o que se entrega —
  // o próprio item ou, no Live Photo, o vídeo dele (item 1f).
  const achado = achaArquivo(listagem, fileId);
  if (!achado) return notFound();
  const foto = achado.foto;
  // Foto oculta é, para o público, foto que não existe (e o vídeo do Live
  // Photo some junto com a foto). O dono e a editora, que a veem na página,
  // ainda baixam.
  const oculta = normalizaOcultas(event.fotosOcultas).includes(foto[0]);
  if (oculta && !dono && !await temEditora(request, env, event)) return notFound();
  // O Live Photo e o vídeo não têm versão "para redes".
  if (pastaIg && (achado.live || ehVideo(foto))) return notFound();

  // O arquivo a servir: o próprio (max) ou o par da pasta do Instagram (redes).
  let alvoFoto = achado.arquivo;
  let origem = listagem;
  if (pastaIg) {
    try {
      origem = await listaPasta(env, pastaIg, { ctx, maxChamadas: planoPago(env) ? GALERIA_MAX_CHAMADAS_IG_PAGO : GALERIA_MAX_CHAMADAS_IG, ...politicaDoInstagram(event) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      return erroDriveNoDownload(request, e);
    }
    const par = (await casaRedesCacheado(capitulo ? comPrefixoDeCapitulo(listagem, capitulo.bruto) : listagem, origem)).get(fileId);
    // Sem par, ou (defesa em profundidade) par que não está na listagem da
    // pasta do Instagram: 404, sem buscar nada.
    if (!par || !achaFoto(origem, par[0])) return notFound();
    alvoFoto = par;
  }

  /** @type {Record<string, string>} */
  const headers = {};
  const alvo = urlOriginal(alvoFoto[0], (env.GOOGLE_DRIVE_API_KEY || '').trim());
  const rk = origem.rk && origem.rk[alvoFoto[0]];
  if (rk) headers['X-Goog-Drive-Resource-Keys'] = `${alvoFoto[0]}/${rk}`;

  // O prazo vale só até chegarem os cabeçalhos: um original de 40 MB num
  // celular lento leva mais que isso para ATRAVESSAR, e cortar no meio
  // entregaria arquivo truncado.
  // `p=1` ("pronto?", item 1g): o script da página pergunta antes de baixar,
  // para a fila automática não puxar o arquivo duas vezes. Pede só o primeiro
  // byte (Range) e responde 204; as checagens e o limite por IP são os mesmos.
  const sonda = url.searchParams.get('p') === '1';
  // A sonda de um original que já está no R2 nem chega ao Google: o download
  // que vem em seguida sai do R2 (logo abaixo). Antes ela ia ao Drive sempre —
  // uma chamada à toa por foto, justamente no pico.
  if (sonda && await originalNoR2(env, alvoFoto[0])) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  // Com o R2 (v3.8.3): o original que já foi baixado uma vez sai de lá. O
  // Google nem é chamado (é ele que trava com muita gente baixando).
  const doR2 = sonda ? null : await originalDoR2(env, alvoFoto[0]);
  const buscaArquivo = async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      return await fetch(alvo, { headers: sonda ? { ...headers, Range: 'bytes=0-0' } : headers, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  };
  /** @type {Response} */
  let up;
  if (doR2) {
    up = new Response(doR2.body, { headers: { 'Content-Type': doR2.tipo, ...(doR2.size ? { 'Content-Length': String(doR2.size) } : {}) } });
  } else try {
    up = await buscaArquivo();
  } catch {
    return erroDownload(request, 'O Google não respondeu a tempo. Tente de novo.', 504);
  }
  // Sob pico o Google responde 403 `downloadQuotaExceeded`/`rateLimitExceeded`
  // ou 429 (arquivo muito baixado). UMA nova tentativa curta, com jitter; se
  // ainda recusar, a resposta é "ocupado" — nunca o erro cru do Google.
  /** @type {import('./drive.js').DriveError | null} */
  let falha = null;
  if (!up.ok) {
    falha = await erroDaApi(up);
    if (falha.codigo === 'limite') {
      await new Promise(r => setTimeout(r, DOWNLOAD_RETENTATIVA_MS + Math.floor(Math.random() * DOWNLOAD_RETENTATIVA_MS)));
      try {
        up = await buscaArquivo();
        falha = up.ok ? null : await erroDaApi(up);
      } catch {
        return erroDownload(request, 'O Google não respondeu a tempo. Tente de novo.', 504);
      }
    }
  }
  if (falha) {
    if (falha.codigo === 'limite') return downloadOcupado(request);
    return erroDownload(request, falha.message, up.status === 404 ? 404 : 502);
  }
  if (sonda) {
    try { await up.body?.cancel(); } catch { /* o corpo de 1 byte não importa */ }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }

  const tipo = (up.headers.get('Content-Type') || 'application/octet-stream').split(';')[0].trim();
  // O nome EXATO que o arquivo tem no Drive (padrão) — sem prefixo, sem troca
  // de extensão, sem limpeza. O `Content-Disposition` o leva em UTF-8 (filename*)
  // e o navegador tira sozinho o que o sistema de arquivos não aceita.
  // Com "Nomes amigáveis nos downloads" ligado no projeto, só o NOME muda
  // (nomes.js, calculado aqui a partir da listagem, nunca do cliente). Os pixels
  // são sempre os do Drive; no JPEG, mais abaixo, só as datas mudam.
  // (O vídeo do Live Photo leva o nome amigável da foto, com a extensão dele.)
  const nome = event.nomesAmigaveis
    ? nomeAmigavel(listagem, { titulo: event.title, capitulo: capitulo ? capitulo.nome : '' }, foto[0], alvoFoto[3]) || alvoFoto[3]
    : alvoFoto[3];
  const h = new Headers(dataSecurityHeaders(tipo, { store: true }));
  // `no-transform`: nenhum intermediário (CDN, operadora) pode recomprimir a foto.
  h.set('Cache-Control', 'private, no-transform, max-age=3600');
  h.set('Content-Disposition', contentDisposition(nome));
  // Lido pelo script da página para nomear o arquivo do "Salvar no Fotos".
  h.set('X-Nome-Arquivo', encodeURIComponent(nome));
  const tamanho = up.headers.get('Content-Length');
  if (tamanho) h.set('Content-Length', tamanho);
  // Corpo comprimido no caminho: o número é o do comprimido, e não o que sai daqui.
  const bytes = up.headers.get('Content-Encoding') ? 0 : Number(tamanho) || 0;
  // Quantas baixadas de cada versão por projeto (#235), no Durable Object —
  // nunca KV por visitante. O dono testando não conta, nem o pedido que não é
  // download (`c=0`: o botão Compartilhar do visualizador e a nova busca do
  // mesmo arquivo depois que o iPhone recusou "Salvar no Fotos" — a primeira
  // já contou). A marca só desliga a contagem: o arquivo servido, o limite por
  // IP e todas as checagens são os mesmos. Só o valor exato "0" vale.
  // Por foto (#265): na MESMA chamada ao objeto e no mesmo `put` — uma linha
  // por foto, não uma por visita, e nenhuma subrequisição a mais.
  if (!dono && url.searchParams.get('c') !== '0') bumpCounter(env, ctx || null, `${variante === 'max' ? 'baixar_max' : 'baixar_redes'}:${slug}`, 1, { slug, id: foto[0] });
  // Primeiro download deste arquivo com o R2 ligado: a cópia vai para lá.
  // Oculta não ganha cópia: ocultar apagou a de lá.
  if (!doR2 && !oculta && env.FOTOS_R2 && ctx) ctx.waitUntil(copiaOriginalParaR2(env, alvoFoto[0], alvo, headers, Number(tamanho) || 0, tipo, fetch, foto[0]));
  // A foto entra no rolo do celular no dia do download (as datas mudam; a
  // original vai num comentário do JPEG, e o tamanho acompanha).
  if (up.body && !achado.live && !ehVideo(foto) && ehJpeg(tipo, alvoFoto[3])) {
    const { corpo, extra } = await comDataDoDownload(up.body);
    if (tamanho && extra) h.set('Content-Length', String(Number(tamanho) + extra));
    return new Response(comTamanho(corpo, bytes && bytes + extra), { status: 200, headers: h });
  }
  // HEIC e RAW de celular: a data fica, a posição de onde a foto foi tirada sai.
  const formato = up.body && !achado.live && !ehVideo(foto) ? formatoComPosicao(tipo, alvoFoto[3]) : '';
  return new Response(formato && up.body ? comTamanho(await semPosicao(up.body, formato), bytes) : up.body, { status: 200, headers: h });
}

/**
 * O vídeo da galeria tocado no próprio site (v4.4.0), no player estilo reels:
 * um `<video>` comum no lugar do iframe do Drive. Mesmas checagens do
 * download (galeria visível, id na pasta DESTE projeto/capítulo, oculta é
 * 404, limite por IP antes do Drive), mais:
 *  - só vídeo que é item da galeria (o vídeo do Live Photo não toca aqui);
 *  - `Range` repassado (206 + `Content-Range`), para o player pular e o
 *    iPhone, que só toca com Range, funcionar;
 *  - sem `Content-Disposition` de anexo e sem contar como download;
 *  - o primeiro play (do byte 0) copia o vídeo para o R2, como o primeiro
 *    download — os seguintes saem de lá, sem o Google.
 * Qualquer erro aqui faz o player da página cair no iframe do Drive, que
 * continua liberado na CSP das páginas com vídeo.
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug]
 */
export async function handleGaleriaVideo(request, env, slug, fileId, ctx, capSlug = '') {
  const res = await videoDaGaleria(request, env, slug, fileId, ctx, capSlug);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (request.method === 'HEAD') return new Response(null, { status: res.status, headers: res.headers });
  return res;
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 * @param {string} fileId
 * @param {ExecutionContext} [ctx]
 * @param {string} [capSlug]
 */
async function videoDaGaleria(request, env, slug, fileId, ctx, capSlug = '') {
  // Diagnóstico (#vídeo travando, 01/12/2026): de onde o vídeo saiu e quanto
  // custou cada etapa, no Server-Timing e em X-Fonte (só números, nada do arquivo).
  const t0 = Date.now();
  /** @param {Response} res @param {string} fonte @param {number} tChecagem @param {number} [tFonte] */
  const marca = (res, fonte, tChecagem, tFonte = Date.now()) => {
    res.headers.set('X-Fonte', fonte);
    res.headers.set('Server-Timing', `checagem;dur=${tChecagem - t0}, ${fonte};dur=${tFonte - tChecagem}`);
    return res;
  };
  if (!await podeVerGaleria(request, env, slug)) return await semAcesso(request, env, slug, { arquivo: true });
  if (!idDriveValido(fileId)) return notFound();
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event || !pastaDoDrive(event.driveUrl)) return notFound();
  if (!!event.galeriaCapitulos !== !!capSlug) return notFound();
  const intervalo = intervaloPedido(request.headers.get('Range'));
  if (intervalo === 'invalido') return foraDoArquivo(0);

  const dono = await verifySession(env, request);
  // O limite por IP protege o Google: só é tomado antes de ir à lista da pasta
  // ou ao original. A versão leve (R2, src/video-leve.js) sai sem ele — o
  // player faz dezenas de pedidos com Range por vídeo.
  let limitado = !!dono;
  const limita = async () => {
    if (limitado) return null;
    limitado = true;
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limite = await takeToken(env, ip, 'galeria-video', GALERIA_BAIXAR_BUCKET);
    return limite.ok ? null : tooManyRequests(limite.retryAfter);
  };

  /** @type {any[]} */
  let video;
  /** @type {string} */
  let rk;
  const memo = achadoNaMemoria(slug, capSlug, fileId);
  if (memo) {
    video = memo.video;
    rk = memo.rk;
  } else {
    const barrado = await limita();
    if (barrado) return barrado;
    /** @type {import('./drive.js').ListagemDrive} */
    let listagem;
    const alvoLista = await alvoDaGaleria(env, event, capSlug, false, ctx);
    if (alvoLista.kind === 'nao') return notFound();
    if (alvoLista.kind === 'erro') return alvoLista.codigo === 'limite' || alvoLista.codigo === 'carregando' ? erroDriveNoDownload(request, new DriveError(alvoLista.codigo, alvoLista.mensagem)) : erroDownload(request, alvoLista.mensagem, 502);
    if (!alvoLista.pasta) return notFound();
    try {
      listagem = await listaPasta(env, alvoLista.pasta, { ctx, ...opcoesDaLista(event, alvoLista.maxChamadas, alvoLista.capitulo) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      return erroDriveNoDownload(request, e);
    }
    const achado = achaArquivo(listagem, fileId);
    if (!achado || achado.live || !ehVideo(achado.foto)) return notFound();
    video = achado.foto;
    rk = (listagem.rk && listagem.rk[video[0]]) || '';
    guardaAchado(slug, capSlug, fileId, video, rk);
  }
  const oculto = normalizaOcultas(event.fotosOcultas).includes(video[0]);
  if (oculto && !dono && !await temEditora(request, env, event)) return notFound();

  const tChecagem = Date.now();
  const q = qualidadeLeve(new URL(request.url).searchParams.get('q'));
  if (q) {
    const leve = await videoDoR2(env, video[0], intervalo, chaveLeve(video[0], q));
    if (leve === 'fora') return foraDoArquivo(0);
    if (leve) return marca(respostaDeVideo(leve.body, leve.tipo, leve.total, leve.fatia), 'leve', tChecagem);
  }
  const barrado = await limita();
  if (barrado) return barrado;
  const doR2 = await videoDoR2(env, video[0], intervalo);
  if (doR2 === 'fora') return foraDoArquivo(Number(video[4]) || 0);
  if (doR2) {
    return marca(respostaDeVideo(doR2.body, doR2.tipo, doR2.total, doR2.fatia), 'r2', tChecagem);
  }

  /** @type {Record<string, string>} */
  const headers = {};
  const alvo = urlOriginal(video[0], (env.GOOGLE_DRIVE_API_KEY || '').trim());
  if (rk) headers['X-Goog-Drive-Resource-Keys'] = `${video[0]}/${rk}`;
  // O Range que vai ao Google é o que ESTE código montou a partir do
  // intervalo lido, nunca o cabeçalho cru do visitante.
  const range = !intervalo ? '' : 'suffix' in intervalo ? `bytes=-${intervalo.suffix}` : `bytes=${intervalo.offset}-${intervalo.length === undefined ? '' : intervalo.offset + intervalo.length - 1}`;
  const busca = async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      return await fetch(alvo, { headers: range ? { ...headers, Range: range } : headers, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  };
  /** @type {Response} */
  let up;
  try {
    up = await busca();
  } catch {
    return erroDownload(request, 'O Google não respondeu a tempo. Tente de novo.', 504);
  }
  if (up.status === 416) {
    try { await up.body?.cancel(); } catch { /* sem corpo útil */ }
    return foraDoArquivo(Number(video[4]) || 0);
  }
  if (!up.ok) {
    const falha = await erroDaApi(up);
    if (falha.codigo === 'limite') return downloadOcupado(request, 'Muita gente vendo este vídeo agora. Tente de novo em alguns minutos.');
    return erroDownload(request, falha.message, up.status === 404 ? 404 : 502);
  }
  const tipo = (up.headers.get('Content-Type') || 'application/octet-stream').split(';')[0].trim();
  const h = new Headers(dataSecurityHeaders(tipo, { store: true }));
  h.set('Cache-Control', 'private, no-transform, max-age=3600');
  h.set('Accept-Ranges', 'bytes');
  for (const k of ['Content-Length', 'Content-Range']) {
    const v = up.headers.get(k);
    if (v) h.set(k, v);
  }
  // Primeiro play (do começo do arquivo), sem cópia no R2: a cópia vai para
  // lá, como no primeiro download. Pulo para o meio não copia (não dispara
  // várias cópias do mesmo vídeo).
  // O Safari abre com "bytes=0-1" (só para ver se o servidor aceita Range)
  // e logo pede o resto: a sonda de 2 bytes não dispara cópia.
  const doComeco = !intervalo || ('offset' in intervalo && intervalo.offset === 0 && (intervalo.length === undefined || intervalo.length > 2));
  const total = totalDoArquivo(up) || Number(video[4]) || 0;
  // O workflow das versões leves (src/video-leve.js) baixa o vídeo inteiro
  // para converter: isso não é um play, e não pode encher o R2 de originais.
  if (doComeco && !oculto && env.FOTOS_R2 && ctx && !indexadorAutorizado(request, env)) ctx.waitUntil(copiaOriginalParaR2(env, video[0], alvo, headers, total, tipo));
  return marca(new Response(up.body, { status: up.status === 206 ? 206 : 200, headers: h }), 'drive', tChecagem);
}

/**
 * Tamanho total do arquivo pela resposta do Google: o "/total" do
 * `Content-Range` (206) ou o `Content-Length` (200).
 * @param {Response} up
 */
function totalDoArquivo(up) {
  const cr = up.headers.get('Content-Range') || '';
  const m = /\/(\d+)$/.exec(cr);
  if (m) return Number(m[1]);
  return up.status === 200 ? Number(up.headers.get('Content-Length')) || 0 : 0;
}

/**
 * @param {ReadableStream} body
 * @param {string} tipo
 * @param {number} total
 * @param {{ inicio: number, fim: number } | null} fatia
 */
function respostaDeVideo(body, tipo, total, fatia) {
  const h = new Headers(dataSecurityHeaders(tipo, { store: true }));
  h.set('Cache-Control', 'private, no-transform, max-age=3600');
  h.set('Accept-Ranges', 'bytes');
  if (fatia) {
    h.set('Content-Range', `bytes ${fatia.inicio}-${fatia.fim}/${total}`);
    h.set('Content-Length', String(fatia.fim - fatia.inicio + 1));
    return new Response(body, { status: 206, headers: h });
  }
  if (total) h.set('Content-Length', String(total));
  return new Response(body, { status: 200, headers: h });
}

/** 416: o trecho pedido não existe no arquivo. @param {number} total */
function foraDoArquivo(total) {
  const h = new Headers(dataSecurityHeaders('text/plain; charset=utf-8'));
  if (total) h.set('Content-Range', `bytes */${total}`);
  return new Response(null, { status: 416, headers: h });
}

/**
 * "Muita gente baixando esta foto agora" (item 1g): 503 com `Retry-After`
 * sugerido entre DOWNLOAD_OCUPADO_MIN_S e DOWNLOAD_OCUPADO_MAX_S, com jitter
 * (200 pessoas na fila não voltam no mesmo segundo). O corpo JSON leva o mesmo
 * número em `retryAfter` e a marca `ocupado`, que o script da página usa para
 * montar a fila; quem navegou até aqui vê uma página comum.
 * @param {Request} request
 * @param {string} [mensagem]
 * @param {number} [retryAfter]
 */
function downloadOcupado(request, mensagem = 'Muita gente baixando esta foto agora. Tente de novo em alguns minutos.', retryAfter = 0) {
  const espera = retryAfter || DOWNLOAD_OCUPADO_MIN_S + Math.floor(Math.random() * (DOWNLOAD_OCUPADO_MAX_S - DOWNLOAD_OCUPADO_MIN_S + 1));
  const res = (request.headers.get('Accept') || '').includes('text/html')
    ? errorPage('Ops', escape(mensagem), 503)
    : jsonOk({ error: mensagem, ocupado: true, retryAfter: espera }, 503);
  res.headers.set('Retry-After', String(espera));
  return res;
}

/**
 * Falha de DriveError ao preparar um download: "ocupado" para limite do Google
 * e para a lista ainda carregando pela primeira vez; 502 para o resto.
 * @param {Request} request
 * @param {import('./drive.js').DriveError} e
 */
function erroDriveNoDownload(request, e) {
  if (e.codigo === 'limite') return downloadOcupado(request);
  if (e.codigo === 'carregando') return downloadOcupado(request, 'As fotos estão sendo carregadas. Tente de novo em instantes.', 5);
  return erroDownload(request, e.message, 502);
}

/**
 * Erro de download: página para quem abriu o link (navegação), JSON para o
 * script que montava o "Salvar no Fotos" (iPhone).
 * @param {Request} request
 * @param {string} mensagem
 * @param {number} status
 */
function erroDownload(request, mensagem, status) {
  if ((request.headers.get('Accept') || '').includes('text/html')) {
    return errorPage('Ops', escape(mensagem), status);
  }
  return jsonErr(mensagem, status);
}
