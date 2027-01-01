// O arquivo de uma foto removida a pedido que alguém manda de novo (6.27.0, #518).
//
// A foto removida fica guardada no Drive (decisão do dono, 28/12/2026), mas uma
// cópia nova dela entra na pasta com outro identificador: quem reenviava o lote
// inteiro a punha de volta no ar, e quem tem o link da pasta também pode. São duas
// travas: o envio recusa o arquivo, e a leitura da pasta oculta o que reapareceu.
//
// Reconhece por nome e bytes, sem largura e altura: quem envia não as manda, e o
// Drive demora a dizê-las de um arquivo recém-chegado. Renomeada ou reexportada, a
// foto passa.

import { GALERIA_MAX_OCULTAS, VOLTARAM_AVISO_DIA } from './config.js';
import { normalizaOcultas } from './drive.js';
import { insiste } from './gravacao.js';
import { medidasNoBanco } from './mesma-foto.js';
import { gravaPedido, listaPedidos, mandouRemover } from './pedidos.js';
import { fotosDaListagem } from './snapshot.js';
import { checkRateLimit } from './limites.js';
import { getEvents, saveEvents } from './projetos.js';
import { noteDegraded } from './degradacao.js';
import { sendVoltaramAlert } from './email.js';

/**
 * Nome e bytes num texto só. Sem o " (1)" que o aparelho põe em quem baixa de novo.
 * @param {unknown} nome
 * @param {unknown} bytes
 */
const chave = (nome, bytes) => String(nome || '').normalize('NFC').toLowerCase().replace(/(?: ?\(\d{1,3}\))+(?=\.[a-z0-9]{1,5}$)/, '') + '|' + Number(bytes);

/** Os arquivos que um pedido em vigor mandou tirar do ar. @param {import('./tipos.js').Env} env */
async function removidos(env) {
  const mandados = (await listaPedidos(env)).filter(r => r.fotoId && r.fotoNome && Array.isArray(r.fotoMedidas) && mandouRemover(r));
  return new Set(mandados.map(r => chave(r.fotoNome, r.fotoMedidas[2])));
}

/**
 * Quem envia: este arquivo é o de uma foto que saiu a pedido? Sem conseguir ler os
 * pedidos, o arquivo passa, e a leitura da pasta confere de novo.
 * @param {import('./tipos.js').Env} env
 * @param {string} nome
 * @param {number} bytes
 */
export async function foiRemovido(env, nome, bytes) {
  try {
    return (await removidos(env)).has(chave(nome, bytes));
  } catch (e) {
    noteDegraded('envio: não deu para ver se o arquivo tinha sido removido a pedido', 'a leitura da pasta confere de novo', e);
    return false;
  }
}

/**
 * A pasta foi relida: o que entrou agora e é o arquivo de uma foto removida a pedido
 * fica oculto na mesma leitura, e o dono recebe um e-mail com o link.
 * Só o que é NOVO na pasta: o que já estava lá quando o pedido foi decidido
 * é o "Ainda no ar" do painel, e quem decide é o dono. Nunca lança.
 * @param {import('./tipos.js').Env} env
 * @param {{ evento: Record<string, any>, capitulo: string }} info
 * @param {unknown} anterior a listagem de antes
 * @param {unknown} nova a recém-lida
 */
export async function ocultaAsQueVoltaram(env, { evento, capitulo }, anterior, nova) {
  const slug = String(evento.slug || '');
  try {
    const antes = new Set(fotosDaListagem(anterior).map(x => x.f[0]));
    const entraram = fotosDaListagem(nova).filter(x => !antes.has(x.f[0]));
    if (!entraram.length) return;
    // O vídeo de um Live Photo vira item sozinho quando a foto dele sai da pasta. Se
    // ela estava oculta, ele também fica (6.29.0, #522); não é volta, e não há aviso.
    const ocultasAntes = new Set(normalizaOcultas(evento.fotosOcultas));
    const doLive = new Set(fotosDaListagem(anterior).filter(x => Array.isArray(x.f[7]) && ocultasAntes.has(x.f[0])).map(x => x.f[7][0]));
    const fora = await removidos(env);
    const voltaram = entraram.filter(x => doLive.has(x.f[0]) || fora.has(chave(x.f[3], x.f[4])))
      .map(x => ({ id: String(x.f[0]), nome: String(x.f[3]) }));
    if (!voltaram.length) return;
    /** @type {typeof voltaram} */
    let ocultadas = [];
    await insiste(null, async () => {
      const events = await getEvents(env, true);
      const i = events.findIndex(e => e.slug === slug);
      if (i === -1) return;
      const ja = normalizaOcultas(events[i].fotosOcultas);
      ocultadas = voltaram.filter(x => !ja.includes(x.id)).slice(0, Math.max(0, GALERIA_MAX_OCULTAS - ja.length));
      if (!ocultadas.length) return;
      const fotosOcultas = [...ja, ...ocultadas.map(x => x.id)];
      events[i] = { ...events[i], fotosOcultas, updatedAt: new Date().toISOString() };
      await saveEvents(env, events);
      // A página que pediu a leitura usa este objeto logo depois.
      evento.fotosOcultas = fotosOcultas;
    });
    const itens = ocultadas.filter(x => !doLive.has(x.id));
    if (!itens.length || !await checkRateLimit(env, 'conta', 'voltaram-aviso-dia', VOLTARAM_AVISO_DIA, 86400)) return;
    if (!await sendVoltaramAlert(env, { projeto: String(evento.title || slug), capitulo, itens })) noteDegraded('aviso de foto removida que voltou não saiu', `${slug}: ${itens.length} oculta(s) de novo`);
  } catch (e) {
    noteDegraded('foto removida a pedido voltou à pasta e não foi ocultada', `${slug}: ela aparece em "Ainda no ar", em Pedidos`, e);
  }
}

/**
 * O pedido de antes da 6.22.0 não guardava as medidas da foto, e sem elas o arquivo
 * não é reconhecido. Enquanto ele está em alguma pasta, o banco sabe. Roda uma vez
 * por dia; cada pedido é completado uma vez só.
 * @param {import('./tipos.js').Env} env
 * @returns {Promise<number>} quantos pedidos foram completados
 */
export async function completaMedidas(env) {
  const faltam = (await listaPedidos(env)).filter(r => r.fotoId && !r.fotoMedidas && mandouRemover(r));
  const achadas = await medidasNoBanco(env, faltam.map(r => r.fotoId));
  let completados = 0;
  for (const r of faltam) {
    const a = achadas.get(r.fotoId);
    if (!a) continue;
    await gravaPedido(env, { ...r, fotoNome: r.fotoNome || a.nome.slice(0, 200), fotoMedidas: a.medidas });
    completados++;
  }
  return completados;
}
