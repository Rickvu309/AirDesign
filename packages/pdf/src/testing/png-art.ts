const table = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

const crc = (bytes: Uint8Array) => {
  let c = 0xffffffff
  for (const byte of bytes) c = table[(c ^ byte) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const u32 = (value: number) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]

function chunk(type: string, body: Uint8Array): number[] {
  const typed = new Uint8Array([...type].map((char) => char.charCodeAt(0)).concat([...body]))
  return [...u32(body.length), ...typed, ...u32(crc(typed))]
}

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const out = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(out).arrayBuffer())
}

export async function pngOf(
  width: number,
  height: number,
  pixel: (x: number, y: number) => readonly [number, number, number, number],
): Promise<Uint8Array> {
  const raw: number[] = []
  for (let y = 0; y < height; y += 1) {
    raw.push(0)
    for (let x = 0; x < width; x += 1) raw.push(...pixel(x, y))
  }
  const header = new Uint8Array([...u32(width), ...u32(height), 8, 6, 0, 0, 0])
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", header),
    ...chunk("IDAT", await deflate(new Uint8Array(raw))),
    ...chunk("IEND", new Uint8Array()),
  ])
}
