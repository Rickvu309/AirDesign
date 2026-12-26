import { describe, expect, it } from "vitest"
import {
  type Doom,
  type NodeId,
  type Write,
  applyEdit,
  deckNode,
  emptyDoom,
  filmMedia,
  isRefusal,
  liveClone,
  nodeId,
  propOf,
  readFold,
  readStoredNode,
  rev,
} from "../index.js"
import { changingWrites, foldToJson } from "../model/index.js"
import { invert } from "../testing/index.js"
import { box, hex, ids, once, person, place, sampleDeck } from "../testing/sample-deck.js"

const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value))
const media = (digit: string) => digit.repeat(64)
const second = nodeId("f:1")
const third = nodeId("f:2")
const shotFrames = new Map<NodeId, NodeId>([
  [ids.slide, nodeId("f:3")],
  [second, nodeId("f:4")],
  [third, nodeId("f:5")],
])

const frame = { az: 0, el: 10, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
const actor = {
  cast: "sneaker",
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "spin", amount: 1, every: 4 },
  size: 1,
  turn: 0,
  tilt: 0,
  x: 0,
  y: 0,
  at: 0,
}
const shot = {
  beats: 4,
  actors: [actor],
  camera: { from: frame, to: { ...frame, az: 20 }, ease: "push" },
  ground: hex(7),
  floor: true,
  word: { text: "KITE", place: "behind", size: 0.9, ink: hex(9) },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "hit",
}
const material = { name: "Kite", from: { media: media("a") }, thick: 0.3, colors: [hex(1), hex(2)] }
const track = { media: media("b"), at: 16, gain: 1 }

const cell = (entry: string, value: unknown): Write => ({ node: ids.deck, prop: `film.${entry}` as never, value })

const writing = (doom: Doom, writes: readonly Write[]) =>
  applyEdit(doom, { once: once(), author: person, writes, rev: rev(doom.rev + 1) })

function written(doom: Doom, writes: readonly Write[]): Doom {
  const landed = writing(doom, writes)
  if (isRefusal(landed)) throw new Error(`refused ${JSON.stringify(landed)}`)
  return landed
}

const shotWrites = (slide: NodeId, props: unknown): Write[] => {
  const node = shotFrames.get(slide)!
  return [
    { node, prop: "type", value: "frame" },
    { node, prop: "parent", value: place(slide) },
    { node, prop: "box", value: box(0) },
    { node, prop: "origin", value: { block: "film/shot", props } },
  ]
}

function film(): Doom {
  const fold = wire(foldToJson(sampleDeck())) as { nodes: Record<string, object> }
  const deck = { ...fold.nodes[ids.deck], product: "motion" }
  const read = readFold(wire({ ...fold, nodes: { ...fold.nodes, [ids.deck]: deck } }))!
  return written(
    read,
    [second, third].flatMap((slide) => [
      { node: slide, prop: "type", value: "slide" },
      { node: slide, prop: "parent", value: place(ids.row) },
    ]),
  )
}

const heldFilm = (doom: Doom) => propOf(deckNode(doom), "film")
const casting = (...casts: string[]) => ({ ...shot, actors: casts.map((cast) => ({ ...actor, cast })) })
const shown = (slide: NodeId) => ({ ...material, from: { shot: slide, beat: 1 } })

const everything = {
  bpm: 124.5,
  fps: 60,
  engine: 2,
  key: 2,
  music: "next-month",
  face: "anton",
  "level.music": 0.8,
  "level.moves": 0,
  "material.sneaker": {
    ...material,
    frames: { from: 0, to: 90 },
    made: { cut: media("1"), empty: media("2"), depth: media("3"), solid: media("4"), by: 1 },
    face: media("5"),
    peel: media("6"),
    sides: [
      { cut: media("7"), turn: 90 },
      { cut: media("8"), turn: -90 },
    ],
    credit: { page: "https://example.com/photos/kite", by: "Lan Pham" },
    core: hex(3),
  },
  "material.film-of-film": shown(second),
  "track.voice": { ...track, name: "Voice", shot: ids.slide, from: 1.5, lasts: 4, fadeIn: 0.1, fadeOut: 0.4 },
}
const everyCell = Object.entries(everything).map(([entry, value]) => cell(entry, value))

describe("what a film holds beside its shots", () => {
  it("stores every value, opens again in the tab and on the server, and clones into a new film", () => {
    const doom = written(film(), everyCell)
    expect(heldFilm(doom)).toEqual(everything)
    const json = wire(foldToJson(doom)) as { nodes: Record<string, unknown>; revs: Record<string, unknown> }
    expect(wire(foldToJson(readFold(json)!))).toEqual(json)
    expect(readStoredNode(ids.deck, json.nodes[ids.deck], json.revs[ids.deck])?.node).toMatchObject({
      film: everything,
    })
    const cloned = applyEdit(emptyDoom, { ...liveClone(doom), rev: rev(1) })
    if (isRefusal(cloned)) throw new Error(JSON.stringify(cloned))
    expect(heldFilm(cloned)).toEqual(everything)
  })

  it("names every stored file the film needs, so a copy brings them along", () => {
    expect([...filmMedia(written(film(), everyCell))].sort()).toEqual(
      ["1", "2", "3", "4", "5", "6", "7", "8", "a", "b"].map(media),
    )
    expect(filmMedia(sampleDeck())).toEqual([])
  })

  it("keeps what two people change at once, and undoes one of them without the other", () => {
    const start = written(film(), [cell("bpm", 120), cell("material.sneaker", material)])
    const mine = [cell("bpm", 140)]
    const after = written(start, mine)
    const theirs = written(after, [cell("material.lime", material), cell("level.music", 0.5)])
    const back = invert(start, after, { once: "step", author: person, writes: mine, rev: after.rev })
    expect(heldFilm(written(theirs, back))).toEqual({
      bpm: 120,
      "material.sneaker": material,
      "material.lime": material,
      "level.music": 0.5,
    })
  })

  it("leaves out a write of what is already held, and holds nothing once every value is cleared", () => {
    const doom = written(film(), [cell("bpm", 120)])
    expect(changingWrites(doom, [cell("bpm", 120)])).toEqual([])
    expect(heldFilm(written(doom, [cell("bpm", null)]))).toBeUndefined()
  })

  it.each([
    ["bpm", 59, undefined, "number-range"],
    ["bpm", "120", undefined, "number-range"],
    ["fps", 29, undefined, "one-of"],
    ["engine", 1.5, undefined, "integer-range"],
    ["key", 12, undefined, "integer-range"],
    ["music", "Late Night Jazz", undefined, "short-name"],
    ["level.music", 1.1, undefined, "number-range"],
    ["material.sneaker", { ...material, thick: 3 }, "thick", "number-range"],
    ["material.sneaker", { ...material, colors: ["red"] }, "colors.0", "hex"],
    ["material.sneaker", { ...material, src: "m/sneaker.webp" }, "src", "one-of"],
    ["material.sneaker", { ...material, from: { shot: "nowhere", beat: 0 } }, "from.shot", "node-id"],
    ["material.sneaker", { ...material, frames: { from: 9, to: 1 } }, "frames.to", "integer-range"],
    ["material.sneaker", { ...material, from: { shot: ids.card, beat: 0 } }, "from.shot", "slide"],
    ["material.sneaker", { ...material, sides: [] }, "sides", "list-min"],
    ["material.sneaker", { ...material, sides: [{ cut: media("7"), turn: 400 }] }, "sides.0.turn", "number-range"],
    ["material.sneaker", { ...material, credit: { page: "mailto:lan@example.com" } }, "credit.page", "link"],
    ["material.sneaker", { ...material, credit: { page: "https://me:key@example.com/a" } }, "credit.page", "link"],
    ["track.voice", { ...track, gain: 3 }, "gain", "number-range"],
    ["track.voice", { ...track, fadeIn: -1 }, "fadeIn", "number-range"],
  ])("refuses film.%s as %j and says why", (entry, value, field, code) => {
    const refused = writing(film(), [cell(entry, value)])
    expect(refused).toMatchObject({ refused: "shape", node: ids.deck, prop: `film.${entry}`, expect: { code } })
    expect((refused as { field?: string }).field).toBe(field)
  })

  it.each([
    ["a file named by its address", "material.sneaker", { ...material, from: { media: "https://example.com/a.png" } }],
    ["an id with capitals", "material.Sneaker", material],
    ["an unknown name", "tempo", 120],
    ["a name every object has", "constructor", 1],
    ["a bare group", "material", material],
  ])("refuses %s", (_, entry, value) => {
    expect(writing(film(), [cell(entry, value)])).toMatchObject({ refused: "shape" })
  })

  it("refuses the whole map in one write, a value on a slide, and any value on a deck", () => {
    expect(writing(film(), [{ node: ids.deck, prop: "film", value: { bpm: 120 } }])).toMatchObject({ refused: "shape" })
    expect(writing(film(), [{ ...cell("bpm", 120), node: ids.slide }])).toMatchObject({ refused: "shape" })
    for (const value of [120, null])
      expect(writing(sampleDeck(), [cell("bpm", value)])).toMatchObject({
        refused: "shape",
        prop: "film.bpm",
        expect: { code: "film-file" },
      })
  })

  it("holds 64 materials and 32 tracks, and refuses one more of either", () => {
    const many = (kind: string, count: number, value: unknown) =>
      Array.from({ length: count }, (_, at) => cell(`${kind}.n${String(at)}`, value))
    const full = written(film(), [...many("material", 64, material), ...many("track", 32, track)])
    expect(writing(full, [cell("material.more", material)])).toMatchObject({
      refused: "limit",
      prop: "film.material.more",
    })
    expect(writing(full, [cell("track.more", track)])).toMatchObject({ refused: "limit", prop: "film.track.more" })
    expect(isRefusal(writing(full, [cell("material.n0", { ...material, name: "Lime" })]))).toBe(false)
  })
})

describe("a shot", () => {
  const placed = (props: unknown) => writing(film(), shotWrites(ids.slide, props))
  const withActor = (change: object) => ({ ...shot, actors: [{ ...actor, ...change }] })
  const crowd = (n: number, how: string) => ({ ...actor.clone, n, how })

  it("stores everything a shot can say, with up to three other takes", () => {
    const full = {
      ...shot,
      actors: [
        { ...actor, form: "photo", move: { how: "out", amount: 1, every: 9 }, z: -2, sound: "breath" },
        { ...actor, cast: "lime", clone: crowd(20_000, "swarm"), at: 4 },
      ],
      word: {
        ...shot.word,
        text: "THE\nSLOW\nSHOE",
        x: -1.5,
        y: 0.4,
        arrive: "whole",
        make: "painted",
        line: "40 hours",
      },
      light: { ...shot.light, window: 0.5, sky: 0.05, sweep: -130 },
      freeze: 2.5,
      thaw: 3.5,
      set: { name: "silk", props: { folds: 7, wet: true, label: "Now" } },
      takes: [shot, { ...shot, beats: 0.5 }, { ...shot, set: { name: "table", props: {} } }],
    }
    const doom = written(film(), shotWrites(ids.slide, full))
    expect(propOf(doom.nodes.get(shotFrames.get(ids.slide)!), "origin")).toEqual({ block: "film/shot", props: full })
    expect(wire(foldToJson(readFold(wire(foldToJson(doom)))!))).toEqual(wire(foldToJson(doom)))
  })

  it("names a wrong field in at most 200 letters", () => {
    const refused = placed({ ...shot, ["x".repeat(50_000)]: 1 }) as { field: string }
    expect(refused.field).toHaveLength(200)
  })

  it("leaves the props of every other block as they were", () => {
    const [type, parent, size] = shotWrites(ids.slide, shot)
    const origin = { node: type!.node, prop: "origin" as const, value: { block: "kpi", props: { beats: "many" } } }
    expect(isRefusal(writing(film(), [type!, parent!, size!, origin]))).toBe(false)
  })

  it.each([
    ["a third of a beat", { ...shot, beats: 4.3 }, "props.beats", "half-beats"],
    ["no actor", { ...shot, actors: [] }, "props.actors", "list-min"],
    ["an actor after the end", withActor({ at: 4.5 }), "props.actors.0.at", "number-range"],
    ["one thing in a wall", withActor({ clone: crowd(1, "wall") }), "props.actors.0.clone.n", "integer-range"],
    ["many as one", withActor({ clone: crowd(2, "one") }), "props.actors.0.clone.n", "integer-range"],
    ["too many", withActor({ clone: crowd(20_001, "wall") }), "props.actors.0.clone.n", "integer-range"],
    ["nine cut open", withActor({ form: "cuts", clone: crowd(9, "rows") }), "props.actors.0.clone.n", "integer-range"],
    ["a solid leaving its photo", withActor({ move: { ...actor.move, how: "out" } }), "props.actors.0.form", "one-of"],
    ["a photo that spins", withActor({ form: "photo" }), "props.actors.0.move.how", "one-of"],
    [
      "a move nobody knows",
      withActor({ move: { ...actor.move, how: "teleport" } }),
      "props.actors.0.move.how",
      "one-of",
    ],
    ["a freeze after the end", { ...shot, freeze: 5 }, "props.freeze", "number-range"],
    ["a thaw before the freeze", { ...shot, freeze: 2, thaw: 1 }, "props.thaw", "number-range"],
    ["a thaw after the end", { ...shot, freeze: 2, thaw: 5 }, "props.thaw", "number-range"],
    ["a thaw without a freeze", { ...shot, thaw: 2 }, "props.freeze", "number-range"],
    ["a word out of the picture", { ...shot, word: { ...shot.word, x: 5 } }, "props.word.x", "number-range"],
    ["a sky that burns out", { ...shot, light: { ...shot.light, sky: 2 } }, "props.light.sky", "number-range"],
    ["an unknown field", { ...shot, code: "alert(1)" }, "props.code", "one-of"],
    ["a list inside a set", { ...shot, set: { name: "silk", props: { a: [1] } } }, "props.set.props.a", undefined],
    ["a take with takes", { ...shot, takes: [{ ...shot, takes: [shot] }] }, "props.takes.0.takes", "one-of"],
  ])("refuses %s and names the field", (_, props, field, code) => {
    const refused = placed(props)
    expect(refused).toMatchObject({ refused: "shape", prop: "origin", field })
    if (code !== undefined) expect(refused).toMatchObject({ expect: { code } })
  })

  it.each([
    ["nine actors", { ...shot, actors: Array.from({ length: 9 }, () => actor) }],
    ["four takes", { ...shot, takes: [shot, shot, shot, shot] }],
    ["four lines", { ...shot, word: { ...shot.word, text: "A\nB\nC\nD" } }],
    ["a second line of two", { ...shot, word: { ...shot.word, line: "A\nB" } }],
    ["41 letters on screen", { ...shot, word: { ...shot.word, text: "ế".repeat(41) } }],
  ])("refuses %s as too much", (_, props) => {
    expect(placed(props)).toMatchObject({ refused: "limit", prop: "origin" })
    expect(isRefusal(placed({ ...shot, word: { ...shot.word, text: "ế".repeat(40) } }))).toBe(false)
  })
})

describe("a shot shown inside another", () => {
  const cellFor = (id: string, slide: NodeId) => cell(`material.${id}`, shown(slide))

  it("lets one shot show another, and that one a third", () => {
    const doom = written(film(), [
      cellFor("second", second),
      cellFor("third", third),
      ...shotWrites(ids.slide, casting("second", "third")),
      ...shotWrites(second, casting("third")),
      ...shotWrites(third, casting("sneaker")),
    ])
    expect(isRefusal(doom)).toBe(false)
  })

  it.each([
    ["itself", [cellFor("me", ids.slide), ...shotWrites(ids.slide, casting("me"))]],
    [
      "itself through another",
      [
        cellFor("second", second),
        cellFor("first", ids.slide),
        ...shotWrites(ids.slide, casting("second")),
        ...shotWrites(second, casting("first")),
      ],
    ],
    [
      "itself in a take",
      [cellFor("me", ids.slide), ...shotWrites(ids.slide, { ...casting("sneaker"), takes: [casting("me")] })],
    ],
  ])("refuses a shot that shows %s", (_, writes) => {
    expect(writing(film(), writes)).toMatchObject({
      refused: "cycle",
      field: "from.shot",
      expect: { code: "shot-within-itself" },
    })
  })

  it("refuses the second of two edits that each fit alone, and bringing back a shot that would close the circle", () => {
    const start = written(film(), [
      cellFor("second", second),
      ...shotWrites(ids.slide, casting("second")),
      ...shotWrites(second, casting("print")),
    ])
    expect(isRefusal(writing(start, [cellFor("print", third)]))).toBe(false)
    expect(writing(start, [cellFor("print", ids.slide)])).toMatchObject({ refused: "cycle" })
    const block = shotFrames.get(second)!
    const drop: Write[] = [{ node: block, prop: "parent", value: null }]
    const gone = written(start, drop)
    const back = invert(start, gone, { once: "step", author: person, writes: drop, rev: gone.rev })
    expect(isRefusal(writing(gone, back))).toBe(false)
    const reused = written(gone, [cellFor("print", ids.slide)])
    expect(writing(reused, back)).toMatchObject({ refused: "cycle" })
  })

  it("refuses a shown shot that turns out to be a frame, and judges only what the edit leaves", () => {
    const late = shotFrames.get(ids.slide)!
    const doom = written(film(), [cellFor("late", late)])
    expect(writing(doom, shotWrites(ids.slide, casting("late")))).toMatchObject({
      refused: "shape",
      prop: "film.material.late",
      expect: { code: "slide" },
    })
    expect(isRefusal(writing(film(), [cellFor("late", ids.card), cell("material.late", null)]))).toBe(false)
  })

  it("keeps an actor whose material someone else deleted", () => {
    const doom = written(film(), [cell("material.sneaker", material), ...shotWrites(ids.slide, shot)])
    expect(isRefusal(writing(doom, [cell("material.sneaker", null)]))).toBe(false)
  })
})
