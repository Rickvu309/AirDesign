import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, placementRules, rebuildOf, refitBlocks, startRules, styles, variablesOf } from "./index.js"
import { layersOf, measure, placed, rebuilt, rootOf, textOf } from "./testing/hand-edits.js"
import { switchStyle, switchVariables } from "./testing/switch-style.js"

let edits = 0
let minted = 0

function landed(fold: doom.Doom, writes: readonly doom.Write[], author: doom.Author): doom.Doom {
  const landing = doom.land(fold, writes, {
    author,
    ...(author.kind === "agent" ? { phase: "start" as const } : {}),
    once: `hand-marks-${String((edits += 1))}`,
    measure,
    starts: startRules,
    variables: variablesOf,
    refit: refitBlocks,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

const person: doom.Author = { kind: "person", id: "quan" }
const agent: doom.Author = { kind: "agent", id: "aira", run: "run-1" }
const accent = (name: "accent1" | "accent2" | "accent3" | "text2") => [{ kind: "solid" as const, color: { var: name } }]
const goals = [
  { goal: "Sustainable materials in net merchandise value", period: "by 2030", value: 14, target: 60 },
  { goal: "Suppliers audited on labour standards", period: "by 2028", value: 75, target: 100 },
  { goal: "Packaging reusable or recyclable", period: "by 2030", value: 41, target: 95 },
  { goal: "Own operations on renewable power", period: "by 2027", value: 72, target: 90 },
]
const firstGoal = goals[0]!.goal

function pathOf(fold: doom.Doom, node: doom.Node): string {
  const names: string[] = []
  for (let at: doom.Node | undefined = node; at !== undefined && doom.propOf(at, "origin") === undefined;) {
    names.unshift(String(doom.propOf(at, "name")))
    at = fold.nodes.get(doom.parentOf(at)?.id ?? ("" as doom.NodeId))
  }
  return names.join(" / ")
}

const layerAt = (fold: doom.Doom, path: string) => layersOf(fold).find((node) => pathOf(fold, node) === path)!

const painted = ["text", "fills", "strokes", "hidden"] as const

function freshDrawing(fold: doom.Doom): doom.Doom {
  const root = rootOf(fold)
  const origin = doom.propOf(root, "origin")!
  const { w, h } = doom.propOf(root, "box")!
  const tree = block(origin.block, origin.props, { ...doom.deckOf(fold), room: { w, h } })
  return doom.doomFromTree({ ...doom.deckOf(fold), slides: [{ children: [tree] }] }).doom
}

type Hand = {
  readonly field: string
  readonly placement?: true
  readonly path: string
  readonly set: (node: doom.Node) => readonly doom.Write[]
  readonly held: (node: doom.Node) => unknown
}

const shareOfFirst = `Goal: ${firstGoal} / Track / Bar: ${firstGoal} / Share`
const valueOfFirst = `Goal: ${firstGoal} / Words / Value: ${firstGoal}`
const nameOfFirst = `Goal: ${firstGoal} / Name / Name: ${firstGoal}`
const targetOfFirst = `Goal: ${firstGoal} / Words / Target: ${firstGoal}`

const bolded = (text: doom.Text): doom.Text => ({ ...text, spans: [{ end: text.chars.length, bold: true }] })

const hands: readonly Hand[] = [
  {
    field: "fills",
    path: shareOfFirst,
    set: (node) => [{ node: node.id, prop: "fills", value: accent("accent3") }],
    held: (node) => doom.propOf(node, "fills"),
  },
  {
    field: "hidden",
    path: targetOfFirst,
    set: (node) => [{ node: node.id, prop: "hidden", value: true }],
    held: (node) => doom.propOf(node, "hidden"),
  },
  {
    field: "text.chars",
    path: valueOfFirst,
    set: (node) => {
      const text = doom.propOf(node, "text")!
      const chars = "about 14%"
      return [
        { node: node.id, prop: "text", value: { ...text, chars, spans: [{ ...text.spans[0]!, end: chars.length }] } },
      ]
    },
    held: (node) => textOf(node),
  },
  {
    field: "text.spans",
    path: nameOfFirst,
    set: (node) => [{ node: node.id, prop: "text", value: bolded(doom.propOf(node, "text")!) }],
    held: (node) => doom.propOf(node, "text")?.spans,
  },
  {
    field: "box.x",
    placement: true,
    path: "",
    set: (node) => [{ node: node.id, prop: "box", value: { ...doom.propOf(node, "box")!, x: 47 } }],
    held: (node) => doom.propOf(node, "box")?.x,
  },
  {
    field: "name",
    path: "",
    set: (node) => [{ node: node.id, prop: "name", value: "Our goals" }],
    held: (node) => doom.propOf(node, "name"),
  },
]

const other = styles.find((each) => !doom.sameValue(each.theme, styles[0]!.theme))!.theme

const triggers: Readonly<Record<string, (fold: doom.Doom) => doom.Doom>> = {
  "a style switch": (fold) => switchStyle(fold, other).after,
  "a data change": (fold) => rebuilt(fold, { goals }),
  "a theme colour change": (fold) =>
    switchVariables(fold, { op: "variables", colors: { accent1: other.colors.accent2 } }).after,
  "a slide resize": (fold) => switchVariables(fold, { op: "variables", size: { w: 1440, h: 1080 } }).after,
}

const nodeAt = (fold: doom.Doom, path: string) => (path === "" ? rootOf(fold) : layerAt(fold, path))

describe("a redraw keeps each field set by hand and draws every other", () => {
  for (const hand of hands)
    for (const [trigger, redraw] of Object.entries(triggers).filter(
      ([trigger]) => hand.placement !== true || trigger !== "a slide resize",
    ))
      it(`keeps ${hand.field} set by hand through ${trigger}`, () => {
        const start = placed("progress-bars", {})
        const target = nodeAt(start, hand.path)
        const edited = landed(start, hand.set(target), person)
        expect(Object.keys(doom.propOf(edited.nodes.get(target.id), "hand") ?? {})).toContain(hand.field)
        const wanted = hand.held(edited.nodes.get(target.id)!)
        const after = redraw(edited)
        expect(doom.propOf(rootOf(after), "origin")).toBeDefined()
        expect(hand.held(after.nodes.get(target.id)!)).toEqual(wanted)
        const drawn = freshDrawing(after)
        for (const node of layersOf(after).slice(1)) {
          const path = pathOf(after, node)
          const fresh = layersOf(drawn).find((each) => pathOf(drawn, each) === path)
          if (fresh === undefined) continue
          for (const prop of painted) {
            const mine = node.id === target.id && hand.field.split(".")[0] === prop
            const now = doom.propOf(node, prop) as unknown
            const want = doom.propOf(fresh, prop) as unknown
            if (mine && hand.field === "text.spans") expect(textOf(node), path).toBe(textOf(fresh))
            else if (!mine) expect(now, `${path} ${prop}`).toEqual(want)
          }
        }
      })
})

describe("a redraw follows marks, not a comparison with the drawing", () => {
  it("keeps an agent's recolour after one data change draws that colour and the next draws another", () => {
    const start = placed("progress-bars", {})
    const share = layerAt(start, shareOfFirst)
    const recoloured = landed(start, [{ node: share.id, prop: "fills", value: accent("text2") }], agent)
    const focused = rebuilt(recoloured, { focus: "Packaging reusable or recyclable" })
    expect(doom.propOf(focused.nodes.get(share.id), "fills")).toEqual(accent("text2"))
    const back = rebuilt(focused, { focus: "" })
    expect(doom.propOf(back.nodes.get(share.id), "fills")).toEqual(accent("text2"))
  })

  it("shows the new value after a data change on a label the block drew with older words", () => {
    const [theme, size] = [styles[0]!.theme, formats[0]!.size]
    const tree = block("progress-bars", {}, { theme, size, room: {} })
    const older = (node: doom.TreeNode): doom.TreeNode => {
      const props = typeof node.props === "function" ? undefined : node.props
      const text = props?.text
      const reworded =
        text !== undefined && text.chars === "Actual"
          ? { ...node, props: { ...props, text: { ...text, chars: "Now", spans: [{ ...text.spans[0]!, end: 3 }] } } }
          : node
      return { ...reworded, children: node.children?.map(older) } as doom.TreeNode
    }
    const drawnByOlderCode = doom.doomFromTree({ theme, size, slides: [{ children: [older(tree)] }] }).doom
    expect(layersOf(drawnByOlderCode).map(textOf)).toContain("Now")
    const after = rebuilt(drawnByOlderCode, { suffix: " pts" })
    expect(layersOf(after).map(textOf)).not.toContain("Now")
  })

  it("keeps a recolour and retyped words on copies of a block through their data changes", () => {
    const start = placed("progress-bars", {})
    const share = layerAt(start, shareOfFirst)
    const recoloured = landed(start, [{ node: share.id, prop: "fills", value: accent("text2") }], person)
    const copied = doom.intentWrites(recoloured, [{ op: "copy", targets: [rootOf(recoloured).id] }], {
      mint: () => doom.nodeId(`copy:${String((minted += 1))}`),
      placement: placementRules,
      starts: startRules,
      measure,
    })
    if (doom.isRefusal(copied)) throw new Error(JSON.stringify(copied))
    const both = landed(recoloured, copied.writes, person)
    const slide = doom.slidesOf(both)[0]!.id
    const copy = doom.childrenOf(both, slide).find((node) => node.id !== rootOf(recoloured).id)!
    const copyShare = layersOf(both, copy).find((node) => pathOf(both, node) === shareOfFirst)!
    const redraw = (fold: doom.Doom, props: object) => {
      const { theme, size } = doom.deckOf(fold)
      const { w, h } = doom.propOf(copy, "box")!
      const { base, next } = rebuildOf(doom.propOf(fold.nodes.get(copy.id)!, "origin")!, props, {
        theme,
        size,
        room: { w, h },
      })
      const made = doom.intentWrites(fold, [{ op: "rebuild", target: copy.id, base, next }], {
        mint: () => doom.nodeId(`copy:${String((minted += 1))}`),
        placement: placementRules,
        starts: startRules,
        measure,
      })
      if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
      return landed(fold, made.writes, person)
    }
    const focused = redraw(both, { focus: "Packaging reusable or recyclable" })
    const back = redraw(focused, { focus: "" })
    expect(doom.propOf(back.nodes.get(copyShare.id), "fills")).toEqual(accent("text2"))
    const value = layerAt(recoloured, valueOfFirst)
    const text = doom.propOf(value, "text")!
    const retyped = landed(
      back,
      [
        {
          node: layerAt(back, valueOfFirst).id,
          prop: "text",
          value: { ...text, chars: "about 14%", spans: [{ ...text.spans[0]!, end: 9 }] },
        },
      ],
      person,
    )
    const again = doom.intentWrites(retyped, [{ op: "copy", targets: [rootOf(retyped).id] }], {
      mint: () => doom.nodeId(`copy:${String((minted += 1))}`),
      placement: placementRules,
      starts: startRules,
      measure,
    })
    if (doom.isRefusal(again)) throw new Error(JSON.stringify(again))
    const three = landed(retyped, again.writes, person)
    const second = doom
      .childrenOf(three, slide)
      .find((node) => !doom.childrenOf(retyped, slide).some((each) => each.id === node.id))!
    const words = layersOf(three, second).find((node) => pathOf(three, node) === valueOfFirst)!
    const data = (fold: doom.Doom) => {
      const { theme, size } = doom.deckOf(fold)
      const { w, h } = doom.propOf(second, "box")!
      const { base, next } = rebuildOf(
        doom.propOf(fold.nodes.get(second.id)!, "origin")!,
        { goals },
        { theme, size, room: { w, h } },
      )
      const made = doom.intentWrites(fold, [{ op: "rebuild", target: second.id, base, next }], {
        mint: () => doom.nodeId(`copy:${String((minted += 1))}`),
        placement: placementRules,
        starts: startRules,
        measure,
      })
      if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
      return landed(fold, made.writes, person)
    }
    const changed = data(three)
    expect(textOf(changed.nodes.get(words.id)!)).toBe("about 14%")
    const second74 = layersOf(changed, changed.nodes.get(second.id)!).find(
      (node) => pathOf(changed, node) === `Goal: ${goals[1]!.goal} / Words / Value: ${goals[1]!.goal}`,
    )!
    expect(textOf(second74)).toBe("75%")
  })
})
