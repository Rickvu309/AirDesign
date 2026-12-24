import zlib from "node:zlib"

const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const channelsOf = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }
const smallest = { width: 400, height: 200 }
const mostBytes = 120_000_000

const chunksOf = (bytes) => {
  const chunks = []
  for (let at = signature.length; at + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(at)
    const end = at + 12 + size
    if (end > bytes.length) return chunks
    if (zlib.crc32(bytes.subarray(at + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) return []
    chunks.push({ type: bytes.toString("latin1", at + 4, at + 8), data: bytes.subarray(at + 8, end - 4) })
    at = end
  }
  return chunks
}

const paeth = (left, up, corner) => {
  const guess = left + up - corner
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)]
  if (a <= b && a <= c) return left
  return b <= c ? up : corner
}

const predictions = [
  () => 0,
  (left) => left,
  (_left, up) => up,
  (left, up) => (left + up) >> 1,
  (left, up, corner) => paeth(left, up, corner),
]

const oneColour = (raw, { height, stride, step }) => {
  let above = Buffer.alloc(stride)
  let first
  for (let row = 0; row < height; row += 1) {
    const start = row * (stride + 1)
    const predict = predictions[raw[start]]
    if (predict === undefined) return undefined
    const line = Buffer.from(raw.subarray(start + 1, start + 1 + stride))
    for (let at = 0; at < stride; at += 1) {
      const left = at < step ? 0 : line[at - step]
      const corner = at < step ? 0 : above[at - step]
      line[at] += predict(left, above[at], corner)
    }
    first ??= line.subarray(0, step)
    for (let at = 0; at < stride; at += 1) if (line[at] !== first[at % step]) return false
    above = line
  }
  return true
}

export const pngFault = (bytes) => {
  if (bytes.length === 0) return "is an empty file"
  if (!bytes.subarray(0, signature.length).equals(signature)) return "is not a PNG"
  const chunks = chunksOf(bytes)
  const [header] = chunks
  if (header?.type !== "IHDR" || header.data.length !== 13 || chunks.at(-1).type !== "IEND") return "is a broken PNG"
  const [width, height] = [header.data.readUInt32BE(0), header.data.readUInt32BE(4)]
  const channels = channelsOf[header.data[9]]
  const depth = header.data[8]
  if (depth !== 8 && depth !== 16)
    return "does not use 8 or 16 bits per channel, which is all this check reads. Save it as a plain screenshot PNG"
  if (channels === undefined) return "is a broken PNG"
  if (header.data[9] === 3 && !chunks.some(({ type }) => type === "PLTE")) return "is a broken PNG"
  if (header.data[12] !== 0) return "is an interlaced PNG, which this check does not read. Save it without interlacing"
  if (width < smallest.width || height < smallest.height)
    return `is ${width} by ${height} pixels, too small to show a before and an after. The least is ${smallest.width} by ${smallest.height}`
  const step = (channels * depth) / 8
  const stride = width * step
  const size = height * (stride + 1)
  if (size > mostBytes) return `is ${width} by ${height} pixels, too large to read. Crop it to the part that changed`
  let raw
  try {
    raw = zlib.inflateSync(Buffer.concat(chunks.filter(({ type }) => type === "IDAT").map(({ data }) => data)), {
      maxOutputLength: size,
    })
  } catch {
    return "is a broken PNG"
  }
  if (raw.length !== size) return "is a broken PNG"
  const flat = oneColour(raw, { height, stride, step })
  if (flat === undefined) return "is a broken PNG"
  return flat ? "is one flat colour, so it shows nothing" : undefined
}
