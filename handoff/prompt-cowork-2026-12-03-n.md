Prompt do Cowork: rodada N (03/12/2026). Revelar o álbum com o relógio (6.1.10) e tirar o falso alarme do IndexNow (6.1.9).

Regras de sempre: não digite senha, chave, token, código nem a chave Pix; não lance o álbum; NÃO mude "Em breve", "Visível", "Lançamento marcado" (data) nem "Mostrar contagem"; não mude DNS nem a segurança da Cloudflare. NÃO APAGUE NADA (no merge, NÃO clique em "Delete branch"). Não mexa no Google Drive. NÃO rode o indexador de rostos à mão.

A ORDEM IMPORTA: primeiro o #403, depois o #404, depois o #405 (cada um está empilhado no anterior).

=== N1. Merge do #403 (6.1.9) ===
N1a. https://github.com/lucafchala/fotos/pull/403 : a base é "main"? Se aparecer "This branch is out-of-date", clique em "Update branch" e espere os checks.
N1b. Todos os checks verdes (inclusive "CodeQL" e os 2 "Roteiros no navegador")? Se algum ficar vermelho ou houver conflito: PARE e me copie o nome do check e a mensagem.
N1c. Verde: "Ready for review" → "Create a merge commit" → confirmar. NÃO apague o branch.
N1d. Actions → Deploy: espere ficar verde. https://fotos.lucafchala.com/api/healthz : anote "versaoSite" (esperado 6.1.9). Em "selftest", "problems" está vazio ([])? Se não, copie o texto.

=== N2. Merge do #404 (6.1.10) ===
N2a. https://github.com/lucafchala/fotos/pull/404 : depois do N1, a base continua "main"? Clique em "Update branch" se pedir e espere os checks.
N2b. Checks verdes? Se não: PARE e me copie o nome do check e a mensagem.
N2c. "Ready for review" → "Create a merge commit" → confirmar. NÃO apague o branch.
N2d. Deploy verde; healthz "versaoSite" = 6.1.10.

=== N2.5. Merge do #405 (6.1.11, /suporte) ===
N2.5a. https://github.com/lucafchala/fotos/pull/405 : mesmo roteiro do N2 (Update branch se pedir, checks verdes, Ready for review, merge commit, NÃO apagar o branch).
N2.5b. Deploy verde; healthz "versaoSite" = 6.1.11.
N2.5c. No celular, https://fotos.lucafchala.com/suporte : a caixinha "Li e concordo" está maior (do tamanho de um dedo)? Tocar em "política de privacidade" abre a página? (NÃO envie o formulário.)

=== N3. O destaque está ligado? (só olhar, salvo o N3c) ===
N3a. Abra https://fotos.lucafchala.com/api/destaque . Copie o texto inteiro.
N3b. Se aparecer "ativo":true com "ate": pule para o N4.
N3c. Se aparecer "ativo":false: painel de PRODUÇÃO (logado como dono) → entrenos2026 → editar → marque SÓ "Destaque máximo no site" → Salvar. NÃO mexa em mais nada (nem "Em breve", nem "Visível", nem a data, nem "Mostrar contagem"). Espere 1 minuto e abra o N3a de novo. Se continuar false, anote se "Mostrar contagem" está marcado (só olhe) e PARE.

=== N4. Conferir (janela anônima, celular e computador; mande prints) ===
N4a. https://fotos.lucafchala.com : no topo, uma faixa azul "Turma 2026 · Colégio Santa Cruz — Entre Nós · faltam N dias, HHh MMmin SSs — Abrir o site →"? Os segundos andam sozinhos, sem recarregar?
N4b. Logo abaixo, o cartão grande "Entre Nós" com o relógio (dias, horas, min, seg) e o botão "Abrir o site"? NÃO deve aparecer popup.
N4c. Toque em "Abrir o site": abre https://entrenos2026.com com a página "Em breve" e o relógio (e NÃO a galeria)?
N4d. https://fotos.lucafchala.com/dia-do-gala e https://fotos.lucafchala.com/galeria/osmun-2026 : a mesma faixa com o relógio no topo? Na galeria, ao rolar, a faixa sai e o cabeçalho fica grudado no topo?
N4e. https://fotos.lucafchala.com/galeria/entrenos2026 (anônimo) continua dando 404?
N4f. Um dos outros sites (https://lucafchala.com): aparece a faixa com "chega em …" e o relógio? (Pode levar até 10 min por causa do cache; se não aparecer, anote e siga.)

Me devolva: N1 (versão, checks, selftest), N2 (versão), N2.5 (versão e N2.5c), N3a (o texto), N4a a N4f com prints. Copie o texto exato de qualquer erro.
