import { spawnSync } from "node:child_process"
import path from "node:path"
import { defineConfig } from "vitest/config"
import { commitVariable } from "./tooling/shared/property-seed.mjs"
import { requirePinnedNode } from "./tooling/gate/node-version.cjs"
import { sourceOnly } from "./tooling/vitest/source-only.mjs"
import LongestFirst from "./tooling/timings/vitest-longest-first.mjs"
import { enforceLocalVitestGuard, localVitestMaxWorkers } from "./tooling/vitest/local-vitest-guard.mjs"
import { testFilesByProject } from "./tooling/test-selection/unit-test-files.mjs"
import { localChange, localStyles } from "./tooling/test-selection/style-sweep.mjs"

requirePinnedNode()

const root = import.meta.dirname
const testFiles = testFilesByProject(root)
enforceLocalVitestGuard({ root, files: Object.values(testFiles).flat() })
const bench = process.env.AIRDESIGN_BENCH_EXTRA
const maxWorkers = localVitestMaxWorkers() ?? (Number(process.env.AIRDESIGN_BENCH_WORKERS ?? 0) || undefined)
const commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout?.trim() ?? ""
const styles = localStyles({ changed: () => localChange(root) })
if (styles.said !== undefined) console.error(styles.said)

const alias = [
  {
    find: /^@airdesign\/catalog\/testing$/,
    replacement: path.join(import.meta.dirname, "packages/catalog/src/testing/icon-corpus.ts"),
  },
  {
    find: /^@airdesign\/agent\/testing\/evals$/,
    replacement: path.join(import.meta.dirname, "packages/agent/src/testing/evals.ts"),
  },
  {
    find: /^@airdesign\/(doom|live|taste)\/testing$/,
    replacement: path.join(import.meta.dirname, "packages/$1/src/testing/index.ts"),
  },
  {
    find: /^@airdesign\/([a-z0-9-]+)$/,
    replacement: path.join(import.meta.dirname, "packages/$1/src/index.ts"),
  },
  {
    find: /^@airdesign\/([a-z0-9-]+)\/([a-z0-9-]+)$/,
    replacement: path.join(import.meta.dirname, "packages/$1/src/$2.ts"),
  },
  {
    find: /^@\//,
    replacement: `${path.join(import.meta.dirname, "apps/web/src")}/`,
  },
  {
    find: /^fast-check$/,
    replacement: path.join(import.meta.dirname, "tooling/vitest/property-count.mjs"),
  },
]

export default defineConfig({
  plugins: [sourceOnly(root)],
  resolve: {
    alias,
  },
  test: {
    retry: 0,
    isolate: true,
    ...(bench === "semi" ? { execArgv: ["--max-semi-space-size=64"] } : {}),
    ...(bench === "fs" ? { fsModuleCache: true } : {}),
    ...(maxWorkers === undefined ? {} : { maxWorkers }),
    sequence: { sequencer: LongestFirst },
    allowOnly: !process.env.CI,
    env: { ...(commit === "" ? {} : { [commitVariable]: commit }), ...styles.env },
    setupFiles: [
      "tooling/vitest/vitest-clean-environment.mjs",
      "tooling/vitest/vitest-no-network.mjs",
      "tooling/vitest/vitest-assertions.mjs",
    ],
    reporters: ["default", "tooling/timings/vitest-metrics.mjs"],
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: testFiles.unit,
        },
      },
      {
        extends: true,
        test: {
          name: "api",
          include: testFiles.api,
          globalSetup: [
            "apps/api/src/testing/postgres-setup.ts",
            "apps/api/src/platform/testing/painted-font-setup.ts",
          ],
          setupFiles: ["tooling/vitest/vitest-api-database.mjs"],
        },
      },
      {
        extends: true,
        test: {
          name: "render",
          environment: "jsdom",
          setupFiles: ["tooling/vitest/vitest-act-environment.mjs"],
          include: testFiles.render,
        },
      },
    ],
  },
})
