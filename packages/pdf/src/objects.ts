export type Ref = number & { readonly ref: unique symbol }

type Body = string | Promise<Uint8Array>

const ascii = new TextEncoder()

export const refText = (ref: Ref): string => `${String(ref)} 0 R`

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const packed = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream("deflate"))
  return new Uint8Array(await new Response(packed).arrayBuffer())
}

async function streamBody(dict: string, data: Uint8Array, filter = "/FlateDecode"): Promise<Uint8Array> {
  const packed = filter === "/FlateDecode" ? await deflate(data) : data
  const head = ascii.encode(`<< ${dict} /Filter ${filter} /Length ${String(packed.length)} >>\nstream\n`)
  const tail = ascii.encode("\nendstream")
  const body = new Uint8Array(head.length + packed.length + tail.length)
  body.set(head)
  body.set(packed, head.length)
  body.set(tail, head.length + packed.length)
  return body
}

export class PdfObjects {
  private readonly bodies: (Body | undefined)[] = []

  ref(): Ref {
    this.bodies.push(undefined)
    return this.bodies.length as Ref
  }

  put(ref: Ref, dict: string): void {
    this.bodies[ref - 1] = dict
  }

  stream(ref: Ref, dict: string, data: Uint8Array | string): void {
    this.bodies[ref - 1] = streamBody(dict, typeof data === "string" ? ascii.encode(data) : data)
  }

  encoded(ref: Ref, dict: string, filter: string, data: Uint8Array): void {
    this.bodies[ref - 1] = streamBody(dict, data, filter)
  }

  async settled(): Promise<void> {
    await Promise.all(this.bodies)
  }

  async bytes(root: Ref, info: Ref): Promise<Uint8Array> {
    const header = new Uint8Array([...ascii.encode("%PDF-1.7\n%"), 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])
    const chunks: Uint8Array[] = [header]
    const offsets: number[] = []
    let length = header.length
    const bodies = await Promise.all(this.bodies)
    bodies.forEach((body, at) => {
      if (body === undefined) throw new Error(`PDF object ${String(at + 1)} was never written`)
      offsets.push(length)
      const head = ascii.encode(`${String(at + 1)} 0 obj\n`)
      const middle = typeof body === "string" ? ascii.encode(body) : body
      const tail = ascii.encode("\nendobj\n")
      chunks.push(head, middle, tail)
      length += head.length + middle.length + tail.length
    })
    const size = String(bodies.length + 1)
    const rows = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")
    chunks.push(
      ascii.encode(
        `xref\n0 ${size}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${size} /Root ${refText(root)} /Info ${refText(info)} >>\nstartxref\n${String(length)}\n%%EOF\n`,
      ),
    )
    const file = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
    let at = 0
    for (const chunk of chunks) {
      file.set(chunk, at)
      at += chunk.length
    }
    return file
  }
}

export function textString(text: string): string {
  let hex = "FEFF"
  for (let at = 0; at < text.length; at += 1) hex += text.charCodeAt(at).toString(16).padStart(4, "0")
  return `<${hex}>`
}

export function asciiString(text: string): string {
  const safe = text.replace(/[^\x20-\x7e]/gu, (char) => encodeURIComponent(char))
  return `(${safe.replace(/[\\()]/g, (char) => `\\${char}`)})`
}
