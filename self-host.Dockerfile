FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS build
WORKDIR /src
RUN npm install --global --no-fund --no-audit pnpm@12.10.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@airdesign/api..." --filter "web..." --filter "@airdesign/site..."
RUN pnpm --filter "@airdesign/api..." --filter "web..." --filter "@airdesign/site^..." run build
RUN pnpm --filter @airdesign/site exec astro build
RUN pnpm --filter @airdesign/api deploy --prod --legacy /app/apps/api

FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530
ENV NODE_ENV=production
COPY --from=build /app/apps/api /app/apps/api
COPY --from=build /src/apps/web/dist /app/apps/web/dist
COPY --from=build /src/apps/site/dist /app/apps/site/dist
RUN mkdir /data && chown node:node /data
USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=120s --retries=3 CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT || 3000}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--enable-source-maps", "--import", "./dist/instrument.js", "dist/self-host.js", "0.0.0.0"]
