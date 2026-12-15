import * as doom from "@airdesign/doom"
import { keepMedia } from "@airdesign/live"
import { block, BlockPropertyError, modelOf, storeModels } from "@airdesign/taste"
import { loadBlocks } from "@airdesign/taste/browser"
import { shareMesh } from "@/editing/figure-draws"
import { intentWrites } from "./editor-intents"
import type { Point } from "@/editing/slide-geometry"

const modelName = /\.(?:glb|gltf|stl|obj)$/i
const modelFileBytes = 64_000_000
const share = { w: 0.6, h: 0.7 } as const
const start = { camera: { azimuth: 35, elevation: 25 }, ground: 0.5 } as const

export const isModelFile = (file: File) => modelName.test(file.name)

export async function modelBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, modelFileBytes + 1).arrayBuffer())
}

type KeepModel = (bytes: Uint8Array) => Promise<string | undefined>

export const keptIn =
  (deck: string): KeepModel =>
  async (bytes) => {
    try {
      const sha256 = await keepMedia(deck, bytes)
      shareMesh(sha256, bytes)
      return sha256
    } catch {
      return undefined
    }
  }

export type ModelDrop =
  | {
      readonly ok: true
      readonly writes: readonly doom.Write[]
      readonly placed: doom.NodeId
      readonly simplified: boolean
    }
  | { readonly ok: false; readonly notice: "model-unread" | "model-refused" }

function boxAt(slide: { readonly w: number; readonly h: number }, at: Point | null): doom.Box {
  const w = Math.round(slide.w * share.w),
    h = Math.round(slide.h * share.h)
  const centre = at ?? { x: slide.w / 2, y: slide.h / 2 }
  const x = Math.min(Math.max(0, Math.round(centre.x - w / 2)), slide.w - w)
  const y = Math.min(Math.max(0, Math.round(centre.y - h / 2)), slide.h - h)
  return { x, y, w, h, rotation: 0, flipH: false, flipV: false }
}

export async function modelWrites(
  bytes: Uint8Array,
  view: () => doom.Doom,
  slide: doom.NodeId,
  at: Point | null,
  mint: () => doom.NodeId,
  keep: KeepModel,
): Promise<ModelDrop> {
  const model = modelOf(bytes)
  if (!model.ok) return { ok: false, notice: "model-unread" }
  await loadBlocks(["figure"])
  const now = view()
  const deck = doom.deckOf(now)
  const box = boxAt(deck.size, at)
  const props = await storeModels(
    { camera: start.camera, studio: { ...model.studio, ground: start.ground }, parts: model.parts },
    keep,
  )
  const minted: doom.NodeId[] = []
  try {
    const piece = block("figure", props, { ...deck, room: { w: box.w, h: box.h } })
    const made = intentWrites(now, [{ op: "paste", parent: slide, piece, box }], {
      mint: () => {
        const id = mint()
        minted.push(id)
        return id
      },
    })
    const [placed] = minted
    if (made === null || placed === undefined) return { ok: false, notice: "model-refused" }
    return {
      ok: true,
      writes: made.writes,
      placed,
      simplified: model.notes.some((note) => /^(?:Simplified|Merged|Left out)/.test(note)),
    }
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    return { ok: false, notice: "model-refused" }
  }
}
