import { expect } from "@playwright/test"

const desktop = { width: 1470, height: 923 }
const phone = { width: 390, height: 844 }
const landscape = { width: 844, height: 390 }
const narrow = { width: 320, height: 568 }

async function scrollTo(page, selector) {
  await page.evaluate((target) => {
    const section = document.querySelector(target)
    section.scrollIntoView({ behavior: "instant", block: "start" })
  }, selector)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))))
}

async function scrollToEnd(page) {
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }))
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))))
}

async function openAt(kit, size) {
  await kit.page.setViewportSize(size)
  await kit.page.goto(`${kit.siteOrigin}/`)
  await expect(kit.page.getByRole("heading", { level: 1 })).toHaveText("Clarity is the edge.")
}

async function seesBothProducts(page) {
  const line = page.getByText("Make a deck with Air Deck or a page with Air Page.")
  await expect(line).toContainText("AirDesign is one studio where you and your agent design.")
  await expect(line).toBeInViewport({ ratio: 1 })
}

async function seesPageExamples(page) {
  const section = page.locator("#air-page")
  await expect(section.getByRole("heading", { level: 2 })).toContainText("Air Page")
  await expect(section.getByRole("listitem").filter({ has: page.getByRole("img") })).toHaveCount(4)
  for (const picture of await section.getByRole("img").all()) {
    await picture.scrollIntoViewIfNeeded()
    await expect.poll(() => picture.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0)
  }
  await scrollTo(page, "#air-page")
}

export default async function drive(kit) {
  const { page, siteOrigin, capture, note } = kit
  await openAt(kit, desktop)
  await seesBothProducts(page)
  await capture("landing-hero")
  await scrollTo(page, "#air-page")
  await seesPageExamples(page)
  await expect(page.locator("[data-nav-tabs] [aria-current]")).toHaveAttribute("href", "#product")
  await capture("landing-air-page")
  await openAt(kit, landscape)
  await capture("landing-hero-landscape")
  await openAt(kit, narrow)
  await capture("landing-hero-narrow")
  await openAt(kit, phone)
  await seesBothProducts(page)
  await capture("landing-hero-phone")
  await scrollTo(page, "#product")
  await expect(page.locator("#product")).toContainText("Air Deck")
  await capture("landing-product-phone")
  await scrollTo(page, "#air-page")
  await seesPageExamples(page)
  await capture("landing-air-page-phone")
  await scrollTo(page, "#agents")
  await capture("landing-agents-phone")
  await scrollTo(page, "#pricing")
  await capture("landing-pricing-phone")
  await scrollToEnd(page)
  await capture("landing-footer-phone")
  const reach = await page.evaluate(() => ({
    across: document.documentElement.scrollWidth,
    shown: document.documentElement.clientWidth,
  }))
  note(`the landing page at ${siteOrigin}/ is ${reach.across} px wide in a ${reach.shown} px phone`)
}
