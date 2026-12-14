import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { accentBars } from "./accent-bars.js"
import { stepOnLine } from "./families/labels/index.js"
import type { Kit } from "./parts/index.js"
import type { TemplateNode } from "./tree/index.js"
import { drawnPart, type Look, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables/index.js"

const wide = (id: string) => looks.find((look) => look.id === id && look.format.name === "wide")!
const house = wide("house")
const midnight = wide("midnight")
const variable = (look: Look, name: string) => variablesOf(look.theme, look.format.size)[name]

const fill = (layer: { readonly stored: doom.Node }) => doom.propOf(layer.stored, "fills")?.[0]
const stroke = (layer: { readonly stored: doom.Node }) => ({
  paint: doom.propOf(layer.stored, "strokes")?.[0],
  weight: doom.propOf(layer.stored, "stroke")?.weight,
  dash: doom.propOf(layer.stored, "stroke")?.dash,
})
const spans = (layer: { readonly stored: doom.Node }) => doom.propOf(layer.stored, "text")?.spans ?? []

const service = (props: Readonly<Record<string, unknown>>) => (kit: Kit) =>
  kit.part("node", {
    name: "API",
    text: "Orders API",
    does: "Takes orders",
    technology: "Cloud Run",
    icon: "server",
    treatment: "service",
    ...props,
  })

describe("the service tile", () => {
  it("draws the House path tile in ink with a paper symbol, the ordinary tile on paper with a faint ring, and the offline tile fainter still", () => {
    const tile = (emphasis: string) => drawnPart(service({ emphasis }), house)
    const path = tile("emphasised")
    expect(path.problems).toEqual([])
    expect(path.layer("API").box).toMatchObject({ w: 140, h: 140 })
    expect(fill(path.layer("API"))).toMatchObject({ color: { var: "text" }, opacity: 1 })
    expect(doom.propOf(path.layer("API").stored, "strokes")).toEqual([])
    expect(stroke(path.layer("API icon")).paint).toMatchObject({ color: { var: "background" } })
    const ordinary = tile("default")
    expect(fill(ordinary.layer("API"))).toMatchObject({ color: { var: "background" } })
    expect(stroke(ordinary.layer("API"))).toMatchObject({
      paint: { color: { var: "text2" }, opacity: 0.46 },
      weight: 2,
    })
    expect(stroke(ordinary.layer("API icon")).paint).toMatchObject({ color: { var: "text" } })
    const offline = tile("muted")
    expect(stroke(offline.layer("API")).paint).toMatchObject({ color: { var: "text2" }, opacity: 0.28 })
    expect(stroke(offline.layer("API icon")).paint).toMatchObject({ color: { var: "text2" } })
    expect(spans(offline.layer("API name"))[0]).toMatchObject({ color: { var: "text2" } })
    expect(doom.propOf(path.layer("API").stored, "radius")).toBe(0)
  })

  it("sets the name in heading under the tile, the role and the technology beneath it, all at caption size or above", () => {
    const drawn = drawnPart(service({}), house)
    const tile = drawn.layer("API").box
    const name = drawn.layer("API name").box
    const role = drawn.layer("API role").box
    const technology = drawn.layer("API technology").box
    expect(name.y).toBeGreaterThan(tile.y + tile.h)
    expect(role.y).toBeGreaterThanOrEqual(name.y + name.h)
    expect(technology.y).toBeGreaterThanOrEqual(role.y + role.h)
    expect(Math.abs(name.x + name.w / 2 - (tile.x + tile.w / 2))).toBeLessThanOrEqual(1)
    expect(spans(drawn.layer("API technology"))[0]).toMatchObject({ color: { var: "text2" } })
    for (const each of ["name", "role", "technology"])
      expect(doom.propOf(drawn.layer(`API ${each}`).stored, "text")?.style).not.toBe(undefined)
  })

  it("draws only the tile, named for routes, when a family lays out the words itself, and the whole service otherwise", () => {
    const whole = drawnPart(service({}), house)
    const alone = drawnPart(service({ only: "tile" }), house)
    expect(alone.problems).toEqual([])
    expect(alone.layer("API").box).toMatchObject({ w: 140, h: 140 })
    expect(() => alone.layer("API name")).toThrow()
    expect(() => whole.layer("API name")).not.toThrow()
    expect(drawnPart(service({ only: "all" }), house).layer("API name").box).toEqual(whole.layer("API name").box)
  })

  it("sizes the tile from the spec for a hub, a compact column and a row, and in a row names the whole footprint so routes go round the words", () => {
    const side = (tile: string, layer = "API") => drawnPart(service({ tile }), house).layer(layer).box.w
    expect([side("spacious"), side("hub"), side("compact"), side("row", "API tile")]).toEqual([140, 156, 120, 80])
    const row = drawnPart(service({ tile: "row" }), house)
    expect(row.layer("API name").box.x).toBeGreaterThanOrEqual(row.layer("API tile").box.x + 80 + 16)
    const footprint = row.layer("API").box
    expect(footprint.x + footprint.w).toBeGreaterThanOrEqual(row.layer("API role").box.x + row.layer("API role").box.w)
  })

  it("lays the category hue on a Midnight tile, stronger on the path, and rounds it to the card radius", () => {
    const tile = (emphasis: string, category: string) =>
      drawnPart(service({ emphasis, category }), midnight).layer("API")
    expect(fill(tile("default", "state"))).toMatchObject({ color: { var: "accent4" }, opacity: 0.09 })
    expect(stroke(tile("default", "state")).paint).toMatchObject({ color: { var: "accent4" }, opacity: 0.35 })
    expect(fill(tile("emphasised", "entry"))).toMatchObject({ color: { var: "accent2" }, opacity: 0.135 })
    expect(stroke(tile("emphasised", "entry")).paint).toMatchObject({ color: { var: "accent2" }, opacity: 0.6 })
    expect(fill(tile("default", "people"))).toMatchObject({ color: { var: "text" } })
    expect(fill(tile("muted", "execution"))).toMatchObject({ color: { var: "text2" }, opacity: 0.08 })
    expect(doom.propOf(tile("default", "execution").stored, "radius")).toBe(variable(midnight, "radius.card"))
  })

  it("draws a pack icon as a one-colour symbol at 92 percent of the tile, so its visible mark is about 64 percent", () => {
    const tile = (emphasis: string) => drawnPart(service({ icon: "aws/lambda", emphasis }), house)
    const path = tile("emphasised")
    expect(path.layer("API icon").box.w).toBe(Math.round(140 * 0.92))
    expect(fill(path.layer("API"))).toMatchObject({ color: { var: "text" } })
    expect(stroke(path.layer("API icon")).paint).toMatchObject({ color: { var: "background" } })
    expect(stroke(tile("default").layer("API icon")).paint).toMatchObject({ color: { var: "text" } })
    const hued = drawnPart(service({ icon: "aws/lambda", category: "entry" }), midnight).layer("API icon")
    expect(stroke(hued).paint).toMatchObject({ color: { var: "accent2" } })
  })

  it("draws bare names with no tile in Consulting and Editorial, on paper tiles in Technical, Neutral and Clinical", () => {
    for (const id of ["consulting", "editorial"]) {
      const drawn = drawnPart(service({}), wide(id))
      expect(
        drawn.layers.some(({ name }) => name === "API icon"),
        id,
      ).toBe(false)
      expect(doom.propOf(drawn.layer("API").stored, "fills") ?? [], id).toEqual([])
    }
    for (const id of ["technical", "neutral", "clinical"]) {
      const drawn = drawnPart(service({}), wide(id))
      expect(fill(drawn.layer("API")), id).toMatchObject({ color: { var: "background2" } })
      expect(doom.propOf(drawn.layer("API").stored, "strokes"), id).toEqual([])
    }
  })
})

const group = (props: Readonly<Record<string, unknown>>) => (kit: Kit) =>
  kit.part(
    "boundary",
    { name: "eu-west-1a is offline", outline: "tab", ...props },
    { children: [kit.part("node", { name: "Inside", treatment: "service", icon: "server" })] },
  )

describe("the tabbed group", () => {
  it("joins a flush-left tab 52 high to a field of the same paper, with no outline, and the tab hugs its label plus 48", () => {
    const drawn = drawnPart(group({}), house)
    expect(drawn.problems).toEqual([])
    const tab = drawn.layer("eu-west-1a is offline tab")
    const field = drawn.layer("eu-west-1a is offline field")
    const label = drawn.layer("eu-west-1a is offline name")
    expect(tab.box.h).toBe(52)
    expect(tab.box.x).toBe(field.box.x)
    expect(tab.box.y + tab.box.h).toBe(field.box.y)
    expect(tab.box.w).toBe(label.box.w + 48)
    for (const layer of [tab, field]) {
      expect(fill(layer)).toMatchObject({ color: { var: "background2" } })
      expect(doom.propOf(layer.stored, "strokes") ?? []).toEqual([])
    }
    expect(doom.propOf(label.stored, "text")?.style).toBe("label")
    const inside = drawn.layer("Inside").box
    expect(inside.x - field.box.x).toBeGreaterThanOrEqual(24)
  })

  it("widens the field to its tab when the label is wider than the contents", () => {
    const drawn = drawnPart(group({ name: "A very long region and availability zone name" }), house)
    expect(drawn.problems).toEqual([])
    const tab = drawn.layer("A very long region and availability zone name tab").box
    expect(drawn.layer("A very long region and availability zone name field").box.w).toBeGreaterThanOrEqual(tab.w)
  })

  it("puts a status check or cross before the words, coloured with the words", () => {
    const drawn = drawnPart(group({ icon: "circle-x", emphasis: "muted" }), house)
    const mark = drawn.layer("eu-west-1a is offline icon")
    const tab = drawn.layer("eu-west-1a is offline tab")
    expect(mark.box.w).toBe(30)
    expect(mark.box.x - tab.box.x).toBe(20)
    expect(drawn.layer("eu-west-1a is offline name").box.x - tab.box.x).toBe(62)
    expect(stroke(mark).paint).toMatchObject({ color: { var: "text2" } })
    const lit = drawnPart(group({ icon: "circle-check", emphasis: "emphasised" }), house)
    expect(stroke(lit.layer("eu-west-1a is offline icon")).paint).toMatchObject({ color: { var: "accent1" } })
  })

  it("rounds only the outer corners in Midnight so tab and field read as one surface", () => {
    const drawn = drawnPart(group({}), midnight)
    const r = variable(midnight, "radius.card")
    expect(doom.propOf(drawn.layer("eu-west-1a is offline tab").stored, "radius")).toEqual([r, r, 0, 0])
    expect(doom.propOf(drawn.layer("eu-west-1a is offline field").stored, "radius")).toEqual([0, r, r, r])
  })

  it("reads as no accent bar in any style", () => {
    for (const look of looks.filter(({ format }) => format.name === "wide")) {
      const drawn = drawnPart(group({ emphasis: "emphasised", icon: "circle-check" }), look)
      expect(accentBars([drawn.layer("Sample").resolved], look.theme, look.format.size), look.id).toEqual([])
    }
  })
})

describe("the network boundary", () => {
  it("draws one continuous faint outline with no fill and lets its label interrupt the top edge", () => {
    const drawn = drawnPart(
      (kit) =>
        kit.part(
          "boundary",
          { name: "VPC 10.0.0.0/16", outline: "network" },
          { children: [kit.part("node", { name: "Inside", treatment: "service", icon: "server" })] },
        ),
      house,
    )
    expect(drawn.problems).toEqual([])
    const named = (suffix: string) => drawn.layer(`VPC 10.0.0.0/16 ${suffix}`)
    const sides = (suffix: string) => doom.propOf(named(suffix).stored, "stroke")?.sides
    for (const suffix of ["edge", "corner rule", "rest rule"]) {
      expect(doom.propOf(named(suffix).stored, "fills") ?? [], suffix).toEqual([])
      expect(stroke(named(suffix)), suffix).toMatchObject({
        paint: { color: { var: "text2" }, opacity: 0.7 },
        weight: 2,
        dash: "solid",
      })
    }
    expect(sides("edge")).toEqual({ r: 2, b: 2, l: 2 })
    expect(sides("corner rule")).toEqual({ t: 2, l: 2 })
    expect(sides("rest rule")).toEqual({ t: 2, r: 2 })
    const edge = named("edge").box
    const left = named("corner rule").box
    const right = named("rest rule").box
    const label = named("name").box
    expect(left.x).toBe(edge.x)
    expect(right.x + right.w).toBe(edge.x + edge.w)
    expect(left.y + left.h).toBe(edge.y)
    expect(right.y).toBe(left.y)
    expect(label.x).toBe(left.x + left.w)
    expect(right.x).toBe(label.x + label.w)
    expect(Math.abs(label.y + label.h / 2 - (left.y + 1))).toBeLessThanOrEqual(1)
  })
})

const route = (look: Look, props: Readonly<Record<string, unknown>>) =>
  drawnPart(
    (kit) =>
      ({
        type: "frame",
        name: "Pair",
        props: { layout: { mode: "row", gap: 400, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-left" } },
        children: [
          kit.part("node", { name: "A", treatment: "service", icon: "server", does: "", technology: "" }),
          kit.part("node", { name: "B", treatment: "service", icon: "database", does: "", technology: "" }),
          kit.part("arrow", { name: "Call", from: "A", to: "B", treatment: "route", label: "Check\nHTTP", ...props }),
        ],
      }) as TemplateNode,
    look,
  ).layer("Call")

describe("the route", () => {
  it("draws an ordinary route 3 in text2, a lit one 5 in accent1, and a failed one dashed in text2 at 72 percent", () => {
    expect(stroke(route(house, {}))).toMatchObject({ paint: { color: { var: "text2" } }, weight: 3, dash: "solid" })
    expect(stroke(route(house, { emphasis: "emphasised" }))).toMatchObject({
      paint: { color: { var: "accent1" } },
      weight: 5,
    })
    expect(stroke(route(house, { emphasis: "muted" }))).toMatchObject({
      paint: { color: { var: "text2" }, opacity: 0.72 },
      weight: 3,
      dash: "dash",
    })
    const geometry = doom.propOf(route(house, {}).stored, "geometry")
    expect(geometry?.kind === "line" && geometry.arrows).toEqual(["none", "triangle"])
  })

  it("sets the action in caption text2, lit in bold accent1, with the protocol in caption text2 beneath", () => {
    expect(spans(route(house, {}))).toEqual([
      { end: 5, color: { var: "text2" } },
      { end: 10, color: { var: "text2" } },
    ])
    expect(spans(route(house, { emphasis: "emphasised" }))).toEqual([
      { end: 5, bold: true, color: { var: "accent1" } },
      { end: 10, color: { var: "text2" } },
    ])
  })

  it("rounds its turns by the connector radius: square in House, 32 in Midnight", () => {
    expect(doom.propOf(route(house, {}).stored, "radius")).toBe(0)
    expect(doom.propOf(route(midnight, {}).stored, "radius")).toBe(32)
    expect(variable(house, "part.connector.radius")).toBe(0)
  })

  it("draws the same route through the connector part", () => {
    const drawn = drawnPart(
      (kit) =>
        ({
          type: "frame",
          name: "Pair",
          props: { layout: { mode: "row", gap: 400, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-left" } },
          children: [
            kit.part("node", { name: "A", treatment: "service", icon: "server" }),
            kit.part("node", { name: "B", treatment: "service", icon: "database" }),
            kit.part("connector", { name: "Call", from: "A", to: "B", treatment: "route", emphasis: "emphasised" }),
          ],
        }) as TemplateNode,
      house,
    ).layer("Call")
    expect(stroke(drawn)).toMatchObject({ paint: { color: { var: "accent1" } }, weight: 5 })
  })
})

describe("the step on the line", () => {
  it("draws a 44 accent1 disc with a 6 paper ring and 26 bold paper digits, 56 wide for two digits", () => {
    const step = (number: number) =>
      drawnPart((kit) => kit.part("marker-number", { name: "Step", number, treatment: "step" }), house).layer("Step")
    const one = step(3)
    expect(one.box).toMatchObject({ w: 44, h: 44 })
    expect(fill(one)).toMatchObject({ color: { var: "accent1" } })
    expect(stroke(one)).toMatchObject({ paint: { color: { var: "background" } }, weight: 6 })
    expect(doom.propOf(one.stored, "stroke")?.align).toBe("outside")
    expect(spans(one)[0]).toMatchObject({ bold: true, size: 26, color: { var: "background" } })
    expect(step(12).box).toMatchObject({ w: 56, h: 56 })
  })

  it("places the action 49 above and the protocol 49 below a step on a level line, and both to the open side of an upright one", () => {
    const placed = (leg: "level" | "upright") =>
      drawnPart(
        (kit) => ({
          type: "frame",
          name: "Plot",
          props: {
            box: { x: 0, y: 0, w: 1200, h: 600, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "fixed" },
            layout: { mode: "none" },
          },
          children: stepOnLine(kit, {
            name: "Step 1",
            number: 1,
            at: { x: 600, y: 300 },
            leg,
            action: "Sign in",
            protocol: "HTTPS",
          }),
        }),
        house,
      )
    const level = placed("level")
    const centre = (name: string, drawn = level) => {
      const { x, y, w, h } = drawn.layer(name).box
      const plot = drawn.layer("Plot").box
      return { x: x - plot.x + w / 2, y: y - plot.y + h / 2 }
    }
    const near = (spot: { x: number; y: number }, x: number, y: number) => {
      expect(spot.x).toBeCloseTo(x)
      expect(Math.abs(spot.y - y)).toBeLessThanOrEqual(3)
    }
    near(centre("Step 1"), 600, 300)
    near(centre("Step 1 action"), 600, 251)
    near(centre("Step 1 protocol"), 600, 349)
    const upright = placed("upright")
    expect(upright.layer("Step 1 action").box.x - upright.layer("Plot").box.x).toBe(644)
    expect(Math.abs(centre("Step 1 action", upright).y - 284)).toBeLessThanOrEqual(3)
    expect(Math.abs(centre("Step 1 protocol", upright).y - 318)).toBeLessThanOrEqual(3)
  })
})

describe("the House icon switch", () => {
  it("lets architecture diagrams show icons in House and the functional styles, and keeps them off in Consulting and Editorial", () => {
    for (const id of ["house", "midnight", "technical", "neutral", "clinical"])
      expect(variable(wide(id), "sizing.architecture.icons"), id).toBe(1)
    for (const id of ["consulting", "editorial"]) expect(variable(wide(id), "sizing.architecture.icons"), id).toBe(0)
  })
})
