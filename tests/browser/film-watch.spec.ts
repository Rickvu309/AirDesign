import { createHash } from "node:crypto"
import { expect, type Locator, type Page } from "@playwright/test"
import { templatePaths } from "../../apps/web/src/templates/template-routes"
import { filmCopy } from "../../apps/web/src/copy/film-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { landProps, serveOriginals, spot } from "./editor-deck"
import { forward, test, type Stack } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { emptyFilm } from "./film-editor-page"

const [blue, green] = filmGrounds
const script = `
const one = insert({ kind: "shot", name: "Tides", beats: 4, ground: "${blue}" })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${green}", box: { x: 160, y: 160, w: 1600, h: 760 } })
animate({ target: card, at: 0.5, for: 1, from: { y: 1200 } })
const two = insert({ kind: "shot", name: "Name", beats: 2, ground: "${green}" })
insert({ parent: two, kind: "text", name: "Latebird", text: "Latebird", size: 300, weight: "Bold", box: { x: 160, y: 380, w: 1600, h: 360 } })
`

type File = { readonly deck: string; readonly cookie: string }

async function sharedFilm(page: Page, stack: Stack, file: File, laid?: string) {
  const { deckRoutes, doomRoutes, shareRoutes } = await import("../../packages/catalog/src/index.ts")
  const made = await stack.toolBlocks("airdesign_execute", { deck: file.deck, script }, file.cookie)
  expect(made[0]?.text).toContain('"ok":true')
  const picture = Buffer.from(
    await page.evaluate(async () => {
      const sheet = new OffscreenCanvas(160, 76)
      const pen = sheet.getContext("2d")!
      pen.fillStyle = "red"
      pen.fillRect(0, 0, 160, 76)
      return [...new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer())]
    }),
  )
  const sha256 = createHash("sha256").update(picture).digest("hex")
  const upload = { deck: file.deck, bytes: picture.length, sha256 }
  const signed = (await stack.post(deckRoutes.mediaUpload.path, upload, file.cookie)).json as {
    readonly url: string
    readonly headers: Record<string, string>
  }
  stack.originals.put(signed.url, new Uint8Array(picture), signed.headers)
  const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck: file.deck }, file.cookie)).json.fold)!
  const word = [...view.nodes.values()].find((node) => doom.propOf(node, "name") === "Latebird")!
  const { id, at } = doom.parentOf(word)!
  await landProps(stack, file, "p:1", {
    type: "shape",
    parent: { id, at: doom.orderKeyBetween(at, null) },
    box: spot(160, 160, 1600, 760),
    fills: [{ kind: "image", asset: sha256, fit: "fill" }],
  })
  if (laid !== undefined) {
    const told = await stack.toolBlocks("airdesign_execute", { deck: file.deck, script: laid }, file.cookie)
    expect(told[0]?.text).toContain('"ok":true')
  }
  const link = { deck: file.deck, access: "everyone", role: "can-view" }
  expect((await stack.post(shareRoutes.link.path, link, file.cookie)).json).toMatchObject({ ok: true })
}

const seenAt = (stage: Locator, share: number) =>
  stage.evaluate(
    (canvas: HTMLCanvasElement, share) => [
      ...canvas
        .getContext("2d")!
        .getImageData(Math.floor(canvas.width * share), Math.floor(canvas.height * share), 1, 1)
        .data.slice(0, 3),
    ],
    share,
  )
const middle = (stage: Locator) => seenAt(stage, 0.5)
const isFlat = async (band: Locator) =>
  expect([await seenAt(band, 0), await seenAt(band, 0.99)]).toEqual([await middle(band), await middle(band)])

async function plays(page: Page) {
  const film = page.locator("[data-film-watch]")
  const [stage, clock] = [film.locator("[data-film-stage]"), film.locator("[data-film-clock]")]
  const play = film.locator("[data-film-begin]")
  await expect(play).toBeEnabled({ timeout: 20_000 })
  await expect(clock).toHaveText("0:00 / 0:03")
  await expect.poll(() => middle(stage)).toEqual(redSeen)
  await expect(film.getByRole("button")).toHaveCount(1)
  await play.click()
  await expect(film.getByRole("button", { name: filmCopy.pause })).toBeVisible()
  await expect(film.getByRole("button")).toHaveCount(1)
  await expect(clock).toHaveText("0:02 / 0:03", { timeout: 10_000 })
  await expect(film.getByRole("button", { name: filmCopy.watch.again })).toBeVisible({ timeout: 10_000 })
  const line = film.locator("[data-film-seek]")
  const box = (await line.boundingBox())!
  await page.mouse.click(box.x + 1, box.y + box.height / 2)
  await expect.poll(() => middle(stage)).toEqual(blueSeen)
  await expect(clock).toHaveText("0:00 / 0:03")
}
const redSeen = [255, 0, 0].map((part) => expect.closeTo(part, -0.7))
const blueSeen = [128, 192, 240].map((part) => expect.closeTo(part, -0.7))
const greenSeen = [0, 112, 48].map((part) => expect.closeTo(part, -0.7))

test("a guest opens a film's link, plays it to its end and goes back to its start", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const file = await emptyFilm(page, context, stack)
  await sharedFilm(page, stack, file)
  const visitor = await (
    await browser.newContext({ baseURL: baseURL!, viewport: { width: 1280, height: 800 } })
  ).newPage()
  await forward(visitor, stack)
  await serveOriginals(visitor, stack.originals)
  await visitor.goto(`/s/${file.deck}`)
  await plays(visitor)
})

const shownOf = (layer: Locator) => layer.evaluate((element) => Number(getComputedStyle(element).opacity))

const tall = `format({ to: "9:16" })
update({ target: "p:1", box: { x: 0, y: 0, w: 900, h: 520 } })`

test("a link plays the shape that fits the screen, and an upright one fills a phone", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const file = await emptyFilm(page, context, stack)
  await sharedFilm(page, stack, file, tall)
  const phone = await (
    await browser.newContext({
      baseURL: baseURL!,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage()
  await forward(phone, stack)
  await serveOriginals(phone, stack.originals)
  await phone.goto(`/s/${file.deck}`)
  const film = phone.locator("[data-film-watch]")
  const [stage, over] = [film.locator("[data-film-stage]"), film.locator("[data-film-over]")]
  const [begin, clock] = [film.locator("[data-film-begin]"), film.locator("[data-film-clock]")]
  await expect(begin).toBeEnabled({ timeout: 20_000 })
  expect(await stage.boundingBox()).toMatchObject({ x: 0, width: 390, height: 693 })
  const [near, far] = await film.locator("[data-film-bands] canvas").all()
  await expect.poll(() => middle(near!)).toEqual(redSeen)
  await expect.poll(() => middle(far!)).toEqual(greenSeen)
  await isFlat(near!)
  await isFlat(far!)
  for (const [width, height, seen] of [
    [844, 390, greenSeen],
    [390, 844, redSeen],
    [844, 390, greenSeen],
    [390, 844, redSeen],
  ] as const) {
    await phone.setViewportSize({ width, height })
    await expect.poll(() => middle(near!)).toEqual(seen)
    await isFlat(near!)
  }
  await expect(over.getByRole("heading")).toBeVisible()
  await expect.poll(() => shownOf(over)).toBe(1)
  await begin.tap()
  await expect.poll(() => shownOf(over)).toBe(0)
  await expect.poll(() => shownOf(phone.locator("[data-present-page] > header"))).toBe(0)
  await expect(clock).toHaveText("0:01 / 0:03", { timeout: 10_000 })
  await stage.tap()
  await expect.poll(() => shownOf(over)).toBe(1)
  const place = await film.getByRole("slider").getAttribute("aria-valuenow")

  await phone.setViewportSize({ width: 844, height: 390 })
  await expect.poll(() => stage.boundingBox()).toMatchObject({ width: 693, height: 390 })
  await expect(over).toBeVisible()
  await expect(film.getByRole("slider")).toHaveAttribute("aria-valuenow", place!)
  await phone.setViewportSize({ width: 1280, height: 800 })
  await expect.poll(async () => (await stage.boundingBox())?.width ?? 0).toBeGreaterThan(1000)
  await expect(over).toHaveCount(0)
})

test("a video that fills a short phone keeps its name and a free way to try again when it can't play", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const { guestMediaPath } = await import("../../packages/catalog/src/index.ts")
  const file = await emptyFilm(page, context, stack)
  await sharedFilm(page, stack, file, tall)
  const phone = await (
    await browser.newContext({
      baseURL: baseURL!,
      viewport: { width: 390, height: 664 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage()
  await forward(phone, stack)
  const { pathname } = new URL(guestMediaPath(file.deck, "0"), baseURL)
  await phone.route(
    (url) => url.pathname === pathname,
    (route) => route.abort(),
  )
  await phone.goto(`/s/${file.deck}`)
  await phone.getByRole("button", { name: filmCopy.retry }).tap({ trial: true })
  await expect(phone.getByRole("heading")).toBeInViewport()
  await phone.addInitScript(() => Reflect.deleteProperty(window, "VideoEncoder"))
  await phone.reload()
  await expect(phone.getByText(filmCopy.browser)).toBeVisible()
  await expect(phone.getByRole("heading")).toBeInViewport()
})

test("turning a phone keeps a keyboard on Pause, and its controls in sight only while it is used", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const file = await emptyFilm(page, context, stack)
  await sharedFilm(page, stack, file)
  const phone = await (
    await browser.newContext({
      baseURL: baseURL!,
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage()
  await forward(phone, stack)
  await serveOriginals(phone, stack.originals)
  await phone.goto(`/s/${file.deck}`)
  const film = phone.locator("[data-film-watch]")
  const over = film.locator("[data-film-over]")
  await expect(film.locator("[data-film-begin]")).toBeEnabled({ timeout: 20_000 })
  await film.locator("[data-film-begin]").focus()
  await phone.keyboard.press("Enter")
  const pause = film.getByRole("button", { name: filmCopy.pause })
  await expect(pause).toBeFocused()
  expect(await shownOf(over)).toBe(1)
  await phone.setViewportSize({ width: 390, height: 844 })
  await expect(over).toHaveCount(0)
  await expect(film.getByRole("button")).toBeFocused()
  await phone.setViewportSize({ width: 844, height: 390 })
  await film.getByRole("button").blur()
  await film.locator("[data-film-press]").tap()
  if (await film.getByRole("button", { name: filmCopy.play }).isVisible()) await film.locator("[data-film-press]").tap()
  await expect.poll(() => shownOf(over)).toBe(0)
})

test("a phone plays a film above Aira", async ({ page, context, stack }) => {
  const file = await emptyFilm(page, context, stack)
  await sharedFilm(page, stack, file)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/s/${file.deck}`)
  await plays(page)
})

test("a film's template plays on its own page", async ({ page, context, stack }) => {
  const { templateRoutes } = await import("../../packages/catalog/src/index.ts")
  const file = await emptyFilm(page, context, stack)
  await sharedFilm(page, stack, file)
  const made = (await stack.post(templateRoutes.make.path, { deck: file.deck, keepImages: true }, file.cookie))
    .json as {
    readonly template: { readonly template: string }
  }
  const { template } = made.template
  const listed = { template, visibility: "community" }
  expect((await stack.post(templateRoutes.publish.path, listed, file.cookie)).json).toMatchObject({ ok: true })
  await page.goto(templatePaths.template(template))
  await plays(page)
})

test("a phone says so when its browser can't play a film", async ({ page, context, stack }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const file = await emptyFilm(page, context, stack)
  await sharedFilm(page, stack, file)
  await page.addInitScript(() => {
    const getContext = OffscreenCanvas.prototype.getContext
    Object.assign(OffscreenCanvas.prototype, {
      getContext(this: OffscreenCanvas, kind: "2d" | "webgl2") {
        return kind === "webgl2" ? null : getContext.call(this, kind)
      },
    })
  })
  await page.goto(`/s/${file.deck}`)
  await expect(page.getByText(filmCopy.browser)).toBeVisible()
  await expect(page.locator("[data-film-seek]")).toHaveCount(0)
})
