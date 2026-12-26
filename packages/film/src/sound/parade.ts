import { climbAt, eighths, keyBelow, lastStep, type Page, penOf, pick, sixteenths, type Track } from "./pen.js"
import type { Bar } from "./plan.js"

const roots = [36, 34, 29, 31]
const chords = [
  [55, 60, 64],
  [58, 62, 65],
  [57, 60, 65],
  [55, 59, 62],
]
const tunes = [
  [
    [0, 67],
    [3, 67],
    [6, 72],
    [12, 74],
  ],
  [
    [0, 77],
    [3, 74],
    [6, 77],
    [12, 74],
    [14, 70],
  ],
  [
    [0, 72],
    [3, 72],
    [6, 69],
    [10, 72],
    [12, 77],
  ],
  [
    [0, 74],
    [3, 74],
    [6, 71],
    [10, 74],
    [12, 79],
  ],
] as const
const march = [
  [2, -14],
  [6, -13],
  [7, -17],
  [10, -14],
  [13, -18],
  [14, -13],
  [15, -15],
] as const
const strides = [0, 0, 7, 0, 12, 0, 7, 7]
const weave = [2, 1, 0, 1]
const room = { seconds: 1.8, dark: 0.42, size: 1.25, level: 1 }

type Harmony = { readonly low: number; readonly chord: readonly number[]; readonly skin: number; readonly key: number }

function ending(page: Page, key: number, beats: number) {
  page.kick("big", [0], 1, 0.35)
  page.drum("boom", [0], -3, { tight: true, wet: 0.2 })
  page.drum("crash", [0], -9, { turn: 0, tight: true, pan: 0.15 })
  page.tone("timp", 0, 48 + key, -5, { tight: true, wet: 0.3 })
  page.bass(0, 36 + key, beats, -7, 1)
  page.tone("tuba", 0, 36 + key, -6, { tight: true, wet: 0.3 })
  page.tone("trombone", 0, 48 + key, -6, { tight: true, wet: 0.3 })
  for (const [index, note] of [55, 60, 64].entries())
    page.tone("low", 0, note + key, -6, { pan: (index - 1) * 0.5, wet: 0.35, tight: true })
  for (const [index, note] of [67, 72, 76].entries())
    page.tone("high", 0, note + key, -8, { pan: (1 - index) * 0.35, wet: 0.35, tight: true })
  for (const [index, note] of [60, 67, 72, 76].entries())
    page.tone(index === 0 ? "horn" : "trumpet", 0, note + key, -8, { pan: (index - 1.5) * 0.3, wet: 0.3, tight: true })
  page.wide("clap", 0, -7, 0.7, { tight: true, wet: 0.3 })
}

function build(page: Page, bar: Bar, { low, chord, skin }: Harmony) {
  for (let step = 0; step < 16; step += 0.5) {
    const climb = climbAt(bar, step)
    const whole = step % 1 === 0
    if (whole || climb > 0.5)
      page.drum("march", [step], -21 + climb * 13 - (step % 2 === 0 ? 0 : 3), { pan: 0.1, wet: 0.12 })
    if (!whole) continue
    const high = pick(chord, step) + (climb > 0.6 ? 24 : 12)
    page.tone("violin", step, high, -14 + climb * 7, { pan: step % 2 === 1 ? -0.5 : -0.25, wet: 0.2 })
    if (step % 2 === 0) {
      page.tone("cello", step, low + 12, -10 + climb * 4, { pan: 0.35 })
      page.tone("tuba", step, low, -13 + climb * 5, { len: 0.4 })
    }
    if (step % 4 === 0) page.tone("timp", step, skin, -14 + climb * 9, { wet: 0.2 })
  }
}

function brass(page: Page, energy: number, { low, chord }: Harmony) {
  if (energy > 0.36)
    for (const step of [0, 3, 6, 10]) {
      page.tone("tuba", step, low < 31 ? low + 12 : low, -7, { wet: 0.15, len: 0.6 })
      page.tone("trombone", step, low < 29 ? low + 24 : low + 12, -8, { wet: 0.18, pan: 0.2, len: 0.5 })
    }
  if (energy > 0.5)
    for (const step of [0, 3, 6])
      for (const [index, note] of chord.entries())
        page.tone("horn", step, note, -12, { pan: -0.55 + index * 0.15, wet: 0.25 })
}

function groove(page: Page, bar: Bar, harmony: Harmony) {
  const { energy } = bar
  const { low, chord, skin, key } = harmony
  page.kick("big", [0, 3, 8, 11], -1.5, 0.3)
  page.drum("kick", [0, 8], -7, { tight: true })
  page.drum("cajon", [0, 3, 8, 11], -11)
  for (const step of [4, 12]) {
    page.wide("clap", step, -4, 0.75, { tight: true, wet: 0.22 })
    if (energy > 0.4) page.drum("snare", [step], -6, { tight: true, wet: 0.15 })
  }
  if (energy < 0.12) {
    page.tone("timp", 0, skin, -9, { wet: 0.3 })
    return
  }
  for (const [index, step] of eighths.entries())
    page.tone("cello", step, low + 12 + strides[index]!, step % 8 === 0 ? -8 : -10, { pan: 0.35, wet: 0.15 })
  page.tone("sub", 0, low, -5, { len: 0.6, tight: true })
  page.tone("sub", 8, low, -6, { len: 0.6, tight: true })
  if (energy > 0.28)
    for (const [step, loud] of march) page.drum("march", [step], loud + energy * 2, { pan: -0.12, wet: 0.12 })
  brass(page, energy, harmony)
  if (energy > 0.58)
    for (const step of sixteenths)
      page.tone("violin", step, chord[pick(weave, step)]! + 12, step % 4 === 0 ? -14 : -17, { pan: -0.4, wet: 0.2 })
  if (energy > 0.64)
    for (const [step, note] of pick(tunes, bar.chord))
      page.tone("trumpet", step, note + key, -5.5, { pan: 0.18, wet: 0.24, tight: step === 0 })
  if (energy > 0.75) {
    page.tone("timp", 0, skin, -8, { wet: 0.2 })
    page.tone("timp", 10, skin, -11, { wet: 0.2 })
  }
}

export const parade: Track = (film, plan) => {
  const pen = penOf(film, plan, { swing: 0, loose: 11, room })
  const key = keyBelow(film.key, 3)
  for (const [index, bar] of plan.bars.entries()) {
    const page = pen.open(bar, index)
    const { energy, kind } = bar
    if (kind === "final") {
      ending(page, key, bar.beats)
      break
    }
    const root = pick(roots, bar.chord) + key
    const low = root < 27 ? root + 12 : root
    const chord = pick(chords, bar.chord).map((note) => note + key)
    const harmony = { low, chord, key, skin: low + 12 * Math.ceil((45 - low) / 12) }
    if (kind === "build") {
      build(page, bar, harmony)
      continue
    }
    groove(page, bar, harmony)
    if (energy < 0.3) continue
    if (bar.fresh && bar.at > 0) page.drum("crash", [0], -13, { turn: index % 2, tight: true, pan: -0.2, wet: 0.1 })
    if (bar.turn)
      for (const by of [0, 1, 2, 3])
        page.drum("tom", [lastStep(bar) - 4 + by], -9, { turn: by, pan: 0.45 - by * 0.3, wet: 0.15 })
  }
  return pen.part()
}
