import { once } from "node:events"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { connect, type AddressInfo } from "node:net"
import type { Server } from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, afterEach, expect, onTestFinished, test } from "vitest"

import { photoServer, type PhotoServerOptions } from "./photo-server.ts"
import type { FilmAsk, PhotoAsk, PhotoDone } from "./photo-wire.ts"

const servers: Server[] = []
const folder = mkdtempSync(path.join(tmpdir(), "films-"))
afterAll(() => rmSync(folder, { recursive: true }))

async function serve(options: Partial<PhotoServerOptions> = {}) {
  const asked: (PhotoAsk | FilmAsk)[] = []
  const lines: string[] = []
  const server = photoServer({
    secret: "right",
    work: async (ask) => {
      asked.push(ask)
      return { png: Buffer.from("a png") }
    },
    write: (line) => lines.push(line),
    folder,
    now: () => 0,
    ...options,
  })
  servers.push(server)
  await once(server.listen(0, "127.0.0.1"), "listening")
  const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
  const post = (path: string, body: string | FormData = "picture", secret = "right", signal?: AbortSignal) =>
    fetch(`${base}${path}`, {
      method: "POST",
      body,
      headers: { "x-photo-secret": secret },
      ...(signal && { signal }),
    })
  return { asked, lines, base, post }
}

afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

const held = () => {
  const waiting: ((done: PhotoDone) => void)[] = []
  const begun: (() => void)[] = []
  const signals: AbortSignal[] = []
  const work = (_: PhotoAsk | FilmAsk, signal: AbortSignal) =>
    new Promise<PhotoDone>((resolve) => {
      waiting.push(resolve)
      signals.push(signal)
      begun.shift()?.()
    })
  const started = () => new Promise<void>((resolve) => begun.push(resolve))
  return { waiting, signals, work, started }
}

test("a cut-out is asked with its subject and box, and answered as a PNG", async () => {
  const { asked, post } = await serve()
  const answer = await post("/cut-out?subject=glass&box=0.1,0.2,0.3,0.4")
  expect([answer.status, answer.headers.get("content-type"), await answer.text()]).toEqual([200, "image/png", "a png"])
  expect(asked).toEqual([
    { op: "cut-out", subject: "glass", box: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, image: Buffer.from("picture") },
  ])
})

test("an erase carries its image and mask", async () => {
  const { asked, post } = await serve()
  const form = new FormData()
  form.set("image", new Blob(["the image"]), "image.jpg")
  form.set("mask", new Blob(["the mask"]), "mask.png")
  expect((await post("/erase", form)).status).toBe(200)
  const [ask] = asked
  expect(ask?.op === "erase" && [ask.image, ask.mask].map((bytes) => Buffer.from(bytes).toString())).toEqual([
    "the image",
    "the mask",
  ])
})

const formWith = (words: readonly string[], image = true) => {
  const form = new FormData()
  if (image) form.set("image", new Blob(["the screen"]), "screen.png")
  for (const each of words) form.append("words", each)
  return form
}

test("a split carries its picture, its words and its part, and answers with layers and sheets", async () => {
  const asked: (PhotoAsk | FilmAsk)[] = []
  const { post } = await serve({
    work: async (ask) => {
      asked.push(ask)
      return { split: { width: 8, height: 6, clear: false, layers: [], sheets: [Buffer.from("a sheet")] } }
    },
  })
  const answer = await post("/split?box=0,0.5,1,0.5", formWith(["Đặt lịch", "Hôm nay"]))
  expect(await answer.json()).toEqual({
    width: 8,
    height: 6,
    clear: false,
    layers: [],
    sheets: [Buffer.from("a sheet").toString("base64")],
  })
  expect(asked).toMatchObject([{ op: "split", words: ["Đặt lịch", "Hôm nay"], crop: { x: 0, y: 0.5, w: 1, h: 0.5 } }])
})

test.for([
  ["no picture", formWith(["Hôm nay"], false)],
  ["more words than a screen has", formWith(Array.from({ length: 401 }, () => "Hôm nay"))],
  ["more letters than a screen has", formWith(Array.from({ length: 81 }, () => "a".repeat(100)))],
] as const)("a split with %s is refused", async ([, form]) => {
  const { asked, post } = await serve()
  expect((await post("/split", form)).status).toBe(400)
  expect(asked).toEqual([])
})

test("a screen's words are read from the bare picture", async () => {
  const words = [{ text: "Orders today", box: { x: 4, y: 8, w: 90, h: 20 }, sure: true }]
  const asked: (PhotoAsk | FilmAsk)[] = []
  const { post } = await serve({
    work: async (ask) => {
      asked.push(ask)
      return { words, width: 300, height: 200 }
    },
  })
  expect(await (await post("/words", "the screen")).json()).toEqual({ words, width: 300, height: 200 })
  expect(asked).toEqual([{ op: "words", image: Buffer.from("the screen") }])
})

const screen = { from: 0, to: 2, like: null, pointer: null }
const happenings = { seconds: 4, width: 8, height: 6, events: [], touches: [], pointed: true }

test("a recording is kept as a file only while it is read, and answers with its screens and their words", async () => {
  const seen: { readonly file: string; readonly bytes: string }[] = []
  const said = [{ text: "Plants", box: { x: 0, y: 0, w: 4, h: 2 }, sure: true }]
  const { post } = await serve({
    work: async (ask) => {
      if (ask.op === "words") return { words: said, width: 8, height: 6 }
      if (ask.op !== "recording") return { failed: "not asked" }
      seen.push({ file: ask.file, bytes: readFileSync(ask.file, "utf8") })
      return {
        recording: {
          ...happenings,
          screens: [
            { ...screen, picture: Buffer.from("a screen") },
            { ...screen, picture: null },
          ],
        },
      }
    },
  })
  const answer = await post("/recording", "the film")
  expect(await answer.json()).toEqual({
    ...happenings,
    screens: [
      {
        ...screen,
        picture: Buffer.from("a screen").toString("base64"),
        words: said,
      },
      { ...screen, picture: null, words: [] },
    ],
  })
  expect(seen.map(({ bytes }) => bytes)).toEqual(["the film"])
  expect(existsSync(seen[0]!.file)).toBe(false)
})

test("words that cannot be read leave the screens of a recording standing", async () => {
  const { post } = await serve({
    work: async (ask) =>
      ask.op === "recording"
        ? {
            recording: {
              ...happenings,
              screens: [{ ...screen, picture: Buffer.from("a screen") }],
            },
          }
        : { failed: "child ended" },
  })
  expect(await (await post("/recording")).json()).toMatchObject({
    screens: [{ words: null }],
  })
})

test("the pictures at some seconds of a film come in the order they were asked, at that width", async () => {
  const asked: (PhotoAsk | FilmAsk)[] = []
  const { post } = await serve({
    work: async (ask) => {
      asked.push(ask)
      return { seconds: 14, shots: [Buffer.from("late"), Buffer.from("early")] }
    },
  })
  const answer = await post("/shots?at=12.5,3&wide=1000")
  expect(await answer.json()).toEqual({
    seconds: 14,
    shots: ["late", "early"].map((each) => Buffer.from(each).toString("base64")),
  })
  expect(asked).toMatchObject([{ op: "shots", seconds: [12.5, 3], widest: 1000 }])
})

test.for(["at=&wide=1000", "at=3,&wide=1000", "at=63&wide=1000", "at=3&wide=9", `at=${"1,".repeat(20)}1&wide=1000`])(
  "pictures asked with %s are refused",
  async (query) => {
    const { asked, post } = await serve()
    expect((await post(`/shots?${query}`)).status).toBe(400)
    expect(asked).toEqual([])
  },
)

test("a film that is too large is refused as 413, and one that is not a recording as 415", async () => {
  const { asked, post } = await serve({ filmBytes: 10 })
  expect((await post("/recording", "x".repeat(11))).status).toBe(413)
  expect(asked).toEqual([])
  const { post: send } = await serve({
    work: async () => ({ refusal: "film" }),
  })
  expect((await send("/recording")).status).toBe(415)
})

const inPlace = "/place?wide=0.2&tall=0.3&deep=0.1&size=true&move=closer&ratio=1.778"

test("a place is asked with the product's size, and answered as numbers and a depth picture", async () => {
  const asked: (PhotoAsk | FilmAsk)[] = []
  const { post } = await serve({
    work: async (ask) => {
      asked.push(ask)
      return { placed: { works: true, props: { tall: 0.3 }, depth: Buffer.from("depth") } }
    },
  })
  const answer = await post(inPlace)
  expect([answer.status, await answer.json()]).toEqual([
    200,
    { works: true, props: { tall: 0.3 }, depth: Buffer.from("depth").toString("base64") },
  ])
  expect(asked).toEqual([
    {
      op: "place",
      thing: { wide: 0.2, tall: 0.3, deep: 0.1, table: true },
      size: "true",
      move: "closer",
      ratio: 1.778,
      image: Buffer.from("picture"),
    },
  ])
})

test.for([
  ["sun=soft", "soft"],
  ["sun=-135,15", [-135, 15]],
] as const)("a place asked with %s takes that light", async ([part, sun]) => {
  const { asked, post } = await serve()
  await post(`${inPlace}&${part}`)
  expect(asked).toMatchObject([{ op: "place", sun }])
})

test("a photo that cannot carry the product is an answer, not a failure", async () => {
  const { post } = await serve({ work: async () => ({ placed: { works: false, why: "water", instead: null } }) })
  const answer = await post(inPlace)
  expect([answer.status, await answer.json()]).toEqual([200, { works: false, why: "water", instead: null }])
})

test.for(["size=huge", "move=jump", "tall=0", "tall=", "ratio=9", "sun=1", "sun=1,", "sun=0,90"])(
  "a place asked with %s is refused",
  async (part) => {
    const { asked, post } = await serve()
    const query = new URLSearchParams(inPlace.split("?")[1])
    const [name, value] = part.split("=")
    query.set(name!, value!)
    expect((await post(`/place?${query.toString()}`)).status).toBe(400)
    expect(asked).toEqual([])
  },
)

test("a wrong or missing secret is refused before any work", async () => {
  const { asked, base, post } = await serve()
  expect((await post("/cut-out", "picture", "wrong")).status).toBe(401)
  expect((await post("/erase", "picture", "")).status).toBe(401)
  expect((await fetch(`${base}/cut-out`, { method: "POST", body: "picture" })).status).toBe(401)
  expect(asked).toEqual([])
})

test.each([
  "/cut-out?subject=dog",
  "/cut-out?box=1,2",
  "/cut-out?box=0,0,,1",
  "/cut-out?box=0.5,0,0.6,1",
  "/cut-out?box=0,0,0,1",
  "/erase",
])("%s with a body that does not fit is refused as 400", async (path) => {
  const { asked, post } = await serve()
  expect((await post(path)).status).toBe(400)
  expect(asked).toEqual([])
})

test("a body over the limit is refused as 413, with or without its length named", async () => {
  const { asked, base, post } = await serve({ bodyBytes: 10 })
  expect((await post("/cut-out", "x".repeat(11))).status).toBe(413)
  const unnamed = await fetch(`${base}/cut-out`, {
    method: "POST",
    headers: { "x-photo-secret": "right" },
    body: new Blob(["x".repeat(11)]).stream(),
    duplex: "half",
  } as RequestInit)
  expect(unnamed.status).toBe(413)
  expect(asked).toEqual([])
})

test.each([
  ["429", "right", "content-length: 40"],
  ["401", "wrong", "content-length: 40"],
  ["413", "right", "content-length: 60"],
  ["413", "right", "transfer-encoding: chunked"],
])("a %s given while the picture is still coming lets the rest arrive", async (status, secret, framing) => {
  const { base } = await serve({ places: status === "429" ? 0 : 1, bodyBytes: 40 })
  const line = connect(Number(new URL(base).port), "127.0.0.1").setEncoding("utf8")
  onTestFinished(() => void line.destroy())
  const chunked = framing.startsWith("transfer")
  const sized = Number(framing.split(" ")[1])
  const first = chunked ? `32\r\n${"x".repeat(50)}\r\n` : "x".repeat(10)
  const rest = chunked ? "a\r\nxxxxxxxxxx\r\n0\r\n\r\n" : "x".repeat(sized - 10)
  line.write(`POST /cut-out HTTP/1.1\r\nhost: photo\r\nx-photo-secret: ${secret}\r\n${framing}\r\n\r\n${first}`)
  const [refused] = (await once(line, "data")) as [string]
  expect(refused).toContain(`HTTP/1.1 ${status}`)
  line.write(`${rest}GET /health HTTP/1.1\r\nhost: photo\r\n\r\n`)
  const [next] = (await Promise.race([once(line, "data"), once(line, "close")])) as [unknown]
  expect(next).toContain("HTTP/1.1 200")
})

test("the largest picture the caller keeps, unpacked as a PNG, is taken", async () => {
  const { asked, post } = await serve()
  expect((await post("/cut-out", "x".repeat(4_096 * 4_096 * 3 + 100_000))).status).toBe(200)
  expect(asked).toHaveLength(1)
})

test.each([
  ["subject", 422],
  ["size", 413],
  ["picture", 400],
  ["mask", 400],
] as const)("work refused for its %s answers %i with a reason in words", async (refusal, status) => {
  const { post } = await serve({ work: async () => ({ refusal }) })
  const answer = await post("/cut-out")
  expect(answer.status).toBe(status)
  expect(await answer.json()).toEqual({ error: expect.stringMatching(/\w+ .*\.$/) })
})

test("when every place is taken the next ask gets 429, health still answers, and a place comes free", async () => {
  const { waiting, work, started } = held()
  const { base, post } = await serve({ work, places: 2 })
  const begun = [started(), started()]
  const first = [post("/cut-out"), post("/cut-out")]
  await Promise.all(begun)
  expect((await post("/cut-out")).status).toBe(429)
  expect(await (await fetch(`${base}/health`)).json()).toEqual({ ok: true })
  for (const resolve of waiting) resolve({ png: Buffer.from("done") })
  expect((await Promise.all(first)).map(({ status }) => status)).toEqual([200, 200])
  const again = started()
  const next = post("/cut-out")
  await again
  waiting.at(-1)?.({ png: Buffer.from("done") })
  expect((await next).status).toBe(200)
})

test("recordings have places of their own, so photos are still edited while they are read", async () => {
  const { waiting, work, started } = held()
  const { post } = await serve({ work, places: 1, filmPlaces: 1 })
  const film = started()
  const reading = post("/recording")
  await film
  expect((await post("/shots?at=1&wide=1000")).status).toBe(429)
  const photo = started()
  const cutting = post("/cut-out")
  await photo
  waiting[1]!({ png: Buffer.from("done") })
  expect((await cutting).status).toBe(200)
  waiting[0]!({ refusal: "film" })
  expect((await reading).status).toBe(415)
})

test("an asker who hangs up stops the work", async () => {
  const { signals, work, started } = held()
  const { post } = await serve({ work })
  const left = new AbortController()
  const begun = started()
  const answer = post("/cut-out", "picture", "right", left.signal)
  await begun
  const [signal] = signals
  const stopped = new Promise((resolve) => signal?.addEventListener("abort", resolve))
  left.abort()
  await expect(answer).rejects.toThrow()
  await stopped
  expect(signal?.aborted).toBe(true)
})

test("the log names the path, the answer and the time, and nothing of the picture or the box", async () => {
  const { lines, post } = await serve()
  await (await post("/cut-out?box=0.1,0.2,0.3,0.4", "private")).text()
  expect(lines).toEqual(["/cut-out 200 0 ms"])
})

test("a failed job is a 500 that keeps the cause in the log only", async () => {
  const { lines, post } = await serve({ work: async () => ({ failed: "child ended" }) })
  const answer = await post("/cut-out")
  expect(answer.status).toBe(500)
  expect(await answer.text()).not.toContain("child ended")
  expect(lines[0]).toBe("/cut-out failed: child ended")
})
