import {
  exactFamily,
  fallbackFont,
  fontRoutes,
  pickServedFace,
  servedFontAlias,
  type ServedFace,
} from "@airdesign/fonts"

const outputFontWait = 10_000

export async function beforeFontDeadline(work: Promise<boolean>, limit = outputFontWait): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      work,
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), limit)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

type FontIssue = { readonly family: string; readonly refusal: "unknown" | "unavailable" }
type Face = ServedFace & { readonly url: string }
type Manifest = { readonly ok: true; readonly family: string; readonly faces: readonly Face[] }

function manifest(raw: unknown): raw is Manifest {
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("ok" in raw) ||
    raw.ok !== true ||
    !("family" in raw) ||
    typeof raw.family !== "string" ||
    !("faces" in raw) ||
    !Array.isArray(raw.faces)
  )
    return false
  return (
    raw.faces.length > 0 &&
    raw.faces.every(
      (face: unknown) =>
        typeof face === "object" &&
        face !== null &&
        "url" in face &&
        typeof face.url === "string" &&
        face.url.startsWith(`${fontRoutes.file.path}?`) &&
        "style" in face &&
        (face.style === "normal" || face.style === "italic") &&
        "weight" in face &&
        typeof face.weight === "string" &&
        /^\d+( \d+)?$/.test(face.weight),
    )
  )
}

export type InstalledFace = {
  readonly family: string
  readonly url: string
  readonly style: string
  readonly weight: string
}

const installed = new WeakMap<Document, InstalledFace[]>()
const exact = new WeakMap<Document, Map<string, FontFace>>()
const reads = new Map<string, Promise<Uint8Array<ArrayBuffer>>>()

const busyTries = 4

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

async function untilServed(
  ask: () => Promise<Response>,
  wait: (ms: number) => Promise<void> = pause,
): Promise<Response> {
  for (let tried = 1; ; tried += 1) {
    const answer = await ask()
    if (answer.status !== 503 || tried >= busyTries) return answer
    const said = Number(answer.headers.get("retry-after"))
    await wait(Math.min(30, Number.isFinite(said) && said > 0 ? said : 2 ** tried) * 1000)
  }
}

export const fetchServed = (path: string, init?: RequestInit): Promise<Response> =>
  untilServed(() => fetch(new URL(path, import.meta.url), init))

export function readServedFile(url: string): Promise<Uint8Array<ArrayBuffer>> {
  let pending = reads.get(url)
  if (pending === undefined) {
    pending = fetchServed(url, { cache: "force-cache", signal: AbortSignal.timeout(30_000) })
      .then(async (response) => {
        if (!response.ok) throw new Error("Served face unavailable")
        return new Uint8Array(await response.arrayBuffer())
      })
      .finally(() => reads.delete(url))
    reads.set(url, pending)
  }
  return pending
}

export async function installExactFace(doc: Document, file: Face, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  const family = exactFamily(file.url)
  const kept = installed.get(doc) ?? []
  if (kept.some((face) => face.family === family)) return
  const weight = "1 1000"
  const face = await new FontFace(family, bytes, { style: file.style, weight }).load()
  const current = installed.get(doc) ?? []
  if (current.some((face) => face.family === family)) return
  doc.fonts.add(face)
  let registered = exact.get(doc)
  if (registered === undefined) exact.set(doc, (registered = new Map()))
  registered.set(family, face)
  installed.set(doc, [...current, { ...file, family, weight }])
}

export function forgetExactFace(doc: Document, file: Face): void {
  const family = exactFamily(file.url)
  const registered = exact.get(doc)
  const face = registered?.get(family)
  if (face === undefined) return
  doc.fonts.delete(face)
  registered?.delete(family)
  installed.set(
    doc,
    installedFaces(doc).filter((entry) => entry.family !== family),
  )
}

export function installedFaces(doc: Document): readonly InstalledFace[] {
  return installed.get(doc) ?? []
}

async function installSingleFace(doc: Document, file: Face): Promise<void> {
  const family = exactFamily(file.url)
  if (installedFaces(doc).some((face) => face.family === family)) return
  const bytes = await readServedFile(file.url)
  await installExactFace(doc, file, bytes)
}

async function installFonts(doc: Document, family: Manifest): Promise<void> {
  const alias = servedFontAlias(family.family)
  const faces = await Promise.all(
    family.faces.map(async (file) => {
      const face = new FontFace(alias, await readServedFile(file.url), { style: file.style, weight: file.weight })
      return face.load()
    }),
  )
  for (const face of faces) doc.fonts.add(face)
  const kept = installed.get(doc) ?? []
  for (const file of family.faces) kept.push({ family: alias, url: file.url, style: file.style, weight: file.weight })
  installed.set(doc, kept)
}

export class FontLoader {
  private readonly pending = new Map<string, Promise<FontIssue | null>>()
  private readonly faceLoads = new Map<string, Promise<FontIssue | null>>()
  private readonly singlePending = new Map<string, Promise<FontIssue | null>>()
  private readonly manifests = new Map<string, Promise<Manifest | null>>()
  private readonly settled = new Set<string>()
  private readonly facesSettled = new Set<string>()
  private readonly singleSettled = new Set<string>()
  private readonly singleFamilies = new Map<string, string>()
  private readonly watchers = new Set<() => void>()
  private readonly served = new Map<string, { readonly family: string; readonly faces: readonly ServedFace[] }>()
  private readonly network: typeof fetchServed
  private readonly install: (family: Manifest) => Promise<void>
  private readonly installSingle: (file: Face) => Promise<void>
  private changeCount = 0

  constructor(
    doc: Document,
    network: typeof fetchServed = fetchServed,
    install = (family: Manifest) => installFonts(doc, family),
    installSingle = (file: Face) => installSingleFace(doc, file),
  ) {
    this.network = network
    this.install = install
    this.installSingle = installSingle
  }

  ready(name: string): boolean {
    return this.settled.has(name.toLowerCase())
  }

  facesReady(name: string): boolean {
    const key = name.toLowerCase()
    return this.facesSettled.has(key) || this.settled.has(key)
  }

  faceReady(name: string, weight: number, italic = false): boolean {
    return this.ready(name) || this.singleSettled.has(this.faceKey(name, weight, italic))
  }

  faces(name: string): readonly ServedFace[] | undefined {
    return this.served.get(name.toLowerCase())?.faces
  }

  async files(name: string): Promise<readonly Face[]> {
    return (await this.manifest(name))?.faces ?? []
  }

  servedFamily(name: string): string | undefined {
    return this.ready(name) ? this.served.get(name.toLowerCase())?.family : undefined
  }

  servedFaceFamily(name: string, weight: number, italic = false): string | undefined {
    const exactName = this.singleFamilies.get(this.faceKey(name, weight, italic))
    if (exactName !== undefined) return exactName
    const full = this.servedFamily(name)
    return full === undefined ? undefined : servedFontAlias(full)
  }

  settledCount(): number {
    return this.settled.size
  }

  version(): number {
    return this.changeCount
  }

  subscribe(watcher: () => void): () => void {
    this.watchers.add(watcher)
    return () => {
      this.watchers.delete(watcher)
    }
  }

  loadFaces(name: string): Promise<FontIssue | null> {
    const key = name.toLowerCase()
    if (this.facesReady(name)) return Promise.resolve(null)
    let pending = this.faceLoads.get(key)
    if (pending !== undefined) return pending
    pending = this.manifest(name)
      .then((raw): FontIssue | null => {
        if (raw === null) {
          this.facesSettled.add(key)
          return { family: name, refusal: "unknown" }
        }
        this.rememberManifest(key, raw)
        this.facesSettled.add(key)
        return null
      })
      .catch((): FontIssue => ({ family: name, refusal: "unavailable" }))
      .then((issue) => {
        if (issue?.refusal === "unavailable") this.faceLoads.delete(key)
        this.tell()
        return issue
      })
    this.faceLoads.set(key, pending)
    return pending
  }

  loadFace(name: string, weight: number, italic = false): Promise<FontIssue | null> {
    if (this.ready(name)) return Promise.resolve(null)
    const key = this.faceKey(name, weight, italic)
    let pending = this.singlePending.get(key)
    if (pending !== undefined) return pending
    pending = this.registerFace(name, weight, italic, key)
      .catch((): FontIssue => ({ family: name, refusal: "unavailable" }))
      .then((issue) => {
        if (issue?.refusal === "unavailable") this.singlePending.delete(key)
        else this.singleSettled.add(key)
        this.tell()
        return issue
      })
    this.singlePending.set(key, pending)
    return pending
  }

  load(name: string): Promise<FontIssue | null> {
    const key = name.toLowerCase()
    let pending = this.pending.get(key)
    if (pending !== undefined) return pending
    pending = this.register(name)
      .catch((): FontIssue => ({ family: name, refusal: "unavailable" }))
      .then((issue) => {
        if (issue?.refusal === "unavailable") this.pending.delete(key)
        else this.settled.add(key)
        this.tell()
        return issue
      })
    this.pending.set(key, pending)
    this.tell()
    return pending
  }

  private faceKey(name: string, weight: number, italic: boolean): string {
    return `${name.toLowerCase()}:${String(weight)}:${italic ? "i" : "n"}`
  }

  private rememberManifest(key: string, raw: Manifest): void {
    this.served.set(key, { family: raw.family, faces: raw.faces.map(({ style, weight }) => ({ style, weight })) })
  }

  private tell(): void {
    this.changeCount += 1
    for (const watcher of this.watchers) watcher()
  }

  private manifest(name: string): Promise<Manifest | null> {
    const key = name.toLowerCase()
    let pending = this.manifests.get(key)
    if (pending === undefined) {
      pending = this.requestManifest(name).catch((error: unknown) => {
        this.manifests.delete(key)
        throw error
      })
      this.manifests.set(key, pending)
    }
    return pending
  }

  private async requestManifest(name: string): Promise<Manifest | null> {
    const response = await this.network(`${fontRoutes.family.path}?family=${encodeURIComponent(name)}`, {
      signal: AbortSignal.timeout(45_000),
    })
    if (response.status === 404 && name.toLowerCase() !== fallbackFont.toLowerCase()) return null
    if (!response.ok) throw new Error("font source")
    const raw: unknown = await response.json()
    if (!manifest(raw)) throw new Error("font manifest")
    return raw
  }

  private async registerFace(
    name: string,
    weight: number,
    italic: boolean,
    faceKey: string,
  ): Promise<FontIssue | null> {
    const raw = await this.manifest(name)
    if (raw === null) return { family: name, refusal: "unknown" }
    const familyKey = name.toLowerCase()
    this.rememberManifest(familyKey, raw)
    this.facesSettled.add(familyKey)
    const picked = pickServedFace(raw.faces, weight, italic)
    if (picked === undefined) return { family: name, refusal: "unknown" }
    await this.installSingle(picked)
    this.singleFamilies.set(faceKey, exactFamily(picked.url))
    return null
  }

  private async register(name: string): Promise<FontIssue | null> {
    const raw = await this.manifest(name)
    if (raw === null) return { family: name, refusal: "unknown" }
    const key = name.toLowerCase()
    this.rememberManifest(key, raw)
    this.facesSettled.add(key)
    await this.install(raw)
    return null
  }
}

const loaders = new WeakMap<Document, FontLoader>()
export function fontsFor(doc: Document): FontLoader | undefined {
  if (typeof FontFace === "undefined" || doc.fonts === undefined) return undefined
  let loader = loaders.get(doc)
  if (loader === undefined) {
    loader = new FontLoader(doc)
    loaders.set(doc, loader)
  }
  return loader
}
