import { expect } from "@playwright/test"
import { airaCopy } from "../../bin/product-copy.mjs"
import { openAgent } from "../agent-panel.mjs"
import { scriptTurns } from "../aira-turns.mjs"

async function drive(kit) {
  const { page, holdReply, mcpRoutes } = kit
  await openAgent(kit)
  const plan = {
    type: "tool_use",
    id: "plan-before",
    name: "airdesign_plan",
    input: {
      brief: { audience: "Board", answer: "Renewals drove growth", style: "Quiet" },
      rows: [
        { key: "s1", job: "results", title: "Revenue is on plan" },
        { key: "s2", job: "drivers", title: "Renewals drove growth" },
        { key: "s3", job: "outlook", title: "Margins will recover" },
      ],
    },
  }
  const read = { type: "tool_use", id: "read-before", name: "airdesign_get_app_state", input: {} }
  await scriptTurns(kit, [
    [{ type: "end", ok: true, stop: "tool_use", content: [plan] }],
    [{ type: "end", ok: true, stop: "tool_use", content: [read] }],
  ])
  const tool = await holdReply(mcpRoutes.mcp)
  const panel = page.locator("[data-editor-panel]")
  const composer = panel.getByRole("textbox", { name: airaCopy.askAira })
  await composer.fill("Draft a deck review")
  await composer.press("Enter")
  await tool.received
  await expect(panel.locator("[data-aira-plan]").getByRole("listitem")).toHaveCount(3)
}

export default { name: "doom-agent-plan", design: "/screens/s42-01-editor-agent-working", drive }
