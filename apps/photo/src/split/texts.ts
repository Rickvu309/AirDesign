import { type Choices, choicesIn, lettersOf } from "./agree.ts"
import { gapsIn, type Ink, inkIn } from "./ink.ts"
import { apart, type Bitmap, type Box, type Line } from "./kinds.ts"
import { levelled } from "./level.ts"
import { type Ground, stepIn, withoutStep } from "./step.ts"
import { lineBoxes, readLine, type TextRuns } from "./words.ts"

export type Text = Line & { readonly ink: Ink; readonly ground?: Ground | undefined }

const wide = 0.95
const narrow = 0.28
const largest = 2
const tracked = 0.4
const between = 0.15
const otherInk = 60
const surely = 0.75
const barely = 0.5
const severalLetters = 2
const markGap = 0.14
const markHigh = 0.26
const faintMark = 0.22
const mostMarks = 0.05
const mistaken = 1.6
const thin = 0.35
const washed = 40
const [letterGap, capital, solid, level] = [0.3, 0.55, 0.4, 0.07]
const lettered = /[\p{L}\p{N}]/u
const latin = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}\p{P}\p{Sc}\p{Sm}\s©®™°←→↑↓]+$/u

const wordy = /^[\p{L}\p{N}\p{P}\p{Sc}+]*[\p{L}\p{N}][\p{L}\p{N}\p{P}\p{Sc}+]+$|^[AI1-9&]$/u

type Part = { readonly from: number; readonly to: number }

function cutAt({ box }: Ink, gaps: readonly { readonly from: number; readonly to: number }[]): Part[] {
  const parts: Part[] = []
  let from = 0
  for (const gap of gaps) {
    parts.push({ from, to: gap.from })
    from = gap.to
  }
  parts.push({ from, to: box.w })
  return parts
}

function highIn({ mask, box }: Ink, { from, to }: Part): { readonly top: number; readonly bottom: number } {
  let [top, bottom] = [box.h, 0]
  for (let y = 0; y < box.h; y += 1)
    for (let x = from; x < to; x += 1)
      if (mask[y * box.w + x] === 1) {
        top = Math.min(top, y)
        bottom = Math.max(bottom, y + 1)
      }
  return { top, bottom }
}

function solidIn({ mask, box }: Ink, { from, to }: Part): ReturnType<typeof highIn> {
  const rows = Array.from({ length: box.h }, (_, y) =>
    mask.subarray(y * box.w + from, y * box.w + to).reduce((sum, each) => sum + each, 0),
  )
  const least = solid * Math.max(...rows)
  return { top: rows.findIndex((each) => each >= least), bottom: rows.findLastIndex((each) => each >= least) + 1 }
}

function doubtsIn(ink: Ink): Part[] {
  const { box } = ink
  const gaps = gapsIn(ink).filter(({ from, to }) => to - from > narrow * box.h)
  const small = (part: Part) => {
    const { top, bottom } = highIn(ink, part)
    return part.to - part.from > 0.7 * (bottom - top) && part.to - part.from < largest * box.h
  }
  const widest = (own: readonly Part[]) =>
    own.reduce<Part | null>((a, b) => (a === null || b.to - b.from > a.to - a.from ? b : a), null)
  const first = widest(gaps.filter(({ from }) => small({ from: 0, to: from })))
  const last = widest(gaps.filter(({ from, to }) => from >= (first?.to ?? 0) && small({ from: to, to: box.w })))
  return [
    ...(first === null ? [] : [{ from: 0, to: first.from }]),
    ...(last === null ? [] : [{ from: last.to, to: box.w }]),
  ]
}

const padded = ({ x, y, w, h }: Box): Box => {
  const by = Math.max(2, h * 0.18)
  return { x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by }
}

const around = ({ x, y, w, h }: Box, by: number): Box => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by })

async function trimmed(picture: Bitmap, ink: Ink, runs: TextRuns, choices: Choices): Promise<Box> {
  const { box } = ink
  const doubts = doubtsIn(ink)
  if (doubts.length === 0) return box
  let own: Part = { from: 0, to: box.w }
  const whole = await readLine(picture, padded(box), runs)
  const isKnown = choices(whole.text).length > 0
  for (const doubt of doubts) {
    const { top, bottom } = highIn(ink, doubt)
    const part = { x: box.x + doubt.from, y: box.y + top, w: doubt.to - doubt.from, h: bottom - top }
    const { text, sure } = await readLine(picture, padded(part), runs)
    const leads = doubt.from === 0
    const rest = highIn(ink, leads ? { from: doubt.to, to: box.w } : { from: 0, to: doubt.from })
    const fits = top >= rest.top - 1 && bottom <= rest.bottom + 1 && bottom - top > 0.6 * (rest.bottom - rest.top)
    if (sure > 0.85 && wordy.test(text) && (fits || text.length > 1)) continue
    const next = leads ? nextInk(ink, doubt.to) - doubt.to : doubt.from - lastInk(ink, doubt.from)
    const isPart = text !== "" && (leads ? whole.text.startsWith(text) : whole.text.endsWith(text))
    if (isKnown && (isPart || next < tracked * box.h)) continue
    const others = gapsIn(ink).flatMap(({ from, to }) => (from === doubt.to || to === doubt.from ? [] : [to - from]))
    const spaces = whole.text.split(" ").length - 1
    const inWords = others.toSorted((a, b) => b - a).slice(spaces)
    if (fits && inWords[0] !== undefined && next <= inWords[0] + 1) continue
    const isWordy = (leads ? /^\p{L}{3}/u : /\p{L}{3}[.!?:]?$/u).test(whole.text)
    if (isPart && isWordy && whole.sure > 0.9 && next < tracked * box.h) continue
    const without = leads ? { ...own, from: nextInk(ink, doubt.to) } : { ...own, to: lastInk(ink, doubt.from) }
    const left = await readLine(
      picture,
      padded({ ...box, x: box.x + without.from, w: without.to - without.from }),
      runs,
    )
    const lost = lettersOf(whole.text).length - lettersOf(left.text).length
    if (isKnown ? left.text !== whole.text : lost >= severalLetters) continue
    own = without
  }
  return { ...box, x: box.x + own.from, w: own.to - own.from }
}

function whole(picture: Bitmap, box: Box): Box {
  const ink = inkIn(picture, box)
  if (ink === null) return box
  const cut = ink.box.x <= Math.max(0, Math.floor(box.x))
  if (!cut) return box
  const reach = Math.min(box.x, ink.box.h * 1.3)
  const wider = inkIn(picture, { ...box, x: box.x - reach, w: box.w + reach })
  if (wider === null) return box
  const at = box.x - wider.box.x
  const gap = gapsIn(wider).findLast(({ to }) => to <= at + 1)
  const x = wider.box.x + (gap?.to ?? 0) - 1
  return { ...box, x, w: box.x + box.w - x }
}

function markedTo(picture: Bitmap, { box, behind, colour }: Ink, way: 1 | -1): number {
  const { rgb, width, height } = picture
  const seen = apart(colour, 0, behind, 0) * faintMark
  const isInk = (y: number) => {
    if (y < 0 || y >= height) return false
    for (let x = box.x; x < box.x + box.w; x += 1) if (apart(rgb, (y * width + x) * 3, behind, 0) > seen) return true
    return false
  }
  const edge = way === 1 ? box.y + box.h : box.y - 1
  let from = 0
  while (from < markGap * box.h && !isInk(edge + way * from)) from += 1
  let to = from
  while (to - from <= markHigh * box.h && isInk(edge + way * to)) to += 1
  return to === from || to - from > markHigh * box.h ? 0 : to
}

function withMarks(picture: Bitmap, ink: Ink): Ink {
  const { box } = ink
  if (!ink.even) return ink
  const [up, down] = [markedTo(picture, ink, -1), markedTo(picture, ink, 1)]
  if (up + down === 0) return ink
  const taller = inkIn(picture, { x: box.x - 1, y: box.y - up - 1, w: box.w + 2, h: box.h + up + down + 2 })
  if (taller?.even !== true) return ink
  let added = 0
  for (const [at, value] of taller.mask.entries()) {
    const y = taller.box.y + Math.floor(at / taller.box.w)
    if (y < box.y || y >= box.y + box.h) added += value
  }
  return added < mostMarks * box.w * box.h ? taller : ink
}

const nextInk = (ink: Ink, at: number) => gapsIn(ink).find(({ from }) => from === at)?.to ?? at
const lastInk = (ink: Ink, at: number) => gapsIn(ink).find(({ to }) => to === at)?.from ?? at

function evenly(picture: Bitmap, whole: Ink): Ink[] {
  if (whole.even) return [whole]
  const { box } = whole
  const words = cutAt(
    whole,
    gapsIn(whole).filter(({ from, to }) => to - from > between * box.h),
  )
  const parts: Ink[] = []
  for (const { from, to } of words) {
    const word = inkIn(picture, around({ ...box, x: box.x + from, w: to - from }, 2))
    if (word === null) continue
    const last = parts.at(-1)
    if (!word.even) return [whole]
    if (last === undefined || apart(last.behind, 0, word.behind, 0) > 4) {
      parts.push(word)
      continue
    }
    const { x } = last.box
    const both = inkIn(picture, around({ ...box, x, w: word.box.x + word.box.w - x }, 2))
    if (both?.even !== true) return [whole]
    parts[parts.length - 1] = both
  }
  return parts
}

function hued(picture: Bitmap, line: Ink): Ink[] {
  const { box } = line
  if (!line.even) return [line]
  const words = cutAt(
    line,
    gapsIn(line).filter(({ from, to }) => to - from > between * box.h),
  )
  const runs: { from: number; to: number; colour: Ink["colour"] }[] = []
  const isWashed = (own: Ink["colour"], full: Ink["colour"]) => {
    const [paper, all] = [line.behind, apart(full, 0, line.behind, 0)]
    const share = Math.min(1, apart(own, 0, paper, 0) / Math.max(1, all))
    const paler = paper.map((value, at) => value + share * (full[at]! - value))
    return apart(paler, 0, own, 0) < washed
  }
  const isLetterOf = (one: Part, rest: Part) => {
    if (one.to - one.from >= thin * box.h || rest.from - one.to > letterGap * box.h) return false
    const [letter, word] = [highIn(line, one), solidIn(line, rest)]
    const isOnLine = Math.abs(letter.bottom - word.bottom) < level * box.h
    return isOnLine && word.top - letter.top <= capital * (word.bottom - word.top)
  }
  for (const { from, to } of words) {
    const word = inkIn(picture, around({ ...box, x: box.x + from, w: to - from }, 2))
    if (word === null) continue
    const last = runs.at(-1)
    const small = to - from < box.h * 0.6
    if (last !== undefined && isLetterOf(last, { from, to }) && isWashed(last.colour, word.colour))
      Object.assign(last, { to, colour: word.colour })
    else if (last !== undefined && (small || apart(last.colour, 0, word.colour, 0) < otherInk)) last.to = to
    else runs.push({ from, to, colour: word.colour })
  }
  if (runs.length < 2 || runs.length > 6) return [line]
  return runs.flatMap(({ from, to }) => {
    const own = inkIn(picture, around({ ...box, x: box.x + from, w: to - from }, 2))
    return own === null ? [] : [own]
  })
}

const over = (own: Text, { box: { x, y, w, h }, ink, sure }: Text) => {
  if (own.ink.even && (own.sure >= sure || own.box.h < mistaken * h)) return false
  const [middle, line] = [x + w / 2 - own.box.x, y + h / 2 - own.box.y]
  return ink.even && middle > 0 && line > 0 && middle < own.box.w && line < own.box.h
}

export type Read = { readonly level: Bitmap; readonly texts: readonly Text[]; readonly leans: readonly number[] }

export async function textsIn(raw: Bitmap, runs: TextRuns, said: readonly string[] = []): Promise<Read> {
  const picture = { ...raw, rgb: Uint8Array.from(raw.rgb) }
  const texts: Text[] = []
  const choices = choicesIn(said)
  const boxes = await lineBoxes(raw, runs)
  const leans = boxes.flatMap(({ lean }) => (lean === undefined ? [] : [lean]))
  const grounds = boxes.map((box): Ground | undefined => {
    const step = stepIn(raw, box)
    if (step === null) return levelled(raw, picture, box, boxes) ?? undefined
    withoutStep(raw, picture, box, step)
    return step
  })
  for (const [at, box] of boxes.entries()) {
    const ground = grounds[at]
    const seen = inkIn(picture, whole(picture, box))
    if (seen === null) continue
    const ink = withMarks(picture, seen)
    const parts = cutAt(
      ink,
      gapsIn(ink).filter(({ from, to }) => to - from > wide * ink.box.h),
    )
    for (const { from, to } of parts) {
      const piece = inkIn(picture, around({ ...ink.box, x: ink.box.x + from, w: to - from }, 2))
      if (piece === null) continue
      const cut = inkIn(picture, around(await trimmed(picture, piece, runs, choices), 2))
      if (cut === null) continue
      for (const ink of evenly(picture, cut).flatMap((each) => hued(picture, each))) {
        const read = await readLine(picture, padded(ink.box), runs)
        if (!lettered.test(read.text) || !latin.test(read.text)) continue
        if (read.sure < (lettersOf(read.text).length < severalLetters ? surely : barely)) continue
        if (read.text.length === 1 && read.sure < 0.93) continue
        texts.push({ ...read, box: ink.box, ink, ground })
      }
    }
  }
  if (texts.length > 0 || said.length !== 1)
    return { level: picture, leans, texts: texts.filter((own) => !texts.some((each) => over(own, each))) }
  const ink = inkIn(picture, { x: 0, y: 0, w: picture.width, h: picture.height })
  return {
    level: picture,
    leans,
    texts: ink === null ? [] : [{ box: ink.box, ink, text: said[0]!, sure: 1, weakest: 1 }],
  }
}
