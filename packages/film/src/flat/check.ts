import { isFeel } from "./feel.js"
import type { Carry, FlatShot, MovingGround, Side, Track } from "./shot.js"

const fewest = { plain: 1, flow: 1, dots: 2 } as const
const sides: readonly Side[] = ["left", "right", "top", "bottom"]

const sound = (values: readonly unknown[]) =>
  values.every((value) => typeof value !== "number" || Number.isFinite(value))

export function checkFlat({ id, beats, size, ground, motion, camera, same, join, out = [], plays = {} }: FlatShot) {
  const refuse = (reason: string): never => {
    throw new Error(`shot ${id} ${reason}`)
  }
  if (!Number.isFinite(beats)) refuse("has no length")
  if (!(size.w > 0 && size.h > 0 && sound([size.w, size.h]))) refuse("has no size")
  const checkGround = ({ look, colors, side, turns = [], waves = [] }: MovingGround) => {
    if (!Object.hasOwn(fewest, look)) refuse("has a ground of an unknown look")
    const lists = [colors, ...turns.map((turn) => turn.colors)]
    if (lists.some((each) => each.length < fewest[look])) refuse("has a ground of too few colours")
    if (!lists.flat().every((color) => /^#[\da-f]{6}$/iu.test(color))) refuse("has a ground of an unknown colour")
    if (![side, ...turns.map((turn) => turn.side)].every((each) => each === undefined || sides.includes(each)))
      refuse("has a ground with an unknown side")
    if (!turns.every((turn) => turn.beats > 0 && Number.isFinite(turn.beats))) refuse("turns its ground in no time")
    if (turns.some(({ ease }) => ease !== undefined && !isFeel(ease))) refuse("turns its ground with an unknown feel")
    const placed = [
      ...turns.flatMap(({ at, from = {} }) => [at, ...Object.values(from)]),
      ...waves.flatMap(Object.values),
    ]
    if (!sound(placed)) refuse("moves its ground by something that is no number")
  }
  if (ground?.kind === "moving") checkGround(ground)
  const checkTrack = (layer: string, { keys }: Track) => {
    if (!keys.every(({ on, ...key }) => sound([...Object.values(key), on?.x, on?.y, ...(on?.own ?? [])])))
      refuse(`moves ${layer} by something that is no number`)
    if (!keys.every(({ ease }) => ease === undefined || isFeel(ease))) refuse(`moves ${layer} with an unknown feel`)
  }
  for (const { layer, from, to = from } of out)
    if (!sound([from, to]) || to < from) refuse(`takes ${layer} out of its frame at no real time`)
  for (const [layer, { from = 0, speed = 1 }] of Object.entries(plays))
    if (!sound([from, speed]) || from < 0 || speed < 0) refuse(`plays ${layer} from no real time`)
  for (const [layer, tracks] of Object.entries(motion)) for (const track of tracks) checkTrack(layer, track)
  for (const key of camera) {
    const wide = "see" in key ? (key.fill ?? 1) : key.w
    if (!(wide > 0) || !sound(Object.values(key))) refuse("has a camera that sees nothing")
    if (key.ease !== undefined && !isFeel(key.ease)) refuse("moves its camera with an unknown feel")
  }
  if (join !== undefined) {
    if (!(join.beats > 0 && Number.isFinite(join.beats))) refuse("has a join that has no length")
    if (!isFeel(join.ease)) refuse("joins with an unknown feel")
  }
  if (same === undefined) return
  const usual: Partial<Carry["pairs"][number]> = {}
  for (const { at = 0, beats: long = same.beats, ease = same.ease } of [usual, ...same.pairs]) {
    if (!(at >= 0 && long > 0 && at + long <= beats)) refuse("carries on for longer than it lasts, or for no time")
    if (!isFeel(ease)) refuse("carries on with an unknown feel")
  }
}
