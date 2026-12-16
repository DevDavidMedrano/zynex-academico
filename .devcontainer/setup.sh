#!/usr/bin/env bash
# Se ejecuta una sola vez al crear el Codespace: dependencias, infraestructura, migraciones y datos ficticios.
set -euo pipefail
cd "$(dirname "$0")/.."
bash .devcontainer/env.sh
npm install -g pnpm@12.29.0
pnpm install --frozen-lockfile
docker compose up -d --wait
pnpm db:migrate
pnpm db:seed
