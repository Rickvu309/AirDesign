import { type BufferGeometry, type Matrix4, Vector3 } from "three"

const cells = 160

export type Front = (across: number, high: number) => { readonly at: Vector3; readonly out: Vector3 } | null

export function frontOf(
  body: BufferGeometry,
  own: Matrix4,
  { half, tall }: { readonly half: number; readonly tall: number },
): Front {
  const place = body.getAttribute("position")
  const index = body.getIndex()
  const count = index === null ? place.count : index.count
  const corner = (at: number) => (index === null ? at : index.getX(at))
  const depth = new Float32Array(cells * cells).fill(-Infinity)
  const faces = new Int32Array(cells * cells)
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  const read = (face: number) => {
    for (const [to, each] of [a, b, c].entries()) each.fromBufferAttribute(place, corner(face + to)).applyMatrix4(own)
  }
  const column = (x: number) => ((x / half + 1) / 2) * cells - 0.5
  const row = (y: number) => (((2 * y) / tall + 1) / 2) * cells - 0.5
  for (let face = 0; face < count; face += 3) {
    read(face)
    const [ax, ay, bx, by, cx, cy] = [column(a.x), row(a.y), column(b.x), row(b.y), column(c.x), row(c.y)]
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (area <= 0) continue
    const [left, right] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.min(cells - 1, Math.max(ax, bx, cx))]
    const [low, high] = [Math.max(0, Math.ceil(Math.min(ay, by, cy))), Math.min(cells - 1, Math.max(ay, by, cy))]
    for (let y = low; y <= high; y++)
      for (let x = left; x <= right; x++) {
        const second = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area
        const third = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area
        if (second < 0 || third < 0 || second + third > 1) continue
        const z = a.z + (b.z - a.z) * second + (c.z - a.z) * third
        const cell = y * cells + x
        if (z <= depth[cell]!) continue
        depth[cell] = z
        faces[cell] = face
      }
  }
  return (across, high) => {
    const [x, y] = [Math.round(column(across)), Math.round(row(high))]
    const cell = y * cells + x
    if (x < 0 || y < 0 || x >= cells || y >= cells || depth[cell] === -Infinity) return null
    read(faces[cell]!)
    return { at: new Vector3(across, high, depth[cell]), out: b.sub(a).cross(c.sub(a)).normalize().clone() }
  }
}
