import type { Cue } from "../flat/shot.js"
import type { Heard } from "./heard.js"
import type { Bed, Pad } from "./pad.js"
import type { Hit, Part } from "./pen.js"
import { keyBelow } from "./pen.js"
import type { Plan } from "./plan.js"

const chords = [
  [36, 55, 62, 64, 71],
  [33, 52, 60, 67, 71],
  [29, 57, 60, 67, 72],
  [31, 55, 60, 62, 69],
] as const
const longest = 8
const shortest = 3
const grid = 8
const apart = 3
const room = { seconds: 2.4, dark: 0.45, size: 1.3, level: 0.9 }
const heavy: ReadonlySet<string> = new Set(["click", "drop", "name", "hit"])

type Placed = Cue & { readonly from: number }

const cuesIn = ({ shots }: Heard): readonly Placed[] =>
  shots.flatMap(({ from, cues = [] }) => cues.map((cue) => ({ ...cue, from: from + cue.at })))

function stirredIn(cues: readonly Placed[], end: number): Float64Array {
  const raw = new Float64Array(Math.ceil(end * grid) + 1)
  const add = (beat: number, much: number) => {
    const at = Math.round(beat * grid)
    if (at >= 0 && at < raw.length) raw[at]! += much
  }
  for (const { from, at, loud, long = 0, each = [], sound } of cues) {
    const starts = sound === "land" ? from - long : from
    for (let beat = 0; beat < long; beat += 1 / grid) add(starts + beat, (0.5 * loud) / grid)
    for (const { at: inside } of each) add(from - at + inside, 0.1 * loud)
    if (each.length === 0) add(from, 0.7 * loud)
  }
  let [now, most] = [0, 0.8]
  const held = raw.map((much) => {
    now = now * Math.exp(-1 / (1.6 * grid)) + much
    return now
  })
  for (const each of held) most = Math.max(most, each)
  let soft = 0
  return held.map((each) => {
    soft += (each / most - soft) * (each / most > soft ? 0.2 : 0.1)
    return soft
  })
}

function breathOf(cues: readonly Placed[], end: number): Bed["breath"] {
  const stirred = stirredIn(cues, end)
  const strong = cues.filter(({ sound, loud }) => heavy.has(sound) && loud >= 0.7).map(({ from }) => from)
  const holds: number[] = []
  for (const at of strong) if (at - (holds.at(-1) ?? -Infinity) >= apart) holds.push(at)
  return (beat) => {
    const place = Math.max(0, beat * grid)
    const [at, part] = [Math.min(stirred.length - 1, Math.floor(place)), place % 1]
    const open = stirred[at]! + ((stirred[at + 1] ?? stirred[at]!) - stirred[at]!) * part
    const held = holds.reduce((least, hold) => {
      const near = beat < hold ? 1 - (hold - beat) / 0.9 : 1 - (beat - hold) / 0.5
      return Math.min(least, 1 - 0.8 * Math.max(0, near) ** 1.5)
    }, 1)
    return { loud: (0.2 + 0.8 * open ** 1.6) * held, open }
  }
}

function padsOf({ shots, end, key }: Heard, final: number): readonly Pad[] {
  const low = keyBelow(key, 5)
  const starts = [0]
  const turn = (at: number) => {
    while (at - starts.at(-1)! > longest) starts.push(starts.at(-1)! + longest)
    if (at - starts.at(-1)! >= shortest && at < final) starts.push(at)
  }
  for (const { from } of shots) turn(from)
  turn(final)
  if (starts.length > 1 && final - starts.at(-1)! < shortest) starts.pop()
  if (final > starts.at(-1)!) starts.push(final)
  return starts.map((at, index) => {
    const stop = starts[index + 1] ?? end
    const last = index === starts.length - 1
    const chord = last ? chords[0] : index === starts.length - 2 && index > 0 ? chords[3] : chords[index % 4]!
    return { at, beats: stop - at, notes: chord.map((note) => note + low) }
  })
}

function pulseOf(breath: Bed["breath"], final: number): readonly Hit[] {
  const hits: Hit[] = []
  for (let beat = 1; beat < final - 0.5; beat++) {
    const { open } = breath(beat)
    if (open < 0.45) continue
    hits.push({ bus: "drum", name: "thud", beat, ms: 0, db: -10 + 6 * open, soft: 900 })
    if (open > 0.6 && beat + 0.5 < final - 0.5)
      hits.push({
        bus: "drum",
        name: "snap",
        beat: beat + 0.5,
        ms: 0,
        db: -21 + 6 * open,
        turn: beat,
        pan: 0.2,
        wet: 0.2,
      })
  }
  return hits
}

export function calm(film: Heard, { final }: Plan): Part {
  const breath = breathOf(cuesIn(film), film.end)
  return { hits: pulseOf(breath, final), dips: [], room, bed: { pads: padsOf(film, final), breath } }
}
