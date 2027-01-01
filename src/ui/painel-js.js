// O script do painel, no navegador: junta os pedaços, em ordem, num escopo só.
//
// Fonte legível: não entra no Worker. O que se publica é o minificado (script-asset.js).

import { AJUSTES_JS } from './painel-js-ajustes.js';
import { CONTAS_JS } from './painel-js-contas.js';
import { FERRAMENTAS_JS } from './painel-js-ferramentas.js';
import { FORMULARIO_JS } from './painel-js-formulario.js';
import { INICIO_JS } from './painel-js-inicio.js';
import { LISTA_JS } from './painel-js-lista.js';
import { METRICAS_JS } from './painel-js-metricas.js';
import { PEDIDOS_JS } from './painel-js-pedidos.js';
import { PROJETO_JS } from './painel-js-projeto.js';
import { scriptAsset } from './script-asset.js';

export const PAINEL_JS = scriptAsset('painel', INICIO_JS + LISTA_JS + FORMULARIO_JS + PROJETO_JS + PEDIDOS_JS + METRICAS_JS + AJUSTES_JS + CONTAS_JS + FERRAMENTAS_JS);
