import { expect } from "@playwright/test"
import { colorCopy, fillCopy, fillWords } from "../../bin/product-copy.mjs"
import { node, openDesign, readDoom, slowPaint } from "../../look/doom-deck.mjs"

export const layerNamed = (nodes, name) => {
  const found = Object.values(nodes).filter((each) => each.name === name)
  if (found.length !== 1) throw new Error(`expected one layer named ${name}, found ${String(found.length)}`)
  return found[0]
}

export const folded = async (kit, opened) => (await readDoom(kit, opened)).fold.nodes

export const plainWords = (chars) => chars.replaceAll("**", "")

export async function deepSelect(page, id) {
  const box = await node(page, id).boundingBox()
  if (box === null) throw new Error(`layer ${id} is not painted`)
  const outline = page.locator(`[data-selection-outline="${id}"]`)
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.click(x, y)
  for (let depth = 0; depth < 3 && (await outline.count()) === 0; depth += 1) await page.mouse.dblclick(x, y)
  await expect(outline).toBeAttached()
}

export async function selectBlock(page, id, words) {
  const box = await node(page, id).getByText(words, { exact: true }).boundingBox()
  if (box === null) throw new Error(`the words ${words} are not painted`)
  await page.mouse.click(box.x + 8, box.y + box.height / 2)
  await expect(page.locator(`[data-selection-outline="${id}"]`)).toBeAttached()
}

export async function typeFill(page, hex) {
  await openDesign(page)
  const field = page
    .locator(`[data-design-section="${fillCopy.section}"]`)
    .getByRole("group", { name: fillWords["paint.solid"], exact: true })
  await field.getByRole("button").first().click()
  const picker = page.locator("[data-color-picker]")
  const typed = picker.getByRole("textbox", { name: colorCopy.hex, exact: true })
  if ((await typed.count()) === 0) await picker.getByRole("button", { name: colorCopy.add, exact: true }).click()
  await typed.fill(hex)
  await typed.press("Enter")
  await page.keyboard.press("Escape")
}

export async function retype(page, id, words) {
  const box = await node(page, id).boundingBox()
  if (box === null) throw new Error(`layer ${id} is not painted`)
  const editor = page.locator("[data-text-editor]")
  for (let depth = 0; depth < 4 && (await editor.count()) === 0; depth += 1)
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2)
  await expect(editor).toBeAttached()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type(words)
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await expect(editor).toHaveCount(0)
}

export async function dragGrip(page, grip, to) {
  const handle = page.locator(`[data-grip="${grip}"]`).first()
  const box = await handle.boundingBox()
  if (box === null) throw new Error(`no ${grip} grip`)
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(to.x ?? x, to.y ?? y, { steps: 12 })
  await page.mouse.up()
}

export async function pressUndo(page, redo = false) {
  await page.locator("[data-editor-stage]").click({ position: { x: 20, y: 20 } })
  await page.keyboard.press(redo ? "ControlOrMeta+Shift+z" : "ControlOrMeta+z")
}

export const settled = slowPaint
