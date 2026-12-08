#!/bin/sh
# Install the scheduled backup units for this host.
#
# systemd expands environment variables only in Exec* command lines; User=,
# Group=, WorkingDirectory= and ConditionPathExists= take literal values. The
# account and the three directories therefore cannot come from an
# EnvironmentFile=, and this script writes them into the unit once instead.
#
# Usage: sudo deploy/install-backup-units.sh [config]
#   config defaults to deploy/sezar-backup.env
#   DESTDIR=/some/directory stages the rendered units there for inspection.
set -eu

here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
config=${1:-"$here/sezar-backup.env"}
template="$here/sezar-backup.service.in"
timer="$here/sezar-backup.timer"
target="${DESTDIR:-}/etc/systemd/system"

fail() { echo "$0: $*" >&2; exit 1; }

[ -f "$template" ] && [ -f "$timer" ] ||
  fail "deploy/sezar-backup.service.in and deploy/sezar-backup.timer must sit next to this script"
[ -f "$config" ] ||
  fail "no $config; copy deploy/sezar-backup.env.example to deploy/sezar-backup.env and edit it"

# shellcheck disable=SC1090
. "$config"

for name in SEZAR_BACKUP_USER SEZAR_BACKUP_GROUP SEZAR_BACKUP_APP_DIR \
  SEZAR_BACKUP_DATA_DIR SEZAR_BACKUP_DIR SEZAR_BACKUP_NODE SEZAR_BACKUP_STAGE_DIR SEZAR_BACKUP_RECIPIENT; do
  eval "value=\${$name:-}"
  [ -n "$value" ] || fail "$name is empty in $config"
  case $value in
    -*) fail "$name must not start with a dash: $value" ;;
    *[!A-Za-z0-9_./:@+-]*) fail "$name contains characters a unit file cannot take unquoted: $value" ;;
  esac
done

for name in SEZAR_BACKUP_APP_DIR SEZAR_BACKUP_DATA_DIR SEZAR_BACKUP_DIR SEZAR_BACKUP_NODE SEZAR_BACKUP_STAGE_DIR; do
  eval "value=\$$name"
  case $value in
    /*) ;;
    *) fail "$name must be an absolute path: $value" ;;
  esac
done

if ! printf '%s\n' "$SEZAR_BACKUP_RECIPIENT" | grep -Eq '^([A-Fa-f0-9]{40}|[A-Fa-f0-9]{64})$'; then
  fail "SEZAR_BACKUP_RECIPIENT must be a verified OpenPGP fingerprint"
fi
mkdir -p "$target"

sed \
  -e "s|@USER@|$SEZAR_BACKUP_USER|g" \
  -e "s|@GROUP@|$SEZAR_BACKUP_GROUP|g" \
  -e "s|@APP_DIR@|$SEZAR_BACKUP_APP_DIR|g" \
  -e "s|@DATA_DIR@|$SEZAR_BACKUP_DATA_DIR|g" \
  -e "s|@BACKUP_DIR@|$SEZAR_BACKUP_DIR|g" \
  -e "s|@NODE@|$SEZAR_BACKUP_NODE|g" \
  -e "s|@STAGE@|$SEZAR_BACKUP_STAGE_DIR|g" \
  -e "s|@RECIPIENT@|$SEZAR_BACKUP_RECIPIENT|g" \
  "$template" >"$target/sezar-backup.service.tmp" ||
  fail "could not render $template"

if grep -q '@[A-Z_]*@' "$target/sezar-backup.service.tmp"; then
  rm -f "$target/sezar-backup.service.tmp"
  fail "a placeholder in $template has no value in $config"
fi

mv "$target/sezar-backup.service.tmp" "$target/sezar-backup.service"
cp "$timer" "$target/sezar-backup.timer"
chmod 0644 "$target/sezar-backup.service" "$target/sezar-backup.timer"

echo "Wrote $target/sezar-backup.service and $target/sezar-backup.timer for user $SEZAR_BACKUP_USER"
if [ -n "${DESTDIR:-}" ]; then
  echo "Staged under $DESTDIR; nothing was installed into /etc/systemd/system."
else
  echo "Next: systemctl daemon-reload && systemctl enable --now sezar-backup.timer"
  echo "Then: systemctl start sezar-backup.service and check the newest encrypted archive under $SEZAR_BACKUP_DIR"
fi
