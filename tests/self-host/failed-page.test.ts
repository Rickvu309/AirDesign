import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, expect, it } from "vitest"

import { cleanAddress, keepFailedPage, limits, watch } from "./failed-page.mjs"

const secret = "a3f9c2d71b0e44ee8d5a6c7b9f012345deadbeefcafe"
const cookie = "better-auth.session_token=Zm9vYmFyc2Vzc2lvbg"
const bearer = "Bearer eyJhbGciOiJIUzI1NiJ9.planted.token"
const token = "tok-planted-query-value"
const key = "sk-ant-walk-dummy-not-a-real-key"

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

type Listener = (value: unknown) => void

function fakePage(seen: { address: string; title: string; text: string }) {
  const listeners = new Map<string, Listener[]>()
  return {
    on(name: string, listener: Listener) {
      listeners.set(name, [...(listeners.get(name) ?? []), listener])
    },
    emit(name: string, value: unknown) {
      for (const listener of listeners.get(name) ?? []) listener(value)
    },
    url: () => seen.address,
    title: () => Promise.resolve(seen.title),
    locator: () => ({ innerText: () => Promise.resolve(seen.text) }),
    screenshot: ({ path: file }: { path: string }) => import("node:fs").then((fs) => fs.writeFileSync(file, "png")),
  }
}

function request(method: string, address: string) {
  return { method: () => method, url: () => address, failure: () => ({ errorText: "net::ERR_CONNECTION_REFUSED" }) }
}

async function keepFault(over: { text?: string; log?: string } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "failed-page-"))
  folders.push(dir)
  const page = fakePage({
    address: `http://localhost:3000/d/abc?token=${token}&next=%2Fd%2Fabc`,
    title: "Reload to get the newer version",
    text: over.text ?? "A newer version of AirDesign is ready.\nReload",
  })
  const watching = watch(page)
  page.emit("console", { type: () => "log", text: () => "not an error" })
  page.emit("console", { type: () => "error", text: () => `Failed to load https://x.test/a?token=${token} ${bearer}` })
  page.emit("pageerror", new Error("boom in the page"))
  page.emit("requestfailed", request("GET", `http://localhost:3000/doom/open?token=${token}`))
  page.emit("response", {
    status: () => 503,
    url: () => `http://localhost:3000/api/guest?key=${key}`,
    request: () => ({ method: () => "POST" }),
  })
  for (let again = 0; again < 3; again++) page.emit("requestfailed", request("GET", "http://localhost:3000/again"))
  page.emit("response", {
    status: () => 200,
    url: () => "http://localhost:3000/ok",
    request: () => ({ method: () => "GET" }),
  })
  const error = Object.assign(
    new Error(`expect(locator).toBeVisible() failed\nCookie: ${cookie}\nAuthorization: ${bearer}`),
    {
      walkStep: "sign in again with Aira on",
    },
  )
  const kept = await keepFailedPage({
    page,
    step: error.walkStep,
    error,
    activity: watching.activity,
    log:
      over.log ??
      `ready\nGET /d/abc?token=${token} 200\ncookie: ${cookie}\nthe secret ${secret} leaked\n"authorization":"${bearer}"\n`,
    secrets: [secret],
    dir,
  })
  const files = Object.fromEntries(readdirSync(dir).map((name) => [name, readFileSync(path.join(dir, name), "latin1")]))
  return { kept, files, everything: Object.values(files).join("\n") }
}

it("names the step, the address, the title, the first console error and the first failed request", async () => {
  const { kept, files } = await keepFault()
  expect(Object.keys(files).sort()).toEqual(["headline.txt", "page.png", "report.md", "summary.md"])
  expect(kept.summary).toContain("sign in again with Aira on")
  expect(kept.summary).toContain("http://localhost:3000/d/abc?token=&next=")
  expect(kept.summary).toContain("Reload to get the newer version")
  expect(kept.summary).toContain("Failed to load https://x.test/a?token=")
  expect(kept.summary).toContain("GET http://localhost:3000/doom/open?token= -> net::ERR_CONNECTION_REFUSED")
  expect(kept.summary).toContain("The page says: `A newer version of AirDesign is ready. Reload`")
  expect(kept.summary).toContain("POST http://localhost:3000/api/guest?key= -> 503")
  expect(files["report.md"]).toContain("A newer version of AirDesign is ready.")
  expect(files["report.md"]).toContain("page error: boom in the page")
  expect(files["report.md"]).toContain("POST http://localhost:3000/api/guest?key= -> 503")
  expect(files["report.md"]).toContain("GET http://localhost:3000/again -> net::ERR_CONNECTION_REFUSED (x3)")
  expect(files["report.md"]).not.toContain("/ok -> 200")
  expect(files["report.md"]).not.toContain("not an error")
})

it("keeps no cookie, authorization header, generated secret, key or query value", async () => {
  const { everything } = await keepFault()
  for (const planted of [secret, cookie, bearer, "eyJhbGciOiJIUzI1NiJ9", "Zm9vYmFyc2Vzc2lvbg", token, key]) {
    expect(everything, planted).not.toContain(planted)
  }
  expect(everything).toContain("[removed]")
})

it("caps the text at its limit and the log at its last lines", async () => {
  const lines = Array.from({ length: 500 }, (_, index) => `log line ${index}`).join("\n")
  const { files } = await keepFault({ text: "x".repeat(limits.text * 3), log: lines })
  const report = files["report.md"] ?? ""
  expect(report).not.toContain("x".repeat(limits.text + 1))
  expect(report).toContain("x".repeat(limits.text))
  expect(report).toContain("log line 499")
  expect(report).toContain("log line 300")
  expect(report).not.toContain("log line 299\n")
})

it("strips query values and fragments from an address and keeps the key names", () => {
  expect(cleanAddress(`http://localhost:3000/sign-in?token=${token}&next=%2Fd#access_token=${token}`)).toBe(
    "http://localhost:3000/sign-in?token=&next=",
  )
  expect(cleanAddress("about:blank")).toBe("about:blank")
})
