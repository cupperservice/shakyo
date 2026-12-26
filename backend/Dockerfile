# 本番用のイメージ（ローカルの開発は Dockerfile.dev）
FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

# ビルドステージ
FROM base AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm run build

# 本番ステージ
FROM base AS production
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod
COPY --from=build /app/dist ./dist

ENV NODE_ENV=production
# 乗っ取られたときの被害を小さくするため root で動かさない。ファイルは root の所有のまま読むだけにする。
# Kubernetes の runAsNonRoot は名前のユーザーを確かめられないため、node（UID 1000）を番号で指定する
USER 1000:1000
EXPOSE 8080

CMD ["node", "dist/index.js"]
