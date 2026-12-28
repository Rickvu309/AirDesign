export const deckFormat = 16

export const stampedFormat = 16

export type Newer = { readonly ok: false; readonly refusal: "newer" }

export const newerAnswer: Newer = { ok: false, refusal: "newer" }

export function newerFormat(body: Readonly<Record<string, unknown>>): boolean {
  return typeof body.format === "number" && body.format > deckFormat
}

export function stampFormat<Answer extends object>(answer: Answer): Answer & { readonly format: number } {
  return { ...answer, format: stampedFormat }
}

export const formatHeader = "x-airdesign-format"

export const formatHeaders: Readonly<Record<string, string>> = { [formatHeader]: String(deckFormat) }

export type ClientFormat = number | "none"

export function clientFormat(raw: unknown): ClientFormat {
  if (typeof raw === "number") return Number.isSafeInteger(raw) && raw >= 0 ? raw : "none"
  return typeof raw === "string" && /^\d{1,6}$/.test(raw) ? Number(raw) : "none"
}

export function olderClient(format: ClientFormat): boolean {
  return format === "none" || format < deckFormat
}
