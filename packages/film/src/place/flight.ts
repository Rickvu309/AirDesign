import { Vector3 } from "three"
import { clamp } from "../pose/numbers.js"
import type { View } from "./plan.js"

export type Sight = { readonly eye: Vector3; readonly look: Vector3; readonly mm: number }
const setsOff = 0.35

export function sightAt(views: readonly [View, ...View[]], time: number): Sight {
  const last = views.length - 1
  if (last === 0) return views[0]
  let from = 0
  while (from < last - 1 && time > views[from + 1]!.at) from++
  const [a, b] = [views[from]!, views[from + 1]!]
  const [before, after] = [views[from - 1], views[from + 2]]
  const long = Math.max(1e-6, b.at - a.at)
  const t = clamp((time - a.at) / long)
  const [t2, t3] = [t * t, t * t * t]
  const between = (read: (view: View) => number) => {
    const [A, B] = [read(a), read(b)]
    const leaving = before === undefined ? (B - A) * setsOff : ((B - read(before)) / (b.at - before.at)) * long
    const coming = after === undefined ? 0 : ((read(after) - A) / (after.at - a.at)) * long
    return (2 * t3 - 3 * t2 + 1) * A + (t3 - 2 * t2 + t) * leaving + (3 * t2 - 2 * t3) * B + (t3 - t2) * coming
  }
  const place = (read: (view: View) => Vector3) =>
    new Vector3(
      between((view) => read(view).x),
      between((view) => read(view).y),
      between((view) => read(view).z),
    )
  return { eye: place(({ eye }) => eye), look: place(({ look }) => look), mm: between(({ mm }) => mm) }
}
