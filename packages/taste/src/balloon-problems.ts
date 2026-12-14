import {
  type Box,
  type Doom,
  type Node,
  type NodeId,
  type Resolved,
  childrenOf,
  deckOf,
  descendantsOf,
  measureWith,
  pathHolds,
  propOf,
  resolveSlide,
} from "@airdesign/doom"

import type { SoundProblem } from "./sound-problems.js"
import { type Point, holdsBox, nearestFit, panelOutline } from "./panel-room.js"
import { counts, quote } from "./tree/index.js"

export type BalloonProblem = {
  readonly node: NodeId
  readonly code: "balloon-on-face" | "balloon-on-balloon" | "balloon-order"
  readonly says: string
}

export type PanelProblem = SoundProblem | BalloonProblem

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Shape = { readonly at: Rect; readonly cols: number; readonly rows: number; readonly cells: readonly boolean[] }

const facts = counts({ covered: 0.08, across: 9, grain: 3, step: 4, sameRow: 0.5, middle: 0.5 })
const head = /^Head(?: \d{1,4})?$/
const eastAsian = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u
const still: Point = { x: 0, y: 0 }

const shown = (node: Node) => propOf(node, "hidden") !== true
const blockOf = (node: Node) => propOf(node, "origin")?.block

function laidOf(doom: Doom, slide: NodeId): ReadonlyMap<NodeId, Rect> {
  const laid = new Map<NodeId, Rect>()
  const walk = (nodes: readonly Resolved[], from: Point) => {
    for (const node of nodes) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      laid.set(node.id as NodeId, own)
      walk(node.children, own)
    }
  }
  walk(resolveSlide(doom, slide, measureWith({})), still)
  return laid
}

const within = (box: Rect, { x, y }: Point) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h

function shapeOf(doom: Doom, laid: ReadonlyMap<NodeId, Rect>, root: NodeId): Shape | undefined {
  const at = laid.get(root)
  const parts = descendantsOf(doom, root).flatMap((node) => {
    const geometry = propOf(node, "geometry")
    const box = laid.get(node.id)
    return geometry?.kind === "path" && box !== undefined && box.w > 0 && box.h > 0 && shown(node)
      ? [{ box, holds: pathHolds(geometry.d) }]
      : []
  })
  if (at === undefined || at.w <= 0 || at.h <= 0 || parts.length === 0) return undefined
  const [cols, rows] = [Math.max(1, Math.ceil(at.w / facts.grain)), Math.max(1, Math.ceil(at.h / facts.grain))]
  const cells = Array.from({ length: cols * rows }, (_, cell) => {
    const p = {
      x: at.x + ((cell % cols) + facts.middle) * (at.w / cols),
      y: at.y + (Math.floor(cell / cols) + facts.middle) * (at.h / rows),
    }
    return parts.some(
      ({ box, holds }) => within(box, p) && holds({ x: (p.x - box.x) / box.w, y: (p.y - box.y) / box.h }),
    )
  })
  return { at, cols, rows, cells }
}

function holdsAt(shape: Shape, p: Point, by: Point): boolean {
  const col = Math.floor(((p.x - by.x - shape.at.x) / shape.at.w) * shape.cols)
  const row = Math.floor(((p.y - by.y - shape.at.y) / shape.at.h) * shape.rows)
  return col >= 0 && row >= 0 && col < shape.cols && row < shape.rows && shape.cells[row * shape.cols + col] === true
}

const grid = (box: Rect, keep: (p: Point) => boolean) =>
  Array.from({ length: facts.across * facts.across }, (_, at) => ({
    x: box.x + ((at % facts.across) + facts.middle) * (box.w / facts.across),
    y: box.y + (Math.floor(at / facts.across) + facts.middle) * (box.h / facts.across),
  })).filter(keep)

const faceSamples = (box: Rect) =>
  grid(box, ({ x, y }) => {
    const [dx, dy] = [(x - box.x) / box.w - facts.middle, (y - box.y) / box.h - facts.middle]
    return dx * dx + dy * dy <= facts.middle * facts.middle
  })

const shapeSamples = (shape: Shape) => grid(shape.at, (p) => holdsAt(shape, p, still))

const share = (shape: Shape, samples: readonly Point[], by: Point) =>
  samples.length === 0 ? 0 : samples.filter((p) => holdsAt(shape, p, by)).length / samples.length

const moved = (samples: readonly Point[], by: Point) => samples.map(({ x, y }) => ({ x: x + by.x, y: y + by.y }))

function holderOf(doom: Doom, node: Node, slide: NodeId): NodeId {
  let at = propOf(node, "parent")?.id
  while (at !== undefined && at !== slide) {
    const parent = doom.nodes.get(at)
    if (parent === undefined || propOf(parent, "clip") === true) return at
    at = propOf(parent, "parent")?.id
  }
  return slide
}

const who = (node: Node) => {
  const name = propOf(node, "name")
  return name ? `${quote(name)} (${node.id})` : node.id
}

const tailOf = (node: Node): readonly [number, number] | undefined => {
  const tail = (propOf(node, "origin")?.props as { readonly tail?: unknown } | undefined)?.tail
  return Array.isArray(tail) && tail.length === 2 && tail.every((each) => typeof each === "number")
    ? [tail[0] as number, tail[1] as number]
    : undefined
}

const placeWords = (node: Node, from: Point, to: Point) => {
  const tail = tailOf(node)
  const aimed =
    tail === undefined
      ? ""
      : ` with tail [${String(Math.round(tail[0] + from.x - to.x))}, ${String(Math.round(tail[1] + from.y - to.y))}]`
  return `to x ${String(Math.round(to.x))}, y ${String(Math.round(to.y))}${aimed}`
}

type Seen = {
  readonly node: Node
  readonly shape: Shape
  readonly samples: readonly Point[]
  readonly holder: NodeId
  readonly box: Box
}
type Face = { readonly character: Node; readonly samples: readonly Point[]; readonly holder: NodeId }

function covering(
  doom: Doom,
  slide: NodeId,
  laid: ReadonlyMap<NodeId, Rect>,
  seen: readonly Seen[],
  faces: readonly Face[],
) {
  return seen.flatMap((balloon, at): BalloonProblem[] => {
    const near = faces.filter(({ holder }) => holder === balloon.holder)
    const others = seen.filter((other) => other !== balloon && other.holder === balloon.holder)
    const face = near.find(({ samples }) => share(balloon.shape, samples, still) >= facts.covered)
    const under = seen
      .slice(0, at)
      .find((other) => other.holder === balloon.holder && share(balloon.shape, other.samples, still) >= facts.covered)
    if (face === undefined && under === undefined) return []
    const parent = propOf(balloon.node, "parent")?.id
    const room = (parent === undefined ? undefined : laid.get(parent)) ?? { x: 0, y: 0, ...deckOf(doom).size }
    const outline = parent === undefined || parent === slide ? undefined : panelOutline(doom, parent)
    const clear = (box: Box) => {
      const by = { x: box.x - balloon.box.x, y: box.y - balloon.box.y }
      const inside =
        outline === undefined
          ? box.x >= 0 && box.y >= 0 && box.x + box.w <= room.w && box.y + box.h <= room.h
          : holdsBox(outline, box)
      return (
        inside &&
        near.every(({ samples }) => share(balloon.shape, samples, by) < facts.covered) &&
        others.every(
          (other) =>
            share(balloon.shape, other.samples, by) < facts.covered &&
            share(other.shape, moved(balloon.samples, by), still) < facts.covered,
        )
      )
    }
    const spot = nearestFit(clear, balloon.box, Math.ceil(Math.max(room.w, room.h)), facts.step)
    const what = face === undefined ? `the balloon ${who(under!.node)}` : `the face of ${who(face.character)}`
    const says =
      spot === undefined
        ? `It covers ${what}, and no place in its panel clears every face and balloon. Make the box smaller, or move ${face === undefined ? "the other balloon" : "the character"}.`
        : `It covers ${what}. Move it ${placeWords(balloon.node, balloon.box, spot)} to clear every face and balloon in its panel.`
    return [{ node: balloon.node.id, code: face === undefined ? "balloon-on-balloon" : "balloon-on-face", says }]
  })
}

function rightToLeft(doom: Doom, slide: NodeId, laid: ReadonlyMap<NodeId, Rect>, words: readonly string[]): boolean {
  const panels = childrenOf(doom, slide)
    .filter((node) => shown(node) && node.type === "frame" && propOf(node, "clip") === true)
    .flatMap((node) => laid.get(node.id) ?? [])
  const votes = panels.slice(1).reduce((sum, b, at) => {
    const a = panels[at]!
    const overlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
    if (overlap < facts.sameRow * Math.min(a.h, b.h)) return sum
    return sum + Math.sign(b.x + b.w / 2 - (a.x + a.w / 2))
  }, 0)
  return votes === 0 ? words.some((each) => eastAsian.test(each)) : votes < 0
}

function readsBefore(a: Rect, b: Rect, rtl: boolean): boolean {
  const overlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  if (overlap < facts.sameRow * Math.min(a.h, b.h)) return a.y < b.y
  const [ax, bx] = [a.x + a.w / 2, b.x + b.w / 2]
  return rtl ? ax > bx : ax < bx
}

function ordering(laid: ReadonlyMap<NodeId, Rect>, seen: readonly Seen[], rtl: boolean) {
  const parents = [...new Set(seen.map(({ node }) => propOf(node, "parent")?.id))]
  return parents.flatMap((parent): BalloonProblem[] => {
    const lettered = seen.filter(({ node }) => propOf(node, "parent")?.id === parent)
    for (const [later, second] of lettered.entries())
      for (const first of lettered.slice(0, later)) {
        const [a, b] = [laid.get(first.node.id), laid.get(second.node.id)]
        if (a === undefined || b === undefined || !readsBefore(b, a, rtl)) continue
        const way = rtl ? "right-to-left" : "left-to-right"
        const says = `It reads before ${who(first.node)} on this ${way} page, top before bottom, but its words come after. Swap their places: move it ${placeWords(second.node, second.box, first.box)} and ${who(first.node)} ${placeWords(first.node, first.box, second.box)}.`
        return [{ node: second.node.id, code: "balloon-order", says }]
      }
    return []
  })
}

function onSlide(doom: Doom, slide: NodeId): readonly BalloonProblem[] {
  const all = descendantsOf(doom, slide).filter(shown)
  const balloons = all.filter((node) => blockOf(node) === "balloon")
  if (balloons.length === 0) return []
  const laid = laidOf(doom, slide)
  const seen = balloons.flatMap((node): Seen[] => {
    const shape = shapeOf(doom, laid, node.id)
    const box = propOf(node, "box")
    return shape === undefined || box === undefined
      ? []
      : [{ node, shape, box, samples: shapeSamples(shape), holder: holderOf(doom, node, slide) }]
  })
  const faces = all
    .filter((node) => blockOf(node) === "character")
    .flatMap((character) =>
      descendantsOf(doom, character.id)
        .filter((node) => shown(node) && head.test(propOf(node, "name") ?? ""))
        .flatMap((node) => laid.get(node.id) ?? [])
        .map((box) => ({ character, samples: faceSamples(box), holder: holderOf(doom, character, slide) })),
    )
  const words = balloons.map((node) => {
    const text = (propOf(node, "origin")?.props as { readonly text?: unknown } | undefined)?.text
    return typeof text === "string" ? text : ""
  })
  return [...covering(doom, slide, laid, seen, faces), ...ordering(laid, seen, rightToLeft(doom, slide, laid, words))]
}

export function balloonProblems(doom: Doom, slides: readonly NodeId[]): readonly BalloonProblem[] {
  return slides.flatMap((slide) => onSlide(doom, slide))
}
