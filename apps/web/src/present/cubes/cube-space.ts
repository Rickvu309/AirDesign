import type { Sketch } from "@airdesign/taste"

export type CubeSketch = NonNullable<Sketch["cubes"]>
export type Vec = readonly [number, number, number]
export type Quat = readonly [number, number, number, number]
type CubeView = CubeSketch["view"]
export type Placed = { readonly view: CubeView; readonly x: number; readonly y: number }
export type Pose = { readonly at: Vec; readonly turn: Quat; readonly size: number }

export const upright: Quat = [0, 0, 0, 1]
const nearest = 0.6
const radians = Math.PI / 180

export const mix = (from: number, to: number, share: number) => from + (to - from) * share

export function times([ax, ay, az, aw]: Quat, [bx, by, bz, bw]: Quat): Quat {
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
}

const back = ([x, y, z, w]: Quat): Quat => [-x, -y, -z, w]

export function about([x, y, z]: Vec, angle: number): Quat {
  const long = Math.hypot(x, y, z) || 1
  const side = Math.sin(angle / 2) / long
  return [x * side, y * side, z * side, Math.cos(angle / 2)]
}

export function toward(from: Quat, to: Quat, share: number): Quat {
  const same = from.reduce((sum, each, at) => sum + each * to[at]!, 0) < 0 ? -1 : 1
  const [x, y, z, w] = from.map((each, at) => mix(each, to[at]! * same, share)) as [number, number, number, number]
  const long = Math.hypot(x, y, z, w) || 1
  return [x / long, y / long, z / long, w / long]
}

const spun = ([x, y, z, w]: Quat, [vx, vy, vz]: Vec): Vec => {
  const [tx, ty, tz] = [2 * (y * vz - z * vy), 2 * (z * vx - x * vz), 2 * (x * vy - y * vx)]
  return [vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx]
}

export const facing = ({ turn, tilt }: CubeView): Quat =>
  times(about([1, 0, 0], tilt * radians), about([0, 1, 0], -turn * radians))

export function onSlide({ view, x, y }: Placed, at: Vec) {
  const { centre, away, scale, dx, dy } = view
  const [right, up, near] = spun(facing(view), [at[0] - centre[0], at[1] - centre[1], at[2] - centre[2]])
  const grow = (away / (away - Math.min(near, away * nearest))) * scale
  return { x: x + dx + right * grow, y: y + dy - up * grow, near, grow }
}

export function carried(pose: Pose, from: Placed, to: Placed): Pose {
  const seen = onSlide(from, pose.at)
  const { centre, away, scale, dx, dy } = to.view
  const near = Math.max(-away, Math.min((seen.near * from.view.scale) / scale, away * nearest))
  const grow = (away / (away - near)) * scale
  const turned = back(facing(to.view))
  const [x, y, z] = spun(turned, [(seen.x - to.x - dx) / grow, (to.y + dy - seen.y) / grow, near])
  return {
    at: [x + centre[0], y + centre[1], z + centre[2]],
    turn: times(turned, times(facing(from.view), pose.turn)),
    size: (pose.size * seen.grow) / grow,
  }
}

export const closer = (view: CubeView): Vec => spun(back(facing(view)), [0, 0, 1])
