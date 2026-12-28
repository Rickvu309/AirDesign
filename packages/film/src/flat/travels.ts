import type { Resolved } from "@airdesign/doom"
import { ridesAt } from "./riding.js"
import type { FlatShot } from "./shot.js"

function watchedAt({ camera }: FlatShot, beat: number): ReadonlySet<string> {
  const keys = camera.toSorted((one, other) => one.at - other.at)
  const next = keys.findIndex(({ at }) => at > beat)
  const around = next < 0 ? keys.slice(-1) : keys.slice(Math.max(0, next - 1), next + 1)
  return new Set(around.flatMap((key) => ("see" in key ? key.see : [])))
}

export function travelsAt(shot: FlatShot, beat: number, lands: ReadonlyMap<string, number> = new Map()) {
  const watched = watchedAt(shot, beat)
  const isWatched = ({ id, children }: Resolved): boolean => watched.has(id) || children.some(isWatched)
  return (node: Resolved): boolean =>
    beat < (lands.get(node.id) ?? -Infinity) || ridesAt(shot.motion[node.id], beat) || isWatched(node)
}
