import * as doom from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"
import { hitChain } from "@/editing/hit-test"
import { grow, paint, spot } from "./testing/doom-fixtures"
import {
  allIn,
  kept,
  marqueeSelection,
  noSelection,
  picked,
  rectBetween,
  steppedIn,
  steppedOut,
} from "./deck-session/index"

const tree = [
  { type: "shape", name: "plain", props: { box: spot(40, 40, 100, 100), fills: paint } },
  {
    type: "frame",
    name: "group",
    props: { box: spot(400, 200, 500, 300) },
    children: [
      { type: "shape", name: "left", props: { box: spot(0, 0, 200, 300), fills: paint } },
      { type: "shape", name: "right", props: { box: spot(300, 0, 200, 300), fills: paint } },
    ],
  },
  {
    type: "frame",
    name: "card",
    props: { box: spot(1000, 200, 400, 300), fills: paint },
    children: [{ type: "shape", name: "inside", props: { box: spot(50, 50, 100, 100), fills: paint } }],
  },
  { type: "shape", name: "hollow", props: { box: spot(1500, 900, 100, 100) } },
] as const

describe("what a click reaches", () => {
  const { geometry, ids } = grow(tree)
  const at = (x: number, y: number) => hitChain(geometry.roots, { x, y }, 4)

  it("reaches a painted shape and nothing where there is no paint", () => {
    expect(at(60, 60)?.map((each) => each.id)).toEqual([ids.plain])
    expect(at(1550, 950)).toBeNull()
    expect(at(10, 10)).toBeNull()
  })

  it("passes through an unpainted group and lands on the layer inside it, with the group above it in the chain", () => {
    expect(at(450, 250)?.map((each) => each.id)).toEqual([ids.group, ids.left])
    expect(at(650, 250)).toBeNull()
  })

  it("reaches a painted frame's own body as well as the layer inside it", () => {
    expect(at(1300, 400)?.map((each) => each.id)).toEqual([ids.card])
    expect(at(1100, 300)?.map((each) => each.id)).toEqual([ids.card, ids.inside])
  })

  it("hits an ellipse only inside its curve", () => {
    const round = grow([
      { type: "shape", name: "dot", props: { box: spot(0, 0, 100, 100), fills: paint, geometry: { kind: "ellipse" } } },
    ])
    expect(hitChain(round.geometry.roots, { x: 50, y: 50 }, 4)).not.toBeNull()
    expect(hitChain(round.geometry.roots, { x: 5, y: 5 }, 4)).toBeNull()
  })

  it("hits a triangle only inside its outline, not in its box's empty corners", () => {
    const peak = grow([
      {
        type: "shape",
        name: "peak",
        props: { box: spot(0, 0, 200, 100), fills: paint, geometry: { kind: "preset", name: "triangle" } },
      },
    ])
    expect(hitChain(peak.geometry.roots, { x: 100, y: 80 }, 4)).not.toBeNull()
    expect(hitChain(peak.geometry.roots, { x: 10, y: 10 }, 4)).toBeNull()
  })

  it("hits a rotated shape where it is, not where its unrotated box was", () => {
    const turned = grow([{ type: "shape", name: "bar", props: { box: spot(100, 100, 200, 20, 90), fills: paint } }])
    expect(hitChain(turned.geometry.roots, { x: 200, y: 50 }, 4)).not.toBeNull()
    expect(hitChain(turned.geometry.roots, { x: 150, y: 110 }, 4)).toBeNull()
  })

  it("skips a layer the caller refuses, as it does for a locked one", () => {
    expect(hitChain(geometry.roots, { x: 60, y: 60 }, 4, (id) => id === ids.plain)).toBeNull()
  })

  it("reaches the nearest point of a thin line within the reach", () => {
    const lined = grow([
      {
        type: "shape",
        name: "line",
        props: {
          strokes: paint,
          stroke: { weight: 2, align: "center", dash: "solid" },
          geometry: {
            kind: "line",
            start: { x: 0, y: 0 },
            end: { x: 400, y: 0 },
            route: "straight",
            arrows: ["none", "none"],
          },
        },
      },
    ])
    expect(hitChain(lined.geometry.roots, { x: 200, y: 3 }, 4)).not.toBeNull()
    expect(hitChain(lined.geometry.roots, { x: 200, y: 30 }, 4)).toBeNull()
  })

  it("selects a line from anywhere on its label", () => {
    const labelled = grow([
      {
        type: "shape",
        name: "line",
        props: {
          strokes: paint,
          stroke: { weight: 2, align: "center", dash: "solid" },
          text: { ...doom.textFromMarkdown("Sends orders over HTTPS", "body"), resize: "widthAndHeight" },
          geometry: {
            kind: "line",
            start: { x: 0, y: 100 },
            end: { x: 800, y: 100 },
            route: "straight",
            arrows: ["none", "none"],
          },
        },
      },
    ])
    expect(hitChain(labelled.geometry.roots, { x: 400, y: 118 }, 4)?.map((each) => each.id)).toEqual([
      labelled.ids.line,
    ])
    expect(hitChain(labelled.geometry.roots, { x: 400, y: 160 }, 4)).toBeNull()
  })

  it("checks the painted stroke within the padded path bounds and skips it beyond them", () => {
    const trace = grow([
      {
        type: "shape",
        name: "trace",
        props: {
          box: spot(0, 0, 100, 100),
          geometry: { kind: "path", d: "M0 0L1 0" },
          strokes: paint,
          stroke: { weight: 4, align: "center", dash: "dash" },
        },
      },
    ])
    const isPointInStroke = vi.fn((_path: unknown, _x: number, y: number) => y < 0)
    const context = { resetTransform: () => {}, setLineDash: vi.fn(), isPointInStroke }
    vi.stubGlobal("Path2D", class {})
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) })
    try {
      expect(hitChain(trace.geometry.roots, { x: 12, y: -5 }, 4)).toBeNull()
      expect(isPointInStroke).not.toHaveBeenCalled()
      expect(hitChain(trace.geometry.roots, { x: 12, y: -3 }, 4)?.map(({ id }) => id)).toEqual([trace.ids.trace])
      expect(hitChain(trace.geometry.roots, { x: 50, y: 50 }, 4)).toBeNull()
      expect(context.setLineDash).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("reaches an elbow of no length at the seam of two touching shapes", () => {
    const seam = grow([
      { type: "shape", name: "a", props: { box: spot(100, 100, 100, 100), fills: paint } },
      { type: "shape", name: "b", props: { box: spot(200, 100, 100, 100), fills: paint } },
      {
        type: "shape",
        name: "line",
        props: (ids: Record<string, string>) =>
          ({
            strokes: paint,
            stroke: { weight: 2, align: "center", dash: "solid" },
            geometry: {
              kind: "line",
              start: { node: ids.a, site: "r" },
              end: { node: ids.b, site: "l" },
              route: "elbow",
              arrows: ["none", "arrow"],
            },
          }) as never,
      },
    ])
    expect(hitChain(seam.geometry.roots, { x: 201, y: 152 }, 4)?.map((each) => each.id)).toEqual([seam.ids.line])
  })
})

describe("selecting", () => {
  const { geometry, layer } = grow(tree)
  const chainAt = (x: number, y: number) => hitChain(geometry.roots, { x, y }, 4)!

  it("selects the whole group on a first click and the layer inside after stepping in", () => {
    const first = picked(chainAt(450, 250), noSelection, { shift: false, deep: false })
    expect(first).toEqual({ ids: [layer("group")], inside: null })
    const stepped = steppedIn(chainAt(450, 250), first)
    expect(stepped).toEqual({ ids: [layer("left")], inside: layer("group") })
  })

  it("selects a sibling directly once inside a group", () => {
    const sibling = picked(
      chainAt(850, 250),
      { ids: [layer("left")], inside: layer("group") },
      { shift: false, deep: false },
    )
    expect(sibling).toEqual({ ids: [layer("right")], inside: layer("group") })
  })

  it("deep select picks the layer inside at once and remembers its group", () => {
    expect(picked(chainAt(450, 250), noSelection, { shift: false, deep: true })).toEqual({
      ids: [layer("left")],
      inside: layer("group"),
    })
  })

  it("adds and removes with Shift", () => {
    const one = picked(chainAt(60, 60), noSelection, { shift: false, deep: false })
    const two = picked(chainAt(450, 250), one, { shift: true, deep: false })
    expect(two.ids).toEqual([layer("plain"), layer("group")])
    expect(picked(chainAt(60, 60), two, { shift: true, deep: false }).ids).toEqual([layer("group")])
  })

  it("steps out to the parent", () => {
    expect(steppedOut(geometry, { ids: [layer("left")], inside: layer("group") })).toEqual({
      ids: [layer("group")],
      inside: null,
    })
    expect(steppedOut(geometry, { ids: [layer("plain")], inside: null })).toEqual(noSelection)
  })

  it("does not step into a layer that has nothing inside it", () => {
    expect(steppedIn(chainAt(60, 60), { ids: [layer("plain")], inside: null })).toBeNull()
  })

  it("marquee takes every top-level layer it touches, and the leaves with deep", () => {
    const rect = rectBetween({ x: 0, y: 0 }, { x: 1100, y: 600 })
    const shallow = marqueeSelection(geometry, rect, { deep: false, locked: () => false })
    expect(shallow).toEqual([layer("plain"), layer("group"), layer("card")])
    const deep = marqueeSelection(geometry, rectBetween({ x: 0, y: 0 }, { x: 1100, y: 600 }), {
      deep: true,
      locked: () => false,
    })
    expect(deep).toEqual([layer("plain"), layer("left"), layer("right"), layer("inside")])
  })

  it("marquee leaves a locked layer out", () => {
    const rect = rectBetween({ x: 0, y: 0 }, { x: 200, y: 200 })
    expect(marqueeSelection(geometry, rect, { deep: false, locked: (id) => id === layer("plain") })).toEqual([])
  })

  it("marquee scopes to children of the stepped-in group instead of roots", () => {
    const rect = rectBetween({ x: 0, y: 0 }, { x: 1100, y: 600 })
    expect(marqueeSelection(geometry, rect, { deep: false, locked: () => false, inside: layer("group") })).toEqual([
      layer("left"),
      layer("right"),
    ])
    const leftOnly = rectBetween({ x: 410, y: 210 }, { x: 550, y: 400 })
    expect(marqueeSelection(geometry, leftOnly, { deep: false, locked: () => false, inside: layer("group") })).toEqual([
      layer("left"),
    ])
  })

  it("marquee scopes cleanly inside nested groups", () => {
    const nested = grow([
      {
        type: "frame",
        name: "outer",
        props: { box: spot(100, 100, 600, 400) },
        children: [
          {
            type: "frame",
            name: "inner",
            props: { box: spot(50, 50, 400, 300) },
            children: [
              { type: "shape", name: "first", props: { box: spot(0, 0, 150, 150), fills: paint } },
              { type: "shape", name: "second", props: { box: spot(200, 0, 150, 150), fills: paint } },
            ],
          },
        ],
      },
    ])
    const rect = rectBetween({ x: 0, y: 0 }, { x: 900, y: 600 })
    expect(
      marqueeSelection(nested.geometry, rect, { deep: false, locked: () => false, inside: nested.layer("outer") }),
    ).toEqual([nested.layer("inner")])
    expect(
      marqueeSelection(nested.geometry, rect, { deep: false, locked: () => false, inside: nested.layer("inner") }),
    ).toEqual([nested.layer("first"), nested.layer("second")])
    expect(
      marqueeSelection(nested.geometry, rect, { deep: true, locked: () => false, inside: nested.layer("outer") }),
    ).toEqual([nested.layer("first"), nested.layer("second")])
  })

  it("selects a connector when the click or marquee reaches only its crow's foot", () => {
    const connector = grow([
      {
        type: "shape",
        name: "relationship",
        props: {
          strokes: paint,
          stroke: { weight: 10, align: "center", dash: "solid" },
          geometry: {
            kind: "line",
            start: { x: 0, y: 100 },
            end: { x: 400, y: 100 },
            route: "straight",
            arrows: ["none", "one-or-many"],
          },
        },
      },
    ])
    expect(hitChain(connector.geometry.roots, { x: 395, y: 130 }, 4)?.map(({ id }) => id)).toEqual([
      connector.ids.relationship,
    ])
    const rect = rectBetween({ x: 390, y: 128 }, { x: 399, y: 136 })
    expect(marqueeSelection(connector.geometry, rect, { deep: false, locked: () => false })).toEqual([
      connector.ids.relationship,
    ])
  })

  it("drops ids that are no longer on the slide", () => {
    const { geometry: smaller } = grow([tree[0]])
    expect(kept({ ids: [layer("right")], inside: layer("group") }, smaller)).toEqual({ ids: [], inside: null })
    expect(kept({ ids: [layer("plain"), layer("right")], inside: layer("group") }, smaller)).toEqual({
      ids: [layer("plain")],
      inside: null,
    })
    expect(kept({ ids: [layer("plain")], inside: null }, geometry)).toEqual({ ids: [layer("plain")], inside: null })
  })

  it("selects every layer beside the selection", () => {
    expect(allIn(geometry, { ids: [layer("left")], inside: layer("group") }, () => false).ids).toEqual([
      layer("left"),
      layer("right"),
    ])
    expect(allIn(geometry, noSelection, () => false).ids).toEqual([
      layer("plain"),
      layer("group"),
      layer("card"),
      layer("hollow"),
    ])
    expect(allIn(geometry, noSelection, (id) => id === layer("card")).ids).toEqual([
      layer("plain"),
      layer("group"),
      layer("hollow"),
    ])
  })
})
