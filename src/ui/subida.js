// A foto que sobe de resolução depois de parada na tela. Regra do dono (01/01/2027):
// qualidade máxima quando a rede permite, podendo carregar uma versão menor antes, para
// passar de foto em foto sem esperar. Um texto só para os três visores: o da galeria
// (galeria.js), as capas do projeto (event.js) e "Minhas fotos" (indice-comum.js).

// Fora de crase, dollar-chave e barra invertida: é JS dentro de template literal.
export const SUBIDA_JS = `
  // Lenta, ou a pessoa pediu economia de dados (o Safari não diz nenhuma das duas).
  function redeLenta() {
    var c = navigator['connection'];
    return !!c && (!!c.saveData || /^((slow-)?2g|3g)$/.test(String(c.effectiveType || '')));
  }
  // Uma subida por vez: pedir outra, ou largar, cancela a que vinha a caminho.
  function subidaDeFoto() {
    var em = 0, maior = null;
    function larga() {
      clearTimeout(em);
      if (!maior) return;
      maior.onload = maior.onerror = null;
      maior.removeAttribute('srcset');
      maior.removeAttribute('src');
      maior = null;
    }
    // Com a foto parada por 700 ms, prepara(im) diz num <img> à parte o que carregar, ou
    // devolve false se não é preciso. entra(im) roda com ela inteira: recusada pelo
    // Google, a que está à vista continua.
    function agenda(prepara, entra, ms) {
      larga();
      em = setTimeout(function () {
        var im = new Image();
        im.onload = function () { entra(im); if (maior === im) larga(); };
        im.onerror = larga;
        if (prepara(im)) maior = im;
      }, ms === undefined ? 700 : ms);
    }
    return { agenda: agenda, larga: larga };
  }
`;

// Para o visor que escolhe a largura na conta (a galeria deixa com o navegador, pelo srcset).
export const PIXELS_JS = `
  // Os pixels de verdade que a largura da foto ocupa na tela (object-fit: contain), sem
  // contar o zoom.
  function pixelsNaTela(img) {
    var cabe = Math.min(img.offsetWidth, img.offsetHeight * (img.naturalWidth / img.naturalHeight || 1.5));
    return cabe * (window.devicePixelRatio || 1);
  }
  // A menor largura da lista que cobre px; não havendo, a maior.
  function larguraQueCobre(px, larguras) {
    for (var n = 0; n < larguras.length; n++) if (larguras[n] >= px) return larguras[n];
    return larguras[larguras.length - 1];
  }
`;
