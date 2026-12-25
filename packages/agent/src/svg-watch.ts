import { Worker } from "node:worker_threads"

const lookMs = 500

const watcher = `const { workerData: parent } = require("node:worker_threads")
setInterval(() => process.ppid === parent || process.kill(process.pid, "SIGKILL"), ${String(lookMs)})`

export function endWithParent(): void {
  const parent = Number(process.argv[2])
  new Worker(watcher, { eval: true, execArgv: [], workerData: parent }).unref()
  process.on("disconnect", () => process.exit(0))
}
