import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./blocks/index.js"
import { styles } from "./styles.js"
import { ciCdPoster } from "./testing/ci-cd-poster-sample.js"
import { migrationFlowPoster } from "./testing/migration-flow-poster-sample.js"
import { formats } from "./variables.js"

const measure = doom.measureWith({})
const { theme } = styles[0]!
const size = formats[0]!.size

type Placed = {
  readonly name: string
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
      { name: doom.propOf(node, "name") ?? "", box, points },
      ...layer.children.flatMap((child) => walk(child, box.x, box.y)),
    ]
  }
  return layers.flatMap((layer) => walk(layer, 0, 0))
}

const clear = 12

describe.each([
  ["ci-cd-pipeline", ciCdPoster, ["Source", "Build", "Test gates", "Deploy"]],
  ["migration-flow", migrationFlowPoster, ["On premises", "Migration tool", "Cloud target"]],
] as const)("%s poster", (name, sample, stages) => {
  it("routes every link clear of the stage frames' borders", () => {
    const drawn = placed(name, sample)
    const frames = drawn.filter((each) => stages.includes(each.name as never) && each.box.h > 100)
    expect(frames).toHaveLength(stages.length)
    const links = drawn.filter(({ points, name: each }) => points.length > 1 && each.includes(" to "))
    expect(links.length).toBeGreaterThan(0)
    for (const { name: link, points } of links)
      for (const [a, b] of points.slice(1).map((point, index) => [points[index]!, point] as const)) {
        if (a.x !== b.x) continue
        for (const frame of frames) {
          const spans = Math.min(a.y, b.y) < frame.box.y + frame.box.h && Math.max(a.y, b.y) > frame.box.y
          if (!spans) continue
          expect(Math.abs(a.x - frame.box.x), `${link} beside the left border of ${frame.name}`).toBeGreaterThanOrEqual(
            clear,
          )
          expect(
            Math.abs(a.x - frame.box.x - frame.box.w),
            `${link} beside the right border of ${frame.name}`,
          ).toBeGreaterThanOrEqual(clear)
        }
      }
  })
})

type Point = { readonly x: number; readonly y: number }
const runs = (points: readonly Point[]) => points.slice(1).map((point, index) => [points[index]!, point] as const)
const crosses = ([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]) => {
  const side = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}
const away = (point: Point, [a, b]: readonly [Point, Point]) => {
  const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const along =
    length === 0
      ? 0
      : Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length))
  return Math.hypot(point.x - a.x - along * (b.x - a.x), point.y - a.y - along * (b.y - a.y))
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

  it("puts each step badge beside its own link and clear of every other", () => {
    const badges = drawn.filter(({ name }) => / step \d+$/.test(name))
    expect(badges).toHaveLength(links.length)
    for (const badge of badges) {
      const centre = { x: badge.box.x + badge.box.w / 2, y: badge.box.y + badge.box.h / 2 }
      const reach = badge.box.w / 2
      const own = links.find(({ name }) => badge.name.startsWith(`${name} step`))!
      const near = (link: Placed) => Math.min(...runs(link.points).map((run) => away(centre, run)))
      expect(near(own), `${badge.name} on its own link`).toBeLessThanOrEqual(reach + 8)
      for (const other of links.filter((each) => each !== own))
        expect(near(other), `${badge.name} clear of ${other.name}`).toBeGreaterThan(reach)
    }
  })
})

describe("ci-cd-pipeline slide", () => {
  const drawn = placed("ci-cd-pipeline", {})
  const rules = drawn.filter(({ name }) => name.startsWith("Lane rule"))

  it("draws the lane boundary as one hairline that no card touches", () => {
    expect(rules.length).toBeGreaterThan(0)
    for (const { box } of rules) expect(box.h).toBeLessThanOrEqual(2)
    const cards = ["Image build", "Unit tests", "Image scan", "Staging", "Production"].map(
      (card) => drawn.find(({ name }) => name === card)!.box,
    )
    for (const { box: rule } of rules)
      for (const card of cards) {
        const overlapsAcross = rule.x < card.x + card.w && card.x < rule.x + rule.w
        if (overlapsAcross) expect(rule.y < card.y - 8 || rule.y > card.y + card.h + 8, "rule beside a card").toBe(true)
      }
  })

  it("names each lane in plain text beside its cards", () => {
    expect(drawn.some(({ name }) => name === "Lane 1 owner")).toBe(false)
    const [staging, production] = ["Lane 1", "Lane 2"].map((lane) => drawn.find(({ name }) => name === lane)!.box)
    const [build] = drawn.filter(({ name }) => name === "Build")
    expect(staging!.x + staging!.w).toBeLessThanOrEqual(build!.box.x)
    expect(production!.y).toBeGreaterThan(staging!.y)
  })
})
