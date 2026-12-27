# UberCole Dispatcher Web (Next.js 15) — multi-stage production image (S-02)
#
# Port unified to 3010 everywhere (next start -p 3010, compose, Caddy).
#
# Build from the REPO ROOT (monorepo context):
#   docker build -f apps/dispatcher-web/Dockerfile \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.ubercole.com \
#     --build-arg NEXT_PUBLIC_SOCKET_URL=https://realtime.ubercole.com \
#     -t ubercole/dispatcher-web:<tag> .
#
# NEXT_PUBLIC_* values are baked into the browser bundle at BUILD time.

FROM node:22-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_OUTPUT=standalone
ARG NEXT_PUBLIC_API_URL=""
ARG NEXT_PUBLIC_SOCKET_URL=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SOCKET_URL=$NEXT_PUBLIC_SOCKET_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build -w @ubercole/dispatcher-web

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3010
ENV HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# Standalone output for a monorepo: server.js lands at
# apps/dispatcher-web/server.js with traced node_modules at the image root.
COPY --from=builder --chown=nextjs:nodejs /app/apps/dispatcher-web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/dispatcher-web/.next/static ./apps/dispatcher-web/.next/static

USER nextjs
EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3010/ || exit 1

CMD ["node", "apps/dispatcher-web/server.js"]
