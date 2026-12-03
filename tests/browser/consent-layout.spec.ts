import { heldReply } from "./held-reply"
import { expect, test } from "./deck-test"
import { claudeConnect, connectPermissions, otherConnect } from "../../apps/web/src/copy/connect-copy"

import { connectAgentCopy, connectChoices } from "../../apps/web/src/copy/connect-agent-copy"

const [claude, , , other] = connectChoices
const longHost = `${"example".repeat(8)}.${"testing".repeat(8)}.example`
const clients = [
  { width: 390, screen: claude.mark, host: "claude.ai", title: claudeConnect.title },
  { width: 1440, screen: claude.mark, host: "claude.ai", title: claudeConnect.title },
  { width: 320, screen: other.mark, host: "layout-review.example", title: otherConnect("layout-review.example").title },
  { width: 320, screen: other.mark, host: longHost, title: otherConnect(longHost).title },
]

for (const { width, screen, host, title } of clients) {
  test(`Consent keeps the ${host} heading and permissions in place at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const { accountRoutes, oauthRoutes } = await import("../../packages/catalog/src/index.ts")
    const client = heldReply()
    await page.route(`**${oauthRoutes.client.path}`, async (route) => {
      await client.promise
      await route.fulfill({ json: { ok: true, screen, redirect_host: host } })
    })
    const profile = heldReply()
    await page.route(`**${accountRoutes.profile.path}`, async (route) => {
      await profile.promise
      await route.fulfill({ json: { ok: true, account: { email: "account@example.com", name: "Person" } } })
    })
    const query = new URLSearchParams({
      response_type: "code",
      client_id: "client-id",
      redirect_uri: `https://${host}/api/mcp/auth_callback`,
      code_challenge: "challenge",
      code_challenge_method: "S256",
    })
    try {
      await page.goto(`/oauth/authorize?${query}`)
      const heading = page.getByRole("heading", { level: 1 })
      await expect(heading).toHaveAccessibleName(connectAgentCopy.title)
      await page.evaluate(() => document.fonts.ready)
      const permissions = page.getByRole("list").filter({ hasText: connectPermissions[0] })
      const marks = page.locator("main > section > div").first()
      const firstLine = () =>
        heading.evaluate((element) => {
          const range = document.createRange()
          range.selectNodeContents(element.querySelector("span:not([aria-hidden])") ?? element)
          return range.getClientRects()[0]?.top
        })
      const pendingHeading = await heading.boundingBox()
      const pendingPermissions = (await permissions.count()) === 0 ? null : await permissions.boundingBox()
      const pendingMarks = await marks.boundingBox()
      const pendingFirstLine = await firstLine()
      client.release()
      await expect(heading).toHaveAccessibleName(title)
      expect(await heading.boundingBox()).toEqual(pendingHeading)
      expect(await permissions.boundingBox()).toEqual(pendingPermissions)
      expect(await firstLine()).toBe(pendingFirstLine)
      expect(await marks.boundingBox()).toEqual(pendingMarks)
      profile.release()
      await expect(page.getByRole("button", { name: "Allow", exact: true })).toBeVisible()
      expect(await heading.boundingBox()).toEqual(pendingHeading)
      expect(await permissions.boundingBox()).toEqual(pendingPermissions)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    } finally {
      client.release()
      profile.release()
    }
  })
}
