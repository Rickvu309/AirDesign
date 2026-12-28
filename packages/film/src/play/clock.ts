import { later } from "../later.js"

const rate = 48_000
const wakes = 400
const lead = 0.01
const mostLatency = 0.08

export function clockOf(time: Pick<Performance, "now"> = performance) {
  const context = new AudioContext({ latencyHint: "interactive", sampleRate: rate })
  let master: GainNode | null = null
  let level = 1
  let playing: { readonly source: AudioBufferSourceNode; readonly loud: GainNode } | null = null
  let sound: AudioBuffer | null = null
  let heard = false
  let from = 0
  let began = 0
  let until = Infinity
  let on = false
  let turn = 0

  const now = () =>
    heard ? context.currentTime - Math.min(mostLatency, context.outputLatency || 0) : time.now() / 1000
  const at = () => (on ? Math.min(until, from + Math.max(0, now() - began)) : from)

  function out(): GainNode {
    if (master === null) {
      master = new GainNode(context, { gain: level })
      master.connect(context.destination)
    }
    return master
  }

  function quiet() {
    if (playing === null) return
    const { source, loud } = playing
    loud.gain.setTargetAtTime(0, context.currentTime, 0.007)
    source.stop(context.currentTime + 0.04)
    playing = null
  }

  function sing(seconds: number) {
    quiet()
    if (!heard || sound === null || seconds >= sound.duration) return
    const source = new AudioBufferSourceNode(context, { buffer: sound })
    const loud = new GainNode(context)
    source.connect(loud).connect(out())
    source.start(context.currentTime + lead, seconds, Math.max(0, until - seconds))
    playing = { source, loud }
  }

  function begin(seconds: number) {
    from = seconds
    began = now() + lead
    sing(seconds)
  }

  async function wake() {
    if (context.state === "running") return
    const waited = later<undefined>()
    setTimeout(waited.resolve, wakes)
    await Promise.race([context.resume().catch(() => undefined), waited.promise])
  }

  return {
    context,
    at,
    playing: () => on,
    use(next: AudioBuffer | null) {
      sound = next
      if (on) begin(at())
    },
    loud(share: number) {
      level = share
      master?.gain.setTargetAtTime(share, context.currentTime, 0.01)
    },
    async start(seconds: number, end: number): Promise<boolean> {
      const mine = ++turn
      if (!on) from = seconds
      until = end
      await wake()
      if (mine !== turn) return false
      const already = on
      heard = context.state === "running"
      on = true
      begin(already ? seconds : from)
      return true
    },
    stop() {
      turn++
      from = at()
      on = false
      quiet()
    },
    seek(seconds: number, end = until) {
      until = end
      if (on) begin(seconds)
      else from = seconds
    },
    touch(seconds: number) {
      if (on || sound === null || context.state !== "running" || seconds > sound.duration - 0.12) return
      const source = new AudioBufferSourceNode(context, { buffer: sound })
      const loud = new GainNode(context, { gain: 0 })
      const start = context.currentTime
      loud.gain.setValueAtTime(0, start)
      loud.gain.linearRampToValueAtTime(0.7, start + 0.012)
      loud.gain.linearRampToValueAtTime(0, start + 0.11)
      source.connect(loud).connect(out())
      source.start(start, seconds, 0.12)
    },
    async close() {
      turn++
      on = false
      quiet()
      await context.close()
    },
  }
}
