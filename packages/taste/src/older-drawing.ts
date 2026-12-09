const retired = /[ \u00a0][\u00b7\u2027\u2219\u22c5\u2012-\u2015][ \u00a0]/u
const loneDash = /^[\u2012-\u2015]$/u
const zeroAmount = /^0 \S+$/u
const joins = "(?:, |: |; | of | to | by | for | from the )"
const number = /\d[\d,]*(?:\.\d+)?/gu
const flat = (chars: string) => chars.replace(/\u00a0/gu, " ")
const escaped = (chars: string) => chars.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")

const piece = (part: string, joined: boolean) => {
  if (loneDash.test(part)) return "n/a"
  const first = part.charAt(0)
  const head =
    joined && first.toLowerCase() !== first.toUpperCase()
      ? `[${first.toLowerCase()}${first.toUpperCase()}]`
      : escaped(first)
  return (head + escaped(part.slice(1))).replace(/\d[\d,]*(?:\\\.\d+)?/gu, "\\d[\\d,]*(?:\\.\\d+)?")
}

const figures = (chars: string) => [...chars.matchAll(number)].map(([figure]) => figure.replace(/,/gu, ""))

const places = (figure: string) => figure.split(".")[1]?.length ?? 0

const roundsTo = (saved: string, drawn: string) => {
  const [was, now] = [figures(saved), figures(drawn)]
  return (
    was.length === now.length &&
    was.every((figure, at) => Number(now[at]).toFixed(places(figure)) === Number(figure).toFixed(places(figure)))
  )
}

const kept = (parts: readonly string[]) =>
  parts.length > 1 && zeroAmount.test(parts.at(-1)!) ? parts.slice(0, -1) : parts

const printing = (parts: readonly string[]) => {
  const [first, ...rest] = parts
  const joined = rest.map((part) => `(?:${joins}${piece(part, true)}| \\(${piece(part, true)}\\))`)
  return new RegExp(`^${piece(first!, false)}${joined.join("")}$`, "u")
}

export const olderDrawing = (saved: string, drawn: string) => {
  const [was, now] = [flat(saved).trim(), flat(drawn).trim()]
  if (loneDash.test(was)) return now === "n/a"
  const parts = was.split(new RegExp(retired.source, "gu"))
  if (parts.length < 2 || parts.some((part) => part === "")) return false
  const shown = kept(parts)
  return printing(shown).test(now) && roundsTo(shown.join(" "), now)
}
