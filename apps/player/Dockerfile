# Multi-stage hermético para @core-zero/player + 6 jogos open-source (CAIS Auto Deploy)
FROM docker.io/library/node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS games-builder
WORKDIR /games-build

ENV NODE_ENV=development \
    CI=true \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@10.5.0 --no-audit --no-fund

COPY scripts/build-arcade-games.mjs scripts/build-arcade-games.mjs
COPY scripts/arcade-themes scripts/arcade-themes

RUN node scripts/build-arcade-games.mjs --out /games-out \
  && rm -rf /tmp/arcade-build-work /root/.local/share/pnpm /root/.npm

FROM docker.io/library/node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN NODE_ENV=development npm ci --include=dev --no-audit --no-fund

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# O CSP do player é gravado no build (routes-manifest): o `frame-src` derivado
# de `PG_SOFT_H5_URL` só acerta com a variável presente aqui — o cais entrega a
# build_env via secret id=env (mesmo padrão do Dockerfile gerado).
ARG CAIS_DEPLOY
RUN --mount=type=secret,id=env \
    if [ -f /run/secrets/env ]; then while IFS= read -r l || [ -n "$l" ]; do case "$l" in *=*) export "$l";; esac; done < /run/secrets/env; fi; \
    npm run build && npm prune --omit=dev

FROM docker.io/library/node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

COPY --from=build --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=build --chown=node:node /app/vendor ./vendor
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/src/lib/server/stake-rgs-pools ./src/lib/server/stake-rgs-pools
COPY --from=games-builder --chown=node:node /games-out ./public/arcade

USER node
EXPOSE 3000
STOPSIGNAL SIGTERM

HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["sh", "-c", "exec ./node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3000}"]
