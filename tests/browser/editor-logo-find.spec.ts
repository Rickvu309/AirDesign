import { writeFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { test } from "./api-stack"
import { landProps, openEditor, savedNode, serveOriginals, spot } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"
import { assetOf, inkShown, pictureIds, pictures, stored } from "./logo-pictures"
import { logoSite } from "./logo-site"

test.use({ viewport: { width: 1600, height: 1000 } })

const search = (page: Page) => page.getByRole("combobox", { name: editorCopy.actionsSearch })

async function find(page: Page, words: string, from: string): Promise<void> {
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  await search(page).fill(words)
  const first = page.locator(`[data-logo-option="${from}"]`).first()
  await expect(first).toBeVisible()
  await first.click()
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.closest("input, textarea, [contenteditable]") === null))
    .toBe(true)
}

async function findBoth(page: Page): Promise<readonly string[]> {
  await find(page, "stripe", "logos")
  await expect(pictures(page)).toHaveCount(1)
  await find(page, logoSite, "site")
  await expect(pictures(page)).toHaveCount(2)
  return pictureIds(page)
}

test("a person finds a bundled logo and a site icon by brand, and both survive undo, redo and a reload", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const [bundled, site] = await findBoth(page)
  if (bundled === undefined || site === undefined) throw new Error("two logos")
  for (const id of [bundled, site]) {
    await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.5)
    await expect.poll(async () => (await assetOf(stack, opened, id))?.fit).toBe("fit")
    const asset = (await assetOf(stack, opened, id))!.asset
    await expect.poll(async () => (await stored(stack, opened, asset)) !== undefined).toBe(true)
  }
  const bytes = await stored(stack, opened, (await assetOf(stack, opened, bundled))!.asset)
  expect(doom.mediaTypeOf(bytes!)).toBe("image/svg+xml")

  for (let step = 0; step < 2; step += 1) await page.keyboard.press("ControlOrMeta+z")
  await expect(pictures(page)).toHaveCount(0)
  for (let step = 0; step < 2; step += 1) await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect(pictures(page)).toHaveCount(2)
  await expect.poll(async () => (await savedNode(stack, opened, site))?.parent).toMatchObject({ id: opened.slide })

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(pictures(page)).toHaveCount(2)
  for (const id of [bundled, site]) await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.5)
})

test("offline, the popover says logos need a connection and a found logo still places", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  await openEditor(page, context, stack)
  await find(page, "github", "logos")
  await expect(pictures(page)).toHaveCount(1)
  await page.route(
    (url) => url.pathname.startsWith("/logos/") || url.pathname.startsWith("/doom/"),
    (route) => route.abort("internetdisconnected"),
  )
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  await search(page).fill("zqxvbrand-nonexistent-4471.com")
  await expect(page.locator("[data-logo-line]")).toHaveText(editorCopy.logosOffline)
  await search(page).fill("github")
  await page.locator('[data-logo-option="logos"]').first().click()
  await expect(pictures(page)).toHaveCount(2)
})

test("a bundled SVG logo and a site icon found by brand export as a PDF for the poppler check @pdf", async ({
  page,
  context,
  stack,
}) => {
  await recordPrints(page)
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const [bundled, site] = await findBoth(page)
  if (bundled === undefined || site === undefined) throw new Error("two logos")
  const boxes = [
    { id: bundled, box: spot(160, 360, 960, 400) },
    { id: site, box: spot(1280, 360, 400, 400) },
  ]
  for (const { id } of boxes)
    await expect.poll(async () => (await savedNode(stack, opened, id))?.parent).toMatchObject({ id: opened.slide })
  for (const { id, box } of boxes) await landProps(stack, opened, id, { box })
  for (const { id } of boxes) await expect.poll(() => inkShown(page, id)).toBeGreaterThan(0.1)
  const ratios = await Promise.all(
    boxes.map(async ({ id }) => {
      const asset = (await assetOf(stack, opened, id))!.asset
      const size = doom.mediaSize((await stored(stack, opened, asset))!)!
      return size.width / size.height
    }),
  )

  await openExport(page)
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold)
  if (fold === undefined) throw new Error("no deck")
  const size = doom.deckOf(fold).size
  const { foundLogoBoxes, foundLogoPdf } = await import("../../tooling/pdf/pdf-sample.mjs")
  await writeFile(
    foundLogoBoxes,
    JSON.stringify(
      boxes.map(({ box }, index) => ({
        x: box.x / size.w,
        y: box.y / size.h,
        w: box.w / size.w,
        h: box.h / size.h,
        ratio: ratios[index],
      })),
    ),
  )
  await writeFile(foundLogoPdf, await page.pdf({ preferCSSPageSize: true, printBackground: true }))
})
