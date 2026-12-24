const fullTurn = Math.PI * 2

type Job = (seconds: number) => boolean

const jobs = new Set<Job>()
let frame = 0
let last = 0

function tick(now: number) {
  frame = 0
  const seconds = last === 0 ? 1 / 60 : Math.min(Math.max((now - last) / 1000, 0.001), 1 / 24)
  last = now
  for (const job of [...jobs]) if (!job(seconds)) jobs.delete(job)
  if (jobs.size > 0) frame = requestAnimationFrame(tick)
}

export function run(job: Job) {
  jobs.add(job)
  if (frame !== 0) return
  last = 0
  frame = requestAnimationFrame(tick)
}

export const halt = (job: Job) => {
  jobs.delete(job)
  if (jobs.size > 0) return
  cancelAnimationFrame(frame)
  frame = 0
}

export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

type Values<Key extends string> = Record<Key, number>
type Pace = { readonly beats?: number; readonly damping?: number; readonly now?: boolean; readonly then?: () => void }

export function springs<Key extends string>(start: Values<Key>, draw: () => void) {
  const keys = Object.keys(start) as Key[]
  const at = { ...start }
  const goal = { ...start }
  const speed = { ...start }
  for (const key of keys) speed[key] = 0
  let beats = 3
  let damping = 0.8
  let then: (() => void) | undefined

  function settle() {
    for (const key of keys) {
      at[key] = goal[key]
      speed[key] = 0
    }
    draw()
    const done = then
    then = undefined
    done?.()
  }

  function step(seconds: number) {
    const rate = beats * fullTurn
    const part = seconds / 3
    for (let turn = 0; turn < 3; turn += 1)
      for (const key of keys) {
        speed[key] += ((goal[key] - at[key]) * rate * rate - 2 * damping * rate * speed[key]) * part
        at[key] += speed[key] * part
      }
    const moving = keys.some((key) => {
      const fine = Math.max(1, Math.abs(goal[key])) * 0.0012
      return Math.abs(goal[key] - at[key]) > fine || Math.abs(speed[key]) > fine * 12
    })
    if (moving) draw()
    else settle()
    return moving
  }

  return {
    at,
    goal,
    speed,
    to(next: Partial<Values<Key>>, pace: Pace = {}) {
      Object.assign(goal, next)
      beats = pace.beats ?? 3
      damping = pace.damping ?? 0.8
      then = pace.then
      if (pace.now === true || still()) {
        halt(step)
        settle()
      } else run(step)
    },
    push(key: Key, by: number) {
      if (still()) return
      speed[key] += by
      run(step)
    },
    stop: () => halt(step),
  }
}
