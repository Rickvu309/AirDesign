import { spawn } from "node:child_process"

import type { ChildSetup, PhotoAsk, PhotoDone } from "../photo-wire.ts"

const setup = JSON.parse(process.argv[2] ?? "") as ChildSetup

const send = (done: PhotoDone) => process.send?.(done)
const tool = () => spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" }).pid

process.on("disconnect", () => process.exit(0))

process.on("message", (ask: PhotoAsk) => {
  const order = Buffer.from(ask.image).toString()
  if (order === "die") process.exit(1)
  if (order === "hang") return
  if (order === "tool")
    send({ png: Buffer.from(JSON.stringify({ order: String(tool()), model: setup.model, pid: process.pid, env: {} })) })
  else if (order === "fail") send({ failed: "planted" })
  else send({ png: Buffer.from(JSON.stringify({ order, model: setup.model, pid: process.pid, env: process.env })) })
})
