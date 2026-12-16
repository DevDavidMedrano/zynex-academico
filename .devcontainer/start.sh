#!/usr/bin/env bash
# Se ejecuta al abrir el Codespace: levanta la infraestructura y la app (deja esta terminal abierta).
set -euo pipefail
cd "$(dirname "$0")/.."
bash .devcontainer/env.sh
docker compose up -d --wait
pnpm db:migrate
# Para compartir el enlace sin iniciar sesión en GitHub (si falla, hazlo en la pestaña «Puertos»).
gh codespace ports visibility 5180:public -c "${CODESPACE_NAME:-}" >/dev/null 2>&1 \
  && echo "Puerto 5180 público." || echo "Haz público el puerto 5180 en la pestaña «Puertos» para compartirlo."
echo "ZYNEX: https://${CODESPACE_NAME:-localhost}-5180.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
exec pnpm dev
