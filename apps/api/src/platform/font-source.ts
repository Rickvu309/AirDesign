import { readFile } from "node:fs/promises"
import {
  holdsWeight,
  namedFace,
  pickServedFace,
  weightRange,
  fontFaces,
  fontRevision,
  fontRoutes,
  resolveFont,
  type FontFamily,
  type FontFile,
} from "@airdesign/fonts"
import type { OriginalStore } from "./original-store.js"

function nearestHeldWeight(faces: readonly FontFile[], weight: number): number | undefined {
  const nearest = pickServedFace(faces, weight, false)
  if (nearest === undefined) return undefined
  const [low, high] = weightRange(nearest)
  return Math.max(low, Math.min(high, weight))
}

type FontStore = Pick<OriginalStore, "read" | "write">

const upstream = `https://raw.githubusercontent.com/google/fonts/${fontRevision}`
const prefix = `fonts/${fontRevision}`
const maximumFile = 32 * 1024 * 1024
const bytesHeld = 64 * 1024 * 1024
export const fontLoadsAtOnce = 4
const localFaces: Readonly<Record<string, readonly FontFile[]>> = {
  "Liberation Sans Narrow": [
    { file: "LiberationSansNarrow-Regular.ttf", style: "normal", weight: "400" },
    { file: "LiberationSansNarrow-Italic.ttf", style: "italic", weight: "400" },
    { file: "LiberationSansNarrow-Bold.ttf", style: "normal", weight: "700" },
    { file: "LiberationSansNarrow-BoldItalic.ttf", style: "italic", weight: "700" },
  ],
  Geist: [
    { file: "Geist[wght].ttf", style: "normal", weight: "100 900" },
    { file: "Geist-Italic[wght].ttf", style: "italic", weight: "100 900" },
  ],
}

class LibraryOff extends Error {}

export class FontSource {
  private readonly pending = new Map<string, Promise<readonly FontFile[]>>()
  private readonly store: FontStore | undefined
  private readonly network: typeof fetch | null
  private readonly budget: number
  private readonly held = new Map<string, { readonly bytes: Promise<Buffer>; size: number }>()
  private heldBytes = 0
  private loading = 0
  private readonly queued: (() => void)[] = []

  constructor(store: FontStore | undefined, network: typeof fetch | null = fetch, budget = bytesHeld) {
    this.store = store
    this.network = network
    this.budget = budget
  }

  private async request(url: string, init?: RequestInit): Promise<Response> {
    if (this.network === null) throw new LibraryOff()
    const response = await this.network(url, { ...init, signal: AbortSignal.timeout(30_000), redirect: "error" })
    if (!response.ok) throw new Error("font download")
    return response
  }

  private async bytes(response: Response): Promise<Buffer> {
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of response.body ?? []) {
      size += chunk.length
      if (size > maximumFile) throw new Error("font size")
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }

  private key(family: FontFamily, file: string): string {
    return `${prefix}/${family.folder}/${file}`
  }

  private asset(family: FontFamily, file: string): Promise<Buffer> {
    const key = `${family.folder}/${file}`
    const found = this.held.get(key)
    if (found !== undefined) {
      this.held.delete(key)
      this.held.set(key, found)
      return found.bytes
    }
    const entry = { bytes: this.gated(() => this.load(family, file)), size: 0 }
    this.held.set(key, entry)
    entry.bytes.then(
      (bytes) => {
        entry.size = bytes.byteLength
        this.heldBytes += entry.size
        for (const [each, held] of this.held) {
          if (this.heldBytes <= this.budget) break
          if (held.size === 0) continue
          this.held.delete(each)
          this.heldBytes -= held.size
        }
      },
      () => this.held.delete(key),
    )
    return entry.bytes
  }

  private async gated(load: () => Promise<Buffer>): Promise<Buffer> {
    if (this.loading < fontLoadsAtOnce) this.loading += 1
    else await new Promise<void>((given) => this.queued.push(given))
    try {
      return await load()
    } finally {
      const next = this.queued.shift()
      if (next === undefined) this.loading -= 1
      else next()
    }
  }

  private async load(family: FontFamily, file: string): Promise<Buffer> {
    if (family.folder === "local" || file === "Tinos-LICENSE.txt")
      return readFile(new URL(`../../fonts/${file}`, import.meta.url))
    const key = this.key(family, file)
    const carried = await readFile(new URL(`../../${key}`, import.meta.url)).catch(() => undefined)
    if (carried !== undefined) return carried
    if (this.store === undefined) throw new Error("font storage")
    const stored = await this.store.read(key)
    if (stored !== undefined) return Buffer.from(stored)
    const bytes = await this.bytes(await this.request(`${upstream}/${family.folder}/${encodeURIComponent(file)}`))
    await this.store.write(key, bytes)
    return bytes
  }

  private async prepare(family: FontFamily): Promise<readonly FontFile[]> {
    if (family.folder === "local") return localFaces[family.family] ?? []
    const metadata = (await this.asset(family, "METADATA.pb")).toString("utf8")
    const faces = fontFaces(family, metadata)
    await this.asset(family, family.notice)
    for (const face of faces) await this.asset(family, face.file)
    return faces
  }

  private ready(family: FontFamily): Promise<readonly FontFile[]> {
    let pending = this.pending.get(family.family)
    if (pending !== undefined) return pending
    pending = this.prepare(family).catch((error: unknown) => {
      this.pending.delete(family.family)
      throw error
    })
    this.pending.set(family.family, pending)
    return pending
  }

  async family(name: string) {
    const family = resolveFont(name)
    if (family === undefined) return { ok: false, refusal: "unknown", family: name } as const
    const faces = await this.ready(family).catch((error: unknown) => {
      if (error instanceof LibraryOff) return undefined
      throw error
    })
    if (faces === undefined) return { ok: false, refusal: "off", family: name } as const
    const url = (file: string) =>
      `${fontRoutes.file.path}?family=${encodeURIComponent(family.family)}&file=${encodeURIComponent(file)}&v=${fontRevision}`
    const named = namedFace(name)
    const weight = named === undefined ? undefined : nearestHeldWeight(faces, named.weight)
    const chosen =
      weight === undefined
        ? faces
        : faces
            .filter((face) => holdsWeight(face, weight))
            .map((face) => ({ ...face, weight: face.weight.includes(" ") ? String(weight) : "400" }))
    if (chosen.length === 0) return { ok: false, refusal: "unknown", family: name } as const
    return {
      ok: true,
      family: named?.typeface ?? family.family,
      license: family.license,
      notice: url(family.notice),
      faces: chosen.map((face) => ({ ...face, url: url(face.file) })),
    } as const
  }

  async file(name: string, file: string): Promise<Buffer | undefined> {
    const family = resolveFont(name)
    if (family === undefined) return undefined
    const faces = await this.ready(family).catch((error: unknown) => {
      if (error instanceof LibraryOff) return undefined
      throw error
    })
    if (faces === undefined) return undefined
    if (file !== family.notice && !faces.some((face) => face.file === file)) return undefined
    return this.asset(family, file)
  }
}
