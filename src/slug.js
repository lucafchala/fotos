// O endereço de um projeto: o que vale, o que é reservado, e ids novos.

// Caminhos de UM segmento que o roteador (src/index.js) atende ANTES da rota de
// projeto, que é a última. Um projeto com um destes slugs era aceito pelo
// painel e ficava inalcançável em silêncio: o card da galeria levava para
// `/sobre` e abria a página Sobre. `api` e `cdn-cgi` não colidem com rota
// nenhuma hoje, mas são prefixos de infraestrutura (a Cloudflare intercepta
// `/cdn-cgi/` na borda) — um projeto ali seria armadilha para a próxima rota.
//
// A lista NÃO é mantida à mão contra o roteador: `tests/index.test.js` lê as
// rotas fixas de src/index.js e reprova se alguma ficar de fora daqui — regra
// escrita duas vezes só vale se um teste afirmar que as duas concordam.
export const RESERVED_SLUGS = new Set([
  'dashboard', 'suporte', 'privacidade', 'termos', 'legal', 'compliance',
  'sobre', 'equipamentos', 'api', 'cdn-cgi',
  // Entrada e saída da editora do álbum, no domínio dele (v3.8.1).
  'entrar', 'sair',
  // A página "Mandar suas fotos" no domínio do álbum (v4.0.0): /enviar.
  'enviar',
  // As páginas de ajuda do álbum (v3.9.0): entrenos2026.com/ajuda; e a
  // "Turma em números" (v3.9.1): entrenos2026.com/numeros.
  'ajuda', 'numeros',
  // A prestação de contas das doações (v6.11.0).
  'contas',
  // A página dos pedidos de acesso (v6.3.0): entrenos2026.com/acesso.
  'acesso',
  // Prefixos de rota de dois níveis (/galeria/<slug>, /vendor/<arquivo>):
  // um projeto com esse slug não quebraria nada hoje, mas ocuparia um nome
  // que é da estrutura do site.
  'galeria', 'vendor', 'fonts',
]);

/**
 * @param {unknown} slug
 */
export function validateSlug(slug) {
  return typeof slug === 'string' && slug.length <= 60
    && /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(slug)
    && !RESERVED_SLUGS.has(slug);
}

export function generateId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
