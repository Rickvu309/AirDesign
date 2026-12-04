import { writeFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { test } from "./api-stack"
import { landProps, openEditor, savedNode, serveOriginals, slidePoint, spot } from "./editor-deck"
import { dialog, exportButton, printTitles, recordPrints } from "./export-pdf-controls"
import {
  assetOf,
  drop,
  figmaCopy,
  inkShown,
  pasteMarkup,
  pick,
  pictureIds,
  pictures,
  ratioOf,
  stored,
} from "./logo-pictures"

test.use({ viewport: { width: 1600, height: 1000 } })

async function placeThree(page: Page): Promise<readonly string[]> {
  await pick(page, "svg-single-path-art.svg")
  await expect(pictures(page)).toHaveCount(1)
  await drop(page, "webp-vp8x-alpha.webp", "image/webp", await slidePoint(page, 1400, 300))
  await expect(pictures(page)).toHaveCount(2)
  await pasteMarkup(page, await figmaCopy())
  await expect(pictures(page)).toHaveCount(3)
  return pictureIds(page)
}

test("an SVG from the file picker, a dropped WebP and SVG pasted from Figma paint at once, store clean and cut to their ink, and survive undo, redo and a reload", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const [mark, wide, pasted] = await placeThree(page)
  if (mark === undefined || wide === undefined || pasted === undefined) throw new Error("three pictures")

  for (const [id, ratio] of [
    [mark, 1],
    [wide, 2],
    [pasted, 3],
  ] as const) {
    await expect.poll(() => ratioOf(page, id)).toBeCloseTo(ratio, 1)
    await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.5)
    await expect.poll(async () => (await assetOf(stack, opened, id))?.fit).toBe("fit")
  }

  const kept = async (id: string) => {
    const asset = (await assetOf(stack, opened, id))!.asset
    await expect.poll(async () => (await stored(stack, opened, asset)) !== undefined).toBe(true)
    return (await stored(stack, opened, asset))!
  }
  const markBytes = await kept(mark)
  expect(doom.mediaTypeOf(markBytes)).toBe("image/svg+xml")
  expect(doom.mediaSize(markBytes)).toEqual({ width: 40, height: 40 })
  const view = /viewBox="([^"]+)"/.exec(new TextDecoder().decode(markBytes))?.[1]?.split(" ").map(Number) ?? []
  expect(view.map((value, at) => Math.abs(value - [30, 30, 40, 40][at]!) <= 2)).toEqual([true, true, true, true])
  const wideBytes = await kept(wide)
  expect(doom.mediaTypeOf(wideBytes)).toBe("image/png")
  expect(doom.mediaSize(wideBytes)).toEqual({ width: 60, height: 30 })
  const pastedBytes = await kept(pasted)
  expect(doom.mediaTypeOf(pastedBytes)).toBe("image/svg+xml")
  for (const bytes of [markBytes, pastedBytes]) {
    const again = doom.acceptedMedia(bytes)
    expect(typeof again === "string" ? again : [...again.bytes]).toEqual([...bytes])
  }

  for (let step = 0; step < 3; step += 1) await page.keyboard.press("ControlOrMeta+z")
  await expect(pictures(page)).toHaveCount(0)
  await expect.poll(async () => (await savedNode(stack, opened, mark))?.parent).toBeNull()
  for (let step = 0; step < 3; step += 1) await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect(pictures(page)).toHaveCount(3)
  await expect.poll(async () => (await savedNode(stack, opened, pasted))?.parent).toMatchObject({ id: opened.slide })

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(pictures(page)).toHaveCount(3)
  for (const id of [mark, wide, pasted]) await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.5)
})

test("logos placed while the device is offline paint at once, stay after a reload, and their edits and files reach the server when it is back", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  let offline = true
  await page.route(
    (url) =>
      url.hostname === "original.test" || url.pathname.startsWith("/doom/") || url.pathname.startsWith("/decks/"),
    (route) => (offline ? route.abort("internetdisconnected") : route.fallback()),
  )
  await drop(page, "webp-vp8x-alpha.webp", "image/webp", await slidePoint(page, 500, 400))
  await expect(pictures(page)).toHaveCount(1)
  await pasteMarkup(page, await figmaCopy())
  await expect(pictures(page)).toHaveCount(2)
  const ids = await pictureIds(page)
  for (const id of ids) await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.5)
  expect(await savedNode(stack, opened, ids[0]!)).toBeUndefined()

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(pictures(page)).toHaveCount(2)
  for (const id of ids) await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.5)

  offline = false
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  for (const id of ids) {
    await expect.poll(async () => (await assetOf(stack, opened, id))?.asset).toMatch(/^[0-9a-f]{64}$/)
    const asset = (await assetOf(stack, opened, id))!.asset
    await expect.poll(async () => (await stored(stack, opened, asset)) !== undefined).toBe(true)
  }
})

test("a deck of SVG and WebP logos exports as a PDF for the poppler check @pdf", async ({ page, context, stack }) => {
  await recordPrints(page)
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const [mark, wide, pasted] = await placeThree(page)
  if (mark === undefined || wide === undefined || pasted === undefined) throw new Error("three pictures")
  const boxes = [
    { id: mark, box: spot(160, 640, 640, 320), ratio: 1 },
    { id: wide, box: spot(1040, 640, 720, 360), ratio: 2 },
    { id: pasted, box: spot(160, 120, 1200, 400), ratio: 3 },
  ]
  for (const { id } of boxes)
    await expect.poll(async () => (await savedNode(stack, opened, id))?.parent).toMatchObject({ id: opened.slide })
  for (const { id, box } of boxes) await landProps(stack, opened, id, { box })
  for (const { id, box } of boxes)
    await expect.poll(async () => Math.round(((await ratioOf(page, id)) * box.h) / box.w)).toBe(1)
  for (const { id } of boxes) await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.1)

  await exportButton(page).click()
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold)
  if (fold === undefined) throw new Error("no deck")
  const size = doom.deckOf(fold).size
  const { logoBoxes, logoPdf } = await import("../../scripts/pdf-sample.mjs")
  await writeFile(
    logoBoxes,
    JSON.stringify(
      boxes.map(({ box, ratio }) => ({
        x: box.x / size.w,
        y: box.y / size.h,
        w: box.w / size.w,
        h: box.h / size.h,
        ratio,
      })),
    ),
  )
  await writeFile(logoPdf, await page.pdf({ preferCSSPageSize: true, printBackground: true }))
})
