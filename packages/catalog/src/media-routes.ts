import { filmFaults } from "@airdesign/doom"
import { readMediaRequest, readMediaUpload } from "./wire.js"

const editRefusals = [
  "stale",
  "person-protected",
  "person",
  "run-fenced",
  "dead",
  "present",
  "limit",
  "kind",
  "last-slide",
  "field",
  "deck",
  "batch",
  "base",
  "payload",
  "owner",
  "deleted",
  "store",
  "fonts",
  "full",
] as const

const wireRefusals = [
  ...editRefusals,
  "cursor",
  "session",
  "storage",
  "missing",
  "size",
  "server",
  "code",
  "device",
  "newer",
  "pictures",
  "nested",
  "large",
  "busy",
  "picture",
  "service",
  "waiting",
  "unsplit",
  "blurry",
  "covered",
  "other",
  "subject",
  ...filmFaults,
] as const

export type EditRefusal = (typeof editRefusals)[number]

export type WireRefusal = (typeof wireRefusals)[number]

const decodable: ReadonlySet<string> = new Set(wireRefusals)

export type WireFailure = { readonly ok: false; readonly refusal: WireRefusal }
export type WireResult<Value> = ({ readonly ok: true } & Value) | WireFailure

export function recordAnswer(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw)
}

export function wholeAnswer(raw: unknown): raw is number {
  return typeof raw === "number" && Number.isSafeInteger(raw) && raw >= 0
}

export function decode<Value>(isValue: (raw: unknown) => raw is Value): (raw: unknown) => WireResult<Value> {
  return (raw) => {
    if (recordAnswer(raw)) {
      if (raw.ok === false && typeof raw.refusal === "string" && isWireRefusal(raw.refusal)) {
        return { ok: false, refusal: raw.refusal }
      }
      if (raw.ok === true && isValue(raw)) return { ...raw, ok: true }
    }
    return { ok: false, refusal: "payload" }
  }
}

function isWireRefusal(raw: string): raw is WireRefusal {
  return decodable.has(raw)
}

export type Signed = { readonly url: string; readonly expires: string }

function signedAnswer(raw: unknown): raw is Signed & Record<string, unknown> {
  return recordAnswer(raw) && typeof raw.url === "string" && typeof raw.expires === "string"
}

export function uploadAnswer(raw: unknown): raw is Signed & { readonly headers: Readonly<Record<string, string>> } {
  return (
    signedAnswer(raw) &&
    recordAnswer(raw.headers) &&
    Object.values(raw.headers).every((value) => typeof value === "string")
  )
}

function mediaAnswer(raw: unknown): raw is Signed & { readonly bytes: number; readonly sha256: string } {
  return (
    signedAnswer(raw) &&
    wholeAnswer(raw.bytes) &&
    typeof raw.sha256 === "string" &&
    /^[0-9a-fA-F]{64}$/.test(raw.sha256)
  )
}

export const mediaRoutes = {
  mediaUpload: { path: "/decks/media/upload", read: readMediaUpload, result: decode(uploadAnswer) },
  media: { path: "/decks/media", read: readMediaRequest, result: decode(mediaAnswer) },
} as const

export const mediaViewRoute = { path: "/decks/media/view", method: "GET" } as const

export const mediaViewPath = (deck: string, sha256: string): string =>
  `${mediaViewRoute.path}?deck=${encodeURIComponent(deck)}&sha256=${encodeURIComponent(sha256)}`
