# CodeQL na própria máquina

O CodeQL roda pelo *default setup*, nas Settings do repositório. Quando ele
reprova um PR, o check diz "1 new alert" e mais nada que um agente consiga abrir.
O caminho que funciona é rodar a mesma versão com a mesma suíte. O pacote tem uns
550 MB: use uma pasta temporária.

```bash
# A versão está no log do job "Analyze (javascript-typescript)":
#   .../hostedtoolcache/CodeQL/<versão>/x64/codeql/...
V=2.27.0
curl -sSL -o codeql.tar.zst \
  https://github.com/github/codeql-action/releases/download/codeql-bundle-v$V/codeql-bundle-linux64.tar.zst
pip install -q zstandard   # a imagem da nuvem não tem o binário zstd
python3 -c "import zstandard,tarfile;f=open('codeql.tar.zst','rb');r=zstandard.ZstdDecompressor(max_window_size=2**31).stream_reader(f);tarfile.open(fileobj=r,mode='r|').extractall('.')"

# Árvore limpa, sem node_modules nem coverage/: arquivo gerado enche de alerta.
git worktree add --detach ../wt origin/<branch>
./codeql/codeql database create db --language=javascript --source-root=../wt --overwrite
./codeql/codeql database analyze db \
  codeql/javascript-queries:codeql-suites/javascript-code-scanning.qls \
  --format=sarif-latest --output=res.sarif
```

Rode também contra a `main`: o que só aparece no branch é o que o PR trouxe.
