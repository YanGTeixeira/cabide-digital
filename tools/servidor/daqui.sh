#!/usr/bin/env bash
# Fala com o servidor a partir deste computador.
# Uso: tools/servidor/daqui.sh chave | instalar <usuário@ip> [endereço] | levar <usuário@ip> | baixar <usuário@ip>
# Veja tools/servidor/README.md.
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CASA="${CABIDE_NO_AR:-$HOME/cabide-no-ar}"
CHAVE="${CABIDE_CHAVE:-$HOME/.ssh/cabide_servidor}"
ALVO="${2:-}"
[ "${1:-}" = chave ] || [[ "$ALVO" =~ ^[a-z_][a-z0-9_-]*@[A-Za-z0-9.-]+$ ]] || { sed -n '2,4p' "$0"; exit 1; }
liga() { ssh -i "$CHAVE" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 ${CABIDE_PORTA_SSH:+-p "$CABIDE_PORTA_SSH"} "$ALVO" "$@"; }

case "$1" in
  chave)
    [ -f "$CHAVE" ] || ssh-keygen -q -t ed25519 -N '' -C cabide -f "$CHAVE"
    echo "Cole esta linha no campo de chave SSH do painel:"; cat "$CHAVE.pub" ;;
  instalar)
    IP="${ALVO#*@}"
    # sem domínio ainda: sslip.io devolve o próprio IP, e com um nome já dá para ter HTTPS
    SITE="${3:-${IP//./-}.sslip.io}"
    liga "cat >/tmp/cabide-instalar.sh && sudo CABIDE_REPO='${CABIDE_REPO:-}' bash /tmp/cabide-instalar.sh '$SITE' '${CABIDE_RAMO:-main}'; R=\$?; rm -f /tmp/cabide-instalar.sh; exit \$R" <"$RAIZ/tools/servidor/instalar.sh" ;;
  levar)
    echo "Copiando a versão que está no ar neste computador…"
    TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
    (cd "$RAIZ/server" && DOTENV_CONFIG_PATH="$CASA/.env" npm run -s backup -- "$TMP")
    liga "sudo cabide receber -" <"$(ls "$TMP"/*.tar.gz)" ;;
  baixar)
    mkdir -p "$CASA/backups"; ARQ="$CASA/backups/servidor-$(date +%Y-%m-%d-%H-%M).tar.gz"
    (umask 077; liga "sudo cabide arquivo" >"$ARQ.parcial"); tar -tzf "$ARQ.parcial" >/dev/null; mv "$ARQ.parcial" "$ARQ"; echo "$ARQ" ;;
  *) sed -n '2,4p' "$0"; exit 1 ;;
esac
