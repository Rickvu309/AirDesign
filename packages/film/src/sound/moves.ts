import { cameraAir, puff, riser, thump, whistle } from "./air.js"
import { alone, crowdAt, type Grain, powerOf } from "./crowd.js"
import { type Heard, isFast, type Moment, secondsOf } from "./heard.js"
import { type Bus, type Kit, play, type Voice } from "./kit.js"
import { diceOf, type Plan } from "./plan.js"
import type { Rest } from "./rest.js"
import { playCues } from "./touches.js"

export type Felt = { readonly at: number; readonly power: number }

const fives: Readonly<Record<string, readonly number[]>> = { midnight: [0, 3, 5, 7, 10] }
const bright = [0, 2, 4, 7, 9]
const homing: Readonly<Record<string, string>> = {
  hit: "solo",
  slice: "nick",
  glass: "glass",
  flutter: "flap",
  drop: "wood",
  breath: "flap",
}
export const decibels = (loud: number) => 20 * Math.log10(Math.max(loud, 1e-4))

type Say = (name: string, voice: Voice) => void
export type Hand = {
  readonly say: Say
  readonly roll: () => number
  readonly any: () => number
  readonly near: (semitones: number) => number
  readonly tuned: (step: number) => number
}
type Struck = { readonly at: number; readonly db: number; readonly accent: number }

function sliced({ say, any, near, roll }: Hand, { at, db }: Struck, { pan, up }: Grain, lead: boolean) {
  if (!lead) {
    say(roll() < 0.22 ? "wet" : "nick", {
      at,
      db: db - 1.5,
      rate: (1 + 0.7 * up) * near(1.5),
      pan,
      turn: any(),
      wet: 0.12,
    })
    return
  }
  say("cut", { at, db: db - 1, rate: near(1.4), pan: -0.08, turn: any(), wet: 0.1 })
  say("solo", { at, db: db - 9, rate: 0.72, pan: 0.05 })
  say("wet", { at: at + 0.022, db: db - 7, rate: near(2), pan: 0.15, turn: any(), wet: 0.12 })
}

function struck({ say, any }: Hand, { at, db }: Struck, { pan, up }: Grain, lead: boolean) {
  if (!lead) {
    say("solo", { at, db: db - 5, rate: 0.9 + 0.5 * up, pan, turn: any(), wet: 0.12 })
    return
  }
  say("cajon", { at, db: db - 1, turn: any(), wet: 0.08 })
  say("kick", { at, db: db - 4 })
  say("solo", { at, db: db - 5, turn: any(), wet: 0.18 })
  say("tom", { at, db: db - 8, turn: 2, len: 0.12 })
}

function rung({ say, any, roll, tuned }: Hand, { at, db, accent }: Struck, { pan, up }: Grain, lead: boolean) {
  const note = 84 + tuned(lead ? accent * 2 : 5 + accent + Math.floor(up * 7 + roll() * 2))
  const fits = note > 111 ? note - 12 : note
  say("glass", {
    at,
    db: db - (lead ? 0.5 : 1),
    note: fits,
    pan: lead ? 0.1 : pan,
    turn: any(),
    wet: lead ? 0.25 : 0.35,
  })
  if (lead) say("pop", { at, db: db - 13, turn: 1, rate: 1.3 })
}

function speak(bus: Bus, hand: Hand, shot: Moment, beat: number, hit: Struck, grain: Grain) {
  const { say, any, near, roll, tuned } = hand
  const { at, db, accent } = hit
  const { pan, up } = grain
  const lead = grain.late === 0
  switch (shot.sound) {
    case "slice":
      sliced(hand, hit, grain, lead)
      return
    case "glass":
      rung(hand, hit, grain, lead)
      return
    case "hit":
      struck(hand, hit, grain, lead)
      return
    case "flutter":
      say(lead ? "card" : "flap", {
        at,
        db: db - (lead ? 4 : 5),
        rate: (0.9 + 0.5 * up) * near(2),
        pan,
        turn: any(),
        wet: 0.1,
      })
      return
    case "rise":
      say("pop", {
        at,
        db: db - (lead ? 5 : 7),
        rate: 2 ** ((accent * 2 + up * 7) / 12),
        pan,
        turn: lead ? 1 : 0,
        wet: 0.15,
      })
      return
    case "drop":
      if (lead) say("cajon", { at, db: db - 4, rate: 0.8, turn: any(), wet: 0.15 })
      else
        say(roll() < 0.5 ? "wood" : "nick", { at, db: db - 5, rate: 0.6 + 0.5 * roll(), pan, turn: any(), wet: 0.18 })
      return
    case "breath":
      if (lead) puff(bus, at, beat * Math.min(1.6, shot.every > 0 ? shot.every : 1.6), db - 3, roll() * 0.6 - 0.3)
      else say("flap", { at, db: db - 11, rate: 0.7 * near(2), pan, turn: any(), wet: 0.3, soft: 5000 })
      return
    default:
      if (shot.gesture === "still") return
      say("pop", {
        at,
        db: db - 11,
        rate: 2 ** ((tuned(accent + Math.round(up * 5)) % 24) / 12),
        pan,
        turn: 0,
        wet: 0.2,
      })
  }
}

function sign({ say, any, roll, tuned }: Hand, { gesture }: Moment, { at, db, accent }: Struck, lands: boolean) {
  const flick = (name: string, by: number, more: Partial<Voice> = {}) => {
    say(name, { at, db: db + by, turn: any(), pan: roll() * 0.8 - 0.4, wet: 0.12, ...more })
  }
  switch (gesture) {
    case "still":
      return
    case "flip":
      flick("card", -9)
      flick("swish", -15, { rate: 1.4 })
      return
    case "spin":
      flick("swish", -13, { rate: 0.85, pan: accent % 2 === 1 ? 0.6 : -0.6 })
      return
    case "wave":
      flick("shakeD", -12)
      return
    case "double":
      flick("pop", -9, { turn: 0, rate: 2 ** ((tuned(accent) % 24) / 12), pan: 0 })
      return
    case "burst":
      flick("pop", -8, { turn: 1 })
      flick("swish", -12, { rate: 1.2 })
      return
    case "gather":
      if (!lands) return
      flick("slap", -4, { pan: 0 })
      flick("clap", -7, { pan: 0, wet: 0.3 })
      return
    case "drop":
      if (lands) flick("slap", -5, { pan: 0, rate: 0.9 })
  }
}

function cutInto(
  { say, roll }: Hand,
  shot: Moment,
  index: number,
  at: number,
  beat: number,
  before: readonly number[],
) {
  const [side, wood] = [index % 2 === 1 ? 0.3 : -0.3, { turn: index, wet: 0.3 }]
  const ways: readonly (() => void)[] = [
    () => {
      say("swish", { at, db: isFast(shot) ? -7 : -11, turn: index, pan: side, wet: 0.2 })
    },
    () => {
      say("swish", { at, db: isFast(shot) ? -7 : -11, turn: index + 2, rate: 0.68, pan: -side, wet: 0.25 })
      say("wood", { at, db: -14, rate: 0.8, ...wood })
    },
    () => {
      say("snap", { at, db: -9, turn: index, pan: 0.15, wet: 0.5 })
    },
    () => {
      say("wood", { at, db: -9, ...wood })
      say("wood", { at: at + beat / 8, db: -16, rate: 1.2, pan: 0.4, ...wood })
    },
    () => {
      say("slap", { at, db: -8, turn: index, wet: 0.25 })
      say("shakeU", { at: at - beat / 8, db: -16, turn: index, pan: 0.4 })
    },
  ]
  const free = ways
    .map((_, way) => way)
    .filter((way) => !before.includes(way) && (!isFast(shot) || way < 2 || before.length > 1))
  const way = free[Math.floor(roll() * free.length)] ?? 0
  ways[way]!()
  return way
}

function wings({ say, roll, any }: Hand, { many, accents }: Moment, from: number, to: number, beat: number) {
  const pace = Math.min(26, 5 + many * 0.55) / beat
  for (let at = from + 0.05; at < to - 0.05; at += (0.35 + 1.3 * roll()) / pace) {
    const since = Math.min(9, ...accents.map((accent) => (at - from) / beat - accent).filter((past) => past >= 0))
    const swell = 0.3 + 0.7 * Math.exp(-since * 1.7)
    say(roll() < 0.12 ? "card" : "flap", {
      at,
      db: -9 + decibels(swell * (0.5 + 0.5 * roll())),
      rate: 0.75 + roll() * 0.8,
      pan: Math.sin((at - from) * 2.3) * 0.5 + (roll() - 0.5),
      turn: any(),
      wet: 0.12,
    })
  }
}

function comingHome({ say, roll, any, tuned }: Hand, { many, sound }: Moment, from: number, to: number) {
  const count = Math.min(44, 10 + many)
  const name = homing[sound] ?? "pop"
  for (let index = 1; index < count; index++) {
    const part = index / count
    const wide = (index % 2 === 1 ? 0.95 : -0.95) * (1 - part)
    say(name, {
      at: from + (to - from) * (1 - (1 - part) ** 2.1),
      db: -20 + 11 * part,
      pan: wide + (roll() - 0.5) * 0.1,
      wet: 0.2 * (1 - part) + 0.05,
      turn: any(),
      ...(name === "glass" ? { note: 91 + (tuned(Math.floor(part * 6)) % 24) } : { rate: 0.9 + 0.7 * part }),
    })
  }
}

function stairs({ say, roll, tuned }: Hand, from: number, to: number, beat: number) {
  const steps = Math.floor((to - from) / beat / 0.25)
  for (let step = 0; step < steps; step++)
    say("marimba", {
      at: from + step * 0.25 * beat,
      db: -20 + (13 * step) / steps,
      note: 60 + tuned(Math.round((step / steps) * 10)),
      pan: step % 2 === 1 ? 0.55 : -0.55,
      wet: 0.2,
      len: 0.2,
      turn: Math.floor(roll() * 8),
    })
}

const after = 0.004

function seenFrom({ late }: Heard, seconds: number): number {
  if (seconds < 0) return seconds
  const shown = (Math.ceil(seconds / (2 * late) - 0.5 - 1e-6) * 2 - 1) * late
  return Math.max(0, Math.max(seconds - late, shown) + after)
}

export async function playMoves(
  kit: Kit,
  film: Heard,
  { hushes }: Plan,
  bus: Bus,
  rest: Rest,
): Promise<readonly Felt[]> {
  const beat = secondsOf(film, 1)
  const key = ((film.key % 12) + 12) % 12
  const five = fives[film.music] ?? bright
  const tuned = (step: number) => five[step % 5]! + 12 * Math.floor(step / 5) + key
  const hushed = (at: number) => hushes.some(({ from, to }) => at >= from * beat - 0.002 && at < to * beat - 0.002)
  const say: Say = (name, voice) => {
    if (voice.at >= -0.001 && !hushed(voice.at)) play(kit, bus, name, voice)
  }
  const felt: Felt[] = []
  let ways: readonly number[] = []
  for (const [index, shot] of film.shots.entries()) {
    const roll = diceOf(`${shot.id}|${String(index)}|${shot.sound}|${shot.move}`)
    const any = () => Math.floor(roll() * 64)
    const near = (semitones: number) => 2 ** (((roll() * 2 - 1) * semitones) / 12)
    const hand = { say, roll, any, near, tuned }
    const start = shot.from * beat
    if (shot.strong) ways = [cutInto(hand, shot, index, start, beat, ways), ...ways].slice(0, 3)
    if (shot.cues !== undefined)
      felt.push(
        ...playCues(
          shot.cues,
          {
            ...hand,
            bus,
            timeOf: (at) => seenFrom(film, start + at * beat),
            stop: (shot.from + shot.beats) * beat,
            beat,
            key,
          },
          (sound, hit) => {
            speak(bus, hand, { ...shot, sound }, beat, hit, alone)
          },
        ),
      )
    for (const [accent, inside] of shot.accents.entries()) {
      const at = start + inside * beat
      const lands = inside === shot.landing
      const power = powerOf(shot, accent)
      if (shot.sound !== "none" || shot.gesture !== "still") felt.push({ at, power: Math.min(1, power) })
      for (const grain of crowdAt(shot, accent, roll))
        speak(bus, hand, shot, beat, { at: at + grain.late * beat, db: decibels(power * grain.loud), accent }, grain)
      sign(hand, shot, { at, db: decibels(power), accent }, lands)
      if (!lands) continue
      say("boom", { at, db: shot.sound === "drop" ? 1 : -0.5, wet: 0.25 })
      thump(bus, at, shot.sound === "drop" ? 1.5 : 0, key)
    }
    const { landing, gesture, sound } = shot
    const stop = (shot.from + (landing !== null && landing > 0.75 ? landing - 0.5 : shot.beats)) * beat
    if (sound === "rise") {
      riser(bus, start, stop, key)
      stairs(hand, start, stop, beat)
    }
    if (sound === "flutter") wings(hand, shot, start, stop, beat)
    if (gesture === "gather" && landing !== null && landing >= 1.5) comingHome(hand, shot, start, stop)
    if (gesture === "gather" && landing !== null && landing >= 2)
      say("swell", { at: stop, db: -11, len: 0.02, pan: 0.1, wet: 0.15 })
    if (gesture === "drop" && landing !== null && landing > 0.75) whistle(bus, start, stop)
    await rest()
  }
  if (film.shots.some(({ cues }) => cues === undefined)) cameraAir(bus, film)
  return felt
}
