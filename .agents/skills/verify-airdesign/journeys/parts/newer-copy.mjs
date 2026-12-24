import { createRequire } from "node:module"
import { expect } from "@playwright/test"

const { deckViewCopy } = createRequire(import.meta.url)("../../../../../apps/web/src/copy/deck-view-copy.ts")

const nothing = { content: [], structuredContent: {} }

export async function newerCopy({
  page,
  deck,
  slide,
  finishRun,
  edit,
  openTab,
  seenBy,
  tell,
  unfaulted,
  capture,
  note,
}) {
  const frame = (name) => page.frameLocator(`iframe[id="${name}"]`)
  const pill = (name) => frame(name).locator("[data-view-resting]")
  const waiting = async (name) => (await seenBy(name)).pending.length
  const holds = async (name, count) => {
    await expect.poll(() => waiting(name), { message: `${name} holds ${String(count)} waits` }).toBe(count)
    await expect(pill(name)).toHaveCount(count === 0 ? 1 : 0)
  }
  const use = async (name) => {
    await page.locator(`iframe[id="${name}"]`).evaluate((element) => element.scrollIntoView({ block: "end" }))
    await pill(name).getByRole("button", { name: deckViewCopy.useThisView }).click()
  }

  await holds("plain", 1)
  await holds("view", 0)
  expect((await seenBy("view")).contexts.at(-1)).toEqual(nothing)
  await use("view")
  await holds("view", 1)
  await holds("plain", 0)
  expect((await seenBy("view")).contexts.at(-1)).not.toEqual(nothing)
  const { slide: shown, selected } = (await seenBy("view")).contexts.at(-1).structuredContent
  await expect
    .poll(openTab, { message: "an agent reads what the copy in use shows" })
    .toMatchObject({ deck, selection: { slide: shown, ids: selected } })

  const finished = await finishRun()
  await page.evaluate(() => window.frameView("newer", { streams: true }))
  await expect.poll(async () => (await seenBy("newer"))?.heard).toContain("ui/notifications/initialized")
  await tell("newer", "ui/notifications/tool-input", { arguments: finished.arguments })
  await tell("newer", "ui/notifications/tool-result", { content: finished.result.content })
  await unfaulted(expect(frame("newer").locator(`[data-deck-view-ready="${deck}"]`)).toBeVisible({ timeout: 30_000 }))
  await holds("newer", 1)
  await holds("view", 0)
  await holds("plain", 0)
  await capture("chat-view-resting-panel", { of: page.locator("#view") })
  await capture("chat-view-resting-card", { of: page.locator("#plain") })

  await tell("newer", "ui/notifications/host-context-changed", { displayMode: "fullscreen" })
  for (const [width, theme] of [
    [320, "light"],
    [480, "light"],
    [720, "dark"],
  ]) {
    await tell("newer", "ui/notifications/host-context-changed", { theme })
    await page.locator("#newer").evaluate((element, width) => {
      element.style.width = `${String(width)}px`
      element.style.height = "820px"
    }, width)
    await expect(frame("newer").locator('[data-deck-view-look="grid"]')).toBeVisible()
    await expect
      .poll(async () => (await frame("newer").locator("[data-slide-card]").first().boundingBox()).width / width, {
        message: `slides stay large enough to tell apart in a ${String(width)} px panel`,
      })
      .toBeGreaterThan(0.3)
    await capture(`chat-view-beside-${String(width)}-${theme}`, { of: page.locator("#newer") })
  }

  const covered = 118
  await tell("view", "ui/notifications/host-context-changed", {
    displayMode: "fullscreen",
    safeAreaInsets: { top: 0, right: 0, bottom: covered, left: 0 },
  })
  const clearance = async () => {
    const [whole, shownPill] = await Promise.all([page.locator("#view").boundingBox(), pill("view").boundingBox()])
    return whole.y + whole.height - shownPill.y - shownPill.height
  }
  await expect
    .poll(clearance, { message: "the pill stays above the chat's message box" })
    .toBeGreaterThanOrEqual(covered)
  await tell("view", "ui/notifications/host-context-changed", {
    safeAreaInsets: { top: 16, right: 24, bottom: 16, left: 24 },
  })

  const named = "Edited while an older copy rested"
  await edit(
    `insert({ parent: ${JSON.stringify(slide)}, kind: "text", text: ${JSON.stringify(named)}, box: { x: 120, y: 860, w: 900, h: 80 } })`,
  )
  await expect(frame("newer").getByText(named).first()).toBeAttached()
  await expect(frame("view").getByText(named)).toHaveCount(0)

  await page.evaluate(() => window.unloadView("newer"))
  await holds("view", 1)
  await expect(frame("view").getByText(named).first()).toBeAttached()
  await holds("plain", 0)
  note(
    "Of three copies of one deck only the one from the latest finished run waited for edits, also when the chat gave it the answer as text alone. The others said they were paused and cleared what they had shared. Use this one swapped them, and when the newest copy closed the copy the person had picked woke and caught up.",
  )
}
