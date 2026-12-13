import { fit, fitFacts, type Imported } from "./fit.js"
import { isGlb, readGltf } from "./gltf.js"
import { modelCaps, ModelRefusal, type RawModel, refuse } from "./model.js"
import { readObj } from "./obj.js"
import { isBinaryStl, isTextStl, readStl } from "./stl.js"

export const modelFormats = ["glb", "gltf", "stl", "obj"] as const
export type ModelFormat = (typeof modelFormats)[number]

export type ModelAsk = {
  readonly format?: ModelFormat
  readonly up?: "y" | "z"
  readonly bytes?: number
}

export type ModelImport = ({ readonly ok: true } & Imported) | { readonly ok: false; readonly reason: string }

const textOf = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: false }).decode(bytes)

function formatOf(bytes: Uint8Array, asked: ModelFormat | undefined): ModelFormat {
  if (asked) return asked
  if (isGlb(bytes)) return "glb"
  if (isBinaryStl(bytes)) return "stl"
  const head = textOf(bytes.subarray(0, 4096))
  if (/^\s*\{/.test(head)) return "gltf"
  if (isTextStl(head)) return "stl"
  if (head.split("\n").some((line) => /^(?:v|o|g|f|mtllib|#)\s/.test(line.trimStart()))) return "obj"
  return refuse("the file is not a .glb, .gltf, .stl or .obj model")
}

function read(bytes: Uint8Array, format: ModelFormat, up: "y" | "z" | undefined): RawModel {
  if (format === "glb" || format === "gltf") return readGltf(bytes, up ?? "y")
  if (format === "obj") return readObj(textOf(bytes), up ?? "y")
  return readStl(bytes, up ?? "z", isBinaryStl(bytes) ? undefined : textOf(bytes))
}

export function importModel(bytes: Uint8Array, ask: ModelAsk = {}): ModelImport {
  try {
    if (bytes.length === 0) return refuse("the file is empty")
    if (bytes.length > modelCaps.fileBytes) return refuse("the file is over 64 MB")
    const budget = ask.bytes ?? fitFacts.bytes
    if (!Number.isInteger(budget) || budget < fitFacts.leastBytes || budget > fitFacts.mostBytes)
      return refuse("bytes is a whole number from 4,000 to 60,000")
    return { ok: true, ...fit(read(bytes, formatOf(bytes, ask.format), ask.up), budget) }
  } catch (error) {
    if (error instanceof ModelRefusal) return { ok: false, reason: error.message }
    throw error
  }
}
