import { expect } from "@playwright/test"
import { readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { runPoppler } from "../bin/browser.mjs"
import { colorCopy, exportCopy, fillCopy, fillWords, templateCopy } from "../bin/product-copy.mjs"
import { node, openDesign, openDoomDeck, readDoom, slowPaint } from "../look/doom-deck.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"

const first = "Germany brings in the most revenue"
const second = "Germany leads European revenue"
const navy = "1F4E79"
const savedNavy = colorCopy.hexName(navy.toLowerCase())
const navyChannels = [0, 2, 4].map((at) => Number.parseInt(navy.slice(at, at + 2), 16))

const fillsIn = (svg) =>
  [...svg.matchAll(/fill="rgb\(([\d.]+)%,\s*([\d.]+)%,\s*([\d.]+)%\)"/g)].map((match) =>
    match.slice(1).map((percent) => Math.round(Number(percent) * 2.55)),
  )

export default async function drive(kit) {
  const { page, capture, note } = kit
  await page.addInitScript(() => {
    window.print = () => {}
  })
  const opened = await openDoomDeck(kit)
  const { deck } = opened
  const call = await connectOutsideAgent(kit, opened.cookie, "Round trip agent")
  const execute = (script) => call("execute", { deck, script })
  const saved = async () => (await readDoom(kit, opened)).fold.nodes
  const canvas = page.locator("[data-slide-box]")

  const blank = await execute('insert({ kind: "slide" })')
  expect(blank, JSON.stringify(blank)).toMatchObject({ ok: true })
  const slide = blank.result
  await page.locator("[data-slide-entry]").nth(1).click()
  const before = await saved()
  const placed = await execute(
    `insert({ kind: "block", block: "bar", parent: ${JSON.stringify(slide)}, title: ${JSON.stringify(first)}, box: { x: 120, y: 120 } })`,
  )
  expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true })
  const block = placed.result
  await expect(canvas.getByText(first, { exact: true })).toBeVisible(slowPaint)
  const nodes = await saved()
  const bar = Object.values(nodes).find((each) => !Object.hasOwn(before, each.id) && each.name === "Bar: Germany")
  expect(bar, "the bar block has a filled layer").toBeDefined()
  await capture("agent-placed-bar")

  const box = await node(page, bar.id).boundingBox()
  const outline = page.locator(`[data-selection-outline="${bar.id}"]`)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  for (let depth = 0; depth < 3 && (await outline.count()) === 0; depth += 1)
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
  await expect(outline).toBeAttached()
  await openDesign(page)
  const field = page
    .locator(`[data-design-section="${fillCopy.section}"]`)
    .getByRole("group", { name: fillWords["paint.solid"], exact: true })
  await field.getByRole("button").first().click()
  const picker = page.locator("[data-color-picker]")
  const typed = picker.getByRole("textbox", { name: colorCopy.hex, exact: true })
  if ((await typed.count()) === 0) await picker.getByRole("button", { name: colorCopy.add, exact: true }).click()
  await typed.fill(navy)
  await typed.press("Enter")
  await page.keyboard.press("Escape")
  const fillOf = async () => (await saved())[bar.id]?.fills?.[0]?.color
  await expect.poll(fillOf, slowPaint).toBe(savedNavy)
  await capture("person-recoloured-bar")
  note(`The agent placed a bar block; the person recoloured one bar to ${colorCopy.hexName(navy)} in the Fill section.`)

  const changed = await execute(
    `update({ target: ${JSON.stringify(block)}, props: { title: ${JSON.stringify(second)} } })`,
  )
  expect(changed, JSON.stringify(changed)).toMatchObject({ ok: true })
  await expect(canvas.getByText(second, { exact: true })).toBeVisible(slowPaint)
  expect(await fillOf()).toBe(savedNavy)
  await capture("agent-changed-title")

  expect(await call("stop_run", { deck, runId: changed.runId })).toMatchObject({ ok: true })
  const undone = await call("undo_run", { deck, runId: changed.runId })
  expect(undone, JSON.stringify(undone)).toMatchObject({ ok: true })
  await expect(canvas.getByText(first, { exact: true })).toBeVisible(slowPaint)
  expect(await fillOf()).toBe(savedNavy)
  await page.locator("[data-editor-stage]").click({ position: { x: 20, y: 20 } })
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(fillOf, slowPaint).not.toBe(savedNavy)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(fillOf, slowPaint).toBe(savedNavy)
  await expect(canvas.getByText(first, { exact: true })).toBeVisible()
  await capture("undone-and-redone")
  note(
    "The agent's prop change kept the person's colour. undo_run took the title back and kept the colour; the person's undo and redo took the colour back and forth.",
  )

  await page.getByRole("button", { name: templateCopy.share, exact: true }).click()
  await page.getByRole("tab", { name: templateCopy.exportTab }).click()
  await page.getByRole("dialog").getByRole("button", { name: exportCopy.action }).click()
  await expect(page.locator("[data-print-page]")).toHaveCount(2, slowPaint)
  const pdfPath = join(dirname(await capture("round-trip-export")), "round-trip.pdf")
  await writeFile(pdfPath, await page.pdf({ preferCSSPageSize: true }))
  const text = runPoppler("pdftotext", [pdfPath, "-"], { encoding: "utf8" })
  expect(text).toContain(first)
  expect(text).not.toContain(second)
  const svgPath = join(dirname(pdfPath), "round-trip-slide.svg")
  runPoppler("pdftocairo", ["-svg", "-f", "2", "-l", "2", pdfPath, svgPath])
  const fills = fillsIn(await readFile(svgPath, "utf8"))
  const near = (fill) => fill.every((channel, at) => Math.abs(channel - navyChannels[at]) <= 1)
  expect(fills.some(near), `the PDF's slide paints the person's ${navy}; its fills: ${JSON.stringify(fills)}`).toBe(
    true,
  )
  await page.evaluate(() => dispatchEvent(new Event("afterprint")))
  note(`The PDF export holds the title after the agent's undo, "${first}", and paints the recoloured bar ${navy}.`)
}
