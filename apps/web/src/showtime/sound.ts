import { rand } from "./curves"
import { parts, type Part } from "./sound-parts"

export type Sound = ReturnType<typeof createSound>

const loud = 0.8

function noise(context: AudioContext, seconds: number, fade: number): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds)
  const buffer = context.createBuffer(2, length, context.sampleRate)
  for (const channel of [0, 1]) {
    const data = buffer.getChannelData(channel)
    for (let at = 0; at < length; at += 1)
      data[at] = (rand(at * 0.37 + channel * 7.1) * 2 - 1) * (1 - at / length) ** fade
  }
  return buffer
}

function openDesk(context: AudioContext) {
  const out = context.createGain()
  out.gain.value = loud
  const squash = context.createDynamicsCompressor()
  out.connect(squash).connect(context.destination)
  const hiss = noise(context, 2, 0)
  const room = context.createConvolver()
  room.buffer = noise(context, 2.4, 3.2)
  const wet = context.createGain()
  wet.gain.value = 0.32
  room.connect(wet).connect(out)
  const crowd = context.createGain()
  crowd.gain.value = 0
  crowd.connect(out)
  for (const [pitch, narrow, level, sway] of [
    [320, 0.7, 0.05, 0.13],
    [620, 1.4, 0.022, 0.31],
    [110, 0.6, 0.07, 0.07],
  ] as const) {
    const source = context.createBufferSource()
    source.buffer = hiss
    source.loop = true
    const band = context.createBiquadFilter()
    band.type = "bandpass"
    band.frequency.value = pitch
    band.Q.value = narrow
    const volume = context.createGain()
    volume.gain.value = level
    const breath = context.createOscillator()
    breath.frequency.value = sway
    const depth = context.createGain()
    depth.gain.value = level * 0.5
    breath.connect(depth).connect(volume.gain)
    source.connect(band).connect(volume).connect(crowd)
    source.start()
    breath.start()
  }
  const desk = { context, out, room, hiss }
  return { desk, crowd }
}

export function createSound(signal: AbortSignal) {
  let open: ReturnType<typeof openDesk> | undefined
  let on = false
  let level = 0
  const murmur = (seconds: number) => {
    if (open === undefined) return
    const { currentTime } = open.desk.context
    open.crowd.gain.cancelScheduledValues(currentTime)
    open.crowd.gain.setTargetAtTime(on ? level : 0, currentTime, seconds / 3)
  }
  document.addEventListener(
    "visibilitychange",
    () => void (document.hidden ? open?.desk.context.suspend() : on && open?.desk.context.resume()),
    { signal },
  )
  signal.addEventListener("abort", () => void open?.desk.context.close(), { once: true })
  return {
    turn(next: boolean) {
      on = next
      if (on) open ??= openDesk(new AudioContext())
      if (open === undefined) return
      const { context, out } = open.desk
      if (on) void context.resume()
      out.gain.setTargetAtTime(on ? loud : 0, context.currentTime, 0.05)
      murmur(0.4)
    },
    play(part: Part, step = 0) {
      if (on && open?.desk.context.state === "running") parts[part](open.desk, step)
    },
    crowd(next: number, seconds = 0.6) {
      level = next
      murmur(seconds)
    },
  }
}
