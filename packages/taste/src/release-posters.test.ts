import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { styles } from "./variables/index.js"
import { ciCdPoster } from "./testing/ci-cd-poster-sample.js"
import { migrationFlowPoster } from "./blocks/explain/migration-flow/testing/poster-sample.js"
import { formats } from "./variables/index.js"

const measure = doom.measureWith({})
const { theme } = styles[0]!
const size = formats[0]!.size

type Placed = {
  readonly name: string
  readonly fills?: unknown | undefined
  readonly strokes?: readonly { readonly color?: { readonly var?: string } }[] | undefined
  readonly text?: string | undefined
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly points: readonly { readonly x: number; readonly y: number }[]
}

function placed(name: string, props: object, look = theme): readonly Placed[] {
  const deck = { theme: look, size }
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  const layers = doom.resolveSlide(grown.doom, grown.slides[0]!, measure)
  const walk = (layer: doom.Resolved, x: number, y: number): readonly Placed[] => {
    const node = grown.doom.nodes.get(layer.id as doom.NodeId)
    const box = { x: x + layer.box.x, y: y + layer.box.y, w: layer.box.w, h: layer.box.h }
    const points =
      layer.geometry?.kind === "line" ? layer.geometry.points.map((at) => ({ x: box.x + at.x, y: box.y + at.y })) : []
    return [
      {
        name: doom.propOf(node, "name") ?? "",
        fills: doom.propOf(node, "fills"),
        strokes: doom.propOf(node, "strokes") as Placed["strokes"],
        text: doom.propOf(node, "text")?.chars,
        box,
        points,
      },
      ...layer.children.flatMap((child) => walk(child, box.x, box.y)),
    ]
  }
  return layers.flatMap((layer) => walk(layer, 0, 0))
}

describe.each([
  ["ci-cd-pipeline", ciCdPoster, ["Source", "Build", "Test gates", "Deploy"]],
  ["migration-flow", migrationFlowPoster, ["On premises", "Migration tool", "Cloud target"]],
] as const)("%s poster", (name, sample, stages) => {
  it("draws its stages as headings, never as outlined frames", () => {
    const drawn = placed(name, sample)
    const frames = drawn.filter((each) => stages.includes(each.name as never) && each.box.h > 100)
    expect(frames).toHaveLength(stages.length)
    for (const frame of frames) expect(frame.strokes ?? [], frame.name).toEqual([])
  })
})

type Point = { readonly x: number; readonly y: number }
const runs = (points: readonly Point[]) => points.slice(1).map((point, index) => [points[index]!, point] as const)
const crosses = ([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]) => {
  const side = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}
describe.each(styles)("ci-cd-pipeline poster in $id", ({ theme: look }) => {
  const drawn = placed("ci-cd-pipeline", ciCdPoster, look)
  const links = drawn.filter(({ points, name }) => points.length > 1 && name.includes(" to ") && !name.includes("step"))

  it("crosses no link over another", () => {
    for (const [index, one] of links.entries())
      for (const other of links.slice(index + 1))
        for (const a of runs(one.points))
          for (const b of runs(other.points)) expect(crosses(a, b), `${one.name} and ${other.name}`).toBe(false)
  })

  it("draws no step number, Steps list or key", () => {
    expect(drawn.filter(({ name }) => / step \d+$|^Step \d+|^Steps$|^Key/.test(name))).toEqual([])
  })

  it("drops the canary under Staging and promotes it straight across to Production", () => {
    const box = (name: string) => drawn.find((each) => each.name === name && each.box.h < 400)!.box
    const [staging, canary, production] = [box("Staging"), box("Argo canary"), box("Production")]
    expect(canary.x).toBe(staging.x)
    expect(canary.y).toBeGreaterThan(staging.y + staging.h)
    expect(production.y).toBe(canary.y)
    expect(production.x).toBeGreaterThan(canary.x + canary.w)
  })
})

describe("ci-cd-pipeline slide", () => {
  const drawn = placed("ci-cd-pipeline", {})
  const box = (name: string) => drawn.find((each) => each.name === name)!.box

  it("draws no lane rule, so no hairline can touch a card", () => {
    expect(drawn.filter(({ name }) => name.startsWith("Lane rule"))).toEqual([])
  })

  it("names each environment as a stage heading and promotes Staging to Production left to right", () => {
    expect(drawn.some(({ name }) => name === "Lane 1 owner")).toBe(false)
    const [staging, production] = [box("Staging"), box("Production")]
    expect(production.x).toBeGreaterThan(staging.x + staging.w)
    expect(box("Release").x).toBeGreaterThan(box("Deploy").x)
  })
})

describe("ci-cd-pipeline poster with a registry", () => {
  const parts = ciCdPoster.elements as readonly { readonly name: string; readonly layer: string }[]
  const registry = {
    ...ciCdPoster,
    elements: [
      ...parts.filter(({ layer }) => layer === "Source" || layer === "Build"),
      parts.find(({ name }) => name === "Unit tests")!,
      {
        name: "Harbor",
        layer: "Registry",
        lane: "Staging",
        type: "Registry",
        technology: "Harbor registry",
        does: "Stores cart:2.4",
        icon: "tech/docker",
      },
      ...parts
        .filter(({ name }) => name === "Staging" || name === "Production")
        .map((part) => ({ ...part, layer: "Deploy" })),
    ],
    links: [
      { from: "cart", to: "Image build", says: "Starts on push", over: "webhook" },
      { from: "Image build", to: "Unit tests", says: "Tests cart:2.4", over: "Jenkins" },
      { from: "Unit tests", to: "Harbor", says: "Pushes cart:2.4", over: "docker push" },
      { from: "Harbor", to: "Staging", says: "Pulls cart:2.4", over: "Argo CD" },
      { from: "Staging", to: "Production", says: "Promotes cart:2.4", over: "Argo CD" },
    ],
  }
  const drawn = placed("ci-cd-pipeline", registry)

  it("draws the registry in its own stage between the gates and the deploy", () => {
    const stages = ["Source", "Build", "Test gates", "Registry", "Deploy"].map(
      (stage) => drawn.find(({ name, box }) => name === stage && box.h > 100)!.box,
    )
    for (const [left, right] of stages.slice(1).map((stage, index) => [stages[index]!, stage] as const))
      expect(left.x + left.w).toBeLessThan(right.x)
  })

  it("lights only the promotion its path names", () => {
    const lit = drawn
      .filter(
        ({ name, points, strokes }) =>
          points.length > 1 && name.includes(" to ") && strokes?.[0]?.color?.var === "accent1",
      )
      .map(({ name }) => name)
    expect(lit).toEqual(["Staging to Production"])
  })
})

describe("ci-cd-pipeline cards", () => {
  const parts = ciCdPoster.elements as readonly { readonly name: string; readonly layer: string }[]
  const kinds = (props: object) => {
    const drawn = placed("ci-cd-pipeline", props)
    return parts.flatMap(({ name, layer }) =>
      drawn
        .filter((each) => [`${name} label`, `${name} technology`, `${name} role`].includes(each.name))
        .flatMap(({ text }) =>
          (text ?? "").split(/,\s|\n/u).map((kind) => ({ layer, kind: kind.trim().toLowerCase() })),
        ),
    )
  }

  it.each([
    ["poster", ciCdPoster],
    ["slide", {}],
  ] as const)("keeps a kind word its stage already names off the %s cards", (_, props) => {
    const shown = kinds(props)
    expect(shown.length).toBeGreaterThan(0)
    for (const { layer, kind } of shown) expect(layer.toLowerCase().startsWith(kind), `${layer}: ${kind}`).toBe(false)
  })
})
