# Single-container production image for PaaS free tier (Render / Koyeb).
# Runs `@silapor/web` with the inline outbox worker enabled (`ENABLE_INLINE_WORKER=true`).
FROM node:24-slim

WORKDIR /app

# Match the pinned pnpm version in package.json / .moon/toolchains.yml.
RUN corepack enable && corepack prepare pnpm@11.21.0 --activate

# Copy workspace manifests first for better layer caching.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY packages/analytics/package.json packages/analytics/package.json
COPY packages/auth/package.json packages/auth/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/domain/package.json packages/domain/package.json
COPY packages/jobs/package.json packages/jobs/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/storage/package.json packages/storage/package.json

RUN pnpm install --frozen-lockfile

# Copy application & workspace source, then build the web bundle.
COPY apps ./apps
COPY packages ./packages

RUN pnpm --filter @silapor/web run build

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    ENABLE_INLINE_WORKER=true \
    WORKER_BEAT_FILE=/tmp/silapor-worker-beat.json

EXPOSE 3000

CMD ["pnpm", "--filter", "@silapor/web", "run", "start"]
