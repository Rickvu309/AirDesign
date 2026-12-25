import { createHash, randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { homeCopy, productWords } from "../../apps/web/src/copy/home-copy"
import { templateCopy } from "../../apps/web/src/copy/template-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { forward, signInBrowser, test, type Stack } from "./api-stack"

const [, pageProduct] = doom.products

type Made = { readonly slides?: number; readonly picture?: boolean; readonly product?: doom.Product }

async function communityTemplate(stack: Stack, author: string, name: string, made: Made = {}): Promise<string> {
  const { deckRoutes, doomRoutes, templateRoutes } = await import("../../packages/catalog/src/index.ts")
  const deck = `community-${randomBytes(6).toString("hex")}`
  const start = { deck, ...(made.product === undefined ? {} : { product: made.product }) }
  expect((await stack.post(doomRoutes.create.path, start, author)).json.ok).toBe(true)
  const opened = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, author)).json.fold)
  const slideType = (opened === undefined ? undefined : doom.slidesOf(opened)[0])?.type
  const writes: unknown[] = []
  let at = doom.orderKeyBetween(null, null)
  for (let index = 1; index < (made.slides ?? 1); index += 1) {
    at = doom.orderKeyBetween(at, null)
    const node = `x:${String(index)}`
    writes.push({ node, prop: "type", value: slideType }, { node, prop: "parent", value: { id: "s:2", at } })
  }
  if (made.picture === true) {
    const bytes = await readFile("tests/fixtures/logos/png-margin-40.png")
    const sha256 = createHash("sha256").update(bytes).digest("hex")
    const signed = (await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: bytes.length, sha256 }, author))
      .json as { readonly url: string; readonly headers: Record<string, string> }
    stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
    const box = { x: 1200, y: 100, w: 500, h: 500, rotation: 0, flipH: false, flipV: false }
    writes.push(
      { node: "p:1", prop: "type", value: "shape" },
      { node: "p:1", prop: "parent", value: { id: "s:3", at: doom.orderKeyBetween(null, null) } },
      { node: "p:1", prop: "box", value: box },
      { node: "p:1", prop: "fills", value: [{ kind: "image", asset: sha256, fit: "fill" }] },
    )
  }
  if (writes.length > 0) {
    const edit = { once: `made-${deck}`, author: { kind: "person", id: "tab" }, writes }
    expect((await stack.post(doomRoutes.edit.path, { deck, edit }, author)).json.ok).toBe(true)
  }
  const template = await stack.seedTemplate(deck, author, name)
  const published = await stack.post(
    templateRoutes.publish.path,
    { template, tags: [templateCopy.categoryNames[4]] },
    author,
  )
  expect(published.json.ok).toBe(true)
  const listed = await stack.post(templateRoutes.visibility.path, { template, visibility: "community" }, author)
  expect(listed.json.ok).toBe(true)
  return template
}

async function communityTemplates(stack: Stack, count: number): Promise<readonly string[]> {
  const author = await stack.signIn()
  const made: string[] = []
  for (let index = 0; index < count; index += 1)
    made.push(await communityTemplate(stack, author, `Community ${String(index + 1)}`, { picture: index === 0 }))
  return made
}

async function pictureOf(page: Page, template: string) {
  const { templateMediaPath } = await import("../../packages/catalog/src/index.ts")
  const asked = templateMediaPath(template, "").replace(/sha256=$/, "")
  return { shown: page.waitForResponse((response) => response.url().includes(asked) && response.status() === 200) }
}

async function countDeviceWrites(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const writes: string[] = []
    Object.assign(window, { deviceWrites: writes })
    const store = IDBObjectStore.prototype
    for (const method of ["put", "add", "delete", "clear"] as const) {
      const original = store[method] as (...args: unknown[]) => IDBRequest
      Object.defineProperty(store, method, {
        value(this: IDBObjectStore, ...args: unknown[]) {
          writes.push(`${this.transaction.db.name}/${this.name}.${method}`)
          return original.apply(this, args)
        },
      })
    }
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (this: IDBFactory, name: string, version?: number) {
      writes.push(`open ${name}`)
      return version === undefined ? open.call(this, name) : open.call(this, name, version)
    }
  })
}

const deviceWrites = (page: Page) =>
  page.evaluate(() => (window as unknown as { deviceWrites: readonly string[] }).deviceWrites)

test("paints each Community card from its template's slide 1 without touching the device's deck store, then starts a deck from one", async ({
  page,
  context,
  stack,
}) => {
  const templates = await communityTemplates(stack, 4)
  const viewer = await stack.signIn()
  await signInBrowser(context, viewer)
  await countDeviceWrites(page)
  await forward(page, stack)

  const chosen = templates[0] ?? ""
  const cardPicture = await pictureOf(page, chosen)
  await page.goto("/community")
  await cardPicture.shown
  const cards = page.locator("[data-template-card]")
  for (const template of templates) {
    const card = page.locator(`[data-template-card="${template}"]`)
    await expect(card.locator("[data-template-slide] > div")).toHaveCount(1)
    await expect(card.locator("[data-fonts-pending]")).toHaveCount(0)
  }
  await expect(cards).toHaveCount(templates.length)
  expect(await deviceWrites(page)).toEqual([])

  const stagePicture = await pictureOf(page, chosen)
  await page.locator(`[data-template-card="${chosen}"]`).click()
  await stagePicture.shown
  await expect(page).toHaveURL(new RegExp(`/t/${chosen}$`))
  await expect(page.getByRole("option")).toHaveCount(1)
  expect(await deviceWrites(page)).toEqual([])

  await page.getByRole("button", { name: templateCopy.useTemplate }).click()
  await expect(page).toHaveURL(/\/s\/[A-Za-z0-9_-]+$/)
  await page.locator("[data-editor-ready]").waitFor()
  const made = new URL(page.url()).pathname.slice("/s/".length)
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  expect((await stack.post(doomRoutes.open.path, { deck: made }, viewer)).json).toMatchObject({
    ok: true,
    rev: 1,
    role: "owner",
  })
})

test("keeps a long template's filmstrip and the whole preview page reachable on a desktop and a phone", async ({
  page,
  context,
  stack,
}) => {
  const author = await stack.signIn()
  const long = await communityTemplate(stack, author, "Twenty-four slides", { slides: 24 })
  await signInBrowser(context, await stack.signIn())
  await forward(page, stack)

  await page.goto(`/t/${long}`)
  const options = page.getByRole("option")
  await expect(options).toHaveCount(24)
  await options.last().click()
  await expect(options.last()).toBeInViewport()
  await expect(options.last()).toHaveAttribute("aria-selected", "true")

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/t/${long}`)
  await expect(options).toHaveCount(24)
  await expect(page.getByRole("button", { name: templateCopy.useTemplate })).toBeInViewport()
  await expect(page.getByRole("button", { name: templateCopy.copyLink })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await options.last().scrollIntoViewIfNeeded()
  await expect(options.last()).toBeInViewport()
  const tag = page.getByText(templateCopy.categoryNames[4], { exact: true })
  await tag.scrollIntoViewIfNeeded()
  await expect(tag).toBeInViewport()
  await expect(page.getByRole("button", { name: templateCopy.useTemplate })).toBeInViewport()

  await page.goto("/community")
  for (const id of ["explore", "shared", "mine"]) {
    const tab = page.locator(`[data-community-tab="${id}"]`)
    await expect(tab).toBeVisible()
    const label = await tab.locator("span").first().boundingBox()
    const box = await tab.boundingBox()
    expect(label?.height).toBeLessThan(24)
    expect(box?.height).toBeLessThan(40)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const card = page.locator(`[data-template-card="${long}"]`)
  const tray = await card.locator(".pointer-events-none").boundingBox()
  const slide = await card.locator("[data-template-slide]").boundingBox()
  expect((slide?.y ?? 0) + (slide?.height ?? 0)).toBeLessThanOrEqual((tray?.y ?? 0) + (tray?.height ?? 0))
})

test("finds a page template among decks, says it makes a page, and opens a page from it", async ({
  page,
  context,
  stack,
}) => {
  const author = await stack.signIn()
  const deck = await communityTemplate(stack, author, "Board update")
  const poster = await communityTemplate(stack, author, "Launch poster", { product: pageProduct })
  const viewer = await stack.signIn()
  await signInBrowser(context, viewer)
  await forward(page, stack)

  await page.goto("/community")
  const deckCard = page.locator(`[data-template-card="${deck}"]`)
  const pageCard = page.locator(`[data-template-card="${poster}"]`)
  await expect(deckCard.getByRole("img", { name: productWords.deck.mark })).toBeVisible()
  await expect(pageCard.getByRole("img", { name: productWords.page.mark })).toBeVisible()

  const filter = page.getByRole("group", { name: homeCopy.filter })
  await filter.getByRole("button", { name: productWords.page.filter }).click()
  await expect(pageCard).toBeVisible()
  await expect(deckCard).toHaveCount(0)
  await expect(page).toHaveURL(/\/community\?product=page$/)
  await page.reload()
  await expect(pageCard).toBeVisible()
  await expect(deckCard).toHaveCount(0)
  await filter.getByRole("button", { name: homeCopy.filterAll }).click()
  await expect(deckCard).toBeVisible()
  await expect(page).toHaveURL(/\/community$/)

  await pageCard.click()
  await expect(page).toHaveURL(new RegExp(`/t/${poster}$`))
  await expect(page.locator("aside [data-product-mark]")).toHaveText(productWords.page.mark)
  await page.getByRole("button", { name: templateCopy.useTemplate }).click()
  await expect(page).toHaveURL(/\/s\/[A-Za-z0-9_-]+$/)
  await page.locator("[data-editor-ready]").waitFor()
  const made = new URL(page.url()).pathname.slice("/s/".length)
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const opened = doom.readFold((await stack.post(doomRoutes.open.path, { deck: made }, viewer)).json.fold)
  expect(opened === undefined ? undefined : doom.deckProduct(opened)).toBe(pageProduct)
})
