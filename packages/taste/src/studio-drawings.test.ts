import * as doom from "@airdesign/doom"
import { beforeEach, expect, it, vi } from "vitest"

const checked = vi.hoisted(() => ({ parts: 0, pins: 0 }))
vi.mock(import("./families/figures/index.js"), async (original) => {
  const real = await original()
  return {
    ...real,
    studioRead: (...given) => ((checked.parts += 1), real.studioRead(...given)),
    pinPointNotes: (...given) => ((checked.pins += 1), real.pinPointNotes(...given)),
  }
})

const { block, placementRules, startRules, studioPrints, style } = await import("./index.js")
const { figureProblems } = await import("./figure-problems.js")

const drawn: number[] = []
studioPrints.awayFrom(() => ({
  held: () => undefined,
  hold: () => {},
  away: (key) => {
    drawn.push((JSON.parse(key) as ReturnType<typeof bar>).camera.azimuth)
    return false
  },
}))

let minted = 0
const rules = {
  mint: () => doom.nodeId(`k:${String((minted += 1))}`),
  placement: placementRules,
  starts: startRules,
}
const theme = style("consulting")!.theme

const bar = (azimuth: number, label = "Bar") => ({
  studio: { materials: [{ name: "Metal", finish: "steel" }] },
  parts: [{ name: "Bar", material: "Metal", shape: { kind: "box", size: [120, 2, 2] } }],
  camera: { azimuth, elevation: 5 },
  pins: [{ on: "Bar", label, at: [0, 0, 1] }],
})

function deckWith(figures: readonly ReturnType<typeof bar>[]) {
  const grown = doom.doomFromTree({ theme, slides: figures.map(() => ({ children: [] })) })
  const { size } = doom.deckOf(grown.doom)
  const placed = doom.intentWrites(
    grown.doom,
    figures.map((props, at) => ({
      op: "paste" as const,
      parent: grown.slides[at]!,
      piece: block("figure", props, { theme, size, room: { w: 1200, h: 700 } }),
      box: { x: 80, y: 200 },
    })),
    rules,
  )
  if (doom.isRefusal(placed)) throw new Error(JSON.stringify(placed))
  return { fold: placed.after, slides: grown.slides }
}

const asPostgresKeepsIt = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(asPostgresKeepsIt)
    : typeof value === "object" && value !== null
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1))
            .map(([key, each]) => [key, asPostgresKeepsIt(each)]),
        )
      : value

const readBack = (fold: doom.Doom) =>
  doom.readFold(asPostgresKeepsIt(JSON.parse(JSON.stringify(doom.foldToJson(fold)))))!

const withAccent = (fold: doom.Doom, from: "accent2" | "accent3") => {
  const colored = doom.intentWrites(
    fold,
    [{ op: "variables", theme: { ...theme, colors: { ...theme.colors, accent1: theme.colors[from] } } }],
    rules,
  )
  if (doom.isRefusal(colored)) throw new Error(JSON.stringify(colored))
  return colored.after
}

beforeEach(() => {
  drawn.length = checked.parts = checked.pins = 0
})

it(
  "draws one figure once, although the database gives its props back with their keys in another order",
  { timeout: 60_000 },
  () => {
    const { fold, slides } = deckWith([bar(80)])
    figureProblems(fold, slides)
    const kept = readBack(fold)
    figureProblems(kept, slides)
    withAccent(kept, "accent2")
    expect([drawn, checked.parts, checked.pins]).toEqual([[80], 1, 1])
  },
)

it(
  "draws each of six figures once, however often the deck is read back, checked and given a new accent",
  { timeout: 60_000 },
  () => {
    const angles = [81, 82, 83, 84, 85, 86]
    const { fold, slides } = deckWith(angles.map((azimuth) => bar(azimuth)))
    figureProblems(fold, slides)
    const first = readBack(fold)
    figureProblems(first, slides)
    const second = readBack(withAccent(first, "accent2"))
    figureProblems(second, slides)
    withAccent(second, "accent3")
    expect(drawn).toEqual(angles)
    expect([checked.parts, checked.pins]).toEqual([angles.length, angles.length])
  },
)

it("draws figures that differ in one label each for themselves", { timeout: 60_000 }, () => {
  const { fold } = deckWith([bar(90, "Bar"), bar(90, "Sleeve")])
  expect(drawn).toEqual([90, 90])
  const words = JSON.stringify(doom.foldToJson(readBack(fold)))
  expect(words).toContain("Bar")
  expect(words).toContain("Sleeve")
})
