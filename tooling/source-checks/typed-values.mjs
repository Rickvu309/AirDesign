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
    if ((typeof value === "number" && value !== 0) || (typeof value === "string" && hexColor.test(value)))
      found.push({ source: "kit", where, field, value })
  }
  const misused = (value, field) => {
    if (Array.isArray(value)) for (const each of value) misused(each, field)
    else if (typeof value === "object" && value !== null)
      for (const [key, each] of Object.entries(value)) misused(each, [...field, key])
    else {
      const name = typeof value === "string" ? alias.exec(value)?.[1] : undefined
      const problem = name === undefined ? undefined : bindingProblem(name, field)
      if (problem !== undefined) found.push({ source: "kit", where, field: field.join("."), value: problem })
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

export function guideValues(markdown, where) {
  const found = []
  markdown.split("\n").forEach((line, index) => {
    for (const match of line.matchAll(prosePixels)) {
      const value = Number(match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6])
      if (value !== 0) found.push({ source: "guide", where: `${where}:${index + 1}`, field: match[0], value })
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
        form.test(line) ? [{ source: "doom", where: `${file}:${index + 1}`, field, value: line.trim() }] : [],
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
  const found = typedValues(root)
  for (const each of found) console.error(`${each.source} ${each.where} ${each.field} ${JSON.stringify(each.value)}`)
  const count = (source) => found.filter((each) => each.source === source).length
  console.log(
    `typed values: ${found.length} (kit ${count("kit")}, guide ${count("guide")}, definition ${count("definition")}, doom ${count("doom")})`,
  )
  if (found.length > 0) {
    console.log("Read design values by name.")
    process.exitCode = 1
  }
}
