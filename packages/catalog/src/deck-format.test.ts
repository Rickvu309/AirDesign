import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import {
  clientFormat,
  deckFormat,
  doomRoutes,
  formatHeader,
  formatHeaders,
  guestRoutes,
  olderClient,
  presentRoutes,
  stampFormat,
  stampedFormat,
} from "./index.js"

const deck = "d1"
const fold = {
  rev: 1,
  nodes: { "t:1": { id: "t:1", rev: 1, type: "deck", name: "Deck" } },
  revs: { "t:1": { type: 1, name: 1 } },
  onces: { first: 1 },
  runs: {},
}
const newer = { ok: false, refusal: "newer" }

it("refuses every deck answer that newer code stamped, before it reads the deck or its edits", () => {
  const ahead = deckFormat + 1
  expect(doomRoutes.open.result({ ok: true, deck, rev: 1, fold, format: ahead })).toEqual(newer)
  expect(doomRoutes.open.result({ ok: true, deck, rev: 1, fold: { unknown: true }, format: ahead })).toEqual(newer)
  expect(doomRoutes.create.result({ ok: true, deck, rev: 1, fold, format: ahead })).toEqual(newer)
  expect(doomRoutes.since.result({ ok: true, deck, rev: 2, edits: [{ odd: 1 }], format: ahead })).toEqual(newer)
  expect(doomRoutes.edit.result({ ok: true, deck, rev: 2, format: ahead })).toEqual(newer)
  expect(doomRoutes.run.result({ ok: true, deck, rev: 2, edits: [], replaced: [], format: ahead })).toEqual(newer)
  expect(doomRoutes.edit.result({ ok: false, refusal: "server", format: ahead })).toEqual(newer)
  expect(presentRoutes.fold.result({ ok: true, name: "D", rev: 1, fold, format: ahead })).toEqual(newer)
  expect(
    guestRoutes.fold.result({ ok: true, name: "D", rev: 1, fold, owner: null, role: "can-view", format: ahead }),
  ).toEqual(newer)
})

it("reads an answer stamped with this code's format, an older one, or none", () => {
  for (const format of [deckFormat, deckFormat - 1, undefined]) {
    const opened = doomRoutes.open.result({ ok: true, deck, rev: 1, fold, ...(format === undefined ? {} : { format }) })
    expect(opened.ok).toBe(true)
    expect(doomRoutes.edit.result({ ok: true, deck, rev: 2, format })).toEqual({ ok: true, deck, rev: 2 })
  }
})

it("stamps an answer with the format the server serves, which this code already reads", () => {
  expect(stampedFormat).toBeLessThanOrEqual(deckFormat)
  expect(stampFormat({ ok: true, deck, rev: 2 })).toEqual({ ok: true, deck, rev: 2, format: stampedFormat })
  expect(doomRoutes.edit.result(stampFormat({ ok: true, deck, rev: 2 }))).toEqual({ ok: true, deck, rev: 2 })
})

it("stamps above format 3, so a tab on code that reads only 3 refuses the answer and reloads, and a tab that reads the stamp does not", () => {
  const stamped = stampFormat({ ok: true, deck, rev: 2 })
  expect(stamped.format).toBeGreaterThan(3)
  expect(stamped.format).toBeLessThanOrEqual(deckFormat)
  expect(doomRoutes.edit.result(stamped)).toEqual({ ok: true, deck, rev: 2 })
})

it("stamps above format 4, so a tab on code that reads marks without writing them refuses the answer and reloads, and a tab that writes them does not", () => {
  const stamped = stampFormat({ ok: true, deck, rev: 2 })
  expect(stamped.format).toBeGreaterThan(4)
  expect(stamped.format).toBeLessThanOrEqual(deckFormat)
  expect(doomRoutes.edit.result(stamped)).toEqual({ ok: true, deck, rev: 2 })
})

it("stamps above format 5, so a tab on code that cannot read an opacity mark refuses the answer and reloads, and a tab that reads it does not", () => {
  const stamped = stampFormat({ ok: true, deck, rev: 2 })
  expect(stamped.format).toBeGreaterThan(5)
  expect(stamped.format).toBeLessThanOrEqual(deckFormat)
  expect(doomRoutes.edit.result(stamped)).toEqual({ ok: true, deck, rev: 2 })
})

it("stamps above format 7, so a tab on code that cannot read a file's product refuses the answer and reloads, and a tab that reads it does not", () => {
  const stamped = stampFormat({ ok: true, deck, rev: 2 })
  expect(stamped.format).toBeGreaterThan(7)
  expect(stamped.format).toBeLessThanOrEqual(deckFormat)
  expect(doomRoutes.edit.result(stamped)).toEqual({ ok: true, deck, rev: 2 })
})

it("names this code's format in one header, and reads a caller's number or none", () => {
  expect(formatHeaders).toEqual({ [formatHeader]: String(deckFormat) })
  expect(clientFormat(String(deckFormat))).toBe(deckFormat)
  expect(clientFormat("0")).toBe(0)
  expect(clientFormat(deckFormat)).toBe(deckFormat)
  for (const odd of [undefined, null, "", "one", "1.5", "-1", "1e3", ["1", "1"], 1.5, -1, Number.NaN])
    expect(clientFormat(odd)).toBe("none")
})

it("calls a caller older when it sent no number or a lower one", () => {
  expect(olderClient("none")).toBe(true)
  expect(olderClient(deckFormat - 1)).toBe(true)
  expect(olderClient(deckFormat)).toBe(false)
  expect(olderClient(deckFormat + 1)).toBe(false)
})

const shapes: Readonly<Record<number, string>> = {
  1: "c3234531ed8b1e3b",
  2: "fa72587b47d2545f",
  3: "d0004b2feca3b485",
  4: "f0dec40b40104412",
  5: "f0dec40b40104412",
  6: "059ccd1a4c97f855",
  7: "fb258bdd83d2159b",
  8: "bbb2a7f4f4633d6c",
  9: "29e8a6f8d7f78590",
}

function canonical(shape: unknown): unknown {
  if (Array.isArray(shape))
    return shape.map(canonical).sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)))
  if (typeof shape !== "object" || shape === null) return shape
  return Object.fromEntries(
    Object.keys(shape)
      .sort()
      .map((key) => [key, canonical((shape as Record<string, unknown>)[key])]),
  )
}

function fingerprint(shape: unknown): string {
  let hash = 0xcbf29ce484222325n
  for (const char of JSON.stringify(canonical(shape))) {
    hash ^= BigInt(char.codePointAt(0)!)
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn
  }
  return hash.toString(16).padStart(16, "0")
}

it("moves to a new format whenever what a deck can store changes, since older tabs refuse a deck that holds it", () => {
  expect(Object.keys(shapes).map(Number)).toEqual(Array.from({ length: deckFormat }, (_, at) => at + 1))
  const derived = fingerprint(doom.storedShape())
  expect(
    derived,
    [
      `What a deck can store changed: Doom's layer kinds, props or the shape of a value now read as ${derived}.`,
      `deckFormat is still ${String(deckFormat)}, which stores ${String(shapes[deckFormat])}, and a tab on older code refuses a deck that holds something it cannot read.`,
      "First run `pnpm older-clients` and its query: tabs from before the format stamp cannot reload themselves, so wait until it shows no rows.",
      `Then raise deckFormat in packages/catalog/src/deck-format.ts to ${String(deckFormat + 1)} and add ${String(deckFormat + 1)}: "${derived}" to the shapes here. Never edit an existing entry.`,
    ].join("\n"),
  ).toBe(shapes[deckFormat])
})

it("reads a change anywhere in what a deck stores, and not a change of order", () => {
  const base = { props: { fills: { list: { variant: "kind", of: { solid: {} } } } }, layers: { slide: ["a", "b"] } }
  const kinds = { ...base, props: { fills: { list: { variant: "kind", of: { solid: {}, pattern: {} } } } } }
  expect(fingerprint(kinds)).not.toBe(fingerprint(base))
  expect(fingerprint({ layers: { slide: ["b", "a"] }, props: base.props })).toBe(fingerprint(base))
})
