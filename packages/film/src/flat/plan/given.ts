import type { Move, Timing } from "@airdesign/doom"
import type { Cue, FlatShot } from "../shot.js"
import { kept } from "./spots.js"
import type { Look } from "./camera.js"
import { type Moves, type Spans, startsBy } from "./when.js"

type Silenced = Cue & { readonly muted?: true }
type Given = { readonly play?: string; readonly loud?: number; readonly plus?: number }

export const arriving: ReadonlySet<string> = new Set(["land", "ding", "name", "drop", "hit", "glass"])
export const strongOf = (sound: string): number => (sound === "name" ? 1 : 0.8)

export const givenOf = ({ sound }: Pick<Move, "sound">): Given =>
  sound === undefined ? {} : typeof sound === "string" ? { play: sound } : sound

export const isSilent = ({ play, loud }: Given): boolean => play === "none" || loud === 0

const named = (sound: string | undefined): sound is string =>
  sound !== undefined && sound !== "none" && sound !== "swish"

export const tuned =
  ({ loud = 1, plus = 0 }: Given) =>
  <Each extends Cue>(cue: Each): Each => {
    if (loud === 1 && plus === 0) return cue
    const by = Math.max(plus, -Math.min(cue.at, ...(cue.each ?? []).map(({ at }) => at)))
    const each = cue.each?.map((one) => ({ ...one, at: one.at + by }))
    return { ...cue, at: cue.at + by, loud: cue.loud * loud, ...(each && { each }) }
  }

export function flownOf(
  camera: FlatShot["camera"],
  looks: readonly Look[],
  aired: (from: number, to: number) => Pick<Cue, "loud" | "pan"> | undefined,
): readonly Silenced[] {
  const flights = camera.slice(1).flatMap((key, index) => {
    const { at: from } = camera[index]!
    if (key.ease === "cut" || key.at - from <= 0.05) return []
    const look = looks.findLast(({ start, end }) => Math.abs(start - from) < 1e-6 && end > start)
    return [{ from, to: key.at, look }]
  })
  const airs = flights.flatMap(({ from, to, look }): Silenced[] => {
    const air = aired(from, to)
    if (named(look?.sound) || (air === undefined && look?.sound !== "swish")) return []
    const swish = { at: from, sound: "swish", loud: 0.4, pan: 0, ...air, long: to - from, by: "camera" } as const
    return [look?.sound === "none" ? { ...swish, muted: true } : swish]
  })
  const said = looks.flatMap((look): Silenced[] => {
    const flight = flights.find((each) => each.look === look)
    if (!named(look.sound) && (look.sound !== "swish" || flight !== undefined)) return []
    if (flight === undefined && !camera.some(({ at }) => Math.abs(at - look.start) < 1e-6)) return []
    const at = flight !== undefined && arriving.has(look.sound) ? flight.to : look.start
    const pan = flight === undefined ? 0 : (aired(flight.from, flight.to)?.pan ?? 0)
    return [{ at, sound: look.sound, loud: strongOf(look.sound), pan, by: "camera" }]
  })
  return [...airs, ...said]
}

export function joinedOf(cues: readonly Cue[], sound: string | undefined): readonly Silenced[] {
  if (sound === undefined) return cues
  if (sound === "none") return cues.map((cue) => ({ ...cue, muted: true }))
  const [first = { at: 0 }] = cues
  if (sound === "swish" && cues.length > 0) return cues
  return [{ at: arriving.has(sound) ? Math.max(0, first.at) : first.at, sound, loud: strongOf(sound), by: "join" }]
}

export function addedOf(
  sounds: NonNullable<Timing["sounds"]>,
  motion: Moves,
  spans: Spans,
  placedAt: (layer: string, beat: number) => Pick<Cue, "pan" | "up">,
): readonly Cue[] {
  return sounds.flatMap((sound): Cue[] => {
    const { play, loud = 1, plus = 0, at } = sound
    const mark = sound.with ?? sound.after ?? sound.before
    const own = mark === undefined ? [] : (motion[mark.layer]?.moves ?? [])
    const named = own.filter(({ id }) => mark?.move === undefined || id === mark.move)
    const each = mark === undefined ? [] : named.map(({ id }) => spans.get(mark.layer)!.get(id)!)
    if (loud === 0 || (mark !== undefined && each.length === 0)) return []
    const beat = Math.max(0, (at ?? startsBy(sound, each, 0)) + plus)
    return [
      {
        at: beat,
        sound: play,
        loud: kept(strongOf(play) * loud, 0, 2),
        ...(mark === undefined ? {} : { ...placedAt(mark.layer, beat), layer: mark.layer }),
        by: "shot",
      },
    ]
  })
}
