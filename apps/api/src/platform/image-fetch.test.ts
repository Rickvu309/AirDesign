import { createSocket } from "node:dgram"
import { readdirSync, readFileSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { setImmediate } from "node:timers/promises"
import { fileURLToPath } from "node:url"
import { activeParts, logoCorpus } from "@airdesign/doom/testing"
import { inkBox } from "@airdesign/doom"
import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { fetchImage, readImage } from "./image-fetch.js"
import { imageAddress } from "./web-address.js"
import { pinnedNet, publicAddress, type PinnedNet, type Resolved } from "./pinned-net.js"

const web = (raw: string) => imageAddress(raw)!

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

type Page = {
  readonly status: number
  readonly location?: string
  readonly length?: number
  readonly body?: Uint8Array
}

function net(hosts: Readonly<Record<string, readonly string[]>>, pages: Readonly<Record<string, Page>>) {
  const asked: { url: string; at: string }[] = []
  const shown: PinnedNet = {
    resolve: async (host) => {
      const found = hosts[host]
      if (found === undefined) throw new Error("no such host")
      return found.map((address): Resolved => ({ address, family: address.includes(":") ? 6 : 4 }))
    },
    get: async (url, at) => {
      asked.push({ url: url.href, at: at.address })
      const page = pages[url.href] ?? { status: 404 }
      const body = page.body ?? new Uint8Array()
      return {
        status: page.status,
        location: page.location,
        length: page.length,
        body: (async function* () {
          yield body
        })(),
        cancel: () => {},
      }
    },
  }
  return { shown, asked }
}

const cdn = { "images.example.com": ["93.184.216.34"] }

describe("which addresses an image may come from", () => {
  it.each([
    ["93.184.216.34", true],
    ["2606:2800:220:1:248:1893:25c8:1946", true],
    ["127.0.0.1", false],
    ["10.1.2.3", false],
    ["172.20.0.1", false],
    ["192.168.1.1", false],
    ["169.254.169.254", false],
    ["100.64.0.1", false],
    ["0.0.0.0", false],
    ["224.0.0.1", false],
    ["255.255.255.255", false],
    ["::1", false],
    ["::", false],
    ["::ffff:127.0.0.1", false],
    ["fe80::1", false],
    ["fd00::1", false],
    ["ff02::1", false],
    ["2002:7f00:1::", false],
    ["not an address", false],
  ])("%s public: %s", (address, shown) => {
    expect(publicAddress(address)).toBe(shown)
  })

  it("takes only an https address on the default port with no user name", () => {
    expect(imageAddress("https://images.example.com/logo.png")?.href).toBe("https://images.example.com/logo.png")
    expect(imageAddress("http://images.example.com/logo.png")).toBeNull()
    expect(imageAddress("https://user:secret@images.example.com/logo.png")).toBeNull()
    expect(imageAddress("https://images.example.com:8443/logo.png")).toBeNull()
    expect(imageAddress("file:///etc/passwd")).toBeNull()
    expect(imageAddress(`https://images.example.com/${"a".repeat(2048)}.png`)).toBeNull()
    expect(imageAddress("not a url")).toBeNull()
  })
})

describe("fetching an image an agent names", () => {
  it("fetches a PNG once from the address it resolved, and reads its type and size from the bytes", async () => {
    const { shown, asked } = net(cdn, { "https://images.example.com/logo.png": { status: 200, body: png(480, 320) } })
    const fetched = await fetchImage(web("https://images.example.com/logo.png"), shown)
    expect(fetched).toMatchObject({ ok: true, type: "image/png", width: 480, height: 320 })
    expect(asked).toEqual([{ url: "https://images.example.com/logo.png", at: "93.184.216.34" }])
  })

  it("refuses a host that resolves to a private address, even beside a public one", async () => {
    const inside = net({ "intranet.example.com": ["93.184.216.34", "10.0.0.5"] }, {})
    expect(await fetchImage(web("https://intranet.example.com/a.png"), inside.shown)).toEqual({
      ok: false,
      refusal: "private",
    })
    expect(inside.asked).toEqual([])
    expect(await fetchImage(web("https://127.0.0.1/a.png"), net({}, {}).shown)).toEqual({
      ok: false,
      refusal: "private",
    })
    expect(await fetchImage(web("https://[::1]/a.png"), net({}, {}).shown)).toEqual({ ok: false, refusal: "private" })
  })

  it("checks every redirect again and stops after three", async () => {
    const pages = {
      "https://images.example.com/a.png": { status: 302, location: "/b.png" },
      "https://images.example.com/b.png": { status: 200, body: png(10, 20) },
      "https://images.example.com/plain.png": { status: 301, location: "http://images.example.com/b.png" },
      "https://images.example.com/inside.png": { status: 307, location: "https://metadata.example.com/b.png" },
      "https://images.example.com/loop.png": { status: 302, location: "/loop.png" },
    }
    const hosts = { ...cdn, "metadata.example.com": ["169.254.169.254"] }
    expect(await fetchImage(web("https://images.example.com/a.png"), net(hosts, pages).shown)).toMatchObject({
      ok: true,
      width: 10,
      height: 20,
    })
    const plain = await fetchImage(web("https://images.example.com/plain.png"), net(hosts, pages).shown)
    expect(plain).toEqual({ ok: false, refusal: "address" })
    const inside = await fetchImage(web("https://images.example.com/inside.png"), net(hosts, pages).shown)
    expect(inside).toEqual({ ok: false, refusal: "private" })
    const looped = net(hosts, pages)
    expect(await fetchImage(web("https://images.example.com/loop.png"), looped.shown)).toEqual({
      ok: false,
      refusal: "unreachable",
    })
    expect(looped.asked).toHaveLength(4)
  })

  it("refuses a missing page, an unknown host, and bytes that are not a whole image", async () => {
    const webp = new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ")
    const pages = { "https://images.example.com/photo.webp": { status: 200, body: webp } }
    expect(await fetchImage(web("https://images.example.com/gone.png"), net(cdn, pages).shown)).toEqual({
      ok: false,
      refusal: "status",
    })
    expect(await fetchImage(web("https://nowhere.example.com/a.png"), net(cdn, pages).shown)).toEqual({
      ok: false,
      refusal: "unreachable",
    })
    expect(await fetchImage(web("https://images.example.com/photo.webp"), net(cdn, pages).shown)).toEqual({
      ok: false,
      refusal: "type",
    })
  })

  it("refuses an image at or over the size limit, from its length or from what arrives", async () => {
    const pages = {
      "https://images.example.com/said.png": { status: 200, length: 100, body: png(1, 1) },
      "https://images.example.com/sent.png": { status: 200, body: png(1, 1) },
    }
    expect(await fetchImage(web("https://images.example.com/said.png"), net(cdn, pages).shown, { cap: 100 })).toEqual({
      ok: false,
      refusal: "size",
    })
    expect(await fetchImage(web("https://images.example.com/sent.png"), net(cdn, pages).shown, { cap: 24 })).toEqual({
      ok: false,
      refusal: "size",
    })
  })

  it("refuses a small file whose image passes forty million pixels, before anything decodes it", async () => {
    const pages = { "https://images.example.com/huge.png": { status: 200, body: png(30_000, 30_000) } }
    expect(await fetchImage(web("https://images.example.com/huge.png"), net(cdn, pages).shown)).toEqual({
      ok: false,
      refusal: "size",
    })
  })

  it("stops waiting when the server does not answer in time", async () => {
    const slow: PinnedNet = {
      resolve: async () => [{ address: "93.184.216.34", family: 4 }],
      get: (_url, _at, signal) =>
        new Promise((_done, failed) => signal.addEventListener("abort", () => failed(signal.reason))),
    }
    expect(await fetchImage(web("https://images.example.com/slow.png"), slow, { wait: 20 })).toEqual({
      ok: false,
      refusal: "timeout",
    })
  })

  it("stops waiting when the name server does not answer in time", async () => {
    const silent: PinnedNet = {
      resolve: () => new Promise(() => {}),
      get: async () => {
        throw new Error("never reached")
      },
    }
    expect(await fetchImage(web("https://blackhole.example.com/a.png"), silent, { wait: 20 })).toEqual({
      ok: false,
      refusal: "timeout",
    })
  })

  it("asks a name server that never answers without holding a thread other work waits on", async () => {
    const server = createSocket("udp4")
    await new Promise<void>((done) => server.bind(0, "127.0.0.1", done))
    const silent = pinnedNet("image/png", "test", [`127.0.0.1:${String(server.address().port)}`])
    try {
      const started = performance.now()
      const asked = Array.from({ length: 8 }, (_, at) =>
        fetchImage(web(`https://host${String(at)}.blackhole.example.com/a.png`), silent, { wait: 300 }),
      )
      const read = performance.now()
      await readFile(fileURLToPath(import.meta.url))
      expect(performance.now() - read).toBeLessThan(250)
      for (const answer of await Promise.all(asked)) expect(answer).toEqual({ ok: false, refusal: "timeout" })
      expect(performance.now() - started).toBeLessThan(1_500)
    } finally {
      server.close()
    }
  })
})

const corpus = await logoCorpus()
const served = (name: string, bytes: Uint8Array) =>
  net(cdn, { [`https://images.example.com/${name}`]: { status: 200, body: bytes } }).shown

async function inkOf(bytes: Uint8Array) {
  const { data, info } = await sharp(bytes).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true })
  return { ink: inkBox(data, info.width, info.height, 1), width: info.width, height: info.height }
}

describe("the logo corpus fetched by an agent", () => {
  it.each(corpus.filter((file) => !file.hostile).map((file) => [file.name, file] as const))(
    "takes %s, cut to its ink",
    async (name, file) => {
      const fetched = await fetchImage(web(`https://images.example.com/${name}`), served(name, file.bytes))
      if (!fetched.ok) throw new Error(`${name} refused: ${fetched.refusal}`)
      const ink = file.ink ?? { x: 0, y: 0, w: file.size!.width, h: file.size!.height }
      expect(Math.abs(fetched.width - ink.w)).toBeLessThanOrEqual(2)
      expect(Math.abs(fetched.height - ink.h)).toBeLessThanOrEqual(2)
      expect(activeParts(fetched.bytes)).toEqual([])
    },
  )

  it("cuts a see-through margin to within two pixels of the ink, keeping a vector as a vector", async () => {
    for (const name of ["png-margin-40.png", "webp-vp8x-alpha.webp"]) {
      const file = corpus.find((each) => each.name === name)!
      const fetched = await fetchImage(web(`https://images.example.com/${name}`), served(name, file.bytes))
      if (!fetched.ok) throw new Error(fetched.refusal)
      expect(fetched.type).toBe("image/png")
      const cut = await inkOf(fetched.bytes)
      expect(cut.ink).not.toBeNull()
      expect(Math.max(cut.ink!.x, cut.ink!.y, cut.width - cut.ink!.w, cut.height - cut.ink!.h)).toBeLessThanOrEqual(2)
    }
    const svg = corpus.find((each) => each.name === "svg-single-path-art.svg")!
    const fetched = await fetchImage(web("https://images.example.com/mark.svg"), served("mark.svg", svg.bytes))
    if (!fetched.ok) throw new Error(fetched.refusal)
    expect(fetched.type).toBe("image/svg+xml")
    const view = /viewBox="([^"]+)"/.exec(new TextDecoder().decode(fetched.bytes))![1]!.split(" ").map(Number)
    for (const [at, value] of [30, 30, 40, 40].entries()) expect(Math.abs(view[at]! - value)).toBeLessThanOrEqual(2)
  })

  it("leaves a JPEG and an image with no see-through pixels byte for byte as sent", async () => {
    for (const name of ["jpeg-white-box.jpg", "webp-vp8.webp", "png-wordmark-6x1.png"]) {
      const file = corpus.find((each) => each.name === name)!
      const fetched = await fetchImage(web(`https://images.example.com/${name}`), served(name, file.bytes))
      expect(fetched.ok && fetched.bytes).toEqual(file.bytes)
    }
  })

  it("refuses a file that claims see-through pixels but does not decode", async () => {
    const broken = corpus.find((each) => each.name === "png-margin-40.png")!.bytes.slice(0, 60)
    expect(await fetchImage(web("https://images.example.com/broken.png"), served("broken.png", broken))).toEqual({
      ok: false,
      refusal: "type",
    })
  })

  it.each(corpus.filter((file) => file.hostile).map((file) => [file.name, file] as const))(
    "refuses %s or stores nothing active or outside in it",
    async (name, file) => {
      const fetched = await fetchImage(web(`https://images.example.com/${name}`), served(name, file.bytes))
      if (fetched.ok) expect(activeParts(fetched.bytes)).toEqual([])
      else expect(["type", "size"]).toContain(fetched.refusal)
    },
  )
})

const drawingChild = () =>
  readdirSync("/proc/self/task")
    .flatMap((task) => readFileSync(`/proc/self/task/${task}/children`, "utf8").trim().split(" "))
    .filter((pid) => pid !== "" && readFileSync(`/proc/${pid}/cmdline`, "utf8").includes("svg-draw-child"))
    .map(Number)[0]!

describe("pictures are read in a child, each account in its turn", () => {
  const logo = new TextEncoder().encode(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect x="50" y="50" width="100" height="100" fill="navy"/></svg>',
  )

  it("answers one account past its share that AirDesign is busy, never that the picture is unreadable, while another account's picture is read", async () => {
    const mine = Array.from({ length: 6 }, () => readImage(logo, "flood@example.com"))
    const theirs = readImage(logo, "honest@example.com")
    const answers = await Promise.all(mine)
    expect(answers.flatMap((answer) => (answer.ok ? [] : [answer.refusal]))).toEqual(["busy"])
    expect(await theirs).toMatchObject({ ok: true, width: 100, height: 100 })
  }, 30_000)

  it.each([
    ["a drawing", logo],
    ["a see-through PNG", corpus.find((file) => file.name === "png-margin-40.png")!.bytes],
  ])(
    "says it stopped, never that the file is unreadable, when the child ends while it reads %s",
    async (_name, bytes) => {
      expect(await readImage(bytes, "stopped@example.com")).toMatchObject({ ok: true })
      const child = drawingChild()
      process.kill(child, "SIGSTOP")
      const reading = readImage(bytes, "stopped@example.com")
      await setImmediate()
      process.kill(child, "SIGKILL")
      expect(await reading).toEqual({ ok: false, refusal: "stopped" })
      expect(await readImage(bytes, "stopped@example.com")).toMatchObject({ ok: true })
    },
    30_000,
  )

  it("cuts large see-through pictures in the child, so the server's memory and files stay free", async () => {
    const width = 8_000
    const height = 5_000
    const block = await sharp({ create: { width: 40, height: 30, channels: 4, background: "navy" } })
      .png()
      .toBuffer()
    const sheer = new Uint8Array(
      await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: block, left: 4_000, top: 2_500 }])
        .png()
        .toBuffer(),
    )
    const before = process.memoryUsage.rss()
    let peak = before
    const watch = setInterval(() => {
      peak = Math.max(peak, process.memoryUsage.rss())
    }, 10)
    const cut = Array.from({ length: 16 }, () => readImage(sheer, "flood@example.com"))
    const read = performance.now()
    await readFile(fileURLToPath(import.meta.url))
    expect(performance.now() - read).toBeLessThan(250)
    const answers = await Promise.all(cut)
    clearInterval(watch)
    expect(answers.filter((answer) => answer.ok)).toHaveLength(5)
    expect(answers[0]).toMatchObject({ ok: true, width: 40, height: 30 })
    expect(peak - before).toBeLessThan(150_000_000)
  }, 120_000)
})
