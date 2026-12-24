import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect } from "@playwright/test"
import { strFromU8, unzipSync } from "fflate"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { test } from "./api-stack"
import { landNodes, openEditor, serveOriginals, spot } from "./editor-deck"
import { dialog, openExport, recordPrints } from "./export-pdf-controls"

test.use({ viewport: { width: 1600, height: 1000 } })

test("Export as PPTX downloads every slide as editable PowerPoint, skipped slides hidden, pictures and icons inside", async ({
  page,
  context,
  stack,
}) => {
  const { deckExportRoute, deckRoutes, doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const reports: unknown[] = []
  await recordPrints(page)
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  await page.route(
    (url) => url.pathname === deckExportRoute.path,
    async (route) => {
      reports.push(route.request().postDataJSON())
      await route.fulfill({ status: 200, json: { ok: true } })
    },
  )
  const bytes = await readFile("tests/fixtures/logos/png-margin-40.png")
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (
    await stack.post(deckRoutes.mediaUpload.path, { deck: opened.deck, bytes: bytes.length, sha256 }, opened.cookie)
  ).json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
  await landNodes(stack, opened, [
    {
      id: "t:1",
      type: "shape",
      parent: opened.slide,
      props: {
        box: spot(160, 160, 1200, 120),
        text: {
          chars: "Read the board pack",
          spans: [{ end: 9 }, { end: 19, link: "https://airdesign.app/board" }],
          paras: [{}],
          style: "title",
          resize: "fixed",
          alignV: "top",
        },
      },
    },
    {
      id: "p:1",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(160, 400, 500, 500), fills: [{ kind: "image", asset: sha256, fit: "fill" }] },
    },
    {
      id: "i:1",
      type: "shape",
      parent: opened.slide,
      props: {
        box: spot(800, 400, 240, 240),
        geometry: { kind: "icon", name: "lucide/rocket" },
        strokes: [{ kind: "solid", color: { var: "accent1" } }],
        stroke: { weight: 4, align: "center", dash: "solid" },
      },
    },
  ])
  await expect(page.locator('[data-slide-box] [data-node="p:1"] [data-paint="image"]')).toHaveCount(1)
  await page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  const saved = async () =>
    doom.readFold((await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold)!
  await expect.poll(async () => doom.slidesOf(await saved()).length).toBe(2)
  const fold = await saved()
  const [, last] = doom.slidesOf(fold)
  const row = doom.propOf(fold.nodes.get(last!.id), "parent")!.id
  const deckId = doom.propOf(fold.nodes.get(row), "parent")!.id
  const write = {
    once: "skip-and-name",
    author: { kind: "person", id: "other-tab" },
    writes: [
      { node: last!.id, prop: "skipped", value: true },
      { node: deckId, prop: "name", value: "Q3 / Board: final" },
    ],
  }
  expect((await stack.post(doomRoutes.edit.path, { deck: opened.deck, edit: write }, opened.cookie)).json.ok).toBe(true)
  await expect(page.locator('[data-slide-entry="2"]')).toHaveAttribute("data-slide-skipped", "true")

  await page.keyboard.press("ControlOrMeta+p")
  await page.getByRole("option", { name: editorCopy.exportPowerPoint }).click()
  await expect(dialog(page).getByRole("radio", { name: "PPTX", exact: true })).toBeChecked()
  const download = page.waitForEvent("download")
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe("Q3 Board final.pptx")
  await expect(dialog(page)).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { printTitles: readonly string[] }).printTitles)).toEqual([])
  await expect.poll(() => reports).toEqual([{ slides: 2, format: "pptx" }])

  const parts = unzipSync(new Uint8Array(await readFile(await file.path())))
  const text = (name: string) => strFromU8(parts[name]!)
  expect(text("ppt/presentation.xml").match(/<p:sldId /g)).toHaveLength(2)
  expect(text("docProps/core.xml")).toContain("<dc:title>Q3 / Board: final</dc:title>")
  const first = text("ppt/slides/slide1.xml")
  expect([...first.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((found) => found[1]).join("")).toContain("Read the board pack")
  expect(text("ppt/slides/_rels/slide1.xml.rels")).toContain(
    `Target="https://airdesign.app/board" TargetMode="External"`,
  )
  expect(first).toContain("<p:pic>")
  expect(first).toContain("asvg:svgBlip")
  expect(text("ppt/slides/slide2.xml")).toContain(`show="0"`)
  const media = Object.keys(parts).filter((name) => name.startsWith("ppt/media/"))
  expect(media.some((name) => name.endsWith(".svg"))).toBe(true)
  expect(media.filter((name) => name.endsWith(".png")).length).toBeGreaterThanOrEqual(2)

  await openExport(page)
  await expect(dialog(page).getByRole("radio", { name: "PPTX", exact: true })).toBeChecked()
})

test("Export as PPTX puts a sideways camera photo in upright, cropped by its upright sides", async ({
  page,
  context,
  stack,
}) => {
  const { deckRoutes } = await import("../../packages/catalog/src/index.ts")
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const lying = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(160, 80)
    const paint = canvas.getContext("2d")!
    paint.fillStyle = "red"
    paint.fillRect(0, 0, 80, 80)
    paint.fillStyle = "rgb(0 0 255)"
    paint.fillRect(80, 0, 80, 80)
    return [...new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 1 })).arrayBuffer())]
  })
  const tag = Buffer.from("ffe1002245786966000049492a00080000000100120103000100000006000000" + "00000000", "hex")
  const bytes = Buffer.concat([Buffer.from(lying.slice(0, 2)), tag, Buffer.from(lying.slice(2))])
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (
    await stack.post(deckRoutes.mediaUpload.path, { deck: opened.deck, bytes: bytes.length, sha256 }, opened.cookie)
  ).json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
  await landNodes(stack, opened, [
    {
      id: "p:1",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(160, 400, 400, 400), fills: [{ kind: "image", asset: sha256, fit: "fill" }] },
    },
  ])
  await expect(page.locator('[data-slide-box] [data-node="p:1"] [data-paint="image"]')).toHaveCSS(
    "background-image",
    /blob:/,
  )
  await page.keyboard.press("ControlOrMeta+p")
  await page.getByRole("option", { name: editorCopy.exportPowerPoint }).click()
  const download = page.waitForEvent("download")
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  const parts = unzipSync(new Uint8Array(await readFile(await (await download).path())))
  expect(strFromU8(parts["ppt/slides/slide1.xml"]!)).toContain('<a:srcRect l="0" t="25000" r="0" b="25000"/>')
  const [name] = Object.keys(parts).filter((each) => /^ppt\/media\/.*\.jpe?g$/.test(each))
  const photo = parts[name!]!
  expect(doom.jpegOrientation(photo)).toBe(1)
  expect(doom.mediaSize(photo)).toEqual({ width: 80, height: 160 })
  const halves = await page.evaluate(
    async (data) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: "image/jpeg" }))
      const paint = new OffscreenCanvas(80, 160).getContext("2d")!
      paint.drawImage(bitmap, 0, 0)
      return [20, 140].map((y) => {
        const [red, , blue] = paint.getImageData(40, y, 1, 1).data
        return red! > blue! ? "warm" : "cold"
      })
    },
    [...photo],
  )
  expect(halves).toEqual(["warm", "cold"])
})
