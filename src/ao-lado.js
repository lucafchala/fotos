// As pastas ao lado da do projeto: "Para o Instagram" e "Só os vídeos" (6.29.0, #522).
//
// A página do evento oferece as duas, e nelas mora outra versão da mesma foto: outro
// arquivo, com outro identificador. A galeria não as mostra, e por isso, depois de
// uma remoção a pedido, o painel só mostrava o arquivo da pasta principal. O da
// outra ficava de fora, à vista de quem abrisse a pasta pelo próprio site.

import { GALERIA_MAX_CHAMADAS_IG, GALERIA_MAX_CHAMADAS_IG_PAGO } from './config.js';
import { casaRedes, chaveDeNome, consultaArquivo, idDriveValido, listaPasta, pastaDoDrive, planoPago, politicaDoInstagram } from './drive.js';
import { noteDegraded } from './degradacao.js';

/** @typedef {import('./tipos.js').Evento} Evento */
/** @typedef {import('./mesma-foto.js').Procurada} Procurada */

/** @type {[string, string][]} o campo do projeto e o nome que a página do evento dá à pasta */
const PASTAS = [['driveUrlInstagram', 'Para o Instagram'], ['driveUrlVideos', 'Só os vídeos']];

/** @param {Evento} evento as que existem e são mesmo outra pasta */
const pastasAoLado = evento => PASTAS.flatMap(([campo, rotulo]) => {
  const pasta = pastaDoDrive(/** @type {any} */ (evento)[campo]);
  return pasta && pasta.id !== pastaDoDrive(evento.driveUrl)?.id ? [{ pasta, rotulo }] : [];
});

/** O mesmo arquivo: nome (sem a extensão) e bytes. @param {Procurada} f @param {import('./drive.js').FotoDrive} x */
const ehOMesmo = (f, x) => !!f.medidas && f.medidas[2] > 0 && x[4] === f.medidas[2] && chaveDeNome(x[3]) === chaveDeNome(String(f.nome));

/** @param {Evento} evento */
export const temPastaAoLado = evento => pastasAoLado(evento).length > 0;

/**
 * Os arquivos destas fotos que ainda estão nas pastas ao lado do projeto. A versão
 * do Instagram é achada pelo nome, pela mesma regra do "para redes" da galeria
 * (`casaRedes`); a cópia do próprio arquivo (o vídeo), pelo nome e pelos bytes.
 *
 * Lê o Drive, com a mesma lista guardada por alguns minutos que a galeria usa. Como
 * ela pode ser de antes de o dono apagar, cada achado é conferido no Drive.
 * @param {import('./tipos.js').Env} env
 * @param {Evento} evento
 * @param {Procurada[]} fotos
 * @returns {Promise<Map<string, { id: string, onde: string }[]>>} por foto; a que não tem nada fica de fora
 */
export async function arquivosAoLado(env, evento, fotos) {
  /** @type {Map<string, { id: string, onde: string }[]>} */
  const mapa = new Map();
  const procuradas = fotos.filter(f => idDriveValido(f.id) && f.nome);
  if (!procuradas.length) return mapa;
  const soElas = /** @type {any} */ ({ secoes: [{ nome: '', caminho: '', fotos: procuradas.map(f => [f.id, 0, 0, f.nome, 0]) }] });
  for (const { pasta, rotulo } of pastasAoLado(evento)) {
    try {
      const lista = await listaPasta(env, pasta, { maxChamadas: planoPago(env) ? GALERIA_MAX_CHAMADAS_IG_PAGO : GALERIA_MAX_CHAMADAS_IG, ...politicaDoInstagram(evento) });
      const versao = casaRedes(soElas, lista);
      const achados = procuradas.flatMap(f => lista.secoes.flatMap(s => s.fotos.filter(x => x === versao.get(f.id) || ehOMesmo(f, x))
        // O atalho do Drive tem o identificador do original: some junto com ele.
        .filter(x => x[0] !== f.id)
        .map(x => ({ foto: f.id, id: x[0], onde: [String(evento.title || evento.slug), rotulo, s.nome].filter(Boolean).join(' · ') }))));
      const estados = await Promise.all(achados.map(a => consultaArquivo(env, a.id, lista.rk?.[a.id])));
      achados.forEach(({ foto, id, onde }, i) => {
        if (estados[i] !== 'apagada') mapa.set(foto, [...(mapa.get(foto) || []), { id, onde }]);
      });
    } catch (e) {
      noteDegraded('foto removida: uma pasta ao lado da do projeto não foi lida', `${evento.slug}, "${rotulo}": confira a pasta no Drive`, e);
    }
  }
  return mapa;
}
