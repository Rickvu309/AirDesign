import { execFileSync } from "node:child_process"
import { globSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeAll, expect, it } from "vitest"

const site = new URL("../../", import.meta.url)
const postHogHost = "https://us.i.posthog.com"

beforeAll(() => {
  execFileSync("pnpm", ["--filter", "@airdesign/site^...", "run", "build"], { cwd: site })
}, 60_000)

it.each(["production", "development", "preview", "test"])(
  "includes PostHog in the %s build only in production, and never the Intercom Messenger",
  (mode) => {
    const output = mkdtempSync(join(tmpdir(), "airdesign-site-"))
    try {
      execFileSync("pnpm", ["exec", "astro", "build", "--mode", mode, "--outDir", output], {
        cwd: site,
        env: {
          ...process.env,
          NODE_ENV: "production",
          ...(mode === "production" ? {} : { PUBLIC_POSTHOG_KEY: "phc_test", PUBLIC_INTERCOM_APP_ID: "test_app" }),
        },
      })
      const scripts = globSync("_astro/*.js", { cwd: output }).map((file) => readFileSync(join(output, file), "utf8"))
      expect(scripts.some((script) => script.includes(postHogHost))).toBe(mode === "production")
      expect(scripts.some((script) => /\$geoip_disable:\s*(?:true|!0)/.test(script))).toBe(mode === "production")
      expect(scripts.some((script) => script.includes("widget.intercom.io"))).toBe(false)
    } finally {
      rmSync(output, { recursive: true, force: true })
    }
  },
  30_000,
)
