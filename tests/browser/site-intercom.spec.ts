import { execFileSync } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { expect } from "@playwright/test"
import { test } from "./deck-test"
import { serveSite, signedOut } from "./site-server.ts"

test.use({ storageState: signedOut })

const widget = `window.__messengerSettings = window.intercomSettings`

test("loads the Intercom Messenger on the production home page and never on sign-in", async ({ page }) => {
  const site = join(process.cwd(), "apps/site")
  const output = await mkdtemp(join(site, "node_modules", ".intercom-"))
  try {
    execFileSync("pnpm", ["exec", "astro", "build", "--mode", "production", "--outDir", output], { cwd: site })
    const served = await serveSite(output)
    try {
      const asked: string[] = []
      await page.route("https://e.airdesign.app/**", (route) => route.fulfill({ json: { status: 1 } }))
      await page.route("https://widget.intercom.io/**", (route) => {
        asked.push(new URL(route.request().url()).pathname)
        return route.fulfill({ contentType: "text/javascript", body: widget })
      })

      await page.goto(`${served.origin}/sign-in/`)
      await page.waitForLoadState("load")
      await page.evaluate(
        () => new Promise((resolve) => requestIdleCallback(() => requestIdleCallback(() => resolve(undefined)))),
      )
      await page.waitForLoadState("networkidle")
      expect(asked).toEqual([])
      expect(await page.evaluate(() => Reflect.get(window, "intercomSettings"))).toBeUndefined()

      await page.goto(`${served.origin}/`)
      await expect.poll(() => asked).toEqual(["/widget/n4l1ah7n"])
      const settings = await page.waitForFunction(() => Reflect.get(window, "__messengerSettings"))
      const brand = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue("--primary-strong").trim(),
      )
      expect(await settings.jsonValue()).toEqual({
        app_id: "n4l1ah7n",
        action_color: brand,
        background_color: brand,
        theme_mode: "light",
        api_base: "https://api-iam.intercom.io",
        installation_type: "npm-package",
      })
    } finally {
      await served.close()
    }
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})
