import { BufferGeometry, Float32BufferAttribute } from "three"

const corners = [0, 1, 2, 5] as const
const quad = [0, 1, 2, 2, 1, 3] as const

export function thinned(mesh: BufferGeometry, most: number): BufferGeometry {
  const index = mesh.getIndex()!
  const squares = index.count / 6
  const kept = Math.floor(most / 2)
  if (squares <= kept) return mesh
  const [place, normal, colour] = [mesh.getAttribute("position"), mesh.getAttribute("normal"), mesh.getAttribute("uv")]
  const spread = (first: number) => {
    const [a, b, c] = [index.getX(first), index.getX(first + 1), index.getX(first + 2)]
    const [x, y] = [place.getX(a), place.getY(a)]
    return Math.abs((place.getX(b) - x) * (place.getY(c) - y) - (place.getX(c) - x) * (place.getY(b) - y))
  }
  const chosen = Array.from({ length: kept }, (_, one) => Math.floor(((one + 0.5) * squares) / kept) * 6)
  let whole = 0
  for (let first = 0; first < index.count; first += 3) whole += spread(first)
  const covered = chosen.reduce((sum, first) => sum + spread(first) + spread(first + 3), 0)
  const larger = Math.sqrt(whole / covered)
  const places: number[] = []
  const normals: number[] = []
  const colours: number[] = []
  const faces: number[] = []
  for (const [one, first] of chosen.entries()) {
    const around = corners.map((corner) => index.getX(first + corner))
    const middle = (axis: number) => around.reduce((sum, at) => sum + place.getComponent(at, axis) / 4, 0)
    const [x, y] = [middle(0), middle(1)]
    faces.push(...quad.map((corner) => one * 4 + corner))
    for (const at of around) {
      places.push(x + (place.getX(at) - x) * larger, y + (place.getY(at) - y) * larger, place.getZ(at))
      normals.push(normal.getX(at), normal.getY(at), normal.getZ(at))
      colours.push(colour.getX(at), colour.getY(at))
    }
  }
  const lighter = new BufferGeometry()
  lighter.setAttribute("position", new Float32BufferAttribute(places, 3))
  lighter.setAttribute("normal", new Float32BufferAttribute(normals, 3))
  lighter.setAttribute("uv", new Float32BufferAttribute(colours, 2))
  lighter.setIndex(faces)
  return lighter
}
