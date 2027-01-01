// Onde o Worker está rodando: produção ou a prévia de um PR.

/**
 * Esta requisição está numa PRÉVIA de PR? (`AMBIENTE = "previa"`, que só o
 * bloco [previews] do wrangler.toml declara — produção não tem a variável.)
 * A camada da prévia inteira está em src/previa.js; mora aqui só esta
 * pergunta, que o e-mail (corpoResend) também faz.
 * @param {{ AMBIENTE?: string } | null | undefined} env
 */
export function ehPrevia(env) {
  return !!env && env.AMBIENTE === 'previa';
}
