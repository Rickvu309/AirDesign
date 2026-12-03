import { expect } from "@playwright/test"
import { airaCopy } from "../../bin/product-copy.mjs"
import { airaStream } from "../agent-failure.mjs"
import { openAgent } from "../agent-panel.mjs"

const text = "I’ll start with the title."
const sendsBeforeGivingUp = 4

async function drive(kit) {
  await openAgent(kit)
  await kit.page.clock.install()
  let sent = 0
  await kit.page.route(
    (url) => url.pathname === kit.airaRoutes.turn.path,
    (route) => {
      sent += 1
      return route.fulfill(airaStream({ type: "text", text }))
    },
  )
  const panel = kit.page.locator("[data-aira-panel]")
  const field = panel.getByRole("textbox", { name: airaCopy.askAira })
  await field.fill("Make the title bigger")
  await field.press("Enter")
  await expect
    .poll(
      async () => {
        await kit.page.clock.fastForward(1_000)
        return sent
      },
      { intervals: [100], timeout: 20_000 },
    )
    .toBe(sendsBeforeGivingUp)
  await expect(panel.getByText(text, { exact: true })).toBeVisible()
  await expect(panel.getByRole("button", { name: airaCopy.newChat })).toBeEnabled()
}

export default {
  name: "agent-connection-lost",
  design: "/screens/s49-07-editor-errors-agent-connection-lost",
  drive,
}
