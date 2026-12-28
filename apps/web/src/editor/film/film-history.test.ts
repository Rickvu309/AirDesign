import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote } from "@airdesign/live"
import { expect, it } from "vitest"
import { airaChat } from "@/aira/aira-loop"
import { takeBackRuns, type UndoRun } from "@/aira/aira-undo"
import type { Answered } from "@/aira/aira-remote"
import { filmHistory } from "./film-history"

const id = doom.nodeId
const [deckNode, row, slide] = [id("s:1"), id("s:2"), id("s:3")]
const things = { title: id("s:4"), photo: id("s:5") } as const
type Thing = keyof typeof things
const under = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const flat = { y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false }
const to = (thing: Thing, x: number): doom.Write => ({ node: things[thing], prop: "box", value: { x, ...flat } })

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: under(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: under(row) },
    ...(["title", "photo"] as const).flatMap((thing): doom.Write[] => [
      { node: things[thing], prop: "type", value: "shape" },
      { node: things[thing], prop: "parent", value: under(slide) },
      to(thing, 0),
    ]),
  ],
}

const later = () => new Promise<void>((resolve) => setTimeout(resolve, 2))

async function video() {
  let next = 0
  const remote = memoryDoomRemote(start)
  const line = { cut: false, known: false, taking: undefined as Promise<void> | undefined }
  const reached =
    <A extends unknown[], R>(ask: (...given: A) => Promise<R>) =>
    (...given: A) =>
      line.cut ? Promise.reject(new TypeError("offline")) : ask(...given)
  const made = await createDoomDeck({ ...remote, edit: reached(remote.edit), since: reached(remote.since) }, "film", {
    once: () => `tab-${(next += 1)}`,
    client: "tab",
    pause: () => Promise.resolve(),
  })
  if (!made.ok) throw new Error(made.refusal)
  const { deck } = made
  const told: string[] = []
  let finishing: Promise<Answered | undefined> = Promise.resolve({ busy: false })
  const undoRun: UndoRun = async (_, run) => {
    await line.taking
    const undone = await deck.undoRun(run)
    if (!undone.ok && undone.reason === "offline") return "failed"
    const { ok } = undone
    return { kept: [], left: [], waiting: [], undone: ok }
  }
  const history = filmHistory(
    deck,
    {
      ready: () => finishing,
      takeBack: (runs) => takeBackRuns(airaChat("film"), runs, undoRun, () => Promise.resolve(undefined)),
    },
    (why) => told.push(why),
    { wait: 30, online: () => !line.known },
  )
  const lands = async (run: string, by: string, ...writes: readonly doom.Write[]) => {
    const author: doom.Author = { kind: "agent", id: by, run }
    for (const edit of [
      { once: `${run}-1`, author, phase: "start", writes },
      { once: `${run}-2`, author, phase: "stop", writes: [] },
    ] as const)
      expect((await remote.edit({ deck: "film", edit })).ok).toBe(true)
    await deck.catchUp()
  }
  const settled = async () => {
    await history.settled()
    expect((await deck.sync()).ok || line.cut).toBe(true)
  }
  const press = (kind: "undo" | "redo") => async () => {
    history.client[kind]()
    await settled()
  }
  return {
    history,
    deck,
    told,
    lands,
    settled,
    finishing: (now: Promise<Answered | undefined>) => (finishing = now),
    line,
    answers: async (runs: readonly string[], ...writes: readonly doom.Write[]) => {
      history.heard({ answers: [], end: "working", busy: true })
      for (const [at, run] of runs.entries()) await lands(run, "aira", ...writes.slice(at, at + 1))
      history.heard({ answers: [runs], end: "done", busy: false })
    },
    hand: async (...writes: readonly doom.Write[]) => {
      await later()
      expect(history.client.push(writes).ok).toBe(true)
      await settled()
    },
    undo: press("undo"),
    redo: press("redo"),
    at: () => (["title", "photo"] as const).map((thing) => doom.propOf(deck.view().nodes.get(things[thing]), "box")?.x),
  }
}

it("takes back the newest thing first, whoever made it, and brings it all back in order", async () => {
  const { hand, answers, undo, redo, at } = await video()
  await hand(to("photo", 10))
  await answers(["one"], to("title", 20))
  await hand(to("photo", 30))
  await answers(["two"], to("title", 40))
  const seen = [at()]
  for (const press of [undo, undo, undo, undo, undo, redo, redo, redo, redo, redo, undo]) {
    await press()
    seen.push(at())
  }
  const back = [
    [20, 30],
    [20, 10],
    [0, 10],
    [0, 0],
  ]
  expect(seen).toEqual([[40, 30], ...back, [0, 0], ...[...back].reverse().slice(1), [40, 30], [40, 30], [20, 30]])
})

it("takes one answer of hers back in one step, however many turns it took", async () => {
  const { answers, undo, redo, at } = await video()
  await answers(["one", "two"], to("title", 20), to("photo", 30))
  await undo()
  expect(at()).toEqual([0, 0])
  await redo()
  expect(at()).toEqual([20, 30])
  await undo()
  expect(at()).toEqual([0, 0])
})

it("takes back only the person's change where they changed the same thing after her", async () => {
  const { answers, hand, undo, at } = await video()
  await answers(["one"], to("title", 20))
  await hand(to("title", 50))
  await undo()
  expect(at()).toEqual([20, 0])
  await undo()
  expect(at()).toEqual([0, 0])
})

it("leaves her work alone while she is still at it", async () => {
  const { history, answers, hand, lands, undo, at } = await video()
  await hand(to("photo", 10))
  await answers(["one"], to("title", 20))
  history.heard({ answers: [["one"], ["two"]], end: "working", busy: true })
  await lands("two", "aira", to("title", 30))
  await undo()
  expect(at()).toEqual([30, 0])
  await undo()
  expect(at()).toEqual([30, 0])
  history.heard({ answers: [["one"], ["two"]], end: "done", busy: false })
  await undo()
  expect(at()).toEqual([20, 0])
})

it("never takes back what someone else had an agent do", async () => {
  const { answers, lands, undo, at } = await video()
  await answers(["one"], to("title", 20))
  await lands("theirs", "other", to("photo", 60))
  await undo()
  expect(at()).toEqual([0, 60])
  await undo()
  expect(at()).toEqual([0, 60])
})

it("ends where Undo under her answer ends", async () => {
  const { deck, answers, hand, undo, redo, settled, at } = await video()
  await hand(to("photo", 10))
  await answers(["one"], to("title", 20))
  await deck.undoRun("one")
  await settled()
  await undo()
  expect(at()).toEqual([0, 0])
  await redo()
  await redo()
  expect(at()).toEqual([20, 10])
  expect(deck.view().runs.get("one")?.undone).toBe(false)
})

it("goes one step for each press, also when they come fast", async () => {
  const { history, answers, hand, settled, at } = await video()
  await hand(to("photo", 10))
  await answers(["one"], to("title", 20))
  await hand(to("photo", 30))
  for (const _ of [1, 2, 3]) history.client.undo()
  await settled()
  expect(at()).toEqual([0, 0])
})

it.each([true, false])(
  "undoes the person's own changes offline (known: %s), says so once, then keeps the order",
  async (known) => {
    const { deck, answers, hand, undo, told, line, at } = await video()
    await hand(to("photo", 10))
    await hand(to("photo", 15))
    await hand(to("photo", 18))
    await answers(["one"], to("title", 20))
    Object.assign(line, { cut: true, known })
    await undo()
    expect([told, at()]).toEqual([["away"], [20, 15]])
    await undo()
    expect([told, at()]).toEqual([["away"], [20, 10]])
    Object.assign(line, { cut: false, known: false })
    expect((await deck.sync()).ok).toBe(true)
    await undo()
    await undo()
    expect([told, at()]).toEqual([["away"], [0, 0]])
  },
)

it("says it again when a press without a connection finds nothing of the person's own", async () => {
  const { answers, undo, told, line, at } = await video()
  await answers(["one"], to("title", 20))
  line.cut = true
  await undo()
  await undo()
  expect([told, at()]).toEqual([
    ["away", "away"],
    [20, 0],
  ])
})

it("never holds the person's own changes behind an answer that takes long to take back", async () => {
  const { history, answers, hand, undo, settled, told, line, at } = await video()
  await hand(to("photo", 10))
  await answers(["one"], to("title", 20))
  let answered = () => {}
  line.taking = new Promise((resolve) => (answered = resolve))
  history.client.undo()
  await later()
  history.client.push([to("photo", 30)])
  history.client.undo()
  expect([told, at()]).toEqual([[], [20, 10]])
  await settled()
  expect([told, at()]).toEqual([["away"], [20, 10]])
  await undo()
  expect([told, at()]).toEqual([["away"], [20, 0]])
  answered()
  await later()
  await settled()
  expect(at()).toEqual([0, 0])
})

it("leaves a change made after the press alone when her answer has to stay", async () => {
  const { history, lands, hand, settled, line, at } = await video()
  const added = id("agent:1")
  await hand(to("photo", 10))
  history.heard({ answers: [], end: "working", busy: true })
  await lands(
    "one",
    "aira",
    { node: added, prop: "type", value: "shape" },
    { node: added, prop: "parent", value: under(slide) },
  )
  history.heard({ answers: [["one"]], end: "done", busy: false })
  await lands("theirs", "other", { node: added, prop: "box", value: { x: 70, ...flat } })
  line.taking = later().then(later)
  history.client.undo()
  await later()
  history.client.push([to("photo", 30)])
  await settled()
  expect(at()).toEqual([0, 30])
})

it("takes the newest change of two quick presses, also when someone else's edit lands first", async () => {
  const { history, answers, lands, settled, at } = await video()
  await answers(["one"], to("title", 20))
  await answers(["two"], to("title", 40))
  history.client.undo()
  await later()
  history.client.push([to("photo", 30)])
  await lands("theirs", "other", { node: deckNode, prop: "name", value: "Theirs" })
  history.client.undo()
  await settled()
  expect(at()).toEqual([20, 0])
})

it("takes a continued answer back whole, around what the person changed in between", async () => {
  const { history, lands, hand, undo, told, at } = await video()
  history.heard({ answers: [], end: "working", busy: true })
  await lands("one", "aira", to("title", 20))
  history.heard({ answers: [["one"]], end: "connection-lost", busy: false })
  await hand(to("title", 50))
  history.heard({ answers: [["one"]], end: "working", busy: true })
  await lands("two", "aira", to("photo", 30))
  history.heard({ answers: [["one", "two"]], end: "done", busy: false })
  const seen = [at()]
  for (const _ of [1, 2, 3]) {
    await undo()
    seen.push(at())
  }
  expect({ seen, told }).toEqual({
    seen: [
      [50, 30],
      [50, 0],
      [20, 0],
      [0, 0],
    ],
    told: [],
  })
})

it("waits for her to finish before it chooses, and leaves her alone if she went on to the next message", async () => {
  const { history, lands, hand, finishing, settled, at } = await video()
  await hand(to("photo", 10))
  history.heard({ answers: [], end: "working", busy: true })
  await lands("one", "aira", to("title", 20))
  history.heard({ answers: [], end: "stopped", busy: true })
  finishing(Promise.resolve({ answers: [["one"]], end: "stopped", busy: false }))
  history.client.undo()
  await settled()
  expect(at()).toEqual([0, 10])
  history.heard({ answers: [["one"]], end: "working", busy: true })
  await lands("two", "aira", to("title", 40))
  history.heard({ answers: [["one"], ["two"]], end: "done", busy: true })
  finishing(Promise.resolve({ answers: [["one"], ["two"]], end: "working", busy: true }))
  history.client.undo()
  await settled()
  expect(at()).toEqual([40, 0])
})

it("loses no press after Redo in the bar and then Undo under her answer", async () => {
  const { deck, answers, hand, undo, redo, settled, at } = await video()
  await hand(to("photo", 10))
  await answers(["one"], to("title", 20))
  await undo()
  await redo()
  await deck.undoRun("one")
  await settled()
  await undo()
  expect(at()).toEqual([0, 0])
})

it("leaves answers from before the video was opened", async () => {
  const { history, lands, undo, at } = await video()
  await lands("one", "aira", to("title", 20))
  history.heard({ answers: [["one"]], end: "done", busy: false })
  await undo()
  expect(at()).toEqual([20, 0])
})

it("takes the person's own newest change at once while she closes her work, and never a later one", async () => {
  const { history, lands, hand, finishing, settled, told, at } = await video()
  await hand(to("photo", 10))
  history.heard({ answers: [], end: "working", busy: true })
  await lands("one", "aira", to("title", 20))
  history.heard({ answers: [["one"]], end: "done", busy: true })
  let closed = (_: Answered | undefined) => {}
  finishing(new Promise((resolve) => (closed = resolve)))
  history.client.undo()
  await later()
  history.client.push([to("photo", 30)])
  closed({ answers: [["one"]], end: "done", busy: false })
  await settled()
  expect(at()).toEqual([0, 30])

  history.heard({ answers: [["one"]], end: "done", busy: true })
  history.client.undo()
  expect(at()).toEqual([0, 10])
  finishing(Promise.resolve(undefined))
  await lands("two", "aira", to("title", 40))
  history.client.undo()
  await settled()
  expect([told, at()]).toEqual([["away"], [40, 0]])
})

it("leaves the answers of an older chat, also with a message still in the queue", async () => {
  const { history, lands, undo, at } = await video()
  await lands("one", "aira", to("title", 20))
  history.heard({ answers: [], end: "working", busy: true })
  history.heard({ answers: [], end: "stopped", busy: false })
  history.heard({ answers: [["one"]], end: "done", busy: false })
  await undo()
  expect(at()).toEqual([20, 0])
  await undo()
  expect(at()).toEqual([20, 0])
})

it.each([true, false])("says it again in a second spell offline (known: %s)", async (known) => {
  const { deck, answers, hand, undo, told, line, at } = await video()
  await hand(to("photo", 10))
  await hand(to("photo", 15))
  await answers(["one"], to("title", 20))
  for (const _ of [1, 2]) {
    Object.assign(line, { cut: true, known })
    await undo()
    Object.assign(line, { cut: false, known: false })
    expect((await deck.sync()).ok).toBe(true)
  }
  expect([told, at()]).toEqual([
    ["away", "away"],
    [20, 0],
  ])
})

it("never takes an older answer of hers for a press that was for the person's own change", async () => {
  const { history, answers, hand, settled, at } = await video()
  await answers(["one"], to("title", 20))
  await hand(to("photo", 10))
  await answers(["two"], to("title", 40))
  history.client.undo()
  history.client.undo()
  await later()
  history.client.push([to("photo", 30)])
  await settled()
  expect(at()).toEqual([20, 30])
})

it("follows four quick presses back and forth", async () => {
  const { history, answers, hand, settled, at } = await video()
  await answers(["one"], to("title", 20))
  await hand(to("photo", 10))
  await answers(["two"], to("title", 40))
  for (const kind of ["undo", "undo", "redo", "undo"] as const) history.client[kind]()
  await settled()
  expect(at()).toEqual([20, 0])
})
