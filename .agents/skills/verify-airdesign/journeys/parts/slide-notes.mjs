import { createRequire } from "node:module"
import { expect } from "@playwright/test"
import { pickBar, settledIsland } from "../../bin/verify-chat-deck-navigation.mjs"

const load = createRequire(import.meta.url)
const { deckViewCopy } = load("../../../../../apps/web/src/copy/deck-view-copy.ts")
const { slideViewCopy } = load("../../../../../apps/web/src/copy/slide-view-copy.ts")
const { slideNotesCopy } = load("../../../../../apps/web/src/copy/slide-notes-copy.ts")

const inside = async (inner, outer) => {
  const [box, room] = [await inner.boundingBox(), await outer.boundingBox()]
  expect(box.x, JSON.stringify({ box, room })).toBeGreaterThanOrEqual(room.x)
  expect(box.y, JSON.stringify({ box, room })).toBeGreaterThanOrEqual(room.y)
  expect(box.x + box.width, JSON.stringify({ box, room })).toBeLessThanOrEqual(room.x + room.width)
  expect(box.y + box.height, JSON.stringify({ box, room })).toBeLessThanOrEqual(room.y + room.height)
}

export async function slideNotes({
  page,
  deck,
  slide,
  layer,
  bar,
  title,
  seenBy,
  tell,
  ask,
  unfaulted,
  capture,
  note,
}) {
  await page.evaluate(() => window.frameView("noting", { takesMessages: true }))
  const frame = page.locator("#noting")
  const view = page.frameLocator("#noting")
  const painted = view.locator(`[data-view-slide="${slide}"]`)
  const button = (name) => view.getByRole("button", { name, exact: true })
  const words = view.getByPlaceholder(slideNotesCopy.ask)
  const card = view.locator("[data-slide-notes] [role=group]")
  const messages = async () => (await seenBy("noting")).messages
  const resize = (width, height) =>
    frame.evaluate((element, size) => Object.assign(element.style, size), {
      width: `${String(width)}px`,
      height: `${String(height)}px`,
    })
  await unfaulted(expect(view.locator(`[data-deck-view-ready="${deck}"]`)).toBeVisible({ timeout: 30_000 }))
  await frame.evaluate((element) => element.scrollIntoView({ block: "center" }))
  await button(deckViewCopy.useThisView).click()
  await button(deckViewCopy.fullscreen).click()
  await button(slideViewCopy.deck.slidesView).click()
  await view.locator(`[data-view-thumb="${slide}"]`).click()
  await expect(painted).toBeVisible()

  await pickBar(painted, bar)
  await expect(words).toBeFocused()
  await inside(card, frame)
  await capture("chat-view-note-card")
  await button(slideNotesCopy.quick.other[0]).click()
  await expect(button(slideNotesCopy.note(1, "Growth"))).toBeVisible()
  await pickBar(painted, title)
  await words.pressSequentially("Say what drove it")
  await words.press("ArrowLeft")
  await expect(painted).toBeVisible()
  await pickBar(painted, bar)
  await expect(button(slideNotesCopy.send(2))).toBeVisible()
  await words.press("Escape")
  await expect(card).toHaveCount(0)
  await settledIsland(view)
  await capture("chat-view-notes")

  await page.evaluate(() => {
    window.host.noting.refuseMessages = true
  })
  await button(slideNotesCopy.send(2)).click()
  await expect(button(slideNotesCopy.retry(2))).toBeVisible()
  await expect(button(slideNotesCopy.note(1, "Growth"))).toBeVisible()
  await page.evaluate(() => {
    window.host.noting.refuseMessages = false
  })
  await button(slideNotesCopy.retry(2)).click()
  await expect(view.getByText(slideNotesCopy.sent).first()).toBeVisible()
  const [refused, taken] = await messages()
  expect(taken).toEqual(refused)
  const [{ text }] = taken.content
  expect(taken).toEqual({ role: "user", content: [{ type: "text", text }] })
  expect(text).toContain(`(deck ${deck})`)
  expect(text).toContain(`1. Slide 1 (${slide}), Growth (${layer}): ${slideNotesCopy.quick.other[0]}`)
  expect(text).toMatch(/\n2\. Slide 1 \(.+\), Title \(.+\): Say what drove it$/)
  await settledIsland(view)
  await capture("chat-view-notes-sent")

  for (const [name, width, height] of [
    ["panel", 480, 760],
    ["phone", 340, 640],
  ]) {
    await resize(width, height)
    await pickBar(painted, bar)
    await expect(card).toBeVisible()
    await inside(card, frame)
    await settledIsland(view)
    await capture(`chat-view-note-${name}`)
    await button(slideNotesCopy.close).click()
    await expect(card).toHaveCount(0)
  }
  await tell("noting", "ui/notifications/host-context-changed", { theme: "dark" })
  await pickBar(painted, bar)
  await words.fill("Warmer")
  await words.press("Enter")
  await expect(button(slideNotesCopy.send(1))).toBeVisible()
  await button(slideNotesCopy.sentNote("Growth")).click()
  await expect(card).toContainText(slideNotesCopy.quick.other[0])
  await page.keyboard.press("Escape")
  await expect(card).toHaveCount(0)
  await expect(painted).toBeVisible()
  await settledIsland(view)
  await button(slideViewCopy.deck.gridView).click()
  await settledIsland(view)
  await expect(button(slideNotesCopy.send(1))).toBeVisible()
  await button(slideViewCopy.deck.slidesView).click()
  await pickBar(painted, title)
  await settledIsland(view)
  await capture("chat-view-note-dark")
  await ask("noting", "ui/resource-teardown", {})
  await frame.evaluate((element) => element.remove())
  note(
    `Two notes on slide ${slide} went to the chat as one ui/message. A refused message kept both, and sending again carried the same words: ${JSON.stringify(text)}. The note card stayed inside a 480 px panel and a 340 px phone.`,
  )
}
