import { expect } from "@playwright/test"
import { airaCopy } from "../../bin/product-copy.mjs"
import { openAgent } from "../agent-panel.mjs"

export async function waitForAira(kit) {
  const { page, airaRoutes, holdReply } = kit
  await openAgent(kit)
  await holdReply(airaRoutes.turn)
  const panel = page.locator("[data-editor-panel]")
  const composer = panel.getByRole("textbox", { name: airaCopy.askAira })
  await composer.fill("Add a results grid to this slide")
  await composer.press("Enter")
  await expect(panel.getByRole("button", { name: "Stop", exact: true })).toBeVisible()
}

export default { name: "doom-agent-waiting", design: null, drive: waitForAira }
