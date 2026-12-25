import { Worker } from "node:worker_threads"
import { afterAll, describe, expect, it } from "vitest"

const waitedMs = 20_000
const loadMs = 180_000
const workerFile = new URL("./testing/bound-worker.ts", import.meta.url)

type Said =
  | { readonly kind: "loaded"; readonly names: readonly string[] }
  | { readonly kind: "start"; readonly what: string }
  | { readonly kind: "done"; readonly faults: string[] }

let worker: Worker | undefined

const builder = () => (worker ??= new Worker(workerFile))

const blockNames = await new Promise<readonly string[]>((resolve, reject) => {
  const loading = builder()
  loading.once("error", reject)
  loading.once("message", (said: Said) => {
    loading.off("error", reject)
    if (said.kind === "loaded") resolve(said.names)
    else reject(new Error(`the worker said ${said.kind} before it listed the kit`))
  })
})

function boundFaults(name: string): Promise<readonly string[]> {
  const running = builder()
  return new Promise((resolve, reject) => {
    let what = "loading the kit"
    let timer: NodeJS.Timeout | undefined
    const wait = (ms: number) => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        finish()
        worker = undefined
        void running.terminate()
        resolve([`${name} with ${what} did not finish in ${String(ms)} ms on the clock`])
      }, ms)
    }
    const heard = (said: Said) => {
      if (said.kind === "loaded") return
      if (said.kind === "start") {
        what = said.what
        wait(waitedMs)
        return
      }
      finish()
      resolve(said.faults)
    }
    const failed = (error: Error) => {
      finish()
      worker = undefined
      reject(error)
    }
    const finish = () => {
      clearTimeout(timer)
      running.off("message", heard)
      running.off("error", failed)
    }
    running.on("message", heard)
    running.on("error", failed)
    wait(loadMs)
    running.postMessage(name)
  })
}

afterAll(async () => {
  await worker?.terminate()
})

describe("every block builds at the caps of its own props and texts inside the build budget", () => {
  for (const name of blockNames)
    it(name, { timeout: 600_000 }, async () => {
      expect(await boundFaults(name)).toEqual([])
    })
})
