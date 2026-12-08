import { describe, expect, it } from "vitest"
import { compileIntents } from "../intents/index.js"
import type { Intent } from "../intents/index.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { type KpiProps, kpi, solid } from "../testing/kpi-block.js"
import { measure, words } from "../testing/doom-fixtures-art.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { childrenOf, propOf } from "../model/index.js"
import type { TreeNode } from "../history/index.js"
import type { Doom, Write } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { land } from "../history/index.js"
import { isRefusal } from "../model/index.js"
import { ids, person } from "../testing/sample-deck.js"

const spotAt = { x: 300, y: 200 }
let edits = 0

function pasted(piece: TreeNode) {
  const doom = build(agentDeck(), { op: "paste", piece, parent: ids.slide, box: spotAt })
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

function edited(doom: Doom, writes: readonly Write[]): Doom {
  const landing = land(doom, writes, { author: person, once: `edit-${String((edits += 1))}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

function inOneEdit(doom: Doom, intents: readonly Intent[]): Doom {
  const once = `one-${String((edits += 1))}`
  const edit = compileIntents(doom, intents, { author: person, once, measure, starts, mint: minter("r"), placement })
  if (isRefusal(edit)) throw new Error(JSON.stringify(edit))
  return edit.after
}

const textOf = (doom: Doom, id: NodeId) => propOf(doom.nodes.get(id), "text")?.chars

describe("a rebuild takes the fields its data change touches", () => {
  it("shows the new words on a block saved before its drawing changed, and keeps a colour a person picked in it", () => {
    const savedEarlier = (props: KpiProps): TreeNode => {
      const tree = kpi(props)
      const [figures, ...rest] = tree.children!
      const [value, label] = figures!.children!
      const text = words(props.value.replace(" ", " "), { spans: [{ end: props.value.length, bold: true }] })
      const older = { ...value!, props: { ...value!.props, text } }
      return { ...tree, children: [{ ...figures!, children: [older, label!] }, ...rest] }
    }
    const before: KpiProps = { value: "42 m", label: "Revenue" }
    const after: KpiProps = { value: "57 m", label: "Revenue" }
    const { doom, root } = pasted(savedEarlier(before))
    const value = layer(doom, root, "Figures", "Value")
    const recoloured = edited(doom, [{ node: value, prop: "fills", value: solid("accent3") }])
    const rebuilt = edited(recoloured, compiled(recoloured, rebuild(root, before, after), minter("r")))
    expect(propOf(rebuilt.nodes.get(value), "text")).toEqual(words("57 m"))
    expect(propOf(rebuilt.nodes.get(value), "fills")).toEqual(solid("accent3"))
  })

  it("ends an edit of a data change and a look the block does not keep as the two edits would end apart, in either order", () => {
    const piece = (fill: "accent1" | "accent2", label: string): TreeNode => {
      const tree = kpi({ value: "42", label })
      const bound = { radius: "radius.card", opacity: "opacity.200" }
      return { ...tree, props: { ...tree.props, fills: solid(fill), radius: 16, opacity: 0.2, bound } }
    }
    const { doom, root } = pasted(piece("accent1", "Revenue"))
    const redraw: Intent = {
      op: "rebuild",
      target: root,
      base: piece("accent1", "Revenue"),
      next: piece("accent2", "Net revenue"),
    }
    const set: Intent = { op: "update", target: root, radius: 10, opacity: 0.9, fill: "accent3" }

    const together = inOneEdit(doom, [redraw, set])
    const apart = inOneEdit(inOneEdit(doom, [redraw]), [set])
    expect(shapeOf(together, root)).toEqual(shapeOf(apart, root))
    const block = together.nodes.get(root)
    expect([propOf(block, "radius"), propOf(block, "opacity"), propOf(block, "fills")]).toEqual([
      10,
      0.9,
      solid("accent3"),
    ])
    expect([propOf(block, "bound"), propOf(block, "origin")]).toEqual([undefined, undefined])
    expect(textOf(together, layer(together, root, "Figures", "Label"))).toBe("Net revenue")

    const by = { author: person, once: "set-first", measure, starts, mint: minter("r"), placement }
    expect(compileIntents(doom, [set, redraw], by)).toMatchObject({
      refused: "shape",
      expect: { code: "block-root" },
      at: 1,
    })
    expect(compileIntents(inOneEdit(doom, [set]), [redraw], by)).toMatchObject({
      refused: "shape",
      expect: { code: "block-root" },
    })
  })

  it("draws the last data when one edit changes a block's data three times", () => {
    const first: KpiProps = { value: "42", label: "Revenue" }
    const valued: KpiProps = { value: "57", label: "Revenue" }
    const labelled: KpiProps = { value: "57", label: "Sales" }
    const third: KpiProps = { value: "61", label: "Sales" }
    const { doom, root } = pasted(kpi(first))
    const after = inOneEdit(doom, [
      rebuild(root, first, valued),
      rebuild(root, valued, labelled),
      rebuild(root, labelled, third),
    ])
    const fresh = pasted(kpi(third))
    expect(shapeOf(after, root)).toEqual(shapeOf(fresh.doom, fresh.root))
  })
})
