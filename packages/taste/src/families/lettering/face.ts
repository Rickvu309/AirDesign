import { letteringAdvance, letteringFace } from "../../variables/index.js"

export { letteringFace }

const caseOf = (words: string, upper: boolean) => (upper ? words.toLocaleUpperCase("vi") : words)

export function widthOf(words: string, size: number, upper: boolean): number {
  let total = 0
  for (const char of caseOf(words, upper).normalize("NFC")) total += /\p{M}/u.test(char) ? 0 : letteringAdvance(char)
  return total * size
}
