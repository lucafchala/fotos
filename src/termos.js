// Os Termos e o aceite: a versão, as declarações por tipo de acesso e o nome que alguns pedem.

/** @typedef {import('./tipos.js').Evento} Evento */

// Terms of Service version (the "Atualizada em" date, YYYY-MM-DD). Bump whenever the
// Terms text changes — every image-use consent record pins the version the visitor
// accepted, so old acceptances stay tied to the exact text they agreed to.
export const TERMS_VERSION = '2026-12-28';

// A data da Política de Privacidade (AAAA-MM-DD): mudou o texto dela, mude aqui.
// Um lugar só: escrita em privacy.js e de novo em legal.js, a Central dizia
// "23 de dezembro" com a política já em 24 (6.18.4).
export const PRIVACY_UPDATED = '2026-12-28';

// Exact wording of the consent the visitor ticks before Drive access. Stored verbatim
// with each consent record (the client echoes it back) for non-repudiation.
export const CONSENT_LABEL = 'Li e aceito os Termos de Uso e autorizo o uso da minha imagem conforme descrito neles.';

// Access categories for a project. Drives which self-declaration the gateway requires
// before unlocking the Drive link, and is recorded with each consent. 'public' is the
// default for legacy events with no accessType set.
// 'aprovacao' (v6.3.0, src/acesso.js): o evento só para quem foi aprovado —
// a pessoa pede com o nome e uma selfie, o dono ou a editora aprovam. É o
// único tipo que de fato barra (os outros são consentimento, não sigilo).
export const ACCESS_TYPES = ['public', 'private', 'family', 'aprovacao'];

// Per-category self-declarations the visitor must additionally tick (on top of the Terms)
// before the Drive link unlocks, for 'family' and 'private' projects. Stored verbatim with
// each consent record for non-repudiation — the canonical source, like CONSENT_LABEL.
// 'public' has no extra declaration (Terms acceptance only).
//
// O modelo é consentimento, não sigilo (#146): a caixa registra o uso
// combinado, não barra ninguém — o link do Drive, depois de liberado, abre
// para quem o tiver. Por isso o texto diz o que o álbum é e o que a pessoa
// reconhece sobre o uso, sem pedir que ela "declare ser" alguém: até a v2.0,
// "Declaro ser membro da família" lia, para um convidado leigo, como uma senha.
// Cada registro guarda o texto que a pessoa viu; os antigos continuam com o
// antigo.
export const ACCESS_DECLARATIONS = {
  family:  'Este é um álbum de família: reconheço que as imagens são de uso estritamente particular e doméstico.',
  private: 'Este é um álbum de quem participou do evento: reconheço que o material é para meu uso pessoal e não deve ser comercializado.',
};

// True for 'private'/'family' events — a self-declaration gate on top of the
// Terms, not a confidentiality ACL (a Drive link, once released, is
// anyone-with-the-link like any other). Used to keep these events out of
// search-engine indexing (sitemap.xml, X-Robots-Tag) in src/index.js and to
// flag the card preview in src/ui/event.js — one predicate, not a copy per
// caller.
/** @param {Evento} event */
export function isRestrictedAccess(event) {
  return event.accessType === 'private' || event.accessType === 'family';
}

// O evento só para aprovados (v6.3.0). NÃO é "restrito" no sentido acima: lá
// é a declaração do portão do Drive; aqui não há portão do Drive nenhum, e a
// busca pelo rosto funciona lá dentro. Fecha as fotos pela regra única
// (albumAbertoAoPublico), e quem entra é decidido em podeVerGaleria.
/** @param {Evento | undefined | null} event */
export function exigeAprovacao(event) {
  return !!event && event.accessType === 'aprovacao';
}

// O pedido com aprovação (src/acesso.js) ligado: o evento só para aprovados
// (Entre Nós) OU qualquer projeto com o método "Aprovação" do controle de
// acesso (#136, src/controle.js). É o que decide se o pedido, a página de quem
// aprova e o cookie de acesso existem para o projeto; o que o evento só para
// aprovados TEM A MAIS (cartão com cadeado no álbum, página fora do ar) segue
// em exigeAprovacao.
/** @param {Evento | undefined | null} event */
export function aprovacaoLigada(event) {
  return !!event && (event.accessType === 'aprovacao' || /** @type {any} */ (event).controleAprovacao === true);
}

// Nome no registro de consentimento de um álbum restrito aberto SEM o
// Turnstile (#146): nesse caminho ele é obrigatório, para o registro não sair
// anônimo. Não dá para conferir se é verdadeiro; dá para exigir que pareça um
// nome: 2+ caracteres, ao menos uma letra. A página tem a mesma regra, para
// só pedir o link quando ele vai passar (src/ui/event.js, nomeOk) — as duas
// cópias estão presas por um teste de par em tests/drive-gate.test.js.
export const NOME_CONSENTIMENTO_MIN = 2;
/** @param {unknown} v */
export function nomeDeConsentimento(v) {
  const s = String(v ?? '').trim();
  return s.length >= NOME_CONSENTIMENTO_MIN && /\p{L}/u.test(s);
}
