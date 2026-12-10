import { createServer, type IncomingMessage, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { afterEach, describe, expect, it, vi } from "vitest"
import { readPendingEmail, readPendingNext, rememberNextFromSearch, rememberPendingNext } from "./pending-sign-in-email"
import { askForSignInEmail, startEmailSignIn, submitPendingCode, submitSignInCode } from "./sign-in-requests"

async function requestSignInEmail(apiBase: string, email: string): Promise<string | null> {
  const asked = await askForSignInEmail(apiBase, email)
  return "path" in asked ? asked.path : null
}

type Received = { method: string | undefined; path: string | undefined; body: unknown }

let server: Server | undefined

async function startApi(status: number, answer?: object): Promise<{ base: string; received: Received[] }> {
  const received: Received[] = []
  server = createServer(async (request: IncomingMessage, response) => {
    const chunks: Buffer[] = []
    for await (const chunk of request) {
      chunks.push(chunk as Buffer)
    }
    received.push({ method: request.method, path: request.url, body: JSON.parse(Buffer.concat(chunks).toString()) })
    response.writeHead(status, { "content-type": "application/json" })
    response.end(JSON.stringify(answer ?? { ok: status < 300 }))
  })
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as AddressInfo
  return { base: `http://127.0.0.1:${port}`, received }
}

function stubSessionStorage(): void {
  const entries = new Map<string, string>()
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  })
}

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()))
  server = undefined
})

describe("requestSignInEmail", () => {
  it("posts the email as JSON to /sign-in/email and goes to the check page on 202", async () => {
    const api = await startApi(202)
    const destination = await requestSignInEmail(api.base, "ada@example.com")
    expect(api.received).toEqual([{ method: "POST", path: "/sign-in/email", body: { email: "ada@example.com" } }])
    expect(destination).toBe("/sign-in/check")
  })

  it("opens the sign-in link itself when a server with no mail service hands it back on localhost", async () => {
    const link = "http://localhost:3000/sign-in/link?token=abc"
    const api = await startApi(202, { ok: true, link })
    expect(await requestSignInEmail(api.base, "ada@example.com")).toBe(link)
  })

  it("goes to the check page that points at the server log when a server with no mail service kept the link there", async () => {
    const api = await startApi(202, { ok: true, mailInLog: true })
    expect(await requestSignInEmail(api.base, "ada@example.com")).toBe("/sign-in/check?log")
  })

  it.each([{ link: "https://elsewhere.example/steal" }, { link: 4 }, { link: "not a url" }, { mailInLog: "yes" }])(
    "goes to the check page when the answer holds no sign-in link (%o)",
    async (answer) => {
      const api = await startApi(202, { ok: true, ...answer })
      expect(await requestSignInEmail(api.base, "ada@example.com")).toBe("/sign-in/check")
    },
  )

  it("says the sign-in mail is busy when the API caps it, with the minutes to wait when the API gives them", async () => {
    const api = await startApi(429, { ok: false, refusal: "busy" })
    expect(await askForSignInEmail(api.base, "ada@example.com")).toEqual({ failure: "busy" })
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()))
    const timed = await startApi(429, { ok: false, refusal: "busy", minutes: 12 })
    expect(await askForSignInEmail(timed.base, "ada@example.com")).toEqual({ failure: "busy", minutes: 12 })
  })

  it.each([400, 500])("stays on the page on %i", async (status) => {
    const api = await startApi(status)
    expect(await requestSignInEmail(api.base, "ada@example.com")).toBeNull()
  })

  it("stays on the page when the API is unreachable", async () => {
    expect(await requestSignInEmail("http://127.0.0.1:1", "ada@example.com")).toBeNull()
  })
})

describe("submitSignInCode", () => {
  it("posts the email and code to /sign-in/code and goes to the app origin plus the remembered path on 200", async () => {
    const api = await startApi(200)
    const destination = await submitSignInCode(
      api.base,
      "https://app.airdesign.app",
      "ada@example.com",
      "123456",
      "/deck/abc?x=1",
    )
    expect(api.received).toEqual([
      { method: "POST", path: "/sign-in/code", body: { email: "ada@example.com", code: "123456" } },
    ])
    expect(destination).toBe("https://app.airdesign.app/deck/abc?x=1")
  })

  it("goes to the path alone when the app origin is unset", async () => {
    const api = await startApi(200)
    expect(await submitSignInCode(api.base, undefined, "ada@example.com", "123456", "/deck/abc?x=1")).toBe(
      "/deck/abc?x=1",
    )
  })

  it.each(["//evil.example", "https://evil.example", "/\\evil", null])(
    "goes to the app root for the remembered value %s",
    async (next) => {
      const api = await startApi(200)
      expect(await submitSignInCode(api.base, "https://app.airdesign.app", "ada@example.com", "123456", next)).toBe(
        "https://app.airdesign.app/",
      )
    },
  )

  it.each([400, 401, 500])("stays on the page on %i", async (status) => {
    const api = await startApi(status)
    expect(await submitSignInCode(api.base, "https://app.airdesign.app", "ada@example.com", "123456", "/")).toBeNull()
  })
})

describe("startEmailSignIn", () => {
  it("remembers the email before going to the check page on 202", async () => {
    stubSessionStorage()
    const api = await startApi(202)
    const went: { path: string; remembered: string | null }[] = []
    await startEmailSignIn(api.base, "ada@example.com", (path) => went.push({ path, remembered: readPendingEmail() }))
    expect(went).toEqual([{ path: "/sign-in/check", remembered: "ada@example.com" }])
  })

  it.each([400, 500])("remembers nothing and does not go anywhere on %i", async (status) => {
    stubSessionStorage()
    const api = await startApi(status)
    const went: string[] = []
    await startEmailSignIn(api.base, "ada@example.com", (path) => went.push(path))
    expect(went).toEqual([])
    expect(readPendingEmail()).toBeNull()
  })

  it("ignores a second submit while the first is in flight", async () => {
    stubSessionStorage()
    const api = await startApi(202)
    const went: string[] = []
    const go = (path: string) => went.push(path)
    await Promise.all([
      startEmailSignIn(api.base, "ada@example.com", go),
      startEmailSignIn(api.base, "ada@example.com", go),
    ])
    expect(api.received).toHaveLength(1)
    expect(went).toEqual(["/sign-in/check"])
  })

  it("accepts a new submit once the first has finished", async () => {
    stubSessionStorage()
    const api = await startApi(202)
    await startEmailSignIn(api.base, "ada@example.com", () => undefined)
    await startEmailSignIn(api.base, "ada@example.com", () => undefined)
    expect(api.received).toHaveLength(2)
  })

  it.each([
    [400, "refused"],
    [500, "failed"],
  ])("calls onFail and does not navigate when the API answers %i", async (status, why) => {
    stubSessionStorage()
    const api = await startApi(status)
    const went: string[] = []
    const failures: string[] = []
    await startEmailSignIn(
      api.base,
      "ada@example.com",
      (path) => went.push(path),
      (failure) => failures.push(failure),
    )
    expect(failures).toEqual([why])
    expect(went).toEqual([])
  })

  it.each(["", "a@b", "a@b.c", "a!b@c.co", "a b@c.co"])(
    "refuses %j on the page as the API would, and posts nothing",
    async (address) => {
      stubSessionStorage()
      const api = await startApi(202)
      const failures: string[] = []
      await startEmailSignIn(
        api.base,
        address,
        () => undefined,
        (failure) => failures.push(failure),
      )
      expect(failures).toEqual(["refused"])
      expect(api.received).toEqual([])
    },
  )

  it("sends and remembers an address the way the API stores it", async () => {
    stubSessionStorage()
    const api = await startApi(202)
    await startEmailSignIn(api.base, " Ada@Example.COM ", () => undefined)
    expect(api.received.map((request) => request.body)).toEqual([{ email: "ada@example.com" }])
    expect(readPendingEmail()).toBe("ada@example.com")
  })

  it("calls onFail when the API cannot be reached", async () => {
    stubSessionStorage()
    const failures: string[] = []
    await startEmailSignIn(
      "http://127.0.0.1:1",
      "ada@example.com",
      () => undefined,
      (failure) => failures.push(failure),
    )
    expect(failures).toEqual(["failed"])
  })
})

describe("rememberNextFromSearch", () => {
  it("remembers the next path with its query", () => {
    stubSessionStorage()
    rememberNextFromSearch("?next=%2Fdeck%2Fabc%3Fx%3D1")
    expect(readPendingNext()).toBe("/deck/abc?x=1")
  })

  it("clears the remembered path when the search has no next", () => {
    stubSessionStorage()
    rememberPendingNext("/deck/abc?x=1")
    rememberNextFromSearch("")
    expect(readPendingNext()).toBeNull()
  })
})

describe("submitPendingCode", () => {
  it("posts the remembered email and goes to the app origin plus the remembered path on 200", async () => {
    stubSessionStorage()
    vi.stubEnv("PUBLIC_APP_ORIGIN", "https://app.airdesign.app")
    sessionStorage.setItem("airdesign.pending-sign-in-email", "ada@example.com")
    rememberNextFromSearch("?next=%2Fdeck%2Fabc%3Fx%3D1")
    const api = await startApi(200)
    expect(await submitPendingCode(api.base, "123456")).toBe("https://app.airdesign.app/deck/abc?x=1")
    expect(api.received).toEqual([
      { method: "POST", path: "/sign-in/code", body: { email: "ada@example.com", code: "123456" } },
    ])
  })

  it("stays on the page and posts nothing when no email is remembered", async () => {
    stubSessionStorage()
    const api = await startApi(200)
    expect(await submitPendingCode(api.base, "123456")).toBeNull()
    expect(api.received).toEqual([])
  })
})
