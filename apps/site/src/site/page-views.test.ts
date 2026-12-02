import { execFileSync } from "node:child_process"
import { globSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeAll, expect, it } from "vitest"

const site = new URL("../../", import.meta.url)
const web = new URL("../../../web/", import.meta.url)
const postHogHost = "https://us.i.posthog.com"

beforeAll(() => {
  execFileSync("pnpm", ["--filter", "@airdesign/site^...", "run", "build"], { cwd: site })
}, 60_000)

it.each(["production", "development", "preview", "test"])(
  "includes PostHog in the %s build only in production",
  (mode) => {
    const output = mkdtempSync(join(tmpdir(), "airdesign-site-"))
    try {
      execFileSync("pnpm", ["exec", "astro", "build", "--mode", mode, "--outDir", output], {
        cwd: site,
        env: {
          ...process.env,
          NODE_ENV: "production",
          ...(mode === "production" ? {} : { PUBLIC_POSTHOG_KEY: "phc_test" }),
        },
      })
      const scripts = globSync("_astro/*.js", { cwd: output }).map((file) => readFileSync(join(output, file), "utf8"))
      expect(scripts.some((script) => script.includes(postHogHost))).toBe(mode === "production")
    } finally {
      rmSync(output, { recursive: true, force: true })
    }
  },
  30_000,
)

it("keeps the PostHog SDK out of the editor", () => {
  const files = globSync(["**/*.{ts,tsx,js,jsx,mts,mjs,cts,cjs}", "package.json"], {
    cwd: web,
    exclude: ["node_modules", "dist"],
  })
  const references = files.filter((file) => /["'`]posthog-js(?:[/@"'`])/.test(readFileSync(new URL(file, web), "utf8")))
  expect(references).toEqual([])
})
