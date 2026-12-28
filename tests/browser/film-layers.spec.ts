import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { undoCopy } from "../../apps/web/src/copy/undo-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { blue, clock, emptyFilm, green, opened, shot, showsGround } from "./film-editor-page"

const script = (photo: string) => `
const one = insert({ kind: "shot", name: "Words", beats: 4, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Said", text: "Hello", size: 300, weight: "Bold", box: { x: 160, y: 120, w: 1200, h: 360 } })
insert({ parent: one, kind: "icon", name: "Mark", icon: "heart", stroke: "${filmGrounds[1]}", box: { x: 1400, y: 120, w: 320, h: 320 } })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${filmGrounds[1]}", box: { x: 160, y: 640, w: 480, h: 320 } })
animate({ target: card, at: 1, for: 1, to: { x: 1120 } })
const two = insert({ kind: "shot", name: "Harbour", beats: 2, ground: "${filmGrounds[1]}" })
insert({ parent: two, kind: "shape", shape: "rect", name: "Picture", fill: { image: "${photo}" }, box: { x: 720, y: 300, w: 480, h: 480 } })
`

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

const holds = (page: Page, box: Parameters<typeof drawnIn>[1], least: number, most = 1) =>
  expect
    .poll(async () => {
      const share = await drawnIn(page, box)
      return share >= least && share <= most ? "right" : share
    })
    .toBe("right")

test("a film an agent makes from layers plays in the open tab, and a person cuts it like any other", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 960, height: 600 })
  const { deckRoutes } = await import("../../packages/catalog/src/index.ts")
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const bytes = await readFile("tests/browser/fixtures/cliff-beach.jpg")
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (await stack.post(deckRoutes.mediaUpload.path, { deck, bytes: bytes.length, sha256 }, cookie))
    .json as { readonly url: string; readonly headers: Record<string, string> }
  stack.originals.put(signed.url, new Uint8Array(bytes), signed.headers)
  await page.goto(`/s/${deck}`)
  await expect(page.getByText(filmCopy.start.opening.title)).toBeVisible({ timeout: 20_000 })
  const made = await stack.toolBlocks("airdesign_execute", { deck, script: script(sha256) }, cookie)
  expect(made[0]?.text).toContain('"ok":true')

  await opened(page)
  await expect(page.getByRole("button", { name: filmCopy.starters.film.opening("Hello") })).toBeVisible()
  await shot(page, "Words").focus()
  await page.keyboard.press("Home")
  await showsGround(page, blue)
  await holds(page, [160, 120, 1200, 360], 0.08, 0.6)
  await holds(page, [1400, 120, 320, 320], 0.05, 0.6)
  await holds(page, [150, 630, 480, 320], 0.8)
  await holds(page, [1270, 630, 480, 320], 0, 0.05)
  for (let beat = 0; beat < 3; beat++) await page.keyboard.press("ArrowRight")
  await expect(clock(page)).toHaveText("0:01.5 / 0:03.0")
  await holds(page, [150, 630, 480, 320], 0, 0.05)
  await holds(page, [1270, 630, 480, 320], 0.8)
  await page.keyboard.press("End")
  await showsGround(page, green)
  await holds(page, [710, 290, 480, 480], 0.5)

  const length = page.getByRole("slider", { name: filmCopy.length("Harbour") })
  await length.focus()
  await page.keyboard.press("ArrowRight")
  await expect(length).toHaveAttribute("aria-valuetext", filmCopy.beats(3))
  await shot(page, "Words").focus()
  await page.keyboard.press("Home")
  await page.keyboard.press("ControlOrMeta+d")
  await expect(shot(page, "Words")).toHaveCount(2)
  await expect(clock(page)).toHaveText("0:02.0 / 0:05.5")
  await holds(page, [160, 120, 1200, 360], 0.08, 0.6)
  await holds(page, [150, 630, 480, 320], 0.8)
  await page.keyboard.press("Backspace")
  await expect(shot(page, "Words")).toHaveCount(1)
  for (let undone = 0; undone < 3; undone++) await page.getByRole("button", { name: undoCopy.undo }).click()
  await expect(clock(page)).toHaveText(/ 0:03\.0$/)
})

const plain = (name: string, ground: string, first = false) =>
  `insert({ kind: "shot", name: "${name}", ${first ? "beats: 1, after: null" : "beats: 4"}, ground: "${ground}" })\n`

const watched = (page: Page, whole: number, until: number) =>
  page.evaluate(
    ([length, end]) =>
      new Promise<readonly (readonly [number, number])[]>((resolve) => {
        const all: (readonly [number, number])[] = []
        const look = () => {
          const canvas = document.querySelector<HTMLCanvasElement>("[data-film-stage]")
          const [now, of] = (document.querySelector("[data-film-clock]")?.textContent ?? "")
            .split("/")
            .map((part) => Number(part.trim().slice(2)))
          const pixel = canvas?.getContext("2d")?.getImageData(8, 8, 1, 1).data
          if (now !== undefined && of !== undefined && pixel !== undefined) {
            if (now !== all.at(-1)?.[1]) all.push([pixel[2]! > 150 ? 0 : 1, now])
            if (of === length && now === end) return resolve(all)
          }
          requestAnimationFrame(look)
        }
        look()
      }),
    [whole, until] as const,
  )

test("a film plays as it grows: no shot that arrives is cut off, passed over or missed", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 960, height: 600 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await page.goto(`/s/${deck}`)
  await expect(page.getByText(filmCopy.start.opening.title)).toBeVisible({ timeout: 20_000 })
  const lands = (script: string) => stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  const [one, other] = filmGrounds
  const growing = watched(page, 6, 5.9)
  await lands(plain("First", one))
  await expect(clock(page)).toHaveText(/^0:00\.[2-9]/)
  await lands(plain("Second", other) + plain("Third", one))
  const seen = await growing
  const times = seen.map(([, at]) => at)
  expect(times).toEqual([...times].sort((before, after) => before - after))
  for (const [from, ground] of [
    [0.3, 0],
    [2.3, 1],
    [4.3, 0],
  ] as const)
    expect(
      seen.filter(([, at]) => at >= from && at < from + 1.6).map(([of]) => of),
      JSON.stringify(seen),
    ).toContain(ground)

  await expect(page.getByRole("button", { name: filmCopy.play, exact: true })).toBeVisible()
  const front = watched(page, 6.5, 0.4)
  await lands(plain("Opening", other, true))
  expect((await front).filter(([, at]) => at > 0 && at < 0.4).length).toBeGreaterThan(1)

  const changed = watched(page, 6.5, 4.4)
  await lands(`update({ target: get().shots[2].id, ground: "${one}" })`)
  expect((await changed).filter(([of, at]) => of === 0 && at > 2.5 && at < 4.3).length).toBeGreaterThan(1)

  await shot(page, "First").focus()
  await page.keyboard.press("Home")
  await lands(plain("Late", one))
  await expect(shot(page, "Late")).toBeVisible()
  await page.evaluate(async () => {
    for (let frame = 0; frame < 20; frame++) await new Promise(requestAnimationFrame)
  })
  await expect(clock(page)).toHaveText("0:00.0 / 0:08.5")
})

test("a film whose kept pictures come late still shows each shot in its own time", async ({ page, context, stack }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.addInitScript(() => {
    const Real = window.Worker
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        if (!String(url).includes("play.worker")) return
        this.addEventListener("message", (event) => {
          if (event.data.kind !== "frame") return
          event.data.image.close()
          event.stopImmediatePropagation()
        })
      }
    }
  })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const [one, other] = filmGrounds
  await stack.toolBlocks("airdesign_execute", { deck, script: plain("First", one) + plain("Second", other) }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const all = watched(page, 4, 3.9)
  await page.getByRole("button", { name: filmCopy.play, exact: true }).click()
  const grounds = (await all).filter(([, at]) => at >= 2.3).map(([of]) => of)
  expect(grounds.length).toBeGreaterThan(1)
  expect(new Set(grounds)).toEqual(new Set([1]))
})

test("a film says which typeface is missing until it loads, and its video comes with sound and a cover", async ({
  page,
  context,
  stack,
}) => {
  const [family] = ["Lora"]
  const isLost = (url: URL) => url.pathname.startsWith("/fonts/") && url.searchParams.get("family") === family
  let fail = () => {}
  const failing = new Promise<void>((resolve) => (fail = resolve))
  await page.route(isLost, async (route) => {
    await failing
    await route.abort()
  })
  await page.setViewportSize({ width: 960, height: 600 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const words = `const one = insert({ kind: "shot", name: "Only", beats: 1, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Said", text: "Hello", font: "${family}", size: 300, box: { x: 160, y: 120, w: 1200, h: 360 } })`
  await stack.toolBlocks("airdesign_execute", { deck, script: words }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  const loading = page.getByText(filmCopy.loadingTypeface([family!]))
  await expect(loading).toBeVisible()
  fail()
  const notice = page.getByText(filmCopy.lostTypeface([family!]))
  await expect(notice).toBeVisible()
  const picture = () => page.locator("[data-film-stage]").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const before = await picture()
  await page.unroute(isLost)
  await page.getByRole("button", { name: filmCopy.retry }).click()
  await expect(loading).toBeVisible()
  await expect(loading).toBeHidden()
  await expect(notice).toBeHidden()
  await expect.poll(async () => (await picture()) === before).toBe(false)

  await page.getByRole("button", { name: filmCopy.export.action }).click()
  await page.getByRole("radio", { name: filmCopy.export.sizes[720] }).click()
  await page.getByRole("radio", { name: filmCopy.export.qualities.quick }).click()
  const video = page.waitForEvent("download")
  await page.getByRole("button", { name: filmCopy.export.make }).click()
  expect((await readFile(await (await video).path())).includes("mp4a")).toBe(true)
  await page.getByRole("radio", { name: filmCopy.export.sizes[1080] }).click()
  const cover = page.waitForEvent("download")
  await page.getByRole("button", { name: filmCopy.export.cover }).click()
  const drawn = await readFile(await (await cover).path())
  expect([drawn.readUInt32BE(16), drawn.readUInt32BE(20)]).toEqual([1280, 720])
})
