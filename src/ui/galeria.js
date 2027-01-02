// Galeria própria (#234/#235). Nos álbuns PÚBLICOS abre a todos, sem login e
// sem o portão do Drive; nos de família e privados, só com o passe que o
// portão emite depois da declaração de acesso (cookie assinado "galeria",
// 12 h, preso a /galeria/<slug>); no evento "Só aprovados" (acesso controlado,
// acesso.js), só quem foi aprovado. Álbuns "Em breve" seguem fechados (404).
// A faixa do dono e o ?atualizar só valem para o dono logado
// (ver handleGaleriaPagina).
//
// O que ela faz melhor que a pasta do Drive:
//  - grade justificada com a proporção REAL de cada foto (nada cortado, nada
//    de nome de arquivo poluindo), seções por subpasta;
//  - visualizador em tela cheia (PhotoSwipe, vendorizado em vendor/) que pede
//    ao Google a largura exata da tela em pixels FÍSICOS e, a cada zoom, a
//    próxima — até o original (srcset + o `sizes` que o PhotoSwipe atualiza);
//  - dois downloads por foto, com o nome do Drive e sem reprocessar a imagem
//    (no JPEG só mudam as datas, data-download.js): "tamanho máximo" (o
//    original) e "para redes"
//    (o arquivo de mesmo nome da pasta do Instagram do projeto, já pronto —
//    só aparece nas fotos que têm par lá). Android e computador: download
//    comum. iPhone/iPad: "Salvar no Fotos" (a folha do sistema com o arquivo,
//    um toque até o app Fotos) e "Baixar arquivo" (vai para o app Arquivos);
//  - favoritas (o coração), lembradas no aparelho, que se baixam ou viram
//    link juntas (v4.4.0: o antigo modo "Selecionar" foi juntado a elas), e
//    link direto para cada
//    foto (?foto=código; o #foto= antigo também abre).
//
// As fotos vêm do lh3 do Google (sem chave); na página do visitante, pelo
// próprio site, em /f/<id>/<largura>, quando há assinatura. Os downloads passam pelo proxy
// /galeria/<slug>/baixar/<id>, que só entrega arquivo que está na pasta do
// projeto (ou na do Instagram dele). A chave da Drive API nunca chega a esta
// página.

import { escape, jsonParaScript, fontFaceCSS, fontFaceAlbumCSS, fontPreloadHTML, photoPreconnectHTML, navegacaoFluidaHTML } from '../html.js';
import { marcaDoAlbum, baseDaGaleria, enderecoDoEvento, enderecoDoAlbum, origemDoAlbum } from '../albuns.js';
import { safeUrl } from '../urls.js';
import { formatDatePT } from '../datas.js';
import { socialMetaHTML, previewDescription, PERSON_LD } from '../cartao.js';
import { isRestrictedAccess } from '../termos.js';
import { VENDOR } from '../content/vendor.js';
import { PALETA_ALBUM as P, GALERIA_LARGURAS, GALERIA_LARGURAS_GRADE, MINIATURA_DPR_DEGRAUS, fatorMiniatura, GALERIA_MINIATURA_TENTATIVAS, TURNSTILE_SITE_KEY, AUTOR_PADRAO, AQUECE_LARGURAS, EPOCA_CRIADA_MS, NOVAS_SESSAO_MIN, ROSTO_LIMIAR, ROSTO_TENTATIVAS_NO_PICO, PEDIDO_PRAZO_DIAS } from '../config.js';
import { ehVideo, ordemDosAutores, ehOAutorPadrao, projetoDoAutorPadrao } from '../drive.js';
import { FOLHA_HTML, FOLHA_CSS, BTN_CSS } from './folha.js';
import { botaoDeAjudaHTML, BOTAO_AJUDA_CSS } from './botao-ajuda.js';
import { honeypotFieldHTML, HONEYPOT_CSS, ASSINATURA_CURTA_LEN } from '../security.js';
import { urlLh3, comCapasVisiveis, descreveRenovacao } from '../drive.js';
import { urlFoto, fotoParaBuscador, cartaoPeloSite } from '../foto-rota.js';
import { nomesDaListagem } from '../nomes.js';
import { rotuloDoPeriodo } from './album.js';
import { faixaDestaqueHTML, contagemDestaqueHTML, DESTAQUE_CSS } from './destaque.js';
import { navegadorEmbutidoHTML } from './navegador-embutido.js';
import { SCRIPTS } from '../content/min.js';
import { APRESENTACAO_CSS } from './apresentacao.js';
import { MOTIVOS_HTML } from './motivos-remocao.js';
import { SCRIPT_ROSTO, ROSTO_CSS, rostoHTML, SCRIPT_BUSCA, BUSCA_CSS, buscaHTML, SCRIPT_VISOR } from './indice-comum.js';
import { CSS_DOS_BOTOES_DO_VISOR, icone, iconeEmCss } from './icone.js';
import { borraoEmCss, bytesDoHash } from '../borrao.js';
import { idsDaLista } from '../previa-borrada.js';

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
 * A hora ao longo da galeria, para a barra lateral (src/navegador/barra.js): a posição da foto e os
 * minutos desde a meia-noite do primeiro dia, em sequência, um ponto a cada cinco minutos.
 * @param {import('../drive.js').ListagemDrive} listagem @returns {{ dia: string, p: number[] } | null} null se as fotos não dizem a hora, ou se é tudo da mesma
 */
export function horasDaGaleria(listagem) {
  let total = 0, com = 0, primeira = Infinity;
  for (const s of listagem.secoes) for (const f of s.fotos) { total++; const h = f[6] || 0; if (h) { com++; if (h < primeira) primeira = h; } }
  if (!com || com < total * 0.6) return null;
  // Só contas: uma galeria de 6 mil fotos passa por aqui a cada visita.
  const meiaNoite = (/** @type {number} */ dia) => Date.UTC(Math.floor(dia / 1e4), Math.floor(dia / 100) % 100 - 1, dia % 100) / 60000;
  const dia = Math.floor(primeira / 1e6), d0 = meiaNoite(dia);
  /** @type {number[]} */
  const p = [];
  let i = 0, cinco = 0, diaDaVez = dia, base = 0;
  for (const s of listagem.secoes) for (const f of s.fotos) {
    const h = f[6] || 0;
    // AAAAMMDDHHMMSS por 500: muda a cada cinco minutos.
    if (h && Math.floor(h / 500) !== cinco) {
      cinco = Math.floor(h / 500);
      const d = Math.floor(h / 1e6), hm = Math.floor(h / 100) % 1e4;
      if (d !== diaDaVez) { diaDaVez = d; base = meiaNoite(d) - d0; }
      p.push(i, base + Math.floor(hm / 100) * 60 + Math.floor(hm % 100 / 5) * 5);
    }
    i++;
  }
  return p.length > 4 ? { dia: String(dia), p } : null;
}

/**
 * @param {{
 *   event: import('../tipos.js').Evento,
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
 *   destaque?: import('../tipos.js').Evento | null,
 *   acessoComo?: string,
 *   rosto?: { token: string, idx?: number } | null,
 *   busca?: boolean,
 *   previas?: Record<string, string>,
 * }} p
 */
// `previas` (id da foto → ThumbHash): a prévia borrada, do D1 (src/previa-borrada.js).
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
export function galeriaHTML({ event, listagem, erro, nonce, previas = {}, dono = true, ocultas = [], pendentes = [], formToken = '', indexavel = false, redes = new Map(), avisoRedes = null, listagemBruta = null, capituloNome = '', capitulo = null, host = '', assina = () => '', fotoDoLink = '', dataDoEvento = null, destaque = null, acessoComo = '', rosto = null, busca = false }) {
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
  // Person (@id) do resto do site. O <title> termina com o nome de quem
  // fotografa, como o da página do projeto (6.18.2): é por ele que procuram.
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
  // Só assina o título e a descrição a página que tem foto dele (6.18.2).
  const temFotoDoDono = nomesDosAutores.length ? nomesDosAutores.some(ehOAutorPadrao) : projetoDoAutorPadrao(event.galeriaCreditos);
  // O alt de cada foto, igual ao do script da página: "<evento> — foto i de n".
  const altFoto = (/** @type {number} */ i) => `${titulo} — foto ${i + 1} de ${total}`;
  const altItem = (/** @type {import('../drive.js').FotoDrive} */ f, /** @type {number} */ i) =>
    ehVideo(f) ? `${titulo} — vídeo ${i + 1} de ${total}` : altFoto(i);
  // Cartão de link (WhatsApp, Telegram, redes): o nome de quem fez o quê vem
  // junto da contagem ("12 fotos · Fotos: Ana e Bruno"); o título de um
  // capítulo é "<Capítulo> · <Projeto>"; a capa do capítulo é a primeira foto
  // DELE (a listagem do visitante já vem sem as ocultas), e só sem foto cai na
  // capa do projeto. Fora de capítulos, a capa é a do projeto e, sem ela, a
  // primeira foto da pasta. Pelo próprio site (6.18.2), como a home e a página
  // do projeto (#137): o robô do WhatsApp nem sempre consegue a foto no lh3, e
  // o cartão saía só com texto. Álbum família/privado só abre com o passe do portão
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
      `Galeria de fotos de ${titulo}${capitulo ? ` (${capitulo.nome})` : ''}${temFotoDoDono ? `, por ${AUTOR_PADRAO}` : ''}. Veja em tela cheia e baixe para as redes ou no tamanho original.`,
    );
  const primeiraFoto = todasFotos.find(f => !ehVideo(f));
  const capaDaFoto = primeiraFoto ? urlLh3(primeiraFoto[0], 1600) : '';
  // Link de UMA foto (v3.9.0, "?foto=" com o código curto da foto): o cartão
  // do WhatsApp mostra aquela foto, não a capa. Só foto desta lista (a do
  // visitante já vem sem as ocultas), nunca em álbum restrito.
  const fotoDoCartao = restrito ? undefined : fotoDaLista(todasFotos, fotoDoLink);
  const capaDoProjeto = comCapasVisiveis(event).thumbnailUrl;
  const capaDoCartao = restrito ? '' : fotoDoCartao ? urlLh3(fotoDoCartao[0], 1600) : capitulo ? capaDaFoto || capaDoProjeto || '' : capaDoProjeto || capaDaFoto;
  const site = origemDoAlbum(slug);
  const ogImage = cartaoPeloSite(capaDoCartao, assina, site);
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
    // A página de um evento faz parte do álbum: o endereço dele, não o do
    // projeto, que ali só redireciona.
    isPartOf: { '@type': 'PhotoGallery', name: titulo, url: capitulo ? enderecoDoAlbum(slug) : `${SITE_URL}/${slug}` },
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
          thumbnailUrl: fotoParaBuscador(f[0], assina, site, { capaDeVideo: true }),
          url: `${urlPagina}?foto=${encodeURIComponent(f[0])}`,
          ...(event.date ? { uploadDate: event.date } : {}),
          ...(f[7] ? { duration: duracaoIso(/** @type {number} */ (f[7])) } : {}),
          creator: ehOAutorPadrao(nomeAutor) ? PERSON_LD : { '@type': 'Person', name: nomeAutor },
          creditText: nomeAutor,
        };
      }
      return {
        '@type': 'ImageObject',
        contentUrl: fotoParaBuscador(f[0], assina, site),
        name: altFoto(i),
        // O Luca segue ligado ao Person (@id) do resto do site; os demais
        // autores são uma Person só com o nome (não há página deles aqui).
        creator: ehOAutorPadrao(nomeAutor) ? PERSON_LD : { '@type': 'Person', name: nomeAutor },
        creditText: nomeAutor,
        // O direito é do autor de cada foto (Termos, seção 5). `license` fica
        // de fora de propósito: com ele o Google põe o selo "Licenciável", um
        // convite a terceiros para pedir uso comercial de foto de gente.
        copyrightNotice: `© ${ehOAutorPadrao(nomeAutor) ? AUTOR_PADRAO : nomeAutor}`,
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

  const fileiraPronta = listagem ? primeiraFileiraHTML(listagem, assina, previas) : '';
  // A prévia borrada das primeiras telas; o resto o script busca (src/navegador/previa.js).
  const borroes = listagem ? idsDaLista(listagem).map(id => previas[id] || '') : [], comBorrao = borroes.some(Boolean);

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
  const horas = listagem ? horasDaGaleria(listagem) : null;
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
    ...(comBorrao ? { previas: borroes.slice(0, PREVIAS_NA_PAGINA), previasMais: borroes.slice(PREVIAS_NA_PAGINA).some(Boolean) } : {}),
    // Prefixo do nome do arquivo de cada seção (na ordem de `secoes`).
    amigavel: nomes && listagemBruta ? listagem.secoes.map(sec => nomes.pre[listagemBruta.secoes.findIndex(b => b.caminho === sec.caminho)] || '') : null,
    // Fotos novas (#250): a origem dos minutos de f[10] e a duração da sessão.
    cr0: EPOCA_CRIADA_MS,
    ...(horas ? { horas } : {}),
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
  <title>${escape(tituloPagina)}${!marca && temFotoDoDono ? ` · ${AUTOR_PADRAO}` : ''}</title>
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
    /* Preso ao rolar fica só o que se usa rolando. O bloco inteiro ocupava de um quarto a um terço da
       tela do celular o tempo todo; agora sobe --recua, a altura do que vem antes dos botões (medeTopo()).
       Sem script, fica tudo preso, como era. O foco do teclado no que subiu traz o bloco de volta. */
    .g-top{position:sticky;top:calc(-1 * var(--recua,0px));z-index:5;background:var(--bg-page);background:color-mix(in srgb,var(--bg-page) 90%,transparent);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
    .g-top:has(.g-tit :focus-visible){top:0}
    @media (max-height:480px){ .g-top:has(:focus-visible){top:0} }
    .g-top-l{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem 1.25rem;padding:.8rem var(--pad)}
    .g-tit{flex:1 1 14rem;min-width:0}
    .g-tit h1{font-size:clamp(1.05rem,2.4vw,1.5rem);font-weight:600;letter-spacing:-.01em;overflow-wrap:anywhere;text-wrap:balance}
    .g-cap-nav{display:flex;flex-wrap:wrap;gap:.1rem .9rem;padding:.3rem var(--pad);font-size:.82rem;border-bottom:1px solid var(--border)}
    /* Aberta, a lista leva esta barra ao alto da tela (SCRIPT): a margem a deixa abaixo do que está preso. */
    .g-evs{position:relative;display:flex;align-items:center;gap:.5rem;padding:.5rem var(--pad);border-bottom:1px solid var(--border);scroll-margin-top:var(--topo)}
    .g-ev-seta{flex:none;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;border:1px solid var(--border);color:var(--text);font-size:1.5rem;line-height:1;text-decoration:none}
    span.g-ev-seta{border-color:transparent}
    .g-ev-menu{flex:1;min-width:0}
    .g-ev-menu>summary{list-style:none;display:flex;align-items:center;justify-content:center;gap:.6rem;min-height:44px;padding:0 1rem;border-radius:999px;border:1px solid var(--border);cursor:pointer;color:var(--text)}
    .g-ev-menu>summary::-webkit-details-marker{display:none}
    .g-ev-menu>summary::after{content:"";flex:none;width:.45rem;height:.45rem;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-2px) rotate(45deg)}
    .g-ev-menu[open]>summary::after{transform:translateY(2px) rotate(-135deg)}
    .g-ev-nome{font-weight:600;font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    .g-ev-n{flex:none;font-size:.78rem;color:var(--text-muted)}
    .g-ev-lista{position:absolute;left:var(--pad);right:var(--pad);top:calc(100% - .2rem);z-index:30;max-width:32rem;margin:0 auto;max-height:min(30rem,calc(100vh - 5.5rem - var(--topo)));max-height:min(30rem,calc(100svh - 5.5rem - var(--topo)));overflow-y:auto;padding:.4rem;border-radius:16px;border:1px solid var(--border);background:var(--bg-card);box-shadow:0 18px 40px rgba(0,0,0,.35);display:flex;flex-direction:column}
    .g-ev{display:flex;align-items:center;min-height:44px;padding:0 .9rem;border-radius:10px;color:var(--text-2);font-size:.92rem;text-decoration:none}
    .g-ev[aria-current="page"]{background:var(--accent);color:var(--accent-text);font-weight:600}
    .g-ev-todos{color:var(--text);font-weight:600;border-bottom:1px solid var(--border);border-radius:10px 10px 0 0;margin-bottom:.2rem}
    .g-ev-ano{display:block;padding:.7rem .9rem .25rem;font-size:.75rem;font-weight:600;letter-spacing:.02em;color:var(--text-muted)}
    @media (hover:hover){.g-ev:not([aria-current]):hover{background:var(--border);color:var(--text)}.g-ev-seta:hover,.g-ev-menu>summary:hover{border-color:var(--text-muted)}}
    .g-cap-nav.g-cap-fim{border-bottom:0;border-top:1px solid var(--border);margin-top:1.5rem;padding:.6rem var(--pad) 1.5rem}
    .g-cap-a{display:inline-flex;align-items:center;gap:.3rem;min-height:44px;min-width:44px;max-width:100%;color:var(--text-2);text-decoration:none}
    .g-cap-a:hover{color:var(--text);text-decoration:underline}
    .g-cap-t{overflow-wrap:anywhere;text-wrap:balance;max-width:min(60vw,22rem)}
    .g-cap-p{margin-left:auto;text-align:right}
    .g-meta{font-size:.8rem;color:var(--text-muted);margin-top:.15rem}
    .g-autores{font-size:1.0625rem;font-weight:600;color:var(--text);margin-top:.5rem;line-height:1.35}
    .g-top .g-prim{background:var(--accent);border-color:var(--accent);color:var(--accent-text);font-weight:600}
    .g-autores-k{display:inline-block;margin-right:.35rem;font-size:.875rem;font-weight:600;letter-spacing:0;color:var(--accent)}
    .g-acoes{display:flex;flex-wrap:wrap;gap:.5rem}
    ${BTN_CSS}
    .g-chips{display:flex;gap:.5rem;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding:0 var(--pad) .7rem}
    .g-chips::-webkit-scrollbar{display:none}
    .g-chips-grupo{flex:none;display:inline-flex;gap:.5rem;padding-left:.5rem;border-left:1px solid var(--border)}
    .g-chips-grupo:first-child{padding-left:0;border-left:0}
    .g-chips[hidden]{display:none}
    .g-chip{flex:none;display:inline-flex;align-items:center;gap:.45rem;font:inherit;font-size:.85rem;font-weight:500;min-height:44px;padding:.4rem .95rem;border-radius:999px;border:1px solid var(--border);background:var(--bg-card-2);color:var(--text-2);cursor:pointer;white-space:nowrap;transition:transform .12s cubic-bezier(.23,1,.32,1),background-color .15s,color .15s}
    .g-chip[hidden]{display:none}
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
    .g-nota-fav{max-width:40rem;margin:1rem 0 .2rem;padding:0 var(--pad);font-size:.86rem;line-height:1.5;color:var(--text-2)}
    .g-nota-fav[hidden]{display:none}
    .g-vazio h2{font-size:1.1rem;margin-bottom:.4rem;color:var(--text)}
    .g-vazio p{font-size:.9rem}
    .g-vazio .g-btn{margin-top:.8rem}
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
    /* Sem content-visibility: os blocos longe da tela já são caixas vazias (enche/esvazia). Com ele o
       navegador supõe a altura das seções, e tocar num chip parava com o título atrás da barra; depois
       de girar o celular, milhares de px adiante. */
    .g-sec{margin-bottom:2rem;scroll-margin-top:calc(var(--topo) + 8px)}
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
    #g-main{touch-action:pan-x pan-y}
    .g-t{position:relative;flex:none;height:100%;display:block;background:var(--esqueleto) 0 0/100% 100% no-repeat;overflow:hidden;border-radius:2px;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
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
    .g-fav::before{content:"";width:22px;height:22px;background:${iconeEmCss('heart', '#fff')} center/contain no-repeat;filter:drop-shadow(0 1px 3px rgba(0,0,0,.65))}
    .g-t.fav .g-fav{opacity:1}
    .g-t.fav .g-fav::before{background-image:${iconeEmCss('heart', '#ff6b86', true)}}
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
    .g-t.g-escura::after{content:"";position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(0,0,0,.45) ${iconeEmCss('play', '#fff', true)} center/24px no-repeat;pointer-events:none}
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
      .g-btn:is([data-acao="compartilhar"],[data-acao="apresentar"],[data-acao="tamanho"]){padding:.5rem;min-width:44px}
      .g-btn:is([data-acao="compartilhar"],[data-acao="apresentar"],[data-acao="tamanho"]) span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    }
    /* No celular mais estreito os botões passariam de uma linha; lá fica o gesto. */
    @media (max-width:359px){ .g-btn[data-acao="tamanho"]{display:none} }
    .g-voltar{display:inline-flex;align-items:center;gap:.25rem;min-height:44px;font-size:.85rem;color:var(--text-muted);text-decoration:none;margin-bottom:.15rem}
    @media (hover:hover){ .g-voltar:hover{color:var(--text)} }
    ${FOLHA_CSS}
    ${APRESENTACAO_CSS}
    /* Visualizador: legenda. */
    .pswp{--pswp-bg:#000}
    ${CSS_DOS_BOTOES_DO_VISOR}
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
    .g-vid-som{--g-som:${iconeEmCss('volume2', '#000')}}
    .g-vid-som.mudo{--g-som:${iconeEmCss('volumeX', '#000')}}
    .g-vid-som:focus-visible,.g-vid-barra:focus-visible{outline:2px solid #fff;outline-offset:2px}
    .g-vid-barra{position:absolute;left:0;right:0;bottom:env(safe-area-inset-bottom);height:24px;cursor:pointer;touch-action:none;display:flex;align-items:flex-end}
    .g-vid-barra::before{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.3)}
    .g-vid-prog{position:relative;display:block;width:100%;height:3px;background:#fff;transform-origin:0 50%;transform:scaleX(0)}
    .g-reel.arrasta .g-vid-barra::before,.g-reel.arrasta .g-vid-prog,.g-vid-barra:hover .g-vid-prog,.g-vid-barra:hover::before{height:6px}
    .g-vid-resta{position:absolute;left:12px;bottom:calc(36px + env(safe-area-inset-bottom));padding:.18rem .55rem;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:600 12px/1.4 'Inter',sans-serif;font-variant-numeric:tabular-nums;pointer-events:none}
    .g-eh-video .pswp__button--zoom{display:none}
    .pswp__button--g-fav.on .pswp__icn{fill:#ff6b86;stroke:#ff6b86}
    .pswp__button--g-ocultar.on .pswp__icn{stroke:#ff8a65}
    .pswp__button--g-capa.on .pswp__icn,.pswp__button--g-faixa.on .pswp__icn{stroke:#f9de4b}.pswp__button--g-faixa.on .pswp__icn{fill:#f9de4b}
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
    .g-rem-c{background:var(--bg-card-2);border:1px solid transparent;border-radius:16px 16px 0 0;padding:1.1rem 1.1rem calc(1.1rem + env(safe-area-inset-bottom));max-height:92dvh;overflow:auto;box-shadow:0 -10px 40px rgba(0,0,0,.4)}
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
    #g-rem-ts-erro .g-btn{margin-top:.5rem}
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
      .g-folha,.g-folha[hidden]{transition:opacity .1s linear,display .1s allow-discrete,overlay .1s allow-discrete}
      .g-folha[hidden] .g-folha-c{transform:none}
      @starting-style{ .g-folha-c{transform:none} }
    }
  </style>
  ${navegacaoFluidaHTML(nonce, host)}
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
        ${listagem && total ? `<button type="button" class="g-btn" data-acao="compartilhar" aria-label="Compartilhar a galeria">${icone('share', { tam: 18 })}<span>Compartilhar</span></button>` : ''}
        ${listagem && total > 3 ? `<button type="button" class="g-btn" data-acao="tamanho" title="Mais fotos na tela" aria-label="Mudar o tamanho das fotos">${icone('grid3x3', { tam: 18 })}<span>Tamanho</span></button>` : ''}
        ${listagem && total > 1 ? `<button type="button" class="g-btn" data-acao="apresentar" title="As fotos passam sozinhas, em tela cheia" aria-label="Ver como apresentação">${icone('play', { tam: 18 })}<span>Apresentação</span></button>` : ''}
${marca ? '' : `<a class="g-btn g-ajuda" href="/suporte" title="Dúvida ou problema? Fale com a gente" aria-label="Ajuda: dúvida ou problema na galeria">${icone('circleQuestionMark', { tam: 18 })}</a>`}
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
  <button type="button" class="g-topo" id="g-topo" data-acao="topo" aria-label="Voltar ao topo">${icone('arrowUp', { tam: 22 })}</button>
  ${FOLHA_HTML}
  ${dados && !dono ? `<dialog class="g-rem" id="g-rem" aria-labelledby="g-rem-t">
    <div class="g-rem-c">
      <form id="g-rem-f" novalidate>
        <p class="g-folha-t" id="g-rem-t" data-video="Pedir remoção deste vídeo">Pedir remoção desta foto</p>
        <div class="g-rem-foto"><img id="g-rem-img" alt="" width="72" height="72"><span id="g-rem-nome"></span></div>
        <p class="g-rem-aviso">O fotógrafo analisa cada pedido e responde em até ${PEDIDO_PRAZO_DIAS} dias, no e-mail que você deixar aqui. <span data-video="O vídeo">A foto</span> continua no álbum enquanto isso.</p>
        <label for="g-rem-motivo">Motivo</label>
        <select id="g-rem-motivo" required>${MOTIVOS_HTML}</select>
        <label for="g-rem-email">Seu e-mail</label>
        <input type="email" id="g-rem-email" autocomplete="email" maxlength="200" required>
        <label for="g-rem-msg">Mensagem (opcional)</label>
        <textarea id="g-rem-msg" maxlength="1000"></textarea>
        ${honeypotFieldHTML()}
        <div class="g-rem-ts" id="g-rem-ts"></div>
        <p class="g-rem-espera" id="g-rem-espera" aria-live="polite" hidden>O envio libera assim que a verificação de segurança terminar. Leva alguns segundos.</p>
        <div id="g-rem-ts-erro" role="alert" hidden><p class="g-rem-erro">A verificação de segurança não funcionou. Tente de novo ou escreva para privacidade@lucafchala.com.</p><button type="button" class="g-btn" data-acao="rem-tentar">Tentar de novo</button></div>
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
  ${comRosto ? `<script type="application/json" id="rs-dados" nonce="${nonce}">${jsonParaScript({ slug, titulo, token: /** @type {{ token: string }} */ (rosto).token, idx: /** @type {{ idx?: number }} */ (rosto).idx || 0, ts: TURNSTILE_SITE_KEY, certo: ROSTO_LIMIAR, tentativas: ROSTO_TENTATIVAS_NO_PICO, base, caps: { '': titulo }, ordem: [''], extra: SCRIPTS['galeria-extra'].path, zip: SCRIPTS.zip.path })}</script>
  <script nonce="${nonce}">${SCRIPT_ROSTO}</script>` : ''}
  ${comBusca ? `<script type="application/json" id="bf-dados" nonce="${nonce}">${jsonParaScript({ slug, base, caps: { '': titulo }, ordem: [''] })}</script>
  <script nonce="${nonce}">${SCRIPT_BUSCA}</script>` : ''}
  ${comRosto || comBusca ? `<script nonce="${nonce}">${SCRIPT_VISOR}</script>` : ''}
  ${contagemDestaqueHTML(destaque, nonce)}
  ${dados ? `<script type="application/json" id="g-dados" nonce="${nonce}">${jsonParaScript(dados)}</script>
  ${comBorrao ? `<script src="${SCRIPTS.previa.path}" nonce="${nonce}" defer></script>\n  ` : ''}<script src="${SCRIPTS.galeria.path}" data-retro="${SCRIPTS.retro.path}" data-zip="${SCRIPTS.zip.path}" data-selecao="${SCRIPTS.selecao.path}" data-grade="${SCRIPTS.grade.path}" data-barra="${SCRIPTS.barra.path}" nonce="${nonce}" defer></script>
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
 * @param {Record<string, string>} [previas] o borrão no fundo, antes de a foto chegar
 * @returns {string}
 */
export function primeiraFileiraHTML(listagem, assina, previas = {}) {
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
    return `<span class="g-t" style="--r:${Math.round(rs[k] * 1e4) / 1e4}${previas[f[0]] ? `;background-image:${escape(borraoEmCss(bytesDoHash(previas[f[0]]), 10))}` : ''}"><picture><source media="${cel}" type="image/webp" srcset="${escape(webp)}" sizes="${escape(sizes)}"><source media="${cel}" srcset="${escape(jpg)}" sizes="${escape(sizes)}"><img src="${GIF_VAZIO}" alt="" fetchpriority="high" decoding="async"></picture></span>`;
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

/** Quantas prévias borradas vão na página (34 letras cada): as primeiras telas do celular e do computador. */
const PREVIAS_NA_PAGINA = 48;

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
