#!/usr/bin/env bash
# Runs on the server as root. Installs or updates ONLY the FFIL site:
#   /opt/ffil, the "ffil" user, ffil*.service/timer, and one nginx file named zz-ffil.teamerror.net.conf.
# It never edits another site's files, never restarts nginx (reload only), and stops if a name or port belongs to someone else.
# Usage: server.sh <package.tar.gz> [admin-email]
set -Eeuo pipefail
umask 022

DOMAIN=ffil.teamerror.net
APP=ffil
NODE_VERSION=v24.23.0
NODE_SHA_x64=2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369
NODE_SHA_arm64=2887a787e600588c0bac69748f8544b5627aff1e6957634225e6f59940297d7b
PORT_FROM=4100
PORT_TO=4999

R=${DEPLOY_TEST_ROOT:-}            # only used to test this script
BASE=$R/opt/$APP
MARK=$BASE/.managed-by-ffil-deploy
UNITS=$R/etc/systemd/system
NG=$R/etc/nginx
WEBROOT=$BASE/acme
PKG=${1:?package file missing}
ADMIN=${2:-}

say()  { printf '\n\033[1;32m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m !! %s\033[0m\n' "$*"; }
die()  { printf '\n\033[1;31mSTOPPED: %s\033[0m\n' "$*" >&2; exit 1; }
trap 'printf "\n\033[1;31mFailed at line %s. Other projects were not changed.\033[0m\n" "$LINENO" >&2' ERR

[ -n "$R" ] || [ "$(id -u)" = 0 ] || die "please run as root (or with sudo)"
[ -f "$PKG" ] || die "package not found: $PKG"
for c in systemctl curl tar ss sha256sum openssl; do command -v $c >/dev/null || die "'$c' is missing on this server"; done
exec 9>"$R/run/lock/ffil-deploy.lock"
flock -n 9 || die "another FFIL deployment is running"

# ---------------------------------------------------------------- ownership checks: change nothing that is not ours
say "Checking that nothing here belongs to another project"
[ ! -e "$BASE" ] || [ -f "$MARK" ] || die "$BASE already exists and was not made by this script"
if [ ! -f "$MARK" ]; then
  id -u "$APP" >/dev/null 2>&1 && die "a user named '$APP' already exists"
  for u in $APP.service $APP-backup.service $APP-backup.timer; do [ ! -e "$UNITS/$u" ] || die "$UNITS/$u already exists"; done
  systemctl cat "$APP.service" >/dev/null 2>&1 && die "a service named '$APP' already exists"
fi

WEB=none
if command -v nginx >/dev/null; then WEB=nginx
elif [ -z "$(ss -ltnH '( sport = :80 or sport = :443 )')" ] && command -v apt-get >/dev/null; then WEB=install; fi

if [ -d "$NG/sites-enabled" ] && [ -d "$NG/sites-available" ]; then SITE=$NG/sites-available/zz-$DOMAIN.conf; LINK=$NG/sites-enabled/zz-$DOMAIN.conf
else SITE=$NG/conf.d/zz-$DOMAIN.conf; LINK=; fi
if [ $WEB = nginx ]; then
  nginx -t >/dev/null 2>&1 || die "nginx already has a configuration error from another site. Run 'nginx -t', fix it, then try again."
  OTHER=$(grep -rlE "server_name[^;]*[[:space:]]$DOMAIN([[:space:];]|$)" "$NG" 2>/dev/null | grep -vE "/zz-$DOMAIN\.conf(\.old)?$" || true)
  [ -z "$OTHER" ] || die "$DOMAIN is already used in: $OTHER"
fi

# ---------------------------------------------------------------- private Node (the server's own Node is not touched)
NODE=$BASE/node-$NODE_VERSION/bin/node
NPM=$BASE/node-$NODE_VERSION/lib/node_modules/npm/bin/npm-cli.js
mkdir -p "$BASE/releases" "$WEBROOT"
touch "$MARK"
if [ ! -x "$NODE" ]; then
  say "Installing a private copy of Node $NODE_VERSION"
  case $(uname -m) in x86_64) A=x64 SHA=$NODE_SHA_x64 ;; aarch64) A=arm64 SHA=$NODE_SHA_arm64 ;; *) die "unsupported processor $(uname -m)" ;; esac
  T=$(mktemp -d)
  curl -fsSL --retry 3 -o "$T/node.tar.xz" "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-linux-$A.tar.xz"
  echo "$SHA  $T/node.tar.xz" | sha256sum -c --quiet - || die "the Node download does not match its checksum"
  mkdir -p "$T/x" && tar -xJf "$T/node.tar.xz" -C "$T/x" --strip-components=1
  rm -rf "$BASE/node-$NODE_VERSION" && mv "$T/x" "$BASE/node-$NODE_VERSION"
  rm -rf "$T"
fi
id -u "$APP" >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin "$APP"
install -d -m 750 -o "$APP" -g "$APP" "$BASE/data"

# ---------------------------------------------------------------- free port
listening() { ss -ltnH | awk '{print $4}' | sed 's/.*://' | sort -un; }
reserved() {  # ports other projects mention, even if they are stopped right now
  { grep -rhoE '(127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1?\]):[0-9]{2,5}' "$NG" "$R/etc/apache2" "$R/etc/httpd" "$R/etc/caddy" "$UNITS" --exclude="zz-$DOMAIN.conf*" --exclude="$APP*" 2>/dev/null | grep -oE '[0-9]+$'
    grep -rhoE '(^|[^A-Z])PORT["'"'"' ]*[=:][ "'"'"']*[0-9]{2,5}' "$UNITS" --exclude="$APP*" 2>/dev/null | grep -oE '[0-9]+$'
    if command -v docker >/dev/null; then docker ps -aq 2>/dev/null | xargs -r docker inspect -f '{{json .HostConfig.PortBindings}}' 2>/dev/null | grep -oE '"HostPort":"[0-9]+"' | grep -oE '[0-9]+'; fi
  } | sort -un || true
}
pick_port() {
  local used p; used=" $(listening | tr '\n' ' ') $(reserved | tr '\n' ' ') "
  for ((p = PORT_FROM; p <= PORT_TO; p++)); do [[ $used == *" $p "* ]] || { echo "$p"; return; }; done
  return 1
}
main_pid() { systemctl show -p MainPID --value "$APP.service" 2>/dev/null || echo 0; }
owner_is_us() { local pid; pid=$(main_pid); [ "${pid:-0}" != 0 ] && ss -ltnpH "sport = :$1" | grep -q "pid=$pid,"; }

ENVF=$BASE/.env
PORT=
[ ! -f "$ENVF" ] || PORT=$(sed -n 's/^PORT=//p' "$ENVF" | head -1)
if [ -n "$PORT" ] && listening | grep -qx "$PORT" && ! owner_is_us "$PORT"; then warn "port $PORT is now used by another program; choosing a new one"; PORT=; fi
[ -n "$PORT" ] || PORT=$(pick_port) || die "no free port between $PORT_FROM and $PORT_TO"
say "Using port $PORT (reachable only from this server)"

if [ ! -f "$ENVF" ]; then
  cat > "$ENVF" <<EOF
# FFIL settings. After editing: systemctl restart $APP
PORT=$PORT
HOST=127.0.0.1
SITE_URL=https://$DOMAIN
NODE_ENV=production
DATA_DIR=$BASE/data
WEB_DIR=$BASE/current/web
TRUST_PROXY=1
# Outgoing email. Until SMTP_HOST is filled in, no alerts, replies or password emails are sent.
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM="FFIL Website <no-reply@$DOMAIN>"
EOF
else
  cp -p "$ENVF" "$ENVF.old"
  sed -i "s/^PORT=.*/PORT=$PORT/" "$ENVF"
fi
chown "root:$APP" "$ENVF" && chmod 640 "$ENVF"

# ---------------------------------------------------------------- new release
REL=$BASE/releases/$(date +%Y%m%d-%H%M%S)
PREV=$(readlink "$BASE/current" 2>/dev/null || true)
say "Installing release $(basename "$REL")"
mkdir -p "$REL"
tar -xzf "$PKG" -C "$REL" --no-same-owner
[ -f "$REL/backend/src/server.ts" ] && [ -f "$REL/web/index.html" ] || die "the package is incomplete"
(cd "$REL/backend" && PATH="$(dirname "$NODE"):$PATH" npm_config_cache="$BASE/.npm" "$NODE" "$NPM" ci --omit=dev --no-audit --no-fund --ignore-scripts --loglevel=error)

as_app() { (cd "${CODE:-$REL}/backend" && runuser -u "$APP" -- "$NODE" --env-file="$ENVF" src/cli.ts "$@"); }
if [ -f "$BASE/data/ffil.db" ]; then
  say "Backing up the current data"
  # With the running release's code, so the copy is from before any database upgrade.
  if [ -n "$PREV" ] && [ -d "$PREV/backend" ]; then CODE=$PREV as_app backup; else as_app backup; fi
fi

# ---------------------------------------------------------------- service
cat > "$UNITS/$APP.service" <<EOF
[Unit]
Description=FFIL website ($DOMAIN)
After=network-online.target
Wants=network-online.target

[Service]
User=$APP
Group=$APP
WorkingDirectory=$BASE/current/backend
ExecStart=$NODE --env-file=$ENVF src/server.ts
Restart=always
RestartSec=3
MemoryMax=512M
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ReadWritePaths=$BASE/data

[Install]
WantedBy=multi-user.target
EOF
cat > "$UNITS/$APP-backup.service" <<EOF
[Unit]
Description=FFIL daily backup

[Service]
Type=oneshot
User=$APP
Group=$APP
WorkingDirectory=$BASE/current/backend
ExecStart=$NODE --env-file=$ENVF src/cli.ts backup
ExecStartPost=/bin/sh -c 'ls -1d $BASE/data/backups/*/ | head -n -14 | xargs -r rm -rf --'
EOF
cat > "$UNITS/$APP-backup.timer" <<EOF
[Unit]
Description=FFIL daily backup

[Timer]
OnCalendar=*-*-* 03:20:00
RandomizedDelaySec=20m
Persistent=true

[Install]
WantedBy=timers.target
EOF

switch_to() { ln -sfn "$1" "$BASE/current.new" && mv -Tf "$BASE/current.new" "$BASE/current"; }
healthy() {
  local i
  for i in $(seq 1 30); do
    if curl -fsS -m 3 "http://127.0.0.1:$PORT/api/health" 2>/dev/null | grep -q '"ok":true' && owner_is_us "$PORT"; then return 0; fi
    sleep 1
  done
  return 1
}
say "Starting"
switch_to "$REL"
systemctl daemon-reload
systemctl enable "$APP.service" "$APP-backup.timer" >/dev/null 2>&1
systemctl restart "$APP.service" || true   # judged by the health check, so a failure still rolls back
if ! healthy; then
  journalctl -u "$APP" -n 25 --no-pager 2>/dev/null || true
  if [ -n "$PREV" ] && [ -d "$PREV" ]; then
    warn "the new release did not start; putting the previous one back"
    [ ! -f "$ENVF.old" ] || cp -p "$ENVF.old" "$ENVF"
    switch_to "$PREV"
    systemctl restart "$APP.service" || true
    if healthy; then warn "the previous release is running again"; else warn "the previous release did not start either"; fi
  else
    systemctl disable --now "$APP.service" >/dev/null 2>&1 || true
  fi
  rm -rf "$REL"
  die "FFIL did not start. The log is above."
fi
systemctl start "$APP-backup.timer"
ls -1d "$BASE"/releases/*/ | head -n -3 | xargs -r rm -rf --

# ---------------------------------------------------------------- nginx: one file, reload only
CF="173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22 2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32"
LE=$R/etc/letsencrypt/live/$DOMAIN
SELF=$BASE/tls
# Addresses that other sites listen on explicitly (0.0.0.0 is the same as none).
fixed_listens() {
  nginx -T 2>/dev/null | grep -vE '^[[:space:]]*#' | grep -oE '(^|[;{[:space:]])listen[[:space:]]+[0-9]+(\.[0-9]+){3}:(80|443)\b' | grep -oE '[0-9.]+:(80|443)' | grep -vE '^(127|0)\.' | sort -u || true
}
write_site() {  # $1 certificate, $2 key
  local extra80= extra443= ip real=
  # If other sites listen on a specific address, nginx only looks at sites on that same address.
  for ip in $(fixed_listens); do
    case $ip in *:80) extra80+=$'\n'"    listen $ip;" ;; *:443) extra443+=$'\n'"    listen $ip ssl;" ;; esac
  done
  if nginx -V 2>&1 | grep -q http_realip_module; then
    for ip in $CF; do real+=$'\n'"    set_real_ip_from $ip;"; done
    real+=$'\n'"    real_ip_header CF-Connecting-IP;"
  fi
  # No default_server, http2 or other socket options here: those would also change other sites on the same port.
  cat > "$SITE" <<EOF
# Managed by the FFIL deploy script. Changes are overwritten on the next deployment.
server {
    listen 80;$extra80
    server_name $DOMAIN;
    location ^~ /.well-known/acme-challenge/ { root $WEBROOT; default_type text/plain; }
    location / {
        # Cloudflare may reach us over plain http for an https visitor; do not redirect those in a loop.
        if (\$http_x_forwarded_proto != "https") { return 301 https://$DOMAIN\$request_uri; }
        proxy_pass http://127.0.0.1:$PORT;
        include $BASE/proxy.conf;
    }
}
server {
    listen 443 ssl;$extra443
    server_name $DOMAIN;
    ssl_certificate $1;
    ssl_certificate_key $2;
    location ^~ /.well-known/acme-challenge/ { root $WEBROOT; default_type text/plain; }
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        include $BASE/proxy.conf;
    }
}
EOF
  cat > "$BASE/proxy.conf" <<EOF
    client_max_body_size 85m;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For \$remote_addr;
    proxy_read_timeout 120s;
EOF
  # Real visitor address behind Cloudflare; must sit at server level, so add it to both blocks.
  if [ -n "$real" ]; then
    printf '%s\n' "${real#$'\n'}" > "$BASE/realip.conf"
    sed -i "s|^    server_name $DOMAIN;|&\n    include $BASE/realip.conf;|" "$SITE"
  fi
  [ -z "$LINK" ] || ln -sfn "$SITE" "$LINK"
}
apply_site() {
  local had=0
  [ ! -f "$SITE" ] || { cp -p "$SITE" "$SITE.old"; had=1; }
  write_site "$1" "$2"
  if ! nginx -t 2>"$BASE/nginx-test.log"; then
    cat "$BASE/nginx-test.log"
    if [ $had = 1 ]; then mv "$SITE.old" "$SITE"; else rm -f "$SITE" ${LINK:+"$LINK"}; fi
    die "nginx rejected the new site file, so it was taken out again. Nothing was reloaded."
  fi
  rm -f "$SITE.old"
  systemctl reload nginx
}
if [ $WEB = install ]; then
  say "No web server here and ports 80/443 are free: installing nginx and certbot"
  DEBIAN_FRONTEND=noninteractive apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx certbot >/dev/null
  WEB=nginx
  if [ -d "$NG/sites-enabled" ]; then SITE=$NG/sites-available/zz-$DOMAIN.conf; LINK=$NG/sites-enabled/zz-$DOMAIN.conf; fi
fi
TLS=none
if [ $WEB = nginx ]; then
  say "Connecting $DOMAIN in nginx"
  mkdir -p "$WEBROOT/.well-known/acme-challenge" "$SELF"
  if [ -s "$SELF/origin.pem" ] && [ -s "$SELF/origin.key" ]; then   # a Cloudflare Origin certificate you put there
    chmod 600 "$SELF/origin.key"
    apply_site "$SELF/origin.pem" "$SELF/origin.key"; TLS=origin
  elif [ -s "$LE/fullchain.pem" ]; then
    apply_site "$LE/fullchain.pem" "$LE/privkey.pem"; TLS=letsencrypt
  else
    [ -s "$SELF/cert.pem" ] || (umask 077; openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$DOMAIN" -addext "subjectAltName=DNS:$DOMAIN" -keyout "$SELF/key.pem" -out "$SELF/cert.pem" 2>/dev/null)
    apply_site "$SELF/cert.pem" "$SELF/key.pem"; TLS=self
    if command -v certbot >/dev/null; then
      say "Asking Let's Encrypt for a certificate"
      if certbot certonly --webroot -w "$WEBROOT" -d "$DOMAIN" --cert-name "$DOMAIN" -n --agree-tos --register-unsafely-without-email --deploy-hook "systemctl reload nginx" >"$BASE/certbot.log" 2>&1 && [ -s "$LE/fullchain.pem" ]; then
        apply_site "$LE/fullchain.pem" "$LE/privkey.pem"; TLS=letsencrypt
      else warn "no certificate yet (details: $BASE/certbot.log). Usually the DNS record is missing; deploy again after adding it."; fi
    fi
  fi
  for i in 1 2 3 4 5; do
    IP=$(fixed_listens | sed -n 's/:443$//p' | sed -n 1p)
    if curl -fsSk -m 5 --resolve "$DOMAIN:443:${IP:-127.0.0.1}" "https://$DOMAIN/api/health" 2>/dev/null | grep -q '"ok":true'; then OKWEB=1; break; fi
    sleep 1
  done
  [ "${OKWEB:-0}" = 1 ] || warn "the app runs, but nginx did not answer for $DOMAIN. Check: nginx -T | grep -n $DOMAIN"
fi

# ---------------------------------------------------------------- first admin, summary
if [ -n "$ADMIN" ] && ! as_app has-users >/dev/null 2>&1; then
  say "Your admin account (open this link to set a password; it works once, for 72 hours)"
  as_app create-admin "$ADMIN" "${ADMIN%%@*}"
fi
say "FFIL is running on 127.0.0.1:$PORT"
case $TLS in
  letsencrypt) echo "    Certificate: Let's Encrypt (renews by itself)" ;;
  origin) echo "    Certificate: Cloudflare Origin" ;;
  self) warn "Certificate: temporary only, so Cloudflare shows error 526 (your zone uses Full (strict))."
    echo "    Put a Cloudflare Origin certificate in $SELF/origin.pem and $SELF/origin.key, then deploy again (see deploy/README.md)." ;;
  none)
    warn "This server does not use nginx, so the domain was not connected and nothing else was changed."
    echo "    Point your web server for $DOMAIN at http://127.0.0.1:$PORT, with the headers Host and X-Forwarded-For." ;;
esac
echo "    Settings: $ENVF     Data: $BASE/data     Log: journalctl -u $APP -f"
grep -q '^SMTP_HOST=.' "$ENVF" || warn "Email is off. Fill in SMTP_* in $ENVF, then: systemctl restart $APP"
