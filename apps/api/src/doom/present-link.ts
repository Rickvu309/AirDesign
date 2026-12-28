import { randomBytes } from "node:crypto"
import { type DeckId, productDefaults, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { openSql } from "./doom-deck.js"
import { type Sent, sentMedia } from "./media.js"
import { presentFold } from "./present-fold.js"
import { withRoom } from "./deck-room.js"
import { storedBytes } from "./streamed-open.js"

type Refused = { readonly ok: false; readonly refusal: "deck" | "owner" | "missing" | "large" | "field" }

const refused = (refusal: Refused["refusal"]): Refused => ({ ok: false, refusal })

const headSql = "select owner, product, trashed is not null as trashed from deck.doom where id = $1"
const onSql = `update deck.doom set present_token = coalesce(present_token, $3)
where id = $1 and owner = $2 and trashed is null returning present_token`
const offSql = "update deck.doom set present_token = null where id = $1 and owner = $2 and trashed is null returning id"
const shownSql = "select id, rev, created, product from deck.doom where present_token = $1 and trashed is null"

const mintPresentToken = (): string => randomBytes(16).toString("base64url")

export async function presentLink(db: Sql, parsed: { readonly deck: DeckId; readonly on: boolean }, email: string) {
  const head = (await db.query<{ owner: string; product: doom.Product; trashed: boolean }>(headSql, [parsed.deck]))
    .rows[0]
  if (head === undefined || head.trashed) return refused("deck")
  if (head.owner !== email) return refused("owner")
  if (!parsed.on) {
    const off = await db.query(offSql, [parsed.deck, email])
    return off.rows.length === 0 ? refused("deck") : ({ ok: true, deck: parsed.deck, token: null } as const)
  }
  if (!productDefaults[head.product].present) return refused("field")
  const on = await db.query<{ present_token: string }>(onSql, [parsed.deck, email, mintPresentToken()])
  const token = on.rows[0]?.present_token
  return token === undefined ? refused("deck") : ({ ok: true, deck: parsed.deck, token } as const)
}

export type ShownHead = { readonly id: DeckId; readonly rev: number; readonly created: Date }

async function shownDeck(db: Sql, token: string): Promise<ShownHead | undefined> {
  const head = (await db.query<ShownHead & { readonly product: doom.Product }>(shownSql, [token])).rows[0]
  return head !== undefined && productDefaults[head.product].present ? head : undefined
}

export type Shown = {
  readonly deck: DeckId
  readonly name: string
  readonly owner: string
  readonly fold: doom.Doom
  readonly assets: ReadonlySet<string>
}

type Opened = { name: string; owner: string; trashed: boolean; fold: unknown }

type Painted = { readonly rev: number; readonly created: number; readonly assets: ReadonlySet<string> }

const painted = new Map<DeckId, Painted>()
const paintedKept = 1_000

function remember(head: ShownHead, fold: doom.Doom): ReadonlySet<string> {
  const assets = new Set([...doom.imageAssets(fold), ...doom.filmMedia(fold)])
  painted.delete(head.id)
  painted.set(head.id, { rev: Number(fold.rev), created: head.created.getTime(), assets })
  if (painted.size > paintedKept) painted.delete(painted.keys().next().value!)
  return assets
}

export async function shownFold(db: Sql, head: ShownHead | undefined): Promise<Shown | "large" | undefined> {
  if (head === undefined) return undefined
  const size = await storedBytes(db, head.id)
  if (size > doom.limits.deckBytes) return "large"
  return withRoom(size, async () => {
    const opened = (await db.query<Opened>(openSql, [head.id])).rows[0]
    const source = opened === undefined || opened.trashed ? undefined : doom.readFold(opened.fold)
    const fold = source === undefined ? undefined : presentFold(source)
    if (opened === undefined || fold === undefined) return undefined
    return { deck: head.id, name: opened.name, owner: opened.owner, fold, assets: remember(head, fold) }
  })
}

async function shownAssets(db: Sql, head: ShownHead): Promise<ReadonlySet<string> | undefined> {
  const held = painted.get(head.id)
  if (held !== undefined && held.rev === head.rev && held.created === head.created.getTime()) return held.assets
  const shown = await shownFold(db, head)
  return shown === "large" ? undefined : shown?.assets
}

export type PictureAsked = { readonly sha256: StoredPicture; readonly size?: "card" | undefined }

export async function paintedMedia(
  db: Sql,
  head: ShownHead | undefined,
  { sha256, size }: PictureAsked,
  store: OriginalStore | undefined,
  stores: number,
): Promise<Sent> {
  if (head === undefined || (await shownAssets(db, head))?.has(sha256) !== true) return undefined
  return sentMedia(db, head.id, sha256, store, stores, size)
}

export async function presentShow(db: Sql, parsed: { readonly token: string }) {
  const shown = await shownFold(db, await shownDeck(db, parsed.token))
  if (shown === "large") return refused("large")
  if (shown === undefined) return refused("missing")
  return { ok: true, name: shown.name, rev: Number(shown.fold.rev), fold: doom.foldToJson(shown.fold) } as const
}

export async function presentMedia(
  db: Sql,
  parsed: PictureAsked & { readonly token: string },
  store: OriginalStore | undefined,
  stores: number,
): Promise<Sent> {
  return paintedMedia(db, await shownDeck(db, parsed.token), parsed, store, stores)
}
