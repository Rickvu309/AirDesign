import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { findingsByFile, guideValues, kitValues, todoProblems, typedValues } from "./typed-values.mjs"

const plantedHex = ["#", "16191d"].join("")

const same = (what, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}
const it = (what, run) => {
  try {
    run(what)
  } catch (thrown) {
    process.exitCode = 1
    console.error(`${what}: ${thrown.message}`)
  }
}

const piece = (props, children = []) => ({
  type: "frame",
  name: "Piece",
  props: { box: { x: 0, y: 0, w: "{sizing.dot}", h: "{sizing.dot}" }, ...props },
  children,
})

it("finds a typed gap, stroke and hex colour in a kit piece and passes names", (what) => {
  const found = kitValues(
    piece({
      layout: { mode: "column", gap: 8, padding: { t: "{space.350}", r: 0, b: 0, l: 0 } },
      strokes: [{ kind: "solid", color: plantedHex, opacity: "{opacity.200}" }],
      stroke: { weight: 2, sides: { t: "{stroke.thin}" } },
    }),
    "sample.json",
  )
  same(
    what,
    found.map(({ field, value }) => [field, value]),
    [
      ["layout.gap", 8],
      ["paint.color", plantedHex],
      ["stroke.weight", 2],
    ],
  )
})

it("finds a name set outside its scope in a kit piece and passes names in scope", (what) => {
  const child = {
    type: "shape",
    name: "Label",
    props: { text: { padding: { t: "{inset.card}", b: "{stroke.thin}" } } },
  }
  const found = kitValues(
    piece(
      { layout: { mode: "column", gap: "{radius.card}", padding: { t: "{space.350}" } }, radius: "{radius.card}" },
      [child],
    ),
    "sample.json",
  )
  same(
    what,
    found.map(({ field, value }) => [field, value]),
    [
      ["layout.gap", "radius.card may set radius, not gap"],
      ["text.padding.b", "stroke.thin may set strokeWidth, not padding"],
    ],
  )
})

it("finds a root and fixed child's typed size and an absolute child's position", (what) => {
  const child = {
    type: "shape",
    name: "Dot",
    props: { box: { x: 40, y: 0, w: 20, h: "{sizing.dot}" }, sizing: { w: "fixed", h: "fixed" } },
  }
  const found = kitValues(piece({ box: { x: 0, y: 0, w: "{sizing.dot}", h: 31 } }, [child]), "step.json")
  same(
    what,
    found.map(({ field, value }) => [field, value]),
    [
      ["box.h", 31],
      ["box.w", 20],
      ["box.x", 40],
    ],
  )
})

it("finds pixels typed in guide prose and passes names", (what) => {
  const markdown =
    "Cards take radius 16.\nPlace it at `x: 120, y: 80`.\nA bar is `chart.barMax` at most, never 64 px.\nStack copies 40 apart, at y 990, on a 1920 by 1080 slide."
  same(
    what,
    guideValues(markdown, "kit/SKILL.md").map(({ field }) => field),
    ["radius 16", "x: 120", "y: 80", "64 px", "40 apart", "y 990"],
  )
})

it("reads a repo's kit, guides, definitions and Doom forms together", (what) => {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  const step = { type: "shape", name: "Step", props: { box: { x: 0, y: 0, w: "{parameters.stepWidth}", h: 40 } } }
  write(
    "packages/taste/files/kit/sample.json",
    JSON.stringify({ ...piece({ radius: 4 }, [step]), parameters: { stepWidth: 420 } }),
  )
  write("packages/agent/src/execute/SKILL.md", "Use `x: 120`.\n")
  write("packages/taste/src/parts/sample.ts", "const weights = [0, 1, 2, 3] as const")
  write("packages/taste/src/blocks/sample.ts", "const width = 44")
  write(
    "packages/taste/src/blocks/sampled.ts",
    'import { fraction, items } from "../block-props.js"\nconst props = { share: fraction(0.25), steps: items([], [], { min: 2, max: 8 }) }\nconst gap = 12',
  )
  write(
    "packages/taste/src/blocks/rowed.ts",
    'import { targetRows } from "../target-rows-property.js"\nconst rows = targetRows([["North", 48, 45]])\nconst room = 16',
  )
  write("packages/doom/src/painted-face.ts", "const boldWeight = 700\n")
  same(
    what,
    typedValues(root).map(({ source, value }) => [source, value]),
    [
      ["kit", 4],
      ["kit", "parameters.stepWidth belongs to no category"],
      ["guide", 120],
      ["definition", 3],
      ["definition", 16],
      ["definition", 44],
      ["definition", 12],
      ["doom", "const boldWeight = 700"],
    ],
  )
})

it("finds geometry in block rules and inside a property constructor callback", (what) => {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  const blocks = path.join(root, "packages/taste/src/blocks")
  mkdirSync(blocks, { recursive: true })
  writeFileSync(
    path.join(blocks, "sample.ts"),
    `import { blockRules, counts as itemCounts, items } from "../block-props.js"
import { number } from "../number-property.js"
const box = blockRules({ ...itemCounts({ swatches: 6 }), w: 294 })
const input = number(42, "sample", (value) => value < room(38))
const list = items([], [], { min: 4, max: 9, width: 125 })
`,
  )
  same(
    what,
    typedValues(root).map(({ value }) => value),
    [294, 38, 125],
  )
})

it("allows literal facts only inside the fixed facts module", (what) => {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  const taste = path.join(root, "packages/taste/src")
  const parts = path.join(taste, "parts")
  mkdirSync(parts, { recursive: true })
  writeFileSync(
    path.join(taste, "fixed-facts.ts"),
    `const facts = (values) => values
const loose = 37
const fixedFacts = facts({ precision: 10000 })
`,
  )
  writeFileSync(path.join(parts, "sample.ts"), "const facts = (values) => values; const widths = facts({ w: 294 })")
  same(
    what,
    typedValues(root).map(({ value }) => value),
    [294, 37],
  )
})

it("enforces the todo for new files, excess values and stale allowances", (what) => {
  const files = findingsByFile([
    { where: "extra.ts:3" },
    { where: "extra.ts:9" },
    { where: "new.json" },
    { where: "matching.ts:4" },
  ])
  const todo = { "extra.ts": 1, "fixed.ts": 2, "matching.ts": 1 }
  same(what, todoProblems(files, todo), [
    { file: "extra.ts", message: "2 typed values, 1 allowed", show: true },
    { file: "new.json", message: "1 typed values, 0 allowed", show: true },
    { file: "fixed.ts", message: "reduce the todo from 2 to 0" },
  ])
  same(what, todoProblems(files, { "extra.ts": 2, "new.json": 1, "matching.ts": 1 }, todo), [
    { file: "extra.ts", message: "the todo may not grow from 1 to 2" },
    { file: "new.json", message: "the todo may not grow from 0 to 1" },
  ])
})
