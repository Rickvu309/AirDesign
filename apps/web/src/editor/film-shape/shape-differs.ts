import * as doom from "@airdesign/doom"

type Differing = "place" | "size" | "lines" | "hidden" | "shown" | "look" | "moves" | "camera" | "side"
export type Differs = { readonly node: doom.NodeId; readonly in: readonly Differing[]; readonly inside: number }

type Own = NonNullable<NonNullable<doom.Props["motion"]["shapes"]>[doom.FilmShape]>

const words = {
  look: ["radius", "layout", "line"],
  lines: ["breaks", "align", "lineHeight", "resize"],
  moves: ["moves"],
} as const

function layerDiffers(own: Own): readonly Differing[] {
  const { box = {}, scale, hidden } = own
  const has = (names: readonly string[]) => names.some((name) => name in own)
  return [
    ...(["x", "y", "rotation"].some((name) => name in box) ? (["place"] as const) : []),
    ...(scale !== undefined || "w" in box || "h" in box ? (["size"] as const) : []),
    ...(has(words.lines) ? (["lines"] as const) : []),
    ...(has(words.look) ? (["look"] as const) : []),
    ...(has(words.moves) ? (["moves"] as const) : []),
    ...(hidden === undefined ? [] : [hidden ? ("hidden" as const) : ("shown" as const)]),
  ]
}

const inLayer = (node: doom.Node, shape: doom.FilmShape) => {
  const own = doom.propOf(node, "motion")?.shapes?.[shape]
  return own === undefined ? [] : layerDiffers(own)
}

export function shotDiffers(view: doom.Doom, slide: doom.NodeId, shape: doom.FilmShape): readonly Differs[] {
  const shot = doom.propOf(view.nodes.get(slide), "timing")?.shapes?.[shape]
  const own: readonly Differing[] = [
    ...(shot?.camera === undefined ? [] : (["camera"] as const)),
    ...(shot?.join === undefined && shot?.ground === undefined ? [] : (["side"] as const)),
  ]
  const layers = doom.childrenOf(view, slide).flatMap((node): readonly Differs[] => {
    const found = inLayer(node, shape)
    const inside = doom.descendantsOf(view, node.id).filter((each) => inLayer(each, shape).length > 0).length
    return found.length === 0 && inside === 0 ? [] : [{ node: node.id, in: found, inside }]
  })
  return own.length === 0 ? layers : [{ node: slide, in: own, inside: 0 }, ...layers]
}

function without<Own>(shapes: Partial<Record<doom.FilmShape, Own>>, shape: doom.FilmShape) {
  const { [shape]: _own, ...kept } = shapes
  return Object.keys(kept).length === 0 ? {} : { shapes: kept }
}

function sameLayer(node: doom.Node, shape: doom.FilmShape): readonly doom.Write[] {
  const { shapes, ...kept } = doom.propOf(node, "motion") ?? { moves: [] }
  if (shapes?.[shape] === undefined) return []
  const left = { ...kept, ...without(shapes, shape) }
  const bare = kept.moves.length === 0 && Object.keys(left).length === 1
  return [{ node: node.id, prop: "motion", value: bare ? null : left }]
}

export function sameAgain(view: doom.Doom, id: doom.NodeId, shape: doom.FilmShape): readonly doom.Write[] {
  const node = view.nodes.get(id)
  const timing = doom.propOf(node, "timing")
  if (node === undefined) return []
  if (timing === undefined) return [node, ...doom.descendantsOf(view, id)].flatMap((each) => sameLayer(each, shape))
  const { shapes = {}, ...kept } = timing
  return [{ node: id, prop: "timing", value: { ...kept, shapes: { ...shapes, [shape]: {} } } }]
}
