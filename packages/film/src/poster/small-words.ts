import type { Layout } from "./layout.js"

type Lines = { readonly lines: readonly string[]; readonly size: number }

const readable = 0.8
const mostLines = 3

function brokenInto(words: readonly string[], rows: number, wide: (text: string) => number): string[] {
  if (rows === 1 || words.length < 2) return [words.join(" ")]
  const ways = words
    .slice(1)
    .map((_, at) => [words.slice(0, at + 1).join(" "), ...brokenInto(words.slice(at + 1), rows - 1, wide)])
  const longest = (lines: readonly string[]) => Math.max(...lines.map(wide))
  return ways.reduce((best, lines) => (longest(lines) < longest(best) ? lines : best))
}

function smallWords(texts: readonly string[], wide: (text: string) => number, size: number, room: number): Lines {
  if (texts.length === 0) return { lines: [], size }
  const tried = Array.from({ length: mostLines }, (_, at) => {
    const lines = texts.flatMap((text) =>
      wide(text) * size <= room ? [text] : brokenInto(text.split(" "), at + 1, wide),
    )
    return { lines: lines.toReversed(), size: size * Math.min(1, room / Math.max(...lines.map(wide))) }
  })
  return (
    tried.find((each) => each.size >= size * readable) ??
    tried.reduce((best, each) => (each.size > best.size ? each : best))
  )
}

type Placed = Lines & { readonly edge: number; readonly onRight: boolean }
type Free = { readonly beside: number | null; readonly frame: number }

const share = 0.042 * 0.7
const least = 0.3

export function signFor(
  texts: readonly string[],
  wide: (text: string) => number,
  { left, right, at, high }: Pick<Layout, "left" | "right" | "at" | "high">,
  { beside, frame }: Free,
): Placed {
  const size = high * share
  if (beside === null) return { ...smallWords(texts, wide, size, right - left), edge: right, onRight: true }
  const enough = frame * least
  const [near, far] = [at[0] - beside, at[0] + beside]
  const ends = { left: near - left > enough ? left : -frame, right: right - far > enough ? right : frame }
  const onRight = ends.right - far >= (near - ends.left) * 0.6
  const room = Math.max(size, onRight ? ends.right - far : near - ends.left)
  return { ...smallWords(texts, wide, size, room), edge: onRight ? ends.right : ends.left, onRight }
}
