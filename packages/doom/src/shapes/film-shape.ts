import type { Doom, FilmShape, LayerIn, Node, NodeId, Point, Props, Text, Timing } from "../model/index.js"
import { childrenOf, deckNode, deckOf, filmShapes, propOf, sameValue, slidesOf } from "../model/index.js"
import { laidFor } from "./laid-for.js"
import { alike, type Laying, sizedLayer, tidy, within } from "./sized-layer.js"
import { type Line, scaleOf } from "./scale-of.js"
import { breaksIn, lettersOf, paraLook, sameWords, wordsIn } from "./words-in.js"

export const shapeSizes: Readonly<Record<FilmShape, Props["size"]>> = {
  wide: { w: 1920, h: 1080 },
  tall: { w: 1080, h: 1920 },
  square: { w: 1080, h: 1080 },
}

type Size = Props["size"]
type Move = Props["motion"]["moves"][number]
type Pose = NonNullable<Move["from"]>
type Look = NonNullable<Timing["camera"]>[number]

export function shapeOf({ w, h }: Size): FilmShape {
  const far = (shape: FilmShape) => Math.abs(Math.log((w * shapeSizes[shape].h) / (h * shapeSizes[shape].w)))
  return filmShapes.toSorted((one, other) => far(one) - far(other))[0]!
}

export const shapesIn = (fold: Doom): readonly FilmShape[] =>
  filmShapes.filter((shape) => slidesOf(fold).some((slide) => propOf(slide, "timing")?.shapes?.[shape] !== undefined))

function lineIn(drawn: Props["geometry"] | undefined, line: NonNullable<LayerIn["line"]>) {
  if (drawn?.kind !== "line") return {}
  const { start, end } = drawn
  const own = { ...("node" in start ? {} : { start: line.start }), ...("node" in end ? {} : { end: line.end }) }
  return { geometry: { ...drawn, ...said(own) } }
}

const movedIn = (move: Move, { from, to, steps }: NonNullable<LayerIn["moves"]>[number]): Move => ({
  ...move,
  ...(move.from === undefined ? {} : { from: { ...move.from, ...from } }),
  ...(move.to === undefined ? {} : { to: { ...move.to, ...to } }),
  ...(move.steps === undefined ? {} : { steps: move.steps.map((step, at) => ({ ...step, ...steps?.[at] })) }),
})

function layerIn(fold: Doom, node: Node, laying: Laying, own: LayerIn): Node {
  const { box, hidden, radius, layout, line, moves = [] } = own
  const sized = sizedLayer(fold, node, laying, box)
  const text = propOf(sized, "text")
  const { shapes: _shapes, ...motion } = propOf(sized, "motion") ?? { moves: [] }
  return {
    ...sized,
    ...(hidden === undefined ? {} : { hidden }),
    ...(radius === undefined ? {} : { radius }),
    ...(layout === undefined ? {} : { layout }),
    ...(line && lineIn(propOf(sized, "geometry"), line)),
    ...(text && { text: wordsIn(text, own) }),
    ...(propOf(sized, "motion") && {
      motion: {
        ...motion,
        moves: motion.moves.map((move) => movedIn(move, moves.find(({ id }) => id === move.id) ?? { id: move.id })),
      },
    }),
  } as Node
}

const across = (was: Size, now: Size) => {
  const by = Math.min(now.w / was.w, now.h / was.h)
  const place = ({ x, y }: Point) => ({ x: now.w / 2 + (x - was.w / 2) * by, y: now.h / 2 + (y - was.h / 2) * by })
  return { by, place }
}

function lookedBy(looks: readonly Look[] | undefined, { by, place }: ReturnType<typeof across>) {
  return looks?.map((look): Look => {
    const { x, y } = place({ x: look.x ?? 0, y: look.y ?? 0 })
    return {
      ...look,
      ...(look.x === undefined ? {} : { x: tidy(x) }),
      ...(look.y === undefined ? {} : { y: tidy(y) }),
      ...(look.w === undefined ? {} : { w: tidy(look.w * by) }),
    }
  })
}

function timingIn(timing: Timing, shape: FilmShape, over: ReturnType<typeof across>): Timing {
  const { shapes, camera: looks, join, ground, ...kept } = timing
  const own = shapes?.[shape] ?? {}
  const camera = own.camera ?? lookedBy(looks, over)
  return {
    ...kept,
    ...(camera === undefined ? {} : { camera }),
    ...(join && { join: { ...join, ...(own.join === undefined ? {} : { side: own.join }) } }),
    ...(ground && { ground: { ...ground, ...(own.ground === undefined ? {} : { side: own.ground }) } }),
  }
}

type Walk = { readonly fold: Doom; readonly shape: FilmShape; readonly nodes: Map<NodeId, Node> }

function layIn({ fold, shape, nodes }: Walk, id: NodeId, { by, place }: Pick<Laying, "by" | "place">) {
  for (const { id: child } of childrenOf(fold, id)) {
    const node = fold.nodes.get(child)!
    const own = propOf(node, "motion")?.shapes?.[shape] ?? {}
    const scale = own.scale ?? by
    nodes.set(child, layerIn(fold, node, { by: scale, within: by, place }, own))
    layIn({ fold, shape, nodes }, child, within(scale))
  }
}

export function inShape(fold: Doom, shape: FilmShape): Doom {
  const deck = deckNode(fold)!
  const [was, now] = [deckOf(fold).size, shapeSizes[shape]]
  if (shapeOf(was) === shape) return fold
  const over = across(was, now)
  const nodes = new Map(fold.nodes)
  const [w, h] = [(was.w * over.by) / now.w, (was.h * over.by) / now.h]
  const band = { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
  const bands = new Map<NodeId, typeof band>()
  nodes.set(deck.id, { ...deck, size: now })
  for (const slide of slidesOf(fold)) {
    const timing = propOf(slide, "timing")
    if (timing === undefined) continue
    nodes.set(slide.id, { ...slide, timing: timingIn(timing, shape, over) } as Node)
    layIn({ fold, shape, nodes }, slide.id, over)
    if (!laidFor(fold, slide.id, shape)) bands.set(slide.id, band)
  }
  return { ...fold, nodes, bands }
}

export type NotKept = {
  readonly node: NodeId
  readonly why: "layers" | "words" | "lines" | "sizes" | "moves" | "timing" | "look"
  readonly prop?: string
}
export type Kept = {
  readonly motion: ReadonlyMap<NodeId, Props["motion"] | null>
  readonly timing: ReadonlyMap<NodeId, Timing>
}

class Differs {
  readonly told: NotKept
  constructor(told: NotKept) {
    this.told = told
  }
}

const near = (one = 0, other = 0) => Math.abs(one - other) < 0.02

const isEmpty = (value: object) => Object.keys(value).length === 0
const said = <Value extends object>(value: Value): Partial<Value> =>
  Object.fromEntries(
    Object.entries(value).filter(
      ([, each]) => each !== undefined && !(typeof each === "object" && each !== null && isEmpty(each)),
    ),
  ) as Partial<Value>

const placed = ["x", "y", "w", "h", "rotation"] as const
const posed = [
  ...(["x", "y", "scale", "scaleX", "scaleY", "rotate"] as const),
  ...(["w", "h", "radius", "scroll", "lift", "blur", "opacity"] as const),
] as const
const rests: Partial<Record<(typeof posed)[number], number>> = {
  x: 0,
  y: 0,
  scale: 1,
  rotate: 0,
  blur: 0,
  lift: 0,
  opacity: 1,
}

function poseOver(was: Pose | undefined, now: Pose | undefined, refuse: () => never): Pose | undefined {
  if (was === undefined || now === undefined) return was === now ? undefined : refuse()
  const rest = (pose: Pose) =>
    Object.fromEntries(Object.entries(pose).filter(([name]) => !posed.some((own) => own === name)))
  if (!sameValue(rest(was), rest(now))) refuse()
  const over = posed.flatMap((name) => {
    const [before, after] = [was[name], now[name] ?? (was[name] === undefined ? undefined : rests[name])]
    if (after === undefined) return before === undefined ? [] : refuse()
    return before !== undefined && near(before, after) ? [] : [[name, after]]
  })
  return over.length === 0 ? undefined : Object.fromEntries(over)
}

function moveOver(was: Move, now: Move | undefined, refuse: () => never) {
  const { from, to, steps = [], ...timed } = was
  const { from: nextFrom, to: nextTo, steps: next = [], ...after } = now ?? refuse()
  if (!sameValue(timed, after) || steps.length !== next.length) refuse()
  const over = steps.map((step, at) => poseOver(step, next[at], refuse) ?? {})
  const own = said({
    from: poseOver(from, nextFrom, refuse),
    to: poseOver(to, nextTo, refuse),
    ...(over.every(isEmpty) ? {} : { steps: over }),
  })
  return isEmpty(own) ? [] : [{ id: was.id, ...own }]
}

const shared = <Value>(values: readonly Value[]) =>
  values.every((value) => value === values[0]) ? values[0] : undefined

function textOver(was: Text, now: Text, refuse: (why: NotKept["why"]) => never) {
  if (!sameWords(was.chars, now.chars)) refuse("words")
  const [align, lineHeight] = [
    shared(now.paras.map((para) => para.align)),
    shared(now.paras.map((para) => para.lineHeight)),
  ]
  const breaks = breaksIn(now.chars)
  const own = {
    ...(sameValue(breaksIn(was.chars), breaks) ? {} : { breaks }),
    ...(was.paras.every((para) => para.align === align) ? {} : { align }),
    ...(was.paras.every((para) => para.lineHeight === lineHeight) ? {} : { lineHeight }),
    ...(was.resize === now.resize ? {} : { resize: now.resize }),
  } as LayerIn
  const [before, after] = [lettersOf(was), lettersOf(now)]
  if (before.length !== after.length) refuse("words")
  if (!before.every(({ look }, at) => sameValue(look, after[at]!.look))) refuse("look")
  if (!before.every(({ size }, at) => alike(size, after[at]!.size, true))) refuse("sizes")
  const looks = was.paras.map(paraLook)
  if (!now.paras.map(paraLook).every((look) => looks.some((each) => alike(each, look)))) refuse("lines")
  const rest = ({ chars: _chars, spans: _spans, paras: _paras, resize: _resize, ...held }: Text) => held
  if (!alike(rest(was), rest(now))) refuse("look")
  return own
}

function lineOver(was: Line, now: Line, refuse: () => never): LayerIn["line"] {
  const over = (["start", "end"] as const).flatMap((name) => {
    const [before, after] = [was[name], now[name]]
    if ("node" in before || "node" in after) return sameValue(before, after) ? [] : refuse()
    return alike(before, after) ? [] : [[name, after]]
  })
  const rest = ({ start: _start, end: _end, channels: _channels, ...held }: Line) => held
  if (!alike(rest(was), rest(now))) refuse()
  return over.length === 0 ? undefined : Object.fromEntries(over)
}

const compared = ["type", "parent", "name", "locked", "sizing", "cell", "plot", "graph", "absolute", "opacity"] as const
const drawn = ["fills", "strokes", "stroke", "effects", "clip", "mask", "link", "origin", "bound"] as const

function layerOver(walk: Walk & { readonly edited: Doom }, id: NodeId, laying: Laying): LayerIn {
  const { fold, edited } = walk
  const refuse = (why: NotKept["why"], prop?: string): never => {
    throw new Differs({ node: id, why, ...(prop === undefined ? {} : { prop }) })
  }
  const now = edited.nodes.get(id) ?? refuse("layers")
  const source = fold.nodes.get(id)!
  const [box, wanted] = [propOf(sizedLayer(fold, source, laying), "box"), propOf(now, "box")]
  const boxOver = Object.fromEntries(
    box && wanted ? placed.flatMap((name) => (near(box[name], wanted[name]) ? [] : [[name, wanted[name]]])) : [],
  )
  const was = sizedLayer(fold, source, laying, boxOver)
  const [text, next] = [propOf(was, "text"), propOf(now, "text")]
  const [motion, moved] = [propOf(was, "motion"), propOf(now, "motion")]
  const [round, turned] = [propOf(was, "radius"), propOf(now, "radius")]
  const [flow, flows] = [propOf(was, "layout"), propOf(now, "layout")]
  for (const prop of [...compared, ...drawn])
    if (!alike(propOf(was, prop), propOf(now, prop))) refuse(prop === "parent" ? "layers" : "look", prop)
  const [drew, draws] = [propOf(was, "geometry"), propOf(now, "geometry")]
  const lines = drew?.kind === "line" && draws?.kind === "line"
  if (!lines && !alike(drew, draws)) refuse("look", "geometry")
  if ((motion?.moves.length ?? 0) !== (moved?.moves.length ?? 0)) refuse("moves")
  if (!sameValue({ ...motion, shapes: 0, moves: 0 }, { ...moved, shapes: 0, moves: 0 })) refuse("moves")
  if (box?.flipH !== wanted?.flipH || box?.flipV !== wanted?.flipV) refuse("look", "flip")
  const hidden = propOf(now, "hidden") ?? false
  const still = refuse.bind(undefined, "moves") as () => never
  return said({
    box: boxOver,
    ...(hidden === (propOf(was, "hidden") ?? false) ? {} : { hidden }),
    ...(alike(round, turned, true) ? {} : { radius: typeof turned === "number" ? turned : refuse("look", "radius") }),
    ...(alike(flow, flows) ? {} : { layout: flows ?? refuse("look", "layout") }),
    ...(text && next ? textOver(text, next, refuse) : {}),
    ...(lines ? { line: lineOver(drew, draws, () => refuse("look", "line")) } : {}),
    moves: (motion?.moves ?? []).flatMap((move) =>
      moveOver(
        move,
        moved!.moves.find((each) => each.id === move.id),
        still,
      ),
    ),
  }) as LayerIn
}

function shotOver(walk: Walk & { readonly edited: Doom }, slide: Node, over: ReturnType<typeof across>) {
  const { edited, shape } = walk
  const refuse = (why: NotKept["why"], prop?: string): never => {
    throw new Differs({ node: slide.id, why, ...(prop === undefined ? {} : { prop }) })
  }
  const now = edited.nodes.get(slide.id) ?? refuse("layers")
  const { timing, ...rest } = slide as Node & { readonly timing: Timing }
  const { timing: next, ...after } = now as typeof slide & { readonly timing: Timing }
  if (!sameValue({ ...rest, rev: 0 }, { ...after, rev: 0 })) refuse("look")
  const { camera, join, ground, ...was } = timingIn({ ...timing, shapes: {} }, shape, over)
  const { camera: looks, join: joined, ground: moving, ...told } = next
  if (!sameValue(was, told)) refuse("timing")
  const sideless = <Sided extends { readonly side?: unknown }>(value: Sided | undefined) =>
    value && { ...value, side: undefined }
  if (!sameValue(sideless(join), sideless(joined))) refuse("timing", "join")
  if (!sameValue(sideless(ground), sideless(moving))) refuse("look", "ground")
  return {
    ...(sameValue(camera, looks) ? {} : { camera: looks ?? [] }),
    ...(join?.side === joined?.side ? {} : { join: joined!.side }),
    ...(ground?.side === moving?.side ? {} : { ground: moving!.side }),
  }
}

function withShape<Own>(
  shapes: Partial<Record<FilmShape, Own>> | undefined,
  shape: FilmShape,
  own: Own | undefined,
): Partial<Record<FilmShape, Own>> {
  const { [shape]: _was, ...kept } = shapes ?? {}
  return own === undefined ? (kept as Partial<Record<FilmShape, Own>>) : { ...kept, [shape]: own }
}

export function keptIn(fold: Doom, shape: FilmShape, edited: Doom): Kept | NotKept {
  const over = across(deckOf(fold).size, shapeSizes[shape])
  const walk = { fold, shape, edited, nodes: new Map<NodeId, Node>() }
  const [motion, timing] = [new Map<NodeId, Props["motion"] | null>(), new Map<NodeId, Timing>()]
  const visit = (id: NodeId, laying: Pick<Laying, "by" | "place">) => {
    const [before, after] = [fold, edited].map((view) => childrenOf(view, id).map((each) => each.id))
    if (!sameValue(before, after)) throw new Differs({ node: id, why: "layers" })
    for (const child of before!) {
      const node = fold.nodes.get(child)!
      const scale = scaleOf({ fold, edited, shape }, node, laying.by)
      const own = {
        ...(scale === laying.by ? {} : { scale }),
        ...layerOver(walk, child, { by: scale, within: laying.by, place: laying.place }),
      }
      const was = propOf(node, "motion") ?? { moves: [] }
      const { shapes: held, ...kept } = was
      const shapes = withShape(held, shape, isEmpty(own) ? undefined : own)
      const next = { ...kept, ...(isEmpty(shapes) ? {} : { shapes }) }
      if (!sameValue(was, next)) motion.set(child, sameValue(next, { moves: [] }) ? null : next)
      visit(child, within(scale))
    }
  }
  try {
    for (const slide of slidesOf(fold)) {
      const was = propOf(slide, "timing")
      if (was === undefined) continue
      const next = { ...was, shapes: withShape(was.shapes, shape, shotOver(walk, slide, over)) }
      if (!sameValue(was, next)) timing.set(slide.id, next)
      visit(slide.id, over)
    }
  } catch (thrown) {
    if (thrown instanceof Differs) return thrown.told
    throw thrown
  }
  return { motion, timing }
}

export function withoutGone({ shapes, ...motion }: Props["motion"]): Props["motion"] {
  if (shapes === undefined) return motion
  const held = new Set(motion.moves.map(({ id }) => id))
  const own = Object.entries(shapes).flatMap(([shape, { moves = [], ...kept }]) => {
    const left = moves.filter(({ id }) => held.has(id))
    const next = { ...kept, ...(left.length === 0 ? {} : { moves: left }) }
    return Object.keys(next).length === 0 ? [] : [[shape, next]]
  })
  return own.length === 0 ? motion : { ...motion, shapes: Object.fromEntries(own) }
}
