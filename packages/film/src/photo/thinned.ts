import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three"

const corners = [0, 1, 2, 5] as const
const quad = [0, 1, 2, 2, 1, 3] as const

export function thinned(mesh: BufferGeometry, most: number): BufferGeometry {
  const index = mesh.getIndex()!
  const squares = index.count / 6
  const kept = Math.floor(most / 2)
  if (squares <= kept) return mesh
  const place = mesh.getAttribute("position")
  const corner = (at: number) => new Vector3().fromBufferAttribute(place, index.getX(at))
  const spread = (first: number) => {
    const [a, b, c] = [corner(first), corner(first + 1), corner(first + 2)]
    return b.sub(a).cross(c.sub(a)).length()
  }
  const chosen = Array.from({ length: kept }, (_, one) => Math.floor(((one + 0.5) * squares) / kept) * 6)
  let whole = 0
  for (let first = 0; first < index.count; first += 3) whole += spread(first)
  const covered = chosen.reduce((sum, first) => sum + spread(first) + spread(first + 3), 0)
  const larger = Math.sqrt(whole / covered)
  const lighter = new BufferGeometry()
  const around = chosen.map((first) => corners.map((at) => index.getX(first + at)))
  for (const [name, from] of Object.entries(mesh.attributes)) {
    const values = around.flatMap((square) => {
      const each = square.map((at) => Array.from({ length: from.itemSize }, (_, axis) => from.getComponent(at, axis)))
      if (name !== "position") return each.flat()
      const middle = [0, 1, 2].map((axis) => each.reduce((sum, value) => sum + value[axis]! / 4, 0))
      return each.flatMap((value) => value.map((part, axis) => middle[axis]! + (part - middle[axis]!) * larger))
    })
    lighter.setAttribute(name, new Float32BufferAttribute(values, from.itemSize))
  }
  lighter.setIndex(chosen.flatMap((_, one) => quad.map((at) => one * 4 + at)))
  return lighter
}
