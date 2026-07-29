# UberCole Backend — Multi-stage production Dockerfile
# Builds within the npm-workspaces monorepo context.
# Stage 1: Install deps, generate Prisma, compile TypeScript
# Stage 2: Slim runtime with production deps only
#
# Build from repo root:
#   docker build -f apps/backend/Dockerfile -t ubercole/backend:<tag> .

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

# ── Stage 1: builder ─────────────────────────────────────
FROM base AS builder

# Copy workspace root manifests + lockfile for npm ci
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json

# Install all deps (monorepo workspace)
RUN npm ci --no-audit --no-fund

# Copy source
COPY apps/backend/tsconfig.json ./apps/backend/tsconfig.json
COPY apps/backend/prisma ./apps/backend/prisma
COPY apps/backend/src ./apps/backend/src

# Generate Prisma client + compile
WORKDIR /app/apps/backend
RUN npx prisma generate
RUN npm run build

# ── Stage 2: runner ──────────────────────────────────────
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

# Copy production artifacts
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --from=builder /app/apps/backend/prisma ./apps/backend/prisma
COPY --from=builder /app/apps/backend/node_modules/.prisma ./apps/backend/node_modules/.prisma
COPY --from=builder /app/apps/backend/node_modules/@prisma ./apps/backend/node_modules/@prisma

WORKDIR /app/apps/backend

# Run as non-root
USER node

EXPOSE 3001 3002

# Health check (readiness endpoint)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health/live || exit 1

# Apply migrations then start (ensures schema is up-to-date on boot)
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
