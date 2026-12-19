# TraceGH local release images (API and web). Build from the repository root:
#   docker compose -f infrastructure/docker/docker-compose.yml --env-file infrastructure/docker/.env --profile app build
# Local POC images: they keep the full workspace (including the Prisma CLI for migrations),
# so they are larger than a tuned production image.

FROM node:24.24.0-alpine3.25 AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
# The web app's /api/v1 and /socket.io proxy targets are fixed when Next builds.
ARG API_ORIGIN=http://api:4000
ARG NEXT_PUBLIC_MAP_STYLE_URL_DARK=
ARG NEXT_PUBLIC_MAP_STYLE_URL_LIGHT=
ENV API_ORIGIN=${API_ORIGIN} \
    NEXT_PUBLIC_MAP_STYLE_URL_DARK=${NEXT_PUBLIC_MAP_STYLE_URL_DARK} \
    NEXT_PUBLIC_MAP_STYLE_URL_LIGHT=${NEXT_PUBLIC_MAP_STYLE_URL_LIGHT}
RUN pnpm build:packages \
 && pnpm --filter @tracegh/api run build \
 && pnpm --filter @tracegh/web run build

FROM node:24.24.0-alpine3.25 AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY --from=build --chown=node:node /app /app
USER node

FROM runtime AS api
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "--enable-source-maps", "dist/main.js"]

FROM runtime AS web
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
