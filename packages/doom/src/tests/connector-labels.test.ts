import { describe, expect, it } from "vitest"
import type { Doom, Landed, Write } from "../model/doom.js"
import { doomFromTree } from "../history/doom-tree.js"
import { foldToJson, readFold } from "../model/fold-json.js"
import type { NodeId } from "../model/ids.js"
import { type Landing, land } from "../history/land.js"
import { propOf } from "../model/doom-walk.js"
import { isRefusal } from "../model/refusal.js"
import { card, cardSize, corpus, drags, link, linkName, slideOf } from "../testing/connector-corpus.js"
import { measureLabels } from "../testing/connector-measure.js"
import { measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { layoutProblems } from "../findings/layout-problems.js"
import { rules } from "../testing/problem-rules.js"
import { starts } from "../testing/start-rules.js"
import { undo } from "../history/undo.js"

const person = { kind: "person" as const, id: "p" }
const by = { author: person, once: "drag", measure, starts }
const undoBy = { author: person, once: "undo", measure, owned: new Set<never>() }

function landed(fold: Doom, writes: readonly Write[]): { readonly after: Doom; readonly step: Landed } {
  const landing: Landing | ReturnType<typeof land> = land(fold, writes, by)
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { after: landing.after, step: { ...landing.edit, rev: landing.after.rev } }
}

function undone(fold: Doom, step: Landed, before: Doom) {
  const result = undo(fold, { step, before }, { ...undoBy, once: `undo ${String(fold.rev)}` })
  if (isRefusal(result)) throw new Error(JSON.stringify(result))
  return { after: result.after, step: { ...result.edit, rev: result.after.rev } }
}

const moved = (doom: Doom, card: NodeId, by: { readonly x: number; readonly y: number }): Write => {
  const box = propOf(doom.nodes.get(card), "box")!
  return { node: card, prop: "box", value: { ...box, x: box.x + by.x, y: box.y + by.y } }
}

const reloaded = (doom: Doom) => readFold(JSON.parse(JSON.stringify(foldToJson(doom))))!

function journey(index: number) {
  const diagram = corpus[index]!
  const grown = doomFromTree({ theme: plainTheme, slides: [slideOf(diagram)] })
  const slide = grown.slides[0]!
  const { both, start, end } = diagram.drags ?? drags
  const steps = diagram.links.flatMap((each) => {
    const [from, to] = [grown.ids[each.from]!, grown.ids[each.to]!]
    return [
      {
        name: `${linkName(each)}: both ends`,
        writes: (doom: Doom) => [moved(doom, from, both), moved(doom, to, both)],
      },
      { name: `${linkName(each)}: start alone`, writes: (doom: Doom) => [moved(doom, from, start)] },
      { name: `${linkName(each)}: end alone`, writes: (doom: Doom) => [moved(doom, to, end)] },
    ]
  })
  const states = steps.flatMap(({ name, writes }) => {
    const base = grown.doom
    const dragged = landed(base, writes(base))
    const back = undone(dragged.after, dragged.step, base)
    const again = undone(back.after, back.step, dragged.after)
    const offline = landed(reloaded(base), dragged.step.writes)
    return [
      { name: `${name}, dragged`, doom: dragged.after, same: dragged.after },
      { name: `${name}, undone`, doom: back.after, same: base },
      { name: `${name}, redone`, doom: again.after, same: dragged.after },
      { name: `${name}, reloaded`, doom: reloaded(dragged.after), same: dragged.after },
      { name: `${name}, replayed offline`, doom: offline.after, same: dragged.after },
    ]
  })
  return { slide, steps: [{ name: "as built", doom: grown.doom, same: grown.doom }, ...states] }
}

function tally(index: number) {
  const { slide, steps } = journey(index)
  const count = { labels: 0, offRoute: 0, moved: 0, overCards: 0, overLabels: 0, failing: [] as string[] }
  for (const { name, doom, same } of steps) {
    const { labels, overCards, overLabels } = measureLabels(doom, slide, measure)
    const plates = measureLabels(same, slide, measure).labels.map((label) => label.plate)
    const offRoute = labels.filter((label) => label.offRoute > 1).length
    const moved = labels.filter((label, at) => JSON.stringify(label.plate) !== JSON.stringify(plates[at])).length
    count.labels += labels.length
    count.offRoute += offRoute + Math.max(0, corpus[index]!.links.length - labels.length)
    count.moved += moved
    count.overCards += overCards.length
    count.overLabels += overLabels.length
    if (offRoute + moved + overCards.length + overLabels.length > 0) count.failing.push(name)
  }
  return count
}

describe("Corpus 2: connector labels between service cards", () => {
  it.each(corpus.map((diagram, at) => [diagram.name, at] as const))(
    "keeps every label on its connector and off every card and label in %s",
    (_, index) => {
      const { labels, ...faults } = tally(index)
      expect(labels).toBeGreaterThan(0)
      expect(faults).toEqual({ offRoute: 0, moved: 0, overCards: 0, overLabels: 0, failing: [] })
    },
  )
})

describe("a connector label with no clear spot on its route", () => {
  const zone = (children: readonly ReturnType<typeof card>[]) => ({
    type: "frame" as const,
    name: "VPC",
    props: {
      box: spot(40, 40, 1200, 600),
      strokes: [{ kind: "solid" as const, color: { var: "accent1" as const } }],
      stroke: { weight: 2, align: "inside" as const, dash: "dash" as const },
    },
    children,
  })

  it("stays centred between cards nested in a zone and reports the card it covers", () => {
    const sqs = { from: "Web", to: "Queue", says: "SQS async", route: "straight" as const }
    const grown = doomFromTree({
      theme: plainTheme,
      slides: [{ children: [zone([card("Web", 100, 200, "aws/ecs"), card("Queue", 400, 200, "aws/sqs")]), link(sqs)] }],
    })
    const [label] = measureLabels(grown.doom, grown.slides[0]!, measure).labels
    expect(label?.offShare).toBeLessThan(1)
    expect(layoutProblems(grown.doom, grown.slides, measure, rules)).toEqual([
      { code: "overlap", node: grown.ids[linkName(sqs)], with: grown.ids["Web"], area: expect.any(Object) },
      { code: "line-crosses-text", node: grown.ids[linkName(sqs)], with: grown.ids[linkName(sqs)] },
    ])
  })

  it("reports two labels that cannot both fit on one route once", () => {
    const links = [
      { from: "Web", to: "Queue", says: "SQS async", route: "straight" as const, along: [0.45, 0.45] as const },
      { from: "Web", to: "Queue", says: "gRPC", route: "straight" as const, along: [0.55, 0.55] as const },
    ]
    const grown = doomFromTree({
      theme: plainTheme,
      slides: [
        { children: [card("Web", 100, 200, "aws/ecs"), card("Queue", 480, 200, "aws/sqs"), ...links.map(link)] },
      ],
    })
    expect(layoutProblems(grown.doom, grown.slides, measure, rules)).toEqual([
      {
        code: "overlap",
        node: grown.ids[linkName(links[0]!)],
        with: grown.ids[linkName(links[1]!)],
        area: expect.any(Object),
      },
    ])
  })
})

describe("a connector label that covers nothing", () => {
  const https = { from: "Web", to: "Queue", says: "HTTPS", route: "straight" as const }
  const cards = [card("Web", 100, 200, "aws/ecs"), card("Queue", 800, 200, "aws/sqs")]
  const plateOn = (children: readonly ReturnType<typeof card>[]) => {
    const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [...children, link(https)] }] })
    return measureLabels(grown.doom, grown.slides[0]!, measure).labels[0]!.plate
  }

  it.each([
    ["above", -1],
    ["below", 1],
  ] as const)("keeps its spot when a card sits 3 px %s its plate", (_, side) => {
    const alone = plateOn(cards)
    const y = side < 0 ? alone.y - 3 - cardSize.h : alone.y + alone.h + 3
    expect(plateOn([...cards, card("Audit", alone.x - 40, y, "aws/s3")])).toEqual(alone)
  })
})

describe("a connector label on a line that enters a zone", () => {
  const vpc = (x: number, children: readonly ReturnType<typeof card>[]) => ({
    type: "frame" as const,
    name: "VPC",
    props: {
      box: spot(x, 40, 600, 400),
      strokes: [{ kind: "solid" as const, color: { var: "text2" as const } }],
      stroke: { weight: 2, align: "inside" as const, dash: "dash" as const },
    },
    children,
  })
  const https = { from: "Users", to: "API", says: "HTTPS", route: "straight" as const }
  const drawn = (zoneX: number) => {
    const grown = doomFromTree({
      theme: plainTheme,
      slides: [
        {
          children: [card("Users", 100, 200, "aws/users"), vpc(zoneX, [card("API", 200, 160, "aws/elb")]), link(https)],
        },
      ],
    })
    const zone = propOf(grown.doom.nodes.get(grown.ids["VPC"]!), "box")!
    const { plate } = measureLabels(grown.doom, grown.slides[0]!, measure).labels[0]!
    return { grown, zone, plate }
  }

  it("moves off the dashed edge of the zone that holds its end, so it sits wholly outside or inside", () => {
    const { grown, zone, plate } = drawn(540)
    const outside = plate.x + plate.w <= zone.x
    const inside = plate.x >= zone.x && plate.x + plate.w <= zone.x + zone.w
    expect(outside || inside).toBe(true)
    expect(layoutProblems(grown.doom, grown.slides, measure, rules)).toEqual([])
  })

  it("keeps its spot when it already sits wholly outside the zone", () => {
    const { plate } = drawn(700)
    expect(plate.x + plate.w / 2).toBeCloseTo((340 + 900) / 2, 0)
  })
})
