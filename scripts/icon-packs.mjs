import { execFileSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import zlib from "node:zlib"
import YAML from "yaml"
import { compiledIcon } from "./icon-svg.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const lists = path.join(root, "scripts/icon-packs")
export const paintFolder = path.join(root, "packages/render/src/icon-packs")
export const indexFolder = path.join(root, "packages/catalog/src/icon-packs")
export const packs = ["aws", "gcp", "azure", "k8s", "tech"]

const cacheFolder = path.join(process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache"), "airdesign-icon-packs")

export const sources = () => YAML.parse(fs.readFileSync(path.join(lists, "sources.yml"), "utf8"))

export function allowlist(pack) {
  const text = fs.readFileSync(path.join(lists, `${pack}.txt`), "utf8")
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [slug, from, label, words, extra] = line.split(" | ")
      if (extra !== undefined || words === undefined)
        throw new Error(`${pack}.txt: ${line} is not slug | source:file | label | words`)
      const split = from.indexOf(":")
      return {
        name: `${pack}/${slug}`,
        source: from.slice(0, split),
        file: from.slice(split + 1),
        label,
        words: words.split(", "),
      }
    })
}

const digest = (bytes, algorithm, encoding) => crypto.createHash(algorithm).update(bytes).digest(encoding)

function verified(name, source, bytes) {
  if (source.sha256 !== undefined && digest(bytes, "sha256", "hex") !== source.sha256)
    throw new Error(`${name}: sha256 ${digest(bytes, "sha256", "hex")} is not the pinned ${source.sha256}`)
  if (source.integrity !== undefined) {
    const [algorithm, expected] = source.integrity.split("-")
    if (digest(bytes, algorithm, "base64") !== expected)
      throw new Error(`${name}: integrity does not match the pinned ${source.integrity}`)
  }
  return bytes
}

async function archive(name, source) {
  const file = path.join(cacheFolder, `${name}-${source.sha256 ?? source.integrity.replace(/[^\w]/g, "")}`)
  if (fs.existsSync(file)) return verified(name, source, fs.readFileSync(file))
  const response = await fetch(source.url)
  if (!response.ok) throw new Error(`${name}: ${source.url} answered ${response.status}`)
  const bytes = verified(name, source, Buffer.from(await response.arrayBuffer()))
  fs.mkdirSync(cacheFolder, { recursive: true })
  fs.writeFileSync(file, bytes)
  return bytes
}

function zipEntries(bytes) {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end < 0) throw new Error("not a zip archive")
  const entries = new Map()
  let at = bytes.readUInt32LE(end + 16)
  for (let count = bytes.readUInt16LE(end + 10); count > 0; count -= 1) {
    const method = bytes.readUInt16LE(at + 10)
    const size = bytes.readUInt32LE(at + 20)
    const nameLength = bytes.readUInt16LE(at + 28)
    const skip = nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32)
    const local = bytes.readUInt32LE(at + 42)
    const name = bytes.subarray(at + 46, at + 46 + nameLength).toString("utf8")
    entries.set(name, () => {
      const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28)
      const data = bytes.subarray(start, start + size)
      return method === 0 ? data : zlib.inflateRawSync(data)
    })
    at += 46 + skip
  }
  return entries
}

function tarFile(bytes, wanted) {
  const tar = zlib.gunzipSync(bytes)
  for (let at = 0; at + 512 <= tar.length;) {
    const name = tar
      .subarray(at, at + 100)
      .toString("utf8")
      .replace(/\0.*$/s, "")
    if (name === "") break
    const size = Number.parseInt(
      tar
        .subarray(at + 124, at + 136)
        .toString("utf8")
        .replace(/\0.*$/s, "")
        .trim(),
      8,
    )
    if (name === wanted) return tar.subarray(at + 512, at + 512 + size)
    at += 512 + Math.ceil(size / 512) * 512
  }
  throw new Error(`${wanted} is not in the tarball`)
}

function gitCheckout(name, source) {
  const folder = path.join(cacheFolder, `${name}-${source.commit}`)
  const git = (...args) =>
    execFileSync("git", ["-C", folder, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  if (!fs.existsSync(path.join(folder, ".git"))) {
    fs.mkdirSync(folder, { recursive: true })
    git("init", "-q")
    git("fetch", "-q", "--depth", "1", "--filter=blob:none", source.git, source.commit)
  }
  const head = git("rev-parse", "FETCH_HEAD").trim()
  if (head !== source.commit) throw new Error(`${name}: fetched ${head}, not the pinned ${source.commit}`)
  return (file) =>
    execFileSync("git", ["-C", folder, "cat-file", "blob", `${source.commit}:${file}`], { encoding: "utf8" })
}

async function reader(name, source) {
  if (source.git !== undefined) return gitCheckout(name, source)
  const bytes = await archive(name, source)
  if (source.url.endsWith(".tgz")) {
    const set = JSON.parse(tarFile(bytes, "package/icons.json").toString("utf8"))
    return (icon) => {
      const found = set.icons[icon] ?? fail(`${name}: no icon ${icon}`)
      if (found.rotate || found.hFlip || found.vFlip) fail(`${name}: ${icon} is turned or flipped`)
      const box = [found.left ?? 0, found.top ?? 0, found.width ?? set.width, found.height ?? set.height]
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}">${found.body}</svg>`
    }
  }
  const entries = zipEntries(bytes)
  return (file) => (entries.get(file) ?? fail(`${name}: no file ${file}`))().toString("utf8")
}

function fail(why) {
  throw new Error(why)
}

const stringList = (words) => `[${words.map((word) => JSON.stringify(word)).join(", ")}]`

function indexModule(pack, icons) {
  const rows = icons.map(
    ({ name, label, words }) =>
      `  { name: ${JSON.stringify(name)}, label: ${JSON.stringify(label)}, words: ${stringList(words)} },`,
  )
  return `import type { PackIcon } from "../icon-search.js"\n\nexport const ${pack}: readonly PackIcon[] = [\n${rows.join("\n")}\n]\n`
}

export async function compilePacks(log = console.log) {
  const pinned = sources()
  const readers = new Map()
  const attribution = {}
  const written = []
  for (const pack of packs) {
    const icons = allowlist(pack)
    const paint = {}
    const used = new Set()
    for (const icon of icons) {
      const source = pinned[icon.source] ?? fail(`${icon.name}: no source ${icon.source}`)
      if (!readers.has(icon.source)) readers.set(icon.source, await reader(icon.source, source))
      used.add(icon.source)
      try {
        paint[icon.name.slice(pack.length + 1)] = compiledIcon(readers.get(icon.source)(icon.file))
      } catch (error) {
        throw new Error(`${icon.name} (${icon.file}): ${error.message}`)
      }
    }
    attribution[pack] = {
      icons: icons.length,
      sources: [...used].sort().map((name) => {
        const { url, git, commit, version, sha256, integrity, terms } = pinned[name]
        return {
          name,
          url: url ?? git,
          version,
          ...(commit ? { commit } : {}),
          ...(sha256 ? { sha256 } : {}),
          ...(integrity ? { integrity } : {}),
          terms,
        }
      }),
    }
    const paintFile = path.join(paintFolder, `${pack}.json`)
    const indexFile = path.join(indexFolder, `${pack}.ts`)
    fs.mkdirSync(paintFolder, { recursive: true })
    fs.mkdirSync(indexFolder, { recursive: true })
    fs.writeFileSync(paintFile, `${JSON.stringify(paint)}\n`)
    fs.writeFileSync(indexFile, indexModule(pack, icons))
    written.push(paintFile, indexFile)
  }
  const attributionFile = path.join(paintFolder, "attribution.json")
  fs.writeFileSync(attributionFile, `${JSON.stringify(attribution, null, 2)}\n`)
  written.push(attributionFile)
  execFileSync(path.join(root, "node_modules/.bin/oxfmt"), written, { cwd: root, stdio: "ignore" })
  for (const pack of packs) {
    const shipped = Buffer.from(
      JSON.stringify(JSON.parse(fs.readFileSync(path.join(paintFolder, `${pack}.json`), "utf8"))),
    )
    const gzip = zlib.gzipSync(shipped, { level: 9 }).length
    log(`${pack}: ${attribution[pack].icons} icons, ${shipped.length} bytes minified, ${gzip} bytes gzip`)
  }
  log(`total: ${Object.values(attribution).reduce((sum, { icons }) => sum + icons, 0)} icons`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await compilePacks()
