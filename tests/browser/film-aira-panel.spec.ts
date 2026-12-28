import { readFile } from "node:fs/promises"
import { expect, type Locator, type Page } from "@playwright/test"
import { airaCopy, airaFileCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, emptyFilm, newPhoto, opened, openFilm, shot } from "./film-editor-page"

const jpeg = (name: string, buffer: Buffer) => ({ name, mimeType: "image/jpeg", buffer })
const side = (page: Page) => page.locator("[data-editor-panel]")
const attached = (page: Page) => side(page).locator(`ul[aria-label="${airaCopy.attachedFiles}"] > li`)

const drag = (on: Locator, kinds: readonly string[], photo?: Buffer) =>
  on.evaluate(
    (element, { kinds, bytes }) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([new Uint8Array(bytes)], "kettle.jpg", { type: "image/jpeg" }))
      for (const kind of kinds)
        element.dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer }))
    },
    { kinds, bytes: [...(photo ?? [])] },
  )

test("a message that waits for a photo keeps the person's words, stops when they change it, and carries every photo", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const composer = side(page).getByRole("textbox")
  const waits = side(page).getByText(airaCopy.sendsWhenReady)
  const files = side(page).locator("input[type=file]")
  stack.photos.hold()
  await files.setInputFiles([jpeg("front.jpg", await newPhoto()), jpeg("rear.jpg", await newPhoto())])
  const tray = side(page).locator("[data-film-tray-picture]")
  await expect(tray).toHaveCount(2)
  await composer.fill("A kettle that sings")
  await composer.press("Enter")
  await expect(waits).toBeVisible()
  await composer.pressSequentially(" slowly")
  await expect(waits).toHaveCount(0)
  await expect(composer).toHaveValue("A kettle that sings slowly")
  await side(page)
    .getByRole("button", { name: filmCopy.start.remove("Front") })
    .click()
  await expect(tray).toHaveCount(1)
  stack.photos.release()
  await expect(tray.getByText(filmCopy.photos.cutting)).toHaveCount(0)
  await expect(composer).toHaveValue("A kettle that sings slowly")
  await page.reload()
  await expect(tray).toHaveCount(1)
  await side(page)
    .getByRole("button", { name: filmCopy.start.remove("Rear") })
    .click()
  await expect(tray).toHaveCount(0)

  const small = await readFile("tests/browser/fixtures/artemis-ii-hansen.jpg")
  await side(page)
    .locator("input[type=file]")
    .setInputFiles(Array.from({ length: 6 }, (_, index) => jpeg(`side-${String(index)}.jpg`, small)))
  await expect(side(page).getByText(airaCopy.photosKept(5))).toBeVisible()
  await expect(tray).toHaveCount(1)
})

test("Aira's panel keeps its own keys and drops, and points at the shot on the stage", async ({
  page,
  context,
  stack,
}) => {
  const deck = await openFilm(page, context, stack)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(`/s/${deck}`)
  await opened(page)
  const shots = page.locator("[data-film-shot]")
  const target = side(page).getByText(airaFileCopy.motion.targetSlide(1), { exact: true })
  await shot(page, "Out of the box").click()
  await expect(target).toHaveCount(0)
  await shot(page, "Out of the box").click({ button: "right" })
  await page.getByRole("menuitem", { name: filmCopy.touch.ask }).click()
  await expect(target).toBeVisible()
  await expect(side(page).getByRole("textbox")).toBeFocused()
  const clip = side(page).getByRole("button", { name: airaCopy.attachFiles })
  await clip.press("Backspace")
  await clip.press("End")
  await expect(target).toBeVisible()
  await expect(shots).toHaveCount(2)
  await shot(page, "Out of the box").press("End")
  await expect(target).toHaveCount(0)

  const ruler = (await page.locator("[data-film-timeline] ol").boundingBox())!
  await page.mouse.move(ruler.x + 4, ruler.y - 6)
  await page.mouse.down()
  await expect(shot(page, "Out of the box")).toHaveAttribute("aria-current", "true")
  const cookie = (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join("; ")
  const script = `insert({ kind: "shot", name: "Alone", beats: 1, photo: "box" })`
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await expect(shot(page, "Alone")).toBeVisible()
  await expect(shot(page, "Out of the box")).toHaveAttribute("aria-current", "true")
  await page.mouse.up()

  const panel = side(page).locator("[data-aira-panel]")
  const over = page.locator("[data-film-drop]")
  const stage = page.locator("[data-film-stage]")
  await drag(stage, ["dragenter"])
  await expect(over).toBeVisible()
  await drag(panel, ["dragenter"])
  await drag(stage, ["dragleave"])
  await drag(panel, ["dragover", "drop"], await newPhoto())
  await expect(over).toHaveCount(0)
  await expect(attached(page)).toHaveCount(1)
})

const bill = `
const one = insert({ kind: "shot", name: "Bill", beats: 5, ground: "${filmGrounds[0]}" })
const said = insert({ parent: one, kind: "text", name: "Said", text: "Due today", size: 200, weight: "Bold", box: { x: 200, y: 400, w: 1500, h: 280 } })
animate({ target: said, at: 3, for: 0.5, to: { opacity: 0 } })
insert({ kind: "shot", name: "Settled", beats: 2, ground: "${filmGrounds[1]}" })
`

test("a message whose picture can't be uploaded stays in the box and isn't sent without it", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  let asked = 0
  await page.route(`**${airaRoutes.turn.path}`, (route) => {
    asked += 1
    return route.abort()
  })
  let refuse = () => {}
  const refused = new Promise<void>((resolve) => (refuse = resolve))
  await page.route("**/decks/media/upload", (route) => refused.then(() => route.abort()))
  await side(page)
    .locator("input[type=file]")
    .setInputFiles([jpeg("front.jpg", await newPhoto())])
  await expect(side(page).locator("[data-film-tray-picture]")).toHaveCount(1)
  const composer = side(page).getByRole("textbox")
  await composer.fill("A kettle that sings")
  await composer.press("Enter")
  await expect(side(page).getByText(airaCopy.sendsWhenReady)).toBeVisible()
  refuse()
  await expect(page.getByText(filmCopy.photos.refused.unsent)).toBeVisible()
  await expect(side(page).getByText(airaCopy.sendsWhenReady)).toHaveCount(0)
  await expect(composer).toHaveValue("A kettle that sings")
  expect(asked).toBe(0)
})

test("a message about a thing in the picture carries its name, its shot and the moment, and only once", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script: bill }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await shot(page, "Bill").focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowRight")
  await expect(clock(page)).toHaveText(/^0:01\.0/)

  const stage = (await page.locator("[data-film-stage]").boundingBox())!
  const chip = side(page).locator("form [data-aira-target]")
  await expect(async () => {
    await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height / 2)
    await expect(chip).toHaveText("Due today", { timeout: 500 })
  }).toPass()
  stack.aira({ name: "scripted-text.sse", fill: { text: JSON.stringify("Harder now.") } })
  const composer = side(page).getByRole("textbox")
  await composer.click()
  await page.keyboard.type(filmCopy.starters.thing[0])
  const [turn] = await Promise.all([page.waitForRequest(`**${airaRoutes.turn.path}`), page.keyboard.press("Enter")])
  expect(turn.postData()).toContain(String.raw`\"playhead\":{\"second\":1,\"beat\":2}`)
  await expect(side(page).getByText("Harder now.")).toBeVisible()
  await expect(chip).toHaveCount(0)
  const outline = page.locator("[data-selection-outline]")
  const lookAt = async (name: string, share: number) => {
    const tile = (await shot(page, name).boundingBox())!
    await page.mouse.click(tile.x + tile.width * share, tile.y + tile.height * 0.8)
  }
  await expect(outline).toHaveCount(0)
  await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height / 2)
  await expect(outline).toBeVisible()
  await chip.getByRole("button", { name: airaCopy.removeTarget }).click()
  await expect(chip).toHaveCount(0)
  await lookAt("Settled", 0.5)
  await expect(shot(page, "Settled")).toHaveAttribute("aria-current", "true")
  await lookAt("Bill", 0.4)
  await expect(outline).toBeVisible()
  await expect(chip).toHaveCount(0)
  await page.getByRole("button", { name: filmCopy.touch.ask }).click()
  await expect(composer).toBeFocused()
  await expect(chip).toHaveText("Due today")
  await lookAt("Bill", 0.9)
  await expect(outline).toHaveCount(0)
  await expect(chip).toHaveCount(0)
  await lookAt("Bill", 0.4)
  await expect(chip).toHaveText("Due today")

  const stagePicture = page.locator("[data-film-stage]")
  stack.aira({ name: "scripted-text.sse", holdAfter: 3, fill: { text: JSON.stringify("Working on it.") } })
  const held = stack.hold()
  await composer.fill("Louder")
  await composer.press("Enter")
  await held
  await expect(chip).toHaveCount(0)
  await drag(stagePicture, ["dragenter"])
  await expect(page.locator("[data-film-drop]")).toHaveText(filmCopy.start.drop)
  await drag(stagePicture, ["drop"], await newPhoto())
  await expect(page.locator("[data-film-drop]")).toHaveCount(0)
  await expect(page.getByText(filmCopy.start.later)).toBeVisible()
  await expect(attached(page)).toHaveCount(0)
  stack.release()
  await expect(attached(page)).toHaveCount(1)

  stack.photos.hold()
  await drag(stagePicture, ["drop"], await newPhoto())
  await composer.fill("Calmer music")
  await composer.press("Enter")
  await expect(side(page).getByText(airaCopy.sendsWhenReady)).toBeVisible()
  await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height / 2)
  await expect(chip).toHaveText("Due today")
  const [whole] = await Promise.all([
    page.waitForRequest(`**${airaRoutes.turn.path}`),
    Promise.resolve(stack.photos.release()),
  ])
  expect(whole.postDataJSON().messages.at(-1).content).toEqual(
    expect.not.arrayContaining([expect.objectContaining({ text: expect.stringContaining("playhead") })]),
  )
  await expect(chip).toHaveText("Due today")
})
