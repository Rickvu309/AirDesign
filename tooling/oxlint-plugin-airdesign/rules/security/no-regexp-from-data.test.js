import { expectAccepts, expectRejects } from "../../harness.js"

const rule = { "airdesign/no-regexp-from-data": "error" }
const message = "Build a RegExp only from literals and module constants"
const file = "packages/taste/src/reader.ts"

expectRejects(
  "B3: a pattern built from deck text in older-drawing.ts fails",
  file,
  'export const drawn = (said: string) => new RegExp(`^${said}$`, "u")\n',
  rule,
  message,
)
expectRejects("a parameter fails", file, "export const f = (name: string) => RegExp(name)\n", rule, message)
expectRejects(
  "escaped data still fails",
  file,
  'const escaped = (text: string) => text\nexport const f = (labels: string[]) => new RegExp(labels.map(escaped).join("|"), "g")\n',
  rule,
  message,
)
expectRejects(
  "a loop over a constant list inside a function fails",
  file,
  'const kinds = ["Model", "Tool"]\nexport const f = () => kinds.map((kind) => new RegExp(`^${kind}$`))\n',
  rule,
  message,
)
expectRejects("a module let fails", file, 'let said = "a"\nexport const f = () => new RegExp(said)\n', rule, message)
expectRejects(
  "flags from data fail",
  file,
  'export const f = (flags: string) => new RegExp("a", flags)\n',
  rule,
  message,
)
expectRejects("a spread fails", file, "export const f = (parts: [string]) => new RegExp(...parts)\n", rule, message)
expectRejects(
  "globalThis.RegExp fails",
  file,
  "export const f = (name: string) => new globalThis.RegExp(name)\n",
  rule,
  message,
)
expectRejects(
  "a callback handed to something else at module level fails, since it may run later on request data",
  file,
  "const on = (handle: (said: string) => RegExp) => handle\nexport const read = on((said) => new RegExp(said))\n",
  rule,
  message,
)
expectRejects(
  "a local constant inside a function fails",
  file,
  "export const f = (said: string) => { const shape = said.trim(); return new RegExp(shape) }\n",
  rule,
  message,
)
expectRejects(
  "an alias of RegExp fails",
  file,
  "const Pattern = RegExp\nexport const f = (name: string) => new Pattern(name)\n",
  rule,
  message,
)
expectRejects(
  "a field of this fails, since it holds what a caller passed",
  file,
  "export class Label {\n  constructor(readonly said: string) {}\n  get pattern() {\n    return new RegExp(this.said)\n  }\n}\n",
  rule,
  message,
)

expectAccepts("a literal passes", file, 'export const a = new RegExp("\\\\s+", "u")\n', rule)
expectAccepts(
  "module constants and String.raw pass",
  file,
  'const lead = String.raw`\\s*`\nconst words = ["a", "b"].join("|")\nexport const f = () => new RegExp(`${lead}(?:${words})`, "u")\n',
  rule,
)
expectAccepts(
  "an imported constant passes",
  file,
  'import { colorVars } from "./vars.js"\nexport const tinted = new RegExp(`^(${colorVars.join("|")})$`)\n',
  rule,
)
expectAccepts(
  "a callback over a module array at load time passes",
  file,
  'export const scripts = ["Thai", "Lao"].map((script) => ({ pattern: new RegExp(`\\\\p{Script=${script}}`, "u") }))\n',
  rule,
)
expectAccepts(
  "a module constant helper call passes",
  file,
  'const alternation = (words: Iterable<string>) => [...words].join("|")\nconst qualifiers = { about: "~" }\nexport const figure = new RegExp(`(?:${alternation(Object.keys(qualifiers))})`, "giu")\n',
  rule,
)
expectAccepts(
  "a test file passes",
  "packages/taste/src/reader.test.ts",
  "export const f = (name: string) => new RegExp(name)\n",
  rule,
)
expectAccepts("a regex literal passes", file, "export const f = (text: string) => /a+/u.test(text)\n", rule)
