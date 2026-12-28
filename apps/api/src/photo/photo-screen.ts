type ReadLine = {
  readonly text: string
  readonly sure: boolean
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
}

export type ReadPicture = { readonly width: number; readonly height: number; readonly words: readonly ReadLine[] }

type SplitWords = { readonly kind: string; readonly text?: string; readonly unsure?: boolean }

const longest = 32
const shortest = 3
const mostlyLetters = 0.6
const wholeWord = 8
const loose = " ,.;:!?–-"
const lowerDown = 0.6
const leastLines = 3
const mostlyOver = 0.6
const marked = /[ăâđêôơưĂÂĐÊÔƠƯ\u1ea0-\u1ef9]/u
const code = /[{}<>=;|@\\_]|https?:/u
const lettersOf = (text: string) => text.match(/\p{L}/gu)?.length ?? 0

function shortened(text: string): string {
  let line = ""
  for (const word of text.split(/\s/u)) {
    const next = line === "" ? word : `${line} ${word}`
    if (line !== "" && next.length > longest) break
    line = next
  }
  const letters = [...line.slice(0, longest)]
  const first = letters.findIndex((letter) => /[\p{L}\p{N}]/u.test(letter))
  return letters.slice(first, letters.findLastIndex((letter) => !loose.includes(letter)) + 1).join("")
}

export function screenName(lines: readonly ReadLine[]): string | null {
  if (lines.filter(({ text }) => marked.test(text)).length > 1) return null
  const high = Math.max(...lines.map(({ box }) => box.y + box.h))
  let [name, most] = ["", 0]
  for (const { text, sure, box } of lines) {
    const letters = lettersOf(text)
    if (!sure || letters < shortest || letters < mostlyLetters * text.length || code.test(text)) continue
    const stands = box.h * Math.min(1, letters / wholeWord) ** 0.4 * (1 - (lowerDown * box.y) / high)
    if (stands > most) [name, most] = [shortened(text), stands]
  }
  return name === "" ? null : name
}

export function isScreen({ width, height, words }: ReadPicture): boolean {
  const boxes = words.filter(({ text }) => lettersOf(text) >= shortest).map(({ box }) => box)
  if (boxes.length < leastLines) return false
  const wide = Math.max(...boxes.map(({ x, w }) => x + w)) - Math.min(...boxes.map(({ x }) => x))
  const high = Math.max(...boxes.map(({ y, h }) => y + h)) - Math.min(...boxes.map(({ y }) => y))
  return Math.max(wide / width, high / height) >= mostlyOver
}

const spaced = (text: string) => ` ${text.split(/\s/u).filter(Boolean).join(" ")} `

export function isSaid(layers: readonly SplitWords[], words: readonly string[]): boolean {
  const said = words.map(spaced)
  const read: string[] = []
  for (const layer of layers) {
    if (layer.kind === "shape") continue
    if (layer.unsure === true) return false
    const lines = (layer.text ?? "").split("\n").map(spaced)
    read.push(...lines.filter((line) => line.trim() !== ""))
  }
  if (!read.every((line) => said.some((each) => each.includes(line)))) return false
  const longestFirst = read.toSorted((a, b) => b.length - a.length)
  return said.every((line) => longestFirst.reduce((left, each) => left.replace(each, " "), line).trim() === "")
}
