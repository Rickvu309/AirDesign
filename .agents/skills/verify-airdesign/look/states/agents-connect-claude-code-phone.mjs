import { createRequire } from "node:module"
import { expect } from "@playwright/test"

const load = createRequire(import.meta.url)
const { connectAgentCopy, connectChoices } = load("../../../../../apps/web/src/copy/connect-agent-copy.ts")
const [claude] = connectChoices

async function drive(kit) {
  await kit.page.setViewportSize({ width: 390, height: 844 })
  await kit.signIn()
  await kit.page.goto("/settings/agents")
  await kit.page.getByRole("button", { name: connectAgentCopy.title }).click()
  const dialog = kit.page.getByRole("dialog", { name: connectAgentCopy.title })
  await dialog.getByRole("button", { name: claude.ways[1].tab, exact: true }).click()
  await expect(dialog.getByRole("button", { name: claude.ways[1].tab, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await expect(dialog.getByText(/mcp add/)).toBeVisible()
}

export default {
  name: "agents-connect-claude-code-phone",
  design: "/screens/s81-02-settings-settings-agents-tab",
  drive,
}
