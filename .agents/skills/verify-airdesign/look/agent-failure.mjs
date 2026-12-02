import { expect } from "@playwright/test"
import { openAgent } from "./agent-panel.mjs"

export function agentFailure(name, design, response, text) {
  return {
    name,
    design,
    async drive(kit) {
      await openAgent(kit)
      const turn = (url) => url.pathname === kit.airaRoutes.turn.path
      await kit.page.route(turn, (route) => route.fulfill(response))
      const panel = kit.page.locator("[data-aira-panel]")
      const field = panel.getByRole("textbox", { name: "Ask Aira" })
      await field.fill("Make the title bigger")
      await Promise.all([kit.page.waitForResponse((reply) => turn(new URL(reply.url()))), field.press("Enter")])
      if (text !== undefined) await expect(panel.getByText(text, { exact: true })).toBeVisible()
      await expect(panel.getByRole("button", { name: "New chat" })).toBeEnabled()
    },
  }
}

export function airaStream(...lines) {
  return { contentType: "application/x-ndjson", body: `${lines.map((line) => JSON.stringify(line)).join("\n")}\n` }
}

export const usage = { used: 0.5, allowed: 2, resets: "2026-11-30T08:00:00.000Z" }
