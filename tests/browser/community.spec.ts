import { randomBytes } from "node:crypto"
import { expect, type Page } from "@playwright/test"
import { templateCopy } from "../../apps/web/src/copy/template-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"

async function communityTemplates(stack: Stack, count: number): Promise<readonly string[]> {
  const { doomRoutes, templateRoutes } = await import("../../packages/catalog/src/index.ts")
  const author = await stack.signIn()
  const made: string[] = []
  for (let index = 0; index < count; index += 1) {
    const deck = `community-${randomBytes(6).toString("hex")}`
    expect((await stack.post(doomRoutes.create.path, { deck }, author)).json.ok).toBe(true)
    const template = await stack.seedTemplate(deck, author, `Community ${String(index + 1)}`)
    const published = await stack.post(
      templateRoutes.publish.path,
      { template, tags: [templateCopy.categoryNames[4]] },
      author,
    )
    expect(published.json.ok).toBe(true)
    const listed = await stack.post(templateRoutes.visibility.path, { template, visibility: "community" }, author)
    expect(listed.json.ok).toBe(true)
    made.push(template)
  }
  return made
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

  await page.goto("/community")
  const cards = page.locator("[data-template-card]")
  for (const template of templates) {
    const card = page.locator(`[data-template-card="${template}"]`)
    await expect(card.locator(".aspect-video > div")).toHaveCount(1)
    await expect(card.locator("[data-fonts-pending]")).toHaveCount(0)
  }
  await expect(cards).toHaveCount(templates.length)
  expect(await deviceWrites(page)).toEqual([])

  const chosen = templates[0] ?? ""
  await page.locator(`[data-template-card="${chosen}"]`).click()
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
