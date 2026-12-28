import { Readable } from "node:stream"
import { setTimeout } from "node:timers/promises"

import type { PhotoRecipe } from "@airdesign/catalog"
import { mediaTypeOf } from "@airdesign/doom"

export type Served =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: "service" | "busy" | "subject" | "size" | "film" }

export type PlaceAsk = {
  readonly wide: number
  readonly tall: number
  readonly deep: number
  readonly size: "true" | "monument"
  readonly move: string
  readonly ratio: number
  readonly sun?: "soft" | readonly [turn: number, high: number]
}

export type SplitAsk = {
  readonly crop?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly words: readonly string[]
}

export type PhotoService = {
  readonly cutOut: (upright: Uint8Array, asked: NonNullable<PhotoRecipe["cutOut"]>) => Promise<Served>
  readonly erase: (upright: Uint8Array, mask: Uint8Array) => Promise<Served>
  readonly place: (upright: Uint8Array, asked: PlaceAsk) => Promise<Served>
  readonly split: (picture: Uint8Array, asked: SplitAsk, spare?: boolean) => Promise<Served>
  readonly words: (picture: Uint8Array) => Promise<Served>
  readonly recording: (film: () => AsyncIterable<Uint8Array>, at?: readonly number[]) => Promise<Served>
}

const answerMs = 180_000
const wakeMs = 20_000
const knockMs = 500
const answerBytes = 100_000_000
const openBrace = 0x7b
const isJson = (bytes: Uint8Array) => bytes[0] === openBrace

const asItComes = { duplex: "half" } as const
const widestMoment = 3840

const refusals: Readonly<Record<number, Extract<Served, { readonly ok: false }>["refusal"]>> = {
  413: "size",
  415: "film",
  422: "subject",
  429: "busy",
  503: "busy",
}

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
    init: { readonly body: Blob | FormData | ReadableStream; readonly type?: string },
    fits = (bytes: Uint8Array) => mediaTypeOf(bytes) === "image/png",
  ): Promise<Served> => {
    try {
      const signal = AbortSignal.timeout(answer)
      await awake(at("health"), signal, wake)
      const response = await fetch(at(path), {
        method: "POST",
        headers: { "x-photo-secret": secret, ...(init.type === undefined ? {} : { "content-type": init.type }) },
        body: init.body,
        ...asItComes,
        redirect: "error",
        signal,
      })
      if (!response.ok) {
        await response.body?.cancel()
        return { ok: false, refusal: refusals[response.status] ?? "service" }
      }
      const bytes = await bytesOf(response)
      return bytes === undefined || !fits(bytes) ? { ok: false, refusal: "service" } : { ok: true, bytes }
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
    place: (upright, { size, move, ...numbers }) => {
      const query = new URLSearchParams({ size, move })
      for (const [name, value] of Object.entries(numbers)) query.set(name, String(value))
      const body = blob(upright, "image/jpeg")
      return asked(`place?${query.toString()}`, { body, type: "image/jpeg" }, isJson)
    },
    split: (picture, { crop, words }, spare = false) => {
      const form = new FormData()
      form.set("image", blob(picture, "application/octet-stream"), "image")
      for (const line of words) form.append("words", line)
      const query = [
        ...(crop === undefined ? [] : [`box=${[crop.x, crop.y, crop.w, crop.h].join(",")}`]),
        ...(spare ? ["spare=1"] : []),
      ].join("&")
      return asked(query === "" ? "split" : `split?${query}`, { body: form }, isJson)
    },
    words: (picture) =>
      asked("words", { body: blob(picture, "application/octet-stream"), type: "application/octet-stream" }, isJson),
    recording: (film, at) =>
      asked(
        at === undefined ? "recording" : `shots?at=${at.join(",")}&wide=${String(widestMoment)}`,
        { body: Readable.toWeb(Readable.from(film())) as ReadableStream, type: "application/octet-stream" },
        isJson,
      ),
  }
}
