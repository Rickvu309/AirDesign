import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type Locator } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { emptyFilm, newPhoto, opened, shot } from "./film-editor-page"

const script = (photo: string) => `
const one = insert({ kind: "shot", name: "Today", beats: 4, ground: "${filmGrounds[0]}" })
const phone = insert({ parent: one, kind: "shape", shape: "rect", name: "Phone", fill: { image: "${photo}" }, box: { x: 200, y: 140, w: 600, h: 800 } })
insert({ parent: one, kind: "shape", shape: "rect", name: "Behind", fill: { image: "${photo}" }, box: { x: 1200, y: 400, w: 200, h: 200 } })
insert({ parent: one, kind: "text", name: "Said", text: "Due today", size: 80, box: { x: 1100, y: 100, w: 600, h: 120 } })
insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 1100, y: 300, w: 500, h: 400 } })
animate({ target: phone, at: 0, for: 1, from: { y: 300 } })
`

const carry = (stage: Locator, kinds: readonly string[], at: readonly [number, number], photo: Buffer) =>
  stage.evaluate(
    (element, { kinds, at: [x, y], bytes }) => {
      const box = element.getBoundingClientRect()
      const [clientX, clientY] = [box.x + (x / 1920) * box.width, box.y + (y / 1080) * box.height]
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([new Uint8Array(bytes)], "today.jpg", { type: "image/jpeg" }))
      const on = document.elementFromPoint(clientX, clientY)!
      for (const kind of kinds)
        on.dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer, clientX, clientY }))
    },
    { kinds, at, bytes: [...photo] },
  )

test("a new screenshot dropped on an old one takes its place with its moves, and anywhere else it goes to Aira", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deckRoutes, doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const bytes = await readFile("tests/browser/fixtures/cliff-beach.jpg")
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: bytes.length, sha256 }, cookie))
    .json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: script(sha256) }, cookie)
  expect(made[0]?.text).toContain('"ok":true')
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Today").focus()
  await page.keyboard.press("End")

  const phone = async () => {
    const { json } = await stack.post(doomRoutes.open.path, { deck }, cookie)
    const node = [...doom.readFold(json.fold)!.nodes.values()].find((each) => doom.propOf(each, "name") === "Phone")
    return { fills: JSON.stringify(doom.propOf(node, "fills")), motion: (node as Partial<doom.Props>).motion }
  }
  const was = await phone()
  expect(was.fills).toContain(sha256)
  const stage = page.locator("[data-film-stage]")
  const over = page.locator("[data-film-drop]")
  const attached = page.locator(`[data-editor-panel] ul[aria-label="${airaCopy.attachedFiles}"] > li`)
  const fresh = await newPhoto()

  await carry(stage, ["dragenter", "dragover"], [1350, 500], fresh)
  await expect(over).toHaveText(filmCopy.start.drop)
  await expect(async () => {
    await carry(stage, ["dragover"], [500, 500], fresh)
    await expect(over).toHaveText(filmCopy.screens.drop, { timeout: 500 })
    await expect(page.locator("[data-screen-aimed]")).toBeVisible({ timeout: 500 })
  }).toPass()
  await carry(stage, ["drop"], [500, 500], fresh)
  await expect(page.getByText(filmCopy.screens.swapped)).toBeVisible()
  await expect(over).toHaveCount(0)
  await expect.poll(async () => (await phone()).fills).not.toContain(sha256)
  expect((await phone()).motion).toEqual(was.motion)
  await expect(attached).toHaveCount(0)
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect.poll(phone).toEqual(was)

  let answer = () => {}
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route(`**${deckRoutes.photoSwap.path}`, async (route) => {
    await held
    await route.fulfill({ json: { ok: false, refusal: "unsplit" } })
  })
  await carry(stage, ["dragenter", "dragover", "drop"], [500, 500], await newPhoto())
  await expect(over).toHaveText(filmCopy.screens.swapping)
  await carry(stage, ["dragenter", "dragover"], [500, 500], fresh)
  await expect(over).toHaveText(filmCopy.start.drop)
  await carry(stage, ["dragleave"], [500, 500], fresh)
  const box = (await stage.boundingBox())!
  await page.mouse.dblclick(box.x + (1200 / 1920) * box.width, box.y + (150 / 1080) * box.height)
  const editor = page.locator("[data-text-editor]")
  await expect(editor).toBeFocused()
  answer()
  await expect(page.getByText(filmCopy.screens.unsplit)).toBeVisible()
  await expect(attached).toHaveCount(1)
  await expect(editor).toBeFocused()
  await page.keyboard.press("Escape")
  await carry(stage, ["dragenter", "dragover", "drop"], [1350, 500], await newPhoto())
  await expect(attached).toHaveCount(2)
  expect(await phone()).toEqual(was)
})
