// Um MP4 feito no aparelho, quadro a quadro: H.264 pelo WebCodecs (iPhone com iOS 16.4 em
// diante, Android, computador) e o arquivo montado aqui. O WebCodecs entrega os quadros
// comprimidos, mas não o arquivo; gravar a tela (MediaRecorder) perde quadro no celular e
// tem defeitos conhecidos no iPhone. Sem som: quem posta põe a música no próprio Instagram.
//
// JS dentro de crase (o script da retrospectiva): sem crase, dollar-chave nem barra invertida.
export const MP4_JS = `
  // ---- O arquivo de vídeo ----
  const FPS = 30;
  // Perfil Baseline primeiro: não tem quadro fora de ordem, que este arquivo não sabe guardar.
  async function codecDeVideo(larg, alt) {
    if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
    for (const codec of ['avc1.42E028', 'avc1.4D0028', 'avc1.640028']) {
      const cfg = { codec: codec, width: larg, height: alt, bitrate: 7000000, framerate: FPS, avc: { format: 'avc' } };
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) { /* tenta o próximo */ }
    }
    return null;
  }
  /**
   * @param {HTMLCanvasElement} tela onde desenha() pinta
   * @param {(segundos: number) => Promise<unknown> | null} prepara o que o quadro precisa antes de ser pintado
   * @param {(segundos: number) => void} desenha
   * @param {number} segundos
   * @param {{ codec: string, width: number, height: number }} cfg
   * @param {(parte: number) => boolean} avisa devolve false para desistir
   * @returns {Promise<Blob | null>}
   */
  async function fazVideo(tela, prepara, desenha, segundos, cfg, avisa) {
    const total = Math.round(segundos * FPS), quadros = [];
    /** @type {Uint8Array | null} */
    let desc = null;
    /** @type {unknown} */
    let erro = null;
    let ultimo = -1;
    const enc = new VideoEncoder({
      output: function (c, m) {
        if (c.timestamp <= ultimo) erro = new Error('quadro fora de ordem');
        ultimo = c.timestamp;
        const d = new Uint8Array(c.byteLength);
        c.copyTo(d);
        quadros.push({ dados: d, chave: c.type === 'key' });
        const x = m && m.decoderConfig && m.decoderConfig.description;
        if (x) desc = (ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : new Uint8Array(x)).slice();
      },
      error: function (e) { erro = e; },
    });
    try {
      enc.configure(cfg);
      for (let i = 0; i < total; i++) {
        const falta = prepara(i / FPS);
        if (falta) await falta;
        desenha(i / FPS);
        const q = new VideoFrame(tela, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
        enc.encode(q, { keyFrame: i % (FPS * 2) === 0 });
        q.close();
        // O codificador é mais lento que o desenho: sem esperar, a memória do celular estoura.
        do { await new Promise(function (r) { setTimeout(r, 0); }); } while (!erro && enc.encodeQueueSize > 4);
        if (erro) throw erro;
        if (!avisa(i / total)) return null;
      }
      await enc.flush();
      if (erro || !desc || quadros.length !== total) throw erro || new Error('vídeo incompleto');
      return mp4(cfg.width, cfg.height, quadros, desc);
    } finally { if (enc.state !== 'closed') enc.close(); }
  }
  /**
   * O MP4 mínimo: uma faixa de vídeo, todos os quadros num bloco só, o índice antes dos
   * dados (toca enquanto baixa). Formato: ISO/IEC 14496-12 e -15.
   * @param {number} larg @param {number} alt
   * @param {{ dados: Uint8Array, chave: boolean }[]} quadros
   * @param {Uint8Array} avcC a configuração do decodificador
   */
  function mp4(larg, alt, quadros, avcC) {
    const ESCALA = 30000, PASSO = ESCALA / FPS, n = quadros.length, dur = n * PASSO;
    const u16 = function (v) { return [v >>> 8 & 255, v & 255]; };
    const u32 = function (v) { return [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255]; };
    const zeros = function (q) { return new Array(q).fill(0); };
    const letras = function (s) { return Array.from(s, function (c) { return c.charCodeAt(0); }); };
    const caixa = function (nome) {
      const partes = Array.prototype.slice.call(arguments, 1);
      const tam = partes.reduce(function (s, p) { return s + p.length; }, 8), r = new Uint8Array(tam);
      r.set(u32(tam), 0);
      r.set(letras(nome), 4);
      let i = 8;
      for (const p of partes) { r.set(p, i); i += p.length; }
      return r;
    };
    const MATRIZ = [].concat(u32(65536), zeros(12), u32(65536), zeros(12), u32(1073741824));
    const avc1 = caixa('avc1', zeros(6), u16(1), zeros(16), u16(larg), u16(alt), u32(4718592), u32(4718592), zeros(4), u16(1), zeros(32), u16(24), u16(65535), caixa('avcC', avcC));
    const chaves = [];
    quadros.forEach(function (q, i) { if (q.chave) chaves.push(i + 1); });
    const lista = function (valores) { const r = new Uint8Array(valores.length * 4); valores.forEach(function (v, i) { r.set(u32(v), i * 4); }); return r; };
    const moov = function (inicio) {
      const stbl = caixa('stbl',
        caixa('stsd', zeros(4), u32(1), avc1),
        caixa('stts', zeros(4), u32(1), u32(n), u32(PASSO)),
        caixa('stss', zeros(4), u32(chaves.length), lista(chaves)),
        caixa('stsc', zeros(4), u32(1), u32(1), u32(n), u32(1)),
        caixa('stsz', zeros(8), u32(n), lista(quadros.map(function (q) { return q.dados.length; }))),
        caixa('stco', zeros(4), u32(1), u32(inicio)));
      const minf = caixa('minf', caixa('vmhd', u32(1), zeros(8)), caixa('dinf', caixa('dref', zeros(4), u32(1), caixa('url ', u32(1)))), stbl);
      const mdia = caixa('mdia', caixa('mdhd', zeros(12), u32(ESCALA), u32(dur), u16(21956), zeros(2)), caixa('hdlr', zeros(8), letras('vide'), zeros(12), letras('video'), [0]), minf);
      const tkhd = caixa('tkhd', u32(3), zeros(8), u32(1), zeros(4), u32(dur), zeros(16), MATRIZ, u32(larg * 65536), u32(alt * 65536));
      const mvhd = caixa('mvhd', zeros(12), u32(ESCALA), u32(dur), u32(65536), u16(256), zeros(10), MATRIZ, zeros(24), u32(2));
      return caixa('moov', mvhd, caixa('trak', tkhd, mdia));
    };
    const ftyp = caixa('ftyp', letras('isom'), u32(512), letras('isomiso2avc1mp41'));
    const cab = ftyp.length + moov(0).length + 8;
    const dados = quadros.reduce(function (s, q) { return s + q.dados.length; }, 0);
    return new Blob([ftyp, moov(cab), new Uint8Array(u32(dados + 8).concat(letras('mdat')))].concat(quadros.map(function (q) { return q.dados; })), { type: 'video/mp4' });
  }
`;
