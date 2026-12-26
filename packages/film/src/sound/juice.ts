import { climbAt, eighths, keyBelow, lastStep, type Page, penOf, pick, sixteenths, type Track } from "./pen.js"
import type { Bar } from "./plan.js"

const roots = [36, 29, 33, 31]
const chords = [
  [64, 67, 72],
  [65, 69, 72],
  [64, 69, 72],
  [62, 67, 71],
]
const hookSteps = [0, 2, 3, 6, 10, 12]
const hooks = [
  [79, 76, 79, 84, 81, 79],
  [81, 77, 81, 84, 86, 84],
  [84, 81, 84, 88, 86, 84],
  [83, 79, 83, 86, 83, 79],
]
const walk = [
  [0, 0],
  [3, 12],
  [6, 7],
  [8, 9],
  [10, 12],
  [14, 7],
] as const
const answers = [
  [0, 1],
  [3, 0],
  [4, 2],
  [7, 1],
  [8, 0],
  [11, 2],
  [13, 1],
  [14, 0],
  [15, 2],
] as const
const fill = [
  [4, "quinto", 0.4],
  [3, "quinto", 0.2],
  [2, "conga", -0.1],
  [1, "conga", -0.35],
] as const
const room = { seconds: 0.9, dark: 0.5, size: 0.7, level: 0.9 }

function ending(page: Page, key: number, beats: number) {
  page.kick("kick", [0], 0, 0.5)
  page.drum("cajon", [0], -5, { tight: true })
  page.wide("clap", 0, -5, 0.6, { tight: true, wet: 0.35 })
  page.bass(0, 36 + key, beats, -3, -3)
  for (const [index, note] of [48, 55, 64, 67, 74, 79, 84].entries())
    page.tone("marimba", 0, note + key, -5 - index * 0.6, {
      ms: index * 13,
      pan: (index - 3) * 0.13,
      wet: 0.35,
      tight: true,
    })
  for (const [index, note] of [60, 67, 76].entries())
    page.tone("vibes", 0, note + key, -9, { pan: (index - 1) * 0.35, wet: 0.4, tight: true })
  for (const [index, note] of [55, 64, 72].entries())
    page.tone("pizz", 0, note + key, -8, { pan: (1 - index) * 0.4, wet: 0.35, tight: true })
  page.drum("tri", [0], -17, { turn: 2, pan: 0.3, wet: 0.4, tight: true })
}

function build(page: Page, bar: Bar, root: number, chord: readonly number[]) {
  const run = [...chord, ...chord.map((note) => note + 12)]
  for (const step of sixteenths) {
    const climb = climbAt(bar, step)
    const odd = step % 2 === 1
    if (climb < 0.5 && odd) continue
    const touch = { pan: odd ? 0.35 : -0.35, soft: 1500 + climb * 9000, wet: 0.15 }
    page.tone("marimba", step, pick(run, step + Math.floor(climb * 3)), -9 + climb * 5, touch)
    if (climb > 0.25) page.tone("pizz", step, pick(run, step * 2), -14 + climb * 6, { pan: odd ? -0.5 : 0.5 })
    const beaten = step % 4 === 0
    page.drum(beaten ? "clap" : "solo", [step], -17 + climb * 9 - (beaten ? 0 : 3), {
      pan: odd ? 0.45 : -0.45,
      wet: 0.1,
    })
    if (climb > 0.5) page.drum("quinto", [step], -14 + climb * 5, { pan: 0.2 })
  }
  for (const step of eighths) page.bass(step, root, 0.35, -8, -3)
}

function opening(page: Page, chord: readonly number[], sings: boolean) {
  page.drum("snap", [4, 12], -9, { pan: -0.2, wet: 0.4 })
  page.drum("shakeU", [2, 6, 10, 14], -21, { pan: 0.4 })
  if (!sings) return
  page.tone("marimba", 0, chord[0]! - 12, -9, { pan: -0.25, wet: 0.2 })
  page.tone("marimba", 6, chord[2]! - 12, -9, { pan: -0.25, wet: 0.2 })
}

function beatOf(page: Page, energy: number) {
  page.kick("kick", energy > 0.8 ? [0, 4, 8, 12] : [0, 7, 10], -1, 0.42)
  page.drum("cajon", [0, 10], -11, { tight: true })
  for (const step of [4, 12]) {
    page.wide("clap", step, -5, 0.55, { tight: true, wet: 0.16 })
    page.drum("solo", [step], -8, { tight: true, pan: 0.05, wet: 0.12 })
  }
  page.drum("wood", [3, 6, 11], -13, { pan: -0.45, wet: 0.12 })
  if (energy > 0.6) page.drum("solo", [15], -18, { pan: -0.3 })
  if (energy < 0.5) return
  page.drum("conga", [2, 10, 11], -12, { pan: -0.3 })
  page.drum("quinto", [6, 14], -13, { pan: 0.3 })
}

function groove(page: Page, bar: Bar, root: number, chord: readonly number[], hook: readonly number[]) {
  const { energy } = bar
  const busy = Math.min(1, Math.log2(1 + bar.shot.many) / 6)
  for (const [step, up] of walk) {
    if (energy < 0.33 && (step === 8 || step === 10)) continue
    const note = bar.chord === 3 && step === 14 ? 4 : bar.chord === 2 && step === 8 ? 10 : up
    page.bass(step, root + note, step === 0 || step === 10 ? 0.62 : 0.42, step === 0 ? -2 : -4, -3)
  }
  if (energy < 0.4) page.drum("snap", [4, 12], -7, { pan: -0.15, wet: 0.35 })
  for (const step of energy > 0.55 ? sixteenths : eighths) {
    const loud = step % 4 === 2 ? -13 : step % 4 === 0 ? -17 : -21
    page.drum(step % 2 === 1 ? "shakeU" : "shakeD", [step], loud + energy * 2, { pan: 0.38 })
  }
  if (energy >= 0.32) beatOf(page, energy)
  if (energy >= 0.42)
    for (const [step, voice] of answers)
      page.tone("marimba", step, chord[voice]!, -11 + energy * 2, { pan: -0.4, soft: 4200, wet: 0.12 })
  if (energy >= 0.68) {
    for (const [index, step] of hookSteps.entries())
      page.tone("pizz", step, hook[index]! - 12, -8, { pan: 0.45, wet: 0.15 })
    page.drum("tamb", [2, 6, 10, 14], -17, { pan: -0.55 })
    for (const [index, note] of chord.entries()) {
      page.tone("vibes", 0, note, -15, { pan: (index - 1) * 0.6, wet: 0.3, len: 1.4 })
      page.tone("vibes", 6, note, -17, { pan: (index - 1) * 0.6, wet: 0.3, len: 2.2 })
    }
  }
  if (energy >= 0.42 && busy > 0.55)
    for (const step of sixteenths.filter((each) => !hookSteps.includes(each)))
      page.tone("pizz", step, pick(chord, step * 2 + 1) + 12, -20 + busy * 5, {
        pan: step % 4 < 2 ? -0.7 : 0.7,
        wet: 0.2,
      })
}

function turnOver(page: Page, bar: Bar) {
  const end = lastStep(bar)
  for (const [back, name, pan] of fill) if (page.roll() > 0.25) page.drum(name, [end - back], -11, { pan })
  if (bar.energy > 0.6) page.drum("solo", [end - 2, end - 1], -12, { pan: 0.3 })
}

export const juice: Track = (film, plan) => {
  const pen = penOf(film, plan, { swing: 0.13, loose: 9, room })
  const key = keyBelow(film.key, 5)
  for (const [index, bar] of plan.bars.entries()) {
    const page = pen.open(bar, index)
    const { energy, kind } = bar
    if (kind === "final") {
      ending(page, key, bar.beats)
      break
    }
    const low = pick(roots, bar.chord) + key
    const root = low < 28 ? low + 12 : low
    const chord = pick(chords, bar.chord).map((note) => note + key)
    if (kind === "build") {
      build(page, bar, root, chord)
      continue
    }
    const hook = pick(hooks, bar.chord).map((note) => note + key)
    const sings = energy < 0.2 || energy > 0.55 || bar.chord < 3
    if (sings)
      for (const [at, step] of hookSteps.entries()) {
        const light = step === 2 || step === 10
        page.tone("marimba", step, hook[at]!, light ? -6 : -3.5, {
          pan: 0.12,
          wet: 0.2,
          ...(light ? { soft: 6000 } : {}),
        })
      }
    if (energy < 0.2) {
      opening(page, chord, sings)
      continue
    }
    groove(page, bar, root, chord, hook)
    if (bar.fresh && energy > 0.7 && bar.at > 0)
      page.drum("crash", [0], -15, { turn: plan.lands.includes(bar.at) ? 0 : 1, tight: true, pan: 0.2 })
    if (bar.turn && energy >= 0.32) turnOver(page, bar)
  }
  return pen.part()
}
