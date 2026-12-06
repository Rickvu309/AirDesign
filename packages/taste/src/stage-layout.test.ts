import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, resolvedTree } from "./blocks/index.js"
import { headingIcons } from "./blocks/stage-icons.js"
import { stageLayout } from "./blocks/stage-layout.js"
import type { ZoneLink } from "./blocks/zone-links.js"
import { lineProblems } from "./line-problems.js"
import { kitFor } from "./parts/index.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./styles.js"
import { formats, variablesOf } from "./variables.js"

const parts = [
  { name: "Orders", layer: "Collect", lane: "Primary" },
  { name: "Returns", layer: "Collect", lane: "Secondary" },
  { name: "Check schema", layer: "Clean", lane: "Primary" },
  { name: "Check keys", layer: "Clean", lane: "Secondary" },
  { name: "Order facts", layer: "Serve", lane: "Primary" },
].map((part) => ({ ...part, type: "Service", technology: "Glue", does: "Checks rows" }))

const link = (from: string, to: string, says = "Reads rows"): ZoneLink => ({ from, to, says, over: "SQL" })

const { theme } = styles[0]!
const { size } = formats[0]!
const kit = kitFor({ name: "stage-fixture" }, { theme, variables: variablesOf(theme, size) })
const refuse = (field: string, note: string): never => {
  throw new Error(`${field}: ${note}`)
}

function drawing(links: readonly ZoneLink[], elements = parts, extra: Partial<Parameters<typeof stageLayout>[0]> = {}) {
  const { child, lanes } = stageLayout({ parts: elements, links, refuse, ...extra }, kit)
  const tree = resolvedTree("stage-fixture", child, { theme, size })
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const slide = slides[0]!
  const measure = doom.measureWith({})
  const layers = doom.resolveSlide(fold, slide, measure)
  expect(lineProblems(fold, layers)).toEqual([])
  expect(doom.slideLayoutProblems(fold, slide, layers, measure, problemRules)).toEqual([])
  const system = layers[0]!
  const nameOf = (layer: doom.Resolved) => doom.propOf(fold.nodes.get(doom.readNodeId(layer.id)!), "name")
  const named = (name: string) => system.children.find((layer) => nameOf(layer) === name)!
  const within = (
    layer: doom.Resolved,
    x: number,
    y: number,
  ): readonly (readonly [doom.Resolved, number, number])[] => [
    [layer, x + layer.box.x, y + layer.box.y],
    ...layer.children.flatMap((child) => within(child, x + layer.box.x, y + layer.box.y)),
  ]
  const placedAt = (name: string) => {
    const [layer, x, y] = system.children
      .flatMap((child) => within(child, 0, 0))
      .find(([each]) => nameOf(each) === name)!
    return { ...layer.box, x, y }
  }
  return { lanes, named, placedAt }
}

describe("stage columns", () => {
  it("routes between rows on a single x channel, entering from the side", () => {
    const { lanes, named } = drawing([link("Returns", "Check schema")])
    const { axis, at } = lanes.get("Returns to Check schema")![0]!
    expect(axis).toBe("x")
    const from = named("Collect").box
    const to = named("Clean").box
    expect(at).toBeGreaterThan(from.x + from.w)
    expect(at).toBeLessThan(to.x)
    const { geometry, box } = named("Returns to Check schema")
    if (geometry?.kind !== "line") throw new Error("Expected a line")
    const [start, first, second, end] = geometry.points
    expect(geometry.points).toHaveLength(4)
    expect(start!.y).toBe(first!.y)
    expect(first!.x + box.x).toBeCloseTo(at)
    expect(first!.x).toBe(second!.x)
    expect(second!.y).toBe(end!.y)
    expect(geometry.label).toBeDefined()
    expect(geometry.over).toBeUndefined()
  })

  it("keeps links sharing a gutter in separate, evenly spaced lanes", () => {
    const { lanes, named } = drawing([link("Orders", "Check schema"), link("Returns", "Check keys")])
    const from = named("Collect").box
    const right = from.x + from.w
    const left = named("Clean").box.x
    const positions = [...lanes.values()].map(([channel]) => channel!.at).toSorted((a, b) => a - b)
    expect(positions[0]).toBeGreaterThan(right)
    expect(positions[1]).toBeLessThan(left)
    expect(positions[1]).toBeGreaterThan(positions[0]!)
    expect((positions[0]! + positions[1]!) / 2).toBeCloseTo((right + left) / 2)
  })

  it("drops a link straight down to the next card in its stage when the block allows it", () => {
    const links = [link("Orders", "Returns", "Promotes the build"), link("Returns", "Check keys")]
    expect(() => stageLayout({ parts, links, refuse }, kit)).toThrow("must join neighbouring stages")
    const { named } = drawing(links, parts, { drops: true })
    const stage = named("Collect")
    const { geometry, box } = named("Orders to Returns")
    if (geometry?.kind !== "line") throw new Error("Expected a drop")
    expect(geometry.points).toHaveLength(2)
    const [start, end] = geometry.points
    expect(start!.x).toBe(end!.x)
    expect(start!.x + box.x).toBeCloseTo(stage.box.x + stage.box.w / 2)
    expect(end!.y).toBeGreaterThan(start!.y)
    expect(geometry.label).toBeDefined()
    expect(geometry.over).toBeUndefined()
  })

  it("widens a gutter to hold its labels in a block's own line count", () => {
    const links = [link("Orders", "Check schema", "Reads every order row")]
    const gutter = (labelLines?: number) => {
      const own = { width: 1400, gutterLimit: 220, ...(labelLines === undefined ? {} : { labelLines }) }
      const { child } = stageLayout({ parts, links, refuse, ...own }, kit)
      const [collect, clean] = child.children.map((each) => each.props?.box as { x: number; w: number })
      return clean!.x - collect!.x - collect!.w
    }
    expect(gutter(2)).toBeGreaterThan(gutter())
  })

  it("names each lane in plain text and breaks the rule between lanes around a drop's label", () => {
    const links = [link("Orders", "Returns", "Promotes the build"), link("Returns", "Check keys")]
    const { named } = drawing(links, parts, { drops: true, laneBands: true })
    expect(named("Lane 1").box.w).toBeLessThan(named("Collect").box.x)
    const rules = ["Lane rule 1.1", "Lane rule 1.2"].map((name) => named(name).box)
    const drop = named("Orders to Returns")
    expect(rules[0]!.x + rules[0]!.w).toBeLessThan(drop.box.x + drop.box.w / 2)
    expect(rules[1]!.x).toBeGreaterThan(drop.box.x + drop.box.w / 2)
  })

  it("refuses a drop inside one lane", () => {
    const stacked = [...parts, { ...parts[0]!, name: "Refunds" }]
    expect(() => stageLayout({ parts: stacked, links: [link("Orders", "Refunds")], refuse, drops: true }, kit)).toThrow(
      "Orders to Refunds: a link inside one stage joins a card to the card straight below it. Best: leave Refunds out, with every link to it, and name it in the does of Orders. Or put Refunds in lane Secondary, the lane after Orders",
    )
  })

  it("refuses a drop that would pass another card in its stage", () => {
    const stacked = [...parts, { ...parts[0]!, name: "Refunds", lane: "Secondary" }]
    expect(() => stageLayout({ parts: stacked, links: [link("Orders", "Refunds")], refuse, drops: true }, kit)).toThrow(
      "Orders to Refunds: a link inside one stage joins a card to the card straight below it",
    )
  })

  it("takes a loop under every row on a single y channel", () => {
    const { lanes, named } = drawing([link("Check keys", "Returns", "Retries rows")])
    const { axis, at } = lanes.get("Check keys to Returns")![0]!
    const { geometry, box } = named("Check keys to Returns")
    if (geometry?.kind !== "line") throw new Error("Expected a loop")
    const stage = named("Clean").box
    expect(axis).toBe("y")
    expect(at).toBeGreaterThan(stage.y + stage.h)
    const [start, first, second, end] = geometry.points
    expect(geometry.points).toHaveLength(4)
    expect(start!.x).toBe(first!.x)
    expect(first!.y + box.y).toBeCloseTo(at)
    expect(first!.y).toBe(second!.y)
    expect(second!.x).toBe(end!.x)
  })

  it("takes a block's own card floor, inset, gutter limit and row gap", () => {
    const own = { cardFloor: 200, inset: 12, gutterLimit: 160, rowGap: 16 }
    const links = [
      link("Orders", "Check schema"),
      link("Returns", "Check keys"),
      link("Check schema", "Order facts", "Reconciles rows"),
    ]
    expect(() => stageLayout({ parts, links, refuse, width: 1200 }, kit)).toThrow(
      /shorten "Reconciles rows" on Check schema to Order facts to two words/,
    )
    const { child } = stageLayout({ parts, links, refuse, width: 1200, ...own }, kit)
    const tree = resolvedTree("stage-fixture", child, { theme, size })
    const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
    const layers = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))
    const named = (name: string) =>
      layers[0]!.children.find((layer) => doom.propOf(fold.nodes.get(doom.readNodeId(layer.id)!), "name") === name)!
    const [collect, clean] = [named("Collect").box, named("Clean").box]
    const gutter = clean.x - collect.x - collect.w
    expect(collect.w - 2 * own.inset).toBeGreaterThanOrEqual(own.cardFloor)
    expect(gutter).toBeLessThanOrEqual(own.gutterLimit)
    const find = (layer: doom.Resolved, name: string): doom.Resolved | undefined =>
      doom.propOf(fold.nodes.get(doom.readNodeId(layer.id)!), "name") === name
        ? layer
        : layer.children.map((each) => find(each, name)).find((found) => found !== undefined)
    const top = find(named("Collect"), "Orders")!
    const below = find(named("Collect"), "Returns")!
    expect(below.box.y - top.box.y - top.box.h).toBe(own.rowGap)
    expect(lineProblems(fold, layers)).toEqual([])
  })

  it("keeps a shorter return above a longer return from the same card", () => {
    const { lanes } = drawing([
      link("Order facts", "Returns", "Retries rows"),
      link("Order facts", "Check keys", "Retries keys"),
    ])
    expect(lanes.get("Order facts to Check keys")![0]!.at).toBeLessThan(lanes.get("Order facts to Returns")![0]!.at)
  })

  it("names a fix when a forward link skips a stage or stays in one", () => {
    expect(() => drawing([link("Orders", "Order facts")])).toThrow(/Orders to Order facts.*neighbouring stages/)
    expect(() => drawing([link("Orders", "Returns")])).toThrow(/Orders to Returns.*neighbouring stages/)
  })

  it("names the card to move when a loop starts or ends above another card", () => {
    const oneLane = parts.map((part) => ({ ...part, lane: "" }))
    expect(() => drawing([link("Check schema", "Returns")], oneLane)).toThrow(/move Check schema.*bottom/)
    expect(() => drawing([link("Check keys", "Orders")], oneLane)).toThrow(/move Orders.*bottom/)
  })

  it("asks what a link moves when says is only a verb", () => {
    expect(() => drawing([link("Returns", "Check schema", "Reads")])).toThrow(/Returns to Check schema.*two words/)
  })

  it("uses the available width while keeping the title and key centred over the stages", () => {
    function inRoom(w: number) {
      const tree = block("data-pipeline", {}, { theme, size, room: { w } })
      const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
      const [root] = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))
      const [title, system, key] = root!.children
      const centre = ({ x, w }: Pick<doom.Props["box"], "x" | "w">) => x + w / 2
      for (const child of [title!, system!, key!]) expect(centre(child.box)).toBeCloseTo(w / 2, 0)
      const [left, middle] = system!.children
      return { card: left!.box.w, gutter: middle!.box.x - left!.box.x - left!.box.w }
    }
    const narrow = inRoom(1248)
    const wide = inRoom(1680)
    expect(wide.card).toBeGreaterThan(narrow.card)
    expect(wide.gutter).toBeGreaterThanOrEqual(narrow.gutter)
    expect(wide.gutter).toBeLessThanOrEqual(115)
  })

  it("places four stages on a wide slide and asks the author to split them on a standard slide", () => {
    const elements = [
      ...parts.map(({ lane: _lane, ...part }) => ({
        ...part,
        type: part.layer === "Clean" ? "Job" : "Dataset",
      })),
      { name: "Return facts", layer: "Serve", type: "Dataset", technology: "S3", does: "Daily returns" },
      { name: "Sales mart", layer: "Publish", type: "Dataset", technology: "S3", does: "Daily orders" },
    ]
    const flows = [
      link("Orders", "Check schema"),
      link("Returns", "Check keys"),
      link("Check schema", "Order facts"),
      link("Check keys", "Return facts"),
      link("Order facts", "Sales mart"),
    ]
    const input = { elements, links: flows }
    expect(() => block("data-pipeline", input, { theme, size })).not.toThrow()
    expect(() => block("data-pipeline", input, { theme, size: formats[1]!.size })).toThrow(/3 stages.*split it/i)
  })

  it("keeps every link's whole route visible around its own label", () => {
    const run = kit.number("{sizing.stageLayout.labelRun}")
    for (const { size: room } of formats) {
      for (const style of styles) {
        const tree = block("data-pipeline", {}, { theme: style.theme, size: room })
        const { doom: fold, slides } = doom.doomFromTree({
          theme: style.theme,
          size: room,
          slides: [{ children: [tree] }],
        })
        const [, system] = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))[0]!.children
        const lines = system!.children.filter(({ geometry }) => geometry?.kind === "line")
        expect(lines).toHaveLength(5)
        for (const { geometry } of lines) {
          if (geometry?.kind !== "line" || geometry.label === undefined) throw new Error("Expected a labelled line")
          const plate = geometry.label
          const name = `${style.name} ${String(room.w)}: ${geometry.points.map(({ x, y }) => `${x},${y}`).join(" ")}`
          for (const [from, to] of geometry.points
            .slice(1)
            .map((end, index) => [geometry.points[index]!, end] as const)) {
            const vertical = from.x === to.x
            const along = vertical ? [from.y, to.y] : [from.x, to.x]
            const across = vertical ? from.x : from.y
            const [low, high] = vertical ? [plate.x, plate.x + plate.w] : [plate.y, plate.y + plate.h]
            const [start, end] = vertical ? [plate.y, plate.y + plate.h] : [plate.x, plate.x + plate.w]
            const [a, b] = [Math.min(...along), Math.max(...along)]
            if (across <= low || across >= high || end <= a || start >= b) continue
            expect(start - a, name).toBeGreaterThanOrEqual(run)
            expect(b - end, name).toBeGreaterThanOrEqual(run)
          }
        }
      }
    }
  })

  it("joins a link to the middle of a stage frame and returns a loop from the frame's bottom", () => {
    const oneLane = parts.map((part) => ({ ...part, lane: "" })).filter(({ name }) => name !== "Returns")
    const { named, placedAt } = drawing(
      [link("Clean", "Order facts", "Sends rows"), link("Clean", "Orders", "Retries rows")],
      oneLane,
    )
    const clean = placedAt("Clean")
    const top = placedAt("Check schema")
    const bottom = placedAt("Check keys")
    const forward = named("Clean to Order facts")
    const loop = named("Clean to Orders")
    if (forward.geometry?.kind !== "line" || loop.geometry?.kind !== "line") throw new Error("Expected lines")
    const start = forward.geometry.points[0]!
    expect(forward.box.x + start.x).toBeCloseTo(clean.x + clean.w)
    expect(forward.box.y + start.y).toBeCloseTo((top.y + bottom.y + bottom.h) / 2, 0)
    const first = loop.geometry.points[0]!
    expect(loop.box.y + first.y).toBeCloseTo(clean.y + clean.h)
  })

  it("writes each stage note above its cards and starts every column's cards on one row", () => {
    const notes = new Map([["Clean", "Schema checked daily\nKeys checked hourly"]])
    const { placedAt } = drawing([link("Orders", "Check schema")], parts, { notes })
    const note = placedAt("Clean note")
    const card = placedAt("Check schema")
    expect(note.y + note.h).toBeLessThan(card.y)
    expect(placedAt("Orders").y).toBe(card.y)
  })

  it("moves an icon every card in a stage shares into the stage heading", () => {
    const { parts: carded, icons } = headingIcons([
      { name: "A", layer: "One", type: "Queue", technology: "SQS", does: "", icon: "aws/sqs" },
      { name: "B", layer: "One", type: "Queue", technology: "SQS", does: "", icon: "aws/sqs" },
      { name: "C", layer: "Two", type: "Worker", technology: "Lambda", does: "", icon: "aws/lambda" },
      { name: "D", layer: "Two", type: "Worker", technology: "ECS", does: "", icon: "aws/ecs" },
    ])
    expect(icons.get("One")).toBe("aws/sqs")
    expect(icons.get("Two")).toBe("")
    expect(carded.map(({ icon }) => icon)).toEqual(["", "", "aws/lambda", "aws/ecs"])
  })

  const loop = [
    { name: "Data v12", layer: "Collect", lane: "Build" },
    { name: "Trainer", layer: "Train", lane: "Build" },
    { name: "Monitor", layer: "Train", lane: "Run" },
    { name: "Registry", layer: "Ship", lane: "Build" },
    { name: "Endpoint", layer: "Ship", lane: "Run" },
  ].map((part) => ({ ...part, type: "Service", technology: "", does: "Checks rows" }))
  const loopLinks = [
    link("Data v12", "Trainer"),
    link("Trainer", "Registry"),
    link("Registry", "Endpoint", "Model v8"),
    link("Endpoint", "Monitor", "Logs rows"),
    link("Monitor", "Trainer", "Drift alert"),
  ]

  it("turns down and up inside a stage, and runs back level across a gutter, when turns are on", () => {
    const { lanes, named } = drawing(loopLinks, loop, { turns: true })
    const line = (name: string) => {
      const { geometry, box } = named(name)
      if (geometry?.kind !== "line" || geometry.label === undefined) throw new Error(`Expected a labelled ${name}`)
      return { points: geometry.points.map(({ x, y }) => ({ x: x + box.x, y: y + box.y })), label: geometry.label }
    }
    for (const name of ["Registry to Endpoint", "Monitor to Trainer"]) {
      const { points } = line(name)
      expect(new Set(points.map(({ x }) => Math.round(x))).size, name).toBe(1)
      expect(lanes.get(name), name).toEqual([])
    }
    const down = line("Registry to Endpoint").points
    expect(down.at(-1)!.y).toBeGreaterThan(down[0]!.y)
    const up = line("Monitor to Trainer").points
    expect(up.at(-1)!.y).toBeLessThan(up[0]!.y)
    const back = line("Endpoint to Monitor").points
    expect(new Set(back.map(({ y }) => Math.round(y))).size).toBe(1)
    expect(back.at(-1)!.x).toBeLessThan(back[0]!.x)
  })

  it("keeps the turn and level-return rules for layouts without turns", () => {
    expect(() => drawing(loopLinks, loop)).toThrow(/Registry to Endpoint.*neighbouring stages/)
    expect(() => drawing([link("Endpoint", "Trainer", "Drift alert")], loop, { turns: true })).toThrow(
      /move Trainer.*bottom/,
    )
  })

  it("names the link whose label cannot fit in the body", () => {
    const says =
      "Reads the entire international transactions stream and reconciles each payment line against the invoice dataset ".repeat(
        10,
      )
    expect(() => drawing([link("Returns", "Check schema", says)])).toThrow(
      /shorten ".+" on Returns to Check schema to \d+ characters/,
    )
  })
})
