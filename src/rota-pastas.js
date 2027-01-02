// O painel olhando a pasta do Drive: links, fotos para capa, as que sumiram e o
// QR do projeto.

import { listaApagadas, opcoesDaLista } from './sumiram.js';
import { getEvents } from './projetos.js';
import { origemDoAlbum, enderecoDoAlbum, marcaDoAlbum } from './albuns.js';
import { exigeAprovacao } from './termos.js';
import { SUMIRAM_RETENCAO_DIAS, PALETA_ALBUM } from './config.js';
import { checkAuth, jsonOk, jsonErr, SITE_URL } from './respostas.js';
import { pastaDoDrive, alvoDaGaleria, DriveError, arvoreDePastas, fotosSoltas, listaPasta, ehVideo, semOcultas, normalizaOcultas } from './drive.js';
import { urlDaPasta } from './rota-envio.js';
import { CAP_SLUG_RE } from './galeria-acesso.js';
import { comChaveDaFoto } from './foto-copias.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

/**
 * "Fotos apagadas recentemente" de um projeto (últimos 30 dias; ver
 * src/sumiram.js e migrations/0004). Só o dono.
 * @param {Request} request
 * @param {import('./tipos.js').Env} env
 * @param {URL} url
 */
export async function handleGaleriaApagadas(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const events = await getEvents(env, true);
  if (!events.some(e => e.slug === slug)) return jsonErr('Projeto não encontrado.', 404);
  return jsonOk({ slug, retencaoDias: SUMIRAM_RETENCAO_DIAS, fotos: await listaApagadas(env, slug) });
}

// ---------------------------------------------------------------------------
// API: QR code do projeto (v3.1, #251)
// ---------------------------------------------------------------------------
// O link público da galeria do projeto (o ÍNDICE de eventos quando a galeria é
// por capítulos) ou o de um capítulo, com a marca e a cor do álbum: quem
// desenha é o navegador do dono (src/navegador/qr.js). Sem `cap`, devolve também a
// lista de capítulos (nome e slug) para o seletor — uma leitura do índice, que
// já vem do cache. Projeto sem pasta do Drive não tem galeria: o QR leva à
// página do projeto.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleQr(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const capSlug = String(url.searchParams.get('cap') || '');
  const events = await getEvents(env, true);
  const event = events.find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const titulo = String(event.title || slug);
  const temGaleria = !!pastaDoDrive(event.driveUrl);
  /** @type {{ slug: string, nome: string }[]} */
  let capitulos = [];
  let nomeCap = '';
  if (temGaleria && event.galeriaCapitulos) {
    const alvo = await alvoDaGaleria(env, event, capSlug, false, undefined);
    if (alvo.kind === 'nao') return jsonErr('Capítulo não encontrado.', 404);
    if (alvo.kind === 'ok' && alvo.caps) {
      if (!capSlug) capitulos = alvo.caps.caps.map(c => ({ slug: c.slug, nome: c.nome }));
      else if (alvo.capitulo) nomeCap = alvo.capitulo.nome;
    }
    // Drive fora do ar: o QR do índice continua valendo, só sem a lista.
  } else if (capSlug) {
    return jsonErr('Este projeto não tem galeria por capítulos.', 404);
  }
  const caminho = !temGaleria ? `/${slug}` : capSlug ? `/galeria/${slug}/${capSlug}` : `/galeria/${slug}`;
  // O QR da galeria de um álbum com domínio próprio leva ao domínio dele.
  const alvoUrl = temGaleria && !capSlug ? enderecoDoAlbum(slug) : (temGaleria ? origemDoAlbum(slug) : SITE_URL) + caminho;
  const marca = marcaDoAlbum(slug);
  return jsonOk({
    slug, url: alvoUrl, titulo: nomeCap ? `${titulo} · ${nomeCap}` : titulo,
    destino: !temGaleria ? 'projeto' : capSlug ? 'capitulo' : event.galeriaCapitulos ? 'indice' : 'galeria',
    icone: marca ? marca.apple : '/icon-512.png', cor: marca ? PALETA_ALBUM.azul : '#141414', capitulos,
  });
}

// ---------------------------------------------------------------------------
// API: "Pastas no Drive…" do painel (v6.4.0)
// ---------------------------------------------------------------------------
// Os links de tudo de um projeto, à mão do dono: a pasta do Drive, cada
// capítulo e as pastas de quem sobe dentro dele (arvoreDePastas, lida na hora),
// as pastas "para redes" e de vídeos, e o endereço público. No evento só para
// aprovados, também as duas páginas de aprovar: a do dono (aqui) e a da
// editora (no domínio do álbum, com a senha dela). Só o dono: a pasta de um
// evento só para aprovados é aberta a quem tem o link, e o link nunca aparece
// no site (.claude/rules/acesso.md).
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handlePastas(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const event = (await getEvents(env, true)).find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const aprovacao = exigeAprovacao(event);
  const raiz = pastaDoDrive(event.driveUrl);
  /** @type {{ rotulo: string, url: string }[]} */
  const site = [];
  if (raiz) site.push({ rotulo: aprovacao ? 'Página da festa (o pedido de acesso)' : 'Galeria no site', url: enderecoDoAlbum(slug) });
  if (aprovacao) {
    site.push({ rotulo: 'Pedidos de acesso: você aprova aqui', url: `${SITE_URL}/acesso/${slug}` });
    const origem = origemDoAlbum(slug);
    if (origem !== SITE_URL) site.push({ rotulo: 'Pedidos de acesso: a editora aprova aqui (senha dela)', url: `${origem}/acesso/${slug}` });
  }
  /** @type {{ rotulo: string, url: string }[]} */
  const outras = [];
  const ig = pastaDoDrive(event.driveUrlInstagram);
  if (ig) outras.push({ rotulo: 'Pasta "para redes"', url: urlDaPasta(ig) });
  const videos = pastaDoDrive(event.driveUrlVideos);
  if (videos) outras.push({ rotulo: 'Pasta dos vídeos', url: urlDaPasta(videos) });
  /** @type {{ nome: string, url: string, aberta: boolean, falhou: boolean, filhas: { nome: string, url: string }[] }[]} */
  let itens = [];
  let truncada = false;
  let erro = '';
  // Fotos na raiz de uma galeria por capítulos: não aparecem no site (#266).
  let soltas = 0;
  let soltasMais = false;
  if (raiz) {
    try {
      const [a, s] = await Promise.all([
        arvoreDePastas(env, raiz),
        // Só um aviso: se falhar, a janela abre sem ele.
        event.galeriaCapitulos === true ? fotosSoltas(env, raiz).catch(() => null) : null,
      ]);
      if (s) { soltas = s.n; soltasMais = s.mais; }
      truncada = a.truncada;
      itens = a.itens.map(p => ({
        nome: p.nome, url: urlDaPasta(p), aberta: p.aberta, falhou: !!p.falhou,
        filhas: p.filhas.map(f => ({ nome: f.nome, url: urlDaPasta(f) })),
      }));
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      erro = e.message;
    }
  }
  const res = jsonOk({
    slug, titulo: String(event.title || slug), aprovacao,
    raiz: raiz ? urlDaPasta(raiz) : '', site, outras, itens, truncada, erro, soltas, soltasMais,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

// ---------------------------------------------------------------------------
// API: "Escolher do Drive" (#217): as fotos da pasta, para o dono pôr as capas
// ---------------------------------------------------------------------------
// Lê a MESMA listagem da galeria (memória, cache ou D1): abrir a janela não
// custa uma releitura do Drive. Só fotos: vídeo não é capa. As ocultas ficam de
// fora, porque a capa aparece na home e no cartão do link. Com capítulos, a
// primeira chamada devolve os capítulos e a página escolhe um.
/** Fotos por resposta: a janela pede mais conforme o dono rola. */
export const PASTA_FOTOS_POR_VEZ = 120;
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 * @param {ExecutionContext} ctx
 */
export async function handlePastaFotos(request, env, url, ctx) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = String(url.searchParams.get('slug') || '');
  const cap = String(url.searchParams.get('cap') || '');
  if (cap && !CAP_SLUG_RE.test(cap)) return jsonErr('Capítulo inválido.', 400);
  const de = Math.max(0, Math.floor(Number(url.searchParams.get('de')) || 0));
  const event = (await getEvents(env, true)).find(e => e.slug === slug);
  if (!event) return jsonErr('Projeto não encontrado.', 404);
  const alvo = await alvoDaGaleria(env, event, cap, false, ctx);
  if (alvo.kind === 'nao') return jsonErr('Capítulo não encontrado.', 404);
  if (alvo.kind === 'erro') return jsonErr(alvo.mensagem, 502);
  const caps = alvo.caps ? alvo.caps.caps.map(c => ({ slug: c.slug, nome: c.nome })) : [];
  /** @type {{ id: string, k: string, nome: string }[]} */
  let fotos = [];
  let total = 0;
  if (alvo.pasta) {
    let listagem;
    try {
      listagem = await listaPasta(env, alvo.pasta, { ctx, ...opcoesDaLista(event, alvo.maxChamadas, alvo.capitulo) });
    } catch (e) {
      if (!(e instanceof DriveError)) throw e;
      return jsonErr(e.message, 502);
    }
    const todas = semOcultas(listagem, normalizaOcultas(event.fotosOcultas)).secoes
      .flatMap(s => s.fotos.filter(f => !ehVideo(f)).map(f => ({ id: f[0], nome: s.caminho })));
    total = todas.length;
    fotos = await comChaveDaFoto(env, slug, todas.slice(de, de + PASTA_FOTOS_POR_VEZ));
  }
  const res = jsonOk({ caps, fotos, total, proximo: de + fotos.length < total ? de + fotos.length : null });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
