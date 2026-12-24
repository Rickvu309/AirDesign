import { exitOnCrash } from "./signals/signals.js"
import { startedLine } from "./health-route.js"
import { startApi, stopBound } from "./start-api.js"

const started = startApi(process.env, (stream, line) => process[stream].write(`${line}\n`))

if ("refusal" in started) {
  process.stderr.write(`${started.refusal}\n`)
  process.exit(1)
}

const running = started
const crashed = exitOnCrash(running.track)
process.on("uncaughtException", crashed)
process.on("unhandledRejection", crashed)

let stopping = false
function stop(): void {
  if (stopping) return
  stopping = true
  const force = setTimeout(() => {
    process.exit(0)
  }, stopBound)
  void running
    .stop()
    .catch(() => undefined)
    .finally(() => {
      clearTimeout(force)
      process.exit(0)
    })
}

process.on("SIGTERM", stop)
process.on("SIGINT", stop)
const { port, commit } = running
running.server.listen(port, running.host, () => process.stdout.write(startedLine({ port, commit })))
