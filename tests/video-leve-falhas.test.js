// O que o script das versões leves considera falha: ele é rodado de verdade
// contra um site falso local. Verde com erro no site esconde vídeo por fazer.
import process from 'node:process';
import { describe, it, expect, afterEach } from 'vitest';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';

const pagina = (/** @type {string[]} */ ids) => `<script type="application/json" id="g-dados">${JSON.stringify({
  secoes: [{ fotos: ids.map(id => [id, 1920, 1080, 0, 0, 0, 0, 0, 0, 3]) }],
})}</script>`;
const indice = (/** @type {string[]} */ caps) => caps.map(c => `<a class="ix-card" href="/galeria/a/${c}">x</a>`).join('');

/** @type {import('node:http').Server | null} */
let servidor = null;
afterEach(() => { servidor?.closeAllConnections(); servidor?.close(); servidor = null; });

/** @param {(url: URL) => [number, string] | 'derruba'} responde @returns {Promise<{ status: number | null, saida: string }>} */
async function roda(responde) {
  servidor = createServer((req, res) => {
    const r = responde(new URL(req.url || '/', 'http://x'));
    if (r === 'derruba') { req.socket.destroy(); return; }
    res.writeHead(r[0]); res.end(r[1]);
  });
  await new Promise(ok => servidor?.listen(0, '127.0.0.1', () => ok(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (servidor.address());
  const p = spawn(process.execPath, ['scripts/video-leve.mjs'], {
    env: { PATH: process.env.PATH, VIDEO_SITE: `http://127.0.0.1:${port}`, VIDEO_SLUGS: 'a', ROSTO_INDEXADOR_TOKEN: 't'.repeat(32) },
  });
  let saida = '';
  p.stdout.on('data', d => { saida += d; });
  const status = await new Promise(ok => p.on('close', ok));
  return { status: /** @type {number | null} */ (status), saida };
}

const pronto = /** @type {[number, string]} */ ([200, '{"existe":true}']);

describe('video-leve: o que reprova', () => {
  it('404 é projeto sem galeria, e passa', async () => {
    const r = await roda(() => [404, '']);
    expect(r.saida).toContain('sem galeria: 1');
    expect(r.status).toBe(0);
  });

  it('500 na galeria é falha, não "sem galeria"', async () => {
    const r = await roda(() => [500, '']);
    expect(r.saida).toContain('sem galeria: 0');
    expect(r.saida).toContain('falhas: 1');
    expect(r.status).toBe(1);
  });

  it('um capítulo com erro não descarta os outros', async () => {
    const r = await roda(u => {
      if (u.pathname === '/galeria/a') return [200, indice(['um', 'dois'])];
      if (u.pathname === '/galeria/a/um') return [200, pagina(['VIDEO_00000001'])];
      if (u.pathname === '/galeria/a/dois') return [500, ''];
      return pronto;
    });
    expect(r.saida).toContain('vídeos: 1; já prontos: 1');
    expect(r.saida).toContain('falhas: 1');
    expect(r.status).toBe(1);
  });

  it('queda de rede numa consulta não encerra a execução', async () => {
    const r = await roda(u => {
      if (u.pathname === '/galeria/a') return [200, pagina(['VIDEO_00000001', 'VIDEO_00000002'])];
      return u.searchParams.get('id') === 'VIDEO_00000001' ? 'derruba' : pronto;
    });
    expect(r.saida).toContain('vídeos: 2; já prontos: 1');
    expect(r.status).toBe(1);
  });

  it('R2 no teto não termina verde', async () => {
    const r = await roda(u => (u.pathname === '/galeria/a' ? [200, pagina(['VIDEO_00000001'])] : [507, '']));
    expect(r.saida).toContain('R2 no teto');
    expect(r.status).toBe(1);
  });
});
