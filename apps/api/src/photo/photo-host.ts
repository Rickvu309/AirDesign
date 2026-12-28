import { type DeckId, deckRoutes, type StoredPicture } from "@airdesign/catalog"

import { photoEdits, photoRecipe } from "../doom/media-edit.js"
import type { Sql } from "../platform/pool.js"
import type { JsonHttp, PostRoute } from "../platform/json-route.js"
import type { AgentPhoto } from "./photo-asks.js"
import { type PhotoBench, type PhotoRefused, photoRefusals, type PhotoVisit } from "./photo-bench.js"
import { recordedIn } from "./photo-recording.js"

const agentWait = 14_000
const tabWait = 60_000
const nameWait = 10_000

const said = ({ refusal }: PhotoRefused) => ({ ok: false, refusal, note: photoRefusals[refusal] }) as const

export function agentPhoto(
  bench: PhotoBench,
  visit: PhotoVisit,
  now: () => number,
): (made: (deck: DeckId, asset: StoredPicture) => void) => AgentPhoto {
  const until = now() + agentWait
  return (made) => ({
    recipes: async (deck, assets) =>
      new Map([...(await photoEdits(visit.db, deck, assets))].map(([asset, { recipe }]) => [asset, recipe])),
    bake: async (deck, asset, recipe) => {
      const baked = await bench.bake(visit, { deck, sha256: asset, recipe }, until - now())
      if (!baked.ok) return said(baked)
      if (baked.fresh) made(deck, baked.asset)
      return baked
    },
    shadow: async (deck, asset, shade) => {
      const cast = await bench.shadow(visit, { deck, asset, ...shade })
      if (!cast.ok) return said(cast)
      if (cast.fresh) made(deck, cast.asset)
      return cast
    },
    place: async (deck, asset, ask) => {
      const placed = await bench.place(visit, { deck, asset, ...ask }, until - now())
      if (!placed.ok) return said(placed)
      if (placed.works && placed.fresh) made(deck, placed.depth)
      return placed
    },
    split: async (deck, asset, ask) => {
      const parted = await bench.split(visit, { deck, asset, ...ask }, until - now(), (sheet) => made(deck, sheet))
      return parted.ok ? parted : said(parted)
    },
    recording: async (deck, ask) => {
      const recorded = await recordedIn(bench, visit, { deck, ...ask }, () => until - now())
      return "note" in recorded || recorded.ok ? recorded : said(recorded)
    },
  })
}

export function photoRoute<Visit>(
  { jsonRoute }: JsonHttp<Visit>,
  at: (visit: Visit, email: string) => { readonly bench: PhotoBench; readonly photo: PhotoVisit },
): PostRoute<Visit> {
  return jsonRoute(deckRoutes.photo, async (visit, { deck, sha256, recipe }, email) => {
    const { bench, photo } = at(visit, email)
    const baked = await bench.bake(photo, { deck, sha256, recipe }, tabWait)
    if (!baked.ok) return wire[baked.refusal] ?? { ok: false, refusal: baked.refusal }
    const { asset, recipe: kept, width, height, alpha } = baked
    return { ok: true, asset, recipe: kept, width, height, alpha }
  })
}

export function photoScreenRoute<Visit>(
  { jsonRoute }: JsonHttp<Visit>,
  at: (visit: Visit, email: string) => { readonly bench: PhotoBench; readonly photo: PhotoVisit },
): PostRoute<Visit> {
  return jsonRoute(deckRoutes.photoScreen, async (visit, { deck, sha256 }, email) => {
    const { bench, photo } = at(visit, email)
    const shown = await bench.screen(photo, { deck, asset: sha256 }, nameWait)
    if (!shown.ok) return wire[shown.refusal] ?? { ok: false, refusal: shown.refusal }
    return { ok: true, screen: shown.screen, lines: shown.lines, name: shown.name }
  })
}

export function photoRecipeRoute<Visit>({ jsonRoute }: JsonHttp<Visit>, db: (visit: Visit) => Sql): PostRoute<Visit> {
  return jsonRoute(deckRoutes.photoRecipe, (visit, asked, email) => photoRecipe(db(visit), { ...asked, email }))
}

const wire: Partial<Record<PhotoRefused["refusal"], { readonly ok: false; readonly refusal: "busy" }>> = {
  spent: { ok: false, refusal: "busy" },
}
