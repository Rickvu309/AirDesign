import fs from "node:fs"

const vague = new Set(["utils", "helpers", "common"])
const glossaryFile = "tooling/oxlint-plugin-airdesign/glossary.json"
export const glossary = JSON.parse(fs.readFileSync(new URL("./glossary.json", import.meta.url), "utf8"))
export const wordExtensions = new Set([".md", ".json", ".sh", ".html", ".svg", ".tla"])

const banned = Object.entries(glossary.words)
  .sort(([left], [right]) => right.split(" ").length - left.split(" ").length)
  .map(([word, use]) => ({
    word,
    use,
    pattern: new RegExp(`(?<![a-z0-9])${word.split(" ").join("[\\s_-]*")}s?(?![a-z0-9])`, "gu"),
  }))

const anyBanned = new RegExp(banned.map((entry) => `(?:${entry.pattern.source})`).join("|"), "u")

const spaced = (text) => text.replace(/([a-z0-9])([A-Z])/gu, "$1 $2").toLowerCase()

export const wordsIn = (source) => {
  const text = spaced(source)
  if (!anyBanned.test(text)) return []
  return banned.filter((entry) => text.search(entry.pattern) !== -1)
}

const bannedIn = (text, entries = banned) => {
  let rest = spaced(text)
  const found = []
  for (const entry of entries) {
    rest = rest.replace(entry.pattern, (match) => {
      found.push(entry)
      return " ".repeat(match.length)
    })
  }
  return found
}

const said = (entry) => `Write "${entry.use}" instead of "${entry.word}".`

export const nameFindings = (relative) => [
  ...relative
    .split("/")
    .filter((part) => vague.has(part.split(".")[0].toLowerCase()))
    .map((part) => `${relative}: Rename ${part} after what it contains.`),
  ...bannedIn(relative).map((entry) => `${relative}: ${said(entry)}`),
]

export const glossaryFindings = (allowed = glossary.allowed) =>
  allowed.flatMap((one) => (one.reason ? [] : [`${glossaryFile}: The allowed line in ${one.file} needs a reason.`]))

export const wordFindings = (relative, source) => {
  if (relative === glossaryFile) return []
  const entries = wordsIn(source)
  if (entries.length === 0) return []
  const allowed = new Set(glossary.allowed.filter((one) => one.file === relative).map((one) => one.text))
  return source
    .split("\n")
    .flatMap((line, index) =>
      allowed.has(line.trim())
        ? []
        : bannedIn(line, entries).map((entry) => `${relative}:${index + 1}: ${said(entry)}`),
    )
}
