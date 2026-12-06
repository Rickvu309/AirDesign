import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { type Emphasis, emphases } from "./block-props.js"
import type { Child, LayoutFrame } from "./block-tree.js"
import type { Kit } from "./parts/define-part.js"
import { kitFor } from "./parts/index.js"
import { drawnPart, type Look, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const fillOf = (stored: doom.Node) => doom.propOf(stored, "fills")?.[0]
const strokeOf = (stored: doom.Node) => ({
  paint: doom.propOf(stored, "strokes")?.[0],
  weight: doom.propOf(stored, "stroke")?.weight,
})
const numberOf = (look: Look, name: string) => Number(variablesOf(look.theme, look.format.size)[name])

const refusal = (name: string, props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part(name, props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

const boxed = (w: number, h: number) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })

const zoneLabel = (kit: Kit, name: string, text: string, place = {}) =>
  kit.part("label", { name, text, size: "minor", align: "center", fit: "hug" }, place)

type Spot = readonly [x: number, y: number]

function venn(
  kit: Kit,
  side: number,
  centres: readonly Spot[],
  zones: readonly (readonly [string, Spot])[],
  focus: Emphasis,
) {
  const w = Math.max(...centres.map(([x]) => x)) + side / 2
  const h = Math.max(...centres.map(([, y]) => y)) + side / 2
  const at = ([x, y]: Spot) => ({ plot: { x, y: h - y } })
  return {
    type: "frame",
    name: "Venn",
    props: {
      box: boxed(w, h),
      sizing: { w: "fixed", h: "fixed" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: 0, max: w },
        y: { kind: "linear", min: 0, max: h },
        padding: flat,
      },
    },
    children: [
      ...centres.map((centre, at_) =>
        kit.part("set", { name: `Set ${String(at_ + 1)}`, emphasis: at_ === 0 ? focus : "default" }, at(centre)),
      ),
      ...zones.map(([text, spot]) => zoneLabel(kit, `Zone: ${text}`, text, at(spot))),
    ],
  } satisfies LayoutFrame
}

describe("the set", () => {
  for (const look of looks)
    it(`draws a circle of the set size in every emphasis alone in ${look.label} with no problems`, () => {
      const side = numberOf(look, "part.set.size")
      expect(side).toBe(numberOf(look, "sizing.set"))
      for (const emphasis of emphases) {
        const drawn = drawnPart((kit) => kit.part("set", { name: "Group", emphasis }), look)
        expect(drawn.problems, emphasis).toEqual([])
        const { box, stored } = drawn.layer("Group")
        expect(box).toMatchObject({ w: side, h: side })
        expect(doom.propOf(stored, "radius")).toBeGreaterThanOrEqual(side / 2)
      }
    })

  it("tints the emphasised set stronger and rings it heavier, and greys the muted one", () => {
    const look = looks[0]!
    const drawn = (emphasis: Emphasis) =>
      drawnPart((kit) => kit.part("set", { name: "Group", emphasis }), look).layer("Group").stored
    const [plain, lit, quiet] = emphases.map(drawn)
    expect(fillOf(plain!)).toMatchObject({
      kind: "solid",
      color: { var: "accent1" },
      opacity: numberOf(look, "part.set.tint"),
    })
    expect(fillOf(lit!)).toMatchObject({
      color: { var: "accent1" },
      opacity: numberOf(look, "part.set.tint.emphasised"),
    })
    expect(fillOf(quiet!)).toMatchObject({ color: { var: "text2" }, opacity: numberOf(look, "part.set.tint.muted") })
    expect(fillOf(lit!)!.opacity).toBeGreaterThan(fillOf(plain!)!.opacity!)
    expect(strokeOf(plain!)).toMatchObject({
      paint: { color: { var: "accent1" } },
      weight: numberOf(look, "part.set.weight"),
    })
    expect(strokeOf(lit!)).toMatchObject({
      paint: { color: { var: "accent1" } },
      weight: numberOf(look, "part.set.weight.emphasised"),
    })
    expect(strokeOf(quiet!)).toMatchObject({
      paint: { color: { var: "text2" } },
      weight: numberOf(look, "part.set.weight"),
    })
    expect(strokeOf(lit!).weight).toBeGreaterThan(strokeOf(plain!).weight!)
  })

  it("holds a name top-centred inside, as a ring band does", () => {
    const drawn = drawnPart(
      (kit) =>
        kit.part(
          "set",
          { name: "Market" },
          {
            layout: { mode: "column", gap: 0, padding: { t: 40, r: 0, b: 0, l: 0 }, align: "top-center" },
            children: [zoneLabel(kit, "Market name", "Total market")],
          },
        ),
      looks[0]!,
    )
    expect(drawn.problems).toEqual([])
    const ring = drawn.layer("Market").box
    const name = drawn.layer("Market name").box
    expect(name.x + name.w / 2).toBeCloseTo(ring.x + ring.w / 2)
    expect(name.y).toBe(ring.y + 40)
  })

  for (const look of looks)
    it(`overlaps two sets at half a diameter apart with every zone named, readable in ${look.label}`, () => {
      const d = numberOf(look, "part.set.size")
      const gap = d / 2
      for (const focus of emphases) {
        const drawn = drawnPart(
          (kit) =>
            venn(
              kit,
              d,
              [
                [d / 2, d / 2],
                [d / 2 + gap, d / 2],
              ],
              [
                ["Only A", [d / 4, d / 2]],
                ["Both", [d / 2 + gap / 2, d / 2]],
                ["Only B", [d + gap / 2, d / 2]],
              ],
              focus,
            ),
          look,
        )
        expect(drawn.problems, focus).toEqual([])
        const [one, two] = [drawn.layer("Set 1").box, drawn.layer("Set 2").box]
        expect(two.x - one.x).toBeCloseTo(gap)
      }
    })

  for (const look of looks)
    it(`overlaps three sets in a triangle with all seven zones named, readable in ${look.label}`, () => {
      const d = numberOf(look, "part.set.size")
      const gap = d / 2
      const rise = (gap * Math.sqrt(3)) / 2
      const spot = (x: number, y: number): Spot => [x * d, y * d]
      for (const focus of emphases) {
        const drawn = drawnPart(
          (kit) =>
            venn(
              kit,
              d,
              [
                [d / 2 + gap / 2, d / 2],
                [d / 2, d / 2 + rise],
                [d / 2 + gap, d / 2 + rise],
              ],
              [
                ["Scope", spot(0.75, 0.38)],
                ["Cost", spot(0.26, 1.04)],
                ["Speed", spot(1.24, 1.04)],
                ["Lean", spot(0.75, 1.05)],
                ["Fit", spot(0.38, 0.54)],
                ["Fast", spot(1.12, 0.54)],
                ["Core", spot(0.75, 0.88)],
              ],
              focus,
            ),
          look,
        )
        expect(drawn.problems, focus).toEqual([])
      }
    })

  const rings = [
    ["Market", 1],
    ["Segment", 0.72],
    ["Niche", 0.5],
    ["Ours", 0.3],
  ] as const

  for (const look of looks)
    it(`nests four sets on one bottom edge with every ring named, the core the focus, readable in ${look.label}`, () => {
      const d = numberOf(look, "part.set.size")
      const nested = (kit: Kit, focus: Emphasis, at = 0): Child => {
        const [name, share] = rings[at]!
        const core = at === rings.length - 1
        return kit.part(
          "set",
          { name, emphasis: core ? focus : "default" },
          {
            box: boxed(d * share, d * share),
            layout: { mode: "column", gap: 16, padding: flat, align: core ? "center-center" : "bottom-center" },
            children: [zoneLabel(kit, `${name} name`, name), ...(core ? [] : [nested(kit, focus, at + 1)])],
          },
        )
      }
      for (const focus of emphases) {
        const drawn = drawnPart((kit) => nested(kit, focus), look)
        expect(drawn.problems, focus).toEqual([])
        const [outer, ...inner] = rings.map(([name]) => drawn.layer(name).box)
        for (const each of inner) {
          expect(each.y + each.h).toBeCloseTo(outer!.y + outer!.h)
          expect(each.x + each.w / 2).toBeCloseTo(outer!.x + outer!.w / 2)
        }
      }
    })
})

const steps = (kit: Kit, lane: string, names: readonly string[]): LayoutFrame => ({
  type: "frame",
  name: `${lane} steps`,
  props: {
    sizing: { w: "fill", h: "hug" },
    layout: { mode: "row", gap: 48, padding: flat, align: "center-left" },
  },
  children: names.map((text) => kit.part("node", { name: `${lane}: ${text}`, text, size: "small" })),
})

const lanes = (kit: Kit, owners: readonly (readonly [string, Emphasis, readonly Child[]])[]): LayoutFrame => ({
  type: "frame",
  name: "Lanes",
  props: {
    sizing: { w: "fill", h: "hug" },
    layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
  },
  children: owners.map(([owner, emphasis, content]) =>
    kit.part("swimlane", { name: owner, owner, emphasis }, { children: content }),
  ),
})

describe("the swimlane", () => {
  for (const look of looks)
    it(`draws a name band and its content in every emphasis alone in ${look.label} with no problems`, () => {
      const band = numberOf(look, "part.swimlane.band")
      const weight = numberOf(look, "part.swimlane.weight")
      for (const emphasis of emphases) {
        const drawn = drawnPart(
          (kit) =>
            kit.part(
              "swimlane",
              { name: "Lane", owner: "Finance team", emphasis },
              { children: [steps(kit, "Lane", ["Check the invoice", "Approve the payment", "Pay the supplier"])] },
            ),
          look,
        )
        expect(drawn.problems, emphasis).toEqual([])
        const lane = drawn.layer("Lane")
        const name = drawn.layer("Lane owner")
        const content = drawn.layer("Lane content").box
        expect(name.box).toMatchObject({ x: lane.box.x, y: lane.box.y, w: band })
        expect(name.box.y + name.box.h).toBeCloseTo(lane.box.y + lane.box.h - weight)
        expect(content).toMatchObject({ x: lane.box.x + band, w: lane.box.w - band })
        expect(strokeOf(lane.stored).weight).toBe(weight)
        expect(doom.propOf(lane.stored, "stroke")?.sides).toEqual({ b: weight })
      }
    })

  it("marks the focus lane with an accent band and greys a muted lane's name", () => {
    const look = looks[0]!
    const drawn = (emphasis: Emphasis) =>
      drawnPart(
        (kit) =>
          kit.part("swimlane", { name: "Lane", owner: "Finance team", emphasis }, { children: [kit.part("label")] }),
        look,
      ).layer("Lane owner").stored
    const inkOf = (stored: doom.Node) => doom.propOf(stored, "text")!.spans[0]!.color
    const [plain, lit, quiet] = emphases.map(drawn)
    expect(fillOf(plain!)).toMatchObject({ color: { var: "background2" } })
    expect(inkOf(plain!)).toEqual({ var: "text" })
    expect(fillOf(lit!)).toMatchObject({ color: { var: "accent1" } })
    expect(inkOf(lit!)).toEqual({ var: "background" })
    expect(fillOf(quiet!)).toMatchObject({ color: { var: "background2" } })
    expect(inkOf(quiet!)).toEqual({ var: "text2" })
  })

  for (const look of looks)
    it(`stacks three lanes of three steps, each band as tall as its lane, in ${look.label} with no problems`, () => {
      const weight = numberOf(look, "part.swimlane.weight")
      for (const focus of emphases) {
        const drawn = drawnPart(
          (kit) =>
            lanes(kit, [
              ["Customer", "default", [steps(kit, "Customer", ["Places the order", "Gets a receipt", "Signs for it"])]],
              ["Store team", focus, [steps(kit, "Store team", ["Packs the order", "Books a van", "Sends a receipt"])]],
              ["Finance", "muted", [steps(kit, "Finance", ["Checks payment", "Posts the sale", "Closes the month"])]],
            ]),
          look,
        )
        expect(drawn.problems, focus).toEqual([])
        const stacked = ["Customer", "Store team", "Finance"].map((owner) => drawn.layer(owner).box)
        for (const [at, lane] of stacked.entries()) {
          const name = drawn.layer(`${["Customer", "Store team", "Finance"][at]!} owner`).box
          expect(name.h).toBeCloseTo(lane.h - weight)
          if (at > 0) expect(lane.y).toBeCloseTo(stacked[at - 1]!.y + stacked[at - 1]!.h)
        }
      }
    })

  for (const look of looks)
    it(`wraps a long owner on whole words and grows a short lane to show it all, content centred, in ${look.label}`, () => {
      const drawn = drawnPart(
        (kit) =>
          lanes(kit, [["Procurement and contracts", "default", [kit.part("label", { name: "Short", text: "Signs" })]]]),
        look,
      )
      expect(drawn.problems).toEqual([])
      const lane = drawn.layer("Procurement and contracts").box
      const name = drawn.layer("Procurement and contracts owner")
      expect(name.resolved.text!.lines.length).toBeGreaterThan(1)
      const content = drawn.layer("Procurement and contracts content").box
      expect(lane.h).toBeGreaterThan(content.h)
      expect(content.y + content.h / 2).toBeCloseTo(name.box.y + name.box.h / 2)
      expect(name.box.h + numberOf(look, "part.swimlane.weight")).toBeCloseTo(lane.h)
    })

  for (const look of looks)
    it(`keeps a wide lane's name on the left of its band in ${look.label}`, () => {
      const wide = numberOf(look, "part.swimlane.band.wide")
      const drawn = drawnPart(
        (kit) =>
          kit.part(
            "swimlane",
            { name: "Lane", owner: "Store team", band: "wide" },
            { children: [steps(kit, "Lane", ["Train crews", "Run pilot"])] },
          ),
        look,
      )
      expect(drawn.problems).toEqual([])
      const lane = drawn.layer("Lane")
      const name = drawn.layer("Lane owner")
      expect(name.box).toMatchObject({ x: lane.box.x, w: wide })
      expect(drawn.layer("Lane content").box.x).toBeCloseTo(lane.box.x + wide)
    })

  for (const look of looks)
    it(`draws an empty lane only as wide as its name band in ${look.label}`, () => {
      for (const band of ["regular", "wide"] as const) {
        const drawn = drawnPart((kit) => kit.part("swimlane", { name: "Lane", owner: "Operations", band }), look)
        expect(drawn.problems, band).toEqual([])
        const lane = drawn.layer("Lane").box
        const name = drawn.layer("Lane owner").box
        const expected = numberOf(look, band === "wide" ? "part.swimlane.band.wide" : "part.swimlane.band")
        expect(name, band).toMatchObject({ x: lane.x, w: expected })
        expect(lane.w, band).toBeCloseTo(name.w)
        expect(lane.h, band).toBeCloseTo(name.h + numberOf(look, "part.swimlane.weight"))
      }
    })

  it("refuses a lane with no owner, or an owner on two lines, naming the field", () => {
    expect(refusal("swimlane", { owner: " " })).toMatchObject({ field: "owner" })
    expect(refusal("swimlane", { owner: "Finance\nteam" })).toMatchObject({ field: "owner" })
  })
})
