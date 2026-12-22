import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { agentFields, agentOps, reach, sample } from "@/testing/agent-reach"

const entries = Object.entries(reach)

type Seen =
  | { readonly person: readonly string[] }
  | { readonly address: string }
  | { readonly owedToPerson: string; readonly partly?: readonly string[] }
  | { readonly declined: string; readonly partly?: readonly string[] }

const seen: Readonly<Record<string, Seen>> = {
  op: { person: ["gesture:tool-text", "gesture:delete", "gesture:group", "gesture:ungroup", "gesture:forward"] },
  kind: { person: ["gesture:tool-text", "gesture:tool-rectangle", "gesture:tool-line", "gesture:tool-frame"] },
  parent: { address: "the slide or frame a layer goes into" },
  target: { address: "the layer or role an update changes" },
  targets: { address: "the layers or slides moved, reordered, grouped, removed or copied" },
  after: { address: "the place among siblings" },
  before: { address: "the slide group a group goes before" },
  group: { person: ["menu:new-slide-group", "drag:slide-group-start"] },
  direction: { person: ["gesture:forward", "gesture:backward", "gesture:front", "gesture:back"] },
  fill: { person: ["panel:fills.paint", "panel:slide-background"] },
  stroke: { person: ["panel:border.color", "panel:image.color"] },
  strokeWidth: { declined: "Layer styling belongs to the deck design and its agent." },
  color: { person: ["panel:textFill.value", "panel:text.fill"] },
  radius: { declined: "Layer styling belongs to the deck design and its agent." },
  effect: { declined: "Layer styling belongs to the deck design and its agent." },
  effectOpacity: { declined: "Layer styling belongs to the deck design and its agent." },
  opacity: { declined: "Layer styling belongs to the deck design and its agent." },
  text: { person: ["gesture:edit-text", "panel:link.target#words"] },
  insert: { person: ["gesture:edit-text"] },
  ranges: { person: ["gesture:bold", "gesture:text-center"] },
  language: { declined: "AirDesign infers the language from the deck. Agents can override it." },
  textStyle: { person: ["panel:text.style"] },
  align: {
    declined: "One simple panel. Agents still set auto layout.",
    partly: ["panel:text.align"],
  },
  layout: {
    declined: "One simple panel. Agents still set auto layout.",
    partly: ["panel:remove-auto-layout"],
  },
  gap: { declined: "One simple panel. Agents still set auto layout." },
  padding: { declined: "One simple panel. Agents still set auto layout." },
  icon: { person: ["actions:icon#swap"] },
  arrow: { person: ["gesture:tool-arrow", "panel:border.end"] },
  startArrow: { person: ["panel:border.start"] },
  from: { person: ["gesture:line-end"] },
  to: { person: ["gesture:line-end"] },
  route: { person: ["panel:border.route"] },
  lane: {
    declined:
      "agent-only by the owner's lean workspace direction (2026-11-24): diagram scripts place an elbow's middle leg",
  },
  labelAt: {
    declined:
      "agent-only by the owner's lean workspace direction (2026-11-24): diagram blocks place a line's label on its route",
  },
  box: { person: ["gesture:move", "gesture:resize", "panel:box.align"] },
  name: { person: ["panel:name"] },
  hidden: { person: ["gesture:hide", "panel:show-hidden"] },
  locked: { person: ["gesture:lock"] },
  size: { person: ["panel:text.size"] },
  font: { declined: "agent-only by the owner's lean workspace direction (2026-11-24)" },
  weight: { person: ["panel:text.weight"] },
  lineHeight: { declined: "Layer styling belongs to the deck design and its agent." },
  letterSpacing: { declined: "Layer styling belongs to the deck design and its agent." },
  case: { declined: "Layer styling belongs to the deck design and its agent." },
  italic: { person: ["panel:text.italic", "gesture:italic"] },
  resize: { person: ["gesture:resize", "gesture:tool-text"] },
  underline: { person: ["panel:text.underline"] },
  strike: { person: ["panel:text.strike"] },
  link: { person: ["panel:link.target"] },
  clip: { person: ["gesture:frame", "gesture:tool-frame"] },
  mask: { person: ["menu:use-as-mask"] },
  detach: { person: ["menu:detach-block", "panel:remove-auto-layout#detach"] },
  dash: { person: ["panel:border.border"] },
  fit: { declined: "Tile is an agent styling choice.", partly: ["panel:image.mode"] },
  crop: { person: ["gesture:crop-drag"] },
  recolor: { person: ["panel:image.recolor"] },
  shape: { person: ["panel:geometry.preset", "gesture:tool-ellipse"] },
  adjust: { person: ["panel:geometry.adjust"] },
  fillStroke: { declined: "Templates and agents set the path fill edge." },
  d: { declined: "Templates and agents draw raw SVG paths. The panel edits their paint and placement." },
  rotation: { person: ["gesture:rotate"] },
  flip: { person: ["gesture:flip-horizontal", "gesture:flip-vertical"] },
  notes: { person: ["notes:slide-notes"] },
  skipped: { person: ["menu:skip-slide"] },
  transition: { declined: "One simple panel. Ask the agent how a slide arrives." },
  alignV: { person: ["panel:text.alignV"] },
  spaceBefore: { declined: "One simple panel. Ask the agent for space between paragraphs." },
  spaceAfter: { declined: "One simple panel. Ask the agent for space between paragraphs." },
  blur: { declined: "agent-only by the owner's lean workspace direction (2026-11-24)" },
  innerShadow: { declined: "agent-only by the owner's lean workspace direction (2026-11-24)" },
  dropShadow: { declined: "agent-only by the owner's lean workspace direction (2026-11-24)" },
  backgroundBlur: { declined: "agent-only by the owner's lean workspace direction (2026-11-24)" },
  strokeSides: { declined: "Layer styling belongs to the deck design and its agent." },
  columns: { declined: "One simple panel. Agents still set auto layout." },
  rows: { declined: "One simple panel. Agents still set auto layout." },
  wrap: { declined: "One simple panel. Agents still set auto layout." },
  sizing: { declined: "One simple panel. Agents still set auto layout." },
  cell: { declined: "One simple panel. Agents still set auto layout." },
  theme: { person: ["panel:theme"] },
  colors: { declined: "agent-only by the owner's lean workspace direction (2026-11-24)" },
  fonts: { declined: "agent-only by the owner's lean workspace direction (2026-11-24)" },
  nameFollows: { person: ["strip:deck-name"] },
}

const deckSeen: Readonly<Record<string, Seen>> = {
  size: { declined: "One simple panel. A deck's size is picked when it is made; ask the agent to change it." },
}

const owedToPerson = [
  "align",
  "layout",
  "gap",
  "padding",
  "transition",
  "spaceBefore",
  "spaceAfter",
  "blur",
  "innerShadow",
  "dropShadow",
  "backgroundBlur",
  "columns",
  "rows",
  "wrap",
  "sizing",
  "cell",
]

const structural = new Set(["op", "kind", "group", "direction", "theme", "colors", "fonts", "nameFollows"])

describe("every value an agent sets names where a person sees it and changes it", () => {
  it("names every field of the agent's schema, and every op a person has", () => {
    expect([...agentFields].filter((field) => seen[field] === undefined)).toEqual([])
    expect(Object.keys(seen).filter((field) => ![...agentFields].includes(field))).toEqual([])
    expect(
      [...agentOps].filter(
        (op) =>
          !["update", "insert", "replace"].includes(op) &&
          !entries.some(([, entry]) => "agent" in entry && entry.agent === `op.${op}`),
      ),
    ).toEqual([])
  })

  it("names only person capabilities the reach table lists", () => {
    const named = Object.values(seen).flatMap((entry) =>
      "person" in entry ? entry.person : "owedToPerson" in entry || "declined" in entry ? (entry.partly ?? []) : [],
    )
    expect(named.filter((key) => reach[key] === undefined)).toEqual([])
  })

  it("probes every value field on a layer", () => {
    const valued = [...agentFields].filter((field) => !("address" in (seen[field] ?? { address: "" })))
    expect(valued.filter((field) => !structural.has(field) && sample[field] === undefined)).toEqual([])
  })

  it("lists the agent values a person cannot yet see or change, and no others", () => {
    expect(Object.entries(seen).flatMap(([field, entry]) => ("owedToPerson" in entry ? [field] : []))).toEqual(
      owedToPerson.filter((field) => {
        const entry = seen[field]
        return entry === undefined || !("declined" in entry)
      }),
    )
  })

  it("declines auto layout controls and reads each reason", () => {
    const reason = "One simple panel. Agents still set auto layout."
    expect(seen.align).toEqual({ declined: reason, partly: ["panel:text.align"] })
    expect(seen.layout).toEqual({ declined: reason, partly: ["panel:remove-auto-layout"] })
    expect(seen.gap).toEqual({ declined: reason })
    expect(seen.padding).toEqual({ declined: reason })
    for (const field of ["align", "layout", "gap", "padding"]) expect(owedToPerson).toContain(field)
  })

  it("leaves a slide's transition and paragraph spacing to the agent, with the reason", () => {
    for (const field of ["transition", "spaceBefore", "spaceAfter"]) {
      expect(seen[field]).toMatchObject({ declined: expect.stringContaining("One simple panel.") })
      expect(owedToPerson).toContain(field)
    }
  })

  it("tracks the deck's size as the deck field it is, apart from a text layer's size", () => {
    expect(seen.size).toEqual({ person: ["panel:text.size"] })
    expect(doom.readIntent({ op: "variables", size: { w: 1080, h: 1920 } })).toEqual({
      op: "variables",
      size: { w: 1080, h: 1920 },
    })
    expect(doom.readIntent({ op: "update", target: "s:1", size: { w: 1080, h: 1920 } })).toMatchObject({
      field: "size",
    })
    expect(deckSeen.size).toMatchObject({ declined: expect.stringContaining("deck's size") })
  })

  it("lets a person rename a layer from the design panel", () => {
    expect(seen.name).toEqual({ person: ["panel:name"] })
  })

  it("lets a person set both arrowheads, and drawing an arrow still sets the end", () => {
    expect(seen.arrow).toEqual({ person: ["gesture:tool-arrow", "panel:border.end"] })
    expect(seen.startArrow).toEqual({ person: ["panel:border.start"] })
  })
})
