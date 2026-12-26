import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { guideValues, kitValues, reportLines, siteLine, typedValues } from "./typed-values.mjs"
import { same } from "../shared/same.mjs"

const plantedHex = ["#", "16191d"].join("")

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
  same(what, guideValues(markdown, "packages/taste/files/procedures/film-ideas/SKILL.md"), [])
})

it("reads a repo's kit, guides, definitions and Doom forms together", (what) => {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  const step = { type: "shape", name: "Step", props: { box: { x: 0, y: 0, w: "{parameters.stepWidth}", h: 40 } } }
  write(
    "packages/taste/files/procedures/kit/sample.json",
    JSON.stringify({ ...piece({ radius: 4 }, [step]), parameters: { stepWidth: 420 } }),
  )
  write("packages/taste/files/procedures/execute/SKILL.md", "Use `x: 120`.\n")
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
  write("packages/doom/src/model/painted-face.ts", "const boldWeight = 700\n")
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

it("finds geometry in definitions and inside a property constructor callback", (what) => {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  const blocks = path.join(root, "packages/taste/src/blocks")
  mkdirSync(blocks, { recursive: true })
  writeFileSync(
    path.join(blocks, "sample.ts"),
    `import { counts as itemCounts, items } from "../block-props.js"
import { number } from "../number-property.js"
const box = { ...itemCounts({ swatches: 6 }), w: 294 }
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
  execFileSync("git", ["init", "-q"], { cwd: root })
  const taste = path.join(root, "packages/taste/src")
  const parts = path.join(taste, "parts")
  mkdirSync(parts, { recursive: true })
  mkdirSync(path.join(taste, "tree"))
  writeFileSync(
    path.join(taste, "tree/fixed-facts.ts"),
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

function scanDefinitions(files) {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  try {
    for (const [file, text] of Object.entries(files)) {
      const full = path.join(root, "packages/taste/src", file)
      mkdirSync(path.dirname(full), { recursive: true })
      writeFileSync(full, text)
    }
    return typedValues(root).map(({ value }) => value)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

it("allows normalized outlines inside a block's drawing", (what) => {
  const found = scanDefinitions({
    "blocks/probe.ts": `import { drawBlock } from "../tree/block-tree.js"
const glyph = drawBlock({ props: { geometry: { kind: "path", d: "M0 0 L0.23 1" } } })
const outside = drawBlock({ props: { geometry: { kind: "path", d: "M0 0 L23 100" } } })`,
  })
  same(what, found, ["M0 0 L23 100"])
})

it("follows a door to the file that defines a drawing helper", (what) => {
  const found = scanDefinitions({
    "tree/index.ts": 'export { drawBlock } from "./block-tree.js"',
    "blocks/probe.ts": `import { drawBlock } from "../tree/index.js"
const glyph = drawBlock({ props: { geometry: { kind: "path", d: "M0 0 L0.23 1" } } })`,
  })
  same(what, found, [])
})

for (const [field, expression] of [
  ["w", 'Number("24")'],
  ["w", 'parseFloat("24px")'],
  ["w", '"abcdefghijklmnopqrstuvwx".length'],
  ["w", "[t, t, t].length"],
  ["barWidth", "2 ** 2 ** 2 * 2"],
  ["radius", "Math.max(t, t) * t * t * t"],
  ["gap", 'kit.number("{x}") + t + t + t'],
  ["w", '"24"'],
  ["x", "t * t * t * t * t"],
  ["d", '"M0 0 " + "L0.23 1"'],
  ["fontSize", "1e1"],
  ["w", '+("24")'],
  ["w", 'globalThis.Number("24")'],
  ["w", 'new Number("24")'],
  ["w", "Math.max(1, 2) ** Math.max(1, 2)"],
  ["w", '"abcd".repeat(2).length'],
  ["d", '["M0 0", "L0.23 1"].join(" ")'],
  ["d", "`M0 0 L0.23 ${t}`"],
]) {
  it(`finds ${expression} used as ${field}`, (what) => {
    const found = scanDefinitions({ "blocks/probe.ts": `const frame = (t, kit) => ({ ${field}: ${expression} })` })
    same(what, found.length > 0, true)
  })
}

it("finds a hard-coded offset split across additions to a variable", (what) => {
  const found = scanDefinitions({
    "blocks/probe.ts": 'const t = 2; const frame = (kit) => ({ gap: kit.number("{gap.group}") + t + t + t })',
  })
  same(what, found.length > 0, true)
})

it("finds geometry introduced by an imported spread and a scalar helper", (what) => {
  same(
    what,
    scanDefinitions({
      "dimensions.json": '{"w": 32}',
      "helper.ts": 'export const gap = () => Number("24")',
      "blocks/probe.ts": `
import dimensions from "../dimensions.json" with { type: "json" }
import { gap } from "../helper.js"
export const frame = { ...dimensions, gap: gap() }
`,
    }).sort(),
    [32, 'Number("24")'],
  )
})

it("finds design values across JSON, helper modules and data declarations", (what) => {
  same(
    what,
    scanDefinitions({
      "blocks/probe.ts": `
import dimensions from "../dimensions.json" with { type: "json" }
import { box } from "../helper.js"
import { fixedFacts } from "../fixed-facts.js"
export const frame = { ...box(), h: dimensions.measure, radius: fixedFacts.cardCorner, gap: fixedFacts.barGap }
`,
      "dimensions.json": '{"measure": 31}',
      "helper.ts": 'export { box } from "./draw.js"',
      "draw.ts": "export const box = () => ({ w: 240, radius: 7 })",
      "fixed-facts.ts":
        "const facts = (values) => values; export const fixedFacts = facts({ cardCorner: 12, barGap: 18 })",
    }).sort((left, right) => left - right),
    [7, 12, 18, 31, 240],
  )
})

it("scans placement defaults and map outlines outside the definition folders", (what) => {
  same(
    what,
    scanDefinitions({
      "placement-rules.ts":
        "export const rules = { edgeShare: 1 / 13.5, freeMarginShare: 0.04, iconStrokeDivisor: 12 }",
      "map-outlines.ts": "const bleed = 8; export const clip = (x) => x + bleed",
    }).length,
    4,
  )
})

for (const [name, script, value] of [
  ["constant sum in a gap", "const layout = { gap: 1 + 2 }", 3],
  ["parenthesized arithmetic in a width", "const box = { w: (2 + (1 * 2)) }", 4],
  ["constant exponent in a radius", "const props = { radius: 2 ** 2 }", 4],
  ["path coordinates", 'const geometry = { kind: "path", d: "M0 0 L0.23 1" }', "M0 0 L0.23 1"],
  [
    "padding declared as a count",
    'import { counts } from "../block-props.js"; const sizes = counts({ padding: 93 })',
    93,
  ],
  ["hex paint", `const paint = { fill: ${JSON.stringify(plantedHex)} }`, plantedHex],
  [
    "a count used through a local alias",
    'import { counts } from "../block-props.js"; const sizes = counts({ items: 7 }); const width = sizes.items; const box = { w: width }',
    7,
  ],
  [
    "a count scaling a label clearance",
    'import { counts } from "../block-props.js"; const rules = counts({ clearance: 2 }); const overlaps = (w, distance) => distance < rules.clearance * w',
    2,
  ],
  [
    "a count dividing a fixed position",
    'import { counts } from "../block-props.js"; const rules = counts({ divisions: 3 }); const anchors = [1 / rules.divisions, 2 / rules.divisions]',
    3,
  ],
]) {
  it(`finds ${name}`, (what) => same(what, scanDefinitions({ "blocks/probe.ts": script }), [value]))
}

it("finds a width imported through a sibling re-export", (what) => {
  same(
    what,
    scanDefinitions({
      "settings.ts": "export const measure = 93",
      "blocks/constants.ts": 'export { measure as width } from "../settings.js"',
      "blocks/probe.ts": 'import { width as measure } from "./constants.js"; const box = { w: measure }',
    }),
    [93],
  )
})

it("allows sample plot data, cardinality and structural arithmetic", (what) => {
  same(
    what,
    scanDefinitions({
      "blocks/probe.ts": `
import { counts, spots } from "../block-props.js"
const rules = counts({ items: 7 })
const data = spots([{ x: 12, y: 34 }], [])
const plot = (points) => points.map(({ x, y }) => ({ x, y }))
const visible = Array.from({ length: rules.items }, (_, at) => ({ x: at / rules.items, y: 1 / 2 }))
`,
    }),
    [],
  )
})

it("finds a count nested inside a width calculation", (what) => {
  same(
    what,
    scanDefinitions({
      "blocks/probe.ts": `
import { counts } from "../block-props.js"
const { items: step } = counts({ items: 7 })
const frame = (width) => ({ w: width + step * 2 })
`,
    }),
    [7],
  )
})

it("allows a sample alias until the same number is used as geometry", (what) => {
  same(
    what,
    scanDefinitions({
      "blocks/probe.ts": `
import { number, spots } from "../block-props.js"
const sample = { x: 12, y: -34 }
const data = spots([sample], [])
const size = number(sample.x)
const box = { w: sample.x }
`,
    }),
    [12],
  )
})

it("resolves the nearest constant through a namespace import and object destructuring", (what) => {
  same(
    what,
    scanDefinitions({
      "settings.ts": "export const preset = { headline: 2 ** 2 }",
      "blocks/probe.ts": `
import * as settings from "../settings.js"
const size = 0
const part = () => {
  const { headline: size } = settings.preset
  return { fontSize: size }
}
`,
    }),
    [4],
  )
})

it("reads a block folder's drawing and leaves its test, measure and fixture alone", (what) => {
  const typed = "const box = { w: 294 }\n"
  same(
    what,
    scanDefinitions({
      "blocks/state/sample/block.ts": typed,
      "blocks/state/sample/steps.ts": "const box = { w: 125 }\n",
      "blocks/state/sample/block.test.ts": typed,
      "blocks/state/sample/testing/measure.ts": typed,
      "blocks/state/sample/testing/fixture.ts": typed,
    }).toSorted(),
    [125, 294],
  )
})

it("reads the shape library a block draws from as drawing data, not design values", (what) => {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  write(
    "packages/taste/src/shapes.ts",
    'import { shapes as leafy } from "./families/leafy/index.js"\nexport const all = leafy',
  )
  write("packages/taste/src/families/leafy/index.ts", "export const shapes = { tip: { size: 44 } }")
  write("packages/taste/src/families/rooms/index.ts", "export const wall = { width: 30 }")
  write(
    "packages/taste/src/blocks/scene.ts",
    'import { shapes } from "../families/leafy/index.js"\nimport { wall } from "../families/rooms/index.js"\nconst width = 12\nexport const drawn = [shapes, wall, width]',
  )
  same(
    what,
    typedValues(root).map(({ value }) => value),
    [12, 30],
  )
})

function reportFixture(files) {
  const root = mkdtempSync(path.join(tmpdir(), "typed-values-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  try {
    mkdirSync(path.join(root, "packages/taste/src"), { recursive: true })
    for (const [file, text] of Object.entries(files)) {
      const full = path.join(root, file)
      mkdirSync(path.dirname(full), { recursive: true })
      writeFileSync(full, text)
    }
    return reportLines(typedValues(root))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

it("prints why a bare number is flagged and how to re-run the check", (what) => {
  const lines = reportFixture({
    "packages/taste/src/blocks/probe.ts": "export const faces = [[2, 7, 6]]\n",
  })
  same(
    what,
    lines.find((line) => line.includes(" 7: ")),
    "definition packages/taste/src/blocks/probe.ts:1 7: A bare number in a definition; name it as a kit variable.",
  )
  same(
    what,
    lines.at(-1),
    "Re-run only this check with node tooling/source-checks/typed-values.mjs. The rule is tooling/source-checks/typed-values.rule.md.",
  )
})

it("prints a different reason for a kit number, a guide size, a count and a hidden expression", (what) => {
  const kit = reportLines(
    kitValues(piece({ layout: { mode: "column", gap: 8, padding: { t: "{space.350}" } } }), "sample.json"),
  )
  same(what, kit[0], "kit sample.json 8: A bare number on layout.gap; name it as a kit variable.")
  const guide = reportLines(guideValues("A bar is never 64 px.\n", "kit/SKILL.md"))
  same(what, guide[0], 'guide kit/SKILL.md:1 64: A size written in a guide ("64 px"); name it as a kit variable.')
  const counted = reportFixture({
    "packages/taste/src/blocks/probe.ts":
      'import { counts } from "../block-props.js"\nconst sizes = counts({ items: 7 })\nconst width = sizes.items\nconst box = { w: width }\n',
  })
  same(
    what,
    counted.find((line) => line.includes(" 7: ")),
    "definition packages/taste/src/blocks/probe.ts:2 7: A count used as a design value; name it as a kit variable.",
  )
  const hidden = reportFixture({
    "packages/taste/src/blocks/probe.ts": 'const frame = (t, kit) => ({ w: Number("24") })\n',
  })
  same(
    what,
    hidden[0],
    'definition packages/taste/src/blocks/probe.ts:1 Number("24"): An expression hides a design value; name it as a kit variable.',
  )
})

it("says which variable a kit name may set", (what) => {
  const child = {
    type: "shape",
    name: "Label",
    props: { text: { padding: { t: "{inset.card}", b: "{stroke.thin}" } } },
  }
  const lines = reportLines(
    kitValues(piece({ layout: { mode: "column", gap: "{radius.card}" } }, [child]), "sample.json"),
  )
  same(
    what,
    lines.find((line) => line.startsWith("kit sample.json layout.gap:")),
    "kit sample.json layout.gap: radius.card may set radius, not gap. Use a kit variable for gap.",
  )
})

it("names the doom form it found", (what) => {
  const lines = reportFixture({
    "packages/doom/src/model/painted-face.ts": "const boldWeight = 700\n",
  })
  same(
    what,
    lines[0],
    "doom packages/doom/src/model/painted-face.ts:1 const boldWeight = 700: A typed painted weight; name it as a kit variable.",
  )
})

it("names a reused fact, a path and a colour apart from a bare number", (what) => {
  const lines = reportFixture({
    "packages/taste/src/tree/fixed-facts.ts":
      "const facts = (values) => values\nexport const fixedFacts = facts({ cardCorner: 12 })\n",
    "packages/taste/src/blocks/probe.ts": `import { fixedFacts } from "../tree/fixed-facts.js"\nconst frame = { radius: fixedFacts.cardCorner, d: "M0 0 L23 100", fill: ${JSON.stringify(plantedHex)} }\n`,
  })
  same(
    what,
    lines.find((line) => line.includes(" 12: ")),
    "definition packages/taste/src/tree/fixed-facts.ts:2 12: A fixed fact used as radius; name it as a kit variable.",
  )
  same(
    what,
    lines.find((line) => line.includes("M0 0")),
    "definition packages/taste/src/blocks/probe.ts:2 M0 0 L23 100: A path with bare coordinates; name them as kit variables.",
  )
  same(
    what,
    lines.find((line) => line.includes(plantedHex)),
    `definition packages/taste/src/blocks/probe.ts:2 ${plantedHex}: A bare colour on fill; name it as a kit variable.`,
  )
  same(
    what,
    lines.some((line) => line.includes("with no name")),
    false,
  )
})

it("prints a finding whose value does not stringify", (what) => {
  same(
    what,
    siteLine({ source: "definition", where: "file.ts:1", field: "w", value: undefined, kind: "number" }),
    "definition file.ts:1 undefined: A bare number on w; name it as a kit variable.",
  )
})

it("stays quiet about the re-run when nothing is flagged", (what) => {
  same(what, reportFixture({ "packages/taste/src/blocks/probe.ts": "export const faces = [[0, 1, 2]]\n" }), [
    "typed values: 0 (kit 0, guide 0, definition 0, doom 0)",
  ])
})
