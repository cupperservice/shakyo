# 本番用のイメージ（ローカルの開発は Dockerfile.dev）。next.config.ts の output: "standalone" で作る
FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

# 依存関係インストールステージ
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# ビルドステージ
FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN mkdir -p public
RUN pnpm run build

# 本番ステージ
FROM base AS production
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0

COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

# 乗っ取られたときの被害を小さくするため root で動かさない。ファイルは root の所有のまま読むだけにする。
# Kubernetes の runAsNonRoot は名前のユーザーを確かめられないため、node（UID 1000）を番号で指定する
USER 1000:1000
EXPOSE 3000

CMD ["node", "server.js"]
