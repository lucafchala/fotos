// A vez de gravar (6.19.10, #494) no runtime de verdade: o dublê da suíte `unit`
// reproduz a fila de um Durable Object, mas quem garante que a leitura e a
// gravação dele não se intercalam é o workerd.
import { describe, it, expect } from 'vitest';
import { env, SELF } from 'cloudflare:test';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'b'.repeat(64);
const foto = (/** @type {number} */ i) => '1' + String(i).padStart(2, '0') + 'X'.repeat(30);

async function comProjetos() {
  await env.FOTOS.put(`admin_session:${TOKEN}`, JSON.stringify({ v: 1, createdAt: Date.now(), lastSeen: Date.now() }));
  await env.FOTOS.put('events', JSON.stringify([
    { id: '1', slug: 'festa', title: 'Festa', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0001', visible: true },
    { id: '2', slug: 'outra', title: 'Outra', accessType: 'public', driveUrl: 'https://drive.google.com/drive/folders/RAIZ_PASTA_0002', visible: true },
  ]));
}
const pede = (/** @type {string} */ caminho, /** @type {string} */ method, /** @type {any} */ corpo) => SELF.fetch(SITE + caminho, {
  method, headers: { Cookie: `__Host-session=${TOKEN}`, 'Content-Type': 'application/json', Origin: SITE }, body: JSON.stringify(corpo),
});

describe('a vez de gravar, no workerd', () => {
  it('doze fotos ocultadas e um projeto mudado ao mesmo tempo: nada se perde', async () => {
    await comProjetos();
    const pedidos = Array.from({ length: 12 }, (_, i) => pede('/api/galeria/ocultar', 'POST', { slug: 'festa', foto: foto(i), oculta: true }));
    pedidos.push(pede('/api/events/2', 'PUT', { visible: false }));
    const status = (await Promise.all(pedidos)).map(r => r.status);
    expect(status).toEqual(Array(13).fill(200));
    const { value, metadata } = await env.FOTOS.getWithMetadata('events', 'json');
    const [festa, outra] = /** @type {any[]} */ (value);
    expect([...festa.fotosOcultas].sort()).toEqual(Array.from({ length: 12 }, (_, i) => foto(i)));
    expect(outra.visible).toBe(false);
    expect(metadata).toEqual({ rev: 13 });
  }, 20_000);

  it('cinquenta pedindo a vez juntos: exatamente um ganha', async () => {
    const o = env.RATELIMIT.get(env.RATELIMIT.idFromName('versao:teste'));
    const r = await Promise.all(Array.from({ length: 50 }, () => o.reservaVersao({ rev: null, visto: 0 }, 5000, 5000)));
    expect(r.filter(x => x.ok)).toHaveLength(1);
    expect(await o.confirmaVersao(1, 'á'.repeat(900_000))).toBe(true);
    expect((await o.leVersao()).texto.length).toBe(900_000);
  });
});
