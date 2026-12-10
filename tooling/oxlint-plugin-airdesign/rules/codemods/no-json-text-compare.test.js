import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { expectAccepts, expectRejects } from "../../harness.js"

const rule = { "airdesign/no-json-text-compare": "error" }
const message = "Compare the values with sameValue from @airdesign/doom"
const file = "packages/live/src/sample.ts"

const offending = {
  "two texts compared with ===": `export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)`,
  "two texts compared with !=": `export const moved = (a: unknown, b: unknown) => JSON.stringify(a) != JSON.stringify(b)`,
  "an aliased stringify": `const text = JSON.stringify
export const same = (a: unknown, b: unknown) => text(a) === text(b)`,
  "a destructured stringify": `const { stringify: text } = JSON
export const same = (a: unknown, b: unknown) => text(a) !== text(b)`,
  "a text kept in a variable and compared inside some": `export function mixed(values: readonly unknown[]) {
  const key = JSON.stringify(values[0])
  return values.some((value) => JSON.stringify(value) !== key)
}`,
  "a helper that returns text, compared with a stored text": `function subtree(value: unknown): string {
  return JSON.stringify([value])
}
export function differs(back: unknown, before: unknown) {
  const was = subtree(before)
  return subtree(back) !== was
}`,
  "an arrow helper that returns text": `const painted = (value: unknown) => JSON.stringify({ value })
export const changed = (a: unknown, b: unknown) => painted(a) !== painted(b)`,
  "template strings of text":
    "export const same = (a: unknown, b: unknown) => `${JSON.stringify(a)}` === `${JSON.stringify(b)}`",
  "a cast text": `export const same = (a: unknown, b: unknown) => (JSON.stringify(a) as string) === JSON.stringify(b)!`,
  "text compared with a literal": `export const empty = (a: readonly unknown[]) => JSON.stringify(a) === "[]"`,
  "a computed member stringify": `export const same = (a: unknown, b: unknown) => JSON["stringify"](a) === JSON["stringify"](b)`,
}

const honest = {
  "a key for a Map": `const seen = new Map<string, number>()
export const count = (value: unknown) => seen.set(JSON.stringify(value), (seen.get(JSON.stringify(value)) ?? 0) + 1)`,
  "a key for a Set": `export const unique = (values: readonly unknown[]) => new Set(values.map((value) => JSON.stringify(value))).size`,
  "a hash input": `declare const hash: (text: string) => string
export const sealed = (order: unknown, digest: string) => digest !== hash(JSON.stringify(order))`,
  "a log line": `export const say = (value: unknown) => console.log(\`got \${JSON.stringify(value)}\`)`,
  "a request body": `export const send = (value: unknown) => fetch("/x", { method: "POST", body: JSON.stringify(value) })`,
  "a size count": `export const big = (value: unknown) => JSON.stringify(value).length > 1000`,
  "a text searched for a word": `export const named = (value: unknown) => JSON.stringify(value).includes("peer-strip")`,
  "a stored fingerprint compared with one fresh text": `export const kept = (draft: unknown, pushed: string) => JSON.stringify(draft) === pushed`,
  "a local JSON that shadows the global": `const JSON = { stringify: (value: unknown) => String(value) }
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)`,
  "a parsed copy": `export const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T`,
}

for (const [name, source] of Object.entries(offending)) expectRejects(name, file, source, rule, message)
for (const [name, source] of Object.entries(honest)) expectAccepts(name, file, source, rule)
expectAccepts(
  "tooling scripts that cannot import Doom stay",
  "tooling/bar/sample.mjs",
  `export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)`,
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
    "a file with a named Doom import gains sameValue",
    `import { propOf } from "@airdesign/doom"
export const moved = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b) && propOf
`,
    `import { propOf, sameValue } from "@airdesign/doom"
export const moved = (a: unknown, b: unknown) => !sameValue(a, b) && propOf
`,
  ],
  [
    "a file with the Doom namespace calls it through the namespace",
    `import * as doom from "@airdesign/doom"
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
`,
    `import * as doom from "@airdesign/doom"
export const same = (a: unknown, b: unknown) => doom.sameValue(a, b)
`,
  ],
  [
    "a file that already imports sameValue only swaps the comparison",
    `import { sameValue } from "../model/index.js"
export const same = (a: unknown, b: unknown) => sameValue(a, a) && JSON.stringify(a) === JSON.stringify(b)
`,
    `import { sameValue } from "../model/index.js"
export const same = (a: unknown, b: unknown) => sameValue(a, a) && sameValue(a, b)
`,
  ],
  [
    "a file with no way to reach sameValue is reported, not changed",
    `export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
`,
    `export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
`,
  ],
  [
    "a text kept in a variable is reported, not changed",
    `import * as doom from "@airdesign/doom"
export const mixed = (values: readonly unknown[]) => {
  const key = JSON.stringify(values[0])
  return values.some((value) => JSON.stringify(value) !== key) && doom
}
`,
    `import * as doom from "@airdesign/doom"
export const mixed = (values: readonly unknown[]) => {
  const key = JSON.stringify(values[0])
  return values.some((value) => JSON.stringify(value) !== key) && doom
}
`,
  ],
  [
    "stringify with a replacer is reported, not changed",
    `import * as doom from "@airdesign/doom"
export const same = (a: unknown, b: unknown) => JSON.stringify(a, ["x"]) === JSON.stringify(b, ["x"]) && doom
`,
    `import * as doom from "@airdesign/doom"
export const same = (a: unknown, b: unknown) => JSON.stringify(a, ["x"]) === JSON.stringify(b, ["x"]) && doom
`,
  ],
  [
    "a type-only Doom import is not used for the fix",
    `import type { Doom } from "@airdesign/doom"
export const same = (a: Doom, b: Doom) => JSON.stringify(a) === JSON.stringify(b)
`,
    `import type { Doom } from "@airdesign/doom"
export const same = (a: Doom, b: Doom) => JSON.stringify(a) === JSON.stringify(b)
`,
  ],
]

const wrong = fixes.flatMap(([name, source, expected]) => {
  const actual = fixed("packages/live/src/sample.ts", source)
  return actual === expected ? [] : [`${name}\nexpected\n${expected}\nactual\n${actual}`]
})
if (wrong.length > 0) throw new Error(wrong.join("\n\n"))
