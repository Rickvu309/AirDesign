import type { Piece, Quality } from "../keep/pieces.js"

export type Cost = {
  readonly around: number
  readonly drawing: number
  readonly passes: number
}
type Spent = {
  around: number
  frames: number
  drawing: number
  passes: number
  readonly calm: Map<number, number>
  readonly swift: Map<number, number>
}
type Left = Pick<Piece, "shot" | "drawn"> & { readonly share: number }

const fewPasses = 2
const anyShot = ""
const mostPasses = 64
const further = 4

export const reachOf = (passes: number): number => Math.max(passes, Math.min(mostPasses, passes * further))

const areaOf = ({ width, height }: Quality) => width * height

function passesFor({ calm, swift, frames }: Spent, wanted: number): number {
  let sum = 0
  for (const [passes, times] of calm) sum += Math.min(passes, wanted) * times
  for (const [passes, times] of swift) sum += Math.min(passes, reachOf(wanted)) * times
  return Math.max(fewPasses, sum / frames)
}

const perFrame = (spent: Spent, larger: number, passes: number) =>
  larger * (spent.around / spent.frames + (spent.drawing / spent.passes) * passesFor(spent, passes))

export function paceOf() {
  const sizes = new Map<number, Map<string, Spent>>()

  function spentOn(area: number, shot: string): Spent {
    const shots = sizes.get(area) ?? new Map<string, Spent>()
    const spent = shots.get(shot) ?? { around: 0, frames: 0, drawing: 0, passes: 0, calm: new Map(), swift: new Map() }
    sizes.set(area, shots)
    shots.set(shot, spent)
    return spent
  }

  const nearest = (area: number, shot: string) =>
    [...sizes]
      .filter(([, shots]) => shots.has(shot))
      .sort(([one], [other]) => Math.abs(Math.log(one / area)) - Math.abs(Math.log(other / area)))[0]

  return {
    drew({ id }: Piece["shot"], { around, drawing, passes }: Cost, quality: Quality) {
      const kind = passes > quality.passes ? "swift" : "calm"
      const used = passes === quality.passes ? Infinity : passes
      for (const spent of [spentOn(areaOf(quality), id), spentOn(areaOf(quality), anyShot)]) {
        spent.around += around
        spent.frames++
        spent.drawing += drawing
        spent.passes += passes
        spent[kind].set(used, (spent[kind].get(used) ?? 0) + 1)
      }
    },
    secondsFor(left: readonly Left[], quality: Quality): number | null {
      if (left.length === 0) return 0
      const area = areaOf(quality)
      const every = nearest(area, anyShot)
      if (every === undefined) return null
      const taken = left.map(({ shot, drawn, share }) => {
        const [size, shots] = nearest(area, shot.id) ?? every
        const spent = shots.get(shot.id) ?? shots.get(anyShot)!
        return perFrame(spent, area / size, quality.passes) * drawn * share
      })
      return taken.reduce((sum, each) => sum + each, 0) / 1000
    },
  }
}
