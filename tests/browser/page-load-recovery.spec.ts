import { expect, type Page } from "@playwright/test"
import { pageLoadCopy } from "../../apps/web/src/copy/page-load-copy"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { test } from "./api-stack"
import { clickSlide, openEditor, savedNode } from "./editor-deck"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

test.use({ viewport: { width: 1440, height: 900 } })

const chunk = (name: string) => new RegExp(`/assets/${name}-[\\w-]{8}\\.js$`)
const editorChunk = chunk("editor")
const nextEntry = "/assets/next-build-entry.js"

const failure = (page: Page) => page.getByRole("alert").filter({ hasText: pageLoadCopy.failed })
const reloadButton = (page: Page) => page.getByRole("button", { name: productCopy.reload, exact: true })

function loads(page: Page) {
  const seen = { count: 0 }
  page.on("load", () => {
    seen.count += 1
  })
  return seen
}

async function cut(page: Page, pattern: RegExp, limit: number, answer: "abort" | "gone" = "abort") {
  const gate = { limit, hits: 0 }
  await page.route(
    (url) => pattern.test(url.pathname),
    async (route) => {
      if (gate.hits >= gate.limit) return route.fallback()
      gate.hits += 1
      if (answer === "abort") return route.abort("internetdisconnected")
      return route.fulfill({ status: 404, body: "", headers: { "cache-control": "no-store" } })
    },
  )
  return gate
}

function untilReload(page: Page, gate: { limit: number; hits: number }) {
  page.on("load", () => {
    gate.limit = 0
  })
}

async function deploy(page: Page, path: string, servedOld = 0) {
  const own = await page.evaluate(() => document.querySelector('script[type="module"][src]')?.getAttribute("src") ?? "")
  expect(own).toMatch(/^\/assets\/index-/)
  await page.route(nextEntry, async (route) => {
    const original = await route.fetch({ url: new URL(own, route.request().url()).href })
    await route.fulfill({ response: original, headers: { ...original.headers(), "cache-control": "no-store" } })
  })
  const old = { left: servedOld }
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      const original = await route.fetch()
      if (old.left > 0) {
        old.left -= 1
        return route.fulfill({ response: original })
      }
      await route.fulfill({ response: original, body: (await original.text()).replaceAll(own, nextEntry) })
    },
  )
}

const entryNow = (page: Page) =>
  page.evaluate(() => document.querySelector('script[type="module"][src]')?.getAttribute("src"))

test("a network blip while the editor loads is retried and the editor opens with no message", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  const seen = loads(page)
  const gate = await cut(page, editorChunk, 2)
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  expect(gate.hits).toBe(2)
  expect(seen.count).toBe(1)
  await expect(failure(page)).toHaveCount(0)
})

test("an editor that stays out of reach says so with a focused Reload button that brings it back", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  const seen = loads(page)
  const gate = await cut(page, editorChunk, Infinity)
  await page.reload()
  await expect(failure(page)).toBeVisible({ timeout: 15_000 })
  await expect(reloadButton(page)).toBeFocused()
  expect(gate.hits).toBeGreaterThanOrEqual(4)
  expect(seen.count).toBe(1)
  gate.limit = 0
  await page.keyboard.press("Enter")
  await page.locator("[data-editor-ready]").waitFor()
  await expect(failure(page)).toHaveCount(0)
})

test("an editor file a new build replaced reloads the tab once into the new build and opens", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const path = `/s/${opened.deck}`
  await deploy(page, path, 1)
  const gate = await cut(page, editorChunk, Infinity, "gone")
  const seen = loads(page)
  await page.goto(path)
  untilReload(page, gate)
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  expect(await entryNow(page)).toBe(nextEntry)
  expect(gate.hits).toBeGreaterThanOrEqual(4)
  expect(seen.count).toBe(2)
  await expect(failure(page)).toHaveCount(0)
})

test("a new build that is itself missing the editor reloads once, then says so instead of reloading again", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const path = `/s/${opened.deck}`
  await deploy(page, path, 1)
  const gate = await cut(page, editorChunk, Infinity, "gone")
  const seen = loads(page)
  await page.goto(path)
  await expect(failure(page)).toBeVisible({ timeout: 15_000 })
  await expect(reloadButton(page)).toBeFocused()
  expect(await entryNow(page)).toBe(nextEntry)
  expect(seen.count).toBe(2)
  expect(gate.hits).toBeGreaterThanOrEqual(8)
})

test("edits a person made offline survive the reload into a new build and are saved once back online", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const title = (await savedNode(stack, opened, "s:4"))?.box as Box
  const offline = { on: true }
  await page.route(
    (url) => url.pathname.startsWith("/doom/"),
    (route) => (offline.on ? route.abort("internetdisconnected") : route.fallback()),
  )
  await clickSlide(page, title.x + title.w / 2, title.y + title.h / 2)
  const painted = await page.locator('[data-slide-box] [data-node="s:4"]').boundingBox()
  for (let nudge = 0; nudge < 3; nudge += 1) await page.keyboard.press("Shift+ArrowRight")
  await expect
    .poll(async () => (await page.locator('[data-slide-box] [data-node="s:4"]').boundingBox())?.x)
    .toBeGreaterThan((painted?.x ?? 0) + 5)
  expect(((await savedNode(stack, opened, "s:4"))?.box as Box).x).toBe(title.x)

  const seen = loads(page)
  const gate = await cut(page, chunk("mobile-deck-view"), Infinity, "gone")
  untilReload(page, gate)
  await deploy(page, `/s/${opened.deck}`)
  const reloaded = page.waitForEvent("load")
  await page.setViewportSize({ width: 390, height: 844 })
  await reloaded
  offline.on = false
  await expect(failure(page)).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator(`[data-editor-ready="${opened.deck}"]`).first().waitFor()
  await expect.poll(async () => ((await savedNode(stack, opened, "s:4"))?.box as Box).x).toBe(title.x + 30)
  expect(seen.count).toBe(1)
})

for (const surface of [
  { name: "present page", file: "present-page", path: "/p/aaaaaaaaaaaaaaaaaaaaaa", width: 1440 },
  { name: "phone deck view", file: "mobile-deck-view", path: "/s/aaaaaaaa", width: 390 },
])
  test(`the ${surface.name} that stays out of reach says so with a Reload button instead of a blank page`, async ({
    page,
    context,
    stack,
  }) => {
    await openEditor(page, context, stack)
    await page.setViewportSize({ width: surface.width, height: 844 })
    const gate = await cut(page, chunk(surface.file), Infinity)
    const seen = loads(page)
    await page.goto(surface.path)
    await expect(failure(page)).toBeVisible({ timeout: 20_000 })
    await expect(reloadButton(page)).toBeFocused()
    expect(gate.hits).toBeGreaterThanOrEqual(8)
    expect(seen.count).toBe(2)
  })

test("a tab that cannot keep its one-reload mark never reloads and says so instead", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get: () => {
        throw new DOMException("The operation is insecure.", "SecurityError")
      },
    })
  })
  const path = `/s/${opened.deck}`
  await deploy(page, path)
  const gate = await cut(page, editorChunk, Infinity, "gone")
  const seen = loads(page)
  await page.goto(path)
  await expect(failure(page)).toBeVisible({ timeout: 15_000 })
  expect(seen.count).toBe(1)
  expect(gate.hits).toBeGreaterThanOrEqual(4)
})

test("a page whose first script cannot load says so with a focused Reload button that brings it back", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const gate = await cut(page, chunk("index"), Infinity)
  await page.goto(`/s/${opened.deck}`)
  await expect(failure(page)).toBeVisible()
  await expect(reloadButton(page)).toBeFocused()
  gate.limit = 0
  await page.keyboard.press("Enter")
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  await expect(page.getByText(pageLoadCopy.failed)).toBeHidden()
})

test("a slow first script never shows the failure while it is still on its way", async ({ page, context, stack }) => {
  const opened = await openEditor(page, context, stack)
  const held = { release: () => undefined as void, asked: false }
  const released = new Promise<void>((done) => {
    held.release = done
  })
  await page.route(
    (url) => chunk("index").test(url.pathname),
    async (route) => {
      held.asked = true
      await released
      await route.fallback()
    },
  )
  const going = page.goto(`/s/${opened.deck}`, { waitUntil: "commit" })
  await expect.poll(() => held.asked).toBe(true)
  await going
  await expect(page.locator("#page-load-failed")).toBeAttached()
  await expect(page.getByText(pageLoadCopy.failed)).toHaveCount(0)
  await expect(page.locator("button")).toHaveCount(0)
  held.release()
  await page.locator(`[data-editor-ready="${opened.deck}"]`).waitFor()
  await expect(page.getByText(pageLoadCopy.failed)).toBeHidden()
})
