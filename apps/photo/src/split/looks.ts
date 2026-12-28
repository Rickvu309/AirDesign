import { around } from "./pieces.ts"
import { hasMarks, isVietnamese } from "./agree.ts"
import { holdsUp } from "./marked.ts"
import { heard } from "./heard.ts"
import { type Look, lookOf, shownIn, strayIn } from "./letters.ts"
import { gapsIn, inkIn } from "./ink.ts"
import { apart, type Bitmap, type Box, middleOf, type Rgb } from "./kinds.ts"
import type { Text } from "./texts.ts"
import { type Cut, inked } from "./faces.ts"
import {
  alike,
  closest,
  fewest,
  lineScore,
  matesOf,
  otherFamily,
  sameColour,
  strict,
  vote,
  type Line,
} from "./choose.ts"

const voters = 6
const heads = 2
const tellingLength = 20
const poor = 0.42
const worst = 0.7
const strangers = 6
const mostWords = 16
const mustGain = 0.75
const large = 18
const worstLarge = 0.42
const ownCut = 0.09
const mostStray = 0.012

export type Laid = Text & { readonly look: Look | null; readonly unsure?: boolean; readonly given?: boolean }

function partsOf(picture: Bitmap, { ink, text }: Text): Text[] {
  const { box } = ink
  const words = text.split(" ")
  const gaps = gapsIn(ink)
    .toSorted((a, b) => b.to - b.from - (a.to - a.from))
    .slice(0, words.length - 1)
    .toSorted((a, b) => a.from - b.from)
  if (words.length < 2 || gaps.length < words.length - 1 || words.length > mostWords) return []
  const smallest = Math.min(...gaps.map(({ from, to }) => to - from))
  if (smallest < 0.12 * box.h) return []
  return words.flatMap((word, at): Text[] => {
    const from = gaps[at - 1]?.to ?? 0
    const own = inkIn(picture, {
      x: box.x + from - 1,
      y: box.y - 1,
      w: (gaps[at]?.from ?? box.w) - from + 2,
      h: box.h + 2,
    })
    return own === null ? [] : [{ text: word, sure: 1, weakest: 1, box: own.box, ink: own }]
  })
}

function joinedAgain(picture: Bitmap, parts: readonly Laid[]): Laid[] {
  const runs: Laid[] = []
  for (const part of parts) {
    const last = runs.at(-1)
    const same = last?.look?.cut === part.look?.cut
    if (last === undefined || !same) {
      runs.push(part)
      continue
    }
    const box = around(last.box, part.box)
    const ink = inkIn(picture, { x: box.x - 1, y: box.y - 1, w: box.w + 2, h: box.h + 2 })
    if (ink === null) runs.push(part)
    else runs[runs.length - 1] = { ...last, text: `${last.text} ${part.text}`, box: ink.box, ink }
  }
  return runs
}

export function looksOf(
  picture: Bitmap,
  read: readonly Text[],
  cuts: readonly Cut[],
  said: readonly string[] = [],
): Laid[] {
  const { sure, given, agreed, unsure } = heard(picture, read, cuts, said)
  const inVietnamese = isVietnamese([...said, ...read.map(({ text }) => text)])
  const laid = fitted(picture, sure, cuts, inVietnamese).map((own): Laid => {
    const agreedOn = given.has(own.text)
    const shown = own.look === null ? null : shownIn(picture, own.ink)
    const held =
      shown !== null &&
      strayIn(shown, own.look!) <= mostStray * (agreedOn ? 2 : 1) &&
      holdsUp(picture, own.ink, own.look!, {
        agreed: agreed.has(own.text),
        marked: inVietnamese || hasMarks(own.text),
      })
    return held ? { ...own, given: agreedOn || agreed.has(own.text) } : { ...own, look: null, unsure: true }
  })
  return [...laid, ...unsure.map((text) => ({ ...text, look: null, unsure: true }))]
}

function fitted(picture: Bitmap, read: readonly Text[], cuts: readonly Cut[], whole: boolean): Laid[] {
  const first = lookedAt(picture, read, cuts)
  const families = [...new Set(first.flatMap(({ look }) => (look === null ? [] : [look.cut.family])))]
  const known = cuts.filter(({ family }) => families.includes(family) || /Mono|Cousine/.test(family))
  let [again, changed] = [[] as Text[], false]
  for (const own of first) {
    const parts = own.ink.even && (own.look === null || own.look.wrong > poor) ? partsOf(picture, own) : []
    if (parts.length === 0) {
      again.push(own)
      continue
    }
    const lines = parts.flatMap((part, at): Line[] => {
      const shown = shownIn(picture, part.ink)
      return shown === null ? [] : [{ at, text: part.text, shown }]
    })
    if (lines.length < parts.length) {
      again.push(own)
      continue
    }
    const tries = known.map((cut) => lines.map((line) => lookOf(line.shown, cut, line.text, { quick: true })))
    const chosen = fewest(tries.map((each, at) => ({ family: known[at]!.family, scores: each.map(lineScore) })))
    const each = parts.map((part, at): Laid => {
      const [first, ...others] = chosen.map((cut) => tries[cut]![at] ?? null)
      const other = others.toSorted((a, b) => lineScore(a) - lineScore(b))[0] ?? null
      return { ...part, look: lineScore(other) + strict < lineScore(first ?? null) ? other : (first ?? null) }
    })
    const runs = joinedAgain(picture, each)
    const lost = each.filter(({ look }) => look === null || look.wrong > worst).length
    const score = each.reduce((sum, { look }) => sum + lineScore(look), 0) / each.length
    if (lost > (whole ? 0 : 1) || runs.length < 2 || score > mustGain * lineScore(own.look)) {
      again.push(own)
      continue
    }
    changed = true
    again = [...again, ...runs]
  }
  return changed ? lookedAt(picture, again, known) : first
}

function lookedAt(picture: Bitmap, texts: readonly (Text | Laid)[], cuts: readonly Cut[]): Laid[] {
  const kept = new Map(
    texts.flatMap((text, at) =>
      "look" in text && text.look !== null && text.text === text.look.text ? [[at, text.look] as const] : [],
    ),
  )
  const families = new Map<string, Cut[]>()
  for (const cut of cuts) families.set(cut.family, [...(families.get(cut.family) ?? []), cut])
  const lines = texts.flatMap(({ ink, text }, at): Line[] => {
    const shown = ink.even ? shownIn(picture, ink) : null
    return shown === null ? [] : [{ at, text, shown }]
  })
  const telling = [...lines].toSorted(
    (a, b) => Math.abs(a.text.length - tellingLength) - Math.abs(b.text.length - tellingLength),
  )
  const biggest = [...lines].filter(({ text }) => text.length > 3).toSorted((a, b) => b.shown.h - a.shown.h)
  const pool = new Set(
    kept.size > 0
      ? [...kept.values()].map(({ cut }) => cut.family)
      : [
          ...vote(telling.slice(0, voters), families).slice(0, 2),
          ...vote(biggest.slice(0, heads), families).slice(0, 1),
        ],
  )
  const looks = new Map<number, Look>()
  let tried = 0
  for (const line of telling) {
    let own =
      kept.get(line.at) ??
      closest(
        line,
        [...pool].flatMap((family) => families.get(family)!),
        [...pool][0],
      )
    if (!kept.has(line.at) && line.text.length > 3 && lineScore(own) > poor && tried < strangers) {
      tried += 1
      const [first] = vote([line], families)
      const other = first === undefined ? null : closest(line, families.get(first)!)
      if (other !== null && other.wrong < lineScore(own) * 0.75) {
        own = other
        pool.add(first!)
      }
    }
    if (own !== null) looks.set(line.at, own)
  }
  const byAt = new Map(lines.map((line) => [line.at, line]))
  const mates = matesOf(looks, texts)
  const sizes = new Map([...mates].map(([at, set]) => [at, middleOf(set.map((each) => looks.get(each)!.size))]))
  for (const group of alike(looks, sizes)) {
    const size = middleOf(group.map((at) => looks.get(at)!.size))
    const colour = [0, 1, 2].map((part) => middleOf(group.map((at) => looks.get(at)!.colour[part]!))) as unknown as Rgb
    const within = new Set(group.map((at) => looks.get(at)!.cut.family))
    const tries = [...within]
      .flatMap((family) => families.get(family)!)
      .map((cut) => ({
        cut,
        own: group.map((at) => lookOf(byAt.get(at)!.shown, cut, byAt.get(at)!.text, { sizes: [size] })),
      }))
    const chosen = fewest(tries.map(({ cut, own }) => ({ family: cut.family, scores: own.map(lineScore) })))
    const scoreOf = (choice: number, index: number) => lineScore(tries[choice]!.own[index] ?? null)
    const least = group.map((_, index) => Math.min(...chosen.map((choice) => scoreOf(choice, index))))
    const shared = new Map<readonly number[], number>()
    for (const at of group) {
      const set = mates.get(at)!
      if (shared.has(set)) continue
      const costs = chosen.map((choice) =>
        group.reduce(
          (sum, each, index) =>
            set.includes(each) ? sum + Math.min(scoreOf(choice, index), least[index]! + ownCut) : sum,
          0,
        ),
      )
      shared.set(set, chosen[costs.indexOf(Math.min(...costs))]!)
    }
    group.forEach((at, index) => {
      const before = looks.get(at)!
      const held = shared.get(mates.get(at)!)!
      const better = chosen.find((choice) => scoreOf(choice, index) === least[index]!)!
      const { cut, own } = tries[least[index]! + ownCut < scoreOf(held, index) ? better : held]!
      const line = byAt.get(at)!
      const same = own[index] ?? null
      const near = before.cut === cut ? strict : before.cut.family === cut.family ? ownCut : otherFamily
      const next = lineScore(same) < before.wrong + near ? same : lookOf(line.shown, cut, line.text)
      const look = next !== null && next.wrong < before.wrong + near ? next : before
      looks.set(at, apart(look.colour, 0, colour, 0) < sameColour / 2 ? { ...look, colour } : look)
    })
  }
  return texts.map((text, at) => {
    const own = looks.get(at)
    return { ...text, look: own === undefined || own.wrong > (own.size >= large ? worstLarge : worst) ? null : own }
  })
}

const wider = ({ x, y, w, h }: Box, by: number): Box => ({ x: x * by - 2, y: y * by - 2, w: w * by + 4, h: h * by + 4 })

export function sharper(full: Bitmap, laid: readonly Laid[], cuts: readonly Cut[], by: number): Laid[] {
  const known = new Set(laid.flatMap(({ look }) => (look === null ? [] : [look.cut.family])))
  const again = laid.flatMap((text, at): (Laid & { readonly at: number })[] => {
    if (text.look === null) return []
    const ink = inkIn(full, wider(text.box, by))
    const shown = ink?.even === true ? shownIn(full, ink) : null
    const look = shown === null ? null : lookOf(shown, text.look.cut, text.text)
    return look === null ? [] : [{ ...text, box: ink!.box, ink: ink!, look, at }]
  })
  const looks = new Map(
    lookedAt(
      full,
      again,
      cuts.filter(({ family }) => known.has(family)),
    ).map(({ look }, index) => [again[index]!.at, look]),
  )
  return laid.map((text, at) => {
    const look = looks.get(at) ?? null
    if (look === null) return text
    const { size, tracking, x, y } = look
    return { ...text, look: { ...look, size: size / by, tracking: tracking / by, x: x / by, y: y / by } }
  })
}

export function write(on: Bitmap, text: string, { cut, size, tracking, x, y, colour }: Look) {
  const shaped = cut.shape(text)!
  const [left, top] = [Math.floor(x + shaped.left * size) - 1, Math.floor(y - shaped.top * size) - 1]
  const w = Math.ceil((shaped.right - shaped.left) * size + Math.max(0, tracking * shaped.glyphs)) + 3
  const h = Math.ceil((shaped.top - shaped.bottom) * size) + 3
  const cover = new Float32Array(w * h)
  inked(shaped, { size, tracking, x: x - left, y: y - top }, w, h, cover)
  for (let row = Math.max(0, -top); row < Math.min(h, on.height - top); row += 1)
    for (let column = Math.max(0, -left); column < Math.min(w, on.width - left); column += 1) {
      const at = ((top + row) * on.width + left + column) * 3
      const own = cover[row * w + column]!
      for (let part = 0; part < 3; part += 1)
        on.rgb[at + part] = Math.round(on.rgb[at + part]! * (1 - own) + colour[part]! * own)
    }
}
