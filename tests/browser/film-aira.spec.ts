import { readFile } from "node:fs/promises"
import { expect } from "@playwright/test"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { clock, emptyFilm, newPhoto, opened, scripted, shot } from "./film-editor-page"

test("a new film is one message box: a person adds a picture and a sentence, and Aira makes the film beside it", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const start = page.locator("[data-film-start]")
  const side = page.locator("[data-editor-panel]")
  const composer = side.getByRole("textbox")
  const { opening } = filmCopy.start
  await expect(side.getByRole("heading", { name: opening.title })).toBeVisible()
  await expect(start).toBeHidden()
  await side.getByRole("button", { name: opening.ideas[0] }).click()
  await expect(composer).toHaveValue(opening.ideas[0])
  await expect(side.getByRole("button", { name: opening.ideas[0] })).toHaveCount(0)

  stack.photos.hold()
  await side
    .locator("input[type=file]")
    .setInputFiles({ name: "kettle.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  const added = side.getByRole("img", { name: "Kettle" })
  await expect(added).toBeVisible()
  const script = `const [photo] = get().photos
insert({ kind: "shot", name: "Boil", beats: 1, photo: photo.id })`
  stack.aira(scripted("toolu_film", { deck, summary: "Boil", script }), { name: "added-results-grid.sse" })
  await composer.fill("A kettle that sings")
  await composer.press("Enter")
  await expect(composer).toHaveValue("A kettle that sings")
  await expect(side.getByText(airaCopy.sendsWhenReady)).toBeVisible()
  stack.photos.release()
  await expect(composer).toHaveValue("")
  await expect(added).toHaveCount(0)
  await expect(side.getByRole("heading", { name: opening.title })).toHaveCount(0)

  await opened(page)
  await expect(shot(page, "Boil")).toBeVisible()
  await expect(start).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Rename video: A kettle that sings" })).toBeVisible()
})

test("a film Aira has just made plays once from its start, and rests where a later change can be seen", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const composer = page.locator("[data-editor-panel]").getByRole("textbox")
  const makes = (name: string, place: string, ground: string) =>
    scripted(`toolu_${name}`, {
      deck,
      summary: name,
      script: `insert({ kind: "shot", name: "${name}", beats: 2, ${place}ground: "${ground}" })`,
    })
  stack.aira(makes("Ending", "", filmGrounds[0]), makes("Opening", "after: null, ", filmGrounds[1]), {
    name: "added-results-grid.sse",
  })
  await composer.fill("A kettle that sings")
  await composer.press("Enter")

  await expect(shot(page, "Opening")).toBeVisible()
  await expect(clock(page)).toHaveText("0:01.9 / 0:02.0")
  await expect(page.getByRole("button", { name: filmCopy.play, exact: true })).toBeVisible()

  const lands = async (script: string) => stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  const box = "box: { x: 160, y: 120, w: 1200, h: 360 }"
  const said = `const said = insert({ parent: get().shots[1].id, kind: "text", name: "Said", text: "Hello", size: 300, ${box} })`
  await lands(`${said}; animate({ target: said, at: 1, for: 0.5, to: { opacity: 0 } })`)
  await expect(clock(page)).toHaveText(/^0:01\.[0-4]/)
  await expect(page.getByRole("button", { name: filmCopy.play, exact: true })).toBeVisible()
})

test("one phone screenshot stands in the middle while Aira works, and a name taken back stays back", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const start = page.locator("[data-film-start]")
  const side = page.locator("[data-editor-panel]")
  const composer = side.getByRole("textbox")
  await expect(side.getByRole("heading", { name: filmCopy.start.opening.title })).toBeVisible()
  const window = (await readFile("tests/browser/fixtures/airdesign-editor.png")).toString("base64")
  const phone = await page.evaluate(async (from) => {
    const image = new Image()
    image.src = `data:image/png;base64,${from}`
    await image.decode()
    const canvas = Object.assign(document.createElement("canvas"), { width: 390, height: 844 })
    canvas.getContext("2d")?.drawImage(image, 0, 0)
    return canvas.toDataURL("image/png").split(",")[1] ?? ""
  }, window)
  await side.locator("input[type=file]").setInputFiles({
    name: "Screenshot 2026-12-28 at 10.02.14.png",
    mimeType: "image/png",
    buffer: Buffer.from(phone, "base64"),
  })
  await expect(side.getByRole("img")).toBeVisible()
  stack.aira({ name: "scripted-text.sse", holdAfter: 3, fill: { text: JSON.stringify("Which one?") } })
  const held = stack.hold()
  await composer.fill("A kettle that sings")
  await composer.press("Enter")
  await held
  const picture = start.getByRole("img")
  await expect(picture).toBeVisible()
  const middle = async (part: typeof start) => {
    const box = await part.boundingBox()
    return box === null ? 0 : box.x + box.width / 2
  }
  await expect.poll(async () => Math.abs((await middle(picture)) - (await middle(start)))).toBeLessThan(2)
  expect((await picture.boundingBox())?.height).toBeGreaterThan(300)
  await expect(start.locator("[data-tiles]")).toBeVisible()
  stack.release()

  const renamed = (name: string) => page.getByRole("button", { name: `Rename video: ${name}` })
  await expect(renamed("A kettle that sings")).toBeVisible()
  await expect(composer).toHaveValue("")
  await expect(side.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(start.locator("[data-tiles]")).toHaveCount(0)
  await start.click({ position: { x: 5, y: 5 } })
  await page.keyboard.press("ControlOrMeta+z")
  await expect(renamed("Blank video")).toBeVisible()
  await page.reload()
  await expect(start.getByRole("img")).toBeVisible()
  await expect(renamed("Blank video")).toBeVisible()
})
