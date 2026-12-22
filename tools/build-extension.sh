#!/usr/bin/env bash
# Packs extension/ into public/lexicon-extension.zip. Fixed timestamps, modes and
# order, so the same files give the same zip.
set -euo pipefail
export TZ=UTC LC_ALL=C
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/public/lexicon-extension.zip"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cp -R "$root/extension" "$tmp/lexicon-extension"
cd "$tmp"
find lexicon-extension -name '.*' -type f -delete
find lexicon-extension -type d -exec chmod 755 {} +
find lexicon-extension -type f -exec chmod 644 {} +
find lexicon-extension -exec touch -t 202601010000 {} +
find lexicon-extension -type f | sort | zip -X -q "$tmp/out.zip" -@
mv "$tmp/out.zip" "$out"
chmod 644 "$out"
echo "Wrote $out ($(wc -c < "$out") bytes)"
