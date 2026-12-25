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
import { FairQueue, type Shares } from "./fair-queue.js"
import type { OriginalStore } from "./original-store.js"

function nearestHeldWeight(faces: readonly FontFile[], weight: number): number | undefined {
  const nearest = pickServedFace(faces, weight, false)
  if (nearest === undefined) return undefined
  const [low, high] = weightRange(nearest)
  return Math.max(low, Math.min(high, weight))
}

type FontStore = Pick<OriginalStore, "read"> & { write(key: string, bytes: Uint8Array): Promise<unknown> }

const upstream = `https://raw.githubusercontent.com/google/fonts/${fontRevision}`
const prefix = `fonts/${fontRevision}`
const maximumFile = 32 * 1024 * 1024
const bytesHeld = 64 * 1024 * 1024
export const fontLoadsAtOnce = 4
export const fontShares: Shares = { perLane: 64, anonymous: 32, total: 512, ceiling: 1024 }
export const serverLane = "server"

export class FontBusy extends Error {}

type Ticket = { started: boolean; readonly run: () => void }
type HeldFile = { bytes: Promise<Buffer>; size: number; readonly lanes: Set<string>; ticket?: Ticket }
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
  private readonly pending = new Map<
    string,
    { readonly faces: Promise<readonly FontFile[]>; readonly lanes: Set<string> }
  >()
  private readonly store: FontStore | undefined
  private readonly network: typeof fetch | null
  private readonly budget: number
  private readonly held = new Map<string, HeldFile>()
  private heldBytes = 0
  private readonly turns = new Map<string, Promise<unknown>>()
  private loading = 0
  private readonly queued: FairQueue<Ticket>

  constructor(
    store: FontStore | undefined,
    network: typeof fetch | null = fetch,
    budget = bytesHeld,
    shares = fontShares,
  ) {
    this.store = store
    this.network = network
    this.budget = budget
    this.queued = new FairQueue(shares)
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

  private joined(ticket: Ticket | undefined, lanes: Iterable<string>): boolean {
    if (ticket === undefined || ticket.started) return false
    let added = false
    for (const lane of lanes) added = this.queued.add(lane, ticket) || added
    if (added) this.pump()
    return added
  }

  private join(held: HeldFile, lanes: Iterable<string>): void {
    const added = [...lanes].filter((lane) => !held.lanes.has(lane))
    for (const lane of added) held.lanes.add(lane)
    this.joined(held.ticket, added)
  }

  private asset(family: FontFamily, file: string, lanes: Iterable<string>): Promise<Buffer> {
    const key = `${family.folder}/${file}`
    const found = this.held.get(key)
    if (found !== undefined) {
      this.held.delete(key)
      this.held.set(key, found)
      this.join(found, lanes)
      return found.bytes
    }
    const entry: HeldFile = { bytes: Promise.resolve(Buffer.alloc(0)), size: 0, lanes: new Set(lanes) }
    entry.bytes = this.carried(family, file).then((near) => {
      if (near !== undefined) return near
      const gated = this.gated(entry.lanes, () => this.load(family, file))
      if (gated.ticket !== undefined) entry.ticket = gated.ticket
      return gated.bytes
    })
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

  private gated(
    lanes: Iterable<string>,
    load: () => Promise<Buffer>,
  ): { readonly bytes: Promise<Buffer>; readonly ticket?: Ticket } {
    let ticket: Ticket | undefined
    const bytes = new Promise<Buffer>((resolve, reject) => {
      ticket = {
        started: false,
        run: () => {
          load()
            .then(resolve, reject)
            .finally(() => {
              this.loading -= 1
              this.pump()
            })
        },
      }
    })
    if (!this.joined(ticket, lanes)) return { bytes: Promise.reject(new FontBusy()) }
    return { bytes, ticket: ticket! }
  }

  private pump(): void {
    while (this.loading < fontLoadsAtOnce) {
      const ticket = this.queued.next()
      if (ticket === undefined) return
      if (ticket.started) continue
      ticket.started = true
      this.loading += 1
      ticket.run()
    }
  }

  private async carried(family: FontFamily, file: string): Promise<Buffer | undefined> {
    if (family.folder === "local" || file === "Tinos-LICENSE.txt")
      return readFile(new URL(`../../fonts/${file}`, import.meta.url))
    const key = this.key(family, file)
    return readFile(new URL(`../../${key}`, import.meta.url)).catch(() => undefined)
  }

  private async load(family: FontFamily, file: string): Promise<Buffer> {
    const key = this.key(family, file)
    if (this.store === undefined) throw new Error("font storage")
    const stored = await this.store.read(key)
    if (stored !== undefined) return Buffer.from(stored)
    const bytes = await this.bytes(await this.request(`${upstream}/${family.folder}/${encodeURIComponent(file)}`))
    await this.store.write(key, bytes)
    return bytes
  }

  private async prepare(family: FontFamily, lanes: Set<string>): Promise<readonly FontFile[]> {
    if (family.folder === "local") return localFaces[family.family] ?? []
    const metadata = (await this.asset(family, "METADATA.pb", lanes)).toString("utf8")
    const faces = fontFaces(family, metadata)
    if (this.network === null)
      for (const file of [family.notice, ...faces.map((face) => face.file)]) await this.asset(family, file, lanes)
    return faces
  }

  private ready(family: FontFamily, lane: string): Promise<readonly FontFile[]> {
    const pending = this.pending.get(family.family)
    if (pending !== undefined) {
      if (!pending.lanes.has(lane)) {
        pending.lanes.add(lane)
        for (const [key, held] of this.held) if (key.startsWith(`${family.folder}/`)) this.join(held, [lane])
      }
      return pending.faces
    }
    const lanes = new Set([lane])
    const faces = this.prepare(family, lanes).catch((error: unknown) => {
      this.pending.delete(family.family)
      throw error
    })
    this.pending.set(family.family, { faces, lanes })
    return faces
  }

  async family(name: string, lane: string = serverLane) {
    const family = resolveFont(name)
    if (family === undefined) return { ok: false, refusal: "unknown", family: name } as const
    const faces = await this.ready(family, lane).catch((error: unknown) => {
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

  async warm(name: string): Promise<void> {
    const answer = await this.family(name)
    if (answer.ok) for (const face of answer.faces) await this.file(name, face.file)
  }

  async file(name: string, file: string, lane: string = serverLane): Promise<Buffer | undefined> {
    const family = resolveFont(name)
    if (family === undefined) return undefined
    const faces = await this.ready(family, lane).catch((error: unknown) => {
      if (error instanceof LibraryOff) return undefined
      throw error
    })
    if (faces === undefined) return undefined
    if (file !== family.notice && !faces.some((face) => face.file === file)) return undefined
    if (this.held.has(`${family.folder}/${file}`)) return this.asset(family, file, [lane])
    const turn = `${lane}/${family.folder}`
    const bytes = (this.turns.get(turn) ?? Promise.resolve()).then(() => this.asset(family, file, [lane]))
    const over = Promise.allSettled([bytes]).then(() => {
      if (this.turns.get(turn) === over) this.turns.delete(turn)
    })
    this.turns.set(turn, over)
    return bytes
  }
}
