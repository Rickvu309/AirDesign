import path from "node:path"
import { defineConfig } from "vitest/config"
import root from "../../../../vitest.config.mts"

const repo = path.resolve(import.meta.dirname, "../../../..")

export default defineConfig({
  ...root,
  root: repo,
  test: {
    ...root.test,
    reporters: ["default"],
    projects: undefined,
    include: [process.env.RECORDER ?? "tests/probes/record-probes.ts", "packages/mcp/src/first-call-tokens.test.ts"],
  },
})
