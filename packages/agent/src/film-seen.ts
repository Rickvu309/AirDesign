import type { ShotMoment, StandingBox } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { quote, say, type Said } from "@airdesign/taste"

type Shot = doom.FilmShot
const codes = ["seen-covered", "seen-cropped", "seen-cut", "seen-nothing", "seen-small", "seen-calm"] as const
type SeenCode = (typeof codes)[number]
export type SeenProblem = { readonly code: SeenCode; readonly node: doom.NodeId; readonly note: Said }

const least = { whole: 0.97, clear: 0.6, inside: 0.9, fits: 0.95, there: 0.003, tall: 0.35, letter: 0.03 } as const
const stillest = 0.002
const longest = { empty: 1, calm: 2 } as const
const leaves: ReadonlySet<string> = new Set(["out", "back"])
const quiet: ReadonlySet<string> = new Set(["still", "float", "drop", "gather", "assemble"])
const turned = 10
const lettersIn = 1

const overlap = (one: number, wide: number, other: number, broad: number) =>
  Math.max(0, Math.min(one + wide, other + broad) - Math.max(one, other))

function shareOf([x, y, w, h]: StandingBox, [left, top, wide, high]: StandingBox): number {
  return w * h <= 0 ? 0 : (overlap(x, w, left, wide) * overlap(y, h, top, high)) / (w * h)
}

const picture: StandingBox = [0, 0, 1, 1]
const boxOf = ([, ...box]: ShotMoment["letters"][number]): StandingBox => box

function runsOf(moments: readonly ShotMoment[], holds: (at: number) => boolean, since = 0): readonly [number, number] {
  let [from, to] = [0, 0]
  let start: number | undefined
  for (const [at, { beat }] of moments.entries()) {
    if (!holds(at)) start = undefined
    else {
      start ??= moments[Math.max(0, at - since)]!.beat
      if (beat - start > to - from) [from, to] = [start, beat]
    }
  }
  return [from, to]
}

function shift(one: StandingBox | null | undefined, other: StandingBox | null | undefined): number {
  if (one == null || other == null) return one == other ? 0 : Infinity
  return Math.max(...one.map((value, at) => Math.abs(value - other[at]!)))
}

function movedBetween(one: ShotMoment, other: ShotMoment): number {
  if (one.letters.length !== other.letters.length) return Infinity
  return Math.max(
    0,
    ...one.things.map((box, at) => shift(box, other.things[at])),
    ...one.letters.map((letter, at) => shift(boxOf(letter), boxOf(other.letters[at]!))),
  )
}

function linedFrom(letters: ShotMoment["letters"], { line = "" }: Shot["word"]): number {
  let left = line.replace(/\s/g, "").length
  let from = letters.length
  while (left > 0 && from > 0) left -= letters[(from -= 1)]![0].length
  return from
}

function lettersSeen({ word }: Shot, moments: readonly ShotMoment[], alone: boolean): readonly [SeenCode, Said][] {
  const spelled = Math.max(0, ...moments.map(({ letters }) => letters.length))
  const full = moments.filter(({ letters }) => letters.length === spelled)
  const last = full.at(-1)
  if (last === undefined || spelled === 0) return []
  const lined = linedFrom(last.letters, word)
  const clear = ({ things: [thing], letters }: ShotMoment, at: number) =>
    !alone || word.place !== "behind" || at >= lined || thing == null ? 1 : 1 - shareOf(boxOf(letters[at]!), thing)
  const whole = ({ letters }: ShotMoment, at: number) => shareOf(boxOf(letters[at]!), picture) >= least.whole
  const fitted = full.some((moment) => moment.letters.every((_, at) => whole(moment, at)))
  const each = last.letters.map(([text], at) => ({
    text,
    covered:
      full.every((moment) => clear(moment, at) < least.clear) || (whole(last, at) && clear(last, at) < least.clear),
    cropped: fitted ? !whole(last, at) : !full.some((moment) => whole(moment, at)),
  }))
  const covered = each.filter((letter) => letter.covered)
  const cropped = each.filter((letter) => letter.cropped && !letter.covered)
  const named = (letters: typeof each) => quote(letters.map(({ text }) => text).join(" "))
  const tallest = Math.max(...full.flatMap(({ letters }) => letters.map(([, , , , h]) => h)))
  const found: [SeenCode, Said][] = []
  if (covered.length > 0)
    found.push([
      "seen-covered",
      say`The product stands in front of the letters ${named(covered)}. Keep them clear of it, unless they can be read through it.`,
    ])
  if (cropped.length > 0)
    found.push(["seen-cropped", say`The letters ${named(cropped)} are cut off by the edge of the picture.`])
  if (tallest < least.letter)
    found.push(["seen-small", say`The words are ${Math.round(tallest * 1_000) / 10}% of the picture's height.`])
  return found
}

function thingSeen({ actors, word }: Shot, moments: readonly ShotMoment[]): readonly [SeenCode, Said][] {
  const [lead] = actors
  const boxes = moments.flatMap(({ things: [box] }) => (box == null ? [] : [box]))
  const last = moments.at(-1)?.things[0]
  if (lead === undefined || last == null) return []
  const inside = shareOf(last, picture)
  const [, , w, h] = last
  const found: [SeenCode, Said][] = []
  const meant = inside > least.there && !boxes.some((box) => shareOf(box, picture) >= least.whole)
  if (!leaves.has(lead.move.how) && !meant && inside < least.inside && w < least.fits && h < least.fits)
    found.push(["seen-cut", say`The last frame shows ${Math.round(inside * 100)}% of the product.`])
  const most = Math.max(...boxes.map(([, , wide, high]) => Math.max(wide, high)))
  if (most < least.tall && word.text.trim() === "")
    found.push(["seen-small", say`The product never fills more than ${Math.round(most * 100)}% of the picture.`])
  return found
}

export function seenProblems(node: doom.NodeId, shot: Shot, measured: readonly ShotMoment[]): readonly SeenProblem[] {
  const moments = measured.filter(({ things }) => things.length === shot.actors.length)
  if (moments.length === 0 || shot.set !== undefined) return []
  const [lead] = shot.actors
  const alone = shot.actors.length === 1 && lead?.clone.how === "one"
  const found: [SeenCode, Said][] = [...lettersSeen(shot, moments, alone), ...(alone ? thingSeen(shot, moments) : [])]
  const there = ({ things, letters }: ShotMoment) =>
    [...things, ...letters.map(boxOf)].some((box) => box !== null && shareOf(picture, box) >= least.there)
  const [gone, back] = runsOf(moments, (at) => !there(moments[at]!))
  if (back - gone >= longest.empty)
    found.push(["seen-nothing", say`The picture is empty from beat ${gone} to ${back}.`])
  const arriving = shot.word.arrive !== "whole" && moments.some(({ letters }) => letters.length > 0)
  const holds = (at: number) =>
    there(moments[at]!) &&
    at > 0 &&
    (!arriving || moments[at]!.beat > lettersIn) &&
    movedBetween(moments[at - 1]!, moments[at]!) < stillest &&
    shot.actors.every(({ move }) => quiet.has(move.how)) &&
    Math.abs(shot.light.sweep ?? 0) < turned
  const [from, to] = runsOf(moments, holds, 1)
  if (to - from > longest.calm) found.push(["seen-calm", say`Nothing moves from beat ${from} to ${to}.`])
  return found.map(([code, note]) => ({ code, node, note }))
}
