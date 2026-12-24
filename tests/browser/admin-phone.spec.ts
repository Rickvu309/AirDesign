import { expect, type CDPSession, type Page } from "@playwright/test"
import {
  sampleOverview,
  samplePeople,
  samplePerson,
  samplePersonCredited,
  samplePersonServices,
  sampleServices,
} from "../../apps/web/src/admin/admin-sample.ts"
import { adminChangesCopy } from "../../apps/web/src/copy/admin-changes-copy.ts"
import { adminAddButton, adminCopy } from "../../apps/web/src/copy/admin-copy.ts"
import { adminJumpCopy } from "../../apps/web/src/copy/admin-jump-copy.ts"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { test } from "./deck-test"
import { heldReply } from "./held-reply"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

const first = samplePeople.people[0]!
const crowd = {
  ...samplePeople,
  people: Array.from({ length: 60 }, (_, at) => ({ ...first, name: `Guest ${at}`, email: `guest${at}@example.com` })),
}

async function openAdmin(page: Page, path: string) {
  await page.route("**/admin/data/**", async (route) => {
    const asked = new URL(route.request().url()).pathname
    const { service, email } = route.request().postDataJSON() as { service?: string; email?: string }
    if (asked.endsWith("/people")) return route.fulfill({ json: crowd })
    if (asked.endsWith("/person")) return route.fulfill({ json: samplePerson })
    if (asked.endsWith("/overview")) return route.fulfill({ json: sampleOverview })
    if (service === "linear") return route.fulfill({ json: { links: [] } })
    const { [service ?? ""]: found } = (email === undefined ? sampleServices : samplePersonServices) as unknown as {
      [name: string]: { source: object } | undefined
    }
    return route.fulfill(found === undefined ? { status: 404, json: {} } : { json: found.source })
  })
  await page.goto(path)
  return page.context().newCDPSession(page)
}

async function drag(finger: CDPSession, x: number, from: number, to: number) {
  await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: from }] })
  for (let step = 1; step <= 10; step++)
    await finger.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: from + ((to - from) * step) / 10 }],
    })
}

const lift = (finger: CDPSession) => finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
const tabs = (page: Page) => page.getByRole("navigation", { name: adminCopy.admin })
const scrolled = (page: Page) => page.evaluate(() => window.scrollY)

test("the More sheet stays under the finger and a pull down closes it", async ({ page }) => {
  const finger = await openAdmin(page, "/admin")
  await tabs(page).getByRole("button", { name: adminCopy.more }).tap()
  const sheet = page.getByRole("dialog", { name: adminCopy.more })
  await expect(sheet.getByRole("link", { name: adminChangesCopy.title })).toBeVisible()
  await sheet.evaluate((element) => Promise.all(element.getAnimations().map((each) => each.finished)))
  const top = (await sheet.boundingBox())!.y
  await drag(finger, 195, top + 12, top + 212)
  const moved = (await sheet.boundingBox())!.y - top
  expect(moved).toBeGreaterThan(150)
  expect(moved).toBeLessThanOrEqual(200)
  await finger.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 195, y: top + 392 }] })
  await expect.poll(async () => (await sheet.boundingBox())!.y - top).toBeGreaterThan(350)
  await lift(finger)
  await expect(sheet).toHaveCount(0)
})

test("going back from a person returns to the same place in the filtered list", async ({ page }) => {
  await openAdmin(page, "/admin/people?q=guest")
  await expect(page.getByRole("link", { name: "Guest 1", exact: true })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 1800))
  await expect(page.getByRole("link", { name: "Guest 30", exact: true })).toBeInViewport()
  const place = await scrolled(page)
  expect(place).toBeGreaterThan(500)
  await page.getByRole("link", { name: "Guest 30", exact: true }).tap()
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  expect(await scrolled(page)).toBe(0)
  await page.getByRole("link", { name: adminCopy.people, exact: true }).first().tap()
  await expect(page.getByRole("link", { name: "Guest 30", exact: true })).toBeInViewport()
  expect(await scrolled(page)).toBe(place)
  await expect(page).toHaveURL(/\?q=guest$/)
})

test("a tap on the open tab goes back to the top", async ({ page }) => {
  await openAdmin(page, "/admin/people")
  await expect(page.getByRole("link", { name: "Guest 1", exact: true })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 1200))
  await tabs(page).getByRole("link", { name: adminCopy.people }).tap()
  await expect.poll(() => scrolled(page)).toBe(0)
})

test("search fills the screen, never zooms the page and Cancel closes it", async ({ page }) => {
  await openAdmin(page, "/admin")
  await page.getByRole("button", { name: adminJumpCopy.find }).tap()
  const search = page.getByRole("dialog", { name: adminJumpCopy.title })
  expect(await search.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 })
  await expect(search.getByRole("combobox")).toHaveCSS("font-size", "16px")
  await search.getByRole("button", { name: productCopy.cancel }).tap()
  await expect(search).toHaveCount(0)
})

for (const turned of [false, true])
  test(`adding credits closes the form and leaves Back in reach${turned ? " when the phone is turned" : ""}`, async ({
    page,
  }) => {
    await openAdmin(page, "/admin/people/ana%40example.com")
    const held = heldReply()
    const { credits, creditHistory } = samplePersonCredited
    await page.route("**/admin/data/add-credits", async (route) => {
      await held.promise
      await route.fulfill({ json: { ok: true, credits, creditHistory } })
    })
    await page.getByRole("button", { name: adminCopy.addCredits, exact: true }).tap()
    const form = page.getByRole("dialog")
    await form.getByRole("button", { name: adminAddButton(1000) }).tap()
    await expect(form.getByRole("button", { name: adminCopy.adding })).toBeDisabled()
    if (turned) await page.setViewportSize({ width: 844, height: 390 })
    held.release()
    await expect(page.getByRole("button", { name: adminCopy.undo })).toBeVisible()
    await expect(form).toHaveCount(0)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole("link", { name: adminCopy.people, exact: true }).first().tap()
    await expect(page.getByRole("heading", { level: 1, name: adminCopy.people })).toBeVisible()
  })
