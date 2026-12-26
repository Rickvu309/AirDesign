import { extname } from "node:path"

import type { DeckHost } from "@airdesign/agent"
import { productDefaults, type ExportFormat } from "@airdesign/catalog"
import { deckProduct } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import type { PictureSources, ServerPictures } from "../picture/server-pictures.js"
import { heldBytes, storedMedia } from "./media.js"
import { queueExport } from "./original.js"
import { pictureRooms } from "./picture-rooms.js"

type Failed = Extract<Awaited<ReturnType<ServerPictures["exportDeck"]>>, { readonly failure: string }>

const failures = {
  fonts: "a font this deck uses could not load. Send the call again.",
  busy: "the server is busy with other decks. Ask again soon.",
  failed: "the server could not make the file. Send the call again.",
} as const

function failedNote(format: ExportFormat, made: Failed): string {
  if (made.failure === "heavy")
    return `No ${format} export: the deck is too heavy to export on this server (${made.why}). Export fewer slides at a time.`
  return `No ${format} export: ${failures[made.failure]}`
}

export function deckExporter(deps: {
  readonly db: Sql
  readonly account: string
  readonly pictures: ServerPictures
  readonly originals: OriginalStore | undefined
  readonly mint: () => string
  readonly fonts: PictureSources["fonts"]
  readonly stores: number
  readonly exported: ((made: { readonly slides: number; readonly format: ExportFormat }) => void) | undefined
}): NonNullable<DeckHost["exportDeck"]> {
  return async (deck, fold, { format, slides }) => {
    const product = deckProduct(fold)
    const outputs = productDefaults[product].outputs
    if (!outputs.includes(format))
      return {
        ok: false,
        note: `No ${format} export: a ${product} exports as ${outputs.map((each) => each.toUpperCase()).join(" or ")}.`,
      }
    const { db, originals, stores } = deps
    if (originals === undefined) return { ok: false, note: `No ${format} export: this server cannot hand over files.` }
    const rooms = pictureRooms(fold, slides, 1)
    const asset: PictureSources["asset"] = async (sha256) => {
      if (format === "pptx") return (await heldBytes(db, deck, [sha256], originals)).get(sha256)
      const view = await storedMedia(db, deck, sha256, originals, stores, "full", undefined, rooms.get(sha256))
      if (view === "busy") throw new Error("busy")
      return view
    }
    const made = await deps.pictures.exportDeck({
      account: deps.account,
      fold,
      format,
      slides,
      sources: { fonts: deps.fonts, asset },
    })
    if ("failure" in made) return { ok: false, note: failedNote(format, made) }
    const link = await queueExport(deps.db, `${deps.mint()}${extname(made.file)}`, deps.account)
      .then(async (key) => ((await originals.write(key, made.bytes)) ? originals.download(key, made.file) : undefined))
      .catch(() => undefined)
    if (link === undefined)
      return { ok: false, note: `No ${format} export: the file could not be saved. Send the call again.` }
    deps.exported?.({ slides: slides.length, format })
    return { ok: true, url: link.url, expires: link.expires, file: made.file, bytes: made.bytes.byteLength }
  }
}
