import * as doom from "@airdesign/doom"
import { cubesDrawn } from "@airdesign/taste"

const shown = (node: doom.Node): boolean =>
  doom.propOf(node, "hidden") !== true && (node.type !== "slide" || doom.propOf(node, "skipped") !== true)

type Film = doom.SharedFilm & Pick<doom.Playing, "slides">

function playedFilm(source: doom.Doom, deck: doom.Node): Film | undefined {
  if (doom.propOf(deck, "product") !== "motion") return undefined
  const only = doom.playing(source)
  return { ...doom.sharedFilm(source, { only }), slides: only.slides }
}

type Unpainted = {
  notes?: unknown
  skipped?: unknown
  origin?: unknown
  definitions?: unknown
  values?: unknown
  film?: unknown
  bound?: unknown
  name?: unknown
  hand?: unknown
  locked?: unknown
  nameFollows?: unknown
  motion?: doom.Props["motion"]
  timing?: unknown
  fills?: readonly doom.Paint[]
  strokes?: readonly doom.Paint[]
}

const pinLabel = "Part"

function cubeRoom(source: doom.Doom, block: doom.NodeId): { readonly w: number; readonly h: number } | undefined {
  const plot = doom.childrenOf(source, block).find((node) => doom.propOf(node, "layout")?.mode === "plot")
  const box = doom.propOf(plot, "box")
  if (plot === undefined || box === undefined || !shown(plot)) return undefined
  const drawn = doom.childrenOf(source, plot.id).filter((node) => doom.propOf(node, "geometry")?.kind === "path")
  const untouched = drawn.every((node) => shown(node) && Object.keys(doom.propOf(node, "hand") ?? {}).length === 0)
  return drawn.length > 0 && untouched ? { w: box.w, h: box.h } : undefined
}

function turnedScene(origin: doom.Props["origin"]): doom.Props["origin"] | undefined {
  if (origin.block !== "figure") return undefined
  const { title: _title, subtitle: _subtitle, pins, ...scene } = origin.props
  const placed = Array.isArray(pins)
    ? pins.map((pin) =>
        typeof pin === "object" && pin !== null && !Array.isArray(pin) ? { on: pin.on ?? null, label: pinLabel } : pin,
      )
    : pins
  return { ...origin, props: placed === undefined ? scene : { ...scene, pins: placed } }
}

function liveScene(source: doom.Doom, node: doom.Node, origin: doom.Props["origin"], film: Film | undefined) {
  const [block, shot] = [node.id, doom.shotOf(node)]
  if (shot !== undefined) return film && { ...origin, props: film.shot(doom.playedTake(shot)) }
  if (origin.block !== "cubes") return turnedScene(origin)
  const room = cubeRoom(source, block)
  return room === undefined ? undefined : cubesDrawn(origin, doom.deckOf(source), room)
}

function isSent(source: doom.Doom, node: doom.Node | undefined, film: Film): boolean {
  if (node === undefined) return false
  if (node.type === "slide") return film.slides.has(node.id)
  const parent = doom.parentOf(node)
  return parent != null && shown(node) && isSent(source, source.nodes.get(parent.id), film)
}

type Move = doom.Props["motion"]["moves"][number]

const emptied = ({ part: _part, press: _press, from, to, steps, ...move }: Move): Move => {
  const masked = [from, to, ...(steps ?? [])].some((each) => each?.mask === true)
  return {
    ...move,
    ...(masked ? { by: move.by ?? "line" } : {}),
    ...(steps === undefined ? {} : { steps: steps.map(({ at }) => ({ at })) }),
  }
}

const playedMotion = (source: doom.Doom, node: doom.Node, motion: doom.Props["motion"], film: Film) => {
  const holds = (said: doom.Node | undefined, { words, nth = 1 }: NonNullable<Move["part"]>) =>
    (doom.propOf(said, "text")?.chars ?? "").split(words).length > nth
  const pose = <P extends NonNullable<Move["to"]>>({ word, ...kept }: P) => {
    const said = kept.on === undefined ? undefined : source.nodes.get(kept.on)
    return word !== undefined && isSent(source, said, film) && holds(said, word) ? { ...kept, word } : kept
  }
  const sent = (move: Move): Move => {
    if (move.part !== undefined && !holds(node, move.part)) return emptied(move)
    const { from, to, steps, ...kept } = move
    return {
      ...kept,
      ...(from === undefined ? {} : { from: pose(from) }),
      ...(to === undefined ? {} : { to: pose(to) }),
      ...(steps === undefined ? {} : { steps: steps.map((step) => ({ ...pose(step), at: step.at })) }),
    }
  }
  return { ...motion, moves: motion.moves.map(sent) }
}

const keepsTime = (source: doom.Doom, node: doom.Node): boolean =>
  doom.propOf(node, "motion") !== undefined || doom.childrenOf(source, node.id).some((each) => keepsTime(source, each))

function shell(source: doom.Doom, node: doom.Node): doom.Node {
  const { id, rev, type, parent, box } = node as doom.Node & doom.Props
  const motion = doom.beatsAlone(source, node)
  return {
    ...{ id, rev, type, parent, hidden: true },
    ...(box === undefined ? {} : { box }),
    ...(motion === undefined ? {} : { motion }),
  } as unknown as doom.Node
}

const seen = (paints: readonly doom.Paint[] | undefined) => paints?.filter((paint) => paint.visible !== false)

function painted(
  source: doom.Doom,
  node: doom.Node,
  named: (name: unknown) => unknown,
  film: Film | undefined,
): doom.Node {
  const {
    name,
    bound: _bound,
    notes: _notes,
    skipped,
    origin,
    definitions: _definitions,
    values: _values,
    film: _film,
    hand: _hand,
    locked: _locked,
    nameFollows: _nameFollows,
    motion,
    timing,
    fills,
    strokes,
    ...kept
  } = node as doom.Node & Unpainted
  const scene = origin === undefined ? undefined : liveScene(source, node, origin as doom.Props["origin"], film)
  const [shownFills, shownStrokes] = [seen(fills), seen(strokes)]
  return {
    ...kept,
    ...(name === undefined ? {} : { name: named(name) }),
    ...(film?.slides.has(node.id) === true && skipped === true ? { skipped } : {}),
    ...(node.type === "deck" && film?.film !== undefined ? { film: film.film } : {}),
    ...(shownFills === undefined ? {} : { fills: shownFills }),
    ...(shownStrokes === undefined ? {} : { strokes: shownStrokes }),
    ...(scene === undefined ? {} : { origin: scene }),
    ...(film === undefined || motion === undefined ? {} : { motion: playedMotion(source, node, motion, film) }),
    ...(film === undefined || timing === undefined ? {} : { timing }),
  } as doom.Node
}

function placeholders(): (name: unknown) => unknown {
  const given = new Map<unknown, string>()
  return (name) => {
    const known = given.get(name)
    if (known !== undefined) return known
    const placed = `Layer ${String(given.size + 1)}`
    given.set(name, placed)
    return placed
  }
}

export function presentFold(source: doom.Doom): doom.Doom | undefined {
  const deck = [...source.nodes.values()].find((node) => node.type === "deck")
  if (deck === undefined) return undefined
  const placeholder = placeholders()
  const film = playedFilm(source, deck)
  const nodes = new Map<doom.NodeId, doom.Node>([[deck.id, painted(source, deck, (name) => name, film)]])
  const children = new Map<doom.NodeId, doom.NodeId[]>()
  const isPlayed = (node: doom.Node) => shown(node) || film?.slides.has(node.id) === true
  const waits = (node: doom.Node) => film !== undefined && node.type !== "slide" && keepsTime(source, node)
  const enter = (parent: doom.NodeId, inFigure: boolean, unseen = false) => {
    const kept = doom.childrenOf(source, parent).filter((node) => (!unseen && isPlayed(node)) || waits(node))
    if (kept.length > 0)
      children.set(
        parent,
        kept.map((child) => child.id),
      )
    return { kept, inFigure, unseen, at: 0 }
  }
  const waiting = [enter(deck.id, false)]
  for (let top = waiting.at(-1); top !== undefined; top = waiting.at(-1)) {
    const child = top.kept[top.at]
    if (child === undefined) {
      waiting.pop()
      continue
    }
    top.at += 1
    const unseen = top.unseen || !isPlayed(child)
    if (unseen) {
      nodes.set(child.id, shell(source, child))
      waiting.push(enter(child.id, false, unseen))
      continue
    }
    nodes.set(child.id, painted(source, child, top.inFigure ? (name) => name : placeholder, film))
    waiting.push(enter(child.id, top.inFigure || doom.propOf(child, "origin")?.block === "figure"))
  }
  return { rev: source.rev, nodes, children, revs: new Map(), onces: new Map(), runs: new Map() }
}
