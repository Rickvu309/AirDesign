import { expect, test } from "./deck-test"
import type { Film, OpenFilm, openFilm } from "../../packages/film/src/index.ts"
import { sampleActor, sampleFilm, sampleShot } from "../../packages/film/src/testing/sample-film.ts"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"

type Tried = {
  readonly length: number
  readonly redrawn: readonly number[]
  readonly shown: number
  readonly sizes: readonly number[]
  readonly colours: readonly (readonly number[])[]
  readonly clickAt: number
  readonly failed: readonly string[]
}

const ball = sampleActor({ move: { how: "spin", amount: 1, every: 1 } })
const shot = (id: string, ground: string) => sampleShot({ id, ground, beats: 0.25, floor: true, actors: [ball] })
const film: Film = sampleFilm({
  bpm: 120,
  shots: [shot("first", "rgb(134, 190, 232)"), shot("second", "rgb(255, 107, 26)")],
})

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage()
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("a film opens, plays, redraws only the shot that changed, and exports what was asked while the person edits on", async ({
  page,
}) => {
  await openFilmPage(page, built)
  const tried = await page.evaluate(async (first): Promise<Tried> => {
    const engine = (
      window as unknown as { filmEngine: { openFilm: typeof openFilm; lengthOf: (film: Film) => number } }
    ).filmEngine
    const canvas = document.querySelector("canvas")!
    canvas.width = 256
    canvas.height = 144
    const failed: string[] = []
    const redrawn: number[] = []
    let shown = 0
    let stopped = () => {}
    const rate = 48_000
    const clickAt = 0.15
    const opened: OpenFilm = await engine.openFilm({
      film: first,
      canvas,
      short: 72,
      passes: 2,
      async media() {
        const picture = new OffscreenCanvas(256, 256)
        const pen = picture.getContext("2d")!
        pen.fillStyle = "rgb(240, 140, 40)"
        pen.arc(128, 128, 120, 0, Math.PI * 2)
        pen.fill()
        return picture.convertToBlob()
      },
      async sound(now) {
        const length = Math.round((engine.lengthOf(now) / now.fps) * rate)
        const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: rate })
        for (const channel of [0, 1]) buffer.getChannelData(channel).fill(0.9, clickAt * rate, clickAt * rate + 48)
        return buffer
      },
      on(news) {
        if ("reason" in news) failed.push(news.reason)
        if (news.kind === "frame") shown++
        if (news.kind === "stopped") stopped()
      },
    })

    const colourAt = async (blob: Blob, seconds: number) => {
      const video = document.createElement("video")
      video.muted = true
      video.src = URL.createObjectURL(blob)
      await new Promise((resolve) => (video.onloadeddata = resolve))
      const sought = new Promise((resolve) => (video.onseeked = resolve))
      video.currentTime = seconds
      await sought
      const read = new OffscreenCanvas(video.videoWidth, video.videoHeight).getContext("2d")!
      read.drawImage(video, 0, 0)
      return [...read.getImageData(4, 4, 1, 1).data.slice(0, 3)]
    }

    const shares: number[] = []
    const one = await opened.export({ onProgress: (share) => shares.push(share) })
    redrawn.push(shares[0] ?? -1)
    shown = 0
    const end = new Promise<void>((resolve) => (stopped = resolve))
    await opened.play(0)
    await end
    const played = shown

    const [kept, changed] = first.shots
    opened.set({ ...first, shots: [kept, { ...changed!, ground: "rgb(17, 119, 51)" }] })
    const again: number[] = []
    const exporting = opened.export({
      onProgress(share) {
        if (again.push(share) === 1) opened.set(first)
      },
    })
    const two = await exporting
    redrawn.push(again[0] ?? -1)

    const heard = await new OfflineAudioContext(2, rate, rate).decodeAudioData(await two.arrayBuffer())
    const click = heard.getChannelData(0).findIndex((value) => Math.abs(value) > 0.45)
    const colours = [
      await colourAt(one, 0.06),
      await colourAt(one, 0.19),
      await colourAt(two, 0.06),
      await colourAt(two, 0.19),
    ]
    const length = engine.lengthOf(first)
    await opened.close()
    return { length, redrawn, shown: played, sizes: [one.size, two.size], colours, clickAt: click / rate, failed }
  }, film)

  expect(tried.failed).toEqual([])
  expect(tried.length).toBe(6)
  expect(tried.redrawn).toEqual([0, 0.5])
  expect(tried.shown).toBeGreaterThan(1)
  expect(Math.abs(tried.clickAt - 0.15)).toBeLessThan(0.01)
  const wanted = [
    [134, 190, 232],
    [255, 107, 26],
    [134, 190, 232],
    [17, 119, 51],
  ]
  const apart = tried.colours.map((colour, at) => Math.max(...colour.map((v, c) => Math.abs(v - wanted[at]![c]!))))
  expect(Math.max(...apart), JSON.stringify(tried.colours)).toBeLessThan(10)
})
