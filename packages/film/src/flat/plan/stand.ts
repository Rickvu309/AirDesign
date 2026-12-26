import { applyMatrix, identityMatrix, invertMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { around, cornersIn, type Matrix, zoomOf } from "../geometry.js"
import { type Mover, resting } from "../motion.js"
import { type Posed, posed } from "../posed.js"

export type Place = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Stand = Pick<Posed, "node" | "matrix"> & { readonly parent: Matrix }
export type Where = (layer: string, beat: number) => Stand | undefined

export function pathsIn(layers: readonly Resolved[]): ReadonlyMap<string, readonly Resolved[]> {
  const paths = new Map<string, readonly Resolved[]>()
  const visit = (node: Resolved, above: readonly Resolved[]) => {
    const path = [...above, node]
    paths.set(node.id, path)
    for (const child of node.children) visit(child, path)
  }
  for (const layer of layers) visit(layer, [])
  return paths
}

export function whereIn(paths: ReturnType<typeof pathsIn>, mover?: Mover): Where {
  return (layer, beat) => {
    const path = paths.get(layer)
    if (path === undefined) return undefined
    let parent: Matrix = identityMatrix
    let stand: Posed | undefined
    for (const node of path) {
      parent = stand?.inside ?? identityMatrix
      stand = posed(node, mover?.now(node.id, beat) ?? resting, parent)
    }
    return stand && { node: stand.node, matrix: stand.matrix, parent }
  }
}

export const placeOf = ({ node: { box }, matrix }: Pick<Stand, "node" | "matrix">): Place =>
  around(cornersIn(matrix, { x: 0, y: 0, w: box.w, h: box.h }))

const centre = ({ node: { box }, matrix }: Stand) => applyMatrix(matrix, { x: box.w / 2, y: box.h / 2 })

export function meeting({ parent }: Stand, { box }: Resolved, there: Stand) {
  const back = invertMatrix(parent)
  const { x, y } = applyMatrix(back, centre(there))
  return { x: x - box.x - box.w / 2, y: y - box.y - box.h / 2, zoom: zoomOf(multiplyMatrix(back, there.matrix)) }
}
