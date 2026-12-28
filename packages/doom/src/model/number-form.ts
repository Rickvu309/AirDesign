const start = /(?:(?<![\p{L}\d])[-−])?\d+/u
const three = /^([.,'’\u00a0\u202f ])\d{3}(?!\d)/u
const decimals = /^([.,])\d+/u

export type NumberForm = {
  readonly at: number
  readonly text: string
  readonly places: number
  readonly point: string
  readonly comma: string
  readonly minus?: string
  readonly clock?: true
}

const time = /^\d{1,2}(?::\d{2}){1,2}(?!\d)/u
const pointed = /[đ₫]|\bVND\b/u

const usualComma = (text: string, point: string) => (point === "," || pointed.test(text) ? "." : ",")

function threesAfter(text: string, first: string): { readonly comma: string; readonly long: number } {
  const [group, comma = ""] = /^[1-9]\d{0,2}$/u.test(first) ? (three.exec(text) ?? []) : []
  if (group === undefined) return { comma: "", long: 0 }
  let long = 0
  while (text[long] === comma && three.test(text.slice(long, long + group.length + 1))) long += group.length
  return { comma, long }
}

export function numberFormOf(text: string): NumberForm | undefined {
  const found = start.exec(text)
  if (found === null) return undefined
  const { index: at } = found
  const [clock] = time.exec(text.slice(at)) ?? []
  if (clock !== undefined) return { at, text: clock, places: 0, point: "", comma: "", clock: true }
  const [first] = found
  const whole = first.replace(/^\D/u, "")
  const after = text.slice(at + first.length)
  const { comma, long } = threesAfter(after, whole)
  const [part = "", point = ""] = decimals.exec(after.slice(long)) ?? []
  const parts = point !== "" && point !== comma ? part : ""
  return {
    at,
    text: first + after.slice(0, long) + parts,
    places: Math.max(0, parts.length - 1),
    point: parts === "" ? "" : point,
    comma: comma !== "" ? comma : whole.length <= 3 ? usualComma(text, parts === "" ? "" : point) : "",
    ...(first === whole ? {} : { minus: first.slice(0, 1) }),
  }
}

export const numberValueOf = ({ text, places, minus, clock }: NumberForm): number =>
  clock === true
    ? text.split(":").reduce((all, part) => all * 60 + Number(part), 0)
    : ((minus === undefined ? 1 : -1) * Number(text.replace(/\D/gu, ""))) / 10 ** places
