import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { expectAccepts, expectRejects } from "../../harness.js"

const rule = { "airdesign/no-cell-prefix": "error" }
const message = "Classify the key with cellOf from @airdesign/doom"
const file = "packages/doom/src/history/sample.ts"

const offending = {
  "a mark test by prefix": `export const marks = (prop: string) => prop.startsWith("hand.")`,
  "a deck value test by prefix": `export const values = (prop: string) => !prop.startsWith("values.")`,
  "a definition test by prefix": `export const defined = (prop: string) => prop.startsWith("definitions.")`,
  "a theme key test by prefix": `export const themed = (prop: string) => prop.startsWith("theme.")`,
  "a whole and keyed theme test": `export const themed = (prop: string) => prop.startsWith("theme")`,
  "a theme group test": `export const lays = (prop: string) => prop.startsWith("theme.fonts.")`,
  "a prefix kept in a const": `const prefix = "hand."
export const marks = (prop: string) => prop.startsWith(prefix)`,
  "a template prefix": "export const marks = (prop: string) => prop.startsWith(`hand.`)",
  "a slice past the prefix": `export const field = (prop: string) => prop.slice("hand.".length)`,
  "a regex on the family": `export const marks = (prop: string) => /^hand\\./.test(prop)`,
  "a regex over two families": `export const cells = (prop: string) => /^(values|definitions)\\./.test(prop)`,
  "a storm checker filter": `export const kept = (keys: readonly string[]) => keys.filter((key) => !key.startsWith("hand."))`,
  "a sliced prefix compared": `export const marks = (prop: string) => prop.slice(0, 5) === "hand."`,
  "a first segment compared": `export const values = (prop: string) => prop.split(".")[0] === "values"`,
  "a first segment read with at": `export const themed = (prop: string) => "theme" !== prop.split(".").at(0)`,
  "a prefix found by index": `export const defined = (prop: string) => prop.indexOf("definitions.") === 0`,
  "a prefix tested from an offset": `export const marks = (prop: string) => prop.startsWith("hand.", 0)`,
}

const honest = {
  "a hand field inside a mark": `export const texts = (field: string) => field.startsWith("text.")`,
  "a key made from its family": `export const key = (field: string) => \`hand.\${field}\``,
  "a mime type": `export const page = (type: string) => type.startsWith("text/html")`,
  "a word that only starts like a family": `export const handy = (word: string) => word.startsWith("handle")`,
  "a refusal matched in a test expectation": `declare const expect: { stringMatching: (r: RegExp) => unknown }
export const wanted = expect.stringMatching(/^values\.chart/)`,
}

const switchMessage = "End a switch over cell kinds with `default: return unclassified(cell)`"
const cellSwitch = (fallback) => `declare const cell: { kind: "field" | "mark" | "binding" | "value" }
declare const unclassified: (cell: never) => never
export function kept(): boolean {
  switch (cell.kind) {
    case "field":
      return true
    case "mark":
    case "binding":
      return false
${fallback}  }
}`
const kindSwitches = {
  "a switch over cell kinds with a plain default": cellSwitch("    default:\n      return true\n"),
  "a switch over cell kinds with no default": cellSwitch(""),
}
const closedSwitches = {
  "a switch over cell kinds that ends unclassified": cellSwitch(
    "    default:\n      return unclassified(cell as never)\n",
  ),
  "a switch over another union that shares a word": `declare const desc: { kind: string }
export function control(): string {
  switch (desc.kind) {
    case "flag":
    case "mark":
      return "toggle"
    default:
      return "other"
  }
}`,
  "a whole theme write compared exactly": `export const whole = (prop: string) => prop === "theme"`,
  "a field's first segment compared": `export const texts = (field: string) => field.split(".")[0] === "text"`,
}

for (const [name, source] of Object.entries(kindSwitches)) expectRejects(name, file, source, rule, switchMessage)
for (const [name, source] of Object.entries(closedSwitches)) expectAccepts(name, file, source, rule)
for (const [name, source] of Object.entries(offending)) expectRejects(name, file, source, rule, message)
for (const [name, source] of Object.entries(honest)) expectAccepts(name, file, source, rule)
expectAccepts(
  "the classifier may test its own prefixes",
  "packages/doom/src/model/cell-kinds.ts",
  `export const marks = (prop: string) => prop.startsWith("hand.")`,
  rule,
)
expectRejects("a test file is held too", "tests/storm/sample.ts", offending["a mark test by prefix"], rule, message)
expectAccepts(
  "tooling scripts that cannot import Doom stay",
  "tooling/bar/sample.mjs",
  `export const marks = (prop) => prop.startsWith("hand.")`,
  rule,
)

const pluginRoot = path.resolve(import.meta.dirname, "../..")
const oxlint = path.resolve(pluginRoot, "../../node_modules/.bin/oxlint")
const fixed = (relativeName, source) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "airdesign-oxlint-fix-"))
  try {
    const target = path.join(folder, relativeName)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, source)
    const config = path.join(folder, "oxlintrc.json")
    fs.writeFileSync(
      config,
      JSON.stringify({ jsPlugins: [{ name: "airdesign", specifier: path.join(pluginRoot, "index.js") }], rules: rule }),
    )
    try {
      execFileSync(oxlint, ["--config", config, "--fix", target], { encoding: "utf8" })
    } catch {}
    return fs.readFileSync(target, "utf8")
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
}

const fixes = [
  [
    "a file with the Doom namespace classifies through it",
    `import * as doom from "@airdesign/doom"
export const marks = (writes: readonly doom.Write[]) => writes.filter(({ prop }) => !prop.startsWith("hand."))
`,
    `import * as doom from "@airdesign/doom"
export const marks = (writes: readonly doom.Write[]) => writes.filter(({ prop }) => (doom.cellOf(prop)?.kind !== "mark"))
`,
  ],
  [
    "a file with a named Doom import gains cellOf",
    `import { propOf } from "@airdesign/doom"
export const defined = (prop: string) => prop.startsWith("definitions.") && propOf
`,
    `import { propOf, cellOf } from "@airdesign/doom"
export const defined = (prop: string) => (cellOf(prop)?.kind === "definition") && propOf
`,
  ],
  [
    "a file that already imports cellOf only swaps the test",
    `import { cellOf } from "../model/index.js"
export const themed = (prop: string) => cellOf(prop) && String(prop).startsWith("theme.")
`,
    `import { cellOf } from "../model/index.js"
export const themed = (prop: string) => cellOf(prop) && (cellOf(String(prop))?.kind === "theme")
`,
  ],
  [
    "a file with no way to reach cellOf is reported, not changed",
    `export const marks = (prop: string) => prop.startsWith("values.")
`,
    `export const marks = (prop: string) => prop.startsWith("values.")
`,
  ],
  [
    "a bare theme test is reported, not changed, since it also matches the whole theme",
    `import * as doom from "@airdesign/doom"
export const themed = (prop: string) => prop.startsWith("theme") && doom
`,
    `import * as doom from "@airdesign/doom"
export const themed = (prop: string) => prop.startsWith("theme") && doom
`,
  ],
]

for (const [name, before, after] of fixes) {
  const got = fixed("packages/live/src/sample.ts", before)
  if (got !== after) throw new Error(`${name}: fix gave\n${got}\nwanted\n${after}`)
}
