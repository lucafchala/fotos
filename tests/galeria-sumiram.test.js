// Fotos que sumiram da pasta do Drive (v3.1, item 1d). Prende:
//
//  1. listagem NOVA truncada não conclui nada (sem consulta, sem aviso, sem linha);
//  2. foto MOVIDA (existe fora da lixeira) não gera aviso nem linha;
//  3. foto APAGADA (404 ou na lixeira) gera UM resumo ao dono e UMA linha, e
//     a releitura seguinte não repete;
//  4. mais de SUMIRAM_CONFERIR_MAX sumidas: só a contagem, sem consulta por foto;
//  5. teto do dia do aviso ao dono: pula, registra no healthz, linha continua;
//  6. cópia ao autor só com as fotos DELE (e só se há e-mail nos créditos);
//  7. retenção de 30 dias: linhas mais velhas somem na leitura e na detecção;
//  8. o painel lista (só o dono) e apagar o projeto apaga as linhas;
//  9. o e-mail do autor não vaza para o e-mail do dono nem para o painel;
// 10. foto OCULTA que some da pasta não é sumiço: é o fim de uma remoção (#511);
// 11. arquivo removido a pedido que VOLTA à pasta é oculto na mesma leitura (#518).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import worker from '../src/index.js';
import { limpaCacheDrive } from '../src/drive.js';
import { saveEvents, getEvents } from '../src/projetos.js';
import { degradedHealth, resetDegraded } from '../src/degradacao.js';
import { GALERIA_MAX_OCULTAS, VOLTARAM_AVISO_DIA, SUMIRAM_AVISO_DIA, SUMIRAM_CONFERIR_MAX, SUMIRAM_RETENCAO_DIAS, SUMIRAM_TENTATIVAS_MAX, SUMIRAM_RETENTA_MIN } from '../src/config.js';
import { ctxColetor } from './helpers/ctx.js';
import { r2Falso } from './helpers/r2.js';
import { retomaSumidas, detectaSumidas, apagaApagadasDoProjeto, opcoesDaLista } from '../src/sumiram.js';
import { completaMedidas } from '../src/voltaram.js';
import { assinadorDeFotos } from '../src/foto-rota.js';
import { limpaMemoDoAlbum } from '../src/snapshot.js';
import { withDurableObjects } from './helpers/do.js';
import { d1Sqlite, d1Contado } from './helpers/d1.js';
import { GALERIA_MAX_CHAMADAS } from '../src/config.js';

const SITE = 'https://fotos.lucafchala.com';
const TOKEN = 'e'.repeat(64);
const RAIZ = 'RAIZ_PASTA_0001';
const MAG = 'PASTA_MAG_00001';
const EMAIL_AUTOR = 'mag.autora@example.com';
const DIA = 86_400_000;

const arq = (id, nome) => ({ id, name: nome, mimeType: 'image/jpeg', size: '1000', imageMediaMetadata: { width: 3000, height: 2000, time: '2026:10:30 15:04:05' } });
const pasta = (id, nome) => ({ id, name: nome, mimeType: 'application/vnd.google-apps.folder' });
const idFoto = n => `FOTO_${String(n).padStart(6, '0')}_X`;

let arvore;
let destino; // id -> 'apagada' | 'lixeira' | 'movida' | 'erro'
let consultas;
let emails;
let truncaNaProxima;
let env;
let d1;

const EVENTO = {
  id: '1', slug: 'festa', title: 'Festa', accessType: 'public',
  driveUrl: `https://drive.google.com/drive/folders/${RAIZ}`,
  galeriaCreditos: `mag = Mag <${EMAIL_AUTOR}>\nchala = Luca F. Chala`,
};

function fakeKV(inicial = {}) {
  const store = new Map(Object.entries(inicial));
  return {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list() { return { keys: [], list_complete: true, cursor: null }; },
  };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T12:00:00Z'));
  limpaCacheDrive();
  limpaMemoDoAlbum();
  resetDegraded();
  destino = {};
  consultas = [];
  emails = [];
  truncaNaProxima = false;
  arvore = {
    [RAIZ]: [arq(idFoto(1), 'um.jpg'), arq(idFoto(2), 'dois.jpg'), arq(idFoto(3), 'tres.jpg'), pasta(MAG, 'mag')],
    [MAG]: [arq(idFoto(10), 'm1.jpg'), arq(idFoto(11), 'm2.jpg')],
  };
  vi.stubGlobal('fetch', vi.fn(async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.host === 'api.resend.com') { emails.push(JSON.parse(init.body)); return Response.json({ id: 'm' }); }
    if (url.pathname === '/drive/v3/files') {
      const id = (url.searchParams.get('q') || '').match(/^'([^']+)' in parents/)?.[1];
      const soPastas = (url.searchParams.get('q') || '').includes("mimeType = 'application/vnd.google-apps.folder'");
      const r = { files: (arvore[id] || []).filter(f => !soPastas || f.mimeType.endsWith('.folder')) };
      if (truncaNaProxima && (arvore[id] || []).length) r.nextPageToken = 'mais';
      return Response.json(r);
    }
    const m = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (m) {
      consultas.push(m[1]);
      const d = destino[m[1]] || 'apagada';
      if (d === 'erro') return new Response('x', { status: 500 });
      if (d === 'apagada') return new Response('{}', { status: 404 });
      return Response.json(d === 'lixeira' ? { trashed: true, parents: [] } : { trashed: false, parents: ['OUTRA_PASTA_01'] });
    }
    return new Response('nao esperado', { status: 599 });
  }));
  d1 = d1Sqlite();
  env = withDurableObjects({
    FOTOS: fakeKV({ [`admin_session:${TOKEN}`]: JSON.stringify({ createdAt: Date.now() }) }),
    GOOGLE_DRIVE_API_KEY: 'AIzaChaveDeTeste123',
    SIGNING_SECRET: 's'.repeat(48),
    RESEND_API_KEY: 'resend-key',
    ADMIN_EMAIL: 'dono@example.com',
    CONSENT_DB: d1,
  });
  await saveEvents(env, [structuredClone(EVENTO)]);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const avanca = ms => vi.setSystemTime(new Date(Date.now() + ms));
const MIN = 60_000;
const abre = async () => {
  const ctx = ctxColetor();
  const r = await worker.fetch(new Request(SITE + '/galeria/festa', { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, ctx);
  await r.text();
  await ctx.drena(); // a releitura da lista vencida roda em segundo plano (item 1g)
  return r;
};
// Uma releitura: passa o período (10 min) e abre a galeria.
const relê = async () => { avanca(11 * MIN); limpaCacheDrive(); return abre(); };
const linhas = () => d1.sqlite.prepare('SELECT * FROM galeria_apagadas ORDER BY nome').all();
const doDono = () => emails.filter(e => e.to.includes('dono@example.com'));
const doAutor = () => emails.filter(e => e.to.includes(EMAIL_AUTOR));
const painel = async (slug = 'festa', { dono = true } = {}) => worker.fetch(
  new Request(`${SITE}/api/galeria/apagadas?slug=${slug}`, { headers: dono ? { Cookie: `__Host-session=${TOKEN}` } : {} }),
  env, { waitUntil() {} },
);
// Sessão e relógio: o teste avança minutos, a sessão dura bem mais.

describe('o que NÃO avisa', () => {
  it('primeira leitura: não há com o que comparar', async () => {
    await abre();
    expect(consultas).toEqual([]);
    expect(emails).toEqual([]);
    expect(linhas()).toEqual([]);
  });

  it('listagem nova truncada não conclui nada (com folga de subrequisições de sobra)', async () => {
    await abre();
    // Pasta funda demais: o percurso marca `truncada` gastando poucas páginas.
    arvore[RAIZ] = [...arvore[RAIZ].filter(f => f.id !== idFoto(1)), pasta('FUNDA_A_0000001', 'a')];
    arvore.FUNDA_A_0000001 = [pasta('FUNDA_B_0000001', 'b')];
    arvore.FUNDA_B_0000001 = [pasta('FUNDA_C_0000001', 'c')];
    await relê();
    expect(consultas).toEqual([]);
    expect(emails).toEqual([]);
    expect(linhas()).toEqual([]);
    expect(degradedHealth().some(d => d.label === 'fotos sumidas sem conferência')).toBe(false);
  });

  it('listagem nova truncada pelo teto de páginas não conclui nada', async () => {
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    truncaNaProxima = true; // nextPageToken sem fim: gasta todas as páginas
    await relê();
    expect(consultas).toEqual([]);
    expect(emails).toEqual([]);
    expect(linhas()).toEqual([]);
  });

  it('foto movida para outra pasta: só log, sem aviso e sem linha', async () => {
    await abre();
    destino[idFoto(1)] = 'movida';
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect(consultas).toEqual([idFoto(1)]);
    expect(emails).toEqual([]);
    expect(linhas()).toEqual([]);
  });

  it('o Google não respondeu (500): não afirma que foi apagada; conta como não conferida', async () => {
    await abre();
    destino[idFoto(1)] = 'erro';
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect(linhas()).toEqual([]);
    expect(doDono().length).toBe(1);
    expect(doDono()[0].html).toContain('sem conferência individual');
  });
});

describe('foto oculta (#511)', () => {
  it('removida a pedido e depois apagada do Drive: ninguém é avisado, nem convidado a mandar de novo', async () => {
    await abre();
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: [idFoto(10)] }]);
    arvore[MAG] = arvore[MAG].filter(f => f.id !== idFoto(10));
    await relê();
    expect(emails).toEqual([]);
    expect(consultas).toEqual([]);
    expect(linhas()).toEqual([]);
    expect(d1.sqlite.prepare('SELECT COUNT(*) AS n FROM galeria_sumidas_pendentes').get().n).toBe(0);
  });

  it('a que sumiu na mesma leitura, sem estar oculta, continua avisada', async () => {
    await abre();
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: [idFoto(10)] }]);
    arvore[MAG] = [];
    await relê();
    expect(doDono()).toHaveLength(1);
    for (const e of emails) { expect(e.html).toContain('m2.jpg'); expect(e.html).not.toContain('m1.jpg'); }
    expect(linhas().map((/** @type {any} */ l) => l.nome)).toEqual(['m2.jpg']);
  });
});

describe('arquivo removido a pedido que volta à pasta (6.27.0, #518)', () => {
  const VOLTOU = 'FOTO_VOLTOU_0001';
  const pedido = (extra = {}) => ({
    id: 'c'.repeat(16), origem: 'galeria', eventId: '1', eventSlug: 'festa', eventTitle: 'Festa', fotoId: idFoto(1), fotoNome: 'um.jpg', fotoMedidas: [3000, 2000, 1000],
    email: 'quem.pediu@example.com', resolved: true, desfecho: 'removida', createdAt: '2026-11-01T12:00:00.000Z', ...extra,
  });
  const poe = (...pedidos) => env.FOTOS.put('removal_requests', JSON.stringify(pedidos));
  const ocultas = async () => (await getEvents(env, true))[0].fotosOcultas || [];
  /** A foto saiu a pedido e o dono apagou o arquivo; depois, alguém o põe de volta. */
  const volta = async (arquivo = arq(VOLTOU, 'um.jpg')) => {
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: [idFoto(1)] }]);
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await abre();
    arvore[RAIZ].push(arquivo);
    await relê();
  };
  const daGaleria = async () => (await worker.fetch(new Request(SITE + '/galeria/festa', { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, ctxColetor())).text();

  it('fica oculta na mesma leitura, e o dono recebe o link, sem ter de apagar nada', async () => {
    await poe(pedido());
    await volta();
    expect(await ocultas()).toEqual([idFoto(1), VOLTOU]);
    // A data anda: a aba do painel aberta antes não salva por cima sem avisar.
    expect((await getEvents(env, true))[0].updatedAt).toBe(new Date().toISOString());
    const pagina = await daGaleria();
    expect(pagina).toContain(idFoto(2));
    expect(pagina).not.toContain(VOLTOU);
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: ['dono@example.com'], subject: 'Foto removida a pedido voltou à pasta do Drive' });
    expect(emails[0].html).toContain(`<a href="https://drive.google.com/file/d/${VOLTOU}/view">um.jpg</a>`);
    expect(emails[0].html).toContain('<strong>Festa</strong>');
    expect(emails[0].html).toContain('você não precisa fazer nada: o arquivo pode ficar no Drive.');
    expect(emails[0].html).not.toMatch(/apag|lixeira/);
    // Nada de quem pediu.
    expect(emails[0].html).not.toContain('quem.pediu');
    // A leitura seguinte não avisa de novo.
    await relê();
    expect(emails).toHaveLength(1);
  });

  it('quem pediu a leitura já conta sem ela (o resumo e a capa do índice saem da mesma lista)', async () => {
    await poe(pedido());
    const evento = structuredClone(EVENTO);
    const lista = (...fotos) => ({ v: 3, em: new Date().toISOString(), ch: 1, secoes: [{ nome: '', fotos }] });
    await opcoesDaLista(evento, 40).aoMudar(env, lista([idFoto(2), 1, 1, 'dois.jpg', 1000]), lista([idFoto(2), 1, 1, 'dois.jpg', 1000], [VOLTOU, 0, 0, 'um.jpg', 1000]));
    expect(evento.fotosOcultas).toEqual([VOLTOU]);
    // Projeto excluído enquanto a pasta era lida: não há o que ocultar, nem defeito a registrar.
    await opcoesDaLista({ ...evento, slug: 'outro' }, 40).aoMudar(env, lista(), lista([VOLTOU, 0, 0, 'um.jpg', 1000]));
    expect(degradedHealth()).toEqual([]);
  });

  it('a mesma foto, já oculta, sai da pasta e volta: nada a gravar nem a avisar', async () => {
    await poe(pedido());
    await volta(arq(idFoto(1), 'um.jpg'));
    expect(await ocultas()).toEqual([idFoto(1)]);
    expect((await getEvents(env, true))[0].updatedAt).toBeUndefined();
    expect(emails).toEqual([]);
  });

  it('o arquivo recém-chegado ainda não tem largura e altura no Drive: é reconhecido do mesmo jeito', async () => {
    await poe(pedido());
    await volta({ ...arq(VOLTOU, 'um (1).jpg'), imageMediaMetadata: undefined });
    expect(await ocultas()).toContain(VOLTOU);
  });

  it('o que não é: outra foto, pedido em aberto, quem voltou atrás, pedido sem medidas', async () => {
    for (const [p, arquivo] of [
      [pedido(), { ...arq(VOLTOU, 'um.jpg'), size: '1001' }],
      [pedido(), arq(VOLTOU, 'outra.jpg')],
      [pedido({ resolved: false, desfecho: undefined }), undefined],
      [pedido({ desfecho: 'mantida_na_galeria' }), undefined],
      [pedido({ fotoMedidas: undefined }), undefined],
    ]) {
      await poe(p);
      arvore[RAIZ] = [arq(idFoto(1), 'um.jpg'), arq(idFoto(2), 'dois.jpg')];
      await volta(arquivo);
      expect(await ocultas(), JSON.stringify(p)).toEqual([idFoto(1)]);
    }
    expect(emails).toEqual([]);
  });

  it('a que já estava na pasta quando o pedido foi decidido não é mexida: é o "Ainda no ar", e quem decide é o dono', async () => {
    await abre();
    await poe(pedido());
    arvore[RAIZ].push(arq(idFoto(4), 'quatro.jpg'));
    await relê();
    expect(await ocultas()).toEqual([]);
    expect(emails).toEqual([]);
  });

  it('quem insiste não enche a caixa do dono: a foto continua sendo oculta', async () => {
    await poe(pedido());
    await volta();
    for (let i = 0; i < VOLTARAM_AVISO_DIA + 2; i++) {
      arvore[RAIZ].push(arq(`FOTO_DE_NOVO_${i}0`, 'um.jpg'));
      await relê();
    }
    expect(emails).toHaveLength(VOLTARAM_AVISO_DIA);
    expect(await ocultas()).toHaveLength(VOLTARAM_AVISO_DIA + 4);
  });

  it('no teto de fotos ocultas ou sem gravar: a página abre, e nada é dito como feito', async () => {
    await poe(pedido());
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await saveEvents(env, [{ ...structuredClone(EVENTO), fotosOcultas: Array.from({ length: GALERIA_MAX_OCULTAS }, (_, i) => idFoto(1000 + i)) }]);
    await abre();
    arvore[RAIZ].push(arq(VOLTOU, 'um.jpg'));
    await relê();
    expect(await ocultas()).toHaveLength(GALERIA_MAX_OCULTAS);
    expect(emails).toEqual([]);

    await saveEvents(env, [structuredClone(EVENTO)]);
    const put = env.FOTOS.put;
    env.FOTOS.put = async (k, v) => { if (k === 'events') throw new Error('KV fora'); return put(k, v); };
    arvore[RAIZ].push(arq('FOTO_VOLTOU_0002', 'um.jpg'));
    expect((await relê()).status).toBe(200);
    expect(emails).toEqual([]);
    expect(degradedHealth().map(d => d.label)).toContain('foto removida a pedido voltou à pasta e não foi ocultada');
  });

  it('pedido antigo, sem as medidas da foto: o cron completa enquanto ela está em alguma pasta', async () => {
    await abre();
    const kv = new Map();
    env.FOTOS = {
      async get(k) { return Array.isArray(k) ? new Map(k.map(x => [x, kv.get(x) ?? null])) : (kv.get(k) ?? null); },
      put: vi.fn(async (k, v) => { kv.set(k, v); }), async delete(k) { kv.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
    };
    const guarda = p => kv.set(`removal_request:${p.id}`, JSON.stringify(p));
    guarda(pedido({ fotoMedidas: undefined }));
    guarda(pedido({ id: 'd'.repeat(16), fotoId: 'FOTO_JA_SUMIU_01', fotoMedidas: undefined }));
    guarda(pedido({ id: 'e'.repeat(16), resolved: false, desfecho: undefined, fotoMedidas: undefined }));
    guarda(pedido({ id: 'f'.repeat(16) }));
    expect(await completaMedidas(env)).toBe(1);
    expect(env.FOTOS.put).toHaveBeenCalledTimes(1);
    expect(JSON.parse(kv.get(`removal_request:${'c'.repeat(16)}`))).toEqual(pedido());
    // De novo: nada a completar, nada gravado.
    expect(await completaMedidas(env)).toBe(0);
    expect(env.FOTOS.put).toHaveBeenCalledTimes(1);
  });
});

describe('foto apagada', () => {
  it('avisa o dono UMA vez, com projeto, nome, autor, captura, quando e o recado', async () => {
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect(consultas).toEqual([idFoto(1)]);
    expect(doDono().length).toBe(1);
    const e = doDono()[0];
    expect(e.subject).toContain('Uma foto sumiu da pasta do Drive');
    expect(e.subject).toContain('Festa');
    expect(e.html).toContain('um.jpg');
    expect(e.html).toContain('Luca F. Chala');
    expect(e.html).toContain('2026-10-30 15:04:05');
    expect(e.html).toContain('Sumiu entre');
    expect(e.html).toContain('Uma foto movida para uma pasta sem acesso público também aparece aqui: para o Google, as duas somem igual (#269). Se foi engano, quem enviou pode reenviar; arquivos apagados vão para a lixeira de quem é dono do arquivo.');
    const l = linhas();
    expect(l.length).toBe(1);
    expect(l[0]).toMatchObject({ slug: 'festa', foto_id: idFoto(1), nome: 'um.jpg', autor: 'Luca F. Chala', capitulo: '' });
    // Não repete: a releitura seguinte não encontra nada novo.
    await relê();
    await relê();
    expect(doDono().length).toBe(1);
    expect(linhas().length).toBe(1);
  });

  it('na lixeira também conta como apagada', async () => {
    await abre();
    destino[idFoto(2)] = 'lixeira';
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(2));
    await relê();
    expect(linhas().map(l => l.foto_id)).toEqual([idFoto(2)]);
  });

  it('a foto que some, volta e some de novo não é avisada duas vezes (linha já existe)', async () => {
    await abre();
    const f = arvore[RAIZ].find(x => x.id === idFoto(1));
    arvore[RAIZ] = arvore[RAIZ].filter(x => x !== f);
    await relê();
    arvore[RAIZ].push(f);
    await relê();
    arvore[RAIZ] = arvore[RAIZ].filter(x => x !== f);
    await relê();
    expect(doDono().length).toBe(1);
  });

  it('exatamente o máximo: confere uma a uma e lista todas num único e-mail', async () => {
    const n = SUMIRAM_CONFERIR_MAX;
    const muitas = Array.from({ length: n }, (_, i) => arq(idFoto(100 + i), `m${i}.jpg`));
    arvore[RAIZ] = [...arvore[RAIZ], ...muitas];
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => !muitas.includes(f));
    await relê();
    expect(consultas.length).toBe(n);
    expect(linhas().length).toBe(n);
    expect(doDono().length).toBe(1);
  });

  it('sem Resend configurado: registra a linha e não quebra a página', async () => {
    delete env.RESEND_API_KEY;
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    const r = await relê();
    expect(r.status).toBe(200);
    expect(emails).toEqual([]);
    expect(linhas().length).toBe(1);
  });

  it('sem D1 não avisa (não há foto anterior) e a página abre', async () => {
    delete env.CONSENT_DB;
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    const r = await relê();
    expect(r.status).toBe(200);
    expect(emails).toEqual([]);
  });
});

describe('orçamento de subrequisições', () => {
  // `ch` = páginas que a listagem gastou: a folga é o que sobrou do teto.
  it.each([
    ['nenhuma folga', 0, 0],
    ['folga menor que a reserva: entra na fila', 3, 1],
  ])('%s: não confere e registra a degradação', async (_, sobra, naFila) => {
    await detectaSumidas(env, { evento: EVENTO, capitulo: '', maxChamadas: 30 },
      /** @type {any} */ ({ v: 2, em: '2026-11-05T11:00:00.000Z', secoes: [{ nome: '', fotos: [[idFoto(1), 1, 1, 'um.jpg']] }] }),
      /** @type {any} */ ({ v: 2, em: '2026-11-05T12:00:00.000Z', ch: 30 - sobra, secoes: [] }));
    expect(consultas).toEqual([]);
    expect(emails).toEqual([]);
    expect(degradedHealth().some(d => d.label === 'fotos sumidas sem conferência')).toBe(true);
    expect(d1.sqlite.prepare('SELECT foto_id FROM galeria_sumidas_pendentes').all().length).toBe(naFila);
  });

  it('releitura com 10 sumidas de 2 autores: Drive + consultas + e-mails cabem no teto da listagem, e o D1 em poucas operações', async () => {
    const c = d1Contado();
    d1 = c.db;
    env.CONSENT_DB = d1;
    const lixo = Array.from({ length: 5 }, (_, i) => arq(idFoto(300 + i), `r${i}.jpg`));
    const lixoMag = Array.from({ length: 5 }, (_, i) => arq(idFoto(400 + i), `g${i}.jpg`));
    arvore[RAIZ] = [...arvore[RAIZ], ...lixo];
    arvore[MAG] = [...arvore[MAG], ...lixoMag];
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => !lixo.includes(f));
    arvore[MAG] = arvore[MAG].filter(f => !lixoMag.includes(f));
    const antesD1 = c.n();
    const chamadasAntes = fetch.mock.calls.length;
    await relê();
    const fetches = fetch.mock.calls.length - chamadasAntes;
    expect(consultas.length).toBe(10);
    expect(doDono().length).toBe(1);
    expect(doAutor().length).toBe(1);
    expect(fetches).toBeLessThanOrEqual(GALERIA_MAX_CHAMADAS + 2); // teto da listagem + e-mails (já dentro da folga reservada)
    expect(c.n() - antesD1).toBeLessThanOrEqual(5);
  });
});

describe('teto do dia', () => {
  it('passou do teto: o aviso ao dono é pulado e registrado; a linha fica no painel', async () => {
    await abre();
    let tirada = 0;
    // Cada rodada apaga uma foto nova (id diferente) para gerar um aviso por rodada.
    const extras = Array.from({ length: SUMIRAM_AVISO_DIA + 2 }, (_, i) => arq(idFoto(200 + i), `x${i}.jpg`));
    arvore[RAIZ] = [...arvore[RAIZ], ...extras];
    await relê();
    for (const f of extras) {
      arvore[RAIZ] = arvore[RAIZ].filter(x => x !== f);
      await relê();
      tirada++;
    }
    expect(tirada).toBe(SUMIRAM_AVISO_DIA + 2);
    expect(doDono().length).toBe(SUMIRAM_AVISO_DIA);
    expect(linhas().length).toBe(SUMIRAM_AVISO_DIA + 2);
    const aviso = degradedHealth().find(d => d.label === 'aviso de fotos sumidas pulado');
    expect(aviso).toBeTruthy();
  });
});

describe('cópia ao autor', () => {
  it('só com as fotos DELE, e o dono recebe o resumo completo sem o e-mail do autor', async () => {
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    arvore[MAG] = arvore[MAG].filter(f => f.id !== idFoto(10));
    await relê();
    expect(doDono().length).toBe(1);
    expect(doDono()[0].html).toContain('um.jpg');
    expect(doDono()[0].html).toContain('m1.jpg');
    expect(doDono()[0].html).not.toContain(EMAIL_AUTOR);
    expect(doAutor().length).toBe(1);
    expect(doAutor()[0].html).toContain('m1.jpg');
    expect(doAutor()[0].html).not.toContain('um.jpg');
    expect(doAutor()[0].subject).toContain('Uma foto sua sumiu');
    expect(doAutor()[0].html).not.toContain('dono@example.com');
  });

  it('foto de autor sem e-mail nos créditos: ninguém além do dono recebe', async () => {
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect(emails.length).toBe(1);
  });

  it('falha do Resend na cópia ao autor não derruba a página nem as linhas', async () => {
    await abre();
    const anterior = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
      const u = new URL(typeof input === 'string' ? input : input.url);
      if (u.host === 'api.resend.com' && JSON.parse(init.body).to.includes(EMAIL_AUTOR)) return new Response('{}', { status: 422 });
      return anterior(input, init);
    }));
    arvore[MAG] = arvore[MAG].filter(f => f.id !== idFoto(10));
    const r = await relê();
    expect(r.status).toBe(200);
    expect(linhas().length).toBe(1);
    expect(doDono().length).toBe(1);
  });
});

describe('painel e retenção', () => {
  it('lista só para o dono, da mais nova para a mais antiga, e diz a retenção', async () => {
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    arvore[MAG] = arvore[MAG].filter(f => f.id !== idFoto(10));
    await relê();
    expect((await painel('festa', { dono: false })).status).toBe(401);
    const r = await painel();
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.retencaoDias).toBe(SUMIRAM_RETENCAO_DIAS);
    expect(j.fotos.map(f => f.nome)).toEqual(['m1.jpg', 'um.jpg']);
    expect(j.fotos[0]).toMatchObject({ autor: 'Mag', secao: '' });
    expect(JSON.stringify(j)).not.toContain(EMAIL_AUTOR);
    expect((await painel('nao-existe')).status).toBe(404);
  });

  it('linhas com mais de 30 dias são apagadas na leitura do painel', async () => {
    const velha = new Date(Date.now() - (SUMIRAM_RETENCAO_DIAS + 1) * DIA).toISOString();
    const nova = new Date(Date.now() - (SUMIRAM_RETENCAO_DIAS - 1) * DIA).toISOString();
    const ins = d1.sqlite.prepare('INSERT INTO galeria_apagadas (slug, foto_id, nome, autor, capitulo, secao, captura, sumiu_em) VALUES (?,?,?,?,?,?,?,?)');
    ins.run('festa', 'VELHA_000000001', 'velha.jpg', 'A', '', '', '', velha);
    ins.run('festa', 'NOVA_0000000001', 'nova.jpg', 'A', '', '', '', nova);
    const j = await (await painel()).json();
    expect(j.fotos.map(f => f.nome)).toEqual(['nova.jpg']);
    expect(linhas().map(l => l.nome)).toEqual(['nova.jpg']);
  });

  it('a detecção também poda: foto antiga que sumiu de novo depois de 30 dias é avisada de novo', async () => {
    await abre();
    const velha = new Date(Date.now() - (SUMIRAM_RETENCAO_DIAS + 1) * DIA).toISOString();
    d1.sqlite.prepare('INSERT INTO galeria_apagadas (slug, foto_id, nome, autor, capitulo, secao, captura, sumiu_em) VALUES (?,?,?,?,?,?,?,?)')
      .run('festa', idFoto(1), 'um.jpg', 'Luca F. Chala', '', '', '', velha);
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect(doDono().length).toBe(1);
    expect(linhas().length).toBe(1);
    expect(linhas()[0].sumiu_em > velha).toBe(true);
  });

  it('apagar o projeto apaga as linhas dele (e só as dele)', async () => {
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    d1.sqlite.prepare('INSERT INTO galeria_apagadas (slug, foto_id, nome, autor, capitulo, secao, captura, sumiu_em) VALUES (?,?,?,?,?,?,?,?)')
      .run('outro', 'OUTRA_000000001', 'o.jpg', 'A', '', '', '', new Date().toISOString());
    const res = await worker.fetch(new Request(`${SITE}/api/events/1`, { method: 'DELETE', headers: { Cookie: `__Host-session=${TOKEN}` } }), env, { waitUntil() {} });
    expect(res.status).toBe(200);
    expect(linhas().map(l => l.slug)).toEqual(['outro']);
  });
});

describe('capítulo', () => {
  it('o e-mail e a linha dizem de qual capítulo a foto sumiu', async () => {
    const CAP = 'CAPA_PASTA_0001';
    await saveEvents(env, [{ ...EVENTO, galeriaCapitulos: true, driveUrl: `https://drive.google.com/drive/folders/${RAIZ}` }]);
    arvore[RAIZ] = [pasta(CAP, 'Cerimonia')];
    arvore[CAP] = [arq(idFoto(1), 'um.jpg'), arq(idFoto(2), 'dois.jpg')];
    const abreCap = async () => { limpaCacheDrive(); const ctx = ctxColetor(); const r = await worker.fetch(new Request(SITE + '/galeria/festa/cerimonia', { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, ctx); await r.text(); await ctx.drena(); return r; };
    await abreCap();
    arvore[CAP] = arvore[CAP].filter(f => f.id !== idFoto(1));
    avanca(11 * MIN);
    await abreCap();
    expect(linhas().map(l => [l.foto_id, l.capitulo])).toEqual([[idFoto(1), 'Cerimonia']]);
    expect(doDono()[0].html).toContain('Cerimonia');
  });
});

// ---------------------------------------------------------------------------
// v5.2.6: a fila de conferência. Antes, mais que SUMIRAM_CONFERIR_MAX sumidas
// numa passada = nenhuma conferida, e a foto durável avançava: nunca mais.
// ---------------------------------------------------------------------------
const fila = () => d1.sqlite.prepare('SELECT foto_id, tentativas, proxima FROM galeria_sumidas_pendentes ORDER BY foto_id').all();
const cron = async () => { const n = await retomaSumidas(env, await getEvents(env)); return n; };
const somem = async (n, base = 100) => {
  const muitas = Array.from({ length: n }, (_, i) => arq(idFoto(base + i), `m${base + i}.jpg`));
  arvore[RAIZ] = [...arvore[RAIZ], ...muitas];
  await abre();
  arvore[RAIZ] = arvore[RAIZ].filter(f => !muitas.includes(f));
  return muitas;
};
const fotoR2 = id => [`w/${id}/480.webp`, `w/${id}/960.webp`, `w/${id}/480.jpg`];

describe('fila de conferência (v5.2.6)', () => {
  it('mais que o máximo: confere um lote, guarda o resto e o cron termina sem a pasta mudar', async () => {
    const muitas = await somem(SUMIRAM_CONFERIR_MAX + 3);
    await relê();
    // Um lote conferido, o resto guardado (antes: nenhuma consulta, nada guardado).
    expect(consultas.length).toBe(SUMIRAM_CONFERIR_MAX);
    expect(linhas().length).toBe(SUMIRAM_CONFERIR_MAX);
    expect(fila().length).toBe(3);
    expect(doDono().length).toBe(1);
    expect(doDono()[0].subject).toContain(`${SUMIRAM_CONFERIR_MAX + 3} fotos sumiram`);
    // A pasta não mudou mais: só o cron anda a fila.
    await relê();
    expect(consultas.length).toBe(SUMIRAM_CONFERIR_MAX);
    expect(await cron()).toBe(3);
    expect(consultas.length).toBe(SUMIRAM_CONFERIR_MAX + 3);
    expect(linhas().map(l => l.foto_id).sort()).toEqual(muitas.map(m => m.id).sort());
    expect(fila()).toEqual([]);
    // O aviso do cron traz só as 3 confirmadas agora.
    expect(doDono().length).toBe(2);
    expect(doDono()[1].subject).toContain('3 fotos sumiram');
    // Fila vazia: nada mais a fazer (e nenhuma consulta nova).
    expect(await cron()).toBe(0);
    expect(consultas.length).toBe(SUMIRAM_CONFERIR_MAX + 3);
  });

  it('o cron do Worker (scheduled) anda a fila', async () => {
    await somem(SUMIRAM_CONFERIR_MAX + 2);
    await relê();
    expect(fila().length).toBe(2);
    const ctx = ctxColetor();
    await worker.scheduled({ scheduledTime: Date.now(), cron: '*/5 * * * *' }, env, ctx);
    await ctx.drena();
    expect(fila()).toEqual([]);
    expect(linhas().length).toBe(SUMIRAM_CONFERIR_MAX + 2);
  });

  it('indefinida (o Drive não respondeu): continua na fila e é tentada de novo, com intervalo', async () => {
    await abre();
    destino[idFoto(1)] = 'erro';
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect(linhas()).toEqual([]);
    expect(fila().map(f => [f.foto_id, f.tentativas])).toEqual([[idFoto(1), 1]]);
    // Antes do intervalo o cron nem consulta.
    const n = consultas.length;
    await cron();
    expect(consultas.length).toBe(n);
    // O Drive voltou: passado o intervalo, a foto é conferida e confirmada.
    destino[idFoto(1)] = 'apagada';
    avanca((SUMIRAM_RETENTA_MIN + 1) * MIN);
    expect(await cron()).toBe(1);
    expect(linhas().map(l => l.foto_id)).toEqual([idFoto(1)]);
    expect(fila()).toEqual([]);
  });

  it('indefinida para sempre: desiste depois de SUMIRAM_TENTATIVAS_MAX e registra no healthz', async () => {
    await abre();
    destino[idFoto(1)] = 'erro';
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    for (let i = 1; i < SUMIRAM_TENTATIVAS_MAX; i++) {
      expect(fila().length, `tentativa ${i}`).toBe(1);
      avanca((SUMIRAM_RETENTA_MIN + 1) * MIN);
      await cron();
    }
    expect(fila()).toEqual([]);
    expect(linhas()).toEqual([]);
    expect(degradedHealth().some(d => d.label === 'fotos sumidas sem conferência')).toBe(true);
  });

  it('movida: tira só as miniaturas (w/) do R2; o original (o/) e as outras fotos ficam', async () => {
    const r2 = r2Falso({
      ...Object.fromEntries(fotoR2(idFoto(1)).map(k => [k, 'x'])), [`o/${idFoto(1)}`]: 'original',
      ...Object.fromEntries(fotoR2(idFoto(2)).map(k => [k, 'y'])),
    });
    env.FOTOS_R2 = r2;
    await abre();
    destino[idFoto(1)] = 'movida';
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect([...r2.objetos.keys()].filter(k => k.startsWith(`w/${idFoto(1)}/`))).toEqual([]);
    expect(r2.objetos.has(`o/${idFoto(1)}`)).toBe(true);
    expect([...r2.objetos.keys()].filter(k => k.startsWith(`w/${idFoto(2)}/`)).length).toBe(3);
    expect(linhas()).toEqual([]); // movida: sem aviso
    expect(fila()).toEqual([]);
  });

  it('apagada: as miniaturas saem do R2 e a foto deixa de sair pelo endereço já compartilhado', async () => {
    const r2 = r2Falso(Object.fromEntries(fotoR2(idFoto(1)).map(k => [k, 'x'])));
    env.FOTOS_R2 = r2;
    await abre();
    const assina = await assinadorDeFotos('s'.repeat(48), 'festa', [idFoto(1)]);
    const url = `/f/${idFoto(1)}/480?k=${assina(idFoto(1))}`;
    const pede = async () => (await worker.fetch(new Request(SITE + url, { headers: { 'CF-Connecting-IP': '203.0.113.9' } }), env, { waitUntil() {} })).status;
    expect(await pede()).toBe(200); // ainda na lista: sai do R2
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect([...r2.objetos.keys()].filter(k => k.startsWith('w/'))).toEqual([]);
    expect(await pede()).toBe(404);
  });

  it('o R2 recusou apagar: a foto fica na fila e a passada seguinte tenta de novo', async () => {
    const r2 = r2Falso(Object.fromEntries(fotoR2(idFoto(1)).map(k => [k, 'x'])));
    const lista = r2.list;
    r2.list = async () => { throw new Error('R2 fora'); };
    env.FOTOS_R2 = r2;
    await abre();
    arvore[RAIZ] = arvore[RAIZ].filter(f => f.id !== idFoto(1));
    await relê();
    expect(linhas()).toEqual([]);
    expect(fila().map(f => f.foto_id)).toEqual([idFoto(1)]);
    r2.list = lista;
    avanca((SUMIRAM_RETENTA_MIN + 1) * MIN);
    await cron();
    expect(fila()).toEqual([]);
    expect(linhas().map(l => l.foto_id)).toEqual([idFoto(1)]);
    expect([...r2.objetos.keys()].filter(k => k.startsWith('w/'))).toEqual([]);
  });

  it('projeto apagado: o cron descarta a fila dele; apagar o projeto também a limpa', async () => {
    await somem(SUMIRAM_CONFERIR_MAX + 2);
    await relê();
    expect(fila().length).toBe(2);
    expect(await retomaSumidas(env, [])).toBe(0);
    expect(fila()).toEqual([]);
    // Apagar o projeto limpa na hora, sem esperar o cron.
    d1.sqlite.prepare("INSERT INTO galeria_sumidas_pendentes (slug, foto_id, nome, autor, capitulo, secao, captura, rk, de, ate, desde) VALUES ('festa', 'FOTO_X_0000001', '', '', '', '', '', '', '', '', '')").run();
    await apagaApagadasDoProjeto(env, 'festa');
    expect(fila()).toEqual([]);
  });
});
