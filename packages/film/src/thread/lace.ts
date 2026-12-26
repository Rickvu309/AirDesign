import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Mesh, Vector3 } from "three"
import { look } from "../light/look.js"
import { circle, mix, smooth } from "../pose/numbers.js"
import { weaveOf } from "../poster/weave.js"
import { span } from "./motion.js"
import type { Beats } from "./plan.js"

const rings = 260
const around = 12
const wide = 0.88
const thin = 0.17
const ends = 12
const out = new Vector3(14.5, 27, 9)
const loop = [
  [-1.9, 1.2, 1.2],
  [-1.6, 3.8, 2.6],
  [0.9, 5.6, 3.4],
  [2.9, 3.6, 3.2],
  [2.2, 0.6, 2.6],
  [4.4, -1.4, 2.4],
  [7, -1.2, 2.6],
  [8.6, 0.4, 2],
] as const

const bowed = (value: number, power: number) => Math.sign(value) * Math.abs(value) ** power

export function laceOf(color: string, from: Vector3, to: Vector3, { through, pull }: Beats, second: number) {
  const reach = from.distanceTo(to)
  const corners = (rings + 1) * (around + 1)
  const places = new BufferAttribute(new Float32Array(corners * 3), 3)
  const weave = new BufferAttribute(new Float32Array(corners * 2), 2)
  const faces: number[] = []
  for (let ring = 0; ring < rings; ring++)
    for (let side = 0; side < around; side++) {
      const corner = ring * (around + 1) + side
      const over = corner + around + 1
      faces.push(corner, over, corner + 1, over, over + 1, corner + 1)
    }
  const form = new BufferGeometry()
  form.setIndex(faces)
  form.setAttribute("position", places)
  form.setAttribute("uv", weave)
  const threads = weaveOf()
  const ink = new Color(color)
  const skin = look({
    key: "thread-lace",
    color: ink,
    roughness: 0.86,
    specularIntensity: 0.22,
    sheen: 0.12,
    sheenRoughness: 0.5,
    bumpMap: threads,
    bumpScale: 1.4,
    through: ink.clone().multiplyScalar(0.12),
    leak: 0.3,
  })
  const thing = new Mesh(form, skin)
  thing.castShadow = true
  thing.receiveShadow = true
  thing.frustumCulled = false
  const before = [
    new Vector3().lerpVectors(from, to, -0.8).setZ(from.z - 1.6),
    from.clone().setZ(from.z - 0.6),
    new Vector3().lerpVectors(from, to, 0.5).setZ(Math.min(from.z, to.z) - 0.25),
    to,
  ]
  const [ahead, across, face] = [new Vector3(), new Vector3(), new Vector3()]
  const toward = new Vector3(0.1, 0.1, 1).normalize()

  function wayAt(beat: number, taut: number): Vector3[] {
    const slack = 1 - taut
    const since = (beat - pull) / second
    const hum = since > 0 ? 0.5 * Math.exp(-since * 6) * Math.sin(since * 60) : 0
    const come = beat - through
    const late = come < 2 ? 1.6 * Math.sin(come * 3) * Math.exp(-Math.max(0, come) * 1.2) : 0
    const free = Array.from({ length: ends }, (_, at) => {
      const share = (at + 1) / ends
      const point = new Vector3().lerpVectors(to, out, share ** 1.15)
      const high = Math.sin(Math.PI * share)
      const bend = loop[at]
      if (bend !== undefined) {
        const [x, y, z] = bend
        const falls = at < 5 ? late * 0.25 * (at + 1) : 0
        point.set(
          mix(to.x + x + 0.35 * Math.sin(beat * 1.7 + at + 1), point.x, taut),
          mix(to.y + y + 0.3 * Math.sin(beat * 1.3 + (at + 1) * 0.8) + falls, point.y, taut),
          mix(to.z + z, point.z, taut),
        )
      } else {
        point.x += slack * 4.5 * (1 - share)
        point.y -= slack * 2.5 * high
      }
      point.y += hum * high * 2
      point.z += hum * high
      return point
    })
    return [...before, ...free]
  }

  return {
    thing,
    pose(beat: number) {
      const taut = 1 - Math.exp(-(Math.max(0, beat - pull + 0.55) ** 2) * 7)
      const curve = new CatmullRomCurve3(wayAt(beat, taut), false, "centripetal", 0.5)
      curve.arcLengthDivisions = 300
      const points = curve.getSpacedPoints(rings)
      const long = curve.getLength()
      for (const [ring, point] of points.entries()) {
        ahead.subVectors(points[Math.min(rings, ring + 1)]!, points[Math.max(0, ring - 1)]!).normalize()
        const share = ring / rings
        const turn =
          (0.25 + (1 - taut) * 1.3 * Math.sin(share * 9 + 0.7)) *
          smooth(span(share * long, reach * 0.9, reach * 0.9 + 5))
        across.crossVectors(ahead, toward).normalize().applyAxisAngle(ahead, turn)
        face.crossVectors(ahead, across)
        for (let side = 0; side <= around; side++) {
          const angle = (side / around) * circle
          const x = (bowed(Math.cos(angle), 0.75) * wide) / 2
          const y = (bowed(Math.sin(angle), 0.65) * wide * thin) / 2
          const corner = ring * (around + 1) + side
          places.setXYZ(
            corner,
            point.x + across.x * x + face.x * y,
            point.y + across.y * x + face.y * y,
            point.z + across.z * x + face.z * y,
          )
          weave.setXY(corner, side / around, ((share - 1) * long) / (2 * wide))
        }
      }
      places.needsUpdate = true
      weave.needsUpdate = true
      form.computeVertexNormals()
    },
    free() {
      for (const held of [form, threads, skin]) held.dispose()
    },
  }
}

export type Lace = ReturnType<typeof laceOf>
