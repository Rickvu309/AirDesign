import { existsSync, readFileSync } from "node:fs"
import { createServer, type IncomingMessage, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { fileURLToPath } from "node:url"

import { serveFront, shelf } from "./front.js"
import { runBootstrap, runSetup } from "./platform/provision.js"
import {
  machineAddresses,
  peerHeaders,
  selfHostEnvironment,
  selfHostRefusal,
} from "./platform/self-host-environment.js"
import { readStartSettings } from "./platform/start-settings.js"
import { routes } from "./server.js"
import { exitOnCrash } from "./signals/signals.js"
import { startApi, stopBound } from "./start-api.js"
import { readyLines } from "./self-host-lines.js"

function write(stream: "stdout" | "stderr", line: string): void {
  process[stream].write(`${line}\n`)
}

function refuse(line: string): never {
  write("stderr", line)
  process.exit(1)
}

function listen(server: Server, port: number, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, host, () => resolve((server.address() as AddressInfo).port))
  })
}

const env = selfHostEnvironment(process.env)
const settings = selfHostRefusal(env) ?? readStartSettings(env)
if ("refusal" in settings) refuse(settings.refusal)
if ((await runBootstrap(env, write)) !== 0) process.exit(1)
if ((await runSetup(env, write)) !== 0) process.exit(1)
const started = startApi(env, write)
if ("refusal" in started) refuse(started.refusal)
const running = started

const crashed = exitOnCrash(running.track)
process.on("uncaughtException", crashed)
process.on("unhandledRejection", crashed)

const routeTable = "/proc/net/route"
const slowUpload = 3_600_000
running.server.requestTimeout = slowUpload
const machine = machineAddresses(existsSync(routeTable) ? readFileSync(routeTable, "utf8") : "")
const door = {
  web: shelf(fileURLToPath(new URL("../../web/dist", import.meta.url))),
  site: shelf(fileURLToPath(new URL("../../site/dist", import.meta.url))),
  apiPaths: new Set(routes.map((route) => route.path)),
  api: {
    port: await listen(running.server, 0, "127.0.0.1"),
    headers: (req: IncomingMessage) =>
      peerHeaders(machine, settings.forwardSecret ?? "", req.socket.remoteAddress, req.headers),
  },
}
const front = createServer({ requestTimeout: slowUpload }, (req, res) => serveFront(door, req, res))

const frontBound = 3_000
let stopping = false
function stop(): void {
  if (stopping) return
  stopping = true
  const force = setTimeout(() => process.exit(0), stopBound)
  const answered = new Promise<void>((resolve) => front.close(() => resolve()))
  void running
    .stop()
    .finally(() => Promise.race([answered, new Promise((resolve) => setTimeout(resolve, frontBound))]))
    .catch(() => undefined)
    .finally(() => {
      clearTimeout(force)
      process.exit(0)
    })
}
process.on("SIGTERM", stop)
process.on("SIGINT", stop)

try {
  await listen(front, settings.port, process.argv[2] ?? settings.listenHost)
} catch {
  refuse(`PORT ${String(settings.port)} is taken: set PORT to a free port.`)
}
for (const line of readyLines(settings)) write("stdout", line)
