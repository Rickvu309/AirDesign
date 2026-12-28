import { shotOf } from "../history/index.js"
import type { Doom, FilmShape, Node, NodeId, Props, Write } from "../model/index.js"
import { childrenOf, deckNode, deckOf, descendantsOf, propOf, sameValue, slidesOf } from "../model/index.js"
import { inShape, shapeSizes } from "../shapes/index.js"

type Size = Props["size"]
type Box = Props["box"]
type Pose = NonNullable<Props["motion"]["moves"][number]["from"]>
type Growth = { readonly w: number; readonly h: number }

const near = 0.02
const aside = 0.08
const isPicture = (layer: Node) => propOf(layer, "fills")?.some(({ kind }) => kind === "image") === true

const isWhole = (layer: Node, { w, h }: Size): boolean => {
  const box = propOf(layer, "box")
  if (box === undefined || isPicture(layer)) return false
  const off = [box.x / w, box.y / h, (box.x + box.w) / w - 1, (box.y + box.h) / h - 1]
  return off.every((each) => Math.abs(each) <= near)
}

const covers = ({ x, y, w, h }: Box, size: Size) => x <= 0 && y <= 0 && x + w >= size.w && y + h >= size.h

const fits = ({ x, y, w, h }: Box, size: Size) =>
  x >= -near * size.w && y >= -near * size.h && x + w <= size.w * (1 + near) && y + h <= size.h * (1 + near)

function writtenFor(view: Doom, slide: NodeId, was: Size, now: Size): boolean {
  const boxes = childrenOf(view, slide).flatMap((layer) => propOf(layer, "box") ?? [])
  if (boxes.length === 0 || !boxes.every((box) => fits(box, now))) return false
  const [left, top] = [Math.min(...boxes.map(({ x }) => x)), Math.min(...boxes.map(({ y }) => y))]
  const right = Math.max(...boxes.map(({ x, w }) => x + w))
  const low = Math.max(...boxes.map(({ y, h }) => y + h))
  const isMiddle = (size: Size) =>
    Math.abs((left + right) / 2 / size.w - 0.5) <= aside && Math.abs((top + low) / 2 / size.h - 0.5) <= aside
  const isOutside = boxes.some(({ x, y, w, h }) => x + w / 2 > was.w || y + h / 2 > was.h)
  const isLarge = right - left >= now.w / 2 && low - top >= now.h / 2
  return isOutside || (isLarge && isMiddle(now) && !isMiddle(was))
}

function movedBy(layer: Node, { w, h }: Growth): Node {
  const motion = propOf(layer, "motion")
  if (motion === undefined) return layer
  const grown = <Posed extends Pose>(pose: Posed): Posed => ({
    ...pose,
    ...(pose.x === undefined ? {} : { x: pose.x * w }),
    ...(pose.y === undefined ? {} : { y: pose.y * h }),
    ...(pose.w === undefined ? {} : { w: pose.w * w }),
    ...(pose.h === undefined ? {} : { h: pose.h * h }),
  })
  const moves = motion.moves.map((move) => ({
    ...move,
    ...(move.from === undefined ? {} : { from: grown(move.from) }),
    ...(move.to === undefined ? {} : { to: grown(move.to) }),
    ...(move.steps === undefined ? {} : { steps: move.steps.map(grown) }),
  }))
  return { ...layer, motion: { ...motion, moves } } as Node
}

function shifted(layer: Node, by: Pick<Box, "x" | "y">): Node {
  const [box, drawn] = [propOf(layer, "box"), propOf(layer, "geometry")]
  const moved = <Point extends object>(point: Point) =>
    "x" in point && "y" in point ? { ...point, x: (point.x as number) + by.x, y: (point.y as number) + by.y } : point
  return {
    ...layer,
    ...(box && { box: moved(box) }),
    ...(drawn?.kind === "line" && { geometry: { ...drawn, start: moved(drawn.start), end: moved(drawn.end) } }),
  } as Node
}

type Sizes = { readonly view: Doom; readonly was: Size; readonly now: Size }

function spread(laid: Map<NodeId, Node>, sizes: Sizes, layer: Node) {
  const { view, was, now } = sizes
  const by = Math.min(now.w / was.w, now.h / was.h)
  const next = laid.get(layer.id)!
  const box = propOf(next, "box")!
  const grown = movedBy(next, { w: now.w / was.w / by, h: now.h / was.h / by })
  laid.set(layer.id, { ...grown, box: { ...box, x: 0, y: 0, ...now } } as Node)
  if (propOf(layer, "layout") !== undefined) return
  const band = { x: (now.w - was.w * by) / 2, y: (now.h - was.h * by) / 2 }
  for (const child of childrenOf(view, layer.id))
    if (isWhole(child, was)) spread(laid, sizes, child)
    else laid.set(child.id, shifted(laid.get(child.id)!, band))
}

function cover(laid: Map<NodeId, Node>, { was, now }: Sizes, layer: Node) {
  const most = Math.max(now.w / was.w, now.h / was.h)
  const more = most / Math.min(now.w / was.w, now.h / was.h)
  const next = laid.get(layer.id)!
  const box = propOf(next, "box")!
  const placed = {
    x: now.w / 2 + (box.x - now.w / 2) * more,
    y: now.h / 2 + (box.y - now.h / 2) * more,
    w: box.w * more,
    h: box.h * more,
  }
  laid.set(layer.id, { ...movedBy(next, { w: more, h: more }), box: { ...box, ...placed } } as Node)
}

export function reshapedWrites(view: Doom, shape: FilmShape): readonly Write[] {
  const [deck, was, now] = [deckNode(view)!, deckOf(view).size, shapeSizes[shape]]
  const laid = new Map(inShape(view, shape).nodes)
  const sizes = { view, was, now }
  const slides = slidesOf(view).filter(({ id }) => {
    const layered = propOf(view.nodes.get(id), "timing") !== undefined
    return !layered || !writtenFor(view, id, was, now)
  })
  const writes: Write[] = [{ node: deck.id, prop: "size", value: now }]
  for (const { id } of slides) {
    for (const layer of childrenOf(view, id)) {
      const box = propOf(layer, "box")
      const isLeaf = childrenOf(view, layer.id).length === 0 && !isPicture(layer) && propOf(layer, "text") === undefined
      if (shotOf(layer) !== undefined || isWhole(layer, was)) spread(laid, sizes, layer)
      else if (isLeaf && box !== undefined && covers(box, was)) cover(laid, sizes, layer)
    }
    for (const node of [view.nodes.get(id)!, ...descendantsOf(view, id)])
      for (const [prop, value] of Object.entries(laid.get(node.id)!))
        if (!sameValue(value, node[prop as keyof Node]))
          writes.push({ node: node.id, prop: prop as Write["prop"], value })
  }
  return writes
}
