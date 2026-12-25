import { setTimeout } from "node:timers/promises"

import type { PhotoRecipe } from "@airdesign/catalog"
import { mediaTypeOf } from "@airdesign/doom"

export type Served =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: "service" | "busy" | "subject" | "size" }

export type PhotoService = {
  readonly cutOut: (upright: Uint8Array, asked: NonNullable<PhotoRecipe["cutOut"]>) => Promise<Served>
  readonly erase: (upright: Uint8Array, mask: Uint8Array) => Promise<Served>
}

const answerMs = 180_000
const wakeMs = 20_000
const knockMs = 500
const answerBytes = 100_000_000

const refusalOf = (status: number) =>
  status === 413 ? "size" : status === 422 ? "subject" : status === 429 || status === 503 ? "busy" : "service"

async function awake(health: URL, signal: AbortSignal, ms: number): Promise<void> {
  for (let knocks = Math.floor(ms / knockMs); ; knocks -= 1) {
    try {
      const response = await fetch(health, { redirect: "error", signal })
      await response.body?.cancel()
      if (response.ok) return
      throw new Error(`The photo service answers ${String(response.status)}`)
    } catch (error) {
      if (knocks <= 0 || signal.aborted) throw error
      await setTimeout(knockMs)
    }
  }
}

async function bytesOf(response: Response): Promise<Uint8Array | undefined> {
  const pieces: Uint8Array[] = []
  let size = 0
  for await (const piece of response.body ?? []) {
    size += piece.byteLength
    if (size > answerBytes) return undefined
    pieces.push(piece)
  }
  return new Uint8Array(Buffer.concat(pieces))
}

export function photoService(
  { url, secret }: { readonly url: string; readonly secret: string },
  { answer = answerMs, wake = wakeMs }: { readonly answer?: number; readonly wake?: number } = {},
): PhotoService {
  const at = (path: string) => new URL(path, url.endsWith("/") ? url : `${url}/`)
  const asked = async (
    path: string,
    init: { readonly body: Blob | FormData; readonly type?: string },
  ): Promise<Served> => {
    try {
      const signal = AbortSignal.timeout(answer)
      await awake(at("health"), signal, wake)
      const response = await fetch(at(path), {
        method: "POST",
        headers: { "x-photo-secret": secret, ...(init.type === undefined ? {} : { "content-type": init.type }) },
        body: init.body,
        redirect: "error",
        signal,
      })
      if (!response.ok) {
        await response.body?.cancel()
        return { ok: false, refusal: refusalOf(response.status) }
      }
      const bytes = await bytesOf(response)
      return bytes === undefined || mediaTypeOf(bytes) !== "image/png"
        ? { ok: false, refusal: "service" }
        : { ok: true, bytes }
    } catch {
      return { ok: false, refusal: "service" }
    }
  }
  const blob = (bytes: Uint8Array, type: string) => new Blob([Uint8Array.from(bytes)], { type })
  return {
    cutOut: (upright, { subject = "auto", box }) => {
      const query = new URLSearchParams({ subject })
      if (box !== undefined) query.set("box", [box.x, box.y, box.w, box.h].join(","))
      return asked(`cut-out?${query.toString()}`, { body: blob(upright, "image/jpeg"), type: "image/jpeg" })
    },
    erase: (upright, mask) => {
      const form = new FormData()
      form.set("image", blob(upright, "image/jpeg"), "image.jpg")
      form.set("mask", blob(mask, "image/png"), "mask.png")
      return asked("erase", { body: form })
    },
  }
}
