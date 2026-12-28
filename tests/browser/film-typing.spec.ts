import { expect, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { editorCopy } from "../../apps/web/src/copy/editor-copy.ts"
import { formatCopy } from "../../apps/web/src/copy/format-copy.ts"
import { shortcutCopy } from "../../apps/web/src/copy/shortcut-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { emptyFilm, holds, opened, shot } from "./film-editor-page"

const script = `
const one = insert({ kind: "shot", name: "Loan", beats: 6, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Said", text: "Whose drill", size: 200, weight: "Bold", color: "${filmGrounds[1]}", box: { x: 300, y: 400, w: 1300, h: 280 } })
`

const editor = (page: Page) => page.locator("[data-text-editor]")

test("words typed in the picture are saved by a click beside it, and Undo never leaves others standing", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1200, height: 720 })
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  expect(made[0]?.text).toContain('"ok":true')
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Loan").focus()
  await page.keyboard.press(shortcutCopy.keyNames.Home)
  const saved = async () => doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
  const words = async () =>
    [...(await saved()).nodes.values()].flatMap((node) => doom.propOf(node, "text")?.chars ?? [])
  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const unit = stage.width / 1920
  const place = (x: number, y: number) => [stage.x + x * unit, stage.y + y * unit] as const
  const beside = () => page.mouse.click(stage.x - 12, stage.y + stage.height / 2)
  const picture = async () => (await page.locator("[data-film-stage]").screenshot()).toString("base64")
  await beside()
  await holds(page, [300, 400, 1300, 280], 0.05)
  const drill = await picture()
  const type = async (chars: string) => {
    await page.mouse.dblclick(...place(500, 520))
    await expect(editor(page)).toBeVisible()
    await page.mouse.dblclick(...place(1100, 520))
    await page.keyboard.type(chars)
    await expect(editor(page)).toHaveText(`Whose ${chars}`)
  }

  await page.keyboard.press("ArrowRight")
  await type("stuff")
  await beside()
  await expect(editor(page)).toHaveCount(0)
  await expect.poll(words).toEqual(["Whose stuff"])
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect.poll(words).toEqual(["Whose drill"])
  await beside()
  await expect.poll(picture).toBe(drill)

  await type("tent")
  await expect.poll(words).toEqual(["Whose tent"])
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(editor(page)).toHaveText("Whose drill")
  await expect(editor(page)).toBeFocused()
  await expect.poll(words).toEqual(["Whose drill"])
  await page.getByRole("button", { name: undoCopy.redo }).click()
  await expect(editor(page)).toHaveText("Whose tent")
  await page.getByRole("button", { name: undoCopy.undo }).click()
  await page.keyboard.press("Escape")
  await beside()
  await expect.poll(picture).toBe(drill)

  await type("bike")
  await page.locator("[data-aira-panel]").getByRole("textbox").click()
  await expect(editor(page)).toHaveCount(0)
  await expect.poll(words).toEqual(["Whose bike"])

  await page.locator("button[aria-pressed=false]", { hasText: editorCopy.panelDesign }).click()
  await expect(page.locator("[data-design-panel]").first()).toBeVisible()
  const now = (await page.locator("[data-film-stage]").boundingBox())!
  await page.mouse.dblclick(now.x + now.width / 4, now.y + now.height / 2)
  await expect(editor(page)).toBeVisible()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type("Whose kite")
  await page.getByRole("button", { name: formatCopy.named.italic }).click()
  await expect(editor(page)).toHaveCount(0)
  await expect
    .poll(async () => {
      const text = [...(await saved()).nodes.values()].flatMap((node) => doom.propOf(node, "text") ?? [])[0]!
      return [text.chars, doom.lookAt(text, 3).italic]
    })
    .toEqual(["Whose kite", true])
})

test("a word still being composed is kept wherever the click lands, and a refused text leaves the keyboard with Aira", async ({
  page,
  context,
  stack,
}) => {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  expect(made[0]?.text).toContain('"ok":true')
  await page.goto(`/s/${deck}`)
  await opened(page)
  const words = async () => {
    const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
    return [...view.nodes.values()].flatMap((node) => doom.propOf(node, "text")?.chars ?? [])
  }
  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const aira = page.locator("[data-aira-panel]").getByRole("textbox")
  const undo = page.getByRole("button", { name: undoCopy.undo })
  const beside = () => page.mouse.click(stage.x - 12, stage.y + stage.height / 2)
  const ime = await context.newCDPSession(page)
  const compose = async (text: string) => {
    await page.mouse.dblclick(stage.x + stage.width / 4, stage.y + stage.height / 2)
    await expect(editor(page)).toBeVisible()
    await page.keyboard.press("ControlOrMeta+a")
    await page.keyboard.type("Của ")
    await ime.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length })
    await expect(editor(page)).toHaveText(`Của ${text}`)
  }
  await compose("bạn")
  await beside()
  await expect(editor(page)).toHaveCount(0)
  await expect.poll(words).toEqual(["Của bạn"])
  await compose("mình")
  await aira.click()
  await expect(aira).toBeFocused()
  await expect.poll(words).toEqual(["Của mình"])
  await compose("tôi")
  await undo.click()
  await expect(editor(page)).toHaveText("Của")
  await beside()
  await expect.poll(words).toEqual(["Của "])

  let answer: () => void = () => undefined
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route(
    `**${doomRoutes.edit.path}`,
    async (route) => {
      const { edit } = route.request().postDataJSON() as { edit: { writes: readonly doom.Write[] } }
      const write = edit.writes.find(({ prop }) => prop === "text")!
      await held
      await route.fulfill({ json: { ok: false, refusal: "edit", refused: "stale", node: write.node, prop: "text" } })
    },
    { times: 1 },
  )
  await compose("ai")
  await aira.click()
  await page.keyboard.type("Make it ")
  answer()
  await expect(editor(page)).toHaveText("Của ai")
  await page.keyboard.type("bigger")
  await expect(aira).toHaveValue("Make it bigger")
  await beside()
  await expect.poll(words).toEqual(["Của ai"])
})
