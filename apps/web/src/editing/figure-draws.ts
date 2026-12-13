import type * as doom from "@airdesign/doom"
import { drawingAt } from "@airdesign/taste"
import { loadBlocks } from "@airdesign/taste/browser"

type Quality = "drag" | "view" | "print"
export type DrawAsk = { readonly id: number; readonly origin: doom.Props["origin"]; readonly quality: Quality }
type DrawAnswer = { readonly id: number; readonly drawn: unknown }
type Lane = {
  readonly worker: Worker | null
  readonly waiting: Map<number, DrawAsk & { done: (drawn: unknown) => void }>
}

export const liveLanes = Math.max(1, Math.min(2, Math.floor((globalThis.navigator?.hardwareConcurrency ?? 2) / 2)))

const lanes = new Map<string, Lane>()
const meshes = new Map<string, Uint8Array>()
let asked = 0

export function shareMesh(sha256: string, bytes: Uint8Array): void {
  if (meshes.has(sha256)) return
  meshes.set(sha256, bytes)
  for (const lane of lanes.values()) lane.worker?.postMessage({ meshes: [[sha256, bytes]] })
}

const onMain = ({ origin, quality }: Pick<DrawAsk, "origin" | "quality">): Promise<unknown> =>
  loadBlocks([origin.block]).then(
    () => drawingAt(origin, quality),
    () => undefined,
  )

function opened(): Worker | null {
  if (typeof Worker === "undefined") return null
  try {
    return new Worker(new URL("./figure-draw.worker.ts", import.meta.url), { type: "module" })
  } catch {
    return null
  }
}

function laneFor(name: string): Lane {
  const held = lanes.get(name)
  if (held !== undefined) return held
  const lane: Lane = { worker: opened(), waiting: new Map() }
  lanes.set(name, lane)
  if (meshes.size > 0) lane.worker?.postMessage({ meshes: [...meshes] })
  lane.worker?.addEventListener("message", ({ data }: MessageEvent<DrawAnswer>) => {
    lane.waiting.get(data.id)?.done(data.drawn)
    lane.waiting.delete(data.id)
  })
  lane.worker?.addEventListener("error", () => {
    lanes.set(name, { worker: null, waiting: new Map() })
    lane.worker?.terminate()
    for (const ask of lane.waiting.values()) void onMain(ask).then(ask.done)
    lane.waiting.clear()
  })
  return lane
}

const live = () => Array.from({ length: liveLanes }, (_, at) => laneFor(`live ${String(at)}`))

export const warmDraws = (): void => void live()

export function drawingOf(origin: doom.Props["origin"], quality: Quality): Promise<unknown> {
  const lane =
    quality === "print"
      ? laneFor("print")
      : live().reduce((least, each) => (each.waiting.size < least.waiting.size ? each : least))
  if (lane.worker === null) return onMain({ origin, quality })
  const id = (asked += 1)
  return new Promise((done) => {
    lane.waiting.set(id, { id, origin, quality, done })
    lane.worker?.postMessage({ id, origin, quality })
  })
}
