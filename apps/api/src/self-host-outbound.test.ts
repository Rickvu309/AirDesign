import { scriptOf } from "@airdesign/agent/testing/evals"
import { createHash, randomBytes } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import type { AddressInfo } from "node:net"
import { Socket } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import {
  airaRoutes,
  deckExportRoute,
  deckRoutes,
  doomRoutes,
  feedbackRoute,
  mcpRoutes,
  oauthRoutes,
  signInRoutes,
  waitlistRoutes,
} from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask, askForm, cookieFrom, postgresInfo, verifierPair } from "./testing/harness.js"
import { readLoggedSignInMail } from "./account/testing/read-sign-in-mail.js"
import { startApi, type Started } from "./start-api.js"
import { envExample, settings } from "./platform/settings-table.js"
import { selfHostEnvironment } from "./platform/self-host-environment.js"
import { readStartSettings } from "./platform/start-settings.js"

const databaseNames = new Set<string>(settings.filter(({ group }) => group === "Database").map(({ name }) => name))
const exampleSettings = Object.fromEntries(
  envExample()
    .split("\n")
    .map((line) => /^([A-Z0-9_]+)=(.*)$/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null && !databaseNames.has(match[1] ?? ""))
    .map((match) => [match[1], match[2]]),
)

type Attempt = { readonly host: string; readonly port: number }

const localNames = new Set(["localhost", "127.0.0.1", "::1", "::ffff:127.0.0.1", "[::1]"])
const fontLibrary = "raw.githubusercontent.com"
const own = "http://localhost:3000"

function guardSockets(): { readonly attempts: Attempt[]; readonly restore: () => void } {
  const attempts: Attempt[] = []
  const original = Socket.prototype.connect
  const guarded = function (this: Socket, ...args: unknown[]) {
    const first = args[0]
    const options = (Array.isArray(first) ? first[0] : first) as unknown
    const target =
      typeof options === "object" && options !== null
        ? (options as { host?: string; port?: number | string; path?: string })
        : typeof options === "number" || (typeof options === "string" && /^[0-9]+$/.test(options))
          ? { port: Number(options), host: typeof args[1] === "string" ? args[1] : "localhost" }
          : { path: String(options) }
    if (target.path === undefined && !localNames.has(String(target.host ?? "localhost").toLowerCase())) {
      attempts.push({ host: String(target.host), port: Number(target.port) })
      process.nextTick(() => this.destroy(new Error(`an outside host was blocked: ${String(target.host)}`)))
      return this
    }
    return Reflect.apply(original, this, args) as Socket
  }
  Socket.prototype.connect = guarded as typeof original
  return {
    attempts,
    restore: () => {
      Socket.prototype.connect = original
    },
  }
}

const links = (value: unknown): string[] =>
  JSON.stringify(value, (key, each: unknown) => (key === "$schema" ? undefined : each)).match(
    /https?:\/\/[^"\s\\]+/g,
  ) ?? []

function loggedLink(lines: readonly string[], email: string): string {
  const mail = lines.findLast((line) => line.includes(`this mail to ${email} is shown here`)) ?? ""
  return readLoggedSignInMail(mail).link
}

async function walk(started: Started, base: string, lines: readonly string[]): Promise<readonly string[]> {
  const seen: string[] = []
  expect((await ask(base, "GET", "/health")).status).toBe(200)
  const email = `stranger${randomBytes(4).toString("hex")}@example.com`
  const asked = await ask(base, "POST", signInRoutes.email.path, { email })
  const link = new URL((asked.json as { link?: string }).link ?? loggedLink(lines, email))
  seen.push(link.href)
  const opened = await ask(base, "GET", `${link.pathname}${link.search}`, undefined, cookieFrom(asked.headers))
  const cookie = cookieFrom(opened.headers) ?? ""
  expect(cookie).not.toBe("")
  const deck = `walk${randomBytes(4).toString("hex")}`
  expect((await ask(base, "POST", doomRoutes.create.path, { deck }, cookie)).status).toBe(200)
  const writes = [
    { node: "t:1", prop: "type", value: "text" },
    { node: "t:1", prop: "parent", value: { id: "s:1", at: "a0" } },
  ]
  const author = { kind: "person", id: "tab" }
  const edit = { once: `walk${randomBytes(4).toString("hex")}`, author, writes }
  expect((await ask(base, "POST", doomRoutes.edit.path, { deck, edit }, cookie)).status).toBe(200)
  const picture = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>',
  )
  const sha256 = createHash("sha256").update(picture).digest("hex")
  const upload = await ask(base, "POST", deckRoutes.mediaUpload.path, { deck, bytes: picture.length, sha256 }, cookie)
  const signed = upload.json as { url: string; headers: Record<string, string> }
  seen.push(signed.url)
  const target = new URL(signed.url)
  const put = await fetch(`${base}${target.pathname}${target.search}`, {
    method: "PUT",
    headers: { "if-none-match": "*" },
    body: picture,
  })
  expect(put.status).toBe(200)
  const read = await ask(base, "POST", deckRoutes.media.path, { deck, sha256 }, cookie)
  expect(read.status).toBe(200)
  seen.push(...links(read.json))
  expect((await ask(base, "POST", feedbackRoute.path, { text: "Works here" }, cookie)).status).toBe(200)
  expect((await ask(base, "POST", deckExportRoute.path, { slides: 1, format: "pdf" }, cookie)).status).toBe(200)
  const usage = await ask(base, airaRoutes.usage.method, airaRoutes.usage.path, {}, cookie)
  expect(usage.json).toMatchObject({ off: true, usage: { allowed: null } })
  const turn = await ask(
    base,
    "POST",
    airaRoutes.turn.path,
    { deck, messages: [{ role: "user", content: "Hi" }] },
    cookie,
  )
  expect(turn.json).toMatchObject({ refusal: "off" })
  const joined = await ask(base, "POST", waitlistRoutes.join.path, { email })
  expect(joined.status).toBe(200)
  const leave = { token: (joined.json as { token: string }).token }
  expect((await ask(base, "POST", waitlistRoutes.leave.path, leave)).json).toEqual({ ok: true })
  for (const discovery of [mcpRoutes.resourceMetadata, mcpRoutes.authorizationMetadata, mcpRoutes.serverCard])
    seen.push(...links((await ask(base, "GET", discovery.path)).json))
  const challenge = await fetch(`${base}${mcpRoutes.mcp.path}`, { method: "POST" })
  seen.push(...(challenge.headers.get("www-authenticate")?.match(/https?:\/\/[^"]+/g) ?? []))
  const callback = "http://127.0.0.1:8124/callback"
  const registered = await ask(base, "POST", oauthRoutes.register.path, { redirect_uris: [callback] })
  const clientId = (registered.json as { client_id: string }).client_id
  const { verifier, challenge: codeChallenge } = verifierPair()
  const approved = await ask(
    base,
    "POST",
    oauthRoutes.approve.path,
    { client_id: clientId, redirect_uri: callback, code_challenge: codeChallenge, code_challenge_method: "S256" },
    cookie,
  )
  const code = new URL((approved.json as { redirect: string }).redirect).searchParams.get("code") ?? ""
  const token = await askForm(base, oauthRoutes.token.path, {
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    client_id: clientId,
    redirect_uri: callback,
  })
  const access = (token.json as { access_token: string }).access_token
  const call = async (body: unknown) => {
    const answer = await fetch(`${base}${mcpRoutes.mcp.path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${access}`,
      },
      body: JSON.stringify(body),
    })
    const text = await answer.text()
    const reply = text.startsWith("{")
      ? text
      : (text.split("\n").find((line) => line.startsWith("data: ")) ?? "").slice(6)
    return JSON.parse(reply) as { result?: { structuredContent?: Record<string, unknown> } }
  }
  const execute = (args: unknown) =>
    call({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "airdesign_execute", arguments: args } })
  seen.push(...links(await call({ jsonrpc: "2.0", id: 1, method: "tools/list" })))
  const made = (await execute({ script: "createDeck()" })).result?.structuredContent as {
    deck: string
    slides: string[]
  }
  const inserted = await execute({
    deck: made.deck,
    script: scriptOf([{ op: "insert", kind: "text", parent: made.slides[0], text: "agent" }]),
  })
  expect(inserted.result?.structuredContent?.ok).toBe(true)
  seen.push(...links((await execute({ deck: made.deck, script: "uploadLink()" })).result))
  await started.track.drain()
  return seen
}

const guard = guardSockets()

afterAll(() => {
  guard.restore()
})

function selfHost(name: string, extra: Record<string, string>, outside: readonly string[]): void {
  describe(name, () => {
    const folders: string[] = []
    let from = 0
    let started: Started | undefined
    let base = ""
    const lines: string[] = []

    beforeAll(async () => {
      const info = await postgresInfo()
      const folder = mkdtempSync(path.join(tmpdir(), "self-host-files-"))
      folders.push(folder)
      from = guard.attempts.length
      const answer = startApi(
        selfHostEnvironment({
          SESSION_DATABASE_URL: info.session,
          DECK_DATABASE_URL: info.deck,
          LISTEN_DATABASE_URL: info.listen,
          FILES_FOLDER: path.join(folder, "files"),
          ...exampleSettings,
          ...extra,
        }),
        (_, line) => lines.push(line),
      )
      if ("refusal" in answer) throw new Error(answer.refusal)
      started = answer
      await new Promise<void>((resolve) => answer.server.listen(0, "127.0.0.1", resolve))
      base = `http://127.0.0.1:${String((answer.server.address() as AddressInfo).port)}`
    })

    afterAll(async () => {
      await started?.stop()
      for (const each of folders) rmSync(each, { recursive: true, force: true })
    })

    it(`signs in, saves, uploads, exports and connects an agent, reaching exactly ${outside.length === 0 ? "no outside host" : outside.join(" and ")}`, async () => {
      if (started === undefined) throw new Error("start")
      const handed = await walk(started, base, lines)
      expect(handed.length).toBeGreaterThan(5)
      expect(handed.filter((each) => !each.startsWith(own))).toEqual([])
      expect(lines.some((line) => line.includes(`${own}${signInRoutes.link.path}?token=`))).toBe(true)
      const hosts = new Set(guard.attempts.slice(from).map(({ host }) => host))
      expect([...hosts].sort()).toEqual([...outside].sort())
    })
  })
}

selfHost("a self-host started with the font library off", { FONT_LIBRARY: "off" }, [])
selfHost("a self-host started with the default settings of .env.example", {}, [fontLibrary])
selfHost(
  "a self-host whose operator sets a PostHog key",
  { POSTHOG_KEY: "phc_test_not_real", AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef" },
  [fontLibrary, "us.i.posthog.com"],
)

describe("a self-host started the README's way, with nothing set but an Aira key", () => {
  it("applies no allowance, shared ceiling, country check or plan limit of the hosted service", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "self-host-readme-"))
    const database = "postgres://test:test@localhost/test"
    const started = readStartSettings(
      selfHostEnvironment({
        SESSION_DATABASE_URL: database,
        DECK_DATABASE_URL: database,
        LISTEN_DATABASE_URL: database,
        FILES_FOLDER: path.join(folder, "files"),
        AIRA_ANTHROPIC_KEY: "test-key-not-real",
      }),
    )
    rmSync(folder, { recursive: true, force: true })
    if ("refusal" in started) throw new Error(started.refusal)
    expect(started.aira.limits).toEqual({
      allowance: Number.POSITIVE_INFINITY,
      countries: false,
      ceiling: Number.POSITIVE_INFINITY,
    })
    expect(started.accountLimits).toMatchObject({ decks: Number.POSITIVE_INFINITY, stored: Number.POSITIVE_INFINITY })
  })
})
