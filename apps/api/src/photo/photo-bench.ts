import { extname } from "node:path"
import type { DeckHost, SplitPart } from "@airdesign/agent"
import type { DeckId, PhotoRecipe, StoredPicture } from "@airdesign/catalog"
import { mediaTypeOf, sameValue } from "@airdesign/doom"

import { keepPhotoEdit, openPhoto } from "../doom/media-edit.js"
import { heldBytes, keepMedia, storedPixelSize } from "../doom/media.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { busy, DrawingBudget, PictureWorker, pictureLimits, spent } from "../platform/svg-draw.js"
import type { Finished, FinishAsk, PhotoAsk, Place, Shaded, ShadowAsk, Upright } from "./photo-asks.js"
import { KeptAnswers } from "./photo-kept.js"
import type { PhotoService, PlaceAsk, Served, SplitAsk } from "./photo-service.js"

export const photoRefusals = {
  owner: "This deck belongs to another account, or you can only view it.",
  storage: "This server keeps no picture files.",
  missing: "This deck no longer holds that picture, or the picture its look follows.",
  picture: "Only a still JPEG, PNG, WebP or GIF photo can be edited. This one is a drawing or it moves.",
  size: "The edited picture is too large to keep.",
  limit: "The deck or this account is at its storage limit.",
  spent: "This account used its photo editing time for now. Try again in some minutes.",
  busy: "AirDesign is busy with other photos. Try again in a minute.",
  service: "Cutting out and erasing are not available on this server right now. The other photo edits work.",
  place: "Photos of places can't be read on this server right now. Use another set, or try again later.",
  split:
    "Screenshots can't be split on this server right now. Try again later, or build the screen from layers yourself.",
  large:
    "This screenshot is too large to split. It can hold 16 million pixels, such as 1,280 by 12,000. Insert a part of the page and split that.",
  film: "This recording could not be opened. Export it again as an MP4 with H.264 and send that.",
  reader: "Recordings can't be read on this server right now. Try again later, or work from screenshots.",
  reading: "The recording is still being read. Make the same call again in about 15 seconds.",
  long: "This recording is too large to read at once. Send a shorter part of it.",
  subject: "No clear subject was found to cut out. Give cutOut a box around it.",
  waiting: "The photo is still being made. Send the same edit again in about 20 seconds.",
  solid: "The picture has no see-through background, so a shadow has nothing to follow. Cut it out first.",
  cut: "The subject is cut off by the edge of the photo, so a ground shadow would look wrong.",
  server: "The photo could not be edited. Try again.",
} as const

export type PhotoRefused = { readonly ok: false; readonly refusal: keyof typeof photoRefusals }
type Baked = {
  readonly ok: true
  readonly asset: StoredPicture
  readonly recipe: PhotoRecipe
  readonly width: number
  readonly height: number
  readonly alpha: boolean
  readonly fresh: boolean
  readonly same: boolean
}
type Shadowed = { readonly ok: true; readonly asset: StoredPicture; readonly place: Place; readonly fresh: boolean }

type Answered =
  | { readonly works: true; readonly props: Readonly<Record<string, string | number>>; readonly depth: string }
  | { readonly works: false; readonly why: string; readonly instead: "true" | "monument" | null }
type Placed =
  | (Omit<Extract<Answered, { readonly works: true }>, "depth"> & {
      readonly ok: true
      readonly depth: StoredPicture
      readonly fresh: boolean
    })
  | ({ readonly ok: true } & Extract<Answered, { readonly works: false }>)

type Sheeted = SplitPart extends infer Part
  ? Part extends { readonly sheet: unknown }
    ? Omit<Part, "sheet"> & { readonly sheet: number }
    : Part
  : never
type Parted = { readonly width: number; readonly height: number; readonly clear: boolean }
type Split = Parted & {
  readonly ok: true
  readonly layers: readonly SplitPart[]
}

export type AgentPhoto = NonNullable<DeckHost["photo"]>
export type Recorded = Awaited<ReturnType<AgentPhoto["recording"]>>
type RecordedAnswer = Exclude<Extract<Recorded, { readonly ok: true }>, { readonly send: unknown }>
type RecordedReel = Extract<RecordedAnswer, { readonly screens: unknown }>
type Reel = Omit<RecordedReel, "ok" | "screens"> & {
  readonly screens: readonly (Omit<RecordedReel["screens"][number], "picture"> & { readonly picture: string | null })[]
}
type RecordedAsk = {
  readonly deck: DeckId
  readonly sha256: StoredPicture
  readonly film: () => AsyncIterable<Uint8Array>
  readonly at?: readonly number[] | undefined
}

export type PhotoVisit = {
  readonly db: Sql
  readonly email: string
  readonly store: OriginalStore | undefined
  readonly stores: number
}

const childFile = new URL(`./photo-child${extname(new URL(import.meta.url).pathname)}`, import.meta.url)
const limits = { ...pictureLimits, readMs: 30_000, memoryMb: 1_200, total: 8, ceiling: 16 }

export const photoBudget = new DrawingBudget({})

const partsOnly = (recipe: PhotoRecipe, held: PhotoRecipe): boolean =>
  (Object.keys(recipe) as (keyof PhotoRecipe)[]).every((part) => sameValue(recipe[part], held[part]))

const refused = (refusal: PhotoRefused["refusal"]): PhotoRefused => ({ ok: false, refusal })

function late(ms: number): {
  readonly over: Promise<"waiting">
  readonly left: () => boolean
  readonly stop: () => void
} {
  let timer: NodeJS.Timeout | undefined
  let left = false
  const over = new Promise<"waiting">((resolve) => {
    timer = setTimeout(
      () => {
        left = true
        resolve("waiting")
      },
      Math.max(0, ms),
    )
    timer.unref()
  })
  return { over, left: () => left, stop: () => clearTimeout(timer) }
}

export class PhotoBench {
  private readonly service: PhotoService | undefined
  private readonly worker: PictureWorker
  private readonly answers = new KeptAnswers()

  constructor(service?: PhotoService, worker = new PictureWorker({ file: childFile, limits, budget: photoBudget })) {
    this.service = service
    this.worker = worker
  }

  private async asked<Answer>(
    lane: string,
    ask: PhotoAsk,
  ): Promise<Exclude<Answer, { refusal: string }> | PhotoRefused> {
    const answer = await this.worker.photo<Answer>(lane, ask)
    if (answer === undefined) return refused("server")
    if (answer === busy) return refused("busy")
    if (answer === spent) return refused("spent")
    if (typeof answer === "object" && answer !== null && "refusal" in answer)
      return refused(answer.refusal as PhotoRefused["refusal"])
    return answer as Exclude<Answer, { refusal: string }>
  }

  private async served(key: string, ask: () => Promise<Served>, left: () => boolean): Promise<Served> {
    const answer = await this.answers.get(key, ask)
    if (!answer.ok && left()) this.answers.miss(key, answer)
    return answer
  }

  private async cleaned(
    lane: string,
    original: StoredPicture,
    bytes: Uint8Array,
    { erase, cutOut }: PhotoRecipe,
    left: () => boolean,
  ): Promise<Pick<FinishAsk, "source" | "cut" | "shape"> | PhotoRefused> {
    const { service } = this
    if (erase === undefined && cutOut === undefined) return { source: bytes }
    if (service === undefined) return refused("service")
    const upright = await this.asked<Upright>(lane, { kind: "upright", bytes, marks: erase })
    if ("ok" in upright) return upright
    const { mask } = upright
    const served = (key: string, ask: () => Promise<Served>) => this.served(key, ask, left)
    const erased =
      mask === undefined
        ? undefined
        : await served(JSON.stringify([original, erase]), () => service.erase(upright.bytes, mask))
    if (erased?.ok === false) return erased
    const source = erased?.bytes ?? upright.bytes
    if (cutOut === undefined) return { source, shape: bytes }
    const cut = await served(JSON.stringify([original, erase ?? [], cutOut]), () => service.cutOut(source, cutOut))
    return cut.ok ? { source, cut: cut.bytes } : cut
  }

  async bake(
    { db, email, store, stores }: PhotoVisit,
    asked: { readonly deck: DeckId; readonly sha256: StoredPicture; readonly recipe: PhotoRecipe },
    ms: number,
  ): Promise<Baked | PhotoRefused> {
    const { deck, recipe } = asked
    const opened = await openPhoto(db, { ...asked, email }, store, recipe.look?.like)
    if (!opened.ok) return opened
    const { original, bytes, like, held } = opened
    const untouched = async (): Promise<Baked | PhotoRefused> => {
      const size = await storedPixelSize(db, deck, original, store)
      if (size === undefined || size === null) return refused("missing")
      const { width, height, alpha } = size
      return { ok: true, asset: original, recipe: {}, width, height, alpha, fresh: false, same: true }
    }
    if (Object.keys(recipe).length === 0) return untouched()
    const wait = late(ms)
    const cleaned = await Promise.race([this.cleaned(email, original, bytes, recipe, wait.left), wait.over])
    wait.stop()
    if (cleaned === "waiting") return refused("waiting")
    if ("ok" in cleaned) return cleaned
    const { straighten, light, look } = recipe
    const made = await this.asked<Finished>(email, {
      kind: "finish",
      ...cleaned,
      like,
      recipe: {
        ...(straighten === undefined ? {} : { straighten }),
        ...(light === undefined ? {} : { light }),
        ...(look === undefined ? {} : { look }),
      },
    })
    if (made === "same") return untouched()
    if ("ok" in made) return made
    const kept = await keepMedia(db, deck, made.bytes, email, store, stores)
    if (!kept.ok) return keptRefusal(kept.refusal)
    if (kept.sha256 === original) return untouched()
    const { width, height, alpha } = made
    const listed = kept.sha256 === asked.sha256 && !partsOnly(recipe, held) ? held : recipe
    if (listed === recipe) await keepPhotoEdit(db, deck, kept.sha256, { original, recipe })
    return { ok: true, asset: kept.sha256, recipe: listed, width, height, alpha, fresh: kept.fresh, same: false }
  }

  private async read(lane: string, asset: string, bytes: Uint8Array, ask: PlaceAsk, left: () => boolean) {
    const { service } = this
    if (service === undefined) return refused("place")
    const upright = await this.asked<Upright>(lane, { kind: "upright", bytes })
    if ("ok" in upright) return upright
    const key = JSON.stringify(["place", asset, ask])
    const answer = await this.served(key, () => service.place(upright.bytes, ask), left)
    return !answer.ok && answer.refusal === "service" ? refused("place") : answer
  }

  async place(
    { db, email, store, stores }: PhotoVisit,
    { deck, asset, ...ask }: { readonly deck: DeckId; readonly asset: StoredPicture } & PlaceAsk,
    ms: number,
  ): Promise<Placed | PhotoRefused> {
    const bytes = (await heldBytes(db, deck, [asset], store)).get(asset)
    if (bytes === undefined) return refused("missing")
    const wait = late(ms)
    const read = await Promise.race([this.read(email, asset, bytes, ask, wait.left), wait.over])
    wait.stop()
    if (read === "waiting") return refused("waiting")
    if (!read.ok) return read
    const answer = JSON.parse(Buffer.from(read.bytes).toString()) as Answered
    if (!answer.works) return { ok: true, ...answer }
    const kept = await keepMedia(db, deck, Buffer.from(answer.depth, "base64"), email, store, stores)
    if (!kept.ok) return keptRefusal(kept.refusal)
    return { ok: true, works: true, props: answer.props, depth: kept.sha256, fresh: kept.fresh }
  }

  private async parted(lane: string, asset: string, bytes: Uint8Array, ask: SplitAsk, left: () => boolean) {
    const { service } = this
    if (service === undefined) return refused("split")
    const type = mediaTypeOf(bytes)
    const upright =
      type === "image/png" || type === "image/webp"
        ? { bytes }
        : await this.asked<Upright>(lane, { kind: "upright", bytes, whole: true })
    if ("ok" in upright) return upright
    const key = JSON.stringify(["split", asset, ask])
    const answer = await this.served(key, () => service.split(upright.bytes, ask), left)
    if (answer.ok) return answer
    return answer.refusal === "service" ? refused("split") : answer.refusal === "size" ? refused("large") : answer
  }

  async split(
    { db, email, store, stores }: PhotoVisit,
    { deck, asset, ...ask }: { readonly deck: DeckId; readonly asset: StoredPicture } & SplitAsk,
    ms: number,
    made: (sheet: StoredPicture) => void,
  ): Promise<Split | PhotoRefused> {
    const bytes = (await heldBytes(db, deck, [asset], store)).get(asset)
    if (bytes === undefined) return refused("missing")
    const wait = late(ms)
    const parted = await Promise.race([this.parted(email, asset, bytes, ask, wait.left), wait.over])
    wait.stop()
    if (parted === "waiting") return refused("waiting")
    if (!parted.ok) return parted
    const { sheets, layers, ...size } = JSON.parse(Buffer.from(parted.bytes).toString()) as Parted & {
      readonly sheets: readonly string[]
      readonly layers: readonly Sheeted[]
    }
    const kept: StoredPicture[] = []
    for (const sheet of sheets) {
      const own = await keepMedia(db, deck, Buffer.from(sheet, "base64"), email, store, stores)
      if (!own.ok) return keptRefusal(own.refusal)
      if (own.fresh) made(own.sha256)
      kept.push(own.sha256)
    }
    return {
      ok: true,
      ...size,
      layers: layers.map((layer) => (layer.kind === "picture" ? { ...layer, sheet: kept[layer.sheet]! } : layer)),
    }
  }

  async recorded(
    { db, email, store, stores }: PhotoVisit,
    { deck, sha256, film, at }: RecordedAsk,
    ms: number,
  ): Promise<RecordedAnswer | PhotoRefused> {
    const { service } = this
    if (service === undefined) return refused("reader")
    const wait = late(ms)
    const key = JSON.stringify(["recording", sha256, at])
    const read = await Promise.race([this.served(key, () => service.recording(film, at), wait.left), wait.over])
    wait.stop()
    if (read === "waiting") return refused("reading")
    if (!read.ok)
      return read.refusal === "service" ? refused("reader") : read.refusal === "size" ? refused("long") : read
    const answer = JSON.parse(Buffer.from(read.bytes).toString()) as Reel | { readonly shots: readonly string[] }
    const keep = async (picture: string): Promise<StoredPicture | PhotoRefused> => {
      const kept = await keepMedia(db, deck, Buffer.from(picture, "base64"), email, store, stores)
      return kept.ok ? kept.sha256 : keptRefusal(kept.refusal)
    }
    const kept: (StoredPicture | null)[] = []
    for (const picture of "shots" in answer ? answer.shots : answer.screens.map((screen) => screen.picture)) {
      const own = picture === null ? null : await keep(picture)
      if (own !== null && typeof own === "object") return own
      kept.push(own)
    }
    if ("shots" in answer) return { ok: true, pictures: kept.filter((each) => each !== null) }
    return { ok: true, ...answer, screens: answer.screens.map((screen, each) => ({ ...screen, picture: kept[each]! })) }
  }

  async shadow(
    { db, email, store, stores }: PhotoVisit,
    asked: { readonly deck: DeckId; readonly asset: StoredPicture } & Omit<ShadowAsk, "kind" | "bytes">,
  ): Promise<Shadowed | PhotoRefused> {
    const { deck, asset, side, strength, ground } = asked
    const bytes = (await heldBytes(db, deck, [asset], store)).get(asset)
    if (bytes === undefined) return refused("missing")
    const made = await this.asked<Shaded>(email, { kind: "shadow", bytes, side, strength, ground })
    if ("ok" in made) return made
    const kept = await keepMedia(db, deck, made.bytes, email, store, stores)
    if (!kept.ok) return keptRefusal(kept.refusal)
    return { ok: true, asset: kept.sha256, place: made.place, fresh: kept.fresh }
  }
}

const keptRefusal = (refusal: string): PhotoRefused =>
  refused(
    refusal === "limit" || refusal === "busy" || refusal === "owner" || refusal === "storage" ? refusal : "server",
  )
