import { Worker } from "node:worker_threads"

import type { SiteLook } from "@airdesign/agent"

import { sitePage } from "./site-look.js"

export type SiteAsked =
  | { readonly html: string; readonly base: string }
  | { readonly styles: readonly (readonly [address: string, css: string])[] }
export type SiteSaid = { readonly sheets: readonly string[] } | { readonly look: SiteLook }

const mostSheets = 60
const longestAddress = 2_048
const watcher = `const { workerData: parent } = require("node:worker_threads")
setInterval(() => process.ppid === parent || process.kill(process.pid, "SIGKILL"), 500)`

const tell = (said: SiteSaid) => process.send?.(said)
const styles = new Map<string, string>()
const named = (addresses: readonly string[]) => ({
  sheets: addresses.filter(({ length }) => length <= longestAddress).slice(0, mostSheets),
})
let page: ReturnType<typeof sitePage> | undefined
let rounds = 0

new Worker(watcher, { eval: true, execArgv: [], workerData: Number(process.argv[2]) }).unref()
process.on("disconnect", () => process.exit())
process.on("message", (asked: SiteAsked) => {
  if ("html" in asked) {
    page = sitePage(asked.html, new URL(asked.base))
    tell(named(page.sheets))
    return
  }
  for (const [address, css] of asked.styles) styles.set(address, css)
  rounds += 1
  const more = rounds === 1 ? (page?.imports(styles) ?? []) : []
  if (more.length > 0) tell(named(more))
  else if (page !== undefined) tell({ look: page.look(styles) })
})
