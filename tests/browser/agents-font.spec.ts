import { expect, test } from "./deck-test"
import { heldReply } from "./held-reply"
import { connectAgentCopy } from "../../apps/web/src/copy/connect-agent-copy"
import { settingsCopy } from "../../apps/web/src/copy/settings-copy"

test("Connect an agent keeps its bounds when Inter arrives", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 844 })
  const { accountRoutes } = await import("../../packages/catalog/src/index.ts")
  await page.route(`**${accountRoutes.agents.path}`, (route) =>
    route.fulfill({
      json: { ok: true, account: { email: "person@example.com" }, mcp: "https://mcp.airdesign.test/mcp", agents: [] },
    }),
  )
  const loaded = heldReply()
  const requested = heldReply()
  await page.route(/\/assets\/inter-latin-wght-normal-.*\.woff2$/, async (route) => {
    requested.release()
    await loaded.promise
    await route.continue()
  })
  try {
    await page.goto("/settings/agents", { waitUntil: "domcontentloaded" })
    await expect(page.getByRole("heading", { name: settingsCopy.noAgents })).toBeVisible()
    await requested.promise
    const connect = page.getByRole("button", { name: connectAgentCopy.title, exact: true })
    const fallback = await connect.boundingBox()
    expect(fallback).not.toBeNull()
    loaded.release()
    await page.evaluate(() => document.fonts.ready)
    expect(await connect.boundingBox()).toEqual(fallback)
  } finally {
    loaded.release()
  }
})
