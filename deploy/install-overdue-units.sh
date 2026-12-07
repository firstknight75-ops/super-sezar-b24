#!/bin/sh
# Install the scheduled overdue sweep for this host.
#
# systemd expands variables only in Exec* lines; User=, Group= and
# WorkingDirectory= take literal values, so this script reads one config file
# and writes the values into the unit. The same config is copied to
# /etc/systemd/system/sezar-overdue.env (mode 0600) because it holds the token.
#
# Usage: sudo deploy/install-overdue-units.sh [config]
#   config defaults to deploy/sezar-overdue.env
#   DESTDIR=/some/directory stages the rendered units there for inspection.
set -eu

here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
config=${1:-"$here/sezar-overdue.env"}
template="$here/sezar-overdue.service.in"
timer="$here/sezar-overdue.timer"
target="${DESTDIR:-}/etc/systemd/system"

fail() { echo "$0: $*" >&2; exit 1; }

[ -f "$template" ] && [ -f "$timer" ] ||
  fail "deploy/sezar-overdue.service.in and deploy/sezar-overdue.timer must sit next to this script"
[ -f "$config" ] ||
  fail "no $config; copy deploy/sezar-overdue.env.example to deploy/sezar-overdue.env and edit it"

# shellcheck disable=SC1090
. "$config"

for name in SEZAR_OVERDUE_USER SEZAR_OVERDUE_GROUP SEZAR_OVERDUE_APP_DIR \
  SEZAR_OVERDUE_NODE SEZAR_OVERDUE_URL SEZAR_OVERDUE_TOKEN SEZAR_OVERDUE_STATUS; do
  eval "value=\${$name:-}"
  [ -n "$value" ] || fail "$name is empty in $config"
  case $value in
    -*) fail "$name must not start with a dash" ;;
    *[!A-Za-z0-9_./:@+=-]*) fail "$name contains characters an environment file cannot take: $value" ;;
  esac
done

case $SEZAR_OVERDUE_URL in
  http://*|https://*) ;;
  *) fail "SEZAR_OVERDUE_URL must be an http(s) URL: $SEZAR_OVERDUE_URL" ;;
esac
case $SEZAR_OVERDUE_TOKEN in
  replace-with-*) fail "set SEZAR_OVERDUE_TOKEN in $config (for example: openssl rand -hex 32)" ;;
esac
case $SEZAR_OVERDUE_APP_DIR in /*) ;; *) fail "SEZAR_OVERDUE_APP_DIR must be absolute" ;; esac
case $SEZAR_OVERDUE_NODE in /*) ;; *) fail "SEZAR_OVERDUE_NODE must be absolute" ;; esac

mkdir -p "$target"
cp "$config" "$target/sezar-overdue.env"
chmod 0600 "$target/sezar-overdue.env"

env_file="$target/sezar-overdue.env"
sed \
  -e "s|@USER@|$SEZAR_OVERDUE_USER|g" \
  -e "s|@GROUP@|$SEZAR_OVERDUE_GROUP|g" \
  -e "s|@APP_DIR@|$SEZAR_OVERDUE_APP_DIR|g" \
  -e "s|@NODE@|$SEZAR_OVERDUE_NODE|g" \
  -e "s|@ENV@|$env_file|g" \
  "$template" >"$target/sezar-overdue.service.tmp" ||
  fail "could not render $template"

if grep -q '@[A-Z_]*@' "$target/sezar-overdue.service.tmp"; then
  rm -f "$target/sezar-overdue.service.tmp"
  fail "a placeholder in $template has no value in $config"
fi

mv "$target/sezar-overdue.service.tmp" "$target/sezar-overdue.service"
cp "$timer" "$target/sezar-overdue.timer"
chmod 0644 "$target/sezar-overdue.service" "$target/sezar-overdue.timer"

echo "Wrote $target/sezar-overdue.service and $target/sezar-overdue.timer for user $SEZAR_OVERDUE_USER"
if [ -n "${DESTDIR:-}" ]; then
  echo "Staged under $DESTDIR; nothing was installed into /etc/systemd/system."
else
  echo "Next: systemctl daemon-reload && systemctl enable --now sezar-overdue.timer"
  echo "Then: systemctl start sezar-overdue.service && node scripts/overdue-sweep.mjs --status"
  echo "Monitor: systemctl list-timers sezar-overdue.timer; journalctl -u sezar-overdue.service -n 20"
fi
