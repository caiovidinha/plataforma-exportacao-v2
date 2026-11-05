# Imagens de produção: `--target api` e `--target web` (ver docker-compose.prod.yml).
FROM node:20-bookworm-slim AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY tools/docs/package.json tools/docs/
RUN npm ci

FROM deps AS build
COPY . .
# a web reescreve /api/* para a API na rede interna (valor lido no build)
ARG API_INTERNAL_URL=http://api:4000
ENV API_INTERNAL_URL=$API_INTERNAL_URL NEXT_TELEMETRY_DISABLED=1
# máquinas pequenas (1 GB + swap): limita o heap do build do Next
ENV NODE_OPTIONS=--max-old-space-size=1024
RUN npm run build -w @amazon-trade/api && npm run build -w @amazon-trade/web
RUN npm prune --omit=dev

# ---------------------------------------------------------------- API
FROM node:20-bookworm-slim AS api
ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=200
WORKDIR /repo/apps/api
COPY --from=build /repo/node_modules /repo/node_modules
COPY --from=build /repo/packages/shared /repo/packages/shared
COPY --from=build /repo/apps/api/package.json ./package.json
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/drizzle ./drizzle
EXPOSE 4000
CMD ["node", "dist/server.js"]

# ---------------------------------------------------------------- WEB
FROM node:20-bookworm-slim AS web
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=200
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
