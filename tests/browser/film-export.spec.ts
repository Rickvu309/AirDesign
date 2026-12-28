import { readFile } from "node:fs/promises"
import { type Download, expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { forward, test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { apart, blue, clock, emptyFilm, green, opened, shot } from "./film-editor-page"

const words = filmCopy.export

const bytesOf = async (video: Download) => (await readFile(await video.path())).toString("base64")

async function filmOf(bytes: string, page: Page) {
  return page.evaluate(async (base64) => {
    const film = document.createElement("video")
    film.muted = true
    const seen = async (at: number) => {
      const there = new Promise((resolve) => film.addEventListener("seeked", resolve, { once: true }))
      film.currentTime = at
      await there
      const pen = new OffscreenCanvas(1, 1).getContext("2d")!
      pen.drawImage(film, 0, 0, 1, 1)
      return [...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)]
    }
    const ready = new Promise((resolve) => film.addEventListener("loadeddata", resolve, { once: true }))
    film.src = `data:video/mp4;base64,${base64}`
    await ready
    return { seconds: film.duration, height: film.videoHeight, grounds: [await seen(0.5), await seen(1.5)] }
  }, bytes)
}

test("a video shows the moment it was asked for, though a person and an agent change it meanwhile", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.addInitScript(() => {
    const { storage } = navigator
    const open = storage.getDirectory.bind(storage)
    let held: Promise<unknown> = Promise.resolve()
    storage.getDirectory = async () => held.then(open)
    Object.assign(window, {
      hold: () => {
        held = new Promise((go) => Object.assign(window, { go }))
      },
    })
  })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const lands = async (script: string) => stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  const [first, second] = filmGrounds
  await lands(`insert({ kind: "shot", name: "One", beats: 2, ground: "${first}" })
insert({ kind: "shot", name: "Steam", beats: 2, ground: "${second}" })`)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.getByRole("button", { name: words.action }).click()
  const video = page.waitForEvent("download")
  await page.evaluate(() => (window as unknown as { hold: () => void }).hold())
  await page.getByRole("button", { name: words.make }).click()
  await expect(page.getByRole("button", { name: words.stop })).toBeVisible()
  await lands(`update(get().shots[0].id, { ground: "${second}" })`)
  await page.keyboard.press("Escape")
  await shot(page, "Steam").click()
  await page.keyboard.press("Delete")
  await expect(clock(page)).toHaveText(/ 0:01\.0$/)
  await expect(page.getByRole("progressbar")).toHaveCount(0)
  await expect(page.getByRole("button", { name: /%/ })).toBeVisible()
  await page.evaluate(() => Object.defineProperties(document, { hidden: { get: () => true } }))
  await page.evaluate(() => (window as unknown as { go: () => void }).go())
  const bytes = await bytesOf(await video)
  const seen = async () => {
    const { seconds, height, grounds } = await filmOf(bytes, page)
    const wrong = grounds.filter((ground, at) => apart(ground, [blue, green][at]!) >= 20)
    return { seconds: Math.round(seconds), height, wrong }
  }
  await expect.poll(seen).toEqual({ seconds: 2, height: 1080, wrong: [] })
  expect(await page.title()).toContain(words.ready(""))
})

test("a tab that ran out of memory in 4K offers the smaller size, and makes it", async ({ page, context, stack }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const script = `insert({ kind: "shot", name: "One", beats: 1, ground: "${filmGrounds[0]}" })`
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.getByRole("button", { name: words.action }).click()
  await page.getByRole("radio", { name: words.sizes[2160] }).click()
  await page.getByRole("button", { name: words.make }).click()
  await expect(page.getByRole("button", { name: words.stop })).toBeVisible()
  const [again] = await Promise.all([page.waitForEvent("popup"), page.evaluate(() => void window.open("about:blank"))])
  await page.close()
  await forward(again, stack)
  await again.goto(`/s/${deck}`)
  await opened(again)
  await expect(again.getByText(words.tooLarge)).toBeVisible()
  await again.getByRole("button", { name: words.action }).click()
  const video = again.waitForEvent("download")
  await again.getByRole("button", { name: words.smaller }).click()
  expect((await filmOf(await bytesOf(await video), again)).height).toBe(1080)
  await again.reload()
  await opened(again)
  await expect(again.getByText(words.tooLarge)).toHaveCount(0)
})

test("4K that this computer can't draw is made in 1080p with one press", async ({ page, context, stack }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.addInitScript(() => {
    const drawers: Worker[] = []
    const Made = window.Worker
    window.Worker = class extends Made {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        if (String(url).includes("draw")) drawers.push(this)
      }
    }
    Object.assign(window, { drawers })
  })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const script = `insert({ kind: "shot", name: "One", beats: 2, ground: "${filmGrounds[0]}" })`
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  await page.goto(`/s/${deck}`)
  await opened(page)
  await page.getByRole("button", { name: words.action }).click()
  await page.getByRole("radio", { name: words.sizes[2160] }).click()
  await page.getByRole("button", { name: words.make }).click()
  await expect(page.getByRole("button", { name: words.stop })).toBeVisible()
  await page.evaluate(() => {
    const { drawers } = window as unknown as { readonly drawers: Worker[] }
    for (let broken = 0; broken < 8; broken++) drawers.at(-1)!.dispatchEvent(new ErrorEvent("error"))
  })
  const panel = page.getByRole("dialog", { name: words.title })
  await expect(panel.getByText(words.tooLarge)).toBeVisible()
  const video = page.waitForEvent("download")
  await page.getByRole("button", { name: words.smaller }).click()
  expect((await filmOf(await bytesOf(await video), page)).height).toBe(1080)
  await expect(panel.getByText(words.made)).toBeVisible()
})
