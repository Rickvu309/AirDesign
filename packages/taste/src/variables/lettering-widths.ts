import widths from "../../files/fonts/lettering-widths.json" with { type: "json" }

export const letteringFace = widths.face

const table = new Map([...widths.chars].map((char, at) => [char, widths.advances[at]! / widths.scale]))
const unknown = widths.unknown / widths.scale

export function letteringAdvance(char: string): number {
  const known = table.get(char)
  if (known !== undefined) return known
  const [base = "", ...marks] = [...char.normalize("NFD")]
  if (marks.every((mark) => /\p{M}/u.test(mark))) return table.get(base) ?? unknown
  return unknown
}
