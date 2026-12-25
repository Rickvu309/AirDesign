import { createHash } from "node:crypto"
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs"
import path from "node:path"
import { Readable, Transform } from "node:stream"
import { pipeline } from "node:stream/promises"
import { createBrotliDecompress } from "node:zlib"

const list = path.resolve(process.argv[3] ?? path.join(import.meta.dirname, "models.json"))
const folder = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, "models"))

async function sumOf(file) {
  const hash = createHash("sha256")
  for await (const piece of createReadStream(file)) hash.update(piece)
  return hash.digest("hex")
}

async function sourceOf({ file, from, packed }) {
  if (packed !== undefined) return [createReadStream(path.join(path.dirname(list), packed)), createBrotliDecompress()]
  const response = await fetch(from, { headers: { "user-agent": "model-fetch/1.0" } })
  if (!response.ok || response.body === null) throw new Error(`${file}: the address answered ${response.status}`)
  return [Readable.fromWeb(response.body)]
}

async function fetched(model) {
  const { file, bytes, sha256 } = model
  const kept = path.join(folder, file)
  if (existsSync(kept) && (await sumOf(kept)) === sha256) return `${file} is already here`
  const part = `${kept}.part`
  try {
    const hash = createHash("sha256")
    let size = 0
    const checked = new Transform({
      transform(piece, _, next) {
        size += piece.length
        hash.update(piece)
        next(size > bytes ? new Error(`${file}: more than the ${bytes} bytes named in models.json`) : null, piece)
      },
    })
    await pipeline(...(await sourceOf(model)), checked, createWriteStream(part))
    const sum = hash.digest("hex")
    if (sum !== sha256) throw new Error(`${file}: sha256 is ${sum}, models.json names ${sha256}`)
    renameSync(part, kept)
    return `${file} ready, ${size} bytes`
  } finally {
    rmSync(part, { force: true })
  }
}

mkdirSync(folder, { recursive: true })
try {
  for (const model of JSON.parse(readFileSync(list, "utf8"))) console.log(await fetched(model))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
