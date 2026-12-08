import { expect } from "@playwright/test"
import { packageBuild } from "../../../../../tooling/shared/package-build.mjs"
import { editor } from "../editor-screen.mjs"
import { accent, node, openDoomDeck, readDoom, spot } from "../doom-deck.mjs"

const frame = "lim:1"
const columns = 52
const dots = 2_600
const dotId = (at) => `lim:${String(at + 10)}`

async function seed(kit, opened) {
  const { orderKeyBetween } = await packageBuild(kit.repo, "@airdesign/doom")
  let key = null
  const at = (parent) => {
    key = orderKeyBetween(key, null)
    return { id: parent, at: key }
  }
  const writes = [
    { node: frame, prop: "type", value: "frame" },
    { node: frame, prop: "parent", value: at(opened.slide) },
    { node: frame, prop: "box", value: spot(660, 260, 600, 560) },
    ...Array.from({ length: dots }, (_, index) => [
      { node: dotId(index), prop: "type", value: "shape" },
      { node: dotId(index), prop: "parent", value: at(frame) },
      {
        node: dotId(index),
        prop: "box",
        value: spot(12 + (index % columns) * 11, 12 + Math.floor(index / columns) * 11, 6, 6),
      },
      { node: dotId(index), prop: "fills", value: accent },
    ]).flat(),
  ]
  const edit = { once: `look-limit-${String(Date.now())}`, author: { kind: "person", id: "other-tab" }, writes }
  const landed = await kit.post(kit.doomRoutes.edit, { deck: opened.deck, edit }, opened.cookie)
  if (landed.json.ok !== true) throw new Error(`seeding the layers was refused: ${JSON.stringify(landed.json)}`)
  await expect(node(opened.page, frame)).toBeAttached({ timeout: 30_000 })
}

async function drive(kit) {
  const { page } = kit
  const opened = await openDoomDeck(kit)
  await seed(kit, opened)
  const before = Object.keys((await readDoom(kit, opened)).fold.nodes).length
  await page.locator("[data-slide-box]").click({ position: { x: 20, y: 20 } })
  await page.keyboard.press("ControlOrMeta+a")
  await expect(page.locator(`[data-selection-outline="${frame}"]`)).toBeAttached()
  await page.keyboard.press("ControlOrMeta+c")
  await page.keyboard.press("ControlOrMeta+v")
  await page.evaluate(() => new Promise((done) => setTimeout(done, 400)))
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  const after = Object.keys((await readDoom(kit, opened)).fold.nodes).length
  kit.note?.(`layers on the server: ${String(before)} before the paste, ${String(after)} after`)
}

export default { name: "paste-past-limit", design: editor, drive }
