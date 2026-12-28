import type { Motion, Move, Timing } from "@airdesign/doom"
import { looksOf } from "../plan/camera.js"
import { markedBy, type Moves, type Span, type Spans, startsBy } from "../plan/when.js"
import type { Cue } from "../shot.js"
import type { Clock } from "./clock.js"

type Mark = Pick<Move, "with" | "after" | "before">
type Started = Mark & { readonly at?: number; readonly plus?: number }
type Timed = { readonly for?: number }

const least = 1e-3
const tidy = (value: number) => Math.round(value / least) * least
const kept = (value: number) => Number(tidy(value).toFixed(3))
const usual = 1

export function retimedOf(spans: Spans, clock: Clock, cues: readonly Cue[] = []) {
  const moved = ({ start, end }: Span): Span => ({ start: kept(clock(start)), end: kept(clock(end)) })
  const longOf = ({ start, end }: Span) => end - start

  function started<Each extends Started>(each: Each, marked: readonly Span[], span: Span): Each {
    const { plus: _, ...rest } = each
    const now = moved(span)
    if (marked.length === 0) {
      if (now.start === kept(span.start)) return each
      const { with: _with, after: _after, before: _before, ...free } = rest
      return { ...free, at: now.start } as Each
    }
    const plus = kept(now.start - startsBy(each, marked.map(moved), longOf(now)))
    const at = each.at === undefined ? {} : { at: kept(Math.max(0, clock(each.at))) }
    return { ...rest, ...at, ...(plus === 0 ? {} : { plus }) } as Each
  }

  const rateOf = (span: Span) => (longOf(span) <= least ? 1 : longOf(moved(span)) / longOf(span))

  function lasting<Each extends Timed>(each: Each, span: Span): Each {
    const long = each.for ?? usual
    const now = kept(long * rateOf(span))
    return now === kept(long) ? each : { ...each, for: now }
  }

  function soundOf(layer: string, { id, sound }: Move, { end }: Span): Pick<Move, "sound"> {
    if (sound === undefined || typeof sound === "string" || sound.plus === undefined) return {}
    const { plus } = sound
    const heard = cues.find((cue) => cue.layer === layer && cue.move === id && (sound.play ?? cue.sound) === cue.sound)
    const from = heard === undefined ? end : heard.at - plus
    return { sound: { ...sound, plus: kept(clock(Math.max(0, from + plus)) - clock(from)) } }
  }

  function retimedMove(layer: string, move: Move, marked: readonly Span[], span: Span): Move {
    const rate = rateOf(span)
    const { steps, every, repeat = 0 } = move
    const own = started(steps === undefined ? lasting(move, span) : move, marked, span)
    const stepAt = (at: number) =>
      repeat > 0 || (every ?? 0) > 0 ? at * rate : clock(span.start + at) - clock(span.start)
    return {
      ...own,
      ...soundOf(layer, move, span),
      ...(every === undefined ? {} : { every: kept(every * rate) }),
      ...(steps === undefined ? {} : { steps: steps.map((step) => ({ ...step, at: kept(stepAt(step.at)) })) }),
    }
  }

  function motionOf(motion: Moves, faster: number): Readonly<Record<string, Motion>> {
    return Object.fromEntries(
      Object.entries(motion).map(([layer, own]) => {
        const moves = own.moves.map((move) => {
          const span = spans.get(layer)?.get(move.id)
          if (span === undefined) return move
          const named = markedBy(motion, layer, move) ?? []
          const mark = move.with ?? move.after ?? move.before
          return retimedMove(
            layer,
            move,
            named.flatMap(({ id }) => spans.get(mark!.layer)?.get(id) ?? []),
            span,
          )
        })
        const steers = own.moves.some(({ from, to, steps = [] }) =>
          [from, to, ...steps].some((pose) => pose?.speed !== undefined),
        )
        const plays =
          own.plays === undefined || steers
            ? {}
            : { plays: { ...own.plays, speed: kept((own.plays.speed ?? 1) * faster) } }
        return [layer, { ...own, moves, ...plays }]
      }),
    )
  }

  const markedIn = (mark: Move["with"]) =>
    mark === undefined
      ? []
      : [...(spans.get(mark.layer) ?? [])].flatMap(([id, span]) =>
          mark.move === undefined || mark.move === id ? [span] : [],
        )

  const cameraOf = (timing: Timing, camera: NonNullable<Timing["camera"]>) =>
    looksOf({ ...timing, camera }, spans, []).map(({ start, end, opens }, index) => {
      const look = camera[index]!
      if (opens) return look
      const span = { start, end }
      return started(lasting(look, span), markedIn(look.with ?? look.after ?? look.before), span)
    })

  function joinOf(join: NonNullable<Timing["join"]>): Timing["join"] {
    const long = join.for ?? usual
    const now = kept(join.how === "match" ? clock(long) : clock(long / 2) * 2)
    return now === kept(long) ? join : { ...join, for: now }
  }

  function groundOf(ground: NonNullable<Timing["ground"]>): Timing["ground"] {
    if (ground.turns === undefined) return ground
    const turns = ground.turns.map((turn) => {
      const marked = markedIn(turn.after)
      const start = Math.max(0, (marked.length === 0 ? (turn.at ?? 0) : startsBy(turn, marked, 0)) + (turn.plus ?? 0))
      const span = { start, end: start + (turn.feel === "cut" ? 0 : (turn.for ?? usual)) }
      return started(lasting(turn, span), marked, span)
    })
    return { ...ground, turns }
  }

  function timingOf(timing: Timing, beats: number): Timing {
    const { camera, shapes, sounds, join, ground } = timing
    const heard = sounds?.map((sound) => {
      const marked = markedIn(sound.with ?? sound.after ?? sound.before)
      const start = Math.max(
        0,
        (sound.at ?? (marked.length === 0 ? 0 : startsBy(sound, marked, 0))) + (sound.plus ?? 0),
      )
      return sound.at === undefined && marked.length === 0 ? sound : started(sound, marked, { start, end: start })
    })
    return {
      ...timing,
      beats,
      ...(camera === undefined ? {} : { camera: cameraOf(timing, camera) }),
      ...(shapes === undefined
        ? {}
        : {
            shapes: Object.fromEntries(
              Object.entries(shapes).map(([shape, own]) => [
                shape,
                own?.camera === undefined ? own : { ...own, camera: cameraOf(timing, own.camera) },
              ]),
            ),
          }),
      ...(heard === undefined ? {} : { sounds: heard }),
      ...(join === undefined ? {} : { join: joinOf(join) }),
      ...(ground === undefined ? {} : { ground: groundOf(ground) }),
    } as Timing
  }

  return { motionOf, timingOf }
}
