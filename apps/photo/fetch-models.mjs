import { createHash } from "node:crypto"
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs"
import path from "node:path"
import { Readable, Transform } from "node:stream"
import { pipeline } from "node:stream/promises"

const list = path.resolve(process.argv[3] ?? path.join(import.meta.dirname, "models.json"))
const folder = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, "models"))

async function sumOf(file) {
  const hash = createHash("sha256")
  for await (const piece of createReadStream(file)) hash.update(piece)
  return hash.digest("hex")
}

async function fetched({ file, from, bytes, sha256 }) {
  const kept = path.join(folder, file)
  if (existsSync(kept) && (await sumOf(kept)) === sha256) return `${file} is already here`
  const part = `${kept}.part`
  try {
    const response = await fetch(from, { headers: { "user-agent": "model-fetch/1.0" } })
    if (!response.ok || response.body === null) throw new Error(`${file}: the address answered ${response.status}`)
    const hash = createHash("sha256")
    let size = 0
    const checked = new Transform({
      transform(piece, _, next) {
        size += piece.length
        hash.update(piece)
        next(size > bytes ? new Error(`${file}: more than the ${bytes} bytes named in models.json`) : null, piece)
      },
    })
    await pipeline(Readable.fromWeb(response.body), checked, createWriteStream(part))
    const sum = hash.digest("hex")
    if (sum !== sha256) throw new Error(`${file}: sha256 is ${sum}, models.json names ${sha256}`)
    renameSync(part, kept)
    return `${file} fetched, ${size} bytes`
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
