import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { undoCopy } from "../../apps/web/src/copy/undo-copy"
import { test } from "./api-stack"
import { covers } from "./gesture"
import { accent, landNodes, openEditor, savedNode, spot } from "./editor-deck"

const toggle = (page: Page) => page.getByRole("button", { name: editorCopy.sidePanel, exact: true })
const widthOf = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())?.width ?? 0
const scrolls = (page: Page) =>
  page.evaluate(() => ({
    sideways: document.documentElement.scrollWidth > window.innerWidth,
    downward: document.documentElement.scrollHeight > window.innerHeight,
  }))

test.describe("a mouse window narrower than 1280px", () => {
  test.use({ viewport: { width: 960, height: 900 } })

  test("gets the compacted editor with the panel hidden, and nothing scrolls", async ({ page, context, stack }) => {
    await openEditor(page, context, stack)
    expect(await widthOf(page, "[data-editor-sidebar]")).toBe(136)
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false")
    await expect(page.getByRole("toolbar", { name: editorCopy.tools })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole("button", { name: undoCopy.undo, exact: true })).toHaveCount(0)
    expect(await scrolls(page)).toEqual({ sideways: false, downward: false })

    await toggle(page).click()
    await expect(page.locator("[data-editor-panel]")).toBeVisible()
    expect(await widthOf(page, "[data-editor-panel]")).toBe(276)
    expect(await scrolls(page)).toEqual({ sideways: false, downward: false })
  })
})

test.describe("a short laptop screen", () => {
  test.use({ viewport: { width: 1366, height: 650 } })

  test("keeps the desktop editor whole, toolbar included", async ({ page, context, stack }) => {
    await openEditor(page, context, stack)
    expect(await widthOf(page, "[data-editor-sidebar]")).toBe(248)
    await expect(page.locator("[data-editor-panel]")).toBeVisible()
    await expect(page.getByRole("toolbar", { name: editorCopy.tools })).toBeInViewport({ ratio: 1 })
    expect(await scrolls(page)).toEqual({ sideways: false, downward: false })
  })
})

test.describe("a touch screen held sideways", () => {
  test.use({ viewport: { width: 860, height: 744 }, hasTouch: true, isMobile: true })

  test("pinch zooms the canvas, and the toolbar's Undo and Redo turn a finger's resize", async ({
    page,
    context,
    stack,
  }) => {
    covers("undo", "redo")
    const opened = await openEditor(page, context, stack)
    await landNodes(stack, opened, [
      { id: "m:1", type: "shape", parent: opened.slide, props: { box: spot(1200, 400, 400, 300), fills: accent } },
    ])
    const zoom = page.locator("[data-zoom-readout]").first()
    const before = await zoom.innerText()
    const box = await page.locator("[data-slide-box]").boundingBox()
    if (box === null) throw new Error("no slide painted")
    const cdp = await context.newCDPSession(page)
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const fingers = (spread: number) => [
      { x: centre.x - spread / 2, y: centre.y, id: 1 },
      { x: centre.x + spread / 2, y: centre.y, id: 2 },
    ]
    const pinch = async (from: number, to: number) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(from).slice(0, 1) })
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(from) })
      for (let step = 1; step <= 8; step++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: fingers(from + ((to - from) * step) / 8),
        })
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    }
    await pinch(100, 260)
    await expect.poll(async () => Number.parseInt(await zoom.innerText())).toBeGreaterThan(Number.parseInt(before) * 2)
    await expect(page.locator("[data-selection-outline]")).toHaveCount(0)
    await pinch(260, 100)
    await expect(zoom).toHaveText(before)

    const bar = await page.locator('[data-slide-box] [data-node="m:1"]').boundingBox()
    if (bar === null) throw new Error("bar not painted")
    await page.touchscreen.tap(bar.x + bar.width / 2, bar.y + bar.height / 2)
    await expect(page.locator('[data-selection-outline="m:1"]')).toBeAttached()
    const corner = { x: bar.x + bar.width + 11, y: bar.y + bar.height + 11 }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...corner, id: 3 }] })
    for (let step = 1; step <= 6; step++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: corner.x + step * 8, y: corner.y + step * 6, id: 3 }],
      })
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    const width = async () => ((await savedNode(stack, opened, "m:1"))?.box as { w: number } | undefined)?.w
    await expect.poll(width).toBeGreaterThan(400)

    await page.getByRole("button", { name: undoCopy.undo, exact: true }).tap()
    await expect.poll(width).toBe(400)
    await page.getByRole("button", { name: undoCopy.redo, exact: true }).tap()
    await expect.poll(width).toBeGreaterThan(400)
  })
})
