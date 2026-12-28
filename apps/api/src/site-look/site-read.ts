import { type ChildProcess, fork } from "node:child_process"
import { realpathSync, writeFileSync } from "node:fs"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"

import type { SiteLook } from "@airdesign/agent"

import type { SiteAsked, SiteSaid } from "./site-child.js"

const kind = extname(fileURLToPath(import.meta.url))
const childFile = fileURLToPath(new URL(`./site-child${kind}`, import.meta.url))
const appFolder = fileURLToPath(new URL("../../../../", import.meta.url))
const sourceHooks = new URL("../source-hooks.ts", import.meta.url).href
const mostStyles = 4_000_000
const atOnce = 12
const workWait = 3_000
const wholeWait = 5_000
const memoryMb = 160
const mostReads = 2
let reads = 0

type StyleOf = (address: string) => Promise<string | undefined>

async function stylesOf(sheets: readonly string[], styleOf: StyleOf): Promise<(readonly [string, string])[]> {
  const left = [...sheets]
  const found: (readonly [string, string])[] = []
  let size = 0
  const next = async (): Promise<void> => {
    const address = left.shift()
    if (address === undefined || size > mostStyles) return
    const css = await styleOf(address)
    size += css?.length ?? 0
    if (css !== undefined && size <= mostStyles) found.push([address, css])
    return next()
  }
  await Promise.all(Array.from({ length: atOnce }, next))
  return found
}

function started(): ChildProcess {
  const child = fork(childFile, [String(process.pid)], {
    execArgv: [
      ...(kind === ".ts" ? ["--import", sourceHooks] : []),
      `--max-old-space-size=${String(memoryMb)}`,
      "--permission",
      "--allow-worker",
      `--allow-fs-read=${appFolder}`,
      `--allow-fs-read=${realpathSync(appFolder)}`,
    ],
    env: {},
    serialization: "advanced",
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  })
  try {
    writeFileSync(`/proc/${String(child.pid)}/oom_score_adj`, "1000")
  } catch {}
  return child
}

export function readSite(
  asked: { readonly html: string; readonly base: string },
  styleOf: StyleOf,
  over: AbortSignal,
  wait = workWait,
): Promise<SiteLook | undefined> {
  if (reads >= mostReads || over.aborted) return Promise.resolve(undefined)
  reads += 1
  let child: ChildProcess | undefined
  let working: NodeJS.Timeout | undefined
  const end = () => child?.kill("SIGKILL")
  process.once("exit", end)
  return new Promise<SiteLook | undefined>((settle) => {
    const give = () => settle(undefined)
    const ask = (next: SiteAsked) => {
      working = setTimeout(give, wait)
      child?.send(next, (error) => {
        if (error !== null) give()
      })
    }
    AbortSignal.any([over, AbortSignal.timeout(wholeWait)]).addEventListener("abort", give, { once: true })
    child = started()
    child.on("error", give)
    child.on("exit", give)
    child.on("message", (said: SiteSaid) => {
      clearTimeout(working)
      if ("look" in said) return settle(said.look)
      void stylesOf(said.sheets, styleOf).then((styles) => ask({ styles }), give)
    })
    ask(asked)
  })
    .catch(() => undefined)
    .finally(() => {
      reads -= 1
      clearTimeout(working)
      process.off("exit", end)
      end()
    })
}
