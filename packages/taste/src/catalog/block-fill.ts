import {
  type Props,
  type Resolved,
  type Theme,
  type TreeNode,
  resolveSlide,
  slideLayoutProblems,
} from "@airdesign/doom"

import fills from "../../files/blocks/fill.json" with { type: "json" }
import { problemRules } from "../problem-rules.js"
import { fitMeasure } from "../variables/index.js"
import { laidOut } from "./laid-out.js"
import { type StyleSize, zoomed } from "./block-zoom.js"

type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>
type Layout = NonNullable<Settable["layout"]>
type Sides = { readonly t: number; readonly r: number; readonly b: number; readonly l: number }
type Deck = { readonly theme: Theme; readonly size: Props["size"] }
type Room = { readonly w?: number; readonly h?: number }
type Laid = { readonly node: TreeNode; readonly drawn: Resolved; readonly kids: readonly Laid[] }
export type Stops = {
  readonly most: number
  readonly zoom: number
  readonly sizeOf: StyleSize
  readonly stepOf: (from: number, k: number) => number
  readonly keepType: boolean
}
type Group = { readonly parent: Laid; readonly members: readonly Laid[]; readonly span: number; readonly depth: number }

export type FillSort = "grow" | "centre" | "keep"

export const keepsType = (name: string) => fills.keepType.includes(name)

export function fillSortOf(name: string, layout: keyof typeof fills.byLayout): FillSort {
  if (fills.grow.includes(name)) return "grow"
  if (fills.centre.includes(name)) return "centre"
  if (fills.keep.includes(name)) return "keep"
  return fills.byLayout[layout] as FillSort
}

const fit = fitMeasure
const propsOf = (node: TreeNode) => (node.props ?? {}) as Settable
const modeOf = (node: TreeNode) => propsOf(node).layout?.mode ?? "none"
const across = (mode: string) => mode === "row" || mode === "grid"
const signature = (each: Laid) => `${modeOf(each.node)}/${String(each.node.children?.length ?? 0)}`

function paired(node: TreeNode, drawn: Resolved): Laid {
  const shown = (node.children ?? []).filter((child) => propsOf(child).hidden !== true)
  const kids = drawn.children.flatMap((child, at) => {
    const own = shown[at]
    return own === undefined ? [] : [paired(own, child)]
  })
  return { node, drawn, kids }
}

function placed(tree: TreeNode, deck: Deck, room: Room) {
  const props = propsOf(tree)
  const box = { ...props.box!, x: 0, y: 0, ...(room.w === undefined ? {} : { w: room.w }) }
  const { doom, slides } = laidOut("fill", { ...tree, props: { ...props, box } }, deck)
  const [drawn] = resolveSlide(doom, slides[0]!, fit)
  const faults = () =>
    [...new Set(slideLayoutProblems(doom, slides[0]!, [drawn!], fit, problemRules).map(({ code }) => code))]
      .sort()
      .join(",")
  return { drawn: drawn!, faults }
}

function laid(tree: TreeNode, deck: Deck, room: Room): Laid {
  return paired(tree, placed(tree, deck, room).drawn)
}

const zoomSteps = 1

function largest(tree: TreeNode, room: Room & { readonly h: number }, stops: Stops, deck: Deck, h: number) {
  const top = Math.min(stops.zoom, room.h / h)
  if (top <= 1) return undefined
  let base: string | undefined
  const fits = (k: number) => {
    const made = zoomed(tree, k, stops)
    const tried = placed(made, deck, room)
    if (tried.drawn.box.h > room.h) return undefined
    base ??= placed(tree, deck, room).faults()
    return tried.faults() === base ? { made, tried: paired(made, tried.drawn) } : undefined
  }
  const best = fits(top)
  if (best !== undefined) return best
  let [low, high] = [1, top]
  let found: ReturnType<typeof fits>
  for (let step = 0; step < zoomSteps; step += 1) {
    const middle = (low + high) / 2
    const tried = fits(middle)
    if (tried === undefined) high = middle
    else [low, found] = [middle, tried]
  }
  return found
}

function spanOf(mode: string, members: readonly Laid[]) {
  const rows = new Map<number, number>()
  for (const { drawn } of members) {
    const at = mode === "row" ? 0 : Math.round(drawn.box.y)
    rows.set(at, Math.max(rows.get(at) ?? 0, drawn.box.h))
  }
  return [...rows.values()].reduce((sum, h) => sum + h, 0)
}

function groupsOf(at: Laid, depth = 0): readonly Group[] {
  const mode = modeOf(at.node)
  const open = at.kids.filter((kid) => (propsOf(kid.node).sizing?.h ?? "fixed") !== "fixed")
  const frames = open.filter((kid) => kid.node.type === "frame")
  const sets = new Map<string, Laid[]>()
  for (const kid of frames) {
    const key = across(mode) ? "" : signature(kid)
    sets.set(key, [...(sets.get(key) ?? []), kid])
  }
  const own =
    mode === "column" || across(mode)
      ? [...sets.values()]
          .filter((members) => members.length >= 2)
          .map((members) => ({ parent: at, members, span: spanOf(mode, members), depth }))
      : []
  return [...own, ...open.flatMap((kid) => groupsOf(kid, depth + 1))]
}

function chosen(root: Laid): Group | undefined {
  const groups = groupsOf(root)
  const half = root.drawn.box.h / 2
  const broad = groups.filter(({ span }) => span >= half).toSorted((a, b) => a.depth - b.depth || b.span - a.span)
  return broad[0] ?? groups.toSorted((a, b) => b.span - a.span || a.depth - b.depth)[0]
}

function padded(node: TreeNode, asked: { readonly t?: number; readonly b?: number }): TreeNode {
  const more = Object.fromEntries(Object.entries(asked).filter(([, add]) => Math.round(add) !== 0)) as {
    readonly t?: number
    readonly b?: number
  }
  if (more.t === undefined && more.b === undefined) return node
  const props = propsOf(node)
  const layout = props.layout as Layout | undefined
  if (layout === undefined || layout.mode === "none") return node
  const was = layout.padding as Sides
  const padding = { ...was, t: was.t + (more.t ?? 0), b: was.b + (more.b ?? 0) }
  const moved = new Set([
    ...(more.t === undefined ? [] : ["layout.padding.t"]),
    ...(more.b === undefined ? [] : ["layout.padding.b"]),
  ])
  const { bound, ...rest } = props as Settable & { readonly bound?: Readonly<Record<string, string>> }
  const kept = Object.entries(bound ?? {}).filter(([field]) => !moved.has(field))
  return {
    ...node,
    props: {
      ...rest,
      ...(kept.length === 0 ? {} : { bound: Object.fromEntries(kept) }),
      layout: { ...layout, padding },
    } as Settable,
  }
}

function replaced(tree: TreeNode, swap: ReadonlyMap<TreeNode, TreeNode>): TreeNode {
  const own = swap.get(tree) ?? tree
  return own.children === undefined ? own : { ...own, children: own.children.map((child) => replaced(child, swap)) }
}

type Run = { readonly laid: Laid; readonly items: number; readonly depth: number }

const hugsText = (node: TreeNode) => {
  const { text, sizing } = propsOf(node)
  return text !== undefined && (sizing?.h === "hug" || text.resize === "height" || text.resize === "widthAndHeight")
}

function runsOf(at: Laid, lines: boolean, depth = 0): readonly Run[] {
  const { text } = propsOf(at.node)
  const shown = at.kids.filter((kid) => propsOf(kid.node).hidden !== true)
  const own = [
    ...(modeOf(at.node) === "column" && shown.length >= 2 ? [{ laid: at, items: shown.length, depth }] : []),
    ...(lines && text !== undefined && text.paras.length >= 2 && hugsText(at.node)
      ? [{ laid: at, items: text.paras.length, depth }]
      : []),
  ]
  const open = shown.filter((kid) => (propsOf(kid.node).sizing?.h ?? "fixed") !== "fixed" || hugsText(kid.node))
  return [...own, ...open.flatMap((kid) => runsOf(kid, lines, depth + 1))]
}

function unbound(props: Settable, moved: (field: string) => boolean) {
  const { bound, ...rest } = props as Settable & { readonly bound?: Readonly<Record<string, string>> }
  const kept = Object.entries(bound ?? {}).filter(([field]) => !moved(field))
  return { ...rest, ...(kept.length === 0 ? {} : { bound: Object.fromEntries(kept) }) }
}

function pictureIn(at: Laid): Laid | undefined {
  const shown = at.kids.filter((kid) => propsOf(kid.node).hidden !== true)
  const own = shown.find((kid) => {
    const props = propsOf(kid.node) as Settable & { readonly role?: string }
    return props.role === "picture" && (props.sizing?.h ?? "fixed") === "fixed"
  })
  if (own !== undefined) return own
  const open = shown.filter((kid) => (propsOf(kid.node).sizing?.h ?? "fixed") !== "fixed")
  return open.map(pictureIn).find((found) => found !== undefined)
}

function spread(at: Laid, more: number, most: number, lines: boolean) {
  const picture = pictureIn(at)
  if (picture !== undefined) {
    const props = propsOf(picture.node)
    const box = props.box as Props["box"]
    const node = {
      ...picture.node,
      props: { ...unbound(props, (field) => field === "box.h"), box: { ...box, h: box.h + more } } as Settable,
    }
    return { from: picture.node, node, used: more }
  }
  const run = runsOf(at, lines).toSorted((a, b) => b.items - a.items || a.depth - b.depth)[0]
  if (run === undefined) return undefined
  const each = Math.min(more / (run.items - 1), (most * run.laid.drawn.box.h) / run.items)
  const props = propsOf(run.laid.node)
  const layout = props.layout as Layout | undefined
  const node: TreeNode =
    props.text !== undefined && run.laid.kids.length === 0
      ? {
          ...run.laid.node,
          props: {
            ...unbound(props, (field) => field.startsWith("text.")),
            text: {
              ...props.text,
              paras: props.text.paras.map((para, index) =>
                index === 0 ? para : { ...para, spaceBefore: (para.spaceBefore ?? 0) + each },
              ),
            },
          } as Settable,
        }
      : {
          ...run.laid.node,
          props: {
            ...unbound(props, (field) => field === "layout.gap"),
            layout: { ...layout, gap: (layout as { readonly gap: number }).gap + each },
          } as Settable,
        }
  return { from: run.laid.node, node, used: each * (run.items - 1) }
}

function grown(root: Laid, spare: number, most: number, lines: boolean) {
  const group = chosen(root)
  if (group === undefined) {
    const lone = spread(root, spare, most, lines)
    return {
      tree: lone === undefined ? root.node : replaced(root.node, new Map([[lone.from, lone.node]])),
      centre: false,
    }
  }
  const side = across(modeOf(group.parent.node))
  const rows = side ? new Set(group.members.map(({ drawn }) => Math.round(drawn.box.y))).size : group.members.length
  const swap = new Map<TreeNode, TreeNode>()
  for (const member of group.members) {
    const more = Math.min(spare / rows, most * member.drawn.box.h)
    const cells =
      modeOf(member.node) === "grid" ? (member.node.children ?? []).filter((kid) => kid.type === "frame") : []
    if (side) {
      const inner = spread(member, more, most, lines)
      const rest = more - (inner?.used ?? 0)
      const spaced = inner === undefined ? member.node : replaced(member.node, new Map([[inner.from, inner.node]]))
      swap.set(member.node, rest < 1 ? spaced : padded(spaced, { b: rest }))
    } else if (cells.length === 0) swap.set(member.node, padded(member.node, { t: more / 2, b: more / 2 }))
    else for (const cell of cells) swap.set(cell, padded(cell, { t: more / 2, b: more / 2 }))
  }
  return { tree: replaced(root.node, swap), centre: true }
}

function held(tree: TreeNode, h: number, top: number): TreeNode {
  const centred = padded(tree, { t: top, b: top })
  const props = propsOf(centred)
  return {
    ...centred,
    props: { ...props, box: { ...props.box!, h }, sizing: { ...props.sizing!, h: "fixed" } } as Settable,
  }
}

export function filled(
  tree: TreeNode,
  room: Room,
  sort: FillSort,
  stops: Stops,
  deck: Deck,
  known?: Resolved,
): TreeNode {
  const { sizing, layout } = propsOf(tree)
  if (sort === "keep" || room.h === undefined || layout === undefined) return tree
  if (layout.mode === "none" || layout.mode === "plot") return tree
  if (sizing?.h !== "hug" && sizing?.h !== "fixed") return tree
  const plain = known === undefined ? laid(tree, deck, room) : paired(tree, known)
  if (room.h - plain.drawn.box.h < 1) return tree
  const steps = sizing.h === "hug" && !stops.keepType
  const zoom = steps ? largest(tree, { ...room, h: room.h }, stops, deck, plain.drawn.box.h) : undefined
  const [start, first] = zoom === undefined ? [tree, plain] : [zoom.made, zoom.tried]
  const spare = room.h - first.drawn.box.h
  const growing = sort === "grow" && sizing.h === "hug" && spare >= 1
  const { tree: grew, centre } = growing
    ? grown(first, spare, stops.most, !stops.keepType)
    : { tree: start, centre: true }
  const left = room.h - (grew === start ? first : laid(grew, deck, room)).drawn.box.h
  return held(grew, room.h, centre ? Math.max(0, left) / 2 : 0)
}
