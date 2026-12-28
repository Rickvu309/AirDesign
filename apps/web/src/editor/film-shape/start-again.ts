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

export const startAgain = (view: doom.Doom, shape: doom.FilmShape): readonly doom.Write[] =>
  doom
    .slidesOf(view)
    .flatMap(({ id }) => [
      ...shotAgain(view, id, shape),
      ...doom.descendantsOf(view, id).flatMap((each) => layerAgain(each, shape)),
    ])
