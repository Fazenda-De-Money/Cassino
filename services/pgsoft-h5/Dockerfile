# syntax=docker/dockerfile:1
# Deploy no CAIS do serviço de jogos H5 (API de sessão/spin + builds originais).
#
# Dois detalhes que o `tsc` não resolve: ele não copia `src/public` (os builds
# H5) nem `src/jsons` (tabelas de spin) para o `dist/` — o Dockerfile copia os
# dois depois do build. E o puppeteer, das dependências, não é usado em
# runtime: o download do Chromium é pulado. O bcrypt não tem prebuild para o
# node 24 e compila de fonte — toolchain só na etapa de build.
FROM docker.io/library/node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
ENV CI=true \
    PUPPETEER_SKIP_DOWNLOAD=1 \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build \
  && cp -r src/public src/jsons dist/ \
  && npm prune --omit=dev

FROM docker.io/library/node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
CMD ["node", "dist/indexprod.js"]