import { expect, it } from "vitest"
import { intentWrites } from "../intents/index.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { solid } from "../testing/kpi-block.js"
import { measure, spot, words } from "../testing/doom-fixtures-art.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { childrenOf, embeddedPng, isRefusal, parentOf, propOf, sha256 } from "../model/index.js"
import type { TreeNode } from "../history/index.js"
import type { Doom, NodeId, Write } from "../model/index.js"
import { land } from "../history/index.js"
import { embeddedPngArt } from "../testing/embedded-png-art.js"
import { ids, person } from "../testing/sample-deck.js"

type Rows = readonly (readonly [string, string])[]
type Drawing = "rows" | "bars" | "chart"

const bar = (name: string, was?: TreeNode["was"]): TreeNode => ({
  type: "shape",
  name,
  ...(was === undefined ? {} : { was }),
  props: { box: spot(0, 0, 100, 20), fills: solid("accent1") },
})

const label = (name: string, chars: string, was?: TreeNode["was"]): TreeNode => ({
  type: "shape",
  name,
  ...(was === undefined ? {} : { was }),
  props: { box: spot(0, 0, 100, 20), text: words(chars) },
})

const frame = (name: string, children: readonly TreeNode[]): TreeNode => ({
  type: "frame",
  name,
  props: { box: spot(0, 0, 400, 200) },
  children,
})

type Places = { readonly bar?: (row: string) => TreeNode["was"]; readonly value?: (row: string) => TreeNode["was"] }

function drawn(drawing: Drawing, rows: Rows, places: Places = {}): TreeNode {
  const children =
    drawing === "rows"
      ? [
          frame(
            "Plot",
            rows.map(([row, value]) => frame(`Row: ${row}`, [bar("Bar"), label("Value", value)])),
          ),
        ]
      : drawing === "bars"
        ? [
            frame(
              "Bars",
              rows.flatMap(([row, value]) => [
                bar(`Bar: ${row}`, places.bar?.(row)),
                label(`Value: ${row}`, value, places.value?.(row)),
              ]),
            ),
          ]
        : [
            frame(
              "Chart",
              rows.flatMap(([row, value]) => [
                bar(`Mark: ${row}`, places.bar?.(row)),
                label(`Figure: ${row}`, value, places.value?.(row)),
              ]),
            ),
          ]
  return {
    type: "frame",
    name: "Chart block",
    props: { box: spot(0, 0, 400, 200), origin: { block: "rows", props: { rows: rows.map((row) => [...row]) } } },
    children,
  }
}

const rowsWas: Places = {
  bar: (row) => [["Plot", `Row: ${row}`, "Bar"]],
  value: (row) => [["Plot", `Row: ${row}`, "Value"]],
}

const rows: Rows = [
  ["North", "12"],
  ["South", "30"],
  ["East", "7"],
]

let edits = 0

function edited(doom: Doom, writes: readonly Write[]): Doom {
  const landing = land(doom, writes, { author: person, once: `was-${String((edits += 1))}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

function placedRows(given: Rows = rows) {
  const doom = build(agentDeck(), { op: "paste", piece: drawn("rows", given), parent: ids.slide, box: { x: 0, y: 0 } })
  return { doom, root: lastChild(doom, ids.slide).id }
}

function at(doom: Doom, root: NodeId, ...names: readonly string[]): NodeId {
  let id = root
  for (const name of names) {
    const found = childrenOf(doom, id).find((child) => propOf(child, "name") === name)
    if (found === undefined) throw new Error(`no layer ${names.join("/")}`)
    id = found.id
  }
  return id
}

const green = solid("accent3")

function handEdited(doom: Doom, root: NodeId) {
  const south = at(doom, root, "Plot", "Row: South", "Bar")
  const east = at(doom, root, "Plot", "Row: East", "Value")
  const after = edited(doom, [
    { node: south, prop: "fills", value: green },
    { node: east, prop: "text", value: words("about 7") },
  ])
  return { doom: after, south, east }
}

function redrawn(doom: Doom, root: NodeId, base: TreeNode, next: TreeNode) {
  const made = intentWrites(doom, [{ op: "rebuild", target: root, base, next }], {
    mint: minter(`r${String((edits += 1))}`),
    placement,
    starts,
    measure,
  })
  if (isRefusal(made)) throw new Error(JSON.stringify(made))
  return { doom: edited(doom, made.writes), dropped: made.droppedEdits }
}

const parentName = (doom: Doom, id: NodeId) => {
  const up = parentOf(doom.nodes.get(id))?.id
  return up === undefined ? undefined : propOf(doom.nodes.get(up), "name")
}

it("takes a saved layer at the place its template names in an older drawing, so a hand colour and typed words follow their row", () => {
  const { doom, root } = placedRows()
  const marked = handEdited(doom, root)
  const reordered: Rows = [rows[2]!, rows[0]!, rows[1]!]
  const after = redrawn(marked.doom, root, drawn("bars", rows, rowsWas), drawn("bars", reordered, rowsWas))
  expect(after.dropped).toEqual([])
  expect(propOf(after.doom.nodes.get(marked.south), "name")).toBe("Bar: South")
  expect(propOf(after.doom.nodes.get(marked.south), "fills")).toEqual(green)
  expect(propOf(after.doom.nodes.get(marked.east), "name")).toBe("Value: East")
  expect(propOf(after.doom.nodes.get(marked.east), "text")?.chars).toBe("about 7")
})

it("follows a renamed row to its older place, as the ordinary pairing follows a renamed label", () => {
  const { doom, root } = placedRows()
  const marked = handEdited(doom, root)
  const renamed: Rows = rows.map(([row, value]) => [row === "South" ? "Southwest" : row, value])
  const after = redrawn(marked.doom, root, drawn("bars", rows, rowsWas), drawn("bars", renamed, rowsWas))
  expect(after.dropped).toEqual([])
  expect(propOf(after.doom.nodes.get(marked.south), "name")).toBe("Bar: Southwest")
  expect(propOf(after.doom.nodes.get(marked.south), "fills")).toEqual(green)
})

it("never takes a layer the ordinary pairing kept, and gives one saved layer to one new layer only", () => {
  const { doom, root } = placedRows()
  const marked = handEdited(doom, root)
  const twice = drawn("rows", rows)
  const thief = bar("Extra bar", [["Plot", "Row: South", "Bar"]])
  const next: TreeNode = { ...twice, children: [...twice.children!, thief, bar("Second thief", thief.was)] }
  const after = redrawn(marked.doom, root, drawn("rows", rows), next)
  expect(after.dropped).toEqual([])
  expect(parentName(after.doom, marked.south)).toBe("Row: South")
  expect(propOf(after.doom.nodes.get(marked.south), "fills")).toEqual(green)
  const extras = childrenOf(after.doom, root).filter((child) => propOf(child, "name") !== "Plot")
  expect(extras.map((child) => propOf(child, "fills"))).toEqual([solid("accent1"), solid("accent1")])
  const shared: Places = { bar: () => [["Plot", "Row: South", "Bar"]] }
  const both = redrawn(marked.doom, root, drawn("bars", rows, shared), drawn("bars", rows, shared))
  const taken = childrenOf(both.doom, at(both.doom, root, "Bars")).filter((child) => child.id === marked.south)
  expect(taken.map((child) => propOf(child, "name"))).toEqual(["Bar: North"])
  expect(both.dropped).toContain(marked.east)
})

it.each([
  ["a place that names no layer", { bar: (row: string) => [["Plot", `Row: ${row}`, "Barr"]] }],
  ["a bar whose place holds a label", { bar: (row: string) => [["Plot", `Row: ${row}`, "Value"]] }],
  ["a label whose place holds a bar", { value: (row: string) => [["Plot", `Row: ${row}`, "Bar"]] }],
] as const)("pairs nothing for %s, and names the hand edit it sets aside", (_, wrong) => {
  const { doom, root } = placedRows()
  const marked = handEdited(doom, root)
  const places: Places = { ...rowsWas, ...wrong }
  const after = redrawn(marked.doom, root, drawn("bars", rows, places), drawn("bars", rows, places))
  const bars = childrenOf(after.doom, at(after.doom, root, "Bars"))
  for (const layer of bars) {
    const text = propOf(layer, "text")
    if ((propOf(layer, "name") ?? "").startsWith("Bar")) expect(text).toBeUndefined()
    else expect(propOf(layer, "fills")).toBeUndefined()
  }
  const lost = "bar" in wrong ? marked.south : marked.east
  expect(after.dropped).toContain(lost)
  expect(bars.some((layer) => layer.id === lost)).toBe(false)
})

it("reaches a deck still in its first drawing from the third, when the third lists both older places", () => {
  const { doom, root } = placedRows()
  const marked = handEdited(doom, root)
  const chain: Places = {
    bar: (row) => [["Bars", `Bar: ${row}`], ...rowsWas.bar!(row)!],
    value: (row) => [["Bars", `Value: ${row}`], ...rowsWas.value!(row)!],
  }
  const after = redrawn(marked.doom, root, drawn("chart", rows, chain), drawn("chart", [...rows].reverse(), chain))
  expect(after.dropped).toEqual([])
  expect(propOf(after.doom.nodes.get(marked.south), "name")).toBe("Mark: South")
  expect(propOf(after.doom.nodes.get(marked.south), "fills")).toEqual(green)
  expect(propOf(after.doom.nodes.get(marked.east), "text")?.chars).toBe("about 7")
  const second = placedRows()
  const inBars = redrawn(second.doom, second.root, drawn("bars", rows, rowsWas), drawn("bars", rows, rowsWas)).doom
  const southBar = at(inBars, second.root, "Bars", "Bar: South")
  const green2 = edited(inBars, [{ node: southBar, prop: "fills", value: green }])
  const third = redrawn(green2, second.root, drawn("chart", rows, chain), drawn("chart", rows, chain))
  expect(third.dropped).toEqual([])
  expect(propOf(third.doom.nodes.get(southBar), "name")).toBe("Mark: South")
  expect(propOf(third.doom.nodes.get(southBar), "fills")).toEqual(green)
})

it("draws an older drawing's removed row away without naming it as a hand edit", () => {
  const { doom, root } = placedRows()
  const after = redrawn(doom, root, drawn("bars", rows, rowsWas), drawn("bars", rows.slice(1), rowsWas))
  expect(after.dropped).toEqual([])
})

it("stores no place: a redrawn layer holds no older names", () => {
  const { doom, root } = placedRows()
  const after = redrawn(doom, root, drawn("bars", rows, rowsWas), drawn("bars", rows, rowsWas)).doom
  for (const node of after.nodes.values()) expect(Object.keys(node)).not.toContain("was")
  const writes = compiled(doom, {
    op: "rebuild",
    target: root,
    base: drawn("bars", rows, rowsWas),
    next: drawn("bars", rows, rowsWas),
  })
  expect(JSON.stringify(writes)).not.toContain('"was"')
})

it("redraws a picture saved under its file's name, and keeps one a person chose instead", () => {
  const image = (asset: string) => [{ kind: "image" as const, asset, fit: "fill" as const }]
  const showing = (asset: string): TreeNode => ({
    ...frame("Figure block", [
      { type: "shape", name: "Model", props: { box: spot(0, 0, 90, 60), fills: image(asset) } },
    ]),
    props: { box: spot(0, 0, 400, 200), origin: { block: "rows", props: { shown: asset } } },
  })
  const [turned, chosen] = ["b".repeat(64), "c".repeat(64)]
  const after = (held: string) => {
    const piece = showing(held)
    const doom = build(agentDeck(), { op: "paste", piece, parent: ids.slide, box: { x: 0, y: 0 } })
    const root = lastChild(doom, ids.slide).id
    const next = redrawn(doom, root, showing(embeddedPngArt), showing(turned)).doom
    return propOf(next.nodes.get(at(next, root, "Model")), "fills")
  }
  expect(after(sha256(embeddedPng(embeddedPngArt)!))).toMatchObject(image(turned))
  expect(after(chosen)).toMatchObject(image(chosen))
})
