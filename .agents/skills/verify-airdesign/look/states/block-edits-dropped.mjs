import { expect } from "@playwright/test"
import { productCopy } from "../../bin/product-copy.mjs"
import { connectOutsideAgent } from "../../journeys/aira-panel.mjs"
import { node, openDoomDeck, readDoom, savedNode } from "../doom-deck.mjs"

const rows = [
  ["Region", "Stores", "Sales"],
  ["North", "11", "48"],
  ["East", "22", "32"],
]

export async function drive(kit, proof = false) {
  const { page, capture, note } = kit
  const opened = await openDoomDeck(kit)
  const { deck, slide, cookie } = opened
  const call = await connectOutsideAgent(kit, cookie, "Table agent")
  const canvas = page.locator("[data-slide-box]")
  const initial = await readDoom(kit, opened)
  const placeholders = Object.values(initial.fold.nodes)
    .filter((layer) => layer.parent?.id === slide)
    .map((layer) => layer.id)
  const pasted = await call("execute", {
    deck,
    script: `
      remove({ targets: ${JSON.stringify(placeholders)} })
      insert({ parent: ${JSON.stringify(slide)}, kind: "text", textStyle: "title", text: "Store coverage", box: { x: 120, y: 90, w: 1680, h: 100 } })
      insert({ parent: ${JSON.stringify(slide)}, kind: "block", block: "table", box: { x: 120, y: 280 }, rows: ${JSON.stringify(rows)} })
    `,
  })
  expect(pasted).toMatchObject({ ok: true })
  const root = pasted.result
  await expect(canvas.getByText("11", { exact: true })).toBeVisible()
  const fold = (await readDoom(kit, opened)).fold
  const cell = Object.values(fold.nodes).find((layer) => layer.text?.chars === "11")
  expect(cell).toBeDefined()
  const where = await node(page, cell.id).boundingBox()
  expect(where).not.toBeNull()
  await page.keyboard.down("Control")
  await page.mouse.click(where.x + where.width / 2, where.y + where.height / 2)
  await page.keyboard.up("Control")
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-text-editor]")).toBeFocused()
  await page.keyboard.type("12")
  await page.keyboard.press("Escape")
  await expect.poll(async () => (await savedNode(kit, opened, cell.id))?.text?.chars).toBe("12")
  if (proof) await capture("cell-typed")

  const update = async (next) =>
    call("execute", {
      deck,
      script: `update({ target: ${JSON.stringify(root)}, props: { rows: ${JSON.stringify(next)} } })`,
    })
  await call("execute", { deck, script: `get({ target: ${JSON.stringify(root)} })` })
  const renamed = [["Region", "Active stores", "Sales"], ...rows.slice(1), ["West", "35", "94"]]
  const kept = await update(renamed)
  expect(kept).toMatchObject({ ok: true })
  await expect(canvas.getByText("West", { exact: true })).toBeVisible()
  if (proof) {
    await expect(node(page, cell.id)).toContainText("12")
    const saved = await savedNode(kit, opened, cell.id)
    expect(saved).toMatchObject({ name: "Active stores", text: { chars: "12" } })
    expect((await savedNode(kit, opened, saved.parent.id)).name).toBe("North")
    expect(kept.problems).not.toContainEqual(expect.objectContaining({ code: "block-edits-dropped" }))
    await capture("cell-kept")
    note(
      "The person typed 12 in North / Stores. The agent renamed the header and appended West in one update. The canvas and Postgres still hold 12 as the same layer under North / Active stores.",
    )
  }

  const removed = await update(renamed.filter(([label]) => label !== "North"))
  expect(removed).toMatchObject({ ok: true })
  await expect(canvas.getByText("North", { exact: true })).toHaveCount(0)
  const finding = removed.problems.find((each) => each.code === "block-edits-dropped")
  if (proof) expect(finding?.layers).toContain(cell.id)
  if (finding === undefined) return
  const notice = page.getByText(productCopy.blockEditsDropped, { exact: true })
  await expect(notice).toBeVisible()
  if (!proof) return
  await capture("drop-notice")
  note("Removing the North row reported the edited cell ID to the OAuth agent and showed the open editor a notice.")
  await page.getByRole("button", { name: productCopy.dismiss, exact: true }).click()
  await expect(notice).toHaveCount(0)
  await call("stop_run", { deck, runId: removed.runId })
  expect(await call("undo_run", { deck, runId: removed.runId })).toMatchObject({ ok: true })
  await expect(node(page, cell.id)).toContainText("12")
  expect((await savedNode(kit, opened, cell.id)).text.chars).toBe("12")
  await capture("dropped-edit-restored")
  note("Undoing the agent's removal restored the same cell and its typed content in the canvas and Postgres.")
}

export default { name: "block-edits-dropped", design: null, drive }
