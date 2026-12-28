import { readFile } from "node:fs/promises"
import { expect } from "@playwright/test"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { emptyFilm, newPhoto } from "./film-editor-page"

const video = {
  kind: "video",
  type: "video/mp4",
  seconds: 1,
  width: 320,
  height: 180,
  sound: false,
}

const recording = async (name: string) => ({
  name,
  mimeType: "video/mp4",
  buffer: await readFile("tests/browser/fixtures/recording.mp4"),
})

test("the first picture of a recording stands in the empty side until the first shot lands", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.route("**/decks/film/upload", (route) => route.fulfill({ json: { ok: true, file: video } }))
  await page.goto(`/s/${deck}`)
  const side = page.locator("[data-editor-panel]")
  await expect(side.getByRole("heading", { name: filmCopy.start.opening.title })).toBeVisible()
  const files = side.locator("input[type=file]")
  const remove = (name: string) => side.getByRole("button", { name: airaCopy.removeFile(name) })
  for (const name of ["Not this one.mp4", "Tour of the app.mp4"]) {
    await files.setInputFiles(await recording(name))
    await remove(name).click()
  }
  await files.setInputFiles(await recording("Tour of the app.mp4"))
  await expect(remove("Tour of the app.mp4")).toBeVisible()
  const picture = page.locator("[data-film-start]").getByRole("img")
  stack.aira({ name: "scripted-text.sse", holdAfter: 3, fill: { text: JSON.stringify("Which one?") } })
  const held = stack.hold()
  const composer = side.getByRole("textbox")
  await composer.fill("Show the tour")
  await composer.press("Enter")
  await held
  await expect(picture).toBeVisible()
  await expect(page.locator("[data-film-coming]")).toHaveCount(0)
  expect((await picture.boundingBox())?.width).toBeGreaterThan(300)
  stack.release()
})

test("the picture of the site a person names stands in the empty side, leaves no broken one, and makes way for their own", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const { deck } = await emptyFilm(page, context, stack)
  await page.route("**/decks/film/upload", (route) => route.fulfill({ json: { ok: true, file: video } }))
  const pages: unknown[] = []
  const data = (await readFile("tests/browser/fixtures/airdesign-editor.png")).toString("base64")
  await page.route("**/logos/site", (route) => {
    pages.push(route.request().postDataJSON())
    const first = { ok: true, picture: { type: "image/png", data } }
    return route.fulfill({ json: pages.length === 1 ? first : { ok: false, refusal: "limit" } })
  })
  await page.goto(`/s/${deck}`)
  const side = page.locator("[data-editor-panel]")
  const composer = side.getByRole("textbox")
  const pictures = page.locator("[data-film-start]").getByRole("img")
  await expect(side.getByRole("heading", { name: filmCopy.start.opening.title })).toBeVisible()
  stack.aira({ name: "scripted-text.sse", holdAfter: 3, fill: { text: JSON.stringify("Which one?") } })
  const held = stack.hold()
  await composer.fill("Make a launch video for kettle.example.com, please")
  await composer.press("Enter")
  await held
  await expect(pictures).toHaveAttribute("alt", "kettle.example.com")
  expect((await pictures.boundingBox())?.width).toBeGreaterThan(500)
  expect(pages).toEqual([{ page: "https://kettle.example.com/" }])
  stack.release()
  await expect(side.locator('[aria-busy="true"]')).toHaveCount(0)
  await side.locator("input[type=file]").setInputFiles(await recording("Tour of the app.mp4"))
  await expect.poll(() => pages.length).toBe(2)
  await expect(pictures).toHaveCount(0)
  await side.locator("input[type=file]").setInputFiles({
    name: "Front of the kettle.jpg",
    mimeType: "image/jpeg",
    buffer: await newPhoto(),
  })
  await expect(pictures).toHaveAttribute("alt", filmCopy.photos.yours)
})
