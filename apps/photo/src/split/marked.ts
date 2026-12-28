import { inked } from "./faces.ts"
import type { Ink } from "./ink.ts"
import type { Bitmap } from "./kinds.ts"
import { type Look, rim, type Shown, shownIn } from "./letters.ts"

const tones = ["", "\u0300", "\u0301", "\u0309", "\u0303", "\u0323"]
const hats = [["a", "ă", "â"], ["e", "ê"], ["i"], ["o", "ô", "ơ"], ["u", "ư"], ["y"]] as const
const others = new Map<string, readonly string[]>([
  ["d", ["đ"]],
  ["đ", ["d"]],
  ["Đ", ["D"]],
  ["D", ["Đ"]],
])

for (const family of hats)
  for (const hat of family)
    for (const tone of tones) {
      const same = tones.filter((each) => each !== tone).map((each) => (hat + each).normalize("NFC"))
      const near = family.filter((each) => each !== hat).map((each) => (each + tone).normalize("NFC"))
      const letter = (hat + tone).normalize("NFC")
      others.set(letter, [...same, ...near])
      others.set(
        letter.toUpperCase(),
        [...same, ...near].map((each) => each.toUpperCase()),
      )
    }

const alike = ["0689", "358", "568", "17", "27", "49"]
const figures = new Map(
  [..."0123456789"].map((own) => [
    own,
    [...new Set(alike.filter((group) => group.includes(own)).join(""))].filter((each) => each !== own),
  ]),
)
figures.set("0", [...figures.get("0")!, "O", "o"])

for (const small of "cosuvwxz") {
  const large = small.toUpperCase()
  others.set(small, [...(others.get(small) ?? []), large])
  others.set(large, [...(others.get(large) ?? []), small])
}

const [least, leastAgreed] = [-0.05, -0.2]
const readable = 11
const nudges = [
  [0, 0],
  [-0.4, 0],
  [0.4, 0],
  [0, -0.5],
  [0, 0.5],
] as const
const reach = 2
const above = 0.3

type Window = { readonly from: number; readonly wide: number; readonly x: number; readonly y: number }

function offBy(
  { cover, w, h }: Shown,
  { cut, size }: Look,
  letter: string,
  { from, wide, x, y }: Window,
): Float32Array {
  const shaped = cut.shape(letter)!
  const drawn = new Float32Array(wide * h)
  let [least, best] = [Infinity, drawn]
  for (const [right, down] of nudges) {
    const own = new Float32Array(wide * h)
    inked(shaped, { size, tracking: 0, x: x + right, y: y + down }, wide, h, own)
    let off = 0
    for (let row = 0; row < h; row += 1)
      for (let column = Math.max(0, -from); column < Math.min(wide, w - from); column += 1)
        off += Math.abs(own[row * wide + column]! - cover[row * w + from + column]!)
    if (off < least) [least, best] = [off, own]
  }
  return Float32Array.of(least, ...best)
}

function holdsAgainst(
  shown: Shown,
  look: Look,
  rivals: ReadonlyMap<string, readonly string[]>,
  limit: number,
): boolean {
  const { cut, size, tracking, text } = look
  const letters = [...text.normalize("NFC")]
  const { box } = shown.ink
  const [left, base] = [look.x - box.x + rim, look.y - box.y + rim]
  return letters.every((letter, at) => {
    const others = rivals.get(letter) ?? []
    const alone = cut.shape(letter)
    if (others.length === 0 || alone === null) return true
    const upTo = cut.shape(letters.slice(0, at + 1).join(""))!
    const x = left + (upTo.right - alone.right) * size + tracking * at
    const from = Math.floor(x + alone.left * size) - reach
    const window = { from, wide: Math.ceil((alone.right - alone.left) * size) + 2 * reach + 1, x: x - from, y: base }
    const [mine, ...own] = offBy(shown, look, letter, window)
    return others.every((other) => {
      if (cut.shape(other) === null) return true
      const [theirs, ...drawn] = offBy(shown, look, other, window)
      const between = drawn.reduce((sum, each, cell) => sum + Math.abs(each - own[cell]!), 0)
      return theirs! - mine! >= limit * between
    })
  })
}

export type Trust = { readonly agreed: boolean; readonly marked: boolean }

export function holdsUp(picture: Bitmap, ink: Ink, look: Look, { agreed, marked }: Trust): boolean {
  const { box } = ink
  const room = Math.ceil(above * look.size)
  const shown = shownIn(picture, { ...ink, box: { ...box, y: box.y - room, h: box.h + 2 * room } })
  if (shown === null) return false
  const limit = agreed ? leastAgreed : least
  const withMarks = marked || look.size >= readable
  return holdsAgainst(shown, look, figures, limit) && (!withMarks || holdsAgainst(shown, look, others, limit))
}
