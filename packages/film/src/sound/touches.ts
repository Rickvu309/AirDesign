import type { Cue } from "../flat/shot.js"
import { passing, riser, thump } from "./air.js"
import type { Bus } from "./kit.js"
import { decibels, type Felt, type Hand } from "./moves.js"

type Desk = Hand & {
  readonly bus: Bus
  readonly start: number
  readonly stop: number
  readonly beat: number
  readonly key: number
}
type Spoken = (sound: string, hit: { readonly at: number; readonly db: number; readonly accent: number }) => void

const crowd = 0.4
const lowest = 60
const notes = 8
const chord = [0, 2, 3, 5, 7] as const
const ringing: ReadonlySet<string> = new Set(["land", "ding", "swish"])
const running: ReadonlySet<string> = new Set(["keys", "tick", "land", "ding"])
const raised = 5
const airy = 0.25
const full = 0.7

function pressed({ say, any, near }: Desk, at: number, db: number, pan: number) {
  say("down", { at, db: db - 1, pan, turn: any(), rate: near(0.6), wet: 0.05 })
  say("space", { at, db: db - 10, pan, turn: any(), rate: 0.7 })
  say("up", { at: at + 0.085, db: db - 11, pan, turn: any(), rate: near(0.6), wet: 0.05 })
}

function written({ say, any, near, roll, start, beat }: Desk, { each = [] }: Cue, db: number, pan: number) {
  for (const { at, low } of each) {
    const voice = { at: start + at * beat, pan: pan * 0.5 + roll() * 0.16 - 0.08, turn: any(), wet: 0.04 }
    const loud = db + roll() * 5 - 2.5
    if (low === true) say("space", { ...voice, db: loud - 14, rate: near(1) })
    else say("tap", { ...voice, db: loud - 15, rate: near(2) })
  }
}

function ticked({ say, any, start, beat }: Desk, { each = [], at: only }: Cue, db: number, pan: number) {
  const all = each.length === 0 ? [{ at: only }] : each
  for (const [index, { at }] of all.entries())
    say("up", {
      at: start + at * beat,
      db: db - 7 + (4 * index) / all.length,
      pan,
      turn: any(),
      rate: 1.25 + (0.25 * index) / all.length,
      wet: 0.08,
    })
}

function named({ say, any, tuned, bus, key }: Desk, at: number, db: number) {
  thump(bus, at, db - 2, key)
  say("cajon", { at, db: db - 11, rate: 0.7, turn: any(), wet: 0.25 })
  for (const [index, step] of chord.entries()) {
    const voice = {
      at: at + index * 0.022,
      note: 48 + tuned(step + (index > 1 ? 5 : 0)),
      pan: (index - 2) * 0.22,
      wet: 0.45,
    }
    say("vibes", { ...voice, db: db - 6 - index })
    say("piano", { ...voice, db: db - 7 - index * 1.2 })
  }
  say("kalimba", { at: at + 0.03, db: db - 4, note: 72 + tuned(0), wet: 0.4 })
}

export function playCues(cues: readonly Cue[], desk: Desk, speak: Spoken): readonly Felt[] {
  const { say, any, near, tuned, bus, start, beat } = desk
  const felt: Felt[] = []
  let last: { readonly at: number; readonly step: number } | undefined

  const noteAt = (at: number, up: number) => {
    let step = Math.round(up * notes)
    if (last !== undefined && at - last.at < beat * 0.6 && step === last.step) step += step >= notes ? -2 : 1
    last = { at, step }
    return lowest + tuned(step)
  }

  function rung(cue: Cue, db: number, pan: number) {
    const all = cue.each ?? [{ at: cue.at }]
    const up = cue.up ?? 0.5
    for (const [index, { at: inside }] of all.entries()) {
      const at = start + inside * beat
      const note = noteAt(at, all.length === 1 ? up : Math.min(1, up * 0.5 + index / Math.max(8, all.length)))
      const ding = cue.sound === "ding"
      say("kalimba", { at, db: db - 2, note: ding ? note + 12 : note, pan, wet: 0.35 })
      if (cue.loud >= full && cue.each === undefined)
        for (const [voice, below] of [12, 5].entries())
          say("vibes", { at: at + 0.012 * voice, db: db - 11, note: note - below, pan: -pan * 0.5, wet: 0.45 })
      say("wood", { at, db: db - (ding ? 26 : 17), rate: 0.75, pan, turn: any(), wet: 0.1, soft: 1600 })
    }
  }

  const each = cues.flatMap((cue): readonly Cue[] => {
    const { each: run, ...one } = cue
    return run === undefined || running.has(cue.sound) ? [cue] : run.map(({ at }) => ({ ...one, at }))
  })
  for (const cue of each) {
    const { sound, at: inside, loud, pan = 0, long = 0 } = cue
    if (loud <= 0) continue
    const at = start + inside * beat
    const beside = ringing.has(sound)
      ? cues.filter((other) => ringing.has(other.sound) && Math.abs(other.at - inside) < crowd).length
      : 1
    const db = raised + decibels(loud / Math.sqrt(beside))
    const flies = long * beat
    switch (sound) {
      case "click":
        pressed(desk, at, db, pan)
        felt.push({ at, power: 0.5 * loud })
        break
      case "keys":
        written(desk, cue.each === undefined ? { ...cue, each: [{ at: inside }] } : cue, db, pan)
        break
      case "tick":
        ticked(desk, cue, db, pan)
        break
      case "ding":
        rung(cue, db, pan)
        break
      case "land":
        if (flies >= airy) passing(bus, at - flies, flies, db - 14 - decibels(Math.sqrt(beside)), [-pan, pan])
        rung(cue, db, pan)
        break
      case "drop":
        say("cajon", { at, db: db - 7, rate: 0.85, pan, turn: any(), wet: 0.12 })
        say("wood", { at, db: db - 8, rate: 0.7, pan, turn: any(), wet: 0.12 })
        for (const step of [0, 2, 4])
          say("kalimba", { at: at + step * 0.035, db: db - 5 - step, note: 67 + tuned(step), pan, wet: 0.3 })
        felt.push({ at, power: 0.6 * loud })
        break
      case "pop":
        say("pop", { at, db: db - 9, rate: 0.9 * near(2), pan, turn: 1, wet: 0.12 })
        break
      case "swish":
        passing(bus, at, Math.max(0.12, flies === 0 ? 0.35 : flies), db - 9, [-pan - 0.2, pan + 0.2])
        break
      case "rise":
        riser(
          bus,
          at,
          cue.layer === undefined ? Math.max(at + beat, desk.stop) : at + 1.5 * beat,
          desk.key,
          cue.by === "shot" ? loud : loud / 0.8,
        )
        break
      case "name":
        named(desk, at, db)
        felt.push({ at, power: loud })
        break
      default:
        speak(sound, { at, db: db - 4, accent: 0 })
    }
  }
  return felt
}
