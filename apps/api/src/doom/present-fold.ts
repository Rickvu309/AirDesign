import * as doom from "@airdesign/doom"

const shown = (node: doom.Node): boolean =>
  doom.propOf(node, "hidden") !== true && (node.type !== "slide" || doom.propOf(node, "skipped") !== true)

type Unpainted = {
  notes?: unknown
  skipped?: unknown
  origin?: unknown
  definitions?: unknown
  values?: unknown
  bound?: unknown
  name?: unknown
  hand?: unknown
  locked?: unknown
  nameFollows?: unknown
  fills?: readonly doom.Paint[]
  strokes?: readonly doom.Paint[]
}

const pinLabel = "Part"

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

const seen = (paints: readonly doom.Paint[] | undefined) => paints?.filter((paint) => paint.visible !== false)

function painted(node: doom.Node, named: (name: unknown) => unknown): doom.Node {
  const {
    name,
    bound: _bound,
    notes: _notes,
    skipped: _skipped,
    origin,
    definitions: _definitions,
    values: _values,
    hand: _hand,
    locked: _locked,
    nameFollows: _nameFollows,
    fills,
    strokes,
    ...kept
  } = node as doom.Node & Unpainted
  const scene = origin === undefined ? undefined : turnedScene(origin as doom.Props["origin"])
  const [shownFills, shownStrokes] = [seen(fills), seen(strokes)]
  return {
    ...kept,
    ...(name === undefined ? {} : { name: named(name) }),
    ...(shownFills === undefined ? {} : { fills: shownFills }),
    ...(shownStrokes === undefined ? {} : { strokes: shownStrokes }),
    ...(scene === undefined ? {} : { origin: scene }),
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
  const nodes = new Map<doom.NodeId, doom.Node>([[deck.id, painted(deck, (name) => name)]])
  const children = new Map<doom.NodeId, doom.NodeId[]>()
  const enter = (parent: doom.NodeId, inFigure: boolean) => {
    const kept = doom.childrenOf(source, parent).filter(shown)
    if (kept.length > 0)
      children.set(
        parent,
        kept.map((child) => child.id),
      )
    return { kept, inFigure, at: 0 }
  }
  const waiting = [enter(deck.id, false)]
  for (let top = waiting.at(-1); top !== undefined; top = waiting.at(-1)) {
    const child = top.kept[top.at]
    if (child === undefined) {
      waiting.pop()
      continue
    }
    top.at += 1
    nodes.set(child.id, painted(child, top.inFigure ? (name) => name : placeholder))
    waiting.push(enter(child.id, top.inFigure || doom.propOf(child, "origin")?.block === "figure"))
  }
  return { rev: source.rev, nodes, children, revs: new Map(), onces: new Map(), runs: new Map() }
}
