import { PNG } from "pngjs"

const channels = 256

export function pixelDeltas(prior, fresh) {
  const histogram = new Uint32Array(channels)
  const width = fresh.readUInt32BE(16)
  const height = fresh.readUInt32BE(20)
  if (prior.readUInt32BE(16) !== width || prior.readUInt32BE(20) !== height) return undefined
  if (prior.equals(fresh)) {
    histogram[0] = width * height
    return histogram
  }
  const { data: before } = PNG.sync.read(prior)
  const { data: after } = PNG.sync.read(fresh)
  for (let i = 0; i < before.length; i += 4) {
    const delta = Math.max(
      Math.abs(before[i] - after[i]),
      Math.abs(before[i + 1] - after[i + 1]),
      Math.abs(before[i + 2] - after[i + 2]),
      Math.abs(before[i + 3] - after[i + 3]),
    )
    histogram[delta]++
  }
  return histogram
}

function median(counts, first, pixels) {
  if (pixels === 0) return 0
  const left = Math.floor((pixels - 1) / 2)
  const right = Math.floor(pixels / 2)
  let seen = 0
  let lower
  for (let delta = first; delta < counts.length; delta++) {
    seen += counts[delta]
    if (seen > left && lower === undefined) lower = delta
    if (seen > right) return (lower + delta) / 2
  }
  throw new Error("Pixel counts do not cover the median.")
}

export function summarizeDeltas(counts, channelDelta) {
  const comparedPixels = counts.reduce((count, pixels) => count + pixels, 0)
  const changedPixels = comparedPixels - counts[0]
  const pixelsOverDelta = counts.slice(channelDelta + 1).reduce((count, pixels) => count + pixels, 0)
  return {
    comparedPixels,
    changedPixels,
    pixelsOverDelta,
    percentOverDelta: comparedPixels === 0 ? 0 : (pixelsOverDelta * 100) / comparedPixels,
    maxChannelDelta: Math.max(
      0,
      counts.findLastIndex((pixels) => pixels > 0),
    ),
    medianChannelDelta: median(counts, 0, comparedPixels),
    medianChangedDelta: median(counts, 1, changedPixels),
  }
}
