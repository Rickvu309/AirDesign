import { expect } from "@playwright/test"
import { test } from "./deck-test"
import { serveSite, type ServedSite } from "./site-server.ts"

let site: ServedSite

test.beforeAll(async () => {
  site = await serveSite()
})

test.afterAll(async () => {
  await site.close()
})

test.use({ viewport: { width: 1470, height: 923 }, reducedMotion: "no-preference" })

test("the nav pill moves for as long as the panel token says", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("readystatechange", () => {
      document.documentElement.style.setProperty("--ease-panel", "500ms cubic-bezier(0.32, 0.72, 0, 1)")
    })
    const durations: number[] = []
    Object.assign(window, { pillDurations: durations })
    const animate = Element.prototype.animate
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
      if (this.hasAttribute("data-nav-pill") && typeof args[1] === "object") {
        durations.push(Number(args[1].duration))
      }
      return animate.apply(this, args)
    }
  })
  await page.goto(site.origin)
  await page.evaluate(() => document.fonts.ready)
  await page.getByRole("link", { name: "Agents" }).first().click()
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "pillDurations") as number[])).not.toEqual([])
  const durations = await page.evaluate(() => Reflect.get(window, "pillDurations") as number[])
  expect(new Set(durations)).toEqual(new Set([500]))
})

test("desktop nav tabs keep their widths as the active tab changes with and without motion", async ({ page }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion })
    await page.goto(site.origin)
    await page.evaluate(() => document.fonts.ready)
    const tabs = page.locator("[data-nav-tabs]")
    const links = tabs.getByRole("link")
    const product = tabs.locator('a[href="#product"]')
    const agents = tabs.locator('a[href="#agents"]')
    const widths = () => links.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().width))

    if (reducedMotion === "no-preference") await expect(tabs).toHaveAttribute("data-pill-ready", "")
    await expect(product).toHaveAttribute("aria-current", "location")
    await expect(product).toHaveCSS("font-weight", "500")
    await expect(agents).toHaveCSS("font-weight", "400")
    const initial = await widths()
    expect(initial).toHaveLength(3)

    await agents.click()
    await expect(agents).toHaveAttribute("aria-current", "location")
    await expect(product).toHaveCSS("font-weight", "400")
    await expect(agents).toHaveCSS("font-weight", "500")
    expect(await widths(), reducedMotion).toEqual(initial)
  }
})

test("the pricing heading keeps its width when Newsreader arrives", async ({ page }) => {
  let release = () => {}
  const font = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/newsreader-latin-wght-normal\.[^.]+\.woff2$/, async (route) => {
    await font
    await route.continue()
  })
  const heading = page.locator("#pricing h2")
  const position = () =>
    heading.evaluate((element) => ({
      x: element.getBoundingClientRect().x,
      width: element.getBoundingClientRect().width,
    }))

  await page.emulateMedia({ reducedMotion: "reduce" })
  let before
  try {
    await page.goto(`${site.origin}/#pricing`, { waitUntil: "domcontentloaded" })
    await expect(heading).toBeInViewport()
    expect(await page.evaluate(() => document.fonts.check('16px "Newsreader Variable"'))).toBe(false)
    before = await position()
  } finally {
    release()
  }
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.fonts.check('16px "Newsreader Variable"'))).toBe(true)
  expect(await position()).toEqual(before)
})
