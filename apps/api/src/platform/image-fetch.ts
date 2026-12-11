import { acceptedMedia, limits, mediaTypes, type MediaType } from "@airdesign/doom"
import { cutToInk } from "./picture-ink.js"
import { collected, pinnedAddress, pinnedNet, type PinnedNet } from "./pinned-net.js"
import { imageAddress, type WebAddress } from "./web-address.js"

type FetchRefusal = "address" | "private" | "unreachable" | "status" | "type" | "size" | "timeout"

export type FetchedImage =
  | {
      readonly ok: true
      readonly bytes: Uint8Array
      readonly type: MediaType
      readonly width: number
      readonly height: number
      readonly alpha: boolean
    }
  | { readonly ok: false; readonly refusal: FetchRefusal }

type Unasked = { readonly ok: false; readonly refusal: "ask"; readonly url: string }

export type FetchWatch = { readonly may?: (url: URL) => boolean; readonly fetched?: (url: string) => void }

type FetchedBytes =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly url: URL; readonly status: number }
  | { readonly ok: false; readonly refusal: FetchRefusal }
  | Unasked

const imageWait = 10_000

export const nodeNet = pinnedNet(mediaTypes.join(", "), "AirDesign-image-fetch/1")

const redirects = 3
const moved: ReadonlySet<number> = new Set([301, 302, 303, 307, 308])

const refused = (refusal: FetchRefusal) => ({ ok: false as const, refusal })

async function fetchedBytes(
  start: WebAddress,
  net: PinnedNet,
  cap: number,
  signal: AbortSignal,
  headers: Readonly<Record<string, string>>,
  kept: ReadonlySet<number>,
  partial: boolean,
  watch: FetchWatch,
): Promise<FetchedBytes> {
  let address = start
  for (let hop = 0; hop <= redirects; hop += 1) {
    const url = address.url
    if (watch.may?.(url) === false) return { ok: false, refusal: "ask", url: url.href }
    const at = await pinnedAddress(url, net, signal)
    if (typeof at === "string") return refused(at)
    watch.fetched?.(url.href)
    const answer = await net.get(url, at, signal, headers)
    if (moved.has(answer.status) && answer.location !== undefined) {
      answer.cancel()
      const next = URL.canParse(answer.location, url.href)
        ? imageAddress(new URL(answer.location, url.href).href)
        : null
      if (next === null) return refused("address")
      address = next
      continue
    }
    if (!kept.has(answer.status)) {
      answer.cancel()
      return refused("status")
    }
    if (!partial && answer.length !== undefined && answer.length >= cap) {
      answer.cancel()
      return refused("size")
    }
    const bytes = await collected(answer, cap, partial)
    if (bytes === null) return refused("size")
    return { ok: true, bytes, url, status: answer.status }
  }
  return refused("unreachable")
}

export async function fetchBytes(
  url: WebAddress,
  net: PinnedNet,
  bounds: {
    readonly wait: number
    readonly cap: number
    readonly headers?: Readonly<Record<string, string>>
    readonly statuses?: ReadonlySet<number>
    readonly partial?: boolean
  },
  watch: FetchWatch = {},
): Promise<FetchedBytes> {
  const signal = AbortSignal.timeout(bounds.wait)
  try {
    return await fetchedBytes(
      url,
      net,
      bounds.cap,
      signal,
      bounds.headers ?? {},
      bounds.statuses ?? new Set([200]),
      bounds.partial === true,
      watch,
    )
  } catch {
    return refused(signal.aborted ? "timeout" : "unreachable")
  }
}

export async function fetchImage(
  url: WebAddress,
  net: PinnedNet = nodeNet,
  bounds: { readonly wait?: number; readonly cap?: number } = {},
  watch: FetchWatch = {},
): Promise<FetchedImage | Unasked> {
  const got = await fetchBytes(url, net, { wait: bounds.wait ?? imageWait, cap: bounds.cap ?? limits.media }, watch)
  return got.ok ? readImage(got.bytes) : got
}

export async function readImage(raw: Uint8Array): Promise<FetchedImage> {
  const taken = acceptedMedia(raw)
  if (typeof taken === "string") return refused(taken)
  const cut = await cutToInk(taken).catch(() => null)
  if (cut === null) return refused("type")
  return { ok: true, bytes: cut.bytes, type: cut.type, width: cut.width, height: cut.height, alpha: cut.alpha }
}
