import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { filmPicture } from "./film-picture.js"
import { takenOut } from "./testing/flat-film.js"
import type { FromDrawer, ToDrawer } from "./work/messages.js"

const workers: FakeWorker[] = []

class FakeWorker extends EventTarget {
  heard: ToDrawer[] = []
  gone = false
  constructor() {
    super()
    workers.push(this)
  }
  postMessage(message: ToDrawer) {
    this.heard.push(message)
  }
  terminate() {
    this.gone = true
  }
  say(data: FromDrawer) {
    this.dispatchEvent(new MessageEvent("message", { data }))
  }
}

beforeEach(() => {
  workers.length = 0
  vi.stubGlobal("Worker", FakeWorker)
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const media = async () => new Blob()
const asked = () => filmPicture({ film: takenOut(), media, face: media, icon: media })
const image = {} as ImageBitmap

it("asks for the film's shots, gives the picture, and ends its worker", async () => {
  const picture = asked()
  expect(workers[0]!.heard).toMatchObject([{ kind: "picture", ask: { shots: [{ id: "taken" }] } }])
  workers[0]!.say({ kind: "still", id: 0, image })
  expect(await picture).toEqual({ image, whole: true })
  expect(workers[0]!.gone).toBe(true)
})

it("says when something is missing in the picture", async () => {
  const picture = asked()
  workers[0]!.say({ kind: "failed", key: null, reason: "no picture" })
  workers[0]!.say({ kind: "still", id: 0, image })
  expect(await picture).toEqual({ image, whole: false })
})

it("gives up on a film that never answers, and lets its worker go", async () => {
  const picture = asked()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(await picture).toBeNull()
  expect(workers[0]!.gone).toBe(true)
})
