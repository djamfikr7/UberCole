# UberCole Backend — Multi-stage production Dockerfile
# Stage 1: Build with devDeps, generate Prisma, compile TypeScript
# Stage 2: Slim runtime with prodDeps + Prisma Client only

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# ── Stage 1: builder ─────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY package.json package-lock.json* tsconfig.json ./
COPY apps/backend ./apps/backend
COPY packages ./packages

WORKDIR /app/apps/backend
RUN npm ci --no-audit --no-fund

RUN npx prisma generate

RUN npm run build

# ── Stage 2: runner ──────────────────────────────────────
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --from=builder /app/apps/backend/prisma ./apps/backend/prisma
COPY --from=builder /app/apps/backend/node_modules/.prisma ./apps/backend/node_modules/.prisma

WORKDIR /app/apps/backend
USER node
EXPOSE 3001 3002

CMD ["node", "dist/index.js"]
