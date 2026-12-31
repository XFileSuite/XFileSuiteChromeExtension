#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')"
OUT_DIR="dist"
OUT_ZIP="${OUT_DIR}/xfilesuite-helper-v${VERSION}.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT_ZIP"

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

zip -9 -q "$OUT_ZIP" "${FILES[@]}"
echo "Packaged: $OUT_ZIP"
