export const deckFormat = 1

export type Newer = { readonly ok: false; readonly refusal: "newer" }

export const newerAnswer: Newer = { ok: false, refusal: "newer" }

export function newerFormat(body: Readonly<Record<string, unknown>>): boolean {
  return typeof body.format === "number" && body.format > deckFormat
}

export function stampFormat<Answer extends object>(answer: Answer): Answer & { readonly format: number } {
  return { ...answer, format: deckFormat }
}
