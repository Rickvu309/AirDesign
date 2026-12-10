import { createHmac } from "node:crypto"
import { fileURLToPath } from "node:url"
import * as Sentry from "@sentry/node"
import { afterEach, expect, it, vi } from "vitest"
import { productVersion } from "@airdesign/catalog"
import { createSignals, exitOnCrash } from "./signals.js"

const secret = "test-user-secret-not-real"
const key = "phc_example"
const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"
const email = "jane@example.com"
const root = fileURLToPath(new URL("../../../../", import.meta.url))
const origin = "https://studio.example"
const message = `Error: Could not save "Q3 Board Plan" for ${email}`

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function posted() {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response())
  vi.stubGlobal("fetch", fetch)
  return fetch
}

function bodies(fetch: ReturnType<typeof posted>) {
  return fetch.mock.calls.map(([, options]) => JSON.parse(String(options?.body)))
}

function frames(fetch: ReturnType<typeof posted>) {
  return bodies(fetch).map((body) => body.properties.$exception_list[0].stacktrace.frames)
}

it("sends an api crash as one personless $exception without its message, with the commit it was built from", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret, commit })
  const stack = [
    message,
    `second line of the message for ${email} at "Q3 Board Plan"`,
    `    at saveDeck (${root}apps/api/src/deck-save.ts:10:5)`,
    `    at file://${root}packages/doom/dist/apply.js:20:7`,
  ].join("\n")
  signals.crash({ source: "api", type: "TypeError", stack, handled: true })
  expect(bodies(fetch)).toEqual([
    {
      api_key: key,
      event: "$exception",
      distinct_id: "airdesign-api",
      properties: {
        $exception_list: [
          {
            type: "TypeError",
            value: "TypeError",
            mechanism: { handled: true, synthetic: false },
            stacktrace: {
              type: "raw",
              frames: [
                {
                  platform: "node:javascript",
                  filename: "packages/doom/dist/apply.js",
                  function: "?",
                  in_app: true,
                  lineno: 20,
                  colno: 7,
                },
                {
                  platform: "node:javascript",
                  filename: "apps/api/src/deck-save.ts",
                  function: "saveDeck",
                  in_app: true,
                  lineno: 10,
                  colno: 5,
                },
              ],
            },
          },
        ],
        $exception_level: "error",
        source: "api",
        commit,
        version: productVersion,
        internal: false,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    },
  ])
  const sent = JSON.stringify(fetch.mock.calls)
  for (const secretText of [email, "Q3 Board Plan", "Could not save", "second line", root]) {
    expect(sent).not.toContain(secretText)
  }
})

it("names a signed-in account by its hashed id and internal flag", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret, internalEmails: "JANE@example.com" })
  const stack = `${message}\n    at ${origin}/assets/index-B4x.js:3:9`
  signals.crash({ source: "web", origin, type: "Error", stack, handled: false, email })
  const [body] = bodies(fetch)
  expect(body.distinct_id).toBe(createHmac("sha256", secret).update(email).digest("hex"))
  expect(body.properties).toMatchObject({
    source: "web",
    internal: true,
    $exception_list: [{ mechanism: { handled: false, synthetic: false } }],
  })
  expect(JSON.stringify(fetch.mock.calls)).not.toContain(email)
})

it("replaces unsafe types and function names", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret })
  const stack = [
    `    at send ${email} (${root}apps/api/src/a.ts:1:1)`,
    `    at <anonymous> (${root}apps/api/src/b.ts:2:2)`,
    `    at ${"a".repeat(121)} (${root}apps/api/src/c.ts:3:3)`,
    `    at async Promise.all (${root}apps/api/src/d.ts:4:4)`,
    `    at Object.<anonymous> (${root}apps/api/src/e.ts:5:5)`,
  ].join("\n")
  for (const type of ["Bad Type!", `Error: ${email}`, "9Error", "x".repeat(65), ""]) {
    signals.crash({ source: "api", type, stack, handled: true })
  }
  expect(bodies(fetch).map((body) => body.properties.$exception_list[0])).toEqual(
    Array.from({ length: 5 }, () => expect.objectContaining({ type: "Error", value: "Error" })),
  )
  expect(frames(fetch)[0].map((frame: { function: string }) => frame.function)).toEqual([
    "Object.<anonymous>",
    "async Promise.all",
    "?",
    "?",
    "?",
  ])
  expect(JSON.stringify(fetch.mock.calls)).not.toContain(email)
})

it("keeps only our own built asset frames from the web", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret })
  const stack = [
    `    at render (${origin}/assets/index-B4x.js:10:20)`,
    `    at https://other.example/assets/index-B4x.js:1:1`,
    `    at ${origin}/assets/index-B4x.js?token=abc:1:1`,
    `    at ${origin}/assets/index-B4x.js#frag:1:1`,
    `    at ${origin}/src/main.tsx:1:1`,
    `    at ${origin}/assets/deep/index.js:1:1`,
    `    at chrome-extension://abcdef/content.js:1:1`,
    `    at ${origin.replace("https", "http")}/assets/index-B4x.js:1:1`,
    `onClick@${origin}/assets/editor-9Qa.js:30:40`,
    `@${origin}/assets/editor-9Qa.js:31:41`,
  ].join("\n")
  signals.crash({ source: "web", origin, type: "Error", stack, handled: false, email })
  expect(frames(fetch)).toEqual([
    [
      {
        platform: "web:javascript",
        filename: `${origin}/assets/editor-9Qa.js`,
        function: "?",
        in_app: true,
        lineno: 31,
        colno: 41,
      },
      {
        platform: "web:javascript",
        filename: `${origin}/assets/editor-9Qa.js`,
        function: "onClick",
        in_app: true,
        lineno: 30,
        colno: 40,
      },
      {
        platform: "web:javascript",
        filename: `${origin}/assets/index-B4x.js`,
        function: "render",
        in_app: true,
        lineno: 10,
        colno: 20,
      },
    ],
  ])
})

it("trims api library frames and drops frames from anywhere else", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret })
  const stack = [
    `    at query (${root}node_modules/.pnpm/pg@8.16.0/node_modules/pg/lib/client.js:5:6)`,
    `    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)`,
    `    at new Promise (<anonymous>)`,
    `    at load (/tmp/elsewhere/script.js:1:1)`,
    `    at ${root}tooling/script.ts:1:1`,
    `    at serve (${root}apps/api/src/server.ts:7:8)`,
  ].join("\n")
  signals.crash({ source: "api", type: "Error", stack, handled: true })
  expect(frames(fetch)).toEqual([
    [
      {
        platform: "node:javascript",
        filename: "apps/api/src/server.ts",
        function: "serve",
        in_app: true,
        lineno: 7,
        colno: 8,
      },
      {
        platform: "node:javascript",
        filename: "node:internal/process/task_queues",
        function: "process.processTicksAndRejections",
        in_app: false,
        lineno: 105,
        colno: 5,
      },
      {
        platform: "node:javascript",
        filename: "pg/lib/client.js",
        function: "query",
        in_app: false,
        lineno: 5,
        colno: 6,
      },
    ],
  ])
})

it("keeps the thirty innermost frames", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret })
  const stack = Array.from({ length: 40 }, (_, line) => `    at step (${root}apps/api/src/a.ts:${line + 1}:1)`).join(
    "\n",
  )
  signals.crash({ source: "api", type: "Error", stack, handled: true })
  const [sent] = frames(fetch)
  expect(sent.map((frame: { lineno: number }) => frame.lineno)).toEqual(
    Array.from({ length: 30 }, (_, line) => 30 - line),
  )
})

it("sends nothing for a report without an app frame", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret })
  signals.crash({ source: "web", origin, type: "Error", stack: "Script error.", handled: false, email })
  signals.crash({ source: "web", origin, type: "Error", stack: "", handled: false, email })
  signals.crash({
    source: "web",
    origin,
    type: "Error",
    stack: `${message}\n    at chrome-extension://abcdef/content.js:1:1`,
    handled: false,
    email,
  })
  signals.crash({
    source: "api",
    type: "Error",
    stack: `${message}\n    at node:internal/process/task_queues:105:5\n    at ${root}node_modules/pg/lib/client.js:1:1`,
    handled: true,
  })
  expect(fetch).not.toHaveBeenCalled()
})

it("cannot send an unlisted top-level property", () => {
  const fetch = posted()
  const signals = createSignals({ key, secret })
  const stack = `    at serve (${root}apps/api/src/server.ts:7:8)`
  Reflect.apply(signals.crash, undefined, [
    { source: "api", type: "Error", stack, handled: true, message: "private", title: "Q3 Board Plan", value: email },
  ])
  Reflect.apply(signals.crash, undefined, [{ source: "worker", type: "Error", stack, handled: true }])
  Reflect.apply(signals.crash, undefined, [{ source: "api", type: "Error", stack, handled: "yes" }])
  Reflect.apply(signals.crash, undefined, [{ source: "api", type: "Error", stack: 7, handled: true }])
  Reflect.apply(signals.crash, undefined, [{ source: "web", type: "Error", stack, handled: true, email }])
  const [body, ...rest] = bodies(fetch)
  expect(rest).toEqual([])
  expect(Object.keys(body)).toEqual(["api_key", "event", "distinct_id", "properties"])
  expect(Object.keys(body.properties).sort()).toEqual(
    [
      "$exception_list",
      "$exception_level",
      "source",
      "commit",
      "version",
      "internal",
      "$process_person_profile",
      "$geoip_disable",
    ].sort(),
  )
  expect(Object.keys(body.properties.$exception_list[0]).sort()).toEqual(["mechanism", "stacktrace", "type", "value"])
  expect(JSON.stringify(fetch.mock.calls)).not.toMatch(/private|Q3 Board Plan|jane/)
})

it("does nothing without a project key", () => {
  const fetch = posted()
  createSignals({ secret }).crash({
    source: "api",
    type: "Error",
    stack: `    at a (${root}apps/api/src/a.ts:1:1)`,
    handled: true,
  })
  expect(fetch).not.toHaveBeenCalled()
})

it("reports a process crash unhandled, waits for the send, then exits with failure", async () => {
  let reply = () => {}
  const sending = new Promise<Response>((resolve) => {
    reply = () => resolve(new Response())
  })
  const fetch = vi.fn<typeof globalThis.fetch>().mockReturnValue(sending)
  vi.stubGlobal("fetch", fetch)
  const written = vi.spyOn(process.stderr, "write").mockReturnValue(true)
  const exit = vi.fn<(code: number) => void>()
  const crashed = exitOnCrash(createSignals({ key, secret }), exit)
  const error = new TypeError("lost Q3 Board Plan")
  error.stack = `TypeError: lost Q3 Board Plan\n    at serve (${root}apps/api/src/server.ts:7:8)`
  crashed(error)
  crashed(new Error("second"))
  expect(String(written.mock.calls[0]?.[0])).toContain("lost Q3 Board Plan")
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(bodies(fetch)[0].properties.$exception_list[0]).toMatchObject({
    type: "TypeError",
    mechanism: { handled: false, synthetic: false },
  })
  await Promise.resolve()
  expect(exit).not.toHaveBeenCalled()
  reply()
  await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1))
  expect(exit).toHaveBeenCalledOnce()
})

it("sends a process crash to Sentry and waits for its delivery before exiting", async () => {
  posted()
  vi.spyOn(process.stderr, "write").mockReturnValue(true)
  let delivered = () => {}
  let requested = (_: string) => {}
  const request = new Promise<string>((resolve) => {
    requested = resolve
  })
  Sentry.init({
    dsn: "https://public@o1.ingest.us.sentry.io/2",
    defaultIntegrations: false,
    transport: (options) =>
      Sentry.createTransport(options, ({ body }) => {
        requested(String(body))
        return new Promise((resolve) => {
          delivered = () => resolve({ statusCode: 200 })
        })
      }),
  })
  const exit = vi.fn<(code: number) => void>()
  const crashed = exitOnCrash(createSignals({ key, secret }), exit)
  crashed(new TypeError("lost Q3 Board Plan"))
  expect(await request).toContain("lost Q3 Board Plan")
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(exit).not.toHaveBeenCalled()
  delivered()
  await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1))
  await Sentry.close()
})
