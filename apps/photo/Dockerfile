FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS models
WORKDIR /models
COPY apps/photo/fetch-models.mjs apps/photo/models.json apps/photo/*.onnx.br ./
RUN ["node", "fetch-models.mjs", "/models/files"]

FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS build
WORKDIR /src
RUN npm install --global --no-fund --no-audit pnpm@12.10.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY patches patches
COPY apps/photo apps/photo
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @airdesign/photo
RUN pnpm --filter @airdesign/photo build
RUN pnpm --filter @airdesign/photo deploy --prod --legacy --ignore-scripts --config.allow-unused-patches=true /app/apps/photo
RUN find /app/apps/photo -path "*/onnxruntime-node/bin/napi-v6/*" -prune ! -path "*/napi-v6/linux" -exec rm -r {} +

FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production PHOTO_MODELS=/models PHOTO_FILMS=/tmp
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY --from=models /models/files /models
COPY --from=build /app/apps/photo /app/apps/photo
RUN ffmpeg -v error -f lavfi -i color=gray:size=1280x800:rate=30:duration=1 -c:v libx264 -pix_fmt yuv420p /tmp/sample.mov && node -e 'import("/app/apps/photo/dist/record/record.js").then(({ recordingOf }) => recordingOf("/tmp/sample.mov")).then(({ screens }) => process.exit(screens[0]?.picture ? 0 : 1))' && rm /tmp/sample.mov
USER node
WORKDIR /app/apps/photo
EXPOSE 3100
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=3 CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT || 3100}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--enable-source-maps", "dist/start.js"]
