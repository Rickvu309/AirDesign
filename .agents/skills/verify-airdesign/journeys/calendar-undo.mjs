import { expect } from "@playwright/test"
import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { airaCopy, exportCopy, productCopy, slideListCopy, templateCopy } from "../bin/product-copy.mjs"
import { runPoppler } from "../bin/browser.mjs"
import { openDoomDeck, readDoom, slowPaint } from "../look/doom-deck.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"

const title = "Daily calendar readings"
const years = [
  ["2024", Array.from({ length: 366 }, (_, day) => day % 64)],
  ["2025", Array.from({ length: 365 }, (_, day) => day % 64)],
]
const insertedIds = (before, after) => Object.keys(after).filter((id) => !Object.hasOwn(before, id))
const values = (nodes) => Object.fromEntries(Object.entries(nodes).map(([id, { rev: _rev, ...value }]) => [id, value]))

async function askAira(kit, { action, tool, input, prompt, reply }) {
  const { aira, airaRoutes, page } = kit
  const id = `toolu_calendar_${action}`
  const answered = page.waitForRequest((request) => {
    if (new URL(request.url()).pathname !== airaRoutes.turn.path) return false
    const blocks = request.postDataJSON().messages.at(-1)?.content
    return Array.isArray(blocks) && blocks.some((block) => block.tool_use_id === id)
  })
  aira([
    { name: "add-calendar.sse", fill: { id, tool, input: JSON.stringify(JSON.stringify(input)).slice(1, -1) } },
    { name: "added-calendar.sse", fill: { reply } },
  ])
  const panel = page.locator("[data-editor-panel]")
  await panel.getByRole("textbox", { name: airaCopy.askAira }).fill(prompt)
  await page.keyboard.press("Enter")
  const result = (await answered)
    .postDataJSON()
    .messages.at(-1)
    .content.find((block) => block.tool_use_id === id)
  const answer = JSON.parse(result.content)
  expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true })
  await expect(panel.getByRole("log").getByText(reply, { exact: true })).toBeVisible(slowPaint)
  await expect(panel.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0, slowPaint)
  return answer
}

export default async function drive(kit) {
  const { page, capture, note } = kit
  await page.addInitScript(() => {
    window.print = () => {}
  })
  const opened = await openDoomDeck(kit)
  const { cookie, deck } = opened
  const call = await connectOutsideAgent(kit, cookie, "Calendar editor")
  const execute = (script) => call("execute", { deck, script })
  const saved = async () => (await readDoom(kit, opened)).fold.nodes
  const blank = await execute('insert({ kind: "slide" })')
  expect(blank, JSON.stringify(blank)).toMatchObject({ ok: true })
  const slide = blank.result
  await page.locator("[data-slide-entry]").nth(1).click()
  const before = await saved()
  const baseline = await execute("get()")
  expect(baseline).toMatchObject({ ok: true, result: { slides: [opened.slide, slide] } })

  const script = `insert({ kind: "block", block: "calendar-heat-map", parent: ${JSON.stringify(slide)}, title: ${JSON.stringify(title)}, years: ${JSON.stringify(years)} })`
  const inserted = await execute(script)
  expect(inserted, JSON.stringify(inserted)).toMatchObject({ ok: true })
  const placed = await saved()
  const calendar = insertedIds(before, placed)
  const days = calendar.filter((id) => placed[id].name?.startsWith("Day: "))
  expect(days).toHaveLength(731)
  const node = (id) => `[data-node="${id}"]`
  const inCalendar = calendar.map(node).join(", ")
  const canvases = page.locator("[data-slide-box], [data-slide-thumb]")
  await expect(canvases.locator(node(days[0]))).toHaveCount(2, slowPaint)
  expect(await execute(`get({ target: ${JSON.stringify(days[0])} })`)).toMatchObject({ ok: true })

  expect(await call("undo_run", { deck, runId: inserted.runId })).toMatchObject({ ok: true })
  await expect(canvases.locator(inCalendar)).toHaveCount(0, slowPaint)
  expect(await execute(`get({ target: ${JSON.stringify(days[0])} })`)).toMatchObject({ ok: false, refusal: "dead" })
  expect(await execute(`get({ find: ${JSON.stringify(title)} })`)).toMatchObject({ ok: true, result: { found: 0 } })
  expect(await execute("get()")).toMatchObject({
    ok: true,
    result: { slides: baseline.result.slides, layers: baseline.result.layers },
  })
  const view = await call("view_open", { deck })
  expect(view).toMatchObject({ ok: true })
  expect(Object.keys(view.fold.nodes).sort()).toEqual(Object.keys(before).sort())

  await page.getByRole("button", { name: templateCopy.share, exact: true }).click()
  await page.getByRole("tab", { name: templateCopy.exportTab }).click()
  await page.getByRole("dialog").getByRole("button", { name: exportCopy.action }).click()
  const print = page.locator("[data-print-page]")
  await expect(print).toHaveCount(2, slowPaint)
  await expect(print.locator(inCalendar)).toHaveCount(0)
  const pdfPath = join(dirname(await capture("calendar-undone")), "calendar-undone.pdf")
  await writeFile(pdfPath, await page.pdf({ preferCSSPageSize: true }))
  const pdfText = runPoppler("pdftotext", [pdfPath, "-"], { encoding: "utf8" })
  expect(pdfText).not.toContain(title)
  await page.evaluate(() => dispatchEvent(new Event("afterprint")))

  const other = await connectOutsideAgent(kit, cookie, "Another calendar editor")
  const redo = { deck, runId: inserted.runId, redo: true }
  expect(await other("undo_run", redo)).toMatchObject({ ok: false, refusal: "run-fenced" })
  const deckUrl = page.url()
  await page.goto("/")
  await expect.poll(() => call("get_app_state", {}), slowPaint).toMatchObject({ openDeck: null })
  const redone = await call("undo_run", redo)
  expect(redone, JSON.stringify(redone)).toMatchObject({ ok: true })
  expect(values(await saved())).toEqual(values(placed))
  await page.goto(deckUrl)
  await page.locator("[data-editor-ready]").waitFor()
  await page.locator("[data-slide-entry]").nth(1).click()
  await expect(canvases.locator(node(days[0]))).toHaveCount(2, slowPaint)
  expect(await call("undo_run", { deck, runId: inserted.runId })).toMatchObject({ ok: true })
  await expect(canvases.locator(inCalendar)).toHaveCount(0, slowPaint)

  await page.getByRole("button", { name: slideListCopy.deck.addSlide, exact: true }).click()
  await expect
    .poll(async () => Object.values(await saved()).filter((node) => node.type === "slide"), slowPaint)
    .toHaveLength(3)
  const after = await saved()
  expect(calendar.filter((id) => Object.hasOwn(after, id))).toHaveLength(0)
  note(
    "MCP undo removed the calendar from the editor, filmstrip, PDF, and agent reads. Its owner restored the same IDs and values with the editor closed. Another agent was refused. A second undo and a new edit left no calendar rows.",
  )

  await page.locator("[data-slide-entry]").nth(1).click()
  const airaInsert = await askAira(kit, {
    action: "insert",
    tool: "airdesign_execute",
    input: { deck, script, summary: "Add the two-year calendar" },
    prompt: "Add the two-year calendar.",
    reply: "I added the two-year calendar.",
  })
  const airaPlaced = await saved()
  const airaCalendar = insertedIds(after, airaPlaced)
  expect(airaCalendar.filter((id) => airaPlaced[id].name?.startsWith("Day: "))).toHaveLength(731)
  const run = { deck, runId: airaInsert.runId }
  await askAira(kit, {
    action: "undo",
    tool: "airdesign_undo_run",
    input: run,
    prompt: "Undo your calendar insert.",
    reply: "I removed the calendar.",
  })
  await expect.poll(async () => insertedIds(after, await saved()), slowPaint).toEqual([])
  await askAira(kit, {
    action: "redo",
    tool: "airdesign_undo_run",
    input: { ...run, redo: true },
    prompt: "Redo your calendar insert.",
    reply: "I restored the calendar.",
  })
  await expect.poll(async () => values(await saved()), slowPaint).toEqual(values(airaPlaced))
  note(
    "Aira called airdesign_undo_run to remove its calendar and set redo=true on the same tool to restore every ID and value.",
  )
}
