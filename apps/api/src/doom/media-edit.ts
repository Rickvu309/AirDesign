import { type DeckId, type PhotoRecipe, readPhotoRecipe, type StoredPicture, storedPicture } from "@airdesign/catalog"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { canEditDeck } from "./deck-access.js"
import { heldBytes } from "./media.js"

type PhotoEdit = { readonly original: StoredPicture; readonly recipe: PhotoRecipe }

type Row = { readonly sha256: string; readonly original: string; readonly recipe: unknown }

const editsSql = "select sha256, original, recipe from deck.media_edit where deck = $1 and sha256 = any($2::text[])"

const keepSql = `
insert into deck.media_edit (deck, sha256, original, recipe) values ($1, $2, $3, $4::jsonb)
on conflict (deck, sha256) do update set original = excluded.original, recipe = excluded.recipe`

export async function photoEdits(
  db: Sql,
  deck: DeckId,
  sha256s: readonly string[],
): Promise<ReadonlyMap<string, PhotoEdit>> {
  if (sha256s.length === 0) return new Map()
  const { rows } = await db.query<Row>(editsSql, [deck, sha256s])
  return new Map(
    rows.map(({ sha256, original, recipe }) => {
      const read = readPhotoRecipe(recipe)
      return [sha256, { original: storedPicture(original), recipe: read.ok ? read.recipe : {} }]
    }),
  )
}

export async function keepPhotoEdit(db: Sql, deck: DeckId, sha256: StoredPicture, edit: PhotoEdit): Promise<void> {
  await db.query(keepSql, [deck, sha256, edit.original, JSON.stringify(edit.recipe)])
}

export async function photoRecipe(
  db: Sql,
  { deck, sha256, email }: { readonly deck: DeckId; readonly sha256: StoredPicture; readonly email: string },
) {
  if (!(await canEditDeck(db, email, deck))) return { ok: false, refusal: "owner" } as const
  return {
    ok: true,
    ...((await photoEdits(db, deck, [sha256])).get(sha256) ?? { original: sha256, recipe: {} }),
  } as const
}

export async function openPhoto(
  db: Sql,
  { deck, sha256, email }: { readonly deck: DeckId; readonly sha256: StoredPicture; readonly email: string },
  store: OriginalStore | undefined,
  like: StoredPicture | undefined,
) {
  if (!(await canEditDeck(db, email, deck))) return { ok: false, refusal: "owner" } as const
  if (store === undefined) return { ok: false, refusal: "storage" } as const
  const { original, recipe } = (await photoEdits(db, deck, [sha256])).get(sha256) ?? { original: sha256, recipe: {} }
  const found = await heldBytes(db, deck, like === undefined ? [original] : [original, like], store)
  const bytes = found.get(original)
  if (bytes === undefined || (like !== undefined && !found.has(like))) return { ok: false, refusal: "missing" } as const
  return { ok: true, original, held: recipe, bytes, like: like === undefined ? undefined : found.get(like) } as const
}
