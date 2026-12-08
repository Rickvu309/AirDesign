import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"
import type { Intent } from "../intents/index.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { ids } from "../testing/sample-deck.js"
import {
  type Doom,
  type GeometryIn,
  type KindRecord,
  type Node,
  type ShapeIn,
  type TableKind,
  holdsText,
  kindOf,
  kinds,
  matching,
  object,
  propOf,
  readGeometry,
} from "../model/index.js"
import { invert } from "../history/index.js"
import { compileIntent } from "../intents/index.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { step } from "../testing/invert-edit.js"

const slide = ids.slide

describe("the kind table", () => {
  const samples: {
    readonly [K in TableKind]: {
      readonly insert: Partial<Record<(typeof kinds)[K]["fields"][number], unknown>>
      readonly made: ShapeIn<typeof kinds, K>
      readonly update: Partial<Record<(typeof kinds)[K]["fields"][number], unknown>>
      readonly changed: ShapeIn<typeof kinds, K>
    }
  } = {
    icon: {
      insert: { icon: "aws/lambda" },
      made: { name: "aws/lambda" },
      update: { icon: "star" },
      changed: { name: "lucide/star" },
    },
  }

  it("inserts, updates and reads every kind in the table through its own record and its own fields", () => {
    const tableKinds = Object.keys(kinds) as TableKind[]
    expect(tableKinds.length).toBeGreaterThan(0)
    for (const kind of tableKinds) {
      const sample = samples[kind]
      const fields: readonly string[] = kinds[kind].fields
      expect(Object.keys({ ...sample.insert, ...sample.update }).filter((field) => !fields.includes(field))).toEqual([])
      const insert = { op: "insert", kind, parent: slide, ...sample.insert, box: { x: 0, y: 0, w: 96, h: 96 } }
      const made = lastChild(build(agentDeck(), insert as Intent), slide)
      expect(propOf(made, "geometry")).toEqual({ kind, ...sample.made })
      expect(readGeometry({ kind, ...sample.made })).toEqual({ kind, ...sample.made })
      expect(kindOf(made)).toBe(kind)
      const placed = build(agentDeck(), insert as Intent)
      expect(holdsText(placed, made.id)).toBe(false)
      const update = { op: "update", target: made.id, ...sample.update } as Intent
      const changed = step(placed, compiled(placed, update))
      const node = changed.after.nodes.get(made.id)!
      expect(propOf(node, "geometry")).toEqual({ kind, ...sample.changed })
      const undone = step(changed.after, invert(changed.before, changed.after, changed.edit))
      expect(propOf(undone.after.nodes.get(made.id)!, "geometry")).toEqual({ kind, ...sample.made })
    }
  })

  it("strokes a swapped line icon with the accent", () => {
    const insert = { op: "insert", kind: "icon", parent: slide, icon: "aws/lambda" } as Intent
    const placed = build(agentDeck(), insert)
    const made = lastChild(placed, slide)
    const changed = step(placed, compiled(placed, { op: "update", target: made.id, icon: "star" } as Intent))
    expect(propOf(changed.after.nodes.get(made.id)!, "strokes")).toEqual([{ kind: "solid", color: { var: "accent1" } }])
  })

  it("writes nothing for an insert whose kind no path and no record owns, as before the table", () => {
    for (const kind of ["__proto__", "constructor", "toString", "hasOwnProperty", "", "model3d"]) {
      const intent = { op: "insert", kind, parent: slide } as unknown as Intent
      expect(compileIntent(agentDeck(), intent, minter(), placement, starts)).toEqual([])
    }
  })

  it("refuses an unnamed icon before it reads the deck's defaults", () => {
    const deck = agentDeck()
    const { theme: _theme, ...bare } = deck.nodes.get(ids.deck) as Node & { readonly theme?: unknown }
    const themeless: Doom = { ...deck, nodes: new Map(deck.nodes).set(ids.deck, bare as Node) }
    const unnamed = { op: "insert", kind: "icon", parent: slide } as Intent
    expect(compileIntent(themeless, unnamed, minter(), placement, starts)).toMatchObject({
      refused: "shape",
      field: "icon",
      fault: "missing",
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const iconAt = { op: "insert", kind: "icon", parent: slide, icon: "aws/lambda" } as Intent

  it("refuses a record whose insert places a look field its kind does not take", () => {
    vi.spyOn(kinds.icon, "insert").mockImplementation((kit) => ({
      look: { ...kit.look, fill: "accent1", radius: 4 },
      box: kit.box(kit.area(), 24),
      geometry: { name: "aws/lambda" },
    }))
    expect(compileIntent(agentDeck(), iconAt, minter(), placement, starts)).toMatchObject({
      refused: "shape",
      field: "fill",
      fault: "unknown",
    })
  })

  it("refuses a record whose insert places another kind", () => {
    vi.spyOn(kinds.icon, "insert").mockImplementation((kit) => ({
      look: kit.look,
      box: kit.box(kit.area(), 24),
      geometry: { kind: "rect", name: "aws/lambda" } as unknown as { readonly name: string },
    }))
    expect(compileIntent(agentDeck(), iconAt, minter(), placement, starts)).toMatchObject({
      refused: "shape",
      field: "kind",
      fault: "form",
    })
  })

  it("refuses a record whose update turns a layer into another kind", () => {
    const placed = build(agentDeck(), iconAt)
    const made = lastChild(placed, slide)
    vi.spyOn(kinds.icon, "update").mockImplementation(() => ({
      geometry: { kind: "rect" } as unknown as { readonly name: string },
    }))
    const update = { op: "update", target: made.id, icon: "star" } as Intent
    expect(compileIntent(placed, update, minter(), placement, starts)).toMatchObject({
      refused: "shape",
      node: made.id,
      field: "kind",
      fault: "form",
    })
  })

  it("hands a record's update the geometry without its kind, so returning it keeps the layer as it was", () => {
    const placed = build(agentDeck(), iconAt)
    const made = lastChild(placed, slide)
    const given: unknown[] = []
    vi.spyOn(kinds.icon, "update").mockImplementation((geometry) => {
      given.push(geometry)
      return { geometry }
    })
    const changed = step(placed, compiled(placed, { op: "update", target: made.id, icon: "star" } as Intent))
    expect(given.length).toBeGreaterThan(0)
    for (const geometry of given) expect(geometry).toEqual({ name: "aws/lambda" })
    expect(propOf(changed.after.nodes.get(made.id)!, "geometry")).toEqual({ kind: "icon", name: "aws/lambda" })
  })

  it("types a second kind whose geometry is not icon's", () => {
    type Badge = { readonly label: string; readonly size: string }
    const badge = {
      geometry: object({ label: matching(/^.+$/, 40), size: matching(/^[a-z]+$/, 8) }),
      fields: ["text"] as const,
      ownArt: false,
      insert: (kit) => ({ look: kit.look, box: kit.box(kit.area(), 24), geometry: { label: "new", size: "s" } }),
      update: (geometry) => ({ geometry }),
    } satisfies KindRecord<Badge>
    const table = { ...kinds, badge }
    expectTypeOf<ShapeIn<typeof table, "badge">>().toEqualTypeOf<Badge>()
    expectTypeOf<ShapeIn<typeof table, "icon" | "badge">>().toEqualTypeOf<{ readonly name: string } | Badge>()
    expectTypeOf<GeometryIn<typeof table>>().toEqualTypeOf<
      ({ readonly kind: "icon" } & { readonly name: string }) | ({ readonly kind: "badge" } & Badge)
    >()
    expect(badge.geometry({ label: "Beta", size: "s" })).toEqual({ label: "Beta", size: "s" })
  })
})
