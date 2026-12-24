import { env, runInDurableObject, runDurableObjectAlarm, evictDurableObject } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';

// Estes testes rodam dentro do WORKERD, com Durable Objects de verdade.
//
// A suíte `unit` cobre a aritmética destes mesmos objetos contra um dublê. O
// que ela NÃO consegue afirmar é justamente o motivo da migração: que o runtime
// serializa as chamadas de um objeto e por isso o incremento é atômico. Um
// dublê que nós escrevemos afirmando isso estaria afirmando sobre si mesmo.

// Nome novo por caso: o objeto PERSISTE entre testes do mesmo arquivo (é o
// ponto dele), então reaproveitar chave faz um teste enxergar o estado do
// anterior.
//
// `crypto.randomUUID`, e não `process.hrtime`: `process` não existe no workerd.
const chave = prefixo => `${prefixo}:${crypto.randomUUID()}`;

// UM objeto para todos os contadores — ver o comentário no topo de
// src/counters.js para por que não é um por chave (resposta curta: chamada de
// DO é subrequisição, 50 por invocação no gratuito, e o painel lê tudo).
const contador = () => env.COUNTER.get(env.COUNTER.idFromName('contadores'));

describe('Counter — no runtime de verdade', () => {
  it('é atômico sob concorrência: 100 incrementos simultâneos viram 100', async () => {
    // ESTE é o teste que justifica a migração inteira. A mesma rajada contra
    // KV perdia contagem (leitura-modificação-escrita não atômica entre
    // isolates) e batia no teto de 1 escrita/s por chave.
    const k = chave('views');
    const stub = contador();

    await Promise.all(Array.from({ length: 100 }, () => stub.increment(k, 1)));

    expect(await stub.value(k)).toBe(100);
  });

  it('assenta do KV no primeiro toque, mesmo sob rajada', async () => {
    // O caso que junta os dois perigos: o assentamento lê o KV (I/O externo,
    // que ABRE o portão de entrada) e cem visitas chegam juntas. Sem o
    // `blockConcurrencyWhile`, todas assentariam de 742 ao mesmo tempo e o
    // total sairia errado.
    const k = chave('views');
    await env.FOTOS.put(k, '742');
    const stub = contador();

    await Promise.all(Array.from({ length: 100 }, () => stub.increment(k, 1)));

    expect(await stub.value(k), '742 herdados + 100 visitas').toBe(842);
  });

  it('chaves diferentes não se misturam dentro do mesmo objeto', async () => {
    const a = chave('views');
    const b = chave('drive_clicks');
    const stub = contador();
    await stub.increment(a, 3);
    await stub.increment(b, 5);
    expect(await stub.value(a)).toBe(3);
    expect(await stub.value(b)).toBe(5);
  });

  it('persiste entre stubs diferentes — não é estado de isolate', async () => {
    const k = chave('views');
    await contador().increment(k, 7);
    // Stub novo, obtido do zero: se a contagem morasse na memória do isolate,
    // isto voltaria 0.
    expect(await contador().value(k)).toBe(7);
  });

  it('sobrevive a uma evicção sem perder a contagem', async () => {
    // Evicção é rotina: o runtime descarta objetos ociosos e os reconstrói na
    // chamada seguinte, relendo o armazenamento no construtor.
    const k = chave('views');
    await contador().increment(k, 11);

    await evictDurableObject(contador());

    expect(await contador().value(k)).toBe(11);
  });

  it('snapshot devolve tudo de uma vez e aponta o que falta', async () => {
    // A propriedade que consertou o painel: UMA chamada para N chaves.
    const a = chave('views');
    const b = chave('views');
    const stub = contador();
    await stub.increment(a, 2);

    const { counts, missing } = await stub.snapshot([a, b]);

    expect(counts[a]).toBe(2);
    expect(counts[b], 'chave nunca vista não entra em counts').toBeUndefined();
    expect(missing).toEqual([b]);
  });

  it('seed assenta o histórico e NÃO sobrescreve contagem viva', async () => {
    const novo = chave('views');
    const vivo = chave('views');
    const stub = contador();
    await stub.increment(vivo, 5);

    await stub.seed({ [novo]: '742', [vivo]: '999' });

    expect(await stub.value(novo), 'assenta o que faltava').toBe(742);
    expect(await stub.value(vivo), 'não pisa em contagem viva').toBe(5);
  });

  it('seed recusa lixo em vez de guardar NaN', async () => {
    const k = chave('views');
    const stub = contador();
    await stub.seed({ [k]: 'NaN' });
    expect(await stub.value(k)).toBe(0);
    expect(await stub.increment(k, 1)).toBe(1);
  });

  it('remove apaga as chaves pedidas', async () => {
    const k = chave('views');
    const stub = contador();
    await stub.increment(k, 4);
    await stub.remove([k]);
    expect(await stub.value(k)).toBe(0);

    const { missing } = await stub.snapshot([k]);
    expect(missing, 'volta a ser desconhecida, não zero gravado').toEqual([k]);
  });

  // -------------------------------------------------------------------------
  // Série por dia (#215)
  // -------------------------------------------------------------------------
  // O "pronto quando" do #215 pede este teste aqui, e não na suíte `unit`: o
  // balde do dia vai na MESMA gravação do total, e quem garante que nenhuma
  // intercalação perde contagem é a serialização do runtime — de novo, coisa
  // que um dublê nosso só afirmaria sobre si mesmo.
  //
  // A soma é feita entre os baldes, não lida de um dia só: se o teste rodar
  // na virada da meia-noite de São Paulo, a rajada se reparte em dois dias
  // sem nada estar errado.
  const somaDaSerie = (serie, k) => Object.entries(serie)
    .filter(([kk]) => kk.endsWith(`:${k}`))
    .reduce((s, [, v]) => s + v, 0);

  it('série diária: 100 incrementos simultâneos somam 100 no total E no balde do dia', async () => {
    const k = chave('views');
    const stub = contador();

    await Promise.all(Array.from({ length: 100 }, () => stub.increment(k, 1)));

    expect(await stub.value(k)).toBe(100);
    const { serie } = await stub.serie('0000-01-01');
    const baldes = Object.keys(serie).filter(kk => kk.endsWith(`:${k}`));
    expect(baldes.length, 'um balde (dois, só na virada do dia)').toBeGreaterThanOrEqual(1);
    for (const kk of baldes) expect(kk).toMatch(/^d:\d{4}-\d{2}-\d{2}:/);
    expect(somaDaSerie(serie, k), 'nenhuma contagem perdida no balde').toBe(100);
  });

  it('série diária: grava no armazenamento e sobrevive à evicção', async () => {
    const k = chave('views');
    await contador().increment(k, 3);

    await evictDurableObject(contador());

    const { serie } = await contador().serie('0000-01-01');
    expect(somaDaSerie(serie, k)).toBe(3);
  });

  it('remove apaga a série junto com o total — nada órfão no armazenamento', async () => {
    const k = chave('views');
    const stub = contador();
    await stub.increment(k, 2);
    await stub.remove([k]);
    await runInDurableObject(stub, async (_i, state) => {
      const sobra = [...(await state.storage.list({ prefix: 'd:' })).keys()].filter(kk => kk.endsWith(`:${k}`));
      expect(sobra).toEqual([]);
    });
  });

  it('o armazenamento fica limpo depois de remove — objeto recolhível', async () => {
    const k = chave('views');
    const stub = contador();
    await stub.increment(k, 1);
    await stub.remove([k]);
    await runInDurableObject(stub, async (_i, state) => {
      expect(await state.storage.get(k)).toBeUndefined();
    });
  });
});

describe('RateLimiter — no runtime de verdade', () => {
  it('deixa passar até o limite e barra depois, na mesma janela', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('login')));
    const out = [];
    for (let i = 0; i < 5; i++) out.push(await stub.check(3, 600));
    expect(out).toEqual([true, true, true, false, false]);
  });

  it('conta certo sob concorrência — nunca deixa passar mais que o limite', async () => {
    // O modo de falha do KV era este: duas requisições liam a mesma contagem e
    // ambas passavam. Serializado, o excedente é barrado.
    //
    // UM objeto só não prova nada: com um `await` entre a leitura e a gravação
    // (o `setAlarm` já esteve ali), a corrida deixava passar 11 em ~6% dos
    // objetos — este teste passava 12 vezes em 13 com o defeito dentro. Cem
    // objetos novos levam a chance de o defeito escapar para ~0,1%.
    const passaram = [];
    for (let i = 0; i < 100; i++) {
      const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('drive')));
      // Janela de ~10 anos: com 3600 s o teste falhava quando a corrida cruzava
      // a virada da hora (a janela nova zera e deixa passar mais 10 — certo,
      // mas não é o que este teste mede). Visto no CI às 08:00:20 UTC.
      const out = await Promise.all(Array.from({ length: 50 }, () => stub.check(10, 315360000)));
      passaram.push(out.filter(Boolean).length);
    }
    expect(passaram.filter(n => n !== 10)).toEqual([]);
  }, 60000);

  it('objetos diferentes (IP/chave) não dividem orçamento', async () => {
    const a = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('login')));
    const b = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('login')));
    expect(await a.check(1, 600)).toBe(true);
    expect(await a.check(1, 600)).toBe(false);
    expect(await b.check(1, 600)).toBe(true);
  });

  it('janela nova zera a contagem sem depender de TTL', async () => {
    // windowSecs=1 faz a janela virar em menos de um segundo de relógio.
    //
    // As duas primeiras chamadas PRECISAM cair na mesma janela, e a janela é
    // `Math.floor(Date.now() / 1000)` — vira a cada segundo de relógio, não a
    // cada segundo contado a partir daqui. Começar a 2 ms do fim de um segundo
    // joga a segunda chamada para a janela seguinte, onde ela conta do zero e
    // devolve `true` corretamente: o teste reprova sem que nada esteja errado.
    //
    // Não é hipótese. Aconteceu no run #459, no MESMO commit que tinha passado
    // 40 s antes, e a linha que falhou foi exatamente a segunda chamada.
    //
    // Esperar a virada antes de começar dá quase um segundo inteiro de folga
    // para as duas — sem afrouxar asserção nenhuma, que é o ponto: o teste
    // continua exigindo o mesmo, só deixa de depender de onde o relógio estava
    // quando ele começou.
    await new Promise(r => setTimeout(r, 1000 - (Date.now() % 1000) + 20));

    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('curta')));
    expect(await stub.check(1, 1)).toBe(true);
    expect(await stub.check(1, 1)).toBe(false);
    await new Promise(r => setTimeout(r, 1100));
    expect(await stub.check(1, 1), 'janela virou: conta de novo do zero').toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Ciclo de vida — o que devolve a limpeza que o `expirationTtl` do KV fazia
// ---------------------------------------------------------------------------
// Armazenamento de Durable Object não expira. Sem o alarme, todo IP que um dia
// tocasse o site deixaria um objeto para sempre: crescimento sem teto onde a
// versão em KV limpava sozinha. Estes testes existem para que isso não volte a
// passar despercebido.
describe('RateLimiter — limpeza automática', () => {
  it('arma um alarme quando a janela começa', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('drive')));
    await stub.check(5, 3600);

    await runInDurableObject(stub, async (_inst, state) => {
      expect(await state.storage.getAlarm(), 'sem alarme, o objeto vive para sempre').not.toBeNull();
      expect(await state.storage.get('w')).toBeTruthy();
    });
  });

  it('o alarme só dispara DEPOIS do fim da janela — não devolve orçamento cedo', async () => {
    // A propriedade de segurança: apagar o registro cedo devolveria o limite
    // para quem acabou de estourá-lo.
    const janelaSecs = 600;
    const antes = Date.now();
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('drive')));
    await stub.check(1, janelaSecs);

    await runInDurableObject(stub, async (_inst, state) => {
      const alarme = await state.storage.getAlarm();
      expect(alarme).toBeGreaterThan(antes + janelaSecs * 1000);
    });
  });

  it('não rearma a cada chamada — rearmar custa uma linha escrita por requisição', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('drive')));
    await stub.check(10, 3600);

    let primeiro;
    await runInDurableObject(stub, async (_inst, state) => {
      primeiro = await state.storage.getAlarm();
    });

    await stub.check(10, 3600);
    await stub.check(10, 3600);

    await runInDurableObject(stub, async (_inst, state) => {
      expect(await state.storage.getAlarm(), 'o alarme da janela em curso não muda').toBe(primeiro);
    });
  });

  it('quando o alarme dispara, o objeto fica VAZIO e pode ser recolhido', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('drive')));
    await stub.check(5, 3600);

    expect(await runDurableObjectAlarm(stub), 'havia alarme agendado').toBe(true);

    await runInDurableObject(stub, async (_inst, state) => {
      expect(await state.storage.get('w'), 'registro apagado').toBeUndefined();
      const restante = await state.storage.list();
      expect(restante.size, 'nada pode sobrar, senão o objeto nunca é recolhido').toBe(0);
    });
  });

  it('depois da limpeza o controle continua funcionando', async () => {
    // Limpar não pode virar "o rate limit parou de existir para este IP".
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('drive')));
    expect(await stub.check(1, 3600)).toBe(true);
    expect(await stub.check(1, 3600)).toBe(false);

    await runDurableObjectAlarm(stub);

    expect(await stub.check(1, 3600), 'janela nova, orçamento novo').toBe(true);
    expect(await stub.check(1, 3600), 'e o limite volta a valer').toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Balde de fichas (take) — o limite do portão do Drive
// ---------------------------------------------------------------------------
// Mesmas exigências do `check()`, no runtime de verdade: atômico sob rajada,
// e o objeto some quando não guarda mais nada — mas o balde só pode sumir
// CHEIO, senão apagar devolveria fichas a quem acabou de esvaziá-lo.
describe('RateLimiter.take — balde de fichas no runtime de verdade', () => {
  it('deixa passar a capacidade e barra depois, dizendo em quantos segundos', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('balde')));
    const out = [];
    for (let i = 0; i < 4; i++) out.push(await stub.take(3, 3600));
    expect(out.map(r => r.ok)).toEqual([true, true, true, false]);
    // 3600/h = 1 ficha por segundo: a espera é de ~1 s, não de uma hora.
    expect(out[3].retryAfter).toBeGreaterThanOrEqual(1);
    expect(out[3].retryAfter).toBeLessThanOrEqual(2);
  });

  it('atômico sob concorrência — nunca passa mais que a capacidade', async () => {
    // Cem objetos novos, como no check(): um `await` entre a leitura e a
    // gravação deixaria passar a mais em uma fração deles.
    const passaram = [];
    for (let i = 0; i < 100; i++) {
      const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('balde-rajada')));
      const out = await Promise.all(Array.from({ length: 50 }, () => stub.take(10, 1)));
      passaram.push(out.filter(r => r.ok).length);
    }
    expect(passaram.filter(n => n !== 10)).toEqual([]);
  }, 60000);

  it('devolve fichas com o tempo', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('balde-volta')));
    // 3600/h = 1 ficha por segundo. Com 10/s a recusa do segundo pedido
    // dependia da máquina: 100 ms entre as duas chamadas (comum num runner
    // da CI) já devolviam a ficha, e o teste falhava sem defeito nenhum.
    expect((await stub.take(1, 3600)).ok).toBe(true);
    expect((await stub.take(1, 3600)).ok).toBe(false);
    await new Promise(r => setTimeout(r, 1100));
    expect((await stub.take(1, 3600)).ok, 'ficha devolvida').toBe(true);
  });

  it('devolve (v3.8.8): a ficha de um trabalho que não aconteceu volta — sem passar da capacidade nem criar balde', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('devolve')));
    // Balde que não existe: nada a devolver, e nada é gravado.
    await stub.devolve(2, 1);
    expect(await runInDurableObject(stub, async (_i, state) => (await state.storage.list()).size)).toBe(0);
    // Esvazia (capacidade 2, quase sem reposição) e devolve uma: passa UMA vez mais.
    expect((await stub.take(2, 1)).ok).toBe(true);
    expect((await stub.take(2, 1)).ok).toBe(true);
    expect((await stub.take(2, 1)).ok).toBe(false);
    await stub.devolve(2, 1);
    expect((await stub.take(2, 1)).ok, 'a ficha devolvida').toBe(true);
    expect((await stub.take(2, 1)).ok).toBe(false);
    // Devolver demais não passa da capacidade.
    for (let i = 0; i < 10; i++) await stub.devolve(2, 1);
    const out = [];
    for (let i = 0; i < 4; i++) out.push((await stub.take(2, 1)).ok);
    expect(out).toEqual([true, true, false, false]);
  });

  it('devolve é atômico com take: 50 pares simultâneos deixam o balde como estava', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('devolve-rajada')));
    expect((await stub.take(100, 1)).ok).toBe(true);
    await Promise.all(Array.from({ length: 50 }, () => stub.take(100, 1).then(() => stub.devolve(100, 1))));
    const fichas = await runInDurableObject(stub, async (_i, state) => (await state.storage.get('b')).fichas);
    expect(Math.round(fichas)).toBe(99);
  });

  it('recusa não grava nada — não gasta linha escrita do Durable Object', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('balde-recusa')));
    await stub.take(1, 1);
    let antes;
    await runInDurableObject(stub, async (_inst, state) => { antes = await state.storage.get('b'); });
    expect((await stub.take(1, 1)).ok).toBe(false);
    await runInDurableObject(stub, async (_inst, state) => {
      expect(await state.storage.get('b')).toEqual(antes);
    });
  });

  it('o alarme NÃO apaga balde que ainda não encheu — reagenda para quando encher', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('balde-alarme')));
    await stub.take(5, 1); // 1 ficha/hora: leva horas para encher de novo
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    await runInDurableObject(stub, async (_inst, state) => {
      expect(await state.storage.get('b'), 'apagar agora devolveria a ficha gasta').toBeTruthy();
      expect(await state.storage.getAlarm()).toBeGreaterThan(Date.now() + 30 * 60 * 1000);
    });
  });

  it('balde cheio: o alarme esvazia o objeto e ele pode ser recolhido', async () => {
    const stub = env.RATELIMIT.get(env.RATELIMIT.idFromName(chave('balde-cheio')));
    await stub.take(1, 36000); // enche de novo em ~100 ms
    await new Promise(r => setTimeout(r, 200));
    await runDurableObjectAlarm(stub);
    await runInDurableObject(stub, async (_inst, state) => {
      expect((await state.storage.list()).size).toBe(0);
    });
    // Aqui o balde é o lento (1 ficha por hora): com o de 100 ms, uma máquina
    // devagar entre os dois pedidos já o enchia de novo, e o teste caía à toa.
    expect((await stub.take(1, 1)).ok, 'depois da limpeza o controle continua').toBe(true);
    expect((await stub.take(1, 1)).ok).toBe(false);
  });
});

// O resumo dos capítulos (01/12/2026): uma chave por capítulo, no objeto
// 'resumos'. O mapa único, lido e regravado por quem abria um capítulo,
// perdia capítulos quando dois eram abertos juntos.
describe('Counter: resumo dos capítulos', () => {
  const resumos = () => env.COUNTER.get(env.COUNTER.idFromName('resumos'));
  const raiz = () => `RAIZ_${crypto.randomUUID().replace(/-/g, '')}`;

  it('25 capítulos gravados juntos: nenhum se perde', async () => {
    const r = raiz();
    const stub = resumos();
    await Promise.all(Array.from({ length: 25 }, (_, i) => stub.gravaResumoCap(r, `CAP_${i}`, { n: i + 1, capas: [], pm: 202600 + (i % 12) + 1 })));
    const mapa = await stub.resumos(r);
    expect(Object.keys(mapa)).toHaveLength(25);
    expect(mapa.CAP_7).toEqual({ n: 8, capas: [], pm: 202608 });
  });

  it('um álbum não enxerga o outro, e id estranho não grava', async () => {
    const a = raiz(), b = raiz();
    const stub = resumos();
    await stub.gravaResumoCap(a, 'CAP_1', { n: 1, capas: [] });
    await stub.gravaResumoCap(b, 'CAP_2', { n: 2, capas: [] });
    await stub.gravaResumoCap(a, 'x:y', { n: 9, capas: [] });
    await stub.gravaResumoCap(a, 'CAP_3', null);
    expect(await stub.resumos(a)).toEqual({ CAP_1: { n: 1, capas: [] } });
    expect(await stub.resumos(b)).toEqual({ CAP_2: { n: 2, capas: [] } });
  });
});
