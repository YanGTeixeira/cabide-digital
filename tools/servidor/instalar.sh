#!/usr/bin/env bash
# Prepara um Ubuntu 24.04 limpo (Intel ou ARM) para o Cabide: banco, site, 3D, HTTPS, firewall e backup diário.
# Uso, como root: instalar.sh <endereço do site> [ramo do git]
# Pode rodar de novo: o que já existe é mantido, inclusive os segredos e os dados.
# Normalmente quem chama é tools/servidor/daqui.sh. Veja tools/servidor/README.md.
set -euo pipefail
SITE="${1:?Diga o endereço, como cabide.com.br}"
RAMO="${2:-main}"
REPO="${CABIDE_REPO:-https://github.com/YanGTeixeira/cabide-digital.git}"
CASA=/opt/cabide; CODIGO=$CASA/codigo; DADOS=/var/lib/cabide; CONFIG=/etc/cabide
MODELO=BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx
MODELO_SHA=5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a

passo() { printf '\n== %s\n' "$*"; }
[ "$(id -u)" = 0 ] || { echo "Rode como root."; exit 1; }
. /etc/os-release
[ "$ID $VERSION_ID" = "ubuntu 24.04" ] || { echo "Feito para Ubuntu 24.04; aqui é $PRETTY_NAME."; exit 1; }
[[ "$SITE" =~ ^[a-z0-9.-]+$ ]] || { echo "Endereço inválido: $SITE (sem https:// e sem barra)."; exit 1; }
CONTEINER=; systemd-detect-virt -cq && CONTEINER=1

passo "Programas"
apt-get update -q
apt-get install -yq ca-certificates curl gnupg git jq python3-venv restic unattended-upgrades tzdata
fonte() { # nome, chave, linha
  [ -s "/usr/share/keyrings/$1.gpg" ] || { curl -fsSL "$2" | gpg --dearmor >"/usr/share/keyrings/$1.parcial"; mv "/usr/share/keyrings/$1.parcial" "/usr/share/keyrings/$1.gpg"; }
  chmod 644 "/usr/share/keyrings/$1.gpg"
  echo "deb [signed-by=/usr/share/keyrings/$1.gpg] $3" >"/etc/apt/sources.list.d/$1.list"
}
fonte mongodb-8 https://pgp.mongodb.com/server-8.0.asc "https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/8.0 multiverse"
fonte nodesource https://deb.nodesource.com/gpgkey/nodesource.gpg.key "https://deb.nodesource.com/node_22.x nodistro main"
fonte caddy https://dl.cloudsmith.io/public/caddy/stable/gpg.key "https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main"
apt-get update -q
apt-get install -yq mongodb-org-server mongodb-mongosh nodejs caddy
timedatectl set-timezone America/Sao_Paulo 2>/dev/null || ln -sf /usr/share/zoneinfo/America/Sao_Paulo /etc/localtime

MEMORIA=$(awk '/^MemTotal/{print int($2/1024)}' /proc/meminfo)
if [ -z "$CONTEINER" ] && [ -z "$(swapon --show --noheadings)" ]; then
  passo "Memória de reserva (o 3D chega a pedir 6 GB)"
  [ -f /swapfile ] || { fallocate -l 4G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; }
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
  echo 'vm.swappiness=10' >/etc/sysctl.d/90-cabide.conf; sysctl -q -p /etc/sysctl.d/90-cabide.conf
fi

passo "Banco"
# só atende a própria máquina; a memória é limitada para sobrar para o 3D
cat >/etc/mongod.conf <<'FIM'
storage:
  dbPath: /var/lib/mongodb
  wiredTiger:
    engineConfig:
      cacheSizeGB: 1
systemLog:
  destination: file
  logAppend: true
  path: /var/log/mongodb/mongod.log
net:
  port: 27017
  bindIp: 127.0.0.1
FIM
systemctl enable -q mongod; systemctl restart mongod

passo "Código"
id cabide >/dev/null 2>&1 || useradd --system --home-dir "$CASA" --shell /usr/sbin/nologin cabide
install -d -o cabide -g cabide -m 755 "$CASA"
install -d -o cabide -g cabide -m 750 "$DADOS" "$DADOS/fotos" "$DADOS/trabalho" "$DADOS/backup"
install -d -o root -g cabide -m 750 "$CONFIG"
como() { runuser -u cabide -- env HOME="$CASA" MONGOMS_DISABLE_POSTINSTALL=1 "$@"; }
if [ -d "$CODIGO/.git" ]; then como git -C "$CODIGO" fetch -q origin "$RAMO"; como git -C "$CODIGO" checkout -qB "$RAMO" "origin/$RAMO"
else como git clone -q --branch "$RAMO" "$REPO" "$CODIGO"; fi

passo "3D"
[ -x "$CASA/python/bin/python3" ] || como python3 -m venv "$CASA/python"
como "$CASA/python/bin/pip" install -q --disable-pip-version-check -r "$CODIGO/tools/3d/requirements.txt"
como mkdir -p "$CODIGO/tools/3d/models"
if ! echo "$MODELO_SHA  $CODIGO/tools/3d/models/$MODELO" | sha256sum -c --status 2>/dev/null; then
  como curl -fsSL --retry 3 -o "$CODIGO/tools/3d/models/$MODELO.parcial" "https://github.com/danielgatis/rembg/releases/download/v0.0.0/$MODELO"
  echo "$MODELO_SHA  $CODIGO/tools/3d/models/$MODELO.parcial" | sha256sum -c --status || { echo "O modelo de recorte veio diferente do esperado."; exit 1; }
  como mv "$CODIGO/tools/3d/models/$MODELO.parcial" "$CODIGO/tools/3d/models/$MODELO"
fi

passo "Configuração"
if [ ! -f "$CONFIG/env" ]; then
  TRES_D=on; [ "$MEMORIA" -ge 7000 ] || { TRES_D=off; echo "Com $MEMORIA MB de memória, o 3D automático fica desligado."; }
  (umask 077; cat >"$CONFIG/env" <<FIM
NODE_ENV=production
HOST=127.0.0.1
PORT=4200
MONGODB_URI=mongodb://127.0.0.1:27017/cabide
JWT_SECRET=$(openssl rand -hex 32)
UPLOAD_DIR=$DADOS/fotos
MODEL3D=$TRES_D
MODEL3D_WORK=$DADOS/trabalho
MAX_PHOTOS=5000
CLIENT_IP_HEADER=x-real-ip
FIM
  )
fi
[ -f "$CONFIG/backup.senha" ] || (umask 077; openssl rand -hex 24 >"$CONFIG/backup.senha")
chown root:cabide "$CONFIG/env" "$CONFIG/backup.senha"; chmod 640 "$CONFIG/env" "$CONFIG/backup.senha"

cat >/etc/systemd/system/cabide.service <<FIM
[Unit]
Description=Cabide Digital
After=network-online.target mongod.service
Wants=network-online.target mongod.service

[Service]
User=cabide
WorkingDirectory=$CODIGO/server
EnvironmentFile=$CONFIG/env
Environment=PATH=$CASA/python/bin:/usr/bin:/bin
Environment=HOME=$DADOS
ExecStart=/usr/bin/node dist/index.js
Restart=always
RestartSec=3
# se faltar memória num 3D, só ele cai; o site continua
OOMPolicy=continue
NoNewPrivileges=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$DADOS $CODIGO/tools/3d/models

[Install]
WantedBy=multi-user.target
FIM
cat >/etc/systemd/system/cabide-backup.service <<FIM
[Unit]
Description=Backup do Cabide
After=mongod.service

[Service]
Type=oneshot
ExecStart=/usr/local/bin/cabide backup
Nice=10
FIM
cat >/etc/systemd/system/cabide-backup.timer <<FIM
[Unit]
Description=Backup diário do Cabide

[Timer]
OnCalendar=*-*-* 04:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
FIM
ln -sf "$CODIGO/tools/servidor/cabide" /usr/local/bin/cabide
systemctl daemon-reload

passo "Site"
cabide construir
systemctl enable -q cabide cabide-backup.timer
systemctl restart cabide; systemctl start cabide-backup.timer
cabide dominio "$SITE"

passo "Proteção"
PORTA_SSH=$(sshd -T 2>/dev/null | awk '/^port /{print $2; exit}' || true); PORTA_SSH=${PORTA_SSH:-22}
if [ -f /etc/iptables/rules.v4 ]; then
  # as imagens da Oracle já vêm com um firewall próprio, que só deixa passar o SSH
  for P in 80 443; do iptables -C INPUT -p tcp --dport $P -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport $P -j ACCEPT; done
  iptables-save >/etc/iptables/rules.v4
else
  apt-get install -yq ufw >/dev/null
  for P in "$PORTA_SSH" 80 443; do ufw allow "$P/tcp" >/dev/null; done
  ufw --force enable >/dev/null
fi
# senha só sai de cena se já houver uma chave que entre
DONO=$(getent passwd "${SUDO_USER:-root}" | cut -d: -f6)
if [ -d /etc/ssh/sshd_config.d ] && grep -qsE '^(ssh|ecdsa|sk)-' "$DONO/.ssh/authorized_keys"; then
  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' >/etc/ssh/sshd_config.d/00-cabide.conf
  if sshd -t; then systemctl reload ssh 2>/dev/null || true; else rm /etc/ssh/sshd_config.d/00-cabide.conf; fi
else echo "Aviso: sem chave de acesso em $DONO, a entrada por senha continua ligada."; fi

cabide estado
echo; echo "Pronto: https://$SITE"
