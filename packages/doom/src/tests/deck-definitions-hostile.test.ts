import { describe, expect, it } from "vitest"
import { type DeckDefinitions, deckParts, definitionLimits, expand, propOf, readFold } from "../index.js"
import { foldToJson, props } from "../model/index.js"
import { ids, sampleDeck } from "../testing/sample-deck.js"

type Entry = Readonly<Record<string, unknown>>

const part = (name: string, root: unknown, props: unknown = {}): Entry => ({
  definition: name,
  kind: "part",
  v: 1,
  props,
  root,
})

function stored(entries: Readonly<Record<string, Entry>>): DeckDefinitions {
  const fold = JSON.parse(JSON.stringify(foldToJson(sampleDeck()))) as { nodes: Record<string, Entry> }
  fold.nodes[ids.deck] = { ...fold.nodes[ids.deck], definitions: entries }
  const read = readFold(JSON.parse(JSON.stringify(fold)))
  if (read === undefined) throw new Error("the deck did not open")
  return propOf(read.nodes.get(ids.deck), "definitions")!
}

export function fanOut(count: number, depth: number): Record<string, Entry> {
  return Object.fromEntries(
    Array.from({ length: depth + 1 }, (_, level) => [
      `deck/d${String(level)}@1`,
      part(`deck/d${String(level)}`, {
        type: "frame",
        name: "Level",
        children:
          level === depth
            ? []
            : Array.from({ length: count }, (_, at) => ({
                type: "frame",
                name: `F${String(at)}`,
                children: [{ $part: `deck/d${String(level + 1)}@1` }],
              })),
      }),
    ]),
  )
}

export function chain(length: number): Record<string, Entry> {
  return Object.fromEntries(
    Array.from({ length }, (_, at) => [
      `deck/c${String(at)}@1`,
      part(
        `deck/c${String(at)}`,
        at === length - 1 ? { type: "frame", name: "End" } : { $part: `deck/c${String(at + 1)}@1` },
      ),
    ]),
  )
}

describe("hostile definitions a deck carries", () => {
  it("reads a fan of parts within the deck once each, however it fans", () => {
    const { parts, definition } = deckParts(stored(fanOut(60, 12)))
    expect(definition("deck/d0@1")).toMatchObject({ definition: "deck/d0" })
    const drawn = expand(parts("deck/d0@1") as never, {}, parts)
    expect(drawn).toMatchObject({ refused: "definition", expect: { code: "size", most: 5_000 } })
  })

  it("refuses a chain longer than the expander allows, from any entry it starts, without throwing", () => {
    const { definition } = deckParts(stored(chain(definitionLimits.count)))
    expect(definition("deck/c0@1")).toMatchObject({ refused: "definition" })
    expect(definition("deck/c40@1")).toMatchObject({ definition: "deck/c40" })
  })

  it("refuses a loop, keys that reach the prototype and a definition that is not one, and opens the deck", () => {
    const entries = {
      "deck/a@1": part("deck/a", { type: "frame", name: "A", children: [{ $part: "deck/b@1" }] }),
      "deck/b@1": part("deck/b", { type: "frame", name: "B", children: [{ $part: "deck/a@1" }] }),
      "deck/p@1": JSON.parse(
        `{"definition":"deck/p","kind":"part","v":1,"props":{},"root":{"type":"frame","name":"P","props":{"__proto__":{"x":1}}}}`,
      ) as Entry,
      "deck/q@1": { definition: "deck/q", v: 1 },
      "deck/r@1": part("deck/r", { type: "frame", name: "R", props: { box: { $slot: "nothing" } } }),
    }
    const { parts, definition } = deckParts(stored(entries))
    for (const entry of Object.keys(entries)) {
      expect(parts(entry)).toBeUndefined()
      expect(definition(entry)).toMatchObject({ refused: "definition" })
    }
    expect(({} as Record<string, unknown>).x).toBeUndefined()
  })

  it("refuses an expansion past the bytes a request may carry, inside the caps a deck holds", () => {
    const text = { chars: "x".repeat(7_900), spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" }
    const many = Array.from({ length: 140 }, (_, at) => `item ${String(at)}`)
    const row = { type: "shape", name: { $format: "Row {n}" }, props: { text } }
    const entries = {
      "deck/big@1": part(
        "deck/big",
        { type: "frame", name: "Rows", children: [{ $repeat: "rows", key: ".", node: row }] },
        { rows: { type: "list", of: { type: "text", default: "" }, default: many, most: 140 } },
      ),
    }
    const { parts } = deckParts(stored(entries))
    expect(expand(parts("deck/big@1") as never, {}, parts)).toMatchObject({
      refused: "definition",
      expect: { code: "bytes", most: 1_000_000 },
    })
  })

  it("names the entry a stored map breaks on, and opens and refuses the same decks as before", () => {
    const entry = (at: number, pad = 0) =>
      [`deck/e${String(at)}@1`, part(`deck/e${String(at)}`, { type: "frame", name: "x".repeat(pad) || "E" })] as const
    const big = (at: number) => {
      const [key, value] = entry(at)
      return [key, { ...value, block: { note: "x".repeat(65_000) } }] as const
    }
    for (const [map, field, refused] of [
      [Object.fromEntries(Array.from({ length: 65 }, (_, at) => entry(at))), "deck/e64@1", "limit"],
      [Object.fromEntries(Array.from({ length: 8 }, (_, at) => big(at))), "deck/e7@1", "limit"],
      [
        Object.fromEntries([entry(0), [entry(1)[0], { ...entry(1)[1], block: { note: "x".repeat(70_000) } }]]),
        "deck/e1@1",
        "limit",
      ],
      [{ ...Object.fromEntries([entry(0)]), "deck/Card@1": entry(1)[1] }, "deck/Card@1", "shape"],
    ] as const) {
      expect(props.definitions.read(map)).toEqual({ refused, field })
      const fold = JSON.parse(JSON.stringify(foldToJson(sampleDeck()))) as { nodes: Record<string, Entry> }
      fold.nodes[ids.deck] = { ...fold.nodes[ids.deck], definitions: map }
      expect(readFold(fold)).toBeUndefined()
    }
  })
})
