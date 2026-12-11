import { execFileSync } from "node:child_process"
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { beforeAll, expect, it } from "vitest"

const site = new URL("../../", import.meta.url)
const postHogHost = "https://us.i.posthog.com"
const scratch = fileURLToPath(new URL("node_modules/.cache/page-views/", site))

beforeAll(() => {
  execFileSync("pnpm", ["--filter", "@airdesign/site^...", "run", "build"], { cwd: site })
}, 60_000)

it.each(["hosted", "production", "development", "preview", "test"])(
  "includes PostHog in the %s build only in the hosted build, and never the Intercom Messenger",
  (mode) => {
    mkdirSync(scratch, { recursive: true })
    const output = mkdtempSync(join(scratch, "build-"))
    try {
      execFileSync("pnpm", ["exec", "astro", "build", "--mode", mode, "--outDir", output], {
        cwd: site,
        env: {
          ...process.env,
          ASTRO_TELEMETRY_DISABLED: "1",
          NODE_ENV: "production",
          ...(mode === "hosted" ? {} : { PUBLIC_POSTHOG_KEY: "phc_test", PUBLIC_INTERCOM_APP_ID: "test_app" }),
        },
      })
      const scripts = globSync("_astro/*.js", { cwd: output }).map((file) => readFileSync(join(output, file), "utf8"))
      expect(scripts.some((script) => script.includes(postHogHost))).toBe(mode === "hosted")
      expect(scripts.some((script) => /\$geoip_disable:\s*(?:true|!0)/.test(script))).toBe(mode === "hosted")
      expect(scripts.some((script) => script.includes("widget.intercom.io"))).toBe(false)
    } finally {
      rmSync(output, { recursive: true, force: true })
    }
  },
  30_000,
)
