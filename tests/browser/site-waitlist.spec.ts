import { expect, type Page } from "@playwright/test"
import { test } from "./deck-test"
import { serveSite, signedOut, type ServedSite } from "./site-server.ts"

let site: ServedSite

test.beforeAll(async () => {
  site = await serveSite()
})

test.afterAll(async () => {
  await site.close()
})

test.use({ storageState: signedOut })

const token = "t".repeat(43)

async function answerWaitlist(page: Page, join: { status: number; body: object }) {
  const asked: { path: string; body: unknown }[] = []
  await page.route(/\/waitlist\/(join|leave)$/, async (route) => {
    const path = new URL(route.request().url()).pathname
    asked.push({ path, body: route.request().postDataJSON() })
    const answer = path.endsWith("/join") ? join : { status: 200, body: { ok: true } }
    await route.fulfill({ status: answer.status, contentType: "application/json", body: JSON.stringify(answer.body) })
  })
  return asked
}

async function deckLayout(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("[data-deck] section[aria-label]")].map((section) => {
      const slide = section.getBoundingClientRect()
      const shown = [...section.querySelectorAll("[data-plan-action]")].filter((node) =>
        node.checkVisibility({ visibilityProperty: true }),
      )
      const box = shown.length === 1 ? shown[0]?.getBoundingClientRect() : undefined
      if (!box || box.left < slide.left || box.right > slide.right || box.top < slide.top || box.bottom > slide.bottom)
        return null
      return { top: box.top - slide.top, left: box.left - slide.left, height: slide.height }
    }),
  )
}

async function layouts(page: Page) {
  const result = []
  for (const width of [1440, 844, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    const layout = await deckLayout(page)
    expect(layout, `one action inside each slide at ${String(width)}`).toHaveLength(3)
    expect(layout).not.toContain(null)
    expect(new Set(layout.map((item) => item?.height)).size).toBe(1)
    result.push(layout)
  }
  return result
}

test("Pro shows no price, joins in place, stays joined on return and leaves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const asked = await answerWaitlist(page, { status: 200, body: { ok: true, token } })
  await page.goto(`${site.origin}/pricing`)
  const pro = page.locator("section[aria-label=Pro]")
  await expect(pro.getByText("Not yet", { exact: true })).toBeVisible()
  await expect(page.getByText(/\$12|per editor|a month/)).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  const before = await layouts(page)
  const thumb = page.getByRole("navigation", { name: "Plans" }).getByRole("link", { name: /Pro/ })
  await thumb.click()
  await expect(thumb).toHaveAttribute("aria-current", "true")
  await expect(pro).toBeInViewport({ ratio: 0.5 })

  const field = pro.getByLabel("Email for the Pro waitlist")
  await field.fill("Ada@Example.com")
  await field.press("Enter")
  const status = pro.getByText("You're on the waitlist")
  await expect(status).toBeVisible()
  await expect(status).toBeFocused()
  expect(await status.evaluate((node) => getComputedStyle(node).outlineStyle)).not.toBe("solid")
  expect(asked).toEqual([{ path: "/waitlist/join", body: { email: "ada@example.com" } }])
  expect(await layouts(page)).toEqual(before)

  await page.reload()
  await thumb.click()
  await expect(status).toBeVisible()
  await expect(field).toBeHidden()

  await pro.getByRole("button", { name: "Leave the waitlist" }).click()
  await expect(field).toBeVisible()
  await expect(field).toBeFocused()
  await expect(pro.getByRole("status")).toHaveText("You left the waitlist.")
  expect(await layouts(page)).toEqual(before)
  expect(asked.at(-1)).toEqual({ path: "/waitlist/leave", body: { token } })
  await page.reload()
  await expect(field).toBeVisible()
})

test("the landing page's Pro card joins in place, stays joined on return and leaves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const asked = await answerWaitlist(page, { status: 200, body: { ok: true, token } })
  await page.goto(`${site.origin}/#plan-pro`)
  const pro = page.getByRole("article", { name: /^Pro$/ })
  await expect(pro).toBeInViewport({ ratio: 0.5 })
  await expect(pro.getByText(/^Not yet$/)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const heights = () =>
    page.getByRole("article").evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().height))
  const before = await heights()
  const field = pro.getByLabel("Email for the Pro waitlist")
  await field.fill("Ada@Example.com")
  await field.press("Enter")
  await expect(pro.getByText("You're on the waitlist")).toBeFocused()
  expect(asked).toEqual([{ path: "/waitlist/join", body: { email: "ada@example.com" } }])
  expect(await heights()).toEqual(before)
  await page.reload()
  await expect(field).toBeHidden()
  await pro.getByRole("button", { name: "Leave the waitlist" }).click()
  await expect(field).toBeFocused()
  expect(asked.at(-1)).toEqual({ path: "/waitlist/leave", body: { token } })
})

test("a bad address marks the field, a busy server only says how long to wait", async ({ page }) => {
  await answerWaitlist(page, { status: 429, body: { ok: false, refusal: "busy", minutes: 42 } })
  await page.goto(`${site.origin}/pricing`)
  const pro = page.locator("section[aria-label=Pro]")
  const field = pro.getByLabel("Email for the Pro waitlist")
  await page.evaluate(() => document.fonts.ready)
  await page.getByRole("navigation", { name: "Plans" }).getByRole("link", { name: /Pro/ }).click()
  const before = await deckLayout(page)
  await field.fill("ada")
  await field.press("Enter")
  await expect(pro.getByRole("alert")).toHaveText("Use an email like me@example.com.")
  await expect(field).toHaveAttribute("aria-invalid", "true")
  expect(await deckLayout(page)).toEqual(before)
  await field.fill("ada@example.com")
  await expect(pro.getByRole("alert")).toHaveCount(0)
  await field.press("Enter")
  await expect(pro.getByRole("alert")).toHaveText("Unable to join right now. Try again in 42 minutes.")
  await expect(field).not.toHaveAttribute("aria-invalid", "true")
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  }
})

test("the deck keeps its place when a key comes from the header, an answer comes late or the address changes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/waitlist\/join$/, async (route) => {
    await held
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, token }) })
  })
  await page.goto(`${site.origin}/pricing`)
  const strip = page.getByRole("navigation", { name: "Plans" })
  const free = strip.getByRole("link", { name: /Free/ })
  const pro = strip.getByRole("link", { name: /Pro/ })
  const enterprise = strip.getByRole("link", { name: /Enterprise/ })
  await strip.scrollIntoViewIfNeeded()

  await page.getByRole("link", { name: "Pricing", exact: true }).first().focus()
  await page.keyboard.press("ArrowRight")
  await expect(free).toHaveAttribute("aria-current", "true")

  await page.evaluate(() => {
    location.hash = "#plan-pro"
  })
  await expect(pro).toHaveAttribute("aria-current", "true")
  const field = page.locator("section[aria-label=Pro]").getByLabel("Email for the Pro waitlist")
  await field.fill("ada@example.com")
  await field.press("Enter")
  await page.locator("[data-stage]").evaluate((stage) => stage.scrollTo({ left: stage.scrollWidth }))
  await expect(enterprise).toHaveAttribute("aria-current", "true")
  await expect(page).toHaveURL(/#plan-enterprise$/)
  await expect(field).toBeFocused()
  release()
  await expect(page.locator("section[aria-label=Pro] [data-waitlist][data-joined]")).toBeAttached()
  await expect(enterprise).toHaveAttribute("aria-current", "true")
  await expect(page.locator("section[aria-label=Enterprise]")).toBeInViewport({ ratio: 0.5 })

  await page.keyboard.press("ArrowLeft")
  await expect(pro).toHaveAttribute("aria-current", "true")
  await expect(page).toHaveURL(/#plan-pro$/)
  await free.click()
  await expect(page).toHaveURL(/#plan-free$/)
})
