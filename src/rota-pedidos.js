// Suporte e pedidos de remoção: o envio público, a lista do painel, a resolução
// e a retenção. O armazenamento fica em pedidos.js.

import { supportHTML } from './ui/support.js';
import {
  lerFormulario, checkRateLimit, noteKvFailure, noteDegraded, sendSupportEmail, sendErrorAlert, getEvents, validateSlug, generateId, isLikelyImage,
  stripImageMetadata, errMessage, CorpoGrandeDemais, sendRemovalEmail, sendConfirmationEmail, sendResolvedEmail, sendMantidaEmail, saveEvents,
  hojeEmSaoPaulo, diaMenos, sendPedidosParadosAlert, origemDoAlbum,
} from './utils.js';
import { verifyToken, HONEYPOT_FIELD, honeypotTripped } from './security.js';
import {
  FORM_TOKEN_TTL_SECS, FORM_TOKEN_MIN_AGE_SECS, FORM_LIMIT_PER_HOUR, EMAIL_RE, CORPO_FORMULARIO_MAX, CORPO_REMOCAO_MAX, GALERIA_MAX_OCULTAS,
  GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA, GALERIA_REMOCAO_EMAIL_POR_IP_DIA, GALERIA_REMOCAO_MOTIVOS,
  PEDIDO_PRAZO_DIAS, PEDIDO_PRAZO_MENOR_DIAS, PEDIDO_LEMBRETE_DIAS, PEDIDO_LEMBRETE_MENOR_DIAS, PEDIDO_LEMBRETE_ATRASO_DIAS, AO_LADO_ESPERA_MS,
} from './config.js';
import { MudouNoMeio } from './gravacao.js';
import { signingSecret, mintFormToken, verifyTurnstile, readJsonBody, html, jsonErr, jsonOk, checkAuth, notFound } from './respostas.js';
import { shortHash } from './consentimento.js';
import { gravaPedido, regravaPedido, migraLegado, podaResolvidos, listaPedidos, porCriacaoDesc, lePedido, mandouRemover, DESFECHOS_DA_FOTO } from './pedidos.js';
import { avisaAutor } from './avisoautor.js';
import { idDriveValido, normalizaOcultas, normalizaPendentes, pastaDoDrive, listaPasta, achaFoto, DriveError, alvoDaGaleria, planoPago } from './drive.js';
import { apagaCopiasDasOcultadas } from './foto-copias.js';
import { arquivosNoDrive, fotoDoLink, fotoNoPedido, lugaresDasFotos, medidasDaFoto, ondeAparecem } from './mesma-foto.js';
import { opcoesDaLista } from './sumiram.js';
import { arquivosAoLado, temPastaAoLado } from './ao-lado.js';
import { galeriaIndexavel } from './sitemap.js';
import { CAP_SLUG_RE, podeVerGaleria, faltaSoOPasse, MSG_PASSE_VENCIDO, escopoDaRemocao } from './galeria-acesso.js';

/**
 * @typedef {import('./utils.js').Env} Env
 * @typedef {import('./utils.js').Pedido} Pedido
 */

export const REMOVAL_RETENTION_DAYS = 180; // dos dados de quem pediu; a foto removida não tem prazo (soAFoto, src/pedidos.js)

// ---------------------------------------------------------------------------
// Support page form submission (public)
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} nonce
 * @param {ExecutionContext} ctx
 */
export async function handleSupportRequest(request, env, nonce, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  // Toda resposta de erro precisa de um token novo (senão a correção esbarra
  // num token já gasto), pré-envelhecido para não bater no piso de idade
  // quando o visitante corrige e reenvia rápido — ver mintFormToken().
  /**
   * @param {boolean} ok
   * @param {string} [error]
   * @param {{ name?: string, email?: string, message?: string }} [values]
   * @param {number} [status]
   */
  const page = async (ok, error = '', values = {}, status = 200) =>
    html(
      supportHTML(ok, error, values, nonce, await mintFormToken(env, 'suporte', { preAged: !ok })),
      status,
      nonce
    );

  const allowed = await checkRateLimit(env, ip, 'support', FORM_LIMIT_PER_HOUR, 3600);
  if (!allowed) {
    return page(false, 'Muitas mensagens enviadas. Tente mais tarde.', {}, 429);
  }

  let name, email, message, tsToken, consent, honeypot, formToken;
  const ct = request.headers.get('Content-Type') || '';
  if (ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')) {
    const fd = await lerFormulario(request, CORPO_FORMULARIO_MAX).catch(() => null);
    if (!fd) return page(false, 'Erro ao processar formulário.', {}, 400);
    name = String(fd.get('name') || '').trim().slice(0, 120);
    email = String(fd.get('email') || '').trim().slice(0, 200);
    message = String(fd.get('message') || '').trim().slice(0, 2000);
    tsToken = String(fd.get('cf-turnstile-response') || '');
    consent = String(fd.get('consent') || '');
    honeypot = String(fd.get(HONEYPOT_FIELD) || '');
    formToken = String(fd.get('form_token') || '');
  } else {
    const body = await readJsonBody(request);
    if (!body) return jsonErr('JSON inválido.', 400);
    name = String(body.name || '').trim().slice(0, 120);
    email = String(body.email || '').trim().slice(0, 200);
    message = String(body.message || '').trim().slice(0, 2000);
    tsToken = String(body['cf-turnstile-response'] || '');
    consent = String(body.consent || '');
    honeypot = String(body[HONEYPOT_FIELD] || '');
    formToken = String(body.form_token || '');
  }

  // Echo the submitted values back on every validation failure so a stumble
  // (e.g. a Turnstile hiccup) never makes the visitor retype their message.
  const values = { name, email, message };

  // A isca preenchida NÃO descarta a mensagem: ver marcaDaIsca().
  const isca = honeypotTripped(honeypot);

  const formSecret = signingSecret(env);
  if (formSecret) {
    const t = await verifyToken(formSecret, formToken, {
      purpose: 'form',
      scope: 'suporte',
      ttlSecs: FORM_TOKEN_TTL_SECS,
      minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    if (!t.ok) {
      // 'too-fast' é quase sempre automação, mas um humano com autofill muito
      // rápido cairia aqui também — daí a mensagem pedir só para reenviar.
      const msg = t.reason === 'too-fast'
        ? 'Envio rápido demais. Tente novamente.'
        : 'A página ficou aberta tempo demais. É só enviar de novo.';
      return page(false, msg, values, 403);
    }
  }

  const tsOk = await verifyTurnstile(tsToken, env);
  if (!tsOk) return page(false, 'A verificação de segurança não passou. Envie de novo.', values, 403);

  if (consent !== '1') {
    return page(false, 'É necessário concordar com a política de privacidade.', values, 400);
  }

  if (!message) {
    return page(false, 'A mensagem não pode estar vazia.', values, 400);
  }

  if (email && !EMAIL_RE.test(email)) {
    return page(false, 'E-mail inválido.', values, 400);
  }

  // Supressão de repetição: o Turnstile barra robô, não a pessoa que aperta
  // enviar 5x com a mesma mensagem. Chave é hash da mensagem por IP; resposta
  // é a tela de sucesso, pois o pedido já chegou da primeira vez.
  const dupKey = `support-dup:${ip}:${await shortHash(message)}`;
  // A supressão é conforto, não controle: com o KV fora, deixar passar custa
  // no máximo um e-mail repetido; propagar a falha custava a MENSAGEM — o
  // e-mail abaixo não depende do KV, e era um 500 que a jogava fora.
  let repetida = false;
  try {
    repetida = !!(await env.FOTOS.get(dupKey));
  } catch (e) {
    noteKvFailure('leitura', e, 'supressão de repetição do formulário de suporte');
  }
  if (repetida) return page(true);

  // Marca de dedupe só é gravada DEPOIS do envio dar certo — senão uma falha
  // do Resend faria o dedupe engolir o reenvio de uma mensagem nunca entregue.
  let sent = false;
  // O que foi LANÇADO, não uma mensagem: `catch` entrega `unknown`, e
  // noteDegraded/sendErrorAlert abaixo querem o erro inteiro.
  /** @type {unknown} */
  let falha = null;
  try {
    sent = await sendSupportEmail(env, { name, email, message: isca ? `${message}\n\n(${AVISO_DA_ISCA})` : message });
  } catch (e) {
    falha = e;
  }
  if (sent) {
    await env.FOTOS.put(dupKey, '1', { expirationTtl: 3600 })
      .catch(e => noteKvFailure('escrita', e, 'supressão de repetição do formulário de suporte'));
  }

  if (!sent) {
    // Diferente do pedido de remoção, a mensagem de suporte não fica gravada
    // em lugar nenhum — um envio que falha é uma mensagem perdida de vez, daí
    // não mentir com a tela de sucesso.
    noteDegraded(
      'mensagem de suporte não enviada',
      'o Resend recusou o envio; o formulário de /suporte não está entregando mensagem nenhuma',
      falha,
    );
    ctx?.waitUntil(sendErrorAlert(env, falha || new Error('sendSupportEmail returned false'),
      { path: 'POST /suporte (send)' }).catch(() => {}));
    return page(
      false,
      'Não conseguimos enviar sua mensagem agora. Tente novamente em alguns minutos ou escreva direto para suporte@lucafchala.com.',
      values,
      503,
    );
  }

  return page(true);
}

// O campo-isca é invisível, e o autopreenchimento do navegador ou de um gerenciador
// de senhas pode escrever nele: `autocomplete="off"` é um pedido, não uma garantia.
// Aqui a isca devolvia a tela de sucesso e jogava o pedido fora, sem painel, sem
// e-mail e sem registro: a pessoa ia embora achando que exerceu um direito que
// ninguém viu (6.36.1). Nestes formulários ela só marca o pedido para o dono; quem
// barra robô é o que vem depois (token, limite por IP e Turnstile).
const AVISO_DA_ISCA = 'O campo escondido do formulário veio preenchido: pode ser robô, ou o preenchimento automático de quem pediu.';
/** @param {Record<string, any>} body */
const marcaDaIsca = body => (honeypotTripped(body[HONEYPOT_FIELD]) ? { isca: true } : {});

const MSG_ARQUIVO_GRANDE = 'Arquivo muito grande (máx. 2 MB). Envie uma foto menor, ou identifique a foto pelo número ou link, sem anexo.';

// ---------------------------------------------------------------------------
// API: Removal request (public)
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 */
export async function handleRemovalRequest(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const allowed = await checkRateLimit(env, ip, 'removal', FORM_LIMIT_PER_HOUR, 3600);
  if (!allowed) return jsonErr('Recebemos muitas solicitações deste endereço agora. Tente de novo mais tarde ou escreva para privacidade@lucafchala.com.', 429);

  /** @type {Record<string, any>|null} */
  let body;
  try {
    body = await readJsonBody(request, CORPO_REMOCAO_MAX);
  } catch (e) {
    if (!(e instanceof CorpoGrandeDemais)) throw e;
    return jsonErr(MSG_ARQUIVO_GRANDE, 413);
  }
  if (!body) return jsonErr('JSON inválido.', 400);

  // Token de formulário: prova que este POST veio de um /<slug> que nós
  // renderizamos, e não de um script batendo direto no endpoint. O piso de
  // idade (3 s) derruba automação que preenche e envia instantaneamente.
  const formSecret = signingSecret(env);
  if (formSecret) {
    // `form_token` (com underline) é o nome que o cliente envia (src/ui/event.js).
    const t = await verifyToken(formSecret, String(body.form_token || ''), {
      purpose: 'form',
      scope: 'remocao',
      ttlSecs: FORM_TOKEN_TTL_SECS,
      minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    if (!t.ok) {
      return t.reason === 'expired'
        ? jsonErr('A página ficou aberta tempo demais. Recarregue e envie de novo.', 410)
        : jsonErr('Não foi possível validar o envio. Recarregue a página e tente novamente.', 403);
    }
  }

  const tsOk = await verifyTurnstile(body.turnstileToken, env);
  if (!tsOk) return jsonErr('A verificação de segurança não passou. Tente de novo.', 403);

  if (body.consent !== true) return jsonErr('É necessário concordar com a política de privacidade.', 400);

  const { eventSlug, method, value, email, phone, message, fileName, fileBase64 } = body;
  if (!eventSlug || !method) return jsonErr('Dados incompletos.', 400);
  // `validateSlug`, não `.slice()`: sem teto, um eventSlug de megabytes ia cru
  // para o registro do pedido no KV.
  if (!validateSlug(eventSlug)) return jsonErr('Projeto inválido.', 400);
  if (!['number', 'url', 'upload'].includes(method)) return jsonErr('Método inválido.', 400);
  if (method !== 'upload' && (!value || !String(value).trim())) return jsonErr('Identificação obrigatória.', 400);
  if (method === 'upload' && !fileBase64) return jsonErr('Arquivo obrigatório.', 400);
  // Ausente é a página que já estava aberta antes de o campo existir (6.23.0).
  if (body.motivo !== undefined && !GALERIA_REMOCAO_MOTIVOS.includes(body.motivo)) return jsonErr('Escolha o motivo do pedido.', 400);
  const motivo = String(body.motivo || '');
  if (method === 'upload' && fileBase64) {
    // base64 overhead ≈ 4/3; 2 MB raw → ≈ 2.73 MB base64 string
    if (typeof fileBase64 !== 'string' || fileBase64.length > 2_900_000) {
      return jsonErr(MSG_ARQUIVO_GRANDE, 413);
    }
    // Confirm it's actually an image (magic bytes), not an arbitrary blob.
    if (!isLikelyImage(fileBase64)) {
      return jsonErr('Envie uma imagem válida (JPEG, PNG, WebP, HEIC, AVIF ou GIF).', 415);
    }
  }

  // Metadados fora antes de virar anexo de e-mail (GPS de onde a foto foi
  // tirada, que não precisamos para atender ao pedido). O portão é a própria
  // capacidade de limpar, não uma segunda lista de formatos aceitos: se
  // `stripped` voltar falso por qualquer motivo — formato desconhecido, arquivo
  // fora do padrão, ou uma assinatura de metadado que sobreviveu à limpeza — a
  // foto simplesmente não vai, em vez de manter duas listas sincronizadas.
  /** @type {Record<string, any>|null} */
  let photoMeta = null;
  let cleanFileBase64 = fileBase64;
  if (method === 'upload' && fileBase64) {
    const stripped = stripImageMetadata(fileBase64);
    if (!stripped.stripped) {
      // Duas causas, conselhos opostos: formato que não sabemos limpar
      // (converter resolve) vs. formato suportado mas arquivo fora do padrão
      // (o parser aborta ao primeiro byte errado em vez de arriscar corromper).
      const sabemosLimpar = ['jpeg', 'png', 'webp', 'heic', 'avif', 'gif'].includes(stripped.format);
      return jsonErr(
        sabemosLimpar
          ? `Este arquivo ${stripped.format.toUpperCase()} tem uma estrutura fora do padrão e não ` +
            'consegui apagar os metadados dele com segurança — e não envio foto sem apagá-los, ' +
            'porque costumam incluir a localização por GPS. Abra a foto, salve/exporte de novo ' +
            '(ou tire um print dela) e envie o novo arquivo. Ou identifique a foto pelo ' +
            'número/link, sem anexo.'
          : 'Não consigo apagar os metadados deste arquivo, e não envio foto sem apagá-los — eles ' +
            'costumam incluir a localização por GPS de onde ela foi tirada. Converta para JPEG, ' +
            'PNG ou WebP e envie de novo. Ou identifique a foto pelo número/link, sem anexo.',
        415
      );
    }
    cleanFileBase64 = stripped.base64;
    photoMeta = { stripped: stripped.stripped, format: stripped.format };
  }

  const emailTrimmed = String(email || '').trim().toLowerCase();
  if (!emailTrimmed || !EMAIL_RE.test(emailTrimmed)) {
    return jsonErr('E-mail inválido.', 400);
  }
  const phoneTrimmed = String(phone || '').trim();
  const phoneDigits = phoneTrimmed.replace(/\D/g, '');
  if (!phoneTrimmed || phoneDigits.length < 10 || phoneDigits.length > 13) {
    return jsonErr('Número de telefone inválido (inclua o DDD).', 400);
  }

  // O título do projeto é enfeite no registro: quem identifica o evento é o
  // `eventSlug`, já validado acima, e `eventTitle` cai nele quando não há
  // título. `getEvents` propaga a falha de leitura quando o KV cai sem cópia
  // no isolate nem na Cache API — e propagar AQUI derrubaria o pedido inteiro
  // por causa de um campo cosmético.
  /** @type {import('./utils.js').Evento | null} */
  let event = null;
  // O link da foto na galeria é a opção que já vem marcada. Com a foto
  // reconhecida, o pedido vale o mesmo que o feito com ela aberta (6.23.0, #503):
  // miniatura, "Remover da galeria", as cópias e os arquivos no Drive.
  /** @type {import('./mesma-foto.js').FotoDoLink | null} */
  let foto = null;
  try {
    const events = await getEvents(env);
    foto = await fotoDoLink(env, events, value, eventSlug);
    // O link pode ser de outro projeto (o mesmo evento no álbum da turma).
    const slugDaFoto = foto ? foto.slug : eventSlug;
    event = events.find(e => e.slug === slugDaFoto) || null;
  } catch {
    noteDegraded(
      'pedido de remoção sem título do projeto',
      'a lista de projetos não pôde ser lida; o registro ficou com o slug'
    );
  }
  const ocultada = !!foto && normalizaOcultas(event?.fotosOcultas).includes(foto.id);

  const req = {
    id:         generateId(),
    eventSlug:  foto ? foto.slug : eventSlug,
    ...(event?.id ? { eventId: event.id } : {}),
    eventTitle: event?.title || eventSlug,
    method,
    value:      method !== 'upload' ? String(value || '').slice(0, 500) : null,
    ...(foto ? fotoNoPedido(foto, ocultada) : {}),
    ...(motivo ? { motivo, prioridade: motivo === 'menor' } : {}),
    email:      emailTrimmed.slice(0, 200),
    phone:      phoneTrimmed.slice(0, 50),
    message:    String(message || '').slice(0, 1000),
    fileName:   method === 'upload' ? String(fileName || 'foto').slice(0, 200) : null,
    fileBase64: method === 'upload' ? cleanFileBase64 : null,
    ...marcaDaIsca(body),
    resolved:   false,
    createdAt:  new Date().toISOString(),
  };

  // O binário nunca é gravado em KV — só viaja no e-mail. `photoMeta` guarda o
  // resultado da limpeza para que, ao revisar o pedido, dê para saber se a foto
  // chegou sem metadado ou se o formato não permitiu tratar.
  // `emailStatus`/`confirmEmailStatus` são preenchidos DEPOIS, pelos dois
  // envios abaixo, e ficam gravados no registro para o painel mostrar por que
  // um pedido não gerou aviso. Declarados aqui porque a forma inferida do
  // literal não os inclui — e sem isso a checagem de tipos não enxerga campos
  // que o painel lê.
  /** @type {Record<string, any> & { emailStatus?: string, confirmEmailStatus?: string|null }} */
  const newReq = { ...req, fileBase64: null, photoMeta };

  const resultado = await registraPedidoPublico(env, req, newReq);
  // O autor é avisado do pedido, como no da galeria. Nada do solicitante vai junto.
  if (foto && event && resultado !== 'perdido') {
    ctx?.waitUntil(avisaAutor(env, event, { fotoId: foto.id, tipo: 'pedido', motivo, ocultada, capitulo: foto.capSlug, capituloNome: foto.capitulo }));
  }
  if (resultado === 'gravado') return jsonOk({ ok: true });
  // KV fora: o e-mail é o único registro que existe deste pedido. Se ele saiu,
  // o pedido chegou a quem tem de agir e o titular recebeu confirmação — o
  // resultado que interessa aconteceu, e um erro aqui só levaria a pessoa a
  // reenviar tudo de novo. `stored: false` não muda nada no cliente; existe
  // para o diagnóstico saber que este pedido não passou pelo painel.
  if (resultado === 'so-email') return jsonOk({ ok: true, stored: false });
  return jsonErr(MSG_PEDIDO_NAO_REGISTRADO, 503);
}

// Nem KV nem e-mail: aqui o pedido realmente não existe em lugar nenhum, e
// fingir sucesso seria o pior desfecho possível — a pessoa iria embora
// achando que exerceu um direito que ninguém registrou. 503, e o caminho que
// não depende de nada nosso.
const MSG_PEDIDO_NAO_REGISTRADO =
  'Não consegui registrar seu pedido agora — é uma falha temporária do sistema, não do que você preencheu. ' +
  'Tente de novo em alguns minutos ou escreva direto para privacidade@lucafchala.com; ' +
  'o prazo de resposta conta a partir do seu e-mail.';

// Os envios devolvem false sem chave OU com o teto do dia gasto: o registro
// precisa dizer qual dos dois foi.
/** @param {Env} env */
const motivoDoNaoEnvio = env => (env.RESEND_API_KEY ? 'skipped: teto de e-mails do dia atingido' : 'skipped: RESEND_API_KEY não configurada');

/**
 * O miolo comum dos dois caminhos públicos de pedido de remoção (o formulário
 * do projeto e o "Pedir remoção" da galeria): grava o registro, avisa o dono e
 * confirma ao titular por e-mail, e carimba o status dos envios no registro.
 * Nunca lança: cada falha vira degradação registrada e o resultado diz o que
 * sobrou de registro do pedido.
 *  - 'gravado':  está no painel (e o e-mail seguiu o caminho dele);
 *  - 'so-email': o KV recusou, mas o aviso ao dono saiu — o e-mail é o registro;
 *  - 'perdido':  nem KV nem e-mail — o chamador responde 503.
 * @param {Env} env
 * @param {Pedido} req o pedido com o binário (só o e-mail o leva)
 * @param {Record<string, any> & { emailStatus?: string, confirmEmailStatus?: string|null }} newReq o que vai para o KV
 * @returns {Promise<'gravado' | 'so-email' | 'perdido'>}
 */
async function registraPedidoPublico(env, req, newReq, { semPainel = false } = {}) {
  // Store request (without binary file).
  //
  // A PARTIR DAQUI O PEDIDO É VÁLIDO E O TITULAR JÁ FEZ A PARTE DELE. Ele é
  // registrado por duas vias independentes: o KV, que alimenta o painel, e o
  // e-mail, que é o que faz alguém agir dentro do prazo. Só a primeira depende
  // do KV — e uma queda de KV mandava para o `catch` do roteador, que devolve a
  // página 500 genérica: o pedido sumia, sem aviso a ninguém, e quem exercia um
  // direito da LGPD via "algo deu errado" e nada mais. Perder pedido de titular
  // por indisponibilidade de banco é negar o direito por motivo nosso.
  //
  // `gravado === false` daqui para baixo quer dizer "não está gravado": o
  // e-mail passa a ser o único registro, e a resposta ao titular diz a verdade
  // sobre isso em vez de fingir 500 ou fingir sucesso.
  //
  // Uma chave só deste pedido (#198, src/pedidos.js): gravar não lê nem
  // regrava a lista, então dois pedidos ao mesmo tempo não se apagam. A poda
  // dos resolvidos antigos fica com o cron — antes ela vinha de carona aqui
  // porque a lista inteira era regravada de qualquer jeito.
  let gravado = false;
  let gravadoEm = 0;
  try {
    // `semPainel` (item 1g): passado o teto "normal" do IP (Wi-Fi de evento com
    // centenas de pessoas atrás de um endereço), o pedido segue SÓ por e-mail —
    // sem escrita de KV, que é a cota escassa da conta.
    if (!semPainel) {
      await gravaPedido(env, newReq);
      gravado = true;
      gravadoEm = Date.now();
    }
  } catch (err) {
    noteDegraded(
      'pedido de remoção não gravado no painel',
      'o KV recusou a leitura ou a escrita. O pedido segue só por e-mail e NÃO aparece no painel',
      err
    );
  }

  // Send notification to admin.
  //
  // O AVISO é o que faz alguém agir dentro do prazo, e um pedido de remoção é
  // exercício de direito do titular, com relógio correndo. Falhar aqui deixava
  // o pedido parado no painel esperando que o dono resolvesse abrir a tela por
  // conta própria. Vai para o registro de degradações, que o healthz publica e
  // o painel de status transforma em alerta.
  //
  // Os dois envios não dependem um do outro — vão em paralelo, e o aviso ao
  // dono não espera a confirmação ao titular para sair.
  const [adminMail, confirmMail] = await Promise.allSettled([
    sendRemovalEmail(env, req),
    sendConfirmationEmail(env, req),
  ]);

  if (adminMail.status === 'fulfilled') {
    const sent = adminMail.value;
    newReq.emailStatus = sent ? 'sent' : motivoDoNaoEnvio(env);
    if (!sent) {
      noteDegraded(
        'pedido de remoção sem aviso por e-mail',
        gravado
          ? `${motivoDoNaoEnvio(env)}. O pedido está salvo no painel, mas ninguém foi avisado`
          : `${motivoDoNaoEnvio(env)} E o KV recusou a gravação. O pedido NÃO tem registro nenhum`
      );
    }
  } else {
    // Detalhe do erro fica só no registro (que o painel lê), não no log
    // compartilhado — a mensagem da Resend pode carregar dado pessoal do
    // titular (nome, e-mail, telefone).
    newReq.emailStatus = 'error: ' + errMessage(adminMail.reason).slice(0, 200);
    noteDegraded(
      'pedido de remoção sem aviso por e-mail',
      gravado
        ? 'o envio falhou. O pedido está salvo no painel, com o motivo no campo emailStatus'
        : 'o envio falhou E o KV recusou a gravação. O pedido NÃO tem registro nenhum'
    );
  }

  newReq.confirmEmailStatus = confirmMail.status === 'fulfilled'
    // Sem chave, o motivo já está em `emailStatus`.
    ? (confirmMail.value ? 'sent' : env.RESEND_API_KEY ? motivoDoNaoEnvio(env) : null)
    : 'error: ' + errMessage(confirmMail.reason).slice(0, 200);

  // Segunda gravação: só para carimbar o status dos dois envios no registro.
  // Se ela falhar, o pedido em si continua gravado pela primeira — o que se
  // perde é a explicação de por que um pedido não gerou aviso, e isso não vale
  // um erro na cara de quem pediu a remoção.
  //
  // É a MESMA chave da primeira, e o KV recusa (429) a segunda escrita dentro
  // de um segundo — os e-mails costumam voltar antes disso. `regravaPedido`
  // espera o resto da janela: a resposta demora até ~1 s a mais, e em troca o
  // "enviado" que a pessoa vê vale também para o registro do painel.
  if (gravado) {
    try {
      await regravaPedido(env, newReq, gravadoEm);
    } catch (err) {
      noteDegraded(
        'status de e-mail do pedido de remoção não gravado',
        'o pedido está salvo, mas sem o campo que diz se o aviso saiu',
        err
      );
    }
  }

  if (gravado) return 'gravado';
  return newReq.emailStatus === 'sent' ? 'so-email' : 'perdido';
}

// Cron diário: primeiro termina a migração do array antigo para uma chave por
// pedido (#198 — ver src/pedidos.js), depois apaga os RESOLVIDOS há mais que o
// prazo de retenção. Pendente nunca sai. Devolve true se algo foi apagado ou
// migrado. Falha do KV sobe: o cron registra e alerta (scheduled()).
//
// A poda roda mesmo que a migração falhe: são chaves diferentes, e um dia de
// migração recusada (cota de escrita, KV fora) não pode virar um dia sem o
// prazo de retenção cumprido. O erro da migração sobe depois da poda.
/**
 * @param {Env} env
 */
export async function pruneResolvedRemovalRequests(env) {
  let migrados = 0;
  /** @type {unknown} */
  let erroDaMigracao = null;
  try {
    ({ migrados } = await migraLegado(env));
  } catch (e) {
    erroDaMigracao = e;
  }
  const apagados = await podaResolvidos(env, Date.now() - REMOVAL_RETENTION_DAYS * 86400_000);
  if (erroDaMigracao) throw erroDaMigracao;
  return migrados > 0 || apagados > 0;
}

/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleGetRemovalRequests(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  // O que passou dos 180 dias guarda só a foto (6.28.0, #519): não há mais pedido para
  // mostrar, a não ser que ela volte ao ar.
  const pedidos = (await comOndeAparecem(env, await listaPedidos(env))).filter(r => !r.soFoto || r.noAr).sort(porCriacaoDesc);
  // `pastas=1`: também o que resta na pasta do Instagram e na de vídeos. Lê o Drive, e
  // por isso o painel pede numa segunda vez, com os cartões já na tela.
  return jsonOk(new URL(request.url).searchParams.get('pastas') === '1' ? await comPastasAoLado(env, pedidos) : pedidos);
}

/**
 * Soma ao `noDrive` de cada foto removida o que as pastas ao lado ainda têm dela
 * (6.29.0, #522, src/ao-lado.js). Olha as de todo projeto em que a foto está, e não
 * só as do projeto do pedido. Nunca lança: sem conseguir, devolve os pedidos como estão.
 * @param {Env} env
 * @param {Pedido[]} pedidos
 * @returns {Promise<Pedido[]>}
 */
async function comPastasAoLado(env, pedidos) {
  try {
    const mandados = pedidos.filter(r => r.fotoId && mandouRemover(r));
    if (!mandados.length) return pedidos;
    const [events, lugares] = await Promise.all([getEvents(env, true), lugaresDasFotos(env, mandados.map(fotoDoPedido))]);
    /** @type {Map<import('./utils.js').Evento, Pedido[]>} */
    const porProjeto = new Map();
    for (const r of mandados) {
      for (const e of projetosDaFoto(events, r, (lugares && lugares.get(r.fotoId)) || [])) {
        if (temPastaAoLado(e)) porProjeto.set(e, [...(porProjeto.get(e) || []), r]);
      }
    }
    /** @type {Map<string, { id: string, onde: string }[]>} */
    const achados = new Map();
    await Promise.all([...porProjeto].map(async ([e, rs]) => {
      const porFoto = await arquivosAoLado(env, e, rs.map(fotoDoPedido));
      for (const r of rs) if (porFoto.has(r.fotoId)) achados.set(r.id, [...(achados.get(r.id) || []), .../** @type {any[]} */ (porFoto.get(r.fotoId))]);
    }));
    return pedidos.map(r => {
      const ja = r.noDrive || [];
      // A pasta de vídeos costuma ser uma subpasta da principal: o arquivo já está na lista.
      const novos = (achados.get(r.id) || []).filter(a => !ja.some((/** @type {{ id: string }} */ b) => b.id === a.id));
      return novos.length ? { ...r, noDrive: [...ja, ...novos] } : r;
    });
  } catch (e) {
    noteDegraded('foto removida: as pastas ao lado não foram conferidas', 'confira a do Instagram e a de vídeos no Drive', e);
    return pedidos;
  }
}

/**
 * O projeto do pedido e os outros em que há cópia da foto.
 * @param {import('./utils.js').Evento[]} events
 * @param {Pedido} r
 * @param {import('./mesma-foto.js').Copia[]} lugares
 */
const projetosDaFoto = (events, r, lugares) => {
  const doPedido = indiceDoProjeto(events, r);
  return events.filter((e, i) => i === doPedido || lugares.some(c => c.slug === e.slug));
};

/**
 * O mesmo, para a resposta de quem acabou de remover. A pasta pode ser grande e
 * ainda não ter sido lida: passou do tempo, os links aparecem depois, no cartão.
 * @template {Partial<Feito>} T
 * @param {Env} env
 * @param {Pedido} req
 * @param {T} feito
 * @param {ExecutionContext} [ctx]
 * @returns {Promise<T>}
 */
async function somaPastasAoLado(env, req, feito, ctx) {
  const tudo = comPastasAoLado(env, [{ ...req, resolved: true, desfecho: 'removida', noDrive: feito.noDrive }]);
  ctx?.waitUntil(tudo);
  /** @type {(v: null) => void} */
  let desiste = () => {};
  const relogio = setTimeout(() => desiste(null), AO_LADO_ESPERA_MS);
  const prontos = await Promise.race([tudo, /** @type {Promise<null>} */ (new Promise(ok => { desiste = ok; }))]);
  clearTimeout(relogio);
  return prontos && prontos[0].noDrive ? { ...feito, noDrive: prontos[0].noDrive } : feito;
}

/**
 * Os pedidos, com o que só se sabe olhando os projetos de agora:
 * `removidaPorOutro`, `noAr` e `noDrive`.
 * @param {Env} env
 * @param {Pedido[]} requests
 * @returns {Promise<Pedido[]>}
 */
async function comOndeAparecem(env, requests) {
  // Calculado na hora, nunca gravado: o cartão do segundo pedido da mesma foto
  // precisa saber que ela já saiu por outro, e o de uma foto removida, que ela
  // (ou uma cópia, noutro projeto) ainda aparece. Pega também o que foi decidido
  // antes de a remoção valer para as cópias (6.20.0, #496).
  const mandadas = requests.filter(r => mandouRemover(r) && r.fotoId);
  const lugares = await lugaresDasFotos(env, mandadas.map(fotoDoPedido)) || new Map();
  /** @type {import('./utils.js').Evento[]} */
  let events = [];
  if (mandadas.length) {
    try { events = await getEvents(env, true); } catch (e) { noteKvFailure('leitura', e, 'onde as fotos removidas ainda aparecem'); }
  }
  const removidas = new Set(mandadas.flatMap(r => [r.fotoId, ...(lugares.get(r.fotoId) || []).map((/** @type {{ id: string }} */ c) => c.id)]));
  /** @param {Pedido} r */
  const comOndeEsta = r => {
    if (!r.resolved) return r.fotoId && removidas.has(r.fotoId) ? { ...r, removidaPorOutro: true } : r;
    if (!r.fotoId || !mandouRemover(r)) return r;
    const e = events[indiceDoProjeto(events, r)];
    // A do pedido conta mesmo sem a lista da pasta (D1 fora do ar).
    const propria = e ? { slug: String(e.slug), id: r.fotoId, evento: String(r.capitulo || '') } : null;
    /** @type {import('./mesma-foto.js').Copia[]} */
    const dela = (lugares.get(r.fotoId) || []).map((/** @type {import('./mesma-foto.js').Copia} */ c) => (propria && c.id === propria.id && c.slug === propria.slug ? propria : c));
    const noAr = ondeAparecem(events, propria ? [propria, ...dela] : dela);
    // Fora do site, mas ainda na pasta (6.22.0, #501): quem tem o link da pasta
    // do Drive continua vendo o arquivo.
    const noDrive = arquivosNoDrive(events, dela);
    const pastasAoLado = projetosDaFoto(events, r, dela).some(temPastaAoLado);
    return { ...r, ...(noAr.length ? { noAr } : {}), ...(noDrive.length ? { noDrive } : {}), ...(pastasAoLado ? { pastasAoLado } : {}) };
  };
  return requests.map(comOndeEsta);
}

/**
 * Há quantos dias o pedido espera, contando dias de calendário em São Paulo (a
 * diferença em horas pularia ou repetiria um dia com alguns segundos de atraso
 * do cron). Sem data utilizável (backup antigo), null.
 * @param {Pedido} r
 * @param {Date} agora
 */
function diasDeEspera(r, agora) {
  const pedido = new Date(r.createdAt);
  if (!Number.isFinite(pedido.getTime())) return null;
  return Math.round((Date.parse(hojeEmSaoPaulo(agora)) - Date.parse(hojeEmSaoPaulo(pedido))) / 86400_000);
}

/** De que projeto é o pedido, com o evento do álbum. @param {Pedido} r */
const tituloDoPedido = r => String(r.eventTitle || r.eventSlug || '') + (r.capitulo ? ` · ${r.capitulo}` : '');

/** Em quantos dias este pedido tem de ser respondido. @param {Pedido} r */
const prazoDoPedido = r => (r.prioridade ? PEDIDO_PRAZO_MENOR_DIAS : PEDIDO_PRAZO_DIAS);

/** Hoje é dia de lembrar deste pedido? @param {Pedido} r @param {number | null} dias */
function diaDeLembrar(r, dias) {
  if (dias === null) return false;
  if (dias > PEDIDO_PRAZO_DIAS) return (dias - PEDIDO_PRAZO_DIAS) % PEDIDO_LEMBRETE_ATRASO_DIAS === 0;
  return (r.prioridade ? PEDIDO_LEMBRETE_MENOR_DIAS : PEDIDO_LEMBRETE_DIAS).includes(dias);
}

/**
 * O lembrete ao dono (6.21.0, #499): os pedidos de remoção que esperam resposta,
 * com o prazo de cada um, e as fotos removidas a pedido que ainda aparecem em
 * algum projeto. Sai quando algum pedido chega a um dos dias de lembrar, ou
 * enquanto houver foto no ar. Às segundas, também as que saíram do site e ainda têm
 * arquivo no Drive (6.29.0, #522): a remoção só termina quando ele for apagado.
 * Roda uma vez por dia, e por isso não guarda nada.
 * @param {Env} env
 * @param {Date} [agora]
 * @returns {Promise<boolean>} true se o e-mail saiu
 */
export async function lembraPedidosParados(env, agora = new Date()) {
  const pedidos = await comOndeAparecem(env, await listaPedidos(env));
  const abertos = pedidos.filter(r => !r.resolved).map(r => ({ r, dias: diasDeEspera(r, agora) }));
  const noAr = pedidos.filter(r => Array.isArray(r.noAr));
  const segunda = new Date(hojeEmSaoPaulo(agora) + 'T12:00:00Z').getUTCDay() === 1;
  const noDrive = segunda ? (await comPastasAoLado(env, pedidos.filter(r => !r.noAr && !r.soFoto))).filter(r => mandouRemover(r) && Array.isArray(r.noDrive)) : [];
  if (!noAr.length && !noDrive.length && !abertos.some(x => diaDeLembrar(x.r, x.dias))) return false;
  const saiu = await sendPedidosParadosAlert(env, {
    // O de prazo mais curto primeiro; sem data, no fim.
    abertos: abertos.map(({ r, dias }) => ({
      titulo: tituloDoPedido(r),
      menor: r.prioridade === true,
      ...(dias === null ? {} : { faltam: prazoDoPedido(r) - dias, ate: diaMenos(hojeEmSaoPaulo(new Date(r.createdAt)), -prazoDoPedido(r)) }),
    })).sort((a, b) => (a.faltam ?? Infinity) - (b.faltam ?? Infinity)),
    noAr: noAr.map(r => ({ titulo: tituloDoPedido(r), onde: r.noAr })),
    noDrive: noDrive.map(r => ({ titulo: tituloDoPedido(r), arquivos: r.noDrive })),
  });
  if (!saiu) noteDegraded('lembrete de pedidos de remoção não saiu', `${abertos.length} esperando, ${noAr.length} foto(s) removida(s) ainda no ar, ${noDrive.length} ainda no Drive`);
  return saiu;
}

/**
 * POST /api/removal-requests/<id>/foto { ocultar } — uma foto removida a pedido
 * que ainda aparece no site (`noAr`, acima). `true` oculta onde ela estiver;
 * `false` registra que ela fica (a pessoa voltou atrás). Sem e-mail: a pessoa já
 * recebeu a resposta do pedido.
 * @param {Request} request
 * @param {Env} env
 * @param {string} id
 * @param {ExecutionContext} [ctx]
 */
export async function handleFotoRemovidaNoAr(request, env, id, ctx) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body || typeof body.ocultar !== 'boolean') return jsonErr('Diga se a foto sai (true) ou fica (false).', 400);
  const req = await lePedido(env, id);
  if (!req || !req.fotoId || !mandouRemover(req)) return jsonErr('Solicitação não encontrada.', 404);
  if (!body.ocultar) {
    await gravaPedido(env, { ...req, desfecho: 'mantida_na_galeria' });
    return jsonOk({ id });
  }
  /** @type {Record<string, [string, string]>} */
  const revs = {};
  const { motivo, ...feito } = await aplicaDesfechoDaFoto(env, req, 'removida', revs);
  return motivo ? jsonErr(motivo, 409) : jsonOk({ id, ...(req.prioridade ? { prioridade: true } : {}), ...await somaPastasAoLado(env, req, feito, ctx), revs });
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} id
 * @param {ExecutionContext} [ctx]
 */
export async function handleResolveRequest(request, env, id, ctx) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  // Só o registro deste pedido (#198): resolver não regrava a lista e não
  // apaga um pedido que chegou enquanto o e-mail saía.
  const req = await lePedido(env, id);
  if (!req) return jsonErr('Solicitação não encontrada.', 404);

  // Já resolvida: devolve o que está gravado, sem reenviar o e-mail. Resolver
  // de novo (retry depois de erro de rede, duas abas do painel) mandava outro
  // "Solicitação atendida" para a pessoa a cada vez.
  if (req.resolved) return jsonOk(req);

  // Pedido da galeria: o corpo traz o que fazer com a foto.
  //  - 'removida': a foto sai da galeria (fica oculta); avisa quem pediu e o autor.
  //  - 'mantida_na_galeria': a foto fica (ou volta) à galeria; avisa quem pediu e o autor.
  //  - 'mantida' / 'devolvida': os nomes do fluxo antigo (o pedido escondia a
  //    foto na hora); seguem aceitos para pedidos abertos antes de 3.1.0.
  // Sem corpo, resolve como sempre (o painel antigo, os testes).
  const corpo = await readJsonBody(request);
  const desfecho = req.origem === 'galeria' && corpo && DESFECHOS_DA_FOTO.includes(corpo.desfecho)
    ? /** @type {Desfecho} */ (corpo.desfecho)
    : null;
  /** @type {Record<string, [string, string]>} ver carimba() em rota-projetos.js */
  const revs = {};
  /** @type {Omit<Feito, 'motivo'>} */
  let feito = {};
  if (desfecho) {
    try {
      const { motivo, ...resto } = await aplicaDesfechoDaFoto(env, req, desfecho, revs);
      if (motivo) return jsonErr(motivo, 409);
      feito = resto;
    } catch (e) {
      if (e instanceof MudouNoMeio) throw e; // nada saiu ainda: o roteador refaz o pedido
      noteKvFailure('escrita', e, 'decisão sobre a foto de um pedido da galeria');
      return jsonErr('A foto não foi atualizada: o banco de dados do site não respondeu. O pedido continua aberto — tente de novo em alguns minutos.', 503);
    }
  }

  // O autor da foto, se tem e-mail nos créditos, sabe o desfecho (depois que
  // a foto foi de fato atualizada; o envio é de fundo e não pode falhar a ação).
  if (desfecho && req.fotoId) {
    const events = await getEvents(env);
    const ev = events[indiceDoProjeto(events, req)];
    if (ev) ctx?.waitUntil(avisaAutor(env, ev, { fotoId: req.fotoId, tipo: desfecho, motivo: req.motivo, capitulo: typeof req.capSlug === 'string' ? req.capSlug : '', capituloNome: typeof req.capitulo === 'string' ? req.capitulo : '' }));
  }

  // E-mail a quem pediu. 'removida': o de sempre ("atendida"). 'mantida_na_galeria':
  // o aviso de que o pedido foi analisado e a foto fica. Os nomes antigos
  // seguem como eram: 'mantida' manda "atendida", 'devolvida' não manda nada
  // (seria falso dizer "removida").
  let resolvedEmailStatus;
  if (desfecho === 'devolvida') {
    resolvedEmailStatus = null;
  } else {
    try {
      const sent = desfecho === 'mantida_na_galeria' ? await sendMantidaEmail(env, req) : await sendResolvedEmail(env, req);
      resolvedEmailStatus = sent ? 'sent' : req.email && env.RESEND_API_KEY ? motivoDoNaoEnvio(env) : null;
    } catch (err) {
      resolvedEmailStatus = 'error: ' + errMessage(err).slice(0, 200);
    }
  }

  const resolvido = {
    ...req,
    resolved: true,
    resolvedAt: new Date().toISOString(),
    resolvedEmailStatus,
    ...(desfecho ? { desfecho } : {}),
  };
  // Uma gravação só, depois do e-mail: o status dele mora no mesmo registro, e
  // o KV recusa uma segunda escrita na mesma chave dentro de um segundo — gravar
  // antes e atualizar depois falharia justamente em produção.
  try {
    await gravaPedido(env, resolvido);
  } catch (e) {
    // Era o 500 genérico. O dono precisa saber se o e-mail já saiu: resolver de
    // novo às cegas mandaria um segundo aviso à pessoa.
    noteKvFailure('escrita', e, 'resolução de pedido de remoção');
    const email = resolvedEmailStatus === 'sent'
      ? 'O e-mail de confirmação JÁ foi enviado — resolver de novo manda outro.'
      : 'Nenhum e-mail de confirmação foi enviado.';
    return jsonErr(`O pedido não foi marcado como resolvido: o banco de dados do site não respondeu. ${email} Tente de novo em alguns minutos.`, 503);
  }
  return jsonOk({ ...resolvido, revs, ...(mandouRemover(resolvido) && req.fotoId ? await somaPastasAoLado(env, req, feito, ctx) : feito) });
}

/**
 * @typedef {'removida' | 'mantida_na_galeria' | 'mantida' | 'devolvida'} Desfecho
 */

/**
 * O que aconteceu com a foto.
 * @typedef {object} Feito
 * @property {string} [motivo] por que não deu para cumprir; aí nada foi gravado
 * @property {string[]} [tambem] os outros projetos em que uma cópia dela foi ocultada junto
 * @property {{ id: string, onde: string }[]} [noDrive] os arquivos dela que continuam em alguma pasta do Drive
 * @property {string[]} [noGoogle] os endereços dela que o Google pode ter guardado, para pedir a retirada
 * @property {string[]} [semVaga] os que têm uma cópia, mas já estão no teto de fotos ocultas
 * @property {boolean} [semConferirCopias] não deu para procurar as cópias (D1 fora do ar)
 */

/**
 * O começo do endereço da foto e das cópias, para o dono pedir a retirada no Search
 * Console (6.30.0, #525; passo a passo em docs/RELEASE.md): vale para todos os
 * tamanhos dela. Só de galeria que o Google pode ler, cada uma no seu domínio.
 * @param {import('./utils.js').Evento[]} events
 * @param {import('./mesma-foto.js').Copia[]} lugares
 */
const enderecosNoGoogle = (events, lugares) => [...new Set(lugares.flatMap(c => {
  const e = events.find(x => x.slug === c.slug);
  return e && galeriaIndexavel(e) ? [`${origemDoAlbum(c.slug)}/f/${c.id}/`] : [];
}))];

/**
 * O que o dono decidiu sobre a foto de um pedido da galeria.
 *  - 'removida' (e o antigo 'mantida'): a foto termina OCULTA, ela e as cópias do
 *    mesmo arquivo em outros projetos (6.20.0, #496, src/mesma-foto.js).
 *  - 'mantida_na_galeria' (e o antigo 'devolvida'): a foto termina VISÍVEL no
 *    projeto do pedido: sai de `fotosOcultas`.
 * Nos dois casos a foto deixa `ocultasPendentes` (campo só de pedidos abertos
 * antes de 3.1.0; o fluxo novo não o preenche). Uma escrita da lista, e só se
 * algo mudou. Com `motivo`, nada foi gravado: o pedido fica aberto e ninguém
 * recebe e-mail dizendo o que não aconteceu.
 * @param {Env} env
 * @param {Pedido} req
 * @param {Desfecho} desfecho
 * @param {Record<string, [string, string]>} revs recebe o `updatedAt` de antes e de depois
 * @returns {Promise<Feito>}
 */
export async function aplicaDesfechoDaFoto(env, req, desfecho, revs) {
  const foto = typeof req.fotoId === 'string' && idDriveValido(req.fotoId) ? req.fotoId : '';
  // Antes de ler os projetos: quanto menor o tempo entre ler e gravar a lista,
  // menos o pedido precisa ser refeito (src/gravacao.js).
  const achadas = foto ? await lugaresDasFotos(env, [fotoDoPedido(req)]) : null;
  const lugares = (achadas && achadas.get(foto)) || [];
  const events = await getEvents(env, true);
  const idx = indiceDoProjeto(events, req);
  const tirar = desfecho === 'removida' || desfecho === 'mantida';
  // Projeto excluído: a foto já não está no site, e "Remover" fecha o pedido.
  // Pedido sem id pode ser só troca de endereço; endereço em uso, um projeto
  // recriado com a mesma pasta: nos dois a foto pode continuar no ar.
  if (idx === -1 && req.eventId && !events.some(e => e.slug === req.eventSlug) && tirar) return {};
  if (!foto || idx === -1) {
    return { motivo: 'Nada mudou na galeria: não encontrei o projeto ou a foto deste pedido (o projeto foi excluído?). O pedido continua aberto.' };
  }
  // Manter nunca reexpõe o que outro pedido já mandou remover, nem pela cópia.
  if (!tirar && normalizaOcultas(events[idx].fotosOcultas).includes(foto)
    && (await listaPedidos(env)).some(r => r.id !== req.id && mandouRemover(r) && (r.fotoId === foto || lugares.some(c => c.id === r.fotoId)))) {
    return { motivo: 'Esta foto já foi removida por outro pedido e continua fora da galeria. Para fechar este, use "Remover da galeria".' };
  }

  /** @type {Map<number, string[]>} posição do projeto na lista → as fotos dele que mudam */
  const porProjeto = new Map([[idx, [foto]]]);
  if (tirar) for (const c of lugares) {
    const i = events.findIndex(e => e.slug === c.slug);
    if (i !== -1) porProjeto.set(i, [...(porProjeto.get(i) || []), c.id]);
  }
  /** @type {string[]} */
  const tambem = [];
  /** @type {string[]} */
  const semVaga = [];
  /** @type {[string[], string[]][]} as ocultas de antes e de depois, por projeto que mudou */
  const mudou = [];
  for (const [i, ids] of porProjeto) {
    const e = events[i];
    const antes = normalizaOcultas(e.fotosOcultas);
    const ocultas = tirar ? [...new Set([...antes, ...ids])] : antes.filter(x => !ids.includes(x));
    if (tirar && ocultas.length > GALERIA_MAX_OCULTAS) {
      if (i === idx) return { motivo: `A foto não pôde ser ocultada: o projeto já tem ${GALERIA_MAX_OCULTAS} fotos ocultas (o teto). Devolva alguma à galeria e tente de novo.` };
      semVaga.push(String(e.title || e.slug));
      continue;
    }
    const pendentesAntes = normalizaPendentes(e.ocultasPendentes);
    const pendentes = normalizaPendentes(pendentesAntes.filter(p => !ids.includes(p.id)), ocultas);
    if (ocultas.length === antes.length && pendentes.length === pendentesAntes.length) continue;
    const updatedAt = new Date().toISOString();
    revs[String(e.id)] = [String(e.updatedAt || ''), updatedAt];
    events[i] = { ...e, fotosOcultas: ocultas, ocultasPendentes: pendentes, updatedAt };
    mudou.push([antes, ocultas]);
    if (i !== idx) tambem.push(String(e.title || e.slug));
  }
  if (mudou.length) {
    await saveEvents(env, events);
    // "Remover da galeria": além de sair das páginas, as cópias da foto saem do R2.
    for (const [antes, depois] of mudou) await apagaCopiasDasOcultadas(env, antes, depois);
  }
  const noDrive = tirar ? arquivosNoDrive(events, lugares) : [];
  const noGoogle = tirar ? enderecosNoGoogle(events, [{ slug: String(events[idx].slug), id: foto }, ...lugares]) : [];
  return {
    ...(tambem.length ? { tambem } : {}),
    ...(noDrive.length ? { noDrive } : {}),
    ...(noGoogle.length ? { noGoogle } : {}),
    ...(semVaga.length ? { semVaga } : {}),
    ...(tirar && !achadas ? { semConferirCopias: true } : {}),
  };
}

/**
 * Onde está o projeto do pedido. Pelo id, que sobrevive à troca de endereço; o
 * slug só vale para pedidos gravados antes de o id existir.
 * @param {import('./utils.js').Evento[]} events
 * @param {Pedido} req
 */
function indiceDoProjeto(events, req) {
  return events.findIndex(e => (req.eventId ? e.id === req.eventId : e.slug === req.eventSlug));
}

/**
 * Algum pedido em vigor mandou remover esta foto, ela mesma ou uma cópia dela?
 * (Quem voltou atrás tem o pedido marcado como mantido e não conta.)
 * @param {Env} env
 * @param {string} foto
 */
export async function saiuAPedido(env, foto) {
  const pedidos = (await listaPedidos(env)).filter(r => r.fotoId && mandouRemover(r));
  if (pedidos.some(r => r.fotoId === foto)) return true;
  const lugares = pedidos.length ? await lugaresDasFotos(env, pedidos.map(fotoDoPedido)) : null;
  return !!lugares && pedidos.some(r => (lugares.get(r.fotoId) || []).some(c => c.id === foto));
}

/**
 * Oculta de novo, nesta lista de projetos, o que um pedido em vigor mandou remover:
 * o backup restaurado pode ser de antes da remoção (6.26.1, #516). Muda a lista recebida.
 * @param {Env} env
 * @param {import('./utils.js').Evento[]} events
 * @returns {Promise<number>} quantas fotos voltariam ao ar
 */
export async function reaplicaRemocoes(env, events) {
  const pedidos = (await listaPedidos(env)).filter(r => r.fotoId && mandouRemover(r));
  if (!pedidos.length) return 0;
  const lugares = await lugaresDasFotos(env, pedidos.map(fotoDoPedido)) || new Map();
  let quantas = 0;
  for (const r of pedidos) {
    // A do próprio pedido não depende da lista da pasta, que sai do banco com o projeto.
    const propria = { slug: String(events[indiceDoProjeto(events, r)]?.slug || ''), id: r.fotoId };
    for (const c of [propria, ...(lugares.get(r.fotoId) || [])]) {
      const i = events.findIndex(e => e.slug === c.slug);
      const ocultas = i === -1 ? [] : normalizaOcultas(events[i].fotosOcultas);
      if (i === -1 || ocultas.includes(c.id) || ocultas.length >= GALERIA_MAX_OCULTAS) continue;
      events[i] = { ...events[i], fotosOcultas: [...ocultas, c.id] };
      quantas++;
    }
  }
  return quantas;
}

/** A foto do pedido, com o que ele guardou para achar as cópias. @param {Pedido} r */
const fotoDoPedido = r => ({ id: r.fotoId, nome: r.fotoNome, medidas: r.fotoMedidas });


/**
 * "Pedir remoção desta foto", feito por um VISITANTE da galeria. O pedido NÃO
 * esconde a foto: só o dono esconde, depois de analisar (decisão do dono,
 * nov/2026). Ele é registrado como qualquer outro pedido de remoção — aparece
 * em Pedidos e gera os dois e-mails (ao dono, na hora; ao visitante, a
 * confirmação) —, e o dono decide no painel: "Remover da galeria" ou "Manter na
 * galeria". "Responsável por um menor" leva assunto de prioridade.
 *
 * Endpoint próprio, e não o /api/removal-request: aquele pede telefone, o
 * aceite da política e uma forma de identificar a foto (número, link ou
 * arquivo) — três campos que aqui não existem (a foto é a que o visitante tem
 * aberta). O miolo comum (gravar, avisar, confirmar) é `registraPedidoPublico`.
 *
 * Ordem, da mais barata à mais cara, e cada passo só roda se o anterior passou:
 * token do formulário, limite de pedidos por IP, Turnstile, corpo, acesso ao
 * álbum (as mesmas regras da galeria: família/privado só com o passe ou com o
 * token da página dele, "Em breve" é 404) e a foto estar NA LISTAGEM. Custo no pior caso (listagem
 * fria): ~45 subrequisições dos 50 do plano free; no caso comum, ~10. Escritas
 * de KV: só as do pedido (registro + carimbo dos e-mails), NENHUMA do evento —
 * e nunca uma por visitante.
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} [ctx]
 */
export async function handleGaleriaRemocao(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  // O token leva o projeto da página que o emitiu (6.36.1): é a prova de que quem
  // pede abriu ESTA galeria. O passe de família/privado não chega aqui, porque o
  // cookie dele é preso a /galeria/<slug> e o navegador não o manda para /api/.
  let daPagina = false;
  const formSecret = signingSecret(env);
  if (formSecret) {
    const confere = (/** @type {string} */ scope) => verifyToken(formSecret, String(body.form_token || ''), {
      purpose: 'form', scope, ttlSecs: FORM_TOKEN_TTL_SECS, minAgeSecs: FORM_TOKEN_MIN_AGE_SECS,
    });
    let t = await confere(escopoDaRemocao(validateSlug(body.slug) ? body.slug : ''));
    daPagina = t.ok;
    // A página que já estava aberta antes da 6.36.1 traz o token sem o projeto.
    if (t.reason === 'invalid') t = await confere('galeria-remocao');
    if (!t.ok) {
      return t.reason === 'expired'
        ? jsonErr('A página ficou aberta tempo demais. Recarregue e envie de novo.', 410)
        : jsonErr('Não foi possível validar o envio. Recarregue a página e tente novamente.', 403);
    }
  }

  // Teto de PEDIDOS por IP/dia (cada um custa 2 escritas de KV). Antes do
  // Turnstile para que um robô com token válido não gaste siteverify à toa.
  // Dois degraus: até GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA o pedido vai ao painel
  // (2 escritas de KV); acima disso vai só por e-mail (0 escritas) até o teto
  // GALERIA_REMOCAO_EMAIL_POR_IP_DIA. Só depois disso o 429, em português claro.
  let semPainel = false;
  if (!await checkRateLimit(env, ip, 'galeria-remocao', GALERIA_REMOCAO_PEDIDOS_POR_IP_DIA, 86400)) {
    if (!await checkRateLimit(env, ip, 'galeria-remocao-email', GALERIA_REMOCAO_EMAIL_POR_IP_DIA, 86400)) {
      return jsonErr('Recebemos muitos pedidos deste endereço hoje. Para os próximos, escreva para privacidade@lucafchala.com.', 429);
    }
    // No plano pago do Workers (v3.8.3) o KV sobra: o pedido vai ao painel
    // também, porque o e-mail pode estar no teto do dia (EMAIL_TETO_DIA).
    semPainel = !planoPago(env);
  }
  if (!(await verifyTurnstile(body.turnstileToken, env))) {
    return jsonErr('A verificação de segurança não passou. Tente de novo.', 403);
  }

  const { slug, foto } = body;
  if (!validateSlug(slug)) return jsonErr('Projeto inválido.', 400);
  if (typeof foto !== 'string' || !idDriveValido(foto)) return jsonErr('Foto inválida.', 400);
  if (!GALERIA_REMOCAO_MOTIVOS.includes(body.motivo)) return jsonErr('Escolha o motivo do pedido.', 400);
  const motivo = /** @type {string} */ (body.motivo);
  const email = String(body.email || '').trim().toLowerCase();
  if (!email || email.length > 200 || !EMAIL_RE.test(email)) return jsonErr('E-mail inválido.', 400);
  const mensagem = String(body.mensagem || '').slice(0, 1000);

  // As regras da galeria, as mesmas de quem abre a página.
  if (!await podeVerGaleria(request, env, slug)) {
    if (!await faltaSoOPasse(request, env, slug)) return notFound();
    if (!daPagina) return jsonErr(MSG_PASSE_VENCIDO, 403);
  }
  const evento = (await getEvents(env)).find(e => e.slug === slug);
  if (!evento) return notFound();
  if (!pastaDoDrive(evento.driveUrl)) return notFound();
  // Projeto com capítulos: o pedido TEM de dizer o capítulo, e a foto é
  // procurada só na pasta dele (o ID da pasta nunca vem do navegador).
  const capSlug = typeof body.cap === 'string' ? body.cap : '';
  if (capSlug && !CAP_SLUG_RE.test(capSlug)) return jsonErr('Capítulo inválido.', 400);
  if (!!evento.galeriaCapitulos !== !!capSlug) return notFound();
  const alvoLista = await alvoDaGaleria(env, evento, capSlug, false, ctx);
  if (alvoLista.kind === 'nao') return notFound();
  if (alvoLista.kind === 'erro' || !alvoLista.pasta) {
    return jsonErr('Não consegui conferir a galeria agora. Tente de novo em alguns minutos ou escreva para privacidade@lucafchala.com.', 503);
  }
  const capitulo = alvoLista.capitulo;

  /** @type {import('./drive.js').ListagemDrive} */
  let listagem;
  try {
    listagem = await listaPasta(env, alvoLista.pasta, { ctx, ...opcoesDaLista(evento, alvoLista.maxChamadas, alvoLista.capitulo) });
  } catch (e) {
    if (!(e instanceof DriveError)) throw e;
    return jsonErr('Não consegui conferir a galeria agora. Tente de novo em alguns minutos ou escreva para privacidade@lucafchala.com.', 503);
  }
  // A foto TEM de estar na listagem do álbum: o ID vem do navegador.
  const achada = achaFoto(listagem, foto);
  if (!achada) return jsonErr('Essa foto não está mais nesta galeria.', 404);

  // `ocultada` é só informação para o dono: a foto JÁ estava oculta (ele mesmo
  // a escondeu antes). O pedido nunca esconde nada.
  const pedidoId = generateId();
  const ocultada = normalizaOcultas(evento.fotosOcultas).includes(foto);
  const fotoMedidas = medidasDaFoto(achada[1], achada[2], achada[4]);

  const req = {
    id:         pedidoId,
    eventSlug:  slug,
    eventId:    evento.id,
    eventTitle: evento.title || slug,
    method:     'galeria',
    origem:     'galeria',
    // O link da galeria: o dono, logado, abre a foto e decide.
    value:      `${new URL(request.url).origin}/galeria/${slug}${capitulo ? `/${capitulo.slug}` : ''}`,
    fotoId:     foto,
    fotoNome:   String(achada[3] || '').slice(0, 200),
    ...(fotoMedidas ? { fotoMedidas } : {}),
    ...(capitulo ? { capSlug: capitulo.slug, capitulo: capitulo.nome.slice(0, 80) } : {}),
    motivo,
    prioridade: motivo === 'menor',
    ocultada,
    email,
    phone:      '',
    message:    mensagem,
    fileName:   null,
    fileBase64: null,
    ...marcaDaIsca(body),
    resolved:   false,
    createdAt:  new Date().toISOString(),
  };
  /** @type {Record<string, any> & { emailStatus?: string, confirmEmailStatus?: string|null }} */
  const novo = { ...req };
  const resultado = await registraPedidoPublico(env, req, novo, { semPainel });
  if (resultado === 'perdido') return jsonErr(MSG_PEDIDO_NAO_REGISTRADO, 503);
  // Já temos a listagem: o autor da foto é avisado sem nova ida ao Drive. Nada
  // do solicitante (e-mail, mensagem) vai junto.
  ctx?.waitUntil(avisaAutor(env, evento, { fotoId: foto, tipo: 'pedido', motivo, ocultada, listagem, capitulo: capitulo ? capitulo.slug : '', capituloNome: capitulo ? capitulo.nome : '' }));
  return jsonOk({ ok: true });
}
