import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { wrapDegrees, wrapRotation } from "../model/index.js"
import { changingWrites, sameValue } from "../model/index.js"
import { deltaOver } from "../model/index.js"
import { onDeck, propOf } from "../model/index.js"
import { doomFromTree } from "../history/index.js"
import { foldToJson } from "../model/index.js"
import { applyEdit, countsOf, isRefusal, nodeId, rev, type Doom, type Write } from "../index.js"
import { measureWith } from "../layout/index.js"
import { noPlaceholders, redactDeck } from "../redact/index.js"
import { box, create, ids, land, once, person, place, sampleDeck, textOf } from "../testing/sample-deck.js"
import { plainTheme, spot, words } from "../testing/doom-fixtures-art.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"
import { estimateAdvance } from "../layout/index.js"

const layers = [ids.card, ids.side, ids.title, ids.caption] as const
const frames = [ids.slide, ids.card, ids.side] as const

const pick: fc.Arbitrary<Write> = fc.oneof(
  fc.record({ node: fc.constantFrom(...layers), prop: fc.constant("name" as const), value: fc.constantFrom("A", "B") }),
  fc.record({ node: fc.constantFrom(...layers), prop: fc.constant("hidden" as const), value: fc.boolean() }),
  fc.record({
    node: fc.constantFrom(ids.title, ids.caption),
    prop: fc.constant("box" as const),
    value: fc.integer({ min: 0, max: 900 }).map((x) => box(x)),
  }),
  fc.record({ node: fc.constantFrom(...layers), prop: fc.constant("parent" as const), value: fc.constant(null) }),
  fc
    .tuple(fc.constantFrom(ids.title, ids.caption), fc.constantFrom(...frames))
    .map(([node, frame]) => ({ node, prop: "parent" as const, value: place(frame) })),
  fc.record({
    node: fc.constantFrom(...layers),
    prop: fc.constant("opacity" as const),
    value: fc.constantFrom(0.5, 1),
  }),
)
const writes = fc.array(pick, { minLength: 1, maxLength: 4 })
const bad: fc.Arbitrary<Write> = fc.oneof(
  fc.constant<Write>({ node: nodeId("t:99"), prop: "name", value: "Missing" }),
  fc.constant<Write>({ node: ids.title, prop: "text", value: textOf("No base") }),
  fc.constant<Write>({ node: ids.title, prop: "parent", value: place(ids.title) }),
  fc.constantFrom(...layers).map((node): Write => ({ node, prop: "type", value: "shape" })),
)

const edited = (doom: Doom, list: readonly Write[]) =>
  applyEdit(doom, { once: once(), author: person, writes: list, rev: rev(doom.rev + 1) })
const valuesOf = (doom: Doom) => JSON.stringify((foldToJson(doom) as { nodes: unknown }).nodes)

describe("a map derived from another", () => {
  type Command = {
    readonly op: "set" | "delete" | "derive" | "branch" | "iterate" | "read" | "burst" | "swap" | "clear"
    readonly key: number
    readonly value: number
  }
  type Version = readonly [Map<number, number>, Map<number, number>]
  const command = (key: fc.Arbitrary<number>, ops: readonly Command["op"][], weights: readonly number[]) =>
    fc.record({
      op: fc.oneof(...ops.map((op, at) => ({ arbitrary: fc.constant(op), weight: weights[at]! }))),
      key,
      value: fc.nat(99),
    })

  const worn = deltaOver(new Map(Array.from({ length: 2 ** 18 }, (_, key) => [key, key])))
  worn.delete(0)
  expect(worn.keys().next().value).toBe(1)
  const starts = {
    "a short session": (start: ReadonlyMap<number, number>) => deltaOver(start),
    "a session that has copied its map many times": (start: ReadonlyMap<number, number>) => {
      const map = deltaOver(worn)
      map.clear()
      for (const [key, value] of start) map.set(key, value)
      return map
    },
  }

  function replay(
    derived: Map<number, number>,
    start: readonly number[],
    list: readonly Command[],
    probes: readonly number[],
  ): void {
    let model = new Map(start.map((key) => [key, key]))
    const older: Version[] = []
    let other: Version | undefined
    const same = ([map, was]: Version, key: number) => {
      if (map.get(key) !== was.get(key) || map.has(key) !== was.has(key))
        expect([map.get(key), map.has(key)]).toEqual([was.get(key), was.has(key)])
    }
    const whole = ([map, was]: Version) => {
      const [entries, keys, values] = [map.entries(), map.keys(), map.values()]
      const seen: unknown[] = []
      map.forEach((value, key, self) => seen.push(key, value, self === map))
      let at = 0
      let right = map.size === was.size && seen.length === was.size * 3
      for (const [key, value] of was) {
        const entry = entries.next().value
        right &&= entry?.[0] === key && entry[1] === value
        right &&= keys.next().value === key && values.next().value === value
        right &&= seen[at] === key && seen[at + 1] === value && seen[at + 2] === true
        at += 3
      }
      if (!right || !entries.next().done || !keys.next().done || !values.next().done)
        expect([[...map], [...map.keys()], [...map.values()], map.size, seen.length]).toEqual([
          [...was],
          [...was.keys()],
          [...was.values()],
          was.size,
          was.size * 3,
        ])
    }
    for (const { op, key, value } of list) {
      if (op === "derive") {
        older.push([derived, new Map(model)])
        derived = deltaOver(derived)
      } else if (op === "branch" && older.length > 0) {
        const [map, was] = older[value % older.length]!
        derived = deltaOver(map)
        model = new Map(was)
      } else if (op === "read" && older.length > 0) {
        const version = older[value % older.length]!
        if (key % 2 === 0) whole(version)
        for (const probe of [key, ...probes]) same(version, probe)
      } else if (op === "swap" && older.length > 0) {
        const parked: Version = [derived, model]
        const [map, was] = other ?? older[value % older.length]!
        derived = other === undefined ? deltaOver(map) : map
        model = other === undefined ? new Map(was) : was
        other = parked
      } else if (op === "burst")
        for (let step = 0; step < 40; step += 1) {
          older.push([derived, new Map(model)])
          derived = deltaOver(derived)
          derived.set(key, value + step)
          model.set(key, value + step)
        }
      else if (op === "set") {
        derived.set(key, value)
        model.set(key, value)
      } else if (op === "delete") expect(derived.delete(key)).toBe(model.delete(key))
      else if (op === "iterate") whole([derived, model])
      else if (op === "clear") {
        derived.clear()
        model.clear()
      }
      if (op !== "swap") for (const probe of [key, ...probes]) same([derived, model], probe)
      if (derived.size !== model.size) expect(derived.size).toBe(model.size)
    }
    const versions: Version[] = [...older, ...(other === undefined ? [] : [other]), [derived, model]]
    for (const order of [versions, versions.toReversed()])
      for (const version of order) {
        whole(version)
        for (const probe of probes) same(version, probe)
      }
  }

  it.each(Object.entries(starts))(
    "in %s, answers get, has, size and its entries in order like a plain map with the same history, and leaves older versions alone",
    (_, from) => {
      const ops = ["set", "delete", "derive", "branch", "iterate", "read", "swap", "clear"] as const
      const commands = fc.array(command(fc.nat(9), ops, [6, 6, 6, 6, 6, 6, 6, 1]), {
        minLength: 20,
        maxLength: 120,
        size: "max",
      })
      const probes = Array.from({ length: 10 }, (_, key) => key)
      fc.assert(fc.property(commands, (list: readonly Command[]) => replay(from(new Map()), [], list, probes)))
    },
  )

  it.each(Object.entries(starts))(
    "in %s, stays right over a large map whose versions branch, read old values and rewrite the same keys for a long time",
    (_, from) => {
      const ops = ["set", "delete", "derive", "branch", "iterate", "read", "burst", "swap"] as const
      const key = fc.oneof({ arbitrary: fc.nat(4), weight: 8 }, fc.integer({ min: 200, max: 209 }), fc.nat(199))
      const rare = (each: Command): Command => (each.op === "delete" ? { ...each, key: 100 + (each.key % 110) } : each)
      const commands = fc.array(command(key, ops, [12, 1, 6, 1, 1, 6, 1, 2]).map(rare), {
        minLength: 100,
        maxLength: 300,
        size: "max",
      })
      const start = Array.from({ length: 200 }, (_, key) => key)
      fc.assert(
        fc.property(commands, (list: readonly Command[]) =>
          replay(from(new Map(start.map((key) => [key, key]))), start, list, [0, 1, 2, 150, 200, 201]),
        ),
        { numRuns: 30 },
      )
    },
  )
})

describe("landing an edit", () => {
  it("never changes the deck it lands on, and lands none of an edit that holds one write it refuses", () => {
    fc.assert(
      fc.property(writes, fc.option(bad, { nil: undefined }), fc.nat(4), (list, refused, at) => {
        const doom = sampleDeck()
        const was = JSON.stringify(foldToJson(doom))
        const edit = refused === undefined ? list : [...list.slice(0, at), refused, ...list.slice(at)]
        const result = edited(doom, edit)
        expect(JSON.stringify(foldToJson(doom))).toBe(was)
        if (refused !== undefined) expect(isRefusal(result)).toBe(true)
        if (!isRefusal(result)) edited(result, list)
        expect(JSON.stringify(foldToJson(doom))).toBe(was)
      }),
    )
  })

  it("refuses a create on any layer the deck has held, live or deleted", () => {
    fc.assert(
      fc.property(fc.subarray([...layers]), fc.constantFrom(...layers), writes, (deleted, made, list) => {
        let doom = sampleDeck()
        if (deleted.length > 0)
          doom = land(
            doom,
            deleted.map((node) => ({ node, prop: "parent" as const, value: null })),
          )
        const result = edited(doom, [
          ...list,
          { node: made, prop: "type", value: "frame" },
          { node: made, prop: "parent", value: place(ids.slide) },
        ])
        expect(result).toMatchObject({ refused: expect.any(String) })
        if (isRefusal(result) && result.refused === "shape") expect(result).toMatchObject({ node: made })
        expect(isRefusal(edited(doom, [{ node: made, prop: "type", value: "frame" }]))).toBe(true)
      }),
    )
  })

  it("never moves a layer into a frame under a frame the same edit deleted before", () => {
    const inner = { [ids.card]: nodeId("t:41"), [ids.side]: nodeId("t:42") } as Record<
      string,
      ReturnType<typeof nodeId>
    >
    const nested = land(sampleDeck(), [
      ...create(inner[ids.card]!, "frame", ids.card),
      ...create(inner[ids.side]!, "frame", ids.side),
    ])
    fc.assert(
      fc.property(
        fc.constantFrom(ids.card, ids.side),
        fc.boolean(),
        fc.constantFrom(ids.title, ids.caption),
        writes,
        (frame, deep, layer, list) => {
          const deleting = [
            ...list.filter((write) => write.node !== frame),
            { node: frame, prop: "parent" as const, value: null },
          ]
          if (isRefusal(edited(nested, deleting))) return
          const into = deep ? inner[frame]! : frame
          const result = edited(nested, [...deleting, { node: layer, prop: "parent", value: place(into) }])
          expect(result).toMatchObject({ refused: "missing", node: layer })
        },
      ),
    )
  })
})

describe("the last slide", () => {
  const deckOf = (count: number) => {
    let doom = sampleDeck()
    for (let at = 1; at < count; at += 1)
      doom = land(
        doom,
        create(nodeId(`s:${String(at)}`), "slide", ids.row, {
          node: nodeId(`s:${String(at)}`),
          prop: "name",
          value: "More",
        }),
      )
    return doom
  }
  const slideWrite = (count: number): fc.Arbitrary<Write> => {
    const slides = [ids.slide, ...Array.from({ length: count - 1 }, (_, at) => nodeId(`s:${String(at + 1)}`))]
    return fc.oneof(
      fc.constantFrom(...slides).map((node): Write => ({ node, prop: "parent", value: null })),
      fc.boolean().map((hidden): Write => ({ node: ids.row, prop: "hidden", value: hidden })),
      fc.constant<Write>({ node: ids.row, prop: "parent", value: null }),
    )
  }

  it("never lands an edit that leaves no slide showing, and refuses it as last-slide", () => {
    fc.assert(
      fc.property(
        fc
          .integer({ min: 1, max: 3 })
          .chain((count) => fc.tuple(fc.constant(count), fc.array(slideWrite(count), { minLength: 1, maxLength: 4 }))),
        ([count, list]) => {
          const doom = deckOf(count)
          const result = edited(doom, list)
          if (isRefusal(result)) return
          expect(countsOf(result).slides).toBeGreaterThan(0)
        },
      ),
    )
    const doom = deckOf(1)
    expect(edited(doom, [{ node: ids.slide, prop: "parent", value: null }])).toMatchObject({ refused: "last-slide" })
  })
})

describe("angles", () => {
  const turn = fc.double({ min: -1e6, max: 1e6, noNaN: true })

  it("wraps any turn onto the circle at its stored step, keeps one already there, and keeps it a whole number of turns away", () => {
    fc.assert(
      fc.property(turn, (degrees) => {
        for (const [wrap, step] of [
          [wrapDegrees, 1],
          [wrapRotation, 0.1],
        ] as const) {
          const wrapped = wrap(degrees)
          expect(wrapped).toBeGreaterThanOrEqual(0)
          expect(wrapped).toBeLessThan(360)
          expect(wrap(wrapped)).toBe(wrapped)
          const turns = (Math.round(degrees / step) * step - wrapped) / 360
          expect(Math.abs(turns - Math.round(turns))).toBeLessThan(1e-6)
        }
      }),
    )
  })
})

describe("changing writes", () => {
  it("leaves out every write that sets a value the layer holds, and lands the same deck as the writes it was given", () => {
    fc.assert(
      fc.property(writes, writes, (first, list) => {
        const start = edited(sampleDeck(), first)
        if (isRefusal(start)) return
        const changing = changingWrites(start, list)
        expect(changingWrites(start, changing)).toEqual(changing)
        for (const write of changing) {
          if (
            propOf(start.nodes.get(write.node), "parent") === null ||
            list.some((each) => each.node === write.node && each.prop === "parent") ||
            list.filter((each) => each.node === write.node && each.prop === write.prop).length > 1
          )
            continue
          const now = propOf(start.nodes.get(write.node), write.prop as "name") ?? null
          expect(sameValue(now, write.value), `${write.node}/${write.prop}`).toBe(false)
        }
        const all = edited(start, list)
        const some = changing.length === 0 ? start : edited(start, changing)
        if (isRefusal(all) || isRefusal(some)) return
        expect(valuesOf(some).replaceAll(/"rev":\d+/g, "")).toBe(valuesOf(all).replaceAll(/"rev":\d+/g, ""))
      }),
      {
        examples: [
          [
            [{ node: ids.caption, prop: "opacity", value: 0.5 }],
            [
              { node: ids.caption, prop: "parent", value: null },
              { node: ids.caption, prop: "opacity", value: 0.5 },
              { node: ids.caption, prop: "parent", value: place(ids.side) },
            ],
          ],
        ],
      },
    )
  })
})

describe("redaction", () => {
  const printable = Array.from({ length: 95 }, (_, at) => String.fromCharCode(32 + at))
  const advances = Object.fromEntries(printable.map((char) => [char, estimateAdvance(char)]))
  const options = {
    keepImages: false,
    measure: measureWith({ Inter: { ascent: 0.9, descent: 0.2, advances } }),
    rules,
    once: "redact",
    author: { kind: "person" as const, id: "template" },
    vocabulary: testVocabulary,
    variables: new Set<string>(),
    fonts: { served: (family: string) => family === "Inter", fallback: { heading: "Inter", body: "Inter" } },
  }
  const secret = fc.oneof(
    fc.integer({ min: 1_000, max: 999_999 }).map((n) => n.toLocaleString("en-US")),
    fc.constantFrom("Halvorsen", "Quintara", "Brightwell"),
  )

  it("leaves no secret readable in any text, however its characters are split into runs", () => {
    fc.assert(
      fc.property(
        secret,
        fc.uniqueArray(fc.nat(12), { maxLength: 4 }),
        fc.nat(1000),
        fc.array(fc.constantFrom(0.05, 0.15, 0.45, 0.85), { maxLength: 6 }),
        (chars, cuts, seed, first) => {
          const ends = [...new Set([...cuts.filter((at) => at > 0 && at < chars.length), chars.length])].toSorted(
            (a, b) => a - b,
          )
          const split = doomFromTree({
            theme: plainTheme,
            slides: [
              {
                children: [
                  {
                    type: "shape" as const,
                    name: "Split",
                    props: {
                      box: spot(0, 0, 400, 80),
                      text: { ...words(chars), spans: ends.map((end, at) => ({ end, bold: at % 2 === 1 })) },
                    },
                  },
                ],
              },
            ],
          })
          const rest = seededDraw(seed)
          const replayed = [...first]
          const made = redactDeck(split.doom, noPlaceholders, { ...options, draw: () => replayed.shift() ?? rest() })
          for (const node of made.doom.nodes.values()) {
            if (!onDeck(made.doom.nodes, node.id)) continue
            const text = propOf(node, "text")?.chars ?? ""
            expect(text.toLowerCase()).not.toContain(chars.toLowerCase())
          }
        },
      ),
      { numRuns: 100 },
    )
  })
})
