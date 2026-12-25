import { AdditiveBlending, ExtrudeGeometry, Group, Mesh, PlaneGeometry, Shape, Vector3, type Color } from "three"
import { bodyFragment, bodyVertex, haloFragment, haloVertex } from "./aira-art"
import { giveHands, makeLimb, reach } from "./aira-hands"
import { airaBlue, airaPink } from "./colors-art"
import type { Gesture } from "./aira-gestures"
import { addMesh, tone, type House } from "./set"

export type Feet = readonly [leftX: number, leftUp: number, rightX: number, rightUp: number]
export type AiraPose = {
  on: boolean
  x: number
  y: number
  z: number
  readonly s: number
  feet: Feet
  lean: number
  yaw: number
  spin: number
  squash: number
  hot: number
  hands: Gesture
}

export const planted: Feet = [0, 0, 0, 0]

function starShape(): Shape {
  const star = new Shape()
  const [near, far] = [0.1075, 0.4075]
  star.moveTo(0, -1)
  star.bezierCurveTo(near, -far, far, -near, 1, 0)
  star.bezierCurveTo(far, near, near, far, 0, 1)
  star.bezierCurveTo(-near, far, -far, near, -1, 0)
  star.bezierCurveTo(-far, -near, -near, -far, 0, -1)
  return star
}

const starDepth = {
  depth: 0.1,
  bevelEnabled: true,
  bevelThickness: 0.16,
  bevelSize: 0.05,
  bevelOffset: -0.05,
  bevelSegments: 8,
  curveSegments: 22,
}

export function castAira({ paint, stage, lamps, tall }: House) {
  const pose: AiraPose = {
    on: false,
    x: 0,
    y: 0,
    z: -0.7,
    s: tall ? 1.2 : 1.5,
    feet: planted,
    lean: 0,
    yaw: 0,
    spin: 0,
    squash: 0,
    hot: 0.12,
    hands: "rest",
  }
  const blue = tone(airaBlue, 1.1)
  const pink = tone(airaPink, 1.05)
  const skin = (ink: Color, len: { value: number }, hot: { value: number }) =>
    paint(bodyVertex, bodyFragment, { hot, len, ink: { value: ink } })
  const body = new Group()
  stage.add(body)
  const glow = { value: 0 }
  const star = new ExtrudeGeometry(starShape(), starDepth).translate(0, 0, -0.05)
  const head = addMesh(star, skin(blue, { value: 0 }, glow), body)
  const legs = ([-1, 1] as const).map((side) => ({
    side,
    limb: makeLimb(1, (long, hot) => skin(blue, long, hot)),
  }))
  for (const { limb } of legs) body.add(limb.mesh)
  const hands = giveHands(body, (radius) => makeLimb(radius, (long, hot) => skin(pink, long, hot)))
  const shine = { value: 0 }
  const seeThrough = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const
  const halo: Mesh = addMesh(new PlaneGeometry(1, 1), paint(haloVertex, haloFragment, { k: shine }, seeThrough), stage)
  const way = new Vector3()
  const at = new Vector3()
  const draw = () => {
    body.visible = halo.visible = pose.on
    if (!pose.on) {
      hands.letGo()
      lamps.uStar.value.setRGB(0, 0, 0)
      return
    }
    const { s, squash, lean, feet, hot } = pose
    const unit = s / 19
    const flat = 1 - squash * 0.32
    const wide = 1 + squash * 0.28
    body.position.set(pose.x, pose.y, pose.z)
    body.rotation.set(0, pose.yaw, lean * -0.05)
    hands.draw(pose, unit, lamps.uTime.value)
    for (const { side, limb } of legs) {
      const [footX, footUp] = side < 0 ? [feet[0], feet[1]] : [feet[2], feet[3]]
      const hipX = side * 2.9 * wide + lean * 0.25
      const hipY = 10.3 * flat
      const toX = side * (7.2 + squash * 1.6) + footX
      const toY = 1 + footUp
      limb.hot.value = hot * 0.3
      limb.mesh.position.set(((hipX + toX) / 2) * unit, ((hipY + toY) / 2) * unit, 0)
      limb.mesh.scale.setScalar(unit * 1.08)
      reach(limb, way.set(toX - hipX, toY - hipY, 0))
    }
    const size = 4.6 * unit
    head.position.set(lean * unit, (14.9 * flat + 0.6 * (1 - flat)) * unit, 0)
    head.scale.set(size * wide, size * (1 - (1 - flat) * 0.5), size)
    head.rotation.set(0, 0, pose.spin)
    glow.value = 0.08 + hot * 0.8
    head.getWorldPosition(at)
    halo.position.set(at.x, at.y, at.z + 0.1)
    halo.scale.setScalar(s * (1.6 + hot * 2.2))
    shine.value = hot
    lamps.uStarPos.value.set(at.x, at.y, at.z + 0.35)
    lamps.uStar.value.setRGB(0.4, 0.66, 1.25).multiplyScalar(hot * 2.2)
  }
  return { pose, draw }
}
