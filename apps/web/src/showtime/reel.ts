export type Frame = (dt: number, time: number, now: number) => boolean | void

export type Reel = {
  readonly still: boolean
  readonly signal: AbortSignal
  speed: number
  frame(run: Frame): () => void
  wait(ms: number): Promise<void>
  tween(ms: number, run: (t: number) => void): Promise<void>
}

const longestStep = 0.05
const longestStill = 1

export function startReel(signal: AbortSignal, still: boolean): Reel {
  const frames = new Set<Frame>()
  let asked = 0
  let last: number | undefined
  let clock = 0
  const tick = (now: number) => {
    asked = 0
    const dt = Math.min(Math.max((now - (last ?? now)) / 1000, 0.001), still ? longestStill : longestStep) * reel.speed
    last = now
    clock += dt
    for (const run of [...frames]) if (run(dt, clock, now) === false) frames.delete(run)
    wake()
  }
  const wake = () => {
    if (asked === 0 && frames.size > 0 && !document.hidden && !signal.aborted) asked = requestAnimationFrame(tick)
  }
  document.addEventListener("visibilitychange", wake, { signal })
  signal.addEventListener(
    "abort",
    () => {
      cancelAnimationFrame(asked)
      frames.clear()
    },
    { once: true },
  )
  const reel: Reel = {
    still,
    signal,
    speed: 1,
    frame(run) {
      if (!signal.aborted) frames.add(run)
      wake()
      return () => void frames.delete(run)
    },
    wait: (ms) =>
      new Promise((done) => {
        let left = ms / 1000
        reel.frame((dt) => {
          left -= dt
          if (left > 0) return true
          done()
          return false
        })
      }),
    tween(ms, run) {
      if (still) {
        run(1)
        return Promise.resolve()
      }
      return new Promise((done) => {
        let t = 0
        reel.frame((dt) => {
          t = Math.min(1, t + (dt * 1000) / ms)
          run(t)
          if (t < 1) return true
          done()
          return false
        })
      })
    },
  }
  return reel
}
