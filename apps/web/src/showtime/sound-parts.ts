import { rand } from "./curves"

type SoundDesk = {
  readonly context: AudioContext
  readonly out: AudioNode
  readonly room: AudioNode
  readonly hiss: AudioBuffer
}

type Shape = { readonly peak: number; readonly rise: number; readonly fall: number; readonly at?: number }
type Tone = Shape & { readonly pitch: number; readonly to?: number; readonly wave?: OscillatorType }
type Air = Shape & { readonly pitch: number; readonly narrow: number; readonly to?: number }

const silence = 0.0001

function shaped({ context, out, room }: SoundDesk, { peak, rise, fall, at = 0 }: Shape) {
  const start = context.currentTime + at
  const gain = context.createGain()
  gain.gain.setValueAtTime(silence, start)
  gain.gain.exponentialRampToValueAtTime(peak, start + rise)
  gain.gain.exponentialRampToValueAtTime(silence, start + rise + fall)
  gain.connect(out)
  gain.connect(room)
  return { gain, start, end: start + rise + fall }
}

function slide(pitch: AudioParam, from: number, to: number | undefined, start: number, end: number): void {
  pitch.setValueAtTime(from, start)
  if (to !== undefined) pitch.exponentialRampToValueAtTime(to, end)
}

function tone(desk: SoundDesk, { pitch, to, wave = "sine", ...shape }: Tone): void {
  const { gain, start, end } = shaped(desk, shape)
  const voice = desk.context.createOscillator()
  voice.type = wave
  slide(voice.frequency, pitch, to, start, end)
  voice.connect(gain)
  voice.start(start)
  voice.stop(end + 0.05)
}

function air(desk: SoundDesk, { pitch, narrow, to, ...shape }: Air): void {
  const { gain, start, end } = shaped(desk, shape)
  const source = desk.context.createBufferSource()
  source.buffer = desk.hiss
  source.loop = true
  const band = desk.context.createBiquadFilter()
  band.type = "bandpass"
  slide(band.frequency, pitch, to, start, end)
  band.Q.value = narrow
  source.connect(band).connect(gain)
  source.start(start, rand(pitch + start))
  source.stop(end + 0.05)
}

const scale = [0, 2, 4, 7, 9]
const note = (step: number, base: number) => base * 2 ** ((scale[step % 5]! + 12 * Math.floor(step / 5)) / 12)
const chord = [130.8, 196, 261.6, 329.6, 392, 523.3, 659.3]
const triangle = "triangle"
const saw = "sawtooth"

export const parts = {
  lamp(desk: SoundDesk) {
    air(desk, { pitch: 1900, narrow: 1.2, peak: 0.5, rise: 0.002, fall: 0.07 })
    tone(desk, { pitch: 74, to: 42, peak: 0.55, rise: 0.004, fall: 0.4 })
    tone(desk, { pitch: 118, peak: 0.02, rise: 0.2, fall: 1.6, wave: saw })
  },
  blink(desk: SoundDesk) {
    air(desk, { pitch: 3200, narrow: 5, peak: 0.05, rise: 0.002, fall: 0.03 })
  },
  type(desk: SoundDesk) {
    air(desk, { pitch: 2400, narrow: 3, peak: 0.09, rise: 0.001, fall: 0.03 })
    tone(desk, { pitch: 190, peak: 0.05, rise: 0.002, fall: 0.06 })
  },
  curtain(desk: SoundDesk) {
    air(desk, { pitch: 420, to: 1500, narrow: 0.6, peak: 0.32, rise: 0.5, fall: 1.5 })
    air(desk, { pitch: 2600, to: 3300, narrow: 8, peak: 0.03, rise: 0.2, fall: 1.1 })
    tone(desk, { pitch: 98, to: 131, peak: 0.16, rise: 0.5, fall: 2.2 })
    tone(desk, { pitch: 196, peak: 0.07, rise: 0.6, fall: 2.2 })
  },
  letter(desk: SoundDesk, step: number) {
    tone(desk, { pitch: note(step, 196), peak: 0.2, rise: 0.003, fall: 0.9, wave: triangle })
    tone(desk, { pitch: 82, to: 50, peak: 0.3, rise: 0.002, fall: 0.16 })
    air(desk, { pitch: 3000, narrow: 4, peak: 0.12, rise: 0.002, fall: 0.06 })
  },
  step(desk: SoundDesk, step: number) {
    const left = step % 2 === 0
    air(desk, { pitch: left ? 760 : 900, narrow: 5, peak: 0.2, rise: 0.001, fall: 0.035 })
    tone(desk, { pitch: left ? 128 : 150, peak: 0.09, rise: 0.001, fall: 0.05 })
  },
  squeak(desk: SoundDesk, step: number) {
    tone(desk, { pitch: 1300 + (step % 3) * 170, to: 1700, peak: 0.018, rise: 0.04, fall: 0.09, wave: triangle })
  },
  cough(desk: SoundDesk) {
    air(desk, { pitch: 520, narrow: 5, peak: 0.4, rise: 0.02, fall: 0.1 })
    air(desk, { pitch: 430, narrow: 6, peak: 0.5, rise: 0.03, fall: 0.2, at: 0.17 })
  },
  out(desk: SoundDesk) {
    tone(desk, { pitch: 64, to: 30, peak: 0.9, rise: 0.003, fall: 0.9 })
    air(desk, { pitch: 900, narrow: 0.8, peak: 0.5, rise: 0.002, fall: 0.1 })
    tone(desk, { pitch: 900, to: 60, peak: 0.05, rise: 0.01, fall: 1.2, wave: saw })
  },
  tap(desk: SoundDesk, step: number) {
    air(desk, { pitch: 2100, narrow: 7, peak: 0.5, rise: 0.001, fall: 0.04 })
    tone(desk, { pitch: 420 + step * 60, peak: 0.12, rise: 0.001, fall: 0.07 })
  },
  spark(desk: SoundDesk, step: number) {
    tone(desk, { pitch: note(step, 1046), peak: 0.045, rise: 0.002, fall: 0.8 })
  },
  swell(desk: SoundDesk) {
    for (const [at, pitch] of chord.entries())
      tone(desk, {
        pitch,
        peak: 0.055,
        rise: 3.1 - at * 0.12,
        fall: 1.1,
        at: at * 0.12,
        wave: at % 2 === 0 ? saw : triangle,
      })
    for (let each = 0; each < 46; each += 1)
      tone(desk, {
        pitch: note(Math.floor(each * 0.42 + (each % 3) * 2), 523),
        peak: 0.02 + each * 0.0006,
        rise: 0.003,
        fall: 0.5,
        at: 0.5 + 3.1 * (1 - (1 - each / 46) ** 1.5),
      })
    air(desk, { pitch: 500, to: 7000, narrow: 0.5, peak: 0.2, rise: 3.4, fall: 0.5 })
  },
  land(desk: SoundDesk) {
    for (const pitch of [65.4, ...chord.slice(0, -1)])
      tone(desk, { pitch, peak: 0.13, rise: 0.004, fall: 2.6, wave: triangle })
    tone(desk, { pitch: 52, to: 32, peak: 0.9, rise: 0.003, fall: 0.9 })
    air(desk, { pitch: 5200, to: 900, narrow: 0.5, peak: 0.35, rise: 0.002, fall: 1.1 })
  },
  slide(desk: SoundDesk, step: number) {
    tone(desk, { pitch: step === 0 ? 329.6 : 392, peak: 0.14, rise: 0.004, fall: 1.2, wave: triangle })
    air(desk, { pitch: 1500, narrow: 0.8, peak: 0.14, rise: 0.05, fall: 0.2 })
  },
  clap(desk: SoundDesk) {
    for (let each = 0; each < 260; each += 1) {
      const at = 0.1 + 3 * rand(each) ** 1.25
      air(desk, {
        pitch: 900 + rand(each + 0.3) * 1700,
        narrow: 2.5,
        peak: 0.02 + 0.07 * rand(each + 0.5) * (1 - at / 3.6),
        rise: 0.001,
        fall: 0.03 + rand(each + 0.7) * 0.03,
        at,
      })
    }
    air(desk, { pitch: 800, narrow: 0.6, peak: 0.12, rise: 0.4, fall: 2.6 })
    for (let each = 0; each < 5; each += 1)
      tone(desk, {
        pitch: 700 + rand(each) * 300,
        to: 1500,
        peak: 0.02,
        rise: 0.08,
        fall: 0.35,
        at: 0.3 + rand(each + 9) * 1.4,
      })
  },
  wake(desk: SoundDesk) {
    for (const [at, pitch] of [523.3, 659.3, 784, 1046.5].entries())
      tone(desk, { pitch, peak: 0.06, rise: 0.01, fall: 1.8, at: at * 0.09 })
    air(desk, { pitch: 3000, narrow: 0.4, peak: 0.05, rise: 0.6, fall: 1.6 })
  },
}

export type Part = keyof typeof parts
