import {
  ConeGeometry,
  CylinderGeometry,
  Euler,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from "three"
import { hornFragment, hornVertex } from "./crowd-art"
import type { Guest } from "./folk"
import type { House } from "./set"

type Shape = "cone" | "tube" | "ball"
type Bit = {
  readonly guest: Guest
  readonly shape: Shape
  readonly x: number
  readonly y: number
  readonly r: number
  readonly long: number
  readonly tilt: number
}

const shapes: Record<Shape, () => BufferGeometry> = {
  cone: () => new ConeGeometry(1, 1, 18, 1),
  tube: () => new CylinderGeometry(1, 0.94, 1, 26),
  ball: () => new SphereGeometry(1, 18, 12),
}

type Pair = Omit<Bit, "guest">
const pair = (bit: Pair): readonly Pair[] => [bit, { ...bit, x: -bit.x, tilt: -bit.tilt }]

const horns = pair({ shape: "cone", x: 0.55, y: 0.92, r: 0.27, long: 0.75, tilt: -0.42 })
const ears = pair({ shape: "cone", x: 0.42, y: 1.1, r: 0.16, long: 0.95, tilt: -0.3 })
const feelers = [
  ...pair({ shape: "tube", x: 0.34, y: 1.25, r: 0.035, long: 0.9, tilt: -0.32 }),
  ...pair({ shape: "ball", x: 0.49, y: 1.7, r: 0.13, long: 0.26, tilt: 0 }),
]
const topHat: readonly Pair[] = [
  { shape: "tube", x: 0.08, y: 1.58, r: 0.56, long: 0.95, tilt: -0.1 },
  { shape: "tube", x: 0.03, y: 1.12, r: 0.95, long: 0.08, tilt: -0.1 },
]
const bun: readonly Pair[] = [{ shape: "ball", x: 0, y: 1.25, r: 0.3, long: 0.6, tilt: 0 }]

function worn({ kind, row, x }: Guest, { tall, half }: House): readonly Pair[] {
  if (kind === 0) return horns
  if (kind === 1 || (row > 0 && kind === 4)) return ears
  if (row > 0) return []
  if (kind === 2 && !tall) return feelers
  if (kind === 3 && !tall) return topHat
  return kind === 4 && Math.abs(x) > half * 0.4 ? bun : []
}

export function dressFolk(house: House, folk: readonly Guest[]): () => void {
  const bits: readonly Bit[] = folk.flatMap((guest) => worn(guest, house).map((bit) => ({ ...bit, guest })))
  const own = new Matrix4()
  const whole = new Matrix4()
  const turn = new Quaternion()
  const tilt = new Euler()
  const at = new Vector3()
  const size = new Vector3()
  const meshes = (["cone", "tube", "ball"] as const).flatMap((shape) => {
    const list = bits.filter((bit) => bit.shape === shape)
    if (list.length === 0) return []
    const mesh = new InstancedMesh(shapes[shape](), house.paint(hornVertex, hornFragment), list.length)
    mesh.frustumCulled = false
    house.crowd.add(mesh)
    return [{ mesh, list }]
  })
  return () => {
    for (const { mesh, list } of meshes) {
      for (const [index, { guest, shape, x, y, r, long, tilt: angle }] of list.entries()) {
        turn.setFromEuler(tilt.set(0, 0, angle))
        own.compose(at.set(x, y, 0), turn, size.set(r, long * (shape === "ball" ? 0.5 : 1), r))
        mesh.setMatrixAt(index, whole.multiplyMatrices(guest.placed, own))
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
