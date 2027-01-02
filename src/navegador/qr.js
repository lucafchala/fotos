// O QR dos cartazes, no painel: com a marca no meio, os cantos arredondados e o título
// embaixo, em PNG e em SVG. Quem desenha o código é o qr-code-styling (MIT). O QR do Pix, que
// vai pronto na página do álbum, é outro: src/qr.js.

import QRCodeStyling from 'qr-code-styling';

const LADO = 1800;
const LETRA = 'Inter, Arial, Helvetica, sans-serif';
/** @param {string} s */
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/**
 * @param {{ url: string, titulo: string, icone: string, cor: string }} o
 * @returns {Promise<{ tela: HTMLCanvasElement, svg: Blob }>}
 */
export async function qrDoCartaz({ url, titulo, icone, cor }) {
  const faz = (/** @type {'png' | 'svg'} */ tipo) => new QRCodeStyling({
    type: tipo === 'svg' ? 'svg' : 'canvas', width: LADO, height: LADO, data: url, image: icone,
    // A borda branca de 4 módulos que o leitor exige. Nada entra nela: com o título encostado,
    // leitor antigo confunde as letras com os cantos do código.
    margin: Math.round(LADO * .1),
    // Um quarto do desenho pode faltar: a marca cobre menos de um décimo.
    qrOptions: { errorCorrectionLevel: 'Q' },
    imageOptions: { imageSize: .32, margin: 14, hideBackgroundDots: true, saveAsBlob: true },
    // Os três cantos são por onde o celular acha o código. Mais redondos que isto, leitor
    // antigo os confunde com as letras do título (medido com o jsqr, de 100 a 1800 px).
    dotsOptions: { type: 'rounded', color: cor }, cornersSquareOptions: { type: 'rounded', color: cor }, cornersDotOptions: { type: 'square', color: cor },
    backgroundOptions: { color: '#ffffff' },
  }).getRawData(tipo);
  const [png, svg] = /** @type {Blob[]} */ (await Promise.all([faz('png'), faz('svg')]));

  const tela = document.createElement('canvas'), g = /** @type {CanvasRenderingContext2D} */ (tela.getContext('2d'));
  // O título em até três linhas, na maior letra que couber.
  const quebra = (/** @type {number} */ letra) => {
    g.font = `600 ${letra}px ${LETRA}`;
    /** @type {string[]} */
    const linhas = [];
    for (const p of titulo.split(/\s+/)) {
      const junta = linhas.length ? `${linhas[linhas.length - 1]} ${p}` : p;
      if (linhas.length && g.measureText(junta).width <= LADO * .84) linhas[linhas.length - 1] = junta; else linhas.push(p);
    }
    return linhas;
  };
  let tam = 96, linhas = quebra(tam);
  while (tam > 42 && (linhas.length > 3 || linhas.some(l => g.measureText(l).width > LADO * .9))) { tam -= 6; linhas = quebra(tam); }
  const yDa = (/** @type {number} */ i) => LADO + tam * (.9 + i * 1.25), alto = Math.ceil(yDa(linhas.length - 1) + tam * 1.1);

  tela.width = LADO; tela.height = alto;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, LADO, alto);
  g.drawImage(await createImageBitmap(png), 0, 0);
  g.fillStyle = cor;
  g.textAlign = 'center';
  g.font = `600 ${tam}px ${LETRA}`;
  linhas.forEach((l, i) => g.fillText(l, LADO / 2, yDa(i)));

  const dentro = (await svg.text()).replace(/^<\?xml[^>]*\?>\s*/, '');
  const textos = linhas.map((l, i) => `<text x="${LADO / 2}" y="${yDa(i).toFixed(1)}" text-anchor="middle" font-family="${LETRA}" font-weight="600" font-size="${tam}" fill="${cor}">${esc(l)}</text>`).join('');
  return {
    tela,
    svg: new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LADO} ${alto}" width="${LADO}" height="${alto}"><title>${esc(titulo)}</title><rect width="100%" height="100%" fill="#fff"/>${dentro}${textos}</svg>`], { type: 'image/svg+xml' }),
  };
}

/** @type {any} */ (window).fotosQr = { qrDoCartaz };
