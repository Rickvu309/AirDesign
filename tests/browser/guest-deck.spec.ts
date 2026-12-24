import { createHash } from "node:crypto"
import { expect, type Browser, type Page } from "@playwright/test"
import { presentCopy } from "../../apps/web/src/copy/present-copy"
import { sharedDeckCopy, sharedFileCopy } from "../../apps/web/src/copy/shared-deck-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { orderKeyBetween } from "../../packages/doom/src/index.ts"
import { landNodes, openEditor, openPageFile, savedSlides, spot } from "./editor-deck"

const catalog = () => import("../../packages/catalog/src/index.ts")

async function signedOut(browser: Browser, stack: Stack, baseURL: string | undefined, width = 1440): Promise<Page> {
  const context = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    viewport: { width, height: width > 800 ? 900 : 844 },
  })
  const page = await context.newPage()
  await forward(page, stack)
  return page
}

async function ownerOf(visitor: Page, deck: string): Promise<string | null> {
  const { guestFoldPath, formatHeaders } = await catalog()
  const answer = await visitor.evaluate(async ({ path, headers }) => (await fetch(path, { headers })).json(), {
    path: guestFoldPath(deck),
    headers: formatHeaders,
  })
  return (answer as { owner: string | null }).owner
}

async function linked(stack: Stack, deck: string, cookie: string, access: "everyone" | "restricted", role: string) {
  const { shareRoutes } = await catalog()
  expect((await stack.post(shareRoutes.link.path, { deck, access, role }, cookie)).json).toMatchObject({ ok: true })
}

test("a signed-out guest views an edit link's slides, then edits after signing in", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  await page.getByRole("button", { name: slideListCopy.deck.addSlide }).click()
  await expect.poll(async () => (await savedSlides(stack, owner)).length).toBe(2)
  await linked(stack, owner.deck, owner.cookie, "everyone", "can-edit")
  const visitor = await signedOut(browser, stack, baseURL)

  await visitor.goto(`/s/${owner.deck}`)
  const shown = visitor.locator('[data-present-page="stage"]')
  await expect(shown).toBeVisible()
  await expect(shown.getByRole("heading", { level: 1 })).not.toBeEmpty()
  await expect(shown).toContainText(sharedFileCopy.deck.sharedToEdit(await ownerOf(visitor, owner.deck)))
  await expect(visitor.locator("[data-slide-box], [data-editor-ready]")).toHaveCount(0)
  const position = visitor.locator("[data-shared-position]")
  await expect(position).toHaveText(sharedDeckCopy.counter(1, 2))
  await visitor.keyboard.press("ArrowRight")
  await expect(position).toHaveText(sharedDeckCopy.counter(2, 2))
  await expect(visitor.getByRole("link", { name: sharedDeckCopy.signIn, exact: true })).toHaveAttribute(
    "href",
    new RegExp(`\\?next=${encodeURIComponent(`/s/${owner.deck}`)}$`),
  )

  await signInBrowser(visitor.context(), await stack.signIn())
  await visitor.goto(`/s/${owner.deck}`)
  await expect(visitor.locator("[data-editor-ready]")).toBeVisible()
  await expect(visitor.locator("[data-view-only]")).toHaveCount(0)
})

test("a signed-out guest gets only a sign-in ask for a private deck, and a view link's slides on a phone", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  for (const width of [1440, 390]) {
    const visitor = await signedOut(browser, stack, baseURL, width)
    await visitor.goto(`/s/${owner.deck}`)
    await expect(visitor.locator('[data-guest-page="closed"]')).toBeVisible()
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(sharedDeckCopy.closedTitle)
    await expect(visitor.locator("[data-shared-position]")).toHaveCount(0)
  }
  await linked(stack, owner.deck, owner.cookie, "everyone", "can-view")
  const phone = await signedOut(browser, stack, baseURL, 390)
  await phone.goto(`/s/${owner.deck}`)
  await expect(phone.locator("[data-shared-position]")).toHaveText(sharedDeckCopy.counter(1, 1))
  const named = await ownerOf(phone, owner.deck)
  const stage = phone.locator('[data-present-page="stage"]')
  await expect(stage).not.toContainText(sharedFileCopy.deck.sharedToEdit(named))
  if (named !== null) await expect(stage).toContainText(sharedFileCopy.deck.sharedBy(named))
  await expect(phone.getByRole("link", { name: sharedDeckCopy.signIn, exact: true })).toBeVisible()
})

test("a signed-out guest follows a page's links to its next page and to the web, and a click beside them does nothing", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openPageFile(page, context, stack, "square")
  const script = 'insert({ kind: "slide" })'
  await stack.toolBlocks("airdesign_execute", { deck: owner.deck, script }, owner.cookie)
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  const [, next] = await savedSlides(stack, owner)
  await page.locator('[data-slide-entry="1"]').click()
  const web = "https://airdesign.app/register"
  const link = (id: string, y: number, to: string | undefined) =>
    ({ id, type: "shape", parent: owner.slide, props: { box: spot(100, y, 300, 200), link: to } }) as const
  await landNodes(stack, owner, [link("t:1", 100, web), link("t:2", 500, next)])
  await linked(stack, owner.deck, owner.cookie, "everyone", "can-view")

  const visitor = await signedOut(browser, stack, baseURL)
  await visitor.context().route(web, (route) => route.fulfill({ body: "Register" }))
  await visitor.goto(`/s/${owner.deck}`)
  const position = visitor.locator("[data-shared-position]")
  await expect(position).toHaveText(sharedDeckCopy.counter(1, 2))
  const shown = visitor.locator('[data-present-page="stage"] [role="img"]')
  const box = await shown.boundingBox()
  if (box === null) throw new Error("the page is not shown")
  const at = (x: number, y: number) => [box.x + (box.width * x) / 1080, box.y + (box.height * y) / 1080] as const

  await visitor.mouse.click(...at(800, 900))
  await expect(shown).toHaveCSS("cursor", "auto")
  await expect(position).toHaveText(sharedDeckCopy.counter(1, 2))
  expect(visitor.context().pages()).toHaveLength(1)
  const opens = visitor.context().waitForEvent("page")
  await visitor.mouse.click(...at(250, 200))
  await expect(shown).toHaveCSS("cursor", "pointer")
  await expect(await opens).toHaveURL(web)
  await visitor.mouse.click(...at(250, 600))
  await expect(position).toHaveText(sharedDeckCopy.counter(2, 2))
})

test("a guest of a deck holding a picture that only opens with comments sees its slides without holding the server", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const { deckRoutes, doomRoutes, guestRoutes } = await catalog()
  const owner = await openEditor(page, context, stack)
  const bytes = new TextEncoder().encode(`${"<!---->".repeat(27)}<rect/>`)
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (
    await stack.post(deckRoutes.mediaUpload.path, { deck: owner.deck, bytes: bytes.length, sha256 }, owner.cookie)
  ).json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, bytes, signed.headers)
  const box = { x: 100, y: 100, w: 400, h: 400, rotation: 0, flipH: false, flipV: false }
  const writes = [
    { node: "p:1", prop: "type", value: "shape" },
    { node: "p:1", prop: "parent", value: { id: owner.slide, at: orderKeyBetween(null, null) } },
    { node: "p:1", prop: "box", value: box },
    { node: "p:1", prop: "fills", value: [{ kind: "image", asset: sha256, fit: "fill" }] },
  ]
  const edit = { once: `comments-${owner.deck}`, author: { kind: "person", id: "tab" }, writes }
  expect((await stack.post(doomRoutes.edit.path, { deck: owner.deck, edit }, owner.cookie)).json.ok).toBe(true)
  await linked(stack, owner.deck, owner.cookie, "everyone", "can-view")

  const visitor = await signedOut(browser, stack, baseURL)
  const picture = visitor.waitForResponse((response) => response.url().includes(guestRoutes.media.path))
  const before = process.threadCpuUsage()
  await visitor.goto(`/s/${owner.deck}`)
  expect((await picture).status()).toBe(404)
  await expect(visitor.locator("[data-shared-position]")).toHaveText(sharedDeckCopy.counter(1, 1))
  await page.reload()
  await expect(page.locator("[data-editor-ready]")).toBeVisible()
  const spent = process.threadCpuUsage(before)
  expect((spent.user + spent.system) / 1e6).toBeLessThan(2)
})

test("a signed-out guest turns a studio figure with a title and pins on a worker, dragging before its code arrives", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const owner = await openEditor(page, context, stack)
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const { testTheme } = await packageBuild(process.cwd(), "@airdesign/doom", "testing/index.js")
  const studio = {
    title: "Title words the guest reads",
    studio: { materials: [{ name: "Metal", color: testTheme.colors.accent1, metalness: 0.8 }] },
    parts: [
      { name: "Collar", material: "Metal", shape: { kind: "cylinder", radius: 6, bore: 2, height: 3, bevel: 0.35 } },
    ],
    pins: [{ on: "Collar", label: "Collar" }],
  }
  const blocks = await stack.toolBlocks(
    "airdesign_execute",
    {
      deck: owner.deck,
      script: `const slide = insert({ kind: "slide" }); insert({ kind: "block", block: "figure", parent: slide, ...${JSON.stringify(studio)} })`,
    },
    owner.cookie,
  )
  const text = blocks.find((block) => block.type === "text")?.text ?? "{}"
  const figure = (JSON.parse(text) as { result?: string }).result ?? ""
  expect(figure, text).not.toBe("")
  await linked(stack, owner.deck, owner.cookie, "everyone", "can-view")
  const visitor = await signedOut(browser, stack, baseURL, 1600)
  let release = () => {}
  const arrived = new Promise<void>((done) => {
    release = done
  })
  let asked = false
  await visitor.route(/\/block-figure-[\w-]{8}\.js$/, async (route) => {
    asked = true
    await arrived
    await route.continue()
  })
  const workers: string[] = []
  visitor.on("worker", (worker) => workers.push(worker.url()))
  await visitor.goto(`/s/${owner.deck}`)
  const position = visitor.locator("[data-shared-position]")
  await expect(position).toHaveText(sharedDeckCopy.counter(1, 2))
  await visitor.keyboard.press("ArrowRight")
  await expect(position).toHaveText(sharedDeckCopy.counter(2, 2))
  await visitor.getByRole("button", { name: presentCopy.present, exact: true }).click()
  const shown = visitor.locator(`[data-present-show] [data-node="${figure}"]`)
  await expect(shown).toBeVisible()
  expect(asked).toBe(false)
  expect(workers.some((url) => url.includes("figure-draw"))).toBe(false)
  const box = await shown.boundingBox()
  if (box === null) throw new Error("the figure is not shown")
  const [x, y] = [box.x + box.width / 2, box.y + (box.height * 2) / 3]
  await visitor.mouse.move(x, y)
  await visitor.mouse.down()
  await expect.poll(() => asked).toBe(true)
  await expect.poll(() => workers.some((url) => url.includes("figure-draw"))).toBe(true)
  for (let step = 1; step <= 10; step += 1) await visitor.mouse.move(x + step * 10, y)
  await visitor.mouse.up()
  const loading = visitor.getByRole("status").filter({ hasText: presentCopy.turnLoading })
  await expect(loading).toBeVisible()
  release()
  await expect(visitor.locator(`[data-present-show] [data-figure-live="${figure}"]`)).toHaveCount(1)
  await expect(loading).toHaveCount(0)
  await expect(visitor.locator(`[data-present-show] [data-node="${figure}"]`)).toBeVisible()
})
