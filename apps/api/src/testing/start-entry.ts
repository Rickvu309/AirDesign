import { spawn, type ChildProcess } from "node:child_process"
import path from "node:path"

import { ask } from "./harness.js"

const entry = path.join(process.cwd(), "apps/api/src/start.ts")
const sourceHooks = path.join(process.cwd(), "apps/api/src/source-hooks.ts")
const requestedPort = "8080"
const compileCache = path.join(process.cwd(), "node_modules/.cache/airdesign-api-compile")

const reportPort = `
import net from "node:net"
const listen = net.Server.prototype.listen
net.Server.prototype.listen = function (requested, ...rest) {
  this.once("listening", () => {
    process.stdout.write("listening " + String(this.address().port) + " requested " + String(requested) + "\\n")
  })
  return listen.call(this, 0, ...rest)
}
`

export const childEnvFrom =
  (own: NodeJS.ProcessEnv) =>
  (values: Record<string, string | undefined>): NodeJS.ProcessEnv => {
    const env: NodeJS.ProcessEnv = {
      ...own,
      PUBLIC_ORIGIN: "https://app.example",
      SITE_ORIGIN: "https://site.example",
      MCP_RESOURCE: "https://mcp.example/mcp",
      RESEND_API_KEY: "test-key",
      RESEND_FROM: "sign-in@localhost",
      FONT_LIBRARY: "off",
      PORT: requestedPort,
      NODE_COMPILE_CACHE: compileCache,
    }
    delete env.FORCE_COLOR
    delete env.NO_COLOR
    delete env.COOKIE_DOMAIN
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) delete env[name]
      else env[name] = value
    }
    return env
  }

export function spawnEntry(env: NodeJS.ProcessEnv, args: string[] = []): ChildProcess {
  return spawn(
    process.execPath,
    ["--import", sourceHooks, `--import=data:text/javascript,${encodeURIComponent(reportPort)}`, ...args, entry],
    {
      cwd: process.cwd(),
      env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  )
}

export async function stopped(child: ChildProcess): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve, reject) => {
    let stderr = ""
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on("error", reject)
    child.on("exit", (code) => resolve({ code, stderr }))
  })
}

export function reportedPort(child: ChildProcess): Promise<{ readonly port: number; readonly requested: number }> {
  return new Promise((resolve, reject) => {
    let out = ""
    let stderr = ""
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.stdout?.on("data", (chunk: Buffer) => {
      out += chunk.toString()
      const line = /^listening (\d+) requested (\d+)$/m.exec(out)
      if (line !== null) resolve({ port: Number(line[1]), requested: Number(line[2]) })
    })
    child.on("exit", (code) => {
      reject(new Error(`start exited ${String(code)} before it listened: ${stderr}`))
    })
  })
}

export async function untilHealth(port: number, child: ChildProcess): Promise<void> {
  let stderr = ""
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString()
  })
  for (let tries = 0; tries < 250; tries += 1) {
    if (child.exitCode !== null) throw new Error(`start exited ${child.exitCode}: ${stderr}`)
    try {
      const response = await ask(`http://127.0.0.1:${String(port)}`, "GET", "/health")
      if (response.status === 200) return
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error(`health did not answer: ${stderr}`)
}

export function printed(child: ChildProcess, line: RegExp): Promise<RegExpExecArray> {
  return new Promise((resolve, reject) => {
    let out = ""
    child.stdout?.on("data", (chunk: Buffer) => {
      out += chunk.toString()
      const found = line.exec(out)
      if (found !== null) resolve(found)
    })
    child.on("exit", (code) => reject(new Error(`start exited ${String(code)} before it printed ${String(line)}`)))
  })
}
