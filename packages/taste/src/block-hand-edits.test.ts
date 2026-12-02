import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import {
  BlockPropertyError,
  block,
  blocks,
  formats,
  placementRules,
  problemRules,
  rebuildOf,
  startRules,
  styles,
  variablesOf,
} from "./index.js"
import { sampleOf } from "./testing/samples.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const measure = doom.measureWith({})
let edits = 0
let minted = 0

const by = (): doom.LandBy => ({
  author: { kind: "person", id: "quan" },
  once: `hand-${String((edits += 1))}`,
  measure,
  starts: startRules,
  variables: variablesOf,
})

function landed(fold: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  const landing = doom.land(fold, writes, by())
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

type Room = { readonly w?: number; readonly h?: number }

function placed(name: string, props: object, room: Room = {}): doom.Doom {
  const tree = block(name, props, { theme, size, room })
  return doom.doomFromTree({ theme, size, slides: [{ name, children: [tree] }] }).doom
}

const rootOf = (fold: doom.Doom) => doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!

function layersOf(fold: doom.Doom, node: doom.Node = rootOf(fold)): readonly doom.Node[] {
  return [node, ...doom.childrenOf(fold, node.id).flatMap((child) => layersOf(fold, child))]
}

const textOf = (node: doom.Node) => doom.propOf(node, "text")?.chars
const textsOf = (fold: doom.Doom): readonly string[] => layersOf(fold).flatMap((node) => textOf(node) ?? [])

const plain = (words: string) => words.replace(/\s+/gu, " ").trim()

function holdersOf(fold: doom.Doom, words: string): readonly doom.Node[] {
  const layers = layersOf(fold).filter((each) => textOf(each) !== undefined)
  const exact = layers.filter((each) => plain(textOf(each)!) === plain(words))
  return exact.length > 0 ? exact : layers.filter((each) => plain(textOf(each)!).includes(plain(words)))
}

function typedOver(fold: doom.Doom, shown: string, typed: string): doom.Doom {
  const [node] = holdersOf(fold, shown)
  if (node === undefined) throw new Error(`no layer shows ${shown}`)
  const text = doom.propOf(node, "text")!
  const spans = text.spans.slice(0, 1).map((span) => ({ ...span, end: typed.length }))
  return landed(fold, [
    { node: node.id, prop: "text", value: { ...text, chars: typed, spans, paras: text.paras.slice(0, 1) } },
  ])
}

function rebuilt(fold: doom.Doom, props: object): doom.Doom {
  const root = rootOf(fold)
  const { w, h } = doom.propOf(root, "box")!
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, props, { theme, size, room: { w, h } })
  const compiled = doom.intentWrites(fold, [{ op: "rebuild", target: root.id, base, next }], {
    mint: () => doom.nodeId(`rebuilt:${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  return landed(fold, compiled.writes)
}

function rowOf(fold: doom.Doom, shown: string): number {
  const middles = new Map<string, number>()
  const walk = (layer: doom.Resolved, top: number) => {
    const y = top + layer.box.y
    const chars = textOf(fold.nodes.get(layer.id as doom.NodeId)!)
    if (layer.text !== null && chars !== undefined) middles.set(chars, Math.round(y + layer.box.h / 2))
    layer.children.forEach((child) => walk(child, y))
  }
  doom.resolveSlide(fold, doom.slidesOf(fold)[0]!.id, measure).forEach((layer) => walk(layer, 0))
  const middle = middles.get(shown)
  if (middle === undefined) throw new Error(`nothing draws ${shown}`)
  return middle
}

function refusedOr<T>(draw: () => T): T | undefined {
  try {
    return draw()
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

const stringsIn = (value: unknown): readonly string[] =>
  typeof value === "string"
    ? [value]
    : typeof value === "object" && value !== null
      ? Object.values(value).flatMap(stringsIn)
      : []

type Change = {
  readonly change: string
  readonly base: readonly unknown[]
  readonly next: readonly unknown[]
  readonly moved: readonly unknown[]
}

function changesOf(list: readonly unknown[], header: number): readonly Change[] {
  const [head, items] = [list.slice(0, header), list.slice(header)]
  const without = (gone: number) => [...head, ...items.filter((_, at) => at !== gone)]
  const middle = Math.floor(items.length / 2)
  const turned = items.length % 2 === 1 ? items.filter((_, at) => at !== middle) : items
  return [
    ...[0, 1].map((gone) => ({
      change: `item ${String(gone + 1)} inserted`,
      base: without(gone),
      next: list,
      moved: items.slice(gone + 1),
    })),
    { change: "a middle item deleted", base: list, next: without(middle), moved: items.slice(middle + 1) },
    { change: "the items reversed", base: list, next: [...head, ...items.toReversed()], moved: turned },
  ]
}

function drawnOnceAlone(fold: doom.Doom, words: string, others: ReadonlySet<string>) {
  const holding = holdersOf(fold, words).map((node) => plain(textOf(node)!))
  return (
    holding.length === 1 &&
    (holding[0] === plain(words) || [...others].every((other) => !holding[0]!.includes(plain(other))))
  )
}

const typedWords = "Typed by hand"

function seen(name: string, key: string, list: readonly unknown[], { change, base, next, moved }: Change) {
  const props = (items: readonly unknown[]) => ({ ...sampleOf(name), [key]: items })
  const before = refusedOr(() => placed(name, props(base)))
  if (before === undefined) return undefined
  const { w, h } = doom.propOf(rootOf(before), "box")!
  const fresh = refusedOr(() => placed(name, props(next), { w, h }))
  if (fresh === undefined) return undefined
  const labelOf = (item: unknown) => {
    const others = new Set(
      list
        .filter((each) => each !== item)
        .flatMap(stringsIn)
        .filter((words) => words.trim() !== ""),
    )
    return stringsIn(item).find(
      (words) =>
        words.trim() !== "" &&
        !others.has(words) &&
        drawnOnceAlone(before, words, others) &&
        drawnOnceAlone(fresh, words, others),
    )
  }
  const label = moved.map(labelOf).find((each) => each !== undefined)
  if (label === undefined) return undefined
  return {
    rebuilt: textsOf(rebuilt(typedOver(before, label, typedWords), props(next))),
    fresh: textsOf(typedOver(fresh, label, typedWords)),
    change: `${name} ${key}: ${change}, ${JSON.stringify(label)} typed over`,
  }
}

const places: ReadonlySet<string> = new Set([
  "30-60-90 windows",
  "do-and-dont headings",
  "pros-and-cons headings",
  "trade-off-scale levels",
  "two-by-two quadrants",
])

const withoutRepeatedItemText: ReadonlySet<string> = new Set([
  "30-60-90",
  "api-example",
  "business-model-canvas",
  "callout-box",
  "candlestick",
  "customer-quote",
  "definition",
  "five-forces",
  "flowchart",
  "gauge",
  "hero-picture",
  "histogram",
  "list",
  "number-with-picture",
  "org-chart",
  "picture-and-text",
  "picture-with-caption",
  "pros-and-cons",
  "question",
  "screenshot",
  "share-box",
  "situation-complication-resolution",
  "statement",
  "terminal-output",
  "test-result",
  "swot",
  "trade-off-scale",
  "two-by-two",
  "value-map",
  "video",
])

const coordinatedGrids: Readonly<Record<string, () => void>> = {
  "calendar-heat-map": () => {
    const sample = sampleOf("calendar-heat-map")
    const years = sample.years
    if (!Array.isArray(years)) throw new Error("The calendar sample needs both years")
    const oneYear = { ...sample, years: years.slice(1) }
    const before = placed("calendar-heat-map", oneYear)
    const { w, h } = doom.propOf(rootOf(before), "box")!
    const fresh = typedOver(placed("calendar-heat-map", sample, { w, h }), "2025", "Last year")
    const after = rebuilt(typedOver(before, "2025", "Last year"), sample)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  },
  "confusion-matrix": () => {
    const before = placed("confusion-matrix", {})
    const reversed = {
      classes: ["Shipping", "Returns", "Billing"],
      counts: [
        [650, 141, 9],
        [68, 720, 12],
        [0, 20, 780],
      ],
    }
    const { w, h } = doom.propOf(rootOf(before), "box")!
    const fresh = typedOver(placed("confusion-matrix", reversed, { w, h }), "141", "140")
    const after = rebuilt(typedOver(before, "141", "140"), reversed)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  },
  kpi: () => {
    const props = sampleOf("kpi", "row")
    const figures = props.figures
    if (!Array.isArray(figures)) throw new Error("The KPI row sample needs figures")
    const before = placed("kpi", props)
    const { w, h } = doom.propOf(rootOf(before), "box")!
    const reordered = { ...props, figures: figures.toReversed() }
    const typed = "Margin on Nordic sales"
    const fresh = typedOver(placed("kpi", reordered, { w, h }), "Nordics gross margin", typed)
    const after = rebuilt(typedOver(before, "Nordics gross margin", typed), reordered)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  },
  "sensitivity-table": () => {
    const before = placed("sensitivity-table", {
      rowValues: [7, 8],
      columnValues: [1, 2],
      outcomes: [
        [10, 20],
        [30, 40],
      ],
    })
    const inserted = {
      columnValues: [1, 1.5, 2],
      outcomes: [
        [10, 15, 20],
        [30, 35, 40],
      ],
    }
    const { w, h } = doom.propOf(rootOf(before), "box")!
    const fresh = typedOver(placed("sensitivity-table", { rowValues: [7, 8], ...inserted }, { w, h }), "40.00", "41.00")
    const after = rebuilt(typedOver(before, "40.00", "41.00"), inserted)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  },
}

describe("every block's rebuild keeps a hand edit with the item it was made on", () => {
  for (const { name, props } of blocks())
    it(`${name} when its items are inserted, deleted or reordered`, () => {
      const checkGrid = coordinatedGrids[name]
      if (checkGrid !== undefined) {
        checkGrid()
        return
      }
      let checked = 0
      for (const [key, { type, default: value }] of Object.entries(props)) {
        if (!Array.isArray(value) || places.has(`${name} ${key}`)) continue
        const header = type.includes("the header first") ? 1 : 0
        const sample = value.length - header < 2 ? sampleOf(name)[key] : undefined
        const items = Array.isArray(sample) ? sample : value
        if (items.length - header < 2) continue
        for (const change of changesOf(items, header)) {
          const drawn = seen(name, key, items, change)
          if (drawn === undefined) continue
          checked += 1
          expect(drawn.rebuilt, drawn.change).toEqual(drawn.fresh)
        }
      }
      expect(checked > 0, `${name}: no insert, delete or reorder of its items could be checked`).toBe(
        !withoutRepeatedItemText.has(name),
      )
    })
})

describe("a rebuild that reorders a block's items", () => {
  it("keeps a ranked list row's typed name beside that row's value when a new value reorders the rows", () => {
    const typed = typedOver(placed("ranked-list", {}), "Paris", "Paris, head office")
    const rows = [
      ["London", 412],
      ["Paris", 196],
      ["Berlin", 250],
      ["Madrid", 138],
    ]
    const after = rebuilt(typed, { rows })
    expect(rowOf(after, "Paris, head office")).toBe(rowOf(after, "196"))
    expect(rowOf(after, "Berlin")).toBe(rowOf(after, "250"))
  })

  it("keeps a hand edit on the second of two rows with the same name when a row is inserted above both", () => {
    const header = ["Region", "Stores"]
    const twice = [header, ["North", "11"], ["North", "22"], ["West", "33"]]
    const inserted = [header, ["South", "44"], ...twice.slice(1)]
    const after = rebuilt(typedOver(placed("table", { rows: twice }), "22", typedWords), { rows: inserted })
    const fresh = typedOver(placed("table", { rows: inserted }), "22", typedWords)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  })
})

describe("a rebuild that moves a typed label to the other side of its mark", () => {
  const movedLeeds = (
    blocks().find(({ name }) => name === "scatter")!.props.items!.default as readonly (readonly unknown[])[]
  ).map((item) => (item[0] === "Leeds" ? ["Leeds", 2.5, 6] : item))
  const named = (fold: doom.Doom) => layersOf(fold).find((node) => doom.propOf(node, "name") === "Name: Leeds")!
  const problemsOf = (fold: doom.Doom) => doom.layoutProblems(fold, [doom.slidesOf(fold)[0]!.id], measure, problemRules)

  it("draws a scatter point's typed name on the side the new data gives it, clear of the point", () => {
    const before = placed("scatter", {})
    const { w, h } = doom.propOf(rootOf(before), "box")!
    const fresh = typedOver(placed("scatter", { items: movedLeeds }, { w, h }), "Leeds", "Leeds HQ")
    const after = rebuilt(typedOver(before, "Leeds", "Leeds HQ"), { items: movedLeeds })
    expect(doom.propOf(named(fresh), "text")!.padding).not.toEqual(doom.propOf(named(before), "text")!.padding)
    expect(problemsOf(after)).toEqual([])
    expect(doom.propOf(named(after), "text")).toEqual(doom.propOf(named(fresh), "text"))
    expect(doom.propOf(named(after), "bound")).toEqual(doom.propOf(named(fresh), "bound"))
  })
})
