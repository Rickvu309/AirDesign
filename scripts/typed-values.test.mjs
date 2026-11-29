import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { guideValues, kitValues, recipeValues, typedValues } from "./typed-values.mjs"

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
  props: { box: { x: 0, y: 0, w: 480, h: 200 }, ...props },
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

it("finds a fixed child's typed size and an absolute child's position, but not the piece's own box", (what) => {
  const child = {
    type: "shape",
    name: "Dot",
    props: { box: { x: 40, y: 0, w: 20, h: "{sizing.dot}" }, sizing: { w: "fixed", h: "fixed" } },
  }
  const found = kitValues(piece({}, [child]), "step.json")
  same(
    what,
    found.map(({ field, value }) => [field, value]),
    [
      ["box.w", 20],
      ["box.x", 40],
    ],
  )
})

it("lets a recipe's input carry data and its block carry geometry, and finds a number typed after variables()", (what) => {
  const script = [
    'const rows = [["France", 268]]',
    "const v = variables({})",
    "const block = { boxWidth: 240 }",
    'const half = v["layout.region.body.w"] / 2 - 1',
    'const gap = 24 + v["space.100"]',
    "const step = 10 ** Math.floor(Math.log10(gap))",
    "const shown = step.toFixed(4) + gap.toPrecision(6) + 3 ** 2",
  ].join("\n")
  same(
    what,
    recipeValues(script, "charts/bar").map(({ where, value }) => [where, value]),
    [
      ["charts/bar:5", 24],
      ["charts/bar:7", 3],
    ],
  )
})

it("counts every number in a recipe that never reads its variables", (what) => {
  same(
    what,
    recipeValues("const box = { x: 120, y: 0 }", "charts/bar").map(({ value }) => value),
    [120],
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

it("reads a repo's kit, recipes, guides and Doom forms together", (what) => {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  write(
    "packages/taste/files/kit/sample.json",
    JSON.stringify({ ...piece({ radius: 4 }), parameters: { stepWidth: 420 } }),
  )
  write(
    "packages/taste/files/diagrams/sample/SKILL.md",
    "Bars at `chart.barMax`.\n\n```js\nconst v = variables({})\nconst w = 64\n```\n",
  )
  write("packages/agent/src/execute/SKILL.md", "Use `x: 120`.\n")
  write("packages/taste/src/parts/sample.ts", "const weights = [0, 1, 2, 3] as const")
  write("packages/taste/src/blocks/sample.ts", "const width = 44")
  write(
    "packages/taste/src/blocks/sampled.ts",
    'import { fraction, items } from "../block-props.js"\nconst props = { share: fraction(0.25), steps: items([], [], { min: 2, max: 8 }) }\nconst gap = 12',
  )
  write("packages/doom/src/painted-face.ts", "const boldWeight = 700\n")
  same(
    what,
    typedValues(root).map(({ source, value }) => [source, value]),
    [
      ["kit", 4],
      ["recipe", 64],
      ["guide", 120],
      ["definition", 3],
      ["definition", 44],
      ["definition", 12],
      ["doom", "const boldWeight = 700"],
    ],
  )
})
