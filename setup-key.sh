#!/bin/bash
# Copies the xAI key that FloatNote keeps in the Keychain into .env.local.
# The key is never printed. macOS may ask you to allow access: click "Allow".
cd "$(dirname "$0")"
K=$(security find-generic-password -s local.floatnote -a xai-api-key -w 2>/dev/null)
if [ -z "$K" ]; then echo "No key read from the Keychain."; exit 1; fi
PASS=$(grep '^SITE_PASSCODE=' .env.local 2>/dev/null | cut -d= -f2)
[ -z "$PASS" ] && PASS=$(openssl rand -hex 4)
umask 077
printf 'XAI_API_KEY=%s\nSITE_PASSCODE=%s\n' "$K" "$PASS" > .env.local
echo "Saved XAI_API_KEY and SITE_PASSCODE in .env.local"
