#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Smoke test de um Worker JÁ PUBLICADO (ou do `wrangler dev` local).
# ---------------------------------------------------------------------------
# Uso:
#   scripts/smoke.sh <BASE_URL> [--expect-configured] [--summary ARQUIVO.md]
#
#   scripts/smoke.sh http://127.0.0.1:8787                  # antes de commitar
#   scripts/smoke.sh https://<preview>.workers.dev --expect-configured
#
# Por que é um ARQUIVO e não YAML embutido, que é o que era:
#
#   1. Dentro do workflow, o único jeito de rodar era publicar. A verificação
#      que existe para dizer "isto está bom" só podia ser executada DEPOIS de
#      já estar valendo — agora roda contra o `wrangler dev` antes do push.
#   2. Um passo de CI que ninguém consegue rodar localmente é um passo que
#      ninguém depura; conserta-se por tentativa e erro, um push por vez.
#   3. A mesma suíte passa a valer para os três alvos (local, preview e
#      produção), então "passou no preview" e "passou em produção" querem
#      dizer exatamente a mesma coisa.
#
# NÃO usa `set -e`: cada checagem roda e o relatório sai inteiro no fim.
# `set -e` fazia a PRIMEIRA falha esconder todas as seguintes: foi assim que um
# check ficou estruturalmente incapaz de passar por três deploys sem ninguém ver,
# porque outro sempre falhava antes dele.
# Aqui a saída diz TUDO que está quebrado, de uma vez.
set -uo pipefail

BASE="${1:-}"
if [ -z "$BASE" ]; then
  echo "uso: $0 <BASE_URL> [--expect-configured] [--summary ARQUIVO]" >&2
  exit 2
fi
shift

# --expect-configured: liga as checagens que dependem de SEGREDO configurado
# (Turnstile, Resend, ADMIN_EMAIL, SIGNING_SECRET). Ficam de fora por padrão
# porque o `wrangler dev` local não tem secret nenhum: ali `/dashboard` responde
# 503 ("painel não configurado") e o autoteste lista as ausências. Isso é
# comportamento CORRETO, não falha — e um smoke que reprovasse por causa disso
# seria um smoke que ninguém roda local.
EXPECT_CONFIGURED=0
SUMMARY=""
while [ $# -gt 0 ]; do
  case "$1" in
    --expect-configured) EXPECT_CONFIGURED=1; shift ;;
    --summary) SUMMARY="${2:-}"; shift 2 ;;
    *) echo "opção desconhecida: $1" >&2; exit 2 ;;
  esac
done

BASE="${BASE%/}"
PASS=0
FAIL=0
FAILURES=()
ROWS=()

registra() { # nome, estado, detalhe
  ROWS+=("$1|$2|$3")
  if [ "$2" = "OK" ]; then
    PASS=$((PASS + 1)); printf '  \033[32mOK  \033[0m %-34s %s\n' "$1" "$3"
  elif [ "$2" = "AVISO" ]; then
    # Conta como ok e fica fora de "Falhas:": num incidente, um aviso ali aponta
    # para o lugar errado.
    PASS=$((PASS + 1)); printf '  \033[33mAVISO\033[0m %-33s %s\n' "$1" "$3"
  else
    FAIL=$((FAIL + 1)); FAILURES+=("$1: $3")
    printf '  \033[31mFALHA\033[0m %-33s %s\n' "$1" "$3"
  fi
}

# `|| true` em todo curl: uma URL fora do ar tem de virar FALHA relatada, não
# uma saída abrupta do script no meio da lista.
http_code() { curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$@" || true; }

# Valor de um cabeçalho num arquivo gravado por `curl -D`, sem o CR do HTTP.
cabecalho() { # nome, arquivo
  grep -i "^$1:" "$2" | head -1 | sed 's/^[^:]*:[[:space:]]*//' | tr -d '\r' || true
}

checa_status() { # rótulo, caminho, esperado, [curl extra...]
  local rotulo="$1" caminho="$2" esperado="$3"; shift 3
  local obtido; obtido=$(http_code "$@" "$BASE$caminho")
  if [ "$obtido" = "$esperado" ]; then registra "$rotulo" OK "$obtido"
  else registra "$rotulo" FALHA "esperado $esperado, veio $obtido"; fi
}

echo "Smoke: $BASE"
[ "$EXPECT_CONFIGURED" = 1 ] && echo "(modo ambiente configurado: exige secrets presentes)"
echo

# --- páginas públicas -------------------------------------------------------
# Cada página é um template literal próprio, sem caminho de render comum: uma
# quebrada não derruba as outras, então cada uma precisa da própria checagem.
echo "Páginas"
checa_status gallery     /                    200
checa_status manifest    /manifest.json       200
checa_status icon        /icon.svg            200
checa_status sobre       /sobre               200
checa_status equipamentos /equipamentos       200
checa_status termos      /termos              200
checa_status privacidade /privacidade         200
checa_status suporte     /suporte             200
checa_status legal       /legal               200
checa_status compliance  /compliance          200
checa_status 404         /__nao_existe__      404

echo
echo "Descoberta (SEO / máquina)"
checa_status sitemap      /sitemap.xml                200
checa_status robots       /robots.txt                 200
checa_status llms         /llms.txt                   200
checa_status security.txt /.well-known/security.txt   200
checa_status gpc.json     /.well-known/gpc.json       200

# Um sitemap malformado é DESCARTADO INTEIRO pelo Google, e responde 200 do
# mesmo jeito — o status sozinho não diz nada sobre ele estar válido.
XML=$(curl -s --max-time 20 "$BASE/sitemap.xml" || true)
if printf '%s' "$XML" | node -e '
  let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
    if(!/^<\?xml/.test(s.trim())) process.exit(1);
    if(!/<\/urlset>\s*$/.test(s.trim())) process.exit(1);
    const semEntidade=s.replace(/&(amp|lt|gt|quot|#x27);/g,"");
    process.exit(semEntidade.includes("&") ? 1 : 0);
  });' 2>/dev/null; then
  registra "sitemap é XML válido" OK "$(printf '%s' "$XML" | grep -c '<url>') urls"
else
  registra "sitemap é XML válido" FALHA "malformado ou com & solto"
fi

# --- fonte da própria origem ------------------------------------------------
# A fonte some sem quebrar nada que se veja (#181): com um WOFF2 fora do bundle,
# ou com a página e a rota escrevendo o caminho de jeitos diferentes, o site
# cai na fonte do sistema em silêncio. Por isso o caminho sai do HTML da home.
# Fixado aqui, a checagem passaria justamente quando os dois divergem. O
# parser é o mesmo que o tests/smoke.test.js roda no HTML do Worker, e o tipo
# e o cache exigidos abaixo são conferidos lá contra a rota de verdade.
echo
echo "Fonte da própria origem"
FONTE_TIPO='font/woff2'
FONTE_CACHE='immutable'
FONTE=$(curl -s --max-time 20 "$BASE/" | node "$(dirname "$0")/fonte-do-preload.mjs" || true)
case "$FONTE" in
  '')
    registra "home pré-carrega a fonte" FALHA "sem <link rel=preload as=font> no HTML" ;;
  //*|*://*)
    # A fonte saiu do Google Fonts (#131) e a CSP só aceita 'self'.
    registra "home pré-carrega a fonte" FALHA "fora da própria origem: $FONTE" ;;
  /*)
    registra "home pré-carrega a fonte" OK "$FONTE"
    FONTE_HDRS=$(mktemp)
    FONTE_CODE=$(http_code -D "$FONTE_HDRS" "$BASE$FONTE")
    FONTE_CT=$(cabecalho content-type "$FONTE_HDRS")
    FONTE_CC=$(cabecalho cache-control "$FONTE_HDRS")
    rm -f "$FONTE_HDRS"
    [ "$FONTE_CODE" = 200 ] && registra "fonte responde" OK "200" \
                            || registra "fonte responde" FALHA "esperado 200, veio $FONTE_CODE"
    [ "$(printf '%s' "${FONTE_CT%%;*}" | tr 'A-Z' 'a-z')" = "$FONTE_TIPO" ] \
      && registra "tipo da fonte" OK "$FONTE_TIPO" \
      || registra "tipo da fonte" FALHA "esperado $FONTE_TIPO, veio ${FONTE_CT:-nada}"
    # Diretiva inteira, não substring: o nome do arquivo carrega o hash do
    # conteúdo, e é isso que torna seguro o cache de um ano sem revalidar.
    case ",${FONTE_CC// /}," in
      *",$FONTE_CACHE,"*) registra "cache da fonte" OK "$FONTE_CACHE" ;;
      *) registra "cache da fonte" FALHA "sem $FONTE_CACHE: ${FONTE_CC:-sem Cache-Control}" ;;
    esac ;;
  *)
    registra "home pré-carrega a fonte" FALHA "caminho relativo inesperado: $FONTE" ;;
esac

# --- script do site ----------------------------------------------------------
# Scripts, fontes e PhotoSwipe saem do servidor de arquivos da Cloudflare (`[assets]`
# do wrangler.toml), e não do Worker. Publicado sem a pasta, o site abre, e nenhum botão
# funciona.
SCRIPT_RE='/[a-z-]+\.[0-9a-f]{10}\.js'
SCRIPT_TIPO='text/javascript'
SCRIPT=$(curl -s --max-time 20 "$BASE/" | grep -oE "$SCRIPT_RE" | head -n 1 || true)
if [ -z "$SCRIPT" ]; then
  registra "script do site" FALHA "a home não cita nenhum"
else
  SCRIPT_HDRS=$(mktemp)
  SCRIPT_CODE=$(http_code -D "$SCRIPT_HDRS" "$BASE$SCRIPT")
  SCRIPT_CT=$(cabecalho content-type "$SCRIPT_HDRS")
  SCRIPT_CC=$(cabecalho cache-control "$SCRIPT_HDRS")
  rm -f "$SCRIPT_HDRS"
  case "$SCRIPT_CODE ${SCRIPT_CT%%;*} ,${SCRIPT_CC// /}," in
    "200 $SCRIPT_TIPO "*",$FONTE_CACHE,"*) registra "script do site" OK "$SCRIPT" ;;
    *) registra "script do site" FALHA "$SCRIPT: $SCRIPT_CODE ${SCRIPT_CT:-sem tipo} ${SCRIPT_CC:-sem cache}" ;;
  esac
fi

# --- /api/recentes ---------------------------------------------------------
# Contrato entre sites (#199): a home lucafchala.com lê esta lista para o
# widget "Galerias recentes". Uma regressão de rota ou de cabeçalho não quebra
# nada AQUI — a home só mantém em silêncio a lista estática dela. Os três
# valores abaixo são conferidos contra o Worker em tests/smoke.test.js.
echo
echo "Contrato com lucafchala.com"
RECENTES_CORS='*'
RECENTES_CORP='cross-origin'
RECENTES_CORPO='"galerias":['
RECENTES_HDRS=$(mktemp)
RECENTES_BODY=$(mktemp)
RECENTES_CODE=$(curl -s -D "$RECENTES_HDRS" -o "$RECENTES_BODY" -w '%{http_code}' --max-time 20 "$BASE/api/recentes" || true)
RECENTES_ACAO=$(cabecalho access-control-allow-origin "$RECENTES_HDRS")
RECENTES_CORP_OBTIDO=$(cabecalho cross-origin-resource-policy "$RECENTES_HDRS")
[ "$RECENTES_CODE" = 200 ] && registra "/api/recentes responde" OK "200" \
                           || registra "/api/recentes responde" FALHA "esperado 200, veio ${RECENTES_CODE:-nada}"
[ "$RECENTES_ACAO" = "$RECENTES_CORS" ] && registra "/api/recentes com CORS" OK "allow-origin $RECENTES_CORS" \
                                         || registra "/api/recentes com CORS" FALHA "allow-origin: ${RECENTES_ACAO:-ausente}"
[ "$RECENTES_CORP_OBTIDO" = "$RECENTES_CORP" ] && registra "/api/recentes com CORP" OK "$RECENTES_CORP" \
                                                || registra "/api/recentes com CORP" FALHA "cross-origin-resource-policy: ${RECENTES_CORP_OBTIDO:-ausente}"
grep -qF "$RECENTES_CORPO" "$RECENTES_BODY" \
  && registra "/api/recentes lista galerias" OK "$(wc -c < "$RECENTES_BODY" | tr -d ' ') bytes" \
  || registra "/api/recentes lista galerias" FALHA "corpo sem $RECENTES_CORPO"
rm -f "$RECENTES_HDRS" "$RECENTES_BODY"

# --- healthz ----------------------------------------------------------------
echo
echo "Saúde"
HEALTH=$(curl -s --max-time 25 "$BASE/api/healthz" || true)
# Campo da versão implantada (tests/smoke.test.js confere contra o Worker).
VERSAO_CAMPO='versao.id'
leia_health() { printf '%s' "$HEALTH" | node -e '
  let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
    try{const j=JSON.parse(s);const v=process.argv[1].split(".").reduce((o,k)=>o==null?o:o[k],j);
      console.log(v===undefined||v===null?"":typeof v==="object"?JSON.stringify(v):String(v));}
    catch{process.exit(1)}});' "$1" 2>/dev/null || echo ""; }

if [ -z "$HEALTH" ]; then
  registra "healthz responde" FALHA "resposta vazia"
else
  registra "healthz responde" OK "$(printf '%s' "$HEALTH" | wc -c) bytes"
  [ "$(leia_health ok)" = "true" ] \
    && registra "healthz ok:true" OK "kv=$(leia_health kv) d1=$(leia_health d1)" \
    || registra "healthz ok:true" FALHA "ok=$(leia_health ok) kv=$(leia_health kv)"
  # A latência é publicada para o painel de status; aqui só confirma que o
  # campo existe — um número ausente indica leitura que nem chegou a acontecer.
  KVL=$(leia_health kvLatencyMs)
  [ -n "$KVL" ] && registra "healthz mede o KV" OK "${KVL}ms" \
                || registra "healthz mede o KV" FALHA "kvLatencyMs ausente"
  # Qual versão respondeu (binding [version_metadata], docs/healthz-contrato.json).
  # AVISO, nunca FALHA: é telemetria para o painel de status marcar o deploy,
  # e não há valor "certo" a exigir — um rollback manual promove de propósito
  # uma versão com etiqueta antiga. Reprovar aqui reverteria a produção por
  # causa de um campo que não muda nada para o visitante.
  VERSAO=$(leia_health "$VERSAO_CAMPO")
  if [ -n "$VERSAO" ]; then
    ETIQUETA=$(leia_health versao.tag)
    registra "healthz diz a versão" OK "id ${VERSAO:0:8} · ${ETIQUETA:+etiqueta }${ETIQUETA:-sem etiqueta (wrangler dev?)}"
  else
    registra "healthz diz a versão" AVISO "sem $VERSAO_CAMPO — binding [version_metadata] fora do wrangler.toml?"
  fi
fi

# O PBKDF2 do login é o canário de CPU: estourar o orçamento MATA a requisição,
# e aí isto volta 5xx em vez de 302. É o portão de CPU de verdade — o `hashMs`
# que existia aqui era zero por construção (o Workers congela Date.now()).
#
# O status sozinho não diz para ONDE o 302 manda (#181): senha aceita também é
# 302, e um login sem Turnstile também. Por isso o destino sai da MESMA
# resposta. Sem token e com o secret do Turnstile no ar, a recusa TEM de ser a
# dele (LOGIN_SEM_TOKEN) — e o canário continua medindo, porque o handleLogin
# roda o PBKDF2 antes de olhar o token. Sem o secret, quem recusa é a senha.
#
# Quem diz se o secret existe é o próprio healthz (config.turnstile). No modo
# configurado ele é obrigatório — a checagem "secret turnstile", abaixo, cobra
# —, então lá só vale a recusa do Turnstile. Num smoke local sem healthz
# legível, valem as duas recusas.
#
# Os destinos são conferidos contra o próprio Worker em tests/smoke.test.js:
# renomear um deles no código reprova a suíte, em vez de reprovar este smoke
# em produção e disparar a reversão automática.
LOGIN_CORPO='password=smoke-check-errada'
LOGIN_SEM_TOKEN='/dashboard?error=ts'
LOGIN_SENHA_ERRADA='/dashboard?error=1'
TS_SECRET=$(leia_health config.turnstile)
if [ "$EXPECT_CONFIGURED" = 1 ] || [ "$TS_SECRET" = true ]; then
  LOGIN_ACEITOS=("$LOGIN_SEM_TOKEN")
elif [ "$TS_SECRET" = false ]; then
  LOGIN_ACEITOS=("$LOGIN_SENHA_ERRADA")
else
  LOGIN_ACEITOS=("$LOGIN_SEM_TOKEN" "$LOGIN_SENHA_ERRADA")
fi
LOGIN_HDRS=$(mktemp)
LOGIN_CODE=$(http_code -D "$LOGIN_HDRS" -X POST -H 'Content-Type: application/x-www-form-urlencoded' \
  -d "$LOGIN_CORPO" "$BASE/dashboard/login")
LOGIN_DESTINO=$(cabecalho location "$LOGIN_HDRS")
LOGIN_DESTINO="${LOGIN_DESTINO#"$BASE"}"   # URL absoluta da própria origem vira caminho
rm -f "$LOGIN_HDRS"
if [ "$LOGIN_CODE" = 302 ]; then registra "login não estoura CPU" OK "302"
else registra "login não estoura CPU" FALHA "esperado 302, veio $LOGIN_CODE"; fi
LOGIN_OK=0
for aceito in "${LOGIN_ACEITOS[@]}"; do [ "$LOGIN_DESTINO" = "$aceito" ] && LOGIN_OK=1; done
if [ "$LOGIN_OK" = 1 ] && [ "$LOGIN_DESTINO" = "$LOGIN_SEM_TOKEN" ]; then
  registra "login sem token barrado" OK "$LOGIN_DESTINO (pelo Turnstile)"
elif [ "$LOGIN_OK" = 1 ]; then
  registra "login sem token barrado" OK "$LOGIN_DESTINO (sem secret do Turnstile: pela senha)"
elif [ "$LOGIN_DESTINO" = "$LOGIN_SENHA_ERRADA" ]; then
  # Nem rate limit nem queda da Cloudflare explicam isto: o smoke faz UM login
  # por execução (o limite é 10 por IP a cada 10 minutos), e sem token o
  # checkTurnstile recusa antes de consultar o siteverify.
  registra "login sem token barrado" FALHA "veio $LOGIN_DESTINO com o Turnstile configurado: a recusa não veio dele (verificação fora do handleLogin, ou aceitando a falta de token)"
elif [ "$LOGIN_DESTINO" = /dashboard ]; then
  registra "login sem token barrado" FALHA "ENTROU com senha errada e sem token"
else
  registra "login sem token barrado" FALHA "esperado ${LOGIN_ACEITOS[*]}, veio ${LOGIN_DESTINO:-nenhum Location}"
fi

if [ "$EXPECT_CONFIGURED" = 1 ]; then
  checa_status "dashboard configurado" /dashboard 200
  PROBLEMS=$(leia_health selftest.problems)
  if [ "$PROBLEMS" = "[]" ]; then
    registra "autoteste sem problemas" OK "drive $(leia_health selftest.drive.ok)/$(leia_health selftest.drive.live)"
  else
    # Dado/config, não regressão de código: relata sem reprovar o deploy.
    registra "autoteste sem problemas" AVISO "$PROBLEMS"
  fi
  for c in turnstile resend adminEmail signing consentDb; do
    [ "$(leia_health config.$c)" = "true" ] \
      && registra "secret $c" OK "presente" \
      || registra "secret $c" FALHA "ausente"
  done
fi

# --- cabeçalhos de segurança ------------------------------------------------
# Um cabeçalho que some não quebra tela nenhuma: o site segue 200 e ninguém
# percebe até um incidente. Por isso são verificados na resposta REAL.
echo
echo "Cabeçalhos de segurança"
# HEAD antes de tudo: HEAD nem sempre percorre o mesmo caminho que GET, e quando
# não percorre esta seção inteira passa a inspecionar cabeçalho de página de
# ERRO — foi o que já aconteceu aqui, e o relatório culpou a CSP.
HS=$(http_code -I "$BASE/")
[ "$HS" = "200" ] && registra "HEAD / == GET /" OK "200" \
                  || registra "HEAD / == GET /" FALHA "HEAD deu $HS (RFC 9110 §9.3.2)"

# O que a CSP APLICADA tem de ter (#126). Em variáveis, e não dentro das
# chamadas abaixo, para o tests/smoke.test.js conferir cada uma contra o Worker
# de verdade (#181): uma cópia que diverge do código reverte a produção.
CSP_NONCE_NO_SCRIPT_SRC="^content-security-policy:.*script-src [^;]*'nonce-"
CSP_NONCE_VALOR="'nonce-[A-Za-z0-9_+/=-]*'"
CSP_PROIBIDO_NO_SCRIPT_SRC="'unsafe-inline'"

HDRS=$(curl -sI --max-time 20 "$BASE/" || true)
# Sem cabeçalho nenhum (alvo fora do ar) toda checagem de AUSÊNCIA passaria de
# graça — foi o que aconteceu na primeira execução deste script contra um
# servidor morto: a checagem "enforced SEM nonce" (a de antes da virada da CSP)
# deu OK porque não havia cabeçalho algum para conter um nonce. Silêncio não é
# aprovação; sem resposta é falha.
if [ -z "$HDRS" ]; then
  registra "resposta com cabeçalhos" FALHA "nenhum cabeçalho — alvo fora do ar?"
else
  registra "resposta com cabeçalhos" OK "$(printf '%s' "$HDRS" | wc -l) linhas"
fi
exige_header() { # rótulo, regex
  if [ -z "$HDRS" ]; then registra "$1" FALHA "sem resposta"; return; fi
  printf '%s' "$HDRS" | grep -iqE "$2" \
    && registra "$1" OK "presente" \
    || registra "$1" FALHA "ausente ou inesperado"
}
exige_header "X-Content-Type-Options"    '^x-content-type-options: *nosniff'
exige_header "X-Frame-Options"           '^x-frame-options: *DENY'
exige_header "Strict-Transport-Security" '^strict-transport-security: *max-age=[0-9]+'
exige_header "CSP frame-ancestors"       "^content-security-policy:.*frame-ancestors 'none'"
exige_header "CSP script-src com nonce"  "$CSP_NONCE_NO_SCRIPT_SRC"
exige_header "Permissions-Policy"        '^permissions-policy:.*camera=\(\)'
exige_header "COOP"                      '^cross-origin-opener-policy: *same-origin'
exige_header "Origin-Agent-Cluster"      '^origin-agent-cluster:'

# HSTS de pelo menos 1 ano. O código manda 2 anos (src/security.js), mas a
# Cloudflare pode reescrever o cabeçalho na borda — em out/2026 a zona
# respondia 180 dias por cima do código, e só se via olhando a resposta.
# Vale o MENOR max-age entre os cabeçalhos que chegarem (a borda pode somar
# um segundo). 1 ano é o mínimo da lista de preload do Chrome.
HSTS_MIN=31536000
if [ -n "$HDRS" ]; then
  hsts_max="$(printf '%s' "$HDRS" | grep -iE '^strict-transport-security:' | grep -ioE 'max-age=[0-9]+' | cut -d= -f2 | sort -n | head -1)"
  if [ -z "$hsts_max" ]; then
    registra "HSTS de 1 ano ou mais" FALHA "sem max-age"
  elif [ "$hsts_max" -lt "$HSTS_MIN" ]; then
    registra "HSTS de 1 ano ou mais" FALHA "max-age=$hsts_max ($((hsts_max / 86400)) dias): a borda da Cloudflare deve estar sobrescrevendo (SSL/TLS → Certificados de borda → HSTS)"
  else
    registra "HSTS de 1 ano ou mais" OK "max-age=$hsts_max ($((hsts_max / 86400)) dias)"
  fi
fi

# A CSP aplicada é a ESTRITA (#126): o script-src não pode ter 'unsafe-inline'.
# Pela CSP Level 3 o nonce faz o browser descartá-lo, então uma política com os
# dois diria uma coisa e o browser faria outra; e sem o nonce (checado acima) o
# script-src barraria toda página que tem script. As duas pontas são checadas,
# porque cada uma sozinha passaria numa política errada.
ENFORCED=$(printf '%s' "$HDRS" | grep -i '^content-security-policy:' | head -1 | sed 's/^[^:]*:[[:space:]]*//' | tr -d '\r' || true)
SCRIPT_SRC=$(printf '%s' "$ENFORCED" | tr ';' '\n' | grep -E '^[[:space:]]*script-src[[:space:]]' | head -1 || true)
if [ -z "$ENFORCED" ]; then
  # Não é "passou": é que não houve política nenhuma para inspecionar.
  registra "script-src SEM unsafe-inline" FALHA "sem CSP na resposta"
elif [ -z "$SCRIPT_SRC" ]; then
  registra "script-src SEM unsafe-inline" FALHA "a CSP não tem script-src"
elif printf '%s' "$SCRIPT_SRC" | grep -qF "$CSP_PROIBIDO_NO_SCRIPT_SRC"; then
  registra "script-src SEM unsafe-inline" FALHA "o script-src aceita script e handler sem nonce"
else
  registra "script-src SEM unsafe-inline" OK "política estrita"
fi

# --- nonce ------------------------------------------------------------------
echo
echo "Nonce"
# Cabeçalho e corpo têm de vir da MESMA resposta: o nonce muda a cada
# requisição, então comparar duas nunca poderia passar. `-D -` com `-o` resolve.
BODY=$(mktemp)
H1=$(curl -s -D - -o "$BODY" --max-time 20 "$BASE/" || true)
extrai_nonce() { grep -i '^content-security-policy:' | grep -io "$CSP_NONCE_VALOR" | head -1 | tr -d "'" | sed 's/nonce-//'; }
N1=$(printf '%s' "$H1" | extrai_nonce)
if [ -z "$N1" ]; then
  registra "nonce no cabeçalho" FALHA "não encontrado"
else
  registra "nonce no cabeçalho" OK "${N1:0:8}…"
  grep -q "nonce=\"$N1\"" "$BODY" \
    && registra "nonce bate com a marcação" OK "mesma resposta" \
    || registra "nonce bate com a marcação" FALHA "o nonce do cabeçalho não está no HTML"
fi
N2=$(curl -s -D - -o /dev/null --max-time 20 "$BASE/" | extrai_nonce || true)
if [ -n "$N2" ] && [ "$N1" != "$N2" ]; then
  registra "nonce muda por requisição" OK "diferente"
else
  # Um nonce constante casa com a checagem acima e não protege nada: basta ler
  # o valor uma vez e reusar para sempre.
  registra "nonce muda por requisição" FALHA "repetiu entre duas requisições"
fi
rm -f "$BODY"

# --- privacidade e CSRF -----------------------------------------------------
echo
echo "Privacidade e CSRF"
curl -sI --max-time 20 "$BASE/api/healthz" | grep -iqE '^cache-control:.*no-store' \
  && registra "API com no-store" OK "não cacheável" \
  || registra "API com no-store" FALHA "resposta de dados sem no-store"

# A checagem mais importante da lista: falha ABERTO se o portão for removido
# num refactor, e o portão é o que protege toda rota de escrita de uma vez.
checa_status "CSRF cross-site barrado" /api/events 403 \
  -X POST -H 'Content-Type: application/json' -H 'Sec-Fetch-Site: cross-site' -d '{}'
checa_status "CSRF same-origin passa"  /api/events 401 \
  -X POST -H 'Content-Type: application/json' -H 'Sec-Fetch-Site: same-origin' -d '{}'

# --- relatório --------------------------------------------------------------
echo
echo "──────────────────────────────────────────────"
printf 'Resultado: %d ok, %d falha(s)\n' "$PASS" "$FAIL"

if [ -n "$SUMMARY" ]; then
  {
    echo "| Checagem | Estado | Detalhe |"
    echo "| --- | --- | --- |"
    for r in "${ROWS[@]}"; do
      IFS='|' read -r n e d <<< "$r"
      icone="✅"; [ "$e" = "FALHA" ] && icone="❌"; [ "$e" = "AVISO" ] && icone="⚠️"
      echo "| $n | $icone $e | ${d//|/\\|} |"
    done
  } >> "$SUMMARY"
fi

if [ "$FAIL" -gt 0 ]; then
  echo
  echo "Falhas:"
  for f in "${FAILURES[@]}"; do echo "  · $f"; done
  exit 1
fi
echo "Tudo passou."
