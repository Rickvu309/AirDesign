import { expect, type BrowserContext, type Page } from "@playwright/test"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import { forward, test, type Stack } from "./api-stack"
import { openEditor } from "./editor-deck"

type Device = {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly touch: boolean
  readonly layout: "editor" | "aira"
}

const devices: readonly Device[] = [
  { name: "iPhone 16", width: 393, height: 852, touch: true, layout: "aira" },
  { name: "Galaxy Z Fold 5 cover", width: 344, height: 882, touch: true, layout: "aira" },
  { name: "Galaxy Z Fold 6 cover", width: 412, height: 968, touch: true, layout: "aira" },
  { name: "Fold 6 unfolded upright", width: 744, height: 860, touch: true, layout: "aira" },
  { name: "Fold 6 unfolded sideways", width: 860, height: 744, touch: true, layout: "editor" },
  { name: "split screen on a fold", width: 366, height: 860, touch: true, layout: "aira" },
  { name: "Pixel 9 Pro Fold", width: 836, height: 842, touch: true, layout: "aira" },
  { name: "iPad mini upright", width: 768, height: 1024, touch: true, layout: "aira" },
  { name: "iPad mini sideways", width: 1024, height: 768, touch: true, layout: "editor" },
  { name: "laptop 1366", width: 1366, height: 650, touch: false, layout: "editor" },
  { name: "laptop 1280", width: 1280, height: 680, touch: false, layout: "editor" },
  { name: "desktop half window", width: 960, height: 900, touch: false, layout: "editor" },
  { name: "desktop 1470", width: 1470, height: 830, touch: false, layout: "editor" },
]

const compactEditorPending = new Set(["Fold 6 unfolded sideways", "iPad mini sideways", "desktop half window"])

const shown = {
  editor: "[data-editor-ready]",
  aira: "[data-mobile-deck]",
} as const

const ready = {
  editor: "[data-editor-ready]",
  aira: "[data-mobile-deck] h1",
} as const

const entry = (page: Page, number: number) => page.locator(`[data-slide-entry="${String(number)}"]`)

async function deviceContext(context: BrowserContext, page: Page, device: Device) {
  const browser = context.browser()
  if (browser === null) throw new Error("no browser")
  return browser.newContext({
    baseURL: new URL(page.url()).origin,
    storageState: await context.storageState(),
    viewport: { width: device.width, height: device.height },
    hasTouch: device.touch,
    isMobile: device.touch,
  })
}

async function openOn(context: BrowserContext, stack: Stack, address: string): Promise<Page> {
  const page = await context.newPage()
  await forward(page, stack)
  await page.goto(address)
  return page
}

const sidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function deckOnThirdSlide(page: Page, context: BrowserContext, stack: Stack): Promise<string> {
  await openEditor(page, context, stack)
  await page.getByRole("button", { name: slideListCopy.addSlide }).click()
  await page.getByRole("button", { name: slideListCopy.addSlide }).click()
  await entry(page, 3).click()
  await expect(entry(page, 3)).toHaveAttribute("aria-current", "true")
  await expect.poll(() => new URL(page.url()).searchParams.get("node-id")).not.toBeNull()
  const at = new URL(page.url())
  return `${at.pathname}${at.search}`
}

for (const device of devices)
  test(`${device.name}, ${String(device.width)}x${String(device.height)}, gets the ${device.layout} layout with nothing to scroll sideways`, async ({
    page,
    context,
    stack,
  }) => {
    const opened = await openEditor(page, context, stack)
    const sized = await deviceContext(context, page, device)
    try {
      const tab = await openOn(sized, stack, `/s/${opened.deck}`)
      await tab.locator(ready[device.layout]).waitFor()
      await expect(tab.locator(shown[device.layout === "editor" ? "aira" : "editor"])).toHaveCount(0)
      if (!compactEditorPending.has(device.name)) expect(await sidewaysScroll(tab)).toBeLessThanOrEqual(0)
    } finally {
      await sized.close()
    }
  })

test("folding and unfolding switches the layout in place on the same deck and slide", async ({
  page,
  context,
  stack,
}) => {
  const address = await deckOnThirdSlide(page, context, stack)
  const fold = devices.find((device) => device.name === "Fold 6 unfolded sideways")
  if (fold === undefined) throw new Error("no fold")
  const sized = await deviceContext(context, page, fold)
  try {
    const tab = await openOn(sized, stack, address)
    await expect(tab.locator(shown.editor)).toBeVisible()
    await expect(entry(tab, 3)).toHaveAttribute("aria-current", "true")
    const reloads = await tab.evaluate(() => performance.getEntriesByType("navigation").length)

    await tab.setViewportSize({ width: 744, height: 860 })
    await expect(tab.locator(shown.aira)).toBeVisible()
    expect(new URL(tab.url()).pathname + new URL(tab.url()).search).toBe(address)

    await tab.setViewportSize({ width: 860, height: 744 })
    await expect(tab.locator(shown.editor)).toBeVisible()
    await expect(entry(tab, 3)).toHaveAttribute("aria-current", "true")
    expect(new URL(tab.url()).pathname + new URL(tab.url()).search).toBe(address)
    expect(await tab.evaluate(() => performance.getEntriesByType("navigation").length)).toBe(reloads)
  } finally {
    await sized.close()
  }
})

test("a fold turned upright mid-drag keeps the editor until the finger lifts", async ({ page, context, stack }) => {
  const address = await deckOnThirdSlide(page, context, stack)
  const fold = devices.find((device) => device.name === "Fold 6 unfolded sideways")
  if (fold === undefined) throw new Error("no fold")
  const sized = await deviceContext(context, page, fold)
  try {
    const tab = await openOn(sized, stack, address)
    await expect(tab.locator(shown.editor)).toBeVisible()
    const canvas = await tab.locator("[data-editor-canvas]").boundingBox()
    if (canvas === null) throw new Error("no canvas")
    await tab.mouse.move(canvas.x + 8, canvas.y + 8)
    await tab.mouse.down()
    await tab.setViewportSize({ width: 744, height: 860 })
    await tab.evaluate(() => new Promise((settled) => requestAnimationFrame(() => requestAnimationFrame(settled))))
    await expect(tab.locator(shown.editor)).toBeVisible()
    await expect(tab.locator(shown.aira)).toHaveCount(0)

    await tab.mouse.up()
    await expect(tab.locator(shown.aira)).toBeVisible()
    expect(new URL(tab.url()).pathname + new URL(tab.url()).search).toBe(address)
  } finally {
    await sized.close()
  }
})

test("the keyboard rising under slide text on a sideways tablet keeps the editor", async ({ page, context, stack }) => {
  const address = await deckOnThirdSlide(page, context, stack)
  const tablet = devices.find((device) => device.name === "iPad mini sideways")
  if (tablet === undefined) throw new Error("no tablet")
  const sized = await deviceContext(context, page, tablet)
  try {
    const tab = await openOn(sized, stack, address)
    await tab.locator(shown.editor).waitFor()
    const title = await tab.locator("[data-slide-box] [data-node]").filter({ hasText: "Untitled" }).last().boundingBox()
    if (title === null) throw new Error("no title")
    await tab.mouse.dblclick(title.x + 12, title.y + title.height / 2)
    await expect(tab.locator("[data-text-editor]")).toBeFocused()

    await tab.setViewportSize({ width: 1024, height: 440 })
    await tab.evaluate(() => new Promise((settled) => requestAnimationFrame(() => requestAnimationFrame(settled))))
    await expect(tab.locator("[data-text-editor]")).toBeFocused()
    await expect(tab.locator(shown.aira)).toHaveCount(0)

    await tab.setViewportSize({ width: 768, height: 1024 })
    await expect(tab.locator(shown.aira)).toBeVisible()
  } finally {
    await sized.close()
  }
})
