import { requirePinnedNode } from "./tooling/gate/node-version.cjs"
import { availableParallelism } from "node:os"
import { defineConfig } from "@playwright/test"
import { onCi, workerLimit, workerOverrideName } from "./tests/browser-workers.ts"
import { loadedOnce } from "./tests/browser/loaded-once.ts"
import { previewOrigin, previewPortPattern, startingPort } from "./tests/browser/preview-port.ts"

requirePinnedNode()

const start = startingPort(process.cwd(), process.env)
const benchWorkers = Number(process.env.AIRDESIGN_BENCH_WORKERS ?? 0)
const workers =
  benchWorkers > 0
    ? benchWorkers
    : workerLimit({
        cores: availableParallelism(),
        ci: onCi(process.env),
        override: process.env[workerOverrideName],
      })

export default defineConfig({
  testDir: "tests/browser",
  testIgnore: ["hosted-front.spec.ts"],
  globalSetup: "./tests/browser/launch.ts",
  build: { external: [`**/${loadedOnce}`] },
  retries: 0,
  forbidOnly: onCi(process.env),
  globalTimeout: onCi(process.env) ? 10 * 60_000 : 0,
  ...(workers === undefined ? {} : { workers }),
  reporter: [["line"], ["./tooling/timings/browser-timings.mjs"]],
  use: {
    baseURL: previewOrigin(process.env),
    browserName: "chromium",
    screenshot: "only-on-failure",
    storageState: {
      cookies: [
        {
          name: "airdesign.account",
          value: "0123456789abcdef0123456789abcdef",
          domain: "127.0.0.1",
          path: "/",
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
  },
  webServer: {
    command: `node tests/browser/font-preview.mjs ${String(start)}`,
    stdout: "pipe",
    stderr: "pipe",
    wait: { stdout: previewPortPattern },
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
