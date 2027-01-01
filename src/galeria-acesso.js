// Quem pode ver a galeria de um projeto (`podeVerGaleria`) e o passe de 12 h
// que o portão do Drive entrega.

import { getEvents } from './projetos.js';
import { verifySession } from './sessao.js';
import { albumAbertoAoPublico } from './albuns.js';
import { isRestrictedAccess, exigeAprovacao } from './termos.js';
import { temAcesso } from './acesso.js';
import { verifyToken, signToken } from './security.js';
import { signingSecret } from './respostas.js';
import { temPrevia, temEditora } from './rota-previa.js';
import { indexadorAutorizado } from './busca-regras.js';
import { portaoDoProjeto } from './rota-entrada.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 */

// Validade do passe da galeria própria (12 h: o dia do evento inteiro).
const GALERIA_PASSE_SECS = 12 * 60 * 60;
// Galeria por capítulos (v3.1): /galeria/<slug>/<capítulo> e o download dele.
// "baixar" e "sitemap" são slugs reservados (drive.js os evita nos capítulos).
export const CAP_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;

// ---------------------------------------------------------------------------
// Galeria própria (#234/#235)
// ---------------------------------------------------------------------------
// Fotos da pasta do Drive dentro do site, com visualizador e downloads
// próprios. Desde 29/10/2026, aberta a todos nos álbuns públicos, sem portão
// (decisão do dono). Família/privado exigem o passe que o portão do Drive
// emite; "Em breve" fica fechado. Fechado, as rotas devolvem o mesmo 404 de
// uma rota inexistente.
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 */
export async function podeVerGaleria(request, env, slug) {
  if (await verifySession(env, request)) return true;
  // O indexador da busca pelo rosto (GitHub Actions) lê as páginas do álbum
  // ainda em "Em breve", com um token só dele. Só LEITURA da página pública —
  // não é sessão de dono.
  if (indexadorAutorizado(request, env)) return true;
  const event = (await getEvents(env)).find(e => e.slug === slug);
  if (!event) return false;
  // Controle de acesso (#136) e validade da galeria (#441): antes de tudo. Dono
  // e editora passam; vencida ou sem a entrada, o mesmo 404 de rota inexistente
  // (as páginas trocam o 404 pela tela de entrada, ver respondeControle).
  if (await portaoDoProjeto(request, env, event) !== 'ok') return false;
  // Fechado ao público ("Em breve", ou o álbum com domínio próprio antes do
  // lançamento — albuns.js, albumAbertoAoPublico): só com a prévia de senha (o
  // easter egg, v3.7) ou a editora.
  // O evento só para aprovados (v6.3.0): a editora (a do álbum vale) e quem
  // tem o cookie de acesso de um aparelho aprovado — fora do "Em breve".
  if (exigeAprovacao(event)) return (await temEditora(request, env, event)) || !!(await temAcesso(request, env, event, signingSecret(env)));
  if (!albumAbertoAoPublico(event)) return (await temPrevia(request, env, event)) || temEditora(request, env, event);
  // Álbum público: aberto a todos, sem portão (decisão do dono, 29/10/2026).
  if (!isRestrictedAccess(event)) return true;
  // Família/privado: só com o passe que o portão do Drive emite depois da
  // declaração de acesso. Sem passe, de volta ao portão (faltaSoOPasse).
  const secret = signingSecret(env);
  if (!secret) return false;
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)galeria=([^;]+)/);
  if (!m) return false;
  const chk = await verifyToken(secret, m[1], { purpose: 'galeria', scope: slug });
  return chk.ok;
}

/**
 * Quem não pôde ver (`podeVerGaleria`) porque o projeto é de família ou privado e
 * falta o passe: nunca passou pelo portão, ou as 12 h acabaram. O caminho é a página
 * do projeto, onde o portão está. Dizer isso não revela nada: `/<slug>` já responde a
 * qualquer um. Com o 404, voltar no dia seguinte, ou abrir o link que alguém da
 * família mandou, dava "página não encontrada".
 * @param {Request} request
 * @param {Env} env
 * @param {string} slug
 */
export async function faltaSoOPasse(request, env, slug) {
  const event = (await getEvents(env)).find(e => e.slug === slug);
  return !!event && isRestrictedAccess(event) && albumAbertoAoPublico(event) && await portaoDoProjeto(request, env, event) === 'ok';
}

/**
 * O escopo do token do "Pedir remoção", preso ao projeto da página (rota-galeria.js
 * emite, rota-pedidos.js confere).
 * @param {string} slug
 */
export const escopoDaRemocao = slug => `galeria-remocao:${slug}`;

/** A frase para o script da galeria que ficou aberta além do passe. */
export const MSG_PASSE_VENCIDO = 'O seu acesso a esta galeria venceu (ele vale 12 horas). Recarregue a página para entrar de novo.';

/**
 * Passe da galeria própria, emitido pelo portão do Drive depois do aceite.
 * Cookie preso ao caminho do álbum: não vale para outro slug.
 * @param {Env} env
 * @param {string} slug
 */
export async function cookieGaleria(env, slug) {
  const secret = signingSecret(env);
  if (!secret) return '';
  const token = await signToken(secret, { purpose: 'galeria', scope: slug, ttlSecs: GALERIA_PASSE_SECS });
  return `galeria=${token}; Path=/galeria/${slug}; Max-Age=${GALERIA_PASSE_SECS}; HttpOnly; Secure; SameSite=Lax`;
}
