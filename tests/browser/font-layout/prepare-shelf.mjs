import { shelveFonts } from "../../../tooling/pdf/font-shelf.mjs"
import { fixtureKey, manifest, shelf, verifyFace } from "./fixture-faces.mjs"

const missing = new Map()
for (const face of Object.values(manifest)) {
  const key = fixtureKey(face.source)
  if (!key) continue
  const cached = await shelf.read(key)
  if (cached === undefined) missing.set(face.source, { face, key })
  else verifyFace(face, cached)
}

const family = async (source) => {
  const response = await fetch(source, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`Font fixture ${source}: HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const { face, key } = missing.get(source)
  try {
    verifyFace(face, bytes)
  } catch (error) {
    return { ok: false, refusal: String(error) }
  }
  await shelf.write(key, bytes)
  return { ok: true }
}

await shelveFonts({ family }, [...missing.keys()])
console.log(`Font layout shelf ready: ${missing.size} font downloads during setup`)
