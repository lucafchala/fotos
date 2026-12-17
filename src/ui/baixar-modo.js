// Decisões puras do download de MUITAS fotos (pedido do dono, foco no celular).
// Fica à parte para o teste carregar o MESMO texto que a página roda:
// BAIXAR_MODO_JS é código-fonte, injetado no script da galeria. Nada aqui toca
// em DOM, rede ou bytes: só recebe números e devolve decisões.
export const BAIXAR_MODO_JS = String.raw`
// Até este número de fotos baixa direto; acima, a página pergunta antes.
const CONFIRMA_ACIMA = 10;
const PARTE_ZIP_BYTES = 300e6;
const PARTE_ZIP_DISCO_BYTES = 3e9;
const PARTE_ZIP_FOTOS = 200;
const LOTE_COMPARTILHAR_FOTOS = 10;
const LOTE_COMPARTILHAR_BYTES = 80e6;

function precisaConfirmar(n) { return n > CONFIRMA_ACIMA; }

// O melhor jeito para o aparelho. ctx: { ios, salvaNoFotos, computador,
// discoZip, compartilhaArquivos }. Devolve um de:
//   'zip-disco'     computador com showSaveFilePicker: ZIP gravado no disco
//   'zip-partes'    computador sem ele: ZIPs de até 300 MB, um após o outro
//   'fotos-lotes'   iPhone/iPad: Web Share com arquivos, em lotes (Fotos)
//   'compartilha-lotes' Android com Web Share de arquivos, em lotes
//   'fila'          um a um, pela fila de sempre
function escolheModo(ctx) {
  if (ctx.ios) return ctx.salvaNoFotos ? 'fotos-lotes' : 'fila';
  if (ctx.computador) return ctx.discoZip ? 'zip-disco' : 'zip-partes';
  if (ctx.compartilhaArquivos) return 'compartilha-lotes';
  return 'fila';
}

// Divide itens em grupos consecutivos de no máximo maxN itens e maxBytes
// (sempre ao menos um item por grupo: arquivo maior que o teto vai sozinho).
// pesoDe(item) devolve os bytes (0 se desconhecido).
function agrupaPor(itens, maxN, maxBytes, pesoDe) {
  const grupos = [];
  let atual = [];
  let soma = 0;
  itens.forEach(function (it) {
    const b = pesoDe(it) || 0;
    if (atual.length && (atual.length >= maxN || soma + b > maxBytes)) {
      grupos.push(atual);
      atual = [];
      soma = 0;
    }
    atual.push(it);
    soma += b;
  });
  if (atual.length) grupos.push(atual);
  return grupos;
}
function partesDeZip(itens, modo, pesoDe) {
  return agrupaPor(itens, PARTE_ZIP_FOTOS, modo === 'zip-disco' ? PARTE_ZIP_DISCO_BYTES : PARTE_ZIP_BYTES, pesoDe);
}
function lotesDeCompartilhar(itens, pesoDe) {
  return agrupaPor(itens, LOTE_COMPARTILHAR_FOTOS, LOTE_COMPARTILHAR_BYTES, pesoDe);
}
`;
