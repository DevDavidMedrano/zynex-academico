#!/usr/bin/env bash
# Crea .env a partir de .env.example con la dirección pública del Codespace y un secreto de sesión propio.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && exit 0
if [ -n "${CODESPACE_NAME:-}" ]; then
  ORIGIN="https://${CODESPACE_NAME}-5180.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
else
  ORIGIN="http://localhost:5180"
fi
SECRET="$(openssl rand -hex 32)"
sed -e "s#^WEB_ORIGIN=.*#WEB_ORIGIN=${ORIGIN}#" \
    -e "s#^BETTER_AUTH_URL=.*#BETTER_AUTH_URL=${ORIGIN}#" \
    -e "s#^BETTER_AUTH_SECRET=.*#BETTER_AUTH_SECRET=${SECRET}#" \
    -e "s#^S3_PUBLIC_URL=.*#S3_PUBLIC_URL=/s3#" \
    .env.example > .env
echo "Se creó .env para ${ORIGIN}"
