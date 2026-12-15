import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { edgeNetwork } from "../blocks/explain/edge-network/block.js"
import type { Need } from "../variables/index.js"
import {
  BlockPropertyError,
  block,
  blocks,
  formats,
  placementRules,
  rebuildOf,
  roomOfLayer,
  startRules,
  styles,
  variablesOf,
} from "../index.js"
import { handEditItems } from "./hand-edit-fixtures.js"
import { sampleOf } from "./samples.js"

const { theme } = styles[0]!
const { size } = formats[0]!
export const measure = doom.measureWith({})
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

export function placed(name: string, props: object, room: Room = {}, deck = { theme, size }): doom.Doom {
  const tree = block(name, props, { ...deck, room })
  return doom.doomFromTree({ ...deck, slides: [{ name, children: [tree] }] }).doom
}

export const rootOf = (fold: doom.Doom) => doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!

export function layersOf(fold: doom.Doom, node: doom.Node = rootOf(fold)): readonly doom.Node[] {
  return [node, ...doom.childrenOf(fold, node.id).flatMap((child) => layersOf(fold, child))]
}

export const textOf = (node: doom.Node) => doom.propOf(node, "text")?.chars
export const textsOf = (fold: doom.Doom): readonly string[] => layersOf(fold).flatMap((node) => textOf(node) ?? [])

const plain = (words: string) => words.replace(/\s+/gu, " ").trim()

function holdersOf(fold: doom.Doom, words: string): readonly doom.Node[] {
  const layers = layersOf(fold).filter((each) => textOf(each) !== undefined)
  const exact = layers.filter((each) => plain(textOf(each)!) === plain(words))
  return exact.length > 0 ? exact : layers.filter((each) => plain(textOf(each)!).includes(plain(words)))
}

export function typedOver(fold: doom.Doom, shown: string, typed: string): doom.Doom {
  const [node] = holdersOf(fold, shown)
  if (node === undefined) throw new Error(`no layer shows ${shown}`)
  const text = doom.propOf(node, "text")!
  const spans = text.spans.slice(0, 1).map((span) => ({ ...span, end: typed.length }))
  return landed(fold, [
    { node: node.id, prop: "text", value: { ...text, chars: typed, spans, paras: text.paras.slice(0, 1) } },
  ])
}

export function rebuilt(fold: doom.Doom, props: object): doom.Doom {
  return rebuildResult(fold, props).after
}

function rebuildResult(fold: doom.Doom, props: object) {
  const root = rootOf(fold)
  const { theme, size } = doom.deckOf(fold)
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, props, { theme, size, room: roomOfLayer(root) })
  const compiled = doom.intentWrites(fold, [{ op: "rebuild", target: root.id, base, next }], {
    mint: () => doom.nodeId(`rebuilt:${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  return { after: landed(fold, compiled.writes), dropped: compiled.droppedEdits }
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
}

export type Move = Change & {
  readonly moved: readonly unknown[]
}

type Rename = Change & {
  readonly compound?: true
  readonly labels: readonly (readonly [before: string, after: string])[]
}

function changesOf(list: readonly unknown[], header: number): readonly (Move | Rename)[] {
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
    ...tableRenames(list, header),
    ...compoundRenames(list, header),
  ]
}

const isRow = (value: unknown): value is readonly unknown[] => Array.isArray(value)

function tableRenames(list: readonly unknown[], header: number): readonly Rename[] {
  const [head, ...rows] = list
  if (header !== 1 || !isRow(head) || !rows.every(isRow)) return []
  const rename = (row: readonly unknown[], column: number) =>
    row.map((cell, at) => (at === column ? "New label" : cell))
  const unchanged = (cells: readonly unknown[]) =>
    cells.flatMap((cell) => (typeof cell === "string" ? [[cell, cell] as const] : []))
  return [
    ...head
      .flatMap((label, column) =>
        typeof label !== "string" || label.trim() === ""
          ? []
          : [
              {
                change: "header cell renamed",
                base: list,
                next: [rename(head, column), ...rows],
                labels: [...unchanged(rows.map((row) => row[column])), [label, "New label"] as const],
              },
            ],
      )
      .toReversed(),
    ...rows
      .flatMap((row, at) => {
        const label = row[0]
        return typeof label !== "string" || label.trim() === ""
          ? []
          : [
              {
                change: "row label renamed",
                base: list,
                next: [head, ...rows.map((each, index) => (at === index ? rename(each, 0) : each))],
                labels: [...unchanged(row.slice(1)), [label, "New label"] as const],
              },
            ]
      })
      .toReversed(),
  ]
}

function itemWith(item: unknown, field: string, value: unknown): unknown {
  if (isRow(item)) return item.map((cell, at) => (String(at) === field ? value : cell))
  return typeof item === "object" && item !== null ? { ...item, [field]: value } : value
}

const itemFields = (item: unknown): readonly (readonly [string, unknown])[] =>
  typeof item === "object" && item !== null ? Object.entries(item) : [["", item]]

function compoundRenames(list: readonly unknown[], header: number): readonly Rename[] {
  const items = list.slice(header)
  return items.slice(0, 3).flatMap((item, index) => {
    const field = itemFields(item).find(([, value]) => typeof value === "string" && value.trim() !== "")
    if (field === undefined || typeof field[1] !== "string") return []
    const [key, was] = field
    const at = header + index
    const wanted = "Updated label"
    const renamed = itemWith(item, key, wanted)
    const next = list.map((value, i) => (i === at ? renamed : value))
    const labels = [
      ...stringsIn(renamed)
        .filter((label) => label !== wanted)
        .map((label) => [label, label] as const),
      [was, wanted] as const,
    ]
    const without = (from: readonly unknown[], i: number) => from.filter((_, at) => at !== i)
    const insert = index > 0 ? header : header + 1
    const other = itemFields(list[insert])
      .slice(1)
      .find(([, value]) => typeof value === "number" || typeof value === "string")
    const changes: Rename[] = [
      { change: "insert", base: without(list, insert), next, labels, compound: true },
      { change: "delete", base: list, next: without(next, insert), labels, compound: true },
    ]
    if (index !== items.length - 1)
      changes.push({ change: "append", base: list.slice(0, -1), next, labels, compound: true })
    if (other !== undefined) {
      const [key, value] = other
      const changed =
        typeof value === "number"
          ? value + 1
          : /^\d+$/u.test(String(value))
            ? String(Number(value) + 1)
            : `${String(value)} revised`
      changes.push({
        change: "value change",
        base: list,
        next: next.map((item, i) => (i === insert ? itemWith(item, key, changed) : item)),
        labels,
        compound: true,
      })
    }
    return changes
  })
}

function drawnOnceAlone(fold: doom.Doom, words: string, others: ReadonlySet<string>) {
  const holding = holdersOf(fold, words).map((node) => plain(textOf(node)!))
  return (
    holding.length === 1 &&
    (holding[0] === plain(words) || [...others].every((other) => !holding[0]!.includes(plain(other))))
  )
}

export const typedWords = "Typed by hand"

export function checkHandEdit(
  name: string,
  key: string,
  list: readonly unknown[],
  change: Move | Rename,
  fixture: Readonly<Record<string, unknown>>,
) {
  const { base, next } = change
  if ("moved" in change && change.moved.length === 0) return false
  const props = (items: readonly unknown[]) => ({ ...fixture, [key]: items })
  const before = refusedOr(() => placed(name, props(base)))
  if (before === undefined) return false
  const { w, h } = doom.propOf(rootOf(before), "box")!
  const fresh = refusedOr(() => placed(name, props(next), { w, h }))
  if (fresh === undefined) return false
  if ("labels" in change) {
    const words = change.labels.find(
      ([was, wanted]) =>
        was.trim() !== "" && drawnOnceAlone(before, was, new Set()) && drawnOnceAlone(fresh, wanted, new Set()),
    )
    if (words === undefined) return false
    const [was, wanted] = words
    const edited = holdersOf(before, was)[0]!
    const { after, dropped } = rebuildResult(typedOver(before, was, typedWords), props(next))
    const expected = change.compound && dropped.includes(edited.id) ? fresh : typedOver(fresh, wanted, typedWords)
    expect(textsOf(after), `${name}: ${change.change}, ${JSON.stringify(was)} typed over`).toEqual(textsOf(expected))
    return true
  }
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
  for (const item of change.moved) {
    const label = labelOf(item)
    if (label === undefined) continue
    const after = rebuilt(typedOver(before, label, typedWords), props(next))
    expect(textsOf(after), `${name} ${key}: ${change.change}, ${JSON.stringify(label)} typed over`).toEqual(
      textsOf(typedOver(fresh, label, typedWords)),
    )
    return true
  }
  return false
}

const places: ReadonlySet<string> = new Set([
  "character gaze",
  "do-and-dont headings",
  "pros-and-cons headings",
  "trade-off-scale levels",
])

const withoutRepeatedItemText: ReadonlySet<string> = new Set([
  "api-example",
  "backdrop",
  "balloon",
  "business-model-canvas",
  "callout-box",
  "candlestick",
  "character",
  "customer-quote",
  "definition",
  "five-forces",
  "flowchart",
  "gauge",
  "headline-number",
  "hero-picture",
  "histogram",
  "list",
  "number-with-picture",
  "org-chart",
  "peep",
  "picture-and-text",
  "picture-with-caption",
  "pros-and-cons",
  "question",
  "screenshot",
  "share-box",
  "situation-complication-resolution",
  "sound-effect",
  "status-window",
  "statement",
  "survival-curve",
  "terminal-output",
  "test-result",
  "swot",
  "trade-off-scale",
  "value-map",
  "video",
])

export const coordinatedGrids: Readonly<Record<string, () => void>> = {
  "auth-flow": () => {
    const before = placed("auth-flow", {})
    const root = rootOf(before)
    const steps = doom.propOf(root, "origin")?.props.steps
    if (!Array.isArray(steps)) throw new Error("The auth flow sample needs ordered token steps")
    const [access, refresh, ...rest] = steps
    const swapped = { steps: [refresh, access, ...rest] }
    const { w, h } = doom.propOf(root, "box")!
    const words = "Sent after code exchange"
    const after = rebuilt(typedOver(before, words, typedWords), swapped)
    const fresh = typedOver(placed("auth-flow", swapped, { w, h }), words, typedWords)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  },
  "cache-pattern": () => {
    const name = "cache-pattern"
    const before = placed(name, sampleOf(name))
    const origin = doom.propOf(rootOf(before), "origin")!
    const { routes } = origin.props
    if (!Array.isArray(routes)) throw new Error("Cache-aside needs keyed routes")
    const next = { routes: [...routes.slice(1, 3), routes[0], ...routes.slice(3)] }
    const shown = "Hit: returns cached product"
    const fresh = typedOver(placed(name, { ...origin.props, ...next }), shown, "Hit: returns product data")
    const after = rebuilt(typedOver(before, shown, "Hit: returns product data"), next)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  },
  "request-path": () => {
    const name = "request-path"
    const before = placed(name, sampleOf(name))
    const origin = doom.propOf(rootOf(before), "origin")!
    const next = { budget: { name: "Checkout budget (99th percentile)", ms: 320 } }
    const shown = "The orders store takes half the checkout budget"
    const fresh = typedOver(placed(name, { ...origin.props, ...next }), shown, "Aurora gets 150 ms")
    const after = rebuilt(typedOver(before, shown, "Aurora gets 150 ms"), next)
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
  "data-partitioning": () => {
    const name = "data-partitioning"
    const before = placed(name, {})
    const root = rootOf(before)
    const props = doom.propOf(root, "origin")?.props
    const ranges = props?.ranges
    if (!Array.isArray(ranges)) throw new Error("The partition sample needs ordered ranges")
    const update = { ranges: ranges.filter((_, index) => index !== 2) }
    const { w, h } = doom.propOf(root, "box")!
    const words = "Bucket 060–079"
    const after = rebuilt(typedOver(before, words, typedWords), update)
    const fresh = typedOver(placed(name, { ...props, ...update }, { w, h }), words, typedWords)
    expect(textsOf(after)).toEqual(textsOf(fresh))
  },
  "edge-network": () => {
    const before = placed("edge-network", {})
    const reordered = { parts: edgeNetwork.props.parts.default.toReversed() }
    const { w, h } = doom.propOf(rootOf(before), "box")!
    const typed = "Madrid"
    const edit = "Madrid PoP"
    const fresh = typedOver(
      placed(
        "edge-network",
        { ...reordered, links: edgeNetwork.props.links.default, coordinates: edgeNetwork.props.coordinates.default },
        { w, h },
      ),
      typed,
      edit,
    )
    const after = rebuilt(typedOver(before, typed, edit), reordered)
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

export function handEditLists(name: string, props: ReturnType<typeof blocks>[number]["props"]) {
  const sample = sampleOf(name)
  return Object.entries(props).flatMap(([key, { type, default: value }]) => {
    if (!Array.isArray(value) || places.has(`${name} ${key}`)) return []
    const header = type.includes("the header first") ? 1 : 0
    const { items, fixture } = handEditItems(name, key, value, header, sample)
    return items.length - header < 2 ? [] : [{ key, items, header, fixture }]
  })
}

export function testHandEdits(need: Need) {
  describe("every block's rebuild keeps a hand edit with the item it was made on", () => {
    for (const { name, props } of blocks().filter((each) => each.need === need && each.name !== "calendar-heat-map")) {
      const lists = handEditLists(name, props)
      if (lists.length > 0)
        it(`${name} keeps or reports a hand edit when a rename lands with another change`, () => {
          for (const { key, items, header, fixture } of lists) {
            const changes = changesOf(items, header).filter((change) => "compound" in change)
            for (const kind of ["insert", "delete", "append", "value change"])
              changes.some((change) => change.change === kind && checkHandEdit(name, key, items, change, fixture))
          }
        })

      const checksIn = ({ key, items, header, fixture }: (typeof lists)[number]) =>
        changesOf(items, header)
          .filter((change) => "moved" in change)
          .filter((change) => checkHandEdit(name, key, items, change, fixture)).length

      for (const { key, items, header, fixture } of lists.filter(({ header }) => header > 0)) {
        const changes = changesOf(items, header).filter((change) => "labels" in change)
        for (const kind of ["header cell renamed", "row label renamed"]) {
          it(`${name} keeps hand edits with a ${kind}`, () => {
            expect(
              changes.some((change) => change.change === kind && checkHandEdit(name, key, items, change, fixture)),
            ).toBe(true)
          })
        }
      }

      if (name === "roadmap") {
        it.each(lists)("roadmap keeps hand edits to its $key after insertions, deletions and reordering", (list) => {
          expect(checksIn(list)).toBeGreaterThan(0)
        })
        continue
      }

      it(`${name} when its items are inserted, deleted or reordered`, () => {
        const checkGrid = coordinatedGrids[name]
        if (checkGrid !== undefined) {
          checkGrid()
          return
        }
        const checked = lists.reduce((count, list) => count + checksIn(list), 0)
        expect(checked > 0, `${name}: no insert, delete or reorder of its items could be checked`).toBe(
          !withoutRepeatedItemText.has(name),
        )
      })
    }
  })
}
