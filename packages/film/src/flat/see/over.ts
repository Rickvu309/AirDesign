import { applyMatrix, channels, contrastRatio, type Hex } from "@airdesign/doom"
import type { Region } from "../brush.js"
import { around, cornersIn, type Matrix, overlap, zoomOf } from "../geometry.js"
import { textOf } from "../plan/plan.js"
import type { Spot } from "../stood.js"
import { bandsOf, inkOf, sizeOf } from "../worded.js"
import type { Places } from "./places.js"
import { holds, type Plate, platesIn } from "./plates.js"
import type { Staged } from "./staged.js"

export type Over = { readonly over: string; readonly under: string; readonly start: number; readonly end: number }

const lying = {
  step: 0.25,
  seconds: 0.4,
  share: 0.2,
  seen: 0.25,
  most: 3,
  sizes: 4,
  ghost: 1.5,
} as const
const grid = { across: 24, down: 3 } as const

const pointsIn = (matrix: Matrix, { x, y, w, h }: Region): readonly Spot[] =>
  Array.from({ length: grid.across * grid.down }, (_, at) =>
    applyMatrix(matrix, {
      x: x + (((at % grid.across) + 0.5) / grid.across) * w,
      y: y + ((Math.floor(at / grid.across) + 0.5) / grid.down) * h,
    }),
  )

export function oversIn(staged: Staged, places: Places, own: Places, bpm: number): readonly Over[] {
  const { standAt, beats, tall } = places
  const { ground } = staged.plan.shot
  const { all, isHidden, clipsOf, layered, platesAt } = platesIn(staged, places)
  const texts = all.flatMap((layer) => {
    const words = own.paths.has(layer.id) ? textOf(layer.path.at(-1)!).trim() : ""
    return words === "" ? [] : [{ ...layer, words }]
  })
  type Text = (typeof texts)[number]

  function isGhost(text: Text, ink: Hex | undefined, middle: Spot, plates: readonly Plate[]): boolean {
    const beneath = plates.findLast(({ at, quads }) => at < text.at && quads.every((quad) => holds(quad, middle)))
    const color = beneath === undefined ? ground?.kind === "solid" && ground.color : beneath.color
    return !!ink && !!color && contrastRatio(channels(ink), channels(color)) < lying.ghost
  }

  function shownAt(text: Text, beat: number) {
    if (isHidden(text, beat)) return []
    const { found, matrix } = standAt(text.id, beat)
    const bands = found.opacity < lying.seen ? [] : bandsOf(found.node)
    if (bands.length === 0) return []
    const lines = bands.map((band) => ({ band, quad: cornersIn(matrix, band) }))
    const area = around(lines.flatMap(({ quad }) => quad))
    if (overlap(area, { x: 0, y: 0, w: 1, h: tall }).w === 0) return []
    return [{ text, matrix, lines, area, letter: zoomOf(matrix) * sizeOf(found.node), ink: inkOf(found) }]
  }
  type Shown = ReturnType<typeof shownAt>[number]

  function lies(under: Shown, over: Shown, beat: number, plates: () => readonly Plate[]): boolean {
    if (under.text.words === over.text.words || overlap(under.area, over.area).w === 0) return false
    if (Math.max(under.letter, over.letter) > lying.sizes * Math.min(under.letter, over.letter)) return false
    const covering = plates()
    const middle = ({ area }: Shown) => ({ x: area.x + area.w / 2, y: area.y + area.h / 2 })
    if ([under, over].some((each) => isGhost(each.text, each.ink, middle(each), covering))) return false
    const above = covering.filter(({ at, id }) => at > under.text.at && !under.text.path.some((node) => node.id === id))
    const clips = [...clipsOf(under.text, beat), ...clipsOf(over.text, beat)]
    const seen = (point: Spot) =>
      point.x > 0 &&
      point.x < 1 &&
      point.y > 0 &&
      point.y < tall &&
      clips.every((quad) => holds(quad, point)) &&
      !above.some(({ quads }) => quads.every((quad) => holds(quad, point)))
    const sizeIn = ({ matrix }: Shown, { w, h }: Region) => zoomOf(matrix) ** 2 * w * h
    return under.lines.some((low) =>
      over.lines.some((high) => {
        const [small, large] =
          sizeIn(under, low.band) < sizeIn(over, high.band)
            ? [pointsIn(under.matrix, low.band), high.quad]
            : [pointsIn(over.matrix, high.band), low.quad]
        return small.filter((point) => holds(large, point) && seen(point)).length >= lying.share * small.length
      }),
    )
  }

  const open = new Map<string, Over>()
  const found: Over[] = []
  const long = ({ start, end }: Over) => ((end - start) * 60) / bpm
  for (let beat = lying.step / 2; beat < beats; beat += lying.step) {
    const shown = layered(texts, beat).flatMap((text) => shownAt(text, beat))
    const plates = () => platesAt(beat)
    const now = new Set<string>()
    for (const [at, under] of shown.entries())
      for (const over of shown.slice(at + 1)) {
        if (!lies(under, over, beat, plates)) continue
        const key = `${under.text.id} ${over.text.id}`
        const start = open.get(key)?.start ?? beat - lying.step / 2
        open.set(key, { over: over.text.id, under: under.text.id, start, end: beat + lying.step / 2 })
        now.add(key)
      }
    for (const [key, one] of open)
      if (!now.has(key)) {
        found.push(one)
        open.delete(key)
      }
  }
  return [...found, ...open.values()]
    .filter((one) => long(one) >= lying.seconds)
    .toSorted((one, other) => long(other) - long(one))
    .slice(0, lying.most)
}
