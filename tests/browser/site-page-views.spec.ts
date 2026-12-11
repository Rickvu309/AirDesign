import { execFileSync } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"
import { expect } from "@playwright/test"
import { test } from "./deck-test"
import { serveSite, signedOut } from "./site-server.ts"

test.use({ storageState: signedOut })

test("sends a site page view through our PostHog proxy without URL queries or fragments", async ({ page }) => {
  const site = join(process.cwd(), "apps/site")
  const output = await mkdtemp(join(site, "node_modules", ".page-views-"))
  try {
    execFileSync("pnpm", ["exec", "astro", "build", "--mode", "hosted", "--outDir", output], {
      cwd: site,
      env: { ...process.env, PUBLIC_POSTHOG_KEY: "phc_test", ASTRO_TELEMETRY_DISABLED: "1" },
    })
    const served = await serveSite(output)
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "webdriver", { get: () => false })
        Object.defineProperty(navigator, "userAgentData", { get: () => undefined })
        Object.defineProperty(navigator, "userAgent", {
          value: navigator.userAgent.replace("HeadlessChrome", "Chrome"),
        })
      })
      await page.route("https://e.airdesign.app/**", async (route) => {
        await route.fulfill({ json: { status: 1 } })
      })
      const capture = page.waitForRequest((request) => {
        const url = new URL(request.url())
        return url.host === "e.airdesign.app" && url.pathname === "/e/" && request.method() === "POST"
      })
      const address = `${served.origin}/sign-in/`
      const referer = `${served.origin}/?from=referrer-secret`
      await page.goto(
        `${address}?next=/oauth/authorize?client_id=x&state=y&utm_source=campaign-secret#pageview-fragment`,
        {
          referer,
        },
      )
      const body = (await capture).postDataBuffer()
      if (body === null) throw new Error("Expected a PostHog request body")
      const payload = JSON.parse(gunzipSync(body).toString("utf8"))
      await test
        .info()
        .attach("PostHog capture", { body: JSON.stringify(payload, null, 2), contentType: "application/json" })
      expect(JSON.stringify(payload)).not.toMatch(
        /client_id=|state=y|campaign-secret|pageview-fragment|referrer-secret/,
      )
      expect(payload.api_key).toBe("phc_test")
      expect(payload.batch).toEqual([
        expect.objectContaining({
          event: "$pageview",
          properties: expect.objectContaining({
            $current_url: address,
            $referrer: `${served.origin}/`,
            $pathname: "/sign-in/",
            $host: new URL(served.origin).host,
            $referring_domain: new URL(served.origin).host,
            $geoip_disable: true,
            $process_person_profile: false,
          }),
        }),
      ])
    } finally {
      await served.close()
    }
  } finally {
    await rm(output, { recursive: true, force: true })
  }
})
