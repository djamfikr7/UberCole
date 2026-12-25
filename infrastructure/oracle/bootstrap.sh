#!/usr/bin/env bash
# =============================================================================
# UberCole — one-shot server setup for an Oracle Cloud Always Free (arm64) VM
# =============================================================================
# Run ON THE SERVER, as root, from a fresh Ubuntu 24.04 arm64 instance:
#
#   sudo apt-get update && sudo apt-get install -y git
#   sudo git clone <repo> /opt/ubercole      # or scp the folder
#   cd /opt/ubercole && sudo bash infrastructure/oracle/bootstrap.sh
#
# What it does (safe to run twice):
#   1. Installs Docker Engine + compose plugin.
#   2. Adds a 4 GB swap file (the free box has 12 GB; swap rides out builds).
#   3. Opens only 22/80/443 in ufw (Oracle's security list must match).
#   4. Installs the platform service, the 10-minute keep-alive timer and the
#      daily CPU pulse (see docs/integration/15-oracle-oci-free-tier.md §7).
#
# It does NOT create /opt/ubercole/.env — fill that in first, the service
# refuses to start without it.
# =============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/ubercole}"
ENV_FILE="$APP_DIR/.env"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash $0" >&2
  exit 1
fi

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE" >&2
  echo "Copy .env.example to $ENV_FILE and fill in production secrets first." >&2
  exit 1
fi

echo "== architecture =="
uname -m

# ─── 1. Docker ──────────────────────────────────────────────────────────────
if command -v docker >/dev/null 2>&1; then
  echo "Docker already installed: $(docker --version)"
else
  echo "== installing Docker Engine =="
  apt-get update
  apt-get install -y ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

# ─── 2. Swap ────────────────────────────────────────────────────────────────
if swapon --show | grep -q '/swapfile'; then
  echo "Swap already active: $(swapon --show --noheadings --raw | awk '{print $1, $3}')"
else
  echo "== adding 4 GB swap =="
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
  # Prefer RAM; use swap only under pressure or during builds.
  sysctl -w vm.swappiness=10 >/dev/null
  printf 'vm.swappiness=10\n' >/etc/sysctl.d/99-ubercole.conf
fi

# ─── 3. Firewall ────────────────────────────────────────────────────────────
if command -v ufw >/dev/null 2>&1; then
  ufw allow 22/tcp   >/dev/null
  ufw allow 80/tcp   >/dev/null
  ufw allow 443/tcp  >/dev/null
  # WireGuard (infrastructure/docker-compose.vpn.yml). The TLS/443 fallback
  # needs nothing extra: it rides on 443.
  ufw allow 51820/udp >/dev/null
  ufw --force enable >/dev/null
  echo "== ufw =="
  ufw status | sed -n '1,12p'
else
  echo "ufw not installed (skipping); remember Oracle's security list still needs 80/443 open"
fi

# ─── 4. Platform service + timers ───────────────────────────────────────────
echo "== installing services =="
install -m 0755 "$APP_DIR/infrastructure/oracle/stack.sh"     /usr/local/bin/ubercole-stack
install -m 0755 "$APP_DIR/infrastructure/oracle/keepalive.sh" /usr/local/bin/ubercole-keepalive
install -m 0755 "$APP_DIR/infrastructure/oracle/busy.sh"      /usr/local/bin/ubercole-busy
install -m 0644 "$APP_DIR/infrastructure/oracle/ubercole.service"           /etc/systemd/system/
install -m 0644 "$APP_DIR/infrastructure/oracle/ubercole-keepalive.service" /etc/systemd/system/
install -m 0644 "$APP_DIR/infrastructure/oracle/ubercole-keepalive.timer"   /etc/systemd/system/
install -m 0644 "$APP_DIR/infrastructure/oracle/ubercole-busy.service"      /etc/systemd/system/
install -m 0644 "$APP_DIR/infrastructure/oracle/ubercole-busy.timer"        /etc/systemd/system/

systemctl daemon-reload
systemctl enable --now ubercole.service
systemctl enable --now ubercole-keepalive.timer
systemctl enable --now ubercole-busy.timer

echo
echo "== done =="
systemctl --no-pager --lines=0 status ubercole.service || true
systemctl list-timers 'ubercole-*' --no-pager || true
cat <<'EOF'

Next:
  1. Watch the first boot:   docker compose -f /opt/ubercole/infrastructure/docker-compose.prod.yml \
                               -f /opt/ubercole/infrastructure/docker-compose.oci.yml ps
  2. Health:                 curl -fsS http://127.0.0.1:3001/health/ready
  3. Keep-alive log:         tail -f /var/log/ubercole-keepalive.log
  4. Oracle console: open ingress 80/443 in the VCN security list, or the site
     stays invisible even with ufw open.
EOF
