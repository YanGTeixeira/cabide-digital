#!/usr/bin/env bash
# Põe no ar, a partir deste computador, uma versão do Cabide separada da de desenvolvimento.
# Uso: tools/no-ar/cabide.sh ligar | desligar | link | atualizar | backup | senha <email>
# Veja tools/no-ar/README.md.
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CASA="${CABIDE_NO_AR:-$HOME/cabide-no-ar}"
PORTA="$(sed -n 's/^PORT=//p' "$CASA/.env")"
export DOTENV_CONFIG_PATH="$CASA/.env"

vivo() { [ -f "$CASA/$1.pid" ] && kill -0 "$(cat "$CASA/$1.pid")" 2>/dev/null; }
parar() {
  if vivo "$1"; then
    # cada um lidera o próprio grupo: leva junto o que ele abriu
    kill -TERM -- "-$(cat "$CASA/$1.pid")" 2>/dev/null || true
    for _ in $(seq 20); do vivo "$1" || break; sleep 0.5; done
  fi
  rm -f "$CASA/$1.pid"
}
construir() {
  (cd "$RAIZ/client" && npm run build >"$CASA/construcao.log" 2>&1) || { tail -20 "$CASA/construcao.log"; exit 1; }
  (cd "$RAIZ/server" && npm run build >>"$CASA/construcao.log" 2>&1) || { tail -20 "$CASA/construcao.log"; exit 1; }
}
servidor() {
  vivo servidor && return
  # se cair, volta sozinho
  (cd "$RAIZ/server" && exec setsid bash -c 'echo $$ >"$0/servidor.pid"; while true; do node dist/index.js; sleep 3; done' "$CASA" >>"$CASA/servidor.log" 2>&1 </dev/null &)
  for _ in $(seq 40); do curl -fs "localhost:$PORTA/api/health" >/dev/null && return; sleep 0.5; done
  echo "O servidor não respondeu. Veja $CASA/servidor.log"; exit 1
}
link() { grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$CASA/tunel.log" 2>/dev/null | grep -v '//api\.' | tail -1 || true; }
tunel() {
  vivo tunel && return
  : >"$CASA/tunel.log"
  (setsid bash -c 'echo $$ >"$0/tunel.pid"; exec "$0/cloudflared" tunnel --no-autoupdate --url "http://127.0.0.1:$1"' "$CASA" "$PORTA" >>"$CASA/tunel.log" 2>&1 </dev/null &)
  for _ in $(seq 40); do [ -n "$(link)" ] && return; sleep 0.5; done
  echo "O endereço público não saiu. Veja $CASA/tunel.log"; exit 1
}

case "${1:-}" in
  ligar)
    [ -f "$RAIZ/server/dist/index.js" ] && [ -f "$RAIZ/client/dist/index.html" ] || construir
    servidor; tunel; echo "No ar: $(link)" ;;
  desligar) parar tunel; parar servidor; echo "Fora do ar." ;;
  link) vivo tunel && link || echo "Está desligado." ;;
  # o endereço continua o mesmo, porque o túnel não é reiniciado
  atualizar) construir; parar servidor; servidor; echo "Atualizado." ;;
  backup) (cd "$RAIZ/server" && npm run -s backup -- "$CASA/backups") ;;
  senha) (cd "$RAIZ/server" && npm run -s password -- "${2:?Diga o e-mail da conta}") ;;
  *) sed -n '2,4p' "$0"; exit 1 ;;
esac
