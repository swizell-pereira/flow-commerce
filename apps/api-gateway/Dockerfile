# syntax=docker/dockerfile:1
# docker build -f apps/api-gateway/Dockerfile .

ARG SERVICE_DIR=apps/api-gateway
ARG PORT=3080

FROM node:22-bookworm-slim AS packages
WORKDIR /repo
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY packages/shared-types ./packages/shared-types
COPY packages/shared-config ./packages/shared-config
COPY packages/shared-events ./packages/shared-events
COPY packages/shared-auth ./packages/shared-auth
COPY packages/shared-utils ./packages/shared-utils
RUN npm install --prefix packages/shared-types && npm run build --prefix packages/shared-types && \
    npm install --prefix packages/shared-config && npm run build --prefix packages/shared-config && \
    npm install --prefix packages/shared-events && npm run build --prefix packages/shared-events && \
    npm install --prefix packages/shared-auth && npm run build --prefix packages/shared-auth && \
    npm install --prefix packages/shared-utils && npm run build --prefix packages/shared-utils && \
    find packages -type d -path '*/node_modules/@nestjs' -prune -exec rm -rf {} + && \
    find packages -type d -path '*/node_modules/class-transformer' -prune -exec rm -rf {} + && \
    find packages -type d -path '*/node_modules/class-validator' -prune -exec rm -rf {} + && \
    find packages -type d -path '*/node_modules/passport' -prune -exec rm -rf {} + && \
    find packages -type d -path '*/node_modules/passport-jwt' -prune -exec rm -rf {} + && \
    find packages -type d -path '*/node_modules/rxjs' -prune -exec rm -rf {} + && \
    find packages -type d -path '*/node_modules/reflect-metadata' -prune -exec rm -rf {} +

FROM node:22-bookworm-slim AS deps
WORKDIR /repo
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=packages /repo/packages ./packages
ARG SERVICE_DIR
COPY ${SERVICE_DIR}/package.json ${SERVICE_DIR}/package-lock.json ./apps/svc/
WORKDIR /repo/apps/svc
RUN npm ci --install-links

FROM node:22-bookworm-slim AS build
WORKDIR /repo
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=deps /repo/packages ./packages
COPY --from=deps /repo/apps/svc/node_modules ./apps/svc/node_modules
ARG SERVICE_DIR
COPY ${SERVICE_DIR} ./apps/svc
WORKDIR /repo/apps/svc
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS production
ARG PORT=3080
ENV PORT=3080
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nestjs
COPY --from=build --chown=nestjs:nodejs /repo/apps/svc/dist ./dist
COPY --from=build --chown=nestjs:nodejs /repo/apps/svc/node_modules ./node_modules
COPY --from=build --chown=nestjs:nodejs /repo/apps/svc/package.json ./package.json
COPY --from=build --chown=nestjs:nodejs /repo/packages /packages
USER nestjs
EXPOSE ${PORT}
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:${PORT}/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
