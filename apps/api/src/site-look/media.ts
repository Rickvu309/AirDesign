const screen = { width: 1440, height: 900 }
const never =
  /prefers-color-scheme\s*:\s*dark|prefers-contrast\s*:|forced-colors\s*:\s*active|hover\s*:\s*none|prefers-reduced-motion\s*:\s*reduce|orientation\s*:\s*portrait|pointer\s*:\s*coarse/
const amount = String.raw`([\d.]+)(px|r?em)`
const plain = new RegExp(String.raw`^\s*(?:(min|max)-)?(width|height)\s*:\s*${amount}\s*$`)
const after = new RegExp(String.raw`(width|height)\s*([<>])=?\s*${amount}`)
const before = new RegExp(String.raw`^\s*${amount}\s*([<>])=?\s*(width|height)`)

const pixels = (value = "", unit = "") => Number(value) * (unit === "px" ? 1 : 16)
const sideOf = (axis = "") => (axis === "width" ? screen.width : screen.height)

function featureFits(feature: string): boolean {
  if (never.test(feature)) return false
  const [, side, axis, value, unit] = plain.exec(feature) ?? []
  if (axis !== undefined) {
    const [now, asked] = [sideOf(axis), pixels(value, unit)]
    return side === undefined ? now === asked : side === "min" ? now >= asked : now <= asked
  }
  const [last, first] = [after.exec(feature), before.exec(feature)]
  const isUnder = last === null || (last[2] === "<") === sideOf(last[1]) <= pixels(last[3], last[4])
  return isUnder && (first === null || (first[3] === "<") === pixels(first[1], first[2]) <= sideOf(first[4]))
}

function apartAt(text: string, word: string): readonly string[] {
  const parts: string[] = []
  let [depth, start] = [0, 0]
  for (let at = 0; at < text.length; at += 1) {
    if (text[at] === "(") depth += 1
    if (text[at] === ")") depth -= 1
    if (depth !== 0 || !text.startsWith(word, at)) continue
    parts.push(text.slice(start, at))
    start = at + word.length
    at = start - 1
  }
  return [...parts, text.slice(start)]
}

function queryFits(query: string, depth: number): boolean {
  const asked = query.trim()
  if (depth > 6 || asked.length > 1_000) return false
  if (/^not\b/.test(asked)) return !queryFits(asked.slice(3), depth + 1)
  const either = apartAt(asked, " or ")
  if (either.length > 1) return either.some((part) => queryFits(part, depth + 1))
  const every = apartAt(asked, " and ")
  if (every.length > 1) return every.every((part) => queryFits(part, depth + 1))
  if (!asked.startsWith("(")) return /^(?:only\s+)?(?:all|screen)?$/.test(asked)
  const inside = asked.slice(1, asked.endsWith(")") ? -1 : undefined)
  return /^\s*(?:not\b|\()/.test(inside) ? queryFits(inside, depth + 1) : featureFits(inside)
}

export const mediaFits = (media: string): boolean =>
  media.trim() === "" || apartAt(media.toLowerCase().replace(/\s+/g, " "), ",").some((query) => queryFits(query, 0))
