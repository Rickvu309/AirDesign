export type PictureKind = "screen" | "photo" | "unsure"

const rows = 240
const [sharp, even] = [24, 2]
const drawnSharp = 0.3
const leastSteps = 24
const oneColor = 0.1
const solid = 255
const parts = [0, 1, 2]

export function kindOf(pixels: ArrayLike<number>, width: number): PictureKind {
  const apart = (one: number, other: number) =>
    Math.max(...parts.map((part) => Math.abs(pixels[one * 4 + part]! - pixels[other * 4 + part]!)))
  const counts = new Map<number, number>()
  let [steps, clean, seen] = [0, 0, 0]
  for (let row = 0; row < pixels.length / 4; row += width)
    for (let at = row + 1; at < row + width - 2; at += 1) {
      if ([at - 1, at, at + 1, at + 2].some((each) => pixels[each * 4 + 3]! < solid)) continue
      seen += 1
      const color = ((pixels[at * 4]! >> 2) << 12) | ((pixels[at * 4 + 1]! >> 2) << 6) | (pixels[at * 4 + 2]! >> 2)
      counts.set(color, (counts.get(color) ?? 0) + 1)
      if (apart(at, at + 1) <= sharp) continue
      steps += 1
      if (apart(at - 1, at) <= even || apart(at + 1, at + 2) <= even) clean += 1
    }
  if (steps >= leastSteps && clean >= drawnSharp * steps) return "screen"
  return Math.max(0, ...counts.values()) >= oneColor * seen ? "unsure" : "photo"
}

export async function pictureKind(bytes: Uint8Array): Promise<PictureKind> {
  const picture = await createImageBitmap(new Blob([new Uint8Array(bytes)])).catch(() => null)
  if (picture === null) return "photo"
  try {
    const { width, height } = picture
    const high = Math.min(rows, height)
    const context = new OffscreenCanvas(width, high).getContext("2d", { willReadFrequently: true })
    if (context === null) return "unsure"
    for (let row = 0; row < high; row += 1)
      context.drawImage(picture, 0, Math.floor((row * height) / high), width, 1, 0, row, width, 1)
    return kindOf(context.getImageData(0, 0, width, high).data, width)
  } finally {
    picture.close()
  }
}
