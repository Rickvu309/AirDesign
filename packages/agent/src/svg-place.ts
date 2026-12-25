import * as doom from "@airdesign/doom"

import { refused } from "./answer.js"
import { gradientFields } from "./gradient-fields.js"
import type { OperationContext } from "./operation.js"
import { bytesIn, effectsOf, layersIn, union } from "./svg-art.js"
import type { SvgLayer } from "./svg-convert.js"
import { Parts } from "./svg-parts.js"
import { convertedAway } from "./svg-pool.js"
import { type Refuser, svgText } from "./svg-sheet.js"
import { placement } from "./svg-space.js"

type Asked = {
  readonly svg: unknown
  readonly viewBox: unknown
  readonly box: unknown
  readonly name: string | undefined
  readonly target: unknown
}
type Tree = doom.TreeNode

function treeOf(layer: SvgLayer, x: number, y: number, cropped = false): Tree {
  const { box, name, opacity, children, props, masked } = layer
  return {
    type: children === undefined ? "shape" : "frame",
    ...(name === undefined ? {} : { name }),
    props: {
      ...props,
      ...(children === undefined || masked ? {} : cropped ? { clip: true } : { sizing: { w: "hug", h: "hug" } }),
      ...(opacity < 1 ? { opacity } : {}),
      box: { x: box.x - x, y: box.y - y, w: box.w, h: box.h, rotation: 0, flipH: false, flipV: false },
    },
    ...(children === undefined ? {} : { children: children.map((each) => treeOf(each, box.x, box.y)) }),
  }
}

const revisions = 150
const sizes = new WeakMap<doom.Node, number>()

function storedBytes(node: doom.Node): number {
  const known = sizes.get(node)
  if (known !== undefined) return known
  const size = doom.bytesOf(JSON.stringify(node)) + revisions
  sizes.set(node, size)
  return size
}

function unlessFull(at: OperationContext, layers: readonly SvgLayer[]): void {
  let held = 0
  for (const node of at.view.nodes.values()) held += storedBytes(node)
  const added = bytesIn(layers)
  const { deckBytes } = doom.limits
  if (held + added <= deckBytes) return
  const mb = (bytes: number) => (bytes / 1e6).toFixed(1)
  at.refuse(
    refused("limit", {
      field: "svg",
      note: `The deck holds ${mb(held)} MB, with the layers it keeps for undo, and this drawing adds ${mb(added)} MB. Past ${mb(deckBytes)} MB no agent can read or change the deck. Removing or redrawing layers frees no room. Draw it with fewer points, or draw it in a new deck.`,
    }),
  )
}

function unlessCrowded(at: OperationContext, layers: readonly SvgLayer[], redraw = false): void {
  const held = doom.countsOf(at.view).elements
  const added = layersIn(layers)
  const { elements } = doom.limits
  if (held + added <= elements) return
  const counted = (count: number) => count.toLocaleString("en-US")
  at.refuse(
    refused("limit", {
      field: "svg",
      note: `The deck holds ${counted(held)} layers and this drawing adds ${counted(added)}, more than the ${counted(elements)} one deck takes, so nothing changed. ${redraw ? "A redraw needs room for the new part before the old one goes. " : ""}Draw it with fewer shapes, or remove layers first.`,
    }),
  )
}

export const refuserOf = (at: OperationContext): Refuser => ({
  refuse: (code, note, field = "svg") => at.refuse(refused(code, { field, note })),
})

export async function drawSvg(at: OperationContext, container: doom.Node, asked: Asked) {
  const { viewBox, box } = asked
  const refuser = refuserOf(at)
  const svg = svgText(refuser, asked.svg)
  if (viewBox !== undefined || box !== undefined) placement(refuser, viewBox ?? [0, 0, 1, 1], box)
  const spot = asked.target === undefined ? undefined : redrawSpot(at, container, asked)
  const { size, theme } = doom.deckOf(at.view)
  const made = await convertedAway(refuser, at.account, {
    svg,
    viewBox,
    box,
    slide: container.type === "slide",
    redraw: spot !== undefined,
    size: { w: size.w, h: size.h },
    theme,
    fades: gradientFields,
  })
  unlessFull(at, made.layers)
  const left = made.left.length > 0 ? { left: made.left } : {}
  if (spot !== undefined) {
    const { id, parts } = await at.allOrNothing(() => redrawn(at, spot, made.layers))
    at.cut(container.id, [])
    at.cut(id, made.cut)
    const space = {
      parent: container.id,
      ...(viewBox === undefined ? {} : { viewBox }),
      ...(box === undefined ? {} : { box }),
    }
    return { id, parts: parts.all(), space, ...left }
  }
  const drawing = { name: asked.name ?? "Drawing", box: made.box, opacity: 1, children: made.layers }
  unlessCrowded(at, [drawing])
  const [id] = await at.step({ op: "paste", parent: container.id, piece: treeOf(drawing, 0, 0, made.cropped) })
  at.named(asked.name, [id!])
  at.cut(id!, made.cut)
  const parts = new Parts()
  doom.childrenOf(at.view, id!).forEach((node, i) => parts.name(at.view, node.id, made.layers[i]!))
  return { id, parts: parts.all(), space: { parent: id, ...made.space }, ...left }
}

function blurOf(effects: doom.Props["effects"] | undefined): number {
  const blur = effectsOf(effects).find((effect) => effect.kind === "layerBlur")
  return blur !== undefined && "radius" in blur ? blur.radius : 0
}

type Spot = { readonly old: doom.Node; readonly x: number; readonly y: number }

function redrawSpot(at: OperationContext, container: doom.Node, asked: Asked): Spot {
  const old = at.node(asked.target, "target")
  const holders: doom.Node[] = []
  for (let up = doom.parentOf(old); up && holders.at(-1)?.id !== container.id;) {
    const node = at.view.nodes.get(up.id)!
    holders.push(node)
    up = doom.parentOf(node)
  }
  const drawing = holders.at(-1)
  if (drawing?.id !== container.id || drawing.type !== "frame" || asked.name !== undefined)
    return at.refuse(
      refused("field", {
        field: "target",
        note: "Redraw one part with target from parts and the space draw returned: draw({ ...art.space, target: art.parts.Head, svg }). It keeps its name.",
      }),
    )
  if (at.guarded(old.id)) return at.refuse(refused("person-protected", { field: "target", node: old.id }))
  let [x, y] = [0, 0]
  for (const holder of holders.slice(0, -1)) {
    const box = doom.propOf(holder, "box")
    x += box?.x ?? 0
    y += box?.y ?? 0
  }
  return { old, x, y }
}

async function redrawn(at: OperationContext, { old, x, y }: Spot, layers: readonly SvgLayer[]) {
  const [first] = layers
  const alone = layers.length === 1 && !first?.masked ? first : undefined
  const parts = new Parts()
  if (old.type === "frame") {
    const inside = alone?.children ?? layers
    const drawn = union(inside.map((layer) => layer.box))
    const origin = { x: Math.floor(drawn.x), y: Math.floor(drawn.y) }
    const before = doom.childrenOf(at.view, old.id).map(({ id }) => id)
    const most = doom.limits.batch - doom.limits.delete
    if (inside.length > most)
      return at.refuse(
        refused("limit", {
          field: "svg",
          note: `It puts ${String(inside.length)} shapes side by side in the redrawn part, and a redraw takes ${String(most)}. Gather them in a few g elements, each with an id.`,
        }),
      )
    unlessCrowded(at, inside, true)
    if (alone?.id !== undefined && alone.children) parts.add(alone.id, old.id)
    for (const layer of inside) {
      const [id] = await at.step({
        op: "paste",
        parent: old.id,
        piece: treeOf(layer, origin.x, origin.y),
      })
      parts.name(at.view, id!, layer)
    }
    for (let from = 0; from < before.length; from += doom.limits.delete)
      await at.edit({ op: "remove", targets: before.slice(from, from + doom.limits.delete) })
    const opacity = alone?.children ? alone.opacity : 1
    const blur = alone?.children ? blurOf(alone.props?.effects) : 0
    await at.edit({
      op: "update",
      target: old.id,
      box: { x: origin.x - x, y: origin.y - y },
      ...(opacity === (doom.propOf(old, "opacity") ?? 1) ? {} : { opacity }),
      ...(blur === blurOf(doom.propOf(old, "effects")) ? {} : { blur }),
    })
    return { id: old.id, parts }
  }
  const label = doom.propOf(old, "name")
  const whole = alone ?? {
    box: union(layers.map((layer) => layer.box)),
    opacity: 1,
    children: layers,
  }
  unlessCrowded(at, [whole], true)
  const piece = treeOf({ ...whole, name: label ?? whole.name }, x, y)
  const [made] = await at.step({
    op: "paste",
    parent: doom.parentOf(old)!.id,
    piece,
  })
  await at.edit({ op: "move", targets: [made!], after: old.id })
  await at.edit({ op: "remove", targets: [old.id] })
  parts.name(at.view, made!, whole)
  return { id: made!, parts }
}
