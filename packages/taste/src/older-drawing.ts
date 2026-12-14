const retired = /[ \u00a0][\u00b7\u2027\u2219\u22c5\u2012-\u2015][ \u00a0]/gu
const loneDash = /^[\u2012-\u2015]$/u
const zeroAmount = /^0 \S+$/u
const joins = [", ", ": ", "; ", " of ", " to ", " by ", " for ", " from the "]
const number = /\d[\d,]*(?:\.\d+)?/gu
const numberAt = /\d[\d,]*(?:\.\d+)?/uy
const flat = (chars: string) => chars.replace(/\u00a0/gu, " ")
const loneStandIns: ReadonlySet<string> = new Set(["n/a", "None", "Unknown", "TBD"])
const standIns: ReadonlySet<string> = new Set([
  "To be agreed",
  "To be confirmed",
  "To be decided",
  "To be defined",
  "Owner to be agreed",
  "Date to be agreed",
  "Result to be agreed",
  "Response to be agreed",
  "Criteria to be agreed",
  "Accountable to be agreed",
  "Decision maker to be confirmed",
  "Status to be confirmed",
  "Mitigation to be defined",
  "Test to be defined",
  "Measure to be set",
  "To move up: To be defined",
  "No baseline yet",
  "No data yet",
  "Not assessed",
  "Not yet assessed",
  "Not yet costed",
  "Not yet known",
  "Not yet researched",
  "Speaker unknown",
])
const renamed: ReadonlyMap<string, string> = new Map([["End to be confirmed", "Estimated end"]])
const standing = (part: string) => !standIns.has(part.trim())
const withoutStandIns = (chars: string) =>
  chars
    .split("\n")
    .filter(standing)
    .map((line) => line.split(", ").filter(standing).join(", "))
    .join("\n")
    .trim()

type Step = { readonly said: string } | { readonly number: true } | { readonly either: readonly string[] }

function piece(part: string, joined: boolean): readonly Step[] {
  if (loneDash.test(part)) return [{ said: "n/a" }]
  const first = part.charAt(0)
  const folds = joined && first.toLowerCase() !== first.toUpperCase()
  const steps: Step[] = folds ? [{ either: [...first.toLowerCase(), ...first.toUpperCase()] }] : []
  const start = folds ? 1 : 0
  let from = start
  for (const found of part.slice(start).matchAll(number)) {
    const at = start + found.index
    if (at > from) steps.push({ said: part.slice(from, at) })
    steps.push({ number: true })
    from = at + found[0].length
  }
  if (from < part.length) steps.push({ said: part.slice(from) })
  return steps
}

function walked(steps: readonly Step[], drawn: string, from: number): number | undefined {
  let at = from
  for (const step of steps) {
    if ("said" in step) {
      if (!drawn.startsWith(step.said, at)) return undefined
      at += step.said.length
    } else if ("number" in step) {
      numberAt.lastIndex = at
      if (!numberAt.test(drawn)) return undefined
      at = numberAt.lastIndex
    } else {
      const char = String.fromCodePoint(drawn.codePointAt(at) ?? 0)
      if (at >= drawn.length || !step.either.includes(char)) return undefined
      at += char.length
    }
  }
  return at
}

const joinAt = (drawn: string, at: number) =>
  joins.find((each) => drawn.startsWith(each, at)) ?? (drawn.startsWith(" (", at) ? " (" : undefined)

function joinedAt(steps: readonly Step[], drawn: string, at: number): number {
  const numbered = "number" in steps.at(-1)!
  return numbered && joinAt(drawn, at) === undefined && drawn.startsWith(", ", at - 1) ? at - 1 : at
}

function printed(parts: readonly string[], drawn: string): boolean {
  const [head, ...rest] = parts.map((part, at) => piece(part, at > 0))
  let at = walked(head!, drawn, 0)
  let before = head!
  for (const steps of rest) {
    if (at === undefined) return false
    at = joinedAt(before, drawn, at)
    before = steps
    const join = joinAt(drawn, at)
    const inside = join === undefined ? undefined : walked(steps, drawn, at + join.length)
    at = join !== " (" || inside === undefined ? inside : drawn.startsWith(")", inside) ? inside + 1 : undefined
  }
  return at === drawn.length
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

const reprinted = (was: string, now: string) => {
  const parts = was.split(retired)
  if (parts.length < 2 || parts.some((part) => part === "")) return false
  const shown = kept(parts)
  return printed(shown, now) && roundsTo(shown.join(" "), now)
}

const gapValue = /^(Current|Target) value: /u
const gapSeriesNamed = (saved: string, drawn: string, layer: string | undefined) => {
  const series = gapValue.exec(layer ?? "")?.[1]
  return series !== undefined && drawn === `${series} ${saved}`
}

const lowPointTagged = (saved: string, drawn: string, layer: string | undefined) =>
  (layer ?? "").startsWith("Evidence: ") && saved.replace(retired, ": ") === `Low point: ${drawn}`

function unbracketed(chars: string): string {
  const open = chars.indexOf("[")
  const close = open < 0 ? -1 : chars.indexOf("]", open)
  if (close < 0) return chars
  return `${chars.slice(0, open)}if ${chars.slice(open + 1, close)}${unbracketed(chars.slice(close + 1))}`
}
const spaced = (chars: string) => chars.split(/\s/u).filter(Boolean).join(" ")
const guardBracketed = (saved: string, drawn: string, layer: string | undefined) =>
  (layer ?? "").startsWith("Transition label: ") && saved.includes("[") && spaced(unbracketed(saved)) === spaced(drawn)

export const olderDrawing = (saved: string, drawn: string, layer?: string) => {
  if (
    gapSeriesNamed(saved, drawn, layer) ||
    guardBracketed(saved, drawn, layer) ||
    lowPointTagged(flat(saved).trim(), flat(drawn).trim(), layer)
  )
    return true
  const [was, now] = [flat(saved).trim(), flat(drawn).trim()]
  if (loneDash.test(was)) return now === "n/a" || now === ""
  if (renamed.get(was) === now) return true
  if (loneStandIns.has(was)) return now === ""
  const bare = withoutStandIns(was)
  return bare === was ? reprinted(was, now) : bare === now || reprinted(bare, now)
}
