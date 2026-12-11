import { expect } from "@playwright/test"
import { blockCopy, colorCopy, designCopy } from "../bin/product-copy.mjs"
import { node, openDoomDeck, slidePoint } from "../look/doom-deck.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"
import {
  deepSelect,
  dragGrip,
  folded,
  layerNamed,
  plainWords,
  pressUndo,
  retype,
  selectBlock,
  settled,
  typeFill,
} from "./parts/by-hand.mjs"

const title = "North-western Germany leads the meal kit market"
const regions = [
  "North-western Germany",
  "Southern Germany and Austria",
  "Switzerland",
  "Benelux countries",
  "Nordic markets",
  "France",
]
const firstRows = regions.map((name, at) => [name, [58, 14, 9, 12, 8, 11][at]])
const nextRows = regions.map((name, at) => [name, [61, 17, 9, 12, 8, 11][at]])
const [leader, picked, small] = [regions[0], regions[1], regions[2]]
const orange = "E07A1F"
const typedLabel = "14 pts"

export default async function drive(kit) {
  const { page, capture, note } = kit
  const opened = await openDoomDeck(kit)
  const { deck } = opened
  const call = await connectOutsideAgent(kit, opened.cookie, "Chart agent")
  const placed = await call("execute", {
    deck,
    script: `const slide = insert({ kind: "slide" }); insert({ kind: "block", block: "column", parent: slide, title: ${JSON.stringify(title)}, rows: ${JSON.stringify(firstRows)}, box: { x: 120, y: 280, w: 1280 } })`,
  })
  expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true, problems: [] })
  const block = placed.result
  expect(await call("stop_run", { deck, runId: placed.runId })).toMatchObject({ ok: true })
  await page.locator("[data-slide-entry]").nth(1).click()
  await expect(node(page, block).getByText(title, { exact: true })).toBeVisible(settled)

  const nodes = () => folded(kit, opened)
  const linked = async () => (await nodes())[block]?.origin != null
  const start = await nodes()
  const bar = layerNamed(start, `Column: ${picked}`)
  const label = layerNamed(start, `Value: ${picked}`)
  const width = async () => (await nodes())[block].box.w
  const startWidth = start[block].box.w
  const columnHeights = async () => {
    const all = await nodes()
    const heights = []
    for (const [name] of nextRows) {
      const box = await node(page, layerNamed(all, `Column: ${name}`).id).boundingBox()
      heights.push(box?.height ?? 0)
    }
    return heights
  }

  await deepSelect(page, bar.id)
  await typeFill(page, orange)
  const fillOf = async () => (await nodes())[bar.id]?.fills?.[0]?.color
  await expect
    .poll(fillOf, { ...settled, message: `the colour the person typed, ${orange}, is saved exactly` })
    .toBe(colorCopy.hexName(orange.toLowerCase()))
  expect(await linked(), "a person's typed colour inside the chart keeps it linked to its data").toBe(true)
  await capture("person-recoloured-bar")

  const opacity = page.locator("[data-design-panel]").getByRole("textbox", { name: designCopy.opacity, exact: true })
  await expect(opacity, "the faded bar shows its opacity, so the person sees why it paints pale").toHaveValue("46")
  await opacity.fill("100")
  await opacity.press("Enter")
  await expect.poll(async () => (await nodes())[bar.id]?.opacity ?? 1, settled).toBe(1)
  expect(await linked(), "an opacity set inside the chart keeps it linked to its data").toBe(true)
  expect((await nodes())[bar.id]?.hand?.opacity, "the opacity is marked as the person's own").toBe(true)
  await expect(page.getByText(blockCopy.detached("column"))).toHaveCount(0)
  await capture("person-opacity-kept")
  await pressUndo(page)
  await expect.poll(async () => (await nodes())[bar.id]?.opacity, settled).toBe(0.46)
  expect(await linked()).toBe(true)
  note("Opacity showed 46%; setting 100% kept the chart linked with no notice, and undo put 46% back.")

  await retype(page, label.id, typedLabel)
  await expect.poll(async () => (await nodes())[label.id]?.text?.chars, settled).toBe(typedLabel)
  expect(await linked()).toBe(true)
  await capture("person-retyped-label")

  await selectBlock(page, block, title)
  const far = await slidePoint(page, 120 + 700, 0)
  await dragGrip(page, "right", { x: far.x })
  await expect.poll(width, settled).not.toBe(startWidth)
  const held = await width()
  expect(held, "a drag far past the fit lands no narrower than the content needs").toBeGreaterThan(700)
  const crushed = await call("execute", { deck, script: `get({ target: ${JSON.stringify(block)} })` })
  expect(crushed.result.problems, `the chart held at ${String(held)} px is one its content fits`).toEqual([])
  await capture("person-resized-past-fit")
  const back = await slidePoint(page, 120 + startWidth, 0)
  await dragGrip(page, "right", { x: back.x })
  await expect.poll(width, settled).not.toBe(held)
  const restored = await width()
  expect(Math.abs(restored - startWidth)).toBeLessThan(4)
  expect(await linked()).toBe(true)
  await capture("person-resized-back")

  const reread = await call("execute", { deck, script: `get({ target: ${JSON.stringify(block)} })` })
  expect(reread).toMatchObject({ ok: true })
  const changed = await call("execute", {
    deck,
    runId: reread.runId,
    script: `update({ target: ${JSON.stringify(block)}, props: { rows: ${JSON.stringify(nextRows)} } })`,
  })
  expect(changed, JSON.stringify(changed)).toMatchObject({ ok: true })
  expect(changed.problems.map(({ code }) => code)).toContain("stale-number")
  expect(await call("stop_run", { deck, runId: changed.runId })).toMatchObject({ ok: true })
  await expect(node(page, layerNamed(await nodes(), `Value: ${leader}`).id)).toHaveText("61", settled)
  const after = await nodes()
  expect(after[block].origin, "the chart is still linked to its data").not.toBeNull()
  expect(after[bar.id]?.fills?.[0]?.color).toBe(colorCopy.hexName(orange.toLowerCase()))
  expect(after[label.id]?.text?.chars).toBe(typedLabel)
  expect(plainWords(layerNamed(after, `Value: ${small}`).text.chars)).toBe("9")
  const heights = await columnHeights()
  const perUnit = heights.map((each, at) => each / nextRows[at][1])
  for (const each of perUnit)
    expect(
      Math.abs(each / perUnit[0] - 1),
      `the columns lie about their values: drawn ${JSON.stringify(heights.map(Math.round))} px tall for ${JSON.stringify(nextRows.map(([, value]) => value))}`,
    ).toBeLessThan(0.02)
  const read = await call("execute", { deck, script: `get({ target: ${JSON.stringify(block)} })` })
  expect(
    read.result.problems.map(({ code }) => code),
    "the box the person left is one the content fits, and only the typed label is named",
  ).toEqual(["stale-number"])
  await capture("agent-changed-data")
  note(
    `The agent's data change kept the person's colour and typed label, printed 61 and 9, drew columns ${JSON.stringify(heights.map(Math.round))} px tall for ${nextRows.map(([, value]) => value).join(", ")}, and named "${typedLabel}" stale-number.`,
  )

  const fresh = async () => {
    const all = await nodes()
    const drawn = await columnHeights()
    const unit = drawn[0] / nextRows[0][1]
    return (
      drawn.every((each, at) => Math.abs(each / (nextRows[at][1] * unit) - 1) < 0.02) &&
      plainWords(layerNamed(all, `Value: ${leader}`).text.chars) === "61"
    )
  }
  const walk = [
    ["the resize back", async (now) => now[block].box.w === held],
    ["the resize past the fit", async (now) => now[block].box.w === startWidth],
    [
      "the typed label",
      async (now) =>
        now[label.id]?.hand?.["text.chars"] !== true && plainWords(now[label.id]?.text?.chars ?? "") === "17",
    ],
    [
      "the recolour",
      async (now) =>
        now[bar.id]?.hand?.fills !== true && now[bar.id]?.fills?.[0]?.color !== colorCopy.hexName(orange.toLowerCase()),
    ],
  ]
  for (const [step, undone] of walk) {
    await pressUndo(page)
    await expect
      .poll(async () => undone(await nodes()), { ...settled, message: `Ctrl+Z takes back ${step}` })
      .toBe(true)
    expect(await fresh(), `after undoing ${step} the bars and printed numbers still follow the agent's data`).toBe(true)
    expect(await linked(), `after undoing ${step} the chart is still linked to its data`).toBe(true)
  }
  await capture("undone-to-the-first")
  note(
    "Ctrl+Z took back the resize back, the resize past the fit, the typed label and the recolour, one at a time; the chart stayed linked, the label printed 17 again and the agent's data stayed drawn.",
  )
}
