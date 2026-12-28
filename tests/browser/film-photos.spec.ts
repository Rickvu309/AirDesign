import { readFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { blue, emptyFilm, green, newPhoto, openFilm, opened, corner, apart, showsGround } from "./film-editor-page"

const photosRow = (page: Page) => page.getByLabel(filmCopy.photos.title, { exact: true })
const dropPhoto = async (page: Page, name: string) =>
  page.locator("[data-film-stage]").evaluate(
    (stage, [bytes, name]) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([Uint8Array.from(atob(bytes), (each) => each.charCodeAt(0))], name))
      for (const type of ["dragenter", "dragover", "drop"])
        stage.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }))
    },
    [(await newPhoto()).toString("base64"), name] as const,
  )

test("a photo dropped on the film is cut out and takes the thing's place, and undo takes it out", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { photos, groups } = filmCopy
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await showsGround(page, blue)
  stack.photos.hold()
  await dropPhoto(page, "kettle.jpg")
  const row = photosRow(page)
  await expect(row.getByText(photos.cutting)).toBeVisible()
  await expect(row.getByRole("button", { name: photos.use("Box") })).toHaveAttribute("aria-pressed", "true")
  stack.photos.release()
  const kettle = row.getByRole("button", { name: photos.use("Kettle") })
  await expect(kettle).toHaveAttribute("aria-pressed", "true")
  await expect(row.getByText(photos.cutting)).toHaveCount(0)
  await expect.poll(async () => apart(await corner(page), blue), { timeout: 20_000 }).toBeGreaterThan(45)
  await expect(page.getByRole("button", { name: groups.animate, exact: true })).toBeVisible()

  await page.getByRole("button", { name: photos.everywhere }).click()
  await expect(page.getByRole("button", { name: photos.everywhere })).toHaveCount(0)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.getByRole("button", { name: photos.everywhere })).toBeVisible()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(kettle).toHaveCount(0)
  await showsGround(page, blue)
})

test("a photo that can't be cut out moves whole, one that isn't a photo is refused, and adding one can be stopped", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { photos } = filmCopy
  const deck = await openFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.getByRole("button", { name: photos.title, exact: true }).click()
  const row = photosRow(page)
  const picker = row.locator("input")
  await picker.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") })
  await expect(page.getByText(photos.refused.type)).toBeVisible()

  stack.photos.hold()
  await picker.setInputFiles({ name: "beach.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  await expect(row.getByText(photos.cutting)).toBeVisible()
  await row.getByRole("button", { name: photos.stop("Beach") }).click()
  await expect(row.locator("[data-film-coming]")).toHaveCount(0)
  stack.photos.release()

  stack.photos.refuse("subject")
  await picker.setInputFiles({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: await newPhoto() })
  await expect(page.getByText(photos.whole)).toBeVisible()
  await expect(row.getByRole("button", { name: photos.use(photos.yours) })).toHaveAttribute("aria-pressed", "true")
  await expect(row.getByRole("button", { name: photos.use("Beach") })).toHaveCount(0)
  stack.photos.refuse(null)
  await page.getByRole("button", { name: photos.cutOut, exact: true }).click()
  await expect(page.getByRole("button", { name: photos.cutOut, exact: true })).toHaveCount(0)
  await expect(page.getByRole("button", { name: photos.title, exact: true })).toBeFocused()

  await expect(row.getByText(photos.cutting)).toHaveCount(0)
  await expect(page.getByRole("button", { name: photos.cutOut, exact: true })).toHaveCount(0)
  const pebble = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18"/></svg>'
  const asked = stack.photos.asked()
  await picker.setInputFiles({ name: "pebble.svg", mimeType: "image/svg+xml", buffer: Buffer.from(pebble) })
  await expect(row.getByRole("button", { name: photos.use("Pebble") })).toHaveAttribute("aria-pressed", "true")
  expect(stack.photos.asked()).toBe(asked)
  await expect(page.getByRole("button", { name: photos.cutOut, exact: true })).toHaveCount(0)
})

test("screenshots stay whole and are named after their headline, and a name somebody gave a file stays", async ({
  page,
  context,
  stack,
}) => {
  const { photos } = filmCopy
  const { deck } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  const side = page.locator("[data-editor-panel]")
  const tray = side.locator("[data-film-tray-picture]")
  stack.photos.shows(["Orders today", "New order", "Weekly plan"])
  const screen = async (name: string, fixture: string) => ({
    name,
    mimeType: "image/png",
    buffer: await readFile(`tests/browser/fixtures/${fixture}.png`),
  })
  stack.photos.hold()
  await side
    .locator("input[type=file]")
    .setInputFiles([
      await screen("Screenshot 2026-12-28 at 10.02.14.png", "airdesign-editor"),
      await screen("team-lunch.png", "airdesign-home"),
    ])
  await expect(tray.getByAltText("Orders today")).toBeVisible()
  await expect(tray.getByRole("img")).toHaveCount(2)
  await expect(tray.nth(1).getByAltText("Team lunch")).toBeVisible()
  await expect(tray.getByText(photos.sending)).toHaveCount(0)
  await expect(tray.getByText(photos.cutting)).toHaveCount(0)
  stack.photos.release()
})

async function watchDrawing(page: Page) {
  await page.addInitScript(() => {
    const asked: string[] = []
    Object.assign(window, { asked })
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker, sent: [{ kind?: string; ask: { shot: { id: string } } }]) {
        if (sent[0].kind === "still") asked.push(sent[0].ask.shot.id)
        Reflect.apply(send, worker, sent)
      },
    })
  })
  const asked = () => page.evaluate(() => (window as unknown as { readonly asked: string[] }).asked)
  const since = { first: 0 }
  return {
    begin: async () => (since.first = (await asked()).length),
    shots: async () => [...new Set((await asked()).slice(since.first))],
  }
}

const picturesOf = (page: Page, slide: string) =>
  page.locator(`[data-film-shot="${slide}"] canvas`).evaluateAll((all) =>
    all.map((canvas) => {
      const { data } = (canvas as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, 1, 1)
      return data[3] === 0 ? "" : (canvas as HTMLCanvasElement).toDataURL()
    }),
  )

test("a photo put in one shot, and its undo, draw no other shot's pictures again", async ({ page, context, stack }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { photos } = filmCopy
  const deck = await openFilm(page, context, stack)
  const drawing = await watchDrawing(page)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await expect.poll(drawing.shots, { timeout: 20_000 }).toHaveLength(2)
  await page.keyboard.press("End")
  await showsGround(page, green)
  await drawing.begin()
  await dropPhoto(page, "kettle.jpg")
  const kettle = photosRow(page).getByRole("button", { name: photos.use("Kettle") })
  await expect(kettle).toHaveAttribute("aria-pressed", "true")
  await expect(photosRow(page).getByText(photos.cutting)).toHaveCount(0)
  await expect.poll(drawing.shots, { timeout: 20_000 }).toContain("sh:2")
  expect(await drawing.shots()).toEqual(["sh:2"])
  await drawing.begin()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(kettle).toHaveCount(0)
  await expect.poll(drawing.shots, { timeout: 20_000 }).toContain("sh:2")
  expect(await drawing.shots()).toEqual(["sh:2"])
})

test("a shot's pictures that did not load are drawn again when the film's photos next change", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { deckRoutes } = await import("../../packages/catalog/src/index.ts")
  const deck = await openFilm(page, context, stack)
  const media = (url: URL) => url.pathname === deckRoutes.media.path
  await page.route(media, (route) => route.abort())
  await page.goto(`/s/${deck}`)
  await expect(page.getByRole("alert")).toContainText(filmCopy.drawing)
  await showsGround(page, blue)
  await expect.poll(async () => (await picturesOf(page, "sh:2")).includes(""), { timeout: 20_000 }).toBe(false)
  const without = await picturesOf(page, "sh:2")
  await page.unroute(media)
  await dropPhoto(page, "kettle.jpg")
  const still = async () => (await picturesOf(page, "sh:2")).some((each) => without.includes(each))
  await expect.poll(still, { timeout: 20_000 }).toBe(false)
  await expect(page.getByRole("alert")).toHaveCount(0)
})
