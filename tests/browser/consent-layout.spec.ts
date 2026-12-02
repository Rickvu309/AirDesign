import { expect, test } from "./deck-test"
import { claudeConnect } from "../../apps/web/src/copy/connect-copy"
import { connectChoices } from "../../apps/web/src/copy/connect-agent-copy"

for (const width of [390, 1440]) {
  test(`Consent keeps the approved client's heading in place at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const { accountRoutes, oauthRoutes } = await import("../../packages/catalog/src/index.ts")
    let releaseClient = () => {}
    const loadingClient = new Promise<void>((resolve) => {
      releaseClient = resolve
    })
    await page.route(`**${oauthRoutes.client.path}`, async (route) => {
      await loadingClient
      await route.fulfill({ json: { ok: true, screen: connectChoices[0].mark, redirect_host: "claude.ai" } })
    })
    let release = () => {}
    const profile = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(`**${accountRoutes.profile.path}`, async (route) => {
      await profile
      await route.fulfill({ json: { ok: true, account: { email: "account@example.com", name: "Person" } } })
    })
    const query = new URLSearchParams({
      response_type: "code",
      client_id: "client-id",
      redirect_uri: "https://claude.ai/callback",
      code_challenge: "challenge",
      code_challenge_method: "S256",
    })
    await page.goto(`/oauth/authorize?${query}`)
    await expect(page.getByRole("status")).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const card = page.locator("main > section")
    const heading = card.locator("header")
    const pendingCard = await card.boundingBox()
    const pendingHeading = await heading.boundingBox()
    releaseClient()
    const title = page.getByRole("heading", { name: claudeConnect.title })
    await expect(title).toBeVisible()
    expect(await card.boundingBox()).toEqual(pendingCard)
    expect(await heading.boundingBox()).toEqual(pendingHeading)
    const pending = await title.boundingBox()
    release()
    await expect(page.getByRole("button", { name: "Allow", exact: true })).toBeVisible()
    expect(await title.boundingBox()).toEqual(pending)
  })
}
