# Ideias e decisões

O que falta fazer vive nas [Issues](https://github.com/lucafchala/fotos/issues).
Aqui ficam as ideias que ninguém se comprometeu a fazer e o que foi decidido não
fazer, com o motivo. Entrada que deixou de valer se apaga.

## Ideias

### Engajamento do visitante

- **Livro de visitas** — recado dos convidados no fim da página do evento, com
  moderação no dashboard. Cuidado: é escrita pública, com custo de cota por
  visitante e moderação — contrário ao critério do roadmap.
- **Stories estilo Instagram** — 5–10 fotos como highlights no topo da página.

### UX

- **Link nominado por convidado** — `/casamento-ana-joao?guest=marina` mostra
  "Olá, Marina!" no topo. Toque pessoal sem login.

### Velocidade (depois da 6.8.0)

- **CLS de fonte com `size-adjust`**: a troca da fonte reserva da Inter move o
  texto um pouco. Resolver com `size-adjust` na `@font-face` mexe na aparência
  de todo o site, então **precisa da aprovação do dono** antes.
- **Montar só a aba aberta no painel.** Hoje as seis abas são montadas juntas;
  montar a aba ao abrir poupa CPU no celular fraco.
- **`<img>` em lotes para 600+ fotos** na grade (o virtual de hoje cobre 3.000,
  mas cria muitos nós de uma vez).
- **Visualizador sob demanda**: o PhotoSwipe só carregar no primeiro toque em
  uma foto, em vez de em tempo ocioso.

### Guardadas pelo dono (não agora)

- **Prova com marca d'água e Pix**, e **venda de fotos por rosto**: o dono não
  faz trabalho pago no momento; só um tipo de projeto (por exemplo, R$ 300 para
  ir fotografar). Ideia aprovada, sem prazo.
- **Fotos no telão durante o evento**: o dono não envia fotos durante o evento.
- **Recursos pagos** (cobrar do cliente): dá muito trabalho de pagamento; por
  enquanto a aba "Recursos com custo" só explica o gasto.
- **Ordem entre várias câmeras**: existe o ajuste de horário por pasta (#440),
  sem mais investimento: em geral há um fotógrafo só.

### Futuro distante

- **App nativo** (React Native ou Capacitor) — câmera direta, upload em massa,
  push. Hoje o PWA resolve.

## Decidido não fazer

- **Sugestão automática das melhores fotos.** O dono já testou ferramentas de
  detecção e nenhuma deu certo. Não reintroduzir sem necessidade nova.
- **Triplicar o teto da busca pelo rosto.** Está caro demais; o teto fica e, no
  pico, parte das pessoas espera (a espera é calma, com contagem e Cancelar).
- **Apagar algo sozinho por validade.** A "Disponível até" só encerra a galeria
  (410); nada é apagado automaticamente.

- **Service Worker para abrir a galeria sem internet** (#142). O ganho é
  pequeno, e uma foto removida a pedido continuaria guardada no aparelho.
- **Por enquanto, não:** depoimentos de clientes (#214), até haver três
  autorizados por escrito; site em inglês (#216), até haver um evento com
  público de fora, porque os Termos do portão pedem revisão jurídica.

- **Pagar por qualquer serviço da Cloudflare ALÉM do Workers Paid** — Cloudflare
  Images, Stream, plano Pro. Registrado aqui para não ser redescutido a cada
  aperto.
  > O **Workers Paid** foi assinado em 07/11/2026, quando o limite medido
  > apertou (pastas grandes do álbum saíam como "Lista parcial"). O R2 também
  > está em uso, com teto próprio (`R2_LIMITE_GB`). Ver
  > [`docs/CUSTO.md`](./docs/CUSTO.md).
  - **Cloudflare Images** vende transformação de imagem, que este site não faz —
    o Drive já devolve thumbnail no tamanho pedido (`sizedDriveThumb()`), e a
    hospedagem das capas cabe na franquia do R2.
  - **Plano Pro** é WAF e otimização de imagem. CSP, Turnstile, portão de CSRF e
    rate limit já cobrem o que o WAF compraria aqui.
  - **Stream** não se aplica: o vídeo da página de projeto mora no YouTube
    (não listado, player youtube-nocookie), sem custo nem hospedagem aqui. Os
    vídeos da galeria saem do Drive e do R2, pela rota `/video/`.
  > A exceção que **não** é serviço da Cloudflare: se a conta do Google Drive
  > for pessoal, migrar para Workspace continua em aberto — e por motivo de
  > conformidade (DPA para o art. 33, II), não de armazenamento.
- **Avaliações por estrelas** — foi implementado e removido a pedido do dono.
  Não reintroduzir sem necessidade nova.
- **QR Code com biblioteca de terceiro** — removido junto com a lib quebrada
  (e a entrada de CSP do jsDelivr). O QR voltou sem dependência, gerado pelo
  próprio site (`src/qr.js`, no menu ⋯ do projeto no painel).
- **Contagem de fotos** (manual + auto-contagem opcional via Google Drive API)
  — implementada e removida por completo a pedido: as fotos já vêm numeradas, o
  dado era redundante. Não reintroduzir sem necessidade nova.
- **Monitoramento de uptime terceirizado** (UptimeRobot/HetrixTools/Better
  Stack) — cogitado e descartado a pedido do dono. O monitoramento continua
  100% interno (`status.lucafchala.com`), que em troca ganhou cobertura
  deliberadamente desproporcional em fotos.lucafchala.com. Isso significa
  aceitar conscientemente o ponto único de falha que motivou cogitar um
  terceiro: `status.lucafchala.com` roda na mesma conta Cloudflare que monitora,
  então uma queda de conta inteira (ou do Resend, ou do cron do GitHub Actions)
  só o Uptime Kuma do homelab a detectaria, se
  `KUMA_PUSH_URL` estiver cadastrada. Não reintroduzir sem necessidade nova.
