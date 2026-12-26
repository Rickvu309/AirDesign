import { type Head, kept, type Kept } from "../keep/store.js"
import type { FromPlayer, Playable, ToPlayer } from "./messages.js"

const ahead = 6
const keptOpen = 4

type Open = { readonly piece: Playable; readonly held: Kept; readonly starts: readonly number[]; next: number }

let list: readonly Playable[] = []
let want = -1
let shown = -1
let turn = 0
let feeding = false
let asked = false
let decoder: VideoDecoder | null = null
let open: Open | null = null
let settings = ""
const pending = new Set<number>()
const ready = new Map<number, VideoFrame>()
const used = new Set<string>()
const loaded = new Map<string, Promise<Kept | null>>()

const say = (message: FromPlayer, move: Transferable[] = []) => {
  self.postMessage(message, { transfer: move })
}
const placeOf = ({ key, at }: Playable) => `${key}@${at}`
const pieceWith = (frame: number) => list.find(({ at, frames }) => frame >= at && frame < at + frames)

async function load({ key }: Playable): Promise<Kept | null> {
  const found = loaded.get(key) ?? kept(key)
  loaded.delete(key)
  loaded.set(key, found)
  for (const old of loaded.keys()) {
    if (loaded.size <= keptOpen) break
    loaded.delete(old)
  }
  const held = await found
  if (held === null) loaded.delete(key)
  return held
}

function reset() {
  turn++
  for (const frame of ready.values()) frame.close()
  ready.clear()
  pending.clear()
  used.clear()
  open = null
  settings = ""
  if (decoder !== null && decoder.state !== "closed") decoder.close()
  decoder = null
}

function show() {
  const frame = ready.get(want)
  if (frame !== undefined) {
    ready.delete(want)
    shown = want
    say({ kind: "frame", frame: want, image: frame }, [frame])
  }
  for (const [at, old] of ready)
    if (at < want) {
      old.close()
      ready.delete(at)
    }
}

function configFor({ codec, width, height, description, colorSpace }: Head): VideoDecoderConfig {
  return {
    codec,
    codedWidth: width,
    codedHeight: height,
    optimizeForLatency: true,
    ...(description !== undefined && { description: new Uint8Array(description) }),
    ...(colorSpace !== undefined && { colorSpace }),
  }
}

function makeDecoder(): VideoDecoder {
  const mine = turn
  return new VideoDecoder({
    output(frame) {
      const at = frame.timestamp
      if (mine !== turn) {
        frame.close()
        return
      }
      pending.delete(at)
      if (at < want) frame.close()
      else ready.set(at, frame)
      show()
      void feed()
    },
    error(error) {
      if (mine !== turn) return
      say({ kind: "failed", reason: String(error) })
      reset()
    },
  })
}

const keyBefore = ({ keys, times }: Head, frame: number) =>
  keys.findLastIndex((key, index) => key === 1 && times[index]! <= frame)

function onTheWay(frame: number): boolean {
  if (open === null) return false
  const { piece, held, next } = open
  const from = frame - piece.at
  return next <= held.head.times.indexOf(from) && next >= keyBefore(held.head, from)
}

async function enter(piece: Playable, from: number): Promise<boolean> {
  const mine = turn
  const held = await load(piece)
  if (mine !== turn) return true
  if (held === null) {
    say({ kind: "missing", key: piece.key })
    list = list.filter(({ key }) => key !== piece.key)
    return false
  }
  const { head } = held
  let at = 0
  const starts = head.sizes.map((size) => (at += size) - size)
  const next = Math.max(0, keyBefore(head, from))
  const wanted = JSON.stringify([head.codec, head.width, head.height, head.description, head.colorSpace])
  decoder ??= makeDecoder()
  if (settings !== wanted) {
    if (settings !== "") await decoder.flush()
    if (mine !== turn) return true
    decoder.configure(configFor(head))
    settings = wanted
  }
  open = { piece, held, starts, next }
  used.add(placeOf(piece))
  const after = pieceWith(piece.at + piece.frames)
  if (after !== undefined) void load(after)
  return true
}

const has = (frame: number) => shown === frame || ready.has(frame) || pending.has(frame)

async function step(): Promise<boolean> {
  const wanted = pieceWith(want)
  if (wanted === undefined) return false
  const reached = open === null ? -1 : open.piece.at + open.next
  if (!has(want) && !onTheWay(want) && (open === null || want < reached || want >= reached + ahead)) {
    reset()
    return enter(wanted, want - wanted.at)
  }
  if (open === null || ready.size + pending.size >= ahead || reached > want + ahead) return false
  const { piece, held, starts, next } = open
  const { sizes, times, keys } = held.head
  if (next < sizes.length && times[next]! < piece.frames) {
    const at = starts[next]!
    const timestamp = piece.at + times[next]!
    open.next++
    pending.add(timestamp)
    decoder!.decode(
      new EncodedVideoChunk({
        type: keys[next] === 1 ? "key" : "delta",
        timestamp,
        data: held.body.subarray(at, at + sizes[next]!),
      }),
    )
    return true
  }
  const after = pieceWith(piece.at + piece.frames)
  if (after !== undefined) return enter(after, 0)
  const mine = turn
  if (pending.size > 0) await decoder!.flush()
  if (mine === turn) {
    open = null
    settings = ""
  }
  return false
}

async function feed() {
  if (feeding) {
    asked = true
    return
  }
  feeding = true
  try {
    do {
      asked = false
      while (await step());
    } while (asked)
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) say({ kind: "failed", reason: String(error) })
  } finally {
    feeding = false
  }
}

self.addEventListener("message", ({ data }: MessageEvent<ToPlayer>) => {
  if (data.kind === "list") {
    ;({ list } = data)
    const places = new Set(list.map(placeOf))
    if ([...used].some((place) => !places.has(place))) reset()
  } else {
    if (shown === data.frame) shown = -1
    want = data.frame
    show()
  }
  void feed()
})
