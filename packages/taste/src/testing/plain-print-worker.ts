import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parentPort } from "node:worker_threads"
import { crc32, deflateSync } from "node:zlib"

const packages = fileURLToPath(new URL("../../../", import.meta.url))

registerHooks({
  resolve(specifier, context, next) {
    const workspace = /^@airdesign\/([a-z0-9-]+)$/.exec(specifier)
    const source = workspace === null ? undefined : `${packages}${workspace[1]!}/src/index.ts`
    if (source !== undefined && existsSync(source)) return { url: pathToFileURL(source).href, shortCircuit: true }
    if (specifier.startsWith(".") && specifier.endsWith(".js") && context.parentURL !== undefined) {
      const typed = new URL(specifier.replace(/\.js$/, ".ts"), context.parentURL)
      if (existsSync(fileURLToPath(typed))) return { url: typed.href, shortCircuit: true }
    }
    return next(specifier, context)
  },
})

const { drawStudio, readStudio } = await import("../families/figures/index.js")
const { keepStoredMesh, studioPrints } = await import("../index.js")

const longest = 1_599
const pixels = 1_600_000

const chunk = (kind: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(kind, "latin1"), data])
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(data.length)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, sum])
}

function blank(w: number, h: number): string {
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0)
  head.writeUInt32BE(h, 4)
  head.set([8, 6], 8)
  const rows = Buffer.alloc((w * 4 + 1) * h)
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ])
  return `data:image/png;base64,${png.toString("base64")}`
}

const threadMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

function plain(key: string) {
  const { pins, low, high, labels, lit, measures } = drawStudio(
    readStudio(JSON.parse(key) as Readonly<Record<string, unknown>>),
    "drag",
  )
  const [w, h] = [high[0] - low[0], high[1] - low[1]]
  const scale = Math.min(longest / Math.max(w, h), Math.sqrt(pixels / (w * h)))
  return { pins, low, high, labels, lit, measures, asset: blank(Math.ceil(w * scale), Math.ceil(h * scale)) }
}

type Ask = {
  readonly plain: boolean
  readonly key: string
  readonly meshes: readonly (readonly [string, Uint8Array])[]
}

parentPort!.on("message", ({ key, meshes, plain: plainly }: Ask) => {
  for (const [sha256, bytes] of meshes) keepStoredMesh(sha256, bytes)
  const since = threadMs()
  let print: unknown
  try {
    print = plainly ? plain(key) : studioPrints.printed(key)
  } catch {
    print = undefined
  }
  parentPort!.postMessage({ key, ms: threadMs() - since, ...(print === undefined ? {} : { print }) })
})
