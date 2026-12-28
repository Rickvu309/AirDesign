import { identityMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { areaOf, bandCut } from "./band.js"
import { hasBody } from "./effects.js"
import { by, flipOf, type Matrix, turnOf } from "./geometry.js"
import { shownPart, within } from "./lettering.js"
import { isFreed, isLeft, type Mover, type Now, ownId } from "./motion.js"
import { type Posed, posed } from "./posed.js"
import { raised } from "./raised.js"
import { unseen } from "./reach.js"
import type { FlatShot } from "./shot.js"
import { foundAt, pathTo } from "./stood.js"
import { travelsAt } from "./travels.js"
import type { Cut, Placed } from "./under.js"

type Under = Pick<Placed, "parent" | "opacity" | "cuts"> & { readonly matrix: Matrix }

export function masked(nodes: readonly Resolved[]) {
  const runs: { mask: Resolved | null; nodes: Resolved[] }[] = []
  let mask: Resolved | null = null
  for (const node of nodes) {
    if (node.mask) mask = node
    else if (runs.at(-1)?.mask === mask) runs.at(-1)!.nodes.push(node)
    else runs.push({ mask, nodes: [node] })
  }
  return runs
}

const edgeOf = ({ box: { w, h }, radius, geometry }: Resolved, matrix: Matrix): Cut => ({
  matrix,
  w,
  h,
  radius: Math.min(...radius),
  oval: geometry?.kind === "ellipse",
})

const drawnAsLine = ({ geometry, fills }: Resolved) =>
  geometry?.kind === "line" || geometry?.kind === "icon" || (geometry?.kind === "path" && fills.length === 0)

function shownOf({ node, now, matrix }: Posed): readonly Cut[] {
  if (now.reveal >= 1 || drawnAsLine(node)) return []
  const { left, top, right, bottom } = shownPart(now, node.box, 0)
  const drawn = node.text === null || hasBody(node) ? multiplyMatrix(matrix, flipOf(node.box)) : matrix
  return [{ matrix: multiplyMatrix(drawn, by(left, top)), w: right - left, h: bottom - top, radius: 0, oval: false }]
}

type Seeing = {
  readonly shot: FlatShot
  readonly before: string
  readonly mover: Mover
  readonly out: readonly string[]
  readonly viewOf: (id: string) => Matrix
  readonly bodies?: ReadonlyMap<string, Resolved> | undefined
  readonly lands?: ReadonlyMap<string, number> | undefined
  readonly outer?: Matrix | undefined
}

export function placedIn(
  { shot, before, mover, out, viewOf, bodies, lands, outer = identityMatrix }: Seeing,
  beat: number,
): readonly Placed[] {
  const found: Placed[] = []
  const away = new Set(out)
  const travels = travelsAt(shot, beat, lands)
  const bodyOf = ({ id, text }: Resolved, { body }: Now) =>
    text !== null || (body < 1 && bodies?.has(id) === true) ? 1 : within(body)

  function homeOf({ id }: Resolved, { parent, matrix }: Under): Matrix {
    if (parent !== null || !isFreed(id) || isLeft(id)) return matrix
    const path = pathTo(shot.layers, ownId(id).layer) ?? []
    if (path.length < 2) return matrix
    return multiplyMatrix(seenFrom(path[0]!.id), foundAt(path.slice(0, -1), mover, beat).inside)
  }

  function add(node: Resolved, under: Under, now = mover.now(node.id, beat)) {
    const { parent, matrix } = under
    const one = posed(node, now, matrix)
    const { layer, made } = ownId(node.id)
    const opacity = under.opacity * within(node.opacity * now.opacity)
    const cuts =
      (now.mask ?? 0) > 0.5
        ? [...under.cuts, { ...edgeOf(node, multiplyMatrix(matrix, turnOf(node.box))), radius: 0, oval: false }]
        : under.cuts
    const left = isLeft(node.id)
    if (!made && !(left && opacity <= unseen))
      found.push({
        shot: left ? before : shot.id,
        id: layer,
        parent,
        w: one.node.box.w,
        h: one.node.box.h,
        matrix: one.matrix,
        within: multiplyMatrix(homeOf(node, under), by(now.x, now.y)),
        opacity: opacity * bodyOf(node, now),
        cuts: [...cuts, ...shownOf(one)],
        behind: [],
        mask: node.mask,
        travels: travels(node),
      })
    return { one, inside: { parent: made ? parent : layer, opacity, cuts, matrix: one.inside } }
  }

  function visit(node: Resolved, under: Under, called = false) {
    if (away.has(node.id) && !called) return
    const { one, inside } = add(node, under)
    visitAll(
      node.children,
      one.node.clip ? { ...inside, cuts: [...inside.cuts, edgeOf(one.node, one.matrix)] } : inside,
    )
  }

  function through(mask: Resolved, under: Under): Under {
    const { one, inside } = add(mask, under)
    const opacity = inside.opacity * (mask.fills[0]?.opacity ?? 1)
    return { ...under, opacity, cuts: [...under.cuts, edgeOf(one.node, one.matrix), ...shownOf(one)] }
  }

  function visitAll(nodes: readonly Resolved[], under: Under, cutsOf: (id: string) => readonly Cut[] = () => []) {
    for (const { mask, nodes: run } of masked(nodes)) {
      const inner = mask === null ? under : through(mask, under)
      for (const node of raised(mover, run, beat)) visit(node, { ...inner, cuts: [...cutsOf(node.id), ...inner.cuts] })
    }
  }

  const shares: Matrix = [1, 0, 0, shot.size.w / shot.size.h, 0, 0]
  const seenFrom = (id: string) => multiplyMatrix(shares, viewOf(id))
  const over = (id: string): Under => ({ parent: null, opacity: 1, cuts: [], matrix: seenFrom(id) })
  function bandOver(id: string): readonly Cut[] {
    const area = areaOf(shot, id, beat)
    return area === undefined ? [] : [bandCut(area, shot.size.h / shot.size.w, multiplyMatrix(shares, outer))]
  }
  const tops: Resolved[][] = []
  for (const node of shot.layers) {
    const deep = ({ id }: Resolved) => shot.depth?.[id] ?? 0
    const last = tops.at(-1)
    if (last !== undefined && deep(last[0]!) === deep(node)) last.push(node)
    else tops.push([node])
  }
  for (const run of tops) visitAll(run, over(run[0]!.id), bandOver)
  for (const id of out) {
    const path = pathTo(shot.layers, id)
    if (path === null) continue
    const under = path.slice(0, -1).reduce<Under>(
      (around, node) => {
        const now = mover.now(node.id, beat)
        return {
          parent: ownId(node.id).layer,
          opacity: around.opacity * within(node.opacity * now.opacity),
          cuts: around.cuts,
          matrix: posed(node, now, around.matrix).inside,
        }
      },
      { ...over(path[0]!.id), cuts: bandOver(path[0]!.id) },
    )
    visit(path.at(-1)!, under, true)
  }
  return found
}
