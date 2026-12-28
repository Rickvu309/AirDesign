import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import { Worker } from "node:worker_threads"

import type { SiteLook } from "@airdesign/agent"

import type { SiteAsked, SiteSaid } from "./site-worker.js"

const kind = extname(fileURLToPath(import.meta.url))
const workerFile = new URL(`./site-worker${kind}`, import.meta.url)
const sourceHooks = new URL("../source-hooks.ts", import.meta.url).href
const mostSheets = 60
const workWait = 3_000
const memoryMb = 160
const mostAtOnce = 4
let reading = 0

export function readSite(
  asked: SiteAsked,
  styleOf: (address: string) => Promise<string>,
  over: AbortSignal,
  wait = workWait,
): Promise<SiteLook | undefined> {
  if (reading >= mostAtOnce) return Promise.resolve(undefined)
  reading += 1
  const worker = new Worker(workerFile, {
    workerData: asked,
    env: {},
    execArgv: kind === ".ts" ? ["--import", sourceHooks] : [],
    resourceLimits: { maxOldGenerationSizeMb: memoryMb },
  })
  return new Promise<SiteLook | undefined>((settle) => {
    const give = () => settle(undefined)
    let working = setTimeout(give, wait)
    over.addEventListener("abort", give, { once: true })
    if (over.aborted) give()
    worker.on("error", give)
    worker.on("exit", give)
    worker.on("message", (said: SiteSaid) => {
      clearTimeout(working)
      if ("look" in said) return settle(said.look)
      void Promise.all(said.sheets.slice(0, mostSheets).map(styleOf)).then((styles) => {
        working = setTimeout(give, wait)
        worker.postMessage(styles)
      })
    })
  }).finally(() => {
    reading -= 1
    void worker.terminate()
  })
}
