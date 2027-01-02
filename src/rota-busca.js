// Rotas da busca pelo rosto e por texto, e as que o indexador chama.

import { verifySession } from './sessao.js';
import { exigeAprovacao } from './termos.js';
import { getEvents } from './projetos.js';
import { validateSlug } from './slug.js';
import { albumLancado, paiDoAlbum, origemDoAlbum } from './albuns.js';
import { checkRateLimit, takeToken, devolveToken } from './limites.js';
import { noteDegraded, errMessage } from './degradacao.js';
import { sendSaidasAlert, sendModeracaoEmail } from './email.js';
import { temAcesso } from './acesso.js';
import { signingSecret, verifyTurnstile, tooManyRequests, readJsonBody, jsonOk, jsonErr, notFound, checkAuth } from './respostas.js';
import { temPrevia, temEditora } from './rota-previa.js';
import { portaoDoProjeto } from './rota-entrada.js';
import { registraSaida, geracaoDoIndice, listaSaidas, indiceSeraApagadoEm, desfazUmaSaida, temIndiceDeRosto } from './saidas.js';
import { normalizaOcultas, normalizaCreditos, parseCreditos } from './drive.js';
import {
  credAws, imagemValida, buscaPorRosto, atualizaPorFaces, sairDaBusca, saiuDaBusca, ehAcelerado, imagensDaBusca, uneBuscasDeRosto, precisaOutraEtapa,
} from './rosto.js';
import {
  ajusteDoAlbum, comOAlbumDeHoje, termosDaBusca, buscaNasFotos, leEstadoDoIndexador, gravaEstadoDoIndexador, leResumoDoIndexador,
  gravaVistoDoIndexador, normalizaBuscaLeituras, errosDoIndexadorLimpos, gravaErrosDoIndexador, leErrosDoIndexador, itemDaBusca,
} from './busca.js';
import { verifyToken, HONEYPOT_FIELD, honeypotTripped } from './security.js';
import {
  FORM_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, ROSTO_BUSCA_IP_BUCKET, ROSTO_BUSCA_GLOBAL_BUCKET, ROSTO_SAIR_POR_IP_DIA, ROSTO_SAIR_POR_DIA,
  esperaDaBuscaNoPico, ROSTO_ACEITE_BUSCA, ROSTO_ACEITE_SAIR, BUSCA_IP_BUCKET, CORPO_INDEXADOR_MAX, ROSTO_APAGA_INDICE, BUSCA_LOTE_MAX,
} from './config.js';
import { comChaveDaFoto } from './foto-copias.js';
import { familiaDaBusca, buscaRostoAtiva, buscaTextoAtiva, indexadorAutorizado } from './busca-regras.js';
import { registraAceite } from './aceite.js';
import { progressoDosProjetos, pendenciaDoAlbum, tokenDeDisparo, disparaIndexador, DISPARO_PROJETO_S } from './disparo.js';
import { marcaFotosNovas } from './aviso.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 */

// ---------------------------------------------------------------------------
// Busca pelo rosto (v3.2) — ver src/rosto.js e docs/ROSTO.md
// ---------------------------------------------------------------------------
/**
 * Quem usa as buscas (rosto e palavra) num álbum ainda fechado: o dono e quem
 * tem a prévia — e, no evento só para aprovados (v6.3.0), que nunca "lança",
 * a editora e quem tem o cookie de acesso.
 * @param {Request} request
 * @param {Env} env
 * @param {Evento | undefined} evento
 */
export async function liberadoNasBuscas(request, env, evento) {
  if (!evento) return false;
  if (await verifySession(env, request)) return true;
  // Controle de acesso (#136) e validade (#441): as buscas só para quem passou.
  if (await portaoDoProjeto(request, env, evento) !== 'ok') return false;
  if (exigeAprovacao(evento)) return (await temEditora(request, env, evento)) || !!(await temAcesso(request, env, evento, signingSecret(env)));
  return temPrevia(request, env, evento);
}

/**
 * POST /api/rosto/buscar e /api/rosto/sair. O mesmo portão para as duas:
 * token do formulário, aceite explícito, limite por IP, Turnstile. A selfie
 * vai para a AWS e não é guardada aqui (nem em log: a mensagem de erro da AWS
 * não a contém).
 * @param {Request} request
 * @param {Env} env
 * @param {'buscar' | 'sair' | 'atualizar'} acao `atualizar` (v3.8.3): sem selfie;
 *   os rostos do índice que a busca anterior devolveu ("minhas fotos" com as novas)
 * @param {ExecutionContext} [ctx] para gravar o aceite (buscar e sair) no registro de consentimento
 */
export async function handleRosto(request, env, acao, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (honeypotTripped(body[HONEYPOT_FIELD])) return jsonOk({ ok: true, resultados: [] });
  const formSecret = signingSecret(env);
  if (formSecret) {
    const t = await verifyToken(formSecret, String(body.form_token || ''), {
      purpose: 'form', scope: 'busca-rosto', ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    if (!t.ok) {
      return t.reason === 'expired'
        ? jsonErr('A página ficou aberta tempo demais. Recarregue e tente de novo.', 410)
        : jsonErr('Não foi possível validar o envio. Recarregue a página e tente de novo.', 403);
    }
  }
  if (body.aceite !== true) return jsonErr('Marque a caixa de autorização para usar a busca pelo rosto.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // A busca aceita até ROSTO_SELFIES_MAX quadros (a sequência da câmera); o
  // sair e o resto seguem com uma foto só.
  const imagens = acao === 'buscar' ? imagensDaBusca(body) : [body.imagem];
  if (acao !== 'atualizar' && !(imagens.length && imagens.every(imagemValida))) return jsonErr('Não consegui ler a foto. Tente de novo com outra selfie.', 400);
  if (acao === 'atualizar' && !(Array.isArray(body.faces) && body.faces.length)) return jsonErr('Nada para atualizar.', 400);

  let fichasIp = 0;
  let fichasGlobal = 0;
  const devolveFichas = async () => {
    if (acao !== 'sair') for (let i = 0; i < fichasIp; i++) await devolveToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET);
    for (let i = 0; i < fichasGlobal; i++) await devolveToken(env, 'global', 'rosto-buscar-global', ROSTO_BUSCA_GLOBAL_BUCKET);
  };
  // Uma etapa extra da busca (a próxima selfie): as fichas dela, do IP e do teto
  // global. Sem ficha, não há etapa: a busca devolve o que já achou, sem 429.
  const etapaExtra = async () => {
    const f = await takeToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET);
    if (!f.ok) return false;
    fichasIp++;
    const g = await takeToken(env, 'global', 'rosto-buscar-global', ROSTO_BUSCA_GLOBAL_BUCKET);
    if (!g.ok) { await devolveToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET); fichasIp--; return false; }
    fichasGlobal++;
    return true;
  };
  if (acao === 'sair') {
    if (!await checkRateLimit(env, ip, 'rosto-sair', ROSTO_SAIR_POR_IP_DIA, 86400)) {
      return jsonErr('Muitos pedidos deste endereço hoje. Escreva para privacidade@lucafchala.com.', 429);
    }
  } else {
    // Busca em etapas: só a 1ª selfie paga agora (uma ficha do IP); a próxima
    // paga na hora de entrar (etapaExtra).
    const ficha = await takeToken(env, ip, 'rosto-buscar', ROSTO_BUSCA_IP_BUCKET);
    if (!ficha.ok) { await devolveFichas(); return tooManyRequests(ficha.retryAfter); }
    fichasIp++;
  }
  if (!(await verifyTurnstile(body.turnstileToken, env))) {
    return jsonErr('A verificação de segurança não passou. Tente de novo.', 403);
  }
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  // Controle de acesso (#136) e validade (#441): achar as próprias fotos é ver as
  // fotos. Só "não quero aparecer" (`sair`) segue aberto: é direito do titular.
  // No evento só para aprovados, sem acesso, ele responde 404 (abaixo): lá a
  // saída é pelo álbum pai, que vale para o evento.
  const passouNoPortao = await portaoDoProjeto(request, env, evento) === 'ok';
  if (acao !== 'sair' && !passouNoPortao) return notFound();
  // Antes do lançamento, só o dono (logado) e quem entrou pela senha da prévia
  // (v3.7.1: a prévia é para quem o dono escolhe testar o álbum inteiro).
  const aberta = buscaRostoAtiva(env, evento, albumLancado(evento) ? false : await liberadoNasBuscas(request, env, evento));
  // "Não quero aparecer" é direito do titular e vale enquanto o índice existir:
  // busca desligada, projeto oculto, privado ou excluído. Sem índice, o mesmo
  // 404 de um endereço que nunca existiu.
  if (!aberta && (acao !== 'sair' || !credAws(env))) return notFound();
  // Quem não veria a busca não fica sabendo em quantas fotos o rosto aparecia.
  const comContagem = aberta && passouNoPortao;
  // A prova do aceite (o texto exato que a caixa mostrava), gravada em
  // paralelo com a busca e só depois do portão (Turnstile, álbum com a busca
  // ligada). `atualizar` não manda selfie e vale pelo aceite que o gerou.
  // Com a busca fora do ar, só depois de saber que o índice existe (abaixo).
  const registra = () => registraAceite(request, env, ctx, evento || /** @type {Evento} */ ({ slug, title: '' }), acao === 'sair'
    ? { alvo: 'rostosair', texto: ROSTO_ACEITE_SAIR, declaracao: null, nome: null, termos: false }
    : { alvo: 'rosto', texto: ROSTO_ACEITE_BUSCA, declaracao: null, nome: null, termos: false });
  if (acao !== 'atualizar' && aberta) registra();
  const cred = /** @type {import('./aws.js').CredAws} */ (credAws(env));
  // As fichas que esta busca gastou e que voltam se ela NÃO acontecer (v3.8.8):
  // a do IP e a do teto global. Recusada por excesso — o teto global vazio, ou
  // a AWS pedindo calma — a busca não custou nada, e a pessoa vai tentar de
  // novo: gastar a ficha na recusa fazia o teto acabar em tentativas.

  try {
    if (acao === 'sair') {
      // O teto do dia do site inteiro (ROSTO_SAIR_POR_DIA), depois do
      // Turnstile para um robô não o gastar. Estourou: recusa, e o dono é
      // avisado uma vez por dia para conferir a lista no painel.
      if (!await checkRateLimit(env, 'global', 'rosto-sair-dia', ROSTO_SAIR_POR_DIA, 86400)) {
        noteDegraded('saídas da busca pelo rosto: teto do dia atingido', `${ROSTO_SAIR_POR_DIA} por dia; confira a lista no painel do projeto`);
        if (await checkRateLimit(env, 'global', 'rosto-sair-alerta', 1, 86400)) {
          await sendSaidasAlert(env, { titulo: String(evento?.title || slug), teto: ROSTO_SAIR_POR_DIA }).catch(() => false);
        }
        return jsonErr('Muitos pedidos de saída hoje. Escreva para privacidade@lucafchala.com que eu tiro você da busca.', 429);
      }
      const r = await sairDaBusca(cred, slug, body.imagem, { soSeExistir: !aberta });
      if (r.tipo === 'sem-rosto') return jsonErr('Não achei um rosto nessa foto. Tente de frente, com boa luz.', 422);
      let achouIndice = r.tipo === 'ok';
      // A anotação que o painel lista (a data e a contagem; nunca as fotos).
      // A saída já vale sem ela: a marca está no índice.
      if (r.tipo === 'ok') try { await registraSaida(env, slug, r.marca, r.removidas); } catch (e) { noteDegraded('busca pelo rosto: saída não anotada para o painel', 'a saída vale; só não aparece na lista', e); }
      // A saída em família (v6.3.0): quem sai da busca do álbum sai também da
      // do evento só para aprovados dele, e vice-versa. A marca vai para as
      // duas coleções; uma que falhe não desfaz a outra. A resposta conta SÓ
      // as fotos deste projeto: somar as do outro diria, a quem nem entra na
      // festa, em quantas fotos dela um rosto aparece (revisão de segurança,
      // 12/12). A contagem do outro fica na lista de saídas do painel.
      const eventos = await getEvents(env);
      const comIndice = new Set();
      for (const parente of familiaDaBusca(eventos, slug, () => true)) {
        // Na dúvida (KV falhou), não cria coleção: fica registrado.
        try { if (await temIndiceDeRosto(env, parente)) comIndice.add(parente); } catch (e) { noteDegraded('busca pelo rosto: índice do outro projeto da família não conferido', parente, e); }
      }
      for (const outro of familiaDaBusca(eventos, slug, s => comIndice.has(s))) {
        try {
          const o = await sairDaBusca(cred, outro, body.imagem, { soSeExistir: !aberta });
          if (o.tipo === 'ok') { achouIndice = true; await registraSaida(env, outro, o.marca, o.removidas).catch(() => {}); }
        } catch (e) { noteDegraded('busca pelo rosto: saída não chegou ao outro índice da família', outro, e); }
      }
      if (!achouIndice) return notFound();
      if (!aberta) registra();
      const res = jsonOk({ ok: true, removidas: comContagem && r.tipo === 'ok' ? r.removidas : 0 });
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }
    // Teto de custo do site inteiro (cada ficha é uma selfie: de 1 a 8 chamadas pagas).
    const global = await takeToken(env, 'global', 'rosto-buscar-global', ROSTO_BUSCA_GLOBAL_BUCKET);
    if (!global.ok) {
      await devolveFichas();
      return tooManyRequests(global.retryAfter);
    }
    fichasGlobal++;
    if (acao === 'atualizar') {
      const ajuste = await ajusteDoAlbum(env, slug);
      const a = await atualizaPorFaces(cred, slug, body.faces, [...normalizaOcultas(/** @type {any} */ (evento).fotosOcultas), ...ajuste.fora]);
      const res = jsonOk({ ok: true, resultados: await comChaveDaFoto(env, slug, comOAlbumDeHoje(a.resultados, ajuste)) });
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }
    // A coleção ANTIGA de quem saiu (até a 3.8.8) só é consultada se alguém
    // saiu por ela. Na dúvida (KV fora), consulta — o lado seguro é não
    // mostrar quem saiu. Quem saiu desde a 3.8.9 é marca no próprio índice.
    let temSair = true;
    try { temSair = (await env.FOTOS.get(`rosto-sair:${slug}`, { cacheTtl: 60 })) !== null; } catch { temSair = true; }
    // As fotos que sumiram do álbum guardam os rostos no índice por um tempo
    // (v6.0.0, ROSTO_AUSENTE_DIAS) e saem do resultado aqui, como as ocultas;
    // a que mudou de capítulo ganha o capítulo de hoje.
    // No evento só para aprovados (v6.3.0), quem saiu da busca do ÁLBUM também
    // não aparece aqui: uma chamada a mais, à coleção do álbum.
    const pai = paiDoAlbum(slug);
    const paiComBusca = !!pai && (await getEvents(env)).some(e => e.slug === pai && e.buscaRosto === true);
    let paiTemSair = true;
    if (paiComBusca) { try { paiTemSair = (await env.FOTOS.get(`rosto-sair:${pai}`, { cacheTtl: 60 })) !== null; } catch { paiTemSair = true; } }
    const ajuste = await ajusteDoAlbum(env, slug);
    const fora = [...normalizaOcultas(/** @type {any} */ (evento).fotosOcultas), ...ajuste.fora];
    // Busca em etapas: a 1ª selfie; a próxima só se a união ainda achou pouco
    // (precisaOutraEtapa). Quem saiu para na hora (a união já vale saiu).
    /** @type {import('./rosto.js').ResultadoBusca[]} */
    const achados = [];
    for (let i = 0; i < imagens.length; i++) {
      if (i > 0 && !(await etapaExtra())) break;
      const im = /** @type {string} */ (imagens[i]);
      try {
        // A saída do ÁLBUM pai vale também para o evento (só aprovados).
        const sais = paiComBusca ? await saiuDaBusca(cred, pai, im, { temSair: paiTemSair }) : 'nao';
        achados.push(sais === 'saiu' ? { tipo: 'saiu' } : sais === 'sem-rosto' ? { tipo: 'sem-rosto' } : await buscaPorRosto(cred, slug, im, fora, { temSair }));
      } catch (e) {
        // Excesso numa selfie seguinte: o que as anteriores acharam já foi
        // pago e vale mais que um 429.
        if (ehAcelerado(e) && achados.some(a => a.tipo === 'ok' && a.resultados.length)) break;
        throw e;
      }
      if (!precisaOutraEtapa(uneBuscasDeRosto(achados), achados[0])) break;
    }
    const r = uneBuscasDeRosto(achados);
    if (r.tipo === 'sem-rosto') return jsonErr('Não achei um rosto nessa foto. Tente de frente, com boa luz.', 422);
    const res = jsonOk({ ok: true, saiu: r.tipo === 'saiu', semIndice: r.tipo === 'sem-indice', resultados: r.tipo === 'ok' ? await comChaveDaFoto(env, slug, comOAlbumDeHoje(r.resultados, ajuste)) : [], faces: r.tipo === 'ok' ? r.faces || [] : [] });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (e) {
    // A AWS pediu calma (cota de buscas por segundo, ROSTO_AWS_TPS): nada foi
    // cobrado, as fichas voltam, e a página espera um tempo SORTEADO antes de
    // tentar de novo (com outro token do Turnstile — este já foi gasto).
    if (ehAcelerado(e)) {
      await devolveFichas();
      return tooManyRequests(esperaDaBuscaNoPico());
    }
    noteDegraded('busca pelo rosto falhou', errMessage(e).replace(/\s+/g, ' ').slice(0, 160), e);
    return jsonErr('A busca pelo rosto não respondeu agora. Tente de novo em alguns minutos.', 503);
  }
}

/**
 * GET /api/busca?slug=&q= — as fotos do álbum com todas as palavras (no texto
 * lido ou nas "coisas"). Só D1: nenhuma chamada à Amazon por visita.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleBusca(request, env, url) {
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (await portaoDoProjeto(request, env, evento) !== 'ok') return jsonErr('Não encontrado.', 404);
  const dono = evento && !albumLancado(evento) ? (!!(await verifySession(env, request)) || await temPrevia(request, env, evento) || await temEditora(request, env, evento) || (exigeAprovacao(evento) && !!(await temAcesso(request, env, evento, signingSecret(env))))) : false;
  if (!buscaTextoAtiva(env, evento, dono)) return jsonErr('Não encontrado.', 404);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ficha = await takeToken(env, ip, 'busca-fotos', BUSCA_IP_BUCKET);
  if (!ficha.ok) return tooManyRequests(ficha.retryAfter);
  const termos = termosDaBusca(url.searchParams.get('q'));
  /** @type {{ cap: string, id: string }[]} */
  let resultados;
  try {
    if (termos.length) {
      // As fotos que sumiram do álbum continuam na tabela (v6.0.0: nada é
      // apagado só porque sumiu) e saem aqui; a movida ganha o capítulo de hoje.
      const ajuste = await ajusteDoAlbum(env, slug);
      const fora = new Set([...normalizaOcultas(/** @type {any} */ (evento).fotosOcultas), ...ajuste.fora]);
      resultados = comOAlbumDeHoje(await buscaNasFotos(/** @type {D1Database} */ (env.CONSENT_DB), slug, termos, fora), ajuste);
    } else resultados = [];
  } catch (e) {
    noteDegraded('busca nas fotos falhou', String(slug), e);
    return jsonErr('A busca não respondeu agora. Tente de novo em instantes.', 503);
  }
  const res = jsonOk({ termos, resultados: await comChaveDaFoto(env, slug, resultados) });
  res.headers.set('Cache-Control', 'private, max-age=60');
  return res;
}

/**
 * Os autores "da turma" de um projeto: o da linha `*` dos créditos (foto fora
 * de pasta de fotógrafo) e os das pastas de envio (chave com "!"). Sem linha
 * `*`, o autor padrão é o dono (AUTOR_PADRAO), que não é turma. O e-mail da
 * moderação diz quais marcadas são da turma, para o dono olhar essas primeiro.
 * @param {Evento} evento
 */
export function autoresDaTurma(evento) {
  const texto = normalizaCreditos(evento.galeriaCreditos);
  const mapa = parseCreditos(evento.galeriaCreditos);
  /** @type {Set<string>} */
  const out = new Set();
  if (/^\*\s*=/m.test(texto) && mapa.has('*')) out.add(/** @type {string} */ (mapa.get('*')));
  for (const [k, nome] of mapa) if (k.startsWith('!')) out.add(nome);
  return out;
}

/**
 * GET /api/busca/estado?slug= e POST /api/busca/estado { slug, vistas,
 * descritas, qualidade } — a memória do indexador entre execuções (v3.8.8,
 * src/busca.js). Só com o token dele; sem o token, o 404 de rota inexistente.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleBuscaEstado(request, env, url) {
  if (!indexadorAutorizado(request, env)) return notFound();
  const grava = request.method === 'POST';
  const body = grava ? await readJsonBody(request, CORPO_INDEXADOR_MAX) : null;
  if (grava && !body) return jsonErr('JSON inválido.', 400);
  const slug = grava ? /** @type {Record<string, any>} */ (body).slug : url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const eventos = await getEvents(env);
  if (!eventos.some(e => e.slug === slug)) return jsonErr('Projeto não encontrado.', 404);
  if (grava) {
    const gravado = await gravaEstadoDoIndexador(env, slug, body);
    return jsonOk({ ok: true, vistas: gravado.vistas.length, descritas: gravado.descritas.length });
  }
  // Além do estado: se a busca pelo rosto está LIGADA neste projeto (desligada,
  // o indexador não indexa rosto nenhum) e as fotos OCULTAS no painel — só
  // estas saem do índice na hora (v6.0.0); a que só sumiu da lista espera
  // ROSTO_AUSENTE_DIAS. `geracao`/`geracaoPedida` seguem na resposta para o
  // indexador antigo, mas desde a 6.0.0 nada as usa para apagar o índice.
  const evento = /** @type {any} */ (eventos.find(e => e.slug === slug));
  const pedida = await geracaoDoIndice(env, slug);
  const estado = await leEstadoDoIndexador(env, slug);
  // `leituras` só vem quando o projeto tem o campo: ausente, o indexador usa a global.
  const leituras = normalizaBuscaLeituras(evento.buscaLeituras);
  return jsonOk({ ...estado, ...(leituras ? { leituras } : {}), geracao: Math.max(estado.geracao, pedida), geracaoPedida: pedida, rosto: evento.buscaRosto === true, texto: evento.buscaTexto === true, ocultas: normalizaOcultas(evento.fotosOcultas) });
}

/**
 * /api/busca/volta — o começo e o fim de uma volta do indexador num projeto, só
 * com o token dele.
 * GET ?slug= responde `{ porque, assinatura }` (pendenciaDoAlbum, src/disparo.js):
 * `porque` vazio = nada mudou, e ele nem abre o álbum.
 * POST { slug, assinatura } anota que o álbum foi lido inteiro. A assinatura é a do
 * GET, de ANTES da leitura: o que mudar no meio dela ainda conta como mudança.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleBuscaVolta(request, env, url) {
  if (!indexadorAutorizado(request, env)) return notFound();
  const fim = request.method === 'POST';
  const body = fim ? await readJsonBody(request) : null;
  if (fim && !body) return jsonErr('JSON inválido.', 400);
  const slug = body ? body.slug : url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento) return jsonErr('Projeto não encontrado.', 404);
  if (body) return await gravaVistoDoIndexador(env, slug, body.assinatura) ? jsonOk({ ok: true }) : jsonErr('Assinatura inválida.', 400);
  const { porque, assinatura } = await pendenciaDoAlbum(env, evento);
  return jsonOk({ porque, assinatura });
}

/**
 * POST /api/busca/erro { slug?, erros: [{ tipo, mensagem, vezes }] } — o
 * indexador guarda a mensagem INTEIRA dos erros, que o log público do Actions
 * não pode levar (R1, #299). Só com o token dele; sem o token, o 404 de rota
 * inexistente. Só o dono lê, no painel (GET /api/rosto/saidas).
 * @param {Request} request
 * @param {Env} env
 */
export async function handleBuscaErro(request, env) {
  if (!indexadorAutorizado(request, env)) return notFound();
  const body = await readJsonBody(request, CORPO_INDEXADOR_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug == null || body.slug === '' ? '' : body.slug;
  if (slug && !validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const gravados = await gravaErrosDoIndexador(env, errosDoIndexadorLimpos(body.erros, slug));
  return jsonOk({ ok: true, gravados });
}

/**
 * GET /api/rosto/saidas?slug= — só o dono: quem saiu da busca pelo rosto deste
 * álbum (a data e quantos rostos a saída apagou; nenhuma foto, nenhum nome) e,
 * se a busca está desligada, quando o índice será apagado.
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 */
export async function handleRostoSaidas(request, env, url) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const slug = url.searchParams.get('slug') || '';
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  // Os erros do indexador deste álbum e os que pararam a execução antes de
  // chegar a um álbum (slug vazio), com a mensagem inteira: só o dono vê (R1).
  const errosIndexador = (await leErrosDoIndexador(env)).filter(e => e && (e.slug === slug || e.slug === ''));
  // Quanto falta da leitura dos rostos deste álbum: o indexador conta
  // no fim de cada execução; sem contagem (nunca rodou), `progresso` é null.
  const { progresso } = await leResumoDoIndexador(env, slug);
  const res = jsonOk({ saidas: await listaSaidas(env, slug), apagaEm: await indiceSeraApagadoEm(env, slug), apagaBloqueado: !ROSTO_APAGA_INDICE, tetoDoDia: ROSTO_SAIR_POR_DIA, errosIndexador, progresso: progresso && progresso.semRosto ? null : progresso });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

/**
 * GET /api/rosto/progresso — só o dono: a conta da leitura dos rostos de cada
 * projeto com a busca pelo rosto ligada (total, pendentes) e se o token que
 * dispara o indexador está configurado. Alimenta o cartão e o topo da edição.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRostoProgresso(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const projetos = await progressoDosProjetos(env, await getEvents(env));
  const res = jsonOk({ projetos, token: !!tokenDeDisparo(env), aviso: tokenDeDisparo(env) ? '' : 'token do indexador não configurado' });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

/**
 * POST /api/rosto/indexar { slug } — só o dono: pede ao GitHub uma rodada do
 * indexador só para este projeto. No máximo um pedido por projeto a cada 2 min.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRostoIndexar(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento) return jsonErr('Projeto não encontrado.', 404);
  if (evento.buscaRosto !== true && evento.buscaTexto !== true) return jsonErr('A busca está desligada neste projeto.', 400);
  if (!tokenDeDisparo(env)) return jsonErr('Token do indexador não configurado (segredo GH_ACTIONS_TOKEN no Worker).', 503);
  const chave = `rosto:disparo:${slug}`;
  if (await env.FOTOS.get(chave)) return jsonErr('Indexação já pedida há pouco. Espere 2 minutos.', 429);
  const r = await disparaIndexador(env, { slug });
  if (r.motivo === 'rodando') return jsonOk({ ok: true, rodando: true, mensagem: 'Já tem uma indexação rodando. Ela só lê os álbuns da variável ROSTO_SLUGS: confira se este está lá.' });
  if (!r.ok) return jsonErr('O GitHub não aceitou o pedido. Tente de novo em instantes.', 502);
  await env.FOTOS.put(chave, '1', { expirationTtl: DISPARO_PROJETO_S });
  return jsonOk({ ok: true, rodando: false, mensagem: 'Indexação pedida.' });
}

/**
 * POST /api/rosto/desfazer { slug, id } — só o dono: desfaz UMA saída (alguém
 * tirou outra pessoa da busca). A marca sai do índice; nada é indexado de novo
 * (v6.0.0): a pessoa só é achada nas fotos que entrarem depois.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRostoDesfazer(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  if (!validateSlug(body.slug)) return jsonErr('Projeto inválido.', 400);
  const cred = credAws(env);
  if (!cred) return jsonErr('As chaves da AWS não estão no Worker.', 503);
  try {
    if (!await desfazUmaSaida(env, cred, body.slug, String(body.id || ''))) return jsonErr('Saída não encontrada.', 404);
  } catch (e) {
    noteDegraded('desfazer saída da busca falhou', errMessage(e).replace(/\s+/g, ' ').slice(0, 160), e);
    return jsonErr('A AWS não respondeu agora. Tente de novo em alguns minutos.', 503);
  }
  return jsonOk({ ok: true });
}

/**
 * POST /api/busca/indexar — o indexador (GitHub Actions, com o token dele)
 * manda o que a Rekognition leu de um lote de fotos e as que saíram do álbum.
 * Grava no D1; foto com marca de moderação NOVA vai para o e-mail do dono,
 * que decide se oculta (nada é escondido sozinho, v3.8.12). Uma foto que já
 * foi marcada antes não é avisada de novo.
 * Corpo: { slug, itens, remover, novas }; `novas` ([{ foto, cap }]) só alimenta
 * o aviso de fotos novas.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleBuscaIndexar(request, env, ctx) {
  if (!indexadorAutorizado(request, env)) return notFound();
  const db = env.CONSENT_DB;
  if (!db) return jsonErr('Banco indisponível.', 503);
  const body = await readJsonBody(request, CORPO_INDEXADOR_MAX);
  if (!body) return jsonErr('JSON inválido.', 400);
  const slug = body.slug;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento) return jsonErr('Projeto não encontrado.', 404);
  const itens = (Array.isArray(body.itens) ? body.itens : []).slice(0, BUSCA_LOTE_MAX).map(itemDaBusca).filter(x => x !== null);
  const remover = [...new Set((Array.isArray(body.remover) ? body.remover : []).filter((/** @type {unknown} */ x) => typeof x === 'string' && /^[A-Za-z0-9_-]{10,200}$/.test(x)))].slice(0, BUSCA_LOTE_MAX);
  // `novas`: rosto novo em projeto sem leitura nenhuma. Entram na conta das
  // fotos novas, mas não viram linha da busca.
  const soRosto = (Array.isArray(body.novas) ? body.novas : []).map(itemDaBusca).filter(x => x !== null);
  // O corte é o teto de parâmetros do D1; o indexador manda um lote ou o outro.
  const anunciar = [...itens, ...soRosto].slice(0, BUSCA_LOTE_MAX);
  // Chegaram fotos novas ao índice: a marca que faz "minhas fotos" se
  // atualizar nos aparelhos de quem já buscou (v3.8.3) e o aviso no celular de
  // quem pediu (v3.8.4). "Nova" = ainda não estava na busca (uma releitura do
  // álbum inteiro não vira "3.500 fotos novas").
  if (anunciar.length) {
    try {
      const ja = await db.prepare(`SELECT foto FROM busca_foto WHERE slug = ? AND foto IN (${anunciar.map(() => '?').join(',')})`).bind(slug, ...anunciar.map(i => i.foto)).all();
      const existentes = new Set((/** @type {any[]} */ (ja.results || [])).map(r => String(r.foto)));
      const chegaram = anunciar.filter(i => !existentes.has(i.foto));
      if (chegaram.length) {
        await env.FOTOS.put(`rosto-novas:${slug}`, String(Date.now()));
        await marcaFotosNovas(env, slug, chegaram.map(i => i.cap));
      }
    } catch (e) { noteDegraded('fotos novas: marca não gravada', String(slug), e); }
  }

  // Quais destas já foram marcadas antes (não esconde de novo).
  /** @type {Set<string>} */
  const jaMarcadas = new Set();
  if (itens.length) {
    const r = await db.prepare(`SELECT foto FROM busca_foto WHERE slug = ? AND moderacao != '' AND foto IN (${itens.map(() => '?').join(',')})`)
      .bind(slug, ...itens.map(i => i.foto)).all();
    for (const row of /** @type {any[]} */ (r.results || [])) jaMarcadas.add(String(row.foto));
  }
  const turma = autoresDaTurma(evento);
  const agora = new Date().toISOString();
  // A moderação só marca e avisa o dono (v3.8.12): nunca esconde sozinha.
  /** @type {{ id: string, cap: string, autor: string, rotulos: string, daTurma: boolean }[]} */
  const novas = [];
  const stmts = itens.map(i => {
    const nova = !!i.moderacao && !jaMarcadas.has(i.foto);
    if (nova) novas.push({ id: i.foto, cap: i.cap, autor: i.autor, rotulos: i.moderacao, daTurma: turma.has(i.autor) });
    return db.prepare(`INSERT INTO busca_foto (slug, foto, cap, autor, texto, coisas, moderacao, escondida, em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug, foto) DO UPDATE SET cap = excluded.cap, autor = excluded.autor, texto = excluded.texto, coisas = excluded.coisas,
      moderacao = excluded.moderacao, escondida = MAX(busca_foto.escondida, excluded.escondida), em = excluded.em`)
      .bind(slug, i.foto, i.cap, i.autor, i.texto, i.coisas, i.moderacao, 0, agora);
  });
  if (remover.length) stmts.push(db.prepare(`DELETE FROM busca_foto WHERE slug = ? AND foto IN (${remover.map(() => '?').join(',')})`).bind(slug, ...remover));
  if (stmts.length) await db.batch(stmts);

  if (novas.length) {
    ctx.waitUntil(sendModeracaoEmail(env, { titulo: String(evento.title || slug), slug, origem: origemDoAlbum(slug), fotos: novas })
      .catch(e => noteDegraded('moderação: e-mail ao dono falhou', String(slug), e)));
  }
  return jsonOk({ ok: true, gravadas: itens.length, removidas: remover.length, marcadas: novas.length });
}
