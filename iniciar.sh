#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname "${BASH_SOURCE[0]}")"
trap 'printf "\nEl arranque se detuvo. Revisa el mensaje anterior.\n" >&2' ERR

if ! command -v docker >/dev/null 2>&1; then
  printf 'Instala Docker Desktop o Docker Engine con Compose v2.\n' >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  printf 'Se necesita Docker Compose v2.\n' >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  printf 'Iniciando Docker...\n'
  if [[ "$(uname -s)" == 'Darwin' ]]; then
    open -a Docker
  elif ! docker desktop start --detach >/dev/null 2>&1; then
    printf 'Inicia Docker y vuelve a ejecutar este archivo.\n' >&2
    exit 1
  fi

  ready=false
  for ((attempt=0; attempt<90; attempt++)); do
    if docker info >/dev/null 2>&1; then ready=true; break; fi
    sleep 2
  done

  if [[ "$ready" != true ]]; then
    printf 'Docker no estuvo disponible a tiempo.\n' >&2
    exit 1
  fi
fi

# El backend usa el mismo usuario que el almacenamiento del equipo anfitrion.
export CLONDRIVE_UID="$(id -u)"
export CLONDRIVE_GID="$(id -g)"

printf 'Preparando el entorno local...\n'
docker run --rm --user "$CLONDRIVE_UID:$CLONDRIVE_GID" \
  -v "$PWD:/workspace" -w /workspace \
  node:24.24.0-bookworm-slim node scripts/preparar-entorno.cjs
docker compose config --quiet

printf 'Construyendo las imagenes. La primera ejecucion puede tardar varios minutos...\n'
docker compose build api frontend
printf 'Levantando los cinco servicios...\n'
if ! docker compose up -d --wait --wait-timeout 240; then
  docker compose ps
  docker compose logs --tail 40 api worker frontend
  exit 1
fi

printf '\nCLONDRIVE esta listo en http://localhost:8080\n'
if [[ "$(uname -s)" == 'Darwin' ]]; then
  open 'http://localhost:8080' || true
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open 'http://localhost:8080' >/dev/null 2>&1 || true
fi