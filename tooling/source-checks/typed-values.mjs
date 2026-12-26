import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"
import { definitionValues } from "./typed-definition-values.mjs"

await import("../../apps/api/src/source-hooks.ts")
const { bindingProblem } = await import("../../packages/taste/src/pieces.ts")

const kitDir = "packages/taste/files/procedures/kit"
const definitionDirs = ["packages/taste/src/parts", "packages/taste/src/blocks"]
const testSide = /\.test\.ts$|\/testing\//
const hexColor = /^#[0-9a-f]{3,8}$/i
const alias = /^\{([^{}]+)\}$/
const prosePixels = /(?<![\w.])(?:([xywh]):\s*(\d+)|(\d+) px|y (\d{3,4})|(\d+) apart|radius (\d+))\b/g

export function kitValues(piece, where) {
  const found = []
  const typed = (holder, key, field) => {
    const value = holder?.[key]
    if (typeof value === "number" && value !== 0) found.push({ source: "kit", where, field, value, kind: "number" })
    else if (typeof value === "string" && hexColor.test(value))
      found.push({ source: "kit", where, field, value, kind: "colour" })
  }
  const misused = (value, field) => {
    if (Array.isArray(value)) for (const each of value) misused(each, field)
    else if (typeof value === "object" && value !== null)
      for (const [key, each] of Object.entries(value)) misused(each, [...field, key])
    else {
      const name = typeof value === "string" ? alias.exec(value)?.[1] : undefined
      const problem = name === undefined ? undefined : bindingProblem(name, field)
      if (problem !== undefined)
        found.push({ source: "kit", where, field: field.join("."), value: problem, kind: "binding" })
    }
  }
  const walk = (node, inFlow) => {
    const props = node.props ?? {}
    misused(props, [])
    typed(props.layout, "gap", "layout.gap")
    for (const side of Object.keys(props.layout?.padding ?? {})) typed(props.layout.padding, side, "layout.padding")
    for (const side of Object.keys(props.text?.padding ?? {})) typed(props.text.padding, side, "text.padding")
    for (const para of props.text?.paras ?? []) typed(para, "spaceAfter", "para.spaceAfter")
    for (const span of props.text?.spans ?? []) {
      typed(span, "size", "span.size")
      typed(span, "color", "span.color")
    }
    typed(props, "radius", "radius")
    typed(props, "opacity", "opacity")
    for (const paint of [...(props.fills ?? []), ...(props.strokes ?? [])]) {
      typed(paint, "opacity", "paint.opacity")
      typed(paint, "color", "paint.color")
    }
    typed(props.stroke, "weight", "stroke.weight")
    for (const side of Object.keys(props.stroke?.sides ?? {})) typed(props.stroke.sides, side, "stroke.side")
    if (props.box !== undefined) {
      if (node === piece || props.sizing?.w === "fixed") typed(props.box, "w", "box.w")
      if (node === piece || props.sizing?.h === "fixed") typed(props.box, "h", "box.h")
      if (!inFlow) {
        typed(props.box, "x", "box.x")
        typed(props.box, "y", "box.y")
      }
    }
    const flows = props.layout?.mode !== undefined && props.layout.mode !== "none"
    for (const child of node.children ?? []) walk(child, flows)
  }
  walk(piece, false)
  return found
}

const filmGuide = /\/(?:new-film|film(?:-[a-z]+)?)\/SKILL\.md$/

export function guideValues(markdown, where) {
  if (filmGuide.test(where)) return []
  const found = []
  markdown.split("\n").forEach((line, index) => {
    for (const match of line.matchAll(prosePixels)) {
      const value = Number(match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6])
      if (value !== 0)
        found.push({ source: "guide", where: `${where}:${index + 1}`, field: match[0], value, kind: "guide" })
    }
  })
  return found
}

export const doomForms = [
  {
    file: "packages/doom/src/intents/intent-place.ts",
    form: /\b(?:gap|pad|margin)Share\b/,
    field: "a share of the slide width for a gap, pad or margin",
  },
  {
    file: "packages/doom/src/intents/intent-place.ts",
    form: /padFor\([^)]*\)\s*\/\s*2/,
    field: "the card corner as half the pad",
  },
  {
    file: "packages/taste/src/templates/slide-placeholders.ts",
    form: /\b(?:gap|margin)Share\b/,
    field: "a share of the slide width for a gap or margin",
  },
  {
    file: "packages/doom/src/intents/intent-add.ts",
    form: /Math\.max\(\s*\d[^\n]*iconStrokeDivisor/,
    field: "a typed floor for the icon stroke",
  },
  { file: "packages/doom/src/layout/resolve-paint.ts", form: /Opacity\s*=\s*0?\.\d/, field: "a typed shadow opacity" },
  { file: "packages/doom/src/model/painted-face.ts", form: /Weight\s*=\s*\d{3}\b/, field: "a typed painted weight" },
]

export function doomValues(root) {
  return doomForms.flatMap(({ file, form, field }) => {
    const full = path.join(root, file)
    if (!existsSync(full)) return []
    return readFileSync(full, "utf8")
      .split("\n")
      .flatMap((line, index) =>
        form.test(line)
          ? [{ source: "doom", where: `${file}:${index + 1}`, field, value: line.trim(), kind: "doom" }]
          : [],
      )
  })
}

const read = (root, file) => readFileSync(path.join(root, file), "utf8")

export function typedValues(root) {
  const files = worktreeFiles(root, [
    ":(glob)packages/taste/files/**/SKILL.md",
    ":(glob)packages/taste/files/procedures/choose-style/styles/**/*.md",
    `:(glob)${kitDir}/*.json`,
    ...definitionDirs.map((dir) => `:(glob)${dir}/**/*.ts`),
  ])
  const kit = files
    .filter((file) => file.startsWith(`${kitDir}/`) && file.endsWith(".json"))
    .flatMap((file) => kitValues(JSON.parse(read(root, file)), file))
  const guides = files.filter((file) => file.endsWith(".md")).flatMap((file) => guideValues(read(root, file), file))
  const definitions = definitionValues(
    root,
    definitionDirs.flatMap((dir) => files.filter((file) => file.startsWith(`${dir}/`) && !testSide.test(file))),
  )
  return [...kit, ...guides, ...definitions, ...doomValues(root)]
}

const nameAsKit = "name it as a kit variable"

const bindingReason = (problem) => {
  if (problem.endsWith("belongs to no category")) return `${problem}. Name a kit variable in a known category.`
  if (problem.includes("takes no variable")) return `${problem}. Remove the name.`
  const scope = /not ([^.]+)$/.exec(problem)?.[1]
  return scope === undefined
    ? `${problem}. Use a kit variable this field accepts.`
    : `${problem}. Use a kit variable for ${scope}.`
}

export const reasonFor = (site) => {
  const key = site.field
  switch (site.kind) {
    case "number":
      return `A bare number on ${key}; ${nameAsKit}.`
    case "colour":
      return `A bare colour on ${key}; ${nameAsKit}.`
    case "fact":
      return `A fixed fact used as ${key}; ${nameAsKit}.`
    case "path":
      return "A path with bare coordinates; name them as kit variables."
    case "number-text":
      return `A number written as text on ${key}; ${nameAsKit}.`
    case "path-template":
      return "A path built from bare coordinates; name them as kit variables."
    case "expression":
      return `An expression hides a design value; ${nameAsKit}.`
    case "count":
      return `A count used as a design value; ${nameAsKit}.`
    case "arithmetic":
      return "Arithmetic of bare numbers; name the result as a kit variable."
    case "position":
      return "A count used to place something; name the position as a kit variable."
    case "size":
      return "A count used to size something; name the size as a kit variable."
    case "literal":
      return `A bare number in a definition; ${nameAsKit}.`
    case "parse":
      return `This file did not parse (${site.value}); fix the syntax error.`
    case "guide":
      return `A size written in a guide (${JSON.stringify(key)}); ${nameAsKit}.`
    case "doom":
      return `${key.charAt(0).toUpperCase()}${key.slice(1)}; ${nameAsKit}.`
    case "binding":
      return bindingReason(site.value)
    default:
      return `A design value with no name; ${nameAsKit}.`
  }
}

const shownValue = (value) => {
  const text = typeof value === "string" ? value : JSON.stringify(value)
  return (text ?? "undefined").replaceAll("\n", " ")
}

export const siteLine = (site) => {
  const why = reasonFor(site)
  if (site.kind === "parse") return `${site.source} ${site.where}: ${why}`
  if (site.kind === "binding") return `${site.source} ${site.where} ${site.field}: ${why}`
  return `${site.source} ${site.where} ${shownValue(site.value)}: ${why}`
}

export const summaryLine = (found) => {
  const count = (source) => found.filter((each) => each.source === source).length
  return `typed values: ${found.length} (kit ${count("kit")}, guide ${count("guide")}, definition ${count("definition")}, doom ${count("doom")})`
}

export const recheckLine =
  "Re-run only this check with node tooling/source-checks/typed-values.mjs. The rule is tooling/source-checks/typed-values.rule.md."

export const reportLines = (found) => {
  const lines = found.map(siteLine)
  lines.push(summaryLine(found))
  if (found.length > 0) lines.push(recheckLine)
  return lines
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
  const found = typedValues(root)
  const lines = reportLines(found)
  if (found.length > 0) {
    for (const line of lines) console.error(line)
    process.exitCode = 1
  } else console.log(lines[0])
}
