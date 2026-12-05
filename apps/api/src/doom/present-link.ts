import { randomBytes } from "node:crypto"
import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { openSql } from "./doom-deck.js"
import { storedMedia } from "./media.js"
import { presentFold } from "./present-fold.js"

type Refused = { readonly ok: false; readonly refusal: "deck" | "owner" | "missing" }

const refused = (refusal: Refused["refusal"]): Refused => ({ ok: false, refusal })

const headSql = "select owner, trashed is not null as trashed from deck.doom where id = $1"
const onSql = `update deck.doom set present_token = coalesce(present_token, $3)
where id = $1 and owner = $2 and trashed is null returning present_token`
const offSql = "update deck.doom set present_token = null where id = $1 and owner = $2 and trashed is null returning id"
const shownSql = "select id from deck.doom where present_token = $1 and trashed is null"

export const mintPresentToken = (): string => randomBytes(16).toString("base64url")

export async function presentLink(db: Sql, parsed: { readonly deck: DeckId; readonly on: boolean }, email: string) {
  const head = (await db.query<{ owner: string; trashed: boolean }>(headSql, [parsed.deck])).rows[0]
  if (head === undefined || head.trashed) return refused("deck")
  if (head.owner !== email) return refused("owner")
  if (!parsed.on) {
    const off = await db.query(offSql, [parsed.deck, email])
    return off.rows.length === 0 ? refused("deck") : ({ ok: true, deck: parsed.deck, token: null } as const)
  }
  const on = await db.query<{ present_token: string }>(onSql, [parsed.deck, email, mintPresentToken()])
  const token = on.rows[0]?.present_token
  return token === undefined ? refused("deck") : ({ ok: true, deck: parsed.deck, token } as const)
}

async function shownDeck(db: Sql, token: string): Promise<DeckId | undefined> {
  return (await db.query<{ id: DeckId }>(shownSql, [token])).rows[0]?.id
}

export async function presentShow(db: Sql, parsed: { readonly token: string }) {
  const deck = await shownDeck(db, parsed.token)
  if (deck === undefined) return refused("missing")
  const opened = (await db.query<{ name: string; trashed: boolean; fold: unknown }>(openSql, [deck])).rows[0]
  const source = opened === undefined || opened.trashed ? undefined : doom.readFold(opened.fold)
  const shown = source === undefined ? undefined : presentFold(source)
  if (opened === undefined || shown === undefined) return refused("missing")
  return { ok: true, name: opened.name, rev: Number(shown.rev), fold: doom.foldToJson(shown) } as const
}

export async function presentMedia(
  db: Sql,
  parsed: { readonly token: string; readonly sha256: string },
  store: OriginalStore | undefined,
): Promise<Uint8Array | undefined> {
  const deck = await shownDeck(db, parsed.token)
  return deck === undefined ? undefined : storedMedia(db, deck, parsed.sha256, store)
}
