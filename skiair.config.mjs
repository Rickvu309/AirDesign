import adapter, { goldFolder } from "./tooling/skiair/adapter.mjs"

export default {
  adapter,
  concurrency: 1,
  gold: [`${goldFolder}/**/*.gold.json`],
  commands: { accept: "pnpm skiair:accept", show: "pnpm skiair:show", skiair: "pnpm exec skiair" },
}
