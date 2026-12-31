#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || -z "${1:-}" ]]; then
  echo "Usage: $0 <dest-dir>" >&2
  exit 2
fi

DEST_DIR="$1"
if [[ "$DEST_DIR" == "/" ]]; then
  echo "Refusing to write to /" >&2
  exit 2
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(python3 -c 'import json; print(json.load(open("manifest.json", encoding="utf-8"))["version"])')"

FILES=(
  manifest.json
  background.js
  content.js
  popup.html
  popup.css
  popup.js
  options.html
  options.css
  options.js
  mic-permission.html
  mic-permission.js
  ocr-crop.html
  ocr-crop.css
  ocr-crop.js
  shared/crop_store.js
  shared/i18n.js
  shared/protocol.js
  shared/tabs.js
  _locales/en/messages.json
  _locales/zh_CN/messages.json
  _locales/zh_TW/messages.json
  _locales/ja/messages.json
  _locales/de/messages.json
  _locales/fr/messages.json
  icons/icon16.png
  icons/icon48.png
  icons/icon128.png
)

for f in "${FILES[@]}"; do
  if [[ ! -f "$f" ]]; then
    echo "Missing required file: $f" >&2
    exit 1
  fi
done

rm -rf "$DEST_DIR"
mkdir -p "$DEST_DIR"

for f in "${FILES[@]}"; do
  target_dir="$DEST_DIR/$(dirname "$f")"
  mkdir -p "$target_dir"
  cp -p "$f" "$DEST_DIR/$f"
done

echo "Exported Safari Web Extension resources (v${VERSION}) to: $DEST_DIR"
