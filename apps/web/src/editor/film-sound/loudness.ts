import { watchedValue } from "@/lib/watched"

export type Loudness = { readonly volume: number; readonly muted: boolean }

const place = "airdesign.film-sound"
const usual: Loudness = { volume: 1, muted: false }
const faint = 0.05

export function readLoudness(kept: string | null): Loudness {
  const [volume, muted] = (kept ?? "").split(" ")
  const share = Number(volume)
  return volume === "" || !(share >= 0 && share <= 1) ? usual : { volume: share, muted: muted === "muted" }
}

function keptLoudness(): Loudness {
  try {
    return readLoudness(localStorage.getItem(place))
  } catch {
    return usual
  }
}

export function loudnessOf(first: Loudness = keptLoudness()) {
  const held = watchedValue(first)
  const keep = (next: Loudness) => {
    held.set(next)
    try {
      localStorage.setItem(place, `${String(next.volume)} ${next.muted ? "muted" : "heard"}`)
    } catch {
      return
    }
  }
  return {
    get: held.get,
    subscribe: held.subscribe,
    turnTo: (volume: number) => keep({ volume, muted: volume === 0 }),
    press: () => {
      const { volume, muted } = held.get()
      keep({ volume: muted && volume < faint ? usual.volume : volume, muted: !muted })
    },
  }
}

export const levelOf = ({ volume, muted }: Loudness): number => (muted ? 0 : volume ** 2)
