// Entrada do painel: a página, o login, a saída e a troca de senha.

import { loginHTML, dashboardHTML } from './ui/dashboard.js';
import {
  getEvents, getCategories, getAgenda, getUltimoBackup, verifySession, noteKvFailure, checkRateLimit, hashPassword, verifyPassword, generateToken,
  lerTexto, SESSION_TTL_SECS, sessionCookie, sessionRecord, sendLoginAlert, noteDegraded, sendErrorAlert, sessionTokenFromRequest,
  encerraOutrasSessoes, ehPrevia,
} from './utils.js';
import { adminHtml, PAINEL_INDISPONIVEL_MSG, checkTurnstile, redirect, checkAuth, readJsonBody, jsonOk, jsonErr, SITE_URL } from './respostas.js';
import { dataSecurityHeaders, validatePassword } from './security.js';
import { CORPO_FORMULARIO_MAX } from './config.js';

/**
 * @typedef {import('./utils.js').Env} Env
 * @typedef {import('./utils.js').Evento} Evento
 */

/**
 * O pedido veio por um endereço que não passa pelo segundo fator? O Cloudflare
 * Access cobre só o domínio do site, e o `workers.dev` do mesmo Worker continua
 * no ar porque a conferência do deploy o usa (scripts/smoke.sh). Ali o painel
 * não abre nem com a senha certa. A prévia é outro ambiente, com dados próprios.
 * @param {Request} request
 * @param {Env} env
 */
export function semSegundoFator(request, env) {
  return !ehPrevia(env) && new URL(request.url).hostname.endsWith('.workers.dev');
}

// ---------------------------------------------------------------------------
// Dashboard page
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {URL} url
 * @param {string} nonce
 */
export async function handleDashboardPage(request, env, url, nonce) {
  // Tudo o que decide o acesso ao painel mora no KV (hash da senha, registro
  // da sessão) — e diferente da galeria, aqui NÃO existe cópia de
  // sobrevivência, de propósito: servir sessão ou hash de cópia seria
  // autenticar contra um estado que pode já ter sido revogado. Com o KV fora,
  // o painel falha FECHADO, mas com um 503 que diz o que houve, e não com a
  // página 500 genérica e um e-mail de "erro no site" para cada tentativa.
  //
  // O `try` cerca só as leituras. Um defeito de RENDERIZAÇÃO lá embaixo tem de
  // continuar indo para o catch do roteador (500 + alerta): rotulá-lo como
  // queda de KV mandaria quem investiga procurar o problema no lugar errado.
  /** @type {string|null} */
  let stored;
  let authed;
  /** @type {[Evento[], string[], string, string|null]|null} */
  let dados = null;
  try {
    // O hash e a sessão não dependem um do outro: lidos juntos (uma ida ao KV,
    // não duas em fila). Sem hash o painel não está configurado e a sessão não
    // vale nada — `authed` exige os dois, como antes.
    const [hash, sessaoValida] = await Promise.all([getAdminHash(env), verifySession(env, request)]);
    stored = hash;
    authed = !!stored && sessaoValida;
    // Eventos, categorias, agenda e o último backup também são independentes:
    // uma rodada só. getAgenda e getUltimoBackup não lançam (nem o selo nem o
    // lembrete de backup podem ser motivo de "painel indisponível"); só o
    // getEvents e o getCategories falham fechado, como antes. O lembrete custa
    // uma leitura de KV por abertura do painel, sem uma ida a mais.
    if (authed) dados = await Promise.all([getEvents(env, true), getCategories(env), getAgenda(env, true), getUltimoBackup(env)]);
  } catch (e) {
    noteKvFailure('leitura', e, 'abertura do painel');
    return adminHtml(PAINEL_INDISPONIVEL_HTML, 503, nonce);
  }

  if (!stored) {
    return adminHtml(paginaDeAviso('Painel não configurado — defina o secret <code>ADMIN_PASSWORD</code> no Worker.'), 503, nonce);
  }
  if (semSegundoFator(request, env)) return adminHtml(PAINEL_NOUTRO_ENDERECO_HTML, 200, nonce);
  if (!authed || !dados) {
    // `?error=` só escolhe qual AVISO aparece; nunca decide acesso. Valor
    // desconhecido cai no formulário limpo.
    const erro = url.searchParams.get('error');
    return adminHtml(loginHTML({ error: erro === '1', indisponivel: erro === 'kv', verificacao: erro === 'ts' }, nonce), 200, nonce);
  }

  const [events, categories, agenda, backupUltimo] = dados;
  return adminHtml(dashboardHTML(events, categories, nonce, agenda, backupUltimo), 200, nonce);
}
export const PAINEL_INDISPONIVEL_HTML = paginaDeAviso(PAINEL_INDISPONIVEL_MSG);
const PAINEL_NOUTRO_ENDERECO_HTML = paginaDeAviso(`O painel não abre por este endereço. Entre por <a href="${SITE_URL}/dashboard">${SITE_URL.replace('https://', '')}/dashboard</a>.`);

// As páginas curtas do painel (KV fora, painel não configurado) eram um <p>
// solto: sem `<meta name="viewport">`, o celular as desenhava numa largura de
// 980 px e o texto saía minúsculo — justamente na hora em que o dono abre o
// painel pelo celular para entender o que caiu. Agora são um documento
// mínimo, com a mesma aparência.
/** @param {string} conteudo HTML já pronto (texto fixo do código, nunca dado de fora) */
function paginaDeAviso(conteudo) {
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Painel</title></head>'
    + `<body><main><p style="font-family:monospace;padding:40px 24px;max-width:640px;line-height:1.6">${conteudo}</p></main></body></html>`;
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------
/**
 * Os limites de tentativa de senha do painel, por IP: o de rajada (10 em
 * 10 min) e o diário (60). Valem para o login e para a troca de senha (v5.2.3):
 * quem tem só o cookie não ganha ali um segundo jeito de testar senhas.
 * @param {Env} env
 * @param {string} ip
 */
async function tentativaDeSenhaPermitida(env, ip) {
  if (!await checkRateLimit(env, ip, 'login', 10, 600)) return false;
  return checkRateLimit(env, ip, 'login-day', 60, 86400);
}

/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleLogin(request, env, ctx) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  // Dois limites: o de rajada (10/10min) sozinho deixa ~1400 tentativas/dia
  // passarem, folgado demais para uma senha só; o diário fecha essa conta.
  // Em série com saída antecipada, de propósito: checkRateLimit INCREMENTA
  // quando deixa passar, então rodar os dois sempre gastaria o orçamento
  // diário dez vezes mais rápido a cada rajada — um IP compartilhado (NAT
  // de escola/operadora) trancaria o painel por 24h com um minuto de tráfego.
  // Sem noteFailedLogin aqui: tentativa já barrada pelo limite não conta
  // de novo como falha (o alerta já saiu, ou sairá, pelas que passaram).
  if (!await tentativaDeSenhaPermitida(env, ip)) return redirect('/dashboard?error=1');

  let body;
  try {
    const text = await lerTexto(request, CORPO_FORMULARIO_MAX);
    body = Object.fromEntries(new URLSearchParams(text));
  } catch {
    return redirect('/dashboard?error=1');
  }

  const password = body.password || '';
  // KV fora: falha FECHADO, mas sem 500. Nada de hash de cópia — autenticar
  // contra um estado velho aceitaria uma senha que o dono já trocou. O aviso
  // na tela de login é o de indisponibilidade, não "senha incorreta": mandar o
  // dono redigitar uma senha certa por causa do banco é a pior pista possível.
  let stored;
  try {
    stored = await getAdminHash(env);
  } catch (e) {
    noteKvFailure('leitura', e, 'login do painel');
    return redirect('/dashboard?error=kv');
  }

  // No trust-on-first-use: with no stored credential and no ADMIN_PASSWORD
  // secret, login is impossible rather than claimable by the first visitor.
  //
  // Hash roda mesmo sem credencial armazenada, para não vazar por timing se
  // o painel tem dono (sem ADMIN_PASSWORD responderia na hora vs. ~50ms).
  const ok = stored
    ? await verifyPassword(password, stored)
    : (await hashPassword(password), false);

  // Turnstile (#167) DEPOIS do PBKDF2, de propósito. O smoke do deploy posta
  // uma senha errada SEM token para medir se o hash cabe no orçamento de CPU;
  // checar o token antes faria esse canário parar de medir. E a resposta de
  // quem não passou na verificação é a MESMA com senha certa ou errada — o
  // resultado do hash só aparece para quem passou. Sem noteFailedLogin aqui:
  // tentativa sem token não conta para o alerta de força bruta.
  // 'indisponivel' segue só com senha e rate limit (ver checkTurnstile).
  const verificacao = await checkTurnstile(body['cf-turnstile-response'] || '', env);
  if (verificacao === 'recusado') return redirect('/dashboard?error=ts');

  // Sem segundo fator, a senha certa recebe a resposta da errada: dizer outra
  // coisa confirmaria a senha a quem a achou. Conta como falha para o alerta.
  if (!ok || semSegundoFator(request, env)) {
    ctx?.waitUntil(noteFailedLogin(env, request, ip).catch(() => {}));
    return redirect('/dashboard?error=1');
  }
  // Migração oportunista do hash legado SHA-256 para PBKDF2: falhar aqui não
  // pode impedir um login com senha já conferida — tenta de novo na próxima.
  if (stored && !stored.startsWith('pbkdf2:')) {
    await env.FOTOS.put('admin_password', await hashPassword(password))
      .catch(e => noteKvFailure('escrita', e, 'migração do hash da senha'));
  }

  const token = generateToken();
  // Única escrita do fluxo que não dá para contornar: sem sessão gravada não
  // há login. Reporta a falha (noteKvFailure alimenta o healthz) em vez de
  // deixar um 500 cru sem ninguém saber por quê. `error=kv`, e não `error=1`:
  // a senha estava CERTA, e a tela de "senha incorreta" mandava o dono
  // desconfiar da própria senha no dia em que o problema era a cota do KV.
  try {
    await env.FOTOS.put(`admin_session:${token}`, sessionRecord(request), { expirationTtl: SESSION_TTL_SECS });
  } catch (e) {
    noteKvFailure('escrita', e, 'abertura de sessão do painel');
    return redirect('/dashboard?error=kv');
  }

  const headers = new Headers({
    ...dataSecurityHeaders('text/plain; charset=utf-8'),
    Location: '/dashboard',
  });
  headers.append('Set-Cookie', sessionCookie(token));
  // Mata o cookie legado `session=` junto com a emissão do novo — quem ainda
  // o tivesse ficaria com os dois vivos lado a lado, em loop de login.
  headers.append('Set-Cookie', 'session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');

  return new Response(null, { status: 302, headers });
}

// Contador de falhas por IP, só para alertar (o bloqueio é o rate limit acima).
// Ao cruzar o piso, dispara um e-mail — com cooldown próprio dentro de
// sendLoginAlert, então uma força bruta longa não vira flood. Tudo em
// waitUntil: a resposta ao visitante nunca espera por isto.
const LOGIN_ALERT_THRESHOLD = 5;
const LOGIN_ALERT_WINDOW_SECS = 900;

/**
 * @param {Env} env
 * @param {Request} request
 * @param {string} ip
 */
async function noteFailedLogin(env, request, ip) {
  // Contado no Durable Object `RateLimiter`, não no KV (#193): cada senha
  // errada era um get+put no KV, e o KV tem 1000 escritas/dia para a conta
  // inteira — com o Turnstile indisponível, uma força bruta queimava a cota do
  // painel e do status junto. `check(limite)` deixa passar as primeiras
  // `limite` chamadas da janela e recusa a seguinte: recusou = esta é a
  // falha de número THRESHOLD (ou uma depois dela), e o alerta dispara. O
  // cooldown dentro de sendLoginAlert segura o flood, como antes.
  //
  // Com o objeto fora do ar, checkRateLimit deixa passar (fail-open) e
  // registra a degradação no healthz: perde-se o alerta, nunca o login.
  const abaixoDoPiso = await checkRateLimit(env, ip, 'login-fail', LOGIN_ALERT_THRESHOLD - 1, LOGIN_ALERT_WINDOW_SECS);
  if (!abaixoDoPiso) {
    await sendLoginAlert(env, {
      ip,
      // O objeto não conta além do piso (recusar não incrementa), então o
      // número exato não existe mais — "5 ou mais" é o que se sabe.
      attempts: `${LOGIN_ALERT_THRESHOLD} ou mais`,
      windowMins: Math.round(LOGIN_ALERT_WINDOW_SECS / 60),
      userAgent: (request.headers.get('User-Agent') || '').slice(0, 200),
    });
  }
}

// Stored credential, seeded from the ADMIN_PASSWORD secret when KV is empty
// (fresh deploy / wiped namespace) so there is never an open setup window.
//
// A LEITURA propaga (quem chama responde 503: sem saber se há hash gravado, não
// há como decidir nada). A semeadura não: se o KV recusar gravar o hash, o
// hash recém-calculado vale para ESTA requisição e a próxima tenta de novo —
// recusar o login por causa de uma escrita de conveniência trancaria o dono
// fora do painel justamente no dia de cota estourada.
/**
 * @param {Env} env
 */
async function getAdminHash(env) {
  const stored = await env.FOTOS.get('admin_password');
  if (stored) return stored;
  if (env.ADMIN_PASSWORD) {
    const hash = await hashPassword(env.ADMIN_PASSWORD);
    await env.FOTOS.put('admin_password', hash)
      .catch(e => noteKvFailure('escrita', e, 'semeadura do hash da senha do painel'));
    return hash;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleLogout(request, env, ctx) {
  // Mesmo leitor do `verifySession`: o token revogado aqui TEM de ser o token
  // que autentica o pedido. Com o padrão `(?:__Host-)?session=` que estava
  // aqui, um cookie legado plantado por um vizinho de domínio fazia este delete
  // apagar o registro errado — o logout dizia ter saído e a sessão de verdade
  // seguia aceita. Ver sessionTokenFromCookie() em utils.js.
  const token = sessionTokenFromRequest(request);
  // Este delete é a revogação, não limpeza: o cookie some do browser de
  // qualquer forma, mas sem isto o token continuaria aceito até o TTL de 24h.
  // Falha não pode interromper o logout, mas precisa ficar visível (noteDegraded).
  if (token) {
    await env.FOTOS.delete(`admin_session:${token}`).catch(e => {
      noteDegraded(
        'logout não revogou a sessão',
        'o KV recusou apagar o registro; o cookie saiu do browser, mas o token segue válido até expirar sozinho',
        e,
      );
      // O aviso por e-mail não segura a resposta: o logout já falhou uma vez,
      // não vai também ficar lento por causa do aviso.
      ctx?.waitUntil(sendErrorAlert(env, e, { path: 'POST /dashboard/logout (session delete)' }).catch(() => {}));
    });
  }

  const headers = new Headers(dataSecurityHeaders('text/plain; charset=utf-8'));
  headers.set('Location', '/dashboard');
  // Os dois nomes: o `__Host-` atual e o `session` legado, senão um cookie
  // antigo sobreviveria ao logout e continuaria sendo enviado.
  headers.append('Set-Cookie', sessionCookie('', { clear: true }));
  headers.append('Set-Cookie', 'session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');
  // Limpa também o que ficou no browser: cache de páginas do painel,
  // localStorage e o resto. Sem isto, "sair" num computador emprestado deixa
  // a última tela do painel recuperável pelo botão voltar. Sem "cookies": ele
  // vale para o domínio inteiro (lucafchala.com) e derrubaria a sessão dos
  // sites irmãos; os do painel já saem nos Set-Cookie acima.
  headers.set('Clear-Site-Data', '"cache", "storage"');

  return new Response(null, { status: 302, headers });
}

// ---------------------------------------------------------------------------
// API: Change password
// ---------------------------------------------------------------------------
/**
 * @param {Request} request
 * @param {Env} env
 * @param {ExecutionContext} ctx
 */
export async function handleChangePassword(request, env, ctx) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);

  // A senha ATUAL (v5.2.3; OWASP ASVS 5.0, V6.2.3). Sem ela, um cookie de
  // sessão roubado (válido por até 24 h) bastava para trocar a senha, e a
  // troca derruba as outras sessões: o ladrão ficava com o painel e o dono,
  // fora dele. Os mesmos limites e o mesmo alerta de força bruta do login.
  const atual = typeof body.atual === 'string' ? body.atual : '';
  if (!atual) return jsonErr('Digite a senha atual.', 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await tentativaDeSenhaPermitida(env, ip)) return jsonErr('Muitas tentativas. Espere alguns minutos e tente de novo.', 429);
  let stored;
  try {
    stored = await getAdminHash(env);
  } catch (e) {
    noteKvFailure('leitura', e, 'troca de senha do painel');
    return jsonErr('A senha não foi trocada: o banco de dados do site não respondeu. A senha antiga continua valendo — tente de novo em alguns minutos.', 503);
  }
  if (!stored || !await verifyPassword(atual, stored)) {
    ctx?.waitUntil(noteFailedLogin(env, request, ip).catch(() => {}));
    // 403, não 401: o painel trata 401 como "sessão vencida" e manda ao login.
    return jsonErr('A senha atual não confere.', 403);
  }

  const { password } = body;
  // O painel dá acesso a dados pessoais (consentimento, pedidos de remoção
  // com e-mail/telefone), então a credencial precisa aguentar ataque offline
  // se o hash vazar. Ver validatePassword() para o raciocínio de cada regra.
  const check = validatePassword(password);
  if (!check.ok) return jsonErr(check.error, 400);

  const hash = await hashPassword(password);
  try {
    await env.FOTOS.put('admin_password', hash);
  } catch (e) {
    // Com o KV recusando a gravação (cota diária esgotada é o caso real), isto
    // virava o 500 genérico do roteador — logo na troca de senha, a reação
    // padrão a "acho que invadiram". A resposta diz o que aconteceu e o que
    // continua valendo, e a varredura de sessões abaixo não roda: sem senha
    // nova, derrubar as outras sessões só deslogaria o próprio dono.
    noteKvFailure('escrita', e, 'troca de senha do painel');
    return jsonErr('A senha não foi trocada: o banco de dados do site não respondeu. A senha antiga continua valendo — tente de novo em alguns minutos.', 503);
  }

  // Trocar senha é reação padrão a "acho que invadiram". Sem esta varredura o
  // cookie roubado continuaria válido por até 24h. A sessão de quem está
  // trocando é preservada; o resto é revogado — pela MESMA função do "Sair dos
  // outros aparelhos", que além de apagar os registros grava o marcador de
  // revogação: só apagar deixava o cookie roubado valer por até 60 s noutro
  // local e, se a renovação do lastSeen caísse nessa janela, ressuscitava a
  // sessão por mais 24 h. Best-effort: falha aqui não desfaz a troca de senha,
  // que já valeu.
  try {
    // Mesmo leitor do `verifySession`: a sessão preservada tem de ser a que
    // está fazendo a troca. Com o padrão antigo, um cookie legado plantado
    // fazia a varredura poupar o token do vizinho e apagar o do próprio admin,
    // deslogando quem acabou de trocar a senha. Ver utils.js.
    const currentToken = sessionTokenFromRequest(request);
    if (currentToken) await encerraOutrasSessoes(env, currentToken);
  } catch (e) {
    // Se a revogação falha, sessões antigas podem continuar abrindo o painel
    // por até 24h enquanto o admin acha que fechou a porta — precisa
    // aparecer, não só um console.error. (A varredura rejeita no 1º delete que
    // falhar, então pode ter sido parcial; o marcador, gravado antes, já vale
    // se foi ele que passou.)
    noteDegraded(
      'troca de senha não encerrou as outras sessões',
      'o KV recusou gravar o marcador de revogação ou apagar os registros; a senha nova já vale, mas sessões antigas podem seguir abertas até expirarem',
      e,
    );
    ctx?.waitUntil(sendErrorAlert(env, e, { path: 'PUT /api/settings/password (session sweep)' }).catch(() => {}));
  }

  return jsonOk({ ok: true });
}

// ---------------------------------------------------------------------------
// API: Sair dos outros aparelhos
// ---------------------------------------------------------------------------
// Encerra o painel em todos os aparelhos menos o de quem pede — o que se faz
// ao perder o celular ou esquecer o painel aberto num computador alheio, sem
// precisar trocar a senha. A implementação é `encerraOutrasSessoes` (utils.js),
// a mesma da troca de senha; ver lá o marcador de revogação.
//
// POST sem corpo: admin-only (checkAuth) e atrás do portão de origem do
// roteador, que vale para todo método que escreve. Custo: 1 put + 1 list + 1
// delete por sessão encerrada (cota de escrita do KV: 1000/dia).
/**
 * @param {Request} request
 * @param {Env} env
 */
export async function handleRevokeOtherSessions(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;

  // checkAuth acabou de aceitar um token, então ele existe; o teste é só para o
  // tipo — e para nunca varrer "todas menos null".
  const token = sessionTokenFromRequest(request);
  if (!token) return jsonErr('Não autorizado.', 401);

  let encerradas;
  try {
    encerradas = await encerraOutrasSessoes(env, token);
  } catch (e) {
    // Sem o 500 genérico (e o e-mail de "erro no site"): a causa realista é o
    // KV recusando escrita, e o painel só precisa dizer isso. A varredura pode
    // ter sido parcial — repetir é seguro, e o marcador (gravado antes) já vale
    // se foi ele que passou.
    noteKvFailure('escrita', e, 'encerrar as outras sessões do painel');
    return jsonErr('Não deu para encerrar as outras sessões: o banco de dados do site não respondeu. Tente de novo em alguns minutos.', 503);
  }
  return jsonOk({ ok: true, encerradas });
}
