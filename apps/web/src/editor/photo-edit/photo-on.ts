import {
  deckRoutes,
  type PhotoRecipe,
  readStoredPicture,
  type StoredPicture,
  type WireRefusal,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { figureAbove } from "@/editing/figure-turn"
import { personAbove } from "../deck-session/index"

export type PhotoOn = {
  readonly node: doom.NodeId
  readonly asset: StoredPicture
  readonly at: number
  readonly paint: doom.ImagePaint & doom.Paint
}

export function imageOn(view: doom.Doom, node: doom.NodeId): PhotoOn | undefined {
  const held = view.nodes.get(node)
  const fills = doom.isLive(held) ? (doom.propOf(held, "fills") ?? []) : []
  const at = fills.findLastIndex((paint) => paint.kind === "image" && paint.visible !== false)
  const paint = fills[at]
  const asset = paint?.kind === "image" ? readStoredPicture(paint.asset) : undefined
  return paint?.kind === "image" && asset !== undefined ? { node, asset, at, paint } : undefined
}

const plainShapes = new Set(["icon", "line"])

export function photoOn(view: doom.Doom, ids: readonly doom.NodeId[]): PhotoOn | undefined {
  const [node] = ids
  if (node === undefined || ids.length !== 1) return undefined
  const found = imageOn(view, node)
  const geometry = doom.propOf(view.nodes.get(node), "geometry")
  if (found === undefined || found.paint.recolor !== undefined) return undefined
  if (geometry !== undefined && plainShapes.has(geometry.kind)) return undefined
  if (doom.lockedIn(view, node) || figureAbove(view, node) !== undefined || personAbove(view, node) !== undefined)
    return undefined
  return found
}

export const deckPhotos = (view: doom.Doom): readonly PhotoOn[] => {
  const shown = [...view.nodes.keys()].flatMap((node) => photoOn(view, [node as doom.NodeId]) ?? [])
  return [...new Map(shown.map((photo) => [photo.asset, photo])).values()]
}

export type PhotoRefusal = WireRefusal | "offline" | "late"
type Refused = { readonly ok: false; readonly refusal: PhotoRefusal }

export type PhotoAsk = {
  readonly bake: (
    sha256: StoredPicture,
    recipe: PhotoRecipe,
    signal: AbortSignal,
  ) => Promise<{ readonly ok: true; readonly asset: StoredPicture; readonly recipe: PhotoRecipe } | Refused>
  readonly recipe: (
    sha256: StoredPicture,
  ) => Promise<{ readonly ok: true; readonly original: StoredPicture; readonly recipe: PhotoRecipe } | Refused>
}

const slowAnswers = new Set([502, 503, 504, 524])

async function posted<Answer>(
  path: string,
  read: (raw: unknown) => Answer,
  body: object,
  signal?: AbortSignal,
): Promise<Answer | Refused> {
  try {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      ...(signal === undefined ? {} : { signal }),
    })
    if (response.status === 401) return { ok: false, refusal: "session" }
    if (slowAnswers.has(response.status)) return { ok: false, refusal: "waiting" }
    return read(await response.json())
  } catch (error) {
    return { ok: false, refusal: error instanceof SyntaxError ? "server" : "offline" }
  }
}

export const photoAsk = (deck: string): PhotoAsk => ({
  bake: (sha256, recipe, signal) =>
    posted(deckRoutes.photo.path, deckRoutes.photo.result, { deck, sha256, recipe }, signal),
  recipe: (sha256) => posted(deckRoutes.photoRecipe.path, deckRoutes.photoRecipe.result, { deck, sha256 }),
})

export const photoScreen = (deck: string, sha256: StoredPicture, signal: AbortSignal) =>
  posted(deckRoutes.photoScreen.path, deckRoutes.photoScreen.result, { deck, sha256 }, signal)

export const screenParts = (deck: string, sha256: StoredPicture, signal: AbortSignal) =>
  posted(deckRoutes.photoParts.path, deckRoutes.photoParts.result, { deck, sha256 }, signal)

export const screenSwap = (deck: string, sha256: StoredPicture, node: doom.NodeId, signal: AbortSignal) =>
  posted(deckRoutes.photoSwap.path, deckRoutes.photoSwap.result, { deck, sha256, node }, signal)
