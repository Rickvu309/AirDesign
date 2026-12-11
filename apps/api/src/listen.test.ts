import { spawn, type ChildProcess } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { once } from "node:events"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { request } from "node:http"
import { connect, createServer } from "node:net"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { airaRoutes, signInRoutes } from "@airdesign/catalog"

import { ask, browser, cookieFrom, postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"
import { settings, type Setting } from "./platform/settings-table.js"

const entry = path.join(process.cwd(), "apps/api/src/start.ts")
const sourceHooks = path.join(process.cwd(), "apps/api/src/source-hooks.ts")
const requestedPort = "8080"
const compileCache = path.join(process.cwd(), "node_modules/.cache/airdesign-api-compile")

function closedPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.on("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      if (address === null || typeof address === "string") {
        server.close()
        reject(new Error("port"))
        return
      }
      const { port } = address
      server.close((error) => {
        if (error) reject(error)
        else resolve(port)
      })
    })
  })
}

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

const resendStub = `
globalThis.fetch = async (address, init) => {
  const sent = String(address) === "https://api.resend.com/emails" && init.headers.authorization === "Bearer test-key"
  return new Response("{}", { status: sent && JSON.parse(init.body).from === "sign-in@localhost" ? 200 : 500 })
}
`

function childEnv(values: Record<string, string | undefined>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PUBLIC_ORIGIN: "https://app.example",
    SITE_ORIGIN: "https://site.example",
    MCP_RESOURCE: "https://mcp.example/mcp",
    RESEND_API_KEY: "test-key",
    RESEND_FROM: "sign-in@localhost",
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

function spawnEntry(env: NodeJS.ProcessEnv, args: string[] = []): ChildProcess {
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

async function stopped(child: ChildProcess): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve, reject) => {
    let stderr = ""
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on("error", reject)
    child.on("exit", (code) => resolve({ code, stderr }))
  })
}

function reportedPort(child: ChildProcess): Promise<{ readonly port: number; readonly requested: number }> {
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

function holdWatch(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1")
    const fail = (error: Error) => {
      socket.destroy()
      reject(error)
    }
    socket.once("error", fail)
    socket.once("connect", () => {
      socket.off("error", fail)
      socket.on("error", () => undefined)
      socket.write("POST /doom/since HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 100000\r\n\r\n")
      resolve()
    })
  })
}

async function untilHealth(port: number, child: ChildProcess): Promise<void> {
  const started = Date.now()
  let stderr = ""
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString()
  })
  for (;;) {
    if (child.exitCode !== null) throw new Error(`start exited ${child.exitCode}: ${stderr}`)
    try {
      const response = await ask(`http://127.0.0.1:${String(port)}`, "GET", "/health")
      if (response.status === 200) return
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    if (Date.now() - started > 5000) throw new Error(`health did not answer: ${stderr}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

describe("start entry", () => {
  let child: ChildProcess | undefined

  afterEach(async () => {
    const started = child
    child = undefined
    if (started === undefined || started.exitCode !== null || started.signalCode !== null) return
    const exited = once(started, "exit")
    started.kill()
    await exited
  })

  it("starts on a port and answers a sign-in request", async () => {
    const info = await postgresInfo()
    const preload = path.join(os.tmpdir(), "airdesign-resend-listen.mjs")
    await mkdir(path.dirname(preload), { recursive: true })
    await writeFile(preload, ['globalThis.fetch = async () => new Response("{}", { status: 200 })', ""].join("\n"))
    const email = `person${randomBytes(4).toString("hex")}@example.com`
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
        RESEND_API_KEY: "test-key",
        RESEND_FROM: "sign-in@localhost",
      }),
      ["--import", preload],
    )
    const { port } = await reportedPort(child)
    await untilHealth(port, child)
    const response = await ask(`http://127.0.0.1:${String(port)}`, "POST", "/sign-in/email", { email })
    expect(response.status).toBe(202)
    expect(response.json).toEqual({ ok: true })
  }, 20_000)

  it("asks to listen on the port in PORT", async () => {
    const info = await postgresInfo()
    child = spawnEntry(
      childEnv({
        PORT: "8123",
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
      }),
    )
    const { requested } = await reportedPort(child)
    expect(requested).toBe(8123)
  }, 20_000)

  it("holds the port it reports, so no other server can take it", async () => {
    const info = await postgresInfo()
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
      }),
    )
    const { port } = await reportedPort(child)
    const taker = createServer()
    const taken = await new Promise<string>((resolve) => {
      taker.once("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? "none"))
      taker.listen(port, "127.0.0.1", () => resolve("bound"))
    })
    taker.close()
    expect(taken).toBe("EADDRINUSE")
  }, 20_000)

  describe("API_HOSTS", () => {
    const token = randomBytes(16).toString("hex")
    beforeAll(async () => {
      const info = await postgresInfo()
      const pool = openPool(info.session, "start-hosts")
      const email = `hosts${randomBytes(4).toString("hex")}@example.com`
      try {
        await pool.query("insert into session.account (email) values ($1)", [email])
        await pool.query("insert into session.access (token, email, issued) values ($1, $2, now())", [
          createHash("sha256").update(token).digest("hex"),
          email,
        ])
      } finally {
        await pool.end()
      }
    })

    const statusFor = async (port: number, host: string): Promise<number> =>
      new Promise((resolve, reject) => {
        const payload = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
        const req = request(
          {
            hostname: "127.0.0.1",
            port,
            path: "/mcp",
            method: "POST",
            headers: {
              host,
              cookie: `airdesign.session=${token}`,
              "content-type": "application/json",
              accept: "application/json, text/event-stream",
              "content-length": String(Buffer.byteLength(payload)),
            },
          },
          (res) => {
            res.resume()
            res.on("end", () => resolve(res.statusCode ?? 0))
          },
        )
        req.on("error", reject)
        req.end(payload)
      })
    const started = async (hosts: string | undefined): Promise<number> => {
      const info = await postgresInfo()
      child = spawnEntry(
        childEnv({
          SESSION_DATABASE_URL: info.session,
          DECK_DATABASE_URL: info.deck,
          LISTEN_DATABASE_URL: info.listen,
          RESEND_API_KEY: "test-key",
          RESEND_FROM: "sign-in@localhost",
          API_HOSTS: hosts,
        }),
      )
      const { port } = await reportedPort(child)
      await untilHealth(port, child)
      return port
    }

    it("serves mcp only on the named hosts", async () => {
      const port = await started(" MCP.AirDesign.App, ,api.airdesign.app, ")
      expect(await statusFor(port, "mcp.airdesign.app")).toBe(200)
      expect(await statusFor(port, "MCP.AIRDESIGN.APP")).toBe(200)
      expect(await statusFor(port, "api.airdesign.app")).toBe(200)
      expect(await statusFor(port, "localhost")).toBe(403)
    }, 20_000)

    it("serves mcp on localhost when the setting is absent", async () => {
      const port = await started(undefined)
      expect(await statusFor(port, "localhost")).toBe(200)
      expect(await statusFor(port, "mcp.airdesign.app")).toBe(403)
    }, 20_000)
  })

  it("answers health when the database cannot be reached", async () => {
    const closed = await closedPort()
    const database = `postgres://closed:closed@127.0.0.1:${String(closed)}/api`
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: database,
        DECK_DATABASE_URL: database,
        LISTEN_DATABASE_URL: database,
      }),
    )
    const { port } = await reportedPort(child)
    await untilHealth(port, child)
    const health = await ask(`http://127.0.0.1:${String(port)}`, "GET", "/health")
    const opened = await ask(`http://127.0.0.1:${String(port)}`, "POST", "/decks/list", {}, "airdesign.session=missing")
    expect(health.status).toBe(200)
    expect(health.json).toEqual({ ok: true })
    expect(opened.status).not.toBe(200)
  }, 20_000)

  it("exits when a database url is missing", async () => {
    const info = await postgresInfo()
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: undefined,
        LISTEN_DATABASE_URL: info.listen,
      }),
    )
    const result = await stopped(child)
    child = undefined
    expect(result.code).toBe(1)
    expect(result.stderr).toMatch(/^DECK_DATABASE_URL is missing: set it to .+\.\n$/)
    for (const url of [info.session, info.listen]) {
      expect(result.stderr.includes(url)).toBe(false)
      const parsed = new URL(url)
      expect(result.stderr.includes(decodeURIComponent(parsed.username))).toBe(false)
      expect(result.stderr.includes(decodeURIComponent(parsed.password))).toBe(false)
    }
  }, 20_000)

  it("exits with one line naming a setting that has a value", async () => {
    const info = await postgresInfo()
    child = spawnEntry(
      childEnv({
        PORT: "abc",
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
      }),
    )
    const result = await stopped(child)
    child = undefined
    expect(result.code).toBe(1)
    expect(result.stderr).toBe("PORT is not a port: set it to a port number from 1 to 65535, such as 3000.\n")
  }, 20_000)

  it("exits on SIGINT", async () => {
    const info = await postgresInfo()
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
      }),
    )
    const { port } = await reportedPort(child)
    await untilHealth(port, child)
    const done = stopped(child)
    child.kill("SIGINT")
    const result = await done
    child = undefined
    expect(result.code).toBe(0)
  }, 20_000)

  it("exits on SIGTERM", async () => {
    const info = await postgresInfo()
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
      }),
    )
    const { port } = await reportedPort(child)
    await untilHealth(port, child)
    await holdWatch(port)
    const started = Date.now()
    const done = stopped(child)
    child.kill("SIGTERM")
    const result = await done
    child = undefined
    expect(result.code).toBe(0)
    expect(Date.now() - started).toBeLessThan(5000)
  }, 20_000)

  it("sends the sign-in mail through resend", async () => {
    const info = await postgresInfo()
    const email = `person${randomBytes(4).toString("hex")}@example.com`
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
      }),
      [`--import=data:text/javascript,${encodeURIComponent(resendStub)}`],
    )
    const { port } = await reportedPort(child)
    await untilHealth(port, child)
    const response = await ask(`http://127.0.0.1:${String(port)}`, "POST", "/sign-in/email", { email })
    expect(response.status).toBe(202)
  }, 20_000)

  it("keeps every hosted limit when started with only what Railway sets, never the self-host defaults", async () => {
    const info = await postgresInfo()
    const ownServer = (settings as readonly Setting[]).filter((each) => each.ownServer !== undefined)
    expect(ownServer.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        "AIRA_WEEKLY_ALLOWANCE",
        "AIRA_WEEKLY_CEILING",
        "AIRA_COUNTRY_CHECK",
        "ACCOUNT_DECKS",
        "ACCOUNT_STORAGE_GB",
      ]),
    )
    const stem = path.join(os.tmpdir(), `airdesign-hosted-${randomBytes(4).toString("hex")}`)
    const preload = `${stem}.mjs`
    const capture = `${stem}.json`
    await writeFile(
      preload,
      [
        'import { writeFileSync } from "node:fs"',
        "globalThis.fetch = async (_url, init) => {",
        `  writeFileSync(${JSON.stringify(capture)}, String(init.body))`,
        '  return new Response("{}", { status: 200 })',
        "}",
        "",
      ].join("\n"),
    )
    try {
      child = spawnEntry(
        childEnv({
          ...Object.fromEntries(ownServer.map(({ name }) => [name, undefined])),
          SESSION_DATABASE_URL: info.session,
          DECK_DATABASE_URL: info.deck,
          LISTEN_DATABASE_URL: info.listen,
          FORWARD_SECRET: "forward-secret-not-real",
          AIRA_ANTHROPIC_KEY: "test-key-not-real",
          AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef",
          RAILWAY_ENVIRONMENT_NAME: "production",
          RAILWAY_GIT_COMMIT_SHA: "4acc95d3ec",
        }),
        ["--import", preload],
      )
      const { port } = await reportedPort(child)
      await untilHealth(port, child)
      const base = `http://127.0.0.1:${String(port)}`
      const person = browser()
      const email = `hosted${randomBytes(4).toString("hex")}@example.com`
      expect((await person.ask(base, "POST", signInRoutes.email.path, { email })).status).toBe(202)
      const posted = JSON.parse(await readFile(capture, "utf8")) as { readonly text: string }
      const { code } = readSignInMail(posted.text)
      expect((await person.ask(base, "POST", signInRoutes.code.path, { email, code })).status).toBe(200)
      const usage = await person.ask(base, airaRoutes.usage.method, airaRoutes.usage.path, {})
      expect(usage.json).toMatchObject({ ok: true, off: false, countryCheck: true, usage: { used: 0, allowed: 4 } })
    } finally {
      await rm(preload, { force: true })
      await rm(capture, { force: true })
    }
  }, 20_000)

  it("starts with an empty cookie domain", async () => {
    const info = await postgresInfo()
    child = spawnEntry(
      childEnv({
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
        COOKIE_DOMAIN: "",
      }),
    )
    const { port } = await reportedPort(child)
    await untilHealth(port, child)
    const health = await ask(`http://127.0.0.1:${String(port)}`, "GET", "/health")
    expect(health.status).toBe(200)
    expect(health.json).toEqual({ ok: true })
  }, 20_000)

  it("sets the cookie domain and link origin from the environment", async () => {
    const info = await postgresInfo()
    const stem = path.join(os.tmpdir(), `airdesign-resend-${randomBytes(4).toString("hex")}`)
    const preload = `${stem}.mjs`
    const capture = `${stem}.json`
    await mkdir(path.dirname(preload), { recursive: true })
    await writeFile(
      preload,
      [
        'import { writeFileSync } from "node:fs"',
        "globalThis.fetch = async (_url, init) => {",
        `  writeFileSync(${JSON.stringify(capture)}, String(init.body))`,
        '  return new Response("{}", { status: 200 })',
        "}",
        "",
      ].join("\n"),
    )
    const email = `person${randomBytes(4).toString("hex")}@example.com`
    try {
      child = spawnEntry(
        childEnv({
          SESSION_DATABASE_URL: info.session,
          DECK_DATABASE_URL: info.deck,
          LISTEN_DATABASE_URL: info.listen,
          RESEND_API_KEY: "test-key",
          RESEND_FROM: "sign-in@localhost",
          PUBLIC_ORIGIN: "https://link.example",
          SITE_ORIGIN: "https://home.example",
          COOKIE_DOMAIN: "link.example",
        }),
        ["--import", preload],
      )
      const { port } = await reportedPort(child)
      await untilHealth(port, child)
      const base = `http://127.0.0.1:${String(port)}`
      const response = await ask(base, "POST", "/sign-in/email", { email })
      expect(response.status).toBe(202)
      expect(response.headers["set-cookie"]?.[0]).toContain("Domain=link.example")
      const posted = JSON.parse(await readFile(capture, "utf8")) as { readonly text: string }
      const { link } = readSignInMail(posted.text)
      expect(link.startsWith("https://link.example/sign-in/link?token=")).toBe(true)
      const url = new URL(link)
      const opened = await ask(base, "GET", `${url.pathname}${url.search}`, undefined, cookieFrom(response.headers))
      expect(opened.status).toBe(302)
      expect(opened.headers.location).toBe("/")
      expect(opened.headers["set-cookie"]?.[0]).toContain("; Domain=link.example")
      const used = await ask(base, "GET", `${url.pathname}${url.search}`)
      expect(used.headers.location).toBe("https://home.example/sign-in/expired")
    } finally {
      await rm(preload, { force: true })
      await rm(capture, { force: true })
    }
  }, 20_000)
})
