#!/usr/bin/env bash
set -euo pipefail
umask 077

usage() {
  echo "Usage: encrypted-backup.sh backup /absolute/file.tar.gpg | restore /absolute/file.tar.gpg /absolute/new-directory" >&2
  exit 2
}

mode=${1:-}
archive=${2:-}
[[ "$archive" = /* && "${SEZAR_BACKUP_STAGE_DIR:-}" = /* ]] || usage
case "$mode" in
  backup) [[ $# = 2 && ! -e "$archive" && "${SEZAR_BACKUP_RECIPIENT:-}" =~ ^([A-Fa-f0-9]{40}|[A-Fa-f0-9]{64})$ ]] || usage ;;
  restore) [[ $# = 3 && "$3" = /* && ! -e "$3" ]] || usage ;;
  *) usage ;;
esac

here=$(cd -- "$(dirname -- "$0")" && pwd)
stage=$(mktemp -d -- "${SEZAR_BACKUP_STAGE_DIR%/}/sezar-backup.XXXXXXXX")
partial=
cleanup() {
  if [[ -n "$partial" ]]; then rm -f -- "$partial"; fi
  rm -rf -- "$stage"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ "$mode" = backup ]]; then
  "${SEZAR_BACKUP_NODE:-node}" "$here/commercial-backup.mjs" backup "$stage/pair"
  partial=$(mktemp -- "${archive}.partial.XXXXXXXX")
  tar -C "$stage/pair" -cf - accounts.sqlite decision-cycle.sqlite manifest.json |
    gpg --batch --yes --trust-model always --recipient "$SEZAR_BACKUP_RECIPIENT" --encrypt --output "$partial"
  [[ -s "$partial" ]]
  ln -- "$partial" "$archive"
  echo "Encrypted paired backup saved."
else
  # Complete authenticated decryption before extracting. Only the expected names
  # are read, as byte streams into files we create ourselves.
  gpg --decrypt --output "$stage/pair.tar" "$archive"
  mkdir -- "$stage/pair"
  for file in accounts.sqlite decision-cycle.sqlite manifest.json; do
    tar -xOf "$stage/pair.tar" -- "$file" >"$stage/pair/$file"
  done
  "${SEZAR_BACKUP_NODE:-node}" "$here/commercial-backup.mjs" restore "$stage/pair" "$3"
fi
