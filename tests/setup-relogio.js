// O relógio dos testes longe da virada de uma janela.
//
// Os limites de uso contam por janelas fixas (10 min, 1 h, 1 dia, em UTC). Um
// teste que enche o limite bem na virada põe metade em cada janela e falha sem
// defeito nenhum: foi o que barrou o deploy da 6.20.0, à meia-noite UTC (21h em
// São Paulo), com "esperava 30, veio 31".
//
// Roda antes de cada arquivo de teste. Se falta pouco para a próxima virada, o
// relógio do arquivo começa logo depois dela, e anda normalmente. A hora e o dia
// viram junto com os 10 min, então uma conta só serve para as três.

const JANELA_MS = 600_000;
/** Com folga: o arquivo mais lento leva menos de um minuto no CI. */
const PERTO_MS = 120_000;

const Real = globalThis.Date;
// Guardado já: um teste pode trocar `Date.now` (vi.spyOn), e o relógio daqui não
// pode passar por essa troca. É também como o Date nativo se comporta.
const agora = Real.now;
const falta = JANELA_MS - (agora() % JANELA_MS);
if (falta <= PERTO_MS) {
  const salto = falta + 1000;
  /** @type {any} */
  const Deslocado = function Date(/** @type {any[]} */ ...args) {
    if (!new.target) return new Real(agora() + salto).toString();
    return Reflect.construct(Real, args.length ? args : [agora() + salto], new.target === Deslocado ? Real : new.target);
  };
  Object.assign(Deslocado, { prototype: Real.prototype, UTC: Real.UTC, parse: Real.parse, now: () => agora() + salto });
  globalThis.Date = Deslocado;
}
