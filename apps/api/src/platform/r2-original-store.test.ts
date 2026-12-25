import { afterEach, expect, it, vi } from "vitest"

import { R2OriginalStore } from "./r2-original-store.js"

const settings = {
  accountId: "account",
  accessKeyId: "AKIDEXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
  bucket: "originals",
}
const now = () => Date.UTC(2026, 0, 2, 3, 4, 5)
const key = "originals/abc/deck/id"

afterEach(() => {
  vi.unstubAllGlobals()
})

it("signs an upload url with the size and no-overwrite headers and a known signature", async () => {
  const signed = await new R2OriginalStore(settings, now).upload(key, 21)
  const url = new URL(signed.url)
  expect(url.origin).toBe("https://account.r2.cloudflarestorage.com")
  expect(url.pathname).toBe("/originals/originals/abc/deck/id")
  expect(url.searchParams.get("X-Amz-Expires")).toBe("900")
  expect(url.searchParams.get("X-Amz-Credential")).toBe("AKIDEXAMPLE/20260102/auto/s3/aws4_request")
  expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;host;if-none-match")
  expect(url.searchParams.get("X-Amz-Signature")).toBe(
    "723c0d9ca3593e1172564e62a1e6357ec14e2a904267d77025e591576f4ea29a",
  )
  expect(signed.headers).toEqual({ "content-length": "21", "if-none-match": "*" })
  expect(signed.expires).toBe("2026-01-02T03:19:05.000Z")
})

const storedAs = (headers: Readonly<Record<string, string>>) =>
  vi.fn(async (request: Request) =>
    request.method === "HEAD" ? new Response(null, { headers }) : new Response(null, { status: 200 }),
  )

it("signs a download url that serves the bytes as a file to save, never as an image or a page, with a known signature", async () => {
  vi.stubGlobal("fetch", storedAs({ "content-type": "application/octet-stream", "content-disposition": "attachment" }))
  const signed = await new R2OriginalStore(settings, now).download(key)
  const url = new URL(signed.url)
  expect(url.searchParams.get("response-content-type")).toBe("application/octet-stream")
  expect(url.searchParams.get("response-content-disposition")).toBe("attachment")
  expect([...url.searchParams.values()].filter((value) => value.includes("svg"))).toEqual([])
  expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("host")
  expect(url.searchParams.get("X-Amz-Signature")).toBe(
    "a04ac175147b7a4230b719f4d342380826805b817308891cce9eab56ed844d54",
  )
  expect(signed.expires).toBe("2026-01-02T03:19:05.000Z")
})

it("signs a named download so that it saves under that name", async () => {
  vi.stubGlobal("fetch", storedAs({ "content-type": "application/octet-stream", "content-disposition": "attachment" }))
  const signed = await new R2OriginalStore(settings, now).download(key, "Báo cáo + Q3.pdf")
  const url = new URL(signed.url)
  expect(url.searchParams.get("response-content-type")).toBe("application/octet-stream")
  expect(url.searchParams.get("response-content-disposition")).toBe(
    "attachment; filename=\"B_o c_o + Q3.pdf\"; filename*=UTF-8''B%C3%A1o%20c%C3%A1o%20%2B%20Q3.pdf",
  )
  expect(url.search).not.toContain("+")
})

it("reads an object's size from storage and treats an absent object as missing", async () => {
  const fetched = vi.fn(async (request: Request) =>
    request.url.includes("present")
      ? new Response(null, { headers: { "content-length": "21" } })
      : new Response(null, { status: 404 }),
  )
  vi.stubGlobal("fetch", fetched)
  const store = new R2OriginalStore(settings, now)
  expect(await store.size("present")).toBe(21)
  expect(await store.size("absent")).toBeUndefined()
  expect(fetched.mock.calls[0]?.[0].method).toBe("HEAD")
})

it("writes bytes the server keeps as a file to save, whatever picture they hold", async () => {
  const fetched = vi.fn(async (_request: Request) => new Response(null, { status: 200 }))
  vi.stubGlobal("fetch", fetched)
  await new R2OriginalStore(settings, now).write(key, new TextEncoder().encode("<svg/>"))
  expect(fetched.mock.calls[0]?.[0].headers.get("content-type")).toBe("application/octet-stream")
})

it("fails a delete when storage is down so the key stays for a retry", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 503 })),
  )
  await expect(new R2OriginalStore(settings, now).delete(key)).rejects.toThrow("storage")
})

it("copies an object inside the bucket without sending its bytes, and reports a missing source", async () => {
  const fetched = vi.fn(async (request: Request) =>
    request.headers.get("x-amz-copy-source")?.includes("absent")
      ? new Response(null, { status: 404 })
      : new Response(null, { status: 200 }),
  )
  vi.stubGlobal("fetch", fetched)
  const store = new R2OriginalStore(settings, now)
  expect(await store.copy("media/a b/one", "templates/t/one")).toBe(true)
  expect(await store.copy("media/absent", "templates/t/two")).toBe(false)
  const request = fetched.mock.calls[0]![0]
  expect(request.method).toBe("PUT")
  expect(request.url).toBe("https://account.r2.cloudflarestorage.com/originals/templates/t/one")
  expect(request.headers.get("x-amz-copy-source")).toBe("/originals/media/a%20b/one")
  expect(request.body).toBeNull()
})

it.for([
  ["a page", { "content-type": "text/html" }],
  ["an SVG", { "content-type": "image/svg+xml" }],
  ["a file shown in place", { "content-type": "application/octet-stream", "content-disposition": "inline" }],
] as const)(
  "stores an object a tab sent as %s again as a file to save before it signs its download",
  async ([, headers]) => {
    const fetched = storedAs(headers)
    vi.stubGlobal("fetch", fetched)
    await new R2OriginalStore(settings, now).download(key)
    const rewrite = fetched.mock.calls.map(([request]) => request).find((request) => request.method === "PUT")
    expect(rewrite?.url).toBe("https://account.r2.cloudflarestorage.com/originals/originals/abc/deck/id")
    expect(rewrite?.headers.get("x-amz-copy-source")).toBe("/originals/originals/abc/deck/id")
    expect(rewrite?.headers.get("x-amz-metadata-directive")).toBe("REPLACE")
    expect(rewrite?.headers.get("content-type")).toBe("application/octet-stream")
    expect(rewrite?.headers.get("content-disposition")).toBe("attachment")
  },
)

it("leaves an object already stored as a file to save as it is", async () => {
  const fetched = storedAs({ "content-type": "application/octet-stream", "content-disposition": "attachment" })
  vi.stubGlobal("fetch", fetched)
  await new R2OriginalStore(settings, now).download(key)
  expect(fetched.mock.calls.map(([request]) => request.method)).toEqual(["HEAD"])
})

it.for([
  [
    "refuses the copy",
    (request: Request) =>
      new Response(null, { status: request.method === "HEAD" ? 200 : 403, headers: { "content-type": "image/png" } }),
  ],
  [
    "fails the copy",
    (request: Request) =>
      new Response(null, { status: request.method === "HEAD" ? 200 : 501, headers: { "content-type": "text/html" } }),
  ],
  ["fails the header read", () => new Response(null, { status: 500 })],
  [
    "cannot be reached",
    () => {
      throw new TypeError("network")
    },
  ],
] as const)("still signs a picture's download when the store %s, as a file to save", async ([, answer]) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => answer(request)),
  )
  const url = new URL((await new R2OriginalStore(settings, now).download(key)).url)
  expect(url.searchParams.get("response-content-type")).toBe("application/octet-stream")
  expect(url.searchParams.get("response-content-disposition")).toBe("attachment")
})

it("reads one part of an object, and fails when storage sends the whole of it instead", async () => {
  const fetched = vi.fn(async (request: Request) =>
    request.url.includes("part") ? new Response("sound", { status: 206 }) : new Response("everything", { status: 200 }),
  )
  vi.stubGlobal("fetch", fetched)
  const store = new R2OriginalStore(settings, now)
  expect(new TextDecoder().decode(await store.part("part", 5, 5))).toBe("sound")
  expect(fetched.mock.calls[0]?.[0].headers.get("range")).toBe("bytes=5-9")
  await expect(store.part("whole", 5, 5)).rejects.toThrow("storage")
})
