import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { resolvedTree } from "./blocks/index.js"
import { zoneLayout, type ZonePart } from "./blocks/zone-layout.js"
import { lineProblems } from "./line-problems.js"
import { kitFor } from "./parts/index.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./styles.js"
import { formats, variablesOf } from "./variables.js"

const measure = doom.measureWith({})
const size = formats[0]!.size

type Input = Pick<Parameters<typeof zoneLayout>[0], "parts" | "zones" | "links">

function drawing(theme: doom.Theme, input: Input) {
  const kit = kitFor({ name: "zone-fixture" }, { theme, variables: variablesOf(theme, size) })
  const { child } = zoneLayout(
    {
      limits: { most: 4, across: 6 },
      growth: 1,
      form: "poster",
      ...input,
      refuse: (field, note) => {
        throw new Error(`${field}: ${note}`)
      },
    },
    kit,
  )
  const tree = resolvedTree("zone-fixture", child, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const resolved = doom.resolveSlide(grown.doom, slide, measure)
  const named = (nodes: readonly doom.Resolved[], x: number, y: number): readonly [string, doom.Box][] =>
    nodes.flatMap((node) => {
      const id = doom.readNodeId(node.id)
      const name = doom.propOf(id === undefined ? undefined : grown.doom.nodes.get(id), "name") ?? ""
      const box = { ...node.box, x: x + node.box.x, y: y + node.box.y }
      return [[name, box] as const, ...named(node.children, box.x, box.y)]
    })
  const sizesOf = (layer: doom.Resolved): readonly number[] => [
    ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
    ...layer.children.flatMap(sizesOf),
  ]
  return {
    boxes: new Map(named(resolved, 0, 0)),
    problems: [
      ...lineProblems(grown.doom, resolved),
      ...doom.slideLayoutProblems(grown.doom, slide, resolved, measure, problemRules),
    ],
    crossings: lineProblems(grown.doom, resolved, "slide").reduce(
      (count, problem) => count + (problem.code === "line-crossing" ? problem.count : 0),
      0,
    ),
    sizes: resolved.flatMap(sizesOf),
  }
}

const part = (name: string, layer: string, zone: string, does = "Runs the service"): ZonePart => ({
  name,
  layer,
  zone,
  type: "Deployment",
  technology: "",
  does,
})

const twoBands: Input = {
  parts: [
    part("checkout", "Services", "shop namespace", "Selects app=checkout"),
    part("payments", "Services", "payments namespace", "Selects app=payments"),
    part("checkout Pods", "General nodes", "shop namespace", "3 replicas"),
    part("payments Pods", "General nodes", "payments namespace", "2 replicas"),
    part("cart cache Pods", "Memory nodes", "shop namespace", "3 replicas"),
    part("ledger Pods", "Memory nodes", "payments namespace", "3 replicas"),
  ],
  zones: [
    { name: "General nodes", icon: "" },
    { name: "Memory nodes", icon: "" },
    { name: "shop namespace", icon: "" },
    { name: "payments namespace", icon: "" },
  ],
  links: [
    { from: "checkout", to: "checkout Pods", over: "HTTP" },
    { from: "payments", to: "payments Pods", over: "gRPC" },
    { from: "checkout Pods", to: "cart cache Pods", over: "Redis" },
    { from: "payments Pods", to: "ledger Pods", over: "SQL" },
  ],
}

const threeBands: Input = {
  parts: [
    ...twoBands.parts,
    part("search", "Services", "search namespace", "Selects app=search"),
    part("search Pods", "General nodes", "search namespace", "4 replicas"),
    part("index Pods", "Memory nodes", "search namespace", "2 replicas"),
  ],
  zones: [...twoBands.zones, { name: "search namespace", icon: "" }],
  links: [
    ...twoBands.links,
    { from: "search", to: "search Pods", over: "HTTP" },
    { from: "search Pods", to: "index Pods", over: "gRPC" },
    { from: "checkout Pods", to: "payments", over: "gRPC" },
  ],
}

const right = ({ x, w }: doom.Box) => x + w
const bottom = ({ y, h }: doom.Box) => y + h

describe.each([
  ["two bands across two column zones", twoBands, ["shop namespace", "payments namespace"]],
  ["three bands", threeBands, ["shop namespace", "payments namespace", "search namespace"]],
] as const)("a poster with %s", (_, input, bands) => {
  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws with no layout or line problem, text at 24 px or more and crossings in the cap in %s",
    (_, theme) => {
      const { problems, sizes, crossings } = drawing(theme, input)
      expect(problems).toEqual([])
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24)
      expect(crossings).toBeLessThanOrEqual(9)
    },
  )

  it("lines each band's rows up across the columns and frames its cards", () => {
    const { boxes } = drawing(styles[0]!.theme, input)
    for (const band of bands) {
      const cards = input.parts.filter(({ zone }) => zone === band).map(({ name }) => boxes.get(name)!)
      expect(new Set(cards.map(({ y }) => y)).size, band).toBe(1)
      const frame = boxes.get(band)!
      for (const card of cards) {
        expect(card.x).toBeGreaterThanOrEqual(frame.x)
        expect(right(card)).toBeLessThanOrEqual(right(frame))
        expect(card.y).toBeGreaterThan(bottom(boxes.get(`${band} heading`)!))
        expect(bottom(card)).toBeLessThanOrEqual(bottom(frame))
      }
    }
  })
})
