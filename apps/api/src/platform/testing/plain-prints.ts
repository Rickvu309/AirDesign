import { syncBuiltinESMExports } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import threads, { type Transferable, type WorkerOptions } from "node:worker_threads"

const plainWorker = pathToFileURL(
  path.resolve(import.meta.dirname, "../../../../../packages/taste/src/testing/plain-print-worker.ts"),
)
const { Worker: Real } = threads

export function printPlainly(when: () => boolean = () => true): void {
  threads.Worker = class extends Real {
    readonly #prints: boolean
    constructor(file: string | URL, options?: WorkerOptions) {
      const prints = /\/studio-print-worker\.[jt]s$/.test(String(file))
      super(prints ? plainWorker : file, options)
      this.#prints = prints
    }
    override postMessage(message: unknown, moved?: readonly Transferable[]): void {
      super.postMessage(this.#prints ? { ...(message as object), plain: when() } : message, moved)
    }
  }
  syncBuiltinESMExports()
}
