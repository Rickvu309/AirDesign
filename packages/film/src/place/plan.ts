import { Vector3, Vector4 } from "three"
import type { Shot } from "../film.js"
import { clamp, radians } from "../pose/numbers.js"

export type Props = NonNullable<Shot["set"]>["props"]
export type Three = readonly [number, number, number]
export type View = { readonly at: number; readonly eye: Vector3; readonly look: Vector3; readonly mm: number }
export type Plan = {
  readonly up: Vector3
  readonly right: Vector3
  readonly ahead: Vector3
  readonly lens: number
  readonly near: number
  readonly far: number
  readonly spot: Vector3
  readonly tall: number
  readonly metre: number
  readonly sun: { readonly toward: Vector3; readonly wide: number; readonly power: number; readonly tint: Three }
  readonly sky: number
  readonly shade: { readonly red: number; readonly blue: number; readonly cool: number }
  readonly air: Readonly<Record<(typeof ways)[number], Three>>
  readonly lands: number | null
  readonly turns: { readonly from: number; readonly beats: number; readonly degrees: number } | null
  readonly hand: number
  readonly post: { readonly x: number; readonly z: number; readonly wide: number; readonly strip: Vector4 } | null
  readonly views: readonly [View, ...View[]]
}

export const ways = ["right", "left", "above", "below", "back", "ahead"] as const
const productTall = 1.25
const mostViews = 6
const lowestSun = 9

function numbersIn(props: Props, name: string, usual: readonly number[]): readonly number[] {
  const value = props[name]
  if (typeof value === "number") return usual.length === 1 && Number.isFinite(value) ? [value] : usual
  if (typeof value !== "string") return usual
  const found = value.trim().split(/\s+/).map(Number)
  return found.length === usual.length && found.every(Number.isFinite) ? found : usual
}

function aimedAt(az: number, el: number): Vector3 {
  const flat = Math.cos(el * radians)
  return new Vector3(Math.sin(az * radians) * flat, Math.sin(el * radians), -Math.cos(az * radians) * flat)
}

function viewIn(props: Props, name: string): readonly View[] {
  if (props[name] === undefined) return []
  const unread = [0, 0, 0, 0, 0, 0, -10, 28]
  const numbers = numbersIn(props, name, unread)
  if (numbers === unread) return []
  const [at, x, y, z, lookX, lookY, lookZ, mm] = numbers
  const [eye, look] = [new Vector3(x, y, z), new Vector3(lookX, lookY, lookZ)]
  if (eye.distanceTo(look) < 0.01) look.z -= 1
  return [{ at: at!, eye, look, mm: Math.min(400, Math.max(8, mm!)) }]
}

function postIn(props: Props): Plan["post"] {
  if (props["post"] === undefined) return null
  const [x, z, wide, ...strip] = numbersIn(props, "post", [1, -1, 0.1, 0.5, 0.01, 0.4, 0.6])
  return { x: x!, z: z!, wide: wide!, strip: new Vector4(...strip) }
}

function turnIn(props: Props): Plan["turns"] {
  if (props["turns"] === undefined) return null
  const [from, beats, degrees] = numbersIn(props, "turns", [0, 2, -30])
  return { from: from!, beats: Math.max(0.25, beats!), degrees: degrees! }
}

function levelled(up: Vector3) {
  const level = up.lengthSq() > 0.01 && Math.abs(up.z) < 0.98 * up.length()
  const straight = level ? up.clone().normalize() : new Vector3(0, 1, 0)
  const ahead = new Vector3(0, 0, -1).addScaledVector(straight, straight.z).normalize()
  return { up: straight, ahead, right: new Vector3().crossVectors(ahead, straight) }
}

export function planOf(props: Props): Plan {
  const three = (name: string, usual: Three) => numbersIn(props, name, usual) as unknown as Three
  const one = (name: string, usual: number) => numbersIn(props, name, [usual])[0]!
  const scale = productTall / Math.max(0.01, one("tall", 1))
  const [first, farthest] = numbersIn(props, "depths", [0.5, 300]) as [number, number]
  const near = Math.max(0.01, first)
  const [az, el] = numbersIn(props, "sun", [-40, 40]) as [number, number]
  const [red, blue, cool] = three("shade", [0, 0, 1])
  const [x, y, z] = three("spot", [0, -1.5, -5])
  const views = Array.from({ length: mostViews }, (_, index) => viewIn(props, `view${index + 1}`))
    .flat()
    .sort((a, b) => a.at - b.at)
    .filter(({ at }, index, all) => index === 0 || at - all[index - 1]!.at > 1e-3)
    .map((view) => ({ ...view, eye: view.eye.multiplyScalar(scale), look: view.look.multiplyScalar(scale) }))
  const usual = { at: 0, eye: new Vector3(), look: new Vector3(0, 0, -10), mm: 28 }
  return {
    ...levelled(new Vector3(...three("up", [0, 1, 0]))),
    lens: Math.max(0.2, one("lens", 0.8)),
    near: near * scale,
    far: Math.max(near * 2, farthest) * scale,
    spot: new Vector3(x, Math.min(-0.05, y), Math.min(-0.2, z)).multiplyScalar(scale),
    tall: productTall,
    metre: scale,
    sun: {
      toward: aimedAt(az, Math.min(90, Math.max(lowestSun, el))),
      wide: one("soft", 0.02),
      power: Math.max(0, one("sunlight", 0)),
      tint: three("tint", [1, 1, 1]),
    },
    sky: Math.max(0.02, one("skylight", 0.7)),
    shade: { red, blue, cool: Math.min(4, Math.max(0.25, cool)) },
    air: Object.fromEntries(
      ways.map((way) => [way, three(way, [1, 1, 1]).map((light) => Math.max(0.01, light))]),
    ) as unknown as Plan["air"],
    lands: props["lands"] === undefined ? null : one("lands", 0),
    turns: turnIn(props),
    post: postIn(props),
    hand: clamp(one("hand", 0)),
    views: [views[0] ?? usual, ...views.slice(1)],
  }
}
