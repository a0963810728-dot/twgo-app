# TW-Go Backend image — Node 24 + better-sqlite3 native build.
FROM node:24-bookworm-slim AS deps

# Tools needed to compile better-sqlite3 native binding.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 build-essential ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# ---- Final stage ------------------------------------------------------------
FROM node:24-bookworm-slim AS runtime
WORKDIR /app

# Runtime needs libstdc++ for the native sqlite binding (already present in slim).
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src

ENV NODE_ENV=production
# PORT is supplied by Fly.io. Default kept for local docker run.
ENV PORT=4000
EXPOSE 4000

# Persistent volume mount path — set TWGO_DB_PATH=/data/twgo.db on Fly.
# initDb is idempotent (CREATE TABLE IF NOT EXISTS + INSERT OR IGNORE).
CMD ["sh", "-c", "node src/initDb.js && node src/index.js"]
