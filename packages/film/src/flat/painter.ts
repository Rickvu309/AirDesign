import {
  type FadeStep,
  identityMatrix,
  multiplyMatrix,
  outlineOf,
  pathFadeSteps,
  type Resolved,
  roundedRectPath,
} from "@airdesign/doom"
import { type Brush, lay, type Layer, type Region, setMatrix, sheets, swap, type Tools } from "./brush.js"
import { average, hasBody, radiusOf, shadower } from "./effects.js"
import { filler, type Pictures } from "./fills.js"
import {
  around,
  cornersIn,
  flipOf,
  grown,
  joined,
  type Matrix,
  shared,
  sightMatrix,
  turnOf,
  zoomOf,
} from "./geometry.js"
import { joiningFades } from "./fades.js"
import { trailer, type Trails } from "./trails.js"
import { lettering, uncover, within } from "./lettering.js"
import { grounder } from "./grounds.js"
import { type Moment, noticed } from "./mean.js"
import { type Icons, paintIcon } from "./icons.js"
import { isLeft, moverOf, type Now, sayingAt, type Steered } from "./motion.js"
import { sighterOf } from "./sight.js"
import { reacher, unseen } from "./reach.js"
import { backdrops } from "./glass.js"
import type { Way } from "./smear.js"
import { type At, type Drawing, filmer, inGroup } from "./filmed.js"
import { loosened } from "./riding.js"
import type { FlatShot } from "./shot.js"
import { pathTo } from "./stood.js"
import { drawnPart, paintStrokes } from "./strokes.js"
import type { TypePiece, Typeface } from "./type-pieces.js"
import { type Posed, posed } from "./posed.js"
import { typePieces } from "./type/pieces.js"
import { writer } from "./writing.js"

type Assets = { readonly typeface: Typeface; readonly pictures: Pictures; readonly icons: Icons }

const glazed = (source: Resolved): boolean => radiusOf(source, "backgroundBlur") > 0 || source.children.some(glazed)

const bare = (source: Resolved): Resolved => ({ ...source, children: [] })

type Kept = {
  readonly steered?: Steered
  readonly bodies?: ReadonlyMap<string, Resolved>
  readonly sees?: FlatShot
}

export function painterOf(shot: FlatShot, tools: Tools, assets: Assets, { steered, bodies, sees = shot }: Kept = {}) {
  const mover = moverOf(shot, steered, sees)
  const sightOf = sighterOf(sees, steered === undefined && sees === shot ? mover : moverOf(sees))
  let words = mover
  const { path } = tools
  const pool = sheets(tools)
  const fills = filler(tools, assets.pictures)
  const shades = shadower(tools, pool)
  const paintBackdrop = backdrops(tools, pool, shades)
  const paintJoined = joiningFades(tools, pool)
  const piecesOf = (node: Resolved, beat: number): readonly TypePiece[] =>
    node.text === null ? [] : typePieces(node, words, assets.typeface, beat)
  const paintText = lettering({ tools, pool, shades, write: writer(tools, assets.typeface), piecesOf })
  const loosenedAt = loosened(shot)
  const paintGround = grounder(shot, tools, pool, fills)
  const living = new Set<string>()
  const enliven = ({ id, children }: Resolved): boolean => {
    const inner = children.map(enliven).includes(true)
    if (inner || mover.moves(id)) living.add(id)
    return living.has(id)
  }
  shot.layers.forEach(enliven)

  const reaches = reacher({ mover, piecesOf, ...(bodies === undefined ? {} : { bodies }) })
  const { reachOf } = reaches
  const film = filmer(mover, reaches, pool)
  const trailsOf = trailer({ mover, piecesOf })
  const { exactly, smeared, standing, windowed } = film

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

  let away: ReadonlySet<string> = new Set()

  function trailsFor(source: Resolved, way: Way): Trails | null {
    if (source.children.length > 0 || hasBody(source) || mover.type(source.id).length === 0) return null
    const own = standing(source, way)
    if (!film.turns(own)) return null
    const { open, close } = film.moment()
    const [first, last] = [mover.now(source.id, open), mover.now(source.id, close)]
    if (first.body < 1 || last.body < 1) return null
    const edged =
      first.reveal < 1 ||
      source.text?.overflow === "clip" ||
      piecesOf(posed(source, last, identityMatrix).node, (open + close) / 2).some(({ clip }) => clip !== undefined)
    const { w, h } = source.box
    const reach = around(cornersIn(own((open + close) / 2), { x: 0, y: 0, w, h }))
    if (edged && (first.w !== last.w || first.h !== last.h || !film.rests(own, reach))) return null
    return trailsOf(source, way, film.moment())
  }

  function filmed(at: At, way: Way, source: Resolved): boolean {
    if (trailsFor(source, way) !== null) return false
    const own = standing(source, way)
    const glass = living.has(source.id) && glazed(source)
    if (!glass && film.turns(own)) {
      if (!living.has(source.id) || film.rides([source], own, way)) {
        smeared(at, own, reachOf(source, at.matrix, at.beat), (into) => {
          paintNode(into, source)
        })
        return true
      }
      if (source.children.length > 0 && film.rides([bare(source)], own, way)) {
        if (!source.clip) return false
        return windowed(at, { own, within: insideOf(source, way), nodes: source.children, all: [source] }, (into) => {
          paintNode(into, source)
        })
      }
    }
    exactly(at, way, [source], (into) => {
      paintNode(into, source)
    })
    return true
  }

  function paintSelf(at: At, source: Resolved, now: Now, one: Posed) {
    const { way } = at
    if (way === undefined) {
      paintOwn(at, one)
      return
    }
    const trails = trailsFor(source, way)
    if (trails !== null) {
      const letters = (piece: At, trail: Way, reach: Region, draw: Drawing) => {
        smeared({ ...piece, way: trail }, trail, reach, draw)
      }
      paintText({ ...at, trails, smeared: letters }, one.node, one.now, one.matrix)
      return
    }
    const own = standing(source, way)
    smeared(at, own, reachOf(bare(source), at.matrix, at.beat), (into) => {
      paintOwn(into, posed(source, now, into.matrix))
    })
  }

  type Edge = {
    readonly own: Way | null
    readonly reach: Region
    readonly trim: (into: Layer, before: Matrix) => void
  }
  function cut(at: At, { own, reach, trim }: Edge, draw: Drawing) {
    const { layer, way: _, ...rest } = at
    if (own === null || film.rests(own, reach)) {
      layer.brush.save()
      trim(layer, identityMatrix)
      draw(at)
      layer.brush.restore()
      return
    }
    const [group, edge] = [pool.take(layer.region), pool.take(layer.region)]
    smeared({ ...rest, layer: edge, matrix: identityMatrix }, own, reach, ({ layer: into, matrix }) => {
      into.brush.save()
      trim(into, matrix)
      into.brush.setTransform(1, 0, 0, 1, 0, 0)
      into.brush.fillStyle = "black"
      into.brush.fillRect(0, 0, into.region.w, into.region.h)
      into.brush.restore()
    })
    draw(inGroup(at, group))
    group.brush.globalCompositeOperation = "destination-in"
    lay(group, edge)
    lay(layer, group, layer.brush.globalAlpha)
    pool.give(group)
    pool.give(edge)
  }

  const insideOf =
    (source: Resolved, way: Way): Way =>
    (beat) =>
      posed(source, mover.now(source.id, beat), way(beat)).inside

  function paintChildren(at: At, source: Resolved, one: Posed) {
    const { node, inside, matrix: stands } = one
    if (node.children.length === 0) return
    const { way } = at
    const draw = (into: At) => {
      paintAll({ ...into, ...(way === undefined ? {} : { way: insideOf(source, way) }), matrix: inside }, node.children)
    }
    if (!node.clip) {
      draw(at)
      return
    }
    const { w, h } = node.box
    const round = node.geometry?.kind === "ellipse" ? outlineOf(node).fill! : roundedRectPath(w, h, node.radius)
    const trim = ({ brush, region }: Layer, before: Matrix) => {
      setMatrix(brush, multiplyMatrix(before, stands), region)
      brush.clip(path(round))
    }
    const reach = around(cornersIn(stands, { x: 0, y: 0, w, h }))
    cut(at, { own: way === undefined ? null : standing(source, way), reach, trim }, draw)
  }

  const countParts = ({ node: { fills: paints, strokes, text, children, effects }, shadows: { under } }: Posed) =>
    paints.length + strokes.length + (text === null ? 0 : 1) + children.length + effects.length + under.length

  function paintNode(at: At, source: Resolved) {
    if (away.has(source.id)) return
    const { layer, beat, way } = at
    const now = mover.now(source.id, beat)
    if ((now.mask ?? 0) > 0.5 && at.clipped !== source.id) {
      const { box } = source
      const held = multiplyMatrix(at.matrix, turnOf(box))
      const all = [source]
      const draw = (into: At) => {
        paintNode(into, source)
      }
      if (way !== undefined && windowed(at, { own: way, within: way, nodes: all, all }, draw)) return
      const trim = ({ brush, region }: Layer, before: Matrix) => {
        setMatrix(brush, multiplyMatrix(before, held), region)
        brush.clip(path(roundedRectPath(box.w, box.h, [0, 0, 0, 0])))
      }
      const reach = around(cornersIn(held, { x: 0, y: 0, w: box.w, h: box.h }))
      cut(at, { own: way ?? null, reach, trim }, (into) => {
        paintNode({ ...into, clipped: source.id }, source)
      })
      return
    }
    if (way !== undefined && filmed(at, way, source)) return
    const opacity = within(source.opacity * now.opacity)
    if (opacity <= unseen) return
    const one = posed(source, now, at.matrix)
    const zoom = zoomOf(one.matrix)
    const blur = (now.blur + radiusOf(one.node, "layerBlur") / 2) * zoom
    const casts = one.shadows.traced
    const { brush } = layer
    if (blur < 0.25 && casts.length === 0 && (opacity >= 1 || countParts(one) <= 1)) {
      brush.save()
      brush.globalAlpha *= opacity
      paintSelf(at, source, now, one)
      paintChildren(at, source, one)
      brush.restore()
      return
    }
    const reach = way === undefined ? reachOf(source, at.matrix, beat) : film.reachIn([source], way)
    const region = shared(reach, grown(layer.region, blur * 3))
    if (region.w === 0) return
    const sharp = pool.take(region)
    paintSelf(inGroup(at, sharp), source, now, one)
    paintChildren(inGroup(at, sharp), source, one)
    const soft = shades.soften(sharp, blur)
    brush.save()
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

  function paintRun(at: At, nodes: readonly Resolved[]) {
    const { way } = at
    if (way !== undefined) {
      const stirs = (node: Resolved) =>
        living.has(node.id) && film.farthest([node], () => at.matrix) >= noticed ? node : null
      const strips: { stirring: Resolved | null; nodes: Resolved[] }[] = []
      for (const node of nodes) {
        const stirring = stirs(node)
        const last = strips.at(-1)
        if (last !== undefined && stirring === null && last.stirring === null) last.nodes.push(node)
        else strips.push({ stirring, nodes: [node] })
      }
      for (const { stirring, nodes: strip } of strips) {
        if (stirring !== null) paintNode(at, stirring)
        else {
          const reach = strip.map((node) => reachOf(node, at.matrix, at.beat)).reduce(joined)
          smeared(at, way, reach, (into) => {
            paintRun(into, strip)
          })
        }
      }
      return
    }
    const steps: readonly FadeStep[] = nodes.some(({ id }) => living.has(id))
      ? nodes.map((node) => ({ kind: "node", node }))
      : pathFadeSteps(nodes)
    for (const step of steps) {
      if (step.kind === "node") paintNode(at, step.node)
      else {
        paintJoined(at, step)
        for (const node of step.rest) paintNode(at, node)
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
      const run = raised(listed, at.beat)
      if (own === null) {
        paintRun(at, run)
        continue
      }
      paintMasked(at, own, run)
    }
  }

  function paintMasked(at: At, own: Resolved, run: readonly Resolved[]) {
    const { way } = at
    const { node, now, matrix: stands } = posed(own, mover.now(own.id, at.beat), at.matrix)
    const through = within(own.opacity * now.opacity * (own.fills[0]?.opacity ?? 1))
    if (through <= unseen) return
    const moves = way === undefined ? null : standing(own, way)
    if (way !== undefined && moves !== null) {
      const draw = (into: At) => {
        paintMasked(into, own, run)
      }
      if (windowed(at, { own: moves, within: way, nodes: run, all: [own, ...run] }, draw)) return
    }
    const trim = ({ brush, region }: Layer, before: Matrix) => {
      setMatrix(brush, multiplyMatrix(multiplyMatrix(before, stands), flipOf(node.box)), region)
      uncover(brush, now, node.box, 4_000)
      brush.clip(path(outlineOf(node).fill ?? roundedRectPath(node.box.w, node.box.h, node.radius)))
    }
    const reach = around(cornersIn(stands, { x: 0, y: 0, w: node.box.w, h: node.box.h }))
    cut(at, { own: moves, reach, trim }, (into) => {
      if (through >= 1) {
        paintRun(into, run)
        return
      }
      const group = pool.take(into.layer.region)
      paintRun(inGroup(into, group), run)
      lay(into.layer, group, through * into.layer.brush.globalAlpha)
      pool.give(group)
    })
  }

  function paintOut(id: string, from: (depth: number) => At) {
    const path = pathTo(shot.layers, id)
    if (path === null) return
    const at = from(shot.depth?.[path[0]!.id] ?? 0)
    away = new Set(loosenedAt(at.beat).filter((each) => each !== id))
    const holders = path.slice(0, -1)
    const inside = (parent: Matrix, beat: number) =>
      holders.reduce((outer, each) => posed(each, mover.now(each.id, beat), outer).inside, parent)
    const { way } = at
    const through = holders.reduce((all, each) => all * within(each.opacity * mover.now(each.id, at.beat).opacity), 1)
    if (through <= unseen) return
    const free: At = {
      ...at,
      matrix: inside(at.matrix, at.beat),
      ...(way === undefined ? {} : { way: (beat: number) => inside(way(beat), beat) }),
    }
    if (through >= 1) {
      paintNode(free, path.at(-1)!)
      return
    }
    const group = pool.take(at.layer.region)
    paintNode(inGroup(free, group), path.at(-1)!)
    lay(at.layer, group, through * at.layer.brush.globalAlpha)
    pool.give(group)
  }

  type Room = { readonly width: number; readonly height: number }
  type Framed = { readonly outer?: Matrix; readonly region?: Region; readonly bare?: boolean }

  const wayFor =
    ({ width, height }: Room, id: string | null, outer: Matrix = identityMatrix): Way =>
    (beat) =>
      multiplyMatrix(outer, sightMatrix(sightOf(id, beat), width, height))

  function draw(
    brush: Brush,
    size: Room,
    when: Moment,
    { outer = identityMatrix, region: seen, bare: groundless = false }: Framed = {},
  ) {
    film.begin(when)
    const { open, close, most } = when
    const middle = (open + close) / 2
    words = sayingAt(mover, middle)
    const region = seen ?? { x: 0, y: 0, w: size.width, h: size.height }
    const depthOf = ({ id }: Resolved) => shot.depth?.[id] ?? 0
    const ways = new Map<number, Way>([[0, wayFor(size, null, outer)]])
    for (const node of shot.layers) if (!ways.has(depthOf(node))) ways.set(depthOf(node), wayFor(size, node.id, outer))
    const wayOf = (depth: number) => ways.get(depth)!
    const layer: Layer = { brush, sheet: brush.canvas, region }
    const from = (depth: number): At => {
      const way = wayOf(depth)
      return { layer, matrix: way(middle), beat: middle, ...(most > 1 ? { way } : {}) }
    }
    if (!groundless) {
      const back = from(0)
      const paint = (into: At) => {
        paintGround(into.layer, into.matrix, middle, { ...size, outer })
      }
      if (shot.ground?.kind === "image" && back.way !== undefined)
        smeared(back, back.way, film.shownIn(region, back.way), paint)
      else paint(back)
    }
    const runs: { depth: number; nodes: Resolved[] }[] = []
    for (const node of shot.layers) {
      const depth = depthOf(node)
      if (runs.at(-1)?.depth === depth) runs.at(-1)!.nodes.push(node)
      else runs.push({ depth, nodes: [node] })
    }
    away = new Set(loosenedAt(middle))
    for (const { depth, nodes } of runs) paintAll(from(depth), nodes)
    for (const id of away) paintOut(id, from)
    return film.copies()
  }

  function cornersOf(ids: readonly string[], room: Room, beat: number, outer?: Matrix) {
    const found = new Map<string, readonly { readonly x: number; readonly y: number }[]>()
    const visit = (node: Resolved, parent: Matrix) => {
      const { node: now, matrix, inside } = posed(node, mover.now(node.id, beat), parent)
      if (ids.includes(node.id)) found.set(node.id, cornersIn(matrix, { x: 0, y: 0, w: now.box.w, h: now.box.h }))
      for (const child of node.children) visit(child, inside)
    }
    for (const node of shot.layers) visit(node, wayFor(room, node.id, outer)(beat))
    return ids.map((id) => found.get(id) ?? null)
  }

  return { draw, cornersOf }
}
