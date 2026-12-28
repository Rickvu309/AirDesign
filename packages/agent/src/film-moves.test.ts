import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { memoryDecks, started } from "./testing/memory-decks.js"
import { callTool } from "./index.js"
import { openFilm, photo } from "./testing/open-film.js"

const shot = `const shot = insert({ kind: "shot", name: "Ask", beats: 8, ground: "accent1" })
  const card = insert({ parent: shot, kind: "frame", name: "Card", box: { x: 400, y: 300, w: 800, h: 400 } })
  const send = insert({ parent: card, kind: "shape", shape: "rect", name: "Send", box: { x: 600, y: 300, w: 100, h: 40 } })
  const hand = insert({ parent: shot, kind: "shape", shape: "rect", name: "Hand", box: { x: 1500, y: 900, w: 40, h: 40 } })
`

it("designs a shot of layers and says how they move, tied to each other", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}
    const there = animate({ target: hand, at: 1, feel: "soft", to: { on: send, x: 4 }, press: true })
    const pressed = animate({ target: send, after: there, for: 0.2, feel: [0.2, 0, 0, 1], to: { scale: 0.9 }, back: true })
    animate({ targets: [card, hand], show: 0.5 })
    animate({ target: card, before: send, plus: -0.5, from: { fill: "accent2", as: hand } })
    ;({ shot, card, send, hand, there, pressed, all: get(), read: get({ target: shot }), one: get({ target: send }) })`)
  const { send, hand, card } = result
  expect(result.there).toEqual({ layer: hand, move: 1 })
  expect(result.all).toMatchObject({ problems: [], shots: [{ name: "Ask", beats: 8, starts: 0, seconds: 4 }] })
  expect(result.read).toMatchObject({ kind: "slide", beats: 8 })
  expect(result.read.moves[hand].moves).toEqual([
    { id: 1, at: 1, feel: "soft", to: { on: send, x: 4 }, press: true },
    { id: 2, at: 0.5, for: 0, feel: "cut", from: { opacity: 0 } },
  ])
  expect(result.one.moves).toEqual({
    [send]: {
      moves: [
        {
          id: 1,
          after: { layer: hand, move: 1 },
          for: 0.2,
          feel: { x1: 0.2, y1: 0, x2: 0, y2: 1 },
          to: { scale: 0.9 },
          back: true,
        },
      ],
    },
  })
  expect(result.read.moves[card].moves[1]).toMatchObject({
    before: { layer: send, move: 1 },
    plus: -0.5,
    from: { as: hand },
  })
  expect(doom.slidesOf(fold())).toHaveLength(1)
})

it("changes one move, takes one out, and leaves the others as they were", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}
    const first = animate({ target: send, at: 1, to: { x: 10 } })
    const second = animate({ target: send, at: 2, to: { x: 20 } })
    animate({ target: first, after: hand, feel: "heavy" })
    ;({ send, hand, first, second })`)
  const moves = () => doom.propOf(fold().nodes.get(result.send), "motion")?.moves
  expect(moves()).toEqual([
    { id: 1, after: { layer: result.hand }, feel: "heavy", to: { x: 10 } },
    { id: 2, at: 2, to: { x: 20 } },
  ])
  await landed(`remove({ target: ${JSON.stringify(result.first)} })`)
  expect(moves()).toEqual([{ id: 2, at: 2, to: { x: 20 } }])
  await landed(`remove({ target: ${JSON.stringify(result.second)} })`)
  expect(moves()).toBeUndefined()
})

it("sends a layer inside a card to a point of the shot, and frames several layers", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    animate({ target: send, at: 1, to: { place: [960, 540] } })
    camera({ shot, moves: [{ at: 0, see: card }, { at: 2, see: [send, hand], fill: 1, feel: "guided" }] })
    ;({ card, read: get({ target: shot }), send, hand })`)
  expect(result.read.moves[result.send].moves[0].to).toEqual({ x: 960 - 1050, y: 540 - 620 })
  expect(result.read.camera).toEqual([
    { at: 0, see: result.card },
    { at: 2, see: [result.send, result.hand], fill: 1, feel: "guided" },
  ])
})

it("moves everything from a beat on, with the camera, and leaves what is tied to follow", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    const early = animate({ target: card, at: 1, from: { opacity: 0 } })
    const late = animate({ target: hand, at: 4, to: { x: 5 } })
    animate({ target: send, after: late, to: { x: 5 } })
    camera({ shot, moves: [{ at: 0, see: card }, { at: 4, see: send }] })
    const { beats } = shift({ shot, from: 4, by: 1.5 })
    ;({ beats, card, send, hand, read: get({ target: shot }) })`)
  const { read, card, send, hand } = result
  expect(result.beats).toBe(9.5)
  expect([card, hand, send].map((id) => read.moves[id].moves[0].at)).toEqual([1, 5.5, undefined])
  expect(read.camera.map(({ at }: { at: number }) => at)).toEqual([0, 5.5])
})

it("shifts by any part of a beat, and lets the shot end on the next half", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    animate({ target: send, at: 5.3, for: 1, to: { x: 5 } })
    const { beats } = shift({ shot, from: 4, by: -1.8 })
    update({ target: shot, beats: beats + 0.2 })
    const { moves, beats: whole } = get({ target: shot })
    ;[beats, whole, moves[send].moves[0].at]`)
  const [short, longer, at] = result
  expect(longer).toBe(short + 0.5)
  expect(at).toBe(3.5)
})

it.each(["count: true", "from: { count: true }", "to: { count: true, y: 4 }"])(
  "counts from nothing up to the number the design shows: %s",
  async (asked) => {
    const { landed, run } = await openFilm()
    const text = (words: string) =>
      `insert({ parent: shot, kind: "text", text: "${words}", box: { x: 0, y: 0, w: 400, h: 90 } })`
    const { result } = await landed(`${shot}
      const total = ${text("31 loaves")}
      animate({ target: total, at: 1, for: 2, ${asked} })
      get({ target: shot }).moves[total].moves[0]`)
    expect(result.from).toEqual({ count: 0 })
    expect(result.to?.count).toBeUndefined()
    const { ok, note } = await run(`${shot}animate({ target: ${text("Loaves")}, at: 1, for: 2, ${asked} })`)
    expect(ok).toBe(false)
    expect(note).toContain('This layer shows no number. It says "Loaves".')
  },
)

const waiting = "[{ at: 0, y: 0 }, { at: 1, y: -30 }, { at: 4, y: -30 }, { at: 5, y: 0 }]"

it.each([
  ["a rest gets shorter, and what follows it comes sooner", "after: opens", "from: 6, by: -2", [0, 1, 2, 3]],
  ["a rest gets longer", "after: opens", "from: 6, by: 1", [0, 1, 5, 6]],
  ["a rest is gone, and never less than gone", "after: opens", "from: 6, by: -4", [0, 1, 1, 2]],
  ["a movement under way keeps its length", "after: opens", "from: 2.5, by: 2", [0, 1, 4, 5]],
  ["a move that goes along with its cause keeps its steps", "with: late, plus: -1", "from: 6, by: 2", [0, 1, 4, 5]],
  ["a move that ends as another starts keeps its steps", "before: late, plus: 1", "from: 4, by: 1", [0, 1, 4, 5]],
  ["a move after the shift is left whole", "at: 6", "from: 6, by: -2", [0, 1, 4, 5]],
])("shifts inside a move that waits: %s", async (_, start, asked, steps) => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    const opens = animate({ target: card, at: 1, for: 1, from: { opacity: 0 } })
    const late = animate({ target: hand, at: 6, for: 1, to: { x: 5 } })
    animate({ target: send, ${start}, steps: ${waiting} })
    shift({ shot, ${asked} })
    get({ target: shot }).moves[send].moves[0].steps.map(({ at }) => at)`)
  expect(result).toEqual(steps)
})

it("shortens the rest of one move, and leaves the one that waits for its end as it was", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    const first = animate({ target: card, at: 0, steps: ${waiting} })
    animate({ target: send, after: first, plus: -1.5, steps: ${waiting} })
    shift({ shot, from: 4, by: -2 })
    const { moves } = get({ target: shot })
    ;[card, send].map((layer) => moves[layer].moves[0].steps.map(({ at }) => at))`)
  expect(result).toEqual([
    [0, 1, 2, 3],
    [0, 1, 4, 5],
  ])
})

it("carries a layer of one shot into the next, once, and says what joins them", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`${shot}
    const next = insert({ kind: "shot", name: "Plan", beats: 6, join: { how: "push", side: "left" } })
    const plan = insert({ parent: next, kind: "shape", shape: "rect", box: { x: 200, y: 200, w: 900, h: 600 } })
    animate({ target: plan, at: 2, to: { y: 5 } })
    same({ from: hand, to: plan })
    const kept = same({ from: send, to: plan, feel: "heavy" })
    update({ target: next, beats: 7 })
    ;({ next, plan, send, card, kept, read: get({ target: next }) })`)
  expect(result.read).toMatchObject({ name: "Plan", beats: 7, starts: 4, join: { how: "push", side: "left" } })
  expect(result.read.moves[result.plan].moves).toEqual([
    { id: result.kept.move, at: 0, for: 1, feel: "heavy", from: { as: result.send } },
    { id: 1, at: 2, to: { y: 5 } },
  ])
  await landed(`update({ target: "${result.next}", join: null })`)
  expect((await landed(`get({ target: "${result.next}" }).join ?? "cut"`)).result).toBe("cut")
  expect((await run(`same({ from: "${result.plan}", to: "${result.send}" })`)).note).toContain("comes right after")
})

it("puts a layer above or under another one, in the same frame", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    const under = insert({ kind: "shape", shape: "rect", under: send, box: { x: 0, y: 0, w: 50, h: 50 } })
    const above = insert({ kind: "shape", shape: "rect", above: card, box: { x: 0, y: 0, w: 50, h: 50 } })
    const group1 = group({ targets: [above, hand], name: "Both" })
    ;({ inCard: get({ target: card }).children, inShot: get({ target: shot }).children, send, card, under, group1 })`)
  expect(result.inCard).toEqual([result.under, result.send])
  expect(result.inShot).toEqual([result.card, result.group1])
})

it("keeps layers out of a shot of a photo, and refuses a move it can't read in words", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`${photo}const old = insert({ kind: "shot", photo })\n${shot};({ old, shot, send })`)
  for (const [script, says] of [
    [`insert({ parent: "${result.old}", kind: "text", text: "Hi" })`, "is a shot of a photo"],
    [`insert({ kind: "text", text: "Hi" })`, "Give the shot"],
    [`camera({ shot: "${result.old}", moves: [] })`, "is a shot of a photo"],
    [`animate({ target: "${result.shot}", at: 1, to: { x: 1 } })`, "camera({ shot, moves })"],
    [`animate({ target: "${result.send}", at: 1, after: "${result.send}" })`, "Say once when it starts"],
    [`animate({ target: "${result.send}", at: 1, to: { left: 4 } })`, "A move takes no left"],
    [`animate({ target: "${result.send}", at: 1, steps: 4 })`, "Give a list such as"],
    [`animate({ target: "${result.send}", at: 1, feel: [1, 2] })`, "four numbers"],
    [`animate({ target: "${result.send}", show: 1, feel: "soft" })`, "Send show alone"],
    [`animate({ target: { layer: "${result.send}", move: 9 }, at: 1 })`, "has no move 9"],
    [`animate({ target: "${result.send}", at: 1, feel: "springy" })`, "field feel. Give soft, guided"],
    [
      `animate({ target: "${result.send}", at: 1, from: { y: 4, opacity: 40 } })`,
      "field from.opacity. Give a number from 0",
    ],
    [`animate({ target: "${result.send}", at: 1, steps: [{ at: 0 }, { at: 1, scale: -1 }] })`, "field steps.1.scale."],
    [`animate({ target: "${result.send}", at: 1, by: "syllable" })`, "field by. Give letter, word"],
    [`animate({ target: "${result.send}", depth: 40 })`, "field depth."],
    [`camera({ shot: "${result.shot}", moves: [{ at: 0 }, { at: 1, fill: 0 }] })`, "field moves.1.fill."],
    [`camera({ shot: "${result.shot}", moves: [{ see: "${result.send}" }] })`, "field moves.0.at. Give beats"],
    [`update({ target: "${result.shot}", join: "melt" })`, "field join.how. Give match"],
    [`update({ target: "${result.shot}", beats: 300 })`, "field beats."],
    [`update({ target: "${result.shot}", camera: "push" })`, "takes no camera"],
  ] as const) {
    const { ok, note } = await run(script)
    expect({ ok, says: String(note).includes(says) }, `${script}: ${String(note)}`).toEqual({ ok: false, says: true })
  }
})

it("keeps the words of a film out of a deck", async () => {
  const decks = memoryDecks(started)
  const session = { agent: "aira", once: "one", mint: () => "minted" }
  const { fields } = await callTool("airdesign_execute", { script: "createDeck()" }, session, decks)
  const args = { deck: (fields as { deck: string }).deck, script: "animate({ target: get().slides[0], at: 1 })" }
  const answer = await callTool("airdesign_execute", args, { ...session, once: "two" }, decks)
  expect(answer.fields).toMatchObject({ ok: false, note: expect.stringContaining("animate works in a film") })
})

it("keeps a pointer on one word, takes a row out of its card on an arc, and lets the camera wait and follow", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    const ask = insert({ parent: shot, kind: "text", text: "Send it now", box: { x: 100, y: 80, w: 700, h: 90 } })
    const there = animate({ target: hand, at: 1, to: { on: ask, word: "now", stay: true } })
    const lifted = animate({ target: send, after: there, to: { x: 300, y: 200 }, bend: 0.4, out: true })
    camera({ shot, moves: [{ at: 0, see: shot }, { after: there, plus: -0.5, see: send, follow: true }] })
    ;({ ask, there, send, hand, read: get({ target: shot }) })`)
  const { read, ask, send, hand, there } = result
  expect(read.moves[hand].moves).toEqual([{ id: 1, at: 1, to: { on: ask, word: { words: "now" }, stay: true } }])
  expect(read.moves[send].moves).toEqual([{ id: 1, after: there, to: { x: 300, y: 200 }, bend: 0.4, out: true }])
  expect(read.camera).toEqual([
    { at: 0, x: 960, y: 540, w: 1920 },
    { after: there, plus: -0.5, see: send, follow: true },
  ])
})

it.each([
  ["a word of nothing", `animate({ target: hand, at: 1, to: { word: "now" } })`, "word and stay go beside on"],
  ["a wild arc", `animate({ target: hand, at: 1, to: { x: 9 }, bend: 40 })`, "Give a number from -4 to 4"],
  ["two starts of a look", `camera({ shot, moves: [{ at: 1, after: hand, see: card }] })`, "Say once when it starts"],
  [
    "a look that follows nothing",
    `camera({ shot, moves: [{ at: 1, x: 9, y: 9, w: 900, follow: true }] })`,
    "follow goes beside see",
  ],
  [
    "a place beside follow",
    `camera({ shot, moves: [{ at: 1, see: card, follow: true, w: 900 }] })`,
    "say how close with fill",
  ],
  ["a word the text does not say", `animate({ target: hand, at: 1, to: { on: card, word: "later" } })`, "does not say"],
])("refuses %s in words an agent can act on", async (_what, line, words) => {
  const { run } = await openFilm()
  expect(JSON.stringify(await run(`${shot} ${line}`))).toContain(words)
})

it("takes a mask beside from or to as the pose's own, and leaves a move's own poses alone", async () => {
  const { landed, run, fold } = await openFilm()
  const { result } = await landed(`${shot}
    animate({ target: card, at: 1, mask: true, from: { y: 60 } })
    animate({ target: send, at: 1, mask: true })
    animate({ target: hand, at: 1, mask: true, to: { y: 60 } })
    ;({ card, send, hand })`)
  const moveOf = (id: doom.NodeId) => doom.propOf(fold().nodes.get(id), "motion")?.moves[0]
  const poses = [result.card, result.send, result.hand].map(moveOf)
  expect(poses).toMatchObject([
    { from: { mask: true, y: 60 } },
    { from: { mask: true } },
    { to: { mask: true, y: 60 } },
  ])
  const bare = await run(`animate({ target: { layer: "${result.card}", move: 1 }, mask: true })`)
  expect(bare.ok).toBe(false)
  expect(moveOf(result.card)).toMatchObject({ from: { mask: true, y: 60 } })
})
