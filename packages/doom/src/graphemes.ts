const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })

export function graphemes(text: string): Intl.Segments {
  return segmenter.segment(text)
}

type Sample = { readonly chars: readonly string[]; readonly pairs: readonly (readonly [string, string])[] }

const charsHeld = 500_000
const samples = new Map<string, Sample>()
let heldChars = 0

function sampleOf(text: string): Sample {
  const held = samples.get(text)
  if (held !== undefined) return held
  const chars = new Set<string>()
  const pairs = new Map<string, readonly [string, string]>()
  let previous: string | undefined
  for (const { segment } of graphemes(text.normalize("NFC"))) {
    chars.add(segment)
    if (segment === "\u00ad") {
      chars.add("‐")
      chars.add("-")
      continue
    }
    if (previous !== undefined) pairs.set(previous + segment, [previous, segment])
    previous = segment
  }
  if (heldChars + text.length > charsHeld) {
    samples.clear()
    heldChars = 0
  }
  const sample = { chars: [...chars], pairs: [...pairs.values()] }
  samples.set(text, sample)
  heldChars += text.length
  return sample
}

export function fontSamples(
  texts: readonly string[],
  chars = new Set<string>(),
): {
  readonly chars: ReadonlySet<string>
  readonly pairs: ReadonlyMap<string, readonly [string, string]>
} {
  const pairs = new Map<string, readonly [string, string]>()
  for (const text of texts) {
    const sample = sampleOf(text)
    for (const char of sample.chars) chars.add(char)
    for (const pair of sample.pairs) pairs.set(pair[0] + pair[1], pair)
  }
  return { chars, pairs }
}
