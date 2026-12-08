import { choice, emphasis, emphases, text } from "../../block-props.js"
import type { Child, LayoutFrame, Place } from "../../block-tree.js"
import { definePart, type Kit } from "../define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 }
const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }
const fixed = { w: "fixed", h: "fixed" } as const
const hug = { w: "hug", h: "hug" } as const

const place = (box: Pick<typeof origin, "x" | "y" | "w" | "h">): Place => ({
  absolute: true,
  box: { ...origin, ...box },
  sizing: fixed,
})

function stateMarker(kit: Kit, name: string, kind: "initial" | "final"): LayoutFrame {
  const size = kit.number("{part.state-notation.marker}")
  const dot = kit.number("{part.state-notation.dot}")
  return {
    type: "frame",
    name,
    props: { box: { ...origin, w: size, h: size }, sizing: fixed },
    children: [
      ...(kind === "final"
        ? [
            kit.part(
              "point",
              { name: `${name} ring`, fill: "ring", tone: "ink" },
              place({ x: 0, y: 0, w: size, h: size }),
            ),
          ]
        : []),
      kit.part(
        "point",
        { name: `${name} dot`, treatment: "pin", tone: "ink" },
        place({ x: (size - dot) / 2, y: (size - dot) / 2, w: dot, h: dot }),
      ),
    ],
  }
}

function keyOf(name: string, kit: Kit): LayoutFrame {
  const sampleW = kit.number("{part.state-notation.sample.w}")
  const sampleH = kit.number("{part.state-notation.marker}")
  const samplePlace = { box: { ...origin, w: sampleW, h: sampleH }, sizing: fixed }
  const arrow: LayoutFrame = {
    type: "frame",
    name: "Key transition anchor",
    props: samplePlace,
    children: [],
  }
  const words = (name: string) => kit.part("label", { name: `Key ${name}`, text: name, size: "caption" })
  const entry = (name: string, sample: Child): LayoutFrame => ({
    type: "frame",
    name: `Key: ${name}`,
    props: {
      sizing: hug,
      layout: { mode: "row", gap: "{part.state-notation.near}", padding: flat, align: "center-left" },
    },
    children: [sample, words(name)],
  })
  return {
    type: "frame",
    name,
    props: {
      sizing: hug,
      layout: { mode: "row", gap: "{part.state-notation.gap}", padding: flat, align: "center-left" },
    },
    children: [
      entry("State", kit.part("state-outline", { name: "Key state outline", emphasis: "emphasised" }, samplePlace)),
      entry("Entry", stateMarker(kit, "Key initial", "initial")),
      entry("Completion", stateMarker(kit, "Key final", "final")),
      entry("Transition", arrow),
      kit.part("state-transition", {
        name: "Key transition arrow",
        from: arrow.name,
        to: arrow.name,
        fromSite: "l",
        toSite: "r",
      }),
    ],
  }
}

export const stateNotation = definePart({
  name: "state-notation",
  group: "annotation",
  tier: "compound",
  props: { name: text("Notation key"), treatment: choice(["key", "initial", "final"], "key"), emphasis },
  variants: emphases,
  settings: {},
  build: ({ name, treatment }, _settings, kit) =>
    treatment === "key" ? keyOf(name, kit) : stateMarker(kit, name, treatment),
})
