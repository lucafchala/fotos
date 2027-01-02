// Defeitos do painel que erravam calados (revisão do fonte do painel).
import { describe, it, expect, vi } from 'vitest';
import { painel, assenta } from './helpers/painel-dom.js';
import { dashboardHTML } from '../src/ui/dashboard.js';
import { PAINEL_JS } from '../src/ui/painel-js.js';
import { handleCreateEvent, handleUpdateEvent, handleBulkAccessType, handleBulkCategory } from '../src/rota-projetos.js';

const PASTA = 'https://drive.google.com/drive/folders/AAAAAAAAAAAAAAAAAAAA';
const ev = (/** @type {Record<string, any>} */ o = {}) => ({ id: 'e1', slug: 'um', title: 'Um', driveUrl: PASTA, photos: [], accessType: 'public', visible: true, status: 'entregue', ...o });
const TOKEN = 'a'.repeat(64);
/** As rotas de verdade sobre um KV em memória; `api` serve o painel de mentira. */
function mundo(/** @type {any[]} */ eventos) {
  const m = new Map([['events', JSON.stringify(eventos)], ['categories', '["A"]'], ['admin_session:' + TOKEN, JSON.stringify({ createdAt: Date.now() })]]);
  const env = /** @type {any} */ ({ FOTOS: {
    async get(/** @type {string} */ k, /** @type {any} */ t) { const v = m.get(k); return v === undefined ? null : (t === 'json' || t?.type === 'json') ? JSON.parse(v) : v; },
    async put(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); },
    async delete(/** @type {string} */ k) { m.delete(k); },
    async list() { return { keys: [], list_complete: true }; },
  } });
  const api = async (/** @type {string} */ metodo, /** @type {string} */ url, /** @type {any} */ corpo) => {
    const req = new Request('https://fotos.test' + url, { method: metodo, headers: { Cookie: '__Host-session=' + TOKEN, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
    let r;
    if (url === '/api/events' && metodo === 'POST') r = await handleCreateEvent(req, env);
    else if (url === '/api/events/bulk-access') r = await handleBulkAccessType(req, env);
    else if (url === '/api/events/bulk-category') r = await handleBulkCategory(req, env);
    else if (url.startsWith('/api/events/') && metodo === 'PUT') r = await handleUpdateEvent(req, env, url);
    else return [200, url.includes('removal') ? [] : {}];
    return [r.status, await r.json()];
  };
  return { api, ler: () => JSON.parse(/** @type {string} */ (m.get('events'))) };
}
/** O corpo do último envio com esse método. */
const enviado = (/** @type {any} */ p, /** @type {string} */ metodo) => p.pedidos.filter((/** @type {any} */ x) => x.metodo === metodo).at(-1)?.corpo;

describe('duplicar um projeto', () => {
  const FOTO = 'F'.repeat(28);
  const origem = ev({ controleSenha: 'hash', fotosOcultas: [FOTO], destaqueMaximo: true, buscaRosto: true, buscaTexto: true, lancarEm: '2027-06-01T12:00:00.000Z', lancarContagem: true });
  async function duplica(/** @type {string} */ pasta = '') {
    const p = painel([origem], () => [200, {}], ['duplicateEvent', 'submitForm']);
    p.g.duplicateEvent('e1');
    const tela = { aviso: p.aviso(), senha: p.el('f-ctl-senha').getAttribute('placeholder'), tirar: !p.el('f-ctl-senha-tirar').hidden };
    p.el('f-slug').value = 'copia';
    if (pasta) p.el('f-drive').value = pasta;
    await p.g.submitForm();
    return { corpo: enviado(p, 'POST'), ...tela };
  }

  it('a cópia nasce oculta, com as fotos ocultas, sem senha "definida" e sem o que custa ou lança sozinho', async () => {
    const r = await duplica();
    expect(r.corpo).toMatchObject({ visible: false, fotosOcultas: [FOTO], buscaRosto: false, buscaTexto: false, buscaLeituras: [], destaqueMaximo: false, lancarEm: '', lancarContagem: false });
    expect(r.senha).toBe('nenhuma');
    expect(r.tirar).toBe(false);
    expect(r.aviso).toContain('nasce oculta');
  });

  it('o mesmo link com "?usp=sharing" é a mesma pasta; outra pasta não leva as ocultas', async () => {
    expect((await duplica(PASTA + '?usp=sharing')).corpo.fotosOcultas).toEqual([FOTO]);
    expect((await duplica(PASTA.replace(/A/g, 'B'))).corpo).not.toHaveProperty('fotosOcultas');
  });
});

describe('salvar um painel aberto há tempo', () => {
  const inicial = ev({ comingSoon: true, visible: false, updatedAt: '2026-01-01T00:00:00.000Z' });

  it('responde 409, não desfaz o que outro aparelho fez e não perde o digitado', async () => {
    const w = mundo([inicial]);
    const p = painel(w.ler(), w.api, ['openForm', 'submitForm']);
    p.g.openForm('e1');
    await w.api('PUT', '/api/events/e1', { comingSoon: false, visible: true });
    p.el('f-long').value = 'nova descrição';
    await p.g.submitForm();
    expect(w.ler()[0]).toMatchObject({ comingSoon: false, visible: true });
    expect(p.aviso()).toContain('recarregue a página');
    expect(p.el('f-long').value).toBe('nova descrição');
    expect(p.el('overlay').classList.contains('open')).toBe(true);
  });

  it('pedido sem updatedAt continua como era', async () => {
    const w = mundo([inicial]);
    expect((await w.api('PUT', '/api/events/e1', { title: 'Outro' }))[0]).toBe(200);
  });

  it('o que o próprio painel mudou (salvar, destacar, lote) não vira 409', async () => {
    const w = mundo([ev()]);
    const p = painel(w.ler(), w.api, ['openForm', 'submitForm', 'togglePin', 'applyMassCategory', 'selectedIds', 'confirmDialog']);
    const salva = async (/** @type {string} */ titulo) => {
      p.g.openForm('e1');
      p.el('f-title').value = titulo;
      await p.g.submitForm();
      expect(w.ler()[0].title).toBe(titulo);
    };
    await salva('Um 1');
    await p.g.togglePin('e1');
    await salva('Um 2');
    p.g.confirmDialog = async () => true;
    p.g.selectedIds.add('e1');
    p.el('mass-cat').value = 'A';
    await p.g.applyMassCategory();
    await salva('Um 3');
  });

  it('a mudança em lote não esconde o que outro aparelho fez antes dela', async () => {
    const w = mundo([inicial]);
    const p = painel(w.ler(), w.api, ['openForm', 'submitForm', 'applyMassCategory', 'selectedIds', 'confirmDialog']);
    await w.api('PUT', '/api/events/e1', { comingSoon: false });
    p.g.confirmDialog = async () => true;
    p.g.selectedIds.add('e1');
    p.el('mass-cat').value = 'A';
    await p.g.applyMassCategory();
    p.g.openForm('e1');
    await p.g.submitForm();
    expect(w.ler()[0].comingSoon).toBe(false);
  });
});

describe('tipo de acesso em massa', () => {
  it('não tira ninguém de "Só aprovados" e diz quantos pulou', async () => {
    const w = mundo([ev({ accessType: 'aprovacao', albumPai: 'entre-nos' }), ev({ id: 'e2', slug: 'dois', accessType: 'private' })]);
    const p = painel(w.ler(), w.api, ['applyMassAccess', 'selectedIds', 'confirmDialog']);
    p.g.confirmDialog = async () => true;
    p.g.selectedIds.add('e1');
    p.g.selectedIds.add('e2');
    p.el('mass-access').value = 'public';
    await p.g.applyMassAccess();
    expect(w.ler().map((/** @type {any} */ e) => e.accessType)).toEqual(['aprovacao', 'public']);
    expect(p.g.events.map((/** @type {any} */ e) => e.accessType)).toEqual(['aprovacao', 'public']);
    expect(p.aviso()).toContain('1 é "Só aprovados" e ficou como estava');
  });
});

describe('link do Drive colado', () => {
  it('sem "https://" é completado', async () => {
    const w = mundo([ev()]);
    expect((await w.api('PUT', '/api/events/e1', { driveUrl: ' drive.google.com/drive/folders/NOVA_PASTA_00001' }))[0]).toBe(200);
    expect(w.ler()[0].driveUrl).toBe('https://drive.google.com/drive/folders/NOVA_PASTA_00001');
  });

  it('o que viraria vazio é recusado, ao editar e ao criar, sem apagar o do projeto', async () => {
    const w = mundo([ev()]);
    for (const driveUrl of ['drive.google/x', 'www.exemplo.com/pasta', 'javascript:alert(1)']) {
      expect((await w.api('PUT', '/api/events/e1', { driveUrl }))[0], driveUrl).toBe(400);
      expect((await w.api('POST', '/api/events', { slug: 'novo', title: 'Novo', driveUrl }))[0], driveUrl).toBe(400);
    }
    expect(w.ler()).toHaveLength(1);
    expect(w.ler()[0].driveUrl).toBe(PASTA);
  });
});

describe('o que o painel afirma é o que o site faz', () => {
  it('desligar a busca não apaga o índice; desfazer saída não o refaz', () => {
    const tela = dashboardHTML(/** @type {any} */ ([]), [], 'n') + PAINEL_JS.texto;
    expect(tela).not.toMatch(/apaga o índice|72 horas|refizer o índice/);
    expect(tela).toContain('nada é apagado sozinho');
  });

  it('a confirmação do restauro diz que um projeto existente pode ser substituído', async () => {
    const p = painel([], () => [200, []], ['restoreBackup', 'confirmDialog']);
    let dito = '';
    p.g.confirmDialog = async (/** @type {any} */ o) => { dito = o.message; return false; };
    p.el('restore-file').files = [{ text: async () => JSON.stringify({ events: [] }) }];
    await p.g.restoreBackup();
    expect(dito).toContain('substituído se o do arquivo for mais recente');
  });
});

describe('o que o servidor recusa não some com aviso de sucesso', () => {
  it('chave Pix com CPF e lançamento longe demais são ditos', async () => {
    const w = mundo([ev({ galeriaAbertura: 'oi', pixChave: 'chave@exemplo.com' })]);
    const p = painel(w.ler(), w.api, ['openForm', 'submitForm']);
    p.g.openForm('e1');
    p.el('f-pix-chave').value = '123.456.789-09';
    p.el('f-lancar-em').value = '2035-01-01T10:00';
    await p.g.submitForm();
    expect(p.aviso()).toContain('chave Pix não foi aceita');
    expect(p.aviso()).toContain('longe demais');
  });

  it('salvar sem nada recusado segue com o aviso de sempre', async () => {
    const w = mundo([ev({ galeriaAbertura: 'oi', pixChave: 'chave@exemplo.com' })]);
    const p = painel(w.ler(), w.api, ['openForm', 'submitForm']);
    p.g.openForm('e1');
    await p.g.submitForm();
    expect(p.aviso()).toContain('Projeto atualizado!');
  });
});

describe('envio do formulário', () => {
  /** API que só responde quando o teste manda. */
  function segura() {
    /** @type {Function[]} */
    const soltar = [];
    const api = (/** @type {string} */ m, /** @type {string} */ url, /** @type {any} */ corpo) => m === 'GET' ? [200, url.includes('removal') ? [] : {}]
      : new Promise(r => soltar.push(() => r([200, { ...ev(), ...corpo, id: url.split('/')[3] || 'n1' }])));
    return { api, solta: () => soltar.forEach(f => f()) };
  }

  it('dois Ctrl+Enter mandam um pedido só', async () => {
    const s = segura();
    const p = painel([], s.api, ['openForm', 'submitForm']);
    p.g.openForm();
    p.el('f-slug').value = 'novo';
    p.el('f-title').value = 'Novo';
    p.el('f-drive').value = PASTA;
    const envios = [p.g.submitForm(), p.g.submitForm()];
    await assenta();
    s.solta();
    await Promise.all(envios);
    expect(p.pedidos.filter(x => x.metodo === 'POST')).toHaveLength(1);
    expect(p.g.events).toHaveLength(1);
  });

  it('abrir outro projeto durante o envio não o troca nem o fecha', async () => {
    const s = segura();
    const p = painel([ev(), ev({ id: 'e2', slug: 'dois', title: 'Dois' })], s.api, ['openForm', 'submitForm', 'closeForm']);
    p.g.openForm('e1');
    p.el('f-title').value = 'Um editado';
    const envio = p.g.submitForm();
    await assenta();
    await p.g.closeForm(true);
    p.g.openForm('e2');
    p.el('f-long').value = 'texto do dois';
    s.solta();
    await envio;
    expect(p.g.events.map((/** @type {any} */ e) => e.id + ':' + e.title)).toEqual(['e1:Um editado', 'e2:Dois']);
    expect(p.el('overlay').classList.contains('open')).toBe(true);
  });
});

describe('alterações não salvas', () => {
  const comLista = () => ev({ controleEmail: true, controleSenha: 'hash' });
  const api = (/** @type {string} */ m, /** @type {string} */ url) => [200, url.includes('controle/lista') ? { texto: 'a@exemplo.com', total: 1 } : []];
  const abre = () => painel([comLista()], api, ['openForm', 'isFormDirty', 'stashDraft', 'restoreDraft']);

  it('a lista de e-mails que chega depois não suja o formulário', async () => {
    const p = abre();
    p.g.openForm('e1');
    await assenta();
    expect(p.el('f-ctl-emails').value).toBe('a@exemplo.com');
    expect(p.g.isFormDirty()).toBe(false);
  });

  it('a lista recuperada do rascunho não é trocada pela salva', async () => {
    const p = abre();
    p.g.openForm('e1');
    await assenta();
    p.el('f-ctl-emails').value = 'a@exemplo.com\nnovo@exemplo.com';
    expect(p.g.stashDraft()).toBe(true);
    p.el('overlay').classList.remove('open');
    p.g.restoreDraft();
    await assenta();
    expect(p.el('f-ctl-emails').value).toBe('a@exemplo.com\nnovo@exemplo.com');
    expect(p.g.isFormDirty()).toBe(true);
  });

  it('o rascunho volta já na abertura do painel, com as capas', async () => {
    // restoreDraft() roda antes de o resto do script acabar: uma `let` declarada depois dele, e
    // usada no caminho, derruba a recuperação em silêncio (só um console.error).
    const guardado = new Map();
    const troca = { sessionStorage: { getItem: (/** @type {string} */ k) => guardado.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => guardado.set(k, v), removeItem: (/** @type {string} */ k) => guardado.delete(k) } };
    const capas = ['https://lh3.googleusercontent.com/d/CAPA_1', 'https://lh3.googleusercontent.com/d/CAPA_2'];
    const antes = painel([ev({ photos: capas })], api, ['openForm', 'stashDraft'], troca);
    antes.g.openForm('e1');
    await assenta();
    antes.el('f-title').value = 'Mudei o título';
    expect(antes.g.stashDraft()).toBe(true);
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {});
    const depois = painel([ev({ photos: capas })], api, ['photoList'], troca);
    expect(erros.mock.calls).toEqual([]);
    expect(depois.aviso()).toContain('Recuperei');
    expect([depois.el('f-title').value, depois.g.photoList]).toEqual(['Mudei o título', capas]);
    erros.mockRestore();
  });

  it('senha digitada ou "Tirar a senha" contam, sem ir para o rascunho', async () => {
    for (const [campo, chave, v] of [['f-ctl-senha', 'value', 'segredo123'], ['f-ctl-senha-remover', 'checked', true], ['f-previa-remover', 'checked', true], ['f-editora-senha', 'value', 'segredo123']]) {
      const p = abre();
      p.g.openForm('e1');
      await assenta();
      /** @type {any} */ (p.el(String(campo)))[String(chave)] = v;
      expect(p.g.isFormDirty(), String(campo)).toBe(true);
      expect(p.g.stashDraft()).toBe(false);
    }
  });

  it('tirar uma capa tira a descrição dela', async () => {
    const p = painel([ev({ photos: ['https://lh3.googleusercontent.com/d/A', 'https://lh3.googleusercontent.com/d/B'], photoAlts: ['alt A', 'alt B'] })], () => [200, {}], ['openForm', 'removePhotoInput']);
    p.g.openForm('e1');
    p.g.removePhotoInput(0);
    expect(p.el('f-photo-alts').value).toBe('alt B');
  });
});

describe('achados menores', () => {
  const api = () => /** @type {[number, any]} */ ([200, []]);

  it('restauro com ignorados não recarrega sozinho: o relatório espera', async () => {
    for (const skipped of [0, 2]) {
      const p = painel([], (m, url) => [200, url === '/api/backup/restore' ? { added: 1, updated: 0, skipped } : []], ['restoreBackup', 'confirmDialog']);
      /** @type {string[]} */
      const ditos = [];
      p.g.confirmDialog = async (/** @type {any} */ o) => { ditos.push(o.message); return o.confirmLabel === 'Restaurar'; };
      p.el('restore-file').files = [{ text: async () => JSON.stringify({ events: [] }) }];
      await p.g.restoreBackup();
      expect(p.relogio.some(t => t.ms === 1800)).toBe(!skipped);
      if (skipped) expect(ditos[1]).toContain('2 ignorados');
      expect(p.location.recargas).toBe(0);
    }
  });

  it('CSV de consentimentos com sessão vencida leva ao login', async () => {
    const p = painel([], (m, url) => url.includes('consent') ? [401, { error: 'Não autorizado.' }] : [200, []], ['exportConsentCSV']);
    p.location.href = '/dashboard#ajustes';
    await p.g.exportConsentCSV();
    expect(p.location.href).toBe('/dashboard');
    expect(p.aviso()).toBe('');
  });

  it('resolver um pedido pede confirmação antes de mandar o e-mail', async () => {
    const p = painel([], api, ['resolveRequest', 'confirmDialog']);
    let dito = '';
    p.g.confirmDialog = async (/** @type {any} */ o) => { dito = o.message; return false; };
    await p.g.resolveRequest('r1', { disabled: false });
    expect(dito).toContain('e-mail');
    expect(p.pedidos.filter(x => x.metodo === 'PUT')).toHaveLength(0);
  });

  it('a pessoa ficou sem resposta: o aviso diz por quê (o pedido não tem e-mail, ou ele não saiu)', async () => {
    for (const [pedido, frase] of /** @type {[any, string][]} */ ([
      [{ email: '', resolvedEmailStatus: null }, 'Foto removida da galeria. Falta responder à pessoa: o pedido não tem e-mail.'],
      [{ email: 'a@example.com', resolvedEmailStatus: 'error: fora' }, 'Foto removida da galeria. O e-mail de aviso não saiu: responda à pessoa por fora do site.'],
      [{ email: 'a@example.com', resolvedEmailStatus: 'sent' }, 'Foto removida da galeria. A pessoa foi avisada por e-mail.'],
    ])) {
      const p = painel([], (m, url) => (m === 'PUT' ? [200, { id: 'r1', resolved: true, desfecho: 'removida', ...pedido }] : [200, url.includes('removal') ? [] : {}]), ['resolveRequest', 'confirmDialog']);
      await p.g.resolveRequest('r1', { disabled: false }, 'removida');
      expect(p.aviso()).toBe(frase);
    }
  });

  it('pedido já resolvido noutra aba: diz o que ficou gravado, não o botão tocado', async () => {
    const p = painel([], (m, url) => (m === 'PUT' ? [200, { id: 'r1', resolved: true, desfecho: 'mantida_na_galeria', resolvedEmailStatus: 'sent' }] : [200, url.includes('removal') ? [] : {}]), ['resolveRequest', 'confirmDialog']);
    p.g.confirmDialog = async () => true;
    await p.g.resolveRequest('r1', { disabled: false }, 'removida');
    expect(p.aviso()).toBe('Este pedido já estava resolvido: foto mantida na galeria. Nada mudou agora.');
  });

  it('restauro que deixou pedidos para outra leva também não recarrega sozinho', async () => {
    const p = painel([], (m, url) => [200, url === '/api/backup/restore' ? { added: 1, updated: 0, skipped: 0, removalRequestsLeft: 3 } : []], ['restoreBackup', 'confirmDialog']);
    /** @type {string[]} */ const ditos = [];
    p.g.confirmDialog = async (/** @type {any} */ o) => { ditos.push(o.message); return o.confirmLabel === 'Restaurar'; };
    p.el('restore-file').files = [{ text: async () => JSON.stringify({ events: [] }) }];
    await p.g.restoreBackup();
    expect(ditos).toHaveLength(2);
    expect(p.relogio.some(t => t.ms === 1800)).toBe(false);
  });

  it('link sem "https://" é completado; o que não é endereço é recusado antes de enviar', async () => {
    const abre = () => { const p = painel([ev()], () => [200, ev()], ['openForm', 'submitForm']); p.g.openForm('e1'); return p; };
    const p = abre();
    await assenta();
    p.el('f-drive-ig').value = 'drive.google.com/drive/folders/BBB';
    p.el('f-purl').value = 'exemplo.com.br/x';
    await p.g.submitForm();
    expect(enviado(p, 'PUT')).toMatchObject({ driveUrlInstagram: 'https://drive.google.com/drive/folders/BBB', projectUrl: 'https://exemplo.com.br/x' });
    for (const id of ['f-drive-ig', 'f-drive-videos', 'f-purl']) {
      const q = abre();
      await assenta();
      q.el(id).value = 'pasta do instagram';
      await q.g.submitForm();
      expect(enviado(q, 'PUT'), id).toBeUndefined();
      expect(q.aviso(), id).toContain('não é um endereço válido');
    }
  });

  it('título, descrição e notas param onde o servidor corta', () => {
    const html = dashboardHTML(/** @type {any} */ ([]), [], 'n');
    for (const [id, n] of [['f-title', 200], ['f-long', 5000], ['f-notes', 5000]]) expect(html).toMatch(new RegExp(`id="${id}" maxlength="${n}"`));
  });

  it('o hash das senhas não vai ao navegador, nem no painel nem na resposta de salvar', async () => {
    const com = ev({ previaSenha: 'pbkdf2:p', editoraSenha: 'pbkdf2:e', controleSenha: 'pbkdf2:c' });
    expect(dashboardHTML(/** @type {any} */ ([com]), [], 'n')).not.toContain('pbkdf2:');
    const w = mundo([com]);
    const [, salvo] = await w.api('PUT', '/api/events/e1', { title: 'Outro' });
    expect(salvo).toMatchObject({ previaSenha: true, editoraSenha: true, controleSenha: true });
    const [, criado] = await w.api('POST', '/api/events', { slug: 'novo', title: 'Novo', driveUrl: PASTA, controleSenhaNova: 'segredo123' });
    expect(criado.controleSenha).toBe(true);
    expect(w.ler().map((/** @type {any} */ e) => e.controleSenha)).toEqual(['pbkdf2:c', expect.stringContaining(':')]);
  });
});

describe('respostas e medidas velhas', () => {
  it('o QR do capítulo anterior, chegando por último, não toma o lugar do escolhido', async () => {
    /** @type {Record<string, Function>} */
    const soltar = {};
    const resposta = (/** @type {string} */ cap) => ({ titulo: cap || 'indice', url: 'https://fotos.test/' + cap, destino: 'capitulo', capitulos: [{ slug: 'a', nome: 'A' }, { slug: 'b', nome: 'B' }] });
    const p = painel([ev()], (m, url) => {
      if (!url.startsWith('/api/qr')) return [200, []];
      const cap = new URL(url, 'https://x').searchParams.get('cap') || '';
      return cap ? new Promise(r => { soltar[cap] = () => r([200, resposta(cap)]); }) : [200, resposta('')];
    }, ['abreQr', 'modulo']);
    p.g.modulo = async () => {};
    /** @type {any} */ (p.window).fotosQr = { qrDoCartaz: async () => ({ tela: { setAttribute() {} }, svg: {} }) };
    await p.g.abreQr('e1');
    const janela = p.criados.find(e => e.innerHTML.includes('qr-sheet'));
    const sel = janela.querySelector('#qr-alvo');
    for (const cap of ['a', 'b']) { sel.value = cap; sel.ouvintes.change(); }
    await assenta();
    soltar.b();
    await assenta();
    soltar.a();
    await assenta();
    expect(janela.querySelector('#qr-url').textContent).toBe('https://fotos.test/b');
  });

  it('girar o celular redesenha também "Fotos baixadas" e a aba Galeria', () => {
    /** @type {any} */
    let observador;
    class Observador {
      constructor(/** @type {Function} */ fn) { this.fn = fn; this.vistos = /** @type {any[]} */ ([]); observador = this; }
      observe(/** @type {any} */ alvo) { this.vistos.push(alvo); }
    }
    const desenhos = ['renderGraficoAcessos', 'renderSemana', 'renderBaixadas', 'renderGaleria'];
    const p = painel([], () => [200, []], [...desenhos, 'serieDiaria'], { ResizeObserver: Observador });
    /** @type {string[]} */
    const feitos = [];
    for (const n of desenhos) p.g[n] = () => feitos.push(n);
    p.g.serieDiaria = {};
    for (const [id, nome] of [['grafico-baixadas', 'renderBaixadas'], ['grafico-galeria-aberturas', 'renderGaleria'], ['grafico-acessos', 'renderGraficoAcessos'], ['grafico-semana', 'renderSemana']]) {
      expect(observador.vistos.includes(p.el(id)), id).toBe(true);
      feitos.length = 0;
      observador.fn([{ target: p.el(id), contentRect: { width: 600 } }]);
      p.relogio.splice(0).forEach(t => t.fn());
      // Só o que mudou de largura: o escondido, de largura 0, não é desenhado estreito.
      expect(feitos).toEqual([nome]);
    }
  });
});
