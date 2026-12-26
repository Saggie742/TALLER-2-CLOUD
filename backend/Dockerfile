# Compila el backend y prepara sus dependencias de ejecución.
FROM node:24.24.0-bookworm-slim AS build

WORKDIR /app/backend

COPY package.json package-lock.json ./
RUN npm ci

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src

RUN npm run build
RUN npm prune --omit=dev

# API y worker comparten esta imagen final.
FROM node:24.24.0-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app/backend

COPY --from=build --chown=node:node /app/backend/package.json /app/backend/package-lock.json ./
COPY --from=build --chown=node:node /app/backend/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/dist ./dist

RUN mkdir -p /app/storage/incoming /app/storage/objects \
    && chown -R node:node /app/storage

USER node
EXPOSE 3000

CMD ["node", "dist/main.js"]