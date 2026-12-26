import { randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { blue, openFilm, opened, corner, apart, showsGround } from "./film-editor-page"

const newPhoto = async () =>
  Buffer.concat([await readFile(join(process.cwd(), "tests/browser/fixtures/cliff-beach.jpg")), randomBytes(8)])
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
  await expect.poll(async () => apart(await corner(page), blue), { timeout: 20_000 }).toBeGreaterThan(24)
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
