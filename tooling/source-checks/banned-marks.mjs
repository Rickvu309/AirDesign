import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"

export const shipped = [
  "CHANGELOG.md",
  "apps/api/src",
  "apps/site/public",
  "apps/site/scripts",
  "apps/site/src",
  "apps/web/deck-view.html",
  "apps/web/index.html",
  "apps/web/public",
  "apps/web/src",
  "packages/agent/src",
  "packages/catalog/src",
  "packages/mcp/src",
  "packages/taste/files",
  "packages/taste/src",
]

const notShipped = [
  /\.(?:test|spec)\.[cm]?[jt]sx?$/,
  /(?:^|\/)[a-z-]*fixtures\//,
  /^packages\/taste\/files\/(?:cards|verdicts)\//,
  /^packages\/taste\/src\/saved-decks\//,
  /^(?!packages\/taste\/).*\/testing\//,
]

const read = new Set([".astro", ".css", ".html", ".js", ".json", ".jsx", ".md", ".mjs", ".mts", ".svg", ".ts", ".tsx"])

export const readsMarks = (file) =>
  shipped.some((place) => file === place || file.startsWith(`${place}/`)) &&
  read.has(path.extname(file)) &&
  !notShipped.some((pattern) => pattern.test(file))

const dash =
  "write a comma, a colon, parentheses or a new sentence instead; for a missing value write n/a, and for a range write to"
const dot =
  "write a comma or a colon instead, or put each label on its own line or in its own text layer; code that reads a mark a person typed names it by its escape, such as \\u00b7"

export const marks = [
  { name: "em dash (U+2014)", pattern: /\u2014/gu, instead: dash },
  { name: "horizontal bar (U+2015)", pattern: /\u2015/gu, instead: dash },
  { name: "two-em dash (U+2E3A)", pattern: /\u2e3a/gu, instead: dash },
  { name: "three-em dash (U+2E3B)", pattern: /\u2e3b/gu, instead: dash },
  { name: "small em dash (U+FE58)", pattern: /\ufe58/gu, instead: dash },
  { name: "em dash written as an HTML entity", pattern: /&(?:mdash|[#]8212|[#]x2014);/giu, instead: dash },
  { name: "middle dot (U+00B7)", pattern: /\u00b7/gu, instead: dot },
  { name: "hyphenation point (U+2027)", pattern: /\u2027/gu, instead: dot },
  { name: "bullet operator (U+2219)", pattern: /\u2219/gu, instead: dot },
  { name: "dot operator (U+22C5)", pattern: /\u22c5/gu, instead: dot },
  { name: "middle dot written as an HTML entity", pattern: /&(?:middot|[#]183|[#]xb7);/giu, instead: dot },
  {
    name: "bullet (U+2022) between two labels",
    pattern: /(?<=[\p{L}\p{N})\].,:;!?%][ \u00a0]*)\u2022/gu,
    instead: dot,
  },
  { name: "spaced en dash (U+2013)", pattern: /(?<=[ \u00a0])\u2013(?=[ \u00a0])/gu, instead: dash },
  { name: "spaced figure dash (U+2012)", pattern: /(?<=[ \u00a0])\u2012(?=[ \u00a0])/gu, instead: dash },
  { name: "spaced double hyphen", pattern: /(?<=[ \u00a0])--(?=[ \u00a0])/gu, instead: dash },
]

export const markFaults = (file, source) =>
  source
    .split("\n")
    .flatMap((line, at) =>
      marks.flatMap(({ name, pattern, instead }) =>
        [...line.matchAll(pattern)].map(() => `${file}:${String(at + 1)}: ${name}: ${instead}.`),
      ),
    )

export const scanMarks = (root) =>
  worktreeFiles(root, shipped)
    .filter(readsMarks)
    .flatMap((file) => markFaults(file, fs.readFileSync(path.join(root, file), "utf8")))

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const faults = scanMarks(path.resolve(path.dirname(self), "../.."))
  if (faults.length > 0) {
    for (const fault of faults) console.error(fault)
    console.error(
      `${String(faults.length)} banned marks in what AirDesign ships. The owner bans the em dash, the middle dot and their stand-ins (tooling/source-checks/banned-marks.rule.md).`,
    )
    process.exit(1)
  }
}
