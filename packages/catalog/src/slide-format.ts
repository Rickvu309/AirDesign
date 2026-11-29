import { knownKeys, recordOf } from "./wire.js"

export const slideFormats = ["wide", "standard"] as const

export type SlideFormat = (typeof slideFormats)[number]

export const isSlideFormat = (raw: unknown): raw is SlideFormat => slideFormats.some((format) => format === raw)

export function readSlideFormat(
  raw: unknown,
): { readonly ok: true; readonly format: SlideFormat } | { readonly ok: false; readonly refusal: "field" } {
  const body = recordOf(raw)
  if (body === undefined || !knownKeys(body, ["format"]) || !isSlideFormat(body.format))
    return { ok: false, refusal: "field" }
  return { ok: true, format: body.format }
}
