const fewest = 4
const most = 64

export function samplesIn(passes: number): number {
  if (!Number.isFinite(passes)) throw new Error(`no such number of samples: ${passes}`)
  return Math.min(most, Math.max(fewest, Math.round(passes)))
}
