import { momentIn } from "../moment.js"
import type { Directed } from "../plan/plan.js"
import type { Seen } from "./beats.js"
import { stagedOf } from "./staged.js"

export function calmMoment(
  film: readonly (Directed | undefined)[],
  bpm: number,
  among: ReadonlySet<string>,
): Seen | undefined {
  const plans = stagedOf(film, bpm).flatMap((each) => (each === undefined ? [] : [each.plan.shot]))
  const found = momentIn(plans.filter(({ id }) => among.has(id)))
  const shot = film.findIndex((each) => each?.id === found?.shot)
  return found === null || shot < 0 ? undefined : { shot, beat: found.beat }
}
