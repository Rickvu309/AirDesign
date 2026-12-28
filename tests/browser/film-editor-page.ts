import { createHash, randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type BrowserContext, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { sampleActor, sampleShot } from "../../packages/film/src/testing/sample-film.ts"
import { forward, signInBrowser, type Stack } from "./api-stack"
import { landProps, serveOriginals } from "./editor-deck"
import { filmGrounds } from "./film-editor-art"

export const blue = [128, 192, 240]
export const green = [0, 112, 48]
export const names = ["Out of the box", "Up close"]

export async function emptyFilm(page: Page, context: BrowserContext, stack: Stack) {
  const cookie = await stack.signIn()
  await signInBrowser(context, cookie)
  await forward(page, stack)
  await serveOriginals(page, stack.originals)
  const deck = `film${randomBytes(6).toString("hex")}`
  await stack.createFilm(deck, cookie)
  return { deck, cookie }
}

export async function openFilm(page: Page, context: BrowserContext, stack: Stack) {
  await page.setViewportSize({ width: 960, height: 600 })
  const { deckRoutes, doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const bytes = await readFile("tests/fixtures/logos/png-dark-transparent.png")
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: bytes.length, sha256 }, cookie))
    .json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
  const view = doom.readFold((await stack.post(doomRoutes.open.path, { deck }, cookie)).json.fold)!
  const file = { deck, cookie }
  const [first] = doom.slidesOf(view)
  const place = doom.parentOf(first!)!
  for (const [index, name] of names.entries()) {
    const slide = index === 0 ? first!.id : "sh:2"
    const { id: _, ...shot } = sampleShot({ ground: filmGrounds[index]!, actors: [sampleActor({ cast: "box" })] })
    const props = { ...shot, word: { ...shot.word, ink: filmGrounds[0] }, sound: "hit" }
    const parent = { id: place.id, at: doom.orderKeyBetween(place.at, null) }
    await landProps(stack, file, slide, { ...(index === 0 ? {} : { type: "slide", parent }), name })
    await landProps(stack, file, `fr:${String(index)}`, {
      type: "frame",
      parent: { id: slide, at: doom.orderKeyBetween(null, null) },
      box: { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false },
      origin: { block: "film/shot", props },
    })
  }
  await landProps(stack, file, doom.deckNode(view)!.id, {
    "film.material.box": {
      name: "Box",
      from: { media: sha256 },
      made: { cut: sha256 },
      thick: 0.4,
      colors: [filmGrounds[0]],
    },
  })
  return deck
}

export const scripted = (id: string, input: object) => ({
  name: "scripted-tool.sse",
  fill: { id, name: "airdesign_execute", input: JSON.stringify(JSON.stringify(input)) },
})
export const opened = (page: Page) => expect(page.locator("[data-film-ready]")).toBeVisible({ timeout: 20_000 })
export const shot = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^Shot \\d, ${name}`) })
export const clock = (page: Page) => page.locator("[data-film-clock]")
export const corner = (page: Page) =>
  page.locator("[data-film-stage]").evaluate((canvas: HTMLCanvasElement) => {
    const [red, green, blue] = canvas.getContext("2d")!.getImageData(8, 8, 1, 1).data
    return [red!, green!, blue!]
  })
export const apart = (one: readonly number[], other: readonly number[]) =>
  Math.max(...one.map((value, at) => Math.abs(value - other[at]!)))
export const showsGround = (page: Page, wanted: readonly number[]) =>
  expect.poll(async () => apart(await corner(page), wanted), { timeout: 20_000 }).toBeLessThan(45)
export const newPhoto = async () =>
  Buffer.concat([await readFile("tests/browser/fixtures/cliff-beach.jpg"), randomBytes(8)])

const drawnIn = (page: Page, [x, y, w, h]: readonly [number, number, number, number]) =>
  page.locator("[data-film-stage]").evaluate(
    (canvas: HTMLCanvasElement, box) => {
      const [left, top, width, height] = box.map((part, at) =>
        Math.round((part / (at % 2 === 0 ? 1920 : 1080)) * (at % 2 === 0 ? canvas.width : canvas.height)),
      ) as [number, number, number, number]
      const { data } = canvas.getContext("2d")!.getImageData(left, top, width, height)
      const [red, green, blue] = [data[0]!, data[1]!, data[2]!]
      let other = 0
      for (let at = 0; at < data.length; at += 4)
        if (Math.max(...[red, green, blue].map((part, by) => Math.abs(part - data[at + by]!))) > 60) other += 1
      return other / (data.length / 4)
    },
    [x, y, w, h] as const,
  )

export const holds = (page: Page, box: Parameters<typeof drawnIn>[1], least: number, most = 1) =>
  expect
    .poll(async () => {
      const share = await drawnIn(page, box)
      return share >= least && share <= most ? least : share
    })
    .toBe(least)

export async function drag(page: Page, from: ReturnType<Page["locator"]>, dx: number) {
  await from.hover()
  const box = (await from.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.down()
  await page.mouse.move(x + dx, y, { steps: 4 })
}
