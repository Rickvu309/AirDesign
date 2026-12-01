import { expect } from "@playwright/test"
import { airaCopy } from "../../bin/product-copy.mjs"
import { openAgent } from "../agent-panel.mjs"

async function drive(kit) {
  await openAgent(kit)
  const { page, airaRoutes } = kit
  await page.route(
    (url) => url.pathname === airaRoutes.turn.path,
    (route) => route.fulfill({ status: 429, headers: { "retry-after": "300" }, json: { ok: false, refusal: "rate" } }),
  )
  const composer = page.getByRole("textbox", { name: airaCopy.askAira })
  await composer.fill("Check the figures and labels on every slide")
  await composer.press("Enter")
  await expect(page.getByText(airaCopy.waitingForTurn, { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible()
}

export default { name: "agent-turn-wait", design: null, drive }
