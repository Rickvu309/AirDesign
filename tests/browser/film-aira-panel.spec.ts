import { readFile } from "node:fs/promises"
import { expect, type Locator, type Page } from "@playwright/test"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { emptyFilm, newPhoto, opened, openFilm, shot } from "./film-editor-page"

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
  const start = page.locator("[data-film-start]")
  const composer = side(page).getByRole("textbox")
  const waits = side(page).getByText(airaCopy.sendsWhenReady)
  stack.photos.hold()
  await start.locator("input").setInputFiles(jpeg("front.jpg", await newPhoto()))
  await start.locator("input").setInputFiles(jpeg("back.jpg", await newPhoto()))
  await expect(attached(page)).toHaveCount(2)
  await composer.fill("A kettle that sings")
  await side(page).getByRole("button", { name: filmCopy.start.brief }).click()
  await expect(composer).toHaveValue(`A kettle that sings\n\n${filmCopy.start.brief}`)
  await expect(waits).toBeVisible()
  await side(page).getByRole("button", { name: filmCopy.start.brief }).click()
  await composer.press("End")
  await composer.pressSequentially(" slowly")
  await expect(waits).toHaveCount(0)
  await composer.press("Enter")
  await expect(waits).toBeVisible()
  await start.getByRole("button", { name: filmCopy.photos.stop("front") }).click()
  await expect(waits).toHaveCount(0)
  await start.getByRole("button", { name: filmCopy.photos.stop("back") }).click()
  await expect(start.locator("[data-film-coming]")).toHaveCount(0)
  stack.photos.release()
  await expect(composer).toHaveValue(`A kettle that sings\n\n${filmCopy.start.brief} slowly`)

  const small = await readFile("tests/browser/fixtures/artemis-ii-hansen.jpg")
  await side(page)
    .locator("input[type=file]")
    .setInputFiles(Array.from({ length: 6 }, (_, index) => jpeg(`side-${String(index)}.jpg`, small)))
  await expect(attached(page)).toHaveCount(5)
  await expect(side(page).getByText(airaCopy.photosKept(5))).toBeVisible()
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
  await shot(page, "Out of the box").click()
  const target = side(page).getByText("Shot 1", { exact: true })
  await expect(target).toBeVisible()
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
