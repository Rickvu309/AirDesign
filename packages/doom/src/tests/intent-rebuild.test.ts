import { describe, expect, it } from "vitest"
import { applyEdit } from "../history/index.js"
import { intentWrites } from "../intents/index.js"
import { compileIntent } from "../intents/index.js"
import type { Intent } from "../intents/index.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { type KpiProps, kpi, solid } from "../testing/kpi-block.js"
import { measure, spot, words } from "../testing/doom-fixtures-art.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { childrenOf, propOf } from "../model/index.js"
import type { TreeNode } from "../history/index.js"
import type { Doom, Write } from "../model/index.js"
import { type NodeId, rev } from "../model/index.js"
import { land } from "../history/index.js"
import { isRefusal } from "../model/index.js"
import { ids, person } from "../testing/sample-deck.js"
import { undo } from "../history/index.js"

const spotAt = { x: 300, y: 200 }

function placed(props: KpiProps) {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(props), parent: ids.slide, box: spotAt })
  return { doom, root: lastChild(doom, ids.slide).id }
}

const rebuild = (target: NodeId, base: KpiProps, next: KpiProps): Intent => ({
  op: "rebuild",
  target,
  base: kpi(base),
  next: kpi(next),
})

function layer(doom: Doom, root: NodeId, ...names: readonly string[]): NodeId {
  let at = root
  for (const name of names) {
    const found = childrenOf(doom, at).find((child) => propOf(child, "name") === name)
    if (found === undefined) throw new Error(`no layer ${names.join("/")}`)
    at = found.id
  }
  return at
}

type Shape = { readonly [prop: string]: unknown }

function shapeOf(doom: Doom, id: NodeId): Shape {
  const { id: _id, rev: _rev, parent: _parent, ...props } = doom.nodes.get(id) as unknown as Shape
  return { ...props, children: childrenOf(doom, id).map((child) => shapeOf(doom, child.id)) }
}

let edits = 0

function landed(doom: Doom, writes: readonly Write[]) {
  const landing = land(doom, writes, { author: person, once: `edit-${String((edits += 1))}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

const edited = (doom: Doom, writes: readonly Write[]) => landed(doom, writes).after
const redraw = (doom: Doom, intent: Intent, mint = minter("r")) => edited(doom, compiled(doom, intent, mint))

const textOf = (doom: Doom, id: NodeId) => propOf(doom.nodes.get(id), "text")?.chars
const refusedBy = (doom: Doom, intent: Intent) => compileIntent(doom, intent, minter("r"), placement, starts)

const first: KpiProps = { value: "42", label: "Revenue" }
const second: KpiProps = { value: "57", label: "Sales", delta: "+12%" }

describe("rebuild redraws a placed block from its definition", () => {
  it("draws the same layers a fresh paste of the new properties draws, when nothing was edited by hand", () => {
    for (const [base, next] of [
      [first, second],
      [second, first],
    ] as const) {
      const { doom, root } = placed(base)
      const rebuilt = redraw(doom, rebuild(root, base, next))
      const fresh = placed(next)
      expect(shapeOf(rebuilt, root)).toEqual(shapeOf(fresh.doom, fresh.root))
    }
  })

  it("reports hand edits on descendants of a discarded layer", () => {
    const withoutFigures = { ...kpi(second), children: [] }
    const { doom, root } = placed(second)
    const label = layer(doom, root, "Figures", "Label")
    const value = layer(doom, root, "Figures", "Value")
    const typed = edited(doom, [
      { node: label, prop: "text", value: words("Sales by hand") },
      { node: value, prop: "hidden", value: true },
    ])
    const result = intentWrites(typed, [{ op: "rebuild", target: root, base: kpi(second), next: withoutFigures }], {
      mint: minter("r"),
      placement,
      starts,
      measure,
    })
    if (isRefusal(result)) throw new Error(JSON.stringify(result))
    expect(result.droppedEdits).toEqual(expect.arrayContaining([label, value]))
    expect(result.droppedEdits).toHaveLength(2)
  })

  it("keeps the ids of layers both trees hold, creates the new ones and deletes the dropped ones", () => {
    const { doom, root } = placed(first)
    const value = layer(doom, root, "Figures", "Value")
    const grown = redraw(doom, rebuild(root, first, second))
    expect(layer(grown, root, "Figures", "Value")).toBe(value)
    const delta = layer(grown, root, "Delta")
    const shrunk = redraw(grown, rebuild(root, second, first))
    expect(childrenOf(shrunk, root).map((child) => propOf(child, "name"))).toEqual(["Figures"])
    expect(shrunk.nodes.get(delta)).toMatchObject({ parent: null })
    expect(propOf(shrunk.nodes.get(root), "origin")).toEqual({ block: "kpi", props: first })
  })

  it("keeps the form a block drew for its box in its origin, and takes the form the next tree drew", () => {
    const tree = kpi(first)
    const compact = { ...tree, props: { ...tree.props, origin: { block: "kpi", props: first, form: "compact" } } }
    const doom = build(agentDeck(), { op: "paste", piece: compact, parent: ids.slide, box: spotAt })
    const root = lastChild(doom, ids.slide).id
    expect(propOf(doom.nodes.get(root), "origin")).toEqual({ block: "kpi", props: first, form: "compact" })
    const redrawn = redraw(doom, { op: "rebuild", target: root, base: compact, next: tree })
    expect(propOf(redrawn.nodes.get(root), "origin")).toEqual({ block: "kpi", props: first })
  })

  it("keeps text a person typed over the data", () => {
    const { doom, root } = placed(first)
    const label = layer(doom, root, "Figures", "Label")
    const typed = edited(doom, [{ node: label, prop: "text", value: words("Net revenue") }])
    const rebuilt = redraw(typed, rebuild(root, first, second))
    expect(textOf(rebuilt, label)).toBe("Net revenue")
    expect(textOf(rebuilt, layer(rebuilt, root, "Figures", "Value"))).toBe("57")
  })

  it("keeps the words a person typed on a label and takes the padding and alignment of the side the data moves it to", () => {
    const sideText = (side: "left" | "right") =>
      words("Leeds", {
        resize: "widthAndHeight",
        wrap: "words",
        padding: side === "right" ? { t: 0, r: 0, b: 0, l: 12 } : { t: 0, r: 12, b: 0, l: 0 },
        paras: [side === "right" ? { wrap: "pretty" } : { align: "right", wrap: "pretty" }],
      })
    const chart = (side: "left" | "right"): TreeNode => ({
      type: "frame",
      name: "Chart",
      props: { box: spot(0, 0, 400, 200), origin: { block: "chart", props: { side } } },
      children: [{ type: "shape", name: "Name: Leeds", props: { box: spot(0, 0, 120, 40), text: sideText(side) } }],
    })
    const doom = build(agentDeck(), { op: "paste", piece: chart("right"), parent: ids.slide, box: spotAt })
    const root = lastChild(doom, ids.slide).id
    const name = layer(doom, root, "Name: Leeds")
    const typed = edited(doom, [{ node: name, prop: "text", value: { ...sideText("right"), chars: "Leeds HQ" } }])
    const flipped = redraw(typed, { op: "rebuild", target: root, base: chart("right"), next: chart("left") })
    expect(propOf(flipped.nodes.get(name), "text")).toEqual({ ...sideText("left"), chars: "Leeds HQ" })
  })

  it("keeps an alignment a person picked and still takes the words from the data", () => {
    const { doom, root } = placed(first)
    const label = layer(doom, root, "Figures", "Label")
    const centred = edited(doom, [
      { node: label, prop: "text", value: words(first.label, { paras: [{ align: "center" }] }) },
    ])
    const rebuilt = redraw(centred, rebuild(root, first, second))
    expect(propOf(rebuilt.nodes.get(label), "text")).toEqual(words(second.label, { paras: [{ align: "center" }] }))
  })

  it("keeps a layer a person hid hidden, and still updates its text", () => {
    const { doom, root } = placed(second)
    const delta = layer(doom, root, "Delta")
    const hid = edited(doom, [{ node: delta, prop: "hidden", value: true }])
    const rebuilt = redraw(hid, rebuild(root, second, { ...second, delta: "-3%" }))
    expect(propOf(rebuilt.nodes.get(delta), "hidden")).toBe(true)
    expect(textOf(rebuilt, delta)).toBe("-3%")
  })

  it("keeps fill and border colours a person picked", () => {
    const { doom, root } = placed(first)
    const value = layer(doom, root, "Figures", "Value")
    const recoloured = edited(doom, [
      { node: value, prop: "fills", value: solid("accent3") },
      { node: value, prop: "strokes", value: solid("accent2") },
      { node: root, prop: "fills", value: solid("accent4") },
    ])
    const rebuilt = redraw(recoloured, rebuild(root, first, second))
    expect(propOf(rebuilt.nodes.get(value), "fills")).toEqual(solid("accent3"))
    expect(propOf(rebuilt.nodes.get(value), "strokes")).toEqual(solid("accent2"))
    expect(propOf(rebuilt.nodes.get(root), "fills")).toEqual(solid("accent4"))
    expect(textOf(rebuilt, value)).toBe("57")
  })

  it("keeps a layer's id and hand edits when it moves to another parent, matching by a name the block holds once", () => {
    const board = (side: string): TreeNode => ({
      type: "frame",
      name: "Board",
      props: { box: spot(0, 0, 400, 200), origin: { block: "board", props: { side } } },
      children: ["Left", "Right"].map((name, at) => ({
        type: "frame",
        name,
        props: { box: spot(at * 200, 0, 200, 200) },
        children: [
          { type: "shape", name: "Heading", props: { box: spot(0, 0, 200, 40), text: words(name) } },
          ...(name === side
            ? [
                {
                  type: "shape" as const,
                  name: "Card: Paris",
                  props: { box: spot(0, 40, 200, 40), text: words("Paris") },
                },
              ]
            : []),
        ],
      })),
    })
    const doom = build(agentDeck(), { op: "paste", piece: board("Left"), parent: ids.slide, box: spotAt })
    const root = lastChild(doom, ids.slide).id
    const card = layer(doom, root, "Left", "Card: Paris")
    const heading = layer(doom, root, "Right", "Heading")
    const typed = edited(doom, [
      { node: card, prop: "text", value: words("Paris, head office") },
      { node: heading, prop: "fills", value: solid("accent3") },
    ])
    const moved = redraw(typed, { op: "rebuild", target: root, base: board("Left"), next: board("Right") })
    expect(layer(moved, root, "Right", "Card: Paris")).toBe(card)
    expect(textOf(moved, card)).toBe("Paris, head office")
    expect(childrenOf(moved, layer(moved, root, "Left")).map((child) => propOf(child, "name"))).toEqual(["Heading"])
    expect(propOf(moved.nodes.get(layer(moved, root, "Right", "Heading")), "fills")).toEqual(solid("accent3"))
    expect(propOf(moved.nodes.get(root), "origin")).toEqual({ block: "board", props: { side: "Right" } })
  })

  it("uses template keys to move equally named layers without exchanging their edits", () => {
    const board = (swapped: boolean, keyed = true): TreeNode => ({
      type: "frame",
      name: "Board",
      props: { box: spot(0, 0, 400, 200), origin: { block: "board", props: { swapped } } },
      children: ["Left", "Right"].map((name, at) => {
        const label = at === Number(swapped) ? "Paris" : "Berlin"
        return {
          type: "frame",
          name,
          props: { box: spot(at * 200, 0, 200, 200) },
          children: [
            {
              type: "shape",
              name: "City",
              ...(keyed ? { key: label } : {}),
              props: { box: spot(0, 0, 200, 40), text: words(label) },
            },
          ],
        }
      }),
    })
    const doom = build(agentDeck(), { op: "paste", piece: board(false, false), parent: ids.slide, box: spotAt })
    const root = lastChild(doom, ids.slide).id
    const paris = layer(doom, root, "Left", "City")
    const berlin = layer(doom, root, "Right", "City")
    const editedBoard = edited(doom, [
      { node: paris, prop: "text", value: words("Paris HQ") },
      { node: berlin, prop: "hidden", value: true },
    ])
    const swapped = redraw(editedBoard, { op: "rebuild", target: root, base: board(false), next: board(true) })
    expect(layer(swapped, root, "Right", "City")).toBe(paris)
    expect(layer(swapped, root, "Left", "City")).toBe(berlin)
    expect(textOf(swapped, paris)).toBe("Paris HQ")
    expect(propOf(swapped.nodes.get(berlin), "hidden")).toBe(true)
  })

  it("keeps where the block sits and any size a person gave it, and takes the new size otherwise", () => {
    const { doom, root } = placed(first)
    const grown = redraw(doom, rebuild(root, first, second))
    expect(propOf(grown.nodes.get(root), "box")).toEqual(spot(300, 200, 400, 260))
    const widened = edited(doom, [{ node: root, prop: "box", value: spot(300, 200, 520, 200) }])
    const rebuilt = redraw(widened, rebuild(root, first, second))
    expect(propOf(rebuilt.nodes.get(root), "box")).toEqual(spot(300, 200, 520, 260))
  })

  it("keeps the block's place in a plot, a grid or a graph, and stays linked when that place is set", () => {
    const { doom, root } = placed(first)
    const places: readonly Write[] = [
      { node: root, prop: "plot", value: { x: 2, y: [0, 10], align: "bottom-center" } },
      { node: root, prop: "cell", value: { row: 1, col: 2 } },
      { node: root, prop: "graph", value: { rank: 3 } },
    ]
    const set = edited(doom, places)
    expect(propOf(set.nodes.get(root), "origin")).toBeDefined()
    const rebuilt = redraw(set, rebuild(root, first, second))
    for (const { prop, value } of places) expect(propOf(rebuilt.nodes.get(root), prop as "plot")).toEqual(value)
  })

  it("points a line drawn between two layers at the layers it keeps", () => {
    const linked = (props: KpiProps): TreeNode => {
      const piece = kpi(props)
      const link: TreeNode = {
        type: "shape",
        name: "Link",
        props: (made) => ({
          box: spot(0, 0, 10, 10),
          geometry: {
            kind: "line",
            start: { node: made.Value!, site: "b" },
            end: { node: made.Label!, site: "t" },
            route: "straight",
            arrows: ["none", "arrow"],
          },
        }),
      }
      return { ...piece, children: [...(piece.children ?? []), link] }
    }
    const doom = build(agentDeck(), { op: "paste", piece: linked(first), parent: ids.slide })
    const root = lastChild(doom, ids.slide).id
    const redrawn = redraw(doom, { op: "rebuild", target: root, base: linked(first), next: linked(second) })
    const line = propOf(redrawn.nodes.get(layer(redrawn, root, "Link")), "geometry")
    expect(line).toMatchObject({
      start: { node: layer(redrawn, root, "Figures", "Value") },
      end: { node: layer(redrawn, root, "Figures", "Label") },
    })
  })

  it("redraws a line's label from the data, keeps one a person typed, and copies it with the line", () => {
    const labelled = (props: KpiProps): TreeNode => {
      const piece = kpi(props)
      const link: TreeNode = {
        type: "shape",
        name: "Link",
        props: (made) => ({
          box: spot(0, 0, 10, 10),
          text: words(`${props.label} feeds it`, { resize: "widthAndHeight" }),
          geometry: {
            kind: "line",
            start: { node: made.Value!, site: "b" },
            end: { node: made.Label!, site: "t" },
            route: "straight",
            arrows: ["none", "arrow"],
            labelAt: 0.4,
          },
        }),
      }
      return { ...piece, children: [...(piece.children ?? []), link] }
    }
    const doom = build(agentDeck(), { op: "paste", piece: labelled(first), parent: ids.slide })
    const root = lastChild(doom, ids.slide).id
    const redrawn = redraw(doom, { op: "rebuild", target: root, base: labelled(first), next: labelled(second) })
    expect(textOf(redrawn, layer(redrawn, root, "Link"))).toBe("Sales feeds it")
    const typed = edited(redrawn, [
      {
        node: layer(redrawn, root, "Link"),
        prop: "text",
        value: words("Typed by hand", { resize: "widthAndHeight" }),
      },
    ])
    const kept = redraw(typed, { op: "rebuild", target: root, base: labelled(second), next: labelled(first) })
    expect(textOf(kept, layer(kept, root, "Link"))).toBe("Typed by hand")
    expect(propOf(kept.nodes.get(root), "origin")).toMatchObject({ block: "kpi" })
    const copied = build(kept, { op: "copy", targets: [root] }, minter("c"))
    const copy = lastChild(copied, ids.slide).id
    expect(textOf(copied, layer(copied, copy, "Link"))).toBe("Typed by hand")
    expect(propOf(copied.nodes.get(layer(copied, copy, "Link")), "geometry")).toMatchObject({
      labelAt: 0.4,
      start: { node: layer(copied, copy, "Figures", "Value") },
    })
  })

  it("refuses a rebuild that lands after a structural edit detached the block", () => {
    const { doom, root } = placed(first)
    const queued = landed(doom, compiled(doom, rebuild(root, first, second), minter("r"))).edit
    const name = layer(doom, root, "Figures", "Label")
    const detached = edited(doom, [{ node: name, prop: "name", value: "Metric" }])
    expect(propOf(detached.nodes.get(root), "origin")).toBeUndefined()
    expect(applyEdit(detached, { ...queued, rev: rev(detached.rev + 1) })).toMatchObject({
      refused: "stale",
      node: root,
      prop: "origin",
    })
  })

  it("is taken back in one undo step", () => {
    const { doom, root } = placed(first)
    const typed = edited(doom, [{ node: layer(doom, root, "Figures", "Label"), prop: "text", value: words("Net") }])
    const { edit, after } = landed(typed, compiled(typed, rebuild(root, first, second), minter("r")))
    const step = { ...edit, rev: after.rev }
    const undone = undo(after, { step, before: typed }, { author: person, once: "undo", measure, owned: new Set() })
    if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
    expect(undone.edit.writes.length).toBeGreaterThan(0)
    expect(shapeOf(undone.after, root)).toEqual(shapeOf(typed, root))
  })
})

describe("rebuild refuses", () => {
  const { doom, root } = placed(first)

  it("a target that holds no origin", () => {
    expect(refusedBy(doom, { op: "rebuild", target: ids.card, base: kpi(first), next: kpi(second) })).toMatchObject({
      refused: "shape",
      node: ids.card,
      field: "target",
      expect: { code: "block-root" },
    })
  })

  it("a new tree whose root holds no origin", () => {
    const { origin: _origin, ...bare } = kpi(second).props as Record<string, unknown>
    const next = { ...kpi(second), props: bare }
    expect(refusedBy(doom, { op: "rebuild", target: root, base: kpi(first), next })).toMatchObject({
      refused: "shape",
      field: "next",
      expect: { code: "block-root" },
    })
  })

  it("a tree where two sibling layers share a name or a layer has none", () => {
    const piece = kpi(second)
    const twin: TreeNode = { ...piece, children: [...(piece.children ?? []), { type: "shape", name: "Delta" }] }
    const unnamed: TreeNode = { ...piece, children: [...(piece.children ?? []), { type: "shape" }] }
    for (const [field, tree] of [
      ["next", { base: kpi(first), next: twin }],
      ["base", { base: unnamed, next: kpi(second) }],
    ] as const)
      expect(refusedBy(doom, { op: "rebuild", target: root, ...tree })).toMatchObject({
        refused: "shape",
        field,
        expect: { code: "unique-names" },
      })
  })
})

describe("rebuild tells a number printed another way from a person's edit", () => {
  for (const [saved, today, wanted] of [
    ["1.4", "1.40", "1.55"],
    ["13281", "13,281", "14,002"],
    ["51%", "51", "60"],
    ["0.878", "0.88", "0.98"],
  ] as const)
    it(`follows the data when a saved ${saved} is today's ${today}`, () => {
      const { doom, root } = placed({ value: saved, label: "Revenue" })
      const rebuilt = redraw(
        doom,
        rebuild(root, { value: today, label: "Revenue" }, { value: wanted, label: "Revenue" }),
      )
      expect(textOf(rebuilt, layer(rebuilt, root, "Figures", "Value"))).toBe(wanted)
    })

  it("keeps a person's figure that rounds to another number", () => {
    const { doom, root } = placed({ value: "1.5", label: "Revenue" })
    const rebuilt = redraw(
      doom,
      rebuild(root, { value: "1.40", label: "Revenue" }, { value: "1.55", label: "Revenue" }),
    )
    expect(textOf(rebuilt, layer(rebuilt, root, "Figures", "Value"))).toBe("1.5")
  })

  it("keeps a person's words that change the number", () => {
    const { doom, root } = placed({ value: "about 1.5", label: "Revenue" })
    const rebuilt = redraw(
      doom,
      rebuild(root, { value: "1.40", label: "Revenue" }, { value: "1.55", label: "Revenue" }),
    )
    expect(textOf(rebuilt, layer(rebuilt, root, "Figures", "Value"))).toBe("about 1.5")
  })
})
