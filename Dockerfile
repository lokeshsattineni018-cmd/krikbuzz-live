ARG DEPENDENCIES=full
FROM node:24-bookworm-slim AS base
WORKDIR /app

FROM base AS full
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json .npmrc ./
# Preserve completed downloads even if a large transfer is interrupted.
RUN --mount=type=cache,id=krikbuzz-npm,target=/root/.npm,sharing=locked \
    for attempt in 1 2 3; do \
      npm ci --omit=dev --ignore-scripts --no-fund --no-audit --prefer-offline --maxsockets=4 --fetch-retries=2 --fetch-timeout=600000 && exit 0; \
      if [ "$attempt" = 3 ]; then exit 1; fi; \
      sleep 5; \
    done

# Only the isolated AI_MODE=off check supplies this temporary build context.
FROM base AS cached
COPY package.json ./
COPY runtime-deps/ ./node_modules/

FROM ${DEPENDENCIES} AS runtime
COPY public ./public
COPY src ./src
COPY server ./server
COPY scripts ./scripts
RUN mkdir -p data models && chown node:node data models
USER node
ENV PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=4s --start-period=30s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server/index.mjs"]
