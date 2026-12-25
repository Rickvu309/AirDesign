import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  FrontSide,
  Points,
  Vector3,
} from "three"
import { rand } from "../curves"
import { beamFragment, beamVertex, dustFragment, dustVertex } from "./beams-art"
import { addMesh, type House } from "./set"

const seeThrough = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const

export function hangBeams({ paint, stage, half, lamps }: House) {
  const beam = () => {
    const uniforms = {
      from: { value: new Vector3() },
      to: { value: new Vector3() },
      r0: { value: 0.1 },
      r1: { value: 1 },
      glow: { value: new Color(0, 0, 0) },
    }
    const material = paint(beamVertex, beamFragment, uniforms, { ...seeThrough, side: FrontSide })
    addMesh(new CylinderGeometry(1, 1, 1, 48, 24, true), material, stage)
    return uniforms
  }
  const key = beam()
  const wings = [-1, 1].map((side) => {
    const wing = beam()
    wing.from.value.set(side * half * 1.1, 8, -4.4)
    wing.to.value.set(-side * half * 0.32, 0, -2.6)
    wing.r0.value = 0.08
    wing.r1.value = 1.2
    return wing
  })
  const beams = {
    side: 0,
    draw() {
      key.from.value.copy(lamps.uKeyPos.value)
      key.to.value.copy(lamps.uKeyAim.value)
      key.r1.value = Math.tan(lamps.uCone.value * 0.9) * lamps.uKeyAim.value.distanceTo(lamps.uKeyPos.value)
      key.glow.value.copy(lamps.uKey.value).multiplyScalar(0.085)
      for (const wing of wings) wing.glow.value.setRGB(0.3, 0.52, 1.1).multiplyScalar(beams.side * 0.55)
    },
  }
  return beams
}

export function hangDust({ paint, scene, half, lite }: House) {
  const count = lite ? 260 : 620
  const at = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let each = 0; each < count; each += 1) {
    at.set([(rand(each) - 0.5) * half * 2.4, rand(each + 0.3) * 7, rand(each + 0.6) * 9 - 4.5], each * 3)
    seeds[each] = rand(each + 0.9)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(at, 3))
  geometry.setAttribute("seed", new BufferAttribute(seeds, 1))
  const uniforms = { dpr: { value: 1 }, stir: { value: 0 } }
  const points = new Points(geometry, paint(dustVertex, dustFragment, uniforms, seeThrough))
  points.frustumCulled = false
  scene.add(points)
  return { points, ...uniforms }
}
