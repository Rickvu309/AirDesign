import { climbAt, eighths, keyBelow, lastStep, type Page, penOf, pick, sixteenths, type Track } from "./pen.js"
import type { Bar } from "./plan.js"

const roots = [36, 36, 32, 29]
const figure = [
  [0, 72, 3],
  [3, 67, 3],
  [6, 75, 3],
  [9, 74, 3],
  [12, 67, 4],
] as const
const pads = [
  [63, 70],
  [63, 67],
  [63, 72],
  [65, 72],
]
const hats = [-15, -24, -18, -22]
const room = { seconds: 2.9, dark: 0.3, size: 1.5, level: 1 }

const upTo = (note: number, least: number) => (note < least ? note + 12 : note)

function ending(page: Page, key: number, beats: number) {
  page.kick("thud", [0], 1, 0.5)
  page.drum("frame", [0], -7, { tight: true, wet: 0.5 })
  page.bass(0, 36 + key, beats, -5, 1)
  for (const [index, note] of [48, 55, 63, 67, 74].entries())
    page.tone("piano", 0, note + key, -4 - index * 0.8, {
      ms: index * 9,
      pan: (index - 2) * 0.2,
      wet: 0.5,
      tight: true,
    })
  page.tone("vibes", 0, 63 + key, -11, { pan: -0.5, wet: 0.6, tight: true })
  page.tone("vibes", 0, 70 + key, -11, { pan: 0.5, wet: 0.6, tight: true })
}

function build(page: Page, bar: Bar, low: number, key: number) {
  for (const step of sixteenths) {
    const climb = climbAt(bar, step)
    page.drum("hat", [step], -19 + climb * 9, { pan: step % 2 === 1 ? 0.5 : -0.5, wet: 0.1 })
    if (step % 2 === 0)
      page.tone("cello", step, upTo(low, 36), -13 + climb * 7, { len: 0.3, soft: 700 + climb * 5000, wet: 0.2 })
    if (step % 3 === 0)
      page.tone("piano", step, 67 + key, -10 + climb * 4, { len: 0.7, wet: 0.4, soft: 1500 + climb * 5000 })
    if (climb > 0.5) page.drum("frame", [step], -15 + climb * 7, { wet: 0.2 })
  }
  page.tone("sub", 0, low, -6, { len: bar.beats, tight: true })
}

function floorOf(page: Page, low: number) {
  page.tone("sub", 0, low, -3, { len: 2.2, tight: true })
  page.tone("sub", 10, low, -4.5, { len: 1.1, tight: true })
  page.tone("bass", 0, low, -5.5, { len: 1.5, soft: 2400 })
  page.tone("bass", 10, low, -7.5, { len: 0.8, soft: 2400 })
  page.tone("piano", 0, low + 12, -8, { len: 2.4, pan: -0.1, wet: 0.35 })
  page.drum("snap", [8], -4, { wet: 0.8, tight: true })
  page.drum("wood", [8], -14, { wet: 0.8, tight: true, soft: 3000 })
}

function groove(page: Page, bar: Bar, low: number, key: number) {
  const { energy, chord } = bar
  const heard = energy >= 0.12 ? figure.length : chord % 2 === 0 ? 2 : 3
  for (const [index, [step, note, steps]] of figure.slice(0, heard).entries()) {
    const odd = index % 2 === 1
    const len = steps * 0.25
    page.tone("piano", step, note + key, odd ? -6.5 : -5, { len: len * 1.02, pan: odd ? 0.18 : -0.18, wet: 0.42 })
    if (energy > 0.5) page.tone("kalimba", step, note + key, -12, { len, pan: odd ? -0.5 : 0.5, wet: 0.45 })
  }
  page.drum("wood", energy > 0.3 ? [4, 12] : [0, 4, 8, 12], -21, { pan: 0.3, wet: 0.3, soft: 5000 })
  if (energy > 0.12) floorOf(page, low)
  if (energy > 0.26) {
    page.kick("thud", [0, 10], -1, 0.45)
    for (const step of energy > 0.45 ? sixteenths : eighths)
      page.drum("hat", [step], pick(hats, step) + energy * 2, { pan: step % 4 === 2 ? -0.35 : 0.35, wet: 0.08 })
  }
  if (energy > 0.3 && bar.phase === 0)
    for (const [index, note] of pick(pads, chord).entries())
      page.tone("bow", 0, note + key, -14, {
        pan: index === 1 ? 0.6 : -0.6,
        wet: 0.5,
        len: Math.min(bar.beats, 4.2),
        tight: true,
      })
  if (energy > 0.6) {
    page.drum("frame", [3, 14, 15], -13, { wet: 0.25, pan: -0.15 })
    page.drum("open", [14], -19, { pan: 0.4, wet: 0.15 })
    page.drum("clap", [8], -8, { wet: 0.6, tight: true })
  }
  if (energy > 0.75)
    for (const step of eighths)
      page.tone("cello", step, upTo(low, 36), step % 4 === 0 ? -14 : -16, { len: 0.32, soft: 1400, wet: 0.2, pan: 0.1 })
  if (bar.fresh && bar.at > 0 && energy > 0.5)
    page.tone("vibes", 0, 79 + key, -14, { wet: 0.9, pan: -0.3, tight: true })
  const end = lastStep(bar)
  if (bar.turn && energy > 0.4) page.drum("tom", [end - 1.5, end - 1, end - 0.5], -15, { wet: 0.3, turn: 2 })
}

export const midnight: Track = (film, plan) => {
  const pen = penOf(film, plan, { swing: 0, loose: 7, room })
  const key = keyBelow(film.key, 5)
  for (const [index, bar] of plan.bars.entries()) {
    const page = pen.open(bar, index)
    const low = upTo(pick(roots, bar.chord) + key, 29)
    if (bar.kind === "final") ending(page, key, bar.beats)
    else if (bar.kind === "build") build(page, bar, low, key)
    else groove(page, bar, low, key)
  }
  return pen.part()
}
