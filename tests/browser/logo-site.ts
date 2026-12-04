import { crc32, deflateSync } from "node:zlib"
import type { PinnedNet } from "../../apps/api/src/platform/pinned-net.ts"

export const logoSite = "logo-site.example"

function chunk(kind: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(kind, "latin1"), data])
  const framed = Buffer.alloc(body.length + 8)
  framed.writeUInt32BE(data.length, 0)
  body.copy(framed, 4)
  framed.writeUInt32BE(crc32(body), body.length + 4)
  return framed
}

function squarePng(side: number): Uint8Array {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(side, 0)
  header.writeUInt32BE(side, 4)
  header.set([8, 6, 0, 0, 0], 8)
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.from(Array.from({ length: side }, () => [107, 78, 255, 255]).flat()),
  ])
  const rows = Buffer.concat(Array.from({ length: side }, () => row))
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(rows)),
      chunk("IEND", new Uint8Array()),
    ]),
  )
}

export function logoSiteNet(): PinnedNet {
  const icon = squarePng(180)
  const files: Readonly<Record<string, Uint8Array>> = {
    [`https://${logoSite}/`]: new TextEncoder().encode(
      `<!doctype html><link rel="icon" href="/favicon-16.png" sizes="16x16"><link rel="apple-touch-icon" href="/touch.png">`,
    ),
    [`https://${logoSite}/touch.png`]: icon,
  }
  return {
    resolve: async () => [{ address: "93.184.216.34", family: 4 }],
    get: async (url) => {
      const body = files[url.href] ?? new Uint8Array()
      return {
        status: body.byteLength > 0 ? 200 : 404,
        location: undefined,
        length: body.byteLength,
        body: (async function* () {
          yield body
        })(),
        cancel: () => {},
      }
    },
  }
}
