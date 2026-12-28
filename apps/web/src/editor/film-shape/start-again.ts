import * as doom from "@airdesign/doom"

function without<Own>(shapes: Partial<Record<doom.FilmShape, Own>>, shape: doom.FilmShape) {
  const { [shape]: _own, ...kept } = shapes
  return Object.keys(kept).length === 0 ? {} : { shapes: kept }
}

function shotAgain(view: doom.Doom, slide: doom.NodeId, shape: doom.FilmShape): readonly doom.Write[] {
  const { shapes, ...kept } = doom.propOf(view.nodes.get(slide), "timing") ?? { beats: 0 }
  if (shapes?.[shape] === undefined) return []
  return [{ node: slide, prop: "timing", value: { ...kept, ...without(shapes, shape) } }]
}

function layerAgain(node: doom.Node, shape: doom.FilmShape): readonly doom.Write[] {
  const { shapes, ...kept } = doom.propOf(node, "motion") ?? { moves: [] }
  if (shapes?.[shape] === undefined) return []
  const left = { ...kept, ...without(shapes, shape) }
  const bare = kept.moves.length === 0 && Object.keys(left).length === 1
  return [{ node: node.id, prop: "motion", value: bare ? null : left }]
}

function cameraAgain(
  view: doom.Doom,
  slide: doom.NodeId,
  ids: ReadonlySet<string>,
  shape: doom.FilmShape,
): readonly doom.Write[] {
  const timing = doom.propOf(view.nodes.get(slide), "timing")
  const own = timing?.shapes?.[shape]
  if (timing?.camera === undefined || own?.camera?.length !== timing.camera.length) return []
  const { camera, ...rest } = own
  const back = { ...timing, shapes: { ...timing.shapes, [shape]: rest } }
  const nodes = new Map(view.nodes).set(slide, { ...view.nodes.get(slide)!, timing: back } as doom.Node)
  const looks = doom.propOf(doom.inShape({ ...view, nodes }, shape).nodes.get(slide), "timing")!.camera!
  const next = camera.map((look, at) => {
    const { see, also } = timing.camera![at]!
    const names = [see, also].flat().some((id) => id !== undefined && ids.has(id))
    return look.see === undefined && names ? looks[at]! : look
  })
  if (doom.sameValue(next, camera)) return []
  const kept = doom.sameValue(next, looks) ? rest : { ...rest, camera: next }
  return [{ node: slide, prop: "timing", value: { ...timing, shapes: { ...timing.shapes, [shape]: kept } } }]
}

const withInner = (view: doom.Doom, ids: readonly doom.NodeId[]) => [
  ...new Map(
    ids
      .flatMap((id) => [...[view.nodes.get(id)].filter((node) => node !== undefined), ...doom.descendantsOf(view, id)])
      .map((node) => [node.id, node]),
  ).values(),
]

export const ownsPlace = (view: doom.Doom, ids: readonly doom.NodeId[], shape: doom.FilmShape) =>
  withInner(view, ids).some((node) => doom.propOf(node, "motion")?.shapes?.[shape] !== undefined)

export function placeAgain(view: doom.Doom, ids: readonly doom.NodeId[], shape: doom.FilmShape): readonly doom.Write[] {
  const all = withInner(view, ids)
  const slides = new Set(ids.flatMap((id) => doom.slideOf(view, id) ?? []))
  const inner = new Set(all.map(({ id }) => id))
  return [
    ...all.flatMap((node) => layerAgain(node, shape)),
    ...[...slides].flatMap((slide) => cameraAgain(view, slide, inner, shape)),
  ]
}

export const startAgain = (view: doom.Doom, shape: doom.FilmShape): readonly doom.Write[] =>
  doom
    .slidesOf(view)
    .flatMap(({ id }) => [
      ...shotAgain(view, id, shape),
      ...doom.descendantsOf(view, id).flatMap((each) => layerAgain(each, shape)),
    ])
