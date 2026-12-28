import { expect } from "@playwright/test"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { emptyFilm, newPhoto, opened, shot } from "./film-editor-page"

const scripted = (id: string, input: object) => ({
  name: "scripted-tool.sse",
  fill: { id, name: "airdesign_execute", input: JSON.stringify(JSON.stringify(input)) },
})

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
variables({ name: "A kettle that sings" })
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
  await expect(page.getByRole("button", { name: "Rename film: A kettle that sings" })).toBeVisible()
  await shot(page, "Boil").click()
  await expect(side.getByText("Shot 1", { exact: true })).toBeVisible()
})
