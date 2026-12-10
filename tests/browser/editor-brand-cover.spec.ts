import { writeFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { test, type Stack } from "./api-stack"
import { brandHex } from "./brand-cover-art"
import {
  accent,
  clickSlide,
  landNodes,
  landProps,
  openEditor,
  savedNode,
  serveOriginals,
  spot,
  type Opened,
} from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"
import { assetOf, pictureIds, pictures } from "./logo-pictures"

test.use({ viewport: { width: 1600, height: 1000 } })

const journeyLimit = 15_000

const search = (page: Page) => page.getByRole("combobox", { name: editorCopy.actionsSearch })
const brandColors = () => import("../../packages/taste/src/templates/brand-color.ts")
const panelCopy = async () => (await import("../../apps/web/src/copy/picture-copy")).pictureCopy

async function savedFold(stack: Stack, opened: Opened): Promise<doom.Doom> {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold)
  if (fold === undefined) throw new Error("no deck")
  return fold
}

const savedAccent = async (stack: Stack, opened: Opened) =>
  doom.deckOf(await savedFold(stack, opened)).theme.colors.accent1

async function placeFromActions(page: Page, words: string, from: string): Promise<void> {
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  await search(page).fill(words)
  const first = page.locator(`[data-logo-option="${from}"]`).first()
  await expect(first).toBeVisible()
  await first.click()
}

async function applyBrandColor(page: Page): Promise<void> {
  const copy = await panelCopy()
  await page.locator("[data-brand-color]").getByRole("button", { name: copy.applyToDeck }).click()
}

test("a person makes a branded cover in under 15 s: a logo by brand and its colour as the brand, kept through undo, redo, reload and offline", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const started = Date.now()
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await placeFromActions(page, "caterpillar", "simple-icons")
  await expect(pictures(page)).toHaveCount(1)
  const { accentContrast, accentRatios, readableAccent } = await brandColors()
  const theme = doom.deckOf(await savedFold(stack, opened)).theme
  const brand = readableAccent(brandHex, theme)!
  await expect(page.locator("[data-brand-color]")).toHaveAttribute("data-brand-color", brand)
  await applyBrandColor(page)
  await expect.poll(() => savedAccent(stack, opened)).toBe(brand)
  const took = Date.now() - started
  console.log(`brand-cover-journey ${String(took)} ms`)
  expect(took).toBeLessThan(journeyLimit)
  await expect(page.locator("[data-brand-color]")).toHaveCount(0)

  const ratios = accentRatios(brand, theme)
  expect(ratios.text).toBeGreaterThanOrEqual(accentContrast.text)
  const [logo] = await pictureIds(page)
  expect(await savedNode(stack, opened, logo!)).toMatchObject({ name: "Caterpillar" })

  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(() => savedAccent(stack, opened)).toBe(theme.colors.accent1)
  await expect(pictures(page)).toHaveCount(1)
  await expect(page.locator("[data-brand-color]")).toHaveAttribute("data-brand-color", brand)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(() => savedAccent(stack, opened)).toBe(brand)
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(() => savedAccent(stack, opened)).toBe(theme.colors.accent1)

  let offline = true
  await page.route(
    (url) => url.pathname.startsWith("/doom/") || url.pathname.startsWith("/decks/"),
    (route) => (offline ? route.abort("internetdisconnected") : route.fallback()),
  )
  await applyBrandColor(page)
  await expect(page.locator("[data-brand-color]")).toHaveCount(0)
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(pictures(page)).toHaveCount(1)
  const box = (await savedNode(stack, opened, logo!))?.box as { x: number; y: number; w: number; h: number }
  await clickSlide(page, box.x + box.w / 2, box.y + box.h / 2)
  await expect(page.locator("[data-picture-preview]")).toBeVisible()
  await expect(page.getByRole("button", { name: (await panelCopy()).applyToDeck })).toHaveCount(0)
  expect(await savedAccent(stack, opened)).toBe(theme.colors.accent1)
  offline = false
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect.poll(() => savedAccent(stack, opened), { timeout: 45_000 }).toBe(brand)
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(pictures(page)).toHaveCount(1)
})

test("a logo already in the deck is listed first and placed on three slides from one stored file", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const finds: string[] = []
  const uploads: string[] = []
  page.on("request", (request) => {
    const { pathname, hostname } = new URL(request.url())
    if (pathname === "/logos/find") finds.push(pathname)
    if (hostname === "original.test" && request.method() === "PUT") uploads.push(pathname)
  })
  const opened = await openEditor(page, context, stack)
  await placeFromActions(page, "stripe", "logos")
  await expect(pictures(page)).toHaveCount(1)
  for (let slide = 2; slide <= 3; slide += 1) {
    await page.getByRole("button", { name: slideListCopy.addSlide }).first().click()
    await expect(pictures(page)).toHaveCount(0)
    await placeFromActions(page, "stripe", "stored")
    await expect(pictures(page)).toHaveCount(1)
  }
  const named = async () =>
    [...(await savedFold(stack, opened)).nodes.values()].filter((node) => doom.propOf(node, "name") === "Stripe")
  await expect.poll(async () => (await named()).length).toBe(3)
  expect(doom.imageAssets(await savedFold(stack, opened)).size).toBe(1)
  expect(uploads).toHaveLength(1)
  expect(finds).toHaveLength(1)
})

test("a logo in the deck stays where a person aimed while the found logos arrive", async ({ page, context, stack }) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  await placeFromActions(page, "stripe", "logos")
  await expect(pictures(page)).toHaveCount(1)
  const [first] = await pictureIds(page)
  await expect.poll(async () => (await assetOf(stack, opened, first!))?.asset).toBeTruthy()
  const kept = (await assetOf(stack, opened, first!))!.asset
  await page.getByRole("button", { name: slideListCopy.addSlide }).first().click()
  await expect(pictures(page)).toHaveCount(0)
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(pictures(page)).toHaveCount(0)
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    void page.route("**/logos/find", async (route) => {
      resolve()
      await new Promise<void>((done) => {
        release = done
      })
      await route.fallback()
    })
  })
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  const panel = page.locator('[data-slot="popover-content"]').filter({ has: page.locator("[data-actions-panel]") })
  await expect(panel).not.toHaveAttribute("data-starting-style")
  await panel.evaluate((element) => Promise.all(element.getAnimations().map((each) => each.finished)))
  await page.evaluate(() => {
    let aimed: number | undefined
    const watch = new MutationObserver(() => {
      const row = document.querySelector('[data-logo-option="stored"]')
      if (row === null) return
      aimed ??= row.getBoundingClientRect().top
      if (document.querySelector('[data-logo-option="logos"]') === null) return
      watch.disconnect()
      document.body.dataset.storedMoved = String(row.getBoundingClientRect().top - aimed)
    })
    watch.observe(document.body, { subtree: true, childList: true })
  })
  await search(page).fill("stripe")
  await held
  release()
  await expect(page.locator("body")).toHaveAttribute("data-stored-moved", "0")
  await page.locator('[data-logo-option="stored"]').click()
  await expect(pictures(page)).toHaveCount(1)
  const [placed] = await pictureIds(page)
  await expect.poll(async () => (await assetOf(stack, opened, placed!))?.asset).toBe(kept)
})

test("a branded cover exports as a PDF for the poppler check, with the logo and the brand accent @pdf", async ({
  page,
  context,
  stack,
}) => {
  await recordPrints(page)
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await placeFromActions(page, "caterpillar", "simple-icons")
  await expect(pictures(page)).toHaveCount(1)
  await applyBrandColor(page)
  const { readableAccent } = await brandColors()
  const brand = readableAccent(brandHex, doom.deckOf(await savedFold(stack, opened)).theme)!
  await expect.poll(() => savedAccent(stack, opened)).toBe(brand)
  const [logo] = await pictureIds(page)
  const logoBox = spot(160, 640, 640, 300)
  const barBox = spot(960, 640, 800, 300)
  await landProps(stack, opened, logo!, { box: logoBox })
  await landNodes(stack, opened, [
    { id: "b:1", type: "shape", parent: opened.slide, props: { box: barBox, fills: accent } },
  ])
  const asset = (await assetOf(stack, opened, logo!))!.asset
  const { size, theme } = doom.deckOf(await savedFold(stack, opened))
  expect(asset).toMatch(/^[0-9a-f]{64}$/)
  await openExport(page)
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  const { brandCoverPdf, brandCoverSlide } = await import("../../tooling/pdf/pdf-sample.mjs")
  const share = (box: { x: number; y: number; w: number; h: number }) => ({
    x: box.x / size.w,
    y: box.y / size.h,
    w: box.w / size.w,
    h: box.h / size.h,
  })
  await writeFile(
    brandCoverSlide,
    JSON.stringify({
      background: theme.colors.background,
      boxes: [
        { ...share(logoBox), ink: brandHex },
        { ...share(barBox), ink: brand },
      ],
    }),
  )
  await writeFile(brandCoverPdf, await page.pdf({ preferCSSPageSize: true, printBackground: true }))
})
