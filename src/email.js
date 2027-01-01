// Todos os e-mails que o site manda (Resend), a cota do dia e os alertas ao dono.

import { enderecoDaFoto } from './albuns.js';
import { ehPrevia } from './ambiente.js';
import { EMAIL_RESERVA_ALERTAS, EMAIL_TETO_DIA, NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS, PEDIDO_PRAZO_DIAS, PEDIDO_PRAZO_MENOR_DIAS } from './config.js';
import { dataHoraBR } from './datas.js';
import { noteDegraded, noteKvFailure } from './degradacao.js';
import { escape } from './html.js';
import { checkRateLimit, peekRateLimit } from './limites.js';
import { sanitizeFilename } from './security.js';

/** @typedef {import('./tipos.js').Env} Env */
/** @typedef {import('./tipos.js').Pedido} Pedido */

// Abort outbound transactional-email calls if Resend hangs, so a slow upstream
// never holds the request past this budget.
const EMAIL_TIMEOUT_MS = 10_000;
// Minimum gap between unhandled-exception alert emails — a single global
// cooldown (not per-error-type) so an incident that throws repeatedly can't
// flood the inbox; still frequent enough that a real outage is noticed fast.
const ERROR_ALERT_COOLDOWN_SECS = 900;
/** @type {{ env: Env, em: number } | null} */
let ultimoAlertaDeErro = null;

// Corpo de toda chamada ao Resend. Numa PRÉVIA de PR (`AMBIENTE = "previa"`,
// só no bloco [previews] do wrangler.toml — ver src/previa.js) o assunto ganha
// "[PRÉVIA] " na frente: o e-mail sai de verdade, para dar para testar o
// fluxo inteiro, mas ninguém o confunde com um do site real. Em produção a
// variável não existe e o corpo sai idêntico ao JSON.stringify de antes.
//
// Com a ferramenta "E-mail → tudo para o dono" da prévia (`PREVIA_EMAIL =
// "dono"`, que só src/previa.js põe no env), todo e-mail vai para ADMIN_EMAIL
// e o assunto diz para quem ele iria: dá para testar a confirmação de um
// pedido ou o código por e-mail com qualquer endereço inventado sem escrever
// para ninguém de fora.
/**
 * @param {{ AMBIENTE?: string, PREVIA_EMAIL?: string, ADMIN_EMAIL?: string } | null | undefined} env
 * @param {Record<string, unknown>} dados
 */
export function corpoResend(env, dados) {
  if (!env || !ehPrevia(env)) return JSON.stringify(dados);
  /** @type {Record<string, unknown>} */
  const corpo = { ...dados };
  let marca = '[PRÉVIA] ';
  if (env.PREVIA_EMAIL === 'dono' && env.ADMIN_EMAIL) {
    const para = /** @type {unknown[]} */ ([]).concat(dados.to ?? []).map(String).join(', ');
    corpo.to = env.ADMIN_EMAIL;
    delete corpo.cc;
    delete corpo.bcc;
    if (para.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) marca = `[PRÉVIA → ${para}] `;
  }
  if (typeof dados.subject === 'string' && !dados.subject.startsWith('[PRÉVIA')) corpo.subject = marca + dados.subject;
  return JSON.stringify(corpo);
}
/**
 * O teto de e-mails do site inteiro por dia: UMA janela fixa (vira à meia-noite
 * UTC) para todo envio — ver EMAIL_TETO_DIA. Sem vaga, o e-mail não sai e o
 * caso fica no registro de degradações (o pedido de remoção continua no
 * painel).
 * @param {Env} env
 * @param {'comum' | 'alerta'} [classe] `alerta`: aviso ao dono de que algo está
 *   errado; tem EMAIL_RESERVA_ALERTAS vagas que o resto do site não gasta
 */
export async function cotaDeEmail(env, classe = 'comum') {
  if (!env.RATELIMIT) return true;
  if (classe !== 'alerta' && !await checkRateLimit(env, 'global', 'email-dia-comum', EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS, 86400)) {
    noteDegraded('e-mail do dia esgotado', `o teto de ${EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS} e-mails por dia foi atingido (volta à meia-noite UTC); o resto fica no painel`);
    return false;
  }
  if (!await checkRateLimit(env, 'global', 'email-dia', EMAIL_TETO_DIA, 86400)) {
    noteDegraded('e-mail do dia esgotado', `o teto de ${EMAIL_TETO_DIA} e-mails por dia foi atingido (volta à meia-noite UTC)`);
    return false;
  }
  return true;
}

/**
 * Ainda há vaga para um e-mail comum hoje? Só olha, não gasta: para a tela
 * avisar ANTES de dizer "código enviado".
 * @param {Env} env
 */
export async function haCotaDeEmail(env) {
  return !env.RATELIMIT || peekRateLimit(env, 'global', 'email-dia-comum', EMAIL_TETO_DIA - EMAIL_RESERVA_ALERTAS, 86400);
}

/**
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendRemovalEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return false;
  if (!(await cotaDeEmail(env))) return false;

  const methodLabel = /** @type {Record<string, string>} */ ({ number: 'Número da foto', url: 'Link da foto', upload: 'Arquivo enviado', galeria: 'Pedido pela galeria' })[req.method] || req.method;
  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant
  const galeria = req.origem === 'galeria';
  const motivo = /** @type {Record<string, string>} */ ({ eu: 'Sou eu na foto', menor: 'Sou responsável por um menor na foto', outro: 'Outro motivo' })[req.motivo] || '';
  // Linhas só do pedido em que a foto é conhecida (feito na galeria, ou com o
  // link dela): qual é, e o que o site fez com ela. O link abre a galeria; o dono logado vê a foto marcada.
  const linhasGaleria = galeria ? `
    ${req.capitulo ? `<tr><td style="padding:8px 0;color:#666">Capítulo</td><td style="padding:8px 0">${esc(req.capitulo)}</td></tr>` : ''}
    ${req.fotoNome ? `<tr><td style="padding:8px 0;color:#666">Foto</td><td style="padding:8px 0">${esc(req.fotoNome)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666">Situação</td><td style="padding:8px 0">${req.ocultada ? 'A foto já estava <strong>oculta</strong> da galeria. Decida no painel → Pedidos' : 'A foto <strong>continua na galeria</strong> até você decidir. Painel → Pedidos: “Remover da galeria” ou “Manter na galeria”'}</td></tr>` : '';

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🗑 Solicitação de remoção de foto</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">Recebida via fotos.lucafchala.com</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:8px 0;color:#666;width:120px">Projeto</td><td style="padding:8px 0"><strong>${esc(req.eventTitle)}</strong> &nbsp;<span style="color:#aaa">/${esc(req.eventSlug)}</span></td></tr>
    <tr><td style="padding:8px 0;color:#666">Tipo</td><td style="padding:8px 0">${esc(methodLabel)}</td></tr>
    ${req.prioridade ? '<tr><td style="padding:8px 0;color:#b00020;font-weight:bold" colspan="2">PRIORIDADE: o pedido é de responsável por um menor de idade</td></tr>' : ''}
    ${motivo ? `<tr><td style="padding:8px 0;color:#666">Motivo</td><td style="padding:8px 0">${esc(motivo)}</td></tr>` : ''}
    ${linhasGaleria}
    ${req.value ? `<tr><td style="padding:8px 0;color:#666">${req.method === 'galeria' ? 'Galeria' : 'Identificação'}</td><td style="padding:8px 0">${esc(req.value)}</td></tr>` : ''}
    ${req.method === 'upload' ? `<tr><td style="padding:8px 0;color:#666">Arquivo</td><td style="padding:8px 0">${esc(req.fileName || 'em anexo')}</td></tr>` : ''}
    ${req.email ? `<tr><td style="padding:8px 0;color:#666">E-mail</td><td style="padding:8px 0">${esc(req.email)}</td></tr>` : ''}
    ${req.phone ? `<tr><td style="padding:8px 0;color:#666">Telefone</td><td style="padding:8px 0">${esc(req.phone)}</td></tr>` : ''}
    ${req.message ? `<tr><td style="padding:8px 0;color:#666;vertical-align:top">Mensagem</td><td style="padding:8px 0">${esc(req.message)}</td></tr>` : ''}
    ${req.isca ? '<tr><td style="padding:8px 0;color:#666;vertical-align:top">Atenção</td><td style="padding:8px 0">O campo escondido do formulário veio preenchido: pode ser robô, ou o preenchimento automático de quem pediu. O pedido está no painel como os outros</td></tr>' : ''}
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR(req.createdAt)}</td></tr>
  </table>
  <p style="margin-top:24px;font-size:12px;color:#bbb">Gerencie as solicitações em fotos.lucafchala.com/dashboard</p>
</div>`;

  /** @type {{ from: string, to: (string|undefined)[], subject: string, html: string, attachments?: {filename: string, content: string}[] }} */
  const body = {
    from: 'Fotos <noreply@lucafchala.com>',
    to: [env.ADMIN_EMAIL],
    subject: `${req.prioridade ? '🚨 PRIORIDADE (menor) · ' : ''}🗑 Remoção solicitada — ${req.eventTitle}`,
    html,
  };

  if (req.fileBase64 && req.fileName) {
    // O nome vem cru do formulário público e vira o filename do anexo MIME.
    // sanitizeFilename() tira travessia de caminho, CR/LF e dupla extensão —
    // ver o comentário em security.js para o que cada uma delas faria aqui.
    body.attachments = [{ filename: sanitizeFilename(req.fileName), content: req.fileBase64 }];
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendResolvedEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !req.email) return false;
  if (!(await cotaDeEmail(env))) return false;

  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">✓ Solicitação atendida</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:16px">Olá! Sua solicitação de remoção de foto referente ao projeto <strong>${esc(req.eventTitle)}</strong> foi <strong>atendida</strong>.</p>
  ${req.value ? `<p style="font-size:14px;line-height:1.6;color:#444">Identificação: ${esc(req.value)}</p>` : ''}
  <p style="margin-top:24px;font-size:14px;line-height:1.6;color:#444">${req.origem === 'galeria' ? 'A foto saiu da galeria do site.' : 'A foto foi removida do arquivo público.'} Obrigado por avisar!</p>
  ${req.origem === 'galeria' ? '<p style="margin-top:12px;font-size:14px;line-height:1.6;color:#444">Ela pode levar mais alguns dias para sumir também da busca do Google. O arquivo original continua guardado no Drive, e quem tem o link da pasta ainda pode vê-lo. Se ela voltar a aparecer, me avise por um dos contatos abaixo.</p>' : ''}
  <p style="margin-top:12px;font-size:13px;line-height:1.6;color:#666">Qualquer outra dúvida, fale comigo pelo <a href="https://wa.me/5511989211178" style="color:#888">WhatsApp</a> ou envie um e-mail para <a href="mailto:suporte@lucafchala.com" style="color:#888">suporte@lucafchala.com</a>.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [req.email],
      subject: `Solicitação atendida — ${req.eventTitle}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * Resposta a quem pediu a remoção de uma foto da galeria quando o dono decidiu
 * MANTER a foto. Só o que ele precisa saber: o pedido foi analisado e a foto
 * continua; e por onde continuar a conversa. Nada do autor da foto.
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendMantidaEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !req.email) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Resposta ao seu pedido de remoção</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:16px">Olá! Analisamos o seu pedido de remoção de foto do projeto <strong>${esc(req.eventTitle)}</strong>${req.fotoNome ? ` (${esc(req.fotoNome)})` : ''} e decidimos <strong>manter a foto na galeria</strong>.</p>
  <p style="margin-top:12px;font-size:14px;line-height:1.6;color:#444">Se você não concorda, escreva para <a href="mailto:privacidade@lucafchala.com" style="color:#888">privacidade@lucafchala.com</a> explicando o motivo; o pedido será analisado de novo.</p>
  <p style="margin-top:12px;font-size:13px;line-height:1.6;color:#666">Qualquer outra dúvida, fale comigo pelo <a href="https://wa.me/5511989211178" style="color:#888">WhatsApp</a> ou envie um e-mail para <a href="mailto:suporte@lucafchala.com" style="color:#888">suporte@lucafchala.com</a>.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [req.email],
      subject: `Resposta ao seu pedido — ${req.eventTitle}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * Aviso ao dono (v3.7): a moderação automática marcou fotos de um álbum.
 * O site não esconde nada sozinho: o dono confere e oculta o que precisar.
 * Cada linha leva o link da foto (o dono, logado, vê também as ocultas e as
 * mostra de novo no visualizador). Nada de imagem no e-mail.
 * @param {Env} env
 * @param {{ titulo: string, slug: string, origem: string, fotos: { id: string, cap: string, autor: string, rotulos: string, daTurma: boolean }[] }} d
 */
export async function sendModeracaoEmail(env, d) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL || !d.fotos.length) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const daTurma = d.fotos.filter(f => f.daTurma).length;
  const linhas = d.fotos.slice(0, 50).map(f => {
    const url = enderecoDaFoto(d.slug, f.cap || '', f.id);
    return `<tr><td style="padding:6px 0"><a href="${esc(url)}" style="color:#1a1a1a">${esc(f.cap || 'galeria')} · ${esc(f.id.slice(0, 10))}…</a></td><td style="padding:6px 8px;color:#666">${esc(f.autor || '—')}</td><td style="padding:6px 0;color:#666">${esc(f.rotulos)}</td><td style="padding:6px 0 6px 8px">${f.daTurma ? '<strong>da turma</strong>' : 'fotógrafo'}</td></tr>`;
  }).join('');
  const html = `
<div style="font-family:sans-serif;max-width:640px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Moderação automática: ${d.fotos.length} ${d.fotos.length === 1 ? 'foto marcada' : 'fotos marcadas'}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:16px">${esc(d.titulo)} · fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6"><strong>Nada foi escondido</strong>: as fotos continuam no álbum até você decidir. ${daTurma ? `${daTurma} ${daTurma === 1 ? 'é' : 'são'} da turma (confira primeiro). ` : ''}Para tirar uma do álbum, abra o link logado no painel e toque em "Ocultar" no visualizador.</p>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px">${linhas}</table>
  ${d.fotos.length > 50 ? `<p style="font-size:12px;color:#888">E mais ${d.fotos.length - 50}.</p>` : ''}
  <p style="margin-top:20px;font-size:12px;color:#bbb">Amazon Rekognition (DetectModerationLabels), confiança mínima de 80%. Pode errar: confira cada uma.</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [env.ADMIN_EMAIL],
      subject: `Moderação: ${d.fotos.length} ${d.fotos.length === 1 ? 'foto marcada' : 'fotos marcadas'} — ${d.titulo}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * O texto de cada ocorrência do aviso ao autor (v3.1). Pura, para o teste.
 * @param {'pedido' | 'removida' | 'mantida_na_galeria' | 'mantida' | 'devolvida' | 'oculta' | 'restaurada'} tipo
 * @param {boolean} ocultada só no 'pedido': a foto já estava oculta (o dono a escondeu antes)?
 */
export function textoAvisoAutor(tipo, ocultada) {
  switch (tipo) {
    case 'pedido':
      return {
        assunto: 'Pedido de remoção de uma foto sua',
        frase: ocultada
          ? 'Chegou um pedido de remoção de uma foto sua. Ela já estava oculta da galeria e o pedido aguarda a decisão do Luca.'
          : 'Chegou um pedido de remoção de uma foto sua. Ela continua na galeria e o pedido aguarda a decisão do Luca.',
      };
    case 'removida':
      return { assunto: 'Uma foto sua foi removida da galeria', frase: 'O Luca analisou o pedido de remoção e decidiu remover a foto da galeria.' };
    case 'mantida_na_galeria':
      return { assunto: 'Uma foto sua continua na galeria', frase: 'O Luca analisou o pedido de remoção e decidiu manter a foto na galeria.' };
    case 'mantida':
      return { assunto: 'Uma foto sua continua oculta', frase: 'O Luca analisou o pedido de remoção: a foto continua oculta da galeria.' };
    case 'devolvida':
      return { assunto: 'Uma foto sua voltou à galeria', frase: 'O Luca analisou o pedido de remoção: a foto voltou à galeria.' };
    case 'oculta':
      return { assunto: 'Uma foto sua foi ocultada', frase: 'O Luca ocultou uma foto sua da galeria.' };
    default:
      return { assunto: 'Uma foto sua voltou à galeria', frase: 'O Luca devolveu uma foto sua à galeria.' };
  }
}

/**
 * Aviso ao autor de uma foto. Conteúdo mínimo: projeto, capítulo e seção,
 * miniatura e link da foto, categoria do motivo, data e o que aconteceu. NUNCA
 * o e-mail nem a mensagem de quem pediu a remoção.
 * @param {Env} env
 * @param {{ to: string, tipo: 'pedido' | 'removida' | 'mantida_na_galeria' | 'mantida' | 'devolvida' | 'oculta' | 'restaurada', projeto: string, capitulo?: string, secao?: string, fotoId: string, motivo?: string, ocultada?: boolean }} d
 */
export async function sendAutorEmail(env, d) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !d.to) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const { assunto, frase } = textoAvisoAutor(d.tipo, !!d.ocultada);
  // Quem teve a foto tirada sabe o motivo e por onde contestar (ECA Digital, art. 30).
  const foraDaGaleria = ['removida', 'mantida', 'oculta'].includes(d.tipo);
  const motivos = /** @type {Record<string, string>} */ ({
    eu: 'a pessoa que pediu aparece na foto',
    menor: 'quem pediu é responsável por um menor que aparece na foto',
    outro: 'outro motivo',
  });
  const onde = [d.projeto, d.capitulo, d.secao].filter(Boolean).map(esc).join(' · ');
  const thumb = `https://lh3.googleusercontent.com/d/${encodeURIComponent(d.fotoId)}=w320`;
  const link = `https://drive.google.com/file/d/${encodeURIComponent(d.fotoId)}/view`;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">${esc(assunto)}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:12px">${esc(frase)}</p>
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 4px">Onde: ${onde}</p>
  ${(d.tipo === 'pedido' || d.tipo === 'removida') && d.motivo && motivos[d.motivo] ? `<p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 4px">Motivo: ${esc(motivos[d.motivo])}</p>` : ''}
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 12px">Data: ${esc(dataHoraBR())}</p>
  <p style="margin:0 0 12px"><a href="${link}"><img src="${thumb}" alt="Miniatura da foto" width="160" style="max-width:160px;border-radius:6px"></a></p>
  <p style="font-size:13px;line-height:1.6;color:#666"><a href="${link}" style="color:#888">Ver a foto</a></p>
  <p style="margin-top:20px;font-size:13px;line-height:1.6;color:#666">${foraDaGaleria ? 'Não concorda? Escreva para' : 'O Luca cuida da resposta a quem pediu; você não precisa fazer nada. Dúvidas:'} <a href="mailto:privacidade@lucafchala.com" style="color:#888">privacidade@lucafchala.com</a>${foraDaGaleria ? ' dizendo por quê: o Luca relê o caso e responde em até 15 dias' : ''}.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [d.to],
      subject: `${assunto} — ${d.projeto}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * Resumo de fotos que sumiram da pasta do Drive (v3.1), um e-mail por
 * releitura. Ao dono, traz tudo; a cópia ao autor (`paraAutor`) traz só as
 * fotos dele, sem a contagem das outras. Os nomes de arquivo vêm do Drive e
 * entram escapados.
 * @param {Env} env
 * @param {{
 *   to: string, paraAutor?: boolean, projeto: string, capitulo?: string,
 *   itens: { nome: string, autor: string, secao: string, captura: string }[],
 *   naoConferidas?: number, de: string, ate: string,
 * }} d
 */
export async function sendSumiramEmail(env, d) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !d.to) return false;
  if (!(await cotaDeEmail(env))) return false;
  const esc = escape;
  const onde = [d.projeto, d.capitulo].filter(Boolean).map(esc).join(' · ');
  const n = d.itens.length;
  const assunto = d.paraAutor
    ? (n === 1 ? 'Uma foto sua sumiu da pasta do Drive' : `${n} fotos suas sumiram da pasta do Drive`)
    : (n + (d.naoConferidas || 0) === 1 ? 'Uma foto sumiu da pasta do Drive' : `${n + (d.naoConferidas || 0)} fotos sumiram da pasta do Drive`);
  const linhas = d.itens.map(i => `<li style="margin:0 0 8px"><strong>${esc(i.nome)}</strong><br><span style="color:#666">${[i.autor && `autor: ${esc(i.autor)}`, i.captura && `captura: ${esc(i.captura)}`, i.secao && `seção: ${esc(i.secao)}`].filter(Boolean).join(' · ')}</span></li>`).join('');
  const extra = !d.paraAutor && d.naoConferidas
    ? `<p style="font-size:14px;line-height:1.6;margin:0 0 12px">${d.itens.length ? 'Além dessas, ' : ''}<strong>${d.naoConferidas}</strong> ${d.naoConferidas === 1 ? 'foto também sumiu' : 'fotos também sumiram'}, sem conferência individual (muitas de uma vez, ou o Google não respondeu). Veja a pasta no Drive.</p>`
    : '';
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">${esc(assunto)}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 4px">Onde: ${onde}</p>
  <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 12px">Sumiu entre ${esc(d.de)} e ${esc(d.ate)} (as duas leituras da pasta).</p>
  ${linhas ? `<ul style="font-size:14px;line-height:1.5;padding-left:18px;margin:0 0 12px">${linhas}</ul>` : ''}
  ${extra}
  <p style="font-size:13px;line-height:1.6;color:#666">Uma foto movida para uma pasta sem acesso público também aparece aqui: para o Google, as duas somem igual (#269). Se foi engano, quem enviou pode reenviar; arquivos apagados vão para a lixeira de quem é dono do arquivo.</p>
  ${d.paraAutor ? '<p style="font-size:13px;line-height:1.6;color:#666">Você não precisa fazer nada. Dúvidas: <a href="mailto:privacidade@lucafchala.com" style="color:#888">privacidade@lucafchala.com</a>.</p>' : '<p style="font-size:13px;line-height:1.6;color:#666">A lista fica no painel, em "Fotos apagadas recentemente" (30 dias).</p>'}
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [d.to],
      subject: `${assunto} — ${d.projeto}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

/**
 * @param {Env} env
 * @param {{ name: string, email: string, message: string }} msg
 */
export async function sendSupportEmail(env, { name, email, message }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return false;
  if (!(await cotaDeEmail(env))) return false;

  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">📬 Nova mensagem de suporte</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">Recebida via fotos.lucafchala.com/suporte</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    ${name ? `<tr><td style="padding:8px 0;color:#666;width:80px">Nome</td><td style="padding:8px 0">${esc(name)}</td></tr>` : ''}
    ${email ? `<tr><td style="padding:8px 0;color:#666">E-mail</td><td style="padding:8px 0"><a href="mailto:${esc(email)}">${esc(email)}</a></td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666;vertical-align:top">Mensagem</td><td style="padding:8px 0;white-space:pre-wrap">${esc(message)}</td></tr>
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [env.ADMIN_EMAIL],
      reply_to: email || undefined,
      subject: `📬 Suporte${name ? ` — ${name.replace(/[\r\n]/g, ' ')}` : ''}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

// Fire-and-forget alert when an unhandled exception reaches the top-level
// fetch() catch — a tripwire so an outage/bug is noticed without watching
// logs. Never throws (called via ctx.waitUntil(...).catch) and never includes
// request bodies/headers/IP — only error message, truncated stack, and route
// — to avoid ever mailing visitor PII. Global cooldown, not per-error.
/**
 * @param {Env} env
 * @param {unknown} err
 * @param {{ path?: string, method?: string, [k: string]: any }} [context]
 */
export async function sendErrorAlert(env, err, context = {}) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  // Trava do próprio isolate ANTES da do KV. A do KV sozinha não segura uma
  // rajada: a leitura que deu `null` fica em cache no colo por até 60 s, então
  // numa onda de 500 (o público de um evento chegando junto) cada requisição
  // via "sem cooldown", gravava no KV e mandava e-mail — centenas de escritas
  // contra as 1000/dia da conta e de e-mails contra a franquia do Resend, que
  // é a mesma do suporte e da remoção. Marcada antes do primeiro await, como
  // a do Kuma. Por `env`, como a memória do healthz, para não vazar entre testes.
  const agora = Date.now();
  if (ultimoAlertaDeErro && ultimoAlertaDeErro.env === env
      && agora - ultimoAlertaDeErro.em < ERROR_ALERT_COOLDOWN_SECS * 1000) return false;
  ultimoAlertaDeErro = { env, em: agora };
  try {
    const cooldownKey = 'error-alert:cooldown';
    if (await env.FOTOS.get(cooldownKey)) return false;
    await env.FOTOS.put(cooldownKey, '1', { expirationTtl: ERROR_ALERT_COOLDOWN_SECS });
  } catch { /* KV hiccup shouldn't block the alert or the response */ }
  // A vaga do dia só DEPOIS das travas (v3.8.9): pedida antes, cada erro de
  // uma onda gastava uma vaga sem mandar e-mail nenhum.
  if (!(await cotaDeEmail(env, 'alerta'))) return false;

  const esc = escape;
  // `catch` entrega `unknown`; um narrow explícito é o que deixa ler .stack
  // sem fingir que todo throw é Error.
  const e = /** @type {{ message?: unknown, stack?: unknown }} */ (err ?? {});
  const message = e.message ? String(e.message) : String(err);
  const stack = e.stack ? String(e.stack).slice(0, 2000) : '';

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🔴 Erro no site</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — captado no catch-all do Worker</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    ${context.path ? `<tr><td style="padding:8px 0;color:#666;width:80px">Rota</td><td style="padding:8px 0">${esc(context.method || '')} ${esc(context.path)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666;vertical-align:top">Mensagem</td><td style="padding:8px 0">${esc(message)}</td></tr>
    ${stack ? `<tr><td style="padding:8px 0;color:#666;vertical-align:top">Stack</td><td style="padding:8px 0;white-space:pre-wrap;font-family:monospace;font-size:11px;color:#555">${esc(stack)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
  <p style="margin-top:20px;font-size:12px;color:#bbb">Próximos erros ficam em silêncio por ${Math.round(ERROR_ALERT_COOLDOWN_SECS / 60)} min para não lotar a caixa de entrada.</p>
</div>`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, {
        from: 'Fotos <noreply@lucafchala.com>',
        to: [env.ADMIN_EMAIL],
        subject: `🔴 Erro no site${context.path ? ` — ${context.path}` : ''}`,
        html,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Alerta de saídas da busca pelo rosto em excesso (v3.8.9): o teto do dia
// (ROSTO_SAIR_POR_DIA) foi atingido. Pode ser a turma, pode ser alguém tirando
// os outros da busca; quem decide é o dono, olhando a lista no painel. Um por
// dia (quem chama trava). Mesmo contrato dos outros alertas: nunca lança, e
// não leva dado de visitante — só a contagem.
/**
 * @param {Env} env
 * @param {{ titulo: string, teto: number }} d
 */
export async function sendSaidasAlert(env, { titulo, teto }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Muitas saídas da busca pelo rosto hoje</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — ${esc(titulo)}</p>
  <p style="font-size:14px;line-height:1.6">O limite de <strong>${esc(teto)}</strong> pedidos de "não quero aparecer na busca" por dia foi atingido. Os próximos de hoje são recusados, com o e-mail de privacidade.</p>
  <p style="font-size:14px;line-height:1.6">Qualquer foto de rosto serve para pedir a saída, então pode ser alguém tirando outras pessoas da busca. Confira em <strong>/dashboard → editar o projeto → Quem saiu da busca</strong>: cada saída tem a data e pode ser desfeita.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()} · um alerta deste tipo por dia.</p>
</div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject: 'Muitas saídas da busca pelo rosto hoje', html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Pedidos de acesso esperando (v6.3.0, evento só para aprovados): no máximo um
// por dia (o cron das 03:00 UTC manda), com os pedidos que chegaram nas
// últimas 24 h. Nenhum nome nem selfie no e-mail: só quantos, e o link.
/**
 * @param {Env} env
 * @param {{ titulo: string, novos: number, pendentes: number, link: string }[]} itens
 */
export async function sendPedidosDeAcessoAlert(env, itens, { imediato = false } = {}) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL || !itens.length) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape;
  const linhas = itens.map(i => `<li style="margin-bottom:8px"><strong>${esc(i.titulo)}</strong>: ${esc(i.novos)} ${i.novos === 1 ? 'pedido novo' : 'pedidos novos'} (${esc(i.pendentes)} esperando no total). <a href="${esc(i.link)}">Abrir os pedidos</a></li>`).join('');
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Pedidos de acesso esperando</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — evento só para aprovados</p>
  <ul style="font-size:14px;line-height:1.6;padding-left:18px">${linhas}</ul>
  <p style="font-size:13px;line-height:1.6;color:#555">O pedido parado há 7 dias é recusado sozinho, e a selfie é apagada.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()} · ${imediato ? 'um pedido não foi liberado sozinho (a pessoa não apareceu nas fotos, ou a busca não pôde rodar); no máximo um aviso destes a cada 15 minutos' : 'no máximo um e-mail destes por dia'}.</p>
</div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject: imediato ? 'Pedido de acesso esperando você' : 'Pedidos de acesso esperando', html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Pedidos de remoção esperando resposta (6.21.0, #499): no máximo um por dia (o
// cron das 9h de São Paulo). Nada de quem pediu vai no e-mail: só o projeto e as
// datas; o resto está no painel.
/**
 * @param {Env} env
 * @param {{ abertos: { titulo: string, menor: boolean, faltam?: number, ate?: string }[], noAr: { titulo: string, onde: string[] }[] }} o
 *   `faltam`: dias até o prazo (negativo = venceu); `ate`: o último dia, 'AAAA-MM-DD'
 */
export async function sendPedidosParadosAlert(env, { abertos, noAr }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape;
  const dias = (/** @type {number} */ n) => (n === 1 ? '1 dia' : `${n} dias`);
  const prazo = (/** @type {{ faltam?: number, ate?: string }} */ { faltam, ate }) => {
    if (faltam === undefined || !ate) return 'sem data de pedido';
    const dia = ate.slice(8) + '/' + ate.slice(5, 7);
    if (faltam < 0) return `<strong style="color:#b00020">o prazo venceu em ${esc(dia)}, há ${dias(-faltam)}</strong>`;
    return faltam === 0 ? '<strong style="color:#b00020">o prazo vence hoje</strong>' : `responder até ${esc(dia)} (${faltam === 1 ? 'falta' : 'faltam'} ${dias(faltam)})`;
  };
  const vencido = abertos.some(p => p.faltam !== undefined && p.faltam < 0);
  const li = 'style="margin-bottom:8px"';
  const listaAbertos = abertos.map(p => `<li ${li}><strong>${esc(p.titulo)}</strong>: ${prazo(p)}.${p.menor ? ' <strong style="color:#b00020">Prioridade: menor de idade.</strong>' : ''}</li>`).join('');
  const listaNoAr = noAr.map(p => `<li ${li}>A do pedido de <strong>${esc(p.titulo)}</strong> ainda aparece em: ${esc(p.onde.join(', '))}.</li>`).join('');
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Pedidos de remoção esperando você</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  ${listaAbertos ? `<ul style="font-size:14px;line-height:1.6;padding-left:18px">${listaAbertos}</ul>` : ''}
  ${listaNoAr ? `<p style="font-size:14px;line-height:1.6;margin-bottom:4px"><strong>Fotos removidas a pedido que ainda aparecem no site:</strong></p><ul style="font-size:14px;line-height:1.6;padding-left:18px">${listaNoAr}</ul>` : ''}
  <p style="font-size:14px;line-height:1.6"><a href="https://fotos.lucafchala.com/dashboard">Abra o painel</a> e vá em Pedidos.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()} · o site promete responder em até ${PEDIDO_PRAZO_DIAS} dias, e em ${PEDIDO_PRAZO_MENOR_DIAS * 24} h quando envolve menor · no máximo um e-mail destes por dia.</p>
</div>`;
  const quantos = abertos.length === 1 ? 'Pedido de remoção esperando resposta' : `${abertos.length} pedidos de remoção esperando resposta`;
  const subject = !abertos.length ? 'Foto removida a pedido ainda aparece no site' : vencido ? `Prazo vencido · ${quantos}` : quantos;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Arquivo removido a pedido que alguém pôs de volta na pasta do Drive (6.27.0,
// #518). A foto já está oculta quando o e-mail sai, e o arquivo pode ficar no Drive.
/**
 * @param {Env} env
 * @param {{ projeto: string, capitulo?: string, itens: { id: string, nome: string }[] }} d
 */
export async function sendVoltaramAlert(env, { projeto, capitulo, itens }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (!(await cotaDeEmail(env, 'alerta'))) return false;
  const esc = escape, uma = itens.length === 1;
  const subject = uma ? 'Foto removida a pedido voltou à pasta do Drive' : `${itens.length} fotos removidas a pedido voltaram à pasta do Drive`;
  const p = 'style="font-size:14px;line-height:1.6;margin:0 0 12px"';
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">${subject}</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p ${p}>Alguém pôs ${uma ? 'o arquivo' : 'os arquivos'} de volta em <strong>${[projeto, capitulo].filter(Boolean).map(esc).join(' · ')}</strong>. No site, ${uma ? 'a foto já está oculta' : 'as fotos já estão ocultas'}, e você não precisa fazer nada: ${uma ? 'o arquivo pode' : 'os arquivos podem'} ficar no Drive.</p>
  <ul style="font-size:14px;line-height:1.6;padding-left:18px">${itens.map(i => `<li><a href="https://drive.google.com/file/d/${esc(i.id)}/view">${esc(i.nome)}</a></li>`).join('')}</ul>
  <p ${p}>Se quem pediu voltou atrás, registre isso no pedido, em Pedidos, no <a href="https://fotos.lucafchala.com/dashboard">painel</a>. Depois, mostre a foto pelo olho, na galeria.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">${dataHoraBR()}</p>
</div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, { from: 'Fotos <noreply@lucafchala.com>', to: [env.ADMIN_EMAIL], subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Alerta de tentativas de login falhas — sem isso, um ataque de força bruta a
// /dashboard/login é silencioso: o rate limit segura o volume, mas ninguém
// fica sabendo que houve tentativa.
//
// Mesmo contrato do sendErrorAlert: nunca lança, cooldown próprio, sem corpo
// de requisição. O IP vai inteiro: é dado de segurança (LGPD art. 7º, IX +
// art. 16, I) e o que permite agir.
const LOGIN_ALERT_COOLDOWN_SECS = 1800;
let alertaDeLoginEmEnvio = false;

/**
 * @param {Env} env
 * @param {{ ip: string, attempts: number|string, windowMins: number, userAgent?: string }} info
 */
export async function sendLoginAlert(env, { ip, attempts, windowMins, userAgent }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  // A trava do KV só é gravada depois de o e-mail sair: recusado, o próximo
  // tenta de novo. A do isolate segura os pedidos simultâneos enquanto isso.
  if (alertaDeLoginEmEnvio) return false;
  const cooldownKey = 'login-alert:cooldown';
  try {
    if (await env.FOTOS.get(cooldownKey)) return false;
  } catch { /* falha de KV não pode engolir o alerta nem quebrar o login */ }
  if (!(await cotaDeEmail(env, 'alerta'))) return false;

  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🔐 Tentativas de login no painel</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com/dashboard</p>
  <p style="font-size:14px;line-height:1.6">Foram registradas <strong>${esc(attempts)}</strong> tentativas de login malsucedidas nos últimos ${esc(windowMins)} minutos.</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:8px 0;color:#666;width:120px">Origem (IP)</td><td style="padding:8px 0">${esc(ip)}</td></tr>
    ${userAgent ? `<tr><td style="padding:8px 0;color:#666;vertical-align:top">Navegador</td><td style="padding:8px 0;font-size:12px;color:#555">${esc(userAgent)}</td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
  <p style="margin-top:20px;font-size:13px;line-height:1.6;color:#444">Se não foi você: troque a senha em <strong>/dashboard → Configurações</strong>. A troca também encerra todas as outras sessões abertas.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">Próximos alertas ficam em silêncio por ${Math.round(LOGIN_ALERT_COOLDOWN_SECS / 60)} min.</p>
</div>`;

  alertaDeLoginEmEnvio = true;
  let saiu = false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, {
        from: 'Fotos <noreply@lucafchala.com>',
        to: [env.ADMIN_EMAIL],
        subject: '🔐 Tentativas de login no painel — fotos.lucafchala.com',
        html,
      }),
    });
    saiu = res.ok;
    if (saiu) await env.FOTOS.put(cooldownKey, '1', { expirationTtl: LOGIN_ALERT_COOLDOWN_SECS }).catch(() => {});
  } catch { /* conta como não enviado */ } finally {
    alertaDeLoginEmEnvio = false;
  }
  if (!saiu) noteDegraded('alerta de login não enviado', 'o envio falhou; a próxima tentativa de login manda de novo');
  return saiu;
}

// Alerta de varredura pelo caminho noscript do portão do Drive (#147). Mesmo
// contrato do sendLoginAlert: nunca lança, sem corpo de requisição, cooldown
// próprio. O IP vai inteiro, como no alerta de login: é o que permite agir
// (regra de WAF, consulta ao registro de consentimentos).
//
// A trava do isolate vem antes da do KV: sem ela, com o KV fora, cada
// requisição acima do limiar mandaria um e-mail.
let ultimoAlertaVarredura = 0;

/** Só para os testes: o módulo sobrevive entre um caso e outro. */
export function resetNoscriptSweepAlert() { ultimoAlertaVarredura = 0; }

/**
 * @param {Env} env
 * @param {{ ip: string, slugs: number, restritos: number, total: number, janelaHoras: number }} dados
 * @returns {Promise<boolean>} true se o e-mail saiu
 */
export async function sendNoscriptSweepAlert(env, { ip, slugs, restritos, total, janelaHoras }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !env.ADMIN_EMAIL) return false;
  if (Date.now() - ultimoAlertaVarredura < NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS * 1000) return false;
  const chave = 'noscript-sweep-alert:cooldown';
  try {
    if (await env.FOTOS.get(chave)) { ultimoAlertaVarredura = Date.now(); return false; }
    await env.FOTOS.put(chave, '1', { expirationTtl: NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS });
  } catch (e) {
    // Sem o KV, a trava do isolate ainda segura; o alerta sai assim mesmo.
    noteKvFailure('escrita', e, 'cooldown do alerta de varredura noscript');
  }
  ultimoAlertaVarredura = Date.now();
  if (!(await cotaDeEmail(env, 'alerta'))) return false;

  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">🔎 Possível varredura pelo caminho sem verificação</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — portão do Drive</p>
  <p style="font-size:14px;line-height:1.6">O mesmo IP liberou o link do Drive de <strong>${esc(slugs)} projetos diferentes</strong> nas últimas ${esc(janelaHoras)} h pelo caminho sem Turnstile (o fallback para bloqueador de anúncios ou JavaScript desligado)${restritos ? ` — <strong>${esc(restritos)}</strong> deles família ou privados` : ''}. Quem usa bloqueador de verdade abre um ou dois.</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    <tr><td style="padding:8px 0;color:#666;width:160px">Origem (IP)</td><td style="padding:8px 0">${esc(ip)}</td></tr>
    <tr><td style="padding:8px 0;color:#666">Liberações sem verificação</td><td style="padding:8px 0">${esc(total)}</td></tr>
    <tr><td style="padding:8px 0;color:#666">Data</td><td style="padding:8px 0;color:#888;font-size:12px">${dataHoraBR()}</td></tr>
  </table>
  <p style="margin-top:20px;font-size:13px;line-height:1.6;color:#444">Quais projetos, horários e navegador: <strong>/dashboard → Config. → Consentimentos (CSV)</strong>, filtrando por este IP e <code>turnstile_ok = 0</code>. Para bloquear, uma regra de WAF na Cloudflare para o IP.</p>
  <p style="margin-top:20px;font-size:12px;color:#bbb">Próximos alertas deste tipo ficam em silêncio por ${Math.round(NOSCRIPT_SWEEP_ALERT_COOLDOWN_SECS / 3600)} h.</p>
</div>`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: corpoResend(env, {
        from: 'Fotos <noreply@lucafchala.com>',
        to: [env.ADMIN_EMAIL],
        subject: '🔎 Possível varredura de projetos — fotos.lucafchala.com',
        html,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * @param {Env} env
 * @param {Pedido} req
 */
export async function sendConfirmationEmail(env, req) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey || !req.email) return false;
  if (!(await cotaDeEmail(env))) return false;

  const esc = escape; // canonical 5-char escaper — never reintroduce the 3-char variant
  const methodLabel = /** @type {Record<string, string>} */ ({ number: 'Número da foto', url: 'Link da foto', upload: 'Arquivo enviado', galeria: 'Pedido pela galeria' })[req.method] || req.method;
  const galeria = req.origem === 'galeria';
  // Pedido da galeria: a foto não sai sozinha. O dono analisa e quem pediu
  // recebe a resposta por e-mail.
  const fecho = galeria
    ? `Recebemos o pedido. O fotógrafo vai analisar, e a resposta chega neste e-mail em até ${PEDIDO_PRAZO_DIAS} dias.`
    : `Vamos analisar o pedido, e a resposta chega neste e-mail em até ${PEDIDO_PRAZO_DIAS} dias.`;
  // O endereço é digitado por quem envia e pode ser de outra pessoa: nada de
  // texto livre volta nele. Da identificação, só o que é um número de foto.
  // Nem o nome do arquivo (na foto da turma, quem escolhe é quem enviou), nem o
  // slug de um projeto que não existe, que virava assunto do e-mail.
  const identificacao = String((galeria ? req.fotoNome : req.value) || '');
  const numeroDaFoto = /^(?:[A-Za-z]{0,5}[ _#-]?)?\d{1,8}(?:\.(?:jpe?g|png|heic|mp4|mov))?$/i.test(identificacao) ? identificacao : '';
  const titulo = req.eventId ? String(req.eventTitle || '') : '';

  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Solicitação recebida</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com</p>
  <p style="font-size:14px;line-height:1.6;margin-bottom:16px">Olá! Confirmamos o recebimento do seu pedido de remoção de foto${titulo ? ` do projeto <strong>${esc(titulo)}</strong>` : ''}.</p>
  <table style="width:100%;border-collapse:collapse;font-size:14px">
    ${titulo ? `<tr><td style="padding:8px 0;color:#666;width:120px">Projeto</td><td style="padding:8px 0"><strong>${esc(titulo)}</strong></td></tr>` : ''}
    <tr><td style="padding:8px 0;color:#666;width:120px">Tipo</td><td style="padding:8px 0">${esc(methodLabel)}</td></tr>
    ${numeroDaFoto ? `<tr><td style="padding:8px 0;color:#666">Identificação</td><td style="padding:8px 0">${esc(numeroDaFoto)}</td></tr>` : ''}
  </table>
  <p style="margin-top:24px;font-size:14px;line-height:1.6;color:#444">${esc(fecho)}</p>
  <p style="margin-top:12px;font-size:13px;line-height:1.6;color:#666">Em caso de dúvidas, fale comigo pelo <a href="https://wa.me/5511989211178" style="color:#888">WhatsApp</a> ou por <a href="mailto:suporte@lucafchala.com" style="color:#888">suporte@lucafchala.com</a>.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [req.email],
      subject: titulo ? `Solicitação recebida — ${titulo}` : 'Solicitação recebida',
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}

// Apelidos de e-mail no código do portão do Drive. Um apelido entrega na MESMA
// caixa que o endereço base, então, sem isto, `ana+1@`, `ana+2@`… multiplicavam
// o limite por endereço (EMAIL_CODE_PER_ADDRESS_PER_HOUR) e permitiam encher a
// caixa de alguém pelo site.
//
// - `+etiqueta` (Gmail, Outlook, iCloud, Proton, Fastmail…): RECUSADO, com
//   mensagem dizendo como seguir — quem usa apelido sabe o endereço base.
// - Pontos no Gmail (`a.n.a@` = `ana@`): NÃO recusados (muita gente tem ponto
//   no endereço de verdade), mas contam como um endereço só no limite.
//   googlemail.com é o mesmo serviço que gmail.com.
//
// `chave` é o que vai (como hash) para o limite por endereço; o e-mail enviado
// continua sendo o digitado.
/**
 * @param {string} email já validado por EMAIL_RE e em minúsculas
 * @returns {{ ok: true, chave: string } | { ok: false, motivo: 'apelido' }}
 */
export function emailCanonico(email) {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  let dominio = email.slice(at + 1);
  if (local.includes('+')) return { ok: false, motivo: 'apelido' };
  if (dominio === 'googlemail.com') dominio = 'gmail.com';
  const base = dominio === 'gmail.com' ? local.replace(/\./g, '') : local;
  return { ok: true, chave: `${base}@${dominio}` };
}

// Código do último recurso do portão do Drive (ver EMAIL_CODE_* em
// config.js). Só o código e o título do projeto — nada de link do Drive no
// e-mail: o link continua saindo só pelo portão, depois do aceite dos Termos.
// Devolve true ou LANÇA, como sendConfirmationEmail: quem chama precisa
// distinguir "Resend recusou" para avisar a pessoa na hora.
/**
 * @param {Env} env
 * @param {{ to: string, code: string, eventTitle: string, ttlMin: number }} m
 */
export async function sendDriveCodeEmail(env, { to, code, eventTitle, ttlMin }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY ausente');
  const esc = escape;
  const html = `
<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1a1a1a">
  <h2 style="font-size:18px;margin-bottom:4px">Seu código de acesso</h2>
  <p style="color:#888;font-size:13px;margin-bottom:20px">fotos.lucafchala.com — ${esc(eventTitle)}</p>
  <p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:16px 0">${esc(code)}</p>
  <p style="font-size:14px;line-height:1.6;color:#444">Digite este código na página do projeto para liberar as fotos. Ele vale por ${esc(ttlMin)} minutos.</p>
  <p style="font-size:13px;line-height:1.6;color:#666">Não pediu este código? Pode ignorar este e-mail — sem o código, nada acontece. Seu e-mail não é guardado pelo site.</p>
  <p style="margin-top:16px;font-size:12px;color:#bbb">Luca F. Chala · fotos.lucafchala.com</p>
</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: corpoResend(env, {
      from: 'Fotos <noreply@lucafchala.com>',
      to: [to],
      subject: `${code} é o seu código — ${eventTitle}`,
      html,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.status);
    throw new Error(`Resend ${res.status}: ${text}`);
  }
  return true;
}
