// O que o site guarda sobre uma pessoa (6.32.0, #531). Quem pergunta "quais dados
// meus você tem?" tem direito à resposta (LGPD, art. 18, I e II, e art. 19), e os
// dados moram em oito lugares. Aqui eles são procurados de uma vez, por nome, e-mail
// ou telefone, e saem escritos para a pessoa ler.
//
// Três regras:
//   1. mandar o dado de OUTRA pessoa é um incidente: só vem marcado o que é igual ao
//      que foi escrito; o que só se parece, quem responde confere e marca;
//   2. lugar que não respondeu aparece como "não deu para ler", e nenhuma resposta sai
//      enquanto isso: "não há registro" poderia ser mentira;
//   3. a busca não deixa rastro: vem por POST (o nome não vai em endereço), sem log.
//
// Lugar novo que guarde nome, e-mail ou telefone entra em LUGARES. Tabela nova do D1
// também: tests/titular.test.js cobra a decisão.

import { getEvents } from './projetos.js';
import { enderecoDaFoto } from './albuns.js';
import { FUSO_DONO } from './datas.js';
import { ACESSO_PEDIDO_VALIDADE_DIAS, EMAIL_RE } from './config.js';
import { checkAuth, jsonErr, jsonSemCache, readJsonBody, SITE_URL } from './respostas.js';
import { listaPedidos, porCriacaoDesc } from './pedidos.js';
import { REMOVAL_RETENTION_DAYS } from './rota-pedidos.js';
import { CONSENT_RETENTION_DAYS } from './consentimento.js';
import { chaveDoNome, nomeConfere } from './acesso.js';
import { leConferencia } from './acesso-prova.js';
import { chaveDoEmail, leListaDeEmails } from './controle.js';
import { normalizaCreditos, nomeEEmail } from './drive.js';

/**
 * @typedef {import('./tipos.js').Env} Env
 * @typedef {import('./tipos.js').Evento} Evento
 * @typedef {{ nome: string, email: string, telefone: string }} Pessoa o que quem responde escreveu
 * @typedef {{ id: string, igual: boolean, titulo: string, linhas: [string, string][] }} Achado
 * @typedef {{ id: string, titulo: string, sobre: string, achados: Achado[], mais: number }} Grupo
 * @typedef {{ env: Env, db: D1Database, p: Pessoa, projetos: Evento[], titulo: (slug: unknown) => string }} Busca
 */

/** Achados por lugar numa resposta. Um primeiro nome sozinho casa com muita gente. */
export const TITULAR_ACHADOS_MAX = 60;

// ---- As três comparações ---------------------------------------------------

/** As palavras de um nome, sem acento e sem "da", "de", "dos", "e". @param {unknown} nome */
const palavras = nome => chaveDoNome(nome).split(' ').filter(x => x && !/^(?:d[aeo]s?|e)$/.test(x));

/**
 * 'igual' só com nome e sobrenome: "Ana" sozinho é muita gente.
 * @param {string} procurado @param {unknown} guardado
 * @returns {'igual' | 'parecido' | ''}
 */
export function comparaNome(procurado, guardado) {
  const a = palavras(procurado), b = palavras(guardado);
  if (!a.length || !b.length) return '';
  if (a.length > 1 && a.join(' ') === b.join(' ')) return 'igual';
  const [menor, maior] = a.length <= b.length ? [a, b] : [b, a];
  return menor.every(x => maior.includes(x)) || nomeConfere(procurado, String(guardado)) ? 'parecido' : '';
}

/** A caixa de entrada: sem o apelido "+algo" e com os pontos do Gmail desfeitos. @param {unknown} email */
function caixa(email) {
  const e = String(email ?? '').trim().toLowerCase(), at = e.lastIndexOf('@');
  if (at < 1) return '';
  const c = chaveDoEmail(e.slice(0, at).split('+')[0] + e.slice(at));
  return c.ok ? c.chave : '';
}
/** @param {string} a @param {unknown} b */
const mesmoEmail = (a, b) => !!caixa(a) && caixa(a) === caixa(b);

/** Só os números, sem o 0 da frente. @param {unknown} v */
const numeros = v => String(v ?? '').replace(/\D/g, '').replace(/^0+/, '');
/**
 * Compara pelo fim: o 55 da frente não conta. Com DDD dos dois lados é o mesmo
 * telefone; sem, é parecido.
 * @param {string} a @param {unknown} b
 * @returns {'igual' | 'parecido' | ''}
 */
export function comparaTelefone(a, b) {
  const x = numeros(a), y = numeros(b), n = Math.min(x.length, y.length);
  if (n < 8 || x.slice(-n) !== y.slice(-n)) return '';
  return n >= 10 ? 'igual' : 'parecido';
}

// ---- Como cada dado aparece escrito ----------------------------------------

/** @param {unknown} iso */
function quando(iso) {
  const d = new Date(String(iso || ''));
  return Number.isNaN(d.getTime()) ? String(iso || '') : d.toLocaleString('pt-BR', { timeZone: FUSO_DONO, dateStyle: 'short', timeStyle: 'short' });
}
/** Só as linhas que têm o que dizer. @param {[string, unknown][]} linhas @returns {[string, string][]} */
const comValor = linhas => /** @type {[string, string][]} */ (linhas.map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v));

const MOTIVO = /** @type {Record<string, string>} */ ({ eu: 'Sou eu na foto', menor: 'Sou responsável por um menor na foto', outro: 'Outro motivo' });
const DESFECHO = /** @type {Record<string, string>} */ ({ removida: 'a foto foi removida', mantida: 'a foto foi removida', mantida_na_galeria: 'a foto ficou na galeria', devolvida: 'a foto voltou à galeria' });
const ACEITE = /** @type {Record<string, string>} */ ({ envio: 'Enviou fotos', rosto: 'Usou a busca pelo rosto', rostosair: 'Saiu da busca pelo rosto', acesso: 'Pediu acesso' });
const VERIFICACAO = /** @type {Record<string, string>} */ ({ 0: 'nenhuma', 1: 'Turnstile, da Cloudflare', 2: 'código por e-mail' });
const PRESENCA = /** @type {Record<string, string>} */ ({ saiu: 'o rosto está entre os de quem saiu da busca' });

/** @param {any} p um pedido de acesso (D1) */
function situacaoDoPedido(p) {
  if (p.status === 'pendente') return 'esperando a decisão';
  return `${p.status === 'aprovado' ? (p.auto ? 'aprovado na hora, pela comparação do rosto' : 'aprovado') : 'recusado'} em ${quando(p.decidido_em)}`;
}
/** @param {any} p */
function comparacaoDoRosto(p) {
  const c = /** @type {any} */ (leConferencia(p.conferencia));
  if (!c) return '';
  return c.presenca ? PRESENCA[c.presenca] || 'não foi possível comparar' : `o rosto aparece em ${c.fotos} ${c.fotos === 1 ? 'foto' : 'fotos'} do evento`;
}

// ---- Os lugares ------------------------------------------------------------

/**
 * Cada lugar: `falha` é como ele aparece quando não respondeu; `sobre`, o que o art. 19
 * manda dizer (para que serve, de onde veio, até quando fica).
 * @type {{ id: string, titulo: string, falha: string, sobre: string, procura: (b: Busca) => Promise<Achado[]> }[]}
 */
const LUGARES = [
  {
    id: 'pedidos',
    titulo: 'Pedidos de remoção de foto',
    falha: 'os pedidos de remoção',
    sobre: `Servem para achar a foto, atender ao pedido e responder. Você preencheu no site. Saem ${REMOVAL_RETENTION_DAYS} dias depois da resposta; da foto removida fica só a identificação do arquivo.`,
    async procura({ env, p, titulo }) {
      const achados = [];
      for (const r of (await listaPedidos(env)).sort(porCriacaoDesc)) {
        if (r.soFoto) continue;
        // O nome não é campo do pedido: ele só pode estar na mensagem, e aí quem
        // escreveu pode ser outra pessoa. Nunca vem marcado.
        const fone = p.telefone ? comparaTelefone(p.telefone, r.phone) : '';
        const igual = (!!p.email && mesmoEmail(p.email, r.email)) || fone === 'igual';
        const naMensagem = !!p.nome && palavras(p.nome).every(x => palavras(r.message).includes(x));
        if (!igual && !fone && !naMensagem) continue;
        achados.push({
          id: `pedido:${r.id}`, igual, titulo: `Pedido de ${quando(r.createdAt)}`,
          linhas: comValor([
            ['Projeto', r.eventTitle || titulo(r.eventSlug)],
            ['E-mail', r.email],
            ['Telefone', r.phone],
            ['Foto', r.fotoNome || r.value || r.fileName],
            ['Motivo', MOTIVO[r.motivo] || ''],
            ['Mensagem', r.message],
            ['Situação', r.resolved === true ? `respondido em ${quando(r.resolvedAt)}${DESFECHO[r.desfecho] ? `: ${DESFECHO[r.desfecho]}` : ''}` : 'esperando a resposta'],
          ]),
        });
      }
      return achados;
    },
  },
  {
    id: 'aceites',
    titulo: 'Aceites de textos do site',
    falha: 'o registro de aceites',
    sobre: `Provam que o texto foi aceito, quando e por quem, como a LGPD pede (art. 8º, §2º). O nome, você escreveu; o resto veio do aparelho e da conexão. Saem depois de ${Math.round(CONSENT_RETENTION_DAYS / 365)} anos.`,
    async procura({ db, p, titulo }) {
      if (!p.nome) return [];
      const nomes = /** @type {{ id: string, nome: string }[]} */ ((await db.prepare("SELECT id, consenter_name AS nome FROM image_use_consent WHERE consenter_name IS NOT NULL AND consenter_name != '' ORDER BY created_at DESC").all()).results || []);
      const achados = nomes.map(n => ({ id: n.id, como: comparaNome(p.nome, n.nome) })).filter(n => n.como);
      /** @type {Map<string, any>} */
      const linhas = new Map();
      // Só as que cabem na resposta, em lotes: o D1 aceita até 100 parâmetros.
      const buscar = ordena(achados.map(a => ({ ...a, igual: a.como === 'igual' }))).slice(0, TITULAR_ACHADOS_MAX);
      for (let i = 0; i < buscar.length; i += 50) {
        const lote = buscar.slice(i, i + 50).map(a => a.id);
        const r = await db.prepare(`SELECT * FROM image_use_consent WHERE id IN (${lote.map(() => '?').join(',')})`).bind(...lote).all();
        for (const l of /** @type {any[]} */ (r.results || [])) linhas.set(l.id, l);
      }
      return achados.map(a => {
        const l = linhas.get(a.id) || {};
        return {
          id: `aceite:${a.id}`, igual: a.como === 'igual', titulo: `${ACEITE[l.drive_target] || 'Abriu as fotos no Google Drive'} em ${quando(l.created_at)}`,
          linhas: comValor([
            ['Projeto', l.event_title || titulo(l.event_slug)],
            ['Nome', l.consenter_name],
            ['Texto aceito', l.consent_text],
            ['Declaração', l.declaration_text],
            ['Versão dos Termos', l.terms_version],
            ['Verificação', VERIFICACAO[l.turnstile_ok]],
            ['Endereço IP', l.ip],
            ['Lugar aproximado', [l.city, l.region, l.country].filter(Boolean).join(', ')],
            ['Fuso horário', l.timezone],
            ['Provedor', [l.as_org, l.asn && `AS${l.asn}`].filter(Boolean).join(', ')],
            ['Centro de dados', l.colo],
            ['Navegador', l.user_agent],
            ['Idioma', l.accept_language],
            ['Veio da página', l.referrer],
          ]),
        };
      });
    },
  },
  {
    id: 'acesso',
    titulo: 'Pedidos de acesso',
    falha: 'os pedidos de acesso',
    sobre: `Servem para decidir quem entra num evento ou projeto fechado. Você preencheu ao pedir. As três fotos do rosto saem na decisão ou na conferência, em no máximo ${ACESSO_PEDIDO_VALIDADE_DIAS} dias; o pedido, 30 dias depois da decisão.`,
    async procura({ db, p, titulo }) {
      if (!p.nome) return [];
      const todos = /** @type {any[]} */ ((await db.prepare('SELECT * FROM acesso_pedido ORDER BY criado_em DESC').all()).results || []);
      return todos.map(l => ({ l, como: comparaNome(p.nome, l.nome) })).filter(x => x.como).map(({ l, como }) => ({
        id: `acesso:${l.id}`, igual: como === 'igual', titulo: `Pedido de ${quando(l.criado_em)}`,
        linhas: comValor([
          ['Projeto', titulo(l.slug)],
          ['Nome', l.nome],
          ['Recado', l.recado],
          ['Aparelho', l.aparelho],
          ['Situação', situacaoDoPedido(l)],
          ['Comparação do rosto', comparacaoDoRosto(l)],
          ['Fotos do rosto', l.status === 'pendente' || l.auto === 1 ? 'três, ainda guardadas' : 'já apagadas'],
        ]),
      }));
    },
  },
  {
    id: 'pessoas',
    titulo: 'Acessos aprovados',
    falha: 'os acessos aprovados',
    sobre: 'Servem para manter o seu acesso e o limite de aparelhos por pessoa. Vieram do seu pedido. Ficam enquanto o evento ou projeto existir no site.',
    async procura({ db, p, titulo }) {
      if (!p.nome) return [];
      const pessoas = /** @type {any[]} */ ((await db.prepare('SELECT * FROM acesso_pessoa ORDER BY criada_em DESC').all()).results || []);
      const achadas = pessoas.map(l => ({ l, como: comparaNome(p.nome, l.nome) })).filter(x => x.como);
      if (!achadas.length) return [];
      const aparelhos = /** @type {any[]} */ ((await db.prepare('SELECT * FROM acesso_aparelho ORDER BY criado_em').all()).results || []);
      return achadas.map(({ l, como }) => ({
        id: `pessoa:${l.id}`, igual: como === 'igual', titulo: `Acesso de ${quando(l.criada_em)}`,
        linhas: comValor([
          ['Projeto', titulo(l.slug)],
          ['Nome', l.nome],
          ['Está na lista da turma', l.na_lista === 1 ? 'sim' : 'não'],
          ['Recado', l.recado],
          ['Aparelhos', aparelhos.filter(a => a.slug === l.slug && a.pessoa === l.id).map(a => `${a.descricao || 'sem descrição'} (desde ${quando(a.criado_em)}${a.cancelado_em ? `, cancelado em ${quando(a.cancelado_em)}` : ''})`).join('; ')],
          ['Acesso cancelado em', l.cancelada_em && quando(l.cancelada_em)],
        ]),
      }));
    },
  },
  {
    id: 'listas',
    titulo: 'Listas da turma',
    falha: 'as listas da turma',
    sobre: 'Servem para quem aprova reconhecer os nomes. Foram coladas por quem organiza. Ficam enquanto o evento existir no site.',
    async procura({ db, p, titulo }) {
      if (!p.nome) return [];
      const listas = /** @type {{ slug: string, nomes: string }[]} */ ((await db.prepare('SELECT slug, nomes FROM acesso_lista').all()).results || []);
      return listas.flatMap(l => String(l.nomes || '').split('\n').map(nome => ({ nome, como: comparaNome(p.nome, nome) })).filter(x => x.como).map(({ nome, como }) => ({
        id: `lista:${l.slug}:${chaveDoNome(nome)}`, igual: como === 'igual', titulo: titulo(l.slug),
        linhas: comValor([['Nome na lista', nome]]),
      })));
    },
  },
  {
    id: 'emails',
    titulo: 'Listas de e-mails com acesso',
    falha: 'as listas de e-mails',
    sobre: 'Servem para mandar o código de entrada só a quem foi convidado. Foram cadastradas por quem organiza o projeto. Ficam até o e-mail sair da lista ou o projeto sair do site.',
    async procura({ db, p, titulo }) {
      if (!p.email) return [];
      const slugs = /** @type {{ slug: string }[]} */ ((await db.prepare('SELECT slug FROM controle_email').all()).results || []);
      const achados = [];
      for (const { slug } of slugs) {
        for (const e of await leListaDeEmails(db, slug)) {
          if (e.k !== `e:${caixa(p.email)}`) continue;
          achados.push({ id: `email:${slug}`, igual: true, titulo: titulo(slug), linhas: comValor([['E-mail na lista', e.t]]) });
        }
      }
      return achados;
    },
  },
  {
    id: 'creditos',
    titulo: 'Créditos de fotos',
    falha: 'os créditos dos projetos',
    sobre: 'Servem para dar o crédito das fotos e avisar o autor sobre elas. Foram cadastrados por quem organiza. O nome aparece junto das fotos; o e-mail, só para o responsável. Ficam enquanto o projeto existir no site.',
    async procura({ p, projetos }) {
      /** @type {Map<string, { nome: string, email: string, igual: boolean, onde: Set<string> }>} */
      const autores = new Map();
      for (const ev of projetos) {
        for (const linha of normalizaCreditos(ev.galeriaCreditos).split('\n')) {
          const { nome, email } = nomeEEmail(linha.slice(linha.indexOf(' = ') + 3));
          const como = p.nome ? comparaNome(p.nome, nome) : '';
          const pelo = !!p.email && mesmoEmail(p.email, email);
          if (!como && !pelo) continue;
          const k = `${chaveDoNome(nome)}|${email}`;
          const a = autores.get(k) || { nome, email, igual: false, onde: new Set() };
          a.igual = a.igual || pelo || como === 'igual';
          a.onde.add(String(ev.title || ev.slug));
          autores.set(k, a);
        }
      }
      return [...autores].map(([k, a]) => ({
        id: `credito:${k}`, igual: a.igual, titulo: a.nome,
        linhas: comValor([['Nome', a.nome], ['E-mail para avisos', a.email], ['Projetos', [...a.onde].join('; ')]]),
      }));
    },
  },
  {
    id: 'textos',
    titulo: 'Nome escrito em fotos',
    falha: 'o texto lido nas fotos',
    sobre: 'Um programa lê o que está escrito nas fotos (crachá, faixa, camisa) para a busca do álbum. Fica enquanto a foto estiver no ar.',
    async procura({ db, p, titulo }) {
      const termos = p.nome ? palavras(p.nome) : [];
      if (termos.length < 2) return [];
      const fotos = /** @type {{ slug: string, foto: string, cap: string }[]} */ ((await db.prepare(
        `SELECT slug, foto, cap FROM busca_foto WHERE ${termos.map(() => "instr(' ' || texto || ' ', ?) > 0").join(' AND ')} ORDER BY slug LIMIT 500`,
      ).bind(...termos.map(t => ` ${t} `)).all()).results || []);
      return [...new Set(fotos.map(f => f.slug))].map(slug => {
        const daqui = fotos.filter(f => f.slug === slug);
        return {
          id: `texto:${slug}`, igual: false, titulo: titulo(slug),
          linhas: comValor([
            ['Fotos com o nome escrito', daqui.length],
            ['Endereços', daqui.slice(0, 10).map(f => new URL(enderecoDaFoto(f.slug, f.cap, f.foto), SITE_URL).href).join(' ')],
          ]),
        };
      });
    },
  },
];

/** O que é igual primeiro, sem mexer na ordem do resto. @template {{ igual: boolean }} T @param {T[]} lista */
const ordena = lista => [...lista.filter(a => a.igual), ...lista.filter(a => !a.igual)];

/**
 * Procura a pessoa em todos os lugares.
 * @param {Env} env
 * @param {Pessoa} p
 * @returns {Promise<{ grupos: Grupo[], falhas: string[] }>}
 */
export async function procuraPessoa(env, p) {
  // Sem a lista de projetos, os títulos viram o endereço curto; os créditos, não dá.
  const projetos = await getEvents(env, true).catch(() => null);
  const titulo = (/** @type {unknown} */ slug) => String((projetos || []).find(e => e.slug === slug)?.title || slug || '');
  const b = { env, db: /** @type {D1Database} */ (env.CONSENT_DB), p, projetos: /** @type {Evento[]} */ (projetos), titulo };
  /** @type {string[]} */
  const falhas = [];
  const grupos = await Promise.all(LUGARES.map(async l => {
    try {
      const todos = ordena(await l.procura(b));
      return { id: l.id, titulo: l.titulo, sobre: l.sobre, achados: todos.slice(0, TITULAR_ACHADOS_MAX), mais: Math.max(0, todos.length - TITULAR_ACHADOS_MAX) };
    } catch (e) {
      // O erro do banco pode trazer a consulta com o nome dentro: só o tipo dele.
      console.error('titular: lugar sem resposta', l.id, e instanceof Error ? e.name : '');
      falhas.push(l.falha);
      return null;
    }
  }));
  return { grupos: /** @type {Grupo[]} */ (grupos.filter(g => g && g.achados.length)), falhas };
}

/**
 * A resposta pronta, em texto simples: serve no e-mail, no WhatsApp e num arquivo.
 * @param {Pessoa} p
 * @param {Grupo[]} grupos só com o que vai na resposta
 * @param {Date} [agora]
 */
export function textoDaResposta(p, grupos, agora = new Date()) {
  const dia = agora.toLocaleDateString('pt-BR', { timeZone: FUSO_DONO });
  const procurei = [p.nome, p.email, p.telefone].filter(Boolean).join(', ');
  const partes = [`O que o ${new URL(SITE_URL).host} guarda sobre você`, `Em ${dia}, procurei no site por: ${procurei}.${grupos.length ? '' : ' Não há nenhum registro com isso.'}`];
  grupos.forEach((g, i) => {
    partes.push(`${i + 1}. ${g.titulo.toUpperCase()}\n${g.sobre}`);
    for (const a of g.achados) partes.push(`${a.titulo}\n${a.linhas.map(([k, v]) => `- ${k}: ${v}`).join('\n')}`);
  });
  partes.push(
    'O QUE NÃO DÁ PARA PROCURAR\n'
    + '- As fotos em que você aparece: o site não sabe o nome de quem está em cada foto. Para tirar uma, me diga qual é ou use "Pedir remoção" com a foto aberta.\n'
    + '- Os aceites feitos sem nome: não há como saber quais são seus.',
    `COM QUEM O SITE DIVIDE\nCom as empresas que o fazem funcionar, como a Cloudflare (hospedagem e banco de dados) e o Resend (e-mails). A lista está na seção 4 de ${SITE_URL}/privacidade.`,
    'SEUS DIREITOS\nPara corrigir ou apagar algo, é só responder a esta mensagem. Os aceites podem ser guardados como prova (art. 16, I, da LGPD). Se não concordar com a resposta, você pode reclamar à ANPD: https://www.gov.br/anpd/',
  );
  return partes.join('\n\n');
}

/**
 * O que veio do formulário, ou a frase que diz o que falta.
 * @param {Record<string, any>} body
 * @returns {Pessoa | string}
 */
export function lePessoa(body) {
  const campo = (/** @type {string} */ k, /** @type {number} */ max) => (typeof body[k] === 'string' ? body[k] : '').replace(/\s+/g, ' ').trim().slice(0, max);
  const p = { nome: campo('nome', 120), email: campo('email', 200), telefone: campo('telefone', 40) };
  if (!p.nome && !p.email && !p.telefone) return 'Escreva um nome, um e-mail ou um telefone.';
  if (p.nome && !palavras(p.nome).some(x => x.length > 1)) return 'Escreva o nome com pelo menos duas letras.';
  if (p.email && !EMAIL_RE.test(p.email)) return 'Esse e-mail está incompleto.';
  if (p.telefone && numeros(p.telefone).length < 8) return 'Esse telefone está curto. Escreva com o DDD.';
  return p;
}

/**
 * POST /api/titular {nome, email, telefone}: o que o site guarda sobre a pessoa. Com
 * `escolhidos` (os `id` marcados), a resposta pronta em texto. Só o dono.
 * @param {Request} request
 * @param {Env} env
 */
export async function handleTitular(request, env) {
  const authErr = await checkAuth(request, env);
  if (authErr) return authErr;
  const body = await readJsonBody(request);
  if (!body) return jsonErr('JSON inválido.', 400);
  const p = lePessoa(body);
  if (typeof p === 'string') return jsonErr(p, 400);
  const { grupos, falhas } = await procuraPessoa(env, p);
  if (body.escolhidos === undefined) return jsonSemCache({ grupos, falhas });
  if (falhas.length) return jsonErr(`Não deu para ler ${falhas.join(', ')}. Tente de novo daqui a pouco, antes de responder.`, 503);
  const escolhidos = new Set(Array.isArray(body.escolhidos) ? body.escolhidos : []);
  const levados = grupos.map(g => ({ ...g, achados: g.achados.filter(a => escolhidos.has(a.id)) })).filter(g => g.achados.length);
  if (new Set(levados.flatMap(g => g.achados.map(a => a.id))).size !== escolhidos.size) return jsonErr('Algo mudou desde a busca. Procure de novo.', 409);
  return jsonSemCache({ texto: textoDaResposta(p, levados) });
}
