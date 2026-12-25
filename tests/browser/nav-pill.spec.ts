import { expect } from "@playwright/test"
import { test } from "./deck-test"
import { duringFontSwap } from "./site-fonts"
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
    const airDeck = tabs.locator('a[href="#air-deck"]')
    const agents = tabs.locator('a[href="#agents"]')
    const widths = () => links.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().width))

    if (reducedMotion === "no-preference") await expect(tabs).toHaveAttribute("data-pill-ready", "")
    await expect(airDeck).toHaveAttribute("aria-current", "location")
    await expect(airDeck).toHaveCSS("font-weight", "500")
    await expect(agents).toHaveCSS("font-weight", "400")
    const initial = await widths()
    expect(initial).toHaveLength(4)

    await agents.click()
    await expect(agents).toHaveAttribute("aria-current", "location")
    await expect(airDeck).toHaveCSS("font-weight", "400")
    await expect(agents).toHaveCSS("font-weight", "500")
    expect(await widths(), reducedMotion).toEqual(initial)
  }
})

test("a nav tab eases its colour and presses with the strong curve", async ({ page }) => {
  await page.goto(site.origin)
  const transition = await page
    .locator(".nav-tab")
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element)
      return {
        properties: style.transitionProperty.split(/, /),
        durations: style.transitionDuration.split(/, /),
        timings: style.transitionTimingFunction.split(/, (?![^(]*\))/),
      }
    })
  expect(transition).toEqual({
    properties: ["color", "transform"],
    durations: ["0.15s", "0.15s"],
    timings: ["ease", "cubic-bezier(0.22, 1, 0.36, 1)"],
  })
})

for (const width of [320, 390]) {
  test(`landing headings keep their lines and fit at ${width}px when Newsreader arrives`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    const { before, after } = await duringFontSwap(page, site.origin, "newsreaderDisplay", () =>
      page.evaluate(() => {
        const headings = [...document.querySelectorAll("main :is(h1, h2):not(.sr-only)")]
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          headings: headings.map((heading) => {
            const range = document.createRange()
            range.selectNodeContents(heading)
            const { left, right } = range.getBoundingClientRect()
            return {
              title: heading.textContent?.trim(),
              lines: range.getClientRects().length,
              fits: left >= 0 && right <= innerWidth,
            }
          }),
        }
      }),
    )
    expect(before.overflow).toBe(0)
    expect(before.headings.every((heading) => heading.fits)).toBe(true)
    expect(before.headings.find((heading) => heading.title === "Bring any agent.")?.lines).toBe(1)
    expect(after).toEqual(before)
  })
}

test("the pricing heading text and lead stay in place when Newsreader arrives", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  const heading = page.locator("#pricing h2")
  const { before, after } = await duringFontSwap(page, `${site.origin}/#pricing`, "newsreaderDisplay", () =>
    heading.evaluate((element) => {
      const lead = element.nextElementSibling
      if (!lead) throw new Error("missing pricing lead")
      const range = document.createRange()
      range.selectNodeContents(element)
      const { x, width } = range.getBoundingClientRect()
      return { x, width, leadOffset: lead.getBoundingClientRect().top - element.getBoundingClientRect().top }
    }),
  )
  expect(after.leadOffset).toBe(before.leadOffset)
  expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(2)
})
