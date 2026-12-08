import { describe, expect, it } from "vitest"
import { applyEdit } from "../history/apply-edit.js"
import { staleBindings } from "../model/bound.js"
import { deckOf } from "../model/deck-of.js"
import { propOf } from "../model/doom-walk.js"
import type { Doom, Write } from "../model/doom.js"
import { compileIntents } from "../intents/intent-edit.js"
import { readIntent } from "../intents/intent-read.js"
import { readEdit } from "../model/read-write.js"
import type { Intent } from "../intents/intent-read.js"
import { type Landing, land } from "../history/land.js"
import { type NodeId, rev } from "../model/ids.js"
import { isRefusal } from "../model/refusal.js"
import { agent, ids, person, theme } from "../testing/sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi } from "../testing/kpi-block.js"
import { placement, restyledFont, variables } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import type { Paint } from "../model/paint.js"
import type { Theme } from "../model/theme.js"
import { undo } from "../history/undo.js"

const restyled: Theme = { ...theme(), fonts: { heading: restyledFont, body: "Inter" } }
let edits = 0
const by = () => ({ author: person, once: `edit-${String((edits += 1))}`, measure, starts, variables })

function landed(doom: Doom, writes: readonly Write[]): Landing {
  const landing = land(doom, writes, by())
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

const stale = (doom: Doom) => staleBindings(doom, variables(deckOf(doom).theme, deckOf(doom).size))
const boundOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "bound")

const card = {
  radius: 16,
  layout: { mode: "column", gap: 24, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
  stroke: { weight: 2, align: "inside", dash: "solid" },
  fills: [{ kind: "solid", color: { var: "accent1" }, opacity: 0.2 }],
  strokes: [{ kind: "solid", color: { var: "text", tint: 0.85 } }],
  bound: {
    radius: "radius.card",
    "layout.gap": "gap.group",
    "stroke.weight": "stroke.thin",
    "fills.0.opacity": "opacity.200",
    "strokes.0.color": "part.card.rule",
  },
}

function boundCard(): Doom {
  return landed(
    agentDeck(),
    Object.entries(card).map(([prop, value]) => ({ node: ids.card, prop: prop as Write["prop"], value })),
  ).after
}

const ruleOf = (paint: Paint | undefined) => (paint?.kind === "solid" ? paint.color : undefined)

const look = (doom: Doom) => {
  const node = doom.nodes.get(ids.card)
  const layout = propOf(node, "layout")
  return {
    radius: propOf(node, "radius"),
    gap: layout?.mode === "column" ? layout.gap : undefined,
    weight: propOf(node, "stroke")?.weight,
    opacity: propOf(node, "fills")?.[0]?.opacity,
    rule: ruleOf(propOf(node, "strokes")?.[0]),
  }
}

const textRule = { var: "text", tint: 0.85 }
const panelRule = { var: "background2", tint: 0.12 }

describe("a bound field follows the deck's variables", () => {
  it("resolves a bound gradient stop on a style switch and keeps it bound through a rebuild", () => {
    const piece = (at: number, label: string) => {
      const tree = kpi({ value: "42", label })
      return {
        ...tree,
        props: {
          ...tree.props,
          fills: [
            {
              kind: "gradient",
              shape: "linear",
              angle: 0,
              stops: [
                { at, color: { var: "accent1" } },
                { at: 1, color: { var: "background" } },
              ],
            },
          ] satisfies readonly Paint[],
          bound: { "fills.0.stops.0.at": "part.card.fade" },
        },
      }
    }
    const placed = build(agentDeck(), { op: "paste", piece: piece(0.5, "Revenue"), parent: ids.slide })
    const root = lastChild(placed, ids.slide).id
    const { after: switched } = landed(placed, [{ node: ids.deck, prop: "theme", value: restyled }])
    expect(propOf(switched.nodes.get(root), "fills")).toEqual(piece(0.8, "Revenue").props.fills)
    expect(stale(switched)).toEqual([])

    const next = piece(0.8, "Net revenue")
    const rebuild: Intent = { op: "rebuild", target: root, base: piece(0.8, "Revenue"), next }
    const { after: rebuilt } = landed(switched, compiled(switched, rebuild, minter("r")))
    expect(propOf(rebuilt.nodes.get(root), "fills")).toEqual(next.props.fills)
    expect(boundOf(rebuilt, root)).toEqual(next.props.bound)

    const { after: restored } = landed(rebuilt, [{ node: ids.deck, prop: "theme", value: theme() }])
    expect(propOf(restored.nodes.get(root), "fills")).toEqual(piece(0.5, "Net revenue").props.fills)
    expect(stale(restored)).toEqual([])
  })

  it("rewrites every bound radius, gap, stroke weight, fill opacity and part colour in the same edit as a style switch", () => {
    const doom = boundCard()
    expect(look(doom)).toEqual({ radius: 16, gap: 24, weight: 2, opacity: 0.2, rule: textRule })
    const { after, edit } = landed(doom, [{ node: ids.deck, prop: "theme", value: restyled }])
    expect(look(after)).toEqual({ radius: 4, gap: 32, weight: 3, opacity: 0.3, rule: panelRule })
    expect(new Set(edit.writes.map((write) => write.node))).toEqual(new Set([ids.deck, ids.card]))
    expect(boundOf(after, ids.card)).toEqual(card.bound)
    expect(stale(after)).toEqual([])
  })

  it("hands the server a switch it lands as it is, each rewritten field on the base it was read at", () => {
    const doom = boundCard()
    const { after, edit } = landed(doom, [{ node: ids.deck, prop: "theme", value: restyled }])
    const sent = readEdit(JSON.parse(JSON.stringify(edit)), doom)
    if (isRefusal(sent)) throw new Error(JSON.stringify(sent))
    expect(edit.writes.filter((write) => write.base !== undefined).map((write) => write.prop)).toEqual([
      "fills",
      "strokes",
    ])
    const onServer = applyEdit(doom, { ...sent, rev: rev(doom.rev + 1) })
    if (isRefusal(onServer)) throw new Error(JSON.stringify(onServer))
    expect(look(onServer)).toEqual(look(after))
    const undone = undo(
      onServer,
      { step: { ...edit, rev: onServer.rev }, before: doom },
      { author: person, once: "undo-sent", measure, owned: new Set([onServer.rev]), variables },
    )
    if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
    const back = readEdit(JSON.parse(JSON.stringify(undone.edit)), onServer)
    if (isRefusal(back)) throw new Error(JSON.stringify(back))
    const undoneOnServer = applyEdit(onServer, { ...back, rev: rev(onServer.rev + 1) })
    if (isRefusal(undoneOnServer)) throw new Error(JSON.stringify(undoneOnServer))
    expect(look(undoneOnServer)).toEqual(look(doom))
  })

  it("rewrites a bound box when the slide size changes from wide to 4:3", () => {
    const doom = landed(agentDeck(), [
      {
        node: ids.side,
        prop: "box",
        value: { x: 120, y: 0, w: 1680, h: 100, rotation: 0, flipH: false, flipV: false },
      },
      { node: ids.side, prop: "bound", value: { "box.x": "layout.margin.side", "box.w": "layout.region.body.w" } },
    ]).after
    const changed = compileIntents(doom, [{ op: "variables", size: { w: 1440, h: 1080 } }], {
      ...by(),
      mint: minter(),
      placement,
    })
    if (isRefusal(changed)) throw new Error(JSON.stringify(changed))
    const { after } = changed
    expect(propOf(after.nodes.get(ids.side), "box")).toMatchObject({ x: 96, w: 1248, h: 100 })
    expect(stale(after)).toEqual([])
  })

  it("keeps a hand-set value through a switch, and the hand edit drops only that binding", () => {
    const { after: edited, edit } = landed(boundCard(), [{ node: ids.card, prop: "radius", value: 10 }])
    const { radius: _radius, ...rest } = card.bound
    expect(edit.writes).toEqual([
      { node: ids.card, prop: "radius", value: 10 },
      { node: ids.card, prop: "bound", value: rest },
    ])
    const { after } = landed(edited, [{ node: ids.deck, prop: "theme", value: restyled }])
    expect(look(after)).toEqual({ radius: 10, gap: 32, weight: 3, opacity: 0.3, rule: panelRule })
    expect(stale(after)).toEqual([])
  })

  it("keeps a binding when another field of the same property changes", () => {
    const layout = { ...card.layout, align: "center-center" }
    const { after, edit } = landed(boundCard(), [{ node: ids.card, prop: "layout", value: layout }])
    expect(edit.writes).toEqual([{ node: ids.card, prop: "layout", value: layout }])
    expect(boundOf(after, ids.card)).toEqual(card.bound)
  })

  it("takes a style switch back in one undo, values and bindings both", () => {
    const doom = boundCard()
    const switched = landed(doom, [{ node: ids.deck, prop: "theme", value: restyled }])
    const undone = undo(
      switched.after,
      { step: { ...switched.edit, rev: switched.after.rev }, before: doom },
      { author: person, once: "undo", measure, owned: new Set([switched.after.rev]), variables },
    )
    if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
    expect(look(undone.after)).toEqual(look(doom))
    expect(boundOf(undone.after, ids.card)).toEqual(card.bound)
    expect(deckOf(undone.after).theme).toEqual(theme())
  })

  it("re-resolves a bound layer added after the switch when the switch is undone", () => {
    const doom = boundCard()
    const switched = landed(doom, [{ node: ids.deck, prop: "theme", value: restyled }])
    const added = landed(switched.after, [
      { node: ids.side, prop: "radius", value: 4 },
      { node: ids.side, prop: "bound", value: { radius: "radius.card" } },
    ])
    const undone = undo(
      added.after,
      { step: { ...switched.edit, rev: switched.after.rev }, before: doom },
      { author: person, once: "undo", measure, owned: new Set([switched.after.rev]), variables },
    )
    if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
    expect(propOf(undone.after.nodes.get(ids.side), "radius")).toBe(16)
    expect(stale(undone.after)).toEqual([])
  })

  it("lists every bound field whose value differs from the deck's variables", () => {
    const doom = boundCard()
    const { variables: _variables, ...unbound } = by()
    const unsettled = land(doom, [{ node: ids.deck, prop: "theme", value: restyled }], unbound)
    if (isRefusal(unsettled)) throw new Error(JSON.stringify(unsettled))
    expect(stale(unsettled.after).map(({ field, value, wanted }) => ({ field, value, wanted }))).toEqual([
      { field: "radius", value: 16, wanted: 4 },
      { field: "layout.gap", value: 24, wanted: 32 },
      { field: "stroke.weight", value: 2, wanted: 3 },
      { field: "fills.0.opacity", value: 0.2, wanted: 0.3 },
      { field: "strokes.0.color", value: textRule, wanted: panelRule },
    ])
  })

  it("keeps a placed block linked through a style switch", () => {
    const piece = kpi({ value: "42", label: "Revenue" })
    const rounded = { ...piece, props: { ...(piece.props as object), radius: 16, bound: { radius: "radius.card" } } }
    const doom = build(agentDeck(), { op: "paste", piece: rounded, parent: ids.slide })
    const root = lastChild(doom, ids.slide).id
    const { after } = landed(doom, [{ node: ids.deck, prop: "theme", value: restyled }])
    expect(propOf(after.nodes.get(root), "radius")).toBe(4)
    expect(propOf(after.nodes.get(root), "origin")).toEqual({ block: "kpi", props: { value: "42", label: "Revenue" } })
  })
})

describe("writers keep a binding only where the value is the variable's", () => {
  const faded = (opacity: number) => [{ kind: "solid" as const, color: { var: "accent1" as const }, opacity }]
  const piece = (label: string) => {
    const tree = kpi({ value: "42", label })
    const props = tree.props as object
    return {
      ...tree,
      props: {
        ...props,
        box: { x: 120, y: 0, w: 1680, h: 200, rotation: 0, flipH: false, flipV: false },
        fills: faded(0.2),
        bound: { "box.x": "layout.margin.side", "box.w": "layout.region.body.w", "fills.0.opacity": "opacity.200" },
      },
    }
  }

  it("unbinds the box sides a paste places by hand", () => {
    const doom = build(agentDeck(), {
      op: "paste",
      piece: piece("Revenue"),
      parent: ids.slide,
      box: { x: 300, y: 200, w: 600 },
    })
    const root = lastChild(doom, ids.slide).id
    expect(propOf(doom.nodes.get(root), "box")).toMatchObject({ x: 300, y: 200, w: 600 })
    expect(boundOf(doom, root)).toEqual({ "fills.0.opacity": "opacity.200" })
    expect(stale(landed(doom, [{ node: ids.deck, prop: "theme", value: restyled }]).after)).toEqual([])
  })

  it("keeps a root's hand-placed box sides unbound through a rebuild, even where they equal the variable", () => {
    const doom = build(agentDeck(), {
      op: "paste",
      piece: piece("Revenue"),
      parent: ids.slide,
      box: { x: 120, y: 200 },
    })
    const root = lastChild(doom, ids.slide).id
    expect(boundOf(doom, root)).toEqual({ "box.w": "layout.region.body.w", "fills.0.opacity": "opacity.200" })
    const rebuild: Intent = { op: "rebuild", target: root, base: piece("Revenue"), next: piece("Net revenue") }
    const rebuilt = landed(doom, compiled(doom, rebuild, minter("r"))).after
    expect(boundOf(rebuilt, root)).toEqual(boundOf(doom, root))
  })

  it("binds a field the new properties add beside a field the layer already binds", () => {
    const doom = build(agentDeck(), { op: "paste", piece: piece("Revenue"), parent: ids.slide })
    const root = lastChild(doom, ids.slide).id
    const next = piece("Net revenue")
    const muted = {
      ...next,
      props: { ...next.props, opacity: 0.4, bound: { ...next.props.bound, opacity: "opacity.400" } },
    }
    const rebuild: Intent = { op: "rebuild", target: root, base: piece("Revenue"), next: muted }
    const rebuilt = landed(doom, compiled(doom, rebuild, minter("r"))).after
    expect(propOf(rebuilt.nodes.get(root), "opacity")).toBe(0.4)
    expect(boundOf(rebuilt, root)).toEqual({ ...boundOf(doom, root), opacity: "opacity.400" })
  })

  it("keeps a hand-set fill opacity unbound through a rebuild", () => {
    const doom = build(agentDeck(), { op: "paste", piece: piece("Revenue"), parent: ids.slide })
    const root = lastChild(doom, ids.slide).id
    const faint = landed(doom, [{ node: root, prop: "fills", value: faded(0.5) }]).after
    expect(propOf(faint.nodes.get(root), "origin")).toBeDefined()
    const rebuild: Intent = { op: "rebuild", target: root, base: piece("Revenue"), next: piece("Net revenue") }
    const rebuilt = landed(faint, compiled(faint, rebuild, minter("r"))).after
    const after = landed(rebuilt, [{ node: ids.deck, prop: "theme", value: restyled }]).after
    expect(propOf(after.nodes.get(root), "fills")).toEqual(faded(0.5))
    expect(boundOf(after, root)).toEqual({ "box.x": "layout.margin.side", "box.w": "layout.region.body.w" })
    expect(stale(after)).toEqual([])
  })
})

describe("a binding names a variable whose category may set the field", () => {
  it("refuses a radius bound to a spacing variable, and a colour bound to anything but a part's setting", () => {
    for (const bound of [
      { radius: "gap.group" },
      { "layout.gap": "radius.card" },
      { "fills.0.color": "color.rule" },
      { "strokes.0.color": "accent1" },
    ]) {
      const landing = land(agentDeck(), [{ node: ids.card, prop: "bound", value: bound }], by())
      expect(landing).toMatchObject({ refused: "shape", node: ids.card, prop: "bound" })
    }
  })
})

describe("an agent binds a look field by giving it a variable name", () => {
  const names = variables(theme(), { w: 1920, h: 1080 })
  const run = (doom: Doom, raw: readonly Readonly<Record<string, unknown>>[]) => {
    const intents = raw.map((each) => {
      const intent = readIntent(each, names)
      if ("refused" in intent) throw new Error(JSON.stringify(intent))
      return intent as Intent
    })
    const made = compileIntents(doom, intents, {
      author: agent("run-1"),
      once: `run-${String((edits += 1))}`,
      mint: minter(`b${String(edits)}`),
      placement,
      starts,
    })
    if ("refused" in made) throw new Error(JSON.stringify(made))
    return made
  }

  it("writes the variable's value and records the binding, which then follows a switch", () => {
    const { after } = run(agentDeck(), [
      {
        op: "update",
        target: ids.card,
        layout: "column",
        radius: "{radius.card}",
        gap: "{gap.group}",
        strokeWidth: "{stroke.thin}",
      },
    ])
    expect(look(after)).toMatchObject({ radius: 16, gap: 24, weight: 2 })
    expect(boundOf(after, ids.card)).toEqual({
      radius: "radius.card",
      "layout.gap": "gap.group",
      "stroke.weight": "stroke.thin",
    })
    expect(look(landed(after, [{ node: ids.deck, prop: "theme", value: restyled }]).after)).toMatchObject({
      radius: 4,
      gap: 32,
      weight: 3,
    })
  })

  it("keeps the binding when the same value is written through its name, and drops it for a plain number", () => {
    const bound = run(agentDeck(), [{ op: "update", target: ids.card, radius: "{radius.card}" }]).after
    const renamed = run(bound, [{ op: "update", target: ids.card, radius: "{radius.card}" }]).after
    expect(boundOf(renamed, ids.card)).toEqual({ radius: "radius.card" })
    const plain = run(bound, [{ op: "update", target: ids.card, radius: 12 }]).after
    expect(boundOf(plain, ids.card)).toBeUndefined()
    expect(propOf(plain.nodes.get(ids.card), "radius")).toBe(12)
  })

  it("binds a new layer's box and padding sides", () => {
    const { after, added } = run(agentDeck(), [
      {
        op: "insert",
        kind: "text",
        parent: ids.slide,
        text: "Margin note",
        padding: "{gap.group}",
        box: { x: "{layout.margin.side}", y: 300, w: "{layout.region.body.w}", h: 80 },
      },
    ])
    expect(boundOf(after, added[0]!.id)).toEqual({
      "box.x": "layout.margin.side",
      "box.w": "layout.region.body.w",
      "text.padding.t": "gap.group",
      "text.padding.r": "gap.group",
      "text.padding.b": "gap.group",
      "text.padding.l": "gap.group",
    })
  })

  it("binds a line's gap at the layers it joins, which then follows a switch", () => {
    const { after, added } = run(agentDeck(), [
      {
        op: "insert",
        kind: "line",
        parent: ids.slide,
        from: { layer: ids.card },
        to: { layer: ids.side },
        gap: "{part.arrow.gap}",
      },
    ])
    const line = added[0]!.id
    const gapOf = (doom: Doom) => {
      const geometry = propOf(doom.nodes.get(line), "geometry")
      return geometry?.kind === "line" ? geometry.gap : undefined
    }
    expect([gapOf(after), boundOf(after, line)]).toEqual([8, { "geometry.gap": "part.arrow.gap" }])
    const switched = landed(after, [{ node: ids.deck, prop: "theme", value: restyled }]).after
    expect([gapOf(switched), boundOf(switched, line)]).toEqual([12, { "geometry.gap": "part.arrow.gap" }])
    expect(stale(switched)).toEqual([])
  })

  it("refuses a name whose category may not set the field, naming the groups that may", () => {
    expect(readIntent({ op: "update", target: ids.card, radius: "{gap.group}" }, names)).toMatchObject({
      refused: "shape",
      field: "radius",
      expect: { code: "one-of", options: ["{radius.*}", "{part.*}"] },
    })
    expect(readIntent({ op: "update", target: ids.card, gap: "{nothing.here}" }, names)).toMatchObject({
      field: "gap",
      expect: { code: "one-of", options: ["{space.*}", "{gap.*}", "{inset.*}", "{part.*}"] },
    })
  })
})
