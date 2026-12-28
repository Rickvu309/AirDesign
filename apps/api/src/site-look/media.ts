const screen = { width: 1440, height: 900 }
const holds = new Set([
  "color",
  "hover",
  "width",
  "height",
  "scripting:enabled",
  "hover:hover",
  "any-hover:hover",
  "pointer:fine",
  "any-pointer:fine",
  "orientation:landscape",
  "display-mode:browser",
  "forced-colors:none",
  "prefers-color-scheme:light",
  "prefers-contrast:no-preference",
  "prefers-reduced-motion:no-preference",
  "prefers-reduced-transparency:no-preference",
  "update:fast",
])
const amount = String.raw`([\d.]+)(px|r?em|pt|)`
const plain = new RegExp(String.raw`^(?:(min|max)-)?(width|height):${amount}$`)
const after = new RegExp(String.raw`(width|height)([<>]?=?)${amount}$`)
const before = new RegExp(String.raw`^${amount}([<>]?=?)(width|height)`)
const sharpness = /^(?:-webkit-)?(?:(min|max)-)?(?:device-pixel-ratio|resolution):([\d.]+)(dpi|dppx|x|)$/

const pixels = (value = "", unit = "") => Number(value) * ({ em: 16, rem: 16, pt: 4 / 3 }[unit] ?? 1)
const sideOf = (axis = "") => (axis === "width" ? screen.width : screen.height)
const ranked = (left: number, how: string, right: number) =>
  how === "<"
    ? left < right
    : how === "<="
      ? left <= right
      : how === ">"
        ? left > right
        : how === ">="
          ? left >= right
          : left === right

const sideFits = (side: string | undefined, now: number, asked: number) =>
  ranked(now, side === undefined ? "=" : side === "min" ? ">=" : "<=", asked)

function featureFits(said: string): boolean {
  const feature = said.replace(/\s/g, "")
  if (holds.has(feature)) return true
  const [, side, axis, value, unit] = plain.exec(feature) ?? []
  if (axis !== undefined) return sideFits(side, sideOf(axis), pixels(value, unit))
  const [, limit, dots, each] = sharpness.exec(feature) ?? []
  if (dots !== undefined) return sideFits(limit, 1, Number(dots) / (each === "dpi" ? 96 : 1))
  const [last, first] = [after.exec(feature), before.exec(feature)]
  if (last === null && first === null) return false
  return (
    (last === null || ranked(sideOf(last[1]), last[2] ?? "", pixels(last[3], last[4]))) &&
    (first === null || ranked(pixels(first[1], first[2]), first[3] ?? "", sideOf(first[4])))
  )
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
  return /^(?:not\b|\()/.test(inside) ? queryFits(inside, depth + 1) : featureFits(inside)
}

export const mediaFits = (media: string): boolean =>
  media.trim() === "" ||
  apartAt(
    media
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/\) ?(and|or)\b/g, ") $1")
      .replace(/\b(and|or|not)\(/g, "$1 ("),
    ",",
  ).some((query) => queryFits(query, 0))
