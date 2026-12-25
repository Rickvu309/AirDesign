import { expect } from "@playwright/test"
import { designCopy, editorCopy, productCopy } from "../bin/product-copy.mjs"
import { node, openDesign, openDoomDeck, selectNode } from "../look/doom-deck.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"
import { deepSelect, folded, plainWords, pressUndo, retype, settled } from "./parts/by-hand.mjs"

const title = "Churn fell in every region after the pricing change"
const typedA = "Pricing note written offline in tab A"
const typedB = "Owner note written in tab B"
const retitledB = "Churn fell in all three regions"

export async function secondTab(kit, deck) {
  const other = await kit.context.browser().newContext({
    baseURL: kit.origin,
    viewport: kit.page.viewportSize(),
    reducedMotion: "reduce",
  })
  await other.addCookies(await kit.context.cookies())
  const page = await other.newPage()
  await page.goto(`/s/${deck}`)
  await page.locator("[data-editor-ready]").waitFor()
  return page
}

const shownWords = async (page) => {
  await page.locator("[data-editor-stage]").click({ position: { x: 20, y: 20 } })
  await expect(page.locator("[data-selection-outline]")).toHaveCount(0)
  return page.locator("[data-slide-box]").innerText()
}

export default async function drive(kit) {
  const { page, context, capture, note } = kit
  const opened = await openDoomDeck(kit)
  const { deck } = opened
  const call = await connectOutsideAgent(kit, opened.cookie, "Tabs agent")
  const placed = await call("execute", {
    deck,
    script: `
      const slide = insert({ kind: "slide" })
      const chart = insert({ kind: "block", block: "column", parent: slide, title: ${JSON.stringify(title)}, rows: [["North", 12], ["Central", 9], ["South", 7]], box: { x: 120, y: 120, w: 1100 } })
      const a = insert({ parent: slide, kind: "text", name: "Pricing note", text: "Pricing note", box: { x: 1300, y: 160, w: 500, h: 60 } })
      const b = insert({ parent: slide, kind: "text", name: "Owner note", text: "Owner note", box: { x: 1300, y: 400, w: 500, h: 60 } })
      const marker = insert({ parent: slide, kind: "shape", name: "Marker", fill: "accent1", box: { x: 1300, y: 700, w: 120, h: 120 } })
      ;({ chart, a, b, marker })
    `,
  })
  expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true })
  const { chart, a, b, marker } = placed.result
  expect(await call("stop_run", { deck, runId: placed.runId })).toMatchObject({ ok: true })
  const nodes = () => folded(kit, opened)
  const start = await nodes()
  const chartTitle = Object.values(start).find((each) => each.text?.chars?.includes(title) && each.id !== chart)
  const markerX = start[marker].box.x

  const tabB = await secondTab(kit, deck)
  for (const tab of [page, tabB]) {
    await tab.locator("[data-slide-entry]").nth(1).click()
    await expect(node(tab, chart).getByText(title, { exact: true })).toBeVisible(settled)
  }

  const box = await node(page, chart).getByText(title, { exact: true }).boundingBox()
  await page.mouse.click(box.x + 8, box.y + box.height / 2, { button: "right" })
  await page.getByRole("menuitem", { name: editorCopy.detachBlock, exact: true }).click()
  await expect.poll(async () => (await nodes())[chart].origin ?? null, settled).toBeNull()

  await context.setOffline(true)
  await pressUndo(page)
  await page.mouse.click(box.x + 8, box.y + box.height / 2)
  await openDesign(page)
  await expect(
    page.locator("[data-design-panel] [data-block-mark]"),
    "tab A's offline undo linked it again",
  ).toHaveCount(1)
  await retype(page, a, typedA)
  await selectNode(page, marker)
  await page.keyboard.press("Shift+ArrowRight")
  await expect(page.getByRole("status").filter({ hasText: productCopy.savedOffline })).toBeVisible(settled)
  await capture("tab-a-offline-edits")

  const north = Object.values(start).find((each) => each.name === "Column: North")
  await deepSelect(tabB, north.id)
  await openDesign(tabB)
  const opacity = tabB.locator("[data-design-panel]").getByRole("textbox", { name: designCopy.opacity, exact: true })
  await opacity.fill("50")
  await opacity.press("Enter")
  await expect.poll(async () => (await nodes())[north.id].opacity, settled).toBe(0.5)
  await tabB.keyboard.press("Escape")
  await retype(tabB, b, typedB)
  await retype(tabB, chartTitle.id, retitledB)
  await expect.poll(async () => plainWords((await nodes())[chartTitle.id].text.chars), settled).toBe(retitledB)
  expect((await nodes())[b].text.chars).toBe(typedB)
  note(
    "Tab A detached the chart, went offline, undid the detach, retyped a note and moved a marker; tab B dimmed a column inside the chart and retyped another note and the chart's title.",
  )

  await context.setOffline(false)
  await expect(page.getByRole("status").filter({ hasText: productCopy.saved })).toBeVisible(settled)
  await expect.poll(async () => (await nodes())[a].text.chars, settled).toBe(typedA)
  const after = await nodes()
  expect(after[b].text.chars, "tab B's words survive tab A's return").toBe(typedB)
  expect(plainWords(after[chartTitle.id].text.chars), "tab B's retyped chart title survives").toBe(retitledB)
  expect(after[marker].box.x, "tab A's move landed once").toBe(markerX + 10)
  expect(after[north.id].opacity, "tab B's dimmed column stays dimmed").toBe(0.5)
  expect(
    after[chart].origin ?? null,
    "tab A's offline undo did not link the chart again over tab B's dimmed column",
  ).toBeNull()
  await openDesign(page)
  await page.mouse.click(box.x + 8, box.y + box.height / 2)
  await expect(page.locator("[data-design-panel] [data-block-mark]"), "tab A shows the chart unlinked").toHaveCount(0)
  const typedOnce = Object.values(after).filter((each) => each.text?.chars === typedA)
  expect(typedOnce, "tab A's words landed once").toHaveLength(1)
  for (const tab of [page, tabB]) {
    await expect(tab.locator("[data-slide-box]").getByText(typedA, { exact: true })).toBeVisible(settled)
    await expect(tab.locator("[data-slide-box]").getByText(typedB, { exact: true })).toBeVisible(settled)
    await expect(tab.locator("[data-slide-box]").getByText(retitledB, { exact: true })).toBeVisible(settled)
  }
  expect(await shownWords(page)).toBe(await shownWords(tabB))
  await capture("tabs-agree")

  await pressUndo(page)
  await expect.poll(async () => (await nodes())[marker].box.x, settled).toBe(markerX)
  await pressUndo(tabB)
  await expect.poll(async () => plainWords((await nodes())[chartTitle.id].text.chars), settled).toBe(title)
  await expect.poll(async () => (await nodes())[a].text.chars).toBe(typedA)
  await expect(tabB.locator("[data-slide-box]").getByText(title, { exact: true })).toBeVisible(settled)
  await expect(page.locator("[data-slide-box]").getByText(title, { exact: true })).toBeVisible(settled)
  await expect.poll(async () => (await shownWords(page)) === (await shownWords(tabB)), settled).toBe(true)
  await capture("each-tab-undid")
  note(
    "Back online: no words lost from either tab, the move landed once, the chart stayed unlinked with tab B's dimmed column kept, both tabs show one deck, and each tab's Ctrl+Z took back its own last step.",
  )
  await tabB.context().close()
}
