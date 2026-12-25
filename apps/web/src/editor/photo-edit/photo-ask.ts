import { deckRoutes, type PhotoRecipe, type StoredPicture, type WireRefusal } from "@airdesign/catalog"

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
