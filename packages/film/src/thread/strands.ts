import { clamp, smooth } from "../pose/numbers.js"
import { noise, seeded } from "../pose/noise.js"
import { type Motion, span, spring } from "./motion.js"
import type { Beats, Plan } from "./plan.js"

const usual = { steps: 210, top: 19, reach: 36 }
const tries = 9000
const before = -3.2
const closest = 0.34
const parted = 11

export type Body = { readonly half: number; readonly tall: number }
export type Field = { readonly top: number; readonly reach: number }

export const stepsAlong = ({ bends }: Pick<Strand, "bends">): number => bends.length / 4 - 1

export type Strand = {
  readonly x: number
  readonly z: number
  readonly tilt: number
  readonly wide: number
  readonly seed: number
  readonly ink: number
  readonly shade: number
  readonly twist: number
  readonly sag: number
  readonly near: number
  readonly opens: number
  readonly bends: Float32Array
}

function bendsOf(seed: number, steps: number): Float32Array {
  const bends = new Float32Array((steps + 1) * 4)
  for (let step = 0; step <= steps; step++) {
    const v = step / usual.steps
    bends.set(
      [
        1.8 * noise(v * 2.1, seed, 1),
        0.5 * noise(v * 6, seed, 4),
        1.6 * noise(v * 1.8, seed, 9),
        noise(v * 1.4, seed, 17),
      ],
      step * 4,
    )
  }
  return bends
}

const heightAt = (step: number, steps: number) => (usual.top * (steps - 2 * step)) / usual.steps

export function strandsIn(
  { many, wide, seed, colors }: Plan,
  { parts }: Beats,
  { half, tall }: Body,
  { top, reach }: Field,
): Strand[] {
  const steps = Math.round(usual.steps * Math.max(1, top / usual.top))
  const wanted = Math.round(many * Math.min(1, reach / usual.reach))
  const random = seeded(seed)
  const order = parts
    .map((beat) => ({ beat, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ beat }) => beat)
  const strands: Strand[] = []
  for (let tried = 0; strands.length < wanted && tried < tries; tried++) {
    const layer = random()
    const z = layer < 0.62 ? -4 - 12 * random() : layer < 0.93 ? -3 + 6.5 * random() : 7 + 9 * random()
    const thick = wide * (0.45 + 1.1 * random() ** 2.2) * (z > 6 ? 0.8 : 1)
    const x = ((strands.length / wanted) * 2 - 1) * Math.min(reach, usual.reach) + (random() - 0.5) * 9
    const tilt = ((random() - 0.5) * 0.5 + 0.12) * (usual.steps / steps)
    const own = random() * 99
    const ink = Math.floor(random() * colors.length)
    const shade = 0.8 + 0.35 * random()
    const twist = 2.1 + 0.7 * random()
    const sag = random()
    const bends = bendsOf(own, steps)
    let [least, near] = [Infinity, 0]
    for (let step = 0; step <= steps; step++) {
      const y = heightAt(step, steps)
      const across = x + tilt * y + bends[step * 4]! + bends[step * 4 + 1]!
      const far = Math.hypot(across / half, (y * 2) / tall)
      if (far < least) [least, near] = [far, across]
    }
    if (z > before && least < closest) continue
    const band = clamp(Math.floor(((near + parted) / (2 * parted)) * order.length), 0, order.length - 1)
    const opens = order[band]! + 0.14 * random()
    strands.push({ x, z, tilt, wide: thick, seed: own, ink, shade, twist, sag, near, opens, bends })
  }
  return strands.sort((a, b) => b.z - a.z)
}

export function weaverOf(strands: readonly Strand[], { half, tall }: Body, motion: Motion, second: number) {
  const steps = stepsAlong(strands[0]!)
  const row = (steps + 1) * 4
  const line = new Float32Array(row * strands.length)
  const high = tall / 2

  function weave(beat: number) {
    const held = motion.tight(beat)
    const loose = 1.45 - 1.15 * Math.min(1, held)
    const deep = motion.deep(beat)
    const pull = 1 - 0.13 * held
    for (const [index, { x, z, tilt, seed, sag, near, opens, bends }] of strands.entries()) {
      const since = (beat - opens) / second
      const open = spring(since, 1.9, 0.42)
      const hum = since > 0 ? 1.9 * Math.exp(-3.6 * since) * Math.sin(since * 33) : 0
      const part = open * smooth(span(z - deep, -4.4, -2.7))
      const out = z > 6 ? 1.35 : 0.97 - 0.1 * sag
      const shut = z > before ? Math.sign(near) * 0.36 * half * Math.exp(-((near / (1.3 * half)) ** 2)) * (1 - open) : 0
      const sway = 0.35 * Math.sin(beat * 0.9 + seed) * loose
      for (let step = 0; step <= steps; step++) {
        const bend = step * 4
        let y = heightAt(step, steps)
        let across =
          (x + tilt * y * (1 - 0.2 * held) - shut) * pull +
          loose * (bends[bend]! + bends[bend + 1]!) +
          sway * bends[bend + 3]! * 2
        let toward = z * pull + loose * bends[bend + 2]!
        if (part !== 0) {
          const far = Math.hypot(across / (half * out), y / (high * out))
          const wider = Math.sqrt(far * far + 1) / Math.max(far, 0.06) - 1
          const felt = Math.exp(-0.09 * far * far) * part
          across *= 1 + wider * felt
          y *= 1 + wider * felt * 0.55
          toward += part * (z < 3 ? 4.6 : 1.6) * Math.exp(-((far - 0.9) ** 2) * 2.2)
        }
        const hums = hum * Math.sin((Math.PI * step) / steps)
        const at = index * row + bend
        line[at] = across + hums
        line[at + 1] = y
        line[at + 2] = toward + hums * 0.5
      }
    }
  }

  function measure() {
    for (let at = 0; at < line.length; at += row) {
      let long = 0
      for (let next = at + 4; next < at + row; next += 4) {
        long += Math.hypot(
          line[next]! - line[next - 4]!,
          line[next + 1]! - line[next - 3]!,
          line[next + 2]! - line[next - 2]!,
        )
        line[next + 3] = long
      }
    }
  }

  weave(0)
  measure()
  return { line, weave }
}

export const spunBy = (beat: number, held: number): number => 1.1 * held + 0.05 * beat
