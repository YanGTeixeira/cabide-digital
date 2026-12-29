#!/usr/bin/env bash
# Cuida, a partir deste computador, da versão que mora no Render + Atlas.
# Uso: tools/no-ar/nuvem.sh conectar | copiar | levar <email> | 3d ligar|desligar | conferir <endereço> | backup | senha <email>
# Veja tools/no-ar/README.md.
set -euo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CASA="${CABIDE_NUVEM:-$HOME/cabide-nuvem}"
LOCAL="${CABIDE_NO_AR:-$HOME/cabide-no-ar}"
PID="$CASA/3d.pid"

conexao() { [ -f "$CASA/.env" ] || { echo "Primeiro rode: tools/no-ar/nuvem.sh conectar" >&2; exit 1; }; sed -n "s/^MONGODB_URI='\(.*\)'$/\1/p" "$CASA/.env"; }
roda() { conexao >/dev/null; (cd "$RAIZ/server" && DOTENV_CONFIG_PATH="$CASA/.env" npm run -s "$@"); }
vivo() { [ -f "$PID" ] && kill -0 "$(cat "$PID")" 2>/dev/null; }

case "${1:-}" in
  # a conexão tem a senha do banco: não aparece na tela nem fica no histórico do terminal
  conectar)
    read -rsp "Cole a conexão do Atlas e aperte Enter (nada aparece na tela): " BRUTA; echo
    URI="$(printf %s "$BRUTA" | (cd "$RAIZ/server" && node --input-type=module -e '
      import mongoose from "mongoose";
      let text = ""; for await (const part of process.stdin) text += part;
      const fail = (message) => { console.error(message); process.exit(1); };
      if (/[<>]/.test(text)) fail("Troque <db_password> pela senha do usuário do banco e tente de novo.");
      let uri; try { uri = new URL(text.trim()); } catch { fail("Isso não parece a conexão do Atlas. Ela começa com mongodb+srv://"); }
      if (!/^mongodb(\+srv)?:$/.test(uri.protocol)) fail("Isso não parece a conexão do Atlas. Ela começa com mongodb+srv://");
      if (uri.pathname.length < 2) uri.pathname = "/cabide";
      const full = uri.href.replaceAll("\x27", "%27");
      try { await mongoose.connect(full, { serverSelectionTimeoutMS: 15000 }); await mongoose.connection.db.command({ ping: 1 }); }
      catch (err) { fail(/auth/i.test(err.message) ? "O banco recusou o usuário ou a senha." : "Não consegui chegar ao banco. No Atlas, em Network Access, libere 0.0.0.0/0. Detalhe: " + err.message.replaceAll(uri.password || "\0", "***")); }
      await mongoose.disconnect();
      process.stdout.write(full);'))" || exit 1
    mkdir -p "$CASA/fotos" "$CASA/trabalho"; chmod 700 "$CASA"
    (umask 077; printf "MONGODB_URI='%s'\nSTORAGE=mongo\nUPLOAD_DIR=%s\nMODEL3D_WORK=%s\n" "$URI" "$CASA/fotos" "$CASA/trabalho" >"$CASA/.env")
    echo "Conectado. Agora: tools/no-ar/nuvem.sh levar seu@email.com" ;;
  copiar)
    URI="$(conexao)"; printf %s "$URI" | /mnt/c/Windows/System32/clip.exe
    echo "A conexão está na área de transferência. Cole no Render, em MONGODB_URI." ;;
  levar)
    EMAIL="${2:?Diga o e-mail da conta}"; URI="$(conexao)"
    (cd "$RAIZ/server" && DOTENV_CONFIG_PATH="$LOCAL/.env" DESTINO_URI="$URI" npm run -s publish-data -- "$EMAIL")
    # recortes e marcações das golas: sem eles, refazer um modelo começaria do zero
    find "$LOCAL/trabalho" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex '.*/[0-9a-f]{24}' -exec cp -an -t "$CASA/trabalho" {} + ;;
  3d)
    case "${2:-}" in
      ligar)
        conexao >/dev/null; vivo && { echo "Já está ligado."; exit; }
        (cd "$RAIZ/server" && DOTENV_CONFIG_PATH="$CASA/.env" setsid bash -c 'echo $$ >"$0"; exec npm run -s 3d -- --vigiar' "$PID" >>"$CASA/3d.log" 2>&1 </dev/null &)
        sleep 4; vivo && echo "Gerando o 3D das camisas novas. Registro em $CASA/3d.log" || { tail -5 "$CASA/3d.log"; exit 1; } ;;
      desligar) if vivo; then kill -TERM -- "-$(cat "$PID")"; fi; rm -f "$PID"; echo "Desligado." ;;
      *) echo "Uso: nuvem.sh 3d ligar|desligar"; exit 1 ;;
    esac ;;
  conferir)
    SITE="${2:?Diga o endereço, como https://cabide-digital.onrender.com}"; SITE="${SITE%/}"
    echo "Acordando o site (pode levar 1 minuto)…"
    curl -fsS -m 120 --retry 2 "$SITE/api/health"; echo
    curl -fsS -m 30 "$SITE/" | grep -q '<div id="root"' && echo "Página: ok" ;;
  backup) roda backup -- "$CASA/backups" ;;
  senha) roda password -- "${2:?Diga o e-mail da conta}" ;;
  *) sed -n '2,4p' "$0"; exit 1 ;;
esac
