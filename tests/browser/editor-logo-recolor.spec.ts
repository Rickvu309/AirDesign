import { writeFile } from "node:fs/promises"
import { expect, type Page, type Route } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { slideColors } from "../../packages/doom/src/testing/picture-card-art.ts"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { picker } from "./design-panel"
import {
  clickSlide,
  landProps,
  openEditor,
  savedNode,
  serveOriginals,
  slidePoint,
  spot,
  type Opened,
} from "./editor-deck"
import { neutralColorNames } from "./editor-design-art"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"
import { covers } from "./gesture"
import { drop, figmaCopy, pick, pictureIds, pictures, ratioOf } from "./logo-pictures"

test.use({ viewport: { width: 1600, height: 1000 } })

test("after a layer is copied here, Ctrl+V pastes an SVG copied later in Figma, and pastes layers again once they are copied again", async ({
  page,
  context,
  stack,
}) => {
  covers("copy", "paste")
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await serveOriginals(page, stack.originals)
  await openEditor(page, context, stack)
  await pick(page, "svg-single-path-art.svg")
  await expect(pictures(page)).toHaveCount(1)
  await page.keyboard.press("ControlOrMeta+c")
  await page.evaluate((markup) => navigator.clipboard.writeText(markup), await figmaCopy())
  await page.keyboard.press("ControlOrMeta+v")
  await expect(pictures(page)).toHaveCount(2)
  const [, figma] = await pictureIds(page)
  await expect.poll(() => ratioOf(page, figma ?? "")).toBeCloseTo(3, 1)
  await page.keyboard.press("ControlOrMeta+c")
  await page.keyboard.press("ControlOrMeta+v")
  await expect(pictures(page)).toHaveCount(3)
  const [, , copied] = await pictureIds(page)
  await expect.poll(() => ratioOf(page, copied ?? "")).toBeCloseTo(3, 1)
})

const recolorShown = (page: Page, id: string) =>
  page.locator(`[data-slide-box] [data-node="${id}"] [data-paint="image"]`).evaluate((layer) => {
    const look = getComputedStyle(layer)
    return look.maskImage.startsWith("url(") || look.webkitMaskImage.startsWith("url(") ? look.backgroundColor : null
  })

const rgbOf = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => String(Number.parseInt(hex.slice(at, at + 2), 16))).join(", ")})`

async function savedFold(stack: Stack, opened: Opened): Promise<doom.Doom> {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold)
  if (fold === undefined) throw new Error("no deck")
  return fold
}

const panelCopy = async () => (await import("../../apps/web/src/copy/picture-panel-copy")).picturePanelCopy

async function recolorFromPanel(page: Page, name: string): Promise<void> {
  const pictureCopy = await panelCopy()
  const field = page.getByRole("group", { name: pictureCopy.recolor, exact: true })
  await field.getByRole("button", { name: new RegExp(`^${pictureCopy.recolor}`) }).click()
  await picker(page).getByRole("button", { name, exact: true }).click()
  await page.keyboard.press("Escape")
}

async function selectAt(page: Page, stack: Stack, opened: Opened, id: string): Promise<void> {
  const box = (await savedNode(stack, opened, id))?.box as { x: number; y: number; w: number; h: number }
  await clickSlide(page, box.x + box.w / 2, box.y + box.h / 2)
}

const recolorOf = async (stack: Stack, opened: Opened, id: string) =>
  ((await savedNode(stack, opened, id))?.fills as { recolor?: unknown }[] | undefined)?.[0]?.recolor

test("a logo recolored from the design panel paints in a template colour, and its recolor survives undo, redo, a reload and an offline edit", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await pick(page, "svg-multi-colour-art.svg")
  await expect(pictures(page)).toHaveCount(1)
  const [logo] = await pictureIds(page)
  if (logo === undefined) throw new Error("no logo")
  await expect.poll(async () => (await savedNode(stack, opened, logo))?.type).toBe("shape")
  await recolorFromPanel(page, neutralColorNames.text2)
  const text2 = rgbOf(doom.deckOf(await savedFold(stack, opened)).theme.colors.text2)
  await expect.poll(() => recolorShown(page, logo)).toBe(text2)
  await expect.poll(() => recolorOf(stack, opened, logo)).toEqual({ var: "text2" })

  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(() => recolorShown(page, logo)).toBeNull()
  await expect.poll(() => recolorOf(stack, opened, logo)).toBeUndefined()
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(() => recolorShown(page, logo)).toBe(text2)
  await expect.poll(() => recolorOf(stack, opened, logo)).toEqual({ var: "text2" })

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect.poll(() => recolorShown(page, logo)).toBe(text2)

  let offline = true
  await page.route(
    (url) => url.pathname.startsWith("/doom/") || url.pathname.startsWith("/decks/"),
    (route) => (offline ? route.abort("internetdisconnected") : route.fallback()),
  )
  await selectAt(page, stack, opened, logo)
  const pictureCopy = await panelCopy()
  await page
    .getByRole("group", { name: pictureCopy.recolor, exact: true })
    .getByRole("button", { name: pictureCopy.removeRecolor, exact: true })
    .click()
  await expect.poll(() => recolorShown(page, logo)).toBeNull()
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect.poll(() => recolorShown(page, logo)).toBeNull()
  expect(await recolorOf(stack, opened, logo)).toEqual({ var: "text2" })
  offline = false
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect.poll(() => recolorOf(stack, opened, logo), { timeout: 45_000 }).toBeUndefined()
})

test("a press on Recolor opens the picker when the logo's picture arrives during the press", async ({
  page,
  context,
  stack,
  browser,
}) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  await pick(page, "svg-multi-colour-art.svg")
  await expect(pictures(page)).toHaveCount(1)
  const [logo] = await pictureIds(page)
  if (logo === undefined) throw new Error("no logo")
  await expect.poll(async () => (await savedNode(stack, opened, logo))?.type).toBe("shape")

  const fresh = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  const other = await fresh.newPage()
  await signInBrowser(fresh, opened.cookie)
  await forward(other, stack)
  await serveOriginals(other, stack.originals)
  const held: Route[] = []
  await other.route(
    (url) => url.pathname === "/decks/media",
    (route) => {
      held.push(route)
    },
  )
  await other.goto(`/s/${opened.deck}`)
  await other.locator("[data-editor-ready]").waitFor()
  await other.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await selectAt(other, stack, opened, logo)
  const pictureCopy = await panelCopy()
  const recolor = other
    .getByRole("group", { name: pictureCopy.recolor, exact: true })
    .getByRole("button", { name: new RegExp(`^${pictureCopy.recolor}`) })
  await expect(recolor).toBeVisible()
  await expect.poll(() => held.length).toBeGreaterThan(0)
  const at = await recolor.boundingBox()
  if (at === null) throw new Error("no recolor")
  await other.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
  await other.mouse.down()
  await other.unroute((url) => url.pathname === "/decks/media")
  for (const route of held.splice(0)) await route.fallback()
  await expect(other.locator("[data-picture-preview] img")).toBeVisible()
  await expect(other.locator("[data-brand-color]")).toBeVisible()
  await other.mouse.up()
  await expect(picker(other)).toBeVisible()
  await fresh.close()
})

test("an opaque logo lands in a light card on a dark slide, and a see-through logo lands alone", async ({
  page,
  context,
  stack,
}) => {
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  await landProps(stack, opened, opened.slide, { fills: [{ kind: "solid", color: slideColors.dark }] })
  await expect
    .poll(() =>
      page
        .locator('[data-slide-box] [data-paint="solid"]')
        .first()
        .evaluate((layer) => getComputedStyle(layer).backgroundColor),
    )
    .toBe(rgbOf(slideColors.dark))
  const parentOf = async (id: string) => {
    const parent = (await savedNode(stack, opened, id))?.parent as { id: string } | undefined
    return parent === undefined ? undefined : await savedNode(stack, opened, parent.id)
  }
  await pick(page, "jpeg-white-box.jpg")
  await expect(pictures(page)).toHaveCount(1)
  const boxed = (await pictureIds(page)).at(-1)
  await expect.poll(async () => (await parentOf(boxed ?? ""))?.type).toBe("frame")
  expect((await parentOf(boxed ?? ""))?.fills).toEqual([{ kind: "solid", color: slideColors.white }])
  await pick(page, "png-dark-transparent.png")
  await expect(pictures(page)).toHaveCount(2)
  const clear = (await pictureIds(page)).at(-1)
  await expect
    .poll(async () => ((await savedNode(stack, opened, clear ?? ""))?.parent as { id: string } | undefined)?.id)
    .toBe(opened.slide)
})

for (const name of ["consulting", "midnight"] as const)
  test(`logos recolored in the template's text colour print in it on ${name} @pdf`, async ({
    page,
    context,
    stack,
  }) => {
    const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
    const { style }: typeof import("../../packages/taste/src/index.ts") = await packageBuild(
      process.cwd(),
      "@airdesign/taste",
    )
    await recordPrints(page)
    await serveOriginals(page, stack.originals)
    const opened = await openEditor(page, context, stack)
    await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
    await pick(page, "svg-multi-colour-art.svg")
    await expect(pictures(page)).toHaveCount(1)
    await drop(page, "webp-vp8x-alpha.webp", "image/webp", await slidePoint(page, 1400, 300))
    await expect(pictures(page)).toHaveCount(2)
    const ids = await pictureIds(page)
    const boxes = [spot(160, 360, 960, 320), spot(1280, 360, 480, 240)]
    for (const [at, id] of ids.entries()) {
      await expect.poll(async () => (await savedNode(stack, opened, id))?.type).toBe("shape")
      await landProps(stack, opened, id, { box: boxes[at] })
      await expect
        .poll(async () => (await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox())?.width ?? 0)
        .toBeGreaterThan(200)
      await selectAt(page, stack, opened, id)
      await recolorFromPanel(page, neutralColorNames.text)
      await expect.poll(() => recolorOf(stack, opened, id)).toEqual({ var: "text" })
    }
    await page.keyboard.press("Escape")
    const theme = style(name)!.theme
    const chooser = page.getByRole("combobox", { name: /^Change theme/ })
    await chooser.press("Enter")
    await page.keyboard.type(style(name)!.name)
    await expect(page.getByRole("option", { name: style(name)!.name, exact: true })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect.poll(async () => doom.deckOf(await savedFold(stack, opened)).theme).toEqual(theme)
    for (const id of ids) await expect.poll(() => recolorShown(page, id)).toBe(rgbOf(theme.colors.text))

    await openExport(page)
    await dialog(page).getByRole("button", { name: exportCopy.action }).click()
    await expect.poll(async () => (await printTitles(page)).length).toBe(1)
    const size = doom.deckOf(await savedFold(stack, opened)).size
    const { tintPdf, tintSlide } = await import("../../tooling/pdf/pdf-sample.mjs")
    await writeFile(
      tintSlide(name),
      JSON.stringify({
        background: theme.colors.background,
        boxes: boxes.map((box) => ({
          x: box.x / size.w,
          y: box.y / size.h,
          w: box.w / size.w,
          h: box.h / size.h,
          ink: theme.colors.text,
        })),
      }),
    )
    await writeFile(tintPdf(name), await page.pdf({ preferCSSPageSize: true, printBackground: true }))
  })
