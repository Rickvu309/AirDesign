import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { deckFormat, doomRoutes, guestRoutes, presentRoutes, stampFormat } from "./index.js"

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

it("stamps an answer with this code's format", () => {
  expect(stampFormat({ ok: true, deck, rev: 2 })).toEqual({ ok: true, deck, rev: 2, format: deckFormat })
  expect(doomRoutes.edit.result(stampFormat({ ok: true, deck, rev: 2 }))).toEqual({ ok: true, deck, rev: 2 })
})

it("moves to a new format whenever Doom stores a new field, since older tabs refuse a deck that holds one", () => {
  expect({ format: deckFormat, fields: Object.keys(doom.props).sort() }).toEqual({
    format: 1,
    fields: [
      "absolute",
      "bound",
      "box",
      "cell",
      "clip",
      "effects",
      "fills",
      "geometry",
      "graph",
      "hidden",
      "language",
      "layout",
      "link",
      "locked",
      "mask",
      "name",
      "nameFollows",
      "notes",
      "opacity",
      "origin",
      "parent",
      "plot",
      "radius",
      "role",
      "size",
      "sizing",
      "skipped",
      "stroke",
      "strokes",
      "text",
      "theme",
      "transition",
      "type",
    ],
  })
})
