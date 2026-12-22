import { execFileSync } from "node:child_process"
import fs from "node:fs/promises"
import path from "node:path"

const root = new URL("../../", import.meta.url)
const localFiles = {
  Geist: "apps/api/fonts/Geist[wght].ttf",
  "Liberation Sans Narrow": "apps/api/fonts/LiberationSansNarrow-Regular.ttf",
}
const firstBytes = 4096
const concurrency = 16
const attempts = 5

const u16 = (bytes, at) => (bytes[at] << 8) | bytes[at + 1]
const i16 = (bytes, at) => (u16(bytes, at) << 16) >> 16
const u32 = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0
const tag = (bytes, at) => String.fromCharCode(...bytes.subarray(at, at + 4))
const os2Size = (version) => (version >= 5 ? 100 : version >= 2 ? 96 : version === 1 ? 86 : 78)

async function readVerticalMetrics(read) {
  const first = await read(0, firstBytes)
  const flavor = tag(first, 0)
  if (flavor !== "\0\x01\0\0" && flavor !== "OTTO" && flavor !== "true") throw new Error(`Not a single sfnt: ${flavor}`)
  const count = u16(first, 4)
  const directory = 12 + 16 * count <= first.length ? first : await read(0, 12 + 16 * count)
  const records = new Map()
  for (let index = 0; index < count; index++) {
    const at = 12 + 16 * index
    records.set(tag(directory, at), { offset: u32(directory, at + 8), length: u32(directory, at + 12) })
  }
  const table = async (name) => {
    const record = records.get(name)
    if (record === undefined) return undefined
    const end = record.offset + record.length
    const bytes = end <= first.length ? first.subarray(record.offset, end) : await read(record.offset, record.length)
    if (bytes.length !== record.length) throw new Error(`Short ${name} table`)
    return bytes
  }
  const [head, hhea, os2] = await Promise.all([table("head"), table("hhea"), table("OS/2")])
  if (head === undefined || head.length < 54) throw new Error("No head table")
  const upem = u16(head, 18)
  const hheaUsable = hhea !== undefined && hhea.length >= 36 && u16(hhea, 0) === 1
  const os2Version = os2 === undefined ? -1 : u16(os2, 0)
  const os2Usable = os2 !== undefined && os2.length >= os2Size(os2Version)
  const typo = os2Usable && (u16(os2, 62) & 0x80) !== 0
  if (!typo && !hheaUsable) throw new Error("No hhea table and no typo metrics")
  const ascent = Math.abs(typo ? i16(os2, 68) : i16(hhea, 4)) / upem
  const descent = Math.abs(typo ? i16(os2, 70) : i16(hhea, 6)) / upem
  const xHeight = os2Usable && os2Version >= 2 && i16(os2, 86) > 0 ? i16(os2, 86) / upem : undefined
  return { ascent, descent, xHeight }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function withRetry(label, run) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run()
    } catch (error) {
      if (!error.transient || attempt === attempts) throw new Error(`${label}: ${error.message}`, { cause: error })
      await sleep(500 * 2 ** attempt)
    }
  }
}

async function request(url, headers) {
  let response
  try {
    response = await fetch(url, { headers })
  } catch (error) {
    throw Object.assign(new Error(error.message), { transient: true })
  }
  if (response.status === 429 || response.status >= 500)
    throw Object.assign(new Error(`${response.status}`), { transient: true })
  return response
}

function remoteReader(url) {
  return (offset, length) =>
    withRetry(url, async () => {
      const response = await request(url, { Range: `bytes=${offset}-${offset + length - 1}` })
      if (response.status !== 206 && response.status !== 200) throw new Error(`${response.status}`)
      const bytes = new Uint8Array(await response.arrayBuffer())
      return response.status === 206 ? bytes : bytes.subarray(offset, offset + length)
    })
}

function localReader(file) {
  const bytes = fs.readFile(new URL(file, root))
  return async (offset, length) => (await bytes).subarray(offset, offset + length)
}

function pickFile(files) {
  const upright = files.filter((file) => /\.(ttf|otf)$/.test(file) && !/-[A-Za-z]*Italic/.test(file)).sort()
  return (
    upright.find((file) => file.includes("[")) ??
    upright.find((file) => /-Regular\.(ttf|otf)$/.test(file)) ??
    upright[0]
  )
}

async function pool(items, run) {
  const results = Array.from({ length: items.length })
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await run(items[index])
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  return results
}

const round = (value) => Math.round(value * 1e5) / 1e5

async function main() {
  const started = performance.now()
  const catalog = JSON.parse(await fs.readFile(new URL("packages/fonts/src/catalog.json", root), "utf8"))
  const { revision } = catalog
  const token = execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim()
  const tree = await withRetry("tree", async () => {
    const response = await request(`https://api.github.com/repos/google/fonts/git/trees/${revision}?recursive=1`, {
      Authorization: `Bearer ${token}`,
    })
    if (!response.ok) throw new Error(`${response.status}`)
    return response.json()
  })
  if (tree.truncated) throw new Error("Truncated font tree")
  const folders = new Map()
  for (const { path: file, type } of tree.tree) {
    if (type !== "blob") continue
    const folder = path.posix.dirname(file)
    if (!folders.has(folder)) folders.set(folder, [])
    folders.get(folder).push(path.posix.basename(file))
  }
  const families = [
    ...catalog.families.map(({ family, folder }) => ({ family, folder })),
    { family: "Liberation Sans Narrow", folder: "local" },
  ]
  const metrics = await pool(families, async ({ family, folder }) => {
    const local = localFiles[family]
    if (local !== undefined) return readVerticalMetrics(localReader(local))
    const file = pickFile(folders.get(folder) ?? [])
    if (file === undefined) throw new Error(`No font file for ${family} in ${folder}`)
    const url = `https://raw.githubusercontent.com/google/fonts/${revision}/${folder}/${encodeURIComponent(file)}`
    try {
      return await readVerticalMetrics(remoteReader(url))
    } catch (error) {
      throw new Error(`${family} (${folder}/${file}): ${error.message}`, { cause: error })
    }
  })
  const lines = families.map(({ family }, index) => {
    const { ascent, descent, xHeight } = metrics[index]
    const values = xHeight === undefined ? [ascent, descent] : [ascent, descent, xHeight]
    return `    ${JSON.stringify(family)}: [${values.map(round).join(", ")}]`
  })
  const text = `{\n  "revision": ${JSON.stringify(revision)},\n  "families": {\n${lines.join(",\n")}\n  }\n}\n`
  await fs.writeFile(new URL("packages/fonts/src/vertical-metrics.json", root), text)
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  console.log(`${families.length} families at ${revision} in ${seconds}s`)
}

await main()
