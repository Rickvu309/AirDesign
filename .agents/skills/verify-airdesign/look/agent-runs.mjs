import { expect } from "@playwright/test"
import { connectOutsideAgent } from "../journeys/aira-panel.mjs"
import { openDoomDeck, readDoom } from "./doom-deck.mjs"

const restyle = (slides) => `
for (const slide of ${JSON.stringify(slides)}) {
  for (const layer of get({ target: slide }).children ?? []) update({ target: layer.id ?? layer, opacity: 0.6 })
}`

export async function twoSlides(kit) {
  const opened = await openDoomDeck(kit)
  const call = await connectOutsideAgent(kit, opened.cookie, "Setup agent")
  const added = await call("execute", {
    deck: opened.deck,
    script: `const s = insert({ kind: "slide", after: ${JSON.stringify(opened.slide)} })
insert({ parent: s, kind: "text", textStyle: "title", text: "Second slide", box: { x: 120, y: 80, w: 1680, h: 140 } })
s`,
  })
  expect(added).toMatchObject({ ok: true })
  await call("stop_run", { deck: opened.deck, runId: added.runId })
  return { ...opened, second: added.result, setup: added.runId }
}

export async function outsideRun(kit, opened, name, slides) {
  const call = await connectOutsideAgent(kit, opened.cookie, name)
  const ran = await call("execute", { deck: opened.deck, script: restyle(slides) })
  expect(ran, JSON.stringify(ran)).toMatchObject({ ok: true })
  await call("stop_run", { deck: opened.deck, runId: ran.runId })
  return { call, runId: ran.runId }
}

export async function openRuns(kit, settled = "just now") {
  const { page } = kit
  const panel = page.locator("[data-editor-panel]")
  await panel.locator("[data-aira-history]").click()
  await expect(page.locator("[data-aira-chats]")).toBeVisible()
  const runs = page.locator("[data-agent-runs]")
  if ((await runs.count()) > 0) await expect(runs).toContainText(settled)
}

export async function runsNone(kit) {
  await openDoomDeck(kit)
  await openRuns(kit)
  await expect(kit.page.locator("[data-agent-runs]")).toHaveCount(0)
}

export async function runsOne(kit) {
  const opened = await twoSlides(kit)
  await outsideRun(kit, opened, "Claude Code", [opened.slide, opened.second])
  await openRuns(kit)
}

export async function runsMixed(kit) {
  const opened = await twoSlides(kit)
  const first = await outsideRun(kit, opened, "Codex", [opened.slide])
  await outsideRun(kit, opened, "Claude Code", [opened.second])
  await first.call("undo_run", { deck: opened.deck, runId: first.runId })
  const fold = (await readDoom(kit, opened)).fold
  expect(fold.runs[first.runId]?.undone).toBe(true)
  await openRuns(kit)
  const redo = kit.page.locator("[data-agent-run-action='redo']")
  if ((await redo.count()) > 0) await expect(redo).toBeEnabled()
}
