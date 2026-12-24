import { expect, type Page } from "@playwright/test"
import { presentCopy } from "../../apps/web/src/copy/present-copy"
import { productCopy, tabTitleOf, zoomCopy, zoomToOf } from "../../apps/web/src/copy/product-copy"
import { templateCopy } from "../../apps/web/src/copy/template-copy"
import { editorCopy, editorFileCopy } from "../../apps/web/src/copy/editor-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import { slideViewCopy } from "../../apps/web/src/copy/slide-view-copy"
import { test } from "./api-stack"
import { openEditor, savedNode, savedSlides } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const box = async (page: Page, selector: string) => {
  const found = await page.locator(selector).first().boundingBox()
  if (found === null) throw new Error(`no ${selector}`)
  return found
}

const notes = (page: Page) => page.locator("[data-notes-bar] textarea")

test("the Doom editor is the old editor's page: its columns, the slide number, notes and bar, with no top bar", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  await expect(page.locator("header")).toHaveCount(0)

  const left = page.locator("[data-editor-sidebar]")
  await expect(left.getByRole("link", { name: productCopy.goToDecks })).toHaveAttribute("href", /^\/$/)
  await expect(left.getByRole("button", { name: new RegExp(`^${editorFileCopy.deck.rename}`) })).toBeVisible()
  await expect(left.getByRole("button", { name: slideViewCopy.deck.gridView })).toHaveAttribute("aria-pressed", "false")
  await expect(left.getByRole("button", { name: slideListCopy.deck.addSlide })).toBeVisible()
  await expect(left.getByText(slideListCopy.deck.newSlide, { exact: true })).toBeVisible()

  const slide = await box(page, "[data-slide-box]")
  const label = await box(page, "[data-slide-label]")
  const bar = await box(page, "[data-notes-bar]")
  const tools = await box(page, `[role="toolbar"]`)
  await expect(page.locator("[data-slide-label]")).toHaveText("1")
  expect(label.y + label.height).toBeLessThanOrEqual(slide.y)
  expect(bar.y).toBeGreaterThan(slide.y + slide.height)
  expect(tools.y).toBeGreaterThan(bar.y + bar.height)
  expect(Math.abs(tools.x + tools.width / 2 - (bar.x + bar.width / 2))).toBeLessThan(2)
  expect(Math.abs(bar.width - slide.width)).toBeLessThan(2)

  const right = page.locator("[data-editor-panel]")
  await expect(right.locator("[data-zoom-readout]")).toBeVisible()
  await expect(right.getByRole("button", { name: presentCopy.present, exact: true })).toBeVisible()
  await expect(right.getByRole("button", { name: templateCopy.share, exact: true })).toBeEnabled()
  await expect(right.locator("[data-aira-panel]")).toBeVisible()
  await expect(page.locator("[data-zoom-percent]")).toHaveCount(0)
})

test("the canvas rings focus that Tab brought, and never focus a click brought, even after keys", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  const stage = page.locator("[data-editor-stage]")
  await stage.click({ position: { x: 40, y: 40 } })
  await page.keyboard.press("r")
  await page.keyboard.press("ArrowRight")
  await expect(stage).toBeFocused()
  await expect(stage).toHaveCSS("outline-style", "none")
  await page.keyboard.press("Shift+Tab")
  await expect(stage).not.toBeFocused()
  await page.keyboard.press("Tab")
  await expect(stage).toBeFocused()
  await expect(stage).toHaveCSS("outline-style", "solid")
  await expect(stage).toHaveCSS("outline-offset", "-2px")
})

test("the deck's name is renamed in the sidebar, titles the tab, is kept after a reload and shows on the home card", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const deck = "s:1"
  await page.getByRole("button", { name: new RegExp(`^${editorFileCopy.deck.rename}`) }).click()
  const field = page.getByRole("textbox", { name: editorFileCopy.deck.name })
  await field.fill("Board update")
  await field.press("Enter")
  await expect.poll(async () => (await savedNode(stack, opened, deck))?.name).toBe("Board update")
  await expect(page).toHaveTitle(tabTitleOf("Board update"))
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page.getByRole("button", { name: `${editorFileCopy.deck.rename}: Board update` })).toBeVisible()
  await page.getByRole("link", { name: productCopy.goToDecks }).click()
  const card = page.locator(`[data-deck="${opened.deck}"]`)
  await expect(card.getByRole("heading")).toHaveText("Board update")
})

test("presenter notes belong to their slide and are kept after a reload", async ({ page, context, stack }) => {
  const opened = await openEditor(page, context, stack)
  await notes(page).fill("Open with the number\nthen the plan")
  await page.locator("[data-slide-list]").click({ position: { x: 5, y: 400 } })
  await expect
    .poll(async () => ((await savedNode(stack, opened, opened.slide))?.notes as { chars: string } | undefined)?.chars)
    .toBe("Open with the number\nthen the plan")

  await page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect(page.locator('[data-slide-entry][aria-current="true"]')).toHaveAttribute("data-slide-entry", "2")
  await expect(notes(page)).toHaveValue("")
  await page.locator('[data-slide-entry="1"]').click()
  await expect(notes(page)).toHaveValue("Open with the number\nthen the plan")

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(notes(page)).toHaveValue("Open with the number\nthen the plan")
})

test("New slide offers the designed starting slides, and the plus adds a slide with a title", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const painted = page.locator("[data-slide-box] [data-node]")
  const menu = page.getByRole("button", { name: "Choose a layout for the new slide" })
  const choose = async (name: string) => {
    await menu.click()
    await page.getByRole("menuitem", { name, exact: true }).click()
  }
  await expect
    .poll(() => page.locator("[data-layout-menu]").evaluate((node) => getComputedStyle(node).display))
    .toBe("flex")
  expect(
    await page.locator("[data-layout-menu]").evaluate((node) => (node as HTMLElement).offsetHeight),
  ).toBeGreaterThan(200)
  await menu.click()
  const items = page.getByRole("menuitem")
  await expect(items).toHaveCount(4)
  for (const [at, name] of Object.values(editorCopy.slideStarts).entries()) {
    await expect(items.nth(at)).toHaveAccessibleName(name)
  }
  for (const [part, name] of Object.entries(editorCopy.slideStarts)) {
    const item = page.locator(`[data-layout="${part}"]`)
    await expect(item).toHaveAccessibleName(name)
    await expect(item.locator("[data-layout-thumb] [data-slide-paint]")).toBeVisible()
  }
  await expect(page.locator("[data-layout-thumb] [data-fonts-pending]")).toHaveCount(0)
  await page.locator('[data-layout="title"]').focus()
  await expect(page.locator('[data-layout="title"] > span:not([data-layout-thumb])')).toHaveCSS(
    "color",
    "rgb(255, 255, 255)",
  )
  await page.locator('[data-layout="grid"]').hover()
  await expect(page.locator('[data-layout="grid"] > span:not([data-layout-thumb])')).toHaveCSS(
    "color",
    "rgb(255, 255, 255)",
  )
  await expect(page.locator('[data-layout="title"] [data-run]').first()).not.toHaveCSS("color", "rgb(255, 255, 255)")
  await expect(page.locator('[data-layout="blank"] [data-node]')).toHaveCount(0)
  await expect(page.locator('[data-layout="title"] [data-node]')).toHaveCount(2)
  expect(await page.locator('[data-layout="grid"] [data-node]').count()).toBeGreaterThan(5)
  await page.keyboard.press("Escape")
  await choose(editorCopy.slideStarts.blank)
  await expect(painted).toHaveCount(0)
  await choose(editorCopy.slideStarts.title)
  await expect(painted).toHaveCount(2)
  await choose(editorCopy.slideStarts.grid)
  expect(await painted.count()).toBeGreaterThan(5)
  await expect(page.locator("[data-slide-entry]")).toHaveCount(4)
  await page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect(painted).toHaveCount(1)
  await expect.poll(async () => (await savedSlides(stack, opened)).length).toBe(5)
})

test("New slide builds no pictures until the pointer or focus arrives, and works from the keyboard alone", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  const trigger = page.getByRole("button", { name: "Choose a layout for the new slide" })
  const painted = page.locator("[data-layout-thumb] [data-slide-paint]")
  const items = page.getByRole("menuitem")
  await expect(page.locator("[data-layout-thumb-pending]")).toHaveCount(Object.keys(editorCopy.slideStarts).length)
  await page.evaluate(async () => {
    for (let turn = 0; turn < 30; turn += 1)
      await new Promise<void>((resolve) => requestIdleCallback(() => resolve(), { timeout: 500 }))
  })
  await expect(painted).toHaveCount(0)
  await trigger.focus()
  await expect(painted).toHaveCount(Object.keys(editorCopy.slideStarts).length)
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  await expect(items).toHaveCount(0)

  await page.keyboard.press("Enter")
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await expect(items).toHaveCount(4)
  for (const [at, name] of Object.values(editorCopy.slideStarts).entries()) {
    await expect(items.nth(at)).toHaveAccessibleName(name)
  }
  await expect(page.locator('[data-layout="title"]')).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(page.locator('[data-layout="text"]')).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  await expect(trigger).toBeFocused()

  await page.keyboard.press("Space")
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await expect(page.locator('[data-layout="title"]')).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  await expect(items).toHaveCount(0)
  await expect(trigger).not.toBeFocused()

  await trigger.focus()
  await page.keyboard.press("ArrowUp")
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await expect(items.last()).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
})

test("the zoom menu in the right column zooms the slide and goes back to fit", async ({ page, context, stack }) => {
  await openEditor(page, context, stack)
  const slide = page.locator("[data-slide-box]")
  const fitted = (await box(page, "[data-slide-box]")).width
  expect(fitted).toBeLessThan(1920)
  await page.locator("[data-zoom-readout]").click()
  await page.getByRole("menuitemradio", { name: zoomToOf(100) }).click()
  await expect.poll(async () => Math.round((await slide.boundingBox())?.width ?? 0)).toBe(1920)
  await page.locator("[data-zoom-readout]").click()
  await page.getByRole("menuitemradio", { name: zoomCopy.fit }).click()
  await expect.poll(async () => Math.round((await slide.boundingBox())?.width ?? 0)).toBe(Math.round(fitted))
})

test("Agent opens at 360 and Design at 240, the slide fits each, and a reload opens the panel the deck last showed", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  const column = page.locator("[data-editor-panel]")
  const readout = page.locator("[data-zoom-readout]")
  await expect(column.locator("[data-aira-panel]")).toBeVisible()
  expect((await box(page, "[data-editor-panel]")).width).toBe(360)
  const slideBefore = (await box(page, "[data-slide-box]")).width
  const zoomBefore = await readout.textContent()

  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await expect(page.locator("[data-design-panel]")).toBeVisible()
  expect((await box(page, "[data-editor-panel]")).width).toBe(240)
  await expect.poll(async () => (await box(page, "[data-slide-box]")).width).toBeGreaterThan(slideBefore)
  await expect(readout).not.toHaveText(zoomBefore ?? "")

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page.locator("[data-design-panel]")).toBeVisible()
  await page.getByRole("button", { name: editorCopy.panelAgent, exact: true }).click()
  await expect(column.locator("[data-aira-panel]")).toBeVisible()
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page.locator("[data-design-panel]")).toHaveCount(0)
  await expect(column.locator("[data-aira-panel]")).toBeVisible()
})

test("Present shows the deck full screen and Escape returns to the editor with the button focused", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  const button = page.getByRole("button", { name: presentCopy.present, exact: true })
  await button.click()
  await expect(page.locator("[data-present-show] [data-present-slide]")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-present-show]")).toHaveCount(0)
  await expect(button).toBeFocused()
})
