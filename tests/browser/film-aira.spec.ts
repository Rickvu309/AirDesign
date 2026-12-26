import { expect } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { emptyFilm, newPhoto, opened, shot } from "./film-editor-page"

const scripted = (id: string, input: object) => ({
  name: "scripted-tool.sse",
  fill: { id, name: "airdesign_execute", input: JSON.stringify(JSON.stringify(input)) },
})

test("a person gives a photo and one sentence, Aira waits for the photo, and its shots land in the film", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const start = page.locator("[data-film-start]")
  await expect(start.getByRole("heading", { name: filmCopy.start.title })).toBeVisible()
  const side = page.locator("[data-editor-panel]")
  const composer = side.getByRole("textbox")

  stack.photos.hold()
  await start.locator("input").setInputFiles({ name: "kettle.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  await expect(start.getByText(filmCopy.photos.cutting)).toBeVisible()
  await expect(side.getByText("kettle.jpg")).toBeVisible()
  const script = `const [photo] = get().photos
insert({ kind: "shot", name: "Boil", beats: 1, photo: photo.id })`
  stack.aira(scripted("toolu_film", { deck, summary: "Boil", script }), { name: "added-results-grid.sse" })
  await composer.fill("A kettle that sings")
  await composer.press("Enter")
  await expect(composer).toHaveValue("A kettle that sings")
  stack.photos.release()
  await expect(composer).toHaveValue("")

  await opened(page)
  await expect(shot(page, "Boil")).toBeVisible()
  await expect(start).toHaveCount(0)
  await shot(page, "Boil").click()
  await expect(side.getByText("Shot 1", { exact: true })).toBeVisible()
})
