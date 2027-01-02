# ThumbHash 0.1.1 (vendorizado)

O borrão que a galeria mostra enquanto a foto não chega: uns 25 bytes com as cores dela
(https://evanw.github.io/thumbhash/). Licença MIT (`LICENSE`).

`thumbhash.js` e `thumbhash.d.ts` são **byte a byte** os do pacote npm `thumbhash@0.1.1`. Está
aqui, e não em `dependencies`, porque o Worker também usa (`src/previa-borrada.js` calcula,
`src/borrao.js` desenha) e ele não importa pacote do npm.
