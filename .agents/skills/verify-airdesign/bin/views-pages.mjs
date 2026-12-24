import { execFileSync } from "node:child_process"
import path from "node:path"
import { parseSync } from "oxc-parser"
import { designContext } from "./browser.mjs"
import { dataOf } from "./views-sheet.mjs"

const catalogFile = "packages/catalog/src/products.ts"
const sizeFile = (name) => `packages/taste/files/variables/formats/${name}.json`
const presentViews = ["present", "guest"]
const drawnOnce = ["server", "pdf", "png", "pptx"]
const outputViews = ["pdf", "png", "pptx"]
const roundingPixels = 2
const roundingMillimetres = 0.5
const millimetresPerPoint = 25.4 / 72

const fileAt = (repo) => (ref, file) => {
  try {
    return execFileSync("git", ["-C", repo, "show", `${ref}:${file}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
  } catch {
    return undefined
  }
}

function constantIn(read, file, name) {
  const source = read(file)
  if (source === undefined) throw new Error(`${file} is missing`)
  const { body } = parseSync(file, source).program
  for (const statement of body) {
    const declaration = statement.declaration ?? statement
    const found = declaration.declarations?.find(({ id }) => id.name === name)
    if (found) return valueOf(read, file, found.init)
    const imported =
      statement.type === "ImportDeclaration" && statement.specifiers.find((each) => each.local.name === name)
    if (imported && statement.source.value.startsWith("."))
      return constantIn(
        read,
        path.posix.join(path.posix.dirname(file), statement.source.value.replace(/\.js$/, ".ts")),
        imported.imported.name,
      )
  }
  throw new Error(`${file} has no constant ${name}`)
}

function valueOf(read, file, node) {
  const value = (each) => valueOf(read, file, each)
  if (node.type === "Literal") return node.value
  if (node.type === "Identifier") return constantIn(read, file, node.name)
  if (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression") return value(node.expression)
  if (node.type === "ArrayExpression")
    return node.elements.flatMap((each) => (each.type === "SpreadElement" ? value(each.argument) : [value(each)]))
  if (node.type === "ObjectExpression")
    return Object.assign(
      {},
      ...node.properties.map((each) =>
        each.type === "SpreadElement" ? value(each.argument) : { [each.key.name ?? each.key.value]: value(each.value) },
      ),
    )
  throw new Error(`${file} has a ${node.type} where a plain value is expected`)
}

function pageOf(read) {
  if (read(catalogFile) === undefined) return undefined
  const { deck, page } = constantIn(read, catalogFile, "productDefaults")
  const names = page?.formats.filter((name) => !deck.formats.includes(name)) ?? []
  return names.length === 0 ? undefined : { ...page, names }
}

const absentFrom = (page) => [
  ...(page?.present === false ? presentViews : []),
  ...(page?.outputs ? outputViews.filter((view) => !page.outputs.includes(view)) : []),
]

function sizeOf(read, name) {
  const source = read(sizeFile(name))
  if (source === undefined) throw new Error(`${sizeFile(name)} is missing`)
  const { variables, "paper.w": w, "paper.h": h } = JSON.parse(source)
  const size = { name, w: variables["layout.slide.w"], h: variables["layout.slide.h"] }
  return w === undefined || h === undefined ? size : { ...size, paper: { w, h } }
}

export function askedPages({ repo, format, head, base }, show = fileAt(repo)) {
  const short = head.slice(0, 10)
  const at = (ref) => (file) => show(ref, file)
  try {
    const page = pageOf(at(head))
    if (page === undefined)
      return {
        problem: `${short} has no page sizes, so --format has nothing to draw; name a commit that has them with --head <commit>`,
      }
    const names = format === "all" ? page.names : format.split(",").filter(Boolean)
    const unknown = names.filter((name) => !page.names.includes(name))
    if (unknown.length > 0 || names.length === 0)
      return {
        problem: `${short} has no page size ${unknown.join(", ") || format}; its page sizes are ${page.names.join(", ")}`,
      }
    return {
      sizes: names.map((name) => sizeOf(at(head), name)),
      absent: { before: absentFrom(pageOf(at(base))), after: absentFrom(page) },
    }
  } catch (error) {
    return { problem: `cannot read the page sizes of ${short}: ${error.message}` }
  }
}

export function judgePage(view, size, cell, picture) {
  const rounding = roundingPixels * (drawnOnce.includes(view) ? 1 : designContext.deviceScaleFactor)
  const faults = []
  const across = (picture.w * size.h) / size.w
  const down = (picture.h * size.w) / size.h
  const found = `${String(picture.w)}x${String(picture.h)} px`
  if (Math.min(Math.abs(across - picture.h), Math.abs(down - picture.w)) > rounding)
    faults.push(
      `the picture is ${found}, expected ${String(picture.w)}x${String(Math.round(across))} px (${String(size.w)}x${String(size.h)})`,
    )
  const shape = [found]
  if (cell.points) {
    const [w, h] = [cell.points.w * millimetresPerPoint, cell.points.h * millimetresPerPoint]
    const read = `${w.toFixed(1)}x${h.toFixed(1)} mm`
    shape.push(read)
    const off = size.paper && Math.max(Math.abs(w - size.paper.w), Math.abs(h - size.paper.h)) > roundingMillimetres
    if (off) faults.push(`the PDF page is ${read}, expected ${String(size.paper.w)}x${String(size.paper.h)} mm`)
  }
  return { ...cell, shape: shape.join(", "), faults }
}

export async function judgePages(cells, sizes, views, browser) {
  const page = await browser.newPage()
  try {
    const judged = []
    for (const [index, row] of cells.entries()) {
      const read = []
      for (const [at, cell] of row.entries()) {
        if (cell.picture === undefined) {
          read.push(cell)
          continue
        }
        const picture = await page.evaluate(async (src) => {
          const image = new Image()
          image.src = src
          await image.decode()
          return { w: image.naturalWidth, h: image.naturalHeight }
        }, dataOf(cell.picture))
        read.push(judgePage(views[index], sizes[at], cell, picture))
      }
      judged.push(read)
    }
    return judged
  } finally {
    await page.close()
  }
}

const sizeName = ({ name, w, h, paper }) =>
  `${name} ${String(w)}x${String(h)}${paper ? `, ${String(paper.w)}x${String(paper.h)} mm` : ""}`

const shapeSaid = (cell) => {
  if (cell.absent) return "not offered"
  if (cell.side) return "no picture"
  if (cell.shape === undefined) return `no picture: ${String(cell.error ?? cell.why).split("\n")[0]}`
  if (cell.faults.length === 0) return cell.shape
  return cell.faults.map((fault) => fault.replace(/^the (picture|PDF page) is /, "")).join("; ")
}

export const shapesTable = (rows, sizes) => [
  `| shape on head | ${sizes.map(sizeName).join(" | ")} |`,
  `| --- |${sizes.map(() => " --- |").join("")}`,
  ...rows.map((row) => `| ${row.title} | ${row.after.map(shapeSaid).join(" | ")} |`),
]
