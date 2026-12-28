import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { filmCardSize, type PictureSources, type ServerPictures } from "../picture/server-pictures.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { assetsOf } from "./agent-screenshots.js"
import { guestRefused } from "./guest-deck.js"
import type { Sent } from "./media.js"
import { nameCard } from "./name-card.js"
import { type ShownHead, shownFold } from "./present-link.js"

const filmSql = `select id, rev, created from deck.doom
where id = $1 and link_access = 'everyone' and trashed is null and product = 'motion'`

type Drawing = {
  readonly db: Sql
  readonly pictures: ServerPictures
  readonly fonts: PictureSources["fonts"]
  readonly originals: OriginalStore | undefined
  readonly stores: number
}

const recordingsSql = "select sha256 from deck.media where deck = $1 and film is not null"

function paintsAny(node: doom.Node, files: ReadonlySet<string>): boolean {
  const { fills = [], strokes = [] } = node as {
    readonly fills?: readonly doom.Paint[]
    readonly strokes?: readonly doom.Paint[]
  }
  return [...fills, ...strokes].some((paint) => paint.kind === "image" && files.has(paint.asset))
}

async function shownFilm({ db, pictures }: Drawing, deck: DeckId) {
  const head = (await db.query<ShownHead>(filmSql, [deck])).rows[0]
  const shown = await shownFold(db, head)
  if (head === undefined || shown === undefined || shown === "large") return undefined
  const { fold, name } = shown
  const { rows } = await db.query<{ sha256: string }>(recordingsSql, [deck])
  const recordings = new Set(rows.map(({ sha256 }) => sha256))
  const shots = doom.slidesOf(fold).flatMap((slide) => {
    const inside = doom.descendantsOf(fold, slide.id)
    const isDrawn =
      doom.propOf(slide, "timing") !== undefined && doom.propOf(slide, "skipped") !== true && inside.length > 0
    return isDrawn && ![slide, ...inside].some((node) => paintsAny(node, recordings)) ? [slide.id] : []
  })
  const own = { key: JSON.stringify([deck, head.created.getTime(), Number(fold.rev)]), fold, shots }
  const cards = [...(shots.length > 0 ? [own] : []), nameCard(name)].flatMap((card) =>
    card === undefined || pictures.cardFailed(card.key) ? [] : [card],
  )
  return { name, rev: Number(fold.rev), cards }
}

type Card = NonNullable<Awaited<ReturnType<typeof shownFilm>>>["cards"][number]

const drawn = ({ pictures, fonts, ...media }: Drawing, deck: DeckId, card: Card) =>
  pictures.card({ ...card, sources: { fonts, asset: assetsOf(media, deck) } })

export async function guestCard(drawing: Drawing, deck: DeckId) {
  const film = await shownFilm(drawing, deck)
  if (film === undefined) return guestRefused
  const { name, rev, cards } = film
  const [card] = cards
  if (card !== undefined) drawn(drawing, deck, card).catch(() => undefined)
  return {
    ok: true,
    name,
    rev,
    picture: card === undefined ? null : filmCardSize(doom.deckOf(card.fold).size),
  } as const
}

export async function guestCardPicture(drawing: Drawing, deck: DeckId): Promise<Sent> {
  const film = await shownFilm(drawing, deck)
  for (const card of film?.cards ?? []) {
    const picture = await drawn(drawing, deck, card)
    if (picture !== undefined) return picture
  }
  return undefined
}
