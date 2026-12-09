import { expect, type Page, type Response } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { test } from "./api-stack"
import { clickSlide, landProps, openEditor, otherTab, savedNode } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

test.use({ viewport: { width: 1600, height: 1000 } })

const catalog = () => import("../../packages/catalog/src/index.ts")

async function markOld(page: Page) {
  await page.evaluate(() => Object.assign(window, { staleTabMark: true }))
}

const stillOld = (page: Page) =>
  page.evaluate(() => (window as unknown as { staleTabMark?: boolean }).staleTabMark === true)

async function served(page: Page) {
  const { reloadStamp } = await catalog()
  const now = { stamp: reloadStamp, opened: false }
  page.on("request", (request) => {
    if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) return
    if (now.opened) now.stamp = reloadStamp
    now.opened = true
  })
  return {
    stamp: () => now.stamp,
    deploy: () => {
      now.stamp = reloadStamp + 1
    },
    heard: (path: string) =>
      page.waitForResponse(
        (answer: Response) =>
          new URL(answer.url()).pathname === path && answer.headers()["x-airdesign-reload"] === String(reloadStamp + 1),
      ),
  }
}

test("an old tab on a new House deck reloads as soon as it opens, before it sends a single edit", async ({
  page,
  context,
  stack,
}) => {
  const { doomRoutes } = await catalog()
  const server = await served(page)
  server.deploy()
  const order: string[] = []
  page.on("load", () => order.push("load"))
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === doomRoutes.edit.path) order.push("edit")
  })
  const opened = await openEditor(page, context, stack, server.stamp)
  await expect.poll(() => order.filter((each) => each === "load")).toHaveLength(2)
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  expect(order.slice(0, 2)).toEqual(["load", "load"])
  const title = (await savedNode(stack, opened, "s:4"))?.box as Box
  await clickSlide(page, title.x + title.w / 2, title.y + title.h / 2)
  await page.keyboard.press("Shift+ArrowRight")
  await expect.poll(async () => ((await savedNode(stack, opened, "s:4"))?.box as Box).x).toBe(title.x + 10)
  expect(order.filter((each) => each === "load")).toHaveLength(2)
})

test("an old tab waits while the person types, then reloads once they stop, with the typed words saved", async ({
  page,
  context,
  stack,
}) => {
  const { doomRoutes } = await catalog()
  const server = await served(page)
  const opened = await openEditor(page, context, stack, server.stamp)
  await markOld(page)
  const title = (await savedNode(stack, opened, "s:4"))?.box as Box

  await clickSlide(page, title.x + title.w / 2, title.y + title.h / 2)
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-text-editor]")).toBeFocused()
  server.deploy()
  const heard = server.heard(doomRoutes.edit.path)
  await page.keyboard.type("Draft")
  await heard
  await page.keyboard.type(" B")
  await expect(page.locator("[data-text-editor]")).toBeFocused()
  expect(await stillOld(page)).toBe(true)

  const reloaded = page.waitForEvent("load")
  await page.keyboard.press("Escape")
  await reloaded
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  expect(await stillOld(page)).toBe(false)
  await expect(page.locator('[data-slide-box] [data-node="s:4"]')).toContainText("Draft B")
  await expect.poll(async () => JSON.stringify((await savedNode(stack, opened, "s:4"))?.text)).toContain("Draft B")
  await expect(page.getByText(productCopy.newerVersion)).toHaveCount(0)
})

test("an old tab offline keeps three edits and never reloads, then reloads once back online with every edit sent", async ({
  page,
  context,
  stack,
}) => {
  const { doomRoutes } = await catalog()
  const server = await served(page)
  const opened = await openEditor(page, context, stack, server.stamp)
  await markOld(page)
  const title = (await savedNode(stack, opened, "s:4"))?.box as Box

  await clickSlide(page, title.x + title.w / 2, title.y + title.h / 2)
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-text-editor]")).toBeFocused()
  server.deploy()
  const heard = server.heard(doomRoutes.edit.path)
  await page.keyboard.type("Q3")
  await heard
  let offline = true
  await page.route(
    (url) => url.pathname.startsWith("/doom/"),
    (route) => (offline ? route.abort("internetdisconnected") : route.fallback()),
  )
  await context.setOffline(true)
  await page.keyboard.press("Escape")

  await clickSlide(page, title.x + title.w / 2, title.y + title.h / 2)
  const painted = await page.locator('[data-slide-box] [data-node="s:4"]').boundingBox()
  for (let nudge = 0; nudge < 3; nudge += 1) await page.keyboard.press("Shift+ArrowRight")
  await expect
    .poll(async () => (await page.locator('[data-slide-box] [data-node="s:4"]').boundingBox())?.x)
    .toBeGreaterThan((painted?.x ?? 0) + 5)
  expect(((await savedNode(stack, opened, "s:4"))?.box as Box).x).toBe(title.x)
  expect(await stillOld(page)).toBe(true)

  const reloaded = page.waitForEvent("load")
  offline = false
  await context.setOffline(false)
  await reloaded
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  expect(await stillOld(page)).toBe(false)
  await expect.poll(async () => ((await savedNode(stack, opened, "s:4"))?.box as Box).x).toBe(title.x + 30)
  expect(JSON.stringify((await savedNode(stack, opened, "s:4"))?.text)).toContain("Q3")
})

test("an old tab that hears of a new build while presenting keeps the show on screen and reloads once it ends", async ({
  page,
  context,
  stack,
}) => {
  const { doomRoutes } = await catalog()
  const server = await served(page)
  const opened = await openEditor(page, context, stack, server.stamp)
  await markOld(page)
  await page.keyboard.press("F5")
  const shown = page.locator("[data-present-show] [data-present-slide]")
  await expect(shown).toHaveAttribute("data-present-slide", "1")

  server.deploy()
  const heard = server.heard(doomRoutes.since.path)
  await landProps(stack, opened, "s:4", { name: "Opening card" })
  await landProps(stack, opened, "s:4", { name: "Closing card" })
  await heard
  await page.keyboard.press("ArrowRight")
  await expect(shown).toBeVisible()
  expect(await stillOld(page)).toBe(true)

  const reloaded = page.waitForEvent("load")
  await page.keyboard.press("Escape")
  await reloaded
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  expect(await stillOld(page)).toBe(false)
  await expect.poll(async () => (await savedNode(stack, opened, "s:4"))?.name).toBe("Closing card")
})

test("an old tab that hears of a new build while a PDF export runs finishes the export, then reloads", async ({
  page,
  context,
  stack,
}) => {
  const { doomRoutes } = await catalog()
  await recordPrints(page)
  const server = await served(page)
  const opened = await openEditor(page, context, stack, server.stamp)
  await markOld(page)
  await openExport(page)
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  await expect.poll(() => printTitles(page)).toHaveLength(1)
  await expect(dialog(page)).toHaveCount(0)

  server.deploy()
  const heard = server.heard(doomRoutes.since.path)
  await landProps(stack, opened, "s:4", { name: "Printed card" })
  await heard
  const again = server.heard(doomRoutes.since.path)
  await landProps(stack, opened, "s:4", { name: "Later card" })
  await again
  expect(await stillOld(page)).toBe(true)

  const reloaded = page.waitForEvent("load")
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await reloaded
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  expect(await stillOld(page)).toBe(false)
})

test("a reload that lands on the same old build stays put and says so once, with one Reload action", async ({
  page,
  context,
  stack,
}) => {
  const { reloadStamp } = await catalog()
  const loads: string[] = []
  page.on("load", () => loads.push(page.url()))
  const opened = await openEditor(page, context, stack, () => reloadStamp + 1)
  await expect.poll(() => loads.length).toBe(2)
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  await expect(page.getByText(productCopy.newerVersion)).toBeVisible()
  await expect(page.getByRole("button", { name: productCopy.reload, exact: true })).toHaveCount(1)
  await landProps(stack, opened, "s:4", { name: "Still here" })
  await expect.poll(async () => (await savedNode(stack, opened, "s:4"))?.name).toBe("Still here")
  expect(loads).toHaveLength(2)
})

test("of two tabs on one deck only the old one reloads, and both keep every edit", async ({ page, context, stack }) => {
  const server = await served(page)
  const opened = await openEditor(page, context, stack, server.stamp)
  const fresh = await otherTab(context, stack, opened.deck)
  await markOld(fresh)
  await markOld(page)
  const title = (await savedNode(stack, opened, "s:4"))?.box as Box

  await clickSlide(page, title.x + title.w / 2, title.y + title.h / 2)
  await page.keyboard.press("Enter")
  server.deploy()
  await page.keyboard.type("Old tab ")
  const reloaded = page.waitForEvent("load")
  await page.keyboard.press("Escape")
  await reloaded
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()

  await clickSlide(fresh, title.x + title.w / 2, title.y + title.h / 2)
  await fresh.keyboard.press("Shift+ArrowDown")
  await expect.poll(async () => ((await savedNode(stack, opened, "s:4"))?.box as Box).y).toBe(title.y + 10)
  expect(JSON.stringify((await savedNode(stack, opened, "s:4"))?.text)).toContain("Old tab")
  expect(await stillOld(fresh)).toBe(true)
  await expect(page.locator('[data-slide-box] [data-node="s:4"]')).toContainText("Old tab")
})

test("an old tab whose chunk is gone stops at one check, reloads at a quiet moment and comes back whole", async ({
  page,
  context,
  stack,
}) => {
  const catalogChunk = /\/assets\/catalog-[\w-]+\.js$/
  let gone = true
  const asked: number[] = []
  await page.route(
    (url) => catalogChunk.test(url.pathname),
    async (route) => {
      asked.push(gone ? 404 : 200)
      if (gone) await route.fulfill({ status: 404, body: "" })
      else await route.fallback()
    },
  )
  const proofs: string[] = []
  await page.route(
    (url) => url.pathname.startsWith("/s"),
    async (route) => {
      if (route.request().resourceType() !== "fetch") return route.fallback()
      proofs.push(route.request().url())
      const fresh = await route.fetch()
      const html = (await fresh.text()).replace(/\/assets\/index-[\w-]+\.js/, "/assets/index-newer.js")
      await route.fulfill({ response: fresh, body: html })
    },
  )
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame() && proofs.length > 0) gone = false
  })
  const reloaded = page.waitForEvent("load", { predicate: () => proofs.length > 0 })
  const opened = await openEditor(page, context, stack)
  await reloaded
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  expect(proofs).toHaveLength(1)
  expect(asked.at(-1)).toBe(200)
  await expect(page.locator('[data-slide-box] [data-node="s:4"]')).toBeVisible()
  await expect(page.getByText(productCopy.newerVersion)).toHaveCount(0)
})
