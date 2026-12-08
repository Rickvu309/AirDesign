import { execFileSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import zlib from "node:zlib"
import { optimize } from "svgo"
import YAML from "yaml"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const lists = path.join(root, "tooling/assets/logo-set")
export const setFolder = path.join(root, "apps/api/logos")
export const setFile = path.join(setFolder, "logo-set.json.gz")
export const sourcesFile = path.join(setFolder, "sources.json")
const cacheFolder = path.join(process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache"), "airdesign-logo-set")
const agent = "AirDesign-logo-set/1 (build script; https://github.com/Rickvu309/AirDesign)"

export const setBudget = 11_500_000
export const shippedBudget = 4_500_000
export const fileBudget = 24_000
const sourceBudgets = { logos: 2_500_000, svgl: 800_000, wikidata: 7_000_000, "simple-icons": 1_200_000 }
const leastSitelinks = 8
const wikidataItems = 2500
const publicDomain = /^(public domain|pd|cc0)/i
const retired = /\(\d{4}\s*[-–]\s*\d{4}\)|\b(old|former|historic|retired)\b/i

export const sources = () => YAML.parse(fs.readFileSync(path.join(lists, "sources.yml"), "utf8"))

export function removedBrands() {
  return fs
    .readFileSync(path.join(lists, "removed.txt"), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [word, why, link, extra] = line.split(" | ")
      if (extra !== undefined || link === undefined) throw new Error(`removed.txt: ${line} is not word | why | link`)
      return { word, why, link }
    })
}

export const wordOf = (text) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")

export function domainOf(raw) {
  try {
    const host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname.toLowerCase()
    return host.replace(/^www\d?\./, "") || undefined
  } catch {
    return undefined
  }
}

const digest = (bytes, algorithm, encoding) => crypto.createHash(algorithm).update(bytes).digest(encoding)

async function cached(name, fetchBytes) {
  const file = path.join(cacheFolder, name)
  if (fs.existsSync(file)) return fs.readFileSync(file)
  const bytes = await fetchBytes()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, bytes)
  return bytes
}

async function fetched(url, init = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, { ...init, headers: { "user-agent": agent, ...init.headers } }).catch((error) => {
      if (attempt >= 4) throw error
      return undefined
    })
    if (response?.ok) return Buffer.from(await response.arrayBuffer())
    if (response !== undefined && (attempt >= 4 || ![429, 500, 502, 503, 504].includes(response.status)))
      throw new Error(`${url} answered ${response.status}`)
    await new Promise((done) => setTimeout(done, 2000 * (attempt + 1)))
  }
}

async function tarball(name, source) {
  const bytes = await cached(`${name}-${source.integrity.replace(/[^\w]/g, "").slice(0, 32)}.tgz`, () =>
    fetched(source.url),
  )
  const [algorithm, expected] = source.integrity.split("-")
  if (digest(bytes, algorithm, "base64") !== expected) throw new Error(`${name}: integrity does not match`)
  const tar = zlib.gunzipSync(bytes)
  const files = new Map()
  for (let at = 0; at + 512 <= tar.length;) {
    const header = (from, to) =>
      tar
        .subarray(at + from, at + to)
        .toString("utf8")
        .replace(/\0.*$/s, "")
    const file = header(0, 100)
    if (file === "") break
    const size = Number.parseInt(header(124, 136).trim(), 8)
    files.set(file, tar.subarray(at + 512, at + 512 + size))
    at += 512 + Math.ceil(size / 512) * 512
  }
  return files
}

function gitFiles(name, source) {
  const folder = path.join(cacheFolder, `${name}-${source.commit}`)
  const git = (...args) => execFileSync("git", ["-C", folder, ...args], { maxBuffer: 1 << 28 })
  if (!fs.existsSync(path.join(folder, ".git"))) {
    fs.mkdirSync(folder, { recursive: true })
    git("init", "-q")
    git("fetch", "-q", "--depth", "1", "--filter=blob:none", source.git, source.commit)
  }
  if (git("rev-parse", "FETCH_HEAD").toString().trim() !== source.commit)
    throw new Error(`${name}: not the pinned commit`)
  return (file) => git("cat-file", "blob", `${source.commit}:${file}`).toString("utf8")
}

function iconifyLogos(files) {
  const set = JSON.parse(files.get("package/icons.json").toString("utf8"))
  return Object.entries(set.icons).flatMap(([slug, icon]) => {
    if (icon.rotate || icon.hFlip || icon.vFlip || icon.hidden) return []
    const box = [icon.left ?? 0, icon.top ?? 0, icon.width ?? set.width, icon.height ?? set.height]
    const mark = slug.endsWith("-icon")
    return [
      {
        word: wordOf(mark ? slug.slice(0, -5) : slug),
        name: undefined,
        kind: mark ? "mark" : "logo",
        svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}">${icon.body}</svg>`,
        file: slug,
      },
    ]
  })
}

function svglLogos(read) {
  const text = read("src/data/svgs.ts")
  const entries = [...text.matchAll(/\{\s*title: "([^"]+)",[\s\S]*?\n {2}\}/g)]
  return entries.flatMap(([entry, title]) => {
    const pick = (field) => {
      const plain = entry.match(new RegExp(`${field}: "(/library/[^"]+)"`))
      const light = entry.match(new RegExp(`${field}: \\{\\s*light: "(/library/[^"]+)"`))
      return (plain ?? light)?.[1]
    }
    const url = entry.match(/url: "([^"]+)"/)?.[1]
    const domain = url === undefined ? undefined : domainOf(url)
    return [
      ["logo", pick("wordmark")],
      ["mark", pick("route")],
    ].flatMap(([kind, file]) =>
      file === undefined || !file.endsWith(".svg")
        ? []
        : [{ word: wordOf(title), name: title, kind, domain, file, svg: () => read(`static${file}`) }],
    )
  })
}

export function paleHex(hex) {
  const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.85
}

function simpleIcons(files) {
  const data = JSON.parse(files.get("package/data/simple-icons.json").toString("utf8"))
  return data.flatMap((icon) => {
    if (icon.license !== undefined) return []
    const svg = files.get(`package/icons/${icon.slug}.svg`)?.toString("utf8")
    if (svg === undefined) return []
    const words = [icon.title, ...(icon.aliases?.aka ?? [])].map(wordOf)
    return [
      {
        word: wordOf(icon.title),
        words,
        name: icon.title,
        kind: "mark",
        file: icon.slug,
        svg: svg.replace("<svg ", `<svg fill="#${paleHex(icon.hex) ? "1f2328" : icon.hex}" `),
      },
    ]
  })
}

const companyTypes = [
  "Q4830453",
  "Q891723",
  "Q6881511",
  "Q783794",
  "Q431289",
  "Q1058914",
  "Q18388277",
  "Q167037",
  "Q43229",
  "Q7397",
  "Q35127",
  "Q163740",
  "Q1589009",
  "Q507619",
  "Q18534660",
  "Q22687",
  "Q46970",
  "Q786820",
  "Q507443",
  "Q1331793",
  "Q210167",
  "Q2085381",
  "Q1145276",
  "Q2401749",
  "Q189210",
  "Q620615",
  "Q3220391",
  "Q484847",
  "Q4182287",
  "Q658255",
  "Q76212517",
  "Q614304",
  "Q2462003",
  "Q1668024",
  "Q19967801",
  "Q1616075",
]

const wikidataQuery = (type) => `SELECT DISTINCT ?item ?label ?site ?logo ?links WHERE {
  ?item wdt:P31 wd:${type}; wdt:P154 ?logo; wdt:P856 ?site; wikibase:sitelinks ?links .
  FILTER(?links >= ${String(leastSitelinks)})
  ?item rdfs:label ?label . FILTER(LANG(?label) = "en")
}`

async function wikidataLogos() {
  const rows = []
  for (const type of companyTypes) {
    const query = wikidataQuery(type)
    const body = await cached(`wikidata-${digest(query, "sha256", "hex").slice(0, 12)}.json`, async () => {
      const bytes = await fetched(
        `https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: "json" })}`,
        {
          headers: { accept: "application/sparql-results+json" },
        },
      )
      JSON.parse(bytes.toString("utf8"))
      return bytes
    })
    rows.push(...JSON.parse(body.toString("utf8")).results.bindings)
  }
  const items = new Map()
  for (const row of rows) {
    const id = row.item.value.split("/").pop()
    const file = decodeURIComponent(row.logo.value.split("/").pop())
    const domain = domainOf(row.site.value)
    const item = items.get(id) ?? {
      id,
      name: row.label.value,
      links: Number(row.links.value),
      files: new Set(),
      domains: new Set(),
    }
    item.files.add(file)
    if (domain !== undefined) item.domains.add(domain)
    items.set(id, item)
  }
  const kept = [...items.values()].filter((item) => item.files.size === 1 && [...item.files][0].endsWith(".svg"))
  const titles = kept.map((item) => `File:${[...item.files][0]}`)
  const licences = new Map()
  for (let at = 0; at < titles.length; at += 50) {
    const batch = titles.slice(at, at + 50)
    const query = new URLSearchParams({
      action: "query",
      format: "json",
      prop: "imageinfo",
      iiprop: "url|extmetadata|size",
      titles: batch.join("|"),
    })
    const answer = await cached(`commons-${digest(batch.join("|"), "sha256", "hex").slice(0, 16)}.json`, () =>
      fetched(`https://commons.wikimedia.org/w/api.php?${query}`),
    )
    for (const page of Object.values(JSON.parse(answer.toString("utf8")).query.pages)) {
      const info = page.imageinfo?.[0]
      if (info === undefined) continue
      licences.set(page.title.replace(/^File:/, "").replaceAll("_", " "), {
        licence: info.extmetadata?.LicenseShortName?.value ?? "",
        url: info.url,
        bytes: info.size,
      })
    }
  }
  return kept
    .sort((a, b) => b.links - a.links)
    .slice(0, wikidataItems)
    .flatMap((item) => {
      const file = [...item.files][0]
      const found = licences.get(file.replaceAll("_", " "))
      if (found === undefined || !publicDomain.test(found.licence) || found.bytes > 200_000 || retired.test(file))
        return []
      return [
        {
          word: wordOf(item.name),
          name: item.name,
          kind: "logo",
          domains: [...item.domains],
          file: `${item.id} ${file}`,
          licence: found.licence,
          svg: async () =>
            (
              await cached(`commons/${digest(found.url, "sha256", "hex").slice(0, 24)}.svg`, () => fetched(found.url))
            ).toString("utf8"),
        },
      ]
    })
}

const svgoPlugins = [
  { name: "preset-default", params: { overrides: { cleanupIds: { minify: true }, removeUnknownsAndDefaults: true } } },
  "removeDimensions",
  "removeScripts",
]

async function drawn(svg, doom, cutToInk) {
  let small
  try {
    small = optimize(svg, { multipass: true, plugins: svgoPlugins, floatPrecision: 2 }).data
  } catch {
    return undefined
  }
  const taken = doom.acceptedMedia(new TextEncoder().encode(small))
  if (typeof taken === "string") return undefined
  const cut = await cutToInk(taken).catch(() => undefined)
  if (cut === undefined || cut.bytes.byteLength > fileBudget) return undefined
  return { svg: new TextDecoder().decode(cut.bytes), width: cut.width, height: cut.height }
}

const sourceOrder = ["logos", "svgl", "wikidata", "simple-icons"]

export async function buildSet(log = console.log) {
  const pinned = sources()
  const removed = removedBrands()
  const removedWords = new Set(removed.map(({ word }) => word))
  const { packageBuild } = await import("../../scripts/package-build.mjs")
  const doom = await packageBuild(root, "@airdesign/doom")
  const { cutToInk } = await import("../../apps/api/src/platform/picture-ink.ts")
  const found = {
    logos: iconifyLogos(await tarball("logos", pinned.logos)),
    svgl: svglLogos(gitFiles("svgl", pinned.svgl)),
    wikidata: await wikidataLogos(),
    "simple-icons": simpleIcons(await tarball("simple-icons", pinned["simple-icons"])),
  }
  const companies = new Set(found.wikidata.map((each) => each.word))
  const rank = (each) => (companies.has(each.word) ? 0 : 1)
  for (const from of ["logos", "simple-icons"])
    found[from].sort((a, b) => rank(a) - rank(b) || a.svg.length - b.svg.length)
  found.svgl.sort((a, b) => rank(a) - rank(b))
  const brands = new Map()
  const brandOf = (word, name) => {
    const brand = brands.get(word) ?? { name, words: new Set([word]), domains: new Set(), logos: [] }
    if (brand.name === undefined && name !== undefined) brand.name = name
    brands.set(word, brand)
    return brand
  }
  const spent = Object.fromEntries(sourceOrder.map((from) => [from, 0]))
  for (const from of sourceOrder)
    for (const each of found[from]) {
      if (each.word === "" || removedWords.has(each.word)) {
        if (from !== "wikidata" || !removedWords.has(each.word)) continue
      }
      const brand = brandOf(each.word, each.name)
      if (from === "wikidata" && brand.logos.length > 0) {
        for (const domain of each.domains) brand.domains.add(domain)
        continue
      }
      if (brand.logos.some((logo) => logo.kind === each.kind)) continue
      if (from === "simple-icons" && brand.logos.length > 0) continue
      if (spent[from] >= sourceBudgets[from]) continue
      const svg =
        typeof each.svg === "function"
          ? await Promise.resolve()
              .then(each.svg)
              .catch(() => undefined)
          : each.svg
      const made = svg === undefined ? undefined : await drawn(svg, doom, cutToInk)
      if (made === undefined) continue
      const size = doom.bytesOf(made.svg)
      if (spent[from] + size > sourceBudgets[from]) continue
      spent[from] += size
      for (const word of each.words ?? []) if (word !== "") brand.words.add(word)
      for (const domain of [each.domain, ...(each.domains ?? [])]) if (domain !== undefined) brand.domains.add(domain)
      brand.logos.push({
        from,
        licence: each.licence ?? pinned[from].licence,
        kind: each.kind,
        file: each.file,
        ...made,
      })
    }
  const set = [...brands.entries()]
    .filter(([, brand]) => brand.logos.length > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([word, brand]) => ({
      name: brand.name ?? word,
      words: [...brand.words].sort(),
      domains: [...brand.domains].sort(),
      logos: brand.logos,
    }))
  fs.mkdirSync(setFolder, { recursive: true })
  const shipped = zlib.gzipSync(JSON.stringify({ made: new Date().toISOString().slice(0, 10), brands: set }), {
    level: 9,
  })
  if (shipped.byteLength > shippedBudget)
    throw new Error(`the set is ${shipped.byteLength} bytes gzipped, over ${shippedBudget}`)
  fs.writeFileSync(setFile, shipped)
  const credits = Object.fromEntries(
    Object.entries(pinned).map(([name, { url, git, commit, version, integrity, licence, terms }]) => [
      name,
      { url: url ?? git, version, ...(commit ? { commit } : {}), ...(integrity ? { integrity } : {}), licence, terms },
    ]),
  )
  fs.writeFileSync(sourcesFile, `${JSON.stringify({ sources: credits, removed }, null, 2)}\n`)
  const counts = Object.fromEntries(sourceOrder.map((from) => [from, 0]))
  for (const brand of set) for (const logo of brand.logos) counts[logo.from] += 1
  log(`${set.length} brands, ${shipped.byteLength} bytes gzipped`, { bytes: spent, files: counts })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildSet()
