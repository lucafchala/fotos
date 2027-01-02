// Datas no fuso do dono: por extenso, curtas, hoje em São Paulo, e a ordem dos projetos.

/** Os meses por extenso. */
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** @typedef {import('./tipos.js').Evento} Evento */

/**
 * @param {string|null|undefined} dateStr
 * @returns {string}
 */
export function formatDatePT(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  // Number.isInteger, e não só a faixa: `parseInt('ab', 10)` é NaN, e NaN
  // reprova as DUAS comparações (`NaN < 1` e `NaN > 12` são ambas falsas), então
  // a data malformada atravessava o portão e saía como "NaN de undefined de
  // 2026" na página do projeto. Comparação com NaN nunca é a guarda que parece.
  const m = parseInt(month, 10);
  const d = parseInt(day, 10);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d)) return dateStr;
  return `${d} de ${MESES[m - 1]} de ${year}`;
}

/**
 * Data curta para os rótulos visíveis: "27 Out 2026" (dia, mês abreviado com
 * a primeira letra maiúscula e sem ponto, ano; escolha do dono, 18/11/2026). Mesma regra de entrada de formatDatePT, que
 * continua sendo a que alimenta título de SEO e meta description: esta aqui
 * só desenha o que a pessoa lê no cartão, no projeto e na galeria.
 * @param {string|null|undefined} dateStr
 * @returns {string}
 */
export function formatDateCurta(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const m = parseInt(month, 10);
  const d = parseInt(day, 10);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d)) return dateStr;
  return `${d} ${meses[m - 1]} ${year}`;
}

// O runtime do Workers roda em UTC, e o dono e os visitantes estão em São
// Paulo (#192). Data "de hoje" e hora de e-mail calculadas em UTC erravam o
// dia a partir das 21:00: um trabalho prometido para o dia 25 virava
// "Atrasado" na noite do próprio dia 25, e o e-mail das 22:30 dizia 01:30 do
// dia seguinte. O workerd tem ICU completo; o fuso vem do Intl, não de conta.
export const FUSO_DONO = 'America/Sao_Paulo';

/**
 * A data de hoje em São Paulo, no formato AAAA-MM-DD (o mesmo de `date` e
 * `promisedDate`, então comparar como texto é comparar datas). O painel tem
 * uma cópia no cliente, presa a esta por `describe('pares cliente/servidor')`.
 * @param {Date} [agora]
 */
export function hojeEmSaoPaulo(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_DONO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

/**
 * O dia `n` dias antes de `dia` ('AAAA-MM-DD' → 'AAAA-MM-DD'; n negativo vai
 * para a frente). Conta em dias de CALENDÁRIO, por texto, sem fuso: a série de
 * métricas é indexada pelo dia de São Paulo já calculado, e misturar Date com
 * fuso aqui faria um dia "pular" na virada do horário de verão de outro país.
 * Meio-dia UTC como âncora: longe de qualquer meia-noite.
 * @param {string} dia
 * @param {number} n
 */
export function diaMenos(dia, n) {
  const t = Date.parse(dia + 'T12:00:00Z');
  if (!Number.isFinite(t)) return '';
  return new Date(t - n * 86400000).toISOString().slice(0, 10);
}

/**
 * Data e hora de São Paulo para os e-mails, com o fuso escrito ("BRT").
 * Vazio para data ilegível, em vez de "Invalid Date".
 * @param {string|number|Date} [quando]
 */
export function dataHoraBR(quando = new Date()) {
  const d = new Date(quando);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { timeZone: FUSO_DONO, timeZoneName: 'short' });
}

// Canonical event ordering: pinned first, then most recent by date
// (falling back to createdAt). Shared by the public gallery and the
// dashboard so the two never drift apart.
/**
 * @param {Evento} e
 */
export function eventTime(e) {
  return e.date ? new Date(e.date).getTime() : new Date(e.createdAt || 0).getTime();
}

// Ano de um projeto, para o rótulo da galeria e a trilha da página. Vazio
// quando não há data utilizável: `new Date(0).getFullYear()` era 1970, e um
// evento sem `date` nem `createdAt` (restauração, dado legado) saía com "1970"
// na galeria, no breadcrumb e no JSON-LD (#196). Um lugar só decide, para a
// galeria e a página não voltarem a discordar sobre qual campo vem antes.
/**
 * @param {Evento} e
 * @returns {string} 'AAAA' ou ''
 */
export function eventYear(e) {
  if (typeof e.date === 'string' && /^\d{4}-/.test(e.date)) return e.date.slice(0, 4);
  for (const v of [e.createdAt, e.updatedAt]) {
    if (!v) continue;
    const t = new Date(v).getTime();
    if (Number.isFinite(t) && t > 0) return String(new Date(t).getUTCFullYear());
  }
  return '';
}

/**
 * @param {Evento[]} events
 */
export function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return eventTime(b) - eventTime(a);
  });
}
