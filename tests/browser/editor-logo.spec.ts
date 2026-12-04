import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { expect, type Page } from "@playwright/test"
import { PNG } from "pngjs"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { test, type Stack } from "./api-stack"
import { landProps, openEditor, savedNode, serveOriginals, slidePoint, spot, type Opened } from "./editor-deck"
import { dialog, exportButton, printTitles, recordPrints } from "./export-pdf-controls"

test.use({ viewport: { width: 1600, height: 1000 } })

const logoFile = (name: string) => join(process.cwd(), "tests/fixtures/logos", name)
const logoBytes = async (name: string) => [...(await readFile(logoFile(name)))]

const pictures = (page: Page) => page.locator('[data-slide-box] [data-paint="image"]')
const pictureIds = (page: Page) =>
  page
    .locator("[data-slide-box] [data-node]")
    .filter({ has: page.locator('[data-paint="image"]') })
    .evaluateAll((all) => all.map((each) => each.getAttribute("data-node") ?? ""))

async function pick(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("option", { name: editorCopy.placeImage, exact: true }).click()
  await (await chooser).setFiles(logoFile(name))
}

async function drop(page: Page, name: string, type: string, at: { x: number; y: number }): Promise<void> {
  const bytes = await logoBytes(name)
  await page.evaluate(
    ([name, type, bytes, at]) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], name, { type }))
      document.querySelector("[data-editor-stage]")!.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: at.x,
          clientY: at.y,
        }),
      )
    },
    [name, type, bytes, at] as const,
  )
}

async function pasteMarkup(page: Page, markup: string): Promise<void> {
  await page.evaluate((markup) => {
    const transfer = new DataTransfer()
    transfer.setData("text/plain", markup)
    document
      .querySelector("[data-editor-stage]")!
      .dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }))
  }, markup)
}

const figmaCopy = async () =>
  (await readFile(logoFile("svg-multi-colour-art.svg"), "utf8"))
    .replace('<svg xmlns="http://www.w3.org/2000/svg"', '<svg fill="none" xmlns="http://www.w3.org/2000/svg"')
    .replace("<title>Three squares</title>", "")

async function inkShown(page: Page, id: string): Promise<number> {
  const shot = PNG.sync.read(await page.locator(`[data-slide-box] [data-node="${id}"]`).screenshot())
  let ink = 0
  for (let at = 0; at < shot.data.length; at += 4)
    if ((shot.data[at] ?? 255) + (shot.data[at + 1] ?? 255) + (shot.data[at + 2] ?? 255) < 600) ink += 1
  return ink / (shot.width * shot.height)
}

const assetOf = async (stack: Stack, opened: Opened, id: string) =>
  ((await savedNode(stack, opened, id))?.fills as { asset: string; fit: string }[] | undefined)?.[0]

async function stored(stack: Stack, opened: Opened, asset: string): Promise<Uint8Array | undefined> {
  const answer = await stack.post("/decks/media", { deck: opened.deck, sha256: asset }, opened.cookie)
  return answer.json.ok === true ? stack.originals.get(answer.json.url as string) : undefined
}

async function placeThree(page: Page): Promise<readonly string[]> {
  await pick(page, "svg-single-path-art.svg")
  await expect(pictures(page)).toHaveCount(1)
  await drop(page, "webp-vp8x-alpha.webp", "image/webp", await slidePoint(page, 1400, 300))
  await expect(pictures(page)).toHaveCount(2)
  await pasteMarkup(page, await figmaCopy())
  await expect(pictures(page)).toHaveCount(3)
  return pictureIds(page)
}

const ratioOf = async (page: Page, id: string) => {
  const box = await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox()
  return box === null ? 0 : box.width / box.height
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
