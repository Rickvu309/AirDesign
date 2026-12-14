import type { Kit } from "../../parts/index.js"
import type { Link } from "./stage-wires.js"

export function filledGaps(
  {
    gutters,
    compact,
    insets,
    rawInks,
    textWidths,
    cardWidth,
    width,
    fixedWidth,
  }: {
    readonly gutters: readonly (readonly Link[])[]
    readonly compact: readonly number[]
    readonly insets: readonly number[]
    readonly rawInks: readonly number[]
    readonly textWidths: readonly number[]
    readonly cardWidth: number
    readonly width: number
    readonly fixedWidth: number
  },
  kit: Kit,
) {
  const stages = insets.length
  const gapMost = kit.number("{sizing.stageLayout.gapMax}")
  const total = (each: readonly number[]) => each.reduce((sum, next) => sum + next, 0)
  const inks = rawInks.map((each, column) => Math.min(each, textWidths[column]!))
  const slack = (column: number) => Math.max(0, (cardWidth + 2 * insets[column]! - inks[column]!) / 2)
  const mostOf = (index: number) =>
    gapMost -
    slack(index) -
    slack(index + 1) +
    (gutters[index]!.some((link) => link.from.stage > link.to.stage) ? kit.number("{sizing.stageLayout.mixedRoom}") : 0)
  const filled = (start: readonly number[]) => {
    const gaps = [...start]
    let spare = width - fixedWidth - stages * cardWidth - total(gaps)
    const open = () => gaps.filter((each, index) => each < mostOf(index)).length
    while (spare >= 1 && open() > 0) {
      const share = spare / open()
      gaps.forEach((each, index) => {
        if (each >= mostOf(index)) return
        const grown = Math.min(mostOf(index), each + share)
        spare -= grown - each
        gaps[index] = grown
      })
    }
    return gaps.map(Math.floor)
  }
  const gaps = filled(compact)
  const shift = Math.max(0, Math.floor((width - fixedWidth - stages * cardWidth - total(gaps)) / 2))
  return { gaps, shift }
}
