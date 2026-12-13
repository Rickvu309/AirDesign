import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import { Worker } from "node:worker_threads"
import * as doom from "@airdesign/doom"
import { studioPrints } from "@airdesign/taste"

import type { PrintAnswer, PrintAsk } from "./studio-print-worker.js"

const workerFile = new URL(`./studio-print-worker${extname(fileURLToPath(import.meta.url))}`, import.meta.url)

type Kept = Parameters<typeof studioPrints.kept>[0]

let worker: Worker | undefined
let asked = 0
const waiting = new Map<number, (prints: Kept) => void>()

function started(): Worker {
  if (worker !== undefined) return worker
  const made = new Worker(workerFile)
  made.unref()
  made.on("message", ({ id, prints }: PrintAnswer) => {
    waiting.get(id)?.(prints as Kept)
    waiting.delete(id)
    if (waiting.size === 0) made.unref()
  })
  const ended = () => {
    if (worker === made) worker = undefined
    for (const settle of waiting.values()) settle([])
    waiting.clear()
  }
  made.on("error", ended)
  made.on("exit", ended)
  worker = made
  return made
}

const studioOf = (props: unknown) =>
  typeof props === "object" &&
  props !== null &&
  "studio" in props &&
  typeof props.studio === "object" &&
  props.studio !== null &&
  Object.keys(props.studio).length > 0

function printed(props: unknown, deck: unknown): Promise<Kept> {
  return new Promise<Kept>((resolve) => {
    const id = (asked += 1)
    waiting.set(id, resolve)
    const ask: PrintAsk = { id, props, deck }
    const painter = started()
    painter.ref()
    painter.postMessage(ask)
  })
}

export async function printedAhead(name: unknown, view: doom.Doom, ...scenes: readonly unknown[]): Promise<void> {
  const studios = scenes.filter(studioOf)
  if (name !== "figure" || studios.length === 0) return
  const { theme, size, values } = doom.deckOf(view)
  for (const props of studios) studioPrints.kept(await printed(props, { theme, size, values }))
}
