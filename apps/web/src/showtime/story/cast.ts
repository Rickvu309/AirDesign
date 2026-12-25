import type { Feet } from "../house/aira"
import type { Theatre } from "../house/theatre"
import type { Framed } from "../first-slide"
import type { Reel } from "../reel"
import type { Parts, ShowBoard } from "../show-state"
import type { Sound } from "../sound"
import type { Spotlight } from "./spotlight"

export type Cast = {
  readonly reel: Reel
  readonly house: Theatre
  readonly board: ShowBoard
  readonly sound: Sound
  readonly spot: Spotlight
  readonly parts: Parts
  readonly family: string
  readonly name: string | undefined
  readonly onTopic: (words: string, name: string) => Promise<Framed | undefined>
}

export type Seconds = { left: number }

export function walker({ house, sound }: Cast) {
  let beat = 0
  return (phase: number, way: 1 | -1, high = 2.8, wide = 3.6) => {
    const reach = Math.sin(phase) * wide * way
    const feet: Feet = [reach, Math.max(0, Math.cos(phase)) * high, -reach, Math.max(0, -Math.cos(phase)) * high]
    house.aira.feet = feet
    const next = Math.floor(phase / Math.PI)
    if (next === beat) return
    beat = next
    sound.play("step", next)
  }
}

export function perchOf({ screen, tall }: Theatre) {
  return { x: screen.w * (tall ? 0.3 : 0.43), y: screen.y + screen.h / 2 + 0.08, z: -1.62 }
}

export const slowly = (cast: Cast, ms: number, stillMs = 0) => cast.reel.wait(cast.reel.still ? stillMs : ms)
