import { expect } from "@playwright/test"
import { airaCopy } from "../../bin/product-copy.mjs"
import { openAgent } from "../agent-panel.mjs"
import { scriptTurns } from "../aira-turns.mjs"

async function drive(kit) {
  const { page, holdReply, mcpRoutes } = kit
  await openAgent(kit)
  const calls = ["read-before", "read-after"].map((id) => ({
    type: "tool_use",
    id,
    name: "airdesign_get_app_state",
    input: {},
  }))
  await scriptTurns(kit, [
    [
      ...calls.map(({ id, name }) => ({ type: "tool", id, name })),
      { type: "end", ok: true, stop: "tool_use", content: calls },
    ],
  ])
  const tool = await holdReply(mcpRoutes.mcp)
  const panel = page.locator("[data-editor-panel]")
  const composer = panel.getByRole("textbox", { name: airaCopy.askAira })
  await composer.fill("Check the deck list twice")
  await composer.press("Enter")
  await tool.received
  await expect(panel.locator("[data-tool-state]")).toHaveCount(1)
  await expect(panel.locator('[data-tool-state="working"]')).toBeVisible()
}

export default { name: "doom-agent-queued-step", design: null, drive }
