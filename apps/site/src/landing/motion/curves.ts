export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

export const lerp = (from: number, to: number, share: number) => from + (to - from) * share

export const between = (value: number, from: number, to: number) => clamp((value - from) / (to - from))

export const smooth = (share: number) => share * share * (3 - 2 * share)

export const easeOut = (share: number) => 1 - (1 - share) ** 4

export const easeInOut = (share: number) => (share < 0.5 ? 8 * share ** 4 : 1 - (-2 * share + 2) ** 4 / 2)

export const follow = (rate: number, seconds: number) => 1 - Math.exp(-seconds * rate)

export function spring(seconds: number, beats: number, damping: number): number {
  if (seconds <= 0) return 0
  const pull = beats * Math.PI * 2
  const swing = pull * Math.sqrt(1 - damping * damping)
  return (
    1 -
    Math.exp(-damping * pull * seconds) *
      (Math.cos(swing * seconds) + ((damping * pull) / swing) * Math.sin(swing * seconds))
  )
}

export function knock(seconds: number, beats: number, fade: number): number {
  return seconds <= 0 ? 0 : Math.exp(-fade * seconds) * Math.sin(seconds * beats * Math.PI * 2)
}
