import * as doom from "@airdesign/doom"
import type { LayersCut } from "@/film-read/read-film"

const targetOf = (pose: doom.Move["from"]) => pose?.on ?? pose?.as

export function placedByOthers(view: doom.Doom, { slide, spans }: LayersCut, beat: number): ReadonlySet<string> {
  const placed = doom.descendantsOf(view, slide).filter((node) => {
    const moves = (doom.propOf(node, "motion")?.moves ?? [])
      .flatMap((move) => {
        const span = spans.get(node.id)?.get(move.id)
        return span === undefined || move.by !== undefined || move.part !== undefined ? [] : [{ move, ...span }]
      })
      .toSorted((one, other) => one.start - other.start)
    let on = false
    for (const [at, { move, start, end }] of moves.entries()) {
      const last = move.to ?? move.steps?.at(-1)
      if (beat < end) {
        if (beat <= start && at > 0) return on
        const comes = targetOf(move.from) !== undefined
        const goes = beat > start && (targetOf(last) ?? move.steps?.find(targetOf)) !== undefined
        return on || comes || goes
      }
      if (move.back === true) continue
      if (targetOf(last) !== undefined) on = true
      else if (last?.x !== undefined && last.y !== undefined) on = false
    }
    return on
  })
  return new Set(placed.map(({ id }) => id))
}
