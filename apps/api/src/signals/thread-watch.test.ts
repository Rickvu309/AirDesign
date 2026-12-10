import { performance } from "node:perf_hooks"
import { afterEach, expect, it } from "vitest"
import { watchThread, type ThreadWatch } from "./thread-watch.js"

type Options = Parameters<typeof watchThread>[0]
type ThreadMinute = Parameters<Options["minute"]>[0]
type ThreadHold = Parameters<Options["held"]>[0]

const now = () => performance.now()
const work = { spent: 0 }
const cpu = () => work.spent
let watch: ThreadWatch | undefined

afterEach(() => {
  work.spent = 0
  watch?.stop()
  watch = undefined
})

function hold(milliseconds: number): void {
  const until = now() + milliseconds
  while (now() < until);
}

function nextTurn(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

it("names the route and tool that held the thread past the bound, and not work that began after", async () => {
  const holds: ThreadHold[] = []
  const reported = new Promise<void>((resolve) => {
    watch = watchThread({
      clock: { now },
      cpu,
      bound: 300,
      tick: 20,
      minute: () => undefined,
      held: (given) => {
        holds.push(given)
        resolve()
      },
    })
  })
  const waiting = watch?.begin("GET /doom/since")
  await nextTurn()
  const slow = watch?.begin("any /mcp")
  slow?.named("airdesign_execute")
  work.spent += 400
  hold(450)
  slow?.done()
  const after = watch?.begin("POST /doom/create")
  await reported
  after?.done()
  waiting?.done()
  expect(holds).toHaveLength(1)
  expect(holds[0]).toMatchObject({ route: "any /mcp", tool: "airdesign_execute", running: 2, cpu_ms: 400 })
  expect(holds[0]?.held_ms).toBeGreaterThanOrEqual(300)
  expect(holds[0]?.held_ms).toBeLessThanOrEqual(470)
})

it("reports each minute's worst and its percentiles in whole milliseconds, nothing held under the bound", async () => {
  const minutes: ThreadMinute[] = []
  const holds: ThreadHold[] = []
  const reported = new Promise<void>((resolve) => {
    watch = watchThread({
      clock: { now },
      cpu,
      bound: 300,
      tick: 20,
      every: 400,
      minute: (numbers) => {
        minutes.push(numbers)
        if (minutes.length === 1) setTimeout(() => hold(120), 60)
        else resolve()
      },
      held: (given) => void holds.push(given),
    })
  })
  await reported
  expect(holds).toEqual([])
  expect(minutes[1]?.held).toBe(0)
  expect(minutes[1]?.worst_ms).toBeGreaterThanOrEqual(100)
  expect(minutes[1]?.worst_ms).toBeLessThan(300)
  expect(minutes[1]?.p50_ms).toBeLessThan(20)
  expect(minutes[1]?.p50_ms).toBeLessThanOrEqual(minutes[1]?.p99_ms ?? 0)
  expect(Object.values(minutes[1] ?? {}).every((value) => Number.isInteger(value))).toBe(true)
})

it("counts a hold in its minute and starts the next minute clean", async () => {
  const minutes: ThreadMinute[] = []
  const reported = new Promise<void>((resolve) => {
    watch = watchThread({
      clock: { now },
      cpu,
      bound: 200,
      tick: 20,
      every: 500,
      minute: (numbers) => {
        minutes.push(numbers)
        if (minutes.length === 1) setTimeout(() => hold(300), 60)
        if (minutes.length === 3) resolve()
      },
      held: () => undefined,
    })
  })
  await reported
  expect(minutes[1]).toMatchObject({ held: 1 })
  expect(minutes[1]?.worst_ms).toBeGreaterThanOrEqual(250)
  expect(minutes[2]).toMatchObject({ held: 0 })
})

it("says when the thread did no work through a hold, as when the machine left the process waiting", async () => {
  const holds: ThreadHold[] = []
  const shifted = { by: 0 }
  const reported = new Promise<void>((resolve) => {
    watch = watchThread({
      clock: { now: () => now() + shifted.by },
      cpu,
      bound: 300,
      tick: 20,
      minute: () => undefined,
      held: (given) => {
        holds.push(given)
        resolve()
      },
    })
  })
  await nextTurn()
  shifted.by = 450
  await reported
  expect(holds).toHaveLength(1)
  expect(holds[0]).toMatchObject({ route: "none", tool: "none", running: 0, cpu_ms: 0 })
  expect(holds[0]?.held_ms).toBeGreaterThanOrEqual(300)
})
