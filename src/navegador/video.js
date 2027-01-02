// O vídeo da retrospectiva: um canvas pintado quadro a quadro que vira MP4 no próprio
// aparelho. Quem comprime é o navegador (WebCodecs); quem monta o arquivo é o Mediabunny
// (mediabunny.dev, MPL-2.0), que já cuida das diferenças entre Safari, Chrome e Android. Só é
// baixado quando alguém toca em "Fazer o vídeo".

import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny';

const FPS = 30;

/**
 * @param {{
 *   tela: HTMLCanvasElement,
 *   segundos: number,
 *   prepara: (t: number) => Promise<unknown> | null,
 *   desenha: (t: number) => void,
 *   avisa: (parte: number) => boolean,
 *   musica: AudioBuffer | null,
 * }} o `prepara`: o que o quadro precisa antes de ser pintado; `avisa`: false desiste
 * @returns {Promise<Blob | null>}
 */
async function fazVideo({ tela, segundos, prepara, desenha, avisa, musica }) {
  const destino = new BufferTarget();
  // O índice antes dos dados: o vídeo toca enquanto é baixado.
  const saida = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: destino });
  const imagem = new CanvasSource(tela, { codec: 'avc', bitrate: 7_000_000, keyFrameInterval: 2 });
  saida.addVideoTrack(imagem, { frameRate: FPS });
  const som = musica ? new AudioBufferSource({ codec: 'aac', bitrate: 160_000 }) : null;
  if (som) saida.addAudioTrack(som);
  await saida.start();
  const somPronto = som && musica ? som.add(musica).then(() => som.close()) : null;
  const total = Math.round(segundos * FPS);
  for (let i = 0; i < total; i++) {
    const falta = prepara(i / FPS);
    if (falta) await falta;
    desenha(i / FPS);
    // A espera é a do codificador: sem ela, a memória do celular estoura.
    await imagem.add(i / FPS, 1 / FPS);
    if (!avisa(i / total)) { await saida.cancel(); return null; }
    if (i % 4 === 0) await new Promise(r => { setTimeout(r, 0); });
  }
  imagem.close();
  await somPronto;
  await saida.finalize();
  return destino.buffer ? new Blob([destino.buffer], { type: 'video/mp4' }) : null;
}

/** @type {any} */ (window).fotosVideo = { fazVideo };
