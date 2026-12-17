// Galeria própria (#234/#235). Nos álbuns PÚBLICOS abre a todos, sem login e
// sem o portão do Drive; nos de família e privados, só com o passe que o
// portão emite depois da declaração de acesso (cookie assinado "galeria",
// 12 h, preso a /galeria/<slug>). Álbuns "Em breve" seguem fechados (404).
// A faixa do dono e o ?atualizar só valem para o dono logado
// (ver handleGaleriaPagina).
//
// O que ela faz melhor que a pasta do Drive:
//  - grade justificada com a proporção REAL de cada foto (nada cortado, nada
//    de nome de arquivo poluindo), seções por subpasta;
//  - visualizador em tela cheia (PhotoSwipe, vendorizado em vendor/) que pede
//    ao Google a largura exata da tela em pixels FÍSICOS e, a cada zoom, a
//    próxima — até o original (srcset + o `sizes` que o PhotoSwipe atualiza);
//  - dois downloads por foto, os DOIS byte a byte e com o nome exato do Drive
//    (o site não altera arquivo): "tamanho máximo" (o original) e "para redes"
//    (o arquivo de mesmo nome da pasta do Instagram do projeto, já pronto —
//    só aparece nas fotos que têm par lá). Android e computador: download
//    comum. iPhone/iPad: "Salvar no Fotos" (a folha do sistema com o arquivo,
//    um toque até o app Fotos) e "Baixar arquivo" (vai para o app Arquivos);
//  - favoritas (o coração), lembradas no aparelho, que se baixam ou viram
//    link juntas (v4.4.0: o antigo modo "Selecionar" foi juntado a elas), e
//    link direto para cada
//    foto (?foto=código; o #foto= antigo também abre).
//
// As fotos vêm do lh3 do Google (sem chave). Os downloads passam pelo proxy
// /galeria/<slug>/baixar/<id>, que só entrega arquivo que está na pasta do
// projeto (ou na do Instagram dele). A chave da Drive API nunca chega a esta
// página.

import { escape, jsonParaScript, marcaDoAlbum, baseDaGaleria, enderecoDoEvento, enderecoDoAlbum, safeUrl, formatDatePT, fontFaceCSS, fontFaceAlbumCSS, fontPreloadHTML, photoPreconnectHTML, navegacaoFluidaHTML, socialMetaHTML, ogImageFor, previewDescription, isRestrictedAccess, PERSON_LD } from '../utils.js';
import { VENDOR } from '../content/vendor.js';
import { PALETA_ALBUM as P, GALERIA_LARGURAS, GALERIA_LARGURAS_GRADE, MINIATURA_DPR_DEGRAUS, fatorMiniatura, GALERIA_MINIATURA_TENTATIVAS, TURNSTILE_SITE_KEY, AUTOR_PADRAO, AQUECE_LARGURAS, EPOCA_CRIADA_MS, NOVAS_SESSAO_MIN, ROSTO_LIMIAR, ROSTO_TENTATIVAS_NO_PICO } from '../config.js';
import { ehVideo, ordemDosAutores } from '../drive.js';
import { ZIP_STORE_JS } from './zip-store.js';
import { BAIXAR_MODO_JS } from './baixar-modo.js';
import { botaoDeAjudaHTML, BOTAO_AJUDA_CSS } from './botao-ajuda.js';
import { honeypotFieldHTML, HONEYPOT_CSS, ASSINATURA_CURTA_LEN } from '../security.js';
import { urlLh3, descreveRenovacao } from '../drive.js';
import { urlFoto } from '../foto-rota.js';
import { nomesDaListagem } from '../nomes.js';
import { rotuloDoPeriodo } from './album.js';
import { faixaDestaqueHTML, contagemDestaqueHTML, DESTAQUE_CSS } from './destaque.js';
import { navegadorEmbutidoHTML } from './navegador-embutido.js';
import { SCRIPT_ROSTO, ROSTO_CSS, rostoHTML, SCRIPT_BUSCA, BUSCA_CSS, buscaHTML, SCRIPT_VISOR, VISOR_CSS } from './indice-comum.js';

// Álbum com domínio próprio (Entre Nós): a página do evento usa a paleta da
// apresentação do álbum, escura e com o amarelo do Santa, em qualquer tema do
// aparelho (v3.7.6). `:root:root` vence o :root claro do prefers-color-scheme.
const TEMA_ALBUM = `
    :root:root{
      --bg-page:${P.bg}; --text:${P.txt}; --text-2:${P.txt2}; --text-muted:${P.mudo}; --text-dim:${P.dim};
      --bg-card:${P.card}; --bg-card-2:${P.card2}; --esqueleto:${P.esqueleto}; --border:${P.borda}; --accent:${P.sol}; --accent-text:#141a33;
      --warn-bg:#1d1606; --warn-border:#4a3a12; --warn-text:#f0b46a;
      --err-bg:#1a0a0a; --err-border:#2e1a1a; --err-text:#e0a0a0;
      color-scheme:dark;
    }
    :root:root body,:root:root .pswp__g-legenda,:root:root .pswp__g-legenda .g-leg-autor,:root:root .g-vid-dur,:root:root .g-rem-link,:root:root .pswp__button--g-baixar-grande{font-family:'Open Sans',sans-serif}
    ::selection{background:var(--accent);color:var(--accent-text)}
    :root:root .g-dono b,:root:root .g-previa b{color:var(--text-2);border-color:var(--text-dim);letter-spacing:0;text-transform:none;font-size:.75rem}
    :root:root .g-t .g-nova{letter-spacing:0;text-transform:none;font-size:.75rem;font-weight:600;background:rgba(0,0,0,.7);color:#fff}
    :root:root .g-t .g-live,:root:root .g-t .g-oc{letter-spacing:0;text-transform:none;font-size:.75rem;font-weight:600}
    :root:root .g-t.sem-mini::after{letter-spacing:.02em}
    .g-fim{display:flex;flex-direction:column;align-items:center;padding:2.5rem var(--pad) 3rem}
    ${BOTAO_AJUDA_CSS}
    .g-fim a{display:inline-flex;align-items:center;min-height:44px;color:var(--text-muted);font-size:.85rem;text-decoration:underline;text-underline-offset:3px}`;

/**
 * O período das fotos de uma listagem, pelas datas de captura: [AAAAMM, AAAAMM]
 * (o mesmo de `p` no resumo do capítulo), ou null.
 * @param {import('../drive.js').ListagemDrive | null} listagem
 * @returns {[number, number] | null}
 */
function periodoDaListagem(listagem) {
  if (!listagem) return null;
  let min = 0, max = 0;
  for (const sec of listagem.secoes) for (const f of sec.fotos) {
    const hora = Number(f[6]) || 0;
    if (hora <= 19000101000000) continue;
    const m = Math.floor(hora / 1e8);
    if (!min || m < min) min = m;
    if (m > max) max = m;
  }
  return min ? [min, max] : null;
}

const SITE_URL = 'https://fotos.lucafchala.com';
// Quantas fotos o JSON-LD descreve como ImageObject. Poucas: o sitemap de
// imagens (/sitemap-galeria-<slug>.xml) é quem lista todas; aqui é só o
// bastante para o buscador ligar fotos, galeria e autor sem inchar o HTML.
const LD_FOTOS = 12;

/** @param {string} source */
const vendorPath = source => {
  const v = VENDOR.find(x => x.source === source);
  if (!v) throw new Error(`vendor ausente: ${source}`);
  return v.path;
};

// O conserto de cada erro, escrito para o dono — é ele quem vê esta página.
/** @type {Record<string, { titulo: string, passos: string[] }>} */
const CONSERTOS = {
  'chave-ausente': {
    titulo: 'Falta conectar o site ao Google Drive',
    passos: [
      'Abra <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener">a Google Drive API no Google Cloud</a> (crie um projeto se for o primeiro) e clique em <strong>Ativar</strong>.',
      'Em <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credenciais</a>: <strong>Criar credenciais → Chave de API</strong>.',
      'Edite a chave: em <strong>Restrições de API</strong>, marque só a <strong>Google Drive API</strong>. Em restrição de aplicativo, deixe <strong>Nenhuma</strong> (o servidor da Cloudflare não tem IP fixo).',
      'Guarde a chave como segredo do site: <code>npx wrangler secret put GOOGLE_DRIVE_API_KEY</code> (ou no painel da Cloudflare: Workers → fotos → Configurações → Variáveis e segredos → Adicionar → tipo Segredo).',
      'Recarregue esta página.',
    ],
  },
  'chave-invalida': {
    titulo: 'O Google recusou a chave',
    passos: [
      'Confira em <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credenciais</a> se a chave ainda existe.',
      'Grave de novo, sem espaço sobrando: <code>npx wrangler secret put GOOGLE_DRIVE_API_KEY</code>.',
    ],
  },
  'chave-restrita': {
    titulo: 'A chave está restrita de um jeito que bloqueia o site',
    passos: [
      'Na chave, em <strong>Restrições de aplicativo</strong>, escolha <strong>Nenhuma</strong> — restrição por site ou IP bloqueia o servidor.',
      'Em <strong>Restrições de API</strong>, a <strong>Google Drive API</strong> precisa estar marcada.',
    ],
  },
  'api-desligada': {
    titulo: 'A Google Drive API está desligada nesse projeto',
    passos: [
      'Ative em <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener">Google Drive API → Ativar</a>, no MESMO projeto da chave. Leva até alguns minutos para valer.',
    ],
  },
  'pasta-inacessivel': {
    titulo: 'O Drive não deixou ler esta pasta',
    passos: [
      'No Drive, na pasta do projeto: <strong>Compartilhar → Acesso geral → Qualquer pessoa com o link</strong> (Leitor) — é o mesmo que o visitante já usa hoje.',
      'Confira se o link no cadastro do projeto (painel → Editar) é o da pasta, e não o de uma foto.',
    ],
  },
  'sem-pasta': {
    titulo: 'Este projeto não tem uma pasta do Drive reconhecível',
    passos: [
      'No painel, edite o projeto e cole no link do Drive o endereço da <strong>pasta</strong> (drive.google.com/drive/folders/…).',
    ],
  },
  limite: {
    titulo: 'O Google limitou as consultas por um momento',
    passos: ['Espere alguns minutos e recarregue.'],
  },
  // Primeira leitura desta pasta (ou depois de um longo intervalo) já em curso
  // por outro visitante: nada a consertar, só esperar (a página se recarrega).
  carregando: {
    titulo: 'Carregando as fotos…',
    passos: [],
  },
  falha: {
    titulo: 'O Google Drive não respondeu',
    passos: ['Recarregue em instantes. Se continuar, veja /api/healthz e o status do Google Workspace.'],
  },
};

/**
 * As assinaturas das fotos de uma seção, juntas (ver `as` nos dados da página).
 * @param {import('../drive.js').FotoDrive[]} fotos
 * @param {(id: string) => string} assina dá `<slug>.<assinatura>`, ou só o slug
 */
function assinaturasDaSecao(fotos, assina) {
  const crua = /** @type {any} */ (assina).crua;
  const partes = typeof crua === 'function'
    ? fotos.map(f => crua(f[0]))
    : fotos.map(f => { const k = assina(f[0]); const p = k.indexOf('.'); return p < 0 ? '' : k.slice(p + 1); });
  if (!partes.some(Boolean)) return '';
  return partes.map(a => (a.length === ASSINATURA_CURTA_LEN ? a : ' '.repeat(ASSINATURA_CURTA_LEN))).join('');
}

/**
 * @param {{
 *   event: import('../utils.js').Evento,
 *   listagem: import('../drive.js').ListagemDrive | null,
 *   erro: { codigo: string, mensagem: string } | null,
 *   nonce: string,
 *   dono?: boolean,
 *   ocultas?: string[],
 *   pendentes?: string[],
 *   formToken?: string,
 *   indexavel?: boolean,
 *   redes?: Map<string, import('../drive.js').FotoDrive>,
 *   avisoRedes?: { mensagem: string, parcial: boolean } | null,
 *   listagemBruta?: import('../drive.js').ListagemDrive | null,
 *   capituloNome?: string,
 *   capitulo?: { slug: string, nome: string, anterior: { slug: string, nome: string } | null, proximo: { slug: string, nome: string } | null, eventos?: { slug: string, nome: string, ano?: string }[] } | null,
 *   host?: string,
 *   assina?: (id: string) => string,
 *   fotoDoLink?: string,
 *   dataDoEvento?: { atual: string, auto: string } | null,
 *   destaque?: import('../utils.js').Evento | null,
 *   acessoComo?: string,
 *   rosto?: { token: string, idx?: number } | null,
 *   busca?: boolean,
 * }} p
 */
// `indexavel` (padrão false, o lado seguro): a página pode ir para o Google —
// quem decide é handleGaleriaPagina (álbum público e listado, visitante, fora
// da prévia, com fotos). Com false, sai o noindex de antes.
// `pendentes` (só o dono): as ocultas que foram escondidas A PEDIDO de um
// visitante e esperam decisão — ganham o selo "Oculta a pedido".
// `formToken` (só o visitante): o token do formulário "Pedir remoção desta
// foto", assinado por handleGaleriaPagina; vazio quando o site não tem
// SIGNING_SECRET (o servidor então também não confere).
// `listagemBruta` + `capituloNome`: só para "nomes amigáveis" (nomes.js) — a
// listagem COM as ocultas, de onde sai a numeração, e o nome do capítulo.
// `capitulo` (galeria por capítulos): a página é a de UM capítulo, com a
// navegação para o índice e para os vizinhos. Hrefs sempre montados aqui, de
// slugs que o servidor validou.
// Sem link para a pasta no Drive (v3.7.2): com atalhos e subpastas o Drive não
// junta tudo, e quem não é dono da pasta de destino não entra. "Baixar tudo"
// baixa pelo próprio site. Só a faixa do dono mantém "Abrir no Drive".
// `redes` (id da foto da galeria → arquivo da pasta do Instagram, ver casaRedes
// em drive.js): as fotos que têm "para redes". Só tamanho e nome vão para a
// página — o id do arquivo do Instagram nunca sai do servidor.
export function galeriaHTML({ event, listagem, erro, nonce, dono = true, ocultas = [], pendentes = [], formToken = '', indexavel = false, redes = new Map(), avisoRedes = null, listagemBruta = null, capituloNome = '', capitulo = null, host = '', assina = () => '', fotoDoLink = '', dataDoEvento = null, destaque = null, acessoComo = '', rosto = null, busca = false }) {
  const titulo = String(event.title || event.slug || '');
  const slug = String(event.slug || '');
  const drive = safeUrl(event.driveUrl);
  const total = listagem ? listagem.total : 0;
  const quando = listagem
    ? new Date(listagem.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '';

  // Na página de UM evento (capítulo), a data é o período das fotos dele
  // ("jun – set 2025", "2024 – 2026"), não a data do projeto (v3.7.6).
  const dataEvento = capitulo
    ? rotuloDoPeriodo(periodoDaListagem(listagem) || undefined)
    : (event.date ? formatDatePT(String(event.date)) : '');
  // Fotos e vídeos (item 1f): "12 fotos e 2 vídeos". Sem vídeo, o texto de
  // sempre ("12 fotos"). `total` conta os dois.
  const nVideos = listagem ? listagem.secoes.reduce((n, sc) => n + sc.fotos.filter(ehVideo).length, 0) : 0;
  const nFotos = total - nVideos;
  const contagem = [
    nFotos || !nVideos ? (nFotos === 1 ? '1 foto' : `${nFotos} fotos`) : '',
    nVideos ? (nVideos === 1 ? '1 vídeo' : `${nVideos} vídeos`) : '',
  ].filter(Boolean).join(' e ');
  const meta = listagem && total ? [dataEvento, contagem].filter(Boolean).join(' · ') : dataEvento;
  // Só o dono vê (#319): pasta de fotógrafo fora dos Créditos vira chip.
  const secoesDePasta = dono ? pastasQueViraramSecao(listagem) : [];

  // SEO (decisão do dono, 29/10/2026): título e descrição próprios de cada
  // galeria, canonical, cartão de link com a capa e JSON-LD ligado ao mesmo
  // Person (@id) do resto do site.
  // Álbum com domínio próprio: a marca dele (ícone, aba, cartão), não a do fotos (v3.7.1).
  const marca = marcaDoAlbum(slug);
  const tituloPagina = marca
    ? (capitulo ? `${capitulo.nome} · ${titulo}` : titulo)
    : `Fotos de ${titulo}${capitulo ? ` — ${capitulo.nome}` : ''}${dataEvento ? ` — ${dataEvento}` : ''}`;
  // Links curtos no domínio do álbum (v3.8.3): "entrenos2026.com/piauifut".
  const base = baseDaGaleria(slug, host);
  const caminhoBase = base || '/';
  // Busca pelo rosto e nas fotos na galeria de PÁGINA ÚNICA (6.5.0): até aqui
  // só o índice dos capítulos as tinha, e um projeto de um evento só (a festa
  // de formatura) ficava sem elas. Quem decide se valem é o servidor
  // (buscaRostoAtiva, buscaTextoAtiva); na página de um capítulo, elas
  // continuam no índice.
  const comRosto = !!rosto && !capitulo && !!listagem && total > 0 && !isRestrictedAccess(event);
  const comBusca = !!busca && !capitulo && !!listagem && total > 0 && !isRestrictedAccess(event);
  // Álbum com domínio próprio: o endereço de lá (canonical e cartão de link).
  const urlPagina = capitulo ? enderecoDoEvento(slug, capitulo.slug) : enderecoDoAlbum(slug);
  const todasFotos = listagem ? listagem.secoes.flatMap(s => s.fotos) : [];
  // Autores da listagem (índice 0 = padrão) e os que de fato têm foto na
  // página (sem as ocultas, para o visitante): só com mais de um aparece a
  // linha "Fotos: A, B e C" e o filtro por fotógrafo.
  const autores = listagem && Array.isArray(listagem.aut) && listagem.aut.length ? listagem.aut : [AUTOR_PADRAO];
  const autoresUsados = [...new Set(todasFotos.map(f => f[5] || 0))].sort((a, b) => a - b);
  const variosAutores = autoresUsados.length > 1;
  const linhaAutores = variosAutores ? `Fotos: ${listaComE(autoresUsados.map(i => autores[i] || AUTOR_PADRAO))}` : '';
  // O crédito no topo da página (v3.7.1, pedido do dono: mais destaque para
  // quem fotografou): sempre que há foto, mesmo com um fotógrafo só.
  const ordemAutores = ordemDosAutores(autores, event.galeriaCreditos);
  const nomesDosAutores = autoresUsados.map(i => autores[i] || AUTOR_PADRAO);
  // O alt de cada foto, igual ao do script da página: "<evento> — foto i de n".
  const altFoto = (/** @type {number} */ i) => `${titulo} — foto ${i + 1} de ${total}`;
  const altItem = (/** @type {import('../drive.js').FotoDrive} */ f, /** @type {number} */ i) =>
    ehVideo(f) ? `${titulo} — vídeo ${i + 1} de ${total}` : altFoto(i);
  // Cartão de link (WhatsApp, Telegram, redes): o nome de quem fez o quê vem
  // junto da contagem ("12 fotos · Fotos: Ana e Bruno"); o título de um
  // capítulo é "<Capítulo> · <Projeto>"; a capa do capítulo é a primeira foto
  // DELE (a listagem do visitante já vem sem as ocultas), e só sem foto cai na
  // capa do projeto. Fora de capítulos, a capa é a do projeto e, sem ela, a
  // primeira foto da pasta. Do lh3, sem passar pelo Worker — o robô do cartão
  // não gasta cota nossa. Álbum família/privado só abre com o passe do portão
  // (um robô recebe 404), e MESMO com o passe o cartão sai genérico: sem capa
  // nem nome de capítulo.
  // O evento só para aprovados (v6.3.0) também: o robô do cartão nunca chega
  // aqui (sem cookie, vê o cadeado), mas a página aberta por quem tem acesso
  // não leva foto nenhuma no cartão, para nada sair num compartilhamento.
  const restrito = isRestrictedAccess(event) || event.accessType === 'aprovacao';
  const creditoDoCartao = variosAutores
    ? linhaAutores
    : autoresUsados.length === 1 && autores[autoresUsados[0]] && autores[autoresUsados[0]] !== AUTOR_PADRAO ? `Fotos: ${autores[autoresUsados[0]]}` : '';
  const descricao = restrito
    ? previewDescription([], `Galeria de fotos de ${titulo}.`)
    : previewDescription(
      [dataEvento, listagem && total ? contagem : '', creditoDoCartao],
      `Galeria de fotos de ${titulo}${capitulo ? ` (${capitulo.nome})` : ''}, por Luca F. Chala. Veja em tela cheia e baixe para as redes ou no tamanho original.`,
    );
  const primeiraFoto = todasFotos.find(f => !ehVideo(f));
  const capaDaFoto = primeiraFoto ? urlLh3(primeiraFoto[0], 1600) : '';
  // Link de UMA foto (v3.9.0, "?foto=" com o código curto da foto): o cartão
  // do WhatsApp mostra aquela foto, não a capa. Só foto desta lista (a do
  // visitante já vem sem as ocultas), nunca em álbum restrito.
  const fotoDoCartao = restrito ? undefined : fotoDaLista(todasFotos, fotoDoLink);
  const capaDoCartao = restrito ? '' : fotoDoCartao ? urlLh3(fotoDoCartao[0], 1600) : capitulo ? capaDaFoto || event.thumbnailUrl || '' : event.thumbnailUrl || capaDaFoto;
  const ogImage = ogImageFor(capaDoCartao);
  const nomeDoCartao = capitulo ? `${capitulo.nome} · ${titulo}` : tituloPagina;
  const tituloDoCartao = restrito ? `Fotos de ${titulo}` : fotoDoCartao ? `Uma foto de ${capitulo ? capitulo.nome : titulo}` : nomeDoCartao;
  const jsonLd = todasFotos.length ? {
    '@context': 'https://schema.org',
    '@type': 'ImageGallery',
    '@id': `${urlPagina}#galeria`,
    name: tituloPagina,
    url: urlPagina,
    inLanguage: 'pt-BR',
    description: descricao,
    author: PERSON_LD,
    isPartOf: { '@type': 'PhotoGallery', name: titulo, url: `${SITE_URL}/${slug}` },
    ...(ogImage.url ? { image: ogImage.url } : {}),
    ...(event.date ? { datePublished: event.date } : {}),
    numberOfItems: total,
    associatedMedia: todasFotos.slice(0, LD_FOTOS).map((f, i) => {
      const nomeAutor = autores[f[5] || 0] || AUTOR_PADRAO;
      if (ehVideo(f)) {
        // Vídeo (item 1f): o player é o do próprio site, aberto pela página
        // com `?foto=`. Nada de endereço do Drive aqui (o dono pediu a
        // galeria sem link para o Drive, nem nos dados para buscadores).
        return {
          '@type': 'VideoObject',
          name: altItem(f, i),
          thumbnailUrl: urlLh3(f[0], 800),
          url: `${urlPagina}?foto=${encodeURIComponent(f[0])}`,
          ...(event.date ? { uploadDate: event.date } : {}),
          ...(f[7] ? { duration: duracaoIso(/** @type {number} */ (f[7])) } : {}),
          creator: nomeAutor === AUTOR_PADRAO ? PERSON_LD : { '@type': 'Person', name: nomeAutor },
          creditText: nomeAutor,
        };
      }
      return {
        '@type': 'ImageObject',
        contentUrl: urlLh3(f[0], Math.min(f[1] || 1600, 1600)),
        name: altFoto(i),
        // O Luca segue ligado ao Person (@id) do resto do site; os demais
        // autores são uma Person só com o nome (não há página deles aqui).
        creator: nomeAutor === AUTOR_PADRAO ? PERSON_LD : { '@type': 'Person', name: nomeAutor },
        creditText: nomeAutor,
      };
    }),
  } : null;

  // Pré-carga da miniatura do LCP no celular (até 430 px): lá a primeira foto,
  // se for deitada, ocupa a linha inteira — largura conhecida antes do script
  // (a da tela menos o --pad), então o navegador escolhe no srcset o MESMO
  // degrau que a <img> vai pedir. Só WebP (type): quem não decodifica ignora a
  // dica e segue o caminho de sempre. Foto em pé divide a linha: sem dica.
  // v4.4.0: a grade abre na densidade CHEIA da tela (o teto de 2× só entra
  // se o aparelho travar, depois da primeira tela): a pré-carga pede a largura
  // da linha × o DPR real, o mesmo arquivo que a <img> do script pede.
  const sizesPreload = 'calc(100vw - 2 * max(12px, 3vw))';
  const lcp = todasFotos[0];
  const preloadLcp = lcp && !ehVideo(lcp) && lcp[1] > 0 && lcp[2] > 0 && lcp[1] / lcp[2] >= 1.36
    ? `<link rel="preload" as="image" type="image/webp" fetchpriority="high" media="(max-width: 430px)" imagesrcset="${escape(GALERIA_LARGURAS_GRADE.map(x => `${urlFoto(lcp[0], x, assina)} ${x}w`).join(', '))}" imagesizes="${escape(sizesPreload)}">`
    : '';

  const fileiraPronta = listagem ? primeiraFileiraHTML(listagem, assina) : '';

  const conserto = erro ? (CONSERTOS[erro.codigo] || CONSERTOS.falha) : null;
  const avisos = [];
  if (listagem && listagem.truncada) {
    avisos.push('Lista parcial: pastas muito grandes ou subpastas além de dois níveis ficam de fora — o Drive continua com tudo.');
    // Só o dono vê a sugestão: pasta com muitos eventos cabe melhor em capítulos.
    if (dono && !capitulo && !event.galeriaCapitulos) {
      avisos.push('Dica: ligue "Galeria por capítulos" no projeto (painel → Mais opções). Cada subpasta vira uma página própria e a lista deixa de ser cortada.');
    }
  }

  // Atalho cujo destino o Drive não abre (v3.6): só o dono vê, com o conserto.
  if (dono && listagem && listagem.sa) {
    avisos.push(`${listagem.sa === 1 ? 'Um atalho' : `${listagem.sa} atalhos`} desta pasta ${listagem.sa === 1 ? 'aponta' : 'apontam'} para uma pasta que o site não consegue abrir. No Drive, compartilhe a pasta de destino como "Qualquer pessoa com o link: Leitor".`);
  }
  // Só o dono vê o motivo de "para redes" estar desligado ou parcial.
  if (dono && avisoRedes) avisos.push(avisoRedes.mensagem);
  // Cada foto: [id, largura, altura, nome, bytes] e, se tem versão na pasta do
  // Instagram, mais [bytes] ou [bytes, nome] (o nome só quando difere do original).
  let comRedes = 0;
  // Nomes amigáveis: calculados na listagem BRUTA (a do servidor, com as
  // ocultas) — o visitante recebe a lista sem elas, mas a numeração e as
  // colisões têm de ser as do download. Por isso `listagemBruta`.
  const nomes = event.nomesAmigaveis && listagem && listagemBruta
    ? nomesDaListagem(listagemBruta, { titulo, capitulo: capituloNome || '' })
    : null;
  // Forma na página: [id, l, a, nome, bytes, redes, nomeRedes, autor] —
  // `redes` = bytes da versão "para redes" ou -1 quando não há; `nomeRedes` só
  // quando difere do original; `autor` = índice em `autores`. Os finais
  // padrão (nome igual, autor 0) não vão: a lista de 6000 fotos continua curta.
  // Com "nomes amigáveis" ligado, mais um: a cauda do nome do arquivo (ver
  // nomes.js), que a página junta ao prefixo da seção e à extensão.
  // Item 1f: um vídeo (número = duração em segundos) ou um Live Photo (lista
  // [id, nome, bytes] do vídeo dele) leva o `extra` no fim, o que obriga os
  // campos do meio — só então.
  const fotoDaPagina = (/** @type {import('../drive.js').FotoDrive} */ f) => {
    const r = redes.get(f[0]);
    const autor = f[5] || 0;
    const extra = f[7];
    const temExtra = extra != null;
    // Item j (#250): minutos desde cr0 em que a foto chegou à pasta (só as recentes).
    const criada = f[8] || 0;
    if (r) comRedes++;
    const cauda = nomes ? nomes.cauda[f[0]] || '' : '';
    if (!r && !autor && !cauda && !temExtra && !criada) return f.slice(0, 5);
    const nomeRedes = r && r[3] !== f[3] ? r[3] : '';
    /** @type {any[]} */
    const out = [...f.slice(0, 5), r ? r[4] : -1];
    if (nomeRedes || autor || cauda || temExtra || criada) out.push(nomeRedes);
    if (autor || cauda || temExtra || criada) out.push(autor);
    if (cauda || temExtra || criada) out.push(cauda);
    if (temExtra || criada) out.push(temExtra ? extra : null);
    if (criada) out.push(criada);
    return out;
  };

  const dados = listagem ? {
    slug,
    // Evento só para aprovados (v6.3.0): sem o player do Drive como reserva
    // do vídeo — ele abriria o arquivo no Google, fora do cadeado.
    ...(event.accessType === 'aprovacao' ? { semDrive: true } : {}),
    cap: capitulo ? capitulo.slug : '',
    capNome: capitulo ? capitulo.nome : '',
    // Só o dono: a capa escolhida deste evento (o botão "Usar como capa").
    capa: dono && capitulo && event.capasEventos && typeof event.capasEventos[capitulo.slug] === 'string' ? event.capasEventos[capitulo.slug] : '',
    // Só o dono: os ids da faixa da página do projeto (#249), na ordem marcada.
    faixa: dono && Array.isArray(event.faixaFotos) ? event.faixaFotos : [],
    titulo,
    // `as` (v3.8.8): a assinatura do endereço de cada foto (/f/, foto-rota.js),
    // todas juntas e na ordem de `fotos`, ASSINATURA_CURTA_LEN caracteres cada
    // (6 mil fotos = 48 KB; num campo por foto seriam 66 KB). Foto sem
    // assinatura leva espaços; sem o segredo no Worker, '' (nenhuma).
    secoes: listagem.secoes.map(s => ({ ...nomeDaSecao(s), fotos: s.fotos.map(fotoDaPagina), as: assinaturasDaSecao(s.fotos, assina) })),
    autores,
    // A ordem dos botões do filtro de fotógrafo (índices de `autores`).
    ordemAutores,
    // Prefixo do nome do arquivo de cada seção (na ordem de `secoes`).
    amigavel: nomes && listagemBruta ? listagem.secoes.map(sec => nomes.pre[listagemBruta.secoes.findIndex(b => b.caminho === sec.caminho)] || '') : null,
    // Fotos novas (#250): a origem dos minutos de f[10] e a duração da sessão.
    cr0: EPOCA_CRIADA_MS,
    sessao: NOVAS_SESSAO_MIN,
    larguras: GALERIA_LARGURAS,
    lbTeto: Math.max(...AQUECE_LARGURAS),
    grade: GALERIA_LARGURAS_GRADE,
    // A escada do teto de densidade das miniaturas (ver fatorMiniatura).
    dpr: MINIATURA_DPR_DEGRAUS.map(g => [g, fatorMiniatura(g)]),
    tentativasMini: GALERIA_MINIATURA_TENTATIVAS,
    // Só o dono recebe a lista do que está oculto (o visitante já recebe a
    // listagem sem essas fotos) e o botão de ocultar no visualizador.
    dono: !!dono,
    ocultas: dono ? ocultas : [],
    pendentes: dono ? pendentes : [],
    // "Pedir remoção desta foto": só para o visitante (o dono tem o "Ocultar").
    // A chave do Turnstile é pública; o script dele só carrega quando o
    // formulário abre.
    remocao: dono ? null : { token: formToken, ts: TURNSTILE_SITE_KEY },
    lightbox: vendorPath('vendor/photoswipe/photoswipe-lightbox.esm.min.js'),
    // O CSS do visualizador entra junto com ele (preparaLightbox), não no
    // <head>: lá ele bloqueava a primeira pintura da grade.
    css: vendorPath('vendor/photoswipe/photoswipe.css'),
    core: vendorPath('vendor/photoswipe/photoswipe.esm.min.js'),
  } : null;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="robots" content="${indexavel ? 'index,follow,max-image-preview:large' : 'noindex,nofollow'}">
  <meta name="theme-color" content="${marca ? P.bg : '#0a0a0a'}">${marca ? '\n  <meta name="color-scheme" content="dark">' : ''}
  <link rel="icon" type="image/svg+xml" href="${marca ? marca.icone : '/icon.svg'}">
  <link rel="apple-touch-icon" href="${marca ? marca.apple : '/apple-touch-icon.png'}">
  ${marca ? '' : '<link rel="manifest" href="/manifest.json">'}
  ${erro && erro.codigo === 'carregando' ? '<meta http-equiv="refresh" content="4">' : ''}
  <title>${escape(tituloPagina)}</title>
  <link rel="canonical" href="${escape(urlPagina)}">
  ${socialMetaHTML({
    title: tituloDoCartao,
    description: descricao,
    url: fotoDoCartao ? `${urlPagina}?foto=${encodeURIComponent(fotoDoLink)}` : urlPagina,
    image: ogImage.url,
    imageAlt: tituloDoCartao,
    imageWidth: ogImage.width,
    imageHeight: ogImage.height,
    ...(marca ? { siteName: marca.siteName } : {}),
  })}
  ${jsonLd ? `<script type="application/ld+json" nonce="${nonce}">${jsonParaScript(jsonLd)}</script>` : ''}
  ${marca ? '' : fontPreloadHTML()}
  ${photoPreconnectHTML()}
  ${preloadLcp}
  <style>
    ${marca ? fontFaceAlbumCSS() : fontFaceCSS()}
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    :root{
      --bg-page:#0a0a0a; --text:#f0ebe5; --text-2:#bbb; --text-muted:#999; --text-dim:#666;
      --bg-card:#141414; --bg-card-2:#1c1c1c; --esqueleto:#1d1d1d; --border:#262626; --accent:#c0a060; --accent-text:#0a0a0a;
      --warn-bg:#1d1606; --warn-border:#4a3a12; --warn-text:#d8b25a;
      --err-bg:#1a0a0a; --err-border:#2e1a1a; --err-text:#e0a0a0;
      --pad:clamp(12px,3vw,32px); --gap:5px; --topo:120px;
    --sai:cubic-bezier(.23,1,.32,1);
    }
    @media (prefers-color-scheme: light){
      :root{
        --bg-page:#f0ece8; --text:#1a1715; --text-2:#4a4744; --text-muted:#665f5b; --text-dim:#8a8480;
        --bg-card:#e5e1db; --bg-card-2:#fff; --esqueleto:#dcd7d0; --border:#ddd9d4; --accent:#7d5a22; --accent-text:#faf7f3;
        --warn-bg:#fdf3dc; --warn-border:#e8d1a0; --warn-text:#7a5a17;
        --err-bg:#fdecec; --err-border:#f2c6c6; --err-text:#8c1d18;
      }
    }
    ${marca ? TEMA_ALBUM : ''}
    @media (max-width:520px){ :root{ --gap:3px } }
    body{font-family:'Inter',sans-serif;background:var(--bg-page);color:var(--text);min-height:100vh;-webkit-text-size-adjust:100%}
    :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    a{color:inherit}
    .g-dono{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem;padding:.5rem var(--pad);font-size:.78rem;color:var(--text-muted);background:var(--bg-card);border-bottom:1px solid var(--border)}
    .g-dono a{color:var(--text-2);text-decoration:underline;text-underline-offset:2px;padding:.55rem 0}
    .g-dono a:hover{color:var(--text)}
    .g-dono b{font-weight:600;color:var(--accent);letter-spacing:.06em;text-transform:uppercase;font-size:.7rem;border:1px solid var(--accent);border-radius:4px;padding:.1rem .4rem}
    .g-dono .g-lista{margin-left:auto}
    .g-dono .g-dica-sec{flex-basis:100%;max-width:60ch;color:var(--text-2);font-size:.8125rem;line-height:1.5}
    .g-dono .g-ano{display:inline-flex;align-items:center;gap:.4rem}
    .g-dono select{min-height:36px;padding:0 .4rem;border-radius:6px;border:1px solid var(--border);background:var(--bg-page);color:var(--text);font:inherit}
    .g-top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg-page) 90%,transparent);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
    .g-top-l{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem 1.25rem;padding:.8rem var(--pad)}
    .g-tit{flex:1 1 14rem;min-width:0}
    .g-tit h1{font-size:clamp(1.05rem,2.4vw,1.5rem);font-weight:600;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .g-cap-nav{display:flex;flex-wrap:wrap;gap:.1rem .9rem;padding:.3rem var(--pad);font-size:.82rem;border-bottom:1px solid var(--border)}
    .g-evs{position:relative;display:flex;align-items:center;gap:.5rem;padding:.5rem var(--pad);border-bottom:1px solid var(--border)}
    .g-ev-seta{flex:none;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;border:1px solid var(--border);color:var(--text);font-size:1.5rem;line-height:1;text-decoration:none}
    span.g-ev-seta{border-color:transparent}
    .g-ev-menu{flex:1;min-width:0}
    .g-ev-menu>summary{list-style:none;display:flex;align-items:center;justify-content:center;gap:.6rem;min-height:44px;padding:0 1rem;border-radius:999px;border:1px solid var(--border);cursor:pointer;color:var(--text)}
    .g-ev-menu>summary::-webkit-details-marker{display:none}
    .g-ev-menu>summary::after{content:"";flex:none;width:.45rem;height:.45rem;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-2px) rotate(45deg)}
    .g-ev-menu[open]>summary::after{transform:translateY(2px) rotate(-135deg)}
    .g-ev-nome{font-weight:600;font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    .g-ev-n{flex:none;font-size:.78rem;color:var(--text-muted)}
    .g-ev-lista{position:absolute;left:var(--pad);right:var(--pad);top:calc(100% - .2rem);z-index:30;max-width:32rem;margin:0 auto;max-height:min(30rem,calc(100vh - 5.5rem));max-height:min(30rem,calc(100svh - 5.5rem));overflow-y:auto;padding:.4rem;border-radius:16px;border:1px solid var(--border);background:var(--bg-card);box-shadow:0 18px 40px rgba(0,0,0,.35);display:flex;flex-direction:column}
    .g-ev{display:flex;align-items:center;min-height:44px;padding:0 .9rem;border-radius:10px;color:var(--text-2);font-size:.92rem;text-decoration:none}
    .g-ev[aria-current="page"]{background:var(--accent);color:var(--accent-text);font-weight:600}
    .g-ev-todos{color:var(--text);font-weight:600;border-bottom:1px solid var(--border);border-radius:10px 10px 0 0;margin-bottom:.2rem}
    .g-ev-ano{display:block;padding:.7rem .9rem .25rem;font-size:.75rem;font-weight:600;letter-spacing:.02em;color:var(--text-muted)}
    @media (hover:hover){.g-ev:not([aria-current]):hover{background:var(--border);color:var(--text)}.g-ev-seta:hover,.g-ev-menu>summary:hover{border-color:var(--text-muted)}}
    .g-cap-nav.g-cap-fim{border-bottom:0;border-top:1px solid var(--border);margin-top:1.5rem;padding:.6rem var(--pad) 1.5rem}
    .g-cap-a{display:inline-flex;align-items:center;gap:.3rem;min-height:44px;min-width:44px;max-width:100%;color:var(--text-2);text-decoration:none}
    .g-cap-a:hover{color:var(--text);text-decoration:underline}
    .g-cap-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:min(60vw,22rem)}
    .g-cap-p{margin-left:auto}
    .g-meta{font-size:.8rem;color:var(--text-muted);margin-top:.15rem}
    .g-autores{font-size:1.0625rem;font-weight:600;color:var(--text);margin-top:.5rem;line-height:1.35}
    .g-top .g-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text);font-weight:600}
    .g-autores-k{display:inline-block;margin-right:.35rem;font-size:.875rem;font-weight:600;letter-spacing:0;color:var(--accent)}
    .g-acoes{display:flex;flex-wrap:wrap;gap:.5rem}
    .g-btn{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;font:inherit;font-size:.85rem;font-weight:500;min-height:44px;padding:.5rem 1rem;border-radius:999px;border:1px solid var(--border);background:var(--bg-card-2);color:var(--text);text-decoration:none;cursor:pointer;white-space:nowrap;transition:transform .12s cubic-bezier(.23,1,.32,1),border-color .12s}
    .g-btn:active{transform:scale(.97)}
    .g-btn[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
    .g-chips{display:flex;gap:.5rem;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding:0 var(--pad) .7rem}
    .g-chips::-webkit-scrollbar{display:none}
    .g-chips-grupo{flex:none;display:inline-flex;gap:.5rem;padding-left:.5rem;border-left:1px solid var(--border)}
    .g-chips-grupo:first-child{padding-left:0;border-left:0}
    .g-chips[hidden]{display:none}
    .g-chip{flex:none;display:inline-flex;align-items:center;gap:.45rem;font:inherit;font-size:.85rem;font-weight:500;min-height:44px;padding:.4rem .95rem;border-radius:999px;border:1px solid var(--border);background:var(--bg-card-2);color:var(--text-2);cursor:pointer;white-space:nowrap;transition:transform .12s cubic-bezier(.23,1,.32,1),background-color .15s,color .15s}
    .g-chip:active{transform:scale(.97)}
    .g-chip small{font-size:.75rem;color:var(--text-muted);font-variant-numeric:tabular-nums}
    .g-chip[aria-current="true"],.g-chip[aria-pressed="true"]{background:var(--text);border-color:var(--text);color:var(--bg-page)}
    .g-chip[aria-current="true"] small,.g-chip[aria-pressed="true"] small{color:inherit;opacity:.75}
    .g-chip-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
    @media (hover:hover){ .g-btn:hover,.g-chip:hover{border-color:var(--text-dim)} }
    .g-previa{margin:.9rem var(--pad) 0;font-size:.78rem;color:var(--text-muted);display:flex;gap:.5rem;align-items:center}
    .g-previa b{font-weight:600;color:var(--accent);letter-spacing:.06em;text-transform:uppercase;font-size:.7rem;border:1px solid var(--accent);border-radius:4px;padding:.1rem .4rem}
    .g-aviso{margin:.75rem var(--pad) 0;padding:.7rem .9rem;border-radius:8px;font-size:.82rem;line-height:1.5;background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-text)}
    .g-vazio{max-width:40rem;margin:3rem auto;padding:1.5rem 1.6rem;text-align:center;color:var(--text-2);line-height:1.6}
    .g-vazio h2{font-size:1.1rem;margin-bottom:.4rem;color:var(--text)}
    .g-vazio p{font-size:.9rem}
    .g-erro{max-width:40rem;margin:3rem auto;padding:1.5rem 1.6rem;border-radius:12px;background:var(--err-bg);border:1px solid var(--err-border);color:var(--err-text);line-height:1.6}
    .g-erro h2{font-size:1.1rem;margin-bottom:.4rem;color:var(--text)}
    .g-erro p{font-size:.88rem;margin-bottom:.8rem}
    .g-erro ol{padding-left:1.2rem;font-size:.88rem;color:var(--text-2)}
    .g-erro li{margin-bottom:.45rem}
    .g-erro code{font-size:.8rem;background:var(--bg-card);padding:.1rem .35rem;border-radius:4px;color:var(--text)}
    .g-erro a{color:var(--text)}
    main{padding:1.25rem 0 6rem}
    /* 4.1.2: até o script montar a grade, ela ocupa ao menos uma tela; senão a navegação do fim e o rodapé aparecem na primeira tela e são empurrados para baixo. */
    .g-reserva{min-height:100vh;min-height:100svh}
    .g-sec{margin-bottom:2rem;content-visibility:auto;contain-intrinsic-size:auto 900px}
    .g-sec{scroll-margin-top:calc(var(--topo) + 8px)}
    .g-sec[hidden]{display:none}
    .g-sec-cab{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:0 var(--pad);margin-bottom:.7rem}
    .g-sec-cab.sem-titulo{display:none}
    .g-sec h2{font-size:.9375rem;letter-spacing:0;color:var(--text-2);font-weight:600}
    .g-grade{padding:0 var(--pad)}
    .g-linha{display:flex;gap:var(--gap);margin-bottom:var(--gap)}
    /* v4.4.0: a grade é feita de blocos de altura fixa; só os perto da tela
       têm miniaturas dentro (ver enche/esvazia). */
    .g-bloco{contain:layout style}
    .g-t:focus-visible{outline-offset:-3px}
    .g-t{position:relative;flex:none;height:100%;display:block;background:var(--esqueleto);overflow:hidden;border-radius:2px;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
    .g-t img{width:100%;height:100%;display:block;object-fit:cover;opacity:0;transition:opacity .2s ease-out}
    .g-t img.ok{opacity:1}
    /* A primeira linha (a do LCP) aparece sem esperar o fade do "load": com
       opacidade 0 o navegador nem conta a foto como pintada. */
    .g-t img[fetchpriority="high"]{opacity:1;transition:none}
    /* A primeira fileira que vem pronta do servidor (#253): só no celular, onde
       a conta do servidor (ver primeiraFileiraHTML) é a mesma do script. Cada
       miniatura cresce na proporção dela (--r), então a linha fecha justa sem
       saber a largura da tela; o script troca tudo pela grade de verdade. */
    .g-pre{display:none}
    @media (max-width:430px){ .g-pre{display:block} }
    .g-pre-linha .g-t{flex:var(--r) 1 0;aspect-ratio:var(--r);height:auto;min-width:0}
    @media (hover:hover){ .g-t:hover img.ok{filter:brightness(1.06)} }
    .g-fav{position:absolute;left:0;bottom:0;width:44px;height:44px;display:grid;place-items:center;color:#fff;opacity:0;pointer-events:none;transition:opacity .15s ease-out,transform .12s cubic-bezier(.23,1,.32,1)}
    /* O coração é um fundo em CSS, não um <svg> por miniatura: com centenas de
       fotos, eram dois elementos e um innerHTML a mais por foto na carga. */
    .g-fav::before{content:"";width:22px;height:22px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 20.5 10.9 19.5C6.2 15.3 3.5 12.8 3.5 9.7 3.5 7.3 5.4 5.5 7.7 5.5c1.6 0 3.2.8 4.3 2.1 1.1-1.3 2.7-2.1 4.3-2.1 2.3 0 4.2 1.8 4.2 4.2 0 3.1-2.7 5.6-7.4 9.8z' fill='none' stroke='%23fff' stroke-width='2'/%3E%3C/svg%3E") center/contain no-repeat;filter:drop-shadow(0 1px 3px rgba(0,0,0,.65))}
    .g-t.fav .g-fav{opacity:1}
    .g-t.fav .g-fav::before{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 20.5 10.9 19.5C6.2 15.3 3.5 12.8 3.5 9.7 3.5 7.3 5.4 5.5 7.7 5.5c1.6 0 3.2.8 4.3 2.1 1.1-1.3 2.7-2.1 4.3-2.1 2.3 0 4.2 1.8 4.2 4.2 0 3.1-2.7 5.6-7.4 9.8z' fill='%23ff6b86' stroke='%23ff6b86' stroke-width='2'/%3E%3C/svg%3E")}
    @media (hover:hover){
      .g-t:hover .g-fav,.g-t:focus-visible .g-fav{opacity:1;pointer-events:auto}
      .g-fav:active{transform:scale(.9)}
    }
    .g-t.oculta img.ok{opacity:.3}
    /* Item 1f: vídeo (play + duração) e Live Photo (LIVE) no canto de baixo à
       direita; miniatura que não carregou (HEIC/RAW sem prévia, vídeo ainda
       processando) vira um bloco com a extensão. */
    .g-t .g-nova{position:absolute;left:6px;top:6px;padding:.1rem .4rem;border-radius:4px;background:var(--accent);color:var(--accent-text);font-size:.62rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;pointer-events:none}
    .g-t.oculta .g-nova,.g-t.pendente .g-nova{display:none}
    .g-t .g-play,.g-t .g-live{position:absolute;right:6px;bottom:6px;display:inline-flex;align-items:center;gap:.3rem;padding:.18rem .5rem;border-radius:999px;background:rgba(0,0,0,.65);color:#fff;font-size:.72rem;font-weight:600;font-variant-numeric:tabular-nums;pointer-events:none}
    .g-t .g-live{font-size:.62rem;font-weight:700;letter-spacing:.12em}
    .g-t .g-play::before{content:"";border-left:7px solid #fff;border-top:5px solid transparent;border-bottom:5px solid transparent}
    /* Vídeo cuja miniatura do Drive é o 1º quadro, todo preto (o vídeo começa
       no escuro, como no FNUSC): em vez de um quadrado preto, um bloco com
       o play grande. A detecção é no navegador (ehEscura). */
    .g-t.g-escura{background:linear-gradient(135deg,var(--bg-card-2),var(--bg-card))}
    .g-t.g-escura img.ok{opacity:0}
    .g-t.g-escura::after{content:"";position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(0,0,0,.45) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M9 7v10l8-5z' fill='%23fff'/%3E%3C/svg%3E") center/24px no-repeat;pointer-events:none}
    .g-t.sem-mini{background:var(--bg-card-2)}
    .g-t.sem-mini img{display:none}
    .g-t.sem-mini::after{content:attr(data-ext);position:absolute;inset:0;display:grid;place-items:center;color:var(--text-muted);font-size:.8rem;font-weight:600;letter-spacing:.12em}
    .g-t .g-oc{position:absolute;left:6px;top:6px;padding:.15rem .45rem;border-radius:4px;background:rgba(0,0,0,.7);color:#fff;font-size:.68rem;font-weight:600;letter-spacing:.04em;text-transform:uppercase;display:none}
    .g-t.oculta .g-oc{display:block}
    .g-topo{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:calc(16px + env(safe-area-inset-bottom));z-index:6;width:44px;height:44px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--border);background:var(--bg-card-2);color:var(--text);cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.3);opacity:0;visibility:hidden;transform:translateY(8px);pointer-events:none;transition:opacity .15s ease-out,transform .15s var(--sai),visibility 0s .15s}
    .g-topo.on{opacity:1;visibility:visible;transform:none;pointer-events:auto;transition-delay:0s}
    .g-topo:active{transform:scale(.95)}
    .g-vendo .g-topo{display:none}
    .g-ajuda{padding:.5rem;min-width:44px}
    /* Celular: o Compartilhar vira só ícone (o aria-label diz o que é), para os
       quatro botões caberem numa linha só e as fotos subirem na tela. */
    @media (max-width:519px){
      .g-btn[data-acao="compartilhar"]{padding:.5rem;min-width:44px}
      .g-btn[data-acao="compartilhar"] span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    }
    .g-voltar{display:inline-flex;align-items:center;gap:.25rem;min-height:44px;font-size:.85rem;color:var(--text-muted);text-decoration:none;margin-bottom:.15rem}
    @media (hover:hover){ .g-voltar:hover{color:var(--text)} }
    /* Folha de download: por cima do visualizador (o PhotoSwipe usa z-index 100000). */
    .g-folha{position:fixed;inset:0;z-index:100010;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);opacity:1;transition:opacity .2s var(--sai),display .2s allow-discrete,overlay .2s allow-discrete}
    .g-folha[hidden]{display:none;opacity:0;transition-duration:.14s}
    @starting-style{ .g-folha{opacity:0} }
    .g-folha-c{transition:transform .2s var(--sai),opacity .2s var(--sai);width:min(30rem,100%);background:var(--bg-card-2);color:var(--text);border-radius:16px 16px 0 0;padding:1.1rem 1.1rem calc(1.1rem + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.4)}
    .g-folha[hidden] .g-folha-c{transform:translateY(16px);opacity:0;transition-duration:.14s}
    @starting-style{ .g-folha-c{transform:translateY(16px);opacity:0} }
    @media (min-width:700px){ .g-folha{align-items:center} .g-folha-c{border-radius:16px} .g-folha[hidden] .g-folha-c{transform:scale(.96)} @starting-style{ .g-folha-c{transform:scale(.96);opacity:0} } }
    .g-folha-t{font-weight:600;font-size:.95rem;margin-bottom:.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .g-op{display:flex;flex-direction:column;align-items:flex-start;gap:.15rem;width:100%;text-align:left;font:inherit;padding:.8rem .9rem;margin-bottom:.5rem;border-radius:10px;border:1px solid var(--border);background:var(--bg-page);color:var(--text);cursor:pointer}
    .g-op{text-decoration:none;min-height:44px;transition:transform .12s cubic-bezier(.23,1,.32,1),border-color .12s}
    .g-op:active{transform:scale(.985)}
    @media (hover:hover){ .g-op:hover{border-color:var(--text-dim)} }
    .g-op strong{font-size:.9rem;font-weight:600}
    .g-op span{font-size:.76rem;color:var(--text-muted)}
    .g-op.g-pronto{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
    .g-op.g-pronto span{color:var(--accent-text);opacity:.8}
    .g-op[disabled]{opacity:.6;cursor:progress}
    /* iPhone/iPad: cada versão tem dois botões (Salvar no Fotos / Baixar arquivo). */
    .g-ver{margin-bottom:.6rem;padding:.8rem .9rem;border-radius:10px;border:1px solid var(--border);background:var(--bg-page)}
    .g-ver-t{display:flex;flex-direction:column;gap:.15rem;margin-bottom:.65rem}
    .g-ver-t strong{font-size:.9rem;font-weight:600}
    .g-ver-t span{font-size:.76rem;color:var(--text-muted);overflow-wrap:anywhere}
    .g-ver-a{display:flex;flex-wrap:wrap;gap:.5rem}
    .g-ver-a .g-btn{flex:1 1 9rem}
    .g-ver-a .g-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
    .g-ver-a .g-btn[disabled]{opacity:.6;cursor:progress}
    .g-conf{font-size:.95rem;line-height:1.45;margin:0 0 .9rem;color:var(--text)}
    .g-conf-a{display:flex;gap:.6rem}
    .g-conf-a .g-btn{flex:1 1 0;min-height:48px}
    .g-conf-a .g-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
    .g-prog{display:block;width:100%;height:6px;margin:.2rem 0 .7rem;accent-color:var(--accent)}
    .g-folha-msg{font-size:.8rem;color:var(--text-muted);min-height:1.2em;margin:.2rem 0 .6rem}
    .g-folha-rod{display:flex;justify-content:space-between;align-items:center;gap:.5rem}
    .g-folha-rod a{font-size:.78rem;color:var(--text-muted)}
    .g-aviso-flut{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:100020;background:#111;color:#f0ebe5;font-size:.82rem;padding:.55rem .9rem;border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none;opacity:0;transform:translateX(-50%) translateY(8px);transition:opacity .2s var(--sai),transform .2s var(--sai)}
    .g-aviso-flut.on{opacity:1;transform:translateX(-50%)}
    /* Visualizador: legenda. */
    .pswp{--pswp-bg:#000}
    /* Toque duplo = favoritar (01/12/2026): o coração que salta no ponto tocado. */
    .g-pop{position:absolute;width:96px;height:96px;margin:-48px 0 0 -48px;pointer-events:none;z-index:20;color:#ff3b5c;animation:g-pop .8s cubic-bezier(.2,.7,.3,1) forwards}
    .g-pop svg{position:static;width:100%;height:100%;fill:currentColor;filter:drop-shadow(0 2px 10px rgba(0,0,0,.45))}
    @keyframes g-pop{0%{transform:scale(.3);opacity:0}18%{transform:scale(1.12);opacity:1}35%{transform:scale(.95)}70%{transform:scale(1);opacity:1}100%{transform:scale(1.05) translateY(-14px);opacity:0}}
    .pswp__g-legenda{position:absolute;left:0;right:0;bottom:0;padding:1.6rem 1rem calc(.9rem + env(safe-area-inset-bottom));text-align:center;font:500 13px/1.4 'Inter',sans-serif;color:#e8e3dd;background:linear-gradient(transparent,rgba(0,0,0,.55));pointer-events:none;transition:opacity .25s}
    .pswp:not(.pswp--ui-visible) .pswp__g-legenda{opacity:0}
    /* O CSS do PhotoSwipe põe pointer-events:auto em .pswp__hide-on-close com a
       barra visível: a legenda (que ocupa o rodapé) engoliria os toques nos
       controles do vídeo. Só o "Pedir remoção" dentro dela é clicável. */
    .pswp--ui-visible .pswp__g-legenda{pointer-events:none}
    /* No vídeo, a legenda sobe acima da barra, do tempo e do botão de som. */
    .g-eh-video .pswp__g-legenda{padding-bottom:calc(84px + env(safe-area-inset-bottom))}
    /* Na foto, o texto fica acima da linha do "Baixar" (48 px + folga): antes o
       botão cobria o fim do título no celular. "Pedir remoção" desce para essa
       linha, do outro lado. */
    .pswp:not(.g-eh-video) .pswp__g-legenda{padding-bottom:calc(max(14px,env(safe-area-inset-bottom)) + 58px)}
    .pswp:not(.g-eh-video) .pswp__g-legenda .g-rem-link{position:absolute;left:max(8px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));min-height:48px;margin:0}
    .g-vid{position:relative;background:#000;overflow:hidden}
    .g-vid img{width:100%;height:100%;object-fit:contain;display:block}
    .g-vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000}
    .g-vid-play{position:absolute;inset:0;margin:auto;width:76px;height:76px;border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,.55);color:#fff;cursor:pointer;display:grid;place-items:center;padding:0}
    .g-vid-play::before{content:"";margin-left:6px;border-left:24px solid #fff;border-top:15px solid transparent;border-bottom:15px solid transparent}
    .g-vid-erro{display:grid;place-items:center;height:100%;padding:24px;text-align:center;color:#fff;font:500 15px/1.5 'Inter',sans-serif}
    .g-vid-dur{position:absolute;left:10px;bottom:10px;padding:.18rem .55rem;border-radius:999px;background:rgba(0,0,0,.65);color:#fff;font:600 12px/1.4 'Inter',sans-serif;font-variant-numeric:tabular-nums}
    .g-vid.sem-mini{background:#161616}
    .g-reel .g-vid-tela{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;display:block;cursor:pointer}
    .g-vid-ico{position:absolute;left:50%;top:50%;width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;background:rgba(0,0,0,.45);pointer-events:none;opacity:0;transform:scale(.9);transition:opacity .18s ease,transform .18s ease}
    .g-vid-ico::before{content:"";position:absolute;left:33px;top:24px;border-left:28px solid #fff;border-top:18px solid transparent;border-bottom:18px solid transparent}
    .g-reel.pausado .g-vid-ico{opacity:1;transform:none}
    .g-reel.pisca:not(.pausado) .g-vid-ico{animation:g-vid-some .5s ease forwards}
    .g-reel.pisca:not(.pausado) .g-vid-ico::before{left:28px;top:26px;width:8px;height:32px;border:0;background:#fff;box-shadow:20px 0 0 #fff}
    @keyframes g-vid-some{from{opacity:1;transform:none}to{opacity:0;transform:scale(1.15)}}
    .g-reel.espera::after{content:"";position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:3px solid rgba(255,255,255,.3);border-top-color:#fff;animation:g-gira .8s linear infinite;pointer-events:none}
    @keyframes g-gira{to{transform:rotate(360deg)}}
    .g-vid-som{position:absolute;right:12px;bottom:calc(30px + env(safe-area-inset-bottom));width:44px;height:44px;border-radius:50%;border:0;padding:0;background:rgba(0,0,0,.55);color:#fff;cursor:pointer;display:grid;place-items:center}
    .g-vid-som::before{content:"";width:20px;height:20px;background:currentColor;-webkit-mask:var(--g-som) center/contain no-repeat;mask:var(--g-som) center/contain no-repeat}
    .g-vid-som{--g-som:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z'/%3E%3C/svg%3E")}
    .g-vid-som.mudo{--g-som:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z'/%3E%3C/svg%3E")}
    .g-vid-som:focus-visible,.g-vid-barra:focus-visible{outline:2px solid #fff;outline-offset:2px}
    .g-vid-barra{position:absolute;left:0;right:0;bottom:env(safe-area-inset-bottom);height:24px;cursor:pointer;touch-action:none;display:flex;align-items:flex-end}
    .g-vid-barra::before{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.3)}
    .g-vid-prog{position:relative;display:block;width:100%;height:3px;background:#fff;transform-origin:0 50%;transform:scaleX(0)}
    .g-reel.arrasta .g-vid-barra::before,.g-reel.arrasta .g-vid-prog,.g-vid-barra:hover .g-vid-prog,.g-vid-barra:hover::before{height:6px}
    .g-vid-resta{position:absolute;left:12px;bottom:calc(36px + env(safe-area-inset-bottom));padding:.18rem .55rem;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:600 12px/1.4 'Inter',sans-serif;font-variant-numeric:tabular-nums;pointer-events:none}
    .g-eh-video .pswp__button--zoom{display:none}
    .pswp__button--g-fav.on .pswp__icn{fill:#ff6b86}
    .pswp__button--g-ocultar.on .pswp__icn{fill:#ff8a65}
    .pswp__button--g-capa.on .pswp__icn,.pswp__button--g-faixa.on .pswp__icn{fill:#f9de4b}
    .pswp__counter{white-space:nowrap}
    .g-t.pendente .g-oc{background:#92400e}
    .g-t.pendente img.ok{opacity:.45}
    /* "Pedir remoção": texto discreto sob a legenda do visualizador, nunca um ícone
       da barra. O fundo escuro garante o contraste mesmo sobre foto clara: no pior
       caso (foto branca) o fundo vira #474747 e #c8c3bd tem ~5,3:1 (AA pede 4,5). A
       área de toque tem 44 px de altura pelo min-height, com o texto de 12 px. */
    .pswp__g-legenda .g-leg-t{display:block}
    .pswp__g-legenda .g-leg-a{display:block;margin-top:.15rem;font-size:12px;color:#c9c3bb}
    .pswp__g-legenda .g-leg-autor{display:block;margin-bottom:.2rem;font:700 15px/1.3 'Inter',sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8)}
    /* v3.8.0: discreto (sem fundo, letra menor), mas com a área de toque de 44 px. */
    .g-rem-link{pointer-events:auto;display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;margin-top:.05rem;padding:0 .4rem;border:0;background:transparent;color:#bdb6ad;font:500 11px/1 'Inter',sans-serif;text-decoration:underline;text-underline-offset:3px;text-shadow:0 1px 2px rgba(0,0,0,.9);cursor:pointer;opacity:.85}
    .pswp__button--g-baixar-grande{position:absolute;right:max(12px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:auto!important;height:48px!important;display:inline-flex!important;align-items:center;gap:.45rem;padding:0 1.15rem!important;border-radius:999px;background:var(--accent)!important;color:var(--accent-text)!important;font:700 15px/1 'Inter',sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.45);opacity:1!important}
    .pswp__button--g-baixar-grande .g-bg-ic svg{width:18px;height:18px;display:block}
    /* Um toque (02/12/2026): "Preparando…" enquanto o arquivo vem; "Salvar no
       Fotos" pulsa quando o iPhone pede mais um toque. */
    .pswp__button--g-baixar-grande.g-bg-ocupado{opacity:.82!important;cursor:progress}
    .pswp__button--g-baixar-grande.g-bg-ocupado .g-bg-ic{animation:g-bg-gira 1s linear infinite}
    @keyframes g-bg-gira{50%{opacity:.35}}
    .pswp__button--g-baixar-grande.g-bg-pronto{animation:g-bg-anel 1.2s ease-out infinite}
    @keyframes g-bg-anel{0%{box-shadow:0 4px 18px rgba(0,0,0,.45),0 0 0 0 rgba(192,160,96,.7)}100%{box-shadow:0 4px 18px rgba(0,0,0,.45),0 0 0 14px rgba(192,160,96,0)}}
    /* Dica de uma vez só, em cima do "Baixar", com a seta para ele. */
    .g-dica-baixar{position:absolute;z-index:3;right:max(12px,env(safe-area-inset-right));bottom:calc(max(14px,env(safe-area-inset-bottom)) + 62px);max-width:min(250px,calc(100vw - 24px));padding:.7rem .9rem;border-radius:14px;background:#fff;color:#1a1714;font:600 14px/1.35 'Open Sans',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.45);cursor:pointer;animation:g-dica-entra .32s cubic-bezier(.23,1,.32,1) both}
    .g-dica-baixar::after{content:"";position:absolute;right:42px;bottom:-7px;width:14px;height:14px;background:#fff;transform:rotate(45deg);border-radius:2px}
    .g-dica-baixar.sai{opacity:0;transform:translateY(6px);transition:opacity .2s ease,transform .2s ease}
    @keyframes g-dica-entra{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
    .g-com-dica .pswp__button--g-baixar-grande{animation:g-bg-anel 1.1s ease-out .35s 3}
    /* O texto da legenda não briga com o balão. */
    .g-com-dica .pswp__g-legenda .g-leg-t{opacity:0;transition:opacity .2s}
    @media (prefers-reduced-motion:reduce){.g-dica-baixar,.g-com-dica .pswp__button--g-baixar-grande,.pswp__button--g-baixar-grande.g-bg-pronto,.pswp__button--g-baixar-grande.g-bg-ocupado .g-bg-ic{animation:none}}
    .g-rem-link:hover{color:#fff}
    .g-rem-link:focus-visible{outline:2px solid #c0a060;outline-offset:2px;color:#fff}
    /* O formulário é um <dialog> modal: vai para a camada de cima do navegador
       (por cima do visualizador, que usa z-index 100000), deixa o resto da página
       inerte e prende o foco sozinho. */
    .g-rem{border:0;padding:0;background:transparent;color:var(--text);width:min(30rem,100%);max-width:100%;max-height:100dvh;margin:auto auto 0}
    .g-rem::backdrop{background:rgba(0,0,0,.6)}
    .g-rem-c{background:var(--bg-card-2);border-radius:16px 16px 0 0;padding:1.1rem 1.1rem calc(1.1rem + env(safe-area-inset-bottom));max-height:92dvh;overflow:auto;box-shadow:0 -10px 40px rgba(0,0,0,.4)}
    @media (min-width:700px){ .g-rem{margin:auto} .g-rem-c{border-radius:16px} }
    .g-rem-foto{display:flex;align-items:center;gap:.8rem;margin-bottom:.8rem}
    .g-rem-foto img{width:72px;height:72px;object-fit:cover;border-radius:8px;background:var(--esqueleto);flex:none}
    .g-rem-foto span{font-size:.82rem;color:var(--text-muted);overflow-wrap:anywhere}
    .g-rem-aviso{font-size:.84rem;line-height:1.5;color:var(--text-2);margin-bottom:.9rem}
    .g-rem label{display:block;font-size:.8rem;font-weight:500;color:var(--text-2);margin:.7rem 0 .25rem}
    .g-rem select,.g-rem input[type=email],.g-rem textarea{width:100%;font:inherit;font-size:16px;color:var(--text);background:var(--bg-page);border:1px solid var(--border);border-radius:8px;padding:.6rem .7rem;min-height:44px}
    .g-rem textarea{min-height:5.5rem;resize:vertical}
    .g-rem [aria-invalid="true"]{border-color:var(--err-text)}
    .g-rem-ts{margin-top:.9rem;min-height:65px}
    .g-rem-erro{font-size:.82rem;color:var(--err-text);min-height:1.2em;margin-top:.6rem}
    .g-rem-espera{font-size:.78rem;line-height:1.5;color:var(--text-muted);margin-top:.5rem}
    .g-rem-priv{font-size:.74rem;line-height:1.5;color:var(--text-muted);margin-top:.6rem}
    .g-rem-priv a{color:var(--text-2)}
    .g-rem-acoes{display:flex;gap:.5rem;justify-content:flex-end;margin-top:.9rem}
    .g-rem-acoes .g-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
    .g-rem-acoes .g-btn[disabled]{opacity:.6;cursor:not-allowed}
    .g-rem-ok p{font-size:.9rem;line-height:1.55;color:var(--text);margin-bottom:.6rem}
    .g-rem-ok p.sub{font-size:.8rem;color:var(--text-muted)}
    ${HONEYPOT_CSS}
    ${comRosto ? ROSTO_CSS : ''}${comBusca ? BUSCA_CSS : ''}
    .g-buscas{padding:0 var(--pad)}
    @media (prefers-reduced-motion: reduce){
      *,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}
      .g-t img,.g-fav,.g-btn,.g-chip,.g-op{transition:none}
      .g-vid-ico{transition:none}
      .g-reel.pisca:not(.pausado) .g-vid-ico{animation:none;opacity:0}
      .g-reel.espera::after{animation-duration:2.4s}
      .g-topo,.g-folha-c,.g-aviso-flut{transition:opacity .1s linear;transform:none}
      .g-topo.on{transform:none}
      .g-aviso-flut{transform:translateX(-50%)}
      .g-folha,.g-folha[hidden]{transition:opacity .1s linear,display .1s allow-discrete,overlay .1s allow-discrete}
      .g-folha[hidden] .g-folha-c{transform:none}
      @starting-style{ .g-folha-c{transform:none} }
    }
  </style>
  ${navegacaoFluidaHTML(nonce)}
  ${destaque ? `<style nonce="${nonce}">${DESTAQUE_CSS}</style>` : ''}
</head>
<body>
  ${faixaDestaqueHTML(destaque)}
  ${dono ? `<div class="g-dono">
    <b>Painel</b>
    <span>Só você (logado) vê esta faixa.</span>
    <a href="/dashboard">← Painel</a>
    <a href="/${escape(slug)}">Página do projeto</a>
    ${drive ? `<a href="${escape(drive)}" target="_blank" rel="nofollow noopener">Abrir no Drive</a>` : ''}
    ${listagem ? `<a href="?atualizar=1" title="Relê a pasta no Drive agora (${escape(descreveRenovacao(event))})">Atualizar agora</a>` : ''}
    ${listagem ? `<span class="g-lista" title="${escape(descreveRenovacao(event))}">Atualizada em ${escape(quando)}</span>` : ''}
    ${listagem && event.driveUrlInstagram ? `<span id="g-n-redes">${comRedes} de ${total} com "para redes" (pasta do Instagram)</span>` : ''}
    ${listagem ? `<span id="g-n-ocultas">${ocultas.length ? `${ocultas.length} oculta${ocultas.length === 1 ? '' : 's'} para os visitantes` : 'Para ocultar uma foto dos visitantes: abra a foto e toque no olho'}</span>` : ''}
    ${dataDoEvento && capitulo ? seletorDoAno(slug, capitulo.slug, dataDoEvento) : ''}
    ${secoesDePasta.length ? `<span class="g-dica-sec">Pastas que viraram seção: ${escape(secoesDePasta.join(', '))}. Se alguma é de fotógrafo, ponha em Créditos no painel.</span>` : ''}
  </div>${dataDoEvento && capitulo ? `<script nonce="${nonce}">${SCRIPT_ANO}</script>` : ''}` : ''}
  <header class="g-top" id="g-topo-cab">
    <div class="g-top-l">
      <div class="g-tit">
        ${capitulo
    ? `<a class="g-voltar" href="${escape(caminhoBase)}"><span aria-hidden="true">←</span> Todos os eventos</a>`
    : event.accessType === 'aprovacao'
      ? '<a class="g-voltar" href="/"><span aria-hidden="true">‹</span> Voltar ao álbum</a>'
      : `<a class="g-voltar" href="/${escape(slug)}"><span aria-hidden="true">‹</span> Página do projeto</a>`}
        <h1 id="g-h1" tabindex="-1">${escape(capitulo ? `${titulo} · ${capitulo.nome}` : titulo)}</h1>
        ${meta ? `<p class="g-meta">${escape(meta)}</p>` : ''}
        ${acessoComo ? `<p class="g-meta g-como">Você entrou como <b>${escape(acessoComo)}</b></p>` : ''}
        ${nomesDosAutores.length && total ? `<p class="g-autores"><span class="g-autores-k">Fotos de</span> ${escape(listaComE(nomesDosAutores))}</p>` : ''}
      </div>
      <div class="g-acoes">
        ${listagem && total ? '<button type="button" class="g-btn g-prim" data-acao="baixar-tudo">Baixar tudo</button>' : ''}
        ${comRosto ? '<button type="button" class="g-btn" id="rs-abrir" hidden>Achar minhas fotos pelo rosto</button>' : ''}
        ${listagem && total ? '<button type="button" class="g-btn" data-acao="compartilhar" aria-label="Compartilhar a galeria"><svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg><span>Compartilhar</span></button>' : ''}
${marca ? '' : `<a class="g-btn g-ajuda" href="/suporte" title="Dúvida ou problema? Fale com a gente" aria-label="Ajuda: dúvida ou problema na galeria"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg></a>`}
      </div>
    </div>
    ${listagem ? chipsProntosHTML(listagem, autores, ordemAutores) : ''}
  </header>
  ${capitulo && capitulo.eventos && capitulo.eventos.length > 1 ? faixaDeEventos(base, capitulo) : capitulo ? navCapitulos(base, capitulo, 'topo') : ''}
  ${comBusca || comRosto ? `<div class="g-buscas">${comBusca ? buscaHTML() : ''}${comRosto ? rostoHTML(base, { semIsca: !!(dados && !dono) }) : ''}</div>` : ''}
  ${avisos.map(a => `<p class="g-aviso">${escape(a)}</p>`).join('\n  ')}
  ${conserto && erro ? `<section class="g-erro" role="alert">
    <h2>${escape(conserto.titulo)}</h2>
    <p>${escape(erro.mensagem)}</p>
    ${conserto.passos.length ? `<ol>${conserto.passos.map(p => `<li>${p}</li>`).join('')}</ol>` : ''}
  </section>` : ''}
  ${listagem && !total ? '<section class="g-vazio" aria-labelledby="g-vazio-titulo"><h2 id="g-vazio-titulo">Ainda não há fotos aqui</h2><p>As fotos deste evento ainda não chegaram. Volte mais tarde: quando entrarem, aparecem nesta página.</p></section>' : ''}
  <main id="g-main" aria-label="Fotos"${listagem && listagem.total >= GRADE_RESERVA_MIN ? ' class="g-reserva"' : ''}>${fileiraPronta}</main>
  ${capitulo && listagem ? navCapitulos(base, capitulo, 'fim', marca ? '' : slug) : ''}
  ${marca ? `<footer class="g-fim"><div class="aj-rodape">${botaoDeAjudaHTML(base)}</div><a href="https://fotos.lucafchala.com/suporte">Algo deu errado? Fale com a gente</a></footer>` : ''}
  <noscript><p class="g-aviso">A galeria precisa de JavaScript.</p></noscript>
  <button type="button" class="g-topo" id="g-topo" data-acao="topo" aria-label="Voltar ao topo"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d="M12 5.5 5.5 12l1.4 1.4 4.1-4.1V19h2V9.3l4.1 4.1 1.4-1.4z" fill="currentColor"/></svg></button>
  <div class="g-folha" id="g-folha" hidden role="dialog" aria-modal="true" aria-labelledby="g-folha-t">
    <div class="g-folha-c">
      <p class="g-folha-t" id="g-folha-t">Baixar</p>
      <div id="g-folha-ops"></div>
      <p class="g-folha-msg" id="g-folha-msg" aria-live="polite"></p>
      <div class="g-folha-rod"><button type="button" class="g-btn" data-acao="fechar-folha">Fechar</button></div>
    </div>
  </div>
  ${dados && !dono ? `<dialog class="g-rem" id="g-rem" aria-labelledby="g-rem-t">
    <div class="g-rem-c">
      <form id="g-rem-f" novalidate>
        <p class="g-folha-t" id="g-rem-t">Pedir remoção desta foto</p>
        <div class="g-rem-foto"><img id="g-rem-img" alt="" width="72" height="72"><span id="g-rem-nome"></span></div>
        <p class="g-rem-aviso">O fotógrafo analisa cada pedido e responde no e-mail que você deixar aqui. A foto continua no álbum enquanto isso.</p>
        <label for="g-rem-motivo">Motivo</label>
        <select id="g-rem-motivo" required>
          <option value="" disabled selected>Escolha um motivo</option>
          <option value="eu">Sou eu na foto</option>
          <option value="menor">Sou responsável por um menor na foto</option>
          <option value="outro">Outro motivo</option>
        </select>
        <label for="g-rem-email">Seu e-mail</label>
        <input type="email" id="g-rem-email" autocomplete="email" maxlength="200" required>
        <label for="g-rem-msg">Mensagem (opcional)</label>
        <textarea id="g-rem-msg" maxlength="1000"></textarea>
        ${honeypotFieldHTML()}
        <div class="g-rem-ts" id="g-rem-ts"></div>
        <p class="g-rem-espera" id="g-rem-espera" aria-live="polite" hidden>O envio libera assim que a verificação de segurança terminar. Leva alguns segundos.</p>
        <p class="g-rem-erro" id="g-rem-erro" role="alert"></p>
        <p class="g-rem-priv">Usamos seu e-mail só para responder a este pedido. <a href="/privacidade" target="_blank" rel="noopener">Política de privacidade</a>.</p>
        <div class="g-rem-acoes">
          <button type="button" class="g-btn" data-acao="fechar-rem">Cancelar</button>
          <button type="submit" class="g-btn g-prim" id="g-rem-enviar" aria-describedby="g-rem-espera" disabled>Enviar pedido</button>
        </div>
      </form>
      <div class="g-rem-ok" id="g-rem-ok" hidden>
        <p class="g-folha-t" id="g-rem-ok-t" tabindex="-1">Pedido enviado</p>
        <p id="g-rem-ok-txt" role="status"></p>
        <p class="sub">Se precisar falar com o fotógrafo: privacidade@lucafchala.com.</p>
        <div class="g-rem-acoes"><button type="button" class="g-btn g-prim" data-acao="fechar-rem">Fechar</button></div>
      </div>
    </div>
  </dialog>` : ''}
  <div class="g-aviso-flut" id="g-aviso-flut" role="status" aria-live="polite"></div>
  ${comRosto ? `<script type="application/json" id="rs-dados" nonce="${nonce}">${jsonParaScript({ slug, titulo, token: /** @type {{ token: string }} */ (rosto).token, idx: /** @type {{ idx?: number }} */ (rosto).idx || 0, ts: TURNSTILE_SITE_KEY, certo: ROSTO_LIMIAR, tentativas: ROSTO_TENTATIVAS_NO_PICO, base, caps: { '': titulo }, ordem: [''] })}</script>
  <script nonce="${nonce}">${SCRIPT_ROSTO}</script>` : ''}
  ${comBusca ? `<script type="application/json" id="bf-dados" nonce="${nonce}">${jsonParaScript({ slug, base, caps: { '': titulo }, ordem: [''] })}</script>
  <script nonce="${nonce}">${SCRIPT_BUSCA}</script>` : ''}
  ${comRosto || comBusca ? `<style>${VISOR_CSS}</style><script nonce="${nonce}">${SCRIPT_VISOR}</script>` : ''}
  ${contagemDestaqueHTML(destaque, nonce)}
  ${dados ? `<script type="application/json" id="g-dados" nonce="${nonce}">${jsonParaScript(dados)}</script>
  <script src="${GALERIA_JS.path}" nonce="${nonce}" defer></script>
  ${navegadorEmbutidoHTML(nonce)}` : ''}
</body>
</html>`;
}

/**
 * "Ano do evento" (v3.9.0), na faixa do dono: o ano que vale na linha do tempo
 * quando a data das fotos está errada. "Automático" volta à data das fotos.
 * @param {string} slug @param {string} cap
 * @param {{ atual: string, auto: string }} d
 */
function seletorDoAno(slug, cap, d) {
  const agora = new Date().getUTCFullYear();
  /** @type {string[]} */
  const anos = [];
  for (let a = agora + 1; a >= 2015; a--) anos.push(String(a));
  if (d.atual && !anos.includes(d.atual)) anos.push(d.atual);
  const op = (/** @type {string} */ v, /** @type {string} */ t) => `<option value="${escape(v)}"${v === d.atual ? ' selected' : ''}>${escape(t)}</option>`;
  return `<label class="g-ano">Ano do evento <select id="g-ano" data-slug="${escape(slug)}" data-cap="${escape(cap)}">${op('', `Automático${d.auto ? ` (${d.auto})` : ''}`)}${anos.map(a => op(a, a)).join('')}</select></label><span id="g-ano-msg" role="status"></span>`;
}

const SCRIPT_ANO = `(function () {
  var s = document.getElementById('g-ano');
  var m = document.getElementById('g-ano-msg');
  if (!s || !m) return;
  s.addEventListener('change', function () {
    s.disabled = true;
    m.textContent = 'Salvando…';
    fetch('/api/galeria/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: s.dataset.slug, cap: s.dataset.cap, data: s.value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Não salvou. Tente de novo.'); m.textContent = s.value ? 'Salvo: o evento vai para ' + s.value + ' na linha do tempo.' : 'Salvo: de volta à data das fotos.'; }); })
      .catch(function (e) { m.textContent = (e && e.message) || 'Não salvou. Tente de novo.'; })
      .then(function () { s.disabled = false; });
  });
})();`;

/**
 * A foto de um link "?foto=": pelo ID inteiro ou pelos 10 primeiros
 * caracteres (o código curto que a galeria usa no #foto=). Vídeo não vale:
 * o cartão precisa de imagem.
 * @param {import('../drive.js').FotoDrive[]} fotos
 * @param {unknown} codigo
 * @returns {import('../drive.js').FotoDrive | undefined}
 */
export function fotoDaLista(fotos, codigo) {
  if (typeof codigo !== 'string' || !/^[A-Za-z0-9_-]{6,120}$/.test(codigo)) return undefined;
  return fotos.find(f => !ehVideo(f) && f[0] === codigo)
    || (codigo.length === 10 ? fotos.find(f => !ehVideo(f) && String(f[0]).slice(0, 10) === codigo) : undefined);
}

/**
 * O título e o ano de uma seção (v3.8.2). Pasta de ano com subpastas (o
 * PiauiFut: "2024 / Dia 1") antes virava só "Dia 1": o filtro por ano sumia e
 * os títulos misturavam anos e dias. Agora a seção leva o ano do caminho e o
 * título o caminho inteiro ("2024 · Dia 1"); o "!" de seleção sai do título.
 * @param {{ nome: string, caminho: string }} s
 * @returns {{ nome: string, ano?: string }}
 */
export function nomeDaSecao(s) {
  const partes = String(s.caminho || '').split(' / ').map(x => x.trim()).filter(Boolean);
  const ano = partes.map(x => /^(19|20)[0-9]{2}(?![0-9])/.exec(x)).find(Boolean);
  // O "!" do começo (pasta de seleção ou de envio, que o "!" põe no topo do
  // Drive) também sai sem ano no caminho: no capítulo "PiauiFut 2026", a
  // subpasta "!Dia 1" virava o chip "!Dia 1" (03/12/2026).
  if (!ano) return { nome: String(s.nome || '').replace(/^!+\s*/, '') || s.nome };
  return { nome: partes.length > 1 ? partes.map(x => x.replace(/^!+\s*/, '')).join(' · ') : s.nome, ano: ano[0] };
}

// A grade justificada do script (diagrama), com os números do celular: alvo
// de 300 px de altura e 3 px entre as fotos. A largura útil vai de 296 px
// (tela de 320) a 404 px (tela de 430) — `100vw - 2 * max(12px, 3vw)`.
const PRE_ALVO = 300;
const PRE_GAP = 3;
const PRE_W = [296, 404];
const GIF_VAZIO = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/**
 * Quantas fotos fecham a primeira linha numa largura W — a mesma conta de
 * `diagrama` no script (proporção limitada a 0,25–5; sem medida, 1,5).
 * @param {number[]} rs
 * @param {number} W
 */
function fotosDaLinha(rs, W) {
  let soma = 0;
  for (let n = 1; n <= rs.length; n++) {
    soma += rs[n - 1];
    if (soma * PRE_ALVO + PRE_GAP * (n - 1) >= W) return n;
  }
  return rs.length;
}

/**
 * A primeira fileira da grade já no HTML (#253): o LCP da galeria no celular
 * esperava o script montar a grade para a primeira foto começar a baixar.
 * Sai só quando a linha é a MESMA em qualquer celular (de 320 a 430 px) e não
 * é a última da seção (a última não estica — a conta seria outra), e só com
 * fotos (vídeo tem miniatura lenta e prioridade baixa). O `sizes` é o tamanho
 * que o script vai calcular (densidade cheia desde a v4.4.0), para os dois
 * pedirem o mesmo arquivo. Nada disso vale fora do celular: o
 * CSS esconde (.g-pre).
 * @param {import('../drive.js').ListagemDrive} listagem
 * @param {(id: string) => string} assina
 * @returns {string}
 */
export function primeiraFileiraHTML(listagem, assina) {
  const sec = listagem.secoes.find(x => x.fotos.length > 0);
  if (!sec) return '';
  const varias = listagem.secoes.length > 1;
  const rs = sec.fotos.slice(0, 12).map(f => f[1] > 0 && f[2] > 0 ? Math.min(Math.max(f[1] / f[2], 0.25), 5) : 1.5);
  const [n, n2] = PRE_W.map(W => fotosDaLinha(rs, W));
  if (n !== n2 || n >= sec.fotos.length) return '';
  const linha = sec.fotos.slice(0, n);
  if (linha.some(f => ehVideo(f))) return '';
  const soma = rs.slice(0, n).reduce((a, b) => a + b, 0);
  const util = `100vw - 2 * max(12px, 3vw) - ${PRE_GAP * (n - 1)}px`;
  const jpeg = (/** @type {string} */ u) => u.replace(/^(\/f\/[^/?]+\/\d+)/, '$1j');
  const itens = linha.map((f, k) => {
    const parte = Math.round(rs[k] / soma * 1e4) / 1e4;
    // v4.4.0: densidade cheia, como a grade ao abrir (o modo leve vem depois).
    const sizes = `calc((${util}) * ${parte})`;
    const webp = GALERIA_LARGURAS_GRADE.map(x => `${urlFoto(f[0], x, assina)} ${x}w`).join(', ');
    const jpg = GALERIA_LARGURAS_GRADE.map(x => `${jpeg(urlFoto(f[0], x, assina))} ${x}w`).join(', ');
    // As fontes levam `media` do celular e a <img> fica com um GIF vazio: o
    // CSS esconde a fileira fora do celular, mas <img> escondida baixa do
    // mesmo jeito — no desktop era a de 1600 px à toa.
    const cel = '(max-width: 430px)';
    return `<span class="g-t" style="--r:${Math.round(rs[k] * 1e4) / 1e4}"><picture><source media="${cel}" type="image/webp" srcset="${escape(webp)}" sizes="${escape(sizes)}"><source media="${cel}" srcset="${escape(jpg)}" sizes="${escape(sizes)}"><img src="${GIF_VAZIO}" alt="" fetchpriority="high" decoding="async"></picture></span>`;
  }).join('');
  const nome = varias ? (nomeDaSecao(sec).nome || 'Fotos') : '';
  return `<section class="g-sec g-pre" id="g-pre" aria-hidden="true"><div class="g-sec-cab${varias ? '' : ' sem-titulo'}">${varias ? `<h2>${escape(nome)}</h2>` : ''}</div><div class="g-grade"><div class="g-linha g-pre-linha">${itens}</div></div></section>`;
}

/**
 * A partir de quantas fotos a grade sempre passa de uma tela (390 px: ~3 por
 * fileira de ~130 px; 1.440 px: ~6 por fileira de ~250 px). Com isso ou mais,
 * o `<main>` sai com `.g-reserva` (uma tela de altura) até o script montar a
 * grade, e a navegação do fim e o rodapé não aparecem para depois sumir
 * (4.1.2). Abaixo disso a grade pode ser mais baixa que a tela, e a reserva
 * faria o rodapé subir: aí fica como era.
 */
export const GRADE_RESERVA_MIN = 40;

/**
 * A faixa de chips já no HTML (4.1.2). Ela saía vazia e escondida, e o script
 * a abria segundos depois da primeira pintura: o cabeçalho crescia 55 px e a
 * grade inteira descia com a pessoa já olhando (CLS de 0,75 a 0,81 num evento
 * do álbum, em 3G lento). Aqui saem os chips que o servidor conhece, seções
 * (ou anos) e fotógrafos, com a MESMA marcação que `montaChips` produz sem
 * filtro ligado; o script troca pelos dele, na mesma altura. Quem confere que
 * os dois dizem a mesma coisa é o navegador (verifica:galeria): a regra mora
 * em dois lugares, e só um teste segura as duas cópias juntas.
 * "Favoritas" e "Só as novas" dependem do aparelho: só o script sabe. Numa
 * página em que só elas existem, a faixa continua abrindo depois.
 * @param {import('../drive.js').ListagemDrive} listagem
 * @param {string[]} autores
 * @param {number[]} [ordem] índices de `autores` na ordem dos botões (ordemDosAutores)
 * @param {number[]} [ordem] índices de `autores` na ordem dos botões (ordemDosAutores)
 * @returns {string}
 */
export function chipsProntosHTML(listagem, autores, ordem = []) {
  const secoes = listagem.secoes.map(s => ({ ...nomeDaSecao(s), n: s.fotos.length }));
  const total = secoes.reduce((t, s) => t + s.n, 0);
  const chip = (/** @type {string} */ nome, /** @type {number} */ n, /** @type {string} */ attrs) =>
    `<button type="button" class="g-chip"${attrs}>${escape(nome)}<small>${n}</small></button>`;
  /** @type {string[]} */
  const partes = [];
  // O ano de cada seção: o do caminho ou, sem ele, o do começo do nome.
  const anos = secoes.map(s => String(s.ano || (/^(19|20)[0-9][0-9](?![0-9])/.exec(String(s.nome || '').trim()) || [''])[0]));
  const anosLista = anos.filter((a, i) => a && anos.indexOf(a) === i);
  if (secoes.length > 1 && anos.every(Boolean) && anosLista.length > 1) {
    const cadaAno = anosLista.map((ano, k) => chip(ano, secoes.reduce((t, s, i) => t + (anos[i] === ano ? s.n : 0), 0), ` data-acao="filtro-sec" data-sec="${k}" aria-pressed="false"`));
    partes.push(`<span class="g-chips-grupo g-chips-anos" role="group" aria-label="Ano">${chip('Todos os anos', total, ' data-acao="filtro-sec" data-sec="-1" aria-pressed="true"')}${cadaAno.join('')}</span>`);
  } else if (secoes.length > 1) {
    secoes.forEach((s, k) => partes.push(chip(s.nome || 'Fotos', s.n, ` data-acao="ir-sec" data-sec="${k}"${k ? '' : ' aria-current="true"'}`)));
  }
  // Fotógrafos: só com foto de mais de um na página.
  /** @type {Map<number, number>} */
  const porAutor = new Map();
  for (const s of listagem.secoes) for (const f of s.fotos) porAutor.set(f[5] || 0, (porAutor.get(f[5] || 0) || 0) + 1);
  if (porAutor.size > 1) {
    const posAutor = (/** @type {number} */ k) => { const i = ordem.indexOf(k); return i < 0 ? ordem.length + k : i; };
    const cadaAutor = [...porAutor.keys()].sort((a, b) => posAutor(a) - posAutor(b)).map(k => chip(autores[k] || 'Fotos', porAutor.get(k) || 0, ` data-acao="filtro-autor" data-aut="${k}" aria-pressed="false"`));
    partes.push(`<span class="g-chips-grupo" role="group" aria-label="Fotógrafo">${chip('Todos', total, ' data-acao="filtro-autor" data-aut="-1" aria-pressed="true"')}${cadaAutor.join('')}</span>`);
  }
  // Fotos / Vídeos (6.1.6): só quando a página tem os dois. Live Photo é foto.
  let nVideos = 0;
  for (const s of listagem.secoes) for (const f of s.fotos) if (typeof f[7] === 'number') nVideos++;
  if (nVideos && nVideos < total) {
    partes.push(`<span class="g-chips-grupo" role="group" aria-label="Tipo">${chip('Fotos', total - nVideos, ' data-acao="filtro-tipo" data-tipo="foto" aria-pressed="false"')}${chip('Vídeos', nVideos, ' data-acao="filtro-tipo" data-tipo="video" aria-pressed="false"')}</span>`);
  }
  return `<nav class="g-chips" id="g-chips" aria-label="Seções, fotógrafos e favoritas"${partes.length ? '' : ' hidden'}>${partes.join('')}</nav>`;
}

/**
 * As pastas de primeiro nível que viraram SEÇÃO numa página (v4.1.0, #319).
 * Pasta de fotógrafo só é transparente quando está nos Créditos; uma que
 * ficou de fora (`santa oficial`, `comissao`, criadas depois) vira um chip
 * com o nome cru da pasta, misturado aos dos fotógrafos, e ninguém percebe
 * até a turma ver. Ano ("2024", "2024 / Dia 1") é seção de propósito e não
 * entra. A lista vai só para a faixa do dono, como dica: banda ou dia também
 * são seções legítimas, e o dono decide.
 * @param {{ secoes: { nome: string, caminho: string }[] } | null | undefined} listagem
 * @returns {string[]}
 */
export function pastasQueViraramSecao(listagem) {
  if (!listagem) return [];
  const nomes = new Set();
  for (const s of listagem.secoes) {
    const primeira = String(s.caminho || '').split(' / ')[0].trim();
    if (!primeira || /^(19|20)[0-9]{2}(?![0-9])/.test(primeira)) continue;
    nomes.add(primeira.replace(/^!+\s*/, ''));
  }
  return [...nomes];
}

/**
 * A barra entre os eventos do álbum (v3.8.2). Antes era uma faixa com TODOS os
 * eventos lado a lado (v3.8.0); com 20+ eventos ninguém achava nada. Agora:
 * anterior, o atual ("5 de 23") que abre a lista inteira por ano, e próximo.
 * Sem JS, a lista abre e fecha do mesmo jeito (<details>).
 * @param {string} base
 * @param {{ slug: string, nome: string, eventos?: { slug: string, nome: string, ano?: string }[] }} c
 */
function faixaDeEventos(base, c) {
  const evs = c.eventos || [];
  const i = evs.findIndex(e => e.slug === c.slug);
  const ant = i > 0 ? evs[i - 1] : null;
  const prox = i >= 0 && i < evs.length - 1 ? evs[i + 1] : null;
  const seta = (/** @type {{ slug: string, nome: string } | null} */ e, /** @type {'prev' | 'next'} */ rel) => e
    ? `<a class="g-ev-seta" rel="${rel}" href="${escape(`${base}/${e.slug}`)}" aria-label="${rel === 'prev' ? 'Evento anterior' : 'Próximo evento'}: ${escape(e.nome)}">${rel === 'prev' ? '‹' : '›'}</a>`
    : '<span class="g-ev-seta" aria-hidden="true"></span>';
  let anoAtual = '';
  const itens = evs.map(e => {
    const ano = e.ano && e.ano !== anoAtual ? e.ano : '';
    if (ano) anoAtual = ano;
    const link = e.slug === c.slug
      ? `<a class="g-ev" aria-current="page" href="${escape(`${base}/${e.slug}`)}">${escape(e.nome)}</a>`
      : `<a class="g-ev" href="${escape(`${base}/${e.slug}`)}">${escape(e.nome)}</a>`;
    return `${ano ? `<span class="g-ev-ano">${escape(ano)}</span>` : ''}${link}`;
  }).join('');
  const atual = i >= 0 ? evs[i] : { nome: '' };
  return `<nav class="g-evs" aria-label="Eventos do álbum">${seta(ant, 'prev')}<details class="g-ev-menu" id="g-ev-menu"><summary><span class="g-ev-nome">${escape(atual.nome)}</span><span class="g-ev-n">${i + 1} de ${evs.length}</span></summary><div class="g-ev-lista"><a class="g-ev g-ev-todos" href="${escape(base || '/')}">← Todos os eventos</a>${itens}</div></details>${seta(prox, 'next')}</nav>`;
}

/**
 * A navegação entre capítulos: voltar ao índice e ir ao anterior/próximo.
 * `topo` é a faixa sob o cabeçalho; `fim` repete no fim da página, com o link
 * da página do projeto.
 * @param {string} base /galeria/<slug>
 * @param {{ slug: string, nome: string, anterior: { slug: string, nome: string } | null, proximo: { slug: string, nome: string } | null }} c
 * @param {'topo' | 'fim'} onde
 * @param {string} [slugProjeto]
 */
function navCapitulos(base, c, onde, slugProjeto = '') {
  const ant = c.anterior ? `<a class="g-cap-a" rel="prev" href="${escape(`${base}/${c.anterior.slug}`)}"><span aria-hidden="true">‹</span> <span class="g-cap-t">${escape(c.anterior.nome)}</span></a>` : '';
  const prox = c.proximo ? `<a class="g-cap-a g-cap-p" rel="next" href="${escape(`${base}/${c.proximo.slug}`)}"><span class="g-cap-t">${escape(c.proximo.nome)}</span> <span aria-hidden="true">›</span></a>` : '';
  const indice = `<a class="g-cap-a g-cap-i" href="${escape(base || '/')}">← Todos os eventos</a>`;
  const projeto = slugProjeto ? `<a class="g-cap-a g-cap-i" href="/${escape(slugProjeto)}">Página do projeto</a>` : '';
  return `<nav class="g-cap-nav g-cap-${onde}" aria-label="${onde === 'topo' ? 'Capítulos' : 'Mais capítulos'}">${onde === 'topo' ? '' : indice}${ant}${prox}${projeto}</nav>`;
}

/**
 * Duração em segundos como ISO 8601 (PT1H2M3S), o formato do schema.org.
 * @param {number} s
 */
function duracaoIso(s) {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), seg = t % 60;
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${seg || (!h && !m) ? `${seg}S` : ''}`;
}

const AUTORES_NA_LINHA = 5;
/** "A", "A e B", "A, B e C"; com muitos, "A, B, C, D, E e mais 12 pessoas". @param {string[]} nomes */
function listaComE(nomes) {
  if (nomes.length < 2) return nomes.join('');
  // Com crédito assinado por quem envia pelo site (v4.0.0) um evento pode ter
  // dezenas de nomes: a linha mostra os primeiros e conta o resto. Os chips de
  // fotógrafo, logo abaixo, seguem com todos.
  if (nomes.length > AUTORES_NA_LINHA + 1) return `${nomes.slice(0, AUTORES_NA_LINHA).join(', ')} e mais ${nomes.length - AUTORES_NA_LINHA} pessoas`;
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

// O script da página. Sem template literal dentro (o arquivo inteiro já é um),
// sem barra invertida (seria dobrada pelo template) e sem innerHTML com dado do
// Drive: nome de arquivo entra por textContent.
const SCRIPT = `
(function () {
  'use strict';
  // A lista de eventos (v3.8.2): fecha com toque fora ou Esc; aberta, o
  // evento atual já aparece.
  const menuEv = /** @type {HTMLDetailsElement | null} */ (document.getElementById('g-ev-menu'));
  if (menuEv) {
    menuEv.addEventListener('toggle', () => {
      // Aberta, a barra sobe para o topo da tela: a lista ganha a altura toda.
      const nav = menuEv.parentElement;
      if (menuEv.open && nav && nav.getBoundingClientRect().top > 8) nav.scrollIntoView({ block: 'start' });
      const a = /** @type {HTMLElement | null} */ (menuEv.open ? menuEv.querySelector('[aria-current]') : null);
      const l = /** @type {HTMLElement | null} */ (menuEv.querySelector('.g-ev-lista'));
      if (a && l) l.scrollTop = Math.max(0, a.offsetTop - (l.clientHeight - a.offsetHeight) / 2);
    });
    document.addEventListener('click', e => { if (menuEv.open && !menuEv.contains(/** @type {Node} */ (e.target))) menuEv.open = false; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuEv.open) { menuEv.open = false; const s = menuEv.querySelector('summary'); if (s) s.focus(); } });
  }
  const dadosEl = document.getElementById('g-dados');
  const main = document.getElementById('g-main');
  if (!dadosEl || !main) return;
  /** @type {{ slug: string, cap: string, titulo: string, amigavel: string[] | null, tentativasMini: number, secoes: { nome: string, fotos: any[][], as?: string }[], autores: string[], ordemAutores: number[], cr0: number, sessao: number, larguras: number[], lbTeto?: number, grade: number[], drive: string, dono: boolean, ocultas: string[], pendentes: string[], remocao: { token: string, ts: string } | null, lightbox: string, core: string, css: string }} */
  const D = JSON.parse(dadosEl.textContent || '{}');
  // Campos novos (v3.8.0) lidos por um apelido sem tipo fixo.
  const DX = /** @type {any} */ (D);
  // Texto alternativo de cada foto: "<evento> — foto i de n" (o mesmo do
  // JSON-LD da página). Nome de arquivo não descreve a foto para ninguém.
  const TOTAL = D.secoes.reduce(function (n, s) { return n + s.fotos.length; }, 0);
  const altDe = function (i, video) { return (D.titulo ? D.titulo + ' — ' : '') + (video ? 'vídeo ' : 'foto ') + (i + 1) + ' de ' + TOTAL; };
  // Duração de vídeo: m:ss (h:mm:ss a partir de uma hora).
  function fmtDur(s) {
    const t = Math.max(0, Math.round(s));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const seg = t % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(seg).padStart(2, '0');
  }
  // Fotos que o dono ocultou do público. Só chega preenchido para o dono.
  const ocultas = new Set(D.ocultas || []);
  // Dentre elas, as escondidas A PEDIDO de um visitante e ainda sem decisão.
  const pendentes = new Set(D.pendentes || []);
  function pintaOculta(f) {
    if (!f._el) return;
    const oc = f.el.classList.toggle('oculta', ocultas.has(f.id));
    const pend = oc && pendentes.has(f.id);
    f.el.classList.toggle('pendente', pend);
    const rotulo = f.el.querySelector('.g-oc');
    if (rotulo) rotulo.textContent = pend ? 'Oculta a pedido' : 'Oculta';
  }
  function textoOcultas() {
    if (!ocultas.size) return 'Nenhuma foto oculta';
    return ocultas.size + (ocultas.size === 1 ? ' oculta' : ' ocultas') + ' para os visitantes' +
      (pendentes.size ? ' (' + pendentes.size + ' a pedido, esperando você decidir em Pedidos)' : '');
  }

  // ---- Dados ----
  /** @typedef {{ id: string, w: number, h: number, nome: string, bytes: number, redes: { nome: string, bytes: number } | null, autor: number, cauda: string, s: number, el: HTMLAnchorElement, img: HTMLImageElement, estimada: boolean, alt: string, video: boolean, dur: number, live: { id: string, nome: string, bytes: number } | null, nova: boolean }} Foto */
  /** @type {Foto[]} */
  const fotos = [];
  // ---- Fotos novas desde a última visita (#250) ----
  // O instante da visita anterior fica só neste aparelho (localStorage, por
  // projeto e capítulo): nada vai ao servidor. Visita nova = mais de D.sessao
  // minutos desde a anterior, para recarregar a página não apagar as marcas.
  // Primeira visita: não há com o que comparar, então nada é marcado.
  const CHAVE_VISITA = 'gal-visita:' + D.slug + ':' + (D.cap || '');
  let visitaAnt = 0;
  (function () {
    const agora = Date.now();
    let p = 0;
    let u = 0;
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_VISITA) || 'null');
      if (v && typeof v.u === 'number') { u = v.u; p = typeof v.p === 'number' ? v.p : 0; }
    } catch (e) { /* sem armazenamento: sem marcas */ }
    if (u && agora - u > D.sessao * 60000) p = u;
    visitaAnt = p;
    try { localStorage.setItem(CHAVE_VISITA, JSON.stringify({ p: p, u: agora })); } catch (e) { /* idem */ }
  })();
  let rw = '';
  // As fotos passam pelo próprio site (v3.8.3): /f/<id>/<largura>. O site
  // guarda cada tamanho no cache da Cloudflare (e, com o R2, lê de lá); o
  // Google só é chamado na primeira vez. Sem WebP, o sufixo "j" pede JPEG.
  // Desde a v3.8.8 o endereço leva "k" = o álbum e a assinatura da foto, que
  // vem nos dados (as): sem ela a rota responde 404.
  const K = {};
  D.secoes.forEach(function (s) {
    const juntas = typeof s.as === 'string' ? s.as : '';
    const n = s.fotos.length ? juntas.length / s.fotos.length : 0;
    s.fotos.forEach(function (f, i) {
      const a = n >= 1 && n === Math.floor(n) ? juntas.slice(i * n, i * n + n).trim() : '';
      K[f[0]] = D.slug + (a ? '.' + a : '');
    });
  });
  // A capa dos vídeos (v6.1.7): o vídeo pede a miniatura com o sufixo "c", e
  // o servidor manda o quadro bom que o workflow escolheu (ou, sem ele ainda,
  // o primeiro quadro, como antes). Vídeo = o número na posição 9.
  const VID = {};
  D.secoes.forEach(function (s) { s.fotos.forEach(function (f) { if (typeof f[9] === 'number') VID[f[0]] = 1; }); });
  const lh3 = function (id, w) { return '/f/' + id + '/' + Math.round(w) + (rw ? '' : 'j') + (VID[id] ? 'c' : '') + '?k=' + (K[id] || D.slug); };
  // Link curto da foto (v3.8.3): #foto= com os 10 primeiros caracteres do ID
  // (o ID inteiro só se dois começarem igual). O link antigo, com o ID
  // inteiro, continua abrindo.
  const prefixos = {};
  D.secoes.forEach(function (s) { s.fotos.forEach(function (f) { const p = String(f[0]).slice(0, 10); prefixos[p] = (prefixos[p] || 0) + 1; }); });
  const codigoDe = function (id) { const p = String(id).slice(0, 10); return prefixos[p] > 1 ? id : p; };
  // O link de uma foto (v3.9.0): "<página>?foto=<código>". O servidor vê o
  // código e o cartão do WhatsApp mostra a própria foto. O #foto= antigo
  // continua abrindo.
  const FOTO_NO_LINK = (function () {
    const q = new URLSearchParams(location.search).get('foto');
    if (q && /^[A-Za-z0-9_-]+$/.test(q)) return q;
    const m = location.hash.match(/^#foto=([A-Za-z0-9_-]+)$/);
    return m ? m[1] : '';
  })();
  const semFotoNaBusca = function () {
    const q = new URLSearchParams(location.search);
    q.delete('foto');
    const s = q.toString();
    return location.pathname + (s ? '?' + s : '');
  };
  const enderecoDaFoto = function (id) { return location.pathname + '?foto=' + codigoDe(id); };
  const semExt = function (n) { return String(n || '').replace(/[.][^.]+$/, ''); };
  const LONGO_ESTIMADO = 4096;
  // O teto do visor sem ampliar (dadosSlide): a maior das AQUECE_LARGURAS.
  const LB_TETO = D.lbTeto || 2048;
  const reduz = function () {
    try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  };

  // Unidades decimais (1 MB = 1.000.000 bytes): é o que o iPhone, o Mac e o
  // Android mostram para o arquivo baixado — o número aqui tem de bater com o
  // da galeria do celular depois.
  function fmtBytes(n) {
    if (!n) return '';
    const mb = n / 1e6;
    if (mb < 1) return Math.max(1, Math.round(n / 1e3)) + ' KB';
    return mb.toLocaleString('pt-BR', { maximumFractionDigits: mb < 10 ? 1 : 0 }) + ' MB';
  }

  // ---- WebP: decide pelo que o navegador faz, não por user-agent ----
  // Primeiro o caminho síncrono: quem CODIFICA WebP num canvas também o
  // decodifica, e a grade sai no mesmo passo do script (a miniatura do LCP é
  // pedida antes). Quem não codifica (Safari antigo) cai na decodificação de
  // verdade, assíncrona, como antes.
  function webpPorCanvas() {
    try {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { return false; }
  }
  function detectaWebp(pronto) {
    if (webpPorCanvas()) { rw = '-rw'; pronto(); return; }
    const t = new Image();
    let feito = false;
    const fim = function (ok) { if (feito) return; feito = true; rw = ok ? '-rw' : ''; pronto(); };
    t.onload = function () { fim(t.width === 1); };
    t.onerror = function () { fim(false); };
    setTimeout(function () { fim(false); }, 1500);
    t.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
  }

  // ---- Grade justificada ----
  /** @type {{ sec: HTMLElement, grade: HTMLElement, lista: Foto[], }[]} */
  const grades = [];
  function monta() {
    // A fileira do servidor (#253) sai: a grade de verdade entra no lugar,
    // com as mesmas fotos e o mesmo endereço (já em cache, ou a caminho).
    const pronta = document.getElementById('g-pre');
    if (pronta) pronta.remove();
    const varias = D.secoes.length > 1;
    D.secoes.forEach(function (sec, s) {
      const secEl = document.createElement('section');
      secEl.className = 'g-sec';
      const cab = document.createElement('div');
      cab.className = 'g-sec-cab' + (varias ? '' : ' sem-titulo');
      if (varias) {
        const h2 = document.createElement('h2');
        h2.textContent = sec.nome || 'Fotos';
        cab.appendChild(h2);
      }
      secEl.appendChild(cab);
      const grade = document.createElement('div');
      grade.className = 'g-grade';
      secEl.appendChild(grade);
      main.appendChild(secEl);
      /** @type {Foto[]} */
      const lista = [];
      sec.fotos.forEach(function (f) {
        const i = fotos.length;
        // Item 1f: f[9] é o extra — número = vídeo (duração em segundos), lista
        // = Live Photo (o vídeo dele).
        const extra = f[9];
        const ehVid = typeof extra === 'number';
        const live = Array.isArray(extra) ? { id: extra[0], nome: extra[1], bytes: extra[2] } : null;
        const nova = !!(f[10] && visitaAnt && D.cr0 + f[10] * 60000 > visitaAnt);
        /** @type {Foto} */
        const foto = /** @type {Foto} */ (/** @type {unknown} */ (new FotoObj(f, s, i, ehVid, extra, live, nova)));
        fotos.push(foto);
        lista.push(foto);
      });
      grades.push({ sec: secEl, grade: grade, lista: lista });
    });
  }

  // v4.4.0: o quadradinho (o <a> com a <img>) só nasce quando a foto chega
  // perto da tela (ver enche) ou quando alguém pede f.el / f.img (visualizador,
  // folha de download). Criar os mil e tantos de uma vez na abertura custava
  // ~0,25 s no celular, e cada um ainda pesava no estilo e na pintura.
  // v4.4.0: um construtor (e não Object.create + Object.assign com um objeto
  // de passagem por foto) e o alt calculado só quando alguém pede: com 3.000
  // fotos, eram ~40 ms da abertura no celular.
  /** @this {any} */
  function FotoObj(f, s, i, ehVid, extra, live, nova) {
    this.id = f[0]; this.w = f[1]; this.h = f[2]; this.nome = f[3]; this.bytes = f[4];
    this.redes = f[5] >= 0 ? { bytes: f[5], nome: f[6] || f[3] } : null;
    this.autor = f[7] || 0; this.cauda = f[8] || ''; this.s = s; this.i = i;
    this.estimada = !(f[1] > 0 && f[2] > 0); this.video = ehVid; this.dur = ehVid ? extra : 0;
    this.live = live; this.nova = nova; this._el = null; this._img = null; this._passada = false; this._t = 0;
    this._w = 0; this._fator = 0; this._fatorAntes = 0; this._baixa = false; this._subindo = 0;
  }
  const FOTO_PROTO = FotoObj.prototype;
  Object.defineProperties(FOTO_PROTO, {
    el: { get: function () { if (!this._el) criaEl(this); return this._el; } },
    img: { get: function () { if (!this._el) criaEl(this); return this._img; } },
    alt: { get: function () { return altDe(this.i, this.video); } },
  });
  function criaEl(foto) {
    const i = foto.i;
    const a = document.createElement('a');
    a.className = 'g-t' + (foto.video ? ' g-video' : '') + (foto.nova ? ' nova' : '');
    a.href = '?foto=' + codigoDe(foto.id);
    a.dataset.i = String(i);
    a.dataset.ext = extDoNome(foto.nome).toUpperCase();
    const img = document.createElement('img');
    img.alt = foto.alt;
    img.decoding = 'async';
    // Preguiçosa por padrão; a diagramação torna "eager" só o que cai na
    // primeira tela (ver dimensiona).
    img.loading = 'lazy';
    const fv = document.createElement('span');
    fv.className = 'g-fav';
    fv.setAttribute('aria-hidden', 'true');
    fv.title = 'Favoritar (tecla F)';
    a.appendChild(img);
    a.appendChild(fv);
    if (foto.video || foto.live) {
      const sel = document.createElement('span');
      sel.className = foto.video ? 'g-play' : 'g-live';
      sel.setAttribute('aria-hidden', 'true');
      sel.textContent = foto.video ? (foto.dur > 0 ? fmtDur(foto.dur) : '') : 'LIVE';
      a.appendChild(sel);
    }
    if (foto.nova) {
      const nv = document.createElement('span');
      nv.className = 'g-nova';
      nv.setAttribute('aria-hidden', 'true');
      nv.textContent = 'nova';
      a.appendChild(nv);
    }
    if (D.dono) {
      const oc = document.createElement('span');
      oc.className = 'g-oc';
      oc.textContent = 'Oculta';
      a.appendChild(oc);
    }
    foto._el = a;
    foto._img = img;
    pintaFav(foto);
    if (D.dono) pintaOculta(foto);
    img.addEventListener('load', function () { carregou(foto); });
    // Miniatura que falhou (o site ou o Google recusou na rajada do
    // lançamento) tenta de novo, com espera crescente e sorteada, antes de
    // virar o quadro vazio: a falha não fica em cache, então pedir de novo
    // resolve. Sem isto, só recarregar a página trazia a foto.
    img.addEventListener('error', function () {
      // Cancelada ao esvaziar o bloco (ver esvazia): não é falha.
      if (!img.getAttribute('src')) return;
      // A maior (rede ruim) falhou: volta para a baixa, que está em cache.
      if (foto._subindo) { desceDeVolta(foto); subirDepois = performance.now() + 30000; return; }
      var n = Number(img.getAttribute('data-t') || 0);
      if (n >= D.tentativasMini) { img.classList.add('ok'); a.classList.add('sem-mini'); agendaFila(); return; }
      img.setAttribute('data-t', String(n + 1));
      setTimeout(function () {
        var conjunto = img.getAttribute('srcset'), unica = img.getAttribute('src');
        if (conjunto) { img.removeAttribute('srcset'); img.setAttribute('srcset', conjunto); }
        if (unica) { img.removeAttribute('src'); img.setAttribute('src', unica); }
      }, (n + 1) * 2000 + Math.random() * 2000);
    });
  }

  function proporcao(f) {
    return f.w > 0 && f.h > 0 ? Math.min(Math.max(f.w / f.h, 0.25), 5) : 1.5;
  }

  let larguraDiagramada = 0;
  function diagramaTudo() {
    const estilo = getComputedStyle(grades.length ? grades[0].grade : main);
    const W = Math.floor(main.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight));
    if (!W || W < 50) return;
    larguraDiagramada = main.clientWidth;
    const alvo = window.innerWidth >= 1200 ? 280 : W < 520 ? 300 : W < 900 ? 260 : 240;
    const gap = W < 520 ? 3 : 5;
    // Onde cada linha cai na página, aproximado (o título da seção conta como
    // 48 px): decide o que é "primeira tela" na primeira diagramação.
    const pos = { y: main.getBoundingClientRect().top + window.scrollY, primeira: true };
    grades.forEach(function (g) { diagrama(g, W, alvo, gap, pos); });
  }

  // v4.4.0: a grade vira blocos de linhas com altura fixa. Só os blocos perto
  // da tela têm as miniaturas dentro (enche); os outros são caixas vazias da
  // mesma altura, então a rolagem e a barra lateral não mudam. Um vigia só,
  // olhando dezenas de blocos (não milhares de fotos), enche e esvazia.
  const ALTURA_BLOCO = 800;
  /** @type {Map<Element, {linhas: {h: number, topo: number, primeira: boolean, itens: {f: Foto, w: number}[]}[], gap: number, cheio: boolean}>} */
  const blocos = new Map();
  /** @type {WeakMap<Foto, Element>} */
  const blocoDaFoto = new WeakMap();
  const vigiaBlocos = typeof IntersectionObserver === 'function' ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) enche(e.target);
      else esvazia(e.target);
    });
  }, { rootMargin: '1000px 0px' }) : null;
  function enche(el) {
    const b = blocos.get(el);
    if (!b || b.cheio) return;
    b.cheio = true;
    cheios.add(el);
    const frag = document.createDocumentFragment();
    b.linhas.forEach(function (l) {
      const row = document.createElement('div');
      row.className = 'g-linha';
      row.style.height = l.h + 'px';
      l.itens.forEach(function (it) {
        const a = it.f.el;
        a.style.width = it.w + 'px';
        dimensiona(it.f, it.w, l.topo, l.primeira);
        row.appendChild(a);
      });
      frag.appendChild(row);
    });
    el.replaceChildren(frag);
  }
  function esvazia(el) {
    const b = blocos.get(el);
    if (!b || !b.cheio) return;
    // Quem tem o foco (teclado) ou está no visualizador fica.
    if (el.contains(document.activeElement) || vendo) return;
    b.cheio = false;
    cheios.delete(el);
    cadaFotoDoBloco(el, function (f) {
      const img = f._img;
      if (f._subindo) desceDeVolta(f);
      if (!img || img.classList.contains('ok') || f._passada) return;
      f._fator = 0;
      if (img.getAttribute('srcset')) {
        img.removeAttribute('srcset');
        img.removeAttribute('src');
        img.removeAttribute('fetchpriority');
      }
      f._passada = true;
      passadas.push(f);
      // Só as 150 mais recentes (o que o navegador já baixava sozinho antes):
      // um arremesso até o fim de 3.000 fotos não vira 500 MB de dados.
      if (passadas.length > 150) /** @type {Foto} */ (passadas.shift())._passada = false;
    });
    el.replaceChildren();
  }
  // O visualizador e o foco precisam do quadradinho no lugar (a animação de
  // abrir e fechar parte dele).
  function garanteNaGrade(f) {
    // A foto pode estar num bloco que ainda não nasceu (ver completa).
    const antes = blocoDaFoto.get(f);
    if (aCompletar.length && !(antes && antes.isConnected)) completaTudo(null);
    const el = blocoDaFoto.get(f);
    if (el) enche(el);
  }

  // v4.4.0: rolagem rápida, a tela primeiro. Fora da primeira tela da página,
  // a miniatura não pede o arquivo sozinha: um segundo vigia (margem zero)
  // sabe quais blocos estão NA tela, e só eles pedem já, com prioridade alta.
  // Os da margem do vigia grande pedem quando a tela inteira saiu do
  // esqueleto. Bloco que esvazia cancela a miniatura que ainda não chegou (o
  // navegador continuava baixando as que o dedo já tinha passado, na frente
  // das que se vê: ~3,9 s para a tela aparecer depois de rolar até o fim); ela
  // vai para "passadas" (também as que o dedo passou sem pedir), baixadas em
  // segundo plano (4 por vez, a mais perto primeiro) com a rolagem parada e a
  // tela pronta. No arremesso (acima de 6.000 px/s) nem a tela pede.
  /** @type {Set<Element>} */
  const blocosNaTela = new Set();
  /** @type {Set<Element>} */
  const cheios = new Set();
  /** @type {Foto[]} */
  const passadas = [];
  /** @type {Foto[]} */
  let emVoo = [];
  /** @type {Foto[]} */
  let subindo = [];
  let filaMarcada = 0;
  let ultimaRolagem = 0;
  const vigiaTela = vigiaBlocos ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) blocosNaTela.add(e.target);
      else blocosNaTela.delete(e.target);
    });
    agendaFila();
  }) : null;
  // Velocidade da rolagem (px/s, suavizada): no arremesso a tela de agora some
  // no próximo quadro, então não vale pedir as miniaturas dela.
  let velocidade = 0;
  let yAnt = window.scrollY;
  window.addEventListener('scroll', function () {
    const t = performance.now();
    const dt = Math.max(8, t - ultimaRolagem);
    velocidade = dt > 200 ? 0 : velocidade * 0.5 + Math.abs(window.scrollY - yAnt) / dt * 500;
    yAnt = window.scrollY;
    ultimaRolagem = t;
  }, { passive: true });
  function agendaFila() {
    if (!filaMarcada) filaMarcada = requestAnimationFrame(function () { filaMarcada = 0; anda(); });
  }
  /** @param {Element} el @param {(f: Foto) => void} fn */
  function cadaFotoDoBloco(el, fn) {
    const b = blocos.get(el);
    if (b) b.linhas.forEach(function (l) { l.itens.forEach(function (it) { fn(it.f); }); });
  }
  const pronta = function (f) { return !f._img || f._img.classList.contains('ok'); };
  function anda() {
    if (velocidade > 6000 && performance.now() - ultimaRolagem < 150) { setTimeout(agendaFila, 120); return; }
    let falta = 0;
    blocosNaTela.forEach(function (el) {
      enche(el);
      cadaFotoDoBloco(el, function (f) {
        if (!f.img.srcset) {
          f.img.loading = 'eager';
          if (!f.video) f.img.setAttribute('fetchpriority', 'high');
          f._t = performance.now();
          poeSrc(f);
        }
        if (!pronta(f)) falta++;
      });
    });
    // Rede ruim: buraco na tela vem antes de qualquer subida de resolução.
    if (falta) { subindo.slice().forEach(desceDeVolta); return; }
    cheios.forEach(function (el) {
      if (!blocosNaTela.has(el)) cadaFotoDoBloco(el, function (f) { if (!f.img.srcset) poeSrc(f); });
    });
    // As subidas e as passadas, só com o dedo parado (senão a próxima tela
    // espera por elas). As subidas (da tela) antes das passadas.
    emVoo = emVoo.filter(function (f) { return !pronta(f) && !!f.img.getAttribute('src'); });
    subindo = subindo.filter(function (f) {
      if (f._subindo && performance.now() - f._subindo > 15000) { desceDeVolta(f); subirDepois = performance.now() + 30000; }
      return !!f._subindo;
    });
    /** @type {Foto[]} */
    const aSubir = [];
    if (performance.now() >= subirDepois) {
      blocosNaTela.forEach(function (el) {
        cadaFotoDoBloco(el, function (f) { if (f._baixa && !f._subindo && pronta(f) && f._img && f._img.isConnected) aSubir.push(f); });
      });
    }
    if (!passadas.length && !aSubir.length) return;
    if (performance.now() - ultimaRolagem < 400) { setTimeout(agendaFila, 450); return; }
    while (subindo.length < 2 && aSubir.length) sobe(/** @type {Foto} */ (aSubir.shift()));
    if (subindo.length) return;
    while (emVoo.length < (redeRuim ? 2 : 4) && passadas.length) {
      const f = /** @type {Foto} */ (passadas.pop());
      if (!f._passada || f.img.srcset) continue;
      f.img.loading = 'eager';
      f.img.setAttribute('fetchpriority', 'low');
      poeSrc(f);
      emVoo.push(f);
    }
  }

  // v4.4.0: a abertura só cria os blocos das primeiras telas. O resto fica
  // num calço com a mesma altura (e o mesmo data-n), trocado pelos blocos de
  // verdade no tempo ocioso: com 3.000 fotos, criar e vigiar os ~750 blocos de
  // uma vez era a maior parte da tarefa longa de abrir no celular.
  // Safari não tem requestIdleCallback: um quadro de ~12 ms depois de 50 ms.
  const quandoOcioso = window.requestIdleCallback || function (fn) {
    return setTimeout(function () {
      const t = performance.now();
      fn({ didTimeout: false, timeRemaining: function () { return Math.max(0, 12 - (performance.now() - t)); } });
    }, 50);
  };
  /** @type {{calco: Element, resto: {linhas: any[], h: number, n: number}[], gap: number}[]} */
  let aCompletar = [];
  let ociosoMarcado = false;
  function criaBloco(d, gap) {
    const el = document.createElement('div');
    el.className = 'g-bloco';
    el.style.height = d.h + 'px';
    // Quantas fotos o bloco tem, cheio ou não (leitura de testes e depuração).
    el.dataset.n = String(d.n);
    blocos.set(el, { linhas: d.linhas, gap: gap, cheio: false });
    d.linhas.forEach(function (l) { l.itens.forEach(function (it) { blocoDaFoto.set(it.f, el); }); });
    if (vigiaBlocos) vigiaBlocos.observe(el);
    if (vigiaTela) vigiaTela.observe(el);
    return el;
  }
  // Põe os blocos de verdade antes do calço, que encolhe na mesma medida (a
  // página não muda de altura). Sem prazo, vai até o fim (garanteNaGrade).
  /** @param {IdleDeadline | null} prazo */
  function completa(p, prazo) {
    if (!p.calco.isConnected) { p.resto = []; return; }
    const frag = document.createDocumentFragment();
    let h = 0, n = 0;
    // Pelo menos um por vez: o ocioso que vence pelo timeout chega sem tempo.
    while (p.resto.length && (!prazo || !n || prazo.timeRemaining() > 3)) {
      const d = p.resto.shift();
      frag.appendChild(criaBloco(d, p.gap));
      h += d.h;
      n += d.n;
    }
    p.calco.before(frag);
    if (!p.resto.length) { p.calco.remove(); return; }
    p.calco.style.height = (parseFloat(p.calco.style.height) - h) + 'px';
    p.calco.dataset.n = String(Number(p.calco.dataset.n) - n);
  }
  /** @param {IdleDeadline | null} prazo */
  function completaTudo(prazo) {
    let feito = false;
    while (aCompletar.length && (!prazo || !feito || prazo.timeRemaining() > 3)) {
      feito = true;
      completa(aCompletar[0], prazo);
      if (!aCompletar[0].resto.length) aCompletar.shift();
    }
    if (aCompletar.length) agendaResto();
  }
  function agendaResto() {
    if (ociosoMarcado) return;
    ociosoMarcado = true;
    quandoOcioso(function (prazo) { ociosoMarcado = false; completaTudo(prazo); }, { timeout: 1500 });
  }

  function diagrama(g, W, alvo, gap, pos) {
    if (pos && D.secoes.length > 1) pos.y += 48;
    g.grade.querySelectorAll('.g-bloco').forEach(function (el) {
      if (vigiaBlocos) vigiaBlocos.unobserve(el);
      if (vigiaTela) vigiaTela.unobserve(el);
      blocosNaTela.delete(el);
      cheios.delete(el);
      blocos.delete(el);
    });
    aCompletar = aCompletar.filter(function (p) { return !g.grade.contains(p.calco); });
    const mostradas = visiveisDe(g);
    g.sec.hidden = !mostradas.length;
    if (!mostradas.length) { g.grade.replaceChildren(); return; }
    /** @type {{h: number, topo: number, primeira: boolean, itens: {f: Foto, w: number}[]}[]} */
    let linhasBloco = [];
    let alturaBloco = 0;
    let nBloco = 0;
    /** @type {{linhas: any[], h: number, n: number}[]} */
    const descr = [];
    const fechaBloco = function () {
      if (!linhasBloco.length) return;
      descr.push({ linhas: linhasBloco, h: alturaBloco, n: nBloco });
      linhasBloco = [];
      alturaBloco = 0;
      nBloco = 0;
    };
    let linha = [];
    let soma = 0;
    let altura = 0;
    const fecha = function (ultima) {
      const livre = W - gap * (linha.length - 1);
      let h = livre / soma;
      const naoEstica = ultima && h > alvo * 1.15;
      if (naoEstica) h = alvo;
      h = Math.max(40, Math.floor(h));
      let usado = 0;
      const itens = linha.map(function (f, k) {
        let w = Math.floor(proporcao(f) * h);
        if (k === linha.length - 1 && !naoEstica) w = Math.max(20, livre - usado);
        usado += w;
        return { f: f, w: w };
      });
      linhasBloco.push({ h: h, topo: pos ? pos.y : Infinity, primeira: !!pos && pos.primeira, itens: itens });
      alturaBloco += h + gap;
      nBloco += itens.length;
      altura += h + gap;
      if (pos) { pos.y += h + gap; pos.primeira = false; }
      if (alturaBloco >= ALTURA_BLOCO) fechaBloco();
      linha = [];
      soma = 0;
    };
    mostradas.forEach(function (f) {
      linha.push(f);
      soma += proporcao(f);
      if (soma * alvo + gap * (linha.length - 1) >= W) fecha(false);
    });
    if (linha.length) fecha(true);
    fechaBloco();
    // Já: os blocos até duas telas abaixo da atual (o vigia olha 1.000 px além).
    const ate = window.scrollY + window.innerHeight * 2 + 1000;
    let k = 0;
    while (k < descr.length && (k === 0 || descr[k].linhas[0].topo < ate)) k++;
    const frag = document.createDocumentFragment();
    /** @type {Element[]} */
    const novos = [];
    for (let j = 0; j < k; j++) { const el = criaBloco(descr[j], gap); frag.appendChild(el); novos.push(el); }
    if (k < descr.length) {
      const resto = descr.slice(k);
      const calco = document.createElement('div');
      calco.className = 'g-bloco';
      calco.style.height = resto.reduce(function (s, d) { return s + d.h; }, 0) + 'px';
      calco.dataset.n = String(resto.reduce(function (s, d) { return s + d.n; }, 0));
      frag.appendChild(calco);
      aCompletar.push({ calco: calco, resto: resto, gap: gap });
      agendaResto();
    }
    g.grade.replaceChildren(frag);
    g.sec.style.containIntrinsicSize = 'auto ' + Math.ceil(altura + 60) + 'px';
    // O que cai na primeira tela enche já (sem esperar o vigia): é o LCP.
    novos.forEach(function (el) {
      const b = blocos.get(el);
      if (!vigiaBlocos || (b && b.linhas[0].topo < window.scrollY + window.innerHeight * 1.25)) enche(el);
    });
  }

  // A miniatura pede ao Google a menor largura que cobre o quadradinho em
  // pixels físicos: o navegador escolhe pelo srcset + sizes.
  // Teto de densidade das miniaturas (MINIATURA_DPR_TETO, config.js): o
  // "sizes" encolhe pelo fator do degrau do DPR, e o navegador escolhe a
  // miniatura como se a tela fosse no máximo 2×. A escada vem do servidor
  // (D.dpr) para ser a MESMA da pré-carga do LCP.
  // v4.4.0: qualidade máxima que a tela permite, sempre; o teto só volta se
  // o aparelho travar (ficaLeve): tarefas longas seguidas ou miniaturas da
  // tela demorando. Vale para as próximas miniaturas; as já baixadas ficam.
  const fatorLeve = (function () {
    const dpr = window.devicePixelRatio || 1;
    const escada = DX.dpr || [];
    for (let i = 0; i < escada.length; i++) if (dpr >= escada[i][0]) return escada[i][1];
    return 1;
  })();
  let fatorDpr = 1;
  /** @param {string} motivo */
  function ficaLeve(motivo) {
    if (main.dataset.leve || fatorLeve === 1) return;
    main.dataset.leve = motivo;
    if (!redeRuim) fatorDpr = fatorLeve;
  }
  // v4.4.0: rede MUITO ruim (2G, ou 3 das últimas 6 miniaturas da tela
  // levando mais de 6 s). A tela aparece primeiro: as próximas miniaturas
  // pedem 1 pixel físico por pixel da tela (fatorMinimo), e só depois, com a
  // tela inteira pronta e o dedo parado, as da tela sobem para a densidade de
  // antes (cheia, ou a do modo leve), 2 por vez. A foto baixa continua à vista
  // enquanto a maior chega (o navegador só troca quando ela termina). Buraco
  // na tela cancela as subidas em voo. Subida que leva mais de 8 s (ou falha)
  // pausa as subidas por 30 s; 3 subidas seguidas em menos de 1,5 s tiram a
  // página do modo (a rede melhorou).
  const fatorMinimo = (function () {
    const dpr = window.devicePixelRatio || 1;
    return dpr > 1 ? Math.round(1e4 / dpr) / 1e4 : 1;
  })();
  let redeRuim = false;
  let subirDepois = 0;
  let subidasRapidas = 0;
  /** @param {string} motivo */
  function entraRedeRuim(motivo) {
    if (redeRuim) return;
    redeRuim = true;
    main.dataset.rede = motivo;
    fatorDpr = Math.min(fatorDpr, fatorMinimo);
    subidasRapidas = 0;
  }
  function saiDaRedeRuim() {
    if (!redeRuim) return;
    redeRuim = false;
    delete main.dataset.rede;
    fatorDpr = main.dataset.leve ? fatorLeve : 1;
  }
  const fatorSubida = function () { return main.dataset.leve ? fatorLeve : 1; };
  // Largura que o navegador escolhe no srcset da grade para um fator.
  /** @param {Foto} f @param {number} k */
  const larguraNaGrade = function (f, k) {
    const precisa = f._w * k * (window.devicePixelRatio || 1);
    for (let i = 0; i < D.grade.length; i++) if (D.grade[i] >= precisa) return D.grade[i];
    return D.grade[D.grade.length - 1];
  };
  /** @param {Foto} f */
  function sobe(f) {
    f._baixa = false;
    const alvo = fatorSubida();
    if (larguraNaGrade(f, alvo) <= larguraNaGrade(f, f._fator)) return;
    f._fatorAntes = f._fator;
    f._fator = alvo;
    f._subindo = performance.now();
    subindo.push(f);
    f.img.sizes = tamanhoNaGrade(f);
  }
  // Volta para a baixa (já em cache): o navegador larga o pedido da maior.
  /** @param {Foto} f */
  function desceDeVolta(f) {
    if (!f._subindo) return;
    f._subindo = 0;
    f._fator = f._fatorAntes;
    f._baixa = true;
    subindo = subindo.filter(function (x) { return x !== f; });
    f.img.sizes = tamanhoNaGrade(f);
  }
  /** @param {number} ms */
  function mediuSubida(ms) {
    if (ms > 8000) { subirDepois = performance.now() + 30000; subidasRapidas = 0; return; }
    subidasRapidas = ms < 1500 ? subidasRapidas + 1 : 0;
    if (subidasRapidas >= 3 && main.dataset.rede === 'medida') saiDaRedeRuim();
  }
  const conexao = /** @type {any} */ (navigator).connection;
  const conexaoRuim = function () { return !!conexao && /^(slow-)?2g$/.test(String(conexao.effectiveType || '')); };
  if (conexaoRuim()) entraRedeRuim('conexao');
  if (conexao && conexao.addEventListener) {
    conexao.addEventListener('change', function () {
      if (conexaoRuim()) entraRedeRuim('conexao');
      else if (main.dataset.rede === 'conexao') { saiDaRedeRuim(); agendaFila(); }
    });
  }
  // Travando (1): três tarefas longas (150 ms ou mais) em 10 s, depois da
  // abertura. Só no Chrome/Android: o Safari não tem "longtask".
  try {
    /** @type {number[]} */
    const longas = [];
    new PerformanceObserver(function (l) {
      l.getEntries().forEach(function (e) {
        if (e.startTime < 4000 || e.duration < 150) return;
        longas.push(e.startTime);
        while (longas[0] < e.startTime - 10000) longas.shift();
        if (longas.length >= 3) ficaLeve('cpu');
      });
    }).observe({ type: 'longtask' });
  } catch (e) { /* sem longtask */ }
  // Travando (2): das últimas 6 miniaturas pedidas para a tela, 4 levaram
  // mais de 2,5 s (rede que não dá conta da densidade cheia).
  /** @type {boolean[]} */
  const lentas = [];
  /** @type {boolean[]} */
  const lentissimas = [];
  /** @param {Foto} f */
  function mediuTela(f) {
    if (!f._t) return;
    const ms = performance.now() - f._t;
    lentas.push(ms > 2500);
    lentissimas.push(ms > 6000);
    f._t = 0;
    if (lentas.length > 6) lentas.shift();
    if (lentissimas.length > 6) lentissimas.shift();
    if (lentissimas.filter(Boolean).length >= 3) entraRedeRuim('medida');
    else if (lentas.filter(Boolean).length >= 4) ficaLeve('rede');
  }
  function dimensiona(f, w, topo, primeiraLinha) {
    if (!f.img.srcset) {
      // Só na primeira vez (antes do src): o que cai na primeira tela baixa já,
      // e a primeira linha — onde está a maior foto da tela, o LCP — vai na
      // frente das outras. O resto espera chegar perto (loading=lazy), sem
      // disputar a banda com o que se vê.
      // Vídeo (v3.8.1): o Google demora para gerar a miniatura de vídeo
      // grande; ela vem depois das fotos e nunca segura a primeira tela.
      const perto = topo < window.innerHeight * 1.25;
      if (f.video) f.img.setAttribute('fetchpriority', 'low');
      else {
        if (perto) f.img.loading = 'eager';
        if (primeiraLinha) f.img.setAttribute('fetchpriority', 'high');
      }
      // v3.9.4: só a primeira tela ganha o srcset já. O resto ganha quando
      // chega perto (ver poeSrc): montar as ~13 URLs de cada uma das mil e
      // tantas miniaturas na abertura travava o celular por meio segundo.
      // v4.4.0: o bloco só enche perto da tela, então o srcset entra já
      // no topo da página; no resto, quem decide a ordem é a fila (anda).
      if (perto) f._t = performance.now();
      if (perto || !vigiaTela) poeSrc(f);
      else agendaFila();
    }
    f._w = w;
    f.img.sizes = tamanhoNaGrade(f);
  }
  // O fator fica na foto quando ela pede o arquivo: mudar de modo vale para
  // as próximas, e a grade se refazendo não troca a que já veio.
  /** @param {Foto} f */
  function tamanhoNaGrade(f) {
    const k = f._fator || fatorDpr;
    return (k === 1 ? f._w : Math.round(f._w * k * 100) / 100) + 'px';
  }
  function poeSrc(f) {
    if (f.img.srcset) return;
    f._passada = false;
    f._fator = fatorDpr;
    f._baixa = redeRuim && fatorDpr < fatorSubida();
    if (f._w) f.img.sizes = tamanhoNaGrade(f);
    f.img.srcset = D.grade.map(function (x) { return lh3(f.id, x) + ' ' + x + 'w'; }).join(', ');
    f.img.src = lh3(f.id, 400);
  }

  let reflow = 0;
  function agendaDiagrama() {
    if (reflow) return;
    reflow = requestAnimationFrame(function () { reflow = 0; diagramaTudo(); });
  }

  function carregou(f) {
    f.img.classList.add('ok');
    // Uma medida por vídeo; o bloco pode ser refeito (esvazia), a marca volta.
    if (f.video) { if (f._luz === undefined) f._luz = ehEscura(f.img); if (f._luz) f.el.classList.add('g-escura'); }
    if (f._subindo) {
      const ms = performance.now() - f._subindo;
      f._subindo = 0;
      subindo = subindo.filter(function (x) { return x !== f; });
      mediuSubida(ms);
    }
    mediuTela(f);
    agendaFila();
    // Sem dimensões no Drive (alguns HEIC/RAW): a miniatura dá a proporção, e a
    // grade se refaz uma vez. O tamanho real fica estimado até o visualizador.
    if (f.estimada && f.img.naturalWidth && !f.w) {
      const k = LONGO_ESTIMADO / Math.max(f.img.naturalWidth, f.img.naturalHeight);
      f.w = Math.round(f.img.naturalWidth * k);
      f.h = Math.round(f.img.naturalHeight * k);
      agendaDiagrama();
    }
  }

  // A miniatura de vídeo é o 1º quadro, e muito vídeo começa preto. Reduz a
  // imagem a 8×8 e olha o brilho: quase tudo perto do preto = sem conteúdo.
  // A miniatura vem do próprio site (/f/), então o canvas pode ler os pixels;
  // se não puder (navegador que bloqueia), fica como está.
  let telaLuz = null;
  function ehEscura(img) {
    try {
      if (!telaLuz) { telaLuz = document.createElement('canvas'); telaLuz.width = telaLuz.height = 8; }
      const cx = telaLuz.getContext('2d', { willReadFrequently: true });
      if (!cx || !img.naturalWidth) return false;
      cx.drawImage(img, 0, 0, 8, 8);
      const px = cx.getImageData(0, 0, 8, 8).data;
      let soma = 0, max = 0;
      for (let k = 0; k < px.length; k += 4) {
        const y = 0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2];
        soma += y; if (y > max) max = y;
      }
      return soma / 64 < 14 && max < 40;
    } catch (_) { return false; }
  }

  // ---- Favoritas ----
  // Ficam só neste aparelho (localStorage), e a página tem de funcionar com o
  // armazenamento bloqueado. Até a 4.1 havia também a "seleção" (✓), uma
  // segunda marca que confundia; na 4.4.0 ela se juntou às favoritas: o
  // coração é a única marca, e as favoritas se baixam e se compartilham.
  const CHAVE_SEL_ANTIGA = 'galeria:sel:' + D.slug;
  const CHAVE_FAV = 'galeria:fav:' + D.slug;
  function leLista(chave) {
    try {
      const salvo = JSON.parse(localStorage.getItem(chave) || '[]');
      if (Array.isArray(salvo)) return new Set(salvo.map(String));
    } catch (e) { /* armazenamento indisponível: vale só nesta visita */ }
    return new Set();
  }
  function gravaLista(chave, conjunto) {
    try { localStorage.setItem(chave, JSON.stringify(Array.from(conjunto))); } catch (e) { /* idem */ }
  }
  /** @type {Set<string>} */
  const fav = leLista(CHAVE_FAV);
  // A seleção antiga (até a 4.1) vira favorita uma vez, e a chave sai.
  (function () {
    const antiga = leLista(CHAVE_SEL_ANTIGA);
    if (!antiga.size) return;
    antiga.forEach(function (id) { fav.add(id); });
    gravaLista(CHAVE_FAV, fav);
    try { localStorage.removeItem(CHAVE_SEL_ANTIGA); } catch (e) { /* sem armazenamento */ }
  })();
  let filtroFav = false;
  let filtroNovas = false;
  // Seleção que chegou por link (#sel=id.id.id, #213): a galeria abre só com
  // essas fotos. Vive no fragmento — não vai ao servidor nem é gravada.
  /** @type {Set<string> | null} */
  let filtroLink = null;
  const MAX_LINK = 300;
  let vendo = false;
  const chips = document.getElementById('g-chips');
  const cab = document.getElementById('g-topo-cab');
  /** @type {HTMLButtonElement[]} */
  let chipsSec = [];
  /** @type {HTMLButtonElement | null} */
  let chipFav = null;

  /** As fotos na ordem em que aparecem agora (todas, ou só as favoritas). */
  let vistas = fotos;

  // Filtro por fotógrafo (-1 = todos): combina com as favoritas e com o link.
  let filtroAutor = -1;
  // Filtro por tipo (6.1.6): '' = tudo, 'foto' ou 'video'. Live Photo é foto.
  let filtroTipo = '';
  // Filtro por ano (v3.7.2): quando TODAS as seções da página são anos ("2026",
  // "2025 - Final"), as etiquetas do topo filtram em vez de rolar até a seção.
  let filtroSec = -1;
  // O ano de cada seção vem do servidor (do caminho: "2024 / Dia 1" é 2024);
  // o filtro é por ano, juntando as seções do mesmo ano (v3.8.2).
  const anosSec = D.secoes.map(function (sec, i) { const m = /^(19|20)[0-9][0-9](?![0-9])/.exec(String(sec.nome || '').trim()); return String(DX.secoes[i].ano || (m ? m[0] : '')); });
  const anosLista = anosSec.filter(function (a, i) { return a && anosSec.indexOf(a) === i; });
  const secoesSaoAnos = D.secoes.length > 1 && anosSec.every(Boolean) && anosLista.length > 1;
  // O ano escolhido fica lembrado neste aparelho (v3.8.3): voltar ao evento
  // reabre no mesmo ano. Quem chega por link de foto (?foto=) vê tudo.
  const CHAVE_ANO = 'gal-ano:' + D.slug + ':' + D.cap;
  if (secoesSaoAnos && !FOTO_NO_LINK) {
    try { const a = localStorage.getItem(CHAVE_ANO); const k = a ? anosLista.indexOf(a) : -1; if (k >= 0) filtroSec = k; } catch (e) { /* sem armazenamento */ }
  }
  function filtroAtivo() {
    const a = filtroAutor;
    const sc = filtroSec;
    const t = filtroTipo;
    const l = filtroLink;
    const base = l ? function (f) { return l.has(f.id); } : (filtroFav || filtroNovas) ? function (f) { return (!filtroFav || fav.has(f.id)) && (!filtroNovas || f.nova); } : null;
    if (a < 0 && sc < 0 && !t) return base;
    return function (f) { return (a < 0 || f.autor === a) && (sc < 0 || anosSec[f.s] === anosLista[sc]) && (!t || f.video === (t === 'video')) && (!base || base(f)); };
  }
  function visiveisDe(g) {
    const fn = filtroAtivo();
    return fn ? g.lista.filter(fn) : g.lista;
  }
  function recalculaVistas() {
    const fn = filtroAtivo();
    vistas = fn ? fotos.filter(fn) : fotos;
  }
  function salvaFav() { gravaLista(CHAVE_FAV, fav); }
  function pintaFav(f) {
    if (!f._el) return;
    const gosto = fav.has(f.id);
    f.el.classList.toggle('fav', gosto);
    // O coração é só visual (aria-hidden): o leitor de tela ouve o estado no nome.
    f.el.setAttribute('aria-label', (f.video ? 'Vídeo ' : f.live ? 'Live Photo ' : 'Foto ') + semExt(f.nome) + (f.video && f.dur > 0 ? ', ' + fmtDur(f.dur) : '') + (f.nova ? ', nova' : '') + (gosto ? ', favorita' : ''));
  }

  /** @returns {boolean} se a foto ficou favorita */
  function alternaFav(f) {
    const era = fav.has(f.id);
    if (era) fav.delete(f.id); else fav.add(f.id);
    salvaFav();
    pintaFav(f);
    atualizaChips();
    avisa(era ? 'Removida das favoritas' : 'Favorita guardada, só neste aparelho');
    // Com o visualizador aberto a lista não muda debaixo dele: refaz ao fechar.
    if (filtroFav && !vendo) {
      if (!fav.size) ligaFiltroFav(false);
      else { recalculaVistas(); agendaDiagrama(); }
    }
    return !era;
  }
  // ---- Seleção por link (#213) ----
  // As favoritas viram um link com os ids no fragmento: quem abre vê só elas.
  // Num álbum de família ou privado o link não fura nada — o servidor segue
  // pedindo o passe do portão para abrir a galeria.
  function linkDasFavoritas() {
    const ids = fotos.filter(function (f) { return fav.has(f.id); }).map(function (f) { return f.id; });
    return { url: location.origin + location.pathname + '#sel=' + ids.slice(0, MAX_LINK).join('.'), n: Math.min(ids.length, MAX_LINK), cortou: ids.length > MAX_LINK };
  }
  function compartilhaFavoritas() {
    const l = linkDasFavoritas();
    if (!l.n) { avisa('Marque fotos com o coração primeiro'); return; }
    const aviso = l.cortou ? 'Link com as primeiras ' + MAX_LINK + ' favoritas copiado' : 'Link com ' + l.n + (l.n === 1 ? ' foto copiado' : ' fotos copiado');
    const h1 = document.getElementById('g-h1');
    const titulo = (h1 ? (h1.textContent || '') : document.title) + ' — minha seleção';
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      navigator.share({ title: titulo, url: l.url }).catch(function () {});
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(l.url).then(function () { avisa(aviso); }, function () { avisa(l.url); });
    } else {
      avisa(l.url);
    }
  }
  /** Lê #sel= do endereço. Devolve quantas fotos do link existem aqui. */
  function leSelecaoDoLink() {
    const m = location.hash.match(/^#sel=([A-Za-z0-9_.-]+)$/);
    if (!m) return -1;
    const pedidas = m[1].split('.').filter(function (id) { return /^[A-Za-z0-9_-]{10,200}$/.test(id); }).slice(0, MAX_LINK);
    const aqui = new Set(pedidas.filter(function (id) { return fotos.some(function (f) { return f.id === id; }); }));
    if (!aqui.size) return 0;
    filtroLink = aqui;
    document.body.classList.add('g-so-link');
    recalculaVistas();
    return aqui.size;
  }
  function saiDoLink() {
    filtroLink = null;
    document.body.classList.remove('g-so-link');
    history.replaceState(history.state, '', location.pathname + location.search);
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
  }
  /** Guarda as fotos do link nas favoritas deste aparelho. */
  function guardaDoLink() {
    if (!filtroLink) return;
    let novas = 0;
    filtroLink.forEach(function (id) { if (!fav.has(id)) { fav.add(id); novas++; } });
    salvaFav();
    fotos.forEach(pintaFav);
    montaChips();
    avisa(novas ? novas + (novas === 1 ? ' foto guardada nas favoritas' : ' fotos guardadas nas favoritas') : 'Já estavam nas suas favoritas');
  }

  function ligaFiltroAutor(k) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-autor';
    filtroAutor = k === filtroAutor ? -1 : k;
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-autor"][aria-pressed="true"]') || chips.querySelector('[data-acao="filtro-autor"]') : null;
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  function ligaFiltroTipo(t) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-tipo';
    filtroTipo = t === filtroTipo ? '' : t;
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-tipo"][data-tipo="' + t + '"]') : null;
      if (alvo) /** @type {HTMLElement} */ (alvo).focus({ preventScroll: true });
    }
  }

  function ligaFiltroSec(k) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-sec';
    filtroSec = k === filtroSec ? -1 : k;
    try { if (filtroSec >= 0) localStorage.setItem(CHAVE_ANO, anosLista[filtroSec]); else localStorage.removeItem(CHAVE_ANO); } catch (e) { /* idem */ }
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-sec"][aria-pressed="true"]') || chips.querySelector('[data-acao="filtro-sec"]') : null;
      if (alvo) /** @type {HTMLElement} */ (alvo).focus({ preventScroll: true });
    }
  }

  function ligaFiltroNovas(liga) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-novas';
    filtroNovas = liga;
    recalculaVistas();
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco) {
      const alvo = chips ? chips.querySelector('[data-acao="filtro-novas"]') : null;
      if (alvo) /** @type {HTMLElement} */ (alvo).focus({ preventScroll: true });
    }
  }

  function ligaFiltroFav(liga) {
    const tinhaFoco = !!document.activeElement && /** @type {HTMLElement} */ (document.activeElement).dataset.acao === 'filtro-fav';
    filtroFav = liga;
    recalculaVistas();
    document.body.classList.toggle('g-so-fav', liga);
    montaChips();
    diagramaTudo();
    window.scrollTo(0, 0);
    if (tinhaFoco && chipFav) chipFav.focus({ preventScroll: true });
  }

  // ---- Faixa de chips: seções (com a contagem) e favoritas ----
  function medeTopo() {
    if (cab) document.documentElement.style.setProperty('--topo', cab.offsetHeight + 'px');
  }
  function botaoChip(nome, n) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-chip';
    b.appendChild(document.createTextNode(nome));
    const c = document.createElement('small');
    c.textContent = String(n);
    b.appendChild(c);
    return b;
  }
  /** Os fotógrafos com foto na página — só aparecem quando há mais de um. */
  function autoresDaPagina() {
    const n = {};
    fotos.forEach(function (f) { n[f.autor] = (n[f.autor] || 0) + 1; });
    const pos = function (k) { const i = (D.ordemAutores || []).indexOf(k); return i < 0 ? 1000 + k : i; };
    return Object.keys(n).map(Number).sort(function (a, b) { return pos(a) - pos(b); }).map(function (k) { return { k: k, n: n[k] }; });
  }
  function chipsAutores() {
    const l = autoresDaPagina();
    if (l.length < 2 || !chips) return;
    const grupo = document.createElement('span');
    grupo.className = 'g-chips-grupo';
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', 'Fotógrafo');
    const todos = botaoChip('Todos', fotos.length);
    todos.dataset.acao = 'filtro-autor';
    todos.dataset.aut = '-1';
    todos.setAttribute('aria-pressed', String(filtroAutor < 0));
    grupo.appendChild(todos);
    l.forEach(function (a) {
      const b = botaoChip(D.autores[a.k] || 'Fotos', a.n);
      b.dataset.acao = 'filtro-autor';
      b.dataset.aut = String(a.k);
      b.setAttribute('aria-pressed', String(filtroAutor === a.k));
      grupo.appendChild(b);
    });
    chips.appendChild(grupo);
  }
  /** Fotos / Vídeos: só quando a página tem os dois tipos. */
  function chipsTipo() {
    if (!chips) return;
    const nv = fotos.filter(function (f) { return f.video; }).length;
    if (!nv || nv === fotos.length) return;
    const grupo = document.createElement('span');
    grupo.className = 'g-chips-grupo';
    grupo.setAttribute('role', 'group');
    grupo.setAttribute('aria-label', 'Tipo');
    [['foto', 'Fotos', fotos.length - nv], ['video', 'Vídeos', nv]].forEach(function (x) {
      const b = botaoChip(String(x[1]), Number(x[2]));
      b.dataset.acao = 'filtro-tipo';
      b.dataset.tipo = String(x[0]);
      b.setAttribute('aria-pressed', String(filtroTipo === x[0]));
      grupo.appendChild(b);
    });
    chips.appendChild(grupo);
  }
  function montaChips() {
    if (!chips) return;
    chips.replaceChildren();
    chipsSec = [];
    if (filtroLink) {
      const b = botaoChip('Seleção recebida', filtroLink.size);
      b.dataset.acao = 'sai-link';
      b.setAttribute('aria-pressed', 'true');
      b.title = 'Toque para ver todas as fotos';
      chips.appendChild(b);
      const g = document.createElement('button');
      g.type = 'button';
      g.className = 'g-chip';
      g.dataset.acao = 'guarda-link';
      g.textContent = 'Guardar nas minhas favoritas';
      chips.appendChild(g);
      chipsAutores();
      chipFav = null;
      chips.hidden = false;
      medeTopo();
      return;
    }
    if (secoesSaoAnos) {
      const grupo = document.createElement('span');
      grupo.className = 'g-chips-grupo g-chips-anos';
      grupo.setAttribute('role', 'group');
      grupo.setAttribute('aria-label', 'Ano');
      const todos = botaoChip('Todos os anos', fotos.length);
      todos.dataset.acao = 'filtro-sec';
      todos.dataset.sec = '-1';
      todos.setAttribute('aria-pressed', String(filtroSec < 0));
      grupo.appendChild(todos);
      anosLista.forEach(function (ano, k) {
        const n = D.secoes.reduce(function (t, sec, i) { return t + (anosSec[i] === ano ? sec.fotos.length : 0); }, 0);
        const b = botaoChip(ano, n);
        b.dataset.acao = 'filtro-sec';
        b.dataset.sec = String(k);
        b.setAttribute('aria-pressed', String(filtroSec === k));
        grupo.appendChild(b);
      });
      chips.appendChild(grupo);
    } else if (D.secoes.length > 1 && !filtroFav && !filtroNovas) {
      D.secoes.forEach(function (sec, k) {
        const b = botaoChip(sec.nome || 'Fotos', sec.fotos.length);
        b.dataset.acao = 'ir-sec';
        b.dataset.sec = String(k);
        chips.appendChild(b);
        chipsSec.push(b);
      });
      chipsSec[0].setAttribute('aria-current', 'true');
    }
    chipsAutores();
    chipsTipo();
    const nNovas = fotos.filter(function (f) { return f.nova; }).length;
    if (nNovas) {
      const bn = botaoChip('Só as novas', nNovas);
      bn.dataset.acao = 'filtro-novas';
      bn.setAttribute('aria-pressed', String(filtroNovas));
      bn.title = 'Fotos que chegaram depois da sua última visita';
      chips.appendChild(bn);
    }
    chipFav = null;
    if (fav.size || filtroFav) {
      const b = botaoChip('Favoritas', fav.size);
      b.dataset.acao = 'filtro-fav';
      b.setAttribute('aria-pressed', String(filtroFav));
      b.title = 'Fica só neste aparelho';
      chips.appendChild(b);
      chipFav = b;
      // Com o filtro ligado, o que se faz com elas: baixar (o que era o
      // "Baixar" da seleção) e mandar o link.
      if (filtroFav && fav.size) {
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'g-chip g-chip-prim';
        d.dataset.acao = 'baixar-fav';
        d.textContent = 'Baixar';
        chips.appendChild(d);
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'g-chip';
        c.dataset.acao = 'compartilhar-fav';
        c.title = 'Um link que abre a galeria só com estas fotos';
        c.textContent = 'Compartilhar';
        chips.appendChild(c);
      }
    }
    chips.hidden = !chips.childElementCount;
    medeTopo();
    marcaAtiva();
  }
  function atualizaChips() {
    if (!chips) return;
    if (filtroLink) return;
    if (!!chipFav !== !!(fav.size || filtroFav)) { montaChips(); return; }
    const n = chipFav ? chipFav.querySelector('small') : null;
    if (n) n.textContent = String(fav.size);
  }
  const secVisiveis = new Set();
  function marcaAtiva() {
    if (!chipsSec.length) return;
    let ativa = -1;
    grades.forEach(function (g, k) { if (ativa < 0 && secVisiveis.has(g.sec)) ativa = k; });
    if (ativa < 0) return;
    chipsSec.forEach(function (b, k) {
      if (k === ativa) { b.setAttribute('aria-current', 'true'); centraChip(b); } else b.removeAttribute('aria-current');
    });
  }
  function centraChip(b) {
    if (!chips || chips.scrollWidth <= chips.clientWidth) return;
    const esq = b.getBoundingClientRect().left - chips.getBoundingClientRect().left + chips.scrollLeft;
    chips.scrollTo({ left: esq - (chips.clientWidth - b.offsetWidth) / 2, behavior: reduz() ? 'auto' : 'smooth' });
  }
  function observaSecoes() {
    if (typeof IntersectionObserver !== 'function') return;
    // Uma faixa estreita a 35% da altura da tela: a seção que a cruza é a atual.
    const io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) secVisiveis.add(e.target); else secVisiveis.delete(e.target); });
      marcaAtiva();
    }, { rootMargin: '-35% 0px -60% 0px' });
    grades.forEach(function (g) { io.observe(g.sec); });
  }
  function irParaSecao(k) {
    const g = grades[k];
    if (!g) return;
    g.sec.scrollIntoView({ behavior: reduz() ? 'auto' : 'smooth', block: 'start' });
    chipsSec.forEach(function (b, n) { if (n === k) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }

  // ---- Voltar ao topo ----
  const botaoTopo = document.getElementById('g-topo');
  let rolagem = 0;
  function atualizaTopo() {
    rolagem = 0;
    if (botaoTopo) botaoTopo.classList.toggle('on', window.scrollY > window.innerHeight * 2);
  }
  window.addEventListener('scroll', function () {
    if (!rolagem) rolagem = requestAnimationFrame(atualizaTopo);
  }, { passive: true });

  // ---- Visualizador (PhotoSwipe) ----
  /** @type {any} */
  let lightbox = null;
  /** @type {Promise<any> | null} */
  let carregandoLb = null;

  // ---- Vídeo no visualizador: player estilo reels (v4.4.0) ----
  // Um <video> comum servido pela própria origem (/galeria/.../video/<id>,
  // com Range): ocupa o slide, começa a tocar MUDO quando o slide fica ativo,
  // toque pausa/continua (ícone grande que some), botão de som redondo (a
  // escolha vale para a sessão), barra fina arrastável e o tempo que falta.
  // O src só entra no primeiro play: os slides vizinhos pré-carregados mostram
  // o pôster (a miniatura lh3 de sempre) sem baixar nada do vídeo.
  // Se o <video> falhar (formato que o navegador não toca, erro do Google),
  // o slide cai no player do Drive, como antes: fachada + iframe no toque.
  const ID_DRIVE_RE = /^[A-Za-z0-9_-]{10,200}$/;
  let somLigado = false;
  try { somLigado = sessionStorage.getItem('g-som') === '1'; } catch (e) { /* sem storage: mudo */ }
  // A versão leve do vídeo (src/video-leve.js): 720p em tela estreita ou rede
  // lenta, 1080p no resto. Sem ela, o servidor entrega o original.
  function qualidadeDoVideo() {
    const c = navigator.connection;
    const lenta = !!(c && (c.saveData || /(^|-)2g$|^3g$/.test(c.effectiveType || '')));
    return lenta || Math.min(window.innerWidth, window.innerHeight) < 700 ? '720' : '1080';
  }
  function urlVideo(f) {
    return '/galeria/' + encodeURIComponent(D.slug) + (D.cap ? '/' + encodeURIComponent(D.cap) : '') + '/video/' + f.id + '?q=' + qualidadeDoVideo();
  }
  function mostraFachada(box, f) {
    if (box.gPlayer) { box.gPlayer.destroi(); box.gPlayer = null; }
    box.replaceChildren();
    box.classList.remove('sem-mini', 'g-reel');
    const img = document.createElement('img');
    img.alt = f.alt;
    img.decoding = 'async';
    img.addEventListener('error', function () { img.remove(); box.classList.add('sem-mini'); });
    img.src = lh3(f.id, 1280);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-vid-play';
    b.setAttribute('aria-label', 'Tocar o vídeo ' + semExt(f.nome));
    b.addEventListener('click', function (ev) { ev.stopPropagation(); tocaNoDrive(box, f); });
    box.appendChild(img);
    box.appendChild(b);
    if (f.dur > 0) {
      const d = document.createElement('span');
      d.className = 'g-vid-dur';
      d.textContent = fmtDur(f.dur);
      box.appendChild(d);
    }
  }
  function tocaNoDrive(box, f) {
    if (D.semDrive) {
      const p = document.createElement('p');
      p.className = 'g-vid-erro';
      p.textContent = 'Este vídeo não abre neste navegador. Tente baixar.';
      box.replaceChildren(p);
      return;
    }
    if (!ID_DRIVE_RE.test(f.id)) return;
    const fr = document.createElement('iframe');
    fr.src = 'https://drive.google.com/file/d/' + f.id + '/preview';
    fr.title = 'Vídeo ' + semExt(f.nome);
    fr.allow = 'fullscreen';
    fr.allowFullscreen = true;
    fr.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(fr);
    fr.focus();
  }
  // Os controles não deixam o PhotoSwipe começar um arrasto (troca de slide)
  // nem tratar o toque como "mostrar/esconder a barra".
  function isolaDoPswp(el) {
    ['pointerdown', 'pointerup', 'mousedown', 'touchstart'].forEach(function (t) {
      el.addEventListener(t, function (ev) { ev.stopPropagation(); });
    });
  }
  function montaPlayer(box, f) {
    box.replaceChildren();
    box.classList.add('g-reel');
    const v = document.createElement('video');
    v.className = 'g-vid-tela';
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.muted = !somLigado;
    v.loop = true;
    v.preload = 'none';
    v.poster = lh3(f.id, 1280);
    v.setAttribute('aria-label', 'Vídeo ' + semExt(f.nome));
    v.disableRemotePlayback = true;
    const ico = document.createElement('span');
    ico.className = 'g-vid-ico';
    ico.setAttribute('aria-hidden', 'true');
    const som = document.createElement('button');
    som.type = 'button';
    som.className = 'g-vid-som';
    const barra = document.createElement('div');
    barra.className = 'g-vid-barra';
    barra.tabIndex = 0;
    barra.setAttribute('role', 'slider');
    barra.setAttribute('aria-label', 'Posição do vídeo');
    barra.setAttribute('aria-valuemin', '0');
    const prog = document.createElement('span');
    prog.className = 'g-vid-prog';
    barra.appendChild(prog);
    const resta = document.createElement('span');
    resta.className = 'g-vid-resta';
    resta.setAttribute('aria-hidden', 'true');
    box.append(v, ico, som, barra, resta);
    isolaDoPswp(som);
    isolaDoPswp(barra);

    let ativo = false;
    let caiu = false;
    const dur = function () { return isFinite(v.duration) && v.duration > 0 ? v.duration : (f.dur || 0); };
    function pintaSom() {
      som.classList.toggle('mudo', v.muted);
      som.setAttribute('aria-pressed', v.muted ? 'false' : 'true');
      som.setAttribute('aria-label', v.muted ? 'Ligar o som' : 'Desligar o som');
    }
    function pintaTempo() {
      const d = dur();
      const t = Math.min(v.currentTime || 0, d || 0);
      prog.style.transform = 'scaleX(' + (d ? t / d : 0) + ')';
      resta.textContent = d ? '-' + fmtDur(d - t) : '';
      barra.setAttribute('aria-valuemax', String(Math.round(d)));
      barra.setAttribute('aria-valuenow', String(Math.round(t)));
      barra.setAttribute('aria-valuetext', fmtDur(t) + ' de ' + fmtDur(d));
    }
    function pintaPausa() { box.classList.toggle('pausado', v.paused); }
    function toca() {
      if (caiu) return;
      if (!v.getAttribute('src')) { v.preload = 'auto'; v.src = urlVideo(f); }
      const p = v.play();
      // Autoplay com som bloqueado (o navegador exige um toque): tenta mudo.
      if (p && p.catch) {
        p.catch(function (err) {
          if (err && err.name === 'NotAllowedError' && !v.muted) { v.muted = true; pintaSom(); v.play().catch(function () { pintaPausa(); }); } else pintaPausa();
        });
      }
    }
    function pausa() { if (!v.paused) v.pause(); }
    function alterna(ev) {
      if (v.paused) toca(); else pausa();
      box.classList.remove('pisca');
      if (!reduz()) { void box.offsetWidth; box.classList.add('pisca'); }
      if (ev) ev.preventDefault();
    }
    function cai() {
      if (caiu) return;
      caiu = true;
      const aindaAtivo = ativo;
      mostraFachada(box, f);
      // O player do Drive só entra num toque (sem autoplay de terceiro).
      if (aindaAtivo) { const b = box.querySelector('.g-vid-play'); if (b) b.focus({ preventScroll: true }); }
    }
    v.addEventListener('error', cai);
    v.addEventListener('play', pintaPausa);
    v.addEventListener('pause', pintaPausa);
    v.addEventListener('waiting', function () { box.classList.add('espera'); });
    ['playing', 'canplay', 'seeked'].forEach(function (t) { v.addEventListener(t, function () { box.classList.remove('espera'); }); });
    v.addEventListener('timeupdate', pintaTempo);
    v.addEventListener('loadedmetadata', pintaTempo);
    v.addEventListener('volumechange', pintaSom);

    // Mouse: o clique nativo no vídeo (o PhotoSwipe não trata clique fora de
    // .pswp__img). Toque: o tapAction (tratado em preparaLightbox), para não
    // alternar duas vezes. Arrasto de mais de 10 px não é clique.
    let ini = null;
    v.addEventListener('pointerdown', function (ev) { ini = { x: ev.clientX, y: ev.clientY, mouse: ev.pointerType === 'mouse' }; });
    v.addEventListener('click', function (ev) {
      const s = ini;
      ini = null;
      if (!s || !s.mouse) return;
      if (Math.abs(ev.clientX - s.x) > 10 || Math.abs(ev.clientY - s.y) > 10) return;
      alterna(ev);
    });

    som.addEventListener('click', function (ev) {
      ev.stopPropagation();
      v.muted = !v.muted;
      somLigado = !v.muted;
      try { sessionStorage.setItem('g-som', somLigado ? '1' : '0'); } catch (e) { /* sem storage */ }
      if (v.paused && ativo) toca();
    });

    function vaiPara(clientX) {
      const r = barra.getBoundingClientRect();
      const d = dur();
      if (!d || !r.width) return;
      const x = Math.min(Math.max(clientX - r.left, 0), r.width);
      v.currentTime = (x / r.width) * d;
      pintaTempo();
    }
    let arrastando = false;
    barra.addEventListener('pointerdown', function (ev) {
      arrastando = true;
      box.classList.add('arrasta');
      try { barra.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura */ }
      vaiPara(ev.clientX);
    });
    barra.addEventListener('pointermove', function (ev) { if (arrastando) vaiPara(ev.clientX); });
    const solta = function () { arrastando = false; box.classList.remove('arrasta'); };
    barra.addEventListener('pointerup', solta);
    barra.addEventListener('pointercancel', solta);
    barra.addEventListener('click', function (ev) { ev.stopPropagation(); });
    // Teclado na barra: setas andam 5 s, Home/End vão às pontas. As teclas
    // não sobem para o PhotoSwipe (que trocaria de slide com as setas).
    barra.addEventListener('keydown', function (ev) {
      const d = dur();
      let alvo = null;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') alvo = v.currentTime + 5;
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') alvo = v.currentTime - 5;
      else if (ev.key === 'Home') alvo = 0;
      else if (ev.key === 'End') alvo = d;
      if (alvo === null || !d) return;
      ev.preventDefault();
      ev.stopPropagation();
      v.currentTime = Math.min(Math.max(alvo, 0), d);
      pintaTempo();
    });

    pintaSom();
    pintaTempo();
    pintaPausa();
    return {
      ativa: function () { ativo = true; toca(); },
      desativa: function () { ativo = false; pausa(); },
      alterna: alterna,
      contem: function (el) { return !!el && (el === v || el === box || (box.contains(el) && !som.contains(el) && !barra.contains(el))); },
      destroi: function () {
        ativo = false;
        pausa();
        v.removeAttribute('src');
        try { v.load(); } catch (e) { /* já solto */ }
      },
    };
  }
  function montaVideo(f) {
    const box = document.createElement('div');
    box.className = 'pswp__content g-vid';
    if (typeof HTMLVideoElement === 'undefined' || !ID_DRIVE_RE.test(f.id)) mostraFachada(box, f);
    else box.gPlayer = montaPlayer(box, f);
    return box;
  }
  // O player do slide atual (ou null).
  function playerAtual() {
    const pswp = lightbox && lightbox.pswp;
    const c = pswp && pswp.currSlide && pswp.currSlide.content;
    return c && c.element && c.element.gPlayer ? c.element.gPlayer : null;
  }

  // O quadro de espera do slide: a miniatura da grade quando ela já carregou
  // (está no cache); se a grade ainda não chegou nessa foto (carga preguiçosa;
  // currentSrc vazio ou o GIF), a mesma URL de 400 px que a grade pediria,
  // pequena e já aquecida no R2. Sem isso o slide ficava cinza até a foto.
  /** @param {Foto} f */
  function miniaturaDe(f) {
    const s = f.img.currentSrc;
    return s && s.indexOf('data:') !== 0 ? s : lh3(f.id, 400);
  }

  function dadosSlide(f) {
    if (f.video) {
      return {
        type: 'video',
        width: f.w || 1280,
        height: f.h || 720,
        msrc: f.img.currentSrc || undefined,
        alt: f.alt,
        element: f.el,
        foto: f,
      };
    }
    const maior = f.w || LONGO_ESTIMADO;
    const larguras = D.larguras.filter(function (x) { return x < maior; });
    larguras.push(maior);
    /** @param {number[]} ls */
    const conjunto = function (ls) { return ls.map(function (x) { return lh3(f.id, x) + ' ' + x + 'w'; }).join(', '); };
    // Rede muito ruim (v4.4.0): a foto abre com 1 pixel físico por pixel da
    // tela e sobe para a resolução cheia quando assenta (sobeNoVisualizador).
    if (redeRuim) {
      const teto = larguras.find(function (x) { return x >= window.innerWidth; }) || maior;
      const baixas = larguras.filter(function (x) { return x <= teto; });
      return {
        src: lh3(f.id, teto),
        srcset: conjunto(baixas),
        gCheio: baixas.length < larguras.length ? conjunto(larguras) : '',
        width: f.w || LONGO_ESTIMADO,
        height: f.h || Math.round(LONGO_ESTIMADO / 1.5),
        msrc: miniaturaDe(f),
        alt: f.alt,
        element: f.el,
      };
    }
    // Passar as fotos rápido (02/12/2026): o visor fica nas larguras que o
    // indexador já deixou no R2 (até LB_TETO, ver AQUECE_LARGURAS), que saem
    // em ~50 ms; acima disso cada foto ia ao Google na primeira vez (0,7 a
    // 2 s) e a foto aparecia borrada até chegar. A cheia só ao ampliar.
    const leves = larguras.filter(function (x) { return x <= LB_TETO; });
    if (!leves.length) leves.push(larguras[0]);
    return {
      src: lh3(f.id, Math.min(maior, 1600)),
      srcset: conjunto(leves),
      gCheio: leves.length < larguras.length ? conjunto(larguras) : '',
      gSoAoAmpliar: true,
      width: f.w || LONGO_ESTIMADO,
      height: f.h || Math.round(LONGO_ESTIMADO / 1.5),
      msrc: miniaturaDe(f),
      alt: f.alt,
      element: f.el,
    };
  }

  const ICONE_BAIXAR = '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="M15 6h2v12.2l4.3-4.3 1.4 1.4-6.7 6.7-6.7-6.7 1.4-1.4 4.3 4.3zM8 24h16v2H8z"/></svg>';
  const ICONE_CAPA = '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="M7 8h18v16H7zM9 10v9.6l4.5-4.6 3.5 3.5 2.5-2.5L23 19.5V10z"/><circle cx="20" cy="13" r="1.6"/></svg>';
  const ICONE_BAIXAR_SVG = '<svg viewBox="0 0 32 32" fill="currentColor"><path d="M15 6h2v12.2l4.3-4.3 1.4 1.4-6.7 6.7-6.7-6.7 1.4-1.4 4.3 4.3zM8 24h16v2H8z"/></svg>';
  const ICONE_CORACAO_PSWP = '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="M16 27.500 14.300 26C8.600 20.900 5 17.700 5 13.600 5 10.400 7.500 8 10.600 8c1.800 0 3.500.8 4.600 2.100l.8.9.8-.9C18 8.800 19.700 8 21.500 8 24.500 8 27 10.400 27 13.600c0 4.100-3.600 7.300-9.300 12.400z"/></svg>';
  const ICONE_COMPARTILHAR = '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="M16 5l6 6-1.400 1.400L17 8.800V20h-2V8.800l-3.600 3.600L10 11zM8 15h4v2h-2v9h12v-9h-2v-2h4v13H8z"/></svg>';
  const ICONE_OCULTAR = '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="M16 9c-5.500 0-9.300 4.400-10.500 7 1.200 2.600 5 7 10.500 7s9.300-4.400 10.500-7C25.300 13.400 21.500 9 16 9zm0 11.500a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9zM6.400 5 5 6.400 25.600 27 27 25.600z"/></svg>';

  // ---- Voltar fecha a camada de cima, como num app ----
  // O visualizador e a folha de download empilham UMA entrada cada no
  // histórico. O "voltar" — botão do Android, gesto do iPhone, tecla do
  // navegador — fecha só a camada de cima, em vez de sair da galeria. Com
  // replaceState puro, o voltar com uma foto aberta levava de volta ao painel.
  // O ouvinte do popstate mora no fim, depois da folha existir.
  function noTopo(marca) {
    return !!(history.state && history.state.g === marca);
  }
  // 02/12/2026 (dono: "quando baixo, fica na pqp da galeria"): o voltar que
  // fecha a camada (o nosso history.back() ou o do usuário) fazia o navegador
  // RESTAURAR a rolagem de quando ela abriu, por cima de onde a galeria tinha
  // ido (a foto que se via, a grade que cresceu). Com a camada aberta a
  // rolagem é nossa ("manual"); na galeria sem camada volta ao "auto" (o
  // recarregar continua voltando ao mesmo ponto).
  function empilha(estado, url) {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    history.pushState(estado, '', url);
  }

  // O CSS do visualizador, antes do <style> da página: a mesma ordem de
  // cascata de quando ele vinha no <head> (as regras .pswp da página vencem).
  function carregaCssLb() {
    return new Promise(function (pronto) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = D.css;
      l.addEventListener('load', function () { pronto(true); });
      l.addEventListener('error', function () { pronto(false); });
      document.head.insertBefore(l, document.head.querySelector('style'));
    });
  }

  // Slide de vídeo: sem zoom: a lupa some (classe na raiz do PhotoSwipe).
  function marcaTipoDoSlide() {
    const pswp = lightbox && lightbox.pswp;
    if (!pswp || !pswp.element) return;
    const f = vistas[pswp.currIndex];
    pswp.element.classList.toggle('g-eh-video', !!(f && f.video));
  }

  // A subida da foto aberta com a rede ruim: o srcset cheio no lugar do
  // baixo. O PhotoSwipe já pôs o "sizes" da largura exibida, então o
  // navegador pede a cheia e troca só quando ela chega.
  /** @param {any} c */
  function sobeNoVisualizador(c) {
    const d = c && c.data;
    if (!d || !d.gCheio || !c.element) return;
    d.srcset = d.gCheio;
    d.gCheio = '';
    c.element.srcset = d.srcset;
  }
  // Só a foto que ficou na tela (700 ms): as vizinhas seguem baixas.
  /** @param {any} c */
  function agendaSubidaLb(c) {
    if (!c || !c.data || !c.data.gCheio || c.data.gSoAoAmpliar) return;
    setTimeout(function () {
      const pswp = lightbox && lightbox.pswp;
      if (pswp && pswp.currSlide && pswp.currSlide.content === c) sobeNoVisualizador(c);
    }, 700);
  }
  /** @type {Foto | null} */
  let focoAoSair = null;
  function preparaLightbox() {
    if (carregandoLb) return carregandoLb;
    const urlLb = D.lightbox;
    const urlCore = D.core;
    carregandoLb = Promise.all([import(urlLb), carregaCssLb()]).then(function (r) {
      const PhotoSwipeLightbox = r[0].default;
      lightbox = new PhotoSwipeLightbox({
        dataSource: [],
        pswpModule: function () { return import(urlCore); },
        bgOpacity: 1,
        wheelToZoom: true,
        preload: [2, 6],
        showHideAnimationType: 'zoom',
        // O foco volta pelo 'close' abaixo (na foto ATUAL, sem rolar). O
        // padrão devolvia à miniatura que abriu o visor, sem preventScroll: o
        // navegador rolava a galeria de volta até ela depois de ver outras.
        returnFocus: false,
        closeTitle: 'Fechar (Esc)',
        zoomTitle: 'Ampliar (Z)',
        arrowPrevTitle: 'Anterior',
        arrowNextTitle: 'Próxima',
        errorMsg: 'A foto não carregou.',
        indexIndicatorSep: ' de ',
        // O dono tem um botão a mais (ocultar). Em celular estreito, a lupa
        // sai para a barra caber sem espremer o contador: ali o zoom é a
        // pinça (o toque duplo favorita).
        zoom: !(D.dono && toqueEstreito()),
      });
      lightbox.addFilter('numItems', function () { return vistas.length; });
      lightbox.addFilter('itemData', function (_d, index) { return dadosSlide(vistas[index]); });
      // Quadro de espera em TODOS os slides (o padrão do PhotoSwipe só dá o
      // msrc ao primeiro): quem passa rápido vê a miniatura em vez de cinza.
      lightbox.addFilter('placeholderSrc', function (src, content) {
        return src || (content && content.data && content.data.msrc) || false;
      });
      // Slide de vídeo: a fachada no lugar do <img> (e, ao sair do slide, o
      // player some e ela volta).
      lightbox.on('contentLoad', function (e) {
        const dados = e.content.data;
        if (dados && dados.type === 'video' && dados.foto) {
          e.preventDefault();
          e.content.element = montaVideo(dados.foto);
        }
      });
      // Slide ativo toca; ao sair, pausa (o player do Drive, se entrou, some
      // e a fachada volta). Ao destruir o slide, o vídeo solta a conexão.
      lightbox.on('contentActivate', function (e) {
        const el = e.content.element;
        if (el && el.gPlayer) el.gPlayer.ativa();
      });
      lightbox.on('contentDeactivate', function (e) {
        const dados = e.content.data;
        const el = e.content.element;
        if (el && el.gPlayer) el.gPlayer.desativa();
        else if (dados && dados.type === 'video' && dados.foto && el && el.querySelector('iframe')) mostraFachada(el, dados.foto);
      });
      lightbox.on('contentDestroy', function (e) {
        const el = e.content.element;
        if (el && el.gPlayer) { el.gPlayer.destroi(); el.gPlayer = null; }
      });
      // Toque duplo (celular) e clique duplo (computador) = favoritar
      // (01/12/2026), como nas redes: só GUARDA, nunca tira (tirar é o
      // coração da barra ou F), e um coração salta no ponto. O zoom fica na
      // pinça, na roda do mouse, na lupa e no clique simples do computador.
      lightbox.on('doubleTapAction', function (e) {
        e.preventDefault();
        curteAqui(e.point);
      });
      // Clique simples espera um instante para ver se vem o segundo: só então
      // amplia (ou fecha a foto que não amplia), como o 'zoom-or-close' padrão.
      let cliqueEspera = 0;
      lightbox.on('imageClickAction', function (e) {
        e.preventDefault();
        const pt = e.point ? { x: e.point.x, y: e.point.y } : null;
        if (cliqueEspera) { clearTimeout(cliqueEspera); cliqueEspera = 0; curteAqui(pt); return; }
        cliqueEspera = setTimeout(function () {
          cliqueEspera = 0;
          const p = lightbox && lightbox.pswp;
          if (!p) return;
          const sl = p.currSlide;
          if (sl && sl.isZoomable()) sl.toggleZoom(pt || undefined); else p.close();
        }, 260);
      });
      // Toque no vídeo = pausa/continua (no lugar de esconder a barra).
      lightbox.on('tapAction', function (e) {
        const p = playerAtual();
        const alvo = e.originalEvent && e.originalEvent.target;
        if (p && p.contem(alvo)) { e.preventDefault(); p.alterna(); }
      });
      // Espaço pausa/continua o vídeo do slide (fora de um botão focado).
      lightbox.on('keydown', function (e) {
        const ev = e.originalEvent;
        const p = playerAtual();
        if (!p || !ev || (ev.key !== ' ' && ev.key !== 'k')) return;
        const foco = document.activeElement;
        if (foco && (foco.tagName === 'BUTTON' || foco.getAttribute('role') === 'slider')) return;
        e.preventDefault();
        ev.preventDefault();
        p.alterna();
      });
      lightbox.on('uiRegister', registraUi);
      // Link direto para a foto aberta (?foto=código, v3.9.0): copiar a barra de endereço
      // e mandar para alguém (ou abrir noutra aba) cai na mesma foto. Abrir
      // EMPILHA uma entrada (o "voltar" fecha a foto — ver o popstate acima);
      // trocar de foto só reescreve a entrada, senão o voltar andaria foto
      // por foto.
      lightbox.on('afterInit', function () {
        vendo = true;
        document.body.classList.add('g-vendo');
        const f = vistas[lightbox.pswp.currIndex];
        if (f) empilha({ g: 'foto' }, enderecoDaFoto(f.id));
        marcaTipoDoSlide();
      });
      lightbox.on('destroy', function () {
        vendo = false;
        document.body.classList.remove('g-vendo');
        // Favorita tirada com a foto aberta: a grade filtrada se refaz agora.
        if (filtroFav) {
          if (!fav.size) ligaFiltroFav(false);
          else { recalculaVistas(); agendaDiagrama(); }
        }
      });
      lightbox.on('loadComplete', function (e) {
        if (e.slide && e.slide.isActive) agendaSubidaLb(e.content);
      });
      // Ampliou: a cheia na hora (quem amplia quer o detalhe).
      lightbox.on('zoomPanUpdate', function (e) {
        const sl = e.slide;
        if (sl && sl.content && sl.content.data && sl.content.data.gCheio && sl.currZoomLevel > sl.zoomLevels.initial * 1.01) sobeNoVisualizador(sl.content);
      });
      lightbox.on('change', function () {
        soltaUmToque();
        const atual = lightbox.pswp.currSlide && lightbox.pswp.currSlide.content;
        if (atual && atual.element && atual.element.complete && atual.element.naturalWidth > 0) agendaSubidaLb(atual);
        const f = vistas[lightbox.pswp.currIndex];
        if (f) garanteNaGrade(f);
        if (f && noTopo('foto')) history.replaceState(history.state, '', enderecoDaFoto(f.id));
        marcaTipoDoSlide();
      });
      lightbox.on('close', function () {
        soltaUmToque();
        const p = playerAtual();
        if (p) p.desativa();
        // Fechou pela interface (×, Esc, arrastar): tira a entrada que a
        // abertura pôs. Fechou pelo voltar: ela já saiu.
        if (noTopo('foto')) history.back();
        const f = lightbox.pswp ? vistas[lightbox.pswp.currIndex] : null;
        if (f) {
          garanteNaGrade(f);
          // A galeria volta onde está a foto que se via (a animação de fechar
          // encolhe até ela): o 'close' vem antes de o visor medir a miniatura.
          const r = f.el.getBoundingClientRect();
          if (r.bottom < 0 || r.top > innerHeight) f.el.scrollIntoView({ block: 'center', behavior: 'instant' });
          focoAoSair = f;
        }
      });
      // O foco vai no 'destroy': no 'close' o visor ainda prende o foco
      // (trapFocus) e o puxava de volta, e ele acabava no <body>.
      lightbox.on('openingAnimationEnd', function () { mostraDicaBaixar(lightbox.pswp); });
      lightbox.on('destroy', function () {
        const f = focoAoSair;
        focoAoSair = null;
        if (f && f.el.isConnected) f.el.focus({ preventScroll: true });
      });
      lightbox.init();
      return lightbox;
    });
    return carregandoLb;
  }

  /** @type {() => void} */
  let sincronizaFavUi = function () {};
  /** @type {() => void} */
  let sincronizaOcultaUi = function () {};

  // ---- Ocultar dos visitantes (só o dono) ----
  // Uma foto por vez, gravada no servidor na hora: o visitante deixa de
  // receber a foto na lista e o download dela vira 404. A foto segue no Drive.
  let ocultando = false;
  function alternaOculta(f) {
    if (ocultando) return;
    ocultando = true;
    const querOculta = !ocultas.has(f.id);
    fetch('/api/galeria/ocultar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: D.slug, cap: D.cap, foto: f.id, oculta: querOculta }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('Erro ' + r.status));
        return j;
      });
    }).then(function (j) {
      ocultas.clear();
      (j.ocultas || []).forEach(function (id) { ocultas.add(id); });
      pendentes.clear();
      (j.pendentes || []).forEach(function (id) { pendentes.add(id); });
      fotos.forEach(pintaOculta);
      const n = document.getElementById('g-n-ocultas');
      if (n) n.textContent = textoOcultas();
      sincronizaOcultaUi();
      avisa(querOculta ? 'Oculta para os visitantes (some para todos em até 2 min)' : 'Visível de novo para os visitantes');
    }).catch(function (e) {
      avisa(e && e.message ? e.message : 'Não deu para gravar. Tente de novo.');
    }).then(function () { ocultando = false; });
  }
  /** Favorita a foto aberta pelo toque duplo e mostra o coração no ponto. */
  function curteAqui(pt) {
    const p = lightbox && lightbox.pswp;
    if (!p) return;
    const f = vistas[p.currIndex];
    if (!f) return;
    if (!fav.has(f.id)) { alternaFav(f); sincronizaFavUi(); }
    if (reduz() || !p.element) return;
    const c = document.createElement('span');
    c.className = 'g-pop';
    c.setAttribute('aria-hidden', 'true');
    c.innerHTML = ICONE_CORACAO_PSWP;
    c.style.left = (pt ? pt.x : innerWidth / 2) + 'px';
    c.style.top = (pt ? pt.y : innerHeight / 2) + 'px';
    p.element.appendChild(c);
    const tira = function () { if (c.parentNode) c.parentNode.removeChild(c); };
    c.addEventListener('animationend', tira);
    setTimeout(tira, 1500);
  }
  /** @type {() => void} */
  let sincronizaCapaUi = function () {};
  function registraUi() {
    const pswp = lightbox.pswp;
    // O PhotoSwipe põe role=dialog no .pswp sem nome: o leitor de tela dizia só
    // "diálogo". Revisão de UI/UX de 30/11/2026 (axe: aria-dialog-name).
    if (pswp.element) pswp.element.setAttribute('aria-label', 'Fotos em tela cheia');
    pswp.ui.registerElement({
      name: 'g-fav', order: 7, isButton: true, title: 'Favoritar (F)', html: ICONE_CORACAO_PSWP,
      onInit: function (el, p) {
        sincronizaFavUi = function () {
          const f = vistas[p.currIndex];
          const on = !!f && fav.has(f.id);
          el.classList.toggle('on', on);
          el.setAttribute('aria-pressed', String(on));
        };
        p.on('change', sincronizaFavUi);
        // "Continuar de onde parou" (v3.8.0): a última foto aberta, só neste
        // aparelho; a página principal do álbum oferece voltar a ela.
        p.on('change', function () {
          const f = vistas[p.currIndex];
          if (!f || !D.cap) return;
          try { localStorage.setItem('gal-ultima:' + D.slug, JSON.stringify({ cap: D.cap, nome: DX.capNome || '', id: f.id, em: Date.now() })); } catch (e) { /* sem armazenamento */ }
        });
        sincronizaFavUi();
      },
      onClick: function (_e, _el, p) {
        const f = vistas[p.currIndex];
        if (!f) return;
        alternaFav(f);
        sincronizaFavUi();
      },
    });
    pswp.ui.registerElement({
      name: 'g-baixar', order: 9, isButton: true, title: 'Baixar', html: ICONE_BAIXAR,
      onClick: function (_e, _el, p) {
        const f = vistas[p.currIndex];
        if (f) abreFolha([f]);
      },
    });
    pswp.ui.registerElement({
      name: 'g-compartilhar', order: 10, isButton: true, title: 'Compartilhar', html: ICONE_COMPARTILHAR,
      onClick: function (_e, _el, p) {
        const f = vistas[p.currIndex];
        if (f) compartilhaFoto(f);
      },
    });
    if (D.dono && D.cap) {
      // "Usar como capa do evento" (v3.8.0): a foto vira a capa do cartão do
      // evento na página do álbum; tocar de novo volta à automática.
      pswp.ui.registerElement({
        name: 'g-capa', order: 12, isButton: true, title: 'Usar como capa do evento', html: ICONE_CAPA,
        onInit: function (el, p) {
          const sync = function () {
            const f = vistas[p.currIndex];
            const on = !!f && DX.capa === f.id;
            el.classList.toggle('on', on);
            el.setAttribute('aria-pressed', String(on));
            el.title = on ? 'É a capa do evento: toque para voltar à automática' : 'Usar como capa do evento';
            el.setAttribute('aria-label', el.title);
          };
          p.on('change', sync);
          sync();
          sincronizaCapaUi = sync;
        },
        onClick: function (_e, el, p) {
          const f = vistas[p.currIndex];
          if (!f) return;
          const nova = DX.capa === f.id ? '' : f.id;
          fetch('/api/galeria/capa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: D.slug, cap: D.cap, foto: nova }) })
            .then(function (r) { if (!r.ok) throw new Error('Erro ' + r.status); DX.capa = nova; sincronizaCapaUi(); avisa(nova ? 'Agora é a capa do evento' : 'Capa automática de novo'); })
            .catch(function () { avisa('Não deu para trocar a capa. Tente de novo.'); });
        },
      });
    }
    if (D.dono) {
      // "Na faixa" (#249): marca a foto para a faixa da página do projeto (ordem
      // da marcação, até 24). Só o dono vê; o servidor confere a sessão.
      pswp.ui.registerElement({
        name: 'g-faixa', order: 13, isButton: true, title: 'Pôr na faixa da página do projeto',
        html: '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32"><path d="M16 5l3.4 7 7.600 1.100-5.500 5.400 1.300 7.600L16 22.400l-6.800 3.700 1.300-7.600-5.500-5.400L12.600 12z"/></svg>',
        onInit: function (el, p) {
          const sync = function () {
            const f = vistas[p.currIndex];
            const on = !!f && D.faixa.indexOf(f.id) !== -1;
            el.classList.toggle('on', on);
            el.setAttribute('aria-pressed', String(on));
            el.title = on ? 'Na faixa da página: toque para tirar' : 'Pôr na faixa da página do projeto';
            el.setAttribute('aria-label', el.title);
          };
          p.on('change', sync);
          sync();
          el.sincroniza = sync;
        },
        onClick: function (_e, el, p) {
          const f = vistas[p.currIndex];
          if (!f) return;
          const on = D.faixa.indexOf(f.id) === -1;
          fetch('/api/galeria/faixa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: D.slug, foto: f.id, on: on }) })
            .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Erro ' + r.status); return j; }); })
            .then(function (j) { D.faixa = j.faixa; el.sincroniza(); avisa(on ? 'Na faixa da página' : 'Fora da faixa'); })
            .catch(function (e) { avisa(e.message || 'Não deu para marcar. Tente de novo.'); });
        },
      });
      pswp.ui.registerElement({
        name: 'g-ocultar', order: 11, isButton: true, title: 'Ocultar dos visitantes', html: ICONE_OCULTAR,
        onInit: function (el, p) {
          const sync = function () {
            const f = vistas[p.currIndex];
            const on = !!f && ocultas.has(f.id);
            el.classList.toggle('on', on);
            el.setAttribute('aria-pressed', String(on));
            el.title = on ? 'Oculta: toque para mostrar aos visitantes' : 'Ocultar dos visitantes';
            el.setAttribute('aria-label', el.title);
          };
          sincronizaOcultaUi = sync;
          p.on('change', sync);
          sync();
        },
        onClick: function (_e, _el, p) {
          const f = vistas[p.currIndex];
          if (f) alternaOculta(f);
        },
      });
    }
    // "Baixar" grande e na cor do destaque no canto de baixo (v3.8.0): é o que
    // a maioria quer fazer com a foto aberta. Um toque, tamanho máximo
    // (02/12/2026, pedido do dono: baixar tem de ser mais fácil que o print).
    // O ícone da barra continua abrindo a janela com as opções (para redes,
    // Live Photo, "Baixar arquivo" no iPhone).
    pswp.ui.registerElement({
      name: 'g-baixar-grande', order: 10, isButton: true, appendTo: 'root', title: 'Baixar esta foto no tamanho máximo',
      html: '<span class="g-bg-ic" aria-hidden="true">' + ICONE_BAIXAR_SVG + '</span><span class="g-bg-t">Baixar</span>',
      onClick: function (_e, el, p) {
        const f = vistas[p.currIndex];
        if (f) baixaUmToque(f, el);
      },
    });
    pswp.ui.registerElement({
      name: 'g-legenda', order: 9, isButton: false, appendTo: 'root', html: '',
      onInit: function (el, p) {
        // A legenda (texto) e, só para o visitante, o link discreto "Pedir
        // remoção" logo abaixo dela. O contêiner não recebe toque (pointer-events
        // none: não atrapalha o gesto na foto); só o botão recebe.
        const txt = document.createElement('span');
        txt.className = 'g-leg-t';
        el.appendChild(txt);
        if (D.remocao) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'g-rem-link';
          b.dataset.acao = 'pedir-remocao';
          b.textContent = 'Pedir remoção';
          b.title = 'Pedir para tirar esta foto da galeria';
          el.appendChild(b);
        }
        const sync = function () {
          const f = vistas[p.currIndex];
          if (!f) return;
          const secao = D.secoes.length > 1 ? D.secoes[f.s].nome : '';
          txt.textContent = semExt(f.nome) + (secao ? ' · ' + secao : '');
          const tipo = f.video ? 'Vídeo' + (f.dur > 0 ? ' · ' + fmtDur(f.dur) : '') : f.live ? 'Live Photo' : '';
          if (tipo) {
            const t = document.createElement('span');
            t.className = 'g-leg-a';
            t.textContent = tipo;
            txt.appendChild(t);
          }
          const quem = D.autores && D.autores[f.autor];
          if (quem) {
            // O crédito em destaque (v3.8.0): quem fotografou, maior e claro.
            const l = document.createElement('span');
            l.className = 'g-leg-autor';
            l.textContent = (f.video ? 'Vídeo de ' : 'Foto de ') + quem;
            txt.insertBefore(l, txt.firstChild);
          }
        };
        p.on('change', sync);
        sync();
      },
    });
  }

  function toqueEstreito() {
    try { return matchMedia('(pointer: coarse) and (max-width: 419px)').matches; } catch (e) { return false; }
  }

  function abre(i) {
    const f = vistas[Math.max(0, i)];
    if (f) garanteNaGrade(f);
    preparaLightbox().then(function (lb) {
      // Rede ruim: a vizinha seguinte só, para não disputar com a aberta.
      // Com a rede boa, 6 à frente e 2 atrás: quem passa rápido não alcança
      // a que ainda está chegando (cada uma tem de 20 a 400 KB).
      lb.options.preload = redeRuim ? [0, 1] : [2, 10];
      lb.loadAndOpen(Math.max(0, i));
    }).catch(function () {
      avisa('O visualizador não carregou. Recarregue a página.');
    });
  }

  // ---- Downloads ----
  // O arquivo baixado é SEMPRE o do Drive: os mesmos bytes e o mesmo nome. O
  // site não redimensiona, não renomeia, não recodifica. "Tamanho máximo" é o
  // original da pasta do projeto; "para redes" é o arquivo de mesmo nome da
  // pasta do Instagram (f.redes), só nas fotos que têm par lá.
  //
  // Como o arquivo chega ao aparelho:
  //  - Android e computador: download comum (<a download>) — o navegador salva
  //    o arquivo e pronto. Nada de folha de compartilhamento.
  //  - iPhone e iPad: o download comum cai no app Arquivos, longe do Fotos. O
  //    melhor caminho do iOS é a folha do sistema com o ARQUIVO ("Salvar
  //    imagem" põe direto no Fotos, "Salvar N imagens" idem): botão "Salvar no
  //    Fotos". "Baixar arquivo" segue disponível (Arquivos).
  // ---- ZIP no computador (#248) ----
  // Várias fotos viravam vários downloads em sequência, e o Chrome pergunta se
  // o site pode baixar vários arquivos. No computador (ponteiro fino, fora do
  // iOS) a folha oferece também "Baixar em um ZIP": o navegador busca cada
  // arquivo pelo MESMO /baixar/ de sempre (mesmo portão, mesma fila, mesma
  // contagem de "fotos baixadas": cada foto conta uma vez) e junta os bytes
  // sem tocar neles, sem compressão. Com o seletor de arquivo (Chrome, Edge) o
  // ZIP é gravado no disco aos poucos; sem ele, é montado em Blob (o navegador
  // o guarda no disco) e por isso o teto é menor. Quem passa do teto continua
  // com o download foto a foto, que não tem limite.
  ${ZIP_STORE_JS}
  ${BAIXAR_MODO_JS}
  function noComputador() {
    try { return !IOS && matchMedia('(hover:hover) and (pointer:fine)').matches; } catch (e) { return false; }
  }
  const ZIP_COM_DISCO = typeof window.showSaveFilePicker === 'function';
  // O melhor jeito para ESTE aparelho (baixar-modo.js, puro e testado).
  function modoDoAparelho() {
    return escolheModo({ ios: IOS, salvaNoFotos: salvaNoFotos, computador: noComputador(), discoZip: ZIP_COM_DISCO, compartilhaArquivos: !IOS && !noComputador() && aceitaArquivoDeTeste() });
  }
  function pesoDe(v) {
    return function (f) { const a = arquivoDe(f, v); return a && a.bytes ? a.bytes : 0; };
  }
  function barraDeProgresso() {
    const p = document.createElement('progress');
    p.className = 'g-prog';
    p.max = 1;
    p.value = 0;
    p.setAttribute('aria-hidden', 'true');
    if (folhaOps) folhaOps.appendChild(p);
    return p;
  }
  // Espera UM toque numa nova ação (o seletor de arquivo e a folha do iOS só
  // abrem dentro de um toque). Devolve false se cancelaram ou fecharam a janela.
  /** @type {((ok: boolean) => void) | null} */
  let acordaEspera = null;
  function encerraEspera() { if (acordaEspera) { const f = acordaEspera; acordaEspera = null; f(false); } }
  function esperaToque(rotulo, msg) {
    return new Promise(function (resolve) {
      if (!folhaOps || !folhaMsg) { resolve(false); return; }
      const b = botaoAcao(rotulo, true);
      folhaMsg.textContent = msg;
      b.addEventListener('click', function () { acordaEspera = null; b.remove(); resolve(true); });
      acordaEspera = function (ok) { b.remove(); resolve(ok); };
      folhaOps.appendChild(b);
      b.focus();
    });
  }
  let zipVivo = false;
  async function baixaZip(lista, v, botao) {
    if (!folhaMsg || !folhaOps || !lista.length) return;
    if (zipVivo || filaViva) { folhaMsg.textContent = 'Já há downloads na fila. Espere ou toque em Cancelar.'; return; }
    const minha = geracao;
    const modo = ZIP_COM_DISCO ? 'zip-disco' : 'zip-partes';
    const pedacos = partesDeZip(lista, modo, pesoDe(v));
    const total = lista.length;
    const teto = ZIP_COM_DISCO ? PARTE_ZIP_DISCO_BYTES * 1.1 : PARTE_ZIP_BYTES * 2;
    const nomeDe = function (i) { return (D.slug || 'fotos') + (pedacos.length > 1 ? '-parte-' + (i + 1) + '-de-' + pedacos.length : '') + '.zip'; };
    zipVivo = true;
    let cancelado = false;
    const cancelar = botaoAcao('Cancelar', false);
    cancelar.setAttribute('data-acao', 'cancela-zip');
    cancelar.addEventListener('click', function () { cancelado = true; filaCancelada = true; encerraEspera(); });
    folhaOps.appendChild(cancelar);
    const barra = barraDeProgresso();
    avisa('Montando o ZIP com ' + total + ' arquivos' + (pedacos.length > 1 ? ' em ' + pedacos.length + ' partes' : ''));
    let somado = 0;
    let feitas = 0;
    let ok = false;
    /** @type {any} */
    let gravavel = null;
    try {
      for (let p = 0; p < pedacos.length; p++) {
        const grupo = pedacos[p];
        const sufixo = pedacos.length > 1 ? 'Parte ' + (p + 1) + ' de ' + pedacos.length + ': ' : '';
        const partes = [];
        gravavel = null;
        // O seletor de arquivo precisa do toque: na primeira parte abre ANTES
        // de buscar a primeira foto; nas seguintes, depois de um toque novo.
        if (ZIP_COM_DISCO) {
          if (p > 0 && !await esperaToque('Gravar a parte ' + (p + 1) + ' de ' + pedacos.length, 'Parte ' + p + ' de ' + pedacos.length + ' pronta. Toque para escolher onde gravar a próxima.')) throw new Error('Cancelado.');
          try {
            const h = await window.showSaveFilePicker({ suggestedName: nomeDe(p), types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] });
            gravavel = await h.createWritable();
          } catch (e) {
            if (e && e.name === 'AbortError') throw new Error('Cancelado.');
            gravavel = null;
          }
          if (!gravavel && grupo.reduce(function (t, f) { return t + pesoDe(v)(f); }, 0) > PARTE_ZIP_BYTES * 2) throw new Error('Não foi possível gravar o arquivo. Use o download foto a foto.');
        }
        const z = criaZipStore(async function (u8) { if (gravavel) await gravavel.write(u8); else partes.push(u8); });
        let daParte = 0;
        for (let k = 0; k < grupo.length; k++) {
          if (cancelado || minha !== geracao) throw new Error('Cancelado.');
          folhaMsg.textContent = 'Montando o ZIP. ' + sufixo + (k + 1) + ' de ' + grupo.length + ' (' + fmtBytes(somado) + ' no total). Deixe esta janela aberta.';
          const arq = await buscaNaFila(grupo[k], v, minha, botao);
          if (cancelado || minha !== geracao) throw new Error('Cancelado.');
          somado += arq.size;
          daParte += arq.size;
          if (daParte > teto) throw new Error('Esta parte passou do limite de ' + fmtBytes(teto) + '. Baixe foto a foto.');
          await z.adiciona(arq.name, new Uint8Array(await arq.arrayBuffer()));
          feitas++;
          barra.value = feitas / total;
        }
        await z.fim();
        if (gravavel) { await gravavel.close(); gravavel = null; }
        else linkBlobZip(new Blob(partes, { type: 'application/zip' }), nomeDe(p));
        // Navegadores seguram vários downloads seguidos: um respiro entre as partes.
        if (!ZIP_COM_DISCO && p + 1 < pedacos.length) await new Promise(function (r) { setTimeout(r, 1200); });
      }
      ok = true;
    } catch (e) {
      if (e && e.ocupado) mostraOcupado(function () { baixaZip(lista, v, botao); });
      else folhaMsg.textContent = (e && e.message) || 'Não foi possível montar o ZIP.';
    } finally {
      zipVivo = false;
      filaCancelada = false;
      cancelar.remove();
      barra.remove();
      if (gravavel) { try { await gravavel.abort(); } catch (e2) { /* já fechado */ } }
    }
    if (ok && minha === geracao) {
      folhaMsg.textContent = 'ZIP pronto: ' + total + ' arquivos, ' + fmtBytes(somado) + (pedacos.length > 1 ? ', em ' + pedacos.length + ' partes.' : '.');
      avisa('ZIP com ' + total + ' arquivos pronto');
    }
  }
  function linkBlobZip(blob, nome) {
    const url = URL.createObjectURL(blob);
    linkDireto(url, nome);
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  // A ÚNICA checagem de plataforma da página (de resto vale detectar recurso,
  // nunca modelo de aparelho). Aqui não dá: canShare({ files }) existe no
  // Android, no iOS e no desktop, e só o iOS tem o "Salvar imagem" que põe a
  // foto no Fotos. Safari e Chrome do iOS são ambos WebKit, e o iPadOS finge
  // ser um Mac (plataforma MacIntel) mas é o único "Mac" com tela de toque. O
  // userAgentData não ajuda: o WebKit não o tem. A regra de "não decidir por
  // aparelho" vale para a RESOLUÇÃO das imagens, que segue por pixels físicos.
  function ehIOS() {
    try {
      if (/iP(hone|ad|od)/.test(navigator.userAgent || '')) return true;
      return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    } catch (e) { return false; }
  }
  const IOS = ehIOS();
  function podeCompartilharArquivos(arquivos) {
    try { return typeof navigator.canShare === 'function' && navigator.canShare({ files: arquivos }); } catch (e) { return false; }
  }
  function aceitaArquivoDeTeste() {
    try { return podeCompartilharArquivos([new File(['x'], 'x.jpg', { type: 'image/jpeg' })]); } catch (e) { return false; }
  }
  // iOS 15+ com Web Share de arquivo: sem isso, só "Baixar arquivo".
  const salvaNoFotos = IOS && aceitaArquivoDeTeste();

  const folha = document.getElementById('g-folha');
  const folhaT = document.getElementById('g-folha-t');
  const folhaOps = document.getElementById('g-folha-ops');
  const folhaMsg = document.getElementById('g-folha-msg');
  /** @type {Element | null} */
  let focoAntes = null;
  let geracao = 0;

  // semConta (c=0): o pedido NÃO é um download para a contagem de baixadas —
  // o botão Compartilhar do visualizador, e a nova busca de um arquivo que o
  // iPhone recusou salvar no Fotos (a primeira busca dele já contou). O
  // servidor serve o mesmo arquivo; só não soma em "Fotos baixadas".
  function urlBaixar(f, v, semConta) {
    return '/galeria/' + encodeURIComponent(D.slug) + (D.cap ? '/' + encodeURIComponent(D.cap) : '') + '/baixar/' + f.id + '?v=' + v + (semConta ? '&c=0' : '');
  }
  // ---- Fila de download (item 1g.4a) ----
  // O Google pode recusar o arquivo quando ele é muito baixado (o servidor
  // responde 503 "ocupado" com Retry-After; o limite por IP responde 429).
  // Nenhum erro cru: UMA espera (o Retry-After, ou FILA_ESPERA_PADRAO_S se não
  // vier; teto FILA_ESPERA_MAX_S) com contagem e Cancelar, e UMA tentativa a
  // mais. Se falhar de novo, a folha diz que o Google está ocupado e oferece
  // "Tentar de novo" à mão. Uma tentativa por vez nesta aba (filaViva).
  const FILA_ESPERA_PADRAO_S = 30;
  const FILA_ESPERA_MAX_S = 120;
  const MSG_OCUPADO = 'O Google está com muitos downloads agora.';
  let filaViva = false;
  let filaCancelada = false;
  function segundosDe(r) {
    const s = Number.parseInt(r.headers.get('Retry-After') || '', 10);
    return s > 0 ? Math.min(s, FILA_ESPERA_MAX_S) : FILA_ESPERA_PADRAO_S;
  }
  // Pergunta "está pronto?" sem baixar o arquivo (?p=1: o servidor pede só o
  // primeiro byte ao Drive e responde 204). Rede fora ou resposta estranha:
  // segue para o download direto, como antes da fila.
  async function sondaDownload(f, v) {
    let r;
    try { r = await fetch(urlBaixar(f, v, true) + '&p=1', { credentials: 'same-origin' }); } catch (e) { return { ok: true }; }
    if (r.status === 204 || r.status === 200) return { ok: true };
    if (r.status === 429 || r.status === 503) return { espera: segundosDe(r) };
    let msg = '';
    try { msg = (await r.json()).error || ''; } catch (e) { msg = ''; }
    return { erro: msg || 'Não foi possível baixar esta foto agora.' };
  }
  function rotuloDoBotao(botao, texto) {
    if (!botao) return;
    const forte = botao.querySelector('strong');
    const alvo = forte || botao;
    if (!botao.dataset.orig) botao.dataset.orig = alvo.textContent || '';
    alvo.textContent = texto === null ? botao.dataset.orig : texto;
    if (texto === null) delete botao.dataset.orig;
  }
  // m:ss, para a contagem ("0:20").
  function fmtEspera(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  // Espera s segundos mostrando a contagem no botão; a mensagem da folha (que
  // é aria-live) muda só no início e a cada 10 s, para o leitor de tela não
  // narrar cada segundo. Devolve false se cancelaram ou fecharam a janela.
  function esperaNaFila(s, minha, botao) {
    return new Promise(function (resolve) {
      const total = Math.ceil(s);
      let resta = total;
      const passo = function () {
        if (minha !== geracao || filaCancelada) { resolve(false); return; }
        if (resta <= 0) { resolve(true); return; }
        rotuloDoBotao(botao, 'Tentando de novo em ' + fmtEspera(resta) + '…');
        if (folhaMsg && (resta === total || resta % 10 === 0)) folhaMsg.textContent = MSG_OCUPADO + ' Tentando de novo em ' + fmtEspera(resta) + '…';
        resta--;
        setTimeout(passo, 1000);
      };
      passo();
    });
  }
  function botaoCancelarFila() {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'g-btn';
    c.textContent = 'Cancelar';
    c.setAttribute('data-acao', 'cancela-fila');
    c.addEventListener('click', function () { filaCancelada = true; });
    return c;
  }
  // Erro de "ocupado" depois da segunda tentativa: quem chamou mostra
  // mostraOcupado() com o botão para tentar de novo.
  function ocupadoErro() {
    const e = /** @type {any} */ (new Error(MSG_OCUPADO + ' Tente de novo em alguns minutos.'));
    e.ocupado = true;
    return e;
  }
  // Folha com o aviso e um botão "Tentar de novo" (um toque manual; no ZIP, o
  // seletor de arquivo do sistema exige esse toque de qualquer forma).
  function mostraOcupado(tentar) {
    if (!folhaMsg || !folhaOps) return;
    folhaMsg.textContent = MSG_OCUPADO + ' Tente de novo em alguns minutos.';
    const b = botaoAcao('Tentar de novo', true);
    b.setAttribute('data-acao', 'tenta-de-novo');
    b.addEventListener('click', function () { b.remove(); tentar(); });
    folhaOps.appendChild(b);
    b.focus();
  }
  // O mesmo para quem busca o arquivo na memória (iPhone, "Salvar no Fotos",
  // ZIP): 503/429 viram UMA espera e UMA nova tentativa; a segunda falha vira
  // ocupadoErro().
  async function buscaNaFila(f, v, minha, botao) {
    filaViva = true;
    filaCancelada = false;
    const cancelar = botaoCancelarFila();
    let mostrouCancelar = false;
    try {
      try {
        return await buscaArquivo(f, v);
      } catch (e) {
        if (!e || !e.espera) throw e;
        if (!mostrouCancelar && folhaOps) { folhaOps.appendChild(cancelar); mostrouCancelar = true; }
        if (!await esperaNaFila(e.espera, minha, botao)) throw new Error(minha !== geracao ? 'Cancelado.' : 'Cancelado. Toque para tentar de novo.');
      }
      try {
        return await buscaArquivo(f, v);
      } catch (e) {
        if (e && e.espera) throw ocupadoErro();
        throw e;
      }
    } finally {
      filaViva = false;
      rotuloDoBotao(botao, null);
      if (mostrouCancelar) cancelar.remove();
    }
  }
  // Baixa a lista, UM arquivo por vez: sonda; se estiver ocupado, UMA espera e
  // UMA nova sonda; se ainda estiver, devolve o índice da foto que ficou para
  // o chamador oferecer "Tentar de novo" a partir dela. Se estiver pronto,
  // dispara o download direto (o mesmo <a download> de sempre). Devolve true se
  // todos saíram, false se cancelaram ou deu erro.
  async function baixaNaFila(lista, v, jaContadas, minha, botao) {
    filaViva = true;
    filaCancelada = false;
    const cancelar = botaoCancelarFila();
    let mostrouCancelar = false;
    try {
      for (let k = 0; k < lista.length; k++) {
        const f = lista[k];
        for (let tentativa = 0; ; tentativa++) {
          if (minha !== geracao || filaCancelada) return false;
          const s = await sondaDownload(f, v);
          if (minha !== geracao || filaCancelada) return false;
          if (s.erro) { if (folhaMsg) folhaMsg.textContent = s.erro; return false; }
          if (s.ok) break;
          if (tentativa >= 1) return k;
          if (!mostrouCancelar && folhaOps) { folhaOps.appendChild(cancelar); mostrouCancelar = true; }
          if (!await esperaNaFila(s.espera, minha, botao)) return false;
        }
        rotuloDoBotao(botao, null);
        linkDireto(urlBaixar(f, v, !!jaContadas && jaContadas.has(f.id)), D.amigavel ? arquivoDe(f, v).nome : '');
        if (k + 1 < lista.length) await new Promise(function (r) { setTimeout(r, 700); });
      }
      return true;
    } finally {
      filaViva = false;
      rotuloDoBotao(botao, null);
      if (mostrouCancelar) cancelar.remove();
    }
  }

  // O que a versão entrega para a foto: nome e peso do arquivo (ou null).
  // Com "nomes amigáveis" o nome é o que o servidor vai pôr no
  // Content-Disposition: prefixo da seção + cauda da foto + extensão do
  // arquivo entregue (nomes.js; mesmo cálculo, a lista vem pronta do servidor).
  function extDoNome(n) {
    const m = String(n || '').match(/[.]([A-Za-z0-9]{1,8})$/);
    if (!m) return '';
    const e = m[1].toLowerCase();
    return e === 'jpeg' ? 'jpg' : e;
  }
  function nomeAmigavelDe(f, nome) {
    if (!D.amigavel || !f.cauda) return nome;
    const ext = extDoNome(nome);
    return D.amigavel[f.s] + f.cauda + (ext ? '.' + ext : '');
  }
  function arquivoDe(f, v) {
    const a = v === 'redes' ? f.redes : { nome: f.nome, bytes: f.bytes };
    return a ? { nome: nomeAmigavelDe(f, a.nome), bytes: a.bytes } : a;
  }
  function daVersao(lista, v) {
    return v === 'redes' ? lista.filter(function (f) { return !!f.redes; }) : lista;
  }
  function somaBytes(lista, v) {
    return lista.reduce(function (t, f) { const a = arquivoDe(f, v); return t + (a && a.bytes ? a.bytes : 0); }, 0);
  }
  function linkDireto(url, nome) {
    const a = document.createElement('a');
    a.href = url;
    a.download = nome || '';
    // Download passa pelo Worker (cota do Drive): nada de robô seguindo.
    a.rel = 'nofollow';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  const TIPOS = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff', mov: 'video/quicktime', mp4: 'video/mp4', m4v: 'video/mp4' };
  // "Salvar no Fotos" segura o arquivo INTEIRO na memória da aba do Safari:
  // vídeo acima disto só sai como "Baixar arquivo" (o download vai direto para
  // o disco, em fluxo).
  const VIDEO_FOTOS_MAX = 100e6;
  // Os bytes vêm como o servidor mandou; o nome é o do Drive (X-Nome-Arquivo).
  // O tipo só diz à folha do sistema que é imagem (se o Drive mandou
  // octet-stream, vale a extensão) — não toca em byte nenhum.
  async function buscaArquivo(f, v, semConta) {
    const r = await fetch(urlBaixar(f, v, semConta), { credentials: 'same-origin' });
    if (r.status === 429 || r.status === 503) {
      // Fila (item 1g): quem chamou decide se espera e tenta de novo.
      const e = /** @type {any} */ (new Error('Muita gente baixando esta foto agora. Tente de novo em alguns minutos.'));
      e.espera = segundosDe(r);
      throw e;
    }
    if (!r.ok) {
      let msg = '';
      try { msg = (await r.json()).error || ''; } catch (e) { msg = ''; }
      throw new Error(msg || 'O Google recusou a foto (' + r.status + ').');
    }
    const blob = await r.blob();
    let nome = '';
    try { nome = decodeURIComponent(r.headers.get('X-Nome-Arquivo') || ''); } catch (e) { nome = ''; }
    nome = nome || arquivoDe(f, v).nome;
    let tipo = blob.type;
    if (!tipo || (tipo.indexOf('image/') !== 0 && tipo.indexOf('video/') !== 0)) {
      const ext = (nome.match(/[.]([A-Za-z0-9]+)$/) || [])[1];
      tipo = (ext && TIPOS[ext.toLowerCase()]) || (f.video ? 'video/mp4' : 'image/jpeg');
    }
    return new File([blob], nome, { type: tipo });
  }

  function opcao(titulo, detalhe) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-op';
    const t = document.createElement('strong');
    t.textContent = titulo;
    const d = document.createElement('span');
    d.textContent = detalhe;
    b.appendChild(t);
    b.appendChild(d);
    return b;
  }
  function botaoAcao(texto, primario) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-btn' + (primario ? ' g-prim' : '');
    b.textContent = texto;
    return b;
  }

  // Texto de cada versão na folha. Nome e peso são os do arquivo que SERÁ
  // baixado; com várias fotos, "para redes" diz quantas têm a versão.
  function detalheDaVersao(lista, v) {
    const com = daVersao(lista, v);
    const total = somaBytes(com, v);
    if (lista.length === 1) {
      const f = lista[0];
      const a = arquivoDe(f, v);
      const dim = v === 'max' && f.w && !f.estimada && !f.video ? ' · ' + f.w + ' × ' + f.h + ' px' : '';
      return (v === 'redes' ? 'Da pasta do Instagram, sem alteração · ' : 'O arquivo original · ') + a.nome + dim + (a.bytes ? ' · ' + fmtBytes(a.bytes) : '');
    }
    if (v === 'redes') {
      const so = com.length === lista.length ? 'As ' + lista.length + ' fotos' : com.length + ' de ' + lista.length + ' fotos têm esta versão (as outras ficam de fora)';
      return so + ' · arquivos da pasta do Instagram, sem alteração' + (total ? ' · ' + fmtBytes(total) + ' no total' : '');
    }
    return 'Os arquivos originais, sem alteração' + (total ? ' · ' + fmtBytes(total) + ' no total' : '');
  }

  // Foto com uma versão só (sem a de redes, que é a única que pode faltar:
  // o tamanho máximo é o original e sempre existe), fora do iPhone e sem
  // Live Photo: não há o que escolher, então baixa direto e avisa embaixo
  // (4.8.0, pedido do dono). No iPhone a folha fica: é nela que se escolhe
  // entre "Salvar no Fotos" e "Baixar arquivo", e o iOS só abre a folha do
  // sistema dentro de um toque.
  function semEscolha(lista) {
    if (lista.length !== 1 || IOS) return false;
    const f = lista[0];
    return !f.redes && !f.live;
  }
  let diretoEmCurso = false;
  async function baixaDireto(f) {
    // Toque duplo durante a sonda, ou fila de outro download andando: um por vez.
    if (diretoEmCurso || filaViva || zipVivo) { avisa('Já há um download em andamento. Espere ele terminar.'); return; }
    diretoEmCurso = true;
    try {
      avisa('Download iniciado');
      const s = await sondaDownload(f, 'max');
      if (s.ok) { linkDireto(urlBaixar(f, 'max', false), D.amigavel ? arquivoDe(f, 'max').nome : ''); return; }
      if (s.erro) { avisa(s.erro); return; }
      // Ocupado (429/503): a espera tem contagem e Cancelar, e isso mora na
      // folha. Abre a folha e já começa a fila por ela.
      abreFolha([f], true);
      const b = folhaOps && (folhaOps.querySelector('.g-op[data-v="max"]') || folhaOps.querySelector('.g-op'));
      if (b) /** @type {HTMLElement} */ (b).click();
    } finally {
      diretoEmCurso = false;
    }
  }

  // ---- "Baixar" do visor em um toque, tamanho máximo (02/12/2026) ----
  // Android e computador: o download direto do original (baixaDireto). iPhone
  // e iPad: o arquivo vem para a memória e a folha do sistema abre com ele
  // ("Salvar imagem" põe no Fotos). O iOS só abre a folha dentro de um toque:
  // se o arquivo demorou e o toque venceu, o próprio botão vira "Salvar no
  // Fotos" e o toque seguinte abre a folha. Ocupado (429/503): a janela com a
  // fila, como antes. O iPhone recusou: download comum (app Arquivos).
  let umToque = 0;
  /** @type {(() => void) | null} */
  let umToquePronto = null;
  /** @type {HTMLElement | null} */
  let umToqueBotao = null;
  /** @param {HTMLElement} botao @param {string} texto @param {string} estado */
  function rotuloGrande(botao, texto, estado) {
    const t = botao.querySelector('.g-bg-t');
    if (t) t.textContent = texto;
    botao.classList.toggle('g-bg-ocupado', estado === 'ocupado');
    botao.classList.toggle('g-bg-pronto', estado === 'pronto');
    if (estado === 'ocupado') botao.setAttribute('aria-busy', 'true'); else botao.removeAttribute('aria-busy');
  }
  // Trocou de foto ou fechou o visor: o que estava preparado fica para trás.
  function soltaUmToque() {
    umToque++;
    umToquePronto = null;
    if (umToqueBotao) rotuloGrande(umToqueBotao, 'Baixar', '');
    umToqueBotao = null;
  }
  /** @param {Foto} f @param {HTMLElement} botao */
  async function baixaUmToque(f, botao) {
    if (tiraDica) tiraDica();
    if (umToquePronto) { const g = umToquePronto; umToquePronto = null; g(); return; }
    const grande = f.video && f.bytes > VIDEO_FOTOS_MAX;
    if (!IOS || !salvaNoFotos || grande) { baixaDireto(f); return; }
    if (umToqueBotao || filaViva || diretoEmCurso) { avisa('Já há um download em andamento. Espere ele terminar.'); return; }
    const minha = ++umToque;
    umToqueBotao = botao;
    rotuloGrande(botao, 'Preparando…', 'ocupado');
    /** @type {File} */
    let arq;
    try {
      arq = await buscaArquivo(f, 'max');
    } catch (e) {
      if (minha !== umToque) return;
      soltaUmToque();
      if (e && e.espera) {
        abreFolha([f], true);
        const bloco = folhaOps && folhaOps.querySelector('.g-ver[data-v="max"]');
        const salvar = bloco && bloco.querySelector('.g-prim');
        if (salvar) /** @type {HTMLElement} */ (salvar).click();
        return;
      }
      avisa((e && e.message) || 'Não foi possível preparar a foto.');
      return;
    }
    if (minha !== umToque) return;
    let r = 'recusou';
    if (podeCompartilharArquivos([arq])) {
      r = await compartilhaLote([arq], function (acao, msg) {
        if (minha !== umToque) return;
        rotuloGrande(botao, 'Salvar no Fotos', 'pronto');
        avisa(msg || 'Pronto: toque em Salvar no Fotos');
        umToquePronto = function () { rotuloGrande(botao, 'Abrindo…', 'ocupado'); acao(); };
      });
    }
    if (minha !== umToque) return;
    soltaUmToque();
    if (r === 'ok') { avisa(f.video ? 'Vídeo enviado pelo menu do iPhone' : 'Foto enviada pelo menu do iPhone'); return; }
    // O arquivo já foi buscado (e contado): o download comum sai com c=0.
    linkDireto(urlBaixar(f, 'max', true), D.amigavel ? arquivoDe(f, 'max').nome : '');
    avisa('O iPhone não aceitou salvar direto no Fotos. Baixando como arquivo (app Arquivos).');
  }

  // Dica de uma vez só (02/12/2026): na primeira foto aberta neste aparelho,
  // um balão aponta o "Baixar". Some no toque, ao passar a foto, ao fechar ou
  // em 6 s. Sem armazenamento (aba anônima bloqueada), não aparece: mostrar
  // a cada abertura cansaria.
  const DICA_BAIXAR = 'g-dica-baixar';
  /** @type {(() => void) | null} */
  let tiraDica = null;
  function mostraDicaBaixar(pswp) {
    // No vídeo, o rodapé é dos controles (som, barra): a dica espera uma foto.
    const atual = pswp ? vistas[pswp.currIndex] : null;
    if (!atual || atual.video) return;
    try {
      if (localStorage.getItem(DICA_BAIXAR)) return;
      localStorage.setItem(DICA_BAIXAR, '1');
    } catch (e) { return; }
    if (!pswp || !pswp.element) return;
    const raiz = pswp.element;
    const d = document.createElement('div');
    d.className = 'g-dica-baixar';
    d.setAttribute('role', 'status');
    d.textContent = IOS && salvaNoFotos ? 'Toque em Baixar para salvar no Fotos, em qualidade máxima' : 'Toque em Baixar para ter a foto em qualidade máxima';
    raiz.appendChild(d);
    raiz.classList.add('g-com-dica');
    let saiu = false;
    const tira = function () {
      if (saiu) return;
      saiu = true;
      tiraDica = null;
      d.classList.add('sai');
      raiz.classList.remove('g-com-dica');
      setTimeout(function () { d.remove(); }, 220);
    };
    tiraDica = tira;
    setTimeout(tira, 6000);
    d.addEventListener('click', tira);
    pswp.on('change', tira);
    pswp.on('close', tira);
  }

  // Muitas fotos de uma vez: antes de começar, pergunta (na própria folha, não
  // window.confirm). O tamanho é o estimado do original; "Baixar" segue para a
  // escolha de versão e o modo do aparelho (ZIP, lotes no Fotos ou fila).
  function pedeConfirmacao(lista) {
    if (!folha || !folhaT || !folhaOps || !folhaMsg) return;
    encerraEspera();
    geracao++;
    if (folha.hidden) focoAntes = document.activeElement;
    const n = lista.length;
    const coisa = lista.some(function (f) { return f.video; }) ? 'arquivos' : 'fotos';
    const bytes = somaBytes(lista, 'max');
    folhaT.textContent = 'Baixar as ' + n + ' ' + coisa + '?';
    folhaMsg.textContent = '';
    folhaOps.replaceChildren();
    const p = document.createElement('p');
    p.className = 'g-conf';
    p.textContent = 'São cerca de ' + (bytes ? fmtBytes(bytes) : 'muitos arquivos') + (bytes ? ' (tamanho total estimado)' : '') + '. Pode demorar.';
    const linha = document.createElement('div');
    linha.className = 'g-conf-a';
    const nao = botaoAcao('Cancelar', false);
    nao.setAttribute('data-acao', 'conf-cancela');
    nao.addEventListener('click', function () { fechaFolha(); });
    const sim = botaoAcao('Baixar', true);
    sim.setAttribute('data-acao', 'conf-baixa');
    sim.addEventListener('click', function () { abreFolha(lista, false, true); });
    linha.appendChild(nao);
    linha.appendChild(sim);
    folhaOps.appendChild(p);
    folhaOps.appendChild(linha);
    mostraFolha(sim);
  }

  /** @param {any[]} lista @param {boolean} [comFolha] abre a folha mesmo sem escolha @param {boolean} [confirmada] a pessoa já confirmou o download em massa */
  function abreFolha(lista, comFolha, confirmada) {
    if (!folha || !folhaT || !folhaOps || !folhaMsg || !lista.length) return;
    if (!comFolha && semEscolha(lista)) { baixaDireto(lista[0]); return; }
    if (precisaConfirmar(lista.length) && !confirmada) { pedeConfirmacao(lista); return; }
    encerraEspera();
    geracao++;
    if (folha.hidden) focoAntes = document.activeElement;
    const soVideos = lista.every(function (f) { return f.video; });
    const temVideo = lista.some(function (f) { return f.video; });
    folhaT.textContent = lista.length === 1 ? 'Baixar ' + semExt(arquivoDe(lista[0], 'max').nome) : 'Baixar ' + lista.length + (temVideo ? ' arquivos' : ' fotos');
    folhaMsg.textContent = IOS && salvaNoFotos ? 'No iPhone: toque em Salvar no Fotos e, na janela que abrir, em Salvar ' + (soVideos ? 'vídeo' : 'imagem') + '.' : '';
    folhaOps.replaceChildren();
    const um = lista.length === 1 ? lista[0] : null;
    // "Para redes" só entra se ao menos uma foto da lista tem a versão.
    const versoes = daVersao(lista, 'redes').length ? [['redes', 'Para redes sociais'], ['max', 'Tamanho máximo']] : [['max', 'Tamanho máximo']];
    /** @type {HTMLElement | null} */
    let primeiro = null;
    // Os botões de ZIP (#248) vêm depois de tudo, para não mudar a ordem dos de sempre.
    const zips = [];
    versoes.forEach(function (par) {
      const v = par[0];
      const el = usaLotes(daVersao(lista, v)) ? blocoIOS(lista, v, par[1]) : blocoComum(lista, v, par[1]);
      folhaOps.appendChild(el.raiz);
      if (el.extra) zips.push(el.extra);
      if (!primeiro) primeiro = el.foco;
    });
    // Live Photo (item 1f): o vídeo de poucos segundos que acompanha a foto,
    // como arquivo à parte. Mesmo caminho do download de qualquer arquivo.
    if (um && um.live) {
      const lv = {
        id: um.live.id, w: 0, h: 0, nome: um.live.nome, bytes: um.live.bytes, redes: null, autor: um.autor, cauda: um.cauda,
        s: um.s, el: um.el, img: um.img, estimada: true, alt: um.alt, video: true, dur: 0, live: null,
      };
      const el = IOS ? blocoIOS([lv], 'max', 'Baixar vídeo do Live Photo') : blocoComum([lv], 'max', 'Baixar vídeo do Live Photo');
      folhaOps.appendChild(el.raiz);
    }
    zips.forEach(function (z) { folhaOps.appendChild(z); });
    mostraFolha(/** @type {HTMLElement} */ (primeiro));
  }

  function usaLotes(alvo) {
    return IOS || (alvo.length > CONFIRMA_ACIMA && modoDoAparelho() === 'compartilha-lotes');
  }

  // Android e computador: um botão por versão, o toque baixa. Computador com
  // mais de CONFIRMA_ACIMA fotos: o botão principal já é o ZIP (em partes, se
  // preciso) e o um a um fica logo abaixo.
  function blocoComum(lista, v, titulo) {
    const com = daVersao(lista, v);
    const muitas = precisaConfirmar(com.length);
    const zipa = noComputador() && com.length > 1;
    const b = opcao(zipa && muitas ? titulo + ', um por um' : titulo, detalheDaVersao(lista, v));
    b.dataset.v = v;
    b.addEventListener('click', function () { baixaComum(com, v, null, false, b); });
    if (!zipa) return { raiz: b, foco: b };
    const partes = partesDeZip(com, ZIP_COM_DISCO ? 'zip-disco' : 'zip-partes', pesoDe(v)).length;
    const quanto = partes > 1 ? 'Em ' + partes + ' partes, uma após a outra' : 'Um arquivo só';
    const z = opcao(muitas ? titulo + ' (ZIP)' : titulo + ' em um ZIP', quanto + ', sem perguntas do navegador · os mesmos arquivos, sem alteração');
    z.dataset.zip = '1';
    z.addEventListener('click', function () { baixaZip(com, v, z); });
    return muitas ? { raiz: z, foco: z, extra: b } : { raiz: b, foco: b, extra: z };
  }

  // iPhone e iPad: a versão com "Salvar no Fotos" (principal) e "Baixar
  // arquivo" (Arquivos).
  function blocoIOS(lista, v, titulo) {
    const raiz = document.createElement('div');
    raiz.className = 'g-ver';
    raiz.dataset.v = v;
    const t = document.createElement('div');
    t.className = 'g-ver-t';
    const st = document.createElement('strong');
    st.textContent = titulo;
    const sd = document.createElement('span');
    sd.textContent = detalheDaVersao(lista, v);
    t.appendChild(st);
    t.appendChild(sd);
    raiz.appendChild(t);
    const acoes = document.createElement('div');
    acoes.className = 'g-ver-a';
    const alvo = daVersao(lista, v);
    const grande = alvo.some(function (f) { return f.video && f.bytes > VIDEO_FOTOS_MAX; });
    // iPhone: Salvar no Fotos. Android (muitas fotos): Web Share com arquivos.
    const lotesOk = IOS ? salvaNoFotos : alvo.length > CONFIRMA_ACIMA && modoDoAparelho() === 'compartilha-lotes';
    const baixar = botaoAcao(IOS ? 'Baixar arquivo' : 'Baixar um por um', !lotesOk || grande);
    baixar.addEventListener('click', function () { baixaComum(alvo, v, null, false, baixar); });
    let foco = baixar;
    if (grande) {
      const aviso = document.createElement('span');
      aviso.textContent = 'Vídeo grande: baixe como arquivo (app Arquivos) e salve no Fotos de lá.';
      t.appendChild(aviso);
    }
    if (lotesOk && !grande) {
      const nLotes = lotesDeCompartilhar(alvo, pesoDe(v)).length;
      const rotulo = alvo.length > 1
        ? (IOS ? 'Salvar ' + alvo.length + ' fotos no Fotos' : 'Salvar ' + alvo.length + ' fotos') + (nLotes > 1 ? ' · ' + nLotes + ' lotes' : '')
        : 'Salvar no Fotos';
      const salvar = botaoAcao(rotulo, true);
      // Quando o arquivo está pronto, o próximo toque é de quem o espera (o
      // iOS só abre a folha dentro de um toque).
      /** @type {(() => void) | null} */
      let aoToque = null;
      salvar.addEventListener('click', function () {
        if (aoToque) { const f = aoToque; aoToque = null; f(); return; }
        salvarNoFotos(alvo, v, salvar, rotulo, function (f) { aoToque = f; });
      });
      acoes.appendChild(salvar);
      foco = salvar;
    }
    acoes.appendChild(baixar);
    raiz.appendChild(acoes);
    return { raiz: raiz, foco: foco };
  }

  // Reaberta por cima de si mesma, não empilha.
  function mostraFolha(primeiro) {
    if (!folha) return;
    if (folha.hidden) empilha({ g: 'folha' }, location.href);
    folha.hidden = false;
    primeiro.focus();
  }

  function favoritas() {
    return fotos.filter(function (f) { return fav.has(f.id); });
  }

  // "Baixar tudo" (v3.7.2): pelo próprio site, a mesma fila do "Baixar"
  // da seleção (uma por vez, espera quando o Google segura, lotes no iPhone).
  // Com filtro ligado (um ano, um fotógrafo), o que está na tela.
  function abreFolhaTudo() {
    if (!folha || !folhaT || !folhaOps || !folhaMsg) return;
    encerraEspera();
    geracao++;
    if (folha.hidden) focoAntes = document.activeElement;
    folhaT.textContent = 'Baixar tudo';
    folhaMsg.textContent = '';
    folhaOps.replaceChildren();
    /** @type {HTMLElement | null} */
    let primeiro = null;
    const naTela = vistas.length ? vistas : fotos;
    if (naTela.length) {
      const filtrado = naTela.length !== fotos.length;
      const n = naTela.length;
      const b = opcao(filtrado ? 'Baixar as ' + n + ' da tela' : 'Baixar todas (' + n + ')', filtrado ? 'Só o que o filtro mostra · você escolhe o tamanho' : 'Uma por vez, pelo site · você escolhe o tamanho');
      b.addEventListener('click', function () { abreFolha(naTela.slice()); });
      folhaOps.appendChild(b);
      primeiro = b;
    }
    if (fav.size) {
      const b = opcao('Baixar as favoritas (' + fav.size + ')', 'Fica só neste aparelho · você escolhe o tamanho');
      b.addEventListener('click', function () { abreFolha(favoritas()); });
      folhaOps.appendChild(b);
      if (!primeiro) primeiro = b;
    }
    mostraFolha(primeiro || /** @type {HTMLElement} */ (folha.querySelector('[data-acao="fechar-folha"]')));
  }

  // Compartilhar a foto aberta (botão Compartilhar do visualizador, v4.4.0):
  // manda o LINK da foto (?foto=código), nunca o arquivo. O link abre direto
  // nela, com a prévia (imagem e título) no WhatsApp; o arquivo continua em
  // Baixar. Sem o menu do sistema, copia o link. Nada é baixado do servidor:
  // não gasta o limite de downloads nem espera o Google.
  async function compartilhaFoto(f) {
    const link = location.origin + enderecoDaFoto(f.id);
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: document.title, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      avisa('Link copiado');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(link);
        avisa('Link copiado');
      } catch (e2) {
        avisa('Não foi possível compartilhar. Copie o endereço da página.');
      }
    }
  }

  /** @param {boolean} [peloVoltar] a entrada do histórico já saiu */
  function fechaFolha(peloVoltar) {
    if (!folha || folha.hidden) return;
    // Fechar a folha encerra a fila (geracao++). Sem aviso, quem fechou para
    // "esperar lá fora" achava que a foto ainda viria (#271): diz que parou e
    // como voltar, no aviso de baixo, que fica visível com a folha fechada.
    if (filaViva) avisa('Download cancelado ao fechar a janela. Toque em Baixar de novo para voltar à fila.');
    encerraEspera();
    geracao++;
    folha.hidden = true;
    if (!peloVoltar && noTopo('folha')) history.back();
    if (focoAntes && typeof (/** @type {HTMLElement} */ (focoAntes)).focus === 'function') (/** @type {HTMLElement} */ (focoAntes)).focus({ preventScroll: true });
  }

  // Download comum, um <a download> por arquivo, em fila (o navegador pede
  // permissão uma vez para vários). O nome vem do Content-Disposition do
  // servidor: o do Drive, exato. No iPhone é o "Baixar arquivo" (vai para o
  // app Arquivos).
  //
  // jaContadas: ids que já foram buscados (e contados) por buscaArquivo —
  // o iPhone recusou salvar no Fotos e o mesmo arquivo vem de novo como
  // download; esses saem com c=0 para a contagem não dobrar. manterAberta:
  // não fecha a folha sozinha (o texto que o chamador pôs nela precisa ser
  // lido — fechar em 900 ms o escondia).
  function baixaComum(lista, v, jaContadas, manterAberta, botao) {
    if (!folhaMsg || !lista.length) return;
    // Já há uma fila andando nesta aba: uma tentativa por vez.
    if (filaViva || zipVivo) { folhaMsg.textContent = 'Já há downloads na fila. Espere ou toque em Cancelar.'; return; }
    const minha = geracao;
    // v3.9.4: o toque responde NA HORA, embaixo (antes só depois da fila, no
    // topo) — sem resposta, a pessoa toca de novo e baixa duas vezes.
    avisa(lista.length > 1 ? 'Download de ' + lista.length + ' fotos iniciado' : 'Download iniciado');
    folhaMsg.textContent = lista.length > 1
      ? 'Baixando ' + lista.length + ' fotos. Se o navegador perguntar, permita vários downloads.'
      : 'Preparando o download…';
    baixaNaFila(lista, v, jaContadas, minha, botao).then(function (saiu) {
      if (minha !== geracao) return;
      // Número: a foto de índice saiu ficou ocupada depois da segunda
      // tentativa; o resto da lista espera o botão "Tentar de novo".
      if (typeof saiu === 'number') {
        const resto = lista.slice(saiu);
        mostraOcupado(function () { baixaComum(resto, v, jaContadas, manterAberta, botao); });
        return;
      }
      if (!saiu) {
        // Cancelou, desistiu ou deu erro: a mensagem do erro já está na folha.
        if (filaCancelada && folhaMsg) folhaMsg.textContent = 'Cancelado.';
        return;
      }
      if (folhaMsg && !manterAberta) folhaMsg.textContent = lista.length > 1
        ? 'Baixando ' + lista.length + ' fotos. Se o navegador perguntar, permita vários downloads.'
        : 'Download iniciado.';
      if (!manterAberta) setTimeout(function () { if (minha === geracao) fechaFolha(); }, lista.length > 1 ? 2500 : 900);
    });
  }

  // Lotes para a folha de compartilhar: ela segura os arquivos todos na
  // memória da aba, que no iPhone é pequena. Até LOTE_COMPARTILHAR_FOTOS (10)
  // fotos e LOTE_COMPARTILHAR_BYTES por vez (baixar-modo.js); o resto vem no
  // lote seguinte, com um toque (o iOS exige um por compartilhamento).
  function emLotes(lista, v) {
    return lotesDeCompartilhar(lista, pesoDe(v));
  }

  // Abre a folha do sistema com os arquivos. Logo depois de preparar, o toque
  // original já pode ter vencido (baixar 20 MB demora): tenta na hora e, se o
  // iOS recusar por falta de toque (NotAllowedError), pede UM toque no botão.
  // Devolve 'ok', 'recusou' (cai no download comum). Fechar a folha do sistema
  // sem escolher (AbortError) deixa o botão pronto para abrir de novo.
  function compartilhaLote(arquivos, pedeToque) {
    return new Promise(function (resolve) {
      const tenta = function (comToque) {
        let p;
        try { p = navigator.share({ files: arquivos }); } catch (e) { resolve('recusou'); return; }
        p.then(function () { resolve('ok'); }, function (e) {
          if (e && e.name === 'AbortError') { pedeToque(function () { tenta(true); }, 'Cancelado. Toque para abrir a janela de novo.'); return; }
          if (e && e.name === 'NotAllowedError' && !comToque) { pedeToque(function () { tenta(true); }, ''); return; }
          resolve('recusou');
        });
      };
      tenta(false);
    });
  }

  async function salvarNoFotos(lista, v, botao, rotulo, defineAoToque) {
    if (!folhaMsg) return;
    const minha = geracao;
    const lotes = emLotes(lista, v);
    botao.disabled = true;
    const barra = barraDeProgresso();
    const volta = function () { botao.disabled = false; botao.textContent = rotulo; barra.remove(); };
    for (let i = 0; i < lotes.length; i++) {
      const lote = lotes[i];
      const parte = lotes.length > 1 ? ' · lote ' + (i + 1) + ' de ' + lotes.length : '';
      barra.value = i / lotes.length;
      /** @type {File[]} */
      const arquivos = [];
      try {
        for (let k = 0; k < lote.length; k++) {
          if (minha !== geracao) return;
          folhaMsg.textContent = (lotes.length > 1 ? 'Lote ' + (i + 1) + ' de ' + lotes.length + ': preparando ' : 'Preparando ') + (k + 1) + ' de ' + lote.length + '…';
          arquivos.push(await buscaNaFila(lote[k], v, minha, botao));
        }
      } catch (e) {
        volta();
        // Ocupado de novo: o que falta (este lote e os seguintes) volta com o botão.
        if (e && e.ocupado) {
          const falta = lotes.slice(i).reduce(function (t, l) { return t.concat(l); }, []);
          mostraOcupado(function () { salvarNoFotos(falta, v, botao, rotulo, defineAoToque); });
          return;
        }
        folhaMsg.textContent = (e && e.message) || 'Não foi possível preparar a foto.';
        return;
      }
      if (minha !== geracao) return;
      // O iOS conhece os tipos que aceita: se recusar estes arquivos, o
      // download comum (Arquivos) é o caminho que sobra.
      let r = 'recusou';
      if (podeCompartilharArquivos(arquivos)) {
        r = await compartilhaLote(arquivos, function (acao, msg) {
          if (minha !== geracao) return;
          botao.disabled = false;
          botao.textContent = arquivos.length > 1 ? 'Salvar ' + arquivos.length + (IOS ? ' imagens' : ' fotos') + parte : 'Salvar no Fotos';
          folhaMsg.textContent = msg || (IOS ? 'Pronto. Toque no botão e, na janela do iPhone, em Salvar imagem.' : 'Pronto. Toque no botão e escolha onde salvar.') + (lotes.length > 1 ? ' Depois, toque no botão de novo para o próximo lote.' : '');
          defineAoToque(function () { botao.disabled = true; acao(); });
          botao.focus();
        });
      }
      if (minha !== geracao) return;
      if (r !== 'ok') {
        volta();
        const restantes = lotes.slice(i).reduce(function (t, l) { return t.concat(l); }, []);
        // O lote atual já foi buscado (e contado) acima: só ele sai com c=0.
        const jaContadas = new Set(lote.map(function (f) { return f.id; }));
        // A folha fica aberta: a explicação abaixo é o que a pessoa precisa ler.
        baixaComum(restantes, v, jaContadas, true);
        folhaMsg.textContent = IOS ? 'O iPhone não aceitou salvar direto no Fotos. Baixando como arquivo (app Arquivos).' : 'O aparelho não aceitou compartilhar os arquivos. Baixando um por um.';
        return;
      }
      if (i + 1 < lotes.length) botao.textContent = 'Preparando o lote ' + (i + 2) + ' de ' + lotes.length + '…';
    }
    volta();
    fechaFolha();
    // Não diz "salvou": a pessoa pode ter escolhido WhatsApp ou AirDrop em vez
    // de "Salvar imagem", e a página não fica sabendo.
    avisa(lista.length > 1 ? lista.length + ' fotos enviadas pelo menu do iPhone' : 'Foto enviada pelo menu do iPhone');
  }

  // ---- Aviso flutuante ----
  const flut = document.getElementById('g-aviso-flut');
  let flutT = 0;
  function avisa(txt) {
    if (!flut) return;
    flut.textContent = txt;
    flut.classList.add('on');
    clearTimeout(flutT);
    flutT = setTimeout(function () { flut.classList.remove('on'); }, 2600);
  }

  // Compartilhar a PÁGINA DO PROJETO (não a galeria): é o link que o dono
  // divulga, com a capa e o resumo certos nas redes.
  function compartilhaPagina() {
    // A própria galeria (01/12/2026): quem recebe o link cai direto nas fotos.
    const url = location.origin + location.pathname;
    const h1 = document.getElementById('g-h1');
    const titulo = h1 ? (h1.textContent || '') : document.title;
    if (navigator.share) {
      navigator.share({ title: titulo, url: url }).catch(function () {});
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () { avisa('Link copiado'); }, function () { avisa(url); });
    } else {
      avisa(url);
    }
  }


  // ---- Pedir remoção desta foto (só o visitante) ----
  // O link "Pedir remoção" fica sob a legenda do visualizador. O formulário é
  // um <dialog> modal: o Turnstile só carrega quando ele abre, e o pedido vai
  // para /api/galeria/remocao. O pedido só avisa o fotógrafo: a foto continua
  // na galeria até ele decidir (a resposta chega por e-mail).
  const R = D.remocao;
  const rem = /** @type {HTMLDialogElement | null} */ (document.getElementById('g-rem'));
  const remF = /** @type {HTMLFormElement | null} */ (document.getElementById('g-rem-f'));
  const remOk = document.getElementById('g-rem-ok');
  const remErro = document.getElementById('g-rem-erro');
  const remEnviar = /** @type {HTMLButtonElement | null} */ (document.getElementById('g-rem-enviar'));
  const remMotivo = /** @type {HTMLSelectElement | null} */ (document.getElementById('g-rem-motivo'));
  const remEmail = /** @type {HTMLInputElement | null} */ (document.getElementById('g-rem-email'));
  const remMsg = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('g-rem-msg'));
  /** @type {Foto | null} */
  let remFoto = null;
  /** @type {Element | null} */
  let remFoco = null;
  let remToken = '';
  /** @type {string | null} */
  let remWidget = null;
  let remEnviando = false;

  // Turnstile sob demanda: o script só entra na página quando o formulário abre.
  const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
  let tsEstado = 'fora';
  const tsEspera = [];
  function tsFim(ok) {
    if (tsEstado === 'pronto' || tsEstado === 'falhou') return;
    tsEstado = ok ? 'pronto' : 'falhou';
    tsEspera.splice(0).forEach(function (fn) { fn(); });
  }
  function comTurnstile(fn) {
    if (tsEstado === 'pronto' || tsEstado === 'falhou') { fn(); return; }
    tsEspera.push(fn);
    if (tsEstado !== 'fora') return;
    tsEstado = 'carregando';
    const sc = document.createElement('script');
    sc.src = TS_SRC;
    sc.async = true;
    // Carregou mas não definiu o objeto (extensão que troca o script): falhou.
    sc.onload = function () { tsFim(typeof window.turnstile !== 'undefined'); };
    sc.onerror = function () { tsFim(false); };
    document.head.appendChild(sc);
  }

  function remMostraErro(txt, campo) {
    if (remErro) remErro.textContent = txt || '';
    [remMotivo, remEmail].forEach(function (c) { if (c) c.removeAttribute('aria-invalid'); });
    if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
  }
  function remAtualizaBotao() {
    if (remEnviar) remEnviar.disabled = remEnviando || !remToken;
    // Diz por que o botão está desligado enquanto a verificação não termina
    // (sem Turnstile, quem fala é a mensagem de erro).
    const espera = document.getElementById('g-rem-espera');
    if (espera) espera.hidden = remEnviando || !!remToken || tsEstado === 'falhou';
  }

  function abreRemocao(f) {
    if (!R || !rem || !remF || typeof rem.showModal !== 'function' || !f) return;
    remFoto = f;
    remFoco = document.activeElement;
    remToken = '';
    remEnviando = false;
    remF.hidden = false;
    if (remOk) remOk.hidden = true;
    remF.reset();
    remMostraErro('');
    const img = /** @type {HTMLImageElement | null} */ (document.getElementById('g-rem-img'));
    if (img) img.src = lh3(f.id, 160);
    const nome = document.getElementById('g-rem-nome');
    if (nome) nome.textContent = semExt(f.nome);
    remAtualizaBotao();
    empilha({ g: 'rem' }, location.href);
    rem.showModal();
    if (remMotivo) remMotivo.focus();
    comTurnstile(function () {
      // Bloqueador de anúncios/extensão de privacidade: sem Turnstile o servidor
      // recusaria o envio, então o aviso vem antes e o botão fica desligado.
      if (typeof window.turnstile === 'undefined') {
        remMostraErro('A verificação de segurança não carregou (um bloqueador pode estar impedindo). Desative-o para este site ou escreva para privacidade@lucafchala.com.');
        remAtualizaBotao();
        return;
      }
      if (remWidget !== null) { window.turnstile.reset(remWidget); return; }
      remWidget = window.turnstile.render('#g-rem-ts', {
        sitekey: R.ts,
        callback: function (t) { remToken = t; remAtualizaBotao(); },
        'error-callback': function () { remToken = ''; remAtualizaBotao(); },
        'expired-callback': function () { remToken = ''; remAtualizaBotao(); },
      });
    });
  }

  /** @param {boolean} [peloVoltar] a entrada do histórico já saiu */
  function fechaRemocao(peloVoltar) {
    if (!rem || !rem.open) return;
    rem.close();
    if (!peloVoltar && noTopo('rem')) history.back();
    const volta = remFoco;
    remFoco = null;
    if (volta && typeof (/** @type {HTMLElement} */ (volta)).focus === 'function' && document.contains(volta)) (/** @type {HTMLElement} */ (volta)).focus();
  }

  function enviaRemocao() {
    if (!R || !remFoto || remEnviando) return;
    const motivo = remMotivo ? remMotivo.value : '';
    const email = remEmail ? remEmail.value.trim() : '';
    if (!motivo) { remMostraErro('Escolha o motivo do pedido.', remMotivo); return; }
    // Conferência só de forma; o servidor valida de verdade.
    const arroba = email.indexOf('@');
    if (arroba < 1 || email.lastIndexOf('.') < arroba + 2 || email.indexOf(' ') >= 0 || email.length > 200) {
      remMostraErro('Informe um e-mail válido.', remEmail);
      return;
    }
    if (!remToken) { remMostraErro('Aguarde a verificação de segurança terminar.'); return; }
    remMostraErro('');
    remEnviando = true;
    remAtualizaBotao();
    if (remEnviar) remEnviar.textContent = 'Enviando…';
    const hp = /** @type {HTMLInputElement | null} */ (document.getElementById('company_website'));
    const foto = remFoto;
    fetch('/api/galeria/remocao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: D.slug,
        cap: D.cap,
        foto: foto.id,
        motivo: motivo,
        email: email,
        mensagem: remMsg ? remMsg.value.trim() : '',
        turnstileToken: remToken,
        form_token: R.token,
        company_website: hp ? hp.value : '',
      }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || 'Não foi possível enviar. Tente de novo.');
        return j;
      });
    }).then(function (j) {
      const txt = document.getElementById('g-rem-ok-txt');
      if (txt) {
        txt.textContent = 'Recebemos o pedido. O fotógrafo vai analisar e você recebe a resposta no e-mail ' + email + '.';
      }
      if (remF) remF.hidden = true;
      if (remOk) remOk.hidden = false;
      const t = document.getElementById('g-rem-ok-t');
      if (t) t.focus();
      remToken = '';
    }).catch(function (e) {
      remMostraErro(e && e.message ? e.message : 'Não foi possível enviar. Tente de novo.');
      // O token do Turnstile vale uma vez só: pede outro para a próxima tentativa.
      remToken = '';
      if (remWidget !== null && window.turnstile) window.turnstile.reset(remWidget);
    }).then(function () {
      remEnviando = false;
      if (remEnviar) remEnviar.textContent = 'Enviar pedido';
      remAtualizaBotao();
    });
  }

  if (R && rem && remF) {
    remF.addEventListener('submit', function (e) { e.preventDefault(); enviaRemocao(); });
    // Esc: o <dialog> cancela sozinho; o fechamento passa por aqui para limpar o histórico.
    rem.addEventListener('cancel', function (e) { e.preventDefault(); fechaRemocao(); });
    // Com o formulário aberto, nenhuma tecla é do visualizador por baixo (setas
    // trocariam a foto, Esc o fecharia). O comportamento nativo da tecla segue.
    window.addEventListener('keydown', function (e) {
      if (rem.open) e.stopPropagation();
    }, true);
  }

  // ---- Eventos ----
  main.addEventListener('click', function (e) {
    const alvo = /** @type {Element} */ (e.target);
    const a = /** @type {HTMLElement | null} */ (alvo.closest('.g-t'));
    if (!a) return;
    const f = fotos[Number(a.dataset.i)];
    if (!f) return;
    if (alvo.closest('.g-fav')) { e.preventDefault(); alternaFav(f); return; }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // nova aba: o ?foto= abre lá
    e.preventDefault();
    abre(vistas.indexOf(f));
  });
  // F favorita a foto em foco na grade (o coração só aparece ao passar o mouse).
  main.addEventListener('keydown', function (e) {
    if ((e.key !== 'f' && e.key !== 'F') || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('.g-t'));
    const f = a ? fotos[Number(a.dataset.i)] : null;
    if (f) { e.preventDefault(); alternaFav(f); }
  });
  document.addEventListener('click', function (e) {
    const alvo = /** @type {Element} */ (e.target);
    if (alvo === folha) { fechaFolha(); return; }
    const b = /** @type {HTMLElement | null} */ (alvo.closest('[data-acao]'));
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'fechar-folha') fechaFolha();
    else if (acao === 'fechar-rem') fechaRemocao();
    else if (acao === 'pedir-remocao') abreRemocao(lightbox && lightbox.pswp ? vistas[lightbox.pswp.currIndex] : null);
    else if (acao === 'baixar-fav') {
      const lista = favoritas();
      if (lista.length) abreFolha(lista); else avisa('Marque fotos com o coração primeiro');
    }
    else if (acao === 'baixar-tudo') abreFolhaTudo();
    else if (acao === 'compartilhar') compartilhaPagina();
    else if (acao === 'ir-sec') irParaSecao(Number(b.dataset.sec));
    else if (acao === 'filtro-fav') ligaFiltroFav(!filtroFav);
    else if (acao === 'filtro-novas') ligaFiltroNovas(!filtroNovas);
    else if (acao === 'filtro-autor') ligaFiltroAutor(Number(b.dataset.aut));
    else if (acao === 'filtro-tipo') ligaFiltroTipo(b.dataset.tipo === 'video' ? 'video' : 'foto');
    else if (acao === 'filtro-sec') ligaFiltroSec(Number(b.dataset.sec));
    else if (acao === 'compartilhar-fav') compartilhaFavoritas();
    else if (acao === 'sai-link') saiDoLink();
    else if (acao === 'guarda-link') guardaDoLink();
    else if (acao === 'topo') {
      window.scrollTo({ top: 0, behavior: reduz() ? 'auto' : 'smooth' });
      const h1 = document.getElementById('g-h1');
      if (h1) h1.focus({ preventScroll: true });
    }
  });
  // Com a folha aberta, Esc e as setas são dela — não do visualizador por baixo.
  window.addEventListener('keydown', function (e) {
    if (!folha || folha.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); fechaFolha(); }
    if (e.key === 'Escape' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();
  }, true);
  // F favorita a foto aberta no visualizador.
  window.addEventListener('keydown', function (e) {
    if (!vendo || (folha && !folha.hidden)) return;
    if ((e.key !== 'f' && e.key !== 'F') || e.metaKey || e.ctrlKey || e.altKey) return;
    const f = lightbox && lightbox.pswp ? vistas[lightbox.pswp.currIndex] : null;
    if (f) { e.preventDefault(); alternaFav(f); sincronizaFavUi(); }
  });
  // Voltar: fecha a camada de cima (ver noTopo). A folha antes da foto.
  window.addEventListener('popstate', function () {
    if (folha && !folha.hidden && !noTopo('folha')) fechaFolha(true);
    if (rem && rem.open && !noTopo('rem')) fechaRemocao(true);
    if (lightbox && lightbox.pswp && !noTopo('foto') && !noTopo('folha') && !noTopo('rem')) fechaVisualizador(lightbox.pswp);
    if (!(history.state && history.state.g) && 'scrollRestoration' in history) history.scrollRestoration = 'auto';
  });
  // Durante a animação de abertura, close() do PhotoSwipe marca o visualizador
  // como "fechando" mas o opener recusa fechar (isOpening): um Voltar dado logo
  // depois de abrir a foto deixava o visualizador aberto e travado. Espera a
  // abertura terminar e fecha.
  function fechaVisualizador(pswp) {
    if (pswp.opener && pswp.opener.isOpening) {
      pswp.on('openingAnimationEnd', function () { if (!noTopo('foto')) pswp.close(); });
      return;
    }
    pswp.close();
  }

  // ---- Início ----
  detectaWebp(function () {
    monta();
    fotos.forEach(pintaFav);
    fav.forEach(function (id) { if (!fotos.some(function (f) { return f.id === id; })) fav.delete(id); });
    const doLink = leSelecaoDoLink();
    if (filtroSec >= 0) recalculaVistas();
    montaChips();
    diagramaTudo();
    if (main) main.classList.remove('g-reserva');
    observaSecoes();
    if (doLink === 0) {
      avisa('As fotos deste link não estão mais nesta galeria');
      history.replaceState(null, '', location.pathname + location.search);
    } else if (doLink > 0) {
      avisa(doLink === 1 ? '1 foto escolhida por quem mandou o link' : doLink + ' fotos escolhidas por quem mandou o link');
    }
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(function () { if (main.clientWidth !== larguraDiagramada) agendaDiagrama(); }).observe(main);
      if (cab) new ResizeObserver(medeTopo).observe(cab);
    } else {
      window.addEventListener('resize', function () { agendaDiagrama(); medeTopo(); });
    }
    if (FOTO_NO_LINK) {
      const f = fotos.find(function (x) { return x.id === FOTO_NO_LINK; }) || fotos.find(function (x) { return codigoDe(x.id) === FOTO_NO_LINK; });
      if (f) {
        // A entrada de chegada vira a da grade, e a abertura empilha a da
        // foto: assim o voltar de quem chegou pelo link fecha a foto e fica
        // na galeria.
        history.replaceState(null, '', semFotoNaBusca());
        abre(vistas.indexOf(f));
      }
    }
    // Aquece o visualizador no tempo ocioso: o primeiro toque abre na hora.
    const ocioso = window.requestIdleCallback || function (fn) { return setTimeout(fn, 1200); };
    // v4.4.0: e o núcleo (pswpModule) também, que antes só vinha no toque.
    ocioso(function () { preparaLightbox().then(function () { return import(D.core); }).catch(function () {}); });
  });
})();
`;

// O script vai como ARQUIVO (#252), não dentro do HTML: a página fica ~100 KB
// menor, e quem abre a segunda galeria (ou volta amanhã) já tem o script em
// cache. O nome leva um hash do próprio texto, calculado aqui na carga do
// módulo — mudou o script, mudou o nome, então o cache pode ser `immutable`
// por um ano sem nunca servir versão velha. FNV-1a de 32 bits basta: é só
// para trocar o nome, não é segurança (o arquivo sai da própria origem, e a
// CSP já aceita 'self'). `defer` mantém a ordem de antes: roda depois do HTML
// inteiro, com o <script type="application/json"> dos dados já no DOM.
export const GALERIA_JS = (() => {
  let h = 0x811c9dc5;
  for (let i = 0; i < SCRIPT.length; i++) {
    h ^= SCRIPT.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const hash = h.toString(16).padStart(8, '0') + (SCRIPT.length % 256).toString(16).padStart(2, '0');
  return { path: `/galeria.${hash}.js`, texto: SCRIPT };
})();
