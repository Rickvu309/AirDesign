import { mediaRoutes } from "@airdesign/catalog"
import { getPart, hex, owned, putPart } from "./part.js"
import { post } from "./doom-remote.js"
import { changeSlot, readSlot } from "./store.js"

const queueKey = (deck: string) => `${deck}\u0003media`
const heldKey = (deck: string) => `${deck}\u0003pictures`
const ownKey = (deck: string) => `${deck}\u0003own`

function hashList(stored: unknown): readonly string[] {
  return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : []
}

async function hashes(key: string): Promise<readonly string[]> {
  return hashList(await readSlot(key))
}

async function listed(key: string, sha256: string): Promise<void> {
  await changeSlot(key, (stored) => [...new Set([...hashList(stored), sha256])])
}

const queued = (deck: string) => hashes(queueKey(deck))

export async function keepMedia(deck: string, bytes: Uint8Array, own = true): Promise<string> {
  const sha256 = await putPart(bytes)
  await listed(heldKey(deck), sha256)
  if (own) await listed(ownKey(deck), sha256)
  await listed(queueKey(deck), sha256)
  return sha256
}

export async function ownMedia(deck: string): Promise<ReadonlySet<string>> {
  try {
    return new Set(await hashes(ownKey(deck)))
  } catch {
    return new Set()
  }
}

const lastingRefusals: ReadonlySet<string> = new Set(["limit", "present", "owner"])

async function partOf(sha256: string): Promise<Uint8Array | "refused" | "failed"> {
  try {
    return await getPart(sha256)
  } catch (error) {
    return error instanceof DOMException && error.name === "NotFoundError" ? "refused" : "failed"
  }
}

async function sendMedia(
  deck: string,
  sha256: string,
  signal?: AbortSignal,
  drawn = false,
): Promise<"sent" | "refused" | "failed"> {
  const bytes = await partOf(sha256)
  if (typeof bytes === "string") return bytes
  const signed = mediaRoutes.mediaUpload.result(
    await post(
      mediaRoutes.mediaUpload.path,
      { deck, bytes: bytes.byteLength, sha256, ...(drawn ? { drawn } : {}) },
      signal,
    ),
  )
  if (!signed.ok) return lastingRefusals.has(signed.refusal) ? "refused" : "failed"
  const headers = Object.fromEntries(
    Object.entries(signed.headers).filter(([name]) => name.toLowerCase() !== "content-length"),
  )
  const put = await fetch(signed.url, {
    method: "PUT",
    headers,
    body: owned(bytes),
    ...(signal === undefined ? {} : { signal }),
  })
  return put.ok || put.status === 412 ? "sent" : "failed"
}

export async function placeMedia(
  deck: string,
  bytes: Uint8Array,
  signal: AbortSignal,
  whose: "own" | "drawn" = "drawn",
): Promise<string | undefined> {
  const sha256 = await putPart(bytes)
  await listed(heldKey(deck), sha256)
  return (await sendMedia(deck, sha256, signal, whose === "drawn")) === "sent" ? sha256 : undefined
}

export async function flushMedia(deck: string): Promise<{ readonly ok: boolean; readonly refused: number }> {
  let refused = 0
  let ok = true
  try {
    const waiting = await queued(deck)
    for (const sha256 of waiting) {
      const sent = await sendMedia(deck, sha256)
      ok &&= sent !== "failed"
      if (sent === "failed") continue
      if (sent === "refused") refused += 1
      await changeSlot(queueKey(deck), (stored) => hashList(stored).filter((each) => each !== sha256))
    }
    return { ok, refused }
  } catch {
    return { ok: false, refused }
  }
}

async function fetchMedia(deck: string, sha256: string): Promise<Uint8Array | undefined> {
  try {
    const signed = mediaRoutes.media.result(await post(mediaRoutes.media.path, { deck, sha256 }))
    if (!signed.ok) return undefined
    const response = await fetch(signed.url)
    if (!response.ok) return undefined
    const bytes = new Uint8Array(await response.arrayBuffer())
    const digest = hex(await crypto.subtle.digest("SHA-256", owned(bytes)))
    if (bytes.byteLength !== signed.bytes || digest !== sha256) return undefined
    await putPart(bytes)
    await listed(heldKey(deck), sha256)
    return bytes
  } catch {
    return undefined
  }
}

export async function heldMedia(deck: string): Promise<ReadonlySet<string>> {
  try {
    return new Set(await hashes(heldKey(deck)))
  } catch {
    return new Set()
  }
}

async function deviceMedia(held: ReadonlySet<string>, sha256: string): Promise<Uint8Array | undefined> {
  try {
    return held.has(sha256) ? await getPart(sha256) : undefined
  } catch {
    return undefined
  }
}

const readsAtOnce = 4

export async function readMedia(
  deck: string,
  hashes: readonly string[],
  arrived: (sha256: string, bytes: Uint8Array) => void = () => {},
): Promise<ReadonlyMap<string, Uint8Array>> {
  const held = await heldMedia(deck)
  const found = new Map<string, Uint8Array>()
  const waiting = [...hashes]
  const reader = async () => {
    for (let sha256 = waiting.shift(); sha256 !== undefined; sha256 = waiting.shift()) {
      const bytes = (await deviceMedia(held, sha256)) ?? (await fetchMedia(deck, sha256))
      if (bytes === undefined) continue
      found.set(sha256, bytes)
      arrived(sha256, bytes)
    }
  }
  await Promise.all(Array.from({ length: Math.min(readsAtOnce, waiting.length) }, reader))
  return new Map(hashes.flatMap((sha256) => (found.has(sha256) ? [[sha256, found.get(sha256)!] as const] : [])))
}
