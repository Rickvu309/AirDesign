import * as doom from "@airdesign/doom"
import type { Miss } from "./rules.js"

type Fields = Record<string, unknown>

export function* boundsBack(
  node: doom.NodeId,
  was: Fields,
  then: Fields,
  now: Fields,
  restores: (field: string) => boolean,
): Generator<Miss> {
  const bound = (value: unknown) => (value ?? {}) as Fields
  const [before, pressed, after] = [bound(was.bound), bound(then.bound), bound(now.bound)]
  for (const field of new Set([...Object.keys(before), ...Object.keys(pressed), ...Object.keys(after)])) {
    const wanted = (restores(field) ? before : pressed)[field]
    if (!doom.sameValue(wanted ?? null, after[field] ?? null))
      yield {
        node,
        field: `bound.${field}`,
        detail: `${node}/bound.${field}: ${JSON.stringify(after[field] ?? null)}, was ${JSON.stringify(wanted ?? null)}`,
      }
  }
}
