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

const asleepCodes = new Set(["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN"])

function asleep(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined
  const causes = cause instanceof AggregateError ? cause.errors : [cause]
  return causes.some((one: unknown) => {
    const code = one instanceof Error && "code" in one ? String(one.code) : ""
    return asleepCodes.has(code) || code.startsWith("UND_ERR_CONNECT") || code === "UND_ERR_SOCKET"
  })
}

async function woken(ask: () => Promise<Response>, ms: number): Promise<Response> {
  for (let knocks = Math.floor(ms / knockMs); ; knocks -= 1) {
    try {
      return await ask()
    } catch (error) {
      if (knocks <= 0 || !asleep(error)) throw error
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
  const asked = async (
    path: string,
    init: { readonly body: Blob | FormData; readonly type?: string },
  ): Promise<Served> => {
    try {
      const signal = AbortSignal.timeout(answer)
      const response = await woken(
        () =>
          fetch(new URL(path, url.endsWith("/") ? url : `${url}/`), {
            method: "POST",
            headers: { "x-photo-secret": secret, ...(init.type === undefined ? {} : { "content-type": init.type }) },
            body: init.body,
            redirect: "error",
            signal,
          }),
        wake,
      )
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
