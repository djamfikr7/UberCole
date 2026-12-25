#!/usr/bin/env bash
# =============================================================================
# UberCole — one place that knows how the stack is composed
# =============================================================================
# Used by ubercole.service (boot) and by keepalive.sh (self-healing), so both
# always run the same command line. If the VPN layer was ever started, it is
# included automatically; otherwise the platform runs without it.
#
#   ubercole-stack up -d          # start / reconcile
#   ubercole-stack down           # stop
#   ubercole-stack ps             # status
#   VPN=on ubercole-stack up -d   # force the VPN layer
#   VPN=off ubercole-stack up -d  # never include it
# =============================================================================
set -u

APP_DIR="${APP_DIR:-/opt/ubercole/infrastructure}"
ENV_FILE="${ENV_FILE:-/opt/ubercole/.env}"

FILES="-f docker-compose.prod.yml -f docker-compose.oci.yml"
PROFILE=""

vpn_enabled() {
  case "${VPN:-auto}" in
    on) return 0 ;;
    off) return 1 ;;
  esac
  # auto: follow whatever the last run left on disk, so a restart never
  # silently drops the VPN (and with it your only way into the consoles).
  docker ps -a --format '{{.Names}}' 2>/dev/null | grep -qx 'ubercole-wireguard'
}

if vpn_enabled; then
  FILES="$FILES -f docker-compose.vpn.yml"
  PROFILE="--profile vpn"
fi

cd "$APP_DIR" || exit 1

# Word splitting of $FILES / $PROFILE is intended: they hold several arguments.
# shellcheck disable=SC2086
exec docker compose --env-file "$ENV_FILE" $FILES $PROFILE "$@"
