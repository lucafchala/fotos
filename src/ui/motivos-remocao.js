// Os motivos de um pedido de remoção, os mesmos nos dois formulários (com a foto
// aberta na galeria e no rodapé da página do evento). "Sou responsável por um
// menor" dá prioridade ao pedido, como a política promete: num formulário sem esse
// campo não havia como dizer (6.23.0, #503).
//
// `data-video`: o texto quando o que está aberto é um vídeo.
import { GALERIA_REMOCAO_MOTIVOS } from '../config.js';

const TEXTO = /** @type {const} */ ({
  eu: '<option value="eu" data-video="Sou eu no vídeo">Sou eu na foto</option>',
  menor: '<option value="menor" data-video="Sou responsável por um menor no vídeo">Sou responsável por um menor na foto</option>',
  outro: '<option value="outro">Outro motivo</option>',
});

export const MOTIVOS_HTML = '<option value="" disabled selected>Escolha um motivo</option>' + GALERIA_REMOCAO_MOTIVOS.map(m => TEXTO[m]).join('');
