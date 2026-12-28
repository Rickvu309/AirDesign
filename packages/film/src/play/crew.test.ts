import { afterEach, beforeEach, expect, test, vi } from "vitest"
import type { Piece } from "../keep/pieces.js"
import type { FromDrawer, ToDrawer } from "../work/messages.js"
import { crewOf } from "./crew.js"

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
  wants() {
    const last = this.heard.findLast((message) => message.kind === "pieces")
    return last?.pieces.map(({ key }) => key).join("")
  }
}

beforeEach(() => {
  workers.length = 0
  vi.stubGlobal("Worker", FakeWorker)
  vi.stubGlobal("navigator", { hardwareConcurrency: 4 })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const piecesNamed = (names: string, shot: object = { layers: [] }) =>
  [...names].map((key, at) => ({ key, at, from: 0, drawn: 1, frames: 1, shot }) as unknown as Piece)

function crewWith() {
  const [hear, again, over] = [vi.fn<(message: FromDrawer) => void>(), vi.fn(), vi.fn<(reason: string) => void>()]
  const media = vi.fn(async (id: string) => new Blob([id]))
  const crew = crewOf({ media, face: media, icon: media }, hear, again, over)
  const ask = (pieces: readonly Piece[]) => {
    crew.ask({ kind: "pieces", pieces, scene: {}, quality: {}, spare: [], now: false } as unknown as ToDrawer)
  }
  return { crew, ask, media, hear, again, over }
}
const wanted = () => workers.filter(({ gone }) => !gone).map((worker) => worker.wants())

test("two workers share the pieces, and each finished piece brings the next", () => {
  const { ask, hear } = crewWith()
  ask(piecesNamed("abcdef"))
  expect(wanted()).toEqual(["ac", "bd"])
  workers[1]!.say({ kind: "ready", key: "b" })
  expect(wanted()).toEqual(["ac", "de"])
  expect(hear).toHaveBeenCalledWith({ kind: "ready", key: "b" })
})

test("a film with a world in it stays with one worker, and so does a single piece", () => {
  const { ask } = crewWith()
  ask([...piecesNamed("a"), ...piecesNamed("b", { actors: [] })])
  expect(wanted()).toEqual(["ab"])
  ask(piecesNamed("c"))
  expect(wanted()).toEqual(["c"])
})

test("only the first worker is asked for the picture on screen", () => {
  const { crew, ask } = crewWith()
  ask(piecesNamed("abc"))
  crew.ask({ kind: "live", ask: {} } as unknown as ToDrawer)
  expect(workers.map(({ heard }) => heard.filter(({ kind }) => kind === "live").length)).toEqual([1, 0])
})

test("what a helper can't draw goes to the first worker, and only its failure is told", () => {
  const { ask, hear } = crewWith()
  ask(piecesNamed("abc"))
  workers[1]!.say({ kind: "failed", key: "b", reason: "no room" })
  expect(hear).not.toHaveBeenCalled()
  expect(wanted()).toEqual(["ab"])
  workers[0]!.say({ kind: "failed", key: "a", reason: "no picture" })
  expect(hear).toHaveBeenCalledOnce()
  expect(wanted()).toEqual(["bc"])
})

test("a helper that stops is started again, and given up after the fourth time", () => {
  const { ask, again, over } = crewWith()
  ask(piecesNamed("abc"))
  for (let time = 0; time < 3; time++) {
    workers.at(-1)!.say({ kind: "lost" })
    expect(wanted()).toEqual(["ac", "b"])
  }
  workers.at(-1)!.say({ kind: "lost" })
  expect(wanted()).toEqual(["ab"])
  expect(again).not.toHaveBeenCalled()
  expect(over).not.toHaveBeenCalled()
})

test("when the first worker is given up, every worker stops", () => {
  const { ask, over } = crewWith()
  ask(piecesNamed("abc"))
  const [lead, helper] = workers
  lead!.say({ kind: "lost" })
  for (let time = 0; time < 3; time++) workers.at(-1)!.say({ kind: "lost" })
  expect(over).toHaveBeenCalledOnce()
  expect(helper!.gone).toBe(true)
  helper!.say({ kind: "ready", key: "b" })
  expect(workers).toHaveLength(5)
})

test("closing stops every worker", () => {
  const { crew, ask } = crewWith()
  ask(piecesNamed("abc"))
  crew.close()
  expect(workers.map(({ gone }) => gone)).toEqual([true, true])
})

test("a late ask after the end starts no new worker", () => {
  const { crew, ask } = crewWith()
  crew.close()
  ask(piecesNamed("abc"))
  expect(workers).toHaveLength(1)
})

test("each worker learns how many of its finished pieces have been heard, and a new one starts at none", () => {
  const { ask } = crewWith()
  const heardBy = (worker: FakeWorker) => {
    const last = worker.heard.findLast((message) => message.kind === "pieces")
    return last?.heard
  }
  ask(piecesNamed("abcdef"))
  workers[0]!.say({ kind: "ready", key: "a" })
  workers[0]!.say({ kind: "failed", key: "c", reason: "no picture" })
  expect(workers.map(heardBy)).toEqual([2, 0])
  workers[0]!.say({ kind: "lost" })
  ask(piecesNamed("def"))
  expect(heardBy(workers[2]!)).toBe(0)
})

test("a typeface that both ask for is fetched once, and once more after it failed", async () => {
  const { ask, media } = crewWith()
  ask(piecesNamed("abc"))
  media.mockRejectedValueOnce(new Error("offline"))
  for (const worker of workers) worker.say({ kind: "media", id: "face:one" })
  await vi.waitFor(() => {
    expect(workers.every(({ heard }) => heard.some(({ kind }) => kind === "media"))).toBe(true)
  })
  expect(media).toHaveBeenCalledOnce()
  workers[0]!.say({ kind: "media", id: "face:one" })
  workers[1]!.say({ kind: "media", id: "face:one" })
  expect(media).toHaveBeenCalledTimes(2)
})
