import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { unzipSync } from "fflate"
import { runPoppler } from "./browser.mjs"

export function changedLines(before, after) {
  let start = 0
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1
  let end = 0
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end += 1
  const [left, right] = [before.slice(start, before.length - end), after.slice(start, after.length - end)]
  const width = right.length + 1
  const kept = new Uint32Array((left.length + 1) * width)
  for (let i = left.length - 1; i >= 0; i -= 1)
    for (let j = right.length - 1; j >= 0; j -= 1)
      kept[i * width + j] =
        left[i] === right[j]
          ? kept[(i + 1) * width + j + 1] + 1
          : Math.max(kept[(i + 1) * width + j], kept[i * width + j + 1])
  const changed = []
  let [i, j] = [0, 0]
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) {
      i += 1
      j += 1
    } else if (j === right.length || (i < left.length && kept[(i + 1) * width + j] >= kept[i * width + j + 1]))
      changed.push(`- ${left[i++]}`)
    else changed.push(`+ ${right[j++]}`)
  }
  return changed
}

const bookkeeping = new Set(["rev", "revs", "onces", "wrote", "started"])
const uuid = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g
const date = /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g

export function savedLines(saved) {
  const { nodes, runs = {}, ...fold } = saved.fold
  const place = (id) => nodes[id].parent?.at ?? ""
  const childrenOf = (parent) =>
    Object.keys(nodes)
      .filter((id) => (nodes[id].parent?.id ?? null) === parent)
      .sort((a, b) => (place(a) === place(b) ? 0 : place(a) < place(b) ? -1 : 1))
  const ordered = []
  const visit = (id) => {
    if (ordered.includes(id)) return
    ordered.push(id)
    childrenOf(id).forEach(visit)
  }
  childrenOf(null).forEach(visit)
  Object.keys(nodes).forEach(visit)

  const stands = new Map(ordered.map((id, at) => [id, `layer-${String(at + 1)}`]))
  Object.entries(runs).forEach(([id, run], at) => {
    stands.set(id, `run-${String(at + 1)}`)
    if (run.agent !== undefined && !stands.has(run.agent)) stands.set(run.agent, `agent-${String(at + 1)}`)
  })
  const stand = (kind) => (value) => {
    if (!stands.has(value)) stands.set(value, `${kind}-${String(stands.size + 1)}`)
    return stands.get(value)
  }
  const plain = (text) => stands.get(text) ?? text.replace(uuid, stand("id")).replace(date, "{date}")
  const lines = []
  const flat = (at, value) => {
    if (value === null || typeof value !== "object" || Object.keys(value).length === 0)
      return lines.push(`${at}: ${JSON.stringify(typeof value === "string" ? plain(value) : value)}`)
    for (const key of Array.isArray(value) ? value.keys() : Object.keys(value).sort())
      if (!bookkeeping.has(key)) flat(`${at}${at === "" ? "" : "."}${plain(String(key))}`, value[key])
  }
  for (const each of ordered) {
    const { id: _id, ...layer } = nodes[each]
    flat(plain(each), layer)
  }
  flat("runs", Object.fromEntries(Object.entries(runs).map(([id, run]) => [plain(id), run])))
  flat("", { ...saved, fold })
  return lines
}

export const pdfWithoutDates = (bytes) =>
  Buffer.from(bytes)
    .toString("latin1")
    .replace(/\/(CreationDate|ModDate)\s*\((?:\\.|[^\\)])*\)/g, "/$1 ()")
    .replace(/\/ID\s*\[\s*<[0-9a-fA-F]*>\s*<[0-9a-fA-F]*>\s*\]/g, "/ID []")

export function pdfDifference(before, after, { read = readFileSync, run = runPoppler } = {}) {
  const [left, right] = [before, after].map((file) => pdfWithoutDates(read(file)))
  if (left === right) return []
  const words = (file) => String(run("pdftotext", ["-layout", file, "-"], { encoding: "utf8" })).split("\n")
  const objects = (text) => text.split("endobj")
  const [one, two] = [objects(left), objects(right)]
  const at = one.findIndex((each, index) => each !== two[index])
  const named = (/\d+ \d+ obj/.exec(one[at] ?? two[one.length] ?? "") ?? ["its end"])[0]
  return [
    `the file differs, first in ${named} of ${String(one.length - 1)} objects`,
    ...changedLines(words(before), words(after)),
  ]
}

export function pdfPages(file, folder, run = runPoppler) {
  mkdirSync(folder, { recursive: true })
  const pages = Number(/^Pages:\s+(\d+)/m.exec(String(run("pdfinfo", [file], { encoding: "utf8" })))?.[1] ?? 0)
  run("pdftoppm", ["-png", "-r", "96", file, path.join(folder, "page")])
  const width = String(pages).length
  return Object.fromEntries(
    Array.from({ length: pages }, (_, at) => [
      `page ${String(at + 1)}`,
      path.join(folder, `page-${String(at + 1).padStart(width, "0")}.png`),
    ]),
  )
}

export function pngPictures(file, folder, read = readFileSync) {
  if (!file.endsWith(".zip")) return { "the slide": file }
  mkdirSync(folder, { recursive: true })
  return Object.fromEntries(
    Object.entries(unzipSync(read(file))).map(([name, bytes], at) => {
      const picture = path.join(folder, `${String(at + 1)}.png`)
      writeFileSync(picture, bytes)
      return [name, picture]
    }),
  )
}

const partText = (name, bytes) => {
  const text = Buffer.from(bytes).toString("utf8")
  return name.startsWith("docProps/") ? text.replace(/(<dcterms:(?:created|modified)\b[^>]*>)[^<]*/g, "$1") : text
}

function partDifference(name, before, after) {
  if (before === undefined) return [`${name}: only on head`]
  if (after === undefined) return [`${name}: only on the base`]
  if (!/\.(xml|rels)$/.test(name))
    return Buffer.from(before).equals(Buffer.from(after)) ? [] : [`${name}: its bytes differ`]
  const [one, two] = [before, after].map((bytes) => partText(name, bytes))
  if (one === two) return []
  const tags = (text) => text.replace(/></g, ">\n<").split("\n")
  return [`${name}:`, ...changedLines(tags(one), tags(two))]
}

export function pptxDifference(before, after, read = readFileSync) {
  const [left, right] = [before, after].map((file) => unzipSync(read(file)))
  const parts = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort()
  const found = parts.map((name) => [name, partDifference(name, left[name], right[name])])
  const differ = found.filter(([, lines]) => lines.length > 0)
  if (differ.length === 0) return []
  const names = differ.map(([name]) => name).join(", ")
  return [
    `${String(differ.length)} part${differ.length === 1 ? " differs" : "s differ"}: ${names}`,
    ...differ.flatMap(([, lines]) => lines),
  ]
}
