Prompt do Cowork: o resto antes do lançamento (01/12/2026)

Regras de sempre:
- Não digite senha, chave ou segredo: onde precisar, pare e escreva "sua vez: <o quê>", e o dono digita.
- Não lance o álbum: entrenos2026 continua em "Em breve" e oculto na produção.
- Não apague nada além do que está pedido aqui.
- Na resposta, nenhum e-mail, senha ou segredo.

=== BLOCO A: entrenos2026.com sempre em https (#382) ===
O dono autorizou esta mudança na Cloudflare, e só esta.
A1. dash.cloudflare.com > zona lucafchala.com > SSL/TLS > Edge Certificates. Anote o valor de Always Use HTTPS (deve estar On; é a referência).
A2. Zona entrenos2026.com > SSL/TLS > Overview. Anote o modo de criptografia. NÃO mude. Se for "Flexible", pare aqui e me avise.
A3. Zona entrenos2026.com > SSL/TLS > Edge Certificates > Always Use HTTPS = On. Não mexa em mais nada (DNS, HSTS, regras, Workers, Access, segurança).
A4. Em aba anônima, confira:
    - http://entrenos2026.com/ vai para https://entrenos2026.com/ e mostra o "em breve";
    - http://www.entrenos2026.com/ vai para https, sem erro;
    - https://entrenos2026.com/ abre sem "too many redirects";
    - http://fotos.lucafchala.com/ continua indo para https.
    Se der loop ou erro, volte Always Use HTTPS para Off na zona entrenos2026.com e relate.

=== BLOCO B: créditos do OsMun (#378) ===
O dono autorizou a remoção desta linha.
B1. Painel de produção (https://fotos.lucafchala.com/dashboard) > projeto OsMun > "Créditos por pasta". Apague SÓ a linha "Videos = Vídeos". Salve.
B2. Abra https://fotos.lucafchala.com/galeria/osmun-2026 (aba anônima). A linha de cima deve dizer "Fotos de Luca F. Chala - Fotógrafo", sem "Vídeos". Os vídeos continuam aparecendo na galeria. Relate o texto exato.

=== BLOCO C: datas dos eventos do Entre Nós ===
O dono acha que as datas dos eventos do álbum estão erradas. Só leitura, NÃO mude nada.
C1. Abra o álbum na prévia (https://preview.fotos.lucafchala.com/galeria/entrenos2026). Se pedir senha: "sua vez: senha da prévia".
C2. Para CADA capítulo da lista, anote: nome do capítulo | data que aparece no índice | data que aparece no topo do capítulo.
C3. Em cada capítulo, abra a primeira e a última foto e anote a data que aparece nelas (se o visualizador mostrar).
C4. No painel da prévia, abra o projeto entrenos2026 e veja se há um campo de data por capítulo ("Data do evento"). Copie o que está preenchido em cada um.
Me devolva a tabela inteira: capítulo | índice | topo | 1ª foto | última foto | data no painel.

=== BLOCO D: FNUSC (#378) ===
Só leitura.
D1. Na prévia, capítulo FNUSC: conte quantas miniaturas aparecem pretas. Espere 10 s e role a página toda antes de contar.
D2. Abra 3 das pretas no visualizador: a foto abre normal? (sim/não, para cada uma).
D3. Procure fotos repetidas, a mesma imagem duas vezes seguidas. Anote o número que aparece na legenda das duas.

=== BLOCO E: P3 e ensaio de carga com cache quente (#270) ===
E1. Na prévia, abra o álbum e passe por TODOS os capítulos, rolando cada um até o fim. Isso aquece o cache. Leva uns minutos.
E2. https://github.com/lucafchala/fotos/actions/workflows/ensaio-de-carga.yml > Run workflow, base = https://preview.fotos.lucafchala.com, slug = entrenos2026, taxa 2. Espere terminar e copie o bloco final do k6 (só os números; nenhuma linha com /f/).
E3. Repita o E2 com taxa 17.
E4. P3: no painel da PRÉVIA, volte o entrenos2026 para oculto, como estava antes do ensaio. "sua vez: senha do painel da prévia", se pedir.

=== BLOCO F: teste de login do painel ===
F1. No painel de produção, clique em Sair.
F2. "sua vez: entre de novo no painel". Relate se o login funcionou de primeira, se o Turnstile apareceu e qualquer mensagem de erro.

=== BLOCO G: conferências finais ===
G1. https://fotos.lucafchala.com/api/healthz: copie versaoSite e o bloco "r2" (usoGb, objetos).
G2. Nos próximos dias o usoGb deve CAIR: o site está apagando do R2 o que não é do álbum. Só anote o valor de hoje.

=== BLOCO H: custo da AWS em novembro (só leitura) ===
H1. https://console.aws.amazon.com/costmanagement/home#/cost-explorer. "sua vez: entre na AWS".
H2. Período: 01/11/2026 a 30/11/2026, granularidade Monthly, agrupado por Service. Copie o total e a linha de cada serviço (nome e valor em US$).
H3. Repita para 01/10/2026 a 31/10/2026, para comparar.
H4. Em https://console.aws.amazon.com/billing/home#/bills, veja se a fatura de novembro já aparece e copie o total (pode só fechar por volta do dia 3).
Não mude nada na AWS: nem permissão, nem orçamento, nem recurso.

Me devolva, em ordem:
- A: o valor de A1, o modo de A2, o que mudou e o resultado das 4 conferências;
- B: o texto da galeria;
- C: a tabela;
- D: o número de pretas, a resposta das 3 fotos e as repetidas;
- E: os dois blocos do k6 e se o P3 foi feito;
- F: o resultado do login;
- G: os números;
- H: os totais de novembro e outubro, por serviço, e o da fatura.
Copie o texto exato de qualquer erro.
