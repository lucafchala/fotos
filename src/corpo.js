// Ler o corpo de um pedido com teto de tamanho: texto, formulário ou bytes.

// Rate limit de janela fixa em Durable Object, um objeto por (chave, IP).
// Antes era leitura+escrita separadas em KV — corrida onde duas requisições
// liam a mesma contagem e ambas passavam. Agora checagem+incremento acontecem
// na mesma chamada, serializada pelo runtime.
//
// Falha ABERTO: contabilidade não pode derrubar a entrega de fotos nem
// trancar o dono fora do painel. Falha entra no registro de degradações
// (SECURITY.md).

/**
 * O corpo passou do teto de `lerCorpo`. O roteador (src/index.js) responde 413
 * sem alerta: é o visitante mandando demais, não o site quebrando.
 */
export class CorpoGrandeDemais extends Error {
  /** @param {number} max */
  constructor(max) {
    super(`corpo do pedido acima de ${max} bytes`);
    this.name = 'CorpoGrandeDemais';
    this.max = max;
  }
}

/**
 * Lê o corpo do pedido, no máximo `max` bytes (v5.2.2). `request.json()`,
 * `text()` e `arrayBuffer()` leem tudo o que vier, e o Content-Length é só o
 * que o cliente declara: sem ele (corpo em partes, "chunked"), a conta só
 * existe lendo. Com Content-Length acima do teto, recusa sem ler nada. Sem ele,
 * lê em pedaços e para no primeiro byte além do teto.
 * @param {Request} request
 * @param {number} max
 * @returns {Promise<Uint8Array>}
 */
export async function lerCorpo(request, max) {
  const declarado = request.headers.get('Content-Length');
  const n = declarado === null ? NaN : Number(declarado);
  if (n > max) throw new CorpoGrandeDemais(max);
  if (!request.body) return new Uint8Array(0);
  // Tamanho declarado e dentro do teto: o runtime não entrega mais bytes que
  // o Content-Length, então a leitura de uma vez é segura e não copia nada.
  if (Number.isSafeInteger(n) && n >= 0) {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > max) throw new CorpoGrandeDemais(max);
    return bytes;
  }
  const leitor = request.body.getReader();
  /** @type {Uint8Array[]} */
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      leitor.cancel().catch(() => {});
      throw new CorpoGrandeDemais(max);
    }
    partes.push(value);
  }
  if (partes.length === 1) return partes[0];
  const tudo = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { tudo.set(p, pos); pos += p.byteLength; }
  return tudo;
}

/**
 * O corpo como texto (UTF-8), com o teto de `lerCorpo`.
 * @param {Request} request
 * @param {number} max
 */
export async function lerTexto(request, max) {
  return new TextDecoder().decode(await lerCorpo(request, max));
}

/**
 * O corpo de um formulário (urlencoded ou multipart), com o teto de `lerCorpo`.
 * @param {Request} request
 * @param {number} max
 */
export async function lerFormulario(request, max) {
  const bytes = await lerCorpo(request, max);
  return new Response(bytes, { headers: { 'Content-Type': request.headers.get('Content-Type') || '' } }).formData();
}
