// O painel serve o script estático como ARQUIVO (PAINEL_JS, imutável) e deixa
// inline só os dados do pedido. Os testes que afirmam sobre "o script do
// painel" olham a página inteira; esta versão de dashboardHTML devolve a
// página como o navegador a monta: o texto do arquivo entra no lugar da tag
// <script src>, dentro do mesmo bloco dos dados — o texto é o do fonte
// (PAINEL_JS.texto), não o minificado, para os nomes internos seguirem legíveis.
// Quem testa o arquivo em si (tag, rota, cache) usa o dashboardHTML de verdade.
import { dashboardHTML as dashboardHTMLReal } from '../../src/ui/dashboard.js';
import { PAINEL_JS } from '../../src/ui/painel-js.js';

/** @type {typeof dashboardHTMLReal} */
export function dashboardHTML(...args) {
  const html = dashboardHTMLReal(...args);
  const marca = /\n {2}<\/script>\n {2}<script src="\/painel\.[0-9a-f]{10}\.js" nonce="[^"]*" defer><\/script>/;
  if (!marca.test(html)) throw new Error('a tag <script src> do painel não está onde o helper espera');
  return html.replace(marca, () => '\n' + PAINEL_JS.texto + '\n  </script>');
}
