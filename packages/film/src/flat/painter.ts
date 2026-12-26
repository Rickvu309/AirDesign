import {
  type FadeStep,
  multiplyMatrix,
  outlineOf,
  pathFadeSteps,
  type Resolved,
  roundedRectPath,
} from "@airdesign/doom"
import { type Brush, lay, type Layer, type Region, setMatrix, sheets, swap, type Tools } from "./brush.js"
import { average, halve, hasBody, radiusOf, shadower, shadowReach, shadowsIn } from "./effects.js"
import { filler, type Pictures } from "./fills.js"
import {
  around,
  cornersIn,
  flipOf,
  grown,
  joined,
  type Matrix,
  nowhere,
  shared,
  sightMatrix,
  turnOf,
  zoomOf,
} from "./geometry.js"
import { grounder } from "./grounds.js"
import { type Icons, paintIcon } from "./icons.js"
import { isLeft, moverOf, type Now, sayingAt, type Steered } from "./motion.js"
import { sighterOf } from "./sight.js"
import type { FlatShot } from "./shot.js"
import { drawnPart, paintStrokes } from "./strokes.js"
import type { TypePiece, Typeface } from "./type-pieces.js"
import { type Posed, posed } from "./posed.js"
import { typePieces } from "./type/pieces.js"
import { pieceMatrix, writer } from "./writing.js"

type Assets = { readonly typeface: Typeface; readonly pictures: Pictures; readonly icons: Icons }
type Moment = { readonly open: number; readonly close: number; readonly most: number }

type At = {
  readonly layer: Layer
  readonly under?: readonly Layer[]
  readonly matrix: Matrix
  readonly beat: number
  readonly still: boolean
}

const apart = 1.5
const unseen = 0.002

const within = (value: number) => Math.min(1, Math.max(0, value))

type Kept = { readonly steered?: Steered; readonly bodies?: ReadonlyMap<string, Resolved> }

export function painterOf(shot: FlatShot, tools: Tools, assets: Assets, { steered, bodies }: Kept = {}) {
  const mover = moverOf(shot, steered)
  const sightOf = sighterOf(shot, steered === undefined ? mover : moverOf(shot))
  let words = mover
  const { path } = tools
  const pool = sheets(tools)
  const fills = filler(tools, assets.pictures)
  const shades = shadower(tools, pool)
  const paintGround = grounder(shot, tools, pool, fills)
  const write = writer(tools, assets.typeface)
  const living = new Set<string>()
  const enliven = ({ id, children }: Resolved): boolean => {
    const inner = children.map(enliven).includes(true)
    if (inner || mover.moves(id)) living.add(id)
    return living.has(id)
  }
  shot.layers.forEach(enliven)

  const piecesOf = (node: Resolved, beat: number): readonly TypePiece[] =>
    node.text === null ? [] : typePieces(node, words, assets.typeface, beat)

  function reachOf(source: Resolved, parent: Matrix, beat: number): Region {
    const now = mover.now(source.id, beat)
    if (source.opacity * now.opacity <= unseen) return nowhere
    const { node, matrix, inside, shadows } = posed(source, now, parent)
    const { w, h } = node.box
    const strokes =
      node.strokes.length === 0 ? 0 : (node.stroke?.weight ?? 0) * (node.geometry?.kind === "line" ? 6 : 2)
    let region = around(cornersIn(matrix, grown({ x: 0, y: 0, w, h }, strokes + 1)))
    const paths = node.geometry?.kind === "preset" || node.geometry?.kind === "path" || node.geometry?.kind === "line"
    if (paths) region = grown(region, Math.max(w, h) * 0.25 * zoomOf(matrix))
    for (const piece of piecesOf(node, beat))
      region = joined(region, around(cornersIn(pieceMatrix(piece, matrix), grown(piece.box, piece.size * 0.35))))
    if (!node.clip) for (const child of node.children) region = joined(region, reachOf(child, inside, beat))
    const soft = now.blur + radiusOf(node, "layerBlur") / 2
    const old = now.body < 1 ? bodies?.get(source.id) : undefined
    const oldReach = old === undefined ? 0 : shadowReach(shadowsIn(old, mover.now(old.id, beat).lift).under) * 2
    return grown(
      region,
      (Math.max(shadowReach([...shadows.under, ...shadows.traced]), oldReach) + soft * 3) * zoomOf(matrix) + 2,
    )
  }

  function spots(source: Resolved, parent: Matrix, beat: number, into: { x: number; y: number }[] = []) {
    const { node, matrix, inside } = posed(source, mover.now(source.id, beat), parent)
    into.push(...cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h }))
    if (mover.type(source.id).length > 0)
      for (const piece of piecesOf(node, beat)) into.push(...cornersIn(pieceMatrix(piece, matrix), piece.box))
    for (const child of node.children) spots(child, inside, beat, into)
    return into
  }

  type Way = (beat: number) => Matrix
  const furthest = (nodes: readonly Resolved[], way: Way, { open, close }: Moment) => {
    const [from, to] = [open, close].map((beat) => nodes.flatMap((node) => spots(node, way(beat), beat)))
    return from!.reduce((most, { x, y }, at) => {
      const end = to![at]
      return end === undefined ? most : Math.max(most, Math.hypot(end.x - x, end.y - y))
    }, 0)
  }

  const stepsFor = (travel: number, most: number) =>
    travel >= 0.4
      ? 2 ** Math.min(Math.floor(Math.log2(Math.max(1, most))), Math.max(2, Math.ceil(Math.log2(travel / apart))))
      : 1

  function mean(region: Region, steps: number, { open, close }: Moment, draw: (into: Layer, beat: number) => void) {
    const over = (from: number, count: number): Layer => {
      if (count === 1) {
        const one = pool.take(region)
        draw(one, open + ((close - open) * (from + 0.5)) / steps)
        return one
      }
      const [early, late] = [over(from, count / 2), over(from + count / 2, count / 2)]
      halve(early, late)
      pool.give(late)
      return early
    }
    return over(0, steps)
  }

  function paintBackdrop(at: At, node: Resolved, matrix: Matrix, shape: string) {
    const radius = radiusOf(node, "backgroundBlur") / 2
    if (radius <= 0) return
    const spread = radius * zoomOf(matrix)
    const { layer, under = [] } = at
    const wide = shared(around(cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h })), layer.region)
    if (wide.w === 0) return
    const beneath = [...under, layer]
    const taken = pool.take(shared(grown(wide, spread * 3), beneath.map(({ region }) => region).reduce(joined)))
    for (const each of beneath) lay(taken, each)
    const soft = shades.soften(taken, spread)
    const { brush, region } = layer
    brush.save()
    setMatrix(brush, matrix, region)
    brush.clip(path(shape))
    lay(layer, soft)
    brush.restore()
    pool.give(soft)
  }

  function uncover(
    brush: Brush,
    { reveal, side }: Now,
    { w, h }: { readonly w: number; readonly h: number },
    reach: number,
  ) {
    if (reveal >= 1) return
    const kept = within(reveal)
    const [left, top] = [side === "right" ? w * (1 - kept) : -reach, side === "bottom" ? h * (1 - kept) : -reach]
    const right = side === "left" ? w * kept : w + reach
    const bottom = side === "top" ? h * kept : h + reach
    brush.beginPath()
    brush.rect(left, top, right - left, bottom - top)
    brush.clip()
  }

  const inGroup = (at: At, layer: Layer): At => ({ ...at, layer, under: [...(at.under ?? []), at.layer] })

  function paintOwn(at: At, one: Posed) {
    const body = within(one.now.body)
    const old = body < 1 ? bodies?.get(one.node.id) : undefined
    if (body >= 1) paintBody(at, one)
    else if (old !== undefined) {
      const { layer } = at
      const [was, is] = [pool.take(layer.region), pool.take(layer.region)]
      for (const each of [was, is]) {
        lay(each, layer)
        each.brush.globalAlpha = layer.brush.globalAlpha
      }
      paintBody({ ...at, layer: was }, posed(old, mover.now(old.id, at.beat), at.matrix))
      paintBody({ ...at, layer: is }, one)
      average(was, is, body)
      swap(layer, was)
      pool.give(was)
      pool.give(is)
    } else if (body > unseen) {
      const alone = pool.take(at.layer.region)
      paintBody(inGroup(at, alone), one)
      lay(at.layer, alone, body * at.layer.brush.globalAlpha)
      pool.give(alone)
    }
    paintText(at, one.node, one.now, one.matrix)
  }

  function paintBody(at: At, { node, now, matrix, shadows }: Posed) {
    const { layer } = at
    const { brush, region } = layer
    const outline = outlineOf(node)
    const art = multiplyMatrix(matrix, flipOf(node.box))
    const lines = node.geometry?.kind === "line" || node.geometry?.kind === "path" || node.geometry?.kind === "icon"
    const traced = lines && !(node.geometry?.kind === "path" && node.fills.length > 0)
    const silhouette = outline.fill ?? roundedRectPath(node.box.w, node.box.h, node.radius)
    brush.save()
    setMatrix(brush, art, region)
    if (!traced) uncover(brush, now, node.box, 4_000)
    paintBackdrop(at, node, art, silhouette)
    if (hasBody(node)) {
      shades.drops(layer, node, outline, art, shadows.under)
      fills.body(brush, node, outline)
      shades.inners(layer, node, outline, art)
    }
    const share = traced ? within(now.reveal) : 1
    paintStrokes(brush, tools, node, outline, share)
    paintIcon(brush, tools, assets.icons, node, (d) => drawnPart(d, share))
    brush.restore()
  }

  function paintText({ layer, beat }: At, node: Resolved, now: Now, matrix: Matrix) {
    const { brush, region } = layer
    const pieces = piecesOf(node, beat)
    if (pieces.length === 0) return
    brush.save()
    setMatrix(brush, matrix, region)
    uncover(brush, now, node.box, 4_000)
    if (node.text?.overflow === "clip") brush.clip(path(roundedRectPath(node.box.w, node.box.h, [0, 0, 0, 0])))
    for (const piece of pieces) {
      const opacity = within(piece.now?.opacity ?? 1)
      if (opacity <= unseen) continue
      const placed = pieceMatrix(piece, matrix)
      brush.save()
      if (piece.clip !== undefined) {
        setMatrix(brush, matrix, region)
        const { x, y, w, h } = piece.clip
        brush.beginPath()
        brush.rect(x, y, w, h)
        brush.clip()
      }
      const blur = (piece.now?.blur ?? 0) * zoomOf(placed)
      if (blur < 0.25) {
        brush.globalAlpha *= opacity
        write(layer, piece, placed)
      } else {
        const reach = grown(around(cornersIn(placed, grown(piece.box, piece.size * 0.35))), blur * 3 + 2)
        const wide = shared(reach, region)
        if (wide.w > 0) {
          const sharp = pool.take(wide)
          write(sharp, piece, placed)
          const soft = shades.soften(sharp, blur)
          lay(layer, soft, opacity * brush.globalAlpha)
          pool.give(soft)
        }
      }
      brush.restore()
    }
    brush.restore()
  }

  function paintChildren(at: At, { node, inside, matrix }: Posed) {
    if (node.children.length === 0) return
    const { brush, region } = at.layer
    brush.save()
    if (node.clip) {
      setMatrix(brush, matrix, region)
      const { w, h } = node.box
      const round = node.geometry?.kind === "ellipse" ? outlineOf(node).fill! : roundedRectPath(w, h, node.radius)
      brush.clip(path(round))
    }
    paintAll({ ...at, matrix: inside }, node.children)
    brush.restore()
  }

  const countParts = ({ node: { fills: paints, strokes, text, children, effects }, shadows: { under } }: Posed) =>
    paints.length + strokes.length + (text === null ? 0 : 1) + children.length + effects.length + under.length

  function paintNode(at: At, source: Resolved, moment: Moment) {
    const { layer, beat, still } = at
    if (!still && living.has(source.id)) {
      const way = () => at.matrix
      const steps = mover.moves(source.id) ? stepsFor(furthest([source], way, moment), moment.most) : 1
      if (steps > 1) {
        const { open, close } = moment
        const whole = [open, (open + close) / 2, close].map((time) => reachOf(source, at.matrix, time)).reduce(joined)
        const region = shared(grown(whole, 2), layer.region)
        if (region.w === 0) return
        const total = mean(region, steps, moment, (into, time) => {
          lay(into, layer)
          into.brush.globalAlpha = layer.brush.globalAlpha
          paintNode({ ...at, layer: into, beat: time, still: true }, source, moment)
        })
        swap(layer, total)
        pool.give(total)
        return
      }
    }
    const now = mover.now(source.id, beat)
    const opacity = within(source.opacity * now.opacity)
    if (opacity <= unseen) return
    const one = posed(source, now, at.matrix)
    const zoom = zoomOf(one.matrix)
    const blur = (now.blur + radiusOf(one.node, "layerBlur") / 2) * zoom
    const casts = one.shadows.traced
    const masked = (now.mask ?? 0) > 0.5
    const { brush } = layer
    if (blur < 0.25 && casts.length === 0 && (opacity >= 1 || countParts(one) <= 1)) {
      brush.save()
      if (masked) clipTo(layer, source, at.matrix)
      brush.globalAlpha *= opacity
      paintOwn(at, one)
      paintChildren(at, one)
      brush.restore()
      return
    }
    const region = shared(reachOf(source, at.matrix, beat), grown(layer.region, blur * 3))
    if (region.w === 0) return
    const sharp = pool.take(region)
    paintOwn(inGroup(at, sharp), one)
    paintChildren(inGroup(at, sharp), one)
    const soft = shades.soften(sharp, blur)
    brush.save()
    if (masked) clipTo(layer, source, at.matrix)
    const alpha = brush.globalAlpha * opacity
    for (const { x, y, blur: spread, color, opacity: strength } of casts.toReversed()) {
      const shade = pool.take(region)
      const [a, b, c, d] = one.matrix
      lay(shade, { ...soft, region: { ...region, x: region.x + a * x + c * y, y: region.y + b * x + d * y } })
      shade.brush.globalCompositeOperation = "source-in"
      shade.brush.setTransform(1, 0, 0, 1, 0, 0)
      shade.brush.fillStyle = color
      shade.brush.fillRect(0, 0, region.w, region.h)
      const cast = shades.soften(shade, (spread / 2) * zoom)
      lay(layer, cast, alpha * strength)
      pool.give(cast)
    }
    lay(layer, soft, alpha)
    pool.give(soft)
    brush.restore()
  }

  function clipTo({ brush, region }: Layer, { box }: Resolved, matrix: Matrix) {
    setMatrix(brush, multiplyMatrix(matrix, turnOf(box)), region)
    brush.clip(path(roundedRectPath(box.w, box.h, [0, 0, 0, 0])))
  }

  function paintJoined({ layer, matrix }: At, { first, levels }: Extract<FadeStep, { kind: "joined" }>) {
    const { brush, region } = layer
    const placed = multiplyMatrix(multiplyMatrix(matrix, turnOf(first.box)), flipOf(first.box))
    for (const { opacity, pieces } of levels) {
      const group = pool.take(region)
      setMatrix(group.brush, placed, region)
      group.brush.lineWidth = 2
      group.brush.lineJoin = "round"
      for (const { d, fill } of pieces) {
        group.brush.fillStyle = fill
        group.brush.strokeStyle = fill
        group.brush.fill(path(d))
        group.brush.stroke(path(d))
      }
      lay(layer, group, opacity * brush.globalAlpha)
      pool.give(group)
    }
  }

  let moment: Moment = { open: 0, close: 0, most: 1 }

  function paintRun(at: At, nodes: readonly Resolved[]) {
    const steps: readonly FadeStep[] = nodes.some(({ id }) => living.has(id))
      ? nodes.map((node) => ({ kind: "node", node }))
      : pathFadeSteps(nodes)
    for (const step of steps) {
      if (step.kind === "node") paintNode(at, step.node, moment)
      else {
        paintJoined(at, step)
        for (const node of step.rest) paintNode(at, node, moment)
      }
    }
  }

  function raised(nodes: readonly Resolved[], beat: number): readonly Resolved[] {
    if (!nodes.some(({ id }) => mover.moves(id))) return nodes
    const heights = new Map<string, number>()
    let last = 0
    for (const { id } of nodes) {
      if (!isLeft(id)) last = mover.now(id, beat).lift
      heights.set(id, last)
    }
    return nodes.toSorted((one, other) => heights.get(one.id)! - heights.get(other.id)!)
  }

  function paintAll(at: At, nodes: readonly Resolved[]) {
    const runs: { mask: Resolved | null; nodes: Resolved[] }[] = []
    let mask: Resolved | null = null
    for (const node of nodes) {
      if (node.mask) mask = node
      else if (runs.at(-1)?.mask === mask) runs.at(-1)!.nodes.push(node)
      else runs.push({ mask, nodes: [node] })
    }
    for (const { mask: own, nodes: listed } of runs) {
      const run = { mask: own, nodes: raised(listed, at.beat) }
      if (run.mask === null) {
        paintRun(at, run.nodes)
        continue
      }
      const one = posed(run.mask, mover.now(run.mask.id, at.beat), at.matrix)
      const through = within(run.mask.opacity * one.now.opacity * (run.mask.fills[0]?.opacity ?? 1))
      if (through <= unseen) continue
      const { node } = one
      const { brush, region } = at.layer
      brush.save()
      setMatrix(brush, multiplyMatrix(one.matrix, flipOf(node.box)), region)
      uncover(brush, one.now, node.box, 4_000)
      brush.clip(path(outlineOf(node).fill ?? roundedRectPath(node.box.w, node.box.h, node.radius)))
      if (through >= 1) paintRun(at, run.nodes)
      else {
        const group = pool.take(region)
        paintRun(inGroup(at, group), run.nodes)
        lay(at.layer, group, through * brush.globalAlpha)
        pool.give(group)
      }
      brush.restore()
    }
  }

  const wayFor =
    (width: number, height: number, id: string | null): Way =>
    (beat) =>
      sightMatrix(sightOf(id, beat), width, height)

  function draw(brush: Brush, { width, height }: { readonly width: number; readonly height: number }, when: Moment) {
    moment = when
    words = sayingAt(mover, (when.open + when.close) / 2)
    const region = { x: 0, y: 0, w: width, h: height }
    const depthOf = ({ id }: Resolved) => shot.depth?.[id] ?? 0
    const ways = new Map<number, Way>([[0, wayFor(width, height, null)]])
    for (const node of shot.layers)
      if (!ways.has(depthOf(node))) ways.set(depthOf(node), wayFor(width, height, node.id))
    const depths = [...ways.keys()]
    const scene = (layer: Layer, beat: number, still: boolean) => {
      paintGround(layer, ways.get(0)!(beat), beat, { width, height })
      const runs: { depth: number; nodes: Resolved[] }[] = []
      for (const node of shot.layers) {
        const depth = depthOf(node)
        if (runs.at(-1)?.depth === depth) runs.at(-1)!.nodes.push(node)
        else runs.push({ depth, nodes: [node] })
      }
      for (const { depth, nodes } of runs) paintAll({ layer, matrix: ways.get(depth)!(beat), beat, still }, nodes)
    }
    const { open, close, most } = when
    const middle = (open + close) / 2
    const [from, to] = [ways.get(0)!(open), ways.get(0)!(close)]
    const pans = from.some((each, at) => Math.abs(each - to[at]!) > 1e-4)
    const travel = pans
      ? Math.max(
          ...depths.map((depth) =>
            furthest(
              shot.layers.filter((node) => depthOf(node) === depth),
              ways.get(depth)!,
              when,
            ),
          ),
        )
      : 0
    const steps = stepsFor(travel, most)
    const onto: Layer = { brush, sheet: brush.canvas, region }
    if (steps === 1) {
      scene(onto, middle, false)
      return 1
    }
    const total = mean(region, steps, when, (into, beat) => {
      scene(into, beat, true)
    })
    lay(onto, total)
    pool.give(total)
    return steps
  }

  function cornersOf(ids: readonly string[], { width, height }: { width: number; height: number }, beat: number) {
    const found = new Map<string, readonly { readonly x: number; readonly y: number }[]>()
    const visit = (node: Resolved, parent: Matrix) => {
      const { node: now, matrix, inside } = posed(node, mover.now(node.id, beat), parent)
      if (ids.includes(node.id)) found.set(node.id, cornersIn(matrix, { x: 0, y: 0, w: now.box.w, h: now.box.h }))
      for (const child of node.children) visit(child, inside)
    }
    for (const node of shot.layers) visit(node, wayFor(width, height, node.id)(beat))
    return ids.map((id) => found.get(id) ?? null)
  }

  return { draw, cornersOf }
}
