import { readFile } from "node:fs/promises"
import { expect, type Download, type Page } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import { templateCopy } from "../../apps/web/src/copy/template-copy"
import { test } from "./api-stack"
import { accent, landNodes, openEditor, spot } from "./editor-deck"
import { dialog, openExport } from "./export-pdf-controls"

test.use({ viewport: { width: 1600, height: 1000 } })

type Rgb = readonly [number, number, number]

function pngSize(bytes: Buffer) {
  expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG")
  return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) }
}

function storedEntries(zip: Buffer): readonly { readonly name: string; readonly bytes: Buffer }[] {
  const entries: { name: string; bytes: Buffer }[] = []
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
    const size = zip.readUInt32LE(at + 18)
    const named = zip.readUInt16LE(at + 26)
    const start = at + 30 + named + zip.readUInt16LE(at + 28)
    entries.push({ name: zip.toString("utf8", at + 30, at + 30 + named), bytes: zip.subarray(start, start + size) })
    at = start + size
  }
  return entries
}

async function pixel(page: Page, png: Buffer, x: number, y: number): Promise<Rgb> {
  return page.evaluate(
    async ({ data, x, y }) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const context = canvas.getContext("2d")!
      context.drawImage(bitmap, 0, 0)
      const [r = 0, g = 0, b = 0] = context.getImageData(
        Math.round(x * bitmap.width),
        Math.round(y * bitmap.height),
        1,
        1,
      ).data
      return [r, g, b] as const
    },
    { data: png.toString("base64"), x, y },
  )
}

const near = (a: Rgb, b: Rgb) => a.every((value, at) => Math.abs(value - (b[at] ?? 0)) <= 3)

async function exportPng(page: Page, slides: string): Promise<Download> {
  await openExport(page)
  await dialog(page).getByRole("radio", { name: slides, exact: true }).click()
  await dialog(page).getByRole("radio", { name: "PNG", exact: true }).click()
  await expect(dialog(page).getByRole("radio", { name: "PNG", exact: true })).toBeChecked()
  const saved = page.waitForEvent("download")
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  return saved
}

test("Export saves the current slide as a PNG at twice its size, painted like the canvas", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const opened = await openEditor(page, context, stack)
  await landNodes(stack, opened, [
    { id: "t:1", type: "shape", parent: opened.slide, props: { box: spot(0, 540, 960, 540), fills: accent } },
  ])
  await expect(page.locator('[data-slide-box] [data-node="t:1"]')).toHaveCount(1)

  const download = await exportPng(page, templateCopy.exportCurrentSlide)
  expect(download.suggestedFilename()).toMatch(/ 1\.png$/)
  const png = await readFile(await download.path())
  expect(pngSize(png)).toEqual({ w: 3840, h: 2160 })
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.locator("[data-post-export-nudge]")).toContainText(templateCopy.exportedShort)

  const canvas = await page.locator("[data-slide-box]").screenshot()
  for (const [x, y] of [
    [0.25, 0.75],
    [0.75, 0.25],
  ] as const)
    expect(near(await pixel(page, png, x, y), await pixel(page, canvas, x, y))).toBe(true)
  expect(near(await pixel(page, png, 0.25, 0.75), await pixel(page, png, 0.75, 0.25))).toBe(false)
})

test("Export saves every slide as one ZIP of PNGs named in deck order", async ({ page, context, stack }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await openEditor(page, context, stack)
  for (const count of [2, 3]) {
    await page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
    await expect(page.locator("[data-slide-entry]")).toHaveCount(count)
  }

  const download = await exportPng(page, templateCopy.exportAllSlides(3))
  const name = download.suggestedFilename()
  expect(name).toMatch(/\.zip$/)
  await expect(page.locator("[data-post-export-nudge]")).toContainText(templateCopy.exportedShort)
  const entries = storedEntries(await readFile(await download.path()))
  const deck = name.slice(0, -".zip".length)
  expect(entries.map((entry) => entry.name)).toEqual([1, 2, 3].map((number) => `${deck} ${String(number)}.png`))
  for (const entry of entries) expect(pngSize(entry.bytes)).toEqual({ w: 3840, h: 2160 })
})
