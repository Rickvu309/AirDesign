import * as doom from "@airdesign/doom"
import { afterEach, expect, it, vi } from "vitest"

const drawing = vi.hoisted(() => ({ always: false }))
vi.mock("./catalog/index.js", async (original) => {
  const real = await original<typeof import("./catalog/index.js")>()
  return {
    ...real,
    definitionNamed: (name: string) => {
      const definition = real.definitionNamed(name)
      return definition === undefined || !drawing.always ? definition : { ...definition, prints: undefined }
    },
  }
})

const { block, placementRules, startRules, studioPrints, style, styles } = await import("./index.js")
const { figure } = await import("./blocks/explain/figure/block.js")
const { blockNotes } = await import("./noted-blocks.js")
const { layOutFromDrafts, layOutFromPrints } = await import("./testing/index.js")

let minted = 0
const rules = {
  mint: () => doom.nodeId(`s:${String((minted += 1))}`),
  placement: placementRules,
  starts: startRules,
}
const theme = style("consulting")!.theme

const materials = [
  { name: "Metal", finish: "steel" },
  { name: "Paint", finish: "enamel" },
]

const slider = (azimuth: number) => ({
  title: "How the slider travels",
  studio: {
    materials,
    dimensions: [{ from: { on: "Rail", at: [-60, 0, 0] }, to: { on: "Rail", at: [60, 0, 0] }, value: 120, unit: "mm" }],
  },
  parts: [
    { name: "Rail", material: "Metal", shape: { kind: "box", size: [120, 6, 4] } },
    { name: "Slider", material: "Paint", shape: { kind: "box", size: [20, 12, 8] }, at: [10, 0, 6] },
  ],
  camera: { azimuth, elevation: 25 },
  highlight: "Slider",
  pins: [
    { on: "Rail", label: "Ground rail" },
    { on: "Slider", label: "Moving slider" },
  ],
})

function deckWith(figures: readonly object[], room = { w: 1200, h: 560 }) {
  const grown = doom.doomFromTree({ theme, slides: figures.map(() => ({ children: [] })) })
  const { size } = doom.deckOf(grown.doom)
  return changed(
    grown.doom,
    figures.map((props, at) => ({
      op: "paste" as const,
      parent: grown.slides[at]!,
      piece: block("figure", props, { theme, size, room }),
      box: { x: 80, y: 200 },
    })),
  ).after
}

function changed(fold: doom.Doom, intents: readonly doom.Intent[]) {
  const made = doom.intentWrites(fold, intents, rules)
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made
}

const afterRestart = (fold: doom.Doom) =>
  doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(fold)).replaceAll('"azimuth":3', '"azimuth":13')))!

function countingDrawings() {
  const drawn = { count: 0 }
  studioPrints.awayFrom(() => ({
    held: () => undefined,
    hold: () => {},
    away: () => {
      drawn.count += 1
      return false
    },
  }))
  return drawn
}

afterEach(layOutFromPrints)

it("draws no figure again for a new accent, new colors or the House style, and writes only the deck's theme", () => {
  layOutFromDrafts()
  const fold = afterRestart(
    deckWith([31, 32, 33].map((azimuth) => ({ ...slider(azimuth), title: "", studio: { materials } }))),
  )
  const drawn = countingDrawings()
  const house = style("house")!.theme
  for (const look of [
    { colors: { accent1: theme.colors.accent2 } },
    { colors: { background: theme.colors.text, text: theme.colors.background } },
    { theme: house },
  ])
    expect(changed(fold, [{ op: "variables", ...look }]).writes.map(({ prop }) => prop)).toEqual(["theme"])
  expect(drawn.count).toBe(0)
})

it("reads a deck's advice without drawing its figures", () => {
  layOutFromDrafts()
  const fold = afterRestart(deckWith([37, 38].map(slider)))
  const drawn = countingDrawings()
  expect(
    blockNotes(
      fold,
      [...fold.nodes.values()].flatMap(({ id, type }) => (type === "slide" ? [id] : [])),
    ),
  ).toEqual([])
  expect(drawn.count).toBe(0)
})

it("draws a figure whose labels the new look moves", () => {
  layOutFromDrafts()
  const fold = afterRestart(deckWith([slider(34)]))
  const drawn = countingDrawings()
  const { writes } = changed(fold, [{ op: "variables", values: { "space.300": 26 } }])
  expect(drawn.count).toBe(1)
  expect(writes.some(({ prop }) => prop === "fills")).toBe(true)
})

it("builds a figure with no realistic picture once in the old look and once in the new", () => {
  const builds = vi.spyOn(figure, "build")
  const technical = { pins: [{ on: "Workpiece", label: "Workpiece" }] }
  for (const stored of [technical, { ...technical, studio: {} }]) {
    const fold = deckWith([stored])
    builds.mockClear()
    const { writes } = changed(fold, [{ op: "variables", values: { "space.300": 26 } }])
    expect(writes.length).toBeGreaterThan(1)
    expect(builds).toHaveBeenCalledTimes(2)
  }
  builds.mockRestore()
})

it("writes for every look what drawing each figure again would write", { timeout: 60_000 }, () => {
  layOutFromDrafts()
  const { title: _title, highlight: _highlight, ...plain } = slider(36)
  const long = "A slider that carries its load along the whole ground rail"
  const fold = deckWith([
    slider(35),
    plain,
    { ...plain, studio: { materials }, pins: [{ on: "Slider", label: long }] },
    { ...plain, studio: { materials }, pins: [] },
  ])
  const looks: readonly Omit<Extract<doom.Intent, { op: "variables" }>, "op">[] = [
    ...styles.map(({ theme }) => ({ theme })),
    { colors: { background: theme.colors.text, text: theme.colors.background } },
    { fonts: { body: "Lora", heading: "Lora" } },
    ...[
      "space.100",
      "space.200",
      "space.300",
      "space.500",
      "gap.group",
      "sizing.figure.label.w",
      "sizing.figure.pad",
    ].map((name) => ({ values: { [name]: 37 } })),
    { values: { "part.leader-line.weight": 3 } },
    { size: { w: 1440, h: 1080 } },
  ]
  const written = (look: (typeof looks)[number], always: boolean) => {
    drawing.always = always
    minted = 1_000
    const { writes } = changed(fold, [{ op: "variables", ...look }])
    drawing.always = false
    return writes
  }
  const moved = looks.map((look) => {
    const writes = written(look, false)
    expect(writes).toEqual(written(look, true))
    return writes.length > 1
  })
  expect(new Set(moved)).toEqual(new Set([true, false]))
})
