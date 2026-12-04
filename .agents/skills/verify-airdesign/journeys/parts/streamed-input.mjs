import { createRequire } from "node:module"
import { expect } from "@playwright/test"

const { deckViewCopy } = createRequire(import.meta.url)("../../../../../apps/web/src/copy/deck-view-copy.ts")

export async function streamedInput({ page, deck, seenBy, tell, ask, unfaulted, capture, note }) {
  await page.evaluate(() => window.frameView("streamed", { streams: true }))
  await expect.poll(async () => (await seenBy("streamed"))?.heard).toContain("ui/notifications/initialized")
  await tell("streamed", "ui/notifications/tool-input-partial", { arguments: { deck: deck.slice(0, 4) } })
  await tell("streamed", "ui/notifications/tool-input-partial", { arguments: { deck, script: "get(" } })
  await ask("streamed", "ping", {})
  const streamed = page.frameLocator("#streamed")
  await expect(streamed.locator('[aria-busy="true"]')).toBeVisible()
  expect((await seenBy("streamed")).calls).toEqual([])
  await tell("streamed", "ui/notifications/tool-input", { arguments: { deck, script: "get()" } })
  await unfaulted(expect(streamed.locator(`[data-deck-view-ready="${deck}"]`)).toBeVisible({ timeout: 30_000 }))
  await tell("streamed", "ui/notifications/tool-cancelled", { reason: "The person stopped the reply" })
  await ask("streamed", "ping", {})
  await expect(streamed.locator(`[data-deck-view-ready="${deck}"]`)).toBeVisible()
  note(
    `A view framed while the call still streamed waited through tool-input-partial without opening any part of the id, opened ${deck} from the complete tool-input, and kept it after tool-cancelled.`,
  )

  await page.evaluate(() => window.frameView("cancelled", { streams: true }))
  await expect.poll(async () => (await seenBy("cancelled"))?.heard).toContain("ui/notifications/initialized")
  await tell("cancelled", "ui/notifications/tool-input-partial", { arguments: { script: 'createDeck({ name: "Tr' } })
  await tell("cancelled", "ui/notifications/tool-cancelled", { reason: "The person stopped the reply" })
  const cancelled = page.frameLocator("#cancelled")
  await unfaulted(expect(cancelled.getByText(deckViewCopy.noDeck)).toBeVisible())
  await capture("chat-view-cancelled")
  note("A call cancelled before it named a deck left its view on the quiet no-deck line, not an endless opening.")
}
