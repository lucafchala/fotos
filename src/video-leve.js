// Versões leves dos vídeos (v6.1.3, "vídeo travando").
//
// O vídeo da câmera sai do Drive com 50 a 70 Mbps (4K): nem uma internet boa
// segura isso tocando, e os de mais de 512 MB nunca iam para o R2. Um workflow
// do GitHub Actions (.github/workflows/video-leve.yml; repositório público,
// minutos grátis) baixa cada vídeo pelo próprio site, gera um MP4 de 720p e um
// de 1080p (H.264, faststart) e manda os dois para cá, que os guarda no R2 em
// `v/<id>/<720|1080>.mp4`. O player pede `?q=720` ou `?q=1080`; sem a versão
// leve, sai o original, como antes. O "Baixar" continua entregando o original.
//
// A varredura do R2 (#385) só olha `w/` e `o/`, e `v/` não tem prazo: sai com o
// vídeo ocultado ou apagado do Drive (apagaCopiasDaFoto, em foto-rota.js). Fica
// no bucket se o vídeo for só movido da pasta ou se o projeto for excluído.
//
// A API de envio é só do workflow: o mesmo ROSTO_INDEXADOR_TOKEN do indexador
// (nenhum segredo novo). Sem ele, 404 de rota inexistente.
import { idDriveValido } from './drive.js';
import { CAPA_LARGURAS, chaveCapa } from './foto-rota.js';
import { r2TemEspaco } from './r2-limite.js';
import { lerCorpo, lerTexto } from './utils.js';

/** As qualidades guardadas (a altura do lado menor, em pixels). */
export const QUALIDADES_LEVES = ['720', '1080'];

/** Uma parte do envio: abaixo do limite de corpo da zona (100 MB). */
export const PARTE_LEVE_MAX = 95 * 1024 * 1024;

/** Teto de uma versão leve: mais que isso, o workflow errou a compressão. */
export const VIDEO_LEVE_MAX = 2 * 1024 * 1024 * 1024;

/**
 * O que fica livre no R2 depois de uma versão leve: as miniaturas das fotos
 * novas vêm antes dos vídeos, que têm o original no Drive para cair.
 */
export const R2_FOLGA_LEVE = 2 * 1024 * 1024 * 1024;

/** Teto de um arquivo da capa (uma imagem de até 1600 px). */
export const CAPA_MAX = 2 * 1024 * 1024;

/** @param {string} id @param {string} q */
export function chaveLeve(id, q) {
  return `v/${id}/${q}.mp4`;
}

/** A qualidade pedida pelo player, ou '' (sem versão leve). @param {string | null} q */
export function qualidadeLeve(q) {
  return QUALIDADES_LEVES.includes(String(q || '')) ? String(q) : '';
}

// Quem já está no álbum, por isolate: o player pede o mesmo vídeo em dezenas
// de pedidos com Range, e refazer a lista da pasta em cada um custava ~0,5 s
// por pedido. Só a LISTA vai para a memória (60 s); a sessão, o álbum aberto e
// as fotos ocultas continuam conferidos a cada pedido.
const ACHADOS_MS = 60 * 1000;
const ACHADOS_MAX = 500;
/** @type {Map<string, { video: any[], rk: string, ate: number }>} */
const achados = new Map();

/** @param {string} slug @param {string} cap @param {string} id @param {number} [agora] */
export function achadoNaMemoria(slug, cap, id, agora = Date.now()) {
  const k = `${slug}|${cap}|${id}`;
  const a = achados.get(k);
  if (!a) return null;
  if (a.ate < agora) { achados.delete(k); return null; }
  return a;
}

/** @param {string} slug @param {string} cap @param {string} id @param {any[]} video @param {string} rk @param {number} [agora] */
export function guardaAchado(slug, cap, id, video, rk, agora = Date.now()) {
  if (achados.size >= ACHADOS_MAX) achados.clear();
  achados.set(`${slug}|${cap}|${id}`, { video, rk, ate: agora + ACHADOS_MS });
}

/** Para os testes. */
export function esqueceAchados() {
  achados.clear();
}

/**
 * /api/video-leve — só o workflow (o token do indexador já foi conferido por
 * quem chama). Sempre com `id` e `q` na query:
 *   GET                          → { existe, tamanho }
 *   POST ?acao=inicia&t=<bytes>  → { u } (começa um envio em partes)
 *   PUT  ?u=<u>&n=<1..>          → { n, etag } (uma parte, até 95 MB)
 *   POST ?acao=fim&u=<u>         { partes: [{ n, etag }] } → { ok, tamanho }
 *   POST ?acao=desiste&u=<u>     → { ok }
 * A capa (v6.1.7; src/foto-rota.js, CAPA_LARGURAS), com `q=capa`:
 *   GET                          → { existe } (a maior largura, a última gravada)
 *   PUT  ?w=<largura>&f=webp|jpg → { ok } (um arquivo, até 2 MB)
 * @param {Request} request
 * @param {{ FOTOS_R2?: any, FOTOS?: any }} env
 * @param {URL} url
 * @param {{ ok: (d: any, s?: number) => Response, erro: (m: string, s?: number) => Response }} r
 */
export async function handleVideoLeve(request, env, url, r) {
  if (!env.FOTOS_R2) return r.erro('Sem R2.', 503);
  const id = url.searchParams.get('id') || '';
  if (url.searchParams.get('q') === 'capa') return handleCapa(request, env, url, r, id);
  const q = qualidadeLeve(url.searchParams.get('q'));
  if (!idDriveValido(id) || !q) return r.erro('Pedido inválido.', 400);
  const chave = chaveLeve(id, q);
  const acao = url.searchParams.get('acao') || '';
  const u = url.searchParams.get('u') || '';
  if (request.method === 'GET') {
    const h = await env.FOTOS_R2.head(chave);
    return r.ok({ existe: !!h, tamanho: h ? Number(h.size) || 0 : 0 });
  }
  if (request.method === 'POST' && acao === 'inicia') {
    const t = Number(url.searchParams.get('t'));
    if (!(t > 0) || t > VIDEO_LEVE_MAX) return r.erro('Tamanho inválido.', 400);
    // O teto do bucket (src/r2-limite.js): cheio, o vídeo segue saindo do Drive.
    if (!(await r2TemEspaco(env, t, R2_FOLGA_LEVE))) return r.erro('R2 cheio.', 507);
    const mpu = await env.FOTOS_R2.createMultipartUpload(chave, { httpMetadata: { contentType: 'video/mp4' } });
    return r.ok({ u: mpu.uploadId });
  }
  if (!u) return r.erro('Pedido inválido.', 400);
  const mpu = env.FOTOS_R2.resumeMultipartUpload(chave, u);
  if (request.method === 'PUT') {
    const n = Number(url.searchParams.get('n'));
    const tam = Number(request.headers.get('Content-Length'));
    if (!Number.isInteger(n) || n < 1 || n > 10000) return r.erro('Parte inválida.', 400);
    if (!(tam > 0) || tam > PARTE_LEVE_MAX || !request.body) return r.erro('Parte grande demais.', 413);
    const p = await mpu.uploadPart(n, request.body);
    return r.ok({ n: p.partNumber, etag: p.etag });
  }
  if (request.method === 'POST' && acao === 'fim') {
    // 10 mil partes de ~40 bytes cabem com folga em 1 MB.
    /** @type {any} */
    let corpo = null;
    try { corpo = JSON.parse(await lerTexto(request, 1024 * 1024)); } catch { /* grande demais ou inválido */ }
    const partes = Array.isArray(corpo && corpo.partes) ? corpo.partes : null;
    if (!partes || !partes.length || partes.length > 10000 || !partes.every((/** @type {any} */ p) => Number.isInteger(p && p.n) && typeof p.etag === 'string')) return r.erro('Partes inválidas.', 400);
    const o = await mpu.complete(partes.map((/** @type {any} */ p) => ({ partNumber: p.n, etag: p.etag })));
    return r.ok({ ok: true, tamanho: Number(o && o.size) || 0 });
  }
  if (request.method === 'POST' && acao === 'desiste') {
    await mpu.abort();
    return r.ok({ ok: true });
  }
  return r.erro('Pedido inválido.', 400);
}

/**
 * @param {Request} request
 * @param {{ FOTOS_R2?: any, FOTOS?: any }} env
 * @param {URL} url
 * @param {{ ok: (d: any, s?: number) => Response, erro: (m: string, s?: number) => Response }} r
 * @param {string} id
 */
async function handleCapa(request, env, url, r, id) {
  if (!idDriveValido(id)) return r.erro('Pedido inválido.', 400);
  const maior = CAPA_LARGURAS[CAPA_LARGURAS.length - 1];
  if (request.method === 'GET') return r.ok({ existe: !!(await env.FOTOS_R2.head(chaveCapa(id, maior, false))) });
  if (request.method !== 'PUT') return r.erro('Pedido inválido.', 400);
  const w = Number(url.searchParams.get('w'));
  const fmt = url.searchParams.get('f');
  if (!CAPA_LARGURAS.includes(w) || (fmt !== 'webp' && fmt !== 'jpg')) return r.erro('Pedido inválido.', 400);
  const tam = Number(request.headers.get('Content-Length'));
  if (!(tam > 0) || tam > CAPA_MAX || !request.body) return r.erro('Imagem grande demais.', 413);
  /** @type {Uint8Array} */
  let bytes;
  try { bytes = await lerCorpo(request, CAPA_MAX); } catch { return r.erro('Imagem grande demais.', 413); }
  // Confere o tipo pelos primeiros bytes: só JPEG ou WebP entram no bucket.
  const b = bytes.subarray(0, 12);
  const ehJpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const ehWebp = String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP';
  if (fmt === 'jpg' ? !ehJpg : !ehWebp) return r.erro('Imagem inválida.', 400);
  if (!(await r2TemEspaco(env, bytes.byteLength))) return r.erro('R2 cheio.', 507);
  await env.FOTOS_R2.put(chaveCapa(id, w, fmt === 'jpg'), bytes, { httpMetadata: { contentType: fmt === 'jpg' ? 'image/jpeg' : 'image/webp' } });
  return r.ok({ ok: true });
}
