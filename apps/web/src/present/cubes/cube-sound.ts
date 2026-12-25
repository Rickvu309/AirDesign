import { type Swarm, noise } from "@/present/cubes/cube-motion"

type Knock = { readonly at: number; readonly high: number }
export type CubeSound = {
  play(act: string, swarm: Swarm): void
  hush(): void
  end(): void
}

const most = 26
const touches = { build: 0.55, fly: 0.8 }
const loud = { knock: 0.1, thud: 0.34, air: 0.2 }
const fades = 0.04
const quiet = 250
const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
const root = 294

export function knocksOf({ motes }: Swarm, touch: number): readonly Knock[] {
  const tall = Math.max(1, ...motes.map(({ home }) => home.at[1]))
  const all = motes
    .flatMap(({ move, home }) =>
      move === null || move.leaves ? [] : [{ at: move.wait + move.lasts * touch, high: home.at[1] / tall }],
    )
    .toSorted((one, two) => one.at - two.at)
  const every = Math.max(1, Math.ceil(all.length / most))
  return all.filter((_, at) => at % every === 0)
}

const pitch = (high: number) => root * 2 ** (scale[Math.round(high * (scale.length - 1))]! / 12)

function noiseOf(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let at = 0; at < data.length; at += 1) data[at] = noise(at) * 2 - 1
  return buffer
}

export function cubeSound(): CubeSound | undefined {
  if (typeof AudioContext !== "function") return undefined
  const context = new AudioContext()
  const hiss = noiseOf(context)
  let out: GainNode | null = null

  const swell = (from: number, peak: number, rise: number, lasts: number) => {
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, from)
    gain.gain.linearRampToValueAtTime(peak, from + rise)
    gain.gain.exponentialRampToValueAtTime(0.0001, from + lasts)
    gain.connect(out!)
    return gain
  }
  const tone = (from: number, start: number, finish: number, peak: number, lasts: number) => {
    const source = context.createOscillator()
    source.type = "sine"
    source.frequency.setValueAtTime(start, from)
    source.frequency.exponentialRampToValueAtTime(finish, from + lasts * 0.6)
    source.connect(swell(from, peak, 0.003, lasts))
    source.start(from)
    source.stop(from + lasts + fades)
  }
  const air = (from: number, start: number, finish: number, lasts: number) => {
    const source = context.createBufferSource()
    const band = context.createBiquadFilter()
    source.buffer = hiss
    source.loop = true
    band.type = "bandpass"
    band.Q.value = 0.9
    band.frequency.setValueAtTime(start, from)
    band.frequency.exponentialRampToValueAtTime(finish, from + lasts * 0.5)
    band.frequency.exponentialRampToValueAtTime(start, from + lasts)
    source.connect(band).connect(swell(from, loud.air, lasts * 0.45, lasts))
    source.start(from)
    source.stop(from + lasts + fades)
  }
  const knocks = (from: number, all: readonly Knock[]) => {
    for (const { at, high } of all) tone(from + at, pitch(high) * 1.04, pitch(high), loud.knock, 0.16)
  }
  const hush = () => {
    if (out === null) return
    const old = out
    out = null
    old.gain.setTargetAtTime(0, context.currentTime, fades)
    window.setTimeout(() => old.disconnect(), quiet)
  }
  return {
    hush,
    play: (act, swarm) => {
      hush()
      void context.resume()
      out = context.createGain()
      out.connect(context.destination)
      const now = context.currentTime + 0.01
      if (act === "build") knocks(now, knocksOf(swarm, touches.build))
      if (act === "fly") {
        air(now, 260, 1300, swarm.lasts)
        knocks(now, knocksOf(swarm, touches.fly))
      }
      if (act === "drop") air(now, 900, 200, swarm.lasts)
      if (act === "burst") {
        tone(now, 150, 52, loud.thud, 0.32)
        const falls = Array.from({ length: 14 }, (_, at) => ({
          at: 0.28 + (at / 14) ** 0.8 * 0.8,
          high: ((at * 5) % 11) / 22,
        }))
        knocks(now, falls)
      }
    },
    end: () => {
      hush()
      window.setTimeout(() => void context.close(), quiet)
    },
  }
}
